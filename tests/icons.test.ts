import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICONS, iconElement } from '@/lib/icons';
import { renderAnalysisPanel } from '@/content/keyword-analysis-panel';
import { makeState } from './helpers/book';

// Emoji and text symbols that were used as icons before the shared icon set.
const OLD_ICONS = /[🔍🚫🔖📑↻↗✕ⓘ⋮←]|🇬🇧|🇺🇸/u;

describe('icons', () => {
  it('leaves no emoji or symbol icons in the popup or page panels', () => {
    for (const file of [
      'src/popup/popup.tsx',
      'src/content/keyword-analysis-panel.ts',
      'src/content/autocomplete-panel.ts',
    ]) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(OLD_ICONS);
    }
  });

  it('draws every icon as a decorative SVG in the text colour', () => {
    for (const name of Object.keys(ICONS) as Array<keyof typeof ICONS>) {
      const svg = iconElement(name, 20);
      expect(svg.getAttribute('stroke')).toBe('currentColor');
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('width')).toBe('20');
      expect(svg.querySelectorAll('path').length).toBe(ICONS[name].length);
    }
  });

  it('labels icon-only buttons in the panel', () => {
    document.body.innerHTML = '<div data-component-type="s-search-results"></div>';
    renderAnalysisPanel(null, makeState(), { loading: true });
    const info = document.querySelector('.kdp-info-btn');
    expect(info?.getAttribute('aria-label')).toBe('How the score works');
    expect(info?.querySelector('svg')).not.toBeNull();
    const save = document.querySelector('.kdp-save-btn');
    expect(save?.textContent).toBe('Save keyword');
    expect(save?.querySelector('svg')).not.toBeNull();
  });
});
