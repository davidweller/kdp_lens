import { describe, expect, it } from 'vitest';
import { buildKeywordAnalysis } from '@/lib/analysis';
import { makeBooks, makeSettings } from './helpers/book';

describe('buildKeywordAnalysis', () => {
  it('calculates averages, medians, labels, flags, and thresholds from book data', () => {
    const books = makeBooks(3, (i) => ({
      bsr: [10_000, 30_000, 50_000][i],
      estimatedMonthlyRevenue: [700, 1_400, null][i],
      price: [5, 10, null][i],
      reviewCount: [500, 600, 700][i],
    }));

    const analysis = buildKeywordAnalysis({
      keyword: 'cozy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cozy+mystery',
      bookResults: books,
      resultCount: 331,
      titleMatchCount: 2,
      titleMatchSampleSize: 3,
      bsrSampleSize: 3,
    });

    expect(analysis.resultCount).toBe(331);
    expect(analysis.titleMatchCount).toBe(2);
    expect(analysis.medianBsr).toBe(30_000);
    expect(analysis.avgMonthlyRevenue).toBe(1_050);
    expect(analysis.avgPrice).toBe(7.5);
    expect(analysis.scoreLabel).toMatch(/Watchlist|Promising|Strong|Risky|Weak/);
    expect(analysis.flags.map((flag) => flag.id)).toContain('strong-demand');
    expect(analysis.thresholdsUsed.reviewCountMax).toBe(2_000);
  });

  it('uses custom settings for thresholds and BSR sample size', () => {
    const settings = makeSettings({
      thresholds: {
        ...makeSettings().thresholds,
        fiction: {
          ...makeSettings().thresholds.fiction,
          targetBsr: 20_000,
        },
      },
    });
    const books = makeBooks(5, (i) => ({
      bsr: [10_000, 30_000, 50_000, 70_000, 90_000][i],
    }));

    const analysis = buildKeywordAnalysis({
      keyword: 'custom thresholds',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=custom+thresholds',
      bookResults: books,
      resultCount: 5,
      titleMatchCount: 5,
      titleMatchSampleSize: 5,
      settings,
      bsrSampleSize: 2,
    });

    expect(analysis.thresholdsUsed.targetBsr).toBe(20_000);
    expect(analysis.medianBsr).toBe(20_000);
    expect(analysis.flags.map((flag) => flag.id)).toContain('weak-demand');
  });

  it('keeps unavailable average values as null', () => {
    const books = makeBooks(2, () => ({
      bsr: null,
      estimatedMonthlyRevenue: null,
      price: null,
    }));

    const analysis = buildKeywordAnalysis({
      keyword: 'missing data',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=missing+data',
      bookResults: books,
      resultCount: 2,
      titleMatchCount: 0,
      titleMatchSampleSize: 2,
    });

    expect(analysis.medianBsr).toBeNull();
    expect(analysis.avgMonthlyRevenue).toBeNull();
    expect(analysis.avgPrice).toBeNull();
    expect(analysis.flags.map((flag) => flag.id)).toContain('limited-bsr-data');
  });
});

describe('BSR sample', () => {
  it('uses the top N positions, so a rank arriving for book 7 cannot shift the median', async () => {
    const { buildKeywordAnalysis } = await import('@/lib/analysis');
    const { makeBook } = await import('./helpers/book');
    const { getDefaultUserSettings } = await import('@/lib/modes');
    const books = Array.from({ length: 10 }, (_, i) =>
      makeBook({ searchPosition: i + 1, bsr: i === 0 ? null : (i + 1) * 1000 }),
    );
    const build = () =>
      buildKeywordAnalysis({
        keyword: 'k', marketplace: 'uk', bookType: 'fiction', searchUrl: '',
        bookResults: books, resultCount: 100, titleMatchCount: 0, titleMatchSampleSize: 10,
        settings: getDefaultUserSettings(), bsrSampleSize: 5,
      });
    // Books 2-5 have ranks 2,000-5,000; book 1 has none.
    expect(build().medianBsr).toBe(3500);
    books[6].bsr = 1;
    expect(build().medianBsr).toBe(3500);
  });
});
