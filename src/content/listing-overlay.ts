import { formatCurrency, getRevenueThreshold } from '@/lib/marketplaces';
import { getThresholdsForBookType, DOT_CLASS, bsrColor, reviewColor, revenueColor, indieColor } from '@/lib/threshold-colors';
import { el, classNames } from '@/lib/dom-utils';
import { isFieldVisible } from '@/lib/storage';
import type {
  BookResult,
  BookType,
  ExtensionState,
  Marketplace,
  UserSettings,
} from '@/lib/types';

const OVERLAY_CLASS = 'kdp-overlay';

export function renderListingOverlay(
  resultEl: Element,
  book: BookResult,
  state: ExtensionState,
  bookType: BookType,
  marketplace: Marketplace,
  settings?: UserSettings | null,
): void {
  const existing = resultEl.querySelector(`.${OVERLAY_CLASS}`);
  if (existing) existing.remove();

  const thresholds = getThresholdsForBookType(bookType, settings);
  const revThreshold = getRevenueThreshold(marketplace, thresholds);
  const fields: HTMLElement[] = [];

  if (isFieldVisible(state, 'bsr')) {
    const color = bsrColor(book.bsr, thresholds);
    fields.push(
      fieldEl(
        'BSR',
        book.bsr !== null ? `#${book.bsr.toLocaleString()}` : '—',
        color,
      ),
    );
  }
  if (isFieldVisible(state, 'reviewCount')) {
    fields.push(
      fieldEl(
        'Reviews',
        book.reviewCount !== null ? book.reviewCount.toLocaleString() : '—',
        reviewColor(book.reviewCount, thresholds),
      ),
    );
  }
  if (isFieldVisible(state, 'publicationDate') && book.publicationDate) {
    const d = new Date(book.publicationDate);
    const label = d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
    fields.push(fieldEl('Published', label, 'grey'));
  }
  if (isFieldVisible(state, 'indiePublished')) {
    const label =
      book.publisherType === 'indie'
        ? 'Indie'
        : book.publisherType === 'traditional'
          ? 'Traditional'
          : 'Unknown';
    fields.push(fieldEl('Publisher', label, indieColor(book.publisherType)));
  }
  if (isFieldVisible(state, 'categories') && book.categories.length > 0) {
    const cat = book.categories[0];
    const span = fieldEl('Category', cat, 'grey');
    span.title = book.categories.join(' › ');
    fields.push(span);
  }
  if (isFieldVisible(state, 'estimatedRevenue')) {
    fields.push(
      fieldEl(
        'Est. revenue',
        book.estimatedMonthlyRevenue !== null
          ? `${formatCurrency(book.estimatedMonthlyRevenue, marketplace)}/mo`
          : '—',
        revenueColor(book.estimatedMonthlyRevenue, revThreshold),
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

function fieldEl(
  label: string,
  value: string,
  color: keyof typeof DOT_CLASS,
): HTMLSpanElement {
  const span = el('span', classNames('kdp-field', DOT_CLASS[color]));
  span.textContent = `${label}: ${value}`;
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

