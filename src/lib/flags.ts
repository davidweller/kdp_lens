import { getThresholdSet, BOOK_TYPE_LABELS } from './modes';
import { getRevenueThreshold } from './marketplaces';
import { median } from './score-utils';
import type {
  BookResult,
  BookType,
  Flag,
  Marketplace,
  ThresholdSet,
  UserSettings,
} from './types';

export interface FlagInput {
  bookResults: BookResult[];
  bsrSample: BookResult[];
  bookType: BookType;
  marketplace: Marketplace;
  settings?: UserSettings | null;
}

function booksBelowBsr(sample: BookResult[], target: number): number {
  return sample.filter((b) => b.bsr !== null && b.bsr < target).length;
}

function isSustainedSeller(b: BookResult, thresholds: ThresholdSet): boolean {
  if (!b.publicationDate || b.bsr === null) return false;
  const pub = new Date(b.publicationDate);
  const now = new Date();
  const months =
    (now.getFullYear() - pub.getFullYear()) * 12 +
    (now.getMonth() - pub.getMonth());
  return months >= 6 && months <= 18 && b.bsr < thresholds.targetBsr;
}

export function generateFlags(input: FlagInput): Flag[] {
  const thresholds = getThresholdSet(input.bookType, input.settings);
  const modeLabel = BOOK_TYPE_LABELS[input.bookType];
  const flags: Flag[] = [];
  const bsrSample = input.bsrSample.slice(0, 5);
  const top10 = input.bookResults.slice(0, 10);
  const below = booksBelowBsr(bsrSample, thresholds.targetBsr);
  const revThreshold = getRevenueThreshold(input.marketplace, thresholds);
  const hasBsrData = bsrSample.some((b) => b.bsr !== null);

  // Demand
  if (!hasBsrData) {
    flags.push({
      id: 'limited-bsr-data',
      label: 'Limited BSR Data',
      tone: 'warning',
      tooltip:
        'Best Sellers Rank could not be read for the sampled titles yet, so demand and recency signals are lower confidence.',
    });
  } else if (below >= thresholds.idealBooksBelowTargetBsr) {
    flags.push({
      id: 'strong-demand',
      label: 'Strong Demand',
      tone: 'positive',
      tooltip: `${below} books have a BSR under ${thresholds.targetBsr.toLocaleString()}, meaning multiple titles are generating consistent sales - not just one outlier.`,
    });
  } else if (below >= thresholds.minBooksBelowTargetBsr) {
    flags.push({
      id: 'consistent-demand',
      label: 'Consistent Demand',
      tone: 'positive',
      tooltip: `${below} books have a BSR under ${thresholds.targetBsr.toLocaleString()}. Multiple titles are selling steadily.`,
    });
  } else {
    flags.push({
      id: 'weak-demand',
      label: 'Weak Demand',
      tone: 'warning',
      tooltip: `Only ${below} books have a BSR under ${thresholds.targetBsr.toLocaleString()}. This niche may not have enough proven demand.`,
    });
  }

  // Competition / sales distribution
  const selling = bsrSample.filter(
    (b) => b.bsr !== null && b.bsr < thresholds.targetBsr,
  );
  if (!hasBsrData) {
    // Covered by Limited BSR Data.
  } else if (selling.length >= 4) {
    flags.push({
      id: 'low-competition',
      label: 'Low Competition',
      tone: 'positive',
      tooltip:
        'Top 3 titles are not overwhelmingly dominant. Sales are spread across multiple books.',
    });
  } else if (selling.length >= 2) {
    flags.push({
      id: 'top3-dominate',
      label: 'Top 3 Dominate',
      tone: 'warning',
      tooltip:
        'Top 3 books capture the majority of sales. Breaking in will be harder.',
    });
  } else if (selling.length === 1) {
    flags.push({
      id: 'single-title',
      label: 'Single-title Market',
      tone: 'negative',
      tooltip:
        'One book dominates this niche. New entrants will struggle.',
    });
  }

  // Review wall
  const top1 = top10[0];
  const reviewCounts = top10
    .map((b) => b.reviewCount)
    .filter((r): r is number => r !== null);
  const medReviews = median(reviewCounts) ?? 0;
  if (top1?.reviewCount !== null && top1?.reviewCount !== undefined) {
    const r1 = top1.reviewCount;
    const r1Label = r1.toLocaleString();
    if (
      r1 >= thresholds.reviewCountMin &&
      r1 <= thresholds.reviewCountMax &&
      medReviews <= thresholds.medianReviewsHealthyCeiling
    ) {
      flags.push({
        id: 'manageable-review-wall',
        label: 'Manageable Review Wall',
        tone: 'positive',
        tooltip: `#1 book has ${r1Label} reviews - within the ${thresholds.reviewCountMin.toLocaleString()}-${thresholds.reviewCountMax.toLocaleString()} target range for ${modeLabel}.`,
      });
    } else if (r1 > thresholds.reviewCountMax) {
      flags.push({
        id: 'high-review-wall',
        label: 'High Review Wall',
        tone: 'warning',
        tooltip: `Median reviews across top results is ${Math.round(medReviews).toLocaleString()}. New books need significant social proof to compete.`,
      });
    } else if (r1 < thresholds.reviewCountMin) {
      flags.push({
        id: 'unproven-review',
        label: 'Unproven Review Signal',
        tone: 'warning',
        tooltip: `#1 book has only ${r1Label} reviews. Demand may be too weak or the niche may be underdeveloped.`,
      });
    }
  }

  // Indie
  const indieCount = top10.filter((b) => b.publisherType === 'indie').length;
  if (indieCount >= thresholds.minIndieCount) {
    flags.push({
      id: 'indie-friendly',
      label: 'Indie Friendly',
      tone: 'positive',
      tooltip: `${indieCount} of the top results are independently published. Traditional publishers aren't dominating - self-publishers can win here.`,
    });
  } else if (indieCount <= 1) {
    flags.push({
      id: 'trad-dominated',
      label: 'Trad Dominated',
      tone: 'warning',
      tooltip:
        'Traditional publishers dominate the top results. Breaking in as an indie will be harder.',
    });
  }

  // Recency
  const now = Date.now();
  const windowMs = thresholds.recentWinnerMonths * 30 * 24 * 60 * 60 * 1000;
  const recentWinners = bsrSample.filter((b) => {
    if (!b.publicationDate || b.bsr === null) return false;
    const age = now - new Date(b.publicationDate).getTime();
    // age >= 0 leaves out pre-orders, which aren't winners yet.
    return age >= 0 && age <= windowMs && b.bsr < thresholds.recentWinnerBsrThreshold;
  });
  if (!hasBsrData) {
    // Covered by Limited BSR Data.
  } else if (recentWinners.length >= 2) {
    flags.push({
      id: 'new-niche',
      label: 'New Niche',
      tone: 'positive',
      tooltip: `${recentWinners.length} books published in the last ${thresholds.recentWinnerMonths} months are in the top results. This is a growing market with recent buyer interest.`,
    });
  } else if (recentWinners.length === 1) {
    flags.push({
      id: 'recent-winner',
      label: 'Recent Winner',
      tone: 'positive',
      tooltip: `A book published in the last ${thresholds.recentWinnerMonths} months is actively selling. Proof that new entrants can break into this niche.`,
    });
  } else {
    flags.push({
      id: 'stale-market',
      label: 'Stale Market',
      tone: 'warning',
      tooltip:
        'No recently-published books are succeeding in this niche. The market may be saturated by established titles.',
    });
  }

  // Sustained sellers
  const sustained = bsrSample.filter((b) => isSustainedSeller(b, thresholds));
  if (!hasBsrData) {
    // Covered by Limited BSR Data.
  } else if (sustained.length > 0) {
    flags.push({
      id: 'sustained-sellers',
      label: 'Sustained Sellers Present',
      tone: 'positive',
      tooltip: `${sustained.length} books from over 6 months ago are still selling consistently. This niche has long-term commercial viability.`,
    });
  } else {
    flags.push({
      id: 'no-sustained',
      label: 'No Sustained Sellers',
      tone: 'warning',
      tooltip:
        'No books from 6-18 months ago are maintaining strong sales. New entrants may get an initial spike but struggle to stay selling long-term.',
    });
  }

  // Top-3 revenue check (internal, may surface in headline)
  void revThreshold;

  return flags;
}

export function buildHeadlineSummary(flags: Flag[]): {
  summary: string;
  tone: 'positive' | 'mixed' | 'negative';
} {
  const positive = flags.filter((f) => f.tone === 'positive').map((f) => f.label);
  const warnings = flags.filter((f) => f.tone === 'warning').map((f) => f.label);
  const negative = flags.filter((f) => f.tone === 'negative').map((f) => f.label);

  const parts: string[] = [];
  if (positive.some((l) => l.includes('Demand'))) {
    parts.push(
      positive.find((l) => l.includes('Demand'))?.replace(' Demand', ' demand') ??
        'Strong demand',
    );
  }
  if (positive.some((l) => l.includes('Competition') || l === 'Low Competition')) {
    parts.push('low competition');
  } else if (warnings.some((l) => l.includes('Dominate'))) {
    parts.push('top 3 dominate sales');
  }
  if (warnings.some((l) => l.includes('Review'))) {
    parts.push('review wall to consider');
  }
  if (negative.length > 0) {
    parts.push('challenging market');
  }

  if (parts.length === 0) {
    return { summary: 'Mixed signals · review the flags below', tone: 'mixed' };
  }

  const summary = parts
    .map((p, i) => (i === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p))
    .join(' · ');

  let tone: 'positive' | 'mixed' | 'negative' = 'mixed';
  if (negative.length > 0) tone = 'negative';
  else if (warnings.length > positive.length) tone = 'mixed';
  else if (positive.length >= 2) tone = 'positive';

  return { summary, tone };
}
