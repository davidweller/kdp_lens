import { buildKeywordAnalysis } from '@/lib/analysis';
import {
  mergeParsedBooks,
  parseSearchResults,
  parseResultCount,
} from '@/lib/amazon-parser';
import { estimateMonthlyRevenue } from '@/lib/revenue-estimator';
import {
  detectMarketplace,
  getKeywordFromUrl,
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
  showParseError,
  showToast,
} from './keyword-analysis-panel';
import { syncFocusMode } from './focus-mode';
import { initAutocompletePanel, teardownAutocompletePanel } from './autocomplete-panel';
import { debounce } from '@/lib/dom-utils';

let books: BookResult[] = [];
let analysis: KeywordAnalysis | null = null;
let state: ExtensionState;
let settings: UserSettings;
let bsrPending = 0;
const analysisBsrAsins = new Set<string>();
const pendingDetailAsins = new Set<string>();
const completedDetailAsins = new Set<string>();
let reanalyzeId: string | null = null;

const KDP_ROOT_SELECTOR =
  '.kdp-analysis-panel, .kdp-overlay, .kdp-autocomplete-panel, .kdp-ac-context-menu, .kdp-error-banner, .kdp-toast';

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
  document.querySelectorAll('.kdp-overlay').forEach((el) => el.remove());
  teardownAutocompletePanel();
  syncFocusMode('research');
  analysisBsrAsins.clear();
  pendingDetailAsins.clear();
  completedDetailAsins.clear();
  bsrPending = 0;
}

async function syncAutocompletePanel(
  pageMarketplace: Marketplace | null,
): Promise<void> {
  if (!pageMarketplace) {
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

  try {
    const parsed = parseSearchResults(document, marketplace, keyword);
    books = mergeParsedBooks(parsed, books);
    if (books.length === 0) {
      showParseError();
      return;
    }

    const titleMatchCount = books.filter((b) => b.hasExactTitleMatch).length;
    const titleMatchSampleSize = books.length;
    const resultCount = parseResultCount(document) || books.length;

    renderAnalysisPanel(null, state, {
      loading: true,
      focusTheme: state.uiMode === 'focus',
    });

    renderAllOverlays();

    const analysisSample = books.slice(0, settings.bsrSampleSize);
    analysisBsrAsins.clear();
    for (const book of analysisSample) {
      if (book.bsr === null && !completedDetailAsins.has(book.asin)) {
        analysisBsrAsins.add(book.asin);
      }
    }
    bsrPending = analysisBsrAsins.size;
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
      showParseError();
    }
  }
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
    loading: bsrPending > 0,
    focusTheme: state.uiMode === 'focus',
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
    loading: false,
    focusTheme: state.uiMode === 'focus',
    onSave: () => void handleSave(),
  });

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

  if (!wasAnalysisPending) return;
  updateAnalysisAfterBsrResult();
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
      renderListingOverlay(el, book, state, state.bookType, marketplace, settings);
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
  };
  await saveKeyword(record);
  showToast(`Saved "${analysis.keyword}" (${analysis.opportunityScore}/100)`);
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
  };
  await saveKeyword(updated);
  showToast(`Updated. Score ${oldScore} → ${analysis.opportunityScore}`);
}

void init();

