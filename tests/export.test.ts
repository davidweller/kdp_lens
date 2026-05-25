import { describe, expect, it } from 'vitest';
import { exportKeywordsToCsv } from '@/lib/export';
import type { SavedKeyword } from '@/lib/types';

describe('keyword export', () => {
  it('exports saved keyword summaries with CSV escaping', () => {
    const keyword: SavedKeyword = {
      id: 'saved-1',
      keyword: 'cozy mystery, village',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cozy+mystery',
      savedDate: '2026-05-25T12:00:00.000Z',
      opportunityScore: 76,
      scoreLabel: 'Promising',
      headlineSummary: 'Strong demand "with caveats"',
      flags: [
        {
          id: 'strong-demand',
          label: 'Strong Demand',
          tone: 'positive',
          tooltip: 'Three books are selling.',
        },
      ],
      notes: 'Check reviews before publishing',
      tags: [],
      lastAnalysedDate: '2026-05-25T13:00:00.000Z',
    };

    const csv = exportKeywordsToCsv([keyword]);

    expect(csv.split('\n')[0]).toBe(
      'keyword,marketplace,bookType,score,label,headlineSummary,flags,searchUrl,dateSaved,lastAnalysedDate,notes',
    );
    expect(csv).toContain('"cozy mystery, village"');
    expect(csv).toContain('"Strong demand ""with caveats"""');
    expect(csv).toContain('Strong Demand');
    expect(csv).toContain('76');
  });
});
