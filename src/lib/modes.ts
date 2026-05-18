import type { BookType, ScoringWeights, ThresholdSet, UserSettings } from './types';

export const BOOK_TYPE_DEFAULTS: Record<BookType, ThresholdSet> = {
  fiction: {
    targetBsr: 80_000,
    minBooksBelowTargetBsr: 2,
    idealBooksBelowTargetBsr: 3,
    topThreeRevenueThresholdGbp: 800,
    topThreeRevenueThresholdUsd: 1000,
    reviewCountMin: 200,
    reviewCountMax: 2000,
    medianReviewsHealthyCeiling: 500,
    recentWinnerMonths: 12,
    recentWinnerBsrThreshold: 80_000,
    minIndieCount: 3,
  },
  'non-fiction': {
    targetBsr: 100_000,
    minBooksBelowTargetBsr: 2,
    idealBooksBelowTargetBsr: 3,
    topThreeRevenueThresholdGbp: 500,
    topThreeRevenueThresholdUsd: 625,
    reviewCountMin: 50,
    reviewCountMax: 1000,
    medianReviewsHealthyCeiling: 300,
    recentWinnerMonths: 9,
    recentWinnerBsrThreshold: 100_000,
    minIndieCount: 4,
  },
  'low-content': {
    targetBsr: 250_000,
    minBooksBelowTargetBsr: 3,
    idealBooksBelowTargetBsr: 4,
    topThreeRevenueThresholdGbp: 150,
    topThreeRevenueThresholdUsd: 200,
    reviewCountMin: 10,
    reviewCountMax: 300,
    medianReviewsHealthyCeiling: 100,
    recentWinnerMonths: 6,
    recentWinnerBsrThreshold: 250_000,
    minIndieCount: 5,
  },
};

export const SCORING_WEIGHT_DEFAULTS: Record<BookType, ScoringWeights> = {
  fiction: {
    demandDepth: 30,
    topThreeRevenue: 25,
    reviewWall: 20,
    indieAccessibility: 10,
    recentActivity: 10,
    salesDistribution: 5,
  },
  'non-fiction': {
    demandDepth: 30,
    topThreeRevenue: 25,
    reviewWall: 18,
    indieAccessibility: 12,
    recentActivity: 10,
    salesDistribution: 5,
  },
  'low-content': {
    demandDepth: 35,
    topThreeRevenue: 20,
    reviewWall: 12,
    indieAccessibility: 15,
    recentActivity: 13,
    salesDistribution: 5,
  },
};

export function getThresholdSet(
  bookType: BookType,
  settings?: UserSettings | null,
): ThresholdSet {
  return settings?.thresholds[bookType] ?? BOOK_TYPE_DEFAULTS[bookType];
}

export function getWeights(
  bookType: BookType,
  settings?: UserSettings | null,
): ScoringWeights {
  return settings?.scoringWeights[bookType] ?? SCORING_WEIGHT_DEFAULTS[bookType];
}

export function getDefaultUserSettings(): UserSettings {
  return {
    defaultMode: 'fiction',
    defaultMarketplace: 'auto',
    thresholds: { ...BOOK_TYPE_DEFAULTS },
    scoringWeights: { ...SCORING_WEIGHT_DEFAULTS },
    royaltyAssumption: 0.7,
    includeKuPageReads: false,
    focusModeByDefault: false,
    bsrSampleSize: 5,
    fetchDelayMs: 800,
    fieldVisibility: {},
  };
}

export const BOOK_TYPE_LABELS: Record<BookType, string> = {
  fiction: 'Fiction',
  'non-fiction': 'Non-Fiction',
  'low-content': 'Low-Content',
};
