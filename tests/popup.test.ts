import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_FILTERS, SavedView, filteredSaved, type SavedFilters } from '@/popup/popup';
import type { SavedKeyword } from '@/lib/types';

function makeSavedKeyword(): SavedKeyword {
  return {
    id: 'saved-1',
    keyword: 'bold and easy animal coloring book for kids',
    marketplace: 'uk',
    bookType: 'low-content',
    searchUrl:
      'https://www.amazon.co.uk/s?k=bold+and+easy+animal+coloring+book+for+kids',
    savedDate: '2026-05-25T12:00:00.000Z',
    opportunityScore: 92,
    scoreLabel: 'Strong',
    headlineSummary: 'Excellent opportunity',
    flags: [],
    notes: '',
    tags: [],
    lastAnalysedDate: '2026-05-25T12:00:00.000Z',
  };
}

describe('popup saved keywords view', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('opens a saved keyword from the row while keeping action buttons separate', () => {
    const onOpen = vi.fn();
    const onReanalyze = vi.fn();

    act(() => {
      root.render(
        createElement(SavedView, {
          saved: [makeSavedKeyword()],
          sort: 'score',
          onSort: vi.fn(),
          onBack: vi.fn(),
          onDelete: vi.fn(),
          onReanalyze,
          onOpen,
          onClearAll: vi.fn(),
          onExport: vi.fn(),
          deleteConfirm: null,
          onDeleteConfirm: vi.fn(),
        }),
      );
    });

    container
      .querySelector<HTMLButtonElement>('button[title^="Open the"]')
      ?.click();
    expect(onOpen).toHaveBeenCalledTimes(1);

    container
      .querySelector<HTMLButtonElement>('button[title="Re-analyse"]')
      ?.click();
    expect(onReanalyze).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('shows unscored keywords as not analysed, with an Analyse button', () => {
    const onReanalyze = vi.fn();
    const unscored: SavedKeyword = {
      ...makeSavedKeyword(),
      id: 'saved-2',
      opportunityScore: 0,
      scoreLabel: 'Weak',
      headlineSummary: 'Saved without analysis',
    };

    act(() => {
      root.render(
        createElement(SavedView, {
          saved: [unscored],
          sort: 'score',
          onSort: vi.fn(),
          onBack: vi.fn(),
          onDelete: vi.fn(),
          onReanalyze,
          onOpen: vi.fn(),
          onClearAll: vi.fn(),
          onExport: vi.fn(),
          deleteConfirm: null,
          onDeleteConfirm: vi.fn(),
        }),
      );
    });

    expect(container.textContent).toContain('Not analysed yet');
    expect(container.querySelector('.bg-red-500')).toBeNull();
    const analyse = container.querySelector<HTMLButtonElement>('button[title="Analyse"]');
    expect(analyse?.textContent).toBe('Analyse');
    analyse?.click();
    expect(onReanalyze).toHaveBeenCalledTimes(1);
  });

  it('sorts unscored keywords after scored ones', () => {
    const scored = { ...makeSavedKeyword(), id: 'a', opportunityScore: 20 };
    const unscored = {
      ...makeSavedKeyword(),
      id: 'b',
      opportunityScore: 0,
      headlineSummary: 'Saved without analysis',
    };
    expect(filteredSaved([unscored, scored], 'score').map((k) => k.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('saved keywords filters, export and notes', () => {
  const base = makeSavedKeyword();
  const list = [
    { ...base, id: 'a', keyword: 'cosy mystery', marketplace: 'uk' as const, bookType: 'fiction' as const },
    { ...base, id: 'b', keyword: 'dot marker book', marketplace: 'us' as const, bookType: 'low-content' as const },
    { ...base, id: 'c', keyword: 'cat mystery', marketplace: 'uk' as const, bookType: 'fiction' as const, notes: 'try a series' },
  ];

  it('filters by marketplace, book type and text in keywords or notes', () => {
    const ids = (f: Partial<SavedFilters>) =>
      filteredSaved(list, 'alpha', { ...NO_FILTERS, ...f }).map((k) => k.id);
    expect(ids({ marketplace: 'uk' })).toEqual(['c', 'a']);
    expect(ids({ bookType: 'low-content' })).toEqual(['b']);
    expect(ids({ marketplace: 'uk', query: 'series' })).toEqual(['c']);
    expect(ids({ marketplace: 'us', bookType: 'fiction' })).toEqual([]);
  });

  it('exports only what is shown and saves notes on blur', () => {
    const onExport = vi.fn();
    const onNotes = vi.fn();
    const shown = filteredSaved(list, 'alpha', { ...NO_FILTERS, marketplace: 'uk' });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() =>
      root.render(
        createElement(SavedView, {
          saved: shown,
          total: list.length,
          sort: 'alpha',
          filters: { ...NO_FILTERS, marketplace: 'uk' },
          onSort: vi.fn(),
          onFilters: vi.fn(),
          onBack: vi.fn(),
          onDelete: vi.fn(),
          onReanalyze: vi.fn(),
          onOpen: vi.fn(),
          onNotes,
          onClearAll: vi.fn(),
          onExport,
          deleteConfirm: null,
          onDeleteConfirm: vi.fn(),
        }),
      ),
    );

    expect(container.textContent).toContain('2 of 3');
    const exportBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.startsWith('Export'),
    )!;
    expect(exportBtn.textContent).toBe('Export 2 shown');
    act(() => exportBtn.click());
    expect(onExport).toHaveBeenCalledWith(shown);

    // No separate "open" button any more: the keyword itself opens the search.
    expect(container.querySelector('button[title="Open"]')).toBeNull();

    const notes = container.querySelector<HTMLInputElement>('input[aria-label="Notes for cosy mystery"]')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      setter.call(notes, 'check KU share');
      notes.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onNotes).not.toHaveBeenCalled();
    act(() => {
      notes.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    expect(onNotes).toHaveBeenCalledWith('a', 'check KU share');
    act(() => root.unmount());
  });
});
