import { describe, expect, it } from 'vitest';
import { bsrToMonthlySales, estimateMonthlyRevenue } from '@/lib/revenue-estimator';

describe('revenue estimator', () => {
  it('maps BSR bands to marketplace-adjusted monthly sales', () => {
    expect(bsrToMonthlySales(800, 'uk')).toBe(3_000);
    expect(bsrToMonthlySales(50_000, 'uk')).toBe(200);
    expect(bsrToMonthlySales(50_000, 'us')).toBe(230);
    expect(bsrToMonthlySales(750_000, 'uk')).toBe(5);
  });

  it('returns null revenue when required source data is unavailable', () => {
    expect(estimateMonthlyRevenue(null, 9.99, 'uk', 0.7)).toEqual({
      sales: null,
      revenue: null,
    });
    expect(estimateMonthlyRevenue(50_000, null, 'uk', 0.7)).toEqual({
      sales: null,
      revenue: null,
    });
    expect(estimateMonthlyRevenue(50_000, 0, 'uk', 0.7)).toEqual({
      sales: null,
      revenue: null,
    });
  });

  it('calculates revenue from BSR, price, marketplace, and royalty', () => {
    expect(estimateMonthlyRevenue(50_000, 9.99, 'uk', 0.7)).toEqual({
      sales: 200,
      revenue: 1_398.6,
    });
  });
});
