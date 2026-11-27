import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { applyFocusMode, syncFocusMode } from '@/content/focus-mode';

describe('focus mode', () => {
  afterEach(() => {
    applyFocusMode(false);
  });

  it('applies focus mode to the full document shell', () => {
    applyFocusMode(true);

    expect(document.documentElement.classList.contains('kdp-focus-mode')).toBe(true);
    expect(document.body.classList.contains('kdp-focus-mode')).toBe(true);
  });

  it('removes focus mode from the full document shell', () => {
    applyFocusMode(true);

    syncFocusMode('research');

    expect(document.documentElement.classList.contains('kdp-focus-mode')).toBe(false);
    expect(document.body.classList.contains('kdp-focus-mode')).toBe(false);
  });

  it('keeps the Amazon search bar visible in focus mode', () => {
    const css = readFileSync('src/content/content.css', 'utf8');
    const hiddenFocusRules = css.match(/body\.kdp-focus-mode[^{]+{\s*display:\s*none\s*!important;\s*}/g) ?? [];

    expect(hiddenFocusRules.some((rule) => rule.includes('#nav-belt') || rule.includes('#nav-search'))).toBe(false);
  });

  it("keeps Amazon's filter column visible in focus mode", () => {
    const css = readFileSync('src/content/content.css', 'utf8');
    const hiddenFocusRules = css.match(/body\.kdp-focus-mode[^{]+{\s*display:\s*none\s*!important;\s*}/g) ?? [];

    expect(hiddenFocusRules.some((rule) => rule.includes('#s-refinements'))).toBe(false);
    expect(hiddenFocusRules.some((rule) => rule.includes('.AdHolder'))).toBe(true);
  });
});
