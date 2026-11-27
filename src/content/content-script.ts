import { buildKeywordAnalysis } from '@/lib/analysis';
import {
  mergeParsedBooks,
  parseSearchResults,
  parseResultCount,
  parseResultCountDetail,
} from '@/lib/amazon-parser';
import { estimateMonthlyRevenue } from '@/lib/revenue-estimator';
import {
  detectMarketplace,
  buildSearchUrl,
  getKeywordFromUrl,
  getRevenueThreshold,
  isBookSearch,
  isSearchPage,
  normalizeAmazonUrl,
  resolveMarketplacePreference,
} from '@/lib/marketplaces';
import {
  getExtensionState,
  getUserSettings,
  subscribeStorage,
  saveKeyword,
  getSavedKeywords,
  setExtensionState,
} from '@/lib/storage';
import type {
  BookResult,
  ExtensionState,
  KeywordAnalysis,
  Marketplace,
  MessageType,
  SavedKeyword,
  UserSettings,
} from '@/lib/types';
import { renderListingOverlay, findResultElementByAsin, updateListingBsr } from './listing-overlay';
import {
  renderAnalysisPanel,
  removeAnalysisPanel,
  showNotBookSearch,
  showParseError,
  showToast,
  type AnalysisPanelOptions,
} from './keyword-analysis-panel';
import { syncFocusMode } from './focus-mode';
import { removeResultsTable, renderResultsTable } from './results-table';
import { getThresholdsForBookType } from '@/lib/threshold-colors';
import { initAutocompletePanel, teardownAutocompletePanel } from './autocomplete-panel';
import { debounce } from '@/lib/dom-utils';

let books: BookResult[] = [];
let analysis: KeywordAnalysis | null = null;
let state: ExtensionState;
let settings: UserSettings;
let bsrPending = 0;
let bsrTotal = 0;
let tableOpen = false;
const analysisBsrAsins = new Set<string>();
const pendingDetailAsins = new Set<string>();
const completedDetailAsins = new Set<string>();
let reanalyzeId: string | null = null;

const KDP_ROOT_SELECTOR =
  '.kdp-analysis-panel, .kdp-results-table, .kdp-notice, .kdp-overlay, .kdp-autocomplete-panel, .kdp-ac-context-menu, .kdp-error-banner, .kdp-toast';

async function init(): Promise<void> {
  const url = normalizeAmazonUrl(location.href);
  const marketplace = detectMarketplace(url);
  if (!marketplace) return;

  state = await getExtensionState();
  settings = await getUserSettings();
  if (!state.enabled) return;

  void syncAutocompletePanel(marketplace);

  subscribeStorage((changes) => {
    if (changes.extensionState) {
      void reload();
    }
    if (changes.userSettings) {
      void reload();
    }
  });

  chrome.runtime.onMessage.addListener(onMessage);

  if (!isSearchPage(url)) return;

  const params = new URL(url).searchParams;
  reanalyzeId = params.get('kdp_reanalyze');

  syncFocusMode(state.uiMode);
  await runAnalysis();
  observeResults();
}

async function reload(): Promise<void> {
  state = await getExtensionState();
  settings = await getUserSettings();
  if (!state.enabled) {
    teardown();
    return;
  }

  void syncAutocompletePanel(detectMarketplace(location.href));

  if (!isSearchPage(location.href)) {
    syncFocusMode('research');
    return;
  }

  syncFocusMode(state.uiMode);
  await runAnalysis();
}

function teardown(): void {
  removeAnalysisPanel();
  removeResultsTable();
  tableOpen = false;
  document.querySelectorAll('.kdp-overlay').forEach((el) => el.remove());
  teardownAutocompletePanel();
  syncFocusMode('research');
  analysisBsrAsins.clear();
  pendingDetailAsins.clear();
  completedDetailAsins.clear();
  bsrPending = 0;
  bsrTotal = 0;
}

async function syncAutocompletePanel(
  pageMarketplace: Marketplace | null,
): Promise<void> {
  if (!pageMarketplace || state.fieldVisibility.autocomplete === false) {
    teardownAutocompletePanel();
    return;
  }

  const marketplace = resolveMarketplacePreference(
    pageMarketplace,
    settings.defaultMarketplace,
  );
  await initAutocompletePanel(
    marketplace,
    state.bookType,
    state,
    state.uiMode === 'focus',
  );
}

async function runAnalysis(): Promise<void> {
  const marketplace = detectMarketplace(location.href)!;
  const keyword = getKeywordFromUrl(location.href);
  if (!keyword) return;

  if (!isBookSearch(location.href, document)) {
    showNotBookSearch(keyword, buildSearchUrl(marketplace, keyword));
    return;
  }

  try {
    const parsed = parseSearchResults(document, marketplace, keyword);
    books = mergeParsedBooks(parsed, books);
    if (books.length === 0) {
      showParseError(retryAnalysis);
      return;
    }

    const titleMatchCount = books.filter((b) => b.hasExactTitleMatch).length;
    const titleMatchSampleSize = books.length;
    const resultCount = parseResultCount(document) || books.length;

    // Placeholders only before the first result; reruns update the values in place.
    if (!analysis) renderAnalysisPanel(null, state, panelOptions(true));

    renderAllOverlays();

    const analysisSample = books.slice(0, settings.bsrSampleSize);
    analysisBsrAsins.clear();
    for (const book of analysisSample) {
      if (book.bsr === null && !completedDetailAsins.has(book.asin)) {
        analysisBsrAsins.add(book.asin);
      }
    }
    bsrPending = analysisBsrAsins.size;
    bsrTotal = bsrPending;
    requestBookDetails(books, marketplace);

    if (bsrPending === 0) {
      finalizeAnalysis(
        keyword,
        marketplace,
        titleMatchCount,
        titleMatchSampleSize,
        resultCount,
      );
    } else {
      updatePartialAnalysis(
        keyword,
        marketplace,
        titleMatchCount,
        titleMatchSampleSize,
        resultCount,
      );
    }
  } catch {
    if (reanalyzeId) {
      showToast('Re-analysis failed. Try again.');
    } else {
      showParseError(retryAnalysis);
    }
  }
}

function panelOptions(loading: boolean): AnalysisPanelOptions {
  return {
    loading,
    focusTheme: state.uiMode === 'focus',
    progress: { done: Math.max(0, bsrTotal - bsrPending), total: bsrTotal },
    bsrSampleSize: settings.bsrSampleSize,
    resultCountIsLowerBound: parseResultCountDetail(document).isLowerBound,
    bookType: state.bookType,
    // Saving the book type triggers reload() through the storage listener,
    // which re-scores from the data already fetched.
    onBookTypeChange: (bookType) => void setExtensionState({ bookType }),
    tableOpen,
    onToggleTable: toggleTable,
  };
}

function toggleTable(): void {
  tableOpen = !tableOpen;
  if (!tableOpen) removeResultsTable();
  rerenderPanel();
  syncTable();
}

function rerenderPanel(): void {
  if (!analysis) return;
  renderAnalysisPanel(analysis, state, {
    ...panelOptions(bsrPending > 0),
    onSave: () => void handleSave(),
  });
  syncTable();
}

/** Redraws the results table, when it's open, with the latest book data. */
function syncTable(): void {
  if (!tableOpen || !analysis) return;
  const anchor = document.getElementById('kdp-keyword-analysis-panel');
  if (!anchor) return;
  const marketplace = detectMarketplace(location.href)!;
  const thresholds = getThresholdsForBookType(state.bookType, settings);
  renderResultsTable(
    anchor,
    books,
    {
      marketplace,
      thresholds,
      revenueThreshold: getRevenueThreshold(marketplace, thresholds),
      pending: pendingDetailAsins,
    },
    state.fieldVisibility,
    analysis.keyword,
  );
}

function retryAnalysis(): void {
  void runAnalysis();
}

function updatePartialAnalysis(
  keyword: string,
  marketplace: Marketplace,
  titleMatchCount: number,
  titleSample: number,
  resultCount: number,
): void {
  analysis = buildKeywordAnalysis({
    keyword,
    marketplace,
    bookType: state.bookType,
    searchUrl: currentSearchUrl(),
    bookResults: books,
    resultCount,
    titleMatchCount,
    titleMatchSampleSize: titleSample,
    settings,
    bsrSampleSize: settings.bsrSampleSize,
  });
  renderAnalysisPanel(analysis, state, {
    ...panelOptions(bsrPending > 0),
    onSave: () => void handleSave(),
  });
}

function finalizeAnalysis(
  keyword: string,
  marketplace: Marketplace,
  titleMatchCount: number,
  titleSample: number,
  resultCount: number,
): void {
  analysis = buildKeywordAnalysis({
    keyword,
    marketplace,
    bookType: state.bookType,
    searchUrl: currentSearchUrl(),
    bookResults: books,
    resultCount,
    titleMatchCount,
    titleMatchSampleSize: titleSample,
    settings,
    bsrSampleSize: settings.bsrSampleSize,
  });
  renderAnalysisPanel(analysis, state, {
    ...panelOptions(false),
    onSave: () => void handleSave(),
  });
  syncTable();

  if (reanalyzeId) {
    void completeReanalyze(reanalyzeId);
  }
}

function onMessage(message: MessageType): void {
  if (message.type !== 'BSR_RESULT') return;
  pendingDetailAsins.delete(message.asin);
  const wasAnalysisPending = analysisBsrAsins.delete(message.asin);
  const book = books.find((b) => b.asin === message.asin);
  if (!book) {
    if (wasAnalysisPending) updateAnalysisAfterBsrResult();
    return;
  }
  completedDetailAsins.add(message.asin);

  book.bsr = message.bsr;
  if (message.publisher !== undefined) {
    book.publisher = message.publisher;
  }
  if (message.publisherType) {
    book.publisherType = message.publisherType;
  }
  if (message.categories) {
    book.categories = message.categories;
  }
  if (message.bsr !== null && book.price !== null) {
    const est = estimateMonthlyRevenue(
      message.bsr,
      book.price,
      detectMarketplace(location.href)!,
      settings.royaltyAssumption,
    );
    book.estimatedMonthlySales = est.sales;
    book.estimatedMonthlyRevenue = est.revenue;
  }

  const resultEl = findResultElementByAsin(message.asin);
  if (resultEl) {
    updateListingBsr(
      resultEl,
      book,
      state,
      state.bookType,
      detectMarketplace(location.href)!,
      settings,
    );
  }

  if (!wasAnalysisPending) {
    // Books 6-10 feed the top-10 revenue average; keep the panel in step when they land late.
    if (analysis && books.indexOf(book) < 10) refreshAnalysis();
    else syncTable();
    return;
  }
  updateAnalysisAfterBsrResult();
}

/** Re-scores from the data already held and redraws, without re-running the search or re-analysis hooks. */
function refreshAnalysis(): void {
  if (!analysis) return;
  analysis = buildKeywordAnalysis({
    keyword: analysis.keyword,
    marketplace: analysis.marketplace,
    bookType: state.bookType,
    searchUrl: analysis.searchUrl,
    bookResults: books,
    resultCount: analysis.resultCount,
    titleMatchCount: analysis.titleMatchCount,
    titleMatchSampleSize: analysis.titleMatchSampleSize,
    settings,
    bsrSampleSize: settings.bsrSampleSize,
  });
  rerenderPanel();
}

function updateAnalysisAfterBsrResult(): void {
  bsrPending = analysisBsrAsins.size;
  if (bsrPending <= 0) {
    const keyword = getKeywordFromUrl(location.href);
    const marketplace = detectMarketplace(location.href)!;
    finalizeAnalysis(
      keyword,
      marketplace,
      books.filter((b) => b.hasExactTitleMatch).length,
      books.length,
      parseResultCount(document) || books.length,
    );
  } else {
    const keyword = getKeywordFromUrl(location.href);
    const marketplace = detectMarketplace(location.href)!;
    updatePartialAnalysis(
      keyword,
      marketplace,
      books.filter((b) => b.hasExactTitleMatch).length,
      books.length,
      parseResultCount(document) || books.length,
    );
  }
}

function requestBookDetails(candidates: BookResult[], marketplace: Marketplace): void {
  const seen = new Set<string>();
  for (const book of candidates) {
    if (seen.has(book.asin)) continue;
    seen.add(book.asin);
    if (pendingDetailAsins.has(book.asin) || completedDetailAsins.has(book.asin)) {
      continue;
    }
    pendingDetailAsins.add(book.asin);
    chrome.runtime.sendMessage({
      type: 'FETCH_BSR',
      asin: book.asin,
      productUrl: book.productUrl,
      marketplace,
    } satisfies MessageType);
  }
}

function renderAllOverlays(): void {
  const marketplace = detectMarketplace(location.href)!;
  for (const book of books) {
    const el = findResultElementByAsin(book.asin);
    if (el) {
      renderListingOverlay(el, book, state, state.bookType, marketplace, settings, {
        pending: !completedDetailAsins.has(book.asin),
      });
    }
  }
}

function isExtensionNode(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) {
    return isExtensionNode(node.parentNode ?? document.body);
  }
  if (!(node instanceof Element)) return false;
  return node.matches(KDP_ROOT_SELECTOR) || node.closest(KDP_ROOT_SELECTOR) !== null;
}

function isExtensionOnlyMutation(mutations: MutationRecord[]): boolean {
  const touched: Node[] = [];
  for (const m of mutations) {
    touched.push(...Array.from(m.addedNodes), ...Array.from(m.removedNodes));
  }
  if (touched.length === 0) return false;
  return touched.every((node) => isExtensionNode(node));
}

function observeResults(): void {
  const target =
    document.querySelector('[data-component-type="s-search-results"]') ??
    document.querySelector('.s-main-slot');
  if (!target) return;
  const handler = debounce((mutations: MutationRecord[]) => {
    if (isExtensionOnlyMutation(mutations)) return;
    void runAnalysis();
  }, 500);
  const observer = new MutationObserver(handler);
  observer.observe(target, { childList: true, subtree: true });
}

async function handleSave(): Promise<void> {
  if (!analysis) return;
  if (bsrPending > 0) {
    showToast('Analysis is still loading. Save when the score is complete.');
    return;
  }
  const record: SavedKeyword = {
    id: crypto.randomUUID(),
    keyword: analysis.keyword,
    marketplace: analysis.marketplace,
    bookType: analysis.bookType,
    searchUrl: analysis.searchUrl,
    savedDate: new Date().toISOString(),
    opportunityScore: analysis.opportunityScore,
    scoreLabel: analysis.scoreLabel,
    headlineSummary: analysis.headlineSummary,
    flags: analysis.flags,
    notes: '',
    tags: [],
    lastAnalysedDate: new Date().toISOString(),
    coverUrl: topCover(analysis.bookResults),
  };
  await saveKeyword(record);
  showToast(`Saved "${analysis.keyword}" (${analysis.opportunityScore}/100)`);
}

/** The cover of the highest-placed result that has one. */
function topCover(results: BookResult[]): string | null {
  return [...results]
    .sort((a, b) => a.searchPosition - b.searchPosition)
    .find((b) => b.coverUrl)?.coverUrl ?? null;
}

function currentSearchUrl(): string {
  try {
    const url = new URL(location.href);
    url.searchParams.delete('kdp_reanalyze');
    return url.toString();
  } catch {
    return location.href;
  }
}

async function completeReanalyze(savedId: string): Promise<void> {
  if (!analysis) return;
  const list = await getSavedKeywords();
  const existing = list.find((k) => k.id === savedId);
  if (!existing) return;

  const oldScore = existing.opportunityScore;
  const updated: SavedKeyword = {
    ...existing,
    opportunityScore: analysis.opportunityScore,
    scoreLabel: analysis.scoreLabel,
    headlineSummary: analysis.headlineSummary,
    flags: analysis.flags,
    lastAnalysedDate: new Date().toISOString(),
    coverUrl: topCover(analysis.bookResults) ?? existing.coverUrl ?? null,
  };
  await saveKeyword(updated);
  showToast(`Updated. Score ${oldScore} → ${analysis.opportunityScore}`);
}

void init();

