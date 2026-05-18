import { describe, it, expect } from 'vitest';
import { calculateOpportunityScore } from '@/lib/scoring';
import type { BookResult } from '@/lib/types';

function mockBook(overrides: Partial<BookResult> & { searchPosition: number }): BookResult {
  return {
    title: 'Test Book',
    author: 'Author',
    asin: `B0TEST${overrides.searchPosition}`,
    bsr: 50_000,
    reviewCount: 100,
    starRating: 4.5,
    price: 9.99,
    currency: 'GBP',
    publicationDate: new Date().toISOString().slice(0, 10),
    publisher: 'Independently published',
    publisherType: 'indie',
    categories: [],
    estimatedMonthlySales: 100,
    estimatedMonthlyRevenue: 700,
    productUrl: 'https://www.amazon.co.uk/dp/B0TEST',
    hasExactTitleMatch: true,
    ...overrides,
  };
}

describe('calculateOpportunityScore', () => {
  it('returns a score between 0 and 100', () => {
    const books = Array.from({ length: 10 }, (_, i) =>
      mockBook({ searchPosition: i + 1 }),
    );
    const score = calculateOpportunityScore({
      bookResults: books,
      bookType: 'fiction',
      marketplace: 'uk',
      bsrSample: books.slice(0, 5),
    });
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('scores lower with weak demand', () => {
    const weak = Array.from({ length: 5 }, (_, i) =>
      mockBook({ searchPosition: i + 1, bsr: 500_000, estimatedMonthlyRevenue: 10 }),
    );
    const strong = Array.from({ length: 5 }, (_, i) =>
      mockBook({ searchPosition: i + 1, bsr: 30_000, estimatedMonthlyRevenue: 900 }),
    );
    const weakScore = calculateOpportunityScore({
      bookResults: weak,
      bookType: 'fiction',
      marketplace: 'uk',
      bsrSample: weak,
    });
    const strongScore = calculateOpportunityScore({
      bookResults: strong,
      bookType: 'fiction',
      marketplace: 'uk',
      bsrSample: strong,
    });
    expect(strongScore).toBeGreaterThan(weakScore);
  });
});
