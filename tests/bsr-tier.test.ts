import { describe, expect, it } from 'vitest';
import { bsrTier, describeBsr, salesPerDayLabel } from '@/lib/bsr-tier';
import { renderListingOverlay } from '@/content/listing-overlay';
import { makeBook, makeState } from './helpers/book';

describe('plain-language sales rank', () => {
  it('bands ranks into tiers at the documented cut-offs', () => {
    expect([999, 1_000, 9_999, 10_000, 49_999, 50_000, 199_999, 200_000].map(bsrTier)).toEqual([
      'Bestseller', 'Strong', 'Strong', 'Steady', 'Steady', 'Slow', 'Slow', 'Rare',
    ]);
  });

  it('turns the monthly sales estimate into a daily figure', () => {
    expect(salesPerDayLabel(42_300, 'uk')).toBe('≈7/day');
    expect(salesPerDayLabel(900_000, 'uk')).toBe('<1/day');
    expect(describeBsr(42_300, 'uk')).toBe('≈7/day · Steady');
  });

  it('shows the daily estimate and tier after the BSR on each book', () => {
    document.body.innerHTML =
      '<div data-component-type="s-search-result" data-asin="B000000001"><h2>Title</h2></div>';
    const resultEl = document.querySelector('[data-asin]')!;
    renderListingOverlay(resultEl, makeBook({ bsr: 42_300 }), makeState(), 'fiction', 'uk');

    const bsr = Array.from(document.querySelectorAll<HTMLElement>('.kdp-field')).find((f) =>
      f.textContent?.startsWith('BSR'),
    );
    expect(bsr?.textContent).toMatch(/^BSR: #42,300 \(≈7\/day · Steady\)/);
    expect(bsr?.title).toContain('about 7 sales a day');
  });

  it('says why each coloured value got its colour, not by colour alone', () => {
    document.body.innerHTML =
      '<div data-component-type="s-search-result" data-asin="B000000001"><h2>Title</h2></div>';
    const resultEl = document.querySelector('[data-asin]')!;
    renderListingOverlay(
      resultEl,
      makeBook({ bsr: 42_300, reviewCount: 50_000, publisherType: 'indie' }),
      makeState(),
      'fiction',
      'uk',
    );

    const fields = Array.from(document.querySelectorAll<HTMLElement>('.kdp-field'));
    const byLabel = (label: string) => fields.find((f) => f.textContent?.startsWith(label));
    const bsr = byLabel('BSR');
    const reviews = byLabel('Reviews');
    const publisher = byLabel('Publisher');

    expect(bsr?.querySelector('.kdp-sr')?.textContent).toMatch(/\((meets target|borderline|falls short)\)/);
    expect(bsr?.title.split('\n')[0]).toMatch(/target/);
    expect(reviews?.querySelector('.kdp-sr')?.textContent).toBe(' (falls short)');
    expect(reviews?.title).toMatch(/^Falls short: over [\d,]+, a high review wall$/);
    expect(publisher?.title).toBe(
      'Meets target: independently published, so self-publishers can rank here',
    );
  });
});

describe('top-3 sales target', () => {
  it('uses the third-best rank among the sampled books', async () => {
    const { topThreeTarget } = await import('@/lib/bsr-tier');
    const books = [40_000, 2_000, null, 9_000, 4_000, 1_000].map((bsr) => makeBook({ bsr }));
    // First five ranked: 40k, 2k, 9k, 4k, 1k -> sorted 1k, 2k, 4k -> third is 4,000.
    expect(topThreeTarget(books, 'uk', 5)).toEqual({ bsr: 4_000, perDay: '≈50/day' });
    expect(topThreeTarget(books.slice(0, 2), 'uk')).toBeNull();
  });

  it('shows the target in the panel once sales ranks have loaded', async () => {
    const { buildKeywordAnalysis } = await import('@/lib/analysis');
    const { renderAnalysisPanel } = await import('@/content/keyword-analysis-panel');
    const { makeBooks } = await import('./helpers/book');
    document.body.innerHTML = '<div data-component-type="s-search-results"></div>';
    const analysis = buildKeywordAnalysis({
      keyword: 'cosy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
      bookResults: makeBooks(5, (i) => ({ bsr: [1_000, 2_000, 4_000, 9_000, 40_000][i] })),
      resultCount: 331,
      titleMatchCount: 4,
      titleMatchSampleSize: 5,
      bsrSampleSize: 5,
    });

    renderAnalysisPanel(analysis, makeState(), { loading: true });
    expect(document.querySelector<HTMLElement>('.kdp-target')?.hidden).toBe(true);

    renderAnalysisPanel(analysis, makeState(), { loading: false });
    const target = document.querySelector<HTMLElement>('.kdp-target');
    expect(target?.hidden).toBe(false);
    expect(target?.textContent).toBe('To match the top 3: ≈50 sales/day (BSR #4,000 or better)');
  });
});

describe('top sales band', () => {
  it('shows ranks inside the top band as a floor, not an estimate', async () => {
    const { salesPerDayLabel } = await import('@/lib/bsr-tier');
    expect(salesPerDayLabel(23, 'uk')).toBe('100+/day');
    expect(salesPerDayLabel(4000, 'uk')).toBe('≈50/day');
  });

  it('says "over" in the strip tooltip for the top band', async () => {
    const { renderListingOverlay } = await import('@/content/listing-overlay');
    const { makeBook, makeState } = await import('./helpers/book');
    document.body.innerHTML = '<div><h2>T</h2></div>';
    renderListingOverlay(document.querySelector('div')!, makeBook({ bsr: 23 }), makeState(), 'fiction', 'uk');
    const bsr = Array.from(document.querySelectorAll<HTMLElement>('.kdp-field')).find((f) => f.textContent?.startsWith('BSR'));
    expect(bsr?.title).toContain('over 100 sales a day');
  });
});
