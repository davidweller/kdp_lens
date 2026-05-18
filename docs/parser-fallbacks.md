# Parser fallbacks

## Search results

Primary: `[data-component-type="s-search-result"]`
Fallback: `.s-result-item[data-asin]`

## ASIN

Primary: `data-asin` on result row
Fallback: `/dp/{ASIN}` in product link href

## BSR (product page)

Primary: `Best Sellers Rank` text + `#N`
Fallback: `Amazon Best Sellers Rank` pattern

Last verified: 2026-05 (MVP scaffold — re-verify on live Amazon after DOM changes).
