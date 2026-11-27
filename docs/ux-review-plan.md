# KDP Research Assistant: UX review and improvement plan

## Context
David asked for a UX audit of the KDP extension (`e:\code\kdp`), research into comparable tools, and a numbered plan to go through one item at a time. Nothing changes until he approves an item.

The audit comes from reading the code: popup, options, content scripts, CSS and service worker, checked against PRD v2.2. **I haven't looked at the running extension.** Plan mode blocks the build, and Chrome won't let a script load an unpacked extension. Step 0 of the walkthrough is to build it, load `dist/` and screenshot real Amazon UK pages, so the visual findings get checked before anything changes.

## Phase 1: Audit

### Journeys

| Journey | What happens now | Problems |
|---|---|---|
| First run | Install, then nothing happens. The popup shows settings. | No onboarding. The book type defaults to Fiction without saying so. The ⋮ menu items Help and About do nothing (`popup.tsx:154-155`). The options page links "Documentation" and "Feedback" to `https://github.com`. The popup footer says it works on author pages, which it doesn't. When you're not on Amazon, the popup just says "Not active" and gives you nothing to click. |
| Analyse a search | A panel goes in above the results. Overlays appear on each listing. Details are fetched in the background. | The subtitle says "Top 10 results", but BSR and revenue come from only 3-5 books. Partial numbers look final. Save stays disabled with no reason given. The score's ⓘ is a bare `title` with no breakdown. Changing book type means going to the popup. The panel is removed and re-added on every BSR result, so it flickers and any open tooltip closes (`keyword-analysis-panel.ts:20`). The error banner says "report this query", but there's nowhere to report it. The panel probably shows on non-book searches too: `isSearchPage` matches any `/s`. |
| Inspect a book | A strip of dots and text: `BSR: #42,300 · Reviews: …` | "—" means both "loading" and "not available". Colour is the only signal and there's no legend. The strip is green-tinted on every listing, which reads as "good". |
| Keyword ideas | A floating panel opens on every focus of the search box. Chips are grouped. Right-click gives Save and Copy. | **Clicking a chip is broken.** It calls `chrome.tabs.create` from a content script, where `chrome.tabs` doesn't exist (`autocomplete-panel.ts:180`), and no test covers it. The panel sits at a fixed 80/400 px over Amazon's own dropdown. It can be dragged off-screen and lost, with no reset. Drag listeners pile up each time the panel is rebuilt. Save and Copy are hidden behind right-click. There's no setting to turn the panel off, and no mark on keywords you've already saved. |
| Saved keywords | ⋮ → View saved keywords. Each row has ↻ ↗ ✕ icon buttons. | The list is hidden in the menu, and the main view shows no count. Keywords saved from autocomplete show a red **0 "Weak"** instead of "Not analysed". Clicking the row does the same as ↗. One dropdown mixes book type and marketplace filters. There's no search. Export ignores the filter. Notes and tags exist in the data model but have no UI. After re-analysis, only a toast in the other tab shows the change, and no history is kept. Clear all uses `window.confirm`. |
| Settings | One long page that saves on every change. | Number fields save on each keystroke: `Number('')` writes 0 halfway through typing. There's no "saved" feedback. Royalty is a 2-step range slider. Two controls are disabled "Coming soon" stubs. "Default mode" means book type, while the popup's "Mode" means Research/Focus. Import JSON overwrites with no validation, and `JSON.parse` can throw unhandled. Feedback comes through `alert()`. |
| Focus mode | Greys the page and hides ads. | It also hides `#s-refinements`, Amazon's filter sidebar for format and department, which researchers need. It turns the popup grey too, though the popup isn't the page. |

### Visual design
- **Score colours disagree between screens.** The panel CSS makes Strong `#22c55e` and Promising `#4ade80`. The popup's Tailwind classes swap them (`score-utils.ts` vs `content.css:116-120`). The two greens are hard to tell apart, and yellow `#eab308` on white is low contrast.
- **Three visual languages.** The popup uses Tailwind and the system font. The page panels use Amazon Ember or Arial with their own CSS. The options page is unstyled form controls. The popup's "Enabled" is a raw checkbox, though the PRD specifies a switch.
- **Emoji as icons.** On Windows, 🇬🇧 and 🇺🇸 show as the letters "GB" and "US". The other emoji (🔍🚫🔖📑↻↗✕) don't match each other either.
- **Hierarchy bugs.** The headline is created as an invalid `motion` element, which is inline, so its centring and margins don't apply (`keyword-analysis-panel.ts:105`). The fixed six-column stat row squashes at narrow widths.
- **States.** Loading uses a skeleton only before the first data arrives. After that there's no progress. Errors are a single banner. A failed BSR fetch silently becomes "—". Toasts have no dismiss button and no `aria-live`. Flag tooltips only work on hover, so the keyboard can't reach them. Icon-only buttons rely on `title`.

## Phase 2: Comparable products

| Product | How it flows and presents | What it does better |
|---|---|---|
| [Publisher Rocket](https://publisherrocket.com/) ([Niche Pursuits](https://www.nichepursuits.com/?p=34110), [Write Practice](https://thewritepractice.com/publisher-rocker-vs-kd-spy/)) | Desktop app. You enter a seed and get a keyword table; you click "Analyze" on a row to fill it in, then "Competition" for that keyword's books, with covers, age and sales per day. Numbers rather than colours. | Enrichment happens per row on demand. Shows the sales needed to reach #1 or #10. Cover thumbnails. |
| [KDSPY](https://kdspy.com/) (independent reviews as above) | Extension icon on a search, category or author page opens a summary of averages. Keyword ideas get a green/red stoplight. A "T" column tracks a book for 30 days. Everything exports. | Stoplight scale. Sales needed for page one, on hover. One-click 30-day tracker. Export everywhere. Reviewers call the look dated and complain that closing the browser loses your work. |
| [BookBeam](https://bookbeam.io/chrome-extension) ([listing](https://extscope.org/extension/mbchdidopjakdkjkekaogajhcdekciop)) | Sign in, then metrics appear on search, author and book pages, and you choose which. Includes a Keyword Filler for KDP's 7 keyword slots, a category explorer and a tracker. | Royalty and sales per day. A keyword builder aimed at the real KDP form. Reviews warn about a paywall not stated up front. |
| [BIR Scout](https://www.extscope.org/extension/pnakjeenejekbenbmjnloelcnbcmhblm) | A colour-coded BSR badge under each result, plus an estimated monthly sales figure, with one "Analyse" button for depth. | The closest match to this tool's overlay. A minimal badge keeps the page uncluttered. Listing copy only. |
| [Amazon Book Research Helper](https://github.com/statico/amazon-research-helper) (open source, MIT) | A compact strip on each book page: self-published label, rank, reviews, age in weeks, reviews per week, word count, rank shown as "tiers", and links to other tools. | Cheap derived ratios. Plain-language rank tiers instead of false precision. Outbound links. |
| [Helium 10 Xray](https://kb.helium10.com/hc/en-us/articles/8436875176091-How-to-Use-Xray-Keywords) (snippets only, page returned 403) | Choose Xray from the dropdown on a search and a table opens. A gear shows or hides columns, with filters and CSV/Excel export. | A full results table with a column picker, filters and export of the current search. |

Gaps: none of these products documents empty, loading or error states. I couldn't confirm Book Bolt's KDP Spy or Self Publishing Titans, so they're left out.

## Phase 3: Improvement plan

Impact is H/M/L and effort is S/M/L.

### Journey fixes
| # | Problem (where) | Change and what you'd see afterwards | Source | Imp | Eff | Depends / conflicts |
|---|---|---|---|---|---|---|
| 1 | Clicking a chip does nothing (`autocomplete-panel.ts:180`) | Send an `OPEN_TAB` message to the service worker, which opens the tab. Clicking a chip opens the search and runs the analysis. Add a test. | – | H | S | – |
| 2 | Dead ends: Help and About, placeholder links, "report this query", the author-pages claim (`popup.tsx`, `options.tsx`, panel) | Help opens a short in-extension help page. About shows the version. Remove the placeholder links. The banner says "Refresh to retry" and gets a Retry button. Correct the footer. | – | M | S | 13 reuses the help page |
| 3 | Keywords saved without analysis show a red 0 "Weak" (saved list) | Show a grey "Not analysed" badge with an Analyse button. The CSV marks them unscored. | – | H | S | 12 |
| 4 | Changing book type means going to the popup (panel) | A Fiction / Non-Fiction / Low-Content switch in the panel header. The score recomputes in place. | – | H | S | 7 makes this smooth |
| 5 | Partial data looks final, and the "Top 10" label is wrong (panel) | Subtitle reads "Fetching sales ranks 2 of 5…". Partial stats are greyed with a "~". Hovering Save explains why it's disabled. Stat labels name their sample, e.g. "Median BSR (top 5)". | – | H | S | 7 |
| 6 | The score can't be explained (panel ⓘ) | An expandable "Why 72?" row listing the six parts, e.g. Demand 24/30 and Review wall 8/20, using the current book type's weights. Needs `calculateOpportunityScore` (`scoring.ts`) to return its components. | – | H | M | – |
| 7 | The panel flickers on each BSR result and closes open tooltips (`renderAnalysisPanel`) | Build the panel once and update only its values. No flicker, and tooltips stay open. | – | M | M | Underpins 4, 5 and 27 |
| 8 | Settings write 0 while you type, give no feedback, and import is unsafe (`options.tsx`) | Save number fields on blur, with range checks. A "Saved ✓" indicator. Royalty becomes a 35%/70% segmented control. Hide the "Coming soon" stubs. Rename "Default mode" to "Default book type". Import validates the file, asks whether to merge or replace, and shows errors on the page instead of `alert()`. | – | M | S | 22 |
| 9 | Focus mode hides Amazon's filters (`content.css:362-366`) | Keep `#s-refinements` visible. Focus mode then only hides ads and clutter. | – | M | S | – |
| 10 | The panel probably shows on non-book searches (`isSearchPage`) | Only run when the search is in Books or Kindle (`i=stripbooks` or `digital-text`), or when most parsed results are books. Confirm in step 0 first. | – | M | S | – |
| 11 | The autocomplete panel gets in the way and save is hidden (`autocomplete-panel.ts`) | Add an "Autocomplete panel" toggle under Details Shown. Open it next to the search box. Keep it on screen and add a "Reset position" option. Fix the drag listener leak. Show save and copy icons when you hover a chip. Tick keywords already saved. | – | M | M | – |
| 12 | Saved list is buried and its actions are muddled (popup) | Add a "Saved (12)" tab on the popup's main view. Label the row actions. Remove the duplicate ↗. Split marketplace and book type into separate filters. Add a text search. Export what's filtered. Add a notes field (the model already has `notes`). | – | M | M | 3, 26, 29 |
| 13 | No onboarding, and the popup is a dead end off Amazon (`service-worker.ts` onInstalled, popup) | First install opens a one-screen welcome: pick book type and marketplace, then "Try a sample search". Off Amazon, the popup shows an "Open an Amazon book search" box. | – | H | M | 2, 8 |
| 14 | "Mode" means two things, and spelling mixes US and UK (popup, options, panel) | Name them "View: Research / Focus" and "Book type". Use UK spelling throughout ("Re-analyse"). Rename "Ind. Published" to "Publisher type". | – | L | S | 8 |

### Design fixes
| # | Problem (where) | Change and what you'd see afterwards | Source | Imp | Eff | Depends / conflicts |
|---|---|---|---|---|---|---|
| 15 | Score colours are swapped between popup and panel, and yellow is low contrast (`score-utils.ts`, `content.css`) | One shared colour scale used by both. Five bands that are clearly distinct and pass contrast. The same score looks the same everywhere. | – | H | S | Base for 20 |
| 16 | The headline uses an invalid `motion` element (`keyword-analysis-panel.ts:105`) | Use a `<p>`. The headline centres and gets its spacing. | – | L | S | – |
| 17 | The overlay looks "good" on every listing, and "—" is ambiguous (`listing-overlay.ts`, CSS) | A neutral strip background. "…" while loading and "n/a" with a reason on hover when it fails. | – | M | S | 18 |
| 18 | Signals are colour-only or hover-only (overlay, flags, toast) | Each field gets a text cue on hover and focus, e.g. "under your 50k target". Flags become keyboard-focusable buttons. The literal " ⓘ" text goes. The toast gets `aria-live` and a close button. A small legend sits in the panel. | – | M | M | 17 |
| 19 | Emoji icons; flags show as letters on Windows (popup, panel) | A small inline SVG icon set. "UK" and "US" as text badges. | – | M | S | 20 |
| 20 | Popup, panel and options look like three different products | Shared tokens for colour, radius, type scale and spacing across Tailwind and `content.css`. A real switch for Enabled. The popup stops turning grey in Focus mode. | – | M | M | 15, 19 |
| 21 | The stat row breaks at narrow widths (`content.css:81`) | Wrap to 3×2 below roughly 700 px. | – | L | S | – |
| 22 | Options is one flat list with unexplained thresholds | Group into Scoring, Display and Data, with a sticky section nav. One line of help under each threshold. | – | L | M | 8 |

### New ideas from research
| # | Problem (where) | Change and what you'd see afterwards | Source | Imp | Eff | Depends / conflicts |
|---|---|---|---|---|---|---|
| 23 | Raw BSR means little to new authors (overlay) | Show "≈12 sales/day" next to BSR, from the existing `estimateMonthlyRevenue` output, plus a plain-language tier such as "Bestseller", "Steady" or "Slow". | Book Research Helper tiers; BookBeam sales per day | H | S | 17 |
| 24 | No target to aim for (panel) | A panel line: "To reach the top 3 you need ≈ X sales/day". | Publisher Rocket, KDSPY | M | S | 6 |
| 25 | Book age isn't visible as a signal (overlay) | Show "Published 8 mo ago · 14 reviews/mo". | Book Research Helper | L | S | 17 |
| 26 | Re-analysis keeps no history (saved list) | Store each run's score. The list shows a ▲5 or ▼3 change and a small sparkline. Replaces the toast-only feedback. | KDSPY tracker | M | M | 12 |
| 27 | You can't see or export the whole search at once (panel) | A "Table" button opens a sortable table of every parsed book, with a column picker (reusing the Details Shown toggles) and "Export this search" to CSV. | Helium 10 Xray; KDSPY export | H | L | 7, 15 |
| 28 | Nothing turns research into a KDP listing (popup) | A "Keyword slots" builder: drag saved or suggested phrases into KDP's 7 boxes, with character counts. Copy all. | BookBeam Keyword Filler | M | M | 11, 12 |
| 29 | Saved keywords are text-only (saved list) | Show the top book's cover thumbnail, captured at save time. | Publisher Rocket | L | M | 12 |
| 30 | No route to deeper tools (overlay) | Each listing gets a ⋯ menu: copy ASIN, open product, price history (Keepa), author page. | Book Research Helper | L | S | – |

### Recommended order
0. Build, load `dist/` and screenshot Amazon UK searches. This confirms the visual findings and 10.
1. Fix the broken chip and the dead ends: 1, 16, 2, 3.
2. Make the panel trustworthy: 15, 5, 7, 4, 6.
3. Make settings safe and terms clear: 8, 14, 9, 10.
4. Make the page readable: 17, 23, 18, 19, 20, 21.
5. Polish the journeys: 13, 11, 12, 25, 24.
6. Larger features: 26, 27, 28, then 22, 29, 30.

## Phase 4: Walkthrough and verification
- We go through the items in the order above. For each one I explain it and recommend, and you say implement, skip or modify. I implement one approved item at a time.
- Each item is checked with `npm run test`, including a new or updated vitest test for any behaviour change, then `npm run build`. Then reload the unpacked extension in Chrome, run an amazon.co.uk search such as "cosy mystery", and take a screenshot before and after.
- Commits only when you ask.

## Step 0 findings (screenshot, amazon.com "cosy mystery", Books, 2026-11-26)
Confirmed: the headline is left-aligned while the flags are centred (16). The flags show a literal "ⓘ" (18). The overlay strip is green-tinted (17). Partial values look final while the subtitle still says "updates as data loads" and Save is greyed with no reason (5). The subtitle says "Top 10 results" but Title Match reads "4 / 26" (5).

New:
| # | Problem (where) | Change | Imp | Eff | Depends |
|---|---|---|---|---|---|
| 31 | Results shows "50000" while Amazon says "over 50,000" (`keyword-analysis-panel.ts`, `parseResultCount`) | Format with separators and keep the "over", e.g. "50,000+" | L | S | 5 |
| 32 | The overlay category is the top-level "Books" (`listing-overlay.ts`) | Show the most specific category in the path, with the full path on hover | M | S | 17 |
| 33 | The first result's "Published: Dec 2026" is in the future, likely a pre-order or other-format date (`amazon-parser.ts`) | Label future dates "Pre-order" and keep them out of the recent-winner and age signals | M | S | 25 |
| 34 | The popup is taller than Chrome's 600 px limit, so it scrolls and most of Details Shown is below the fold (`popup.tsx`, `max-h-[820px]`) | Make the mode cards compact and fold Details Shown into a collapsible "Customise overlay" section, so the main view fits without scrolling | M | S | 12, 20 |

## Progress
| Item | Status |
|---|---|
| 0 | Built; screenshots of the search page and popup reviewed |
| 1 | Done, tested. Live click not yet checked |
| 16 | Done, tested |
| 2 | Done, tested |
| 3 | Done, tested |
| 15 | Done, tested |
| 5 + 31 | Done, tested |
| 7 | Done, tested |
| 4 | Done, tested |
| 6 | Done, tested |
| 8 | Done, tested |
| 14 | Done (text only) |
| 9 | Done, tested |
| 10 | Done, tested |
| 17 | Done, tested |
| 23 | Done, tested |
| 18 | Done, tested |
| 19 | Done, tested |
| 20 | Done, tested |
| 34 | Done, tested |
| 21 | Done, tested (CSS) |
| Visual check 2 | Panel confirmed in Chrome (2026-11-27): layout, book type switch, provisional stats, Why breakdown, flags, legend, icons. Book strip and suggestion click not yet seen |

New from visual check 2:
| # | Problem (where) | Change | Imp | Eff | Depends |
|---|---|---|---|---|---|
| 35 | The headline is green ("Strong demand · low competition…") while the score is 57, orange, Risky (`flags.ts` `buildHeadlineSummary`) | Take the headline's colour from the score band, or lead the headline with the band ("Risky: strong demand, but…") | M | S | 15 |
| 13 | Done, tested. Welcome page needs a fresh install (remove + load unpacked) to see |
| 11 | Done, tested |
| 12 | Done, tested |
| 35 | Done, tested |
| 25 + 33 | Done, tested |
| 24 | Done, tested |
| 26 | Done, tested |
| 27 | Done, tested |
| 28 | Done, tested |
| 22 | Done, tested |
| 29 | Done, tested |
| 30 | Done, tested |

## Walkthrough complete (2026-11-27)
All 35 items done (1-35), each with tests; 146 tests pass and `dist/` is built. Not yet seen in Chrome:
- the book strip (17, 18, 23, 25, 30) and the suggestions panel (1, 11)
- the results table (27), keyword slots (28), covers (29) and score trend (26)
- the popup off Amazon: quick search plus two list buttons may push it past 600 px (34)

Nothing is committed.

## Chrome check (2026-11-27)

Run in Playwright's Chromium with `dist/` loaded unpacked, on a live amazon.co.uk "cosy mystery" Books search. Every screen in M3 was seen working: welcome page on install, popup off Amazon (587 px, under Chrome's 600 px), panel, book strip and ⋯ menu, results table, suggestions panel and chip click, saved list with cover, keyword slots.

Fixed during the check:

| Problem found | Fix |
|---|---|
| Suggestions panel never opened: Amazon's suggestion API returns an empty list without a marketplace id | Send `mid` (UK `A1F83G8C2ARO7P`, US `ATVPDKIKX0DER`) |
| Every author parsed as "by", so the menu read "More by by" | Read the whole byline row and cut at the bar or date |
| Kindle Unlimited £0.00 taken as the price | Ignore £0 prices |
| Strip showed "Category: Books"; review text leaked into categories | Bestseller niches first, store-level names and star ratings dropped, "(Books)" suffix removed |
| Median BSR drifted after "Complete" when book 1 had no rank | Sample the top N positions, not the first N books with a rank; late ranks for books 6-10 refresh the panel |
| #23 and #411 both read "≈100/day" | The estimator's top band shows "100+/day" |
| Popup 649 px off Amazon | Saved and Slots buttons share one row |

The revenue curve was a step function, so books in the same band showed the same sales. Since fixed: the estimate now interpolates between the band edges on log-log axes (`revenue-estimator.ts`); ranks under 1,000 still share the top figure, shown as "100+/day".
