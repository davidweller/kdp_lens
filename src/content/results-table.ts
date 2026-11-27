import { el, classNames } from '@/lib/dom-utils';
import { formatCurrency } from '@/lib/marketplaces';
import { salesPerDayLabel } from '@/lib/bsr-tier';
import { describeAge, isPreorder, monthsSince } from '@/lib/book-age';
import { downloadCsv } from '@/lib/export';
import {
  DOT_CLASS,
  bsrColor,
  indieColor,
  reviewColor,
  revenueColor,
  type ThresholdColor,
} from '@/lib/threshold-colors';
import type { BookResult, Marketplace, ThresholdSet } from '@/lib/types';

const TABLE_ID = 'kdp-results-table';

export interface TableContext {
  marketplace: Marketplace;
  thresholds: ThresholdSet;
  revenueThreshold: number;
  /** ASINs whose product details are still being fetched. */
  pending: Set<string>;
}

export interface Cell {
  text: string;
  /** Value to sort by; null sorts last. */
  sort: number | string | null;
  dot?: ThresholdColor;
}

export interface Column {
  key: string;
  label: string;
  /** The Customise-what's-shown setting this column follows, if any. */
  visibilityKey?: string;
  numeric?: boolean;
  cell: (book: BookResult, ctx: TableContext) => Cell;
}

const missing = (book: BookResult, ctx: TableContext, waitsOnFetch: boolean): Cell => ({
  text: waitsOnFetch && ctx.pending.has(book.asin) ? '…' : 'n/a',
  sort: null,
});

export const COLUMNS: Column[] = [
  {
    key: 'position',
    label: '#',
    numeric: true,
    cell: (b) => ({ text: String(b.searchPosition), sort: b.searchPosition }),
  },
  {
    key: 'title',
    label: 'Title',
    cell: (b) => ({ text: b.title, sort: b.title.toLowerCase() }),
  },
  {
    key: 'bsr',
    label: 'BSR',
    visibilityKey: 'bsr',
    numeric: true,
    cell: (b, ctx) =>
      b.bsr === null
        ? missing(b, ctx, true)
        : {
            text: `#${b.bsr.toLocaleString('en-GB')} (${salesPerDayLabel(b.bsr, ctx.marketplace)})`,
            sort: b.bsr,
            dot: bsrColor(b.bsr, ctx.thresholds),
          },
  },
  {
    key: 'reviews',
    label: 'Reviews',
    visibilityKey: 'reviewCount',
    numeric: true,
    cell: (b, ctx) =>
      b.reviewCount === null
        ? missing(b, ctx, false)
        : {
            text: b.reviewCount.toLocaleString('en-GB'),
            sort: b.reviewCount,
            dot: reviewColor(b.reviewCount, ctx.thresholds),
          },
  },
  {
    key: 'price',
    label: 'Price',
    numeric: true,
    cell: (b, ctx) =>
      b.price === null
        ? missing(b, ctx, false)
        : { text: formatCurrency(b.price, ctx.marketplace), sort: b.price },
  },
  {
    key: 'revenue',
    label: 'Est. revenue / mo',
    visibilityKey: 'estimatedRevenue',
    numeric: true,
    cell: (b, ctx) =>
      b.estimatedMonthlyRevenue === null
        ? missing(b, ctx, b.bsr === null)
        : {
            text: formatCurrency(b.estimatedMonthlyRevenue, ctx.marketplace),
            sort: b.estimatedMonthlyRevenue,
            dot: revenueColor(b.estimatedMonthlyRevenue, ctx.revenueThreshold),
          },
  },
  {
    key: 'age',
    label: 'Age',
    visibilityKey: 'publicationDate',
    cell: (b, ctx) =>
      b.publicationDate === null
        ? missing(b, ctx, false)
        : {
            text: describeAge(b.publicationDate, b.reviewCount).replace(/^Published /, ''),
            // Pre-orders sort as the newest.
            sort: isPreorder(b.publicationDate) ? -1 : monthsSince(b.publicationDate),
          },
  },
  {
    key: 'publisher',
    label: 'Publisher',
    visibilityKey: 'indiePublished',
    cell: (b, ctx) =>
      b.publisherType === 'indie' || b.publisherType === 'traditional'
        ? {
            text: b.publisherType === 'indie' ? 'Indie' : 'Traditional',
            sort: b.publisherType,
            dot: indieColor(b.publisherType),
          }
        : missing(b, ctx, true),
  },
  {
    key: 'asin',
    label: 'ASIN',
    visibilityKey: 'asin',
    cell: (b) => ({ text: b.asin, sort: b.asin }),
  },
];

export interface SortState {
  key: string;
  direction: 'asc' | 'desc';
}

/** Rows in display order. Missing values always sort last, whichever direction. */
export function sortBooks(
  books: BookResult[],
  ctx: TableContext,
  sort: SortState,
): BookResult[] {
  const column = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[0];
  const factor = sort.direction === 'asc' ? 1 : -1;
  return [...books].sort((a, b) => {
    const va = column.cell(a, ctx).sort;
    const vb = column.cell(b, ctx).sort;
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    return (va < vb ? -1 : va > vb ? 1 : 0) * factor;
  });
}

export function tableToCsv(books: BookResult[], ctx: TableContext, columns: Column[]): string {
  const escape = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = columns.map((c) => escape(c.label)).join(',');
  const rows = books.map((b) =>
    columns
      .map((c) => {
        const cell = c.cell(b, ctx);
        return escape(cell.text === '…' || cell.text === 'n/a' ? '' : cell.text);
      })
      .join(','),
  );
  return [header, ...rows].join('\n');
}

// Table state survives re-renders as data arrives.
let sortState: SortState = { key: 'position', direction: 'asc' };
let hiddenColumns: Set<string> | null = null;

export function removeResultsTable(): void {
  document.getElementById(TABLE_ID)?.remove();
}

export function resetResultsTableState(): void {
  sortState = { key: 'position', direction: 'asc' };
  hiddenColumns = null;
}

export function isResultsTableOpen(): boolean {
  return document.getElementById(TABLE_ID) !== null;
}

/**
 * Draws (or redraws) the table just below the Keyword Analysis panel.
 * Column visibility starts from the Customise-what's-shown settings.
 */
export function renderResultsTable(
  anchor: Element,
  books: BookResult[],
  ctx: TableContext,
  visibility: Record<string, boolean>,
  keyword: string,
): void {
  if (!hiddenColumns) {
    hiddenColumns = new Set(
      COLUMNS.filter((c) => c.visibilityKey && visibility[c.visibilityKey] === false).map(
        (c) => c.key,
      ),
    );
  }
  const columns = COLUMNS.filter((c) => !hiddenColumns!.has(c.key));
  const rows = sortBooks(books, ctx, sortState);
  const rerender = () => renderResultsTable(anchor, books, ctx, visibility, keyword);

  const existing = document.getElementById(TABLE_ID);
  const wrap = el('div', 'kdp-results-table');
  wrap.id = TABLE_ID;

  const toolbar = el('div', 'kdp-table-toolbar');
  toolbar.appendChild(el('span', 'kdp-table-count', `${books.length} books on this page`));
  toolbar.appendChild(columnMenu(rerender));
  const exportBtn = el('button', 'kdp-table-btn', 'Export this search');
  exportBtn.type = 'button';
  exportBtn.addEventListener('click', () => {
    const date = new Date().toISOString().slice(0, 10);
    const slug = keyword.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    downloadCsv(tableToCsv(rows, ctx, columns), `kdp-search-${slug}-${date}.csv`);
  });
  toolbar.appendChild(exportBtn);
  wrap.appendChild(toolbar);

  const scroller = el('div', 'kdp-table-scroll');
  const table = el('table');
  const thead = el('thead');
  const headRow = el('tr');
  for (const column of columns) {
    const th = el('th');
    if (column.numeric) th.classList.add('num');
    const active = sortState.key === column.key;
    th.setAttribute(
      'aria-sort',
      active ? (sortState.direction === 'asc' ? 'ascending' : 'descending') : 'none',
    );
    const btn = el(
      'button',
      'kdp-sort-btn',
      `${column.label}${active ? (sortState.direction === 'asc' ? ' ▲' : ' ▼') : ''}`,
    );
    btn.type = 'button';
    btn.addEventListener('click', () => {
      sortState =
        sortState.key === column.key
          ? { key: column.key, direction: sortState.direction === 'asc' ? 'desc' : 'asc' }
          : { key: column.key, direction: column.numeric && column.key !== 'position' && column.key !== 'bsr' ? 'desc' : 'asc' };
      rerender();
    });
    th.appendChild(btn);
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = el('tbody');
  for (const book of rows) {
    const tr = el('tr');
    tr.dataset.asin = book.asin;
    for (const column of columns) {
      const cell = column.cell(book, ctx);
      const td = el('td', classNames(column.numeric && 'num'));
      if (column.key === 'title') {
        const link = el('button', 'kdp-table-title', cell.text);
        link.type = 'button';
        link.title = `${cell.text}\nShow this book on the page`;
        link.addEventListener('click', () => scrollToBook(book.asin));
        td.appendChild(link);
      } else {
        const span = el('span', classNames('kdp-field', cell.dot && DOT_CLASS[cell.dot]), cell.text);
        td.appendChild(span);
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  scroller.appendChild(table);
  wrap.appendChild(scroller);

  if (existing) {
    // Keep the scroll position while values fill in.
    const oldScroll = existing.querySelector('.kdp-table-scroll')?.scrollTop ?? 0;
    existing.replaceWith(wrap);
    scroller.scrollTop = oldScroll;
  } else {
    anchor.insertAdjacentElement('afterend', wrap);
  }
}

function columnMenu(rerender: () => void): HTMLElement {
  const details = el('details', 'kdp-table-columns');
  details.appendChild(el('summary', 'kdp-table-btn', 'Columns'));
  const list = el('div', 'kdp-table-columns-list');
  for (const column of COLUMNS) {
    if (column.key === 'title') continue;
    const label = el('label');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = !hiddenColumns!.has(column.key);
    box.addEventListener('change', () => {
      if (box.checked) hiddenColumns!.delete(column.key);
      else hiddenColumns!.add(column.key);
      rerender();
      document.querySelector<HTMLDetailsElement>(`#${TABLE_ID} .kdp-table-columns`)!.open = true;
    });
    label.append(box, ` ${column.label}`);
    list.appendChild(label);
  }
  details.appendChild(list);
  return details;
}

function scrollToBook(asin: string): void {
  const target =
    document.querySelector(`[data-component-type="s-search-result"][data-asin="${asin}"]`) ??
    document.querySelector(`[data-asin="${asin}"]`);
  if (!(target instanceof HTMLElement)) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.add('kdp-flash');
  setTimeout(() => target.classList.remove('kdp-flash'), 1600);
}
