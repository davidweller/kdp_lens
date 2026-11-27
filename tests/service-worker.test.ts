import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ExtensionState,
  SuggestionFetchResponse,
  UserSettings,
} from '@/lib/types';

const storageMocks = vi.hoisted(() => ({
  getCachedBsrEntry: vi.fn(),
  getExtensionState: vi.fn(),
  getUserSettings: vi.fn(),
  setCachedBsr: vi.fn(),
  setExtensionState: vi.fn(),
}));

const parserMocks = vi.hoisted(() => ({
  parseProductPageDetailsFromHtml: vi.fn(),
}));

vi.mock('@/lib/storage', () => storageMocks);
vi.mock('@/lib/bsr-parser', () => parserMocks);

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

interface ChromeMock {
  installListener?: (details?: chrome.runtime.InstalledDetails) => void | Promise<void>;
  messageListener?: (
    message: unknown,
    sender: unknown,
    sendResponse: (response: unknown) => void,
  ) => boolean;
  queryTabs: ReturnType<typeof vi.fn>;
  sendTabMessage: ReturnType<typeof vi.fn>;
  createTab: ReturnType<typeof vi.fn>;
}

function installChromeMock(): ChromeMock {
  const mock: ChromeMock = {
    queryTabs: vi.fn().mockResolvedValue([{ id: 11 }, { id: 22 }, {}]),
    sendTabMessage: vi.fn().mockResolvedValue(undefined),
    createTab: vi.fn().mockResolvedValue({ id: 33 }),
  };

  vi.stubGlobal('chrome', {
    runtime: {
      getURL: vi.fn((path: string) => `chrome-extension://kdp/${path}`),
      onInstalled: {
        addListener: vi.fn((listener) => {
          mock.installListener = listener;
        }),
      },
      onMessage: {
        addListener: vi.fn((listener) => {
          mock.messageListener = listener;
        }),
      },
    },
    tabs: {
      query: mock.queryTabs,
      sendMessage: mock.sendTabMessage,
      create: mock.createTab,
    },
  });

  return mock;
}

async function loadServiceWorker(): Promise<ChromeMock> {
  vi.resetModules();
  const chromeMock = installChromeMock();
  await import('@/background/service-worker');
  return chromeMock;
}

describe('service worker release behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    storageMocks.getUserSettings.mockResolvedValue(defaultSettings);
    storageMocks.getExtensionState.mockResolvedValue(defaultState);
  });

  it('opens Amazon search tabs requested by the content script', async () => {
    const chromeMock = await loadServiceWorker();
    const sendResponse = vi.fn();
    const url = 'https://www.amazon.co.uk/s?k=cosy+mystery&i=stripbooks';

    const handled = chromeMock.messageListener?.(
      { type: 'OPEN_TAB', url },
      { tab: { id: 7 } },
      sendResponse,
    );

    expect(handled).toBe(true);
    expect(chromeMock.createTab).toHaveBeenCalledWith({ url, openerTabId: 7 });
    await vi.waitFor(() => {
      expect(sendResponse).toHaveBeenCalledWith({ ok: true });
    });
  });

  it('refuses to open non-Amazon URLs', async () => {
    const chromeMock = await loadServiceWorker();
    const sendResponse = vi.fn();

    chromeMock.messageListener?.(
      { type: 'OPEN_TAB', url: 'https://example.com/s?k=x' },
      {},
      sendResponse,
    );

    expect(chromeMock.createTab).not.toHaveBeenCalled();
    expect(sendResponse).toHaveBeenCalledWith({ ok: false });
  });

  it('opens the welcome page on first install only', async () => {
    const chromeMock = await loadServiceWorker();

    await chromeMock.installListener?.({ reason: 'update' } as never);
    expect(chromeMock.createTab).not.toHaveBeenCalled();

    await chromeMock.installListener?.({ reason: 'install' } as never);
    expect(chromeMock.createTab).toHaveBeenCalledWith({
      url: 'chrome-extension://kdp/src/welcome/welcome.html',
    });
  });

  it('applies focus mode on install without writing debug output', async () => {
    const consoleLog = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    storageMocks.getUserSettings.mockResolvedValue({
      ...defaultSettings,
      focusModeByDefault: true,
    });
    storageMocks.getExtensionState.mockResolvedValue(defaultState);
    const chromeMock = await loadServiceWorker();

    await chromeMock.installListener?.();

    expect(storageMocks.setExtensionState).toHaveBeenCalledWith({
      ...defaultState,
      uiMode: 'focus',
    });
    expect(consoleLog).not.toHaveBeenCalled();
  });

  it('leaves install state unchanged when focus mode is not the default', async () => {
    const chromeMock = await loadServiceWorker();

    await chromeMock.installListener?.();

    expect(storageMocks.getExtensionState).not.toHaveBeenCalled();
    expect(storageMocks.setExtensionState).not.toHaveBeenCalled();
  });

  it('serves complete cached BSR details without refetching', async () => {
    const chromeMock = await loadServiceWorker();
    const sendResponse = vi.fn();
    storageMocks.getCachedBsrEntry.mockResolvedValue({
      asin: 'B0123456789',
      marketplace: 'uk',
      bsr: 12345,
      fetchedAt: new Date().toISOString(),
      publisher: 'Independently published',
      publisherType: 'indie',
      categories: ['Cozy Mysteries'],
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const handled = chromeMock.messageListener?.(
      {
        type: 'FETCH_BSR',
        asin: 'B0123456789',
        productUrl: 'https://www.amazon.co.uk/dp/B0123456789',
        marketplace: 'uk',
      },
      {},
      sendResponse,
    );

    expect(handled).toBe(true);
    expect(sendResponse).toHaveBeenCalledWith({ ok: true });
    await vi.waitFor(() => {
      expect(chromeMock.sendTabMessage).toHaveBeenCalledTimes(2);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storageMocks.setCachedBsr).not.toHaveBeenCalled();
    expect(chromeMock.queryTabs).toHaveBeenCalledWith({
      url: ['https://www.amazon.co.uk/*', 'https://www.amazon.com/*'],
    });
    expect(chromeMock.sendTabMessage).toHaveBeenCalledWith(11, {
      type: 'BSR_RESULT',
      asin: 'B0123456789',
      bsr: 12345,
      fromCache: true,
      publisher: 'Independently published',
      publisherType: 'indie',
      categories: ['Cozy Mysteries'],
    });
  });

  it('fetches, caches, and broadcasts product page details on a cache miss', async () => {
    const chromeMock = await loadServiceWorker();
    storageMocks.getCachedBsrEntry.mockResolvedValue(null);
    parserMocks.parseProductPageDetailsFromHtml.mockReturnValue({
      bsr: 45678,
      publisher: 'Example Publisher',
      publisherType: 'traditional',
      categories: ['Business'],
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: vi.fn().mockResolvedValue('<html>rank details</html>'),
    });
    vi.stubGlobal('fetch', fetchMock);

    chromeMock.messageListener?.(
      {
        type: 'FETCH_BSR',
        asin: 'B0987654321',
        productUrl: 'https://www.amazon.com/dp/B0987654321',
        marketplace: 'us',
      },
      {},
      vi.fn(),
    );

    await vi.waitFor(() => {
      expect(storageMocks.setCachedBsr).toHaveBeenCalled();
      expect(chromeMock.sendTabMessage).toHaveBeenCalledTimes(2);
    });
    expect(fetchMock).toHaveBeenCalledWith('https://www.amazon.com/dp/B0987654321', {
      credentials: 'include',
      headers: { Accept: 'text/html' },
    });
    expect(storageMocks.setCachedBsr).toHaveBeenCalledWith(
      expect.objectContaining({
        asin: 'B0987654321',
        marketplace: 'us',
        bsr: 45678,
        publisher: 'Example Publisher',
        publisherType: 'traditional',
        categories: ['Business'],
      }),
    );
    expect(chromeMock.sendTabMessage).toHaveBeenCalledWith(11, {
      type: 'BSR_RESULT',
      asin: 'B0987654321',
      bsr: 45678,
      fromCache: false,
      publisher: 'Example Publisher',
      publisherType: 'traditional',
      categories: ['Business'],
    });
  });

  it('broadcasts a null BSR without debug logging when fetch fails', async () => {
    const consoleLog = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const chromeMock = await loadServiceWorker();
    storageMocks.getCachedBsrEntry.mockResolvedValue(null);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network failed')));

    chromeMock.messageListener?.(
      {
        type: 'FETCH_BSR',
        asin: 'B0000000001',
        productUrl: 'https://www.amazon.co.uk/dp/B0000000001',
        marketplace: 'uk',
      },
      {},
      vi.fn(),
    );

    await vi.waitFor(() => {
      expect(chromeMock.sendTabMessage).toHaveBeenCalledTimes(2);
    });
    expect(chromeMock.sendTabMessage).toHaveBeenCalledWith(11, {
      type: 'BSR_RESULT',
      asin: 'B0000000001',
      bsr: null,
      fromCache: false,
      publisher: undefined,
      publisherType: undefined,
      categories: undefined,
    });
    expect(storageMocks.setCachedBsr).not.toHaveBeenCalled();
    expect(consoleLog).not.toHaveBeenCalled();
  });

  it('fetches Amazon autosuggest expansions for the seed and variant prefixes', async () => {
    const chromeMock = await loadServiceWorker();
    const fetchMock = vi.fn(async (url: string) => {
      const prefix = new URL(url).searchParams.get('prefix') ?? '';
      const values: Record<string, string[]> = {
        'bold and easy coloring book': [
          'bold and easy coloring book',
          'bold and easy coloring book for kids',
        ],
        bold: ['bold and easy animal coloring book'],
        'bold and': ['bold and easy coloring book for kids'],
      };
      return {
        ok: true,
        json: vi
          .fn()
          .mockResolvedValue({
            suggestions: (values[prefix] ?? []).map((value) => ({ value })),
          }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);
    const sendResponse = vi.fn();

    const handled = chromeMock.messageListener?.(
      {
        type: 'FETCH_SUGGESTIONS',
        keyword: 'bold and easy coloring book',
        marketplace: 'uk',
      },
      {},
      sendResponse,
    );

    expect(handled).toBe(true);
    await vi.waitFor(() => {
      expect(sendResponse).toHaveBeenCalled();
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
    // Without the marketplace id Amazon answers 200 with no suggestions.
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('mid')).toBe('A1F83G8C2ARO7P');
    expect(sendResponse.mock.calls[0][0]).toEqual({
      ok: true,
      suggestions: [
        'bold and easy coloring book for kids',
        'bold and easy animal coloring book',
      ],
    } satisfies SuggestionFetchResponse);
  });

  it('ignores removed parse-failure debug messages', async () => {
    const chromeMock = await loadServiceWorker();
    const sendResponse = vi.fn();

    const handled = chromeMock.messageListener?.(
      { type: 'PARSE_FAILURE', context: 'search parse', error: 'boom' },
      {},
      sendResponse,
    );

    expect(handled).toBe(false);
    expect(sendResponse).not.toHaveBeenCalled();
    expect(storageMocks.setCachedBsr).not.toHaveBeenCalled();
    expect(chromeMock.sendTabMessage).not.toHaveBeenCalled();
  });
});
