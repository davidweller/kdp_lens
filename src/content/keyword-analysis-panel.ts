import { formatCurrency } from '@/lib/marketplaces';
import { el, classNames } from '@/lib/dom-utils';
import type { ExtensionState, KeywordAnalysis } from '@/lib/types';

const PANEL_ID = 'kdp-keyword-analysis-panel';

export function removeAnalysisPanel(): void {
  document.getElementById(PANEL_ID)?.remove();
}

export function renderAnalysisPanel(
  analysis: KeywordAnalysis | null,
  state: ExtensionState,
  options: {
    loading: boolean;
    onSave?: () => void;
    focusTheme?: boolean;
  },
): void {
  removeAnalysisPanel();
  if (!state.fieldVisibility.keywordAnalysis) return;

  const container = findResultsContainer();
  if (!container) return;

  const panel = el('div', classNames('kdp-analysis-panel', options.focusTheme && 'kdp-focus-theme'));
  panel.id = PANEL_ID;

  const header = el('div', 'kdp-analysis-header');
  const titleBlock = el('div');
  titleBlock.appendChild(el('h2', 'kdp-analysis-title', 'Keyword Analysis'));
  titleBlock.appendChild(
    el(
      'p',
      'kdp-analysis-subtitle',
      options.loading
        ? 'Top 10 results · updates as data loads'
        : 'Top 10 results · analysis complete',
    ),
  );
  header.appendChild(titleBlock);
  const infoBtn = el('button', '', 'ⓘ');
  infoBtn.title =
    'Opportunity score combines demand depth, top-3 revenue, review wall, indie accessibility, recent activity, and sales distribution for your selected book type mode.';
  infoBtn.style.cssText = 'border:none;background:none;cursor:help;font-size:16px;';
  header.appendChild(infoBtn);
  panel.appendChild(header);

  const statRow = el('div', 'kdp-stat-row');
  const stats = analysis
    ? [
        { label: 'Results', value: String(analysis.resultCount || '—') },
        {
          label: 'Title Match',
          value: `${analysis.titleMatchCount} / ${analysis.titleMatchSampleSize}`,
        },
        {
          label: 'Median BSR',
          value:
            analysis.medianBsr !== null
              ? `#${Math.round(analysis.medianBsr).toLocaleString()}`
              : '—',
        },
        {
          label: 'Avg Revenue / Mo',
          value: formatCurrency(analysis.avgMonthlyRevenue, analysis.marketplace),
        },
        {
          label: 'Avg Price',
          value: formatCurrency(analysis.avgPrice, analysis.marketplace),
        },
        {
          label: 'Opportunity',
          value: String(analysis.opportunityScore),
          score: true,
        },
      ]
    : [];

  const labels = ['Results', 'Title Match', 'Median BSR', 'Avg Revenue / Mo', 'Avg Price', 'Opportunity'];
  for (let i = 0; i < 6; i++) {
    const cell = el('div', 'kdp-stat-cell');
    cell.appendChild(el('div', 'kdp-stat-label', labels[i]));
    if (options.loading && !analysis) {
      cell.appendChild(el('div', 'kdp-skeleton'));
    } else if (stats[i]) {
      const val = el('div', 'kdp-stat-value', stats[i].value);
      if (stats[i].score && analysis) {
        val.classList.add(scoreClass(analysis.opportunityScore));
        const sub = el('span', '', '/100');
        sub.style.fontSize = '11px';
        sub.style.fontWeight = '400';
        val.appendChild(sub);
      }
      cell.appendChild(val);
    } else {
      cell.appendChild(el('div', 'kdp-stat-value', '—'));
    }
    statRow.appendChild(cell);
  }
  panel.appendChild(statRow);

  if (analysis?.headlineSummary) {
    const headline = el(
      'motion',
      classNames('kdp-headline', analysis.headlineTone),
      analysis.headlineSummary,
    );
    panel.appendChild(headline);
  }

  if (analysis?.flags.length) {
    const flagsRow = el('div', 'kdp-flags');
    for (const flag of analysis.flags) {
      const chip = el(
        'span',
        classNames('kdp-flag', flag.tone === 'positive' ? 'positive' : flag.tone === 'warning' ? 'warning' : 'negative'),
        `${flag.label} ⓘ`,
      );
      const tip = el('span', 'kdp-tooltip', flag.tooltip);
      chip.appendChild(tip);
      flagsRow.appendChild(chip);
    }
    panel.appendChild(flagsRow);
  }

  const actions = el('div', 'kdp-actions');
  const saveBtn = el('button', 'kdp-save-btn', '🔖 Save keyword');
  saveBtn.disabled = !analysis || options.loading;
  if (options.onSave) saveBtn.addEventListener('click', options.onSave);
  actions.appendChild(saveBtn);
  panel.appendChild(actions);

  container.prepend(panel);
}

export function showParseError(): void {
  removeAnalysisPanel();
  const container = findResultsContainer();
  if (!container) return;
  const banner = el('div', 'kdp-error-banner');
  banner.textContent =
    "Couldn't read this search. Refresh, or report this query to help us improve.";
  container.prepend(banner);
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

export function showToast(message: string): void {
  const existing = document.querySelector('.kdp-toast');
  existing?.remove();
  const toast = el('div', 'kdp-toast', message);
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
}

