import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/styles/shared.css';
import {
  BOOK_TYPE_DEFAULTS,
  SCORING_WEIGHT_DEFAULTS,
  BOOK_TYPE_LABELS,
  getDefaultUserSettings,
} from '@/lib/modes';
import {
  getUserSettings,
  setUserSettings,
  getSavedKeywords,
  clearSavedKeywords,
  setExtensionState,
} from '@/lib/storage';
import { exportKeywordsToCsv, downloadCsv, exportFilename } from '@/lib/export';
import type { BookType, ThresholdSet, UserSettings } from '@/lib/types';

const VERSION = '0.1.0';

function App() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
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
  };

  if (!settings) {
    return <div className="p-8">Loading settings…</div>;
  }

  return (
    <div className="max-w-2xl mx-auto p-8 text-gray-900">
      <h1 className="text-2xl font-bold mb-6">KDP Research Settings</h1>

      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Default mode</h2>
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
        <h2 className="text-lg font-semibold mb-3">Default marketplace</h2>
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
        <h2 className="text-lg font-semibold mb-3">Threshold overrides per mode</h2>
        {(Object.keys(BOOK_TYPE_LABELS) as BookType[]).map((bt) => (
          <ThresholdCard
            key={bt}
            bookType={bt}
            thresholds={settings.thresholds[bt]}
            expanded={expanded[bt]}
            onToggle={() =>
              setExpanded((e) => ({ ...e, [bt]: !e[bt] }))
            }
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
        <h2 className="text-lg font-semibold mb-3">Revenue model</h2>
        <p className="text-sm text-gray-600 mb-2">Built-in v1 (default)</p>
        <button
          type="button"
          disabled
          className="text-sm text-gray-400 border px-3 py-1 rounded"
        >
          Upload custom JSON — Coming soon
        </button>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Royalty assumption</h2>
        <label className="flex items-center gap-4">
          <input
            type="range"
            min={0}
            max={1}
            step={1}
            value={settings.royaltyAssumption === 0.7 ? 1 : 0}
            onChange={(e) =>
              void save({
                royaltyAssumption: e.target.value === '1' ? 0.7 : 0.35,
              })
            }
          />
          <span>{Math.round(settings.royaltyAssumption * 100)}%</span>
        </label>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Kindle Unlimited</h2>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={settings.includeKuPageReads}
            onChange={(e) =>
              void save({ includeKuPageReads: e.target.checked })
            }
            disabled
          />
          Include estimated KU page reads in revenue (MVP: off)
        </label>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Display preferences</h2>
        <label className="flex items-center gap-2 mb-2">
          <input
            type="checkbox"
            checked={settings.focusModeByDefault}
            onChange={(e) =>
              void save({ focusModeByDefault: e.target.checked })
            }
          />
          Use Focus mode by default
        </label>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">BSR fetching</h2>
        <label className="block mb-2 text-sm">
          Sample size (top results):{' '}
          <input
            type="number"
            min={3}
            max={5}
            value={settings.bsrSampleSize}
            onChange={(e) =>
              void save({
                bsrSampleSize: Math.min(5, Math.max(3, Number(e.target.value))),
              })
            }
            className="border rounded px-2 w-16 ml-2"
          />
        </label>
        <label className="block text-sm">
          Delay between fetches (ms):{' '}
          <input
            type="number"
            min={500}
            max={3000}
            step={100}
            value={settings.fetchDelayMs}
            onChange={(e) =>
              void save({ fetchDelayMs: Number(e.target.value) })
            }
            className="border rounded px-2 w-20 ml-2"
          />
        </label>
      </section>

      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3">Data</h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="px-4 py-2 bg-blue-600 text-white rounded"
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
            }}
          >
            Export JSON
          </button>
          <label className="px-4 py-2 border rounded cursor-pointer">
            Import JSON
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const text = await file.text();
                const data = JSON.parse(text);
                await chrome.storage.local.set({ savedKeywords: data });
                alert('Imported saved keywords.');
              }}
            />
          </label>
          <button
            type="button"
            className="px-4 py-2 border border-red-300 text-red-700 rounded"
            onClick={async () => {
              if (confirm('Clear all saved keywords?')) {
                await clearSavedKeywords();
                alert('Cleared.');
              }
            }}
          >
            Clear all saved keywords
          </button>
        </div>
      </section>

      <section className="mb-8 text-sm text-gray-600">
        <h2 className="text-lg font-semibold text-gray-900 mb-2">About</h2>
        <p>Version {VERSION}</p>
        <p className="mt-2">
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="text-blue-600"
          >
            Documentation
          </a>
          {' · '}
          <a
            href="https://github.com"
            target="_blank"
            rel="noreferrer"
            className="text-blue-600"
          >
            Feedback
          </a>
        </p>
      </section>
    </div>
  );
}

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
  const fields: Array<{ key: keyof ThresholdSet; label: string }> = [
    { key: 'targetBsr', label: 'Target BSR (max)' },
    { key: 'minBooksBelowTargetBsr', label: 'Min books below target BSR' },
    { key: 'idealBooksBelowTargetBsr', label: 'Ideal books below target BSR' },
    { key: 'topThreeRevenueThresholdGbp', label: 'Top-3 revenue £' },
    { key: 'topThreeRevenueThresholdUsd', label: 'Top-3 revenue $' },
    { key: 'reviewCountMin', label: '#1 review min' },
    { key: 'reviewCountMax', label: '#1 review max' },
    { key: 'medianReviewsHealthyCeiling', label: 'Median reviews ceiling' },
    { key: 'recentWinnerMonths', label: 'Recent winner months' },
    { key: 'recentWinnerBsrThreshold', label: 'Recent winner BSR' },
    { key: 'minIndieCount', label: 'Min indie count' },
  ];

  return (
    <div className="border rounded-lg mb-3 overflow-hidden">
      <button
        type="button"
        className="w-full px-4 py-3 text-left font-medium bg-gray-50 flex justify-between"
        onClick={onToggle}
      >
        {BOOK_TYPE_LABELS[bookType]}
        <span>{expanded ? '▼' : '▶'}</span>
      </button>
      {expanded && (
        <div className="p-4 space-y-3">
          {fields.map(({ key, label }) => (
            <label key={key} className="flex justify-between items-center text-sm gap-4">
              <span>{label}</span>
              <input
                type="number"
                value={thresholds[key]}
                onChange={(e) =>
                  onChange({
                    ...thresholds,
                    [key]: Number(e.target.value),
                  })
                }
                className="border rounded px-2 w-28"
              />
            </label>
          ))}
          <button
            type="button"
            className="text-sm text-blue-600"
            onClick={onReset}
          >
            Reset to defaults
          </button>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
