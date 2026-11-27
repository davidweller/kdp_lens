import type { SavedKeyword, ScoreLabel } from './types';

export const UNANALYSED_SUMMARY = 'Saved without analysis';

/** False for keywords saved from suggestions that have never been scored. */
export function isAnalysed(
  record: Pick<SavedKeyword, 'headlineSummary' | 'opportunityScore' | 'flags'>,
): boolean {
  return (
    record.headlineSummary !== UNANALYSED_SUMMARY ||
    record.opportunityScore > 0 ||
    record.flags.length > 0
  );
}

export function getScoreLabel(score: number): ScoreLabel {
  if (score < 40) return 'Weak';
  if (score < 60) return 'Risky';
  if (score < 75) return 'Watchlist';
  if (score < 85) return 'Promising';
  return 'Strong';
}

/** The one score colour scale, shared by the popup and the in-page panel. */
export const SCORE_COLOURS: Record<ScoreLabel, string> = {
  Weak: '#dc2626',
  Risky: '#ea580c',
  Watchlist: '#a16207',
  Promising: '#65a30d',
  Strong: '#15803d',
};

export function getScoreColour(score: number): string {
  return SCORE_COLOURS[getScoreLabel(score)];
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
