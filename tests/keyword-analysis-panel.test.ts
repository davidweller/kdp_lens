import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildKeywordAnalysis } from '@/lib/analysis';
import {
  headlineFor,
  renderAnalysisPanel,
  removeAnalysisPanel,
  showParseError,
  showToast,
} from '@/content/keyword-analysis-panel';
import { makeBooks, makeState } from './helpers/book';

describe('keyword analysis panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div data-component-type="s-search-results"></div>';
  });

  it('renders formatted analysis stats, score, flags, and save action', () => {
    const books = makeBooks(5, (i) => ({
      bsr: [10_000, 30_000, 50_000, 70_000, 90_000][i],
      estimatedMonthlyRevenue: [700, 1_400, 900, null, null][i],
      price: [5, 10, 7, null, null][i],
      reviewCount: [500, 600, 700, 800, 900][i],
    }));
    const analysis = buildKeywordAnalysis({
      keyword: 'cozy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cozy+mystery',
      bookResults: books,
      resultCount: 331,
      titleMatchCount: 4,
      titleMatchSampleSize: 5,
      bsrSampleSize: 5,
    });
    const onSave = vi.fn();

    renderAnalysisPanel(analysis, makeState(), {
      loading: false,
      onSave,
    });

    const panel = document.getElementById('kdp-keyword-analysis-panel');
    expect(panel?.textContent).toContain('Results331');
    expect(panel?.textContent).toContain('Title Match (page 1)4 / 5');
    expect(panel?.textContent).toContain('Median BSR (top 5)#50,000');
    expect(panel?.textContent).toContain('Avg Revenue / Mo (top 10)£1,000');
    expect(panel?.textContent).toContain('Avg Price (top 10)£7');
    expect(panel?.textContent).toContain('Complete · sales ranks from the top 5');
    expect(panel?.querySelector('.kdp-stat-partial')).toBeNull();
    expect(panel?.textContent).toContain('/100');
    expect(panel?.textContent).toContain('Strong Demand');
    const headline = panel?.querySelector('.kdp-headline');
    expect(headline?.tagName).toBe('P');
    expect(headline?.textContent).not.toBe('');
    expect(
      panel?.querySelector(
        '.score-weak, .score-risky, .score-watchlist, .score-promising, .score-strong',
      ),
    ).not.toBeNull();
    const save = panel?.querySelector<HTMLButtonElement>('.kdp-save-btn');
    expect(save?.disabled).toBe(false);
    save?.click();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('renders placeholders, skeletons, and parse errors for unavailable data', () => {
    renderAnalysisPanel(null, makeState(), { loading: true });
    expect(document.querySelectorAll('.kdp-skeleton')).toHaveLength(6);

    removeAnalysisPanel();
    renderAnalysisPanel(null, makeState(), { loading: false });
    expect(document.querySelectorAll('.kdp-stat-value')).toHaveLength(6);
    expect(
      Array.from(document.querySelectorAll('.kdp-stat-value')).every(
        (node) => node.textContent === '—',
      ),
    ).toBe(true);

    removeAnalysisPanel();
    showParseError();

    expect(document.querySelector('.kdp-error-banner')?.textContent).toBe(
      "Couldn't read this search. Amazon may still be loading results.",
    );
    expect(document.querySelector('.kdp-retry-btn')).toBeNull();
  });

  it('marks sales-rank stats provisional and shows progress while loading', () => {
    const analysis = buildKeywordAnalysis({
      keyword: 'cosy mystery',
      marketplace: 'us',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.com/s?k=cosy+mystery',
      bookResults: makeBooks(5, (i) => ({ bsr: i < 2 ? 88_416 : null, price: 12 })),
      resultCount: 50_000,
      titleMatchCount: 4,
      titleMatchSampleSize: 26,
      bsrSampleSize: 5,
    });

    renderAnalysisPanel(analysis, makeState(), {
      loading: true,
      progress: { done: 2, total: 5 },
      bsrSampleSize: 5,
      resultCountIsLowerBound: true,
    });

    const panel = document.getElementById('kdp-keyword-analysis-panel');
    expect(panel?.textContent).toContain('Fetching sales ranks 2 of 5…');
    expect(panel?.textContent).toContain('Results50,000+');
    expect(panel?.textContent).toContain('Median BSR (top 5)~#88,416');
    expect(panel?.textContent).toContain('Avg Price (top 10)$12');
    expect(panel?.querySelectorAll('.kdp-stat-partial').length).toBeGreaterThanOrEqual(2);
    const save = panel?.querySelector<HTMLButtonElement>('.kdp-save-btn');
    expect(save?.disabled).toBe(true);
    expect(save?.title).toBe('Available once all sales ranks have loaded');
  });

  it('updates the same panel in place as sales ranks arrive', () => {
    const books = makeBooks(5, (i) => ({ bsr: i < 2 ? 20_000 : null, reviewCount: 500 }));
    const build = () =>
      buildKeywordAnalysis({
        keyword: 'cosy mystery',
        marketplace: 'uk',
        bookType: 'fiction',
        searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
        bookResults: books,
        resultCount: 331,
        titleMatchCount: 4,
        titleMatchSampleSize: 5,
        bsrSampleSize: 5,
      });
    const onSave = vi.fn();

    renderAnalysisPanel(null, makeState(), { loading: true });
    const panel = document.getElementById('kdp-keyword-analysis-panel');
    expect(document.querySelectorAll('.kdp-skeleton')).toHaveLength(6);

    const partial = build();
    renderAnalysisPanel(partial, makeState(), { loading: true, progress: { done: 2, total: 5 } });
    const chip = document.querySelector('.kdp-flag');
    expect(document.getElementById('kdp-keyword-analysis-panel')).toBe(panel);
    expect(document.querySelectorAll('.kdp-skeleton')).toHaveLength(0);

    // Same flags again: the chip node is kept, so a hovered tooltip stays open.
    renderAnalysisPanel(partial, makeState(), { loading: true, progress: { done: 3, total: 5 } });
    expect(document.querySelector('.kdp-flag')).toBe(chip);
    expect(panel?.textContent).toContain('Fetching sales ranks 3 of 5…');

    books.forEach((b, i) => (b.bsr = 20_000 + i * 1_000));
    renderAnalysisPanel(build(), makeState(), { loading: false, onSave });
    expect(document.getElementById('kdp-keyword-analysis-panel')).toBe(panel);
    expect(document.querySelectorAll('#kdp-keyword-analysis-panel')).toHaveLength(1);
    expect(panel?.querySelector('.kdp-stat-partial')).toBeNull();

    const save = panel?.querySelector<HTMLButtonElement>('.kdp-save-btn');
    expect(save?.disabled).toBe(false);
    save?.click();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('shows values again after going back to placeholders', () => {
    const analysis = buildKeywordAnalysis({
      keyword: 'cosy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
      bookResults: makeBooks(5, (i) => ({ bsr: 10_000 * (i + 1), price: 9 })),
      resultCount: 331,
      titleMatchCount: 4,
      titleMatchSampleSize: 5,
      bsrSampleSize: 5,
    });
    renderAnalysisPanel(analysis, makeState(), { loading: false });
    renderAnalysisPanel(null, makeState(), { loading: true });
    renderAnalysisPanel(analysis, makeState(), { loading: false });

    expect(document.querySelectorAll('.kdp-skeleton')).toHaveLength(0);
    const panel = document.getElementById('kdp-keyword-analysis-panel');
    expect(panel?.textContent).toContain('Results331');
    expect(panel?.textContent).toContain('Avg Price (top 10)£9');
  });

  it('leads the headline with the score band, in the band colour', () => {
    expect(
      headlineFor({ scoreLabel: 'Risky', headlineSummary: 'Strong demand · low competition' }),
    ).toBe('Risky: strong demand · low competition');

    const analysis = buildKeywordAnalysis({
      keyword: 'cosy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
      bookResults: makeBooks(5, (i) => ({ bsr: 10_000 * (i + 1), reviewCount: 500 })),
      resultCount: 331,
      titleMatchCount: 4,
      titleMatchSampleSize: 5,
      bsrSampleSize: 5,
    });
    renderAnalysisPanel(analysis, makeState(), { loading: false });
    const headline = document.querySelector<HTMLElement>('.kdp-headline')!;
    expect(headline.textContent?.startsWith(`${analysis.scoreLabel}: `)).toBe(true);
    const score = document.querySelector<HTMLElement>(
      '.score-weak, .score-risky, .score-watchlist, .score-promising, .score-strong',
    )!;
    expect(headline.style.color).toBe(score.style.color);
  });

  it('switches book type from the panel header', () => {
    const onBookTypeChange = vi.fn();
    renderAnalysisPanel(null, makeState(), {
      loading: true,
      bookType: 'fiction',
      onBookTypeChange,
    });

    const buttons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.kdp-booktype-btn'),
    );
    expect(buttons.map((b) => b.textContent)).toEqual(['Fiction', 'Non-Fiction', 'Low-Content']);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);

    buttons[0].click();
    expect(onBookTypeChange).not.toHaveBeenCalled();
    buttons[2].click();
    expect(onBookTypeChange).toHaveBeenCalledWith('low-content');

    renderAnalysisPanel(null, makeState(), {
      loading: true,
      bookType: 'low-content',
      onBookTypeChange,
    });
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
  });

  it('explains the score with a breakdown whose parts add up to it', () => {
    const books = makeBooks(10, (i) => ({
      bsr: [8_000, 15_000, 40_000, 90_000, 150_000][i] ?? null,
      estimatedMonthlyRevenue: [2_000, 900, 300, null, null][i] ?? null,
      reviewCount: 300 + i * 50,
      publisherType: i % 2 ? 'indie' : 'traditional',
    }));
    const analysis = buildKeywordAnalysis({
      keyword: 'cosy mystery',
      marketplace: 'uk',
      bookType: 'low-content',
      searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
      bookResults: books,
      resultCount: 331,
      titleMatchCount: 4,
      titleMatchSampleSize: 10,
      bsrSampleSize: 5,
    });

    const sum = analysis.scoreBreakdown.reduce((total, part) => total + part.points, 0);
    expect(sum).toBe(analysis.opportunityScore);
    expect(analysis.scoreBreakdown.reduce((t, p) => t + p.max, 0)).toBe(100);
    expect(analysis.scoreBreakdown.find((p) => p.key === 'demandDepth')?.max).toBe(35);

    renderAnalysisPanel(analysis, makeState(), { loading: false });
    const why = document.querySelector<HTMLButtonElement>('.kdp-why-btn');
    const breakdown = document.querySelector<HTMLElement>('.kdp-breakdown');
    expect(why?.textContent).toBe(`Why ${analysis.opportunityScore}?`);
    expect(breakdown?.hidden).toBe(true);

    why?.click();
    expect(breakdown?.hidden).toBe(false);
    expect(why?.getAttribute('aria-expanded')).toBe('true');
    const rows = Array.from(document.querySelectorAll('.kdp-breakdown-row'));
    expect(rows).toHaveLength(6);
    expect(rows[0].textContent).toContain('Demand depth');
    expect(rows[0].textContent).toContain('/ 35');

    // Stays open when the panel updates.
    renderAnalysisPanel(analysis, makeState(), { loading: false });
    expect(document.querySelector<HTMLElement>('.kdp-breakdown')?.hidden).toBe(false);
  });

  it('makes flags keyboard-reachable and shows a dot legend', () => {
    const books = makeBooks(5, (i) => ({ bsr: 10_000 * (i + 1), reviewCount: 500 }));
    const analysis = buildKeywordAnalysis({
      keyword: 'cosy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
      bookResults: books,
      resultCount: 331,
      titleMatchCount: 4,
      titleMatchSampleSize: 5,
      bsrSampleSize: 5,
    });
    renderAnalysisPanel(analysis, makeState(), { loading: false });

    const flag = document.querySelector<HTMLButtonElement>('.kdp-flag');
    expect(flag?.tagName).toBe('BUTTON');
    expect(flag?.textContent).not.toContain('ⓘ');
    const tipId = flag?.getAttribute('aria-describedby');
    expect(document.getElementById(tipId!)?.getAttribute('role')).toBe('tooltip');

    expect(document.querySelector('.kdp-legend')?.textContent).toBe(
      'meets targetborderlinefalls shortno data',
    );
  });

  it('announces toasts and lets them be dismissed', () => {
    showToast('Saved "cosy mystery" (38/100)');
    const toast = document.querySelector('.kdp-toast');
    expect(toast?.getAttribute('role')).toBe('status');
    expect(toast?.getAttribute('aria-live')).toBe('polite');
    document.querySelector<HTMLButtonElement>('.kdp-toast-close')?.click();
    expect(document.querySelector('.kdp-toast')).toBeNull();
  });

  it('retries from the error banner and clears it when the panel renders', () => {
    const onRetry = vi.fn();
    showParseError(onRetry);
    showParseError(onRetry);
    expect(document.querySelectorAll('.kdp-error-banner')).toHaveLength(1);

    document.querySelector<HTMLButtonElement>('.kdp-retry-btn')?.click();
    expect(onRetry).toHaveBeenCalledTimes(1);

    renderAnalysisPanel(null, makeState(), { loading: true });
    expect(document.querySelector('.kdp-error-banner')).toBeNull();
  });

  it('does not render when keyword analysis is hidden', () => {
    renderAnalysisPanel(null, makeState({ fieldVisibility: { keywordAnalysis: false } }), {
      loading: true,
    });

    expect(document.getElementById('kdp-keyword-analysis-panel')).toBeNull();
  });
});
