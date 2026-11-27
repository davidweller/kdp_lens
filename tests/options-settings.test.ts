import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportKeywords, NumberField } from '@/options/options';
import { parseKeywordImport } from '@/lib/import-keywords';
import { getSavedKeywords, importSavedKeywords } from '@/lib/storage';
import type { SavedKeyword } from '@/lib/types';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function render(node: ReturnType<typeof createElement>): HTMLDivElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  act(() => createRoot(container).render(node));
  return container;
}

/** Sets an input's value the way React's onChange expects. */
function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function blur(input: HTMLInputElement): void {
  act(() => {
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
}

function saved(overrides: Partial<SavedKeyword> = {}): SavedKeyword {
  return {
    id: 'k1',
    keyword: 'cosy mystery',
    marketplace: 'uk',
    bookType: 'fiction',
    searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
    savedDate: '2026-11-01T12:00:00.000Z',
    opportunityScore: 60,
    scoreLabel: 'Watchlist',
    headlineSummary: 'Mixed',
    flags: [],
    notes: '',
    tags: [],
    lastAnalysedDate: '2026-11-01T12:00:00.000Z',
    ...overrides,
  };
}

describe('settings number fields', () => {
  it('does not save while typing, then saves a clamped value on blur', () => {
    const onCommit = vi.fn();
    const container = render(
      createElement(NumberField, { value: 50_000, min: 0, max: 100_000, onCommit }),
    );
    const input = container.querySelector('input')!;

    typeInto(input, '');
    typeInto(input, '25');
    expect(onCommit).not.toHaveBeenCalled();

    blur(input);
    expect(onCommit).toHaveBeenCalledWith(25);

    typeInto(input, '999999');
    blur(input);
    expect(onCommit).toHaveBeenLastCalledWith(100_000);
  });

  it('restores the old value when left empty', () => {
    const onCommit = vi.fn();
    const container = render(
      createElement(NumberField, { value: 5, min: 3, max: 5, onCommit }),
    );
    const input = container.querySelector('input')!;
    typeInto(input, '');
    blur(input);
    expect(onCommit).not.toHaveBeenCalled();
    expect(input.value).toBe('5');
  });
});

describe('keyword import', () => {
  it('rejects files that are not a keyword export', () => {
    expect(parseKeywordImport('not json')).toEqual({
      ok: false,
      error: "This file isn't valid JSON.",
    });
    expect(parseKeywordImport('{"a":1}').ok).toBe(false);
    expect(parseKeywordImport('[{"keyword":"x"}]')).toEqual({
      ok: false,
      error: 'No saved keywords found in this file.',
    });
  });

  it('keeps valid entries, skips broken ones and fills defaults', () => {
    const result = parseKeywordImport(
      JSON.stringify([
        { keyword: 'cosy mystery', marketplace: 'uk', bookType: 'fiction', searchUrl: 'u' },
        { keyword: 'bad', marketplace: 'de', bookType: 'fiction', searchUrl: 'u' },
      ]),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skipped).toBe(1);
    expect(result.keywords[0]).toMatchObject({
      keyword: 'cosy mystery',
      opportunityScore: 0,
      flags: [],
      tags: [],
    });
  });

  it('merges by keyword, keeping whichever was analysed last', async () => {
    const store: Record<string, unknown> = {
      savedKeywords: [saved(), saved({ id: 'k2', keyword: 'cat mystery' })],
    };
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (value: Record<string, unknown>) => Object.assign(store, value)),
        },
      },
    });

    const result = await importSavedKeywords(
      [
        saved({ id: 'other', opportunityScore: 80, lastAnalysedDate: '2026-11-20T00:00:00.000Z' }),
        saved({ id: 'old', keyword: 'cat mystery', opportunityScore: 10, lastAnalysedDate: '2026-01-01T00:00:00.000Z' }),
        saved({ id: 'k3', keyword: 'dog mystery' }),
      ],
      'merge',
    );

    expect(result).toEqual({ added: 1, updated: 1 });
    const list = await getSavedKeywords();
    expect(list).toHaveLength(3);
    expect(list.find((k) => k.keyword === 'cosy mystery')).toMatchObject({ id: 'k1', opportunityScore: 80 });
    expect(list.find((k) => k.keyword === 'cat mystery')?.opportunityScore).toBe(60);
  });
});

describe('import panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  async function chooseFile(container: HTMLElement, text: string): Promise<void> {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File([text], 'keywords.json', { type: 'application/json' });
    // jsdom's File has no text(); Chrome's does.
    Object.defineProperty(file, 'text', { value: async () => text });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  it('shows an error on the page for a bad file', async () => {
    const onImport = vi.fn();
    const container = render(createElement(ImportKeywords, { onImport, onDone: vi.fn() }));
    await chooseFile(container, 'oops');
    await vi.waitFor(() =>
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        "This file isn't valid JSON.",
      ),
    );
    expect(onImport).not.toHaveBeenCalled();
  });

  it('asks merge or replace, then reports the result', async () => {
    const onImport = vi.fn().mockResolvedValue({ added: 1, updated: 0 });
    const onDone = vi.fn();
    const container = render(createElement(ImportKeywords, { onImport, onDone }));
    await chooseFile(container, JSON.stringify([saved()]));

    await vi.waitFor(() => expect(container.textContent).toContain('Found 1 keyword'));
    const merge = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Merge with saved',
    )!;
    await act(async () => merge.click());

    expect(onImport).toHaveBeenCalledWith([expect.objectContaining({ keyword: 'cosy mystery' })], 'merge');
    expect(onDone).toHaveBeenCalledWith('Imported: 1 added, 0 updated.');
    expect(container.textContent).not.toContain('Found 1 keyword');
  });
});
