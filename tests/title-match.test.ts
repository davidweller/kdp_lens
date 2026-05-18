import { describe, it, expect } from 'vitest';
import { titleContainsKeyword } from '@/lib/title-match';

describe('titleContainsKeyword', () => {
  it('matches exact keyword case-insensitively', () => {
    expect(
      titleContainsKeyword('Cozy Mystery Village Murder', 'cozy mystery'),
    ).toBe(true);
  });

  it('ignores articles in keyword', () => {
    expect(titleContainsKeyword('Mystery Book', 'the mystery')).toBe(true);
  });

  it('returns false when keyword absent', () => {
    expect(titleContainsKeyword('Romance Novel', 'cozy mystery')).toBe(false);
  });
});
