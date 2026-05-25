import { beforeEach, describe, expect, it } from 'vitest';
import { findResultElementByAsin, renderListingOverlay } from '@/content/listing-overlay';
import { makeBook, makeState } from './helpers/book';

describe('renderListingOverlay', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders formatted source and derived fields with threshold classes', () => {
    const resultEl = document.createElement('div');
    resultEl.innerHTML = '<h2><span>Book title</span></h2>';
    document.body.appendChild(resultEl);
    const book = makeBook({
      bsr: 12_345,
      reviewCount: 1_234,
      publicationDate: '2025-03-27',
      publisherType: 'indie',
      categories: ['Romantic Fantasy', 'Books'],
      estimatedMonthlyRevenue: 1_234.56,
      asin: 'B09METAL01',
    });

    renderListingOverlay(resultEl, book, makeState(), 'fiction', 'uk');

    const overlay = document.querySelector('.kdp-overlay');
    expect(overlay?.textContent).toContain('BSR: #12,345');
    expect(overlay?.textContent).toContain('Reviews: 1,234');
    expect(overlay?.textContent).toContain('Published: Mar 2025');
    expect(overlay?.textContent).toContain('Publisher: Indie');
    expect(overlay?.textContent).toContain('Category: Romantic Fantasy');
    expect(overlay?.textContent).toContain('Est. revenue: £1,235/mo');
    expect(overlay?.textContent).toContain('ASIN: B09METAL01');
    expect(
      Array.from(document.querySelectorAll('.kdp-field')).some((node) =>
        node.classList.contains('kdp-dot-green'),
      ),
    ).toBe(true);
    expect(
      Array.from(document.querySelectorAll('.kdp-field')).find((node) =>
        node.textContent?.startsWith('Category:'),
      )?.getAttribute('title'),
    ).toBe('Romantic Fantasy › Books');
  });

  it('renders unavailable key values as placeholders and respects visibility', () => {
    const resultEl = document.createElement('div');
    resultEl.innerHTML = '<h2><span>Book title</span></h2>';
    document.body.appendChild(resultEl);
    const book = makeBook({
      bsr: null,
      reviewCount: null,
      publicationDate: null,
      categories: [],
      estimatedMonthlyRevenue: null,
    });

    renderListingOverlay(
      resultEl,
      book,
      makeState({ fieldVisibility: { asin: false } }),
      'fiction',
      'uk',
    );

    const overlayText = document.querySelector('.kdp-overlay')?.textContent ?? '';
    expect(overlayText).toContain('BSR: —');
    expect(overlayText).toContain('Reviews: —');
    expect(overlayText).toContain('Est. revenue: —');
    expect(overlayText).not.toContain('ASIN:');
    expect(overlayText).not.toContain('Published:');
    expect(overlayText).not.toContain('Category:');
  });

  it('finds the full result card when ASIN only appears in the product link', () => {
    document.body.innerHTML = `
      <div data-component-type="s-search-result" id="result-card">
        <h2><a href="/Example-Book/dp/B09LINK123"><span>Example Book</span></a></h2>
      </div>
    `;

    expect(findResultElementByAsin('B09LINK123')).toBe(
      document.getElementById('result-card'),
    );
  });
});
