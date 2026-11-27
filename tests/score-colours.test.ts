import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { SCORE_COLOURS, getScoreColour, getScoreLabel } from '@/lib/score-utils';
import { buildKeywordAnalysis } from '@/lib/analysis';
import { renderAnalysisPanel } from '@/content/keyword-analysis-panel';
import { SavedView } from '@/popup/popup';
import type { SavedKeyword } from '@/lib/types';
import { makeBooks, makeState } from './helpers/book';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

describe('score colours', () => {
  it('has five distinct bands that read on white (at least 3:1 contrast)', () => {
    const colours = Object.values(SCORE_COLOURS);
    expect(new Set(colours).size).toBe(5);
    for (const hex of colours) {
      expect(1.05 / (luminance(hex) + 0.05)).toBeGreaterThanOrEqual(3);
    }
  });

  it('maps scores to bands at the documented boundaries', () => {
    expect([0, 39, 40, 59, 60, 74, 75, 84, 85, 100].map(getScoreLabel)).toEqual([
      'Weak', 'Weak', 'Risky', 'Risky', 'Watchlist', 'Watchlist',
      'Promising', 'Promising', 'Strong', 'Strong',
    ]);
  });

  it('uses the same colour for a score in the page panel and the popup', () => {
    document.body.innerHTML = '<div data-component-type="s-search-results"></div>';
    const analysis = buildKeywordAnalysis({
      keyword: 'cosy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
      bookResults: makeBooks(5, (i) => ({ bsr: 10_000 * (i + 1), reviewCount: 500 })),
      resultCount: 100,
      titleMatchCount: 3,
      titleMatchSampleSize: 5,
    });
    renderAnalysisPanel(analysis, makeState(), { loading: false });
    const expected = rgb(getScoreColour(analysis.opportunityScore));
    const panelScore = document.querySelector<HTMLElement>(
      '.score-weak, .score-risky, .score-watchlist, .score-promising, .score-strong',
    );
    expect(panelScore?.style.color).toBe(expected);

    const saved: SavedKeyword = {
      id: 's1',
      keyword: 'cosy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: analysis.searchUrl,
      savedDate: '2026-11-26T12:00:00.000Z',
      opportunityScore: analysis.opportunityScore,
      scoreLabel: analysis.scoreLabel,
      headlineSummary: analysis.headlineSummary,
      flags: analysis.flags,
      notes: '',
      tags: [],
      lastAnalysedDate: '2026-11-26T12:00:00.000Z',
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    act(() =>
      createRoot(container).render(
        createElement(SavedView, {
          saved: [saved],
          sort: 'score',
          onSort: vi.fn(),
          onBack: vi.fn(),
          onDelete: vi.fn(),
          onReanalyze: vi.fn(),
          onOpen: vi.fn(),
          onClearAll: vi.fn(),
          onExport: vi.fn(),
          deleteConfirm: null,
          onDeleteConfirm: vi.fn(),
        }),
      ),
    );
    const popupScore = container.querySelector<HTMLElement>('[data-score-band]');
    expect(popupScore?.style.backgroundColor).toBe(expected);
  });
});
