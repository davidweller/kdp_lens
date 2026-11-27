import { getRevenueThreshold } from './marketplaces';
import { getThresholdSet, getWeights } from './modes';
import { median } from './score-utils';
import type {
  BookResult,
  BookType,
  Marketplace,
  ScoreComponent,
  ScoringWeights,
  ThresholdSet,
  UserSettings,
} from './types';

export interface ScoringInput {
  bookResults: BookResult[];
  bookType: BookType;
  marketplace: Marketplace;
  settings?: UserSettings | null;
  bsrSample: BookResult[];
}

const DEMAND_POINTS = [0, 6, 15, 24, 28, 30];
const LC_DEMAND_POINTS = [0, 7, 18, 28, 33, 35];

function scoreDemandDepth(
  bsrSample: BookResult[],
  thresholds: ThresholdSet,
  maxPts: number,
): number {
  const below = bsrSample.filter(
    (b) => b.bsr !== null && b.bsr < thresholds.targetBsr,
  ).length;
  const table =
    maxPts === 35
      ? LC_DEMAND_POINTS.map((p) => Math.round((p / 35) * maxPts))
      : DEMAND_POINTS.map((p) => Math.round((p / 30) * maxPts));
  const idx = Math.min(below, table.length - 1);
  return table[idx] ?? 0;
}

function scoreTopThreeRevenue(
  top3: BookResult[],
  marketplace: Marketplace,
  thresholds: ThresholdSet,
  maxPts: number,
): number {
  const revThreshold = getRevenueThreshold(marketplace, thresholds);
  const met = top3.filter(
    (b) =>
      b.estimatedMonthlyRevenue !== null &&
      b.estimatedMonthlyRevenue >= revThreshold,
  ).length;
  if (met >= 3) return maxPts;
  if (met === 2) return Math.round(maxPts * 0.64);
  if (met === 1) return Math.round(maxPts * 0.32);
  return 0;
}

function scoreReviewWall(
  books: BookResult[],
  thresholds: ThresholdSet,
  maxPts: number,
): number {
  const top1 = books[0];
  if (!top1 || top1.reviewCount === null) return Math.round(maxPts * 0.4);
  const reviews = books
    .slice(0, 10)
    .map((b) => b.reviewCount)
    .filter((r): r is number => r !== null);
  const med = median(reviews) ?? 0;
  const r1 = top1.reviewCount;
  const inRange =
    r1 >= thresholds.reviewCountMin && r1 <= thresholds.reviewCountMax;
  const medOk = med <= thresholds.medianReviewsHealthyCeiling;

  if (inRange && medOk) return maxPts;
  if (inRange && !medOk) return Math.round(maxPts * 0.5);
  if (r1 < thresholds.reviewCountMin) return Math.round(maxPts * 0.4);
  if (r1 > thresholds.reviewCountMax && medOk) return Math.round(maxPts * 0.3);
  if (r1 > thresholds.reviewCountMax && !medOk) return Math.round(maxPts * 0.15);
  return Math.round(maxPts * 0.4);
}

function scoreIndieAccessibility(
  books: BookResult[],
  maxPts: number,
): number {
  const indie = books.filter((b) => b.publisherType === 'indie').length;
  if (indie >= 6) return maxPts;
  if (indie >= 3) return Math.round(maxPts * 0.8);
  if (indie >= 1) return Math.round(maxPts * 0.4);
  return 0;
}

function scoreRecentActivity(
  bsrSample: BookResult[],
  thresholds: ThresholdSet,
  maxPts: number,
): number {
  const now = Date.now();
  const windowMs = thresholds.recentWinnerMonths * 30 * 24 * 60 * 60 * 1000;
  const winners = bsrSample.filter((b) => {
    if (!b.publicationDate || b.bsr === null) return false;
    const age = now - new Date(b.publicationDate).getTime();
    // age >= 0 leaves out pre-orders, which aren't winners yet.
    return age >= 0 && age <= windowMs && b.bsr < thresholds.recentWinnerBsrThreshold;
  }).length;
  if (winners >= 2) return maxPts;
  if (winners === 1) return Math.round(maxPts * 0.6);
  return 0;
}

function scoreSalesDistribution(
  bsrSample: BookResult[],
  thresholds: ThresholdSet,
  maxPts: number,
): number {
  const selling = bsrSample.filter(
    (b) => b.bsr !== null && b.bsr < thresholds.targetBsr,
  );
  if (selling.length >= 4) return maxPts;
  if (selling.length >= 2) return Math.round(maxPts * 0.4);
  if (selling.length === 1) return 0;
  return Math.round(maxPts * 0.2);
}

export function calculateOpportunityScore(input: ScoringInput): number {
  const thresholds = getThresholdSet(input.bookType, input.settings);
  const weights = getWeights(input.bookType, input.settings);
  const top10 = input.bookResults.slice(0, 10);
  const bsrSample = input.bsrSample.slice(0, 5);
  const top3 = bsrSample.slice(0, 3);

  let total = 0;
  total += scoreDemandDepth(bsrSample, thresholds, weights.demandDepth);
  total += scoreTopThreeRevenue(
    top3,
    input.marketplace,
    thresholds,
    weights.topThreeRevenue,
  );
  total += scoreReviewWall(top10, thresholds, weights.reviewWall);
  total += scoreIndieAccessibility(top10, weights.indieAccessibility);
  total += scoreRecentActivity(bsrSample, thresholds, weights.recentActivity);
  total += scoreSalesDistribution(
    bsrSample,
    thresholds,
    weights.salesDistribution,
  );

  return Math.min(100, Math.max(0, Math.round(total)));
}

const COMPONENT_INFO: Record<keyof ScoringWeights, { label: string; hint: string }> = {
  demandDepth: {
    label: 'Demand depth',
    hint: 'How many sampled books sell better than your target BSR. Several sellers means proven demand.',
  },
  topThreeRevenue: {
    label: 'Top-3 revenue',
    hint: 'How many of the top 3 books earn above your monthly revenue threshold.',
  },
  reviewWall: {
    label: 'Review wall',
    hint: "Whether the #1 book's review count sits in your target range and the median isn't too high to compete with.",
  },
  indieAccessibility: {
    label: 'Indie access',
    hint: 'How many of the top 10 books are independently published.',
  },
  recentActivity: {
    label: 'Recent activity',
    hint: 'Recently published books that are already selling well.',
  },
  salesDistribution: {
    label: 'Sales spread',
    hint: 'Whether sales are spread across several books rather than one.',
  },
};

/** The score's six parts, in display order, with the maximum each can earn. */
export function getScoreComponents(input: ScoringInput): ScoreComponent[] {
  const weights = getWeights(input.bookType, input.settings);
  const points = getScoringBreakdown(input);
  return (Object.keys(COMPONENT_INFO) as Array<keyof ScoringWeights>).map((key) => ({
    key,
    label: COMPONENT_INFO[key].label,
    hint: COMPONENT_INFO[key].hint,
    points: points[key] ?? 0,
    max: weights[key],
  }));
}

export function getScoringBreakdown(
  input: ScoringInput,
): Record<string, number> {
  const thresholds = getThresholdSet(input.bookType, input.settings);
  const weights = getWeights(input.bookType, input.settings);
  const top10 = input.bookResults.slice(0, 10);
  const bsrSample = input.bsrSample.slice(0, 5);
  const top3 = bsrSample.slice(0, 3);
  return {
    demandDepth: scoreDemandDepth(bsrSample, thresholds, weights.demandDepth),
    topThreeRevenue: scoreTopThreeRevenue(
      top3,
      input.marketplace,
      thresholds,
      weights.topThreeRevenue,
    ),
    reviewWall: scoreReviewWall(top10, thresholds, weights.reviewWall),
    indieAccessibility: scoreIndieAccessibility(
      top10,
      weights.indieAccessibility,
    ),
    recentActivity: scoreRecentActivity(
      bsrSample,
      thresholds,
      weights.recentActivity,
    ),
    salesDistribution: scoreSalesDistribution(
      bsrSample,
      thresholds,
      weights.salesDistribution,
    ),
  };
}
