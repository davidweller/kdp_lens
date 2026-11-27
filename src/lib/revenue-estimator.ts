import type { Marketplace } from './types';

/**
 * [rank, monthly sales] at the PRD's band edges (UK). Between two points the
 * estimate follows a straight line on log-log axes, so neighbouring ranks get
 * neighbouring figures instead of jumping at each band edge.
 */
const SALES_CURVE: Array<[number, number]> = [
  [1_000, 3000],
  [5_000, 1500],
  [10_000, 800],
  [30_000, 400],
  [50_000, 200],
  [100_000, 100],
  [250_000, 40],
  [500_000, 15],
  [750_000, 5],
];

/** Approximate monthly sales from BSR (per-marketplace calibrated). */
export function bsrToMonthlySales(bsr: number, marketplace: Marketplace): number {
  if (bsr <= 0) return 0;
  const scale = marketplace === 'us' ? 1.15 : 1;
  return Math.round(ukMonthlySales(bsr) * scale);
}

function ukMonthlySales(bsr: number): number {
  const first = SALES_CURVE[0];
  const last = SALES_CURVE[SALES_CURVE.length - 1];
  // Ranks above 1,000 are a floor: the curve isn't calibrated for bestsellers.
  if (bsr <= first[0]) return first[1];
  if (bsr >= last[0]) return last[1];
  for (let i = 1; i < SALES_CURVE.length; i++) {
    const [r1, s1] = SALES_CURVE[i];
    if (bsr > r1) continue;
    const [r0, s0] = SALES_CURVE[i - 1];
    const t = Math.log(bsr / r0) / Math.log(r1 / r0);
    return Math.exp(Math.log(s0) + t * Math.log(s1 / s0));
  }
  return last[1];
}

export function estimateMonthlyRevenue(
  bsr: number | null,
  price: number | null,
  marketplace: Marketplace,
  royaltyAssumption: number,
): { sales: number | null; revenue: number | null } {
  if (bsr === null || price === null || price <= 0) {
    return { sales: null, revenue: null };
  }
  const sales = bsrToMonthlySales(bsr, marketplace);
  const revenue = sales * price * royaltyAssumption;
  return { sales, revenue };
}
