import type { BookResult, ProductPageDetails } from '@/lib/types';

export const UK_SEARCH_RESULTS_HTML = `
<div class="s-main-slot">
  <div data-component-type="s-search-result" data-asin="B09METAL01">
    <div data-cy="title-recipe">
      <h2><a href="/Metal-Slinger/dp/B09METAL01"><span>Metal Slinger: A Romantasy Adventure</span></a></h2>
    </div>
    <div class="a-row a-size-base a-color-secondary">
      <span class="a-size-base">by Rachel Schneider</span>
      <span class="a-size-base a-color-secondary">27 Mar. 2025</span>
    </div>
    <span aria-label="4.4 out of 5 stars"></span>
    <a href="/product-reviews/B09METAL01"><span class="a-size-base s-underline-text">(43K)</span></a>
    <span class="a-price"><span class="a-offscreen">&pound;0.00</span></span>
    <span class="a-price"><span class="a-offscreen">&pound;5.99</span></span>
  </div>
  <div data-component-type="s-search-result" data-asin="">
    <h2><a href="/sponsored"><span>Sponsored placement without product ASIN</span></a></h2>
  </div>
  <div data-component-type="s-search-result">
    <a href="/dp/B09NESTD2A"><span class="a-text-normal">Nested ASIN Cozy Mystery</span></a>
    <div class="a-row a-size-base a-color-secondary">
      <span class="a-size-base">by Indie Writer</span>
      <span class="a-size-base a-color-secondary">1 Jan. 2024</span>
    </div>
    <span aria-label="4.8 out of 5 stars"></span>
    <a href="#customerReviews" aria-label="1,234 ratings"><span>1,234 ratings</span></a>
    <span class="a-price">
      <span class="a-price-whole">7</span><span class="a-price-fraction">49</span>
    </span>
  </div>
</div>
`;

export const US_SEARCH_RESULTS_HTML = `
<div class="s-main-slot">
  <div data-component-type="s-search-result" data-asin="B0USBOOK12">
    <h2><a href="/dp/B0USBOOK12"><span>Notebook for Writers</span></a></h2>
    <div class="a-row a-size-base a-color-secondary">
      <span class="a-size-base">by Planner Press</span>
      <span class="a-size-base a-color-secondary">September 10, 2025</span>
    </div>
    <span aria-label="4.1 out of 5 stars"></span>
    <a href="#customerReviews" aria-label="2.5K ratings"><span>2.5K</span></a>
    <span class="a-price"><span class="a-offscreen">$8.99</span></span>
  </div>
</div>
`;

export const PRODUCT_TABLE_HTML = `
<table id="productDetails_detailBullets_sections1">
  <tr><th>Publisher</th><td>Independently published (1 Jan. 2026)</td></tr>
</table>
<div id="detailBulletsWrapper_feature_div">
  <span>Best Sellers Rank:</span> #12,500 in Books
  <a href="/gp/bestsellers/books">See Top 100 in Books</a>
  <a href="/gp/bestsellers/books/275">Historical Mysteries</a>
  <a href="/gp/bestsellers/books/276">Cozy Mysteries</a>
</div>
`;

export const PRODUCT_BULLETS_HTML = `
<div id="detailBullets_feature_div">
  <ul>
    <li><span class="a-list-item"><span class="a-text-bold">Publisher &rlm; : &lrm;</span> <span>Tor</span> (27 Mar. 2025)</span></li>
  </ul>
</div>
<div id="wayfinding-breadcrumbs_feature_div">
  <ul>
    <li><a href="/books">Books</a></li>
    <li><a href="/fantasy">Fantasy</a></li>
  </ul>
</div>
<div id="detailBulletsWrapper_feature_div">
  <span class="a-text-bold">Best Sellers Rank: </span> 311 in Books
  <a href="/gp/bestsellers/books">See Top 100 in Books</a>
  <a href="/gp/bestsellers/books/111">Romantic Fantasy</a>
  <a href="/help">Help</a>
</div>
`;

export const PRODUCT_JSON_RANK_HTML = `
<script>
  window.DetailPage = {"bestSellersRank":"#42,300 in Kindle Store","rank":"1"};
</script>
`;

export const EXPECTED_UK_FIRST_BOOK: Partial<BookResult> = {
  title: 'Metal Slinger: A Romantasy Adventure',
  author: 'Rachel Schneider',
  asin: 'B09METAL01',
  searchPosition: 1,
  reviewCount: 43_000,
  starRating: 4.4,
  price: 5.99,
  currency: 'GBP',
  publicationDate: '2025-03-27',
  productUrl: 'https://www.amazon.co.uk/dp/B09METAL01',
  hasExactTitleMatch: true,
};

export const EXPECTED_PRODUCT_BULLETS: ProductPageDetails = {
  bsr: 311,
  publisher: 'Tor',
  publisherType: 'traditional',
  categories: ['Romantic Fantasy', 'Books', 'Fantasy'],
};
