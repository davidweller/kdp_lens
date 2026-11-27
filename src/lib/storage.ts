import {
  getDefaultExtensionState,
  getDefaultUserSettings,
  mergeScoringWeightSettings,
  mergeThresholdSettings,
} from './modes';
import { normalizeKeyword } from './suggestions';
import { isAnalysed } from './score-utils';
import { appendScore, historyOf } from './score-history';
import type {
  ScorePoint,
  AutocompletePanelPosition,
  BsrCacheEntry,
  ExtensionState,
  FieldVisibilityKey,
  SavedKeyword,
  UserSettings,
} from './types';
import { DEFAULT_FIELD_VISIBILITY } from './types';

const KEYS = {
  extensionState: 'extensionState',
  userSettings: 'userSettings',
  savedKeywords: 'savedKeywords',
  bsrCache: 'bsrCache',
  autocompletePosition: 'autocompletePosition',
  keywordSlots: 'keywordSlots',
} as const;

/** KDP's listing form has seven keyword boxes. */
export const KEYWORD_SLOT_COUNT = 7;

export async function getKeywordSlots(): Promise<string[]> {
  const result = await chrome.storage.local.get(KEYS.keywordSlots);
  const stored = (result[KEYS.keywordSlots] as string[] | undefined) ?? [];
  return Array.from({ length: KEYWORD_SLOT_COUNT }, (_, i) => stored[i] ?? '');
}

export async function setKeywordSlots(slots: string[]): Promise<void> {
  await chrome.storage.local.set({
    [KEYS.keywordSlots]: slots.slice(0, KEYWORD_SLOT_COUNT),
  });
}

export async function getExtensionState(): Promise<ExtensionState> {
  const result = await chrome.storage.local.get(KEYS.extensionState);
  const settings = await getUserSettings();
  const defaults = getDefaultExtensionState(settings);
  const stored = result[KEYS.extensionState] as Partial<ExtensionState> | undefined;
  if (!stored) return defaults;
  return {
    ...defaults,
    ...stored,
    fieldVisibility: {
      ...DEFAULT_FIELD_VISIBILITY,
      ...stored.fieldVisibility,
    },
  };
}

export async function setExtensionState(
  partial: Partial<ExtensionState>,
): Promise<ExtensionState> {
  const current = await getExtensionState();
  const next = { ...current, ...partial };
  if (partial.fieldVisibility) {
    next.fieldVisibility = { ...current.fieldVisibility, ...partial.fieldVisibility };
  }
  await chrome.storage.local.set({ [KEYS.extensionState]: next });
  return next;
}

export async function getUserSettings(): Promise<UserSettings> {
  const result = await chrome.storage.local.get(KEYS.userSettings);
  const defaults = getDefaultUserSettings();
  const stored = result[KEYS.userSettings] as Partial<UserSettings> | undefined;
  if (!stored) return defaults;
  return {
    ...defaults,
    ...stored,
    thresholds: mergeThresholdSettings(stored.thresholds),
    scoringWeights: mergeScoringWeightSettings(stored.scoringWeights),
    fieldVisibility: { ...defaults.fieldVisibility, ...stored.fieldVisibility },
  };
}

export async function setUserSettings(
  partial: Partial<UserSettings>,
): Promise<UserSettings> {
  const current = await getUserSettings();
  const next: UserSettings = {
    ...current,
    ...partial,
    thresholds: partial.thresholds
      ? mergeThresholdSettings({ ...current.thresholds, ...partial.thresholds })
      : current.thresholds,
    scoringWeights: partial.scoringWeights
      ? mergeScoringWeightSettings({
          ...current.scoringWeights,
          ...partial.scoringWeights,
        })
      : current.scoringWeights,
    fieldVisibility: partial.fieldVisibility
      ? { ...current.fieldVisibility, ...partial.fieldVisibility }
      : current.fieldVisibility,
  };
  await chrome.storage.local.set({ [KEYS.userSettings]: next });
  return next;
}

export async function getSavedKeywords(): Promise<SavedKeyword[]> {
  const result = await chrome.storage.local.get(KEYS.savedKeywords);
  return (result[KEYS.savedKeywords] as SavedKeyword[] | undefined) ?? [];
}

export async function saveKeyword(record: SavedKeyword): Promise<void> {
  const normalizedRecord = {
    ...record,
    keyword: normalizeKeyword(record.keyword),
  };
  const list = await getSavedKeywords();
  const idxById = list.findIndex((k) => k.id === normalizedRecord.id);
  const idx =
    idxById >= 0
      ? idxById
      : list.findIndex((k) => savedKeywordKey(k) === savedKeywordKey(normalizedRecord));
  if (idx >= 0) list[idx] = mergeSavedKeyword(list[idx], normalizedRecord);
  else list.push({ ...normalizedRecord, history: historyOf(normalizedRecord) });
  await chrome.storage.local.set({ [KEYS.savedKeywords]: list });
}

/**
 * Writes imported keywords. "replace" swaps the whole list; "merge" adds new
 * keywords and, for ones already saved, keeps whichever was analysed last.
 * Returns how many keywords were added and updated.
 */
export async function importSavedKeywords(
  incoming: SavedKeyword[],
  mode: 'merge' | 'replace',
): Promise<{ added: number; updated: number }> {
  if (mode === 'replace') {
    await chrome.storage.local.set({ [KEYS.savedKeywords]: incoming });
    return { added: incoming.length, updated: 0 };
  }
  const list = await getSavedKeywords();
  let added = 0;
  let updated = 0;
  for (const record of incoming) {
    const idx = list.findIndex((k) => savedKeywordKey(k) === savedKeywordKey(record));
    if (idx < 0) {
      list.push(record);
      added++;
    } else if (record.lastAnalysedDate > list[idx].lastAnalysedDate) {
      list[idx] = mergeSavedKeyword(list[idx], record);
      updated++;
    }
  }
  await chrome.storage.local.set({ [KEYS.savedKeywords]: list });
  return { added, updated };
}

function savedKeywordKey(record: SavedKeyword): string {
  return [
    normalizeKeyword(record.keyword).toLowerCase(),
    record.marketplace,
    record.bookType,
  ].join('|');
}

function mergeSavedKeyword(
  existing: SavedKeyword,
  incoming: SavedKeyword,
): SavedKeyword {
  const hasAnalysis = hasAnalysedScore(incoming);

  return {
    ...existing,
    ...incoming,
    id: existing.id,
    savedDate: existing.savedDate,
    opportunityScore: hasAnalysis
      ? incoming.opportunityScore
      : existing.opportunityScore,
    scoreLabel: hasAnalysis ? incoming.scoreLabel : existing.scoreLabel,
    headlineSummary: hasAnalysis
      ? incoming.headlineSummary
      : existing.headlineSummary,
    flags: hasAnalysis ? incoming.flags : existing.flags,
    notes: incoming.notes || existing.notes,
    tags: incoming.tags.length > 0 ? incoming.tags : existing.tags,
    lastAnalysedDate: hasAnalysis
      ? incoming.lastAnalysedDate
      : existing.lastAnalysedDate,
    coverUrl: incoming.coverUrl ?? existing.coverUrl ?? null,
    history: hasAnalysis
      ? appendScore(combinedHistory(existing, incoming), {
          date: incoming.lastAnalysedDate,
          score: incoming.opportunityScore,
        })
      : historyOf(existing),
  };
}

/** Both records' past scores (an import may carry its own), by date, without repeats. */
function combinedHistory(existing: SavedKeyword, incoming: SavedKeyword): ScorePoint[] {
  const seen = new Set<string>();
  return [...historyOf(existing), ...(incoming.history ?? [])]
    .filter((p) => {
      const key = `${p.date}|${p.score}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

function hasAnalysedScore(record: SavedKeyword): boolean {
  return isAnalysed(record);
}

/** Sets a saved keyword's notes, including clearing them. */
export async function setKeywordNotes(id: string, notes: string): Promise<void> {
  const list = await getSavedKeywords();
  const idx = list.findIndex((k) => k.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], notes };
  await chrome.storage.local.set({ [KEYS.savedKeywords]: list });
}

export async function deleteSavedKeyword(id: string): Promise<void> {
  const list = await getSavedKeywords();
  await chrome.storage.local.set({
    [KEYS.savedKeywords]: list.filter((k) => k.id !== id),
  });
}

export async function clearSavedKeywords(): Promise<void> {
  await chrome.storage.local.set({ [KEYS.savedKeywords]: [] });
}

export async function getBsrCache(): Promise<BsrCacheEntry[]> {
  const result = await chrome.storage.local.get(KEYS.bsrCache);
  return (result[KEYS.bsrCache] as BsrCacheEntry[] | undefined) ?? [];
}

export async function getCachedBsrEntry(
  asin: string,
  marketplace: import('./types').Marketplace,
): Promise<BsrCacheEntry | null> {
  const cache = await getBsrCache();
  const entry = cache.find(
    (e) => e.asin === asin && e.marketplace === marketplace,
  );
  if (!entry) return null;
  const age = Date.now() - new Date(entry.fetchedAt).getTime();
  if (age > 24 * 60 * 60 * 1000) return null;
  return entry;
}

export async function getCachedBsr(
  asin: string,
  marketplace: import('./types').Marketplace,
): Promise<number | null> {
  const entry = await getCachedBsrEntry(asin, marketplace);
  return entry?.bsr ?? null;
}

export async function setCachedBsr(entry: BsrCacheEntry): Promise<void> {
  const cache = await getBsrCache();
  const filtered = cache.filter(
    (e) => !(e.asin === entry.asin && e.marketplace === entry.marketplace),
  );
  filtered.push(entry);
  const trimmed = filtered.slice(-500);
  await chrome.storage.local.set({ [KEYS.bsrCache]: trimmed });
}

/** The position the suggestions panel was dragged to, or null to place it by the search box. */
export async function getAutocompletePosition(): Promise<AutocompletePanelPosition | null> {
  const result = await chrome.storage.local.get(KEYS.autocompletePosition);
  return (result[KEYS.autocompletePosition] as AutocompletePanelPosition | undefined) ?? null;
}

export async function clearAutocompletePosition(): Promise<void> {
  await chrome.storage.local.remove(KEYS.autocompletePosition);
}

export async function setAutocompletePosition(
  pos: AutocompletePanelPosition,
): Promise<void> {
  await chrome.storage.local.set({ [KEYS.autocompletePosition]: pos });
}

export function subscribeStorage(
  callback: (changes: Record<string, chrome.storage.StorageChange>) => void,
): () => void {
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (area === 'local') callback(changes);
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

export function isFieldVisible(
  state: ExtensionState,
  key: FieldVisibilityKey,
): boolean {
  return state.fieldVisibility[key] !== false;
}
