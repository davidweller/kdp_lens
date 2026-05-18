import { describe, it, expect } from 'vitest';
import { generateFlags, buildHeadlineSummary } from '@/lib/flags';
import type { BookResult } from '@/lib/types';

function mockBook(pos: number, bsr: number): BookResult {
  return {
    title: 'Test',
    author: 'A',
    asin: `B${pos}`,
    searchPosition: pos,
    bsr,
    reviewCount: 150,
    starRating: 4,
    price: 10,
    currency: 'GBP',
    publicationDate: new Date().toISOString().slice(0, 10),
    publisher: 'Independently published',
    publisherType: 'indie',
    categories: [],
    estimatedMonthlySales: 50,
    estimatedMonthlyRevenue: 500,
    productUrl: 'https://example.com',
    hasExactTitleMatch: true,
  };
}

describe('generateFlags', () => {
  it('generates at least 3 flags', () => {
    const books = Array.from({ length: 10 }, (_, i) => mockBook(i + 1, 40_000));
    const flags = generateFlags({
      bookResults: books,
      bsrSample: books.slice(0, 5),
      bookType: 'fiction',
      marketplace: 'uk',
    });
    expect(flags.length).toBeGreaterThanOrEqual(3);
  });
});

describe('buildHeadlineSummary', () => {
  it('returns a non-empty summary', () => {
    const books = Array.from({ length: 5 }, (_, i) => mockBook(i + 1, 40_000));
    const flags = generateFlags({
      bookResults: books,
      bsrSample: books.slice(0, 5),
      bookType: 'fiction',
      marketplace: 'uk',
    });
    const { summary } = buildHeadlineSummary(flags);
    expect(summary.length).toBeGreaterThan(0);
  });
});
