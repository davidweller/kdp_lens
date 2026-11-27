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

const n = (value: number): string => value.toLocaleString('en-GB');

/** Why a sales rank got its colour, in words. */
export function bsrReason(bsr: number, thresholds: ThresholdSet): string {
  const target = `#${n(thresholds.targetBsr)}`;
  const colour = bsrColor(bsr, thresholds);
  if (colour === 'green') return `better than your ${target} target`;
  if (colour === 'amber') return `within 2× your ${target} target`;
  return `more than 2× your ${target} target`;
}

/** Why a review count got its colour, in words. */
export function reviewReason(count: number, thresholds: ThresholdSet): string {
  const colour = reviewColor(count, thresholds);
  if (colour === 'green')
    return `within your ${n(thresholds.reviewCountMin)}-${n(thresholds.reviewCountMax)} range`;
  if (colour === 'amber')
    return `under ${n(thresholds.reviewCountMin)}, so demand may be unproven`;
  return `over ${n(thresholds.reviewCountMax)}, a high review wall`;
}

/** Why an estimated revenue got its colour, in words. `target` is already formatted. */
export function revenueReason(revenue: number, threshold: number, target: string): string {
  const colour = revenueColor(revenue, threshold);
  if (colour === 'green') return `at or above your ${target}/mo target`;
  if (colour === 'amber') return `at least half your ${target}/mo target`;
  return `under half your ${target}/mo target`;
}

export function publisherReason(type: BookResult['publisherType']): string {
  return type === 'indie'
    ? 'independently published, so self-publishers can rank here'
    : 'traditionally published';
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
