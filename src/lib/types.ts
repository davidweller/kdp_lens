export type Marketplace = 'uk' | 'us';
export type BookType = 'fiction' | 'non-fiction' | 'low-content';
export type PublisherType = 'indie' | 'traditional' | 'unknown';
export type UIMode = 'research' | 'focus';
export type ScoreLabel = 'Weak' | 'Risky' | 'Watchlist' | 'Promising' | 'Strong';
export type FlagTone = 'positive' | 'warning' | 'negative';

export interface BookResult {
  title: string;
  author: string;
  asin: string;
  searchPosition: number;
  bsr: number | null;
  reviewCount: number | null;
  starRating: number | null;
  price: number | null;
  currency: 'GBP' | 'USD';
  publicationDate: string | null;
  publisher: string | null;
  publisherType: PublisherType;
  categories: string[];
  estimatedMonthlySales: number | null;
  estimatedMonthlyRevenue: number | null;
  productUrl: string;
  hasExactTitleMatch: boolean;
  /** The cover image from the search result, when Amazon shows one. */
  coverUrl?: string | null;
}

export interface Flag {
  id: string;
  label: string;
  tone: FlagTone;
  tooltip: string;
}

export interface ThresholdSet {
  targetBsr: number;
  minBooksBelowTargetBsr: number;
  idealBooksBelowTargetBsr: number;
  topThreeRevenueThresholdGbp: number;
  topThreeRevenueThresholdUsd: number;
  reviewCountMin: number;
  reviewCountMax: number;
  medianReviewsHealthyCeiling: number;
  recentWinnerMonths: number;
  recentWinnerBsrThreshold: number;
  minIndieCount: number;
}

export interface ScoringWeights {
  demandDepth: number;
  topThreeRevenue: number;
  reviewWall: number;
  indieAccessibility: number;
  recentActivity: number;
  salesDistribution: number;
}

export interface KeywordAnalysis {
  keyword: string;
  marketplace: Marketplace;
  bookType: BookType;
  searchUrl: string;
  analysisDate: string;
  resultCount: number;
  titleMatchCount: number;
  titleMatchSampleSize: number;
  medianBsr: number | null;
  avgMonthlyRevenue: number | null;
  avgPrice: number | null;
  opportunityScore: number;
  scoreLabel: ScoreLabel;
  headlineSummary: string;
  headlineTone: 'positive' | 'mixed' | 'negative';
  flags: Flag[];
  bookResults: BookResult[];
  thresholdsUsed: ThresholdSet;
  /** The opportunity score split into its six parts; points add up to the score. */
  scoreBreakdown: ScoreComponent[];
}

export interface ScoreComponent {
  key: keyof ScoringWeights;
  label: string;
  points: number;
  max: number;
  hint: string;
}

export interface SavedKeyword {
  id: string;
  keyword: string;
  marketplace: Marketplace;
  bookType: BookType;
  searchUrl: string;
  savedDate: string;
  opportunityScore: number;
  scoreLabel: string;
  headlineSummary: string;
  flags: Flag[];
  notes: string;
  tags: string[];
  lastAnalysedDate: string;
  /** Cover of the top result when the keyword was saved, for recognising it in the list. */
  coverUrl?: string | null;
  /** Dated scores, oldest first, capped at 20. Missing on keywords saved before history existed. */
  history?: ScorePoint[];
}

export interface ScorePoint {
  date: string;
  score: number;
}

export interface ProductPageDetails {
  bsr: number | null;
  publisher: string | null;
  publisherType: PublisherType;
  categories: string[];
}

export interface UserSettings {
  defaultMode: BookType;
  defaultMarketplace: Marketplace | 'auto';
  thresholds: Record<BookType, ThresholdSet>;
  scoringWeights: Record<BookType, ScoringWeights>;
  royaltyAssumption: 0.35 | 0.7;
  includeKuPageReads: boolean;
  focusModeByDefault: boolean;
  bsrSampleSize: number;
  fetchDelayMs: number;
  fieldVisibility: Record<string, boolean>;
}

export interface ExtensionState {
  enabled: boolean;
  uiMode: UIMode;
  bookType: BookType;
  fieldVisibility: Record<string, boolean>;
}

export interface BsrCacheEntry {
  asin: string;
  marketplace: Marketplace;
  bsr: number;
  fetchedAt: string;
  publisher?: string | null;
  publisherType?: PublisherType;
  categories?: string[];
}

export interface AutocompletePanelPosition {
  top: number;
  left: number;
}

export interface SuggestionFetchResponse {
  ok: boolean;
  suggestions: string[];
}

export const FIELD_VISIBILITY_KEYS = [
  'keywordAnalysis',
  'bsr',
  'publicationDate',
  'categories',
  'indiePublished',
  'asin',
  'reviewCount',
  'estimatedRevenue',
  'autocomplete',
] as const;

export type FieldVisibilityKey = (typeof FIELD_VISIBILITY_KEYS)[number];

export const DEFAULT_FIELD_VISIBILITY: Record<FieldVisibilityKey, boolean> = {
  keywordAnalysis: true,
  bsr: true,
  publicationDate: true,
  categories: true,
  indiePublished: true,
  asin: true,
  reviewCount: true,
  estimatedRevenue: true,
  autocomplete: true,
};

// Message protocol
export type MessageType =
  | { type: 'FETCH_BSR'; asin: string; productUrl: string; marketplace: Marketplace }
  | { type: 'FETCH_SUGGESTIONS'; keyword: string; marketplace: Marketplace }
  | { type: 'OPEN_TAB'; url: string }
  | {
      type: 'BSR_RESULT';
      asin: string;
      bsr: number | null;
      fromCache: boolean;
      publisher?: string | null;
      publisherType?: PublisherType;
      categories?: string[];
    }
  | { type: 'GET_STATE' }
  | { type: 'REANALYZE_COMPLETE'; savedId: string; success: boolean; oldScore?: number; newScore?: number };
