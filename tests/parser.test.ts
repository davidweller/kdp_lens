import { describe, it, expect } from 'vitest';
import {
  mergeParsedBooks,
  parseSearchResults,
  parseResultCount,
  parseResultCountDetail,
  classifyPublisher,
} from '@/lib/amazon-parser';
import {
  parseBsrFromProductHtml,
  parseProductPageDetailsFromHtml,
} from '@/lib/bsr-parser';
import type { BookResult } from '@/lib/types';
import {
  EXPECTED_PRODUCT_BULLETS,
  EXPECTED_UK_FIRST_BOOK,
  PRODUCT_BULLETS_HTML,
  PRODUCT_JSON_RANK_HTML,
  PRODUCT_TABLE_HTML,
  UK_SEARCH_RESULTS_HTML,
  US_SEARCH_RESULTS_HTML,
} from './fixtures/amazon-fixtures';

const FIXTURE = `
<div data-component-type="s-search-result" data-asin="B012345678">
  <h2><a><span>Cozy Mystery Village Murder</span></a></h2>
  <span class="a-price"><span class="a-offscreen">£9.99</span></span>
  <span aria-label="4.5 out of 5 stars"></span>
  <a href="#customerReviews"><span>234 ratings</span></a>
</div>
<div data-component-type="s-search-result" data-asin="B098765432">
  <h2><a><span>Another Mystery Book</span></a></h2>
  <span class="a-price"><span class="a-offscreen">£12.99</span></span>
</div>
`;

describe('amazon-parser', () => {
  it('parses search results from HTML', () => {
    document.body.innerHTML = FIXTURE;
    const results = parseSearchResults(document, 'uk', 'cozy mystery');
    expect(results.length).toBe(2);
    expect(results[0].asin).toBe('B012345678');
    expect(results[0].hasExactTitleMatch).toBe(true);
    expect(results[0].price).toBe(9.99);
    expect(results[0].reviewCount).toBe(234);
  });

  it('parses realistic UK search cards without sponsored/no-ASIN rows', () => {
    document.body.innerHTML = UK_SEARCH_RESULTS_HTML;

    const results = parseSearchResults(document, 'uk', 'metal slinger');

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject(EXPECTED_UK_FIRST_BOOK);
    expect(results[1]).toMatchObject({
      asin: 'B09NESTD2A',
      searchPosition: 2,
      title: 'Nested ASIN Cozy Mystery',
      author: 'Indie Writer',
      reviewCount: 1_234,
      starRating: 4.8,
      price: 7.49,
      publicationDate: '2024-01-01',
    });
  });

  it('parses realistic US search cards with US currency', () => {
    document.body.innerHTML = US_SEARCH_RESULTS_HTML;

    const results = parseSearchResults(document, 'us', 'notebook for writers');

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      asin: 'B0USBOOK12',
      currency: 'USD',
      productUrl: 'https://www.amazon.com/dp/B0USBOOK12',
      reviewCount: 2_500,
      price: 8.99,
      publicationDate: '2025-09-10',
      hasExactTitleMatch: true,
    });
  });

  it('parses mixed Amazon result containers instead of stopping at the first selector match', () => {
    document.body.innerHTML = `
      <div data-component-type="s-search-result" data-asin="B0FIRST001">
        <h2><a href="/dp/B0FIRST001"><span>First Selector Book</span></a></h2>
      </div>
      <div class="s-result-item" data-asin="B0SECOND02">
        <h2><a href="/dp/B0SECOND02"><span>Second Selector Book</span></a></h2>
      </div>
      <div role="listitem" data-asin="B0THIRD003">
        <h2><a href="/dp/B0THIRD003"><span>Role Selector Book</span></a></h2>
      </div>
    `;

    const results = parseSearchResults(document, 'uk', 'selector book');

    expect(results.map((book) => book.asin)).toEqual([
      'B0FIRST001',
      'B0SECOND02',
      'B0THIRD003',
    ]);
  });

  it('deduplicates nested result selector matches by ASIN', () => {
    document.body.innerHTML = `
      <div data-component-type="s-search-result">
        <div class="s-result-item" data-asin="B0NESTED01">
          <h2><a href="/dp/B0NESTED01"><span>Nested Selector Book</span></a></h2>
        </div>
      </div>
    `;

    const results = parseSearchResults(document, 'uk', 'nested selector');

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      asin: 'B0NESTED01',
      title: 'Nested Selector Book',
      searchPosition: 1,
    });
  });

  it('expands compact Amazon review counts', () => {
    document.body.innerHTML = `
      <div data-component-type="s-search-result" data-asin="B012345678">
        <h2><a><span>Romantasy Bestseller</span></a></h2>
        <span aria-label="4.4 out of 5 stars"></span>
        <a href="#customerReviews"><span class="a-size-base s-underline-text">(43K)</span></a>
      </div>
      <div data-component-type="s-search-result" data-asin="B098765432">
        <h2><a><span>Another Romantasy</span></a></h2>
        <span aria-label="1.2K ratings"></span>
      </div>
    `;
    const results = parseSearchResults(document, 'uk', 'romantasy');
    expect(results[0].reviewCount).toBe(43_000);
    expect(results[1].reviewCount).toBe(1_200);
  });

  it('uses the paid buy price when Kindle Unlimited shows as zero', () => {
    document.body.innerHTML = `
      <div data-component-type="s-search-result" data-asin="B012345678">
        <h2><a><span>Kindle Unlimited Book</span></a></h2>
        <span class="a-price"><span class="a-offscreen">£0.00</span></span>
        <span>Or</span>
        <span class="a-price"><span class="a-offscreen">£5.99</span></span>
      </div>
    `;
    const results = parseSearchResults(document, 'uk', 'kindle unlimited book');
    expect(results[0].price).toBe(5.99);
  });

  it('classifies indie publisher', () => {
    expect(classifyPublisher('Independently published')).toBe('indie');
    expect(classifyPublisher('Penguin Random House')).toBe('traditional');
  });

  it('parses result count when present', () => {
    document.body.innerHTML =
      '<div class="s-desktop-toolbar"><span>1,234 results for "test"</span></div>';
    expect(parseResultCount(document)).toBe(1234);
  });

  it('parses Amazon result count ranges', () => {
    document.body.innerHTML =
      '<div data-component-type="s-result-info-bar"><span>1-16 of 331 results for "test"</span></div>';
    expect(parseResultCount(document)).toBe(331);
  });

  it('parses BSR from product HTML variants', () => {
    expect(
      parseBsrFromProductHtml(
        '<span>Best Sellers Rank:</span> #42,300 in Books (See Top 100)',
      ),
    ).toBe(42300);
    expect(
      parseBsrFromProductHtml('{"bestSellersRank":"#12,345 in Books"}'),
    ).toBe(12345);
    expect(
      parseBsrFromProductHtml(
        '<span class="a-text-bold"> Best Sellers Rank: </span> 311 in Books (<a>See Top 100</a>)',
      ),
    ).toBe(311);
    expect(
      parseBsrFromProductHtml(
        '<li>1 in <a>Gaslamp Fantasy</a></li><span> Best Sellers Rank: </span> 12,500 in Books',
      ),
    ).toBe(12500);
  });

  it('parses product-page publisher and rank categories', () => {
    const details = parseProductPageDetailsFromHtml(PRODUCT_TABLE_HTML);
    expect(details.bsr).toBe(12500);
    expect(details.publisher).toBe('Independently published');
    expect(details.publisherType).toBe('indie');
    expect(details.categories).toEqual(['Historical Mysteries', 'Cozy Mysteries']);
  });

  it('parses publisher from Amazon detail bullets', () => {
    const details = parseProductPageDetailsFromHtml(PRODUCT_BULLETS_HTML);
    expect(details).toEqual(EXPECTED_PRODUCT_BULLETS);
  });

  it('prefers specific best-seller rank JSON over unrelated rank fields', () => {
    expect(parseBsrFromProductHtml(PRODUCT_JSON_RANK_HTML)).toBe(42_300);
  });

  it('merges fetched BSR when search results are re-parsed', () => {
    const previous: BookResult[] = [
      {
        title: 'A',
        author: '',
        asin: 'B012345678',
        searchPosition: 1,
        bsr: 50000,
        reviewCount: null,
        starRating: null,
        price: 9.99,
        currency: 'GBP',
        publicationDate: null,
        publisher: null,
        publisherType: 'unknown',
        categories: [],
        estimatedMonthlySales: 10,
        estimatedMonthlyRevenue: 50,
        productUrl: 'https://www.amazon.co.uk/dp/B012345678',
        hasExactTitleMatch: true,
      },
    ];
    document.body.innerHTML = FIXTURE;
    const fresh = parseSearchResults(document, 'uk', 'cozy mystery');
    const merged = mergeParsedBooks(fresh, previous);
    expect(merged[0].bsr).toBe(50000);
    expect(merged[0].estimatedMonthlyRevenue).toBe(50);
  });

  it('reports when Amazon gives the result count as a floor', () => {
    document.body.innerHTML =
      '<div data-component-type="s-result-info-bar"><span>1-16 of over 50,000 results for "cosy mystery"</span></div>';
    expect(parseResultCountDetail(document)).toEqual({ count: 50000, isLowerBound: true });

    document.body.innerHTML =
      '<div data-component-type="s-result-info-bar"><span>1-16 of 331 results for "cosy mystery"</span></div>';
    expect(parseResultCountDetail(document)).toEqual({ count: 331, isLowerBound: false });
  });
});

describe('cover images', () => {
  it('reads https covers and ignores placeholders', async () => {
    const { parseCoverUrl } = await import('@/lib/amazon-parser');
    const card = document.createElement('div');
    card.innerHTML = '<img class="s-image" src="https://m.media-amazon.com/images/I/abc.jpg">';
    expect(parseCoverUrl(card)).toBe('https://m.media-amazon.com/images/I/abc.jpg');
    card.innerHTML = '<img class="s-image" src="data:image/gif;base64,R0lGOD">';
    expect(parseCoverUrl(card)).toBeNull();
  });
});

describe('live search card markup (amazon.co.uk, Nov 2026)', () => {
  const card = (byline: string, price: string) => `
    <div data-component-type="s-search-result" data-asin="B0HQ4M77Q9">
      <h2><span>The Complete Bookish Mysteries</span></h2>
      <div class="a-row a-size-base a-color-secondary"><div class="a-row">${byline}
        <span class="a-letter-space"></span><span class="a-size-base a-color-secondary"> | </span>
        <span class="a-size-base a-color-secondary a-text-normal">2 Nov 2026</span></div></div>
      <span class="a-price"><span class="a-offscreen">${price}</span></span>
    </div>`;
  const parse = (html: string) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return parseSearchResults(doc, 'uk', 'cosy mystery')[0];
  };

  it('reads the author from the link after the "by" span, not the span itself', () => {
    const book = parse(
      card('<span class="a-size-base">by </span><a class="a-size-base" href="/e/B009">Anthea Fraser</a>', '£5.48'),
    );
    expect(book.author).toBe('Anthea Fraser');
    expect(book.price).toBe(5.48);
  });

  it('keeps several authors and treats a £0.00 Kindle Unlimited price as no price', () => {
    const book = parse(
      card(
        '<span class="a-size-base">by </span><span class="a-size-base">Dee MacDonald</span><span>, </span><a href="/e/1">Samara MacLaren</a>',
        '£0.00',
      ),
    );
    expect(book.author).toBe('Dee MacDonald, Samara MacLaren');
    expect(book.price).toBeNull();
  });
});

describe('primaryCategory', () => {
  it('skips store-level names and drops the "(Books)" suffix', async () => {
    const { primaryCategory } = await import('@/lib/bsr-parser');
    expect(primaryCategory(['Books', 'Kindle Store', 'Historical Thrillers (Books)', 'Mystery'])).toBe(
      'Historical Thrillers',
    );
    expect(primaryCategory(['Books', 'Kindle Store'])).toBeNull();
  });

  it('leaves star ratings and review counts out of the categories', () => {
    const html = `<span>Best Sellers Rank: #4,724 in Books (<a href="/x">See Top 100 in Books</a>)
      <a href="/a">Women Sleuths (Books)</a><a href="/r">4.7 4.7 out of 5 stars</a><a href="/c">(6)</a></span>`;
    expect(parseProductPageDetailsFromHtml(html).categories).toEqual(['Women Sleuths (Books)']);
  });
});
