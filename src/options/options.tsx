import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/styles/shared.css';
import { BOOK_TYPE_DEFAULTS, BOOK_TYPE_LABELS } from '@/lib/modes';
import {
  getUserSettings,
  setUserSettings,
  getSavedKeywords,
  clearSavedKeywords,
  importSavedKeywords,
  setExtensionState,
} from '@/lib/storage';
import { exportKeywordsToCsv, downloadCsv, exportFilename } from '@/lib/export';
import { parseKeywordImport } from '@/lib/import-keywords';
import type { BookType, SavedKeyword, ThresholdSet, UserSettings } from '@/lib/types';

// Read from the manifest so the shown version can't drift from the release.
const VERSION = globalThis.chrome?.runtime?.getManifest?.().version ?? '';

function App() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [savedVisible, setSavedVisible] = useState(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout>>();
  const [dataMessage, setDataMessage] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<BookType, boolean>>({
    fiction: false,
    'non-fiction': false,
    'low-content': false,
  });

  const load = useCallback(async () => {
    setSettings(await getUserSettings());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (settings && location.hash === '#help') {
      document.getElementById('help')?.scrollIntoView();
    }
  }, [settings]);

  const flashSaved = () => {
    setSavedVisible(true);
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSavedVisible(false), 2000);
  };

  const save = async (partial: Partial<UserSettings>) => {
    const next = await setUserSettings(partial);
    if (partial.defaultMode) {
      await setExtensionState({ bookType: partial.defaultMode });
    }
    if (partial.focusModeByDefault !== undefined) {
      await setExtensionState({
        uiMode: partial.focusModeByDefault ? 'focus' : 'research',
      });
    }
    setSettings(next);
    flashSaved();
  };

  if (!settings) {
    return <div className="p-8">Loading settings…</div>;
  }

  return (
    <div className="max-w-2xl mx-auto p-8 text-gray-900">
      <div
        role="status"
        aria-live="polite"
        className={`fixed top-4 right-4 px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm shadow transition-opacity ${savedVisible ? 'opacity-100' : 'opacity-0'}`}
      >
        {savedVisible ? 'Saved ✓' : ''}
      </div>

      <h1 className="text-2xl font-bold mb-3">KDP Research Settings</h1>
      <nav
        aria-label="Settings sections"
        className="sticky top-0 z-10 -mx-8 px-8 py-2 mb-6 bg-white/95 border-b border-kdp-border flex gap-4 text-sm"
      >
        {[
          ['#scoring', 'Scoring'],
          ['#pages', 'Pages and fetching'],
          ['#data', 'Data'],
          ['#help', 'Help'],
        ].map(([href, label]) => (
          <a key={href} href={href} className="text-kdp-accent hover:underline">
            {label}
          </a>
        ))}
      </nav>

      <div id="scoring" className="scroll-mt-16 mb-10">
        <h2 className="text-xl font-bold mb-1">Scoring</h2>
        <p className="text-sm text-gray-600 mb-5">How the opportunity score and the coloured dots are worked out.</p>
      <section className="mb-8">
        <h3 className="text-base font-semibold mb-1">Default book type</h3>
        <p className="text-sm text-gray-600 mb-3">
          Used for scoring until you switch it in the popup or the panel.
        </p>
        <div className="space-y-2">
          {(Object.keys(BOOK_TYPE_LABELS) as BookType[]).map((bt) => (
            <label key={bt} className="flex items-center gap-2">
              <input
                type="radio"
                name="defaultMode"
                checked={settings.defaultMode === bt}
                onChange={() => void save({ defaultMode: bt })}
              />
              {BOOK_TYPE_LABELS[bt]}
            </label>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h3 className="text-base font-semibold mb-3">Thresholds per book type</h3>
        {(Object.keys(BOOK_TYPE_LABELS) as BookType[]).map((bt) => (
          <ThresholdCard
            key={bt}
            bookType={bt}
            thresholds={settings.thresholds[bt]}
            expanded={expanded[bt]}
            onToggle={() => setExpanded((e) => ({ ...e, [bt]: !e[bt] }))}
            onChange={(t) =>
              void save({
                thresholds: { ...settings.thresholds, [bt]: t },
              })
            }
            onReset={() =>
              void save({
                thresholds: {
                  ...settings.thresholds,
                  [bt]: { ...BOOK_TYPE_DEFAULTS[bt] },
                },
              })
            }
          />
        ))}
      </section>

      <section className="mb-8">
        <h3 className="text-base font-semibold mb-1">Royalty rate</h3>
        <p className="text-sm text-gray-600 mb-3">Used to estimate revenue from sales.</p>
        <Segmented
          label="Royalty rate"
          options={[
            { value: 0.35, label: '35%' },
            { value: 0.7, label: '70%' },
          ]}
          value={settings.royaltyAssumption}
          onChange={(royaltyAssumption) => void save({ royaltyAssumption })}
        />
      </section>
      </div>

      <div id="pages" className="scroll-mt-16 mb-10">
        <h2 className="text-xl font-bold mb-1">Pages and fetching</h2>
        <p className="text-sm text-gray-600 mb-5">What the extension shows and how it reads Amazon.</p>
      <section className="mb-8">
        <h3 className="text-base font-semibold mb-3">Default marketplace</h3>
        <div className="space-y-2">
          {(['auto', 'uk', 'us'] as const).map((m) => (
            <label key={m} className="flex items-center gap-2">
              <input
                type="radio"
                name="marketplace"
                checked={settings.defaultMarketplace === m}
                onChange={() => void save({ defaultMarketplace: m })}
              />
              {m === 'auto' ? 'Auto-detect (recommended)' : m.toUpperCase()}
            </label>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <h3 className="text-base font-semibold mb-3">Display preferences</h3>
        <label className="flex items-center gap-2 mb-2">
          <input
            type="checkbox"
            checked={settings.focusModeByDefault}
            onChange={(e) => void save({ focusModeByDefault: e.target.checked })}
          />
          Use Focus mode by default
        </label>
      </section>

      <section className="mb-8">
        <h3 className="text-base font-semibold mb-3">BSR fetching</h3>
        <label className="flex items-center justify-between mb-2 text-sm max-w-sm">
          <span>Sample size (top results, 3-5)</span>
          <NumberField
            value={settings.bsrSampleSize}
            min={3}
            max={5}
            onCommit={(bsrSampleSize) => void save({ bsrSampleSize })}
            className="w-16"
          />
        </label>
        <label className="flex items-center justify-between text-sm max-w-sm">
          <span>Delay between fetches (ms, 500-3000)</span>
          <NumberField
            value={settings.fetchDelayMs}
            min={500}
            max={3000}
            onCommit={(fetchDelayMs) => void save({ fetchDelayMs })}
            className="w-20"
          />
        </label>
      </section>
      </div>

      <div id="data" className="scroll-mt-16 mb-10">
        <h2 className="text-xl font-bold mb-1">Data</h2>
        <p className="text-sm text-gray-600 mb-5">Your saved keywords: export, import or clear them.</p>
      <section className="mb-8">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="px-4 py-2 bg-kdp-accent text-white rounded"
            onClick={async () => {
              const kw = await getSavedKeywords();
              downloadCsv(exportKeywordsToCsv(kw), exportFilename());
            }}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="px-4 py-2 border rounded"
            onClick={async () => {
              const kw = await getSavedKeywords();
              const blob = new Blob([JSON.stringify(kw, null, 2)], {
                type: 'application/json',
              });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = exportFilename().replace('.csv', '.json');
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Export JSON
          </button>
          <button
            type="button"
            className="px-4 py-2 border border-red-300 text-red-700 rounded"
            onClick={async () => {
              if (confirm('Clear all saved keywords? This cannot be undone.')) {
                await clearSavedKeywords();
                setDataMessage('All saved keywords cleared.');
              }
            }}
          >
            Clear all saved keywords
          </button>
        </div>
        <ImportKeywords
          onImport={importSavedKeywords}
          onDone={(message) => setDataMessage(message)}
        />
        {dataMessage && (
          <p role="status" className="mt-3 text-sm text-gray-700">
            {dataMessage}
          </p>
        )}
      </section>
      </div>

      <HelpSection />

      <p className="text-sm text-gray-500">Version {VERSION}</p>
    </div>
  );
}

/** A number input that saves when you leave it (or press Enter), clamped to range. */
export function NumberField({
  value,
  min,
  max,
  onCommit,
  className = '',
}: {
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const next = Math.min(max, Math.max(min, Math.round(parsed)));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      className={`border rounded px-2 ${className}`}
    />
  );
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border overflow-hidden">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => o.value !== value && onChange(o.value)}
          className={`px-4 py-1.5 text-sm border-l first:border-l-0 ${o.value === value ? 'bg-kdp-accent text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Pick a JSON export, check it, then merge it into or replace the saved keywords. */
export function ImportKeywords({
  onImport,
  onDone,
}: {
  onImport: (
    keywords: SavedKeyword[],
    mode: 'merge' | 'replace',
  ) => Promise<{ added: number; updated: number }>;
  onDone: (message: string) => void;
}) {
  const [pending, setPending] = useState<{ keywords: SavedKeyword[]; skipped: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const reset = () => {
    setPending(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const run = async (mode: 'merge' | 'replace') => {
    if (!pending) return;
    const { added, updated } = await onImport(pending.keywords, mode);
    reset();
    onDone(
      mode === 'replace'
        ? `Replaced saved keywords with ${added} from the file.`
        : `Imported: ${added} added, ${updated} updated.`,
    );
  };

  return (
    <div className="mt-3 text-sm">
      <label className="inline-block px-4 py-2 border rounded cursor-pointer">
        Import JSON
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setError(null);
            const result = parseKeywordImport(await file.text());
            if (!result.ok) {
              setError(result.error);
              reset();
              return;
            }
            setPending({ keywords: result.keywords, skipped: result.skipped });
          }}
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      )}
      {pending && (
        <div className="mt-2 p-3 border rounded bg-gray-50">
          <p>
            Found {pending.keywords.length} keyword{pending.keywords.length === 1 ? '' : 's'}
            {pending.skipped > 0 && ` (${pending.skipped} unreadable, skipped)`}.
          </p>
          <div className="flex gap-2 mt-2">
            <button
              type="button"
              className="px-3 py-1 bg-kdp-accent text-white rounded"
              onClick={() => void run('merge')}
            >
              Merge with saved
            </button>
            <button
              type="button"
              className="px-3 py-1 border border-red-300 text-red-700 rounded"
              onClick={() => void run('replace')}
            >
              Replace saved
            </button>
            <button type="button" className="px-3 py-1" onClick={reset}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function HelpSection() {
  return (
    <section id="help" className="scroll-mt-16 mb-8 text-sm text-gray-700 space-y-3">
      <h2 className="text-xl font-bold text-gray-900">Help</h2>
      <p>
        Search for a keyword on amazon.co.uk or amazon.com in Books or Kindle. The
        extension adds a <strong>Keyword Analysis</strong> panel above the results and a
        strip of figures under each book.
      </p>
      <p>
        <strong>Opportunity score (0-100)</strong> combines demand depth, top-3 revenue,
        the review wall, how many indie books rank, recent winners and how evenly sales
        are spread. It uses the thresholds for the book type picked in the popup or the
        panel, so pick Fiction, Non-Fiction or Low-Content to match the niche. Bands: under
        40 Weak, 40-59 Risky, 60-74 Watchlist, 75-84 Promising, 85+ Strong. Click
        &ldquo;Why&rdquo; under the score to see how it was reached.
      </p>
      <p>
        <strong>Sales rank (BSR)</strong> is fetched from the top results&apos; product
        pages a few at a time, so the panel fills in over several seconds. Revenue is
        estimated from BSR, price and the royalty rate above.
      </p>
      <p>
        <strong>Dots</strong> on each book: green meets your thresholds, amber is
        borderline, red falls short, grey means no data.
      </p>
      <p>
        <strong>Keyword suggestions</strong> appear when you click into Amazon&apos;s
        search box. Click one to open its search in a new tab; right-click to save or
        copy it.
      </p>
      <p>
        <strong>Saved keywords</strong> are in the popup&apos;s menu. Re-analyse one to
        refresh its score, and export them here or from the popup.
      </p>
    </section>
  );
}

const THRESHOLD_FIELDS: Array<{ key: keyof ThresholdSet; label: string; max: number; hint: string }> = [
  { key: 'targetBsr', label: 'Target BSR (max)', max: 10_000_000, hint: 'A book selling better than this rank counts as proven demand (green dot).' },
  { key: 'minBooksBelowTargetBsr', label: 'Min books below target BSR', max: 20, hint: 'Fewer sampled books than this under the target means weak demand.' },
  { key: 'idealBooksBelowTargetBsr', label: 'Ideal books below target BSR', max: 20, hint: 'This many under the target earns strong demand.' },
  { key: 'topThreeRevenueThresholdGbp', label: 'Top-3 revenue £', max: 1_000_000, hint: 'Monthly revenue each top-3 book should reach on amazon.co.uk.' },
  { key: 'topThreeRevenueThresholdUsd', label: 'Top-3 revenue $', max: 1_000_000, hint: 'The same on amazon.com.' },
  { key: 'reviewCountMin', label: '#1 review min', max: 1_000_000, hint: 'Below this, the #1 book may show the niche is unproven.' },
  { key: 'reviewCountMax', label: '#1 review max', max: 1_000_000, hint: 'Above this, the review wall is hard for a new book to climb.' },
  { key: 'medianReviewsHealthyCeiling', label: 'Median reviews ceiling', max: 1_000_000, hint: 'A median above this across the top results flags a high review wall.' },
  { key: 'recentWinnerMonths', label: 'Recent winner months', max: 120, hint: 'How recent a book must be to count as a new entrant.' },
  { key: 'recentWinnerBsrThreshold', label: 'Recent winner BSR', max: 10_000_000, hint: 'A recent book must sell better than this rank to count as a winner.' },
  { key: 'minIndieCount', label: 'Min indie count', max: 20, hint: 'At least this many indie books in the top 10 makes a niche indie-friendly.' },
];

function ThresholdCard({
  bookType,
  thresholds,
  expanded,
  onToggle,
  onChange,
  onReset,
}: {
  bookType: BookType;
  thresholds: ThresholdSet;
  expanded: boolean;
  onToggle: () => void;
  onChange: (t: ThresholdSet) => void;
  onReset: () => void;
}) {
  return (
    <div className="border rounded-lg mb-3 overflow-hidden">
      <button
        type="button"
        className="w-full px-4 py-3 text-left font-medium bg-gray-50 flex justify-between"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        {BOOK_TYPE_LABELS[bookType]}
        <span>{expanded ? '▼' : '▶'}</span>
      </button>
      {expanded && (
        <div className="p-4 space-y-3">
          {THRESHOLD_FIELDS.map(({ key, label, max, hint }) => (
            <label key={key} className="flex justify-between items-start text-sm gap-4">
              <span>
                {label}
                <span className="block text-xs text-gray-500">{hint}</span>
              </span>
              <NumberField
                value={thresholds[key]}
                min={0}
                max={max}
                onCommit={(v) => onChange({ ...thresholds, [key]: v })}
                className="w-28"
              />
            </label>
          ))}
          <button type="button" className="text-sm text-kdp-accent" onClick={onReset}>
            Reset to defaults
          </button>
        </div>
      )}
    </div>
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
