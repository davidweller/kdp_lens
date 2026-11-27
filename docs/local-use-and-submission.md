# Local use and submission tutorial

This tutorial explains how to run KDP Research Assistant locally as an unpacked Chrome extension, test the main user flows, and prepare a production package for store submission.

## What the extension does

KDP Research Assistant is a Chrome extension for Amazon book research. On supported Amazon UK and US search pages, it adds:

- A keyword analysis panel above the search results.
- Per-book overlays with BSR, reviews, publication date, categories, ASIN, publisher type, and estimated revenue.
- Research and Focus display modes.
- Fiction, Non-Fiction, and Low-Content book type presets.
- A suggestions panel by the search box, a sortable table of every book on the page, and a KDP keyword slots builder.
- Saved keywords with score history, notes and CSV export; JSON import and export in settings.

Supported marketplaces at MVP:

- `https://www.amazon.co.uk`
- `https://www.amazon.com`

## Local setup

### 1. Install dependencies

From the project root:

```bash
npm install
```

### 2. Generate extension icons

The manifest expects icon files in `src/assets/icons`. They are generated from `icon.png` at the project root and committed; rerun this only if `icon.png` changes:

```bash
node scripts/generate-icons.mjs
```



### 3. Start the development build

```bash
npm run dev
```

Vite writes the extension build to `dist`.

### 4. Load the extension in Chrome

1. Open Chrome.
2. Go to `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select the project's `dist` folder.
6. Pin **KDP Research** to the toolbar if you want quick access to the popup.

When you change code during development, Chrome may need a manual reload from `chrome://extensions` before the newest content script runs on Amazon pages.

## Using the extension locally

### 1. Open a supported Amazon search page

Go to a book search page on Amazon UK or US, for example:

- `https://www.amazon.co.uk/s?k=cozy+mystery+books`
- `https://www.amazon.com/s?k=low+content+coloring+book`

The extension only runs on supported Amazon search and product URLs. If the popup says **Not active**, check that the current tab is an Amazon UK or US search page and that the extension is enabled.

### 2. Choose the working mode

Open the extension popup from the Chrome toolbar.

- Keep **Enabled** turned on.
- Use **Research** for the normal Amazon layout with research overlays.
- Use **Focus** to hide clutter and sponsored content while applying a darker research view.

### 3. Choose the book type

In the popup, select the preset that best matches the niche:

- **Fiction** for novels, series fiction, romance, mystery, fantasy, thriller, and similar searches.
- **Non-Fiction** for how-to, business, memoir, self-help, cookbooks, and practical guides.
- **Low-Content** for coloring books, journals, planners, puzzle books, and activity books.

The selected book type changes the scoring thresholds behind the opportunity score.

### 4. Read the keyword analysis panel

On the Amazon search results page, the panel above the results shows:

- **Results**: the parsed search result count or local result sample.
- **Title Match**: how many visible results closely match the searched phrase.
- **Median BSR**: the median Best Sellers Rank from the sampled books.
- **Avg Revenue / Mo**: estimated monthly revenue for the sampled books.
- **Avg Price**: average visible list price.
- **Opportunity**: score from 0 to 100 based on demand, revenue, reviews, indie access, recent activity, and sales distribution.

Some BSR values are fetched from product pages after the first render, so the panel may update for a short time after the page loads.

### 5. Use the per-book overlays

Each supported result can show research details such as BSR, ASIN, publication date, categories, review count, publisher type, and estimated monthly revenue.

If a field is not useful for the current task, turn it off in the popup under **Customise what's shown**. The preference is stored locally in Chrome.

### 6. Save and export keywords

Click **Save keyword** in the analysis panel to store the current keyword and score.

To review saved keywords:

1. Open the popup.
2. Click **Saved (N)**.
3. Search, sort, filter, reopen, re-analyse, add notes, export or delete saved entries.

CSV export is available from the saved keyword view. JSON export/import is available from the settings page.

### 7. Configure settings

Open **Settings** from the popup menu or Chrome's extension details page.

Useful settings include:

- Default book type mode.
- Default marketplace preference.
- Threshold overrides for each book type.
- Royalty assumption.
- BSR sample size.
- Delay between BSR fetches.
- Saved keyword export/import/clear.

## Local testing checklist

Before preparing a submission build, test these flows locally. `npm run smoke` runs all of them except the toolbar-popup status against a live Amazon search in headless Chromium (about 2 minutes) and prints PASS or FAIL for each:

- `npm run typecheck` and `npm test` pass.
- `npm run build` completes without errors.
- The extension loads from `dist` in `chrome://extensions`.
- The popup opens and shows the correct **Active here** status on Amazon UK and US search pages.
- Research mode renders overlays without breaking the Amazon page layout.
- Focus mode can be toggled on and off.
- Fiction, Non-Fiction, and Low-Content modes change the opportunity score behavior.
- BSR data loads for the configured sample size.
- **Save keyword** stores a keyword.
- Saved keyword CSV export downloads a valid file.
- Settings changes persist after closing and reopening Chrome.
- The extension handles unsupported pages by showing **Not active** rather than injecting UI.

## Prepare a production build

### 1. Update release metadata

Before building for submission, confirm:

- `manifest.config.ts` has the intended `name`, `version`, and `description`.
- The version number is higher than the previous submitted version.
- `package.json` version matches the release if you are keeping package and extension versions aligned.
- `src/assets/icons` holds the `16x16`, `48x48` and `128x128` icons generated from `icon.png`.

### 2. Run tests

```bash
npm test
```

Fix any failing tests before packaging.

### 3. Create the production build

```bash
npm run build
```

This creates the production extension in `dist`.

### 4. Smoke test the production build

1. Go to `chrome://extensions`.
2. Remove or disable the development copy if needed.
3. Click **Load unpacked**.
4. Select the newly built `dist` folder.
5. Test the checklist above against this production build.

### 5. Inspect the final `dist` folder

Confirm `dist` contains:

- `manifest.json`
- popup and options HTML/assets
- content script and background service worker assets
- final icon files

Do not include source files, local logs, `.env` files, debug files, or development-only artifacts in the submission zip.

### 6. Zip the contents of `dist`

Zip the files inside `dist`, not the parent project folder. The zip root should contain `manifest.json` directly.

On Windows PowerShell:

```powershell
Compress-Archive -Path .\dist\* -DestinationPath .\kdp-research-assistant.zip -Force
```

If you inspect the zip, the structure should look like:

```text
manifest.json
assets/...
src/...
```

The exact asset filenames may differ because Vite fingerprints production files.

## Chrome Web Store submission notes

Use the Chrome Web Store Developer Dashboard to create or update the listing.

Listing copy, permission justifications, data-use answers, the privacy policy and five 1280×800 screenshots are in `docs/store/` (`npm run store:screenshots` remakes the screenshots). Prepare the listing materials before upload:

- Extension zip from the production `dist` build.
- Final extension name and short description.
- Detailed description explaining that the extension overlays KDP research signals on Amazon UK and US book search pages.
- Screenshots showing the popup, keyword analysis panel, overlays, settings page, and Focus mode.
- Final 128x128 icon and any required promotional images.
- Privacy policy URL if required by the permissions or data handling declaration.

Permission notes for review:

- `storage` is used for settings, cached research data, saved keywords, and local user preferences.
- `activeTab` lets the popup read the current tab's address to say whether it is an Amazon search.
- Host permissions are limited to Amazon UK and US pages and their search-suggestion endpoints (`completion.amazon.co.uk`, `completion.amazon.com`). They also let the service worker message open Amazon tabs, so no `tabs` permission is needed.
- Since 0.2.0 the extension no longer asks for `tabs` or `scripting`, so Chrome shows no "Read your browsing history" warning at install.

Data handling notes:

- Saved keywords and settings are stored locally in Chrome extension storage.
- The extension fetches Amazon product pages to read public book metadata such as BSR, categories, and publisher information.
- Do not claim official Amazon or KDP affiliation unless that has been approved separately.

## Common troubleshooting

### The popup says Not active

Open a supported Amazon UK or US search URL. Product pages and unsupported domains will not show the full search analysis panel.

### Nothing appears on the Amazon page

Reload the Amazon tab, then reload the extension from `chrome://extensions`. Also confirm the popup **Enabled** toggle is on.

### BSR values do not load

Amazon may throttle, block, or change page markup. Try reducing the BSR sample size or increasing the fetch delay in settings, then reload the search page.

### Chrome rejects the upload

Confirm the zip root contains `manifest.json`, the extension version has been incremented, final icons exist at the required sizes, and no local-only files were included.
