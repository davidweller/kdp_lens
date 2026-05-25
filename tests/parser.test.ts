import { describe, it, expect } from 'vitest';
import {
  mergeParsedBooks,
  parseSearchResults,
  parseResultCount,
  classifyPublisher,
} from '@/lib/amazon-parser';
import {
  parseBsrFromProductHtml,
  parseProductPageDetailsFromHtml,
} from '@/lib/bsr-parser';
import type { BookResult } from '@/lib/types';

const FIXTURE = `
<div data-component-type="s-search-result" data-asin="B0123456789">
  <h2><a><span>Cozy Mystery Village Murder</span></a></h2>
  <span class="a-price"><span class="a-offscreen">£9.99</span></span>
  <span aria-label="4.5 out of 5 stars"></span>
  <a href="#customerReviews"><span>234 ratings</span></a>
</div>
<div data-component-type="s-search-result" data-asin="B0987654321">
  <h2><a><span>Another Mystery Book</span></a></h2>
  <span class="a-price"><span class="a-offscreen">£12.99</span></span>
</div>
`;

describe('amazon-parser', () => {
  it('parses search results from HTML', () => {
    document.body.innerHTML = FIXTURE;
    const results = parseSearchResults(document, 'uk', 'cozy mystery');
    expect(results.length).toBe(2);
    expect(results[0].asin).toBe('B0123456789');
    expect(results[0].hasExactTitleMatch).toBe(true);
    expect(results[0].price).toBe(9.99);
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
    const details = parseProductPageDetailsFromHtml(`
      <table id="productDetails_detailBullets_sections1">
        <tr><th>Publisher</th><td>Independently published (1 Jan. 2026)</td></tr>
      </table>
      <div id="detailBulletsWrapper_feature_div">
        <span>Best Sellers Rank:</span> #12,500 in Books
        <a href="/gp/bestsellers/books">See Top 100 in Books</a>
        <a href="/gp/bestsellers/books/275">Historical Mysteries</a>
        <a href="/gp/bestsellers/books/276">Cozy Mysteries</a>
      </div>
    `);
    expect(details.bsr).toBe(12500);
    expect(details.publisher).toBe('Independently published');
    expect(details.publisherType).toBe('indie');
    expect(details.categories).toEqual(['Historical Mysteries', 'Cozy Mysteries']);
  });

  it('merges fetched BSR when search results are re-parsed', () => {
    const previous: BookResult[] = [
      {
        title: 'A',
        author: '',
        asin: 'B0123456789',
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
        productUrl: 'https://www.amazon.co.uk/dp/B0123456789',
        hasExactTitleMatch: true,
      },
    ];
    document.body.innerHTML = FIXTURE;
    const fresh = parseSearchResults(document, 'uk', 'cozy mystery');
    const merged = mergeParsedBooks(fresh, previous);
    expect(merged[0].bsr).toBe(50000);
    expect(merged[0].estimatedMonthlyRevenue).toBe(50);
  });
});
