import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/styles/shared.css';
import { buildSearchUrl, detectMarketplace, isSearchPage } from '@/lib/marketplaces';
import { MarketplaceChoice } from './MarketplaceChoice';
import { BOOK_TYPE_LABELS } from '@/lib/modes';
import {
  getExtensionState,
  setExtensionState,
  getSavedKeywords,
  getUserSettings,
  getKeywordSlots,
  setKeywordSlots,
  setKeywordNotes,
  deleteSavedKeyword,
  clearSavedKeywords,
  subscribeStorage,
} from '@/lib/storage';
import { exportKeywordsToCsv, downloadCsv, exportFilename } from '@/lib/export';
import { getScoreColour, getScoreLabel, isAnalysed } from '@/lib/score-utils';
import { historyOf, scoreChange } from '@/lib/score-history';
import type { BookType, ExtensionState, Marketplace, SavedKeyword, UIMode } from '@/lib/types';
import type { IconName } from '@/lib/icons';
import { Icon } from './Icon';
import { KeywordSlots } from './KeywordSlots';
import { FIELD_VISIBILITY_KEYS } from '@/lib/types';

const VERSION = '0.1.0';
const FIELD_LABELS: Record<string, string> = {
  keywordAnalysis: 'Keyword Analysis',
  bsr: 'BSR',
  publicationDate: 'Book age and review pace',
  categories: 'Categories',
  indiePublished: 'Publisher type',
  asin: 'ASIN',
  reviewCount: 'Review count',
  estimatedRevenue: 'Estimated revenue per book',
  autocomplete: 'Keyword suggestions panel',
};

type View = 'main' | 'saved' | 'slots' | 'menu';

function App() {
  const [state, setState] = useState<ExtensionState | null>(null);
  const [activeHere, setActiveHere] = useState(false);
  const [homeMarketplace, setHomeMarketplace] = useState<Marketplace>('uk');
  const [view, setView] = useState<View>('main');
  const [saved, setSaved] = useState<SavedKeyword[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sort, setSort] = useState<'score' | 'date' | 'alpha'>('score');
  const [filters, setFilters] = useState<SavedFilters>(NO_FILTERS);
  const [slots, setSlots] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    const s = await getExtensionState();
    setState(s);
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url) {
      const mp = detectMarketplace(tab.url);
      setActiveHere(!!mp && isSearchPage(tab.url));
    }
    setSaved(await getSavedKeywords());
    setSlots(await getKeywordSlots());
    const { defaultMarketplace } = await getUserSettings();
    if (defaultMarketplace !== 'auto') setHomeMarketplace(defaultMarketplace);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return subscribeStorage((changes) => {
      if (changes.savedKeywords) {
        void getSavedKeywords().then(setSaved);
      }
    });
  }, []);

  const update = async (partial: Partial<ExtensionState>) => {
    const next = await setExtensionState(partial);
    setState(next);
  };

  const toggleField = async (key: string, value: boolean) => {
    if (!state) return;
    await update({
      fieldVisibility: { ...state.fieldVisibility, [key]: value },
    });
  };


  if (!state) {
    return <div className="w-[380px] p-4">Loading…</div>;
  }

  if (view === 'slots') {
    return (
      <KeywordSlots
        slots={slots}
        saved={saved}
        onChange={(next) => {
          setSlots(next);
          void setKeywordSlots(next);
        }}
        onBack={() => setView('main')}
        onCopy={(text) => navigator.clipboard.writeText(text)}
      />
    );
  }

  if (view === 'saved') {
    return (
      <SavedView
        saved={filteredSaved(saved, sort, filters)}
        total={saved.length}
        sort={sort}
        filters={filters}
        onSort={setSort}
        onFilters={setFilters}
        onNotes={async (id, notes) => {
          await setKeywordNotes(id, notes);
          setSaved(await getSavedKeywords());
        }}
        onBack={() => setView('main')}
        deleteConfirm={deleteConfirm}
        onDeleteConfirm={setDeleteConfirm}
        onDelete={async (id) => {
          await deleteSavedKeyword(id);
          setSaved(await getSavedKeywords());
          setDeleteConfirm(null);
        }}
        onReanalyze={(k) => {
          const url = new URL(k.searchUrl);
          url.searchParams.set('kdp_reanalyze', k.id);
          chrome.tabs.create({ url: url.toString() });
        }}
        onOpen={(k) => chrome.tabs.create({ url: k.searchUrl })}
        onClearAll={async () => {
          if (confirm('Clear all saved keywords?')) {
            await clearSavedKeywords();
            setSaved([]);
          }
        }}
        onExport={(shown) => {
          downloadCsv(exportKeywordsToCsv(shown), exportFilename());
        }}
      />
    );
  }

  return (
    <div
      className={`w-[380px] min-h-[400px] bg-white text-gray-900`}
    >
      <header className="flex items-center justify-between px-5 pt-4 pb-2">
        <div>
          <h1 className="text-lg font-bold">KDP Research</h1>
          <span className="text-xs text-gray-500">v{VERSION}</span>
        </div>
        <div className="relative">
          <button
            type="button"
            className={`p-2 rounded-lg hover:bg-gray-100`}
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Menu"
          >
            <Icon name="more" className="w-5 h-5" />
          </button>
          {menuOpen && (
            <PopupMenu
              onSaved={() => {
                setView('saved');
                setMenuOpen(false);
              }}
              onSettings={() => {
                chrome.runtime.openOptionsPage();
                setMenuOpen(false);
              }}
              onHelp={() => {
                void chrome.tabs.create({
                  url: chrome.runtime.getURL('src/options/options.html#help'),
                });
                setMenuOpen(false);
              }}
            />
          )}
        </div>
      </header>

      <section className="px-5 py-3 flex items-center justify-between">
        <Switch
          label="Enabled"
          checked={state.enabled}
          onChange={(enabled) => void update({ enabled })}
        />
        <span
          className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded-full ${activeHere ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${activeHere ? 'bg-green-500' : 'bg-gray-400'}`}
          />
          {activeHere ? 'Active here' : 'Not active'}
        </span>
      </section>

      {!activeHere && (
        <QuickSearch
          initialMarketplace={homeMarketplace}
          onSearch={(marketplace, keyword) =>
            void chrome.tabs.create({ url: buildSearchUrl(marketplace, keyword) })
          }
        />
      )}

      <Section label="VIEW">
        <ViewSwitch value={state.uiMode} onChange={(uiMode) => void update({ uiMode })} />
      </Section>

      <Section label="BOOK TYPE" info="Adjusts scoring thresholds for Fiction, Non-Fiction, or Low-Content niches.">
        <div className="flex gap-2 flex-wrap">
          {(Object.keys(BOOK_TYPE_LABELS) as BookType[]).map((bt) => (
            <button
              key={bt}
              type="button"
              onClick={() => void update({ bookType: bt })}
              className={`px-3 py-1.5 rounded-full text-sm font-medium border ${
                state.bookType === bt
                  ? 'bg-kdp-accent text-white border-kdp-accent'
                  : 'border-kdp-border-strong text-gray-700 hover:bg-gray-50'
              }`}
            >
              {BOOK_TYPE_LABELS[bt]}
            </button>
          ))}
        </div>
      </Section>

      <DetailsShown
        visibility={state.fieldVisibility}
        onToggle={(key, v) => void toggleField(key, v)}
      />

      <div className="px-5 pb-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setView('saved')}
          aria-label={`Saved keywords (${saved.length})`}
          className="flex items-center gap-2 px-3 py-2 rounded-row border border-kdp-border hover:bg-gray-50 text-sm font-medium"
        >
          <Icon name="bookmark" className="w-4 h-4 text-kdp-accent shrink-0" />
          <span>Saved ({saved.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setView('slots')}
          aria-label={`KDP keyword slots (${slots.filter((s) => s.trim()).length} of 7)`}
          className="flex items-center gap-2 px-3 py-2 rounded-row border border-kdp-border hover:bg-gray-50 text-sm font-medium"
        >
          <Icon name="copy" className="w-4 h-4 text-kdp-accent shrink-0" />
          <span>Slots ({slots.filter((s) => s.trim()).length}/7)</span>
        </button>
      </div>

      <footer className="px-5 py-2 text-xs text-gray-500 border-t">
        Works on Amazon UK and US book searches.
      </footer>
    </div>
  );
}

export interface SavedFilters {
  marketplace: 'all' | Marketplace;
  bookType: 'all' | BookType;
  query: string;
}

export const NO_FILTERS: SavedFilters = { marketplace: 'all', bookType: 'all', query: '' };

export function filteredSaved(
  list: SavedKeyword[],
  sort: 'score' | 'date' | 'alpha',
  filters: SavedFilters = NO_FILTERS,
): SavedKeyword[] {
  const query = filters.query.trim().toLowerCase();
  let out = list.filter(
    (k) =>
      (filters.marketplace === 'all' || k.marketplace === filters.marketplace) &&
      (filters.bookType === 'all' || k.bookType === filters.bookType) &&
      (!query ||
        k.keyword.toLowerCase().includes(query) ||
        (k.notes ?? '').toLowerCase().includes(query)),
  );
  out = [...out];
  if (sort === 'score')
    out.sort(
      (a, b) =>
        Number(isAnalysed(b)) - Number(isAnalysed(a)) ||
        b.opportunityScore - a.opportunityScore,
    );
  else if (sort === 'date')
    out.sort(
      (a, b) =>
        new Date(b.savedDate).getTime() - new Date(a.savedDate).getTime(),
    );
  else out.sort((a, b) => a.keyword.localeCompare(b.keyword));
  return out;
}

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function SavedView({
  saved,
  total,
  sort,
  filters,
  onSort,
  onFilters,
  onBack,
  onDelete,
  onReanalyze,
  onOpen,
  onNotes,
  onClearAll,
  onExport,
  deleteConfirm,
  onDeleteConfirm,
}: {
  /** The keywords to show, already filtered and sorted. */
  saved: SavedKeyword[];
  /** How many are saved in all, before filtering. */
  total?: number;
  sort: 'score' | 'date' | 'alpha';
  filters?: SavedFilters;
  onSort: (s: 'score' | 'date' | 'alpha') => void;
  onFilters?: (f: SavedFilters) => void;
  onBack: () => void;
  onDelete: (id: string) => void;
  onReanalyze: (k: SavedKeyword) => void;
  onOpen: (k: SavedKeyword) => void;
  onNotes?: (id: string, notes: string) => void;
  onClearAll: () => void;
  /** Exports exactly the keywords shown. */
  onExport: (shown: SavedKeyword[]) => void;
  deleteConfirm: string | null;
  onDeleteConfirm: (id: string | null) => void;
}) {
  const current = filters ?? NO_FILTERS;
  const all = total ?? saved.length;
  const filtered = saved.length !== all;
  const setFilter = (partial: Partial<SavedFilters>) => onFilters?.({ ...current, ...partial });

  return (
    <div className="w-[380px] max-h-[600px] flex flex-col bg-white text-gray-900">
      <header className="flex items-center gap-2 px-4 py-3 border-b">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="p-1 rounded hover:bg-gray-100"
        >
          <Icon name="back" className="w-5 h-5" />
        </button>
        <h2 className="font-bold flex-1">Saved keywords</h2>
        <span className="text-sm text-gray-500">
          {filtered ? `${saved.length} of ${all}` : `${all} saved`}
        </span>
      </header>

      <div className="px-4 pt-2 space-y-2 text-xs">
        <input
          type="search"
          aria-label="Search saved keywords"
          placeholder="Search keywords and notes"
          value={current.query}
          onChange={(e) => setFilter({ query: e.target.value })}
          className="w-full rounded border px-2 py-1.5 text-sm"
        />
        <div className="flex gap-2">
          <select
            aria-label="Sort"
            value={sort}
            onChange={(e) => onSort(e.target.value as 'score' | 'date' | 'alpha')}
            className="flex-1 rounded border px-2 py-1"
          >
            <option value="score">Sort: Score</option>
            <option value="date">Sort: Date saved</option>
            <option value="alpha">Sort: A-Z</option>
          </select>
          <select
            aria-label="Marketplace"
            value={current.marketplace}
            onChange={(e) => setFilter({ marketplace: e.target.value as SavedFilters['marketplace'] })}
            className="flex-1 rounded border px-2 py-1"
          >
            <option value="all">UK + US</option>
            <option value="uk">UK</option>
            <option value="us">US</option>
          </select>
          <select
            aria-label="Book type"
            value={current.bookType}
            onChange={(e) => setFilter({ bookType: e.target.value as SavedFilters['bookType'] })}
            className="flex-1 rounded border px-2 py-1"
          >
            <option value="all">All types</option>
            {(Object.keys(BOOK_TYPE_LABELS) as BookType[]).map((bt) => (
              <option key={bt} value={bt}>
                {BOOK_TYPE_LABELS[bt]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4">
        {saved.length === 0 ? (
          <p className="text-center py-12 text-gray-500">
            <Icon name="inbox" className="w-8 h-8 mx-auto mb-2 text-gray-400" />
            {all === 0
              ? 'No saved keywords yet. Run a search and click Save keyword.'
              : 'Nothing matches these filters.'}
          </p>
        ) : (
          saved.map((k) => {
            const analysed = isAnalysed(k);
            return (
              <div key={k.id} className="flex gap-3 py-3 border-b items-start">
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${analysed ? 'text-white' : 'bg-gray-200 text-gray-500'}`}
                  style={analysed ? { backgroundColor: getScoreColour(k.opportunityScore) } : undefined}
                  data-score-band={analysed ? getScoreLabel(k.opportunityScore) : undefined}
                  title={analysed ? `${k.opportunityScore}/100 · ${k.scoreLabel}` : 'Not analysed yet'}
                >
                  {analysed ? k.opportunityScore : '–'}
                </div>
                {k.coverUrl && (
                  <img
                    src={k.coverUrl}
                    alt=""
                    width={32}
                    height={48}
                    loading="lazy"
                    className="w-8 h-12 object-cover rounded-sm shrink-0 border border-kdp-border"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    className="block max-w-full font-medium truncate text-left hover:underline"
                    title={`Open the "${k.keyword}" search`}
                    onClick={() => onOpen(k)}
                  >
                    {k.keyword}
                  </button>
                  <p className="text-xs text-gray-500">
                    <MarketBadge marketplace={k.marketplace} /> {BOOK_TYPE_LABELS[k.bookType]} ·{' '}
                    {shortDate(k.savedDate)}
                    {k.lastAnalysedDate !== k.savedDate &&
                      ` · Last checked: ${shortDate(k.lastAnalysedDate)}`}
                  </p>
                  {!analysed && (
                    <p className="text-xs text-gray-500 italic">Not analysed yet</p>
                  )}
                  {analysed && <ScoreTrend keyword={k} />}
                  {onNotes && (
                    <NotesField
                      keyword={k.keyword}
                      value={k.notes ?? ''}
                      onSave={(notes) => onNotes(k.id, notes)}
                    />
                  )}
                  <div className="flex gap-2 mt-2 text-xs">
                    <button
                      type="button"
                      title={analysed ? 'Re-analyse' : 'Analyse'}
                      onClick={() => onReanalyze(k)}
                      className={`inline-flex items-center gap-1 px-2 py-1 border rounded ${analysed ? '' : 'border-kdp-accent text-kdp-accent font-medium'}`}
                    >
                      {analysed && <Icon name="refresh" className="w-3.5 h-3.5" />}
                      {analysed ? 'Re-analyse' : 'Analyse'}
                    </button>
                    {deleteConfirm === k.id ? (
                      <>
                        <button
                          type="button"
                          className="px-2 py-1 text-red-600 font-medium"
                          onClick={() => onDelete(k.id)}
                        >
                          Confirm delete
                        </button>
                        <button type="button" className="px-2 py-1" onClick={() => onDeleteConfirm(null)}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        title="Delete"
                        className="inline-flex items-center gap-1 px-2 py-1 border rounded"
                        onClick={() => onDeleteConfirm(k.id)}
                      >
                        <Icon name="close" className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <footer className="px-4 py-3 border-t flex justify-between text-sm">
        <button type="button" className="text-red-600" onClick={onClearAll}>
          Clear all
        </button>
        <button
          type="button"
          className="text-kdp-accent disabled:text-gray-400"
          disabled={saved.length === 0}
          onClick={() => onExport(saved)}
        >
          {filtered ? `Export ${saved.length} shown` : 'Export CSV'}
        </button>
      </footer>
    </div>
  );
}

/** The change since the previous analysis, and a sparkline once there are two or more scores. */
export function ScoreTrend({ keyword }: { keyword: SavedKeyword }) {
  const history = historyOf(keyword);
  const change = scoreChange(keyword);
  if (history.length < 2 || change === null) return null;
  const title = history
    .map((p) => `${shortDate(p.date)}: ${p.score}`)
    .join('\n');
  return (
    <p className="flex items-center gap-2 text-xs mt-0.5" title={title}>
      <span
        className={`font-semibold ${change > 0 ? 'text-green-700' : change < 0 ? 'text-red-700' : 'text-gray-500'}`}
      >
        {change > 0 ? `▲${change}` : change < 0 ? `▼${Math.abs(change)}` : 'no change'}
      </span>
      <Sparkline scores={history.map((p) => p.score)} />
      <span className="text-gray-500">{history.length} checks</span>
    </p>
  );
}

function Sparkline({ scores, width = 60, height = 16 }: { scores: number[]; width?: number; height?: number }) {
  const step = width / Math.max(1, scores.length - 1);
  const points = scores
    .map((s, i) => `${(i * step).toFixed(1)},${(height - (s / 100) * height).toFixed(1)}`)
    .join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="text-kdp-accent">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

/** A one-line note under a saved keyword, saved when you leave the field. */
function NotesField({
  keyword,
  value,
  onSave,
}: {
  keyword: string;
  value: string;
  onSave: (notes: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      type="text"
      aria-label={`Notes for ${keyword}`}
      placeholder="Add a note"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== value) onSave(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      className="mt-1 w-full text-xs px-1.5 py-1 rounded border border-transparent hover:border-kdp-border focus:border-kdp-border-strong bg-transparent"
    />
  );
}

function Section({
  label,
  info,
  children,
}: {
  label: string;
  info?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="px-5 py-3">
      <div className="flex items-center gap-1 mb-2">
        <span className="text-xs font-semibold tracking-wider text-gray-500">
          {label}
        </span>
        {info && (
          <span title={info} aria-label={info} className="text-gray-400 cursor-help">
            <Icon name="info" className="w-3.5 h-3.5" />
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

const VIEWS: Array<{ value: UIMode; label: string; icon: IconName; description: string }> = [
  {
    value: 'research',
    label: 'Research',
    icon: 'search',
    description: 'Normal Amazon layout with KDP signals added.',
  },
  {
    value: 'focus',
    label: 'Focus',
    icon: 'eyeOff',
    description: 'Greys the page and hides ads and sponsored results.',
  },
];

/** Research | Focus, with a one-line description of the selected view. */
export function ViewSwitch({
  value,
  onChange,
}: {
  value: UIMode;
  onChange: (value: UIMode) => void;
}) {
  const selected = VIEWS.find((v) => v.value === value) ?? VIEWS[0];
  return (
    <div>
      <div role="group" aria-label="Page view" className="grid grid-cols-2 rounded-row border border-kdp-border-strong overflow-hidden">
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            aria-pressed={v.value === value}
            onClick={() => v.value !== value && onChange(v.value)}
            className={`flex items-center justify-center gap-2 py-2 text-sm font-medium border-l first:border-l-0 border-kdp-border-strong ${
              v.value === value ? 'bg-kdp-accent text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Icon name={v.icon} className="w-4 h-4" />
            {v.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500 mt-1.5">{selected.description}</p>
    </div>
  );
}

/** The overlay field toggles, folded away by default so the popup fits without scrolling. */
export function DetailsShown({
  visibility,
  onToggle,
}: {
  visibility: Record<string, boolean>;
  onToggle: (key: string, value: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const onCount = FIELD_VISIBILITY_KEYS.filter((key) => visibility[key] !== false).length;
  return (
    <section className="px-5 py-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between text-sm font-medium px-3 py-2 rounded-row bg-gray-50 hover:bg-gray-100"
      >
        <span>
          Customise what&apos;s shown{' '}
          <span className="text-gray-500 font-normal">
            ({onCount} of {FIELD_VISIBILITY_KEYS.length} on)
          </span>
        </span>
        <span aria-hidden="true" className={`transition-transform ${open ? 'rotate-90' : ''}`}>
          ›
        </span>
      </button>
      {open && (
        <div className="space-y-1.5 mt-2">
          {FIELD_VISIBILITY_KEYS.map((key) => (
            <ToggleRow
              key={key}
              label={FIELD_LABELS[key] ?? key}
              checked={visibility[key] !== false}
              onChange={(v) => onToggle(key, v)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={`flex items-center justify-between px-3 py-2 rounded-row bg-gray-50`}
    >
      <span className="text-sm">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

/** Shown when the current tab isn't an Amazon search: start one with the analysis running. */
export function QuickSearch({
  initialMarketplace,
  onSearch,
}: {
  initialMarketplace: Marketplace;
  onSearch: (marketplace: Marketplace, keyword: string) => void;
}) {
  const [keyword, setKeyword] = useState('');
  const [marketplace, setMarketplace] = useState<Marketplace>(initialMarketplace);
  useEffect(() => setMarketplace(initialMarketplace), [initialMarketplace]);
  return (
    <form
      className="mx-5 mb-2 p-3 rounded-card bg-kdp-accent-soft"
      onSubmit={(e) => {
        e.preventDefault();
        if (keyword.trim()) onSearch(marketplace, keyword.trim());
      }}
    >
      <label htmlFor="quick-search" className="block text-sm font-semibold mb-2">
        Search Amazon Books for…
      </label>
      <div className="flex gap-2">
        <input
          id="quick-search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="e.g. cosy mystery"
          className="flex-1 min-w-0 border border-kdp-border-strong rounded-row px-2 py-1.5 text-sm"
        />
        <button
          type="submit"
          aria-label="Search"
          className="px-3 rounded-row bg-kdp-accent text-white"
        >
          <Icon name="search" className="w-4 h-4" />
        </button>
      </div>
      <div className="mt-2">
        <MarketplaceChoice value={marketplace} onChange={setMarketplace} />
      </div>
    </form>
  );
}

/** An on/off switch with the same semantics as a checkbox. */
export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 font-medium"
    >
      <span
        className={`relative inline-block w-9 h-5 rounded-full transition-colors ${checked ? 'bg-kdp-accent' : 'bg-gray-300'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`}
        />
      </span>
      {label}
    </button>
  );
}

function MarketBadge({ marketplace }: { marketplace: string }) {
  return (
    <span className="inline-block px-1 rounded border border-gray-300 text-[10px] font-semibold leading-4 text-gray-600">
      {marketplace.toUpperCase()}
    </span>
  );
}

export function PopupMenu({
  onSaved,
  onSettings,
  onHelp,
}: {
  onSaved: () => void;
  onSettings: () => void;
  onHelp: () => void;
}) {
  return (
    <menu className="absolute right-0 mt-1 w-48 rounded-lg border shadow-lg bg-white z-10 py-1 text-sm">
      <MenuItem label="View saved keywords" onClick={onSaved} />
      <MenuItem label="Settings" onClick={onSettings} />
      <MenuItem label="Help" onClick={onHelp} />
    </menu>
  );
}

function MenuItem({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="w-full text-left px-4 py-2 hover:bg-gray-100"
      onClick={onClick}
    >
      {label}
    </button>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

