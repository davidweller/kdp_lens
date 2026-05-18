import type { Marketplace } from './types';

/** Approximate monthly sales from BSR (per-marketplace calibrated). */
export function bsrToMonthlySales(bsr: number, marketplace: Marketplace): number {
  if (bsr <= 0) return 0;
  const scale = marketplace === 'us' ? 1.15 : 1;
  if (bsr <= 1000) return Math.round(3000 * scale);
  if (bsr <= 5000) return Math.round(1500 * scale);
  if (bsr <= 10000) return Math.round(800 * scale);
  if (bsr <= 30000) return Math.round(400 * scale);
  if (bsr <= 50000) return Math.round(200 * scale);
  if (bsr <= 100000) return Math.round(100 * scale);
  if (bsr <= 250000) return Math.round(40 * scale);
  if (bsr <= 500000) return Math.round(15 * scale);
  return Math.round(5 * scale);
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
