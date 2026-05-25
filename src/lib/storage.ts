import {
  getDefaultExtensionState,
  getDefaultUserSettings,
  mergeScoringWeightSettings,
  mergeThresholdSettings,
} from './modes';
import type {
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
} as const;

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
  const list = await getSavedKeywords();
  const idx = list.findIndex((k) => k.id === record.id);
  if (idx >= 0) list[idx] = record;
  else list.push(record);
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

export async function getAutocompletePosition(): Promise<AutocompletePanelPosition> {
  const result = await chrome.storage.local.get(KEYS.autocompletePosition);
  return (
    (result[KEYS.autocompletePosition] as AutocompletePanelPosition) ?? {
      top: 80,
      left: 400,
    }
  );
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
