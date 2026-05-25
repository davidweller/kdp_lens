# Data Correctness Checklist

This checklist tracks every value the extension pulls, derives, displays, saves,
or exports. It is intentionally source-focused: each field should have parser or
derivation tests plus at least one display assertion when it is shown to users.

| Field | Source | Derivation | Display / persistence | Confidence guardrail |
| --- | --- | --- | --- | --- |
| ASIN | Search card `data-asin` or `/dp/<asin>` link in `src/lib/amazon-parser.ts` | Used to build product URL, match DOM cards, and cache BSR details | Listing overlay, fetch/cache key | Skip cards without a valid 10-character ASIN |
| Title | Search card title selectors in `src/lib/amazon-parser.ts` | Used by title-match scoring context | Analysis title-match stat through `hasExactTitleMatch` | Empty title is allowed but should not produce a title match |
| Author | Search card byline selectors in `src/lib/amazon-parser.ts` | Stored in `BookResult` for future use | Not currently shown | Keep separate from date and format metadata |
| Review count | Review links / review aria labels in `src/lib/amazon-parser.ts` | Drives review wall score and review flags | Listing overlay and analysis flag tooltips | Parse compact values like `43K`; ignore star-rating labels |
| Star rating | Rating aria labels in `src/lib/amazon-parser.ts` | Stored in `BookResult` for future use | Not currently shown | Only parse labels matching `x out of 5` |
| Price | Search card price candidates in `src/lib/amazon-parser.ts` | Feeds revenue estimate and average price | Analysis panel average price | Prefer positive buy price over Kindle Unlimited `0.00`; show `-` when absent |
| Publication date | Date-like search card text in `src/lib/amazon-parser.ts` | Drives recent winner and sustained seller flags | Listing overlay | Only parse text with date-like tokens; otherwise leave null |
| BSR | Product-page HTML in `src/lib/bsr-parser.ts` | Drives median BSR, demand, distribution, recency, revenue estimate, score | Listing overlay, analysis panel, cache | Show `-` until fetched; flag limited BSR data rather than implying certainty |
| Publisher type | Product-page publisher text in `src/lib/bsr-parser.ts` | Classified as indie/traditional/unknown | Listing overlay and indie/trad flags | Keep unknown when publisher text cannot be read |
| Categories | Product breadcrumb and BSR category links in `src/lib/bsr-parser.ts` | Stored with cached product details | Listing overlay tooltip | Filter generic/help/review links |
| Estimated revenue | `src/lib/revenue-estimator.ts` from BSR, price, marketplace, royalty | Drives top-three revenue score and average revenue | Listing overlay and analysis panel | Return null when BSR or price is missing or price is not positive |
| Result count | Search result toolbar text in `src/lib/amazon-parser.ts` | Analysis summary only | Analysis panel | Fall back to parsed book count when unavailable |
| Title match | `src/lib/title-match.ts` from title and keyword | Analysis summary only | Analysis panel | Keep deterministic and case-insensitive |
| Opportunity score | `src/lib/scoring.ts` from BSR sample, revenue, reviews, publishers, dates | Score label and saved keyword score | Analysis panel, saved keyword list, export | Clamp 0-100 and test missing-data behavior |
| Flags / headline | `src/lib/flags.ts` from thresholds and derived signals | Saved keyword summary | Analysis panel, saved keyword list, export | Use limited-data flags when key source samples are missing |

Required checks for future data changes:

1. Add or update parser fixtures for any Amazon DOM/product-page variant.
2. Add a pure unit test for any new derived field or threshold behavior.
3. Add a DOM display test for any new user-visible value.
4. Ensure unavailable data is displayed as `-` or explained as limited data.
