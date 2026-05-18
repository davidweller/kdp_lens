import type { ScoreLabel } from './types';

export function getScoreLabel(score: number): ScoreLabel {
  if (score < 40) return 'Weak';
  if (score < 60) return 'Risky';
  if (score < 75) return 'Watchlist';
  if (score < 85) return 'Promising';
  return 'Strong';
}

export function getScoreColorClass(score: number): string {
  if (score < 40) return 'text-kdp-red';
  if (score < 60) return 'text-kdp-orange';
  if (score < 75) return 'text-kdp-yellow';
  if (score < 85) return 'text-kdp-green';
  return 'text-kdp-green-bright';
}

export function getScoreBgClass(score: number): string {
  if (score < 40) return 'bg-red-500';
  if (score < 60) return 'bg-orange-500';
  if (score < 75) return 'bg-yellow-500';
  if (score < 85) return 'bg-green-500';
  return 'bg-green-400';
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
