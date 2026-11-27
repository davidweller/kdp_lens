import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { KeywordSlots, SLOT_CHAR_LIMIT, addToSlots } from '@/popup/KeywordSlots';
import type { SavedKeyword } from '@/lib/types';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const empty = Array.from({ length: 7 }, () => '');
const saved = (keyword: string) => ({ keyword }) as SavedKeyword;

describe('keyword slots', () => {
  it('fills the next empty slot, ignoring repeats and full slots', () => {
    let slots = addToSlots(empty, 'cosy mystery');
    slots = addToSlots(slots, 'Cosy Mystery');
    expect(slots.filter(Boolean)).toEqual(['cosy mystery']);
    const full = Array.from({ length: 7 }, (_, i) => `k${i}`);
    expect(addToSlots(full, 'extra')).toBe(full);
  });

  it('adds saved keywords, counts characters and copies all', async () => {
    const onChange = vi.fn();
    const onCopy = vi.fn().mockResolvedValue(undefined);
    const slots = ['cat mystery', 'x'.repeat(SLOT_CHAR_LIMIT + 1), '', '', '', '', ''];
    const container = document.createElement('div');
    document.body.appendChild(container);
    act(() =>
      createRoot(container).render(
        createElement(KeywordSlots, {
          slots,
          saved: [saved('cat mystery'), saved('cosy mystery')],
          onChange,
          onBack: vi.fn(),
          onCopy,
        }),
      ),
    );

    expect(container.textContent).toContain('2 of 7 used');
    expect(container.textContent).toContain(`${SLOT_CHAR_LIMIT + 1}/${SLOT_CHAR_LIMIT}`);
    // Already used keywords aren't offered again.
    const offers = Array.from(container.querySelectorAll('button')).map((b) => b.textContent);
    expect(offers).toContain('+ cosy mystery');
    expect(offers).not.toContain('+ cat mystery');

    act(() =>
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent === '+ cosy mystery')!
        .click(),
    );
    expect(onChange).toHaveBeenCalledWith(['cat mystery', 'x'.repeat(51), 'cosy mystery', '', '', '', '']);

    await act(async () =>
      Array.from(container.querySelectorAll('button'))
        .find((b) => b.textContent === 'Copy all')!
        .click(),
    );
    expect(onCopy).toHaveBeenCalledWith(`cat mystery\n${'x'.repeat(51)}`);
    expect(container.textContent).toContain('Copied ✓');
  });
});
