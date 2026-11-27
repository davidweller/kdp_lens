import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HISTORY_LIMIT, appendScore, historyOf, scoreChange } from '@/lib/score-history';
import { getSavedKeywords, saveKeyword } from '@/lib/storage';
import { exportKeywordsToCsv } from '@/lib/export';
import { ScoreTrend } from '@/popup/popup';
import type { SavedKeyword } from '@/lib/types';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function saved(overrides: Partial<SavedKeyword> = {}): SavedKeyword {
  return {
    id: 'k1',
    keyword: 'cosy mystery',
    marketplace: 'uk',
    bookType: 'fiction',
    searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
    savedDate: '2026-10-01T12:00:00.000Z',
    opportunityScore: 57,
    scoreLabel: 'Risky',
    headlineSummary: 'Mixed',
    flags: [],
    notes: '',
    tags: [],
    lastAnalysedDate: '2026-10-01T12:00:00.000Z',
    ...overrides,
  };
}

describe('score history', () => {
  let store: Record<string, unknown>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (value: Record<string, unknown>) => Object.assign(store, value)),
        },
      },
    });
  });

  it('starts older records from their current score', () => {
    expect(historyOf(saved())).toEqual([{ date: '2026-10-01T12:00:00.000Z', score: 57 }]);
    expect(historyOf(saved({ opportunityScore: 0, headlineSummary: 'Saved without analysis' }))).toEqual([]);
  });

  it('caps history and skips exact repeats', () => {
    let history = historyOf(saved());
    history = appendScore(history, history[0]);
    expect(history).toHaveLength(1);
    for (let i = 0; i < 30; i++) history = appendScore(history, { date: `2026-11-${10 + i}`, score: i });
    expect(history).toHaveLength(HISTORY_LIMIT);
    expect(history[history.length - 1].score).toBe(29);
  });

  it('records each re-analysis and reports the change', async () => {
    await saveKeyword(saved());
    await saveKeyword(saved({ opportunityScore: 62, lastAnalysedDate: '2026-11-01T12:00:00.000Z' }));
    await saveKeyword(saved({ opportunityScore: 59, lastAnalysedDate: '2026-11-20T12:00:00.000Z' }));

    const [k] = await getSavedKeywords();
    expect(historyOf(k).map((p) => p.score)).toEqual([57, 62, 59]);
    expect(scoreChange(k)).toBe(-3);
    expect(exportKeywordsToCsv([k]).split('\n')[1]).toContain(',59,62,Risky,');
  });

  it('shows the change and a sparkline in the saved list', () => {
    const k = saved({
      opportunityScore: 62,
      history: [
        { date: '2026-10-01T12:00:00.000Z', score: 57 },
        { date: '2026-11-01T12:00:00.000Z', score: 62 },
      ],
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    act(() => createRoot(container).render(createElement(ScoreTrend, { keyword: k })));
    expect(container.textContent).toContain('▲5');
    expect(container.textContent).toContain('2 checks');
    expect(container.querySelector('polyline')).not.toBeNull();
    expect(container.querySelector('p')?.title).toBe('1 Oct 2026: 57\n1 Nov 2026: 62');
  });
});

describe('saved keyword covers', () => {
  it('keeps the cover across re-analyses and shows it in the list', async () => {
    const store: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (value: Record<string, unknown>) => Object.assign(store, value)),
        },
      },
    });
    await saveKeyword(saved({ coverUrl: 'https://m.media-amazon.com/a.jpg' }));
    await saveKeyword(saved({ opportunityScore: 60, lastAnalysedDate: '2026-11-02T00:00:00.000Z' }));
    const [k] = await getSavedKeywords();
    expect(k.coverUrl).toBe('https://m.media-amazon.com/a.jpg');

    const { SavedView } = await import('@/popup/popup');
    const container = document.createElement('div');
    document.body.appendChild(container);
    act(() =>
      createRoot(container).render(
        createElement(SavedView, {
          saved: [k],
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
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://m.media-amazon.com/a.jpg');
  });
});
