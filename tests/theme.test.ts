import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { Switch } from '@/popup/popup';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function rootBlock(css: string): string {
  const match = css.match(/:root\s*{[^}]*}/);
  if (!match) throw new Error('no :root block');
  return match[0].replace(/\s+/g, ' ');
}

describe('shared design tokens', () => {
  it('uses the same token values in the popup/settings CSS and the page CSS', () => {
    const tokens = rootBlock(readFileSync('src/assets/styles/tokens.css', 'utf8'));
    const page = rootBlock(readFileSync('src/content/content.css', 'utf8'));
    expect(page).toBe(tokens);
    expect(readFileSync('src/assets/styles/shared.css', 'utf8')).toContain("@import './tokens.css'");
  });

  it('keeps the popup one colour whatever the page view', () => {
    const popup = readFileSync('src/popup/popup.tsx', 'utf8');
    expect(popup).not.toContain('focusTone');
    expect(popup).not.toMatch(/\bblue-\d/);
  });
});

describe('Enabled switch', () => {
  it('is an accessible on/off switch', () => {
    const onChange = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    act(() =>
      createRoot(container).render(createElement(Switch, { label: 'Enabled', checked: true, onChange })),
    );
    const sw = container.querySelector('[role="switch"]') as HTMLButtonElement;
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(sw.textContent).toBe('Enabled');
    act(() => sw.click());
    expect(onChange).toHaveBeenCalledWith(false);
  });
});

describe('compact popup', () => {
  it('switches view with a two-button control', async () => {
    const { ViewSwitch } = await import('@/popup/popup');
    const onChange = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    act(() => createRoot(container).render(createElement(ViewSwitch, { value: 'research', onChange })));
    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.map((b) => b.textContent)).toEqual(['Research', 'Focus']);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    expect(container.textContent).toContain('Normal Amazon layout');
    act(() => buttons[1].click());
    expect(onChange).toHaveBeenCalledWith('focus');
  });

  it('folds the field toggles away until opened, showing how many are on', async () => {
    const { DetailsShown } = await import('@/popup/popup');
    const onToggle = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    act(() =>
      createRoot(container).render(
        createElement(DetailsShown, { visibility: { asin: false }, onToggle }),
      ),
    );
    const header = container.querySelector('button[aria-expanded]') as HTMLButtonElement;
    expect(header.textContent).toContain('(8 of 9 on)');
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);

    act(() => header.click());
    const boxes = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(boxes).toHaveLength(9);
    act(() => boxes[0].click());
    expect(onToggle).toHaveBeenCalledWith('keywordAnalysis', false);
  });
});

describe('stat row layout', () => {
  it('wraps the six stats to 3x2 in a narrow panel', () => {
    const css = readFileSync('src/content/content.css', 'utf8');
    expect(css).toMatch(/\.kdp-analysis-panel \{[^}]*container-type: inline-size/);
    const narrow = css.match(/@container kdp-panel \(max-width: 700px\) \{([\s\S]*?)\n\}/);
    expect(narrow?.[1]).toContain('grid-template-columns: repeat(3, 1fr)');
  });
});

describe('page stylesheet', () => {
  // Guards against stray text breaking the whole file, as happened once when
  // the tokens block was pasted in with half a comment.
  it('has only well-formed rules, starting with the tokens', () => {
    const css = readFileSync('src/content/content.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const preludes: string[] = [];
    let depth = 0;
    let current = '';
    for (const ch of css) {
      if (ch === '{') {
        if (depth === 0) preludes.push(current.trim());
        depth++;
        current = '';
      } else if (ch === '}') {
        depth--;
        expect(depth).toBeGreaterThanOrEqual(0);
        current = '';
      } else if (depth === 0) {
        current += ch;
      }
    }
    expect(depth).toBe(0);
    expect(current.trim()).toBe('');
    expect(preludes[0]).toBe(':root');
    for (const raw of preludes) {
      const prelude = raw.replace(/\[[^\]]*\]/g, '[]');
      // Quotes are fine inside attribute selectors like [data-x="y"]; nowhere else.
      expect(prelude, prelude).not.toMatch(/[;'"]/);
    }
  });
});
