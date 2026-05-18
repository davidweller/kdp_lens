# PRD: KDP Research Chrome Extension

**Working title:** KDP Research Assistant
**Version:** 2.1 (supersedes v2.0; all open questions resolved)
**Target build environment:** Cursor + Manifest V3 + TypeScript
**Marketplace support at MVP:** Amazon UK and Amazon US (auto-detected from URL)

---

## 1. Overview

A Chrome extension that overlays market research signals onto Amazon search result pages, helping KDP authors and publishers evaluate keyword opportunities directly inside Amazon. The tool surfaces data Amazon already exposes (BSR, review count, publication date, publisher, ASIN, categories) alongside derived metrics (estimated revenue, median BSR across the top 10 results, opportunity score out of 100), and combines them into a research dashboard that sits above the search results.

The tool's distinguishing feature is its **Book Type mode toggle** (Fiction / Non-Fiction / Low-Content). Each mode preset reconfigures every scoring threshold so that a coloring-book niche is judged by different rules than a romance niche. All thresholds remain editable in Settings; the mode toggle just changes the defaults.

This PRD builds on v1 (which was fiction-only). The major additions are the mode system, marketplace abstraction, expanded UI specification based on observed reference designs, and a clean Cursor-ready file structure.

---

## 2. The Book Type mode system

### 2.1 Why modes exist

Different KDP categories have fundamentally different commercial signatures:

- A fiction book at BSR 80,000 is selling well. A coloring book at BSR 80,000 is selling extremely well. A coloring book at BSR 250,000 is still selling acceptably.
- A romance debut with 50 reviews has very weak social proof. A puzzle book with 50 reviews is established.
- A non-fiction how-to book is often discoverable through one specific informational query and lives or dies on that query. A fantasy novel competes across dozens of trope-based searches.

A single threshold set can't represent all three. The mode toggle solves this by switching presets in a single click.

### 2.2 The three modes

**Fiction.** Novels, novellas, series fiction across all genres (romance, fantasy, mystery, thriller, historical, literary, etc.). Reviews matter heavily as social proof. Series read-through is the prize. Slower-moving market, higher review walls, lower BSRs at the top of categories. Examples of target keywords: "enemies to lovers fantasy romance", "cozy mystery village murder", "Tudor court mystery".

**Non-Fiction.** How-to, memoir, business, self-help, prescriptive guides, cookbooks. Reviews still matter but the bar is lower. Discoverability is often query-specific. Examples: "sourdough starter beginners", "ADHD productivity guide", "small business bookkeeping".

**Low-Content.** Coloring books, journals, planners, puzzle books, activity books, sketchbooks. Review walls are low; BSR floors are much higher (the entire low-content market sits at higher BSRs); visual style and category fit drive sales more than reviews. Fast-moving market. Examples: "bold and easy coloring book", "habit tracker journal", "sudoku large print".

### 2.3 Defaults matrix

All revenue figures are stored in both GBP and USD; the extension uses the one matching the current marketplace.

| Setting | Fiction | Non-Fiction | Low-Content |
|---|---|---|---|
| Target BSR (max) | 80,000 | 100,000 | 250,000 |
| Min books below target BSR (of top 5) | 2 | 2 | 3 |
| Ideal books below target BSR (of top 5) | 3 | 3 | 4 |
| Top-3 monthly revenue threshold | £800 / $1,000 | £500 / $625 | £150 / $200 |
| #1 review count (min) | 200 | 50 | 10 |
| #1 review count (max) | 2,000 | 1,000 | 300 |
| Median reviews across top 10 (healthy ceiling) | 500 | 300 | 100 |
| Recent winner publication window | 12 months | 9 months | 6 months |
| Recent winner BSR (must be below) | 80,000 | 100,000 | 250,000 |
| Min indie books in top 10 for "Indie Friendly" | 3 | 4 | 5 |

### 2.4 Mode-specific scoring weight overrides

The default scoring weights (Section 8) can be adjusted per mode. The shipped defaults:

| Scoring factor | Fiction | Non-Fiction | Low-Content |
|---|---|---|---|
| Demand depth (books below BSR target) | 30 | 30 | 35 |
| Top-3 revenue | 25 | 25 | 20 |
| Review wall (#1 book + median) | 20 | 18 | 12 |
| Indie accessibility | 10 | 12 | 15 |
| Recent market activity | 10 | 10 | 13 |
| Sales distribution | 5 | 5 | 5 |

Rationale: low-content cares less about review walls (most low-content buyers don't read reviews before buying a $7 coloring book) and more about indie accessibility (most low-content publishers are indie). Non-fiction weights sit between the two.

### 2.5 Mode persistence

The selected mode persists across sessions via `chrome.storage.local`. It does not change automatically based on the keyword or category - the user controls it. A future enhancement could suggest a mode based on the Amazon category breadcrumb of top results.

---

## 3. Marketplace support

### 3.1 Supported marketplaces at MVP

| Marketplace | Domain | Currency | BSR field name on page |
|---|---|---|---|
| Amazon UK | amazon.co.uk | GBP (£) | "Best Sellers Rank" |
| Amazon US | amazon.com | USD ($) | "Best Sellers Rank" |

### 3.2 Detection

Marketplace is auto-detected from the page URL on every search. The extension stores no global "current marketplace" - each saved keyword stores its own marketplace, currency, and search URL.

### 3.3 BSR comparability

BSR is per-marketplace. A UK BSR of 50,000 is not equivalent to a US BSR of 50,000 in volume terms (the US market is roughly 7-10x larger), but the thresholds in Section 2.3 are calibrated to be reasonable in both because BSR scales similarly within each marketplace's own size distribution.

### 3.4 Future marketplaces

Add by extending the marketplace registry in `marketplaces.ts`:

```typescript
type Marketplace = {
  id: 'uk' | 'us' | 'de' | 'ca' | 'au';
  domain: string;
  currency: 'GBP' | 'USD' | 'EUR' | 'CAD' | 'AUD';
  currencySymbol: string;
  bsrToSalesModel: BsrModel;
};
```

Out of scope for MVP: amazon.de, amazon.ca, amazon.com.au.

---

## 4. Target users

The primary user is a self-published or small-press KDP operator running one or more pen names across distinct categories, who needs to evaluate keyword opportunities faster than manual research allows. Example user profiles:

- A fiction author validating a series concept (Fiction mode)
- A non-fiction author scoping a how-to niche (Non-Fiction mode)
- A low-content publisher checking coloring book sub-niches (Low-Content mode)
- A multi-pen-name publisher researching across all three modes in the same week

The tool is genre-agnostic within each mode and is designed for solo operators, not teams.

---

## 5. Detailed UI/UX specification

This section is the major addition vs v1. Every UI surface is specified below with its layout, states, and behaviour. Reference screenshots from the observed comparable tool inform the design but the implementation is independent.

### 5.1 Browser action popup

Triggered by clicking the extension icon in the Chrome toolbar.

**Layout (top to bottom):**

1. **Header row.** Extension name on the left ("KDP Research" + version tag). Three-dot menu on the right that opens a small menu with: View saved keywords, Settings, Help, About.
2. **Master toggle row.** A pill-style toggle on the left labeled "Enabled" with the toggle itself; on the right, a status badge that reads either "Active here" (green dot) when on an Amazon search page in a supported marketplace, or "Not active" (grey dot) on any other page.
3. **Mode section.** Section label "MODE" in small caps. Two large square cards side by side:
   - **Research** card. Icon (a checkmark or magnifying glass). Title "Research". Subtitle: "Normal Amazon layout with added KDP signals."
   - **Focus** card. Icon (an "ad" badge with strikethrough). Title "Focus". Subtitle: "Dark mode that hides clutter and sponsored content."
   - The selected card has a colored border and filled background; the unselected card is muted.
4. **Book Type section.** Section label "BOOK TYPE" in small caps. Three pill buttons in a row: `Fiction` | `Non-Fiction` | `Low-Content`. The selected pill is highlighted. A subtle info icon next to the section label opens a tooltip explaining what each mode adjusts.
5. **Details Shown section.** Section label "DETAILS SHOWN" in small caps. Stacked toggle rows for each overlay element. Order:
   - Keyword Analysis (the top stat row on the search page)
   - BSR
   - Publication date
   - Categories
   - Ind. Published (indie/traditional flag)
   - ASIN
   - Review count
   - Estimated revenue per book
6. **Footer.** Small info row: "Available on search and author pages on amazon.co.uk and amazon.com."

**Visual style.** Rounded corners (12px on cards, 8px on toggle rows). Generous padding (16-20px on each section). Mode-aware: when Focus mode is active, the popup itself shifts to dark theme.

**Dimensions.** 380px wide, height responsive to content (typically 720-820px).

### 5.2 In-page Keyword Analysis panel

The headline feature on Amazon search pages. Renders at the top of the search results column, above the first listing.

**Layout:**

A wide horizontal card with the following sections from left to right:

1. **Header strip (top of card).** "Keyword Analysis" title on the left. Subtitle: "Top 10 results · updates as data loads". Info icon (i) on the far right that opens a tooltip explaining how the score is calculated for the current mode.
2. **Stat row.** Six stat cells, equal width, separated by thin vertical dividers:
   - **Results** - total number of search results (e.g. "193")
   - **Title Match** - format `X / Y`, where Y is the number of top results analyzed and X is the number of those whose title contains the exact search keyword (relevance check)
   - **Median BSR** - median BSR of the analyzed results
   - **Avg Revenue / Mo** - mean estimated monthly revenue across analyzed results, in marketplace currency
   - **Avg Price** - mean price across analyzed results
   - **Opportunity** - the score, rendered as a large number with "/100" subscript. Color-coded: red 0-39, orange 40-59, yellow 60-74, light green 75-84, bright green 85-100.
3. **Headline summary line.** Centered below the stat row, e.g. "Strong demand · low competition" or "Moderate demand · low competition · top 3 dominate sales". This is a plain-English distillation of the dominant flags. Color-coded: green for favourable, orange for mixed, red for poor.
4. **Flag chip row.** Below the headline. Each flag is a pill-shaped chip with an info icon. Green pills for positive flags, orange for warning flags, red for negative. Hovering each chip shows a tooltip explaining the flag with the actual numbers from this analysis (see Section 9 for tooltip copy).
5. **Action row (right side).** A "Save keyword" button (bookmark icon + text). Subtle, not loud.

**Loading state.** While data is being fetched (e.g. BSR requires product page hits if not in search results), each stat cell shows a skeleton shimmer. Flags appear progressively as data arrives. The subtitle reads "updates as data loads" until complete.

**Data sample sizes.** The panel uses different sample sizes per metric, reflecting what's parseable from search HTML vs what requires individual product page fetches:
- **First page of search results** (typically 16-25 listings): Title Match
- **Top 10 listings**: Avg Price, Median Reviews, Indie count
- **Top 5 listings** (configurable 3-5; requires product page fetch): Median BSR, Avg Revenue, Demand depth, Top-3 revenue, Recent Winner, Sustained Sellers

**Empty / error state.** If the page doesn't appear to be a book search, the panel doesn't render. If parsing fails, a single-line warning replaces the panel: "Couldn't read this search. Refresh, or report this query to help us improve."

**Toggle behaviour.** When the "Keyword Analysis" toggle in the popup is off, the entire panel hides but the per-listing overlays (Section 5.3) still render if their toggles are on.

### 5.3 Per-listing overlay

A compact data panel injected into each book result in the search list.

**Layout.** A horizontal strip below the title/author/price block, before the "Add to cart" or product description. Fields are shown only if their toggle is on:

```
BSR: #42,300  ·  Reviews: 684  ·  Published: Mar 2024
Publisher: Indie  ·  Category: Historical Mysteries
Est. revenue: £1,250/mo  ·  ASIN: B0XXXXXXXX
```

**Visual cues.** Each field is color-coded based on the active mode's thresholds:
- Green dot prefix when the value meets criteria
- Amber dot prefix when partial
- Red dot prefix when poor
- Grey dot prefix when unknown

**Density.** Single-row when all fields fit; wraps to two rows otherwise. Never expands beyond two rows. Long category paths truncate with ellipsis and full text on hover.

**Default field visibility.** All fields are visible by default, including Est. revenue. The popup's "Details Shown" toggles let users hide any field they don't want; choices persist across sessions.

**Pagination and lazy loading.** The overlay re-runs on Amazon's lazy-loaded results. The content script uses a MutationObserver on the results container.

### 5.4 Movable autocomplete panel

Activated when the user clicks into the Amazon search box. Displays Amazon's autocomplete suggestions (which the extension intercepts via a request listener or by replicating the same endpoint) in a structured panel.

**Layout.** A floating card, draggable by its header, with three sections:

1. **Header.** Title: "X suggestions for {keyword}". Close button (X) on the right.
2. **Expansions section.** Section label "EXPANSIONS". Pill chips for each suggestion, wrapping to multiple lines. Hover state: highlight + cursor change.
3. **Pre-phrase section.** Section label "PRE-PHRASE". Same pill chip layout.
4. **Before-and-other section** (optional, if data is available). Same layout.

**Behaviour.**
- Click a chip → open in a new tab. The extension's settings (mode, Focus, toggles) are preserved in the new tab.
- Right-click a chip → context menu with "Save keyword without opening", "Copy keyword", "Open in this tab".
- The panel position is remembered across sessions.
- The panel does not block the search results - it floats over the upper-right by default.

### 5.5 Saved Keywords drawer

Opened from the popup (three-dot menu → "View saved keywords") OR by clicking a tab in the popup. For MVP, treat as a panel inside the popup (no separate window).

**Layout.**

1. **Header.** Back arrow on left. Title "Saved Keywords". Saved count on right ("X saved").
2. **Scrollable list.** Each row contains:
   - **Score circle.** Large colored circle on the left showing the opportunity score (e.g. "77/100"). Same color coding as the main panel.
   - **Keyword text.** Truncated with ellipsis. Full text on hover.
   - **Metadata line.** Marketplace flag emoji + mode tag + date saved (e.g. "🇺🇸 Low-Content · 17 Apr 2026"). When the record has been re-analyzed, the line also shows "Last checked: {date}".
   - **Re-analyze button.** Refresh icon. Opens the saved search URL in a new tab, runs a fresh analysis, and updates the saved record (score, flags, headline summary, `lastAnalysedDate`). A toast confirms completion with the score delta, e.g. "Updated. Score 77 → 82". The original `savedDate` is preserved.
   - **Open button.** External-link icon. Opens the saved Amazon search URL in a new tab without triggering re-analysis.
   - **Delete button.** X icon. Confirms with a small inline prompt before deleting.
3. **Footer.**
   - "Clear all" link (with confirmation prompt).
   - "Export CSV" link.

**Sorting and filtering.** Top of list has a small dropdown: Sort by [Score / Date saved / Keyword A-Z]. Filter by [All / Fiction / Non-Fiction / Low-Content / UK / US].

**Empty state.** Bookmark icon, message "No saved keywords yet. Run a search and click Save keyword."

### 5.6 Settings page

Opened from the popup's three-dot menu. Renders as a full options page (Chrome's options UI), not inside the popup.

**Sections (vertical):**

1. **Default mode.** Radio buttons: Fiction / Non-Fiction / Low-Content. The mode that loads on each new Amazon search page.
2. **Default marketplace.** Radio: UK / US / Auto-detect (recommended). If the user pins UK and visits amazon.com, the extension still works but uses USD thresholds.
3. **Threshold overrides per mode.** Three collapsible cards (one per mode), each showing every threshold from Section 2.3 with an editable input. A "Reset to defaults" button per card.
4. **Revenue model.** Choose BSR-to-sales table: built-in v1 (default) or upload your own JSON. Future enhancement.
5. **Royalty assumption.** Slider 35% / 70% (default 70%).
6. **Kindle Unlimited assumption.** Toggle "Include estimated KU page reads in revenue" (default off for MVP).
7. **Display preferences.** Toggle "Use Focus mode by default", "Show estimated revenue per book", "Show ASIN", etc.
8. **Data.** Export all saved keywords (CSV / JSON). Import. Clear all saved keywords.
9. **About.** Version, link to documentation, link to feedback form.

---

## 6. Feature list

### 6.1 MVP must-have features

- Amazon UK and Amazon US search result parsing
- Three Book Type modes with full preset configuration
- In-page Keyword Analysis panel (Section 5.2)
- Per-listing overlay with togglable fields, all visible by default (Section 5.3)
- BSR extraction for top 5 results (configurable 3-5) via product page fetch with caching
- Review count, price, publication date, publisher type, ASIN, categories extraction (top 10 listings, from search HTML)
- Estimated monthly revenue per book (BSR-to-sales model)
- Opportunity score (0-100) with mode-specific weights
- Plain-English flags with hover tooltips
- "Strong demand · low competition" headline summary line
- Movable autocomplete panel (Section 5.4)
- Focus mode (dark theme, removes sponsored, removes left sidebar); Research mode is the default
- Save keyword feature with score, URL, mode, marketplace, date
- Saved Keywords drawer with score circles (Section 5.5)
- Re-analyze saved keywords to refresh data and update score (Section 5.5)
- Settings page with threshold overrides per mode (Section 5.6)
- CSV export of saved keywords

### 6.2 Out of scope for MVP

- Marketplaces other than UK and US
- Google Sheets / Notion / Airtable integration
- AI-generated niche briefs
- Longitudinal BSR tracking
- Series read-through modeling
- Cover analysis
- Review sentiment analysis
- Automatic mode suggestion based on category

### 6.3 Future enhancements (Phase 2+)

- Auto-detect mode from category breadcrumbs of top results
- Genre presets within Fiction mode (cozy mystery, epic fantasy, historical romance, etc.)
- Watchlist tracking (re-check saved keywords weekly)
- AI-generated market brief per saved keyword
- Box set / series detection
- Kindle Unlimited revenue inclusion

---

## 7. Default scoring engine

Inherits v1's six-factor structure with mode-specific weights from Section 2.4.

### 7.1 Demand depth score (default 30 pts; LC: 35)

Books in top 5 analyzed with BSR below the mode's threshold:

| Books below target BSR (of top 5) | Points (of 30) |
|---|---|
| 0 | 0 |
| 1 | 6 |
| 2 | 15 |
| 3 | 24 |
| 4 | 28 |
| 5 | 30 |

For Low-Content (35 pts max), scale proportionally: 0/7/18/28/33/35.

### 7.2 Top-3 revenue score (default 25 pts; LC: 20)

Top three titles each meet the mode's revenue threshold:

| Result | Points |
|---|---|
| All three meet threshold | full points |
| Two meet | 64% |
| One meets | 32% |
| None | 0 |

### 7.3 Review wall score (default 20 pts; NF: 18; LC: 12)

Uses both the #1 book's review count AND the median across top 10:

| Condition | Points |
|---|---|
| #1 in target range AND median below healthy ceiling | full points |
| #1 in target range but median above ceiling | 50% |
| #1 below min (unproven) | 40% |
| #1 above max (high wall) but median manageable | 30% |
| #1 above max AND median above ceiling | 15% |

### 7.4 Indie accessibility score (default 10 pts; NF: 12; LC: 15)

Indie books in top 10:

| Indie count | Points |
|---|---|
| 0 | 0 |
| 1-2 | 40% |
| 3-5 | 80% |
| 6+ | full points |

### 7.5 Recent activity score (default 10 pts; LC: 13)

Recent winners (published in mode's window + BSR below mode's threshold):

| Recent winners | Points |
|---|---|
| 0 | 0 |
| 1 | 60% |
| 2+ | full points |

### 7.6 Sales distribution score (default 5 pts, all modes)

| Pattern | Points |
|---|---|
| Demand spread across 4+ selling books | 5 |
| Demand mostly in top 3 | 2 |
| Demand mostly in one title | 0 |
| Unknown | 1 |

### 7.7 Score labels

| Score | Label | Color |
|---|---|---|
| 0-39 | Weak | red |
| 40-59 | Risky | orange |
| 60-74 | Watchlist | yellow |
| 75-84 | Promising | light green |
| 85-100 | Strong | bright green |

---

## 8. Flag definitions and tooltip copy

Every flag chip has an info icon. Hover/tap reveals the tooltip. Copy below uses placeholders `{N}`, `{BSR}` etc. that the engine fills in.

### 8.1 Demand flags

- **Strong Demand** (green): "{N} books have a BSR under {target}, meaning multiple titles are generating consistent sales - not just one outlier."
- **Consistent Demand** (green): "{N} books have a BSR under {target}. Multiple titles are selling steadily."
- **Weak Demand** (orange): "Only {N} books have a BSR under {target}. This niche may not have enough proven demand."

### 8.2 Competition flags

- **Low Competition** (green): "Top 3 titles are not overwhelmingly dominant. Sales are spread across multiple books."
- **Top 3 Dominate** (orange): "Top 3 books capture the majority of sales. Breaking in will be harder."
- **Single-title Market** (red): "One book dominates this niche. New entrants will struggle."

### 8.3 Review wall flags

- **Manageable Review Wall** (green): "#1 book has {N} reviews - within the {min}-{max} target range for {mode}."
- **High Review Wall** (orange): "Median reviews across top results is {N}. New books need significant social proof to compete."
- **Unproven Review Signal** (orange): "#1 book has only {N} reviews. Demand may be too weak or the niche may be underdeveloped."

### 8.4 Indie flags

- **Indie Friendly** (green): "{N} of the top results are independently published. Traditional publishers aren't dominating - self-publishers can win here."
- **Trad Dominated** (orange): "Traditional publishers dominate the top results. Breaking in as an indie will be harder."

### 8.5 Recency flags

- **Recent Winner** (green): "A book published in the last {window} months is actively selling. Proof that new entrants can break into this niche."
- **New Niche** (green): "{N} books published in the last {window} months are in the top results. This is a growing market with recent buyer interest."
- **Stale Market** (orange): "No recently-published books are succeeding in this niche. The market may be saturated by established titles."

### 8.6 Sustainability flags

- **No Sustained Sellers** (orange): "No books from 6-18 months ago are maintaining 100+ sales/mo. New entrants may get an initial spike but struggle to stay selling long-term."
- **Sustained Sellers Present** (green): "{N} books from over 6 months ago are still selling consistently. This niche has long-term commercial viability."

---

## 9. Data models (TypeScript)

```typescript
type Marketplace = 'uk' | 'us';
type BookType = 'fiction' | 'non-fiction' | 'low-content';
type PublisherType = 'indie' | 'traditional' | 'unknown';

interface BookResult {
  title: string;
  author: string;
  asin: string;
  searchPosition: number;
  bsr: number | null;
  reviewCount: number | null;
  starRating: number | null;
  price: number | null;
  currency: 'GBP' | 'USD';
  publicationDate: string | null; // ISO date
  publisher: string | null;
  publisherType: PublisherType;
  categories: string[];
  estimatedMonthlySales: number | null;
  estimatedMonthlyRevenue: number | null;
  productUrl: string;
  hasExactTitleMatch: boolean; // for the Title Match metric
}

interface KeywordAnalysis {
  keyword: string;
  marketplace: Marketplace;
  bookType: BookType;
  searchUrl: string;
  analysisDate: string; // ISO
  resultCount: number;
  titleMatchCount: number;
  titleMatchSampleSize: number;
  medianBsr: number | null;
  avgMonthlyRevenue: number | null;
  avgPrice: number | null;
  opportunityScore: number;
  scoreLabel: 'Weak' | 'Risky' | 'Watchlist' | 'Promising' | 'Strong';
  headlineSummary: string; // e.g. "Strong demand · low competition"
  flags: Flag[];
  bookResults: BookResult[];
  thresholdsUsed: ThresholdSet; // snapshot, in case user changes settings later
}

interface Flag {
  id: string;
  label: string;
  tone: 'positive' | 'warning' | 'negative';
  tooltip: string;
}

interface SavedKeyword {
  id: string;
  keyword: string;
  marketplace: Marketplace;
  bookType: BookType;
  searchUrl: string;
  savedDate: string;
  opportunityScore: number;
  scoreLabel: string;
  headlineSummary: string;
  flags: Flag[];
  notes: string;
  tags: string[];
  lastAnalysedDate: string;
}

interface ThresholdSet {
  targetBsr: number;
  minBooksBelowTargetBsr: number;
  idealBooksBelowTargetBsr: number;
  topThreeRevenueThresholdGbp: number;
  topThreeRevenueThresholdUsd: number;
  reviewCountMin: number;
  reviewCountMax: number;
  medianReviewsHealthyCeiling: number;
  recentWinnerMonths: number;
  recentWinnerBsrThreshold: number;
  minIndieCount: number;
}

interface UserSettings {
  defaultMode: BookType;
  defaultMarketplace: Marketplace | 'auto';
  thresholds: Record<BookType, ThresholdSet>;
  scoringWeights: Record<BookType, ScoringWeights>;
  royaltyAssumption: 0.35 | 0.70;
  includeKuPageReads: boolean;
  focusModeByDefault: boolean;
  fieldVisibility: Record<string, boolean>;
}
```

---

## 10. Technical architecture

### 10.1 File structure (Cursor-ready)

```
/kdp-research-extension
  /src
    /background
      service-worker.ts
    /content
      content-script.ts
      keyword-analysis-panel.ts
      listing-overlay.ts
      autocomplete-panel.ts
      focus-mode.ts
    /popup
      popup.html
      popup.tsx        // React + TypeScript
      popup.css
    /options
      options.html
      options.tsx
      options.css
    /lib
      amazon-parser.ts       // marketplace-aware DOM parsing
      marketplaces.ts        // registry of supported markets
      modes.ts               // book type mode presets
      scoring.ts             // opportunity score engine
      flags.ts               // flag generation logic
      revenue-estimator.ts   // BSR-to-sales tables
      storage.ts             // chrome.storage wrapper
      types.ts               // shared TS interfaces
    /assets
      icons/
      styles/
  /public
    manifest.json
  /tests
    parser.test.ts
    scoring.test.ts
    flags.test.ts
  /docs
    PRD.md (this file)
    threshold-tuning.md
    parser-fallbacks.md
  tsconfig.json
  package.json
  vite.config.ts          // recommended bundler for MV3 + TS + React
  README.md
```

### 10.2 Manifest V3 essentials

```json
{
  "manifest_version": 3,
  "name": "KDP Research Assistant",
  "version": "0.1.0",
  "permissions": ["storage", "activeTab", "scripting"],
  "host_permissions": [
    "https://www.amazon.co.uk/*",
    "https://www.amazon.com/*"
  ],
  "action": { "default_popup": "popup.html" },
  "options_page": "options.html",
  "background": { "service_worker": "service-worker.js" },
  "content_scripts": [{
    "matches": [
      "https://www.amazon.co.uk/s*",
      "https://www.amazon.co.uk/*/dp/*",
      "https://www.amazon.com/s*",
      "https://www.amazon.com/*/dp/*"
    ],
    "js": ["content-script.js"],
    "css": ["content.css"]
  }]
}
```

### 10.3 Recommended stack

- **Language:** TypeScript (strict mode)
- **UI framework:** React 18 for popup and options page (vanilla DOM for content scripts to avoid React bundle weight in injected scripts)
- **Bundler:** Vite with the `@crxjs/vite-plugin` plugin (gives hot reload for MV3)
- **Styling:** Tailwind CSS or CSS Modules (Cursor handles both well)
- **State storage:** `chrome.storage.local` wrapped in a typed module
- **Testing:** Vitest for unit tests on the parser and scoring engine

### 10.4 Parsing strategy

Amazon's DOM changes often. The parser must be resilient:

- Define every selector with at least two fallbacks
- Wrap each field extraction in try/catch that returns `null` on failure
- Log parse failures to the service worker for later diagnosis (no telemetry sent off-device for MVP)
- Use semantic data attributes (`data-asin` for ASINs, `data-component-type` for result rows) where available - these are more stable than visual selectors

### 10.5 BSR fetching

BSR is rarely in search result HTML. The extension must visit each product page to extract it. Strategy:

1. **Sample size: top 5 results by default** (configurable 3-5 in Settings). Limiting the sample reduces request volume against Amazon and speeds up the analysis. The user can tune this if they want broader coverage.
2. For each of the top 5 result rows, queue a product page fetch with a polite delay (suggest 500ms-1s between fetches, configurable)
3. Use `fetch()` from the content script (Amazon doesn't gate same-origin fetches)
4. Cache BSR per ASIN with a 24h TTL in `chrome.storage.local` to avoid re-fetching when the same book reappears in another search
5. Show progressive UI updates as each book's BSR loads

BSR-dependent metrics (Median BSR, Demand depth, Avg Revenue/Mo, Top-3 revenue, Recent Winner, Sustained Sellers) all operate on this top 5 sample. Search-HTML-only metrics (Title Match, Avg Price, Median Reviews, Indie count) use a larger sample without extra fetches.

This BSR fetching is the most fragile part of the system. The PRD acknowledges that Amazon may rate-limit or block this if it scales aggressively (see Section 11). The top-5 default is a conservative starting point.

---

## 11. Risks and mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| Amazon DOM changes break the parser | High | Modular parser with fallback selectors, fast iteration loop |
| Amazon rate-limits product page fetches | High | Conservative delays, BSR caching, user-configurable fetch concurrency |
| BSR-to-sales estimates are approximate | Medium | Clearly label revenue as estimated, allow user to swap models |
| Amazon Terms of Service compliance | High | No scraping at scale, no off-device data transmission, only fetches pages the user is already viewing or their results |
| Marketplace detection edge cases (smile.amazon, /gp/ URLs, redirects) | Medium | Normalize URL in a single function, test against fixtures |
| Tab opening reverts Focus mode and toggles (observed bug in comparable tool) | Medium | Persist mode and toggles in `chrome.storage` not in-page state; re-inject on every page load |
| Publication date parsing (multiple formats across UK/US/edition listings) | Medium | Use a date-parsing library (chrono-node) with fallbacks |

---

## 12. Build phases (Cursor-friendly slicing)

Each phase is shippable on its own; don't move to the next until the current is stable.

### Phase 1 - Foundation
- Extension scaffolding (Vite + TS + React + MV3)
- Manifest with host permissions for both marketplaces
- Popup UI with master toggle, mode cards, book type pills, details toggles
- Settings page scaffold (visible but not yet wired)
- `chrome.storage` wrapper with typed setters/getters
- Marketplace detection from URL

### Phase 2 - Search page parsing
- Content script that detects search pages
- Per-listing overlay with title, ASIN, price, review count, publication date, publisher type
- Field toggles wire through from popup
- No BSR yet (just what's in the search HTML)

### Phase 3 - BSR and revenue
- Product page fetcher with polite delays and per-ASIN caching
- BSR extraction from product pages
- BSR-to-sales model (one table per marketplace)
- Estimated monthly revenue per listing
- Revenue field in per-listing overlay

### Phase 4 - Keyword Analysis panel
- Top-of-page Keyword Analysis stat row
- Median BSR, Avg Revenue, Avg Price, Title Match calculations
- Opportunity score engine with mode-specific weights
- Plain-English flag generation
- Headline summary line
- Hover tooltips on every flag

### Phase 5 - Save and manage keywords
- Save keyword button on the Keyword Analysis panel
- Saved Keywords drawer in popup with score circles
- Re-analyze button per saved row (opens search URL, runs fresh analysis, updates record, toast with score delta)
- Sort and filter
- Delete and clear-all flows

### Phase 6 - Focus mode and autocomplete
- Focus mode dark theme + sponsored content hiding + sidebar removal
- Movable autocomplete panel
- Click-suggestion-to-open-new-tab with settings preserved
- Right-click context menu on suggestions

### Phase 7 - Settings page complete
- Mode-specific threshold overrides
- Default mode and marketplace settings
- Currency and royalty assumptions
- CSV export of saved keywords
- Reset to defaults per mode

---

## 13. Acceptance criteria

### 13.1 Keyword Analysis acceptance

Given the user searches Amazon UK or US for a keyword in any of the three modes, when the extension is enabled, then it should:
- Detect the keyword from the search URL or input field
- Detect the marketplace from the URL
- Parse the top 10 visible results from search HTML for non-BSR metrics
- Fetch product pages for the top 5 results to extract BSR (or fewer if configured)
- Display the stat row (Results, Title Match, Median BSR, Avg Revenue, Avg Price, Opportunity)
- Display the headline summary line
- Display at least 3 flag chips
- Calculate the opportunity score using the active mode's weights

### 13.2 Mode switching acceptance

Given the user changes the Book Type mode in the popup, when they return to the Amazon search page, then:
- The Keyword Analysis panel re-renders with the new mode's thresholds
- The opportunity score recalculates
- The flag chips update to reflect the new mode's flag thresholds
- The per-listing overlay color-coding updates

### 13.3 Marketplace switching acceptance

Given the user navigates from amazon.co.uk to amazon.com (or vice versa), when the new search page loads, then:
- The marketplace is detected automatically
- Currency switches in all revenue displays
- BSR-to-sales model switches to the marketplace-specific version
- The Keyword Analysis panel re-renders with the correct currency

### 13.4 Save keyword acceptance

Given a keyword has been analyzed, when the user clicks Save keyword, then:
- The keyword, marketplace, book type, search URL, score, headline summary, and flags are stored
- The saved keyword appears in the Saved Keywords drawer with the correct score circle color
- The keyword can be reopened in a new tab via the open button
- The keyword can be deleted with a confirmation prompt

### 13.4a Re-analyze acceptance

Given a saved keyword exists, when the user clicks the Re-analyze button on its row, then:
- A new tab opens at the saved search URL
- A fresh analysis runs automatically in that tab using current settings
- On completion, the saved record updates with the new score, flags, headline summary, and `lastAnalysedDate`
- The original `savedDate` is preserved
- A toast notification appears showing the score change, e.g. "Updated. Score 77 → 82"
- If the re-analysis fails (network error, parser failure), the saved record is unchanged and the toast reads "Re-analysis failed. Try again."

### 13.5 Settings acceptance

Given the user opens Settings and edits a threshold for a specific mode, when they save, then:
- The new threshold is persisted across sessions
- Future analyses in that mode use the new threshold
- The reset-to-defaults button restores the original value
- Settings for one mode do not affect the other two modes

### 13.6 Export acceptance

Given the user has saved keywords, when they click Export CSV, then:
- A CSV file is generated containing: keyword, marketplace, book type, score, label, headline summary, flags (semicolon-separated), search URL, date saved, notes
- The file downloads with the name `kdp-keywords-{YYYY-MM-DD}.csv`
- Existing saved keywords are not modified by the export

---

## 14. Resolved decisions

The following decisions were confirmed during PRD review:

1. **Title Match interpretation.** Confirmed: of the first page of search results, count how many titles contain the exact search keyword (case-insensitive, ignoring articles). Used as a relevance check.

2. **Non-Fiction mode defaults.** Confirmed: BSR <100k, £500/$625 revenue threshold, 50-1,000 reviews on the #1 book.

3. **Score weight differentiation.** Confirmed: weights shift per mode per Section 2.4. Low-Content cares more about indie accessibility and demand depth, less about review walls. Non-Fiction sits between Fiction and Low-Content.

4. **BSR fetching scope.** Decided: top 5 results by default (configurable 3-5 in Settings). All BSR-dependent metrics use this sample. Non-BSR metrics use the larger top 10 or first-page samples from search HTML.

5. **Save Keyword granularity.** Decided: a Re-analyze button on each saved keyword row refreshes the record with a fresh analysis. The original `savedDate` is preserved; only `lastAnalysedDate`, score, flags, and headline summary update. A toast confirms with score delta.

6. **Focus mode default.** Decided: Research mode is the default for new users. Focus mode is opt-in via the popup or pinnable as default in Settings.

7. **Sustained sellers definition.** Confirmed: books published 6-18 months ago that still maintain a BSR below the mode's threshold.

8. **Per-listing revenue display.** Decided: Est. revenue is shown by default in the per-listing overlay alongside all other fields. The popup's "Details Shown" toggles can hide it (and any other field) per user preference.

---

## 15. Glossary

- **BSR**: Best Sellers Rank. Lower is better (BSR #1 is the top selling book in its category).
- **Indie**: Independently published, i.e. the publisher field reads "Independently published" or the author's own imprint.
- **KU**: Kindle Unlimited.
- **Median BSR**: The middle BSR value across the analyzed results, less skewed by outliers than the mean.
- **Mode** (in this PRD): The Book Type preset (Fiction / Non-Fiction / Low-Content) that determines all thresholds.
- **Recent winner**: A book published within the mode's recency window that has a BSR below the mode's threshold.
- **Sustained seller**: A book published 6-18 months ago that still maintains a BSR below the mode's threshold.
- **Title Match**: Count of top results whose title contains the exact search keyword. Used as a relevance check.
