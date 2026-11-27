import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExtensionState, UserSettings } from '@/lib/types';

const amazonParserMocks = vi.hoisted(() => ({
  mergeParsedBooks: vi.fn(),
  parseResultCount: vi.fn(),
  parseResultCountDetail: vi.fn(() => ({ count: 0, isLowerBound: false })),
  parseSearchResults: vi.fn(),
}));

const marketplaceMocks = vi.hoisted(() => ({
  detectMarketplace: vi.fn(),
  getKeywordFromUrl: vi.fn(),
  isSearchPage: vi.fn(),
  isBookSearch: vi.fn(() => true),
  buildSearchUrl: vi.fn(() => 'https://www.amazon.co.uk/s?k=x&i=stripbooks'),
  normalizeAmazonUrl: vi.fn(),
  resolveMarketplacePreference: vi.fn(),
}));

const storageMocks = vi.hoisted(() => ({
  getExtensionState: vi.fn(),
  getSavedKeywords: vi.fn(),
  getUserSettings: vi.fn(),
  saveKeyword: vi.fn(),
  subscribeStorage: vi.fn(),
}));

const panelMocks = vi.hoisted(() => ({
  removeAnalysisPanel: vi.fn(),
  renderAnalysisPanel: vi.fn(),
  showNotBookSearch: vi.fn(),
  showParseError: vi.fn(),
  showToast: vi.fn(),
}));

const focusModeMocks = vi.hoisted(() => ({
  syncFocusMode: vi.fn(),
}));

const autocompleteMocks = vi.hoisted(() => ({
  initAutocompletePanel: vi.fn(),
  teardownAutocompletePanel: vi.fn(),
}));

const overlayMocks = vi.hoisted(() => ({
  findResultElementByAsin: vi.fn(),
  renderListingOverlay: vi.fn(),
  updateListingBsr: vi.fn(),
}));

vi.mock('@/lib/amazon-parser', () => amazonParserMocks);
vi.mock('@/lib/marketplaces', () => marketplaceMocks);
vi.mock('@/lib/storage', () => storageMocks);
vi.mock('@/content/keyword-analysis-panel', () => panelMocks);
vi.mock('@/content/focus-mode', () => focusModeMocks);
vi.mock('@/content/autocomplete-panel', () => autocompleteMocks);
vi.mock('@/content/listing-overlay', () => overlayMocks);

const defaultState: ExtensionState = {
  enabled: true,
  uiMode: 'research',
  bookType: 'fiction',
  fieldVisibility: {},
};

const defaultSettings: UserSettings = {
  defaultMode: 'fiction',
  defaultMarketplace: 'auto',
  thresholds: {} as UserSettings['thresholds'],
  scoringWeights: {} as UserSettings['scoringWeights'],
  royaltyAssumption: 0.7,
  includeKuPageReads: false,
  focusModeByDefault: false,
  bsrSampleSize: 5,
  fetchDelayMs: 0,
  fieldVisibility: {},
};

function installChromeMock(): { sendMessage: ReturnType<typeof vi.fn> } {
  const sendMessage = vi.fn();
  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: {
        addListener: vi.fn(),
      },
      sendMessage,
    },
  });
  return { sendMessage };
}

async function loadContentScript(
  url: string,
  isSearch = true,
  isBookSearch = true,
): Promise<{ sendMessage: ReturnType<typeof vi.fn> }> {
  vi.resetModules();
  const chromeMock = installChromeMock();
  document.body.innerHTML = '<div data-component-type="s-search-results"></div>';
  marketplaceMocks.normalizeAmazonUrl.mockReturnValue(url);
  marketplaceMocks.isSearchPage.mockReturnValue(isSearch);
  marketplaceMocks.isBookSearch.mockReturnValue(isBookSearch);
  marketplaceMocks.detectMarketplace.mockReturnValue('uk');
  marketplaceMocks.getKeywordFromUrl.mockReturnValue('cozy mystery');
  marketplaceMocks.resolveMarketplacePreference.mockReturnValue('uk');
  storageMocks.getExtensionState.mockResolvedValue(defaultState);
  storageMocks.getUserSettings.mockResolvedValue(defaultSettings);
  storageMocks.subscribeStorage.mockReturnValue(() => undefined);
  amazonParserMocks.parseSearchResults.mockImplementation(() => {
    throw new Error('parser failed');
  });
  await import('@/content/content-script');
  return chromeMock;
}

describe('content script release error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('initializes autocomplete on non-search Amazon pages without running analysis', async () => {
    const chromeMock = await loadContentScript('https://www.amazon.co.uk/', false);

    await vi.waitFor(() => {
      expect(autocompleteMocks.initAutocompletePanel).toHaveBeenCalledWith(
        'uk',
        'fiction',
        defaultState,
        false,
      );
    });
    expect(focusModeMocks.syncFocusMode).not.toHaveBeenCalled();
    expect(amazonParserMocks.parseSearchResults).not.toHaveBeenCalled();
    expect(panelMocks.showParseError).not.toHaveBeenCalled();
    expect(chromeMock.sendMessage).not.toHaveBeenCalled();
  });

  it('shows the parse error banner without sending debug telemetry', async () => {
    const chromeMock = await loadContentScript('https://www.amazon.co.uk/s?k=cozy+mystery');

    await vi.waitFor(() => {
      expect(panelMocks.showParseError).toHaveBeenCalledTimes(1);
    });
    expect(panelMocks.showToast).not.toHaveBeenCalled();
    expect(chromeMock.sendMessage).not.toHaveBeenCalled();
  });

  it('shows a re-analysis failure toast without sending debug telemetry', async () => {
    const chromeMock = await loadContentScript(
      'https://www.amazon.co.uk/s?k=cozy+mystery&kdp_reanalyze=saved-1',
    );

    await vi.waitFor(() => {
      expect(panelMocks.showToast).toHaveBeenCalledWith('Re-analysis failed. Try again.');
    });
    expect(panelMocks.showParseError).not.toHaveBeenCalled();
    expect(chromeMock.sendMessage).not.toHaveBeenCalled();
  });

  it('shows a link to the Books search instead of analysing a non-book search', async () => {
    const chromeMock = await loadContentScript('https://www.amazon.co.uk/s?k=usb+cable', true, false);

    await vi.waitFor(() => {
      expect(panelMocks.showNotBookSearch).toHaveBeenCalledWith(
        'cozy mystery',
        'https://www.amazon.co.uk/s?k=x&i=stripbooks',
      );
    });
    expect(amazonParserMocks.parseSearchResults).not.toHaveBeenCalled();
    expect(panelMocks.renderAnalysisPanel).not.toHaveBeenCalled();
    expect(chromeMock.sendMessage).not.toHaveBeenCalled();
  });
});
