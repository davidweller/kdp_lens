import { generateFlags, buildHeadlineSummary } from './flags';
import { getThresholdSet } from './modes';
import { calculateOpportunityScore, getScoreComponents } from './scoring';
import { getScoreLabel, median, mean } from './score-utils';
import type {
  BookResult,
  BookType,
  KeywordAnalysis,
  Marketplace,
  UserSettings,
} from './types';

export interface BuildAnalysisInput {
  keyword: string;
  marketplace: Marketplace;
  bookType: BookType;
  searchUrl: string;
  bookResults: BookResult[];
  resultCount: number;
  titleMatchCount: number;
  titleMatchSampleSize: number;
  settings?: UserSettings | null;
  bsrSampleSize?: number;
}

export function buildKeywordAnalysis(
  input: BuildAnalysisInput,
): KeywordAnalysis {
  const bsrSize = input.bsrSampleSize ?? 5;
  // The top N positions, not the first N books that happen to have a rank:
  // otherwise later books slide in as their ranks arrive and the median drifts.
  const bsrSample = input.bookResults
    .slice(0, bsrSize)
    .filter((b) => b.bsr !== null);
  const top10 = input.bookResults.slice(0, 10);

  const bsrValues = bsrSample
    .map((b) => b.bsr)
    .filter((b): b is number => b !== null);
  const revenues = top10
    .map((b) => b.estimatedMonthlyRevenue)
    .filter((r): r is number => r !== null);
  const prices = top10
    .map((b) => b.price)
    .filter((p): p is number => p !== null);

  const scoringInput = {
    bookResults: input.bookResults,
    bookType: input.bookType,
    marketplace: input.marketplace,
    settings: input.settings,
    bsrSample: bsrSample.length > 0 ? bsrSample : input.bookResults.slice(0, bsrSize),
  };
  const score = calculateOpportunityScore(scoringInput);

  const flags = generateFlags({
    bookResults: input.bookResults,
    bsrSample: bsrSample.length > 0 ? bsrSample : input.bookResults.slice(0, bsrSize),
    bookType: input.bookType,
    marketplace: input.marketplace,
    settings: input.settings,
  });

  const { summary, tone } = buildHeadlineSummary(flags);

  return {
    keyword: input.keyword,
    marketplace: input.marketplace,
    bookType: input.bookType,
    searchUrl: input.searchUrl,
    analysisDate: new Date().toISOString(),
    resultCount: input.resultCount,
    titleMatchCount: input.titleMatchCount,
    titleMatchSampleSize: input.titleMatchSampleSize,
    medianBsr: median(bsrValues),
    avgMonthlyRevenue: mean(revenues),
    avgPrice: mean(prices),
    opportunityScore: score,
    scoreLabel: getScoreLabel(score),
    headlineSummary: summary,
    headlineTone: tone,
    flags,
    bookResults: input.bookResults,
    thresholdsUsed: getThresholdSet(input.bookType, input.settings),
    scoreBreakdown: getScoreComponents(scoringInput),
  };
}
