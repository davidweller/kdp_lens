import { bsrToMonthlySales } from './revenue-estimator';
import type { BookResult, Marketplace } from './types';

export type BsrTier = 'Bestseller' | 'Strong' | 'Steady' | 'Slow' | 'Rare';

/** A plain-language band for a sales rank. Fixed cut-offs, so approximate. */
export function bsrTier(bsr: number): BsrTier {
  if (bsr < 1_000) return 'Bestseller';
  if (bsr < 10_000) return 'Strong';
  if (bsr < 50_000) return 'Steady';
  if (bsr < 200_000) return 'Slow';
  return 'Rare';
}

/** Estimated daily sales for a rank, e.g. "≈7/day" or "<1/day". */
export function salesPerDayLabel(bsr: number, marketplace: Marketplace): string {
  const perDay = bsrToMonthlySales(bsr, marketplace) / 30;
  if (perDay < 1) return '<1/day';
  // The estimator's top band covers ranks 1-1,000, so it is a floor, not an estimate.
  return bsr <= 1000 ? `${Math.round(perDay)}+/day` : `≈${Math.round(perDay)}/day`;
}

/** "≈7/day · Steady" */
export function describeBsr(bsr: number, marketplace: Marketplace): string {
  return `${salesPerDayLabel(bsr, marketplace)} · ${bsrTier(bsr)}`;
}

/**
 * What it takes to sell like the top 3: the third-best sales rank among the
 * first `sampleSize` books with a rank, and the daily sales that implies.
 * Null until at least three ranks are known.
 */
export function topThreeTarget(
  books: BookResult[],
  marketplace: Marketplace,
  sampleSize = 5,
): { bsr: number; perDay: string } | null {
  const ranks = books
    .map((b) => b.bsr)
    .filter((bsr): bsr is number => bsr !== null)
    .slice(0, sampleSize)
    .sort((a, b) => a - b);
  if (ranks.length < 3) return null;
  const bsr = ranks[2];
  return { bsr, perDay: salesPerDayLabel(bsr, marketplace) };
}
