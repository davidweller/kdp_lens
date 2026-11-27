import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { Welcome } from '@/welcome/welcome';
import { QuickSearch } from '@/popup/popup';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function render(node: ReturnType<typeof createElement>): HTMLDivElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  act(() => createRoot(container).render(node));
  return container;
}

function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function button(container: HTMLElement, text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === text);
  if (!found) throw new Error(`no button "${text}"`);
  return found;
}

describe('welcome page', () => {
  it('collects book type, marketplace and a sample keyword', () => {
    const onFinish = vi.fn();
    const container = render(createElement(Welcome, { onFinish }));

    act(() => button(container, 'Low-Content').click());
    act(() => button(container, 'amazon.com').click());
    typeInto(container.querySelector('#welcome-keyword')!, 'dot marker book');
    act(() => button(container, 'Search Books').click());

    expect(onFinish).toHaveBeenCalledWith({
      bookType: 'low-content',
      marketplace: 'us',
      keyword: 'dot marker book',
    });
  });
});

describe('popup quick search', () => {
  it('starts a Books search from anywhere', () => {
    const onSearch = vi.fn();
    const container = render(createElement(QuickSearch, { initialMarketplace: 'uk', onSearch }));

    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Search"]')!.click());
    expect(onSearch).not.toHaveBeenCalled();

    typeInto(container.querySelector('#quick-search')!, 'cosy mystery');
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Search"]')!.click());
    expect(onSearch).toHaveBeenCalledWith('uk', 'cosy mystery');
  });
});
