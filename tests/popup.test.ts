import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SavedView } from '@/popup/popup';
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
          focusTone: false,
          saved: [makeSavedKeyword()],
          sort: 'score',
          filter: 'all',
          onSort: vi.fn(),
          onFilter: vi.fn(),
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
      .querySelector<HTMLElement>('[role="button"]')
      ?.click();
    expect(onOpen).toHaveBeenCalledTimes(1);

    container
      .querySelector<HTMLButtonElement>('button[title="Re-analyze"]')
      ?.click();
    expect(onReanalyze).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
