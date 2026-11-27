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
    expect(overlay?.textContent).toMatch(/Published \d+ (mo|yr)/);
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
    ).toBe('Romantic Fantasy · Books');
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
    expect(overlayText).toContain('BSR: n/a');
    expect(overlayText).toContain('Reviews: n/a');
    expect(overlayText).toContain('Est. revenue: n/a');
    expect(overlayText).not.toContain('—');
    expect(overlayText).not.toContain('ASIN:');
    expect(overlayText).not.toContain('Published:');
    expect(overlayText).not.toContain('Category:');
    const bsr = Array.from(document.querySelectorAll<HTMLElement>('.kdp-field')).find((f) =>
      f.textContent?.startsWith('BSR'),
    );
    expect(bsr?.title).toBe("Amazon didn't show a sales rank for this edition");

    // While product details are still being fetched, show "…" instead.
    renderListingOverlay(
      resultEl,
      book,
      makeState({ fieldVisibility: { asin: false } }),
      'fiction',
      'uk',
      null,
      { pending: true },
    );
    const loadingText = document.querySelector('.kdp-overlay')?.textContent ?? '';
    expect(loadingText).toContain('BSR: …');
    expect(loadingText).toContain('Est. revenue: …');
    // Reviews come from the search page, so they never wait on a fetch.
    expect(loadingText).toContain('Reviews: n/a');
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

describe('book menu', () => {
  it('offers copy ASIN and links to the product, Keepa and the author', async () => {
    const { bookLinks } = await import('@/content/listing-overlay');
    const { makeBook } = await import('./helpers/book');
    const links = bookLinks(makeBook({ asin: 'B0TEST1234', author: 'J.M. Hall' }), 'uk');
    expect(links.map((l) => l.href)).toEqual([
      'https://www.amazon.co.uk/dp/B0TEST1234',
      'https://keepa.com/#!product/2-B0TEST1234',
      'https://www.amazon.co.uk/s?field-author=J.M.+Hall&i=stripbooks',
    ]);
  });

  it('opens and closes from the strip without following the card link', async () => {
    const { renderListingOverlay } = await import('@/content/listing-overlay');
    const { makeBook, makeState } = await import('./helpers/book');
    document.body.innerHTML =
      '<div data-component-type="s-search-result" data-asin="B0TEST1234"><h2>Title</h2></div>';
    renderListingOverlay(document.querySelector('[data-asin]')!, makeBook({ asin: 'B0TEST1234' }), makeState(), 'fiction', 'uk');
    const btn = document.querySelector<HTMLButtonElement>('.kdp-book-menu-btn')!;
    const list = document.querySelector<HTMLElement>('.kdp-book-menu-list')!;
    expect(list.hidden).toBe(true);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    btn.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(list.hidden).toBe(false);
    expect(list.textContent).toContain('Copy ASIN B0TEST1234');
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(list.hidden).toBe(true);
  });
});
