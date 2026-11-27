import { formatCurrency } from '@/lib/marketplaces';
import { el, classNames } from '@/lib/dom-utils';
import { getScoreColour } from '@/lib/score-utils';
import { iconElement } from '@/lib/icons';
import { topThreeTarget } from '@/lib/bsr-tier';
import { BOOK_TYPE_LABELS } from '@/lib/modes';
import type { BookType, ExtensionState, KeywordAnalysis } from '@/lib/types';

const PANEL_ID = 'kdp-keyword-analysis-panel';
const STAT_COUNT = 6;

export function removeAnalysisPanel(): void {
  document.getElementById(PANEL_ID)?.remove();
}

export interface AnalysisPanelOptions {
  loading: boolean;
  onSave?: () => void;
  focusTheme?: boolean;
  /** Sales-rank fetches finished so far, out of the sample being fetched. */
  progress?: { done: number; total: number };
  /** How many top results the sales-rank sample covers. */
  bsrSampleSize?: number;
  /** True when Amazon reports "over N results". */
  resultCountIsLowerBound?: boolean;
  /** The book type the score uses, shown as a switch in the header. */
  bookType?: BookType;
  onBookTypeChange?: (bookType: BookType) => void;
  /** Whether the results table is showing, and how to toggle it. */
  tableOpen?: boolean;
  onToggleTable?: () => void;
}

interface StatCell {
  label: string;
  sample?: string;
  value: string;
  /** Depends on sales ranks, so it is provisional until they have all loaded. */
  needsBsr?: boolean;
  score?: boolean;
}

/** The parts of the panel that change between renders. */
interface PanelParts {
  panel: HTMLDivElement;
  subtitle: HTMLParagraphElement;
  labels: HTMLDivElement[];
  values: HTMLDivElement[];
  headline: HTMLParagraphElement;
  target: HTMLParagraphElement;
  flags: HTMLDivElement;
  saveBtn: HTMLButtonElement;
  bookTypeButtons: Map<BookType, HTMLButtonElement>;
  tableBtn: HTMLButtonElement;
  onToggleTable?: () => void;
  whyBtn: HTMLButtonElement;
  breakdown: HTMLDivElement;
  breakdownOpen: boolean;
  lastAnalysis: KeywordAnalysis | null;
  flagsKey: string;
  onSave?: () => void;
  onBookTypeChange?: (bookType: BookType) => void;
}

let parts: PanelParts | null = null;

/**
 * Renders the Keyword Analysis panel. The panel is built once and later calls
 * update it in place, so values fill in without the panel flashing and an
 * open flag tooltip stays open.
 */
export function renderAnalysisPanel(
  analysis: KeywordAnalysis | null,
  state: ExtensionState,
  options: AnalysisPanelOptions,
): void {
  removeParseError();
  if (!state.fieldVisibility.keywordAnalysis) {
    removeAnalysisPanel();
    return;
  }

  const container = findResultsContainer();
  if (!container) return;

  if (!parts || !parts.panel.isConnected || document.getElementById(PANEL_ID) !== parts.panel) {
    removeAnalysisPanel();
    parts = buildPanel();
    container.prepend(parts.panel);
  }

  updatePanel(parts, analysis, options);
}

function buildPanel(): PanelParts {
  const panel = el('div', 'kdp-analysis-panel');
  panel.id = PANEL_ID;

  const header = el('div', 'kdp-analysis-header');
  const titleBlock = el('div');
  titleBlock.appendChild(el('h2', 'kdp-analysis-title', 'Keyword Analysis'));
  const subtitle = el('p', 'kdp-analysis-subtitle');
  titleBlock.appendChild(subtitle);
  header.appendChild(titleBlock);

  const bookTypeGroup = el('div', 'kdp-booktype');
  bookTypeGroup.setAttribute('role', 'group');
  bookTypeGroup.setAttribute('aria-label', 'Book type used for scoring');
  bookTypeGroup.title = 'Scoring thresholds follow the book type';
  const bookTypeButtons = new Map<BookType, HTMLButtonElement>();
  for (const bt of Object.keys(BOOK_TYPE_LABELS) as BookType[]) {
    const btn = el('button', 'kdp-booktype-btn', BOOK_TYPE_LABELS[bt]);
    btn.type = 'button';
    btn.dataset.bookType = bt;
    bookTypeGroup.appendChild(btn);
    bookTypeButtons.set(bt, btn);
  }
  header.appendChild(bookTypeGroup);

  const infoBtn = el('button', 'kdp-info-btn');
  infoBtn.type = 'button';
  infoBtn.appendChild(iconElement('info', 18));
  infoBtn.setAttribute('aria-label', 'How the score works');
  infoBtn.title =
    'Opportunity score combines demand depth, top-3 revenue, review wall, indie accessibility, recent activity, and sales distribution, using the thresholds for the selected book type.';
  header.appendChild(infoBtn);
  panel.appendChild(header);

  const statRow = el('div', 'kdp-stat-row');
  const labels: HTMLDivElement[] = [];
  const values: HTMLDivElement[] = [];
  for (let i = 0; i < STAT_COUNT; i++) {
    const cell = el('div', 'kdp-stat-cell');
    const label = el('div', 'kdp-stat-label');
    const value = el('div');
    cell.append(label, value);
    statRow.appendChild(cell);
    labels.push(label);
    values.push(value);
  }
  panel.appendChild(statRow);

  const whyRow = el('div', 'kdp-why');
  const whyBtn = el('button', 'kdp-why-btn');
  whyBtn.type = 'button';
  whyBtn.setAttribute('aria-expanded', 'false');
  whyBtn.setAttribute('aria-controls', 'kdp-score-breakdown');
  whyRow.appendChild(whyBtn);
  const breakdown = el('div', 'kdp-breakdown');
  breakdown.id = 'kdp-score-breakdown';
  breakdown.hidden = true;
  panel.append(whyRow, breakdown);

  const headline = el('p', 'kdp-headline');
  const target = el('p', 'kdp-target');
  target.title = 'An estimate from the third-best sales rank among the top results, not Amazon data.';
  const flags = el('div', 'kdp-flags');
  panel.append(headline, target, flags);

  const actions = el('div', 'kdp-actions');
  const legend = el('div', 'kdp-legend');
  legend.setAttribute('aria-label', 'Dot colours on each book');
  for (const [cls, text] of [
    ['kdp-dot-green', 'meets target'],
    ['kdp-dot-amber', 'borderline'],
    ['kdp-dot-red', 'falls short'],
    ['kdp-dot-grey', 'no data'],
  ]) {
    legend.appendChild(el('span', cls, text));
  }
  actions.appendChild(legend);
  const buttons = el('div', 'kdp-action-buttons');
  const tableBtn = el('button', 'kdp-table-toggle');
  tableBtn.type = 'button';
  tableBtn.setAttribute('aria-controls', 'kdp-results-table');
  buttons.appendChild(tableBtn);
  const saveBtn = el('button', 'kdp-save-btn');
  saveBtn.append(iconElement('bookmark', 14), 'Save keyword');
  saveBtn.type = 'button';
  buttons.appendChild(saveBtn);
  actions.appendChild(buttons);
  panel.appendChild(actions);

  const built: PanelParts = {
    panel,
    subtitle,
    labels,
    values,
    headline,
    target,
    flags,
    saveBtn,
    tableBtn,
    bookTypeButtons,
    whyBtn,
    breakdown,
    breakdownOpen: false,
    lastAnalysis: null,
    flagsKey: '',
  };
  tableBtn.addEventListener('click', () => built.onToggleTable?.());
  whyBtn.addEventListener('click', () => {
    built.breakdownOpen = !built.breakdownOpen;
    updateBreakdown(built, built.lastAnalysis);
  });
  // One listener each that always calls the latest handler passed in.
  saveBtn.addEventListener('click', () => built.onSave?.());
  bookTypeButtons.forEach((btn, bt) => {
    btn.addEventListener('click', () => {
      if (btn.getAttribute('aria-pressed') !== 'true') built.onBookTypeChange?.(bt);
    });
  });
  return built;
}

function updatePanel(
  p: PanelParts,
  analysis: KeywordAnalysis | null,
  options: AnalysisPanelOptions,
): void {
  const bsrSample = options.bsrSampleSize ?? 5;
  p.panel.classList.toggle('kdp-focus-theme', Boolean(options.focusTheme));
  setText(p.subtitle, subtitleText(options, bsrSample));

  p.onBookTypeChange = options.onBookTypeChange;
  const group = p.bookTypeButtons.values().next().value?.parentElement;
  if (group) group.hidden = !options.bookType || !options.onBookTypeChange;
  p.bookTypeButtons.forEach((btn, bt) => {
    const selected = bt === options.bookType;
    btn.setAttribute('aria-pressed', String(selected));
    btn.classList.toggle('selected', selected);
  });

  const cells = statCells(analysis, options, bsrSample);
  cells.forEach((stat, i) => {
    updateLabel(p.labels[i], stat);
    updateValue(p.values[i], stat, analysis, options);
  });

  // Lead with the score's band and use its colour, so the headline can't
  // read as good next to a Risky score (the flags keep their own colours).
  const headlineText = analysis ? headlineFor(analysis) : '';
  setText(p.headline, headlineText);
  p.headline.className = 'kdp-headline';
  p.headline.style.color = analysis ? getScoreColour(analysis.opportunityScore) : '';
  p.headline.hidden = headlineText === '';

  const goal =
    analysis && !options.loading
      ? topThreeTarget(analysis.bookResults, analysis.marketplace, bsrSample)
      : null;
  setText(
    p.target,
    goal
      ? `To match the top 3: ${goal.perDay === '<1/day' ? 'under 1 sale/day' : goal.perDay.replace('/day', ' sales/day')} (BSR #${goal.bsr.toLocaleString('en-GB')} or better)`
      : '',
  );
  p.target.hidden = goal === null;

  p.lastAnalysis = analysis;
  updateBreakdown(p, analysis);
  updateFlags(p, analysis);

  p.onToggleTable = options.onToggleTable;
  p.tableBtn.hidden = !options.onToggleTable || !analysis;
  p.tableBtn.setAttribute('aria-expanded', String(Boolean(options.tableOpen)));
  setText(p.tableBtn, options.tableOpen ? 'Hide table' : 'Table of all books');

  p.onSave = options.onSave;
  p.saveBtn.disabled = !analysis || options.loading;
  if (p.saveBtn.disabled) p.saveBtn.title = 'Available once all sales ranks have loaded';
  else p.saveBtn.removeAttribute('title');
}

function statCells(
  analysis: KeywordAnalysis | null,
  options: AnalysisPanelOptions,
  bsrSample: number,
): StatCell[] {
  return [
    {
      label: 'Results',
      value: analysis?.resultCount
        ? `${analysis.resultCount.toLocaleString('en-GB')}${options.resultCountIsLowerBound ? '+' : ''}`
        : '—',
    },
    {
      label: 'Title Match',
      sample: 'page 1',
      value: analysis ? `${analysis.titleMatchCount} / ${analysis.titleMatchSampleSize}` : '—',
    },
    {
      label: 'Median BSR',
      sample: `top ${bsrSample}`,
      needsBsr: true,
      value:
        analysis?.medianBsr != null
          ? `#${Math.round(analysis.medianBsr).toLocaleString('en-GB')}`
          : '—',
    },
    {
      label: 'Avg Revenue / Mo',
      sample: 'top 10',
      needsBsr: true,
      value: analysis ? formatCurrency(analysis.avgMonthlyRevenue, analysis.marketplace) : '—',
    },
    {
      label: 'Avg Price',
      sample: 'top 10',
      value: analysis ? formatCurrency(analysis.avgPrice, analysis.marketplace) : '—',
    },
    {
      label: 'Opportunity',
      needsBsr: true,
      score: true,
      value: analysis ? String(analysis.opportunityScore) : '—',
    },
  ];
}

function updateLabel(label: HTMLDivElement, stat: StatCell): void {
  const key = `${stat.label}|${stat.sample ?? ''}`;
  if (label.dataset.key === key) return;
  label.dataset.key = key;
  label.replaceChildren(stat.label);
  if (stat.sample) label.appendChild(el('span', 'kdp-stat-sample', ` (${stat.sample})`));
}

function updateValue(
  value: HTMLDivElement,
  stat: StatCell,
  analysis: KeywordAnalysis | null,
  options: AnalysisPanelOptions,
): void {
  if (options.loading && !analysis) {
    if (!value.querySelector('.kdp-skeleton')) {
      value.className = '';
      value.removeAttribute('style');
      value.removeAttribute('title');
      delete value.dataset.rendered;
      value.replaceChildren(el('div', 'kdp-skeleton'));
    }
    return;
  }

  const provisional = Boolean(options.loading && stat.needsBsr && stat.value !== '—');
  const text = provisional ? `~${stat.value}` : stat.value;
  const scored = Boolean(stat.score && analysis);
  value.className = classNames(
    'kdp-stat-value',
    provisional && 'kdp-stat-partial',
    scored && analysis && scoreClass(analysis.opportunityScore),
  );
  if (provisional) value.title = 'Provisional: still fetching sales ranks';
  else value.removeAttribute('title');
  value.style.color = scored && analysis ? getScoreColour(analysis.opportunityScore) : '';

  const renderedKey = `${text}|${scored}`;
  if (value.dataset.rendered === renderedKey) return;
  value.dataset.rendered = renderedKey;
  value.replaceChildren(text);
  if (scored) {
    const sub = el('span', '', '/100');
    sub.style.fontSize = '11px';
    sub.style.fontWeight = '400';
    value.appendChild(sub);
  }
}

function updateFlags(p: PanelParts, analysis: KeywordAnalysis | null): void {
  const flags = analysis?.flags ?? [];
  const key = flags.map((f) => `${f.id}|${f.tone}|${f.label}|${f.tooltip}`).join('\n');
  p.flags.hidden = flags.length === 0;
  // Leave the chips alone when nothing changed, so a hovered tooltip stays open.
  if (key === p.flagsKey) return;
  p.flagsKey = key;
  p.flags.replaceChildren(
    ...flags.map((flag) => {
      // A button so the explanation is reachable by keyboard: it shows on focus as well as hover.
      const chip = el(
        'button',
        classNames('kdp-flag', flag.tone === 'positive' ? 'positive' : flag.tone === 'warning' ? 'warning' : 'negative'),
        flag.label,
      );
      chip.type = 'button';
      const tipId = `kdp-flag-tip-${flag.id}`;
      chip.setAttribute('aria-describedby', tipId);
      const tip = el('span', 'kdp-tooltip', flag.tooltip);
      tip.id = tipId;
      tip.setAttribute('role', 'tooltip');
      chip.appendChild(tip);
      return chip;
    }),
  );
}

function updateBreakdown(p: PanelParts, analysis: KeywordAnalysis | null): void {
  const parts = analysis?.scoreBreakdown ?? [];
  p.whyBtn.parentElement!.hidden = parts.length === 0;
  p.breakdown.hidden = !p.breakdownOpen || parts.length === 0;
  p.whyBtn.setAttribute('aria-expanded', String(p.breakdownOpen));
  setText(
    p.whyBtn,
    p.breakdownOpen ? 'Hide score breakdown' : `Why ${analysis?.opportunityScore ?? ''}?`,
  );
  if (p.breakdown.hidden) return;

  p.breakdown.replaceChildren(
    ...parts.map((part) => {
      const row = el('div', 'kdp-breakdown-row');
      row.title = part.hint;
      row.appendChild(el('span', 'kdp-breakdown-label', part.label));
      const bar = el('span', 'kdp-breakdown-bar');
      const fill = el('span', 'kdp-breakdown-fill');
      fill.style.width = `${part.max > 0 ? Math.round((part.points / part.max) * 100) : 0}%`;
      bar.appendChild(fill);
      row.appendChild(bar);
      row.appendChild(el('span', 'kdp-breakdown-points', `${part.points} / ${part.max}`));
      return row;
    }),
  );
}

/** "Risky: strong demand · low competition" */
export function headlineFor(analysis: Pick<KeywordAnalysis, 'scoreLabel' | 'headlineSummary'>): string {
  const summary = analysis.headlineSummary.trim();
  if (!summary) return analysis.scoreLabel;
  return `${analysis.scoreLabel}: ${summary.charAt(0).toLowerCase()}${summary.slice(1)}`;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

function subtitleText(options: AnalysisPanelOptions, bsrSample: number): string {
  if (options.loading) {
    const p = options.progress;
    return p && p.total > 0
      ? `Fetching sales ranks ${p.done} of ${p.total}…`
      : 'Fetching sales ranks…';
  }
  return `Complete · sales ranks from the top ${bsrSample}`;
}

export function showParseError(onRetry?: () => void): void {
  removeAnalysisPanel();
  removeParseError();
  const container = findResultsContainer();
  if (!container) return;
  const banner = el('div', 'kdp-error-banner');
  banner.appendChild(
    el('span', '', "Couldn't read this search. Amazon may still be loading results."),
  );
  if (onRetry) {
    const retry = el('button', 'kdp-retry-btn', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', onRetry);
    banner.appendChild(retry);
  }
  container.prepend(banner);
}

/** One line in place of the panel when the search isn't limited to books. */
export function showNotBookSearch(keyword: string, booksUrl: string): void {
  removeAnalysisPanel();
  removeParseError();
  const container = findResultsContainer();
  if (!container) return;
  const notice = el('div', 'kdp-notice');
  notice.appendChild(el('span', '', 'Keyword Analysis works on book searches. '));
  const link = el('a', '', `Search Books for "${keyword}"`);
  link.href = booksUrl;
  notice.appendChild(link);
  container.prepend(notice);
}

function removeParseError(): void {
  document.querySelectorAll('.kdp-error-banner, .kdp-notice').forEach((node) => node.remove());
}

function findResultsContainer(): Element | null {
  return (
    document.querySelector('[data-component-type="s-search-results"]') ??
    document.querySelector('.s-main-slot') ??
    document.querySelector('#search')
  );
}

function scoreClass(score: number): string {
  if (score < 40) return 'score-weak';
  if (score < 60) return 'score-risky';
  if (score < 75) return 'score-watchlist';
  if (score < 85) return 'score-promising';
  return 'score-strong';
}

/** A short confirmation, announced to screen readers, with a close button. */
export function showToast(message: string, durationMs = 5000): void {
  document.querySelector('.kdp-toast')?.remove();
  const toast = el('div', 'kdp-toast');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.appendChild(el('span', '', message));
  const close = el('button', 'kdp-toast-close');
  close.appendChild(iconElement('close', 14));
  close.type = 'button';
  close.setAttribute('aria-label', 'Dismiss');
  close.addEventListener('click', () => toast.remove());
  toast.appendChild(close);
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), durationMs);
}
