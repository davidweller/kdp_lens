import { parseProductPageDetailsFromHtml } from '@/lib/bsr-parser';
import {
  getCachedBsrEntry,
  getExtensionState,
  getUserSettings,
  logParseFailure,
  setCachedBsr,
  setExtensionState,
} from '@/lib/storage';
import type { MessageType, Marketplace, ProductPageDetails } from '@/lib/types';

interface FetchJob {
  asin: string;
  productUrl: string;
  marketplace: Marketplace;
  tabId?: number;
}

const queue: FetchJob[] = [];
let processing = false;

chrome.runtime.onInstalled.addListener(async () => {
  console.log('[KDP Research] Extension installed');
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await logParseFailure(`BSR fetch ${job.asin}`, msg);
      await broadcastBsr(job.asin, null, false);
    }
    await sleep(settings.fetchDelayMs);
  }
  processing = false;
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
      void processQueue().catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        void logParseFailure('BSR queue', msg);
      });
      sendResponse({ ok: true });
      return true;
    }
    if (message.type === 'PARSE_FAILURE') {
      void logParseFailure(message.context, message.error);
      sendResponse({ ok: true });
      return true;
    }
    return false;
  },
);
