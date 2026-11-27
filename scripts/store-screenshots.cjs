// Chrome Web Store screenshots (1280x800) from a live amazon.co.uk search.
// Run with `npm run store:screenshots` after `npm run build`; writes docs/store/.
const { chromium } = require('playwright');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const os = require('os');

const EXT = path.resolve(__dirname, '..', 'dist');
const OUT = path.resolve(__dirname, '..', 'docs', 'store');
const SIZE = { width: 1280, height: 800 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

async function waitFor(fn, ms = 45000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { if (await fn()) return true; } catch {} await wait(500); }
  return false;
}

(async () => {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdp-store-'));
  const ctx = await chromium.launchPersistentContext(userDir, {
    channel: 'chromium', headless: true, viewport: SIZE, locale: 'en-GB',
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  await wait(1500);
  for (const p of ctx.pages()) if (p.url().includes('welcome')) await p.close();

  const page = await ctx.newPage();
  await page.goto('https://www.amazon.co.uk/s?k=cosy+mystery&i=stripbooks', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('#sp-cc-accept').click({ timeout: 3000 }).catch(() => {});
  await waitFor(async () => (await page.locator('#kdp-keyword-analysis-panel').innerText()).includes('Complete'));
  await wait(8000); // let the strips below the fold fill in

  // 1. Keyword analysis panel with the score breakdown open.
  await page.getByText(/^Why \d+\?$/).first().click().catch(() => {});
  await wait(500);
  await page.locator('#kdp-keyword-analysis-panel').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -120));
  await page.screenshot({ path: path.join(OUT, '1-keyword-analysis.png') });
  await page.getByText('Hide score breakdown').first().click().catch(() => {});

  // 2. Book strips with the link-out menu open.
  // A book whose details have all loaded, scrolled so its strip sits mid-screen.
  const strip = page.locator('.kdp-overlay').filter({ hasText: 'BSR: #' }).filter({ hasText: 'Publisher: ' }).filter({ hasText: 'Category: ' }).first();
  await strip.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 330));
  await wait(300);
  await strip.locator('.kdp-book-menu-btn').click();
  await wait(400);
  await page.screenshot({ path: path.join(OUT, '2-book-signals.png') });
  await page.mouse.click(5, 790);

  // 3. Results table.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('.kdp-table-toggle').click();
  await wait(1500);
  await page.locator('.kdp-results-table, [class*="results-table"]').first().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -80));
  await page.screenshot({ path: path.join(OUT, '3-results-table.png') });
  await page.locator('.kdp-table-toggle').click();

  // 4. Suggestions panel.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('#twotabsearchtextbox').click();
  await waitFor(async () => (await page.locator('.kdp-chip-main').count()) > 0, 10000);
  await page.keyboard.press('Escape').catch(() => {});
  await wait(300);
  await page.screenshot({ path: path.join(OUT, '4-keyword-suggestions.png') });
  await page.mouse.click(5, 790);

  // 5. Popup main view beside the saved list.
  await page.locator('.kdp-save-btn').first().click();
  await wait(1500);
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 380, height: 600 });
  const popupUrl = `chrome-extension://${id}/src/popup/popup.html`;
  await popup.goto(popupUrl);
  await wait(800);
  const main = await popup.screenshot();
  await popup.getByRole('button', { name: /Saved keywords/ }).click();
  await wait(800);
  const saved = await popup.screenshot({ clip: { x: 0, y: 0, width: 380, height: 420 } });
  const gap = 48;
  const left = Math.round((SIZE.width - 380 * 2 - gap) / 2);
  await sharp({ create: { ...SIZE, channels: 3, background: '#eef2f7' } })
    .composite([
      { input: main, left, top: 100 },
      { input: saved, left: left + 380 + gap, top: 100 },
    ])
    .png()
    .toFile(path.join(OUT, '5-popup-and-saved-keywords.png'));

  await ctx.close();
  console.log('Wrote', fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).join(', '));
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
