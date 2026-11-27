import { parseProductPageDetailsFromHtml } from '@/lib/bsr-parser';
import {
  getCachedBsrEntry,
  getExtensionState,
  getUserSettings,
  setCachedBsr,
  setExtensionState,
} from '@/lib/storage';
import { buildSuggestionPrefixes, mergeSuggestions } from '@/lib/suggestions';
import { MARKETPLACES } from '@/lib/marketplaces';
import type {
  MessageType,
  Marketplace,
  ProductPageDetails,
  SuggestionFetchResponse,
} from '@/lib/types';

interface FetchJob {
  asin: string;
  productUrl: string;
  marketplace: Marketplace;
  tabId?: number;
}

const queue: FetchJob[] = [];
let processing = false;

chrome.runtime.onInstalled.addListener(async (details?: chrome.runtime.InstalledDetails) => {
  if (details?.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome/welcome.html') });
  }
  const settings = await getUserSettings();
  if (settings.focusModeByDefault) {
    const state = await getExtensionState();
    await setExtensionState({ ...state, uiMode: 'focus' });
  }
});

async function processQueue(): Promise<void> {
  if (processing || queue.length === 0) return;
  processing = true;
  const settings = await getUserSettings();

  while (queue.length > 0) {
    const job = queue.shift()!;
    try {
      const cached = await getCachedBsrEntry(job.asin, job.marketplace);
      if (cached && cached.publisherType && cached.categories) {
        await broadcastBsr(job.asin, cached.bsr, true, {
          bsr: cached.bsr,
          publisher: cached.publisher ?? null,
          publisherType: cached.publisherType,
          categories: cached.categories,
        });
        continue;
      }

      const res = await fetch(job.productUrl, {
        credentials: 'include',
        headers: { Accept: 'text/html' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const details = parseProductPageDetailsFromHtml(html);
      const bsr = details.bsr;
      if (bsr !== null) {
        await setCachedBsr({
          asin: job.asin,
          marketplace: job.marketplace,
          bsr,
          fetchedAt: new Date().toISOString(),
          publisher: details.publisher,
          publisherType: details.publisherType,
          categories: details.categories,
        });
      }
      await broadcastBsr(job.asin, bsr, false, details);
    } catch {
      await broadcastBsr(job.asin, null, false);
    }
    await sleep(settings.fetchDelayMs);
  }
  processing = false;
}

async function fetchSuggestions(
  keyword: string,
  marketplace: Marketplace,
): Promise<SuggestionFetchResponse> {
  const domain = marketplace === 'uk' ? 'amazon.co.uk' : 'amazon.com';
  const prefixes = buildSuggestionPrefixes(keyword);
  const requests = prefixes.map(async (prefix) => {
    const params = new URLSearchParams({
      limit: '11',
      prefix,
      alias: 'stripbooks',
      mid: MARKETPLACES[marketplace].marketplaceId,
    });
    params.append('suggestion-type', 'KEYWORD');
    params.append('suggestion-type', 'WIDGET');

    const res = await fetch(
      `https://completion.${domain}/api/2017/suggestions?${params.toString()}`,
      {
        credentials: 'include',
        headers: { Accept: 'application/json' },
      },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      suggestions?: Array<{ value?: string }>;
    };
    return (data.suggestions ?? [])
      .map((suggestion) => suggestion.value ?? '')
      .filter(Boolean);
  });

  const settled = await Promise.allSettled(requests);
  const suggestions = settled.flatMap((result) =>
    result.status === 'fulfilled' ? result.value : [],
  );

  return {
    ok: true,
    suggestions: mergeSuggestions(keyword, suggestions),
  };
}

async function broadcastBsr(
  asin: string,
  bsr: number | null,
  fromCache: boolean,
  details?: ProductPageDetails,
): Promise<void> {
  const message: MessageType = {
    type: 'BSR_RESULT',
    asin,
    bsr,
    fromCache,
    publisher: details?.publisher,
    publisherType: details?.publisherType,
    categories: details?.categories,
  };
  const tabs = await chrome.tabs.query({
    url: ['https://www.amazon.co.uk/*', 'https://www.amazon.com/*'],
  });
  for (const tab of tabs) {
    if (tab.id) {
      chrome.tabs.sendMessage(tab.id, message).catch(() => {
        /* tab may not have content script */
      });
    }
  }
}

function isAmazonUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'www.amazon.co.uk' || parsed.hostname === 'www.amazon.com')
    );
  } catch {
    return false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

chrome.runtime.onMessage.addListener(
  (message: MessageType, _sender, sendResponse) => {
    if (message.type === 'FETCH_BSR') {
      queue.push({
        asin: message.asin,
        productUrl: message.productUrl,
        marketplace: message.marketplace,
      });
      void processQueue().catch(() => undefined);
      sendResponse({ ok: true });
      return true;
    }
    if (message.type === 'OPEN_TAB') {
      if (!isAmazonUrl(message.url)) {
        sendResponse({ ok: false });
        return false;
      }
      chrome.tabs
        .create({ url: message.url, openerTabId: _sender.tab?.id })
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (message.type === 'FETCH_SUGGESTIONS') {
      void fetchSuggestions(message.keyword, message.marketplace)
        .then(sendResponse)
        .catch(() => {
          sendResponse({ ok: false, suggestions: [] } satisfies SuggestionFetchResponse);
        });
      return true;
    }
    return false;
  },
);
