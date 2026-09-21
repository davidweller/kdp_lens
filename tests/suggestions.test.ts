import { describe, expect, it } from 'vitest';
import {
  buildSuggestionPrefixes,
  groupSuggestions,
  mergeSuggestions,
} from '@/lib/suggestions';

describe('suggestion helpers', () => {
  it('builds controlled prefixes for direct and inserted autosuggest variants', () => {
    expect(buildSuggestionPrefixes('bold and easy coloring book')).toEqual([
      'bold and easy coloring book',
      'bold',
      'bold and',
      'bold and easy',
      'bold and easy coloring',
    ]);
  });

  it('normalizes, dedupes, and removes the seed keyword', () => {
    expect(
      mergeSuggestions('bold and easy coloring book', [
        ' bold and easy coloring book ',
        'bold and easy coloring book for kids',
        'Bold and easy coloring book for kids',
        'bold and easy animal coloring book',
      ]),
    ).toEqual([
      'bold and easy coloring book for kids',
      'bold and easy animal coloring book',
    ]);
  });

  it('groups direct expansions separately from before and inserted variants', () => {
    const grouped = groupSuggestions('bold and easy coloring book', [
      'bold and easy coloring book for kids',
      'easy bold and easy coloring book',
      'bold and easy animal coloring book',
      'animal coloring pages',
    ]);

    expect(grouped.expansions).toEqual(['bold and easy coloring book for kids']);
    expect(grouped.beforeAndInserted).toEqual([
      'easy bold and easy coloring book',
      'bold and easy animal coloring book',
    ]);
    expect(grouped.other).toEqual(['animal coloring pages']);
  });
});
