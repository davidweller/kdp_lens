import { describe, it, expect } from 'vitest';
import { parseSearchResults, parseResultCount, classifyPublisher } from '@/lib/amazon-parser';

const FIXTURE = `
<div data-component-type="s-search-result" data-asin="B0123456789">
  <h2><a><span>Cozy Mystery Village Murder</span></a></h2>
  <span class="a-price"><span class="a-offscreen">£9.99</span></span>
  <span aria-label="4.5 out of 5 stars"></span>
  <a href="#customerReviews"><span>234 ratings</span></a>
</div>
<div data-component-type="s-search-result" data-asin="B0987654321">
  <h2><a><span>Another Mystery Book</span></a></h2>
  <span class="a-price"><span class="a-offscreen">£12.99</span></span>
</div>
`;

describe('amazon-parser', () => {
  it('parses search results from HTML', () => {
    document.body.innerHTML = FIXTURE;
    const results = parseSearchResults(document, 'uk', 'cozy mystery');
    expect(results.length).toBe(2);
    expect(results[0].asin).toBe('B0123456789');
    expect(results[0].hasExactTitleMatch).toBe(true);
    expect(results[0].price).toBe(9.99);
  });

  it('classifies indie publisher', () => {
    expect(classifyPublisher('Independently published')).toBe('indie');
    expect(classifyPublisher('Penguin Random House')).toBe('traditional');
  });

  it('parses result count when present', () => {
    document.body.innerHTML =
      '<div class="s-desktop-toolbar"><span>1,234 results for "test"</span></div>';
    expect(parseResultCount(document)).toBe(1234);
  });
});
