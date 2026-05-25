import type {
  BookResult,
  BookType,
  ExtensionState,
  UserSettings,
} from '@/lib/types';
import {
  getDefaultExtensionState,
  getDefaultUserSettings,
} from '@/lib/modes';

export function makeBook(overrides: Partial<BookResult> = {}): BookResult {
  const searchPosition = overrides.searchPosition ?? 1;
  return {
    title: `Test Book ${searchPosition}`,
    author: 'Test Author',
    asin: `B0TEST${String(searchPosition).padStart(4, '0')}`,
    searchPosition,
    bsr: 50_000,
    reviewCount: 500,
    starRating: 4.5,
    price: 9.99,
    currency: 'GBP',
    publicationDate: new Date().toISOString().slice(0, 10),
    publisher: 'Independently published',
    publisherType: 'indie',
    categories: ['Books', 'Fiction'],
    estimatedMonthlySales: 200,
    estimatedMonthlyRevenue: 1_398.6,
    productUrl: `https://www.amazon.co.uk/dp/B0TEST${searchPosition}`,
    hasExactTitleMatch: true,
    ...overrides,
  };
}

export function makeBooks(
  count: number,
  getOverrides: (index: number) => Partial<BookResult> = () => ({}),
): BookResult[] {
  return Array.from({ length: count }, (_, i) =>
    makeBook({ searchPosition: i + 1, ...getOverrides(i) }),
  );
}

export function makeState(
  overrides: Partial<ExtensionState> = {},
): ExtensionState {
  return {
    ...getDefaultExtensionState(),
    ...overrides,
    fieldVisibility: {
      ...getDefaultExtensionState().fieldVisibility,
      ...overrides.fieldVisibility,
    },
  };
}

export function makeSettings(
  overrides: Partial<UserSettings> & { defaultMode?: BookType } = {},
): UserSettings {
  const defaults = getDefaultUserSettings();
  return {
    ...defaults,
    ...overrides,
    thresholds: {
      ...defaults.thresholds,
      ...overrides.thresholds,
    },
    scoringWeights: {
      ...defaults.scoringWeights,
      ...overrides.scoringWeights,
    },
    fieldVisibility: {
      ...defaults.fieldVisibility,
      ...overrides.fieldVisibility,
    },
  };
}
