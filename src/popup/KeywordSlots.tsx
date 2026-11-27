import { useState } from 'react';
import type { SavedKeyword } from '@/lib/types';
import { Icon } from './Icon';

/** KDP allows up to 50 characters in each of its seven keyword boxes. */
export const SLOT_CHAR_LIMIT = 50;

/** Puts a phrase in the first empty slot; returns the slots unchanged when all are full or it's already there. */
export function addToSlots(slots: string[], phrase: string): string[] {
  const clean = phrase.trim();
  if (!clean || slots.some((s) => s.trim().toLowerCase() === clean.toLowerCase())) return slots;
  const empty = slots.findIndex((s) => !s.trim());
  if (empty < 0) return slots;
  const next = [...slots];
  next[empty] = clean;
  return next;
}

/**
 * Builds the seven KDP keyword boxes from saved keywords: click a keyword to
 * add it to the next empty box, edit boxes freely, then copy them all.
 */
export function KeywordSlots({
  slots,
  saved,
  onChange,
  onBack,
  onCopy,
}: {
  slots: string[];
  saved: SavedKeyword[];
  onChange: (slots: string[]) => void;
  onBack: () => void;
  onCopy: (text: string) => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const used = new Set(slots.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const full = slots.every((s) => s.trim());
  const candidates = [...new Set(saved.map((k) => k.keyword))].filter(
    (k) => !used.has(k.toLowerCase()),
  );

  return (
    <div className="w-[380px] max-h-[600px] flex flex-col bg-white text-gray-900">
      <header className="flex items-center gap-2 px-4 py-3 border-b">
        <button type="button" onClick={onBack} aria-label="Back" className="p-1 rounded hover:bg-gray-100">
          <Icon name="back" className="w-5 h-5" />
        </button>
        <h2 className="font-bold flex-1">KDP keyword slots</h2>
        <span className="text-sm text-gray-500">{used.size} of {slots.length} used</span>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        <p className="text-xs text-gray-600">
          The seven boxes on KDP&apos;s listing form, up to {SLOT_CHAR_LIMIT} characters each.
        </p>
        {slots.map((value, i) => {
          const over = value.length > SLOT_CHAR_LIMIT;
          return (
            <div key={i} className="flex items-center gap-2">
              <span className="w-4 text-xs text-gray-500 text-right">{i + 1}</span>
              <input
                aria-label={`Keyword slot ${i + 1}`}
                value={value}
                onChange={(e) => {
                  const next = [...slots];
                  next[i] = e.target.value;
                  onChange(next);
                }}
                className={`flex-1 min-w-0 border rounded-row px-2 py-1 text-sm ${over ? 'border-red-500' : 'border-kdp-border-strong'}`}
              />
              <span className={`w-10 text-right text-xs tabular-nums ${over ? 'text-red-700 font-semibold' : 'text-gray-500'}`}>
                {value.length}/{SLOT_CHAR_LIMIT}
              </span>
            </div>
          );
        })}

        <div className="pt-2">
          <p className="text-xs font-semibold text-gray-600 mb-1">
            {full ? 'All slots are full' : 'Add from saved keywords'}
          </p>
          {candidates.length === 0 ? (
            <p className="text-xs text-gray-500">
              {saved.length === 0 ? 'Save keywords from a search to add them here.' : 'All saved keywords are in use.'}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {candidates.map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={full}
                  onClick={() => onChange(addToSlots(slots, k))}
                  className="px-2 py-1 rounded-full border border-kdp-border-strong text-xs hover:bg-gray-50 disabled:opacity-40"
                >
                  + {k}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <footer className="px-4 py-3 border-t flex justify-between text-sm">
        <button
          type="button"
          className="text-red-600"
          onClick={() => onChange(slots.map(() => ''))}
        >
          Clear slots
        </button>
        <button
          type="button"
          className="text-kdp-accent disabled:text-gray-400"
          disabled={used.size === 0}
          onClick={async () => {
            await onCopy(slots.map((s) => s.trim()).filter(Boolean).join('\n'));
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? 'Copied ✓' : 'Copy all'}
        </button>
      </footer>
    </div>
  );
}
