import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultExtensionState, getDefaultUserSettings } from '@/lib/modes';
import { UK_SEARCH_RESULTS_HTML } from './fixtures/amazon-fixtures';
import type { MessageType } from '@/lib/types';

const storageMocks = vi.hoisted(() => ({
  getExtensionState: vi.fn(),
  getSavedKeywords: vi.fn(),
  getUserSettings: vi.fn(),
  saveKeyword: vi.fn(),
  subscribeStorage: vi.fn(),
}));

const focusModeMocks = vi.hoisted(() => ({
  syncFocusMode: vi.fn(),
}));

const autocompleteMocks = vi.hoisted(() => ({
  initAutocompletePanel: vi.fn(),
  teardownAutocompletePanel: vi.fn(),
}));

const marketplaceMocks = vi.hoisted(() => ({
  detectMarketplace: vi.fn(),
  getKeywordFromUrl: vi.fn(),
  isSearchPage: vi.fn(),
  normalizeAmazonUrl: vi.fn(),
  resolveMarketplacePreference: vi.fn(),
}));

vi.mock('@/lib/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/storage')>()),
  ...storageMocks,
}));
vi.mock('@/content/focus-mode', () => focusModeMocks);
vi.mock('@/content/autocomplete-panel', () => autocompleteMocks);
vi.mock('@/lib/marketplaces', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/marketplaces')>()),
  ...marketplaceMocks,
}));

interface ChromeMock {
  sendMessage: ReturnType<typeof vi.fn>;
  messageListener?: (message: MessageType) => void;
}

function installChromeMock(): ChromeMock {
  const chromeMock: ChromeMock = {
    sendMessage: vi.fn(),
  };
  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: {
        addListener: vi.fn((listener) => {
          chromeMock.messageListener = listener;
        }),
      },
      sendMessage: chromeMock.sendMessage,
    },
  });
  return chromeMock;
}

async function loadContentScript(): Promise<ChromeMock> {
  vi.resetModules();
  const chromeMock = installChromeMock();
  const settings = {
    ...getDefaultUserSettings(),
    bsrSampleSize: 2,
    fetchDelayMs: 0,
  };
  storageMocks.getExtensionState.mockResolvedValue(getDefaultExtensionState(settings));
  storageMocks.getUserSettings.mockResolvedValue(settings);
  storageMocks.getSavedKeywords.mockResolvedValue([]);
  storageMocks.subscribeStorage.mockReturnValue(() => undefined);
  document.body.innerHTML = `
    <div class="s-desktop-toolbar"><span>1-16 of 331 results for "metal slinger"</span></div>
    <div data-component-type="s-search-results">${UK_SEARCH_RESULTS_HTML}</div>
  `;
  marketplaceMocks.normalizeAmazonUrl.mockReturnValue(
    'https://www.amazon.co.uk/s?k=metal+slinger',
  );
  marketplaceMocks.isSearchPage.mockReturnValue(true);
  marketplaceMocks.detectMarketplace.mockReturnValue('uk');
  marketplaceMocks.getKeywordFromUrl.mockReturnValue('metal slinger');
  marketplaceMocks.resolveMarketplacePreference.mockReturnValue('uk');
  await import('@/content/content-script');
  return chromeMock;
}

describe('content script data flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('parses search cards, requests BSR, applies BSR results, and renders final values', async () => {
    const chromeMock = await loadContentScript();

    await vi.waitFor(() => {
      expect(storageMocks.getExtensionState).toHaveBeenCalled();
    });
    await vi.waitFor(() => {
      expect(chromeMock.sendMessage).toHaveBeenCalledTimes(2);
    });
    expect(chromeMock.sendMessage).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        type: 'FETCH_BSR',
        asin: 'B09METAL01',
        productUrl: 'https://www.amazon.co.uk/dp/B09METAL01',
        marketplace: 'uk',
      }),
    );

    chromeMock.messageListener?.({
      type: 'BSR_RESULT',
      asin: 'B09METAL01',
      bsr: 12_345,
      fromCache: false,
      publisher: 'Tor',
      publisherType: 'traditional',
      categories: ['Books', 'Romantic Fantasy'],
    });
    chromeMock.messageListener?.({
      type: 'BSR_RESULT',
      asin: 'B09NESTD2A',
      bsr: 50_000,
      fromCache: false,
      publisher: 'Independently published',
      publisherType: 'indie',
      categories: ['Books', 'Cozy Mysteries'],
    });

    await vi.waitFor(() => {
      expect(document.getElementById('kdp-keyword-analysis-panel')?.textContent).toContain(
        'analysis complete',
      );
    });

    const pageText = document.body.textContent ?? '';
    expect(pageText).toContain('BSR: #12,345');
    expect(pageText).toContain('Reviews: 43,000');
    expect(pageText).toContain('Est. revenue: £1,677/mo');
    expect(pageText).toContain('Results331');
    expect(pageText).toContain('Median BSR#31,173');
    expect(pageText).toContain('High Review Wall');
    expect(pageText).not.toContain('Limited BSR Data');
  });
});
