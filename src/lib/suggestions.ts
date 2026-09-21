export interface SuggestionGroups {
  expansions: string[];
  beforeAndInserted: string[];
  other: string[];
}

export function normalizeKeyword(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function buildSuggestionPrefixes(keyword: string): string[] {
  const normalized = normalizeKeyword(keyword);
  if (!normalized) return [];

  const words = normalized.split(' ');
  const prefixes = new Set<string>([normalized]);

  for (let i = 1; i < words.length; i++) {
    const prefix = words.slice(0, i).join(' ');
    if (prefix.length >= 3) prefixes.add(prefix);
  }

  return Array.from(prefixes);
}

export function mergeSuggestions(keyword: string, suggestions: string[]): string[] {
  const normalizedKeyword = normalizeKeyword(keyword).toLowerCase();
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const raw of suggestions) {
    const suggestion = normalizeKeyword(raw);
    const key = suggestion.toLowerCase();
    if (!suggestion || key === normalizedKeyword || seen.has(key)) continue;
    seen.add(key);
    merged.push(suggestion);
  }

  return merged;
}

export function groupSuggestions(
  keyword: string,
  suggestions: string[],
): SuggestionGroups {
  const normalizedKeyword = normalizeKeyword(keyword).toLowerCase();
  const words = normalizedKeyword.split(' ').filter(Boolean);
  const groups: SuggestionGroups = {
    expansions: [],
    beforeAndInserted: [],
    other: [],
  };

  for (const suggestion of suggestions) {
    const normalized = normalizeKeyword(suggestion).toLowerCase();
    if (normalized.startsWith(`${normalizedKeyword} `)) {
      groups.expansions.push(suggestion);
    } else if (
      normalized.includes(normalizedKeyword) ||
      containsOrderedKeywordWords(normalized, words)
    ) {
      groups.beforeAndInserted.push(suggestion);
    } else {
      groups.other.push(suggestion);
    }
  }

  return groups;
}

function containsOrderedKeywordWords(candidate: string, words: string[]): boolean {
  if (words.length < 2) return false;

  let cursor = 0;
  for (const word of candidate.split(' ')) {
    if (word === words[cursor]) cursor++;
    if (cursor === words.length) return true;
  }

  return false;
}
