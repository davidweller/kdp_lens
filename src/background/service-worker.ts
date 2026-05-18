import { parseBsrFromProductHtml } from '@/lib/amazon-parser';
import {
  getCachedBsr,
  getUserSettings,
  logParseFailure,
  setCachedBsr,
} from '@/lib/storage';
import type { MessageType, Marketplace } from '@/lib/types';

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
  const { getUserSettings, getExtensionState, setExtensionState } = await import(
    '@/lib/storage'
  );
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
      const cached = await getCachedBsr(job.asin, job.marketplace);
      if (cached !== null) {
        await broadcastBsr(job.asin, cached, true);
        continue;
      }

      const res = await fetch(job.productUrl, {
        credentials: 'include',
        headers: { Accept: 'text/html' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const bsr = parseBsrFromProductHtml(html);
      if (bsr !== null) {
        await setCachedBsr({
          asin: job.asin,
          marketplace: job.marketplace,
          bsr,
          fetchedAt: new Date().toISOString(),
        });
      }
      await broadcastBsr(job.asin, bsr, false);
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
): Promise<void> {
  const message: MessageType = { type: 'BSR_RESULT', asin, bsr, fromCache };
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
      void processQueue();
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
