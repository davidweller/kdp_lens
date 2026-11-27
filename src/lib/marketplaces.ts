import type { Marketplace, ThresholdSet } from './types';

export interface MarketplaceConfig {
  id: Marketplace;
  domain: string;
  currency: 'GBP' | 'USD';
  currencySymbol: string;
  bsrLabel: string;
  searchBase: string;
  /** Amazon's marketplace id; the suggestion API returns nothing without it. */
  marketplaceId: string;
}

export const MARKETPLACES: Record<Marketplace, MarketplaceConfig> = {
  uk: {
    id: 'uk',
    domain: 'amazon.co.uk',
    currency: 'GBP',
    currencySymbol: '£',
    bsrLabel: 'Best Sellers Rank',
    searchBase: 'https://www.amazon.co.uk',
    marketplaceId: 'A1F83G8C2ARO7P',
  },
  us: {
    id: 'us',
    domain: 'amazon.com',
    currency: 'USD',
    currencySymbol: '$',
    bsrLabel: 'Best Sellers Rank',
    searchBase: 'https://www.amazon.com',
    marketplaceId: 'ATVPDKIKX0DER',
  },
};

export function normalizeAmazonUrl(url: string): string {
  try {
    const parsed = new URL(url);
    let host = parsed.hostname.replace(/^www\./, '');
    if (host.startsWith('smile.')) {
      host = host.replace('smile.', '');
    }
    parsed.hostname = `www.${host}`;
    return parsed.href;
  } catch {
    return url;
  }
}

export function detectMarketplace(url: string): Marketplace | null {
  const normalized = normalizeAmazonUrl(url);
  if (normalized.includes('amazon.co.uk')) return 'uk';
  if (normalized.includes('amazon.com')) return 'us';
  return null;
}

export function resolveMarketplacePreference(
  currentMarketplace: Marketplace,
  defaultMarketplace: Marketplace | 'auto',
): Marketplace {
  return defaultMarketplace === 'auto' ? currentMarketplace : defaultMarketplace;
}

export function isSearchPage(url: string): boolean {
  try {
    const parsed = new URL(normalizeAmazonUrl(url));
    return parsed.pathname.startsWith('/s') || parsed.search.includes('k=');
  } catch {
    return false;
  }
}

/** Search-alias values for the Books, Kindle Store and Audible departments. */
const BOOK_SEARCH_ALIASES = ['stripbooks', 'digital-text', 'audible'];

/**
 * True when the search is limited to books: the URL's department (i=) is
 * Books, Kindle or Audible, or the page's department dropdown says so.
 */
export function isBookSearch(url: string, doc?: Document): boolean {
  try {
    const alias = new URL(url).searchParams.get('i');
    if (alias) return BOOK_SEARCH_ALIASES.some((a) => alias.startsWith(a));
  } catch {
    return false;
  }
  const dropdown = doc?.querySelector<HTMLSelectElement>('#searchDropdownBox');
  const selected = dropdown?.value ?? '';
  return BOOK_SEARCH_ALIASES.some((a) => selected.includes(`search-alias=${a}`));
}

export function isSupportedPage(url: string): boolean {
  const mp = detectMarketplace(url);
  if (!mp) return false;
  return isSearchPage(url) || /\/dp\//.test(url);
}

export function getRevenueThreshold(
  marketplace: Marketplace,
  thresholds: ThresholdSet,
): number {
  return marketplace === 'uk'
    ? thresholds.topThreeRevenueThresholdGbp
    : thresholds.topThreeRevenueThresholdUsd;
}

export function formatCurrency(
  amount: number | null,
  marketplace: Marketplace,
): string {
  if (amount === null) return '—';
  const cfg = MARKETPLACES[marketplace];
  return `${cfg.currencySymbol}${Math.round(amount).toLocaleString()}`;
}

export function getKeywordFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const k = parsed.searchParams.get('k') ?? parsed.searchParams.get('field-keywords');
    return k ? decodeURIComponent(k.replace(/\+/g, ' ')).trim() : '';
  } catch {
    return '';
  }
}

export function buildSearchUrl(marketplace: Marketplace, keyword: string): string {
  const base = MARKETPLACES[marketplace].searchBase;
  const params = new URLSearchParams({ k: keyword, i: 'stripbooks' });
  return `${base}/s?${params.toString()}`;
}
