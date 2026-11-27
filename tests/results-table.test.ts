import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COLUMNS,
  removeResultsTable,
  renderResultsTable,
  resetResultsTableState,
  sortBooks,
  tableToCsv,
  type TableContext,
} from '@/content/results-table';
import { renderAnalysisPanel } from '@/content/keyword-analysis-panel';
import { buildKeywordAnalysis } from '@/lib/analysis';
import { getThresholdSet } from '@/lib/modes';
import { makeBook, makeState } from './helpers/book';

const thresholds = getThresholdSet('fiction');
const ctx = (pending: string[] = []): TableContext => ({
  marketplace: 'uk',
  thresholds,
  revenueThreshold: thresholds.topThreeRevenueThresholdGbp,
  pending: new Set(pending),
});

const books = [
  makeBook({ asin: 'A1', title: 'Alpha', searchPosition: 1, bsr: 50_000, reviewCount: 10, price: 3 }),
  makeBook({ asin: 'B2', title: 'Bravo', searchPosition: 2, bsr: null, reviewCount: 900, price: 9 }),
  makeBook({ asin: 'C3', title: 'Charlie, the "cat"', searchPosition: 3, bsr: 2_000, reviewCount: 300, price: 5 }),
];

describe('results table data', () => {
  it('sorts by a column, with missing values last in both directions', () => {
    const ids = (key: string, direction: 'asc' | 'desc') =>
      sortBooks(books, ctx(), { key, direction }).map((b) => b.asin);
    expect(ids('bsr', 'asc')).toEqual(['C3', 'A1', 'B2']);
    expect(ids('bsr', 'desc')).toEqual(['A1', 'C3', 'B2']);
    expect(ids('reviews', 'desc')).toEqual(['B2', 'C3', 'A1']);
    expect(ids('title', 'asc')).toEqual(['A1', 'B2', 'C3']);
  });

  it('shows "…" for values still loading and "n/a" when there is none', () => {
    const bsr = COLUMNS.find((c) => c.key === 'bsr')!;
    expect(bsr.cell(books[1], ctx(['B2'])).text).toBe('…');
    expect(bsr.cell(books[1], ctx()).text).toBe('n/a');
    expect(bsr.cell(books[2], ctx()).text).toBe('#2,000 (≈74/day)');
  });

  it('exports the shown columns as CSV, blanking missing values', () => {
    const columns = COLUMNS.filter((c) => ['position', 'title', 'bsr'].includes(c.key));
    const csv = tableToCsv(books, ctx(), columns).split('\n');
    expect(csv[0]).toBe('#,Title,BSR');
    expect(csv[2]).toBe('2,Bravo,');
    expect(csv[3]).toBe('3,"Charlie, the ""cat""","#2,000 (≈74/day)"');
  });
});

describe('results table on the page', () => {
  beforeEach(() => {
    resetResultsTableState();
    document.body.innerHTML = `
      <div data-component-type="s-search-results"></div>
      <div data-component-type="s-search-result" data-asin="C3"></div>`;
  });

  function draw(visibility: Record<string, boolean> = {}): HTMLElement {
    const anchor = document.querySelector('[data-component-type="s-search-results"]')!;
    renderResultsTable(anchor, books, ctx(), visibility, 'cosy mystery');
    return document.getElementById('kdp-results-table')!;
  }

  it('follows the Customise settings for which columns show', () => {
    const table = draw({ asin: false, reviewCount: false });
    const headers = Array.from(table.querySelectorAll('th')).map((th) => th.textContent);
    expect(headers).toContain('Title');
    expect(headers).not.toContain('ASIN');
    expect(headers).not.toContain('Reviews');
  });

  it('sorts when a header is clicked, and reverses on a second click', () => {
    let table = draw();
    const header = () =>
      Array.from(document.querySelectorAll<HTMLButtonElement>('#kdp-results-table .kdp-sort-btn')).find(
        (b) => b.textContent?.startsWith('Reviews'),
      )!;
    header().click();
    table = document.getElementById('kdp-results-table')!;
    const order = () =>
      Array.from(document.querySelectorAll<HTMLElement>('#kdp-results-table tbody tr')).map(
        (tr) => tr.dataset.asin,
      );
    expect(order()).toEqual(['B2', 'C3', 'A1']);
    expect(table.querySelector('th[aria-sort="descending"]')).not.toBeNull();
    header().click();
    expect(order()).toEqual(['A1', 'C3', 'B2']);
  });

  it('jumps to a book when its title is clicked', () => {
    draw();
    const scroll = vi.fn();
    const target = document.querySelector<HTMLElement>('[data-component-type="s-search-result"][data-asin="C3"]')!;
    target.scrollIntoView = scroll;
    Array.from(document.querySelectorAll<HTMLButtonElement>('.kdp-table-title'))
      .find((b) => b.textContent?.startsWith('Charlie'))!
      .click();
    expect(scroll).toHaveBeenCalled();
    expect(target.classList.contains('kdp-flash')).toBe(true);
    removeResultsTable();
    expect(document.getElementById('kdp-results-table')).toBeNull();
  });

  it('offers a Table button in the panel once there is an analysis', () => {
    const onToggleTable = vi.fn();
    renderAnalysisPanel(null, makeState(), { loading: true, onToggleTable });
    const btn = () => document.querySelector<HTMLButtonElement>('.kdp-table-toggle')!;
    expect(btn().hidden).toBe(true);

    const analysis = buildKeywordAnalysis({
      keyword: 'cosy mystery',
      marketplace: 'uk',
      bookType: 'fiction',
      searchUrl: 'https://www.amazon.co.uk/s?k=cosy+mystery',
      bookResults: books,
      resultCount: 3,
      titleMatchCount: 1,
      titleMatchSampleSize: 3,
    });
    renderAnalysisPanel(analysis, makeState(), { loading: false, onToggleTable, tableOpen: false });
    expect(btn().hidden).toBe(false);
    expect(btn().textContent).toBe('Table of all books');
    btn().click();
    expect(onToggleTable).toHaveBeenCalledTimes(1);
    renderAnalysisPanel(analysis, makeState(), { loading: false, onToggleTable, tableOpen: true });
    expect(btn().textContent).toBe('Hide table');
  });
});
