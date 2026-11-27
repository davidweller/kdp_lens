import { beforeEach, describe, expect, it } from 'vitest';
import { isBookSearch } from '@/lib/marketplaces';
import { showNotBookSearch } from '@/content/keyword-analysis-panel';

describe('book search detection', () => {
  it('accepts Books, Kindle and Audible departments', () => {
    expect(isBookSearch('https://www.amazon.co.uk/s?k=cosy+mystery&i=stripbooks')).toBe(true);
    expect(isBookSearch('https://www.amazon.com/s?k=cosy+mystery&i=stripbooks-intl-ship')).toBe(true);
    expect(isBookSearch('https://www.amazon.co.uk/s?k=cosy+mystery&i=digital-text')).toBe(true);
    expect(isBookSearch('https://www.amazon.com/s?k=cosy+mystery&i=audible')).toBe(true);
  });

  it('rejects other departments and All Departments', () => {
    expect(isBookSearch('https://www.amazon.co.uk/s?k=usb+cable&i=electronics')).toBe(false);
    expect(isBookSearch('https://www.amazon.co.uk/s?k=usb+cable')).toBe(false);
  });

  it('falls back to the department dropdown when the URL has none', () => {
    document.body.innerHTML =
      '<select id="searchDropdownBox"><option value="search-alias=stripbooks" selected>Books</option></select>';
    expect(isBookSearch('https://www.amazon.co.uk/s?k=cosy+mystery', document)).toBe(true);
  });
});

describe('non-book search notice', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div data-component-type="s-search-results"></div>';
  });

  it('links to the same keyword in Books', () => {
    showNotBookSearch('usb cable', 'https://www.amazon.co.uk/s?k=usb+cable&i=stripbooks');
    const notice = document.querySelector('.kdp-notice');
    expect(notice?.textContent).toBe(
      'Keyword Analysis works on book searches. Search Books for "usb cable"',
    );
    expect(notice?.querySelector('a')?.getAttribute('href')).toBe(
      'https://www.amazon.co.uk/s?k=usb+cable&i=stripbooks',
    );
    expect(document.getElementById('kdp-keyword-analysis-panel')).toBeNull();
  });
});
