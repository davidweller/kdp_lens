import { describe, it, expect } from 'vitest';
import { generateFlags, buildHeadlineSummary } from '@/lib/flags';
import { makeBooks } from './helpers/book';

describe('generateFlags', () => {
  it('generates at least 3 flags', () => {
    const books = makeBooks(10, () => ({ bsr: 40_000, reviewCount: 500 }));
    const flags = generateFlags({
      bookResults: books,
      bsrSample: books.slice(0, 5),
      bookType: 'fiction',
      marketplace: 'uk',
    });
    expect(flags.length).toBeGreaterThanOrEqual(3);
  });

  it('warns about high review walls with formatted counts', () => {
    const books = makeBooks(10, () => ({
      bsr: 40_000,
      reviewCount: 43_000,
    }));

    const flags = generateFlags({
      bookResults: books,
      bsrSample: books.slice(0, 5),
      bookType: 'fiction',
      marketplace: 'uk',
    });

    expect(flags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'high-review-wall',
          tooltip: expect.stringContaining('43,000'),
        }),
      ]),
    );
  });

  it('uses a limited-data flag instead of demand certainty when BSR is missing', () => {
    const books = makeBooks(5, () => ({ bsr: null }));

    const flags = generateFlags({
      bookResults: books,
      bsrSample: books,
      bookType: 'fiction',
      marketplace: 'uk',
    });

    expect(flags.map((flag) => flag.id)).toContain('limited-bsr-data');
    expect(flags.map((flag) => flag.id)).not.toContain('weak-demand');
    expect(flags.map((flag) => flag.id)).not.toContain('no-sustained');
  });
});

describe('buildHeadlineSummary', () => {
  it('returns a non-empty summary', () => {
    const books = makeBooks(5, () => ({ bsr: 40_000 }));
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
