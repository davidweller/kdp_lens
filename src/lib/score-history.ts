import { isAnalysed } from './score-utils';
import type { SavedKeyword, ScorePoint } from './types';

export const HISTORY_LIMIT = 20;

/** A keyword's dated scores, oldest first. Older records start from their current score. */
export function historyOf(k: SavedKeyword): ScorePoint[] {
  if (k.history?.length) return k.history;
  return isAnalysed(k) ? [{ date: k.lastAnalysedDate, score: k.opportunityScore }] : [];
}

/** Adds a score, skipping exact repeats, keeping the most recent HISTORY_LIMIT. */
export function appendScore(history: ScorePoint[], point: ScorePoint): ScorePoint[] {
  const last = history[history.length - 1];
  if (last && last.date === point.date && last.score === point.score) return history;
  return [...history, point].slice(-HISTORY_LIMIT);
}

/** The change from the previous analysis to the latest, or null with fewer than two. */
export function scoreChange(k: SavedKeyword): number | null {
  const history = historyOf(k);
  if (history.length < 2) return null;
  return history[history.length - 1].score - history[history.length - 2].score;
}

export function previousScore(k: SavedKeyword): number | null {
  const history = historyOf(k);
  return history.length >= 2 ? history[history.length - 2].score : null;
}
