import type { Marketplace } from '@/lib/types';

/** amazon.co.uk | amazon.com, used by the welcome page and the popup. */
export function MarketplaceChoice({
  value,
  onChange,
}: {
  value: Marketplace;
  onChange: (value: Marketplace) => void;
}) {
  return (
    <div role="group" aria-label="Amazon marketplace" className="inline-flex rounded-row border border-kdp-border-strong overflow-hidden">
      {(['uk', 'us'] as Marketplace[]).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={value === m}
          onClick={() => onChange(m)}
          className={`px-4 py-1.5 text-sm font-medium border-l first:border-l-0 border-kdp-border-strong ${
            value === m ? 'bg-kdp-accent text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          {m === 'uk' ? 'amazon.co.uk' : 'amazon.com'}
        </button>
      ))}
    </div>
  );
}
