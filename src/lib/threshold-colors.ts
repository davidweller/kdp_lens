import type { BookResult, BookType, ThresholdSet, UserSettings } from './types';
import { getThresholdSet } from './modes';

export type ThresholdColor = 'green' | 'amber' | 'red' | 'grey';

export function bsrColor(
  bsr: number | null,
  thresholds: ThresholdSet,
): ThresholdColor {
  if (bsr === null) return 'grey';
  if (bsr < thresholds.targetBsr) return 'green';
  if (bsr < thresholds.targetBsr * 2) return 'amber';
  return 'red';
}

export function reviewColor(
  count: number | null,
  thresholds: ThresholdSet,
): ThresholdColor {
  if (count === null) return 'grey';
  if (count >= thresholds.reviewCountMin && count <= thresholds.reviewCountMax)
    return 'green';
  if (count < thresholds.reviewCountMin) return 'amber';
  return 'red';
}

export function revenueColor(
  revenue: number | null,
  threshold: number,
): ThresholdColor {
  if (revenue === null) return 'grey';
  if (revenue >= threshold) return 'green';
  if (revenue >= threshold * 0.5) return 'amber';
  return 'red';
}

export function indieColor(type: BookResult['publisherType']): ThresholdColor {
  if (type === 'indie') return 'green';
  if (type === 'traditional') return 'amber';
  return 'grey';
}

export function getThresholdsForBookType(
  bookType: BookType,
  settings?: UserSettings | null,
): ThresholdSet {
  return getThresholdSet(bookType, settings);
}

export const DOT_CLASS: Record<ThresholdColor, string> = {
  green: 'kdp-dot-green',
  amber: 'kdp-dot-amber',
  red: 'kdp-dot-red',
  grey: 'kdp-dot-grey',
};
