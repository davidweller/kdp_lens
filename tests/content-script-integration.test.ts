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
  isBookSearch: vi.fn(() => true),
  buildSearchUrl: vi.fn(() => 'https://www.amazon.co.uk/s?k=x&i=stripbooks'),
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
    <div data-component-type="s-search-results">${UK_SEARCH_RESULTS_HTML}
      <div data-component-type="s-search-result" data-asin="B09THIRD03">
        <h2><a href="/dp/B09THIRD03"><span>Third Enriched Book</span></a></h2>
        <div class="a-row a-size-base a-color-secondary">
          <span class="a-size-base">by Another Writer</span>
          <span class="a-size-base a-color-secondary">2 Feb. 2024</span>
        </div>
        <a href="#customerReviews" aria-label="432 ratings"><span>432 ratings</span></a>
        <span class="a-price"><span class="a-offscreen">&pound;4.99</span></span>
      </div>
    </div>
  `;
  marketplaceMocks.normalizeAmazonUrl.mockReturnValue(
    'https://www.amazon.co.uk/s?k=metal+slinger',
  );
  marketplaceMocks.isSearchPage.mockReturnValue(true);
  marketplaceMocks.detectMarketplace.mockReturnValue('uk');
  marketplaceMocks.getKeywordFromUrl.mockReturnValue('metal slinger');
  marketplaceMocks.resolveMarketplacePreference.mockReturnValue('uk');
  vi.stubGlobal('location', {
    href: 'https://www.amazon.co.uk/s?k=metal+slinger',
  });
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
      expect(chromeMock.sendMessage).toHaveBeenCalledTimes(3);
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
        'Complete · sales ranks from the top',
      );
    });

    chromeMock.messageListener?.({
      type: 'BSR_RESULT',
      asin: 'B09THIRD03',
      bsr: 75_000,
      fromCache: false,
      publisher: 'Independently published',
      publisherType: 'indie',
      categories: ['Books', 'Adventure'],
    });

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('BSR: #75,000');
    });

    const pageText = document.body.textContent ?? '';
    expect(pageText).toContain('BSR: #12,345');
    expect(pageText).toContain('BSR: #50,000');
    expect(pageText).toContain('Reviews: 43,000');
    expect(pageText).toContain('Reviews: 1,234');
    expect(pageText).toContain('Est. revenue: £2,935/mo');
    expect(pageText).toContain('Results331');
    expect(pageText).toContain('Median BSR (top 2)#31,173');
    expect(pageText).toContain('High Review Wall');
    expect(pageText).not.toContain('Limited BSR Data');

    document.querySelector<HTMLButtonElement>('.kdp-save-btn')?.click();

    await vi.waitFor(() => {
      expect(storageMocks.saveKeyword).toHaveBeenCalledWith(
        expect.objectContaining({
          keyword: 'metal slinger',
          marketplace: 'uk',
          searchUrl: 'https://www.amazon.co.uk/s?k=metal+slinger',
          opportunityScore: expect.any(Number),
        }),
      );
    });
  });
});
