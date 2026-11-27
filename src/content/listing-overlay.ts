import { formatCurrency, getRevenueThreshold } from '@/lib/marketplaces';
import {
  getThresholdsForBookType,
  DOT_CLASS,
  bsrColor,
  bsrReason,
  reviewColor,
  reviewReason,
  revenueColor,
  revenueReason,
  indieColor,
  publisherReason,
} from '@/lib/threshold-colors';
import { el, classNames } from '@/lib/dom-utils';
import { bsrTier, describeBsr, salesPerDayLabel } from '@/lib/bsr-tier';
import { describeAge } from '@/lib/book-age';
import { iconElement } from '@/lib/icons';
import { primaryCategory } from '@/lib/bsr-parser';
import { MARKETPLACES } from '@/lib/marketplaces';
import { isFieldVisible } from '@/lib/storage';
import type {
  BookResult,
  BookType,
  ExtensionState,
  Marketplace,
  UserSettings,
} from '@/lib/types';

const OVERLAY_CLASS = 'kdp-overlay';
const LOADING = '…';
const UNAVAILABLE = 'n/a';

export interface OverlayOptions {
  /** True while this book's product page details are still being fetched. */
  pending?: boolean;
}

export function renderListingOverlay(
  resultEl: Element,
  book: BookResult,
  state: ExtensionState,
  bookType: BookType,
  marketplace: Marketplace,
  settings?: UserSettings | null,
  options: OverlayOptions = {},
): void {
  const pending = Boolean(options.pending);
  const existing = resultEl.querySelector(`.${OVERLAY_CLASS}`);
  if (existing) existing.remove();

  const thresholds = getThresholdsForBookType(bookType, settings);
  const revThreshold = getRevenueThreshold(marketplace, thresholds);
  const fields: HTMLElement[] = [];

  if (isFieldVisible(state, 'bsr')) {
    fields.push(
      book.bsr !== null
        ? bsrField(book.bsr, marketplace, bsrColor(book.bsr, thresholds), bsrReason(book.bsr, thresholds))
        : missingField('BSR', pending, "Amazon didn't show a sales rank for this edition"),
    );
  }
  if (isFieldVisible(state, 'reviewCount')) {
    fields.push(
      book.reviewCount !== null
        ? fieldEl(
            'Reviews',
            book.reviewCount.toLocaleString('en-GB'),
            reviewColor(book.reviewCount, thresholds),
            reviewReason(book.reviewCount, thresholds),
          )
        : missingField('Reviews', false, 'No review count shown in the search result'),
    );
  }
  if (isFieldVisible(state, 'publicationDate') && book.publicationDate) {
    const span = el('span', classNames('kdp-field', DOT_CLASS.grey));
    span.textContent = describeAge(book.publicationDate, book.reviewCount);
    span.title = `Publication date: ${new Date(book.publicationDate).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}`;
    fields.push(span);
  }
  if (isFieldVisible(state, 'indiePublished')) {
    if (book.publisherType === 'indie' || book.publisherType === 'traditional') {
      const label = book.publisherType === 'indie' ? 'Indie' : 'Traditional';
      fields.push(
        fieldEl('Publisher', label, indieColor(book.publisherType), publisherReason(book.publisherType)),
      );
    } else {
      fields.push(missingField('Publisher', pending, 'Publisher not listed on the product page'));
    }
  }
  const category = primaryCategory(book.categories);
  if (isFieldVisible(state, 'categories') && category) {
    const span = fieldEl('Category', category, 'grey');
    span.title = book.categories.join(' · ');
    fields.push(span);
  }
  if (isFieldVisible(state, 'estimatedRevenue')) {
    fields.push(
      book.estimatedMonthlyRevenue !== null
        ? fieldEl(
            'Est. revenue',
            `${formatCurrency(book.estimatedMonthlyRevenue, marketplace)}/mo`,
            revenueColor(book.estimatedMonthlyRevenue, revThreshold),
            revenueReason(
              book.estimatedMonthlyRevenue,
              revThreshold,
              formatCurrency(revThreshold, marketplace),
            ),
          )
        : missingField(
            'Est. revenue',
            pending && book.bsr === null,
            book.price === null
              ? 'No price shown in the search result'
              : 'Needs a sales rank to estimate',
          ),
    );
  }
  if (isFieldVisible(state, 'asin')) {
    fields.push(fieldEl('ASIN', book.asin, 'grey'));
  }

  if (fields.length === 0) return;

  const overlay = el('div', OVERLAY_CLASS);
  const row = el('div', 'kdp-overlay-row');
  fields.forEach((f) => row.appendChild(f));
  row.appendChild(bookMenu(book, marketplace));
  overlay.appendChild(row);

  const anchor =
    resultEl.querySelector('.a-row.a-size-base.a-color-secondary') ??
    resultEl.querySelector('h2')?.parentElement ??
    resultEl;
  if (anchor instanceof HTMLElement) {
    anchor.insertAdjacentElement('afterend', overlay);
  } else {
    resultEl.appendChild(overlay);
  }
}

const COLOUR_MEANING: Record<keyof typeof DOT_CLASS, string> = {
  green: 'meets target',
  amber: 'borderline',
  red: 'falls short',
  grey: 'no rating',
};

/**
 * One labelled value. Coloured fields say why in a tooltip, and carry their
 * meaning as hidden text so it isn't conveyed by colour alone.
 */
function fieldEl(
  label: string,
  value: string,
  color: keyof typeof DOT_CLASS,
  reason?: string,
): HTMLSpanElement {
  const span = el('span', classNames('kdp-field', DOT_CLASS[color]));
  span.textContent = `${label}: ${value}`;
  if (color !== 'grey') {
    span.appendChild(el('span', 'kdp-sr', ` (${COLOUR_MEANING[color]})`));
    if (reason) span.title = `${capitalise(COLOUR_MEANING[color])}: ${reason}`;
  }
  return span;
}

/** Keepa's domain numbers: 1 is amazon.com, 2 is amazon.co.uk. */
const KEEPA_DOMAIN: Record<Marketplace, number> = { us: 1, uk: 2 };

/** Links out from one book: its product page, price history, the author's other books. */
export function bookLinks(
  book: BookResult,
  marketplace: Marketplace,
): Array<{ label: string; href: string }> {
  const base = MARKETPLACES[marketplace].searchBase;
  const links = [
    { label: 'Open product page', href: `${base}/dp/${book.asin}` },
    {
      label: 'Price and rank history (Keepa)',
      href: `https://keepa.com/#!product/${KEEPA_DOMAIN[marketplace]}-${book.asin}`,
    },
  ];
  if (book.author) {
    const params = new URLSearchParams({ 'field-author': book.author, i: 'stripbooks' });
    links.push({ label: `More by ${book.author}`, href: `${base}/s?${params.toString()}` });
  }
  return links;
}

/** A ⋯ button at the end of the strip with copy and link-out actions. */
function bookMenu(book: BookResult, marketplace: Marketplace): HTMLElement {
  const wrap = el('span', 'kdp-book-menu');
  const toggle = el('button', 'kdp-book-menu-btn');
  toggle.type = 'button';
  toggle.setAttribute('aria-label', `More for ${book.title || book.asin}`);
  toggle.setAttribute('aria-expanded', 'false');
  toggle.appendChild(iconElement('more', 14));
  wrap.appendChild(toggle);

  const menu = el('div', 'kdp-book-menu-list');
  menu.hidden = true;
  const copy = el('button', '', `Copy ASIN ${book.asin}`);
  copy.type = 'button';
  copy.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    await navigator.clipboard.writeText(book.asin);
    copy.textContent = 'ASIN copied';
  });
  menu.appendChild(copy);
  for (const link of bookLinks(book, marketplace)) {
    const a = el('a', '', link.label);
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.addEventListener('click', (e) => e.stopPropagation());
    menu.appendChild(a);
  }
  wrap.appendChild(menu);

  const close = (event: MouseEvent) => {
    if (!wrap.contains(event.target as Node)) setOpen(false);
  };
  const setOpen = (open: boolean) => {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) document.addEventListener('mousedown', close);
    else document.removeEventListener('mousedown', close);
  };
  toggle.addEventListener('click', (e) => {
    // Amazon makes whole cards clickable; keep the click on the menu.
    e.preventDefault();
    e.stopPropagation();
    setOpen(menu.hidden);
  });
  return wrap;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function bsrField(
  bsr: number,
  marketplace: Marketplace,
  color: keyof typeof DOT_CLASS,
  reason: string,
): HTMLSpanElement {
  const plain = describeBsr(bsr, marketplace);
  const span = fieldEl('BSR', `#${bsr.toLocaleString('en-GB')} (${plain})`, color, reason);
  const perDay = salesPerDayLabel(bsr, marketplace);
  const count = perDay.replace(/[≈/day]/g, '');
  const sales =
    perDay === '<1/day'
      ? 'fewer than 1 sale a day'
      : perDay.includes('+')
        ? `over ${count.replace('+', '')} sales a day`
        : `about ${count} sales a day`;
  const salesLine = `Sales rank #${bsr.toLocaleString('en-GB')}: ${sales} (${bsrTier(bsr)}). An estimate, not Amazon data.`;
  span.title = span.title ? `${span.title}\n${salesLine}` : salesLine;
  return span;
}

/** A field with no value: "…" while it may still arrive, "n/a" with a reason once it won't. */
function missingField(label: string, pending: boolean, reason: string): HTMLSpanElement {
  const span = fieldEl(label, pending ? LOADING : UNAVAILABLE, 'grey');
  span.classList.add(pending ? 'kdp-field-loading' : 'kdp-field-na');
  span.title = pending ? 'Loading from the product page…' : reason;
  return span;
}

export function updateListingBsr(
  resultEl: Element,
  book: BookResult,
  state: ExtensionState,
  bookType: BookType,
  marketplace: Marketplace,
  settings?: UserSettings | null,
): void {
  renderListingOverlay(resultEl, book, state, bookType, marketplace, settings);
}

export function findResultElementByAsin(asin: string): Element | null {
  const selectors = [
    `[data-asin="${asin}"]`,
    `a[href*="/dp/${asin}"]`,
    `a[href*="/gp/product/${asin}"]`,
  ];
  const match = document.querySelector(selectors.join(','));
  if (!match) return null;
  return findResultContainer(match, asin);
}

function findResultContainer(match: Element, asin: string): Element {
  const selectors = [
    '[data-component-type="s-search-result"]',
    '.s-result-item',
    '[role="listitem"]',
    'motion\\:div',
  ];

  for (const selector of selectors) {
    const container = match.closest(selector);
    if (container && containsAsin(container, asin)) return container;
  }
  return match;
}

function containsAsin(el: Element, asin: string): boolean {
  return (
    el.getAttribute('data-asin') === asin ||
    el.querySelector(
      `[data-asin="${asin}"], a[href*="/dp/${asin}"], a[href*="/gp/product/${asin}"]`,
    ) !== null
  );
}

