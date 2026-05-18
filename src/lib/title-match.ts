const ARTICLES = new Set(['a', 'an', 'the']);

export function normalizeKeyword(keyword: string): string {
  return keyword.toLowerCase().trim().replace(/\s+/g, ' ');
}

export function titleContainsKeyword(title: string, keyword: string): boolean {
  const k = normalizeKeyword(keyword);
  if (!k) return false;
  const titleLower = title.toLowerCase();
  if (titleLower.includes(k)) return true;
  const words = k.split(' ').filter((w) => !ARTICLES.has(w));
  if (words.length === 0) return false;
  return words.every((w) => titleLower.includes(w));
}
