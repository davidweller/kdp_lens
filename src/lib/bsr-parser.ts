import type { ProductPageDetails, PublisherType } from './types';

/** Product-page parsing only - safe for service worker (no DOM/chrono). */

function parseBsrNumber(raw: string): number | null {
  const n = parseInt(raw.replace(/,/g, ''), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const BOOK_RANK_CATEGORIES =
  'Books|Kindle Store|Kindle eBooks|Audible Books & Originals';

function stripHtmlForRank(html: string): string {
  return html
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) =>
      String.fromCharCode(parseInt(n, 16)),
    )
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBsrFromProductHtml(html: string): number | null {
  const text = stripHtmlForRank(html);
  const patterns = [
    // Current Amazon UK/US: "Best Sellers Rank: 311 in Books" (with or without #)
    new RegExp(
      `Best Sellers Rank\\s*:?\\s*#?([\\d,]+)\\s+in\\s+(?:${BOOK_RANK_CATEGORIES})`,
      'i',
    ),
    new RegExp(
      `Amazon Best Sellers Rank\\s*:?\\s*#?([\\d,]+)\\s+in\\s+(?:${BOOK_RANK_CATEGORIES})`,
      'i',
    ),
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) {
      const n = parseBsrNumber(m[1]);
      if (n !== null) return n;
    }
  }

  const htmlPatterns = [
    // Legacy format with hash
    /Best Sellers Rank[^#]*#([\d,]+)/i,
    /Amazon Best Sellers Rank[^#]*#([\d,]+)/i,
    /"#([\d,]+)"[^<]*in[^<]*(?:Books|Kindle Store)/i,
    new RegExp(`#([\\d,]+)\\s+in\\s+(?:${BOOK_RANK_CATEGORIES})`, 'i'),
    /"bestSellersRank"\s*:\s*"?#?([\d,]+)/i,
    /"salesRank"\s*:\s*"?([\d,]+)/i,
    /store-rank[^>]*>[\s\S]*?#([\d,]+)/i,
  ];
  for (const p of htmlPatterns) {
    const m = html.match(p);
    if (m) {
      const n = parseBsrNumber(m[1]);
      if (n !== null) return n;
    }
  }
  const rankBlock = html.match(/productDetails_detailBullets_sections[^>]*>([\s\S]*?)<\/table>/i);
  if (rankBlock) {
    const innerPatterns = [
      new RegExp(`Best Sellers Rank[\\s\\S]{0,200}?([\\d,]+)\\s+in\\s+(?:${BOOK_RANK_CATEGORIES})`, 'i'),
      /#([\d,]+)/,
    ];
    for (const p of innerPatterns) {
      const inner = rankBlock[1].match(p);
      if (inner) {
        const n = parseBsrNumber(inner[1]);
        if (n !== null) return n;
      }
    }
  }
  return null;
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&rlm;|&#x200f;|&#8207;|\u200f/gi, '')
    .replace(/&lrm;|&#x200e;|&#8206;|\u200e/gi, '')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) =>
      String.fromCharCode(parseInt(n, 16)),
    );
}

function cleanText(value: string): string {
  return decodeHtmlEntities(value)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanPublisherValue(value: string): string | null {
  const publisher = value
    .replace(/^\s*Publisher\s*:?\s*/i, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  return publisher.length > 0 ? publisher : null;
}

function classifyPublisher(publisher: string | null): PublisherType {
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
  if (indieImprints.some((imprint) => lower.includes(imprint))) return 'indie';
  return publisher.trim().length > 0 ? 'traditional' : 'unknown';
}

function parsePublisherFromProductHtml(html: string): string | null {
  const tableMatch = html.match(
    /<th[^>]*>\s*Publisher\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/i,
  );
  if (tableMatch) {
    const publisher = cleanPublisherValue(cleanText(tableMatch[1]));
    if (publisher) return publisher;
  }

  const bulletItemMatch = html.match(
    /<li[^>]*>[\s\S]{0,500}?Publisher[\s\S]{0,500}?<\/li>/i,
  );
  if (bulletItemMatch) {
    const publisher = cleanPublisherValue(cleanText(bulletItemMatch[0]));
    if (publisher) return publisher;
  }

  const siblingSpanMatch = html.match(
    /<span[^>]*>\s*Publisher(?:\s|&nbsp;|&rlm;|&#x200f;|[\u200f\u200e])*:?[\s\S]*?<\/span>\s*<span[^>]*>([\s\S]*?)<\/span>/i,
  );
  if (siblingSpanMatch) {
    const publisher = cleanPublisherValue(cleanText(siblingSpanMatch[1]));
    if (publisher) return publisher;
  }

  const bulletMatch = html.match(
    /<span[^>]*>\s*Publisher(?:\s|&nbsp;|&rlm;|&#x200f;|[\u200f\u200e])*:?[\s\S]*?<\/span>\s*([^<]+)/i,
  );
  if (bulletMatch) {
    const publisher = cleanPublisherValue(cleanText(bulletMatch[1]));
    if (publisher) return publisher;
  }

  if (/Independently published/i.test(html)) return 'Independently published';
  return null;
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of values) {
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(value);
  }
  return output;
}

/** Store-level names that say nothing about a book's niche. */
const GENERIC_CATEGORIES = /^(books|kindle store|kindle ebooks|kindle books|audible books( & originals)?|audible audiobooks)$/i;

/** The category worth showing: the first bestseller niche, never "Books", without its "(Books)" suffix. */
export function primaryCategory(categories: string[]): string | null {
  const first = categories.find((c) => !GENERIC_CATEGORIES.test(c.trim()));
  return first ? first.replace(/\s*\((Books|Kindle Store)\)$/i, '') : null;
}

function parseCategoriesFromProductHtml(html: string): string[] {
  // Bestseller-list niches first: they are what an author can rank in.
  const niches: string[] = [];
  const rankIndex = html.search(/Best Sellers Rank/i);
  if (rankIndex >= 0) {
    const rankBlock = html.slice(rankIndex, rankIndex + 5000);
    niches.push(
      ...Array.from(rankBlock.matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi))
        .map((match) => cleanText(match[1]))
        .filter((text) => {
          if (!text) return false;
          if (/^see top/i.test(text)) return false;
          if (/customer reviews?|help|terms|out of 5 stars/i.test(text)) return false;
          if (/^\(?[\d,.\s]+\)?$/.test(text)) return false;
          return true;
        }),
    );
  }

  const trail: string[] = [];
  const breadcrumb = html.match(
    /id="wayfinding-breadcrumbs_feature_div"[\s\S]{0,3000}?<\/ul>/i,
  );
  if (breadcrumb) {
    trail.push(
      ...Array.from(breadcrumb[0].matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi))
        .map((match) => cleanText(match[1]))
        .filter(Boolean),
    );
  }

  return unique([...niches, ...trail]).slice(0, 8);
}

export function parseProductPageDetailsFromHtml(html: string): ProductPageDetails {
  const publisher = parsePublisherFromProductHtml(html);
  return {
    bsr: parseBsrFromProductHtml(html),
    publisher,
    publisherType: classifyPublisher(publisher),
    categories: parseCategoriesFromProductHtml(html),
  };
}
