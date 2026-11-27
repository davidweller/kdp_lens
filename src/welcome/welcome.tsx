import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/styles/shared.css';
import { BOOK_TYPE_LABELS } from '@/lib/modes';
import { buildSearchUrl } from '@/lib/marketplaces';
import { setExtensionState, setUserSettings } from '@/lib/storage';
import type { BookType, Marketplace } from '@/lib/types';
import { MarketplaceChoice } from '@/popup/MarketplaceChoice';

/**
 * Shown once, on install: pick the book type and marketplace, then try a
 * search with the analysis running.
 */
export function Welcome({
  onFinish,
}: {
  onFinish: (choice: { bookType: BookType; marketplace: Marketplace; keyword: string }) => void;
}) {
  const [bookType, setBookType] = useState<BookType>('fiction');
  const [marketplace, setMarketplace] = useState<Marketplace>('uk');
  const [keyword, setKeyword] = useState('cosy mystery');

  return (
    <main className="max-w-xl mx-auto p-8 text-gray-900">
      <h1 className="text-2xl font-bold">Welcome to KDP Research</h1>
      <p className="mt-2 text-gray-600">
        Search Amazon Books as usual. Above the results you&apos;ll get a Keyword Analysis
        with an opportunity score out of 100, and under each book its sales rank,
        estimated sales and revenue.
      </p>

      <form
        className="mt-6 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (keyword.trim()) onFinish({ bookType, marketplace, keyword: keyword.trim() });
        }}
      >
        <fieldset>
          <legend className="font-semibold mb-1">What kind of book are you researching?</legend>
          <p className="text-sm text-gray-600 mb-2">
            Scoring thresholds differ by type. You can switch any time from the panel.
          </p>
          <div className="flex gap-2 flex-wrap">
            {(Object.keys(BOOK_TYPE_LABELS) as BookType[]).map((bt) => (
              <button
                key={bt}
                type="button"
                aria-pressed={bookType === bt}
                onClick={() => setBookType(bt)}
                className={`px-4 py-2 rounded-full border text-sm font-medium ${
                  bookType === bt
                    ? 'bg-kdp-accent text-white border-kdp-accent'
                    : 'border-kdp-border-strong text-gray-700 hover:bg-gray-50'
                }`}
              >
                {BOOK_TYPE_LABELS[bt]}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-semibold mb-2">Which Amazon?</legend>
          <MarketplaceChoice value={marketplace} onChange={setMarketplace} />
        </fieldset>

        <div>
          <label htmlFor="welcome-keyword" className="font-semibold block mb-2">
            Try a search
          </label>
          <div className="flex gap-2">
            <input
              id="welcome-keyword"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="flex-1 border border-kdp-border-strong rounded-row px-3 py-2"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-row bg-kdp-accent text-white font-medium"
            >
              Search Books
            </button>
          </div>
        </div>
      </form>

      <p className="mt-8 text-sm text-gray-500">
        Settings and Help are in the toolbar popup&apos;s menu.
      </p>
    </main>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Welcome
        onFinish={async ({ bookType, marketplace, keyword }) => {
          await setUserSettings({ defaultMode: bookType });
          await setExtensionState({ bookType });
          window.location.href = buildSearchUrl(marketplace, keyword);
        }}
      />
    </StrictMode>,
  );
}
