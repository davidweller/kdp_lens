import * as chrono from 'chrono-node';
import { MARKETPLACES } from './marketplaces';
import { titleContainsKeyword } from './title-match';
import type { BookResult, Marketplace, PublisherType } from './types';

export { parseBsrFromProductHtml } from './bsr-parser';

const RESULT_SELECTORS = [
  '[data-component-type="s-search-result"]',
  '.s-result-item[data-asin]',
  'motion\\:div[data-asin]',
];

function queryAll(root: ParentNode, selectors: string[]): Element[] {
  for (const sel of selectors) {
    try {
      const nodes = Array.from(root.querySelectorAll(sel));
      if (nodes.length > 0) return nodes;
    } catch {
      /* invalid selector */
    }
  }
  return [];
}

function textOf(el: Element | null, selectors: string[]): string | null {
  if (!el) return null;
  for (const sel of selectors) {
    try {
      const node = el.querySelector(sel);
      if (node?.textContent?.trim()) return node.textContent.trim();
    } catch {
      /* */
    }
  }
  return null;
}

function parsePrice(text: string | null, marketplace: Marketplace): number | null {
  if (!text) return null;
  const match = text.replace(/,/g, '').match(/[\d.]+/);
  if (!match) return null;
  const n = parseFloat(match[0]);
  return Number.isFinite(n) ? n : null;
}

function parseReviewCount(text: string | null): number | null {
  if (!text) return null;
  const match = text.replace(/,/g, '').match(/([\d,]+)/);
  if (!match) return null;
  const n = parseInt(match[1].replace(/,/g, ''), 10);
  return Number.isFinite(n) ? n : null;
}

function parsePublicationDate(text: string | null): string | null {
  if (!text) return null;
  const parsed = chrono.parseDate(text);
  if (parsed) return parsed.toISOString().slice(0, 10);
  return null;
}

export function classifyPublisher(publisher: string | null): PublisherType {
  if (!publisher) return 'unknown';
  const lower = publisher.toLowerCase();
  if (
    lower.includes('independently published') ||
    lower.includes('independent publisher') ||
    lower === 'independently published'
  ) {
    return 'indie';
  }
  const indieImprints = ['createspace', 'kdp', 'kindle direct'];
  if (indieImprints.some((i) => lower.includes(i))) return 'indie';
  if (publisher.trim().length > 0) return 'traditional';
  return 'unknown';
}

/** Keep BSR/revenue fetched from product pages when search HTML is re-parsed. */
export function mergeParsedBooks(
  fresh: BookResult[],
  previous: BookResult[],
): BookResult[] {
  if (previous.length === 0) return fresh;
  const prev = new Map(previous.map((b) => [b.asin, b]));
  return fresh.map((book) => {
    const old = prev.get(book.asin);
    if (!old) return book;
    return {
      ...book,
      bsr: old.bsr ?? book.bsr,
      estimatedMonthlySales: old.estimatedMonthlySales ?? book.estimatedMonthlySales,
      estimatedMonthlyRevenue:
        old.estimatedMonthlyRevenue ?? book.estimatedMonthlyRevenue,
      publisher: old.publisher ?? book.publisher,
      publisherType:
        old.publisherType !== 'unknown' ? old.publisherType : book.publisherType,
      categories: old.categories.length > 0 ? old.categories : book.categories,
    };
  });
}

function extractAsin(el: Element): string | null {
  const asin =
    el.getAttribute('data-asin') ??
    el.querySelector('[data-asin]')?.getAttribute('data-asin');
  if (asin && asin.length >= 10 && asin !== 'undefined') return asin;
  const href = el.querySelector('a[href*="/dp/"]')?.getAttribute('href');
  if (href) {
    const m = href.match(/\/dp\/([A-Z0-9]{10})/i);
    if (m) return m[1];
  }
  return null;
}

function parseResultElement(
  el: Element,
  position: number,
  marketplace: Marketplace,
  keyword: string,
): BookResult | null {
  try {
    const asin = extractAsin(el);
    if (!asin) return null;

    const title =
      textOf(el, [
        'h2 a span',
        'h2 span',
        '.a-text-normal',
        '[data-cy="title-recipe"] span',
      ]) ?? '';

    const author =
      textOf(el, [
        '.a-row.a-size-base.a-color-secondary .a-size-base',
        '.a-color-secondary .a-size-base',
      ]) ?? '';

    const priceText = textOf(el, [
      '.a-price .a-offscreen',
      '.a-price-whole',
      '.a-color-price',
    ]);

    const reviewText = textOf(el, [
      'span[aria-label*="stars"] + span',
      'a[href*="#customerReviews"] span',
      '.a-size-base.s-underline-text',
    ]);

    const ratingText = textOf(el, ['span[aria-label*="out of"]']);
    let starRating: number | null = null;
    if (ratingText) {
      const rm = ratingText.match(/([\d.]+)/);
      if (rm) starRating = parseFloat(rm[1]);
    }

    const dateText = textOf(el, [
      '.a-text-caps',
      'span.a-size-base.a-color-secondary',
    ]);

    const cfg = MARKETPLACES[marketplace];
    const productUrl = `${cfg.searchBase}/dp/${asin}`;

    return {
      title,
      author,
      asin,
      searchPosition: position,
      bsr: null,
      reviewCount: parseReviewCount(reviewText),
      starRating,
      price: parsePrice(priceText, marketplace),
      currency: cfg.currency,
      publicationDate: parsePublicationDate(dateText),
      publisher: null,
      publisherType: 'unknown',
      categories: [],
      estimatedMonthlySales: null,
      estimatedMonthlyRevenue: null,
      productUrl,
      hasExactTitleMatch: titleContainsKeyword(title, keyword),
    };
  } catch {
    return null;
  }
}

export function parseSearchResults(
  doc: Document = document,
  marketplace: Marketplace,
  keyword: string,
): BookResult[] {
  const nodes = queryAll(doc, RESULT_SELECTORS).filter((el) => {
    const asin = el.getAttribute('data-asin');
    return asin && asin.length >= 10 && asin !== 'undefined';
  });

  const results: BookResult[] = [];
  let pos = 0;
  for (const node of nodes) {
    const book = parseResultElement(node, ++pos, marketplace, keyword);
    if (book) results.push(book);
  }
  return results;
}

export function parseResultCount(doc: Document = document): number {
  const selectors = [
    '.s-desktop-toolbar .a-text-normal',
    'h2.a-size-base.a-spacing-small span',
    '[data-component-type="s-result-info-bar"] span',
  ];
  for (const sel of selectors) {
    const el = doc.querySelector(sel);
    const text = el?.textContent ?? '';
    const m = text.replace(/,/g, '').match(/([\d,]+)\s+results/i);
    if (m) return parseInt(m[1].replace(/,/g, ''), 10);
  }
  const heading = doc.querySelector('.s-desktop-toolbar, #search');
  const fallback = heading?.textContent?.match(/([\d,]+)\s+results/i);
  if (fallback) return parseInt(fallback[1].replace(/,/g, ''), 10);
  return 0;
}

export function enrichPublisherFromProductHtml(
  book: BookResult,
  html: string,
): BookResult {
  const pubMatch = html.match(
    /Publisher[^<]*<[^>]*>[^<]*<[^>]*>([^<]+)/i,
  );
  const pub =
    pubMatch?.[1]?.trim() ??
    (html.includes('Independently published') ? 'Independently published' : null);
  return {
    ...book,
    publisher: pub,
    publisherType: classifyPublisher(pub),
  };
}
