import { buildSearchUrl } from '@/lib/marketplaces';
import { el } from '@/lib/dom-utils';
import { iconElement } from '@/lib/icons';
import { UNANALYSED_SUMMARY } from '@/lib/score-utils';
import { showToast } from './keyword-analysis-panel';
import {
  clearAutocompletePosition,
  getAutocompletePosition,
  getSavedKeywords,
  saveKeyword,
  setAutocompletePosition,
} from '@/lib/storage';
import { groupSuggestions, mergeSuggestions, normalizeKeyword } from '@/lib/suggestions';
import type {
  BookType,
  ExtensionState,
  Marketplace,
  MessageType,
  SavedKeyword,
  SuggestionFetchResponse,
} from '@/lib/types';

const PANEL_ID = 'kdp-autocomplete-panel';
const PANEL_WIDTH = 380;
const EDGE = 8;
let autocompleteController: AbortController | null = null;
/** Aborted when the panel closes, removing its drag listeners from the document. */
let panelController: AbortController | null = null;

export function teardownAutocompletePanel(): void {
  autocompleteController?.abort();
  autocompleteController = null;
  removePanel();
  document.querySelector('.kdp-ac-context-menu')?.remove();
}

export async function initAutocompletePanel(
  marketplace: Marketplace,
  bookType: BookType,
  _state: ExtensionState,
  focusTheme: boolean,
): Promise<void> {
  teardownAutocompletePanel();
  const searchInput =
    document.querySelector('#twotabsearchtextbox') as HTMLInputElement | null;
  if (!searchInput) return;

  autocompleteController = new AbortController();
  const { signal } = autocompleteController;
  let panel: HTMLDivElement | null = null;
  let requestId = 0;

  const showPanel = async () => {
    const currentRequest = ++requestId;
    const keyword = searchInput.value.trim();
    if (!keyword) {
      removePanel();
      return;
    }
    const suggestions = await fetchSuggestions(keyword, marketplace);
    if (signal.aborted || currentRequest !== requestId) return;
    removePanel();
    if (!suggestions.length) return;
    panel = await buildPanel(keyword, suggestions, marketplace, bookType, focusTheme);
    if (signal.aborted || currentRequest !== requestId) return;
    document.body.appendChild(panel);
    await placePanel(panel, searchInput);
    setupDrag(panel, searchInput);
  };

  searchInput.addEventListener(
    'focus',
    () => {
      void showPanel();
    },
    { signal },
  );

  searchInput.addEventListener(
    'input',
    debounce(() => {
      void showPanel();
    }, 300),
    { signal },
  );

  document.addEventListener(
    'click',
    (e) => {
      if (
        panel &&
        !panel.contains(e.target as Node) &&
        e.target !== searchInput
      ) {
        removePanel();
      }
    },
    { signal },
  );
}

function removePanel(): void {
  panelController?.abort();
  panelController = null;
  document.getElementById(PANEL_ID)?.remove();
}

/** Below the search box, right-aligned to it: where the panel opens unless dragged elsewhere. */
export function defaultPanelPosition(searchInput: Element): { top: number; left: number } {
  const rect = searchInput.getBoundingClientRect();
  return { top: rect.bottom + EDGE, left: rect.right - PANEL_WIDTH };
}

/** Keeps the panel's header inside the window, so it can always be dragged back. */
export function clampToViewport(
  pos: { top: number; left: number },
  viewport = { width: window.innerWidth, height: window.innerHeight },
): { top: number; left: number } {
  return {
    left: Math.min(Math.max(EDGE, pos.left), Math.max(EDGE, viewport.width - PANEL_WIDTH - EDGE)),
    top: Math.min(Math.max(EDGE, pos.top), Math.max(EDGE, viewport.height - 60)),
  };
}

async function placePanel(panel: HTMLElement, searchInput: Element): Promise<void> {
  const saved = await getAutocompletePosition();
  const pos = clampToViewport(saved ?? defaultPanelPosition(searchInput));
  panel.style.top = `${pos.top}px`;
  panel.style.left = `${pos.left}px`;
}

async function fetchSuggestions(
  keyword: string,
  marketplace: Marketplace,
): Promise<string[]> {
  try {
    const response = await chrome.runtime.sendMessage<
      MessageType,
      SuggestionFetchResponse
    >({
      type: 'FETCH_SUGGESTIONS',
      keyword,
      marketplace,
    });
    if (response?.ok) return mergeSuggestions(keyword, response.suggestions);
  } catch {
    /* Fall through to Amazon's visible suggestions if messaging/fetching fails. */
  }
  return mergeSuggestions(keyword, parseDomSuggestions());
}

function parseDomSuggestions(): string[] {
  const items = document.querySelectorAll(
    '#sac-autocomplete .s-suggestion, .autocomplete-results-container .s-suggestion',
  );
  return Array.from(items)
    .map((el) => el.textContent?.trim() ?? '')
    .filter(Boolean);
}

async function buildPanel(
  keyword: string,
  suggestions: string[],
  marketplace: Marketplace,
  bookType: BookType,
  focusTheme: boolean,
): Promise<HTMLDivElement> {
  const panel = el('div', focusTheme ? 'kdp-autocomplete-panel kdp-focus-theme' : 'kdp-autocomplete-panel');
  panel.id = PANEL_ID;
  const savedKeys = await savedKeywordKeys(marketplace);

  const header = el('div', 'kdp-ac-header');
  header.title = 'Drag to move · double-click to put it back by the search box';
  header.appendChild(
    el('span', '', `${suggestions.length} suggestions for "${keyword}"`),
  );
  const close = el('button', 'kdp-ac-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close suggestions');
  close.appendChild(iconElement('close', 16));
  close.addEventListener('click', removePanel);
  header.appendChild(close);
  panel.appendChild(header);

  const grouped = groupSuggestions(keyword, suggestions);
  const sections: Array<[string, string[]]> = [
    ['EXPANSIONS', grouped.expansions],
    ['BEFORE & INSERTED', grouped.beforeAndInserted],
    ['OTHER', grouped.other],
  ];
  for (const [label, items] of sections) {
    appendSuggestionSection(panel, label, items, marketplace, bookType, savedKeys);
  }

  return panel;
}

function appendSuggestionSection(
  panel: HTMLElement,
  label: string,
  suggestions: string[],
  marketplace: Marketplace,
  bookType: BookType,
  savedKeys: Set<string>,
): void {
  if (!suggestions.length) return;
  const section = el('div', 'kdp-ac-section');
  section.appendChild(el('div', 'kdp-ac-label', label));
  const wrap = el('div');
  for (const suggestion of suggestions) {
    wrap.appendChild(buildSuggestionChip(suggestion, marketplace, bookType, savedKeys));
  }
  section.appendChild(wrap);
  panel.appendChild(section);
}

function keywordKey(keyword: string): string {
  return normalizeKeyword(keyword).toLowerCase();
}

async function savedKeywordKeys(marketplace: Marketplace): Promise<Set<string>> {
  try {
    const saved = await getSavedKeywords();
    return new Set(
      saved.filter((k) => k.marketplace === marketplace).map((k) => keywordKey(k.keyword)),
    );
  } catch {
    return new Set();
  }
}

/**
 * A suggestion: click the text to open its search in a new tab; hover or
 * focus shows save and copy buttons. Right-click keeps the fuller menu.
 */
function buildSuggestionChip(
  suggestion: string,
  marketplace: Marketplace,
  bookType: BookType,
  savedKeys: Set<string>,
): HTMLElement {
  const chip = el('span', 'kdp-chip');
  const main = el('button', 'kdp-chip-main', suggestion);
  main.type = 'button';
  main.title = 'Open this search in a new tab';
  main.addEventListener('click', () => openInNewTab(buildSearchUrl(marketplace, suggestion)));
  chip.appendChild(main);

  const save = chipAction('bookmark', `Save "${suggestion}"`, async () => {
    await saveKeyword(buildSavedSuggestion(suggestion, marketplace, bookType));
    savedKeys.add(keywordKey(suggestion));
    markSaved();
    showMiniToast(`Saved "${suggestion}"`);
  });
  chip.appendChild(save);
  chip.appendChild(
    chipAction('copy', `Copy "${suggestion}"`, async () => {
      await navigator.clipboard.writeText(suggestion);
      showMiniToast('Keyword copied');
    }),
  );

  function markSaved(): void {
    chip.classList.add('saved');
    chip.title = 'Saved';
    save.remove();
    const tick = iconElement('check', 12);
    tick.classList.add('kdp-chip-tick');
    chip.prepend(tick);
  }
  if (savedKeys.has(keywordKey(suggestion))) markSaved();

  chip.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    showSuggestionMenu(event.clientX, event.clientY, suggestion, marketplace, bookType);
  });
  return chip;
}

function chipAction(
  icon: 'bookmark' | 'copy',
  label: string,
  action: () => Promise<void>,
): HTMLButtonElement {
  const button = el('button', 'kdp-chip-action');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.appendChild(iconElement(icon, 13));
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    void action();
  });
  return button;
}

// chrome.tabs is not available to content scripts, so the service worker opens the tab.
function openInNewTab(url: string): void {
  chrome.runtime
    .sendMessage({ type: 'OPEN_TAB', url } satisfies MessageType)
    .catch(() => {
      window.open(url, '_blank', 'noopener');
    });
}

function showSuggestionMenu(
  x: number,
  y: number,
  suggestion: string,
  marketplace: Marketplace,
  bookType: BookType,
): void {
  document.querySelector('.kdp-ac-context-menu')?.remove();
  const menu = el('div', 'kdp-ac-context-menu');
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;

  menu.appendChild(
    contextButton('Save keyword without opening', async () => {
      await saveKeyword(buildSavedSuggestion(suggestion, marketplace, bookType));
      showMiniToast(`Saved "${suggestion}"`);
    }),
  );
  menu.appendChild(
    contextButton('Copy keyword', async () => {
      await navigator.clipboard.writeText(suggestion);
      showMiniToast('Keyword copied');
    }),
  );
  menu.appendChild(
    contextButton('Open in this tab', () => {
      window.location.href = buildSearchUrl(marketplace, suggestion);
    }),
  );

  document.body.appendChild(menu);
  const close = (event: MouseEvent) => {
    if (!menu.contains(event.target as Node)) {
      menu.remove();
      document.removeEventListener('mousedown', close);
    }
  };
  setTimeout(() => document.addEventListener('mousedown', close), 0);
}

function contextButton(label: string, action: () => void | Promise<void>): HTMLElement {
  const button = el('button', '', label);
  button.type = 'button';
  button.addEventListener('click', () => {
    document.querySelector('.kdp-ac-context-menu')?.remove();
    void action();
  });
  return button;
}

function buildSavedSuggestion(
  keyword: string,
  marketplace: Marketplace,
  bookType: BookType,
): SavedKeyword {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    keyword,
    marketplace,
    bookType,
    searchUrl: buildSearchUrl(marketplace, keyword),
    savedDate: now,
    opportunityScore: 0,
    scoreLabel: 'Weak',
    headlineSummary: UNANALYSED_SUMMARY,
    flags: [],
    notes: '',
    tags: [],
    lastAnalysedDate: now,
  };
}

function showMiniToast(message: string): void {
  showToast(message, 3000);
}

function setupDrag(panel: HTMLElement, searchInput: Element): void {
  const header = panel.querySelector('.kdp-ac-header') as HTMLElement;
  if (!header) return;
  panelController?.abort();
  panelController = new AbortController();
  const { signal } = panelController;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  header.addEventListener('dblclick', () => {
    const pos = clampToViewport(defaultPanelPosition(searchInput));
    panel.style.left = `${pos.left}px`;
    panel.style.top = `${pos.top}px`;
    void clearAutocompletePosition();
  });

  header.addEventListener('mousedown', (e) => {
    if ((e.target as Element).closest('button')) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    origLeft = panel.offsetLeft;
    origTop = panel.offsetTop;
    e.preventDefault();
  });

  document.addEventListener(
    'mousemove',
    (e) => {
      if (!dragging) return;
      const pos = clampToViewport({
        left: origLeft + (e.clientX - startX),
        top: origTop + (e.clientY - startY),
      });
      panel.style.left = `${pos.left}px`;
      panel.style.top = `${pos.top}px`;
    },
    { signal },
  );

  document.addEventListener(
    'mouseup',
    () => {
      if (!dragging) return;
      dragging = false;
      void setAutocompletePosition({
        left: panel.offsetLeft,
        top: panel.offsetTop,
      });
    },
    { signal },
  );
}

function debounce(fn: () => void, ms: number): () => void {
  let t: ReturnType<typeof setTimeout>;
  return () => {
    clearTimeout(t);
    t = setTimeout(fn, ms);
  };
}
