import { isAnalysed } from './score-utils';
import { previousScore } from './score-history';
import type { SavedKeyword } from './types';

export function exportKeywordsToCsv(keywords: SavedKeyword[]): string {
  const headers = [
    'keyword',
    'marketplace',
    'bookType',
    'score',
    'previousScore',
    'label',
    'headlineSummary',
    'flags',
    'searchUrl',
    'dateSaved',
    'lastAnalysedDate',
    'notes',
  ];
  const rows = keywords.map((k) =>
    [
      escapeCsv(k.keyword),
      k.marketplace,
      k.bookType,
      isAnalysed(k) ? String(k.opportunityScore) : '',
      previousScore(k)?.toString() ?? '',
      isAnalysed(k) ? escapeCsv(k.scoreLabel) : 'Not analysed',
      escapeCsv(k.headlineSummary),
      escapeCsv(k.flags.map((f) => f.label).join('; ')),
      escapeCsv(k.searchUrl),
      k.savedDate,
      k.lastAnalysedDate,
      escapeCsv(k.notes),
    ].join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}

function escapeCsv(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function downloadCsv(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportFilename(): string {
  const d = new Date();
  const iso = d.toISOString().slice(0, 10);
  return `kdp-keywords-${iso}.csv`;
}
