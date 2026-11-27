import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExtensionState } from '@/lib/types';

const storage = vi.hoisted(() => ({
  getAutocompletePosition: vi.fn(),
  setAutocompletePosition: vi.fn(),
  clearAutocompletePosition: vi.fn(),
  getSavedKeywords: vi.fn(),
  saveKeyword: vi.fn(),
}));
vi.mock('@/lib/storage', () => storage);

const state: ExtensionState = {
  enabled: true,
  uiMode: 'research',
  bookType: 'fiction',
  fieldVisibility: {},
};

async function openPanel(): Promise<HTMLElement> {
  const { initAutocompletePanel } = await import('@/content/autocomplete-panel');
  await initAutocompletePanel('uk', 'fiction', state, false);
  document
    .querySelector<HTMLInputElement>('#twotabsearchtextbox')!
    .dispatchEvent(new Event('focus'));
  return vi.waitFor(() => {
    const panel = document.getElementById('kdp-autocomplete-panel');
    if (!panel?.style.top) throw new Error('panel not placed');
    return panel;
  });
}

function chipFor(text: string): HTMLElement {
  const chip = Array.from(document.querySelectorAll<HTMLElement>('.kdp-chip')).find(
    (c) => c.querySelector('.kdp-chip-main')?.textContent === text,
  );
  if (!chip) throw new Error(`no chip "${text}"`);
  return chip;
}

describe('autocomplete panel', () => {
  let sendMessage: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '<input id="twotabsearchtextbox" value="cosy mystery" />';
    storage.getAutocompletePosition.mockResolvedValue(null);
    storage.getSavedKeywords.mockResolvedValue([
      { keyword: 'cosy mystery series', marketplace: 'uk' },
    ]);
    sendMessage = vi.fn((message: { type: string }) =>
      message.type === 'FETCH_SUGGESTIONS'
        ? Promise.resolve({
            ok: true,
            suggestions: ['cosy mystery books', 'cosy mystery series'],
          })
        : Promise.resolve({ ok: true }),
    );
    // Content scripts get chrome.runtime but no chrome.tabs.
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
  });

  it('opens a clicked suggestion through the service worker', async () => {
    await openPanel();
    chipFor('cosy mystery books').querySelector<HTMLButtonElement>('.kdp-chip-main')!.click();

    const openCall = sendMessage.mock.calls.find(([m]) => m.type === 'OPEN_TAB');
    expect(openCall).toBeDefined();
    expect(new URL(openCall![0].url).searchParams.get('k')).toBe('cosy mystery books');
  });

  it('ticks keywords already saved and saves others from a hover button', async () => {
    await openPanel();
    const saved = chipFor('cosy mystery series');
    expect(saved.classList.contains('saved')).toBe(true);
    expect(saved.querySelector('[aria-label^="Save"]')).toBeNull();

    const other = chipFor('cosy mystery books');
    const save = other.querySelector<HTMLButtonElement>('[aria-label="Save \\"cosy mystery books\\""]');
    expect(save).not.toBeNull();
    save!.click();
    await vi.waitFor(() => expect(other.classList.contains('saved')).toBe(true));
    expect(storage.saveKeyword).toHaveBeenCalledWith(
      expect.objectContaining({ keyword: 'cosy mystery books', marketplace: 'uk' }),
    );
    // The save button doesn't also open the search.
    expect(sendMessage.mock.calls.some(([m]) => m.type === 'OPEN_TAB')).toBe(false);
  });

  it('keeps a dragged-off-screen position inside the window', async () => {
    storage.getAutocompletePosition.mockResolvedValue({ top: -500, left: 99_999 });
    const panel = await openPanel();
    expect(parseInt(panel.style.top, 10)).toBe(8);
    expect(parseInt(panel.style.left, 10)).toBeLessThanOrEqual(window.innerWidth - 380);
  });

  it('removes its drag listeners when it closes', async () => {
    const removeSpy = vi.spyOn(document, 'removeEventListener');
    const addSpy = vi.spyOn(document, 'addEventListener');
    const panel = await openPanel();
    const moveCalls = addSpy.mock.calls.filter(([type]) => type === 'mousemove');
    expect(moveCalls).toHaveLength(1);
    const signal = (moveCalls[0][2] as AddEventListenerOptions).signal!;
    expect(signal.aborted).toBe(false);

    panel.querySelector<HTMLButtonElement>('.kdp-ac-close')!.click();
    expect(signal.aborted).toBe(true);
    removeSpy.mockRestore();
    addSpy.mockRestore();
  });
});

describe('panel placement', () => {
  it('clamps positions to the viewport', async () => {
    const { clampToViewport } = await import('@/content/autocomplete-panel');
    const viewport = { width: 1200, height: 800 };
    expect(clampToViewport({ top: 100, left: 300 }, viewport)).toEqual({ top: 100, left: 300 });
    expect(clampToViewport({ top: -40, left: -10 }, viewport)).toEqual({ top: 8, left: 8 });
    expect(clampToViewport({ top: 5000, left: 5000 }, viewport)).toEqual({ top: 740, left: 812 });
  });
});
