import { getScoreLabel, UNANALYSED_SUMMARY } from './score-utils';
import { normalizeKeyword } from './suggestions';
import type { BookType, Marketplace, SavedKeyword } from './types';

const MARKETPLACES: Marketplace[] = ['uk', 'us'];
const BOOK_TYPES: BookType[] = ['fiction', 'non-fiction', 'low-content'];

export type KeywordImportResult =
  | { ok: true; keywords: SavedKeyword[]; skipped: number }
  | { ok: false; error: string };

/**
 * Reads a saved-keywords JSON export. Entries without a keyword, marketplace,
 * book type and search URL are skipped; other missing fields get defaults.
 */
export function parseKeywordImport(text: string): KeywordImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file isn't valid JSON." };
  }
  if (!Array.isArray(data)) {
    return { ok: false, error: 'Expected a list of saved keywords, as made by Export JSON.' };
  }

  const keywords: SavedKeyword[] = [];
  let skipped = 0;
  for (const item of data) {
    const record = toSavedKeyword(item);
    if (record) keywords.push(record);
    else skipped++;
  }
  if (keywords.length === 0) {
    return { ok: false, error: 'No saved keywords found in this file.' };
  }
  return { ok: true, keywords, skipped };
}

function toSavedKeyword(item: unknown): SavedKeyword | null {
  if (!item || typeof item !== 'object') return null;
  const r = item as Record<string, unknown>;
  if (typeof r.keyword !== 'string' || !r.keyword.trim()) return null;
  if (!MARKETPLACES.includes(r.marketplace as Marketplace)) return null;
  if (!BOOK_TYPES.includes(r.bookType as BookType)) return null;
  if (typeof r.searchUrl !== 'string') return null;

  const now = new Date().toISOString();
  const score =
    typeof r.opportunityScore === 'number' && r.opportunityScore >= 0 && r.opportunityScore <= 100
      ? Math.round(r.opportunityScore)
      : 0;
  const savedDate = typeof r.savedDate === 'string' ? r.savedDate : now;
  return {
    id: typeof r.id === 'string' && r.id ? r.id : crypto.randomUUID(),
    keyword: normalizeKeyword(r.keyword),
    marketplace: r.marketplace as Marketplace,
    bookType: r.bookType as BookType,
    searchUrl: r.searchUrl,
    savedDate,
    opportunityScore: score,
    scoreLabel: getScoreLabel(score),
    headlineSummary:
      typeof r.headlineSummary === 'string' ? r.headlineSummary : UNANALYSED_SUMMARY,
    flags: Array.isArray(r.flags) ? (r.flags as SavedKeyword['flags']) : [],
    notes: typeof r.notes === 'string' ? r.notes : '',
    tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string') : [],
    lastAnalysedDate: typeof r.lastAnalysedDate === 'string' ? r.lastAnalysedDate : savedDate,
  };
}
