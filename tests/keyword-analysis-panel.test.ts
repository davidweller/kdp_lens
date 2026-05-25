import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildKeywordAnalysis } from '@/lib/analysis';
import {
  renderAnalysisPanel,
  removeAnalysisPanel,
  showParseError,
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
    expect(panel?.textContent).toContain('Title Match4 / 5');
    expect(panel?.textContent).toContain('Median BSR#50,000');
    expect(panel?.textContent).toContain('Avg Revenue / Mo£1,000');
    expect(panel?.textContent).toContain('Avg Price£7');
    expect(panel?.textContent).toContain('/100');
    expect(panel?.textContent).toContain('Strong Demand');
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
      "Couldn't read this search. Refresh, or report this query to help us improve.",
    );
  });

  it('does not render when keyword analysis is hidden', () => {
    renderAnalysisPanel(null, makeState({ fieldVisibility: { keywordAnalysis: false } }), {
      loading: true,
    });

    expect(document.getElementById('kdp-keyword-analysis-panel')).toBeNull();
  });
});
