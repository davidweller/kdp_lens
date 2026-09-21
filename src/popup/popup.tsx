import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/styles/shared.css';
import { detectMarketplace, isSearchPage } from '@/lib/marketplaces';
import { BOOK_TYPE_LABELS } from '@/lib/modes';
import {
  getExtensionState,
  setExtensionState,
  getSavedKeywords,
  deleteSavedKeyword,
  clearSavedKeywords,
  subscribeStorage,
} from '@/lib/storage';
import { exportKeywordsToCsv, downloadCsv, exportFilename } from '@/lib/export';
import { getScoreBgClass } from '@/lib/score-utils';
import type { BookType, ExtensionState, SavedKeyword, UIMode } from '@/lib/types';
import { FIELD_VISIBILITY_KEYS } from '@/lib/types';

const VERSION = '0.1.0';
const FIELD_LABELS: Record<string, string> = {
  keywordAnalysis: 'Keyword Analysis',
  bsr: 'BSR',
  publicationDate: 'Publication date',
  categories: 'Categories',
  indiePublished: 'Ind. Published',
  asin: 'ASIN',
  reviewCount: 'Review count',
  estimatedRevenue: 'Estimated revenue per book',
};

type View = 'main' | 'saved' | 'menu';

function App() {
  const [state, setState] = useState<ExtensionState | null>(null);
  const [activeHere, setActiveHere] = useState(false);
  const [view, setView] = useState<View>('main');
  const [saved, setSaved] = useState<SavedKeyword[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sort, setSort] = useState<'score' | 'date' | 'alpha'>('score');
  const [filter, setFilter] = useState<string>('all');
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

  const focusTone = state?.uiMode === 'focus';

  if (!state) {
    return <div className="w-[380px] p-4">Loading…</div>;
  }

  if (view === 'saved') {
    return (
      <SavedView
        focusTone={focusTone}
        saved={filteredSaved(saved, sort, filter)}
        sort={sort}
        filter={filter}
        onSort={setSort}
        onFilter={setFilter}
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
        onExport={() => {
          downloadCsv(exportKeywordsToCsv(saved), exportFilename());
        }}
      />
    );
  }

  return (
    <div
      className={`w-[380px] min-h-[400px] ${focusTone ? 'bg-gray-100 text-gray-900' : 'bg-white text-gray-900'}`}
    >
      <header className="flex items-center justify-between px-5 pt-4 pb-2">
        <div>
          <h1 className="text-lg font-bold">KDP Research</h1>
          <span className="text-xs text-gray-500">v{VERSION}</span>
        </div>
        <div className="relative">
          <button
            type="button"
            className={`p-2 rounded-lg ${focusTone ? 'hover:bg-gray-200' : 'hover:bg-gray-100'}`}
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Menu"
          >
            ⋮
          </button>
          {menuOpen && (
            <menu className="absolute right-0 mt-1 w-48 rounded-lg border shadow-lg bg-white z-10 py-1 text-sm">
              <MenuItem
                label="View saved keywords"
                onClick={() => {
                  setView('saved');
                  setMenuOpen(false);
                }}
              />
              <MenuItem
                label="Settings"
                onClick={() => {
                  chrome.runtime.openOptionsPage();
                  setMenuOpen(false);
                }}
              />
              <MenuItem label="Help" onClick={() => setMenuOpen(false)} />
              <MenuItem label="About" onClick={() => setMenuOpen(false)} />
            </menu>
          )}
        </div>
      </header>

      <section className="px-5 py-3 flex items-center justify-between">
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            checked={state.enabled}
            onChange={(e) => void update({ enabled: e.target.checked })}
            className="w-10 h-5"
          />
          Enabled
        </label>
        <span
          className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded-full ${activeHere ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${activeHere ? 'bg-green-500' : 'bg-gray-400'}`}
          />
          {activeHere ? 'Active here' : 'Not active'}
        </span>
      </section>

      <Section label="MODE">
        <div className="grid grid-cols-2 gap-3">
          <ModeCard
            title="Research"
            subtitle="Normal Amazon layout with added KDP signals."
            icon="🔍"
            selected={state.uiMode === 'research'}
            onClick={() => void update({ uiMode: 'research' as UIMode })}
            focusTone={focusTone}
          />
          <ModeCard
            title="Focus"
            subtitle="Light grey view that hides clutter and sponsored content."
            icon="🚫"
            selected={state.uiMode === 'focus'}
            onClick={() => void update({ uiMode: 'focus' as UIMode })}
            focusTone={focusTone}
          />
        </div>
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
                  ? 'bg-blue-600 text-white border-blue-600'
                  : focusTone
                    ? 'border-gray-400 text-gray-800 bg-white'
                    : 'border-gray-300 text-gray-700'
              }`}
            >
              {BOOK_TYPE_LABELS[bt]}
            </button>
          ))}
        </div>
      </Section>

      <Section label="DETAILS SHOWN">
        <div className="space-y-2">
          {FIELD_VISIBILITY_KEYS.map((key) => (
            <ToggleRow
              key={key}
              label={FIELD_LABELS[key] ?? key}
              checked={state.fieldVisibility[key] !== false}
              onChange={(v) => void toggleField(key, v)}
              focusTone={focusTone}
            />
          ))}
        </div>
      </Section>

      <footer className="px-5 py-4 text-xs text-gray-500 border-t">
        Available on search and author pages on amazon.co.uk and amazon.com.
      </footer>
    </div>
  );
}

function filteredSaved(
  list: SavedKeyword[],
  sort: 'score' | 'date' | 'alpha',
  filter: string,
): SavedKeyword[] {
  let out = [...list];
  if (filter !== 'all') {
    if (filter === 'uk' || filter === 'us') out = out.filter((k) => k.marketplace === filter);
    else out = out.filter((k) => k.bookType === filter);
  }
  if (sort === 'score') out.sort((a, b) => b.opportunityScore - a.opportunityScore);
  else if (sort === 'date')
    out.sort(
      (a, b) =>
        new Date(b.savedDate).getTime() - new Date(a.savedDate).getTime(),
    );
  else out.sort((a, b) => a.keyword.localeCompare(b.keyword));
  return out;
}

export function SavedView({
  focusTone,
  saved,
  sort,
  filter,
  onSort,
  onFilter,
  onBack,
  onDelete,
  onReanalyze,
  onOpen,
  onClearAll,
  onExport,
  deleteConfirm,
  onDeleteConfirm,
}: {
  focusTone: boolean;
  saved: SavedKeyword[];
  sort: 'score' | 'date' | 'alpha';
  filter: string;
  onSort: (s: 'score' | 'date' | 'alpha') => void;
  onFilter: (f: string) => void;
  onBack: () => void;
  onDelete: (id: string) => void;
  onReanalyze: (k: SavedKeyword) => void;
  onOpen: (k: SavedKeyword) => void;
  onClearAll: () => void;
  onExport: () => void;
  deleteConfirm: string | null;
  onDeleteConfirm: (id: string | null) => void;
}) {
  const mpFlag = (m: string) => (m === 'uk' ? '🇬🇧' : '🇺🇸');

  return (
    <div className={`w-[380px] max-h-[820px] flex flex-col ${focusTone ? 'bg-gray-100 text-gray-900' : 'bg-white text-gray-900'}`}>
      <header className="flex items-center gap-2 px-4 py-3 border-b">
        <button type="button" onClick={onBack} className="text-lg">
          ←
        </button>
        <h2 className="font-bold flex-1">Saved Keywords</h2>
        <span className="text-sm text-gray-500">{saved.length} saved</span>
      </header>

      <div className="px-4 py-2 flex gap-2 text-xs">
        <select
          value={sort}
          onChange={(e) => onSort(e.target.value as 'score' | 'date' | 'alpha')}
          className="flex-1 rounded border px-2 py-1"
        >
          <option value="score">Sort by Score</option>
          <option value="date">Sort by Date saved</option>
          <option value="alpha">Sort by Keyword A-Z</option>
        </select>
        <select
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
          className="flex-1 rounded border px-2 py-1"
        >
          <option value="all">Filter: All</option>
          <option value="fiction">Fiction</option>
          <option value="non-fiction">Non-Fiction</option>
          <option value="low-content">Low-Content</option>
          <option value="uk">UK</option>
          <option value="us">US</option>
        </select>
      </div>

      <div className="flex-1 overflow-y-auto px-4">
        {saved.length === 0 ? (
          <p className="text-center py-12 text-gray-500">
            📑 No saved keywords yet. Run a search and click Save keyword.
          </p>
        ) : (
          saved.map((k) => (
            <div
              key={k.id}
              role="button"
              tabIndex={0}
              className="flex gap-3 py-3 border-b items-start cursor-pointer hover:bg-gray-50"
              onClick={() => onOpen(k)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpen(k);
                }
              }}
            >
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 ${getScoreBgClass(k.opportunityScore)}`}
              >
                {k.opportunityScore}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate" title={k.keyword}>
                  {k.keyword}
                </p>
                <p className="text-xs text-gray-500">
                  {mpFlag(k.marketplace)} {BOOK_TYPE_LABELS[k.bookType]} ·{' '}
                  {new Date(k.savedDate).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                  {k.lastAnalysedDate !== k.savedDate &&
                    ` · Last checked: ${new Date(k.lastAnalysedDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                </p>
                <div className="flex gap-2 mt-2">
                  <button
                    type="button"
                    title="Re-analyze"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReanalyze(k);
                    }}
                    className="text-xs px-2 py-1 border rounded"
                  >
                    ↻
                  </button>
                  <button
                    type="button"
                    title="Open"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(k);
                    }}
                    className="text-xs px-2 py-1 border rounded"
                  >
                    ↗
                  </button>
                  {deleteConfirm === k.id ? (
                    <>
                      <button
                        type="button"
                        className="text-xs text-red-600"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(k.id);
                        }}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteConfirm(null);
                        }}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="text-xs px-2 py-1 border rounded"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConfirm(k.id);
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <footer className="px-4 py-3 border-t flex justify-between text-sm">
        <button type="button" className="text-red-600" onClick={onClearAll}>
          Clear all
        </button>
        <button type="button" className="text-blue-600" onClick={onExport}>
          Export CSV
        </button>
      </footer>
    </div>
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
          <span title={info} className="text-gray-400 cursor-help text-xs">
            ⓘ
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function ModeCard({
  title,
  subtitle,
  icon,
  selected,
  onClick,
  focusTone,
}: {
  title: string;
  subtitle: string;
  icon: string;
  selected: boolean;
  onClick: () => void;
  focusTone: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`p-4 rounded-card text-left border-2 transition ${
        selected
          ? 'border-blue-500 bg-blue-50'
          : focusTone
            ? 'border-gray-300 bg-gray-200'
            : 'border-gray-200 bg-gray-50'
      }`}
    >
      <span className="text-2xl">{icon}</span>
      <p className="font-semibold mt-2">{title}</p>
      <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
    </button>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
  focusTone,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  focusTone: boolean;
}) {
  return (
    <label
      className={`flex items-center justify-between px-3 py-2 rounded-row ${focusTone ? 'bg-gray-200' : 'bg-gray-50'}`}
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

