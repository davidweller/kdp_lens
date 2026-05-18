import { buildSearchUrl } from '@/lib/marketplaces';
import { el } from '@/lib/dom-utils';
import {
  getAutocompletePosition,
  setAutocompletePosition,
} from '@/lib/storage';
import type { BookType, ExtensionState, Marketplace } from '@/lib/types';

const PANEL_ID = 'kdp-autocomplete-panel';

export async function initAutocompletePanel(
  marketplace: Marketplace,
  bookType: BookType,
  _state: ExtensionState,
  focusTheme: boolean,
): Promise<void> {
  const searchInput =
    document.querySelector('#twotabsearchtextbox') as HTMLInputElement | null;
  if (!searchInput) return;

  let panel: HTMLDivElement | null = null;

  const showPanel = async () => {
    const keyword = searchInput.value.trim();
    if (!keyword) return;
    const suggestions = await fetchSuggestions(keyword, marketplace);
    if (!suggestions.length) return;
    removePanel();
    panel = await buildPanel(keyword, suggestions, marketplace, focusTheme);
    document.body.appendChild(panel);
    setupDrag(panel);
  };

  searchInput.addEventListener('focus', () => {
    void showPanel();
  });

  searchInput.addEventListener('input', debounce(() => {
    void showPanel();
  }, 300));

  document.addEventListener('click', (e) => {
    if (
      panel &&
      !panel.contains(e.target as Node) &&
      e.target !== searchInput
    ) {
      removePanel();
    }
  });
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

  const expansions = el('div', 'kdp-ac-section');
  expansions.appendChild(el('div', 'kdp-ac-label', 'EXPANSIONS'));
  const chipWrap = el('div');
  for (const s of suggestions) {
    const chip = el('span', 'kdp-chip', s);
    chip.addEventListener('click', () => {
      chrome.tabs.create({ url: buildSearchUrl(marketplace, s) });
    });
    chip.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      void navigator.clipboard.writeText(s);
    });
    chipWrap.appendChild(chip);
  }
  expansions.appendChild(chipWrap);
  panel.appendChild(expansions);

  const pre = suggestions.filter((s) => !s.toLowerCase().startsWith(keyword.toLowerCase()));
  if (pre.length) {
    const preSection = el('div', 'kdp-ac-section');
    preSection.appendChild(el('div', 'kdp-ac-label', 'PRE-PHRASE'));
    const preWrap = el('div');
    for (const s of pre.slice(0, 8)) {
      const chip = el('span', 'kdp-chip', s);
      chip.addEventListener('click', () => {
        chrome.tabs.create({ url: buildSearchUrl(marketplace, s) });
      });
      preWrap.appendChild(chip);
    }
    preSection.appendChild(preWrap);
    panel.appendChild(preSection);
  }

  return panel;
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

