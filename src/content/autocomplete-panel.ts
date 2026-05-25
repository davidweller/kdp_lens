import { buildSearchUrl } from '@/lib/marketplaces';
import { el } from '@/lib/dom-utils';
import {
  getAutocompletePosition,
  saveKeyword,
  setAutocompletePosition,
} from '@/lib/storage';
import type { BookType, ExtensionState, Marketplace, SavedKeyword } from '@/lib/types';

const PANEL_ID = 'kdp-autocomplete-panel';
let autocompleteController: AbortController | null = null;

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

  const showPanel = async () => {
    const keyword = searchInput.value.trim();
    if (!keyword) return;
    const suggestions = await fetchSuggestions(keyword, marketplace);
    if (!suggestions.length) return;
    removePanel();
    panel = await buildPanel(keyword, suggestions, marketplace, bookType, focusTheme);
    document.body.appendChild(panel);
    setupDrag(panel);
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
  document.getElementById(PANEL_ID)?.remove();
}

async function fetchSuggestions(
  keyword: string,
  marketplace: Marketplace,
): Promise<string[]> {
  const domain = marketplace === 'uk' ? 'amazon.co.uk' : 'amazon.com';
  const url = `https://completion.${domain}/api/2017/suggestions?limit=11&prefix=${encodeURIComponent(keyword)}&suggestion-type=KEYWORD&suggestion-type=WIDGET`;
  try {
    const res = await fetch(url);
    const data = (await res.json()) as {
      suggestions?: Array<{ value: string }>;
    };
    return (data.suggestions ?? []).map((s) => s.value).filter(Boolean);
  } catch {
    return parseDomSuggestions();
  }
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
  const pos = await getAutocompletePosition();
  const panel = el('div', focusTheme ? 'kdp-autocomplete-panel kdp-focus-theme' : 'kdp-autocomplete-panel');
  panel.id = PANEL_ID;
  panel.style.top = `${pos.top}px`;
  panel.style.left = `${pos.left}px`;

  const header = el('div', 'kdp-ac-header');
  header.appendChild(
    el('span', '', `${suggestions.length} suggestions for "${keyword}"`),
  );
  const close = el('button', '', '✕');
  close.style.cssText = 'border:none;background:none;cursor:pointer;font-size:16px;';
  close.addEventListener('click', removePanel);
  header.appendChild(close);
  panel.appendChild(header);

  const grouped = groupSuggestions(keyword, suggestions);
  appendSuggestionSection(panel, 'EXPANSIONS', grouped.expansions, marketplace, bookType);
  appendSuggestionSection(panel, 'PRE-PHRASE', grouped.prePhrase, marketplace, bookType);
  appendSuggestionSection(panel, 'BEFORE & OTHER', grouped.other, marketplace, bookType);

  return panel;
}

function groupSuggestions(
  keyword: string,
  suggestions: string[],
): { expansions: string[]; prePhrase: string[]; other: string[] } {
  const normalizedKeyword = keyword.toLowerCase();
  const groups = { expansions: [] as string[], prePhrase: [] as string[], other: [] as string[] };
  for (const suggestion of suggestions) {
    const normalized = suggestion.toLowerCase();
    if (normalized.startsWith(normalizedKeyword)) {
      groups.expansions.push(suggestion);
    } else if (normalized.includes(normalizedKeyword)) {
      groups.prePhrase.push(suggestion);
    } else {
      groups.other.push(suggestion);
    }
  }
  return groups;
}

function appendSuggestionSection(
  panel: HTMLElement,
  label: string,
  suggestions: string[],
  marketplace: Marketplace,
  bookType: BookType,
): void {
  if (!suggestions.length) return;
  const section = el('div', 'kdp-ac-section');
  section.appendChild(el('div', 'kdp-ac-label', label));
  const wrap = el('div');
  for (const suggestion of suggestions) {
    wrap.appendChild(buildSuggestionChip(suggestion, marketplace, bookType));
  }
  section.appendChild(wrap);
  panel.appendChild(section);
}

function buildSuggestionChip(
  suggestion: string,
  marketplace: Marketplace,
  bookType: BookType,
): HTMLElement {
  const chip = el('span', 'kdp-chip', suggestion);
  chip.addEventListener('click', () => {
    chrome.tabs.create({ url: buildSearchUrl(marketplace, suggestion) });
  });
  chip.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    showSuggestionMenu(event.clientX, event.clientY, suggestion, marketplace, bookType);
  });
  return chip;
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
    headlineSummary: 'Saved without analysis',
    flags: [],
    notes: '',
    tags: [],
    lastAnalysedDate: now,
  };
}

function showMiniToast(message: string): void {
  document.querySelector('.kdp-toast')?.remove();
  const toast = el('div', 'kdp-toast', message);
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function setupDrag(panel: HTMLElement): void {
  const header = panel.querySelector('.kdp-ac-header') as HTMLElement;
  if (!header) return;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  header.addEventListener('mousedown', (e) => {
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    origLeft = panel.offsetLeft;
    origTop = panel.offsetTop;
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const left = origLeft + (e.clientX - startX);
    const top = origTop + (e.clientY - startY);
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    void setAutocompletePosition({
      left: panel.offsetLeft,
      top: panel.offsetTop,
    });
  });
}

function debounce(fn: () => void, ms: number): () => void {
  let t: ReturnType<typeof setTimeout>;
  return () => {
    clearTimeout(t);
    t = setTimeout(fn, ms);
  };
}

