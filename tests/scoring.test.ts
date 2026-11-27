import { describe, it, expect } from 'vitest';
import { calculateOpportunityScore, getScoringBreakdown } from '@/lib/scoring';
import { makeBooks, makeSettings } from './helpers/book';

describe('calculateOpportunityScore', () => {
  it('returns a score between 0 and 100', () => {
    const books = makeBooks(10);
    const score = calculateOpportunityScore({
      bookResults: books,
      bookType: 'fiction',
      marketplace: 'uk',
      bsrSample: books.slice(0, 5),
    });
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('scores lower with weak demand', () => {
    const weak = makeBooks(5, () => ({
      bsr: 500_000,
      estimatedMonthlyRevenue: 10,
    }));
    const strong = makeBooks(5, () => ({
      bsr: 30_000,
      estimatedMonthlyRevenue: 900,
    }));
    const weakScore = calculateOpportunityScore({
      bookResults: weak,
      bookType: 'fiction',
      marketplace: 'uk',
      bsrSample: weak,
    });
    const strongScore = calculateOpportunityScore({
      bookResults: strong,
      bookType: 'fiction',
      marketplace: 'uk',
      bsrSample: strong,
    });
    expect(strongScore).toBeGreaterThan(weakScore);
  });

  it('reports each scoring component for a strong fixture', () => {
    const books = makeBooks(10, () => ({
      bsr: 30_000,
      reviewCount: 500,
      estimatedMonthlyRevenue: 900,
      publisherType: 'indie',
    }));

    expect(
      getScoringBreakdown({
        bookResults: books,
        bookType: 'fiction',
        marketplace: 'uk',
        bsrSample: books.slice(0, 5),
      }),
    ).toEqual({
      demandDepth: 30,
      topThreeRevenue: 25,
      reviewWall: 20,
      indieAccessibility: 10,
      recentActivity: 10,
      salesDistribution: 5,
    });
  });

  it('penalizes review walls and custom thresholds predictably', () => {
    const books = makeBooks(10, () => ({
      bsr: 30_000,
      reviewCount: 43_000,
      estimatedMonthlyRevenue: 900,
    }));
    const settings = makeSettings({
      thresholds: {
        ...makeSettings().thresholds,
        fiction: {
          ...makeSettings().thresholds.fiction,
          reviewCountMax: 2_000,
          medianReviewsHealthyCeiling: 500,
        },
      },
    });

    const breakdown = getScoringBreakdown({
      bookResults: books,
      bookType: 'fiction',
      marketplace: 'uk',
      settings,
      bsrSample: books.slice(0, 5),
    });

    expect(breakdown.reviewWall).toBe(3);
  });
});
