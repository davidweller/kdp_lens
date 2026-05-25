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
});
