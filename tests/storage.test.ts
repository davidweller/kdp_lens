import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSavedKeywords, saveKeyword, setKeywordNotes } from '@/lib/storage';
import type { SavedKeyword } from '@/lib/types';

function makeSaved(overrides: Partial<SavedKeyword> = {}): SavedKeyword {
  return {
    id: 'saved-1',
    keyword: 'cozy mystery',
    marketplace: 'uk',
    bookType: 'fiction',
    searchUrl: 'https://www.amazon.co.uk/s?k=cozy+mystery',
    savedDate: '2026-05-25T12:00:00.000Z',
    opportunityScore: 76,
    scoreLabel: 'Promising',
    headlineSummary: 'Solid opportunity',
    flags: [],
    notes: '',
    tags: [],
    lastAnalysedDate: '2026-05-25T12:00:00.000Z',
    ...overrides,
  };
}

describe('keyword storage', () => {
  let store: Record<string, unknown>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: store[key] })),
          set: vi.fn(async (value: Record<string, unknown>) => {
            Object.assign(store, value);
          }),
        },
        onChanged: {
          addListener: vi.fn(),
          removeListener: vi.fn(),
        },
      },
    });
  });

  it('upserts duplicate saved keywords by normalized keyword, marketplace, and book type', async () => {
    await saveKeyword(
      makeSaved({
        id: 'first-id',
        savedDate: '2026-05-25T12:00:00.000Z',
        opportunityScore: 48,
        scoreLabel: 'Risky',
      }),
    );
    await saveKeyword(
      makeSaved({
        id: 'second-id',
        keyword: ' Cozy   Mystery ',
        savedDate: '2026-05-25T13:00:00.000Z',
        opportunityScore: 82,
        scoreLabel: 'Promising',
        lastAnalysedDate: '2026-05-25T13:00:00.000Z',
      }),
    );

    const saved = await getSavedKeywords();

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      id: 'first-id',
      savedDate: '2026-05-25T12:00:00.000Z',
      opportunityScore: 82,
      scoreLabel: 'Promising',
      lastAnalysedDate: '2026-05-25T13:00:00.000Z',
    });
  });

  it('does not let an unanalysed suggestion save overwrite an analysed record', async () => {
    await saveKeyword(
      makeSaved({
        notes: 'Keep this note',
        tags: ['priority'],
        opportunityScore: 92,
        scoreLabel: 'Strong',
        headlineSummary: 'Excellent niche',
        lastAnalysedDate: '2026-05-25T14:00:00.000Z',
      }),
    );
    await saveKeyword(
      makeSaved({
        id: 'suggestion-id',
        opportunityScore: 0,
        scoreLabel: 'Weak',
        headlineSummary: 'Saved without analysis',
        notes: '',
        tags: [],
        lastAnalysedDate: '2026-05-25T15:00:00.000Z',
      }),
    );

    const saved = await getSavedKeywords();

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      id: 'saved-1',
      opportunityScore: 92,
      scoreLabel: 'Strong',
      headlineSummary: 'Excellent niche',
      notes: 'Keep this note',
      tags: ['priority'],
      lastAnalysedDate: '2026-05-25T14:00:00.000Z',
    });
  });

  it('sets and clears notes on a saved keyword', async () => {
    await saveKeyword(makeSaved({ notes: 'old note' }));
    await setKeywordNotes('saved-1', 'new note');
    expect((await getSavedKeywords())[0].notes).toBe('new note');
    await setKeywordNotes('saved-1', '');
    expect((await getSavedKeywords())[0].notes).toBe('');
  });
});
