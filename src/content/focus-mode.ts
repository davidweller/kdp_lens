export function applyFocusMode(enabled: boolean): void {
  document.documentElement.classList.toggle('kdp-focus-mode', enabled);
  document.body?.classList.toggle('kdp-focus-mode', enabled);
}

export function syncFocusMode(uiMode: 'research' | 'focus'): void {
  applyFocusMode(uiMode === 'focus');
}

