import { describe, expect, it } from 'vitest';
import { ageLabel, describeAge, isPreorder, reviewsPerMonth } from '@/lib/book-age';
import { calculateOpportunityScore } from '@/lib/scoring';
import { renderListingOverlay } from '@/content/listing-overlay';
import { makeBook, makeBooks, makeState } from './helpers/book';

const NOW = new Date('2026-11-27T12:00:00Z').getTime();

describe('book age', () => {
  it('describes age and review pace', () => {
    expect(describeAge('2026-03-27', 112, NOW)).toBe('Published 8 mo ago · ≈14 reviews/mo');
    expect(describeAge('2026-11-24', 3, NOW)).toBe('Published this week');
    expect(describeAge('2023-07-01', 40, NOW)).toBe('Published 3 yr 4 mo ago · ≈1 reviews/mo');
    expect(ageLabel('2026-11-01', NOW)).toBe('3 wk');
    expect(reviewsPerMonth(null, '2026-03-27', NOW)).toBeNull();
    expect(reviewsPerMonth(5, '2026-11-10', NOW)).toBeNull();
  });

  it('labels future dates as pre-orders', () => {
    expect(isPreorder('2026-12-15', NOW)).toBe(true);
    expect(describeAge('2026-12-15', 4_100, NOW)).toBe('Pre-order · out Dec 2026');
  });

  it('shows age on each book with the full date in the tooltip', () => {
    document.body.innerHTML =
      '<div data-component-type="s-search-result" data-asin="B000000001"><h2>Title</h2></div>';
    const resultEl = document.querySelector('[data-asin]')!;
    renderListingOverlay(
      resultEl,
      makeBook({ publicationDate: '2099-12-15' }),
      makeState(),
      'fiction',
      'uk',
    );
    const field = Array.from(document.querySelectorAll<HTMLElement>('.kdp-field')).find((f) =>
      f.textContent?.startsWith('Pre-order'),
    );
    expect(field?.textContent).toBe('Pre-order · out Dec 2099');
    expect(field?.title).toBe('Publication date: 15 December 2099');
  });

  it('does not count pre-orders as recent winners', () => {
    const future = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
    const past = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
    const score = (date: string) => {
      const books = makeBooks(5, () => ({ bsr: 5_000, publicationDate: date }));
      return calculateOpportunityScore({
        bookResults: books,
        bookType: 'fiction',
        marketplace: 'uk',
        bsrSample: books,
      });
    };
    expect(score(future)).toBeLessThan(score(past));
  });
});
