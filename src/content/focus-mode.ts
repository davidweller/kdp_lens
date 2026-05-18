export function applyFocusMode(enabled: boolean): void {
  document.body.classList.toggle('kdp-focus-mode', enabled);
}

export function syncFocusMode(uiMode: 'research' | 'focus'): void {
  applyFocusMode(uiMode === 'focus');
}

