import * as chrono from 'chrono-node';
import { MARKETPLACES } from './marketplaces';
import { titleContainsKeyword } from './title-match';
import type { BookResult, Marketplace, PublisherType } from './types';

export { parseBsrFromProductHtml } from './bsr-parser';

const RESULT_SELECTORS = [
  '[data-component-type="s-search-result"]',
  '.s-result-item[data-asin]',
  '[role="listitem"][data-asin]',
  'motion\\:div[data-asin]',
];

function queryAll(root: ParentNode, selectors: string[]): Element[] {
  const found = new Set<Element>();
  try {
    root.querySelectorAll(selectors.join(',')).forEach((node) => found.add(node));
    return Array.from(found);
  } catch {
    /* Fall back to trying selectors independently below. */
  }

  for (const sel of selectors) {
    try {
      root.querySelectorAll(sel).forEach((node) => found.add(node));
    } catch {
      /* invalid selector */
    }
  }
  return Array.from(found).sort((a, b) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1,
  );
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

function parsePrice(text: string | null): number | null {
  if (!text) return null;
  const match = text.replace(/,/g, '').match(/[\d.]+/);
  if (!match) return null;
  const n = parseFloat(match[0]);
  return Number.isFinite(n) ? n : null;
}

function parsePriceCandidates(el: Element): number | null {
  const candidates = [
    ...Array.from(el.querySelectorAll('.a-price .a-offscreen')).map(
      (node) => node.textContent?.trim() ?? '',
    ),
    ...Array.from(el.querySelectorAll('.a-color-price')).map(
      (node) => node.textContent?.trim() ?? '',
    ),
    ...Array.from(el.querySelectorAll('.a-price')).map((node) => {
      const whole = (node.querySelector('.a-price-whole')?.textContent ?? '')
        .replace(/[^\d]/g, '');
      const fraction = (node.querySelector('.a-price-fraction')?.textContent ?? '')
        .replace(/[^\d]/g, '');
      return whole ? `${whole}.${fraction || '00'}` : '';
    }),
  ]
    .map((text) => parsePrice(text))
    .filter((price): price is number => price !== null);

  // A £0.00 price is the Kindle Unlimited or free-trial price, not what the book sells for.
  return candidates.find((price) => price > 0) ?? null;
}

function parseReviewCount(text: string | null): number | null {
  if (!text) return null;
  const normalized = text
    .replace(/\u00a0/g, ' ')
    .replace(/[()]/g, ' ')
    .trim();
  if (/out of\s+5|stars?/i.test(normalized)) return null;

  const compact = normalized.match(/(\d+(?:[.,]\d+)?)\s*([kKmM])\b/);
  if (compact) {
    const raw = compact[1];
    const decimal = raw.includes('.') || /,\d{1,2}$/.test(raw);
    const amount = parseFloat(
      decimal ? raw.replace(',', '.') : raw.replace(/,/g, ''),
    );
    if (!Number.isFinite(amount)) return null;
    const multiplier = compact[2].toLowerCase() === 'm' ? 1_000_000 : 1_000;
    return Math.round(amount * multiplier);
  }

  const match = normalized.match(/(\d[\d,]*)/);
  if (!match) return null;
  const n = parseInt(match[1].replace(/,/g, ''), 10);
  return Number.isFinite(n) ? n : null;
}

function parsePublicationDate(text: string | null): string | null {
  if (!text) return null;
  if (!/\b(?:\d{4}|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\b/i.test(text)) {
    return null;
  }
  const parsed = chrono.parseDate(text);
  if (parsed) return parsed.toISOString().slice(0, 10);
  return null;
}

function textCandidates(el: Element, selectors: string[]): string[] {
  const values: string[] = [];
  for (const sel of selectors) {
    try {
      el.querySelectorAll(sel).forEach((node) => {
        const text = node.textContent?.trim();
        if (text) values.push(text);
      });
    } catch {
      /* invalid selector */
    }
  }
  return values;
}

function parsePublicationDateFromResult(el: Element): string | null {
  const candidates = textCandidates(el, [
    '.a-text-caps',
    '.a-row.a-size-base.a-color-secondary span',
    'span.a-size-base.a-color-secondary',
  ]);
  for (const candidate of candidates) {
    const date = parsePublicationDate(candidate);
    if (date) return date;
  }
  return null;
}

function parseStarRatingFromResult(el: Element): number | null {
  const labels = Array.from(el.querySelectorAll('[aria-label]'))
    .map((node) => node.getAttribute('aria-label') ?? '')
    .filter(Boolean);
  for (const label of labels) {
    const match = label.match(/(\d+(?:\.\d+)?)\s+out of\s+5/i);
    if (!match) continue;
    const rating = parseFloat(match[1]);
    if (Number.isFinite(rating)) return rating;
  }
  return null;
}

function normalizeAuthor(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^by\s*/i, '')
    .split('|')[0]
    // Older layouts put the date straight after the name with no bar.
    .replace(/\s*(\d{1,2} [A-Za-z]{3,9}\.? \d{4}|[A-Za-z]{3,9}\.? \d{1,2}, \d{4})\s*$/, '')
    .trim();
}

/**
 * The byline reads "by <a>Name</a> | 2 Nov 2026": a "by " span, the name or names
 * as links or spans, then the date after a bar. Take the whole row and cut it down.
 */
function parseAuthor(el: Element): string {
  const row =
    el.querySelector('.a-row.a-size-base.a-color-secondary .a-row') ??
    el.querySelector('.a-row.a-size-base.a-color-secondary');
  const author = normalizeAuthor(row?.textContent ?? '');
  if (author) return author;
  return normalizeAuthor(textOf(el, ['.a-color-secondary .a-size-base']) ?? '');
}

function addReviewCandidate(candidates: string[], value: string | null | undefined): void {
  const text = value?.trim();
  if (text) candidates.push(text);
}

function parseReviewCountFromResult(el: Element): number | null {
  const candidates: string[] = [];
  const reviewLinks = Array.from(
    el.querySelectorAll('a[href*="#customerReviews"], a[href*="/product-reviews/"]'),
  );

  for (const link of reviewLinks) {
    addReviewCandidate(candidates, link.textContent);
    addReviewCandidate(candidates, link.getAttribute('aria-label'));
    addReviewCandidate(candidates, link.parentElement?.getAttribute('aria-label'));
    link
      .querySelectorAll('[aria-label]')
      .forEach((node) => addReviewCandidate(candidates, node.getAttribute('aria-label')));
  }

  Array.from(el.querySelectorAll('[aria-label]'))
    .map((node) => node.getAttribute('aria-label'))
    .filter((label): label is string => Boolean(label))
    .filter((label) => /ratings?|customer reviews?/i.test(label))
    .forEach((label) => addReviewCandidate(candidates, label));

  Array.from(el.querySelectorAll('.a-size-base.s-underline-text')).forEach((node) =>
    addReviewCandidate(candidates, node.textContent),
  );

  for (const candidate of candidates) {
    const count = parseReviewCount(candidate);
    if (count !== null) return count;
  }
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
  if (asin && /^[A-Z0-9]{10}$/i.test(asin)) return asin;
  const href = el
    .querySelector('a[href*="/dp/"], a[href*="/gp/product/"]')
    ?.getAttribute('href');
  if (href) {
    const m = href.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
    if (m) return m[1];
  }
  return null;
}

/** The result's cover image, if it's an https image (never a data: placeholder). */
export function parseCoverUrl(el: Element): string | null {
  const src = el.querySelector('img.s-image')?.getAttribute('src') ?? '';
  return src.startsWith('https://') ? src : null;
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

    const author = parseAuthor(el);

    const cfg = MARKETPLACES[marketplace];
    const productUrl = `${cfg.searchBase}/dp/${asin}`;

    return {
      title,
      author,
      asin,
      searchPosition: position,
      bsr: null,
      reviewCount: parseReviewCountFromResult(el),
      starRating: parseStarRatingFromResult(el),
      price: parsePriceCandidates(el),
      currency: cfg.currency,
      publicationDate: parsePublicationDateFromResult(el),
      publisher: null,
      publisherType: 'unknown',
      categories: [],
      estimatedMonthlySales: null,
      estimatedMonthlyRevenue: null,
      productUrl,
      hasExactTitleMatch: titleContainsKeyword(title, keyword),
      coverUrl: parseCoverUrl(el),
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
  const nodes = queryAll(doc, RESULT_SELECTORS);
  const results: BookResult[] = [];
  const seenAsins = new Set<string>();
  let pos = 0;
  for (const node of nodes) {
    const asin = extractAsin(node);
    if (!asin || seenAsins.has(asin)) continue;
    const book = parseResultElement(node, ++pos, marketplace, keyword);
    if (book) {
      seenAsins.add(book.asin);
      results.push(book);
    }
  }
  return results;
}

export function parseResultCount(doc: Document = document): number {
  return parseResultCountDetail(doc).count;
}

/** The result count, and whether Amazon gave it as a floor ("over 50,000 results"). */
export function parseResultCountDetail(doc: Document = document): {
  count: number;
  isLowerBound: boolean;
} {
  const pattern = /(over\s+)?([\d,]+)\s+results/i;
  const selectors = [
    '.s-desktop-toolbar .a-text-normal',
    'h2.a-size-base.a-spacing-small span',
    '[data-component-type="s-result-info-bar"] span',
  ];
  const texts = selectors.map((sel) => doc.querySelector(sel)?.textContent ?? '');
  texts.push(doc.querySelector('.s-desktop-toolbar, #search')?.textContent ?? '');
  for (const text of texts) {
    const m = text.match(pattern);
    if (m) {
      return { count: parseInt(m[2].replace(/,/g, ''), 10), isLowerBound: Boolean(m[1]) };
    }
  }
  return { count: 0, isLowerBound: false };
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
