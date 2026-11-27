import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { PopupMenu } from '@/popup/popup';
import { HelpSection } from '@/options/options';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function render(node: ReturnType<typeof createElement>): HTMLDivElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  act(() => createRoot(container).render(node));
  return container;
}

describe('popup menu and help', () => {
  it('offers only working items and wires Help', () => {
    const onHelp = vi.fn();
    const container = render(
      createElement(PopupMenu, { onSaved: vi.fn(), onSettings: vi.fn(), onHelp }),
    );
    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.map((b) => b.textContent)).toEqual([
      'View saved keywords',
      'Settings',
      'Help',
    ]);

    act(() => buttons[2].click());
    expect(onHelp).toHaveBeenCalledTimes(1);
  });

  it('has a help section for the Help item to link to, and no placeholder links', () => {
    const container = render(createElement(HelpSection));
    expect(container.querySelector('#help')?.textContent).toContain('Opportunity score');
    expect(container.querySelector('a[href="https://github.com"]')).toBeNull();
  });
});
