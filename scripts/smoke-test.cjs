// Production smoke test: docs/local-use-and-submission.md "Local testing checklist".
// Run with `npm run smoke` after `npm run build`. Needs network access to Amazon; headless Chromium loads dist/ unpacked.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');

const EXT = path.resolve(__dirname, '..', 'dist');
const OUT = path.join(os.tmpdir(), 'kdp-smoke-output');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch {} await wait(500); }
  return null;
}

(async () => {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdp-smoke-'));
  const launch = () => chromium.launchPersistentContext(userDir, {
    channel: 'chromium', headless: true, viewport: { width: 1400, height: 1000 }, locale: 'en-GB', acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let ctx = await launch();
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  check('extension loads from dist', Boolean(id));
  await wait(1500);
  check('welcome page opens on install', ctx.pages().some((p) => p.url().includes('welcome')));

  const popupUrl = `chrome-extension://${id}/src/popup/popup.html`;
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 400, height: 600 });
  await popup.goto(popupUrl); await wait(800);
  const popupText = await popup.innerText('body');
  check('popup shows version 0.2.0', popupText.includes('v0.2.0'));
  check('popup shows Not active off Amazon', popupText.includes('Not active'));
  check('popup fits 600 px', (await popup.evaluate(() => document.body.scrollHeight)) <= 600);

  // Unsupported page: no UI injected.
  const other = await ctx.newPage();
  await other.goto('https://www.amazon.co.uk/gp/help/customer/display.html', { waitUntil: 'domcontentloaded' }).catch(() => {});
  await wait(3000);
  check('no panel on a non-search Amazon page', (await other.locator('#kdp-keyword-analysis-panel').count()) === 0);
  await other.close();

  for (const [mp, url] of [
    ['UK', 'https://www.amazon.co.uk/s?k=cosy+mystery&i=stripbooks'],
    ['US', 'https://www.amazon.com/s?k=low+content+coloring+book&i=stripbooks'],
  ]) {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.locator('#sp-cc-accept').click({ timeout: 3000 }).catch(() => {});
    const panel = page.locator('#kdp-keyword-analysis-panel');
    const complete = await waitFor(async () => (await panel.innerText()).includes('Complete'), 45000);
    check(`${mp}: panel renders and completes`, Boolean(complete));
    const strips = await page.locator('.kdp-overlay').count();
    check(`${mp}: book strips render`, strips > 5, `${strips} strips`);
    const withBsr = await page.locator('.kdp-overlay').evaluateAll((els) => els.filter((e) => /BSR: #/.test(e.textContent)).length);
    check(`${mp}: BSR loads from product pages`, withBsr >= 3, `${withBsr} with BSR`);
    const layoutOk = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(`${mp}: no horizontal overflow`, layoutOk);
    await page.screenshot({ path: path.join(OUT, `${mp}-search.png`) });

    if (mp === 'UK') {
      // Book type switch changes the score behaviour.
      const score = async () => (await page.locator('#kdp-keyword-analysis-panel').innerText()).match(/(\d+)\s*\/100/)?.[1];
      const before = await score();
      await page.getByRole('button', { name: 'Low-Content' }).first().click();
      const after = await waitFor(async () => { const s = await score(); return s && s !== before ? s : null; }, 10000);
      check('book type switch re-scores', Boolean(after), `${before} -> ${after}`);
      await page.getByRole('button', { name: 'Fiction' }).first().click();
      await wait(1500);

      // Focus mode on and off from the popup.
      await popup.getByRole('button', { name: /Focus/ }).first().click();
      const focusOn = await waitFor(() => page.evaluate(() => document.body.classList.contains('kdp-focus-mode')), 8000);
      check('focus mode turns on', Boolean(focusOn));
      await page.screenshot({ path: path.join(OUT, 'UK-focus.png') });
      await popup.getByRole('button', { name: /Research/ }).first().click();
      const focusOff = await waitFor(() => page.evaluate(() => !document.body.classList.contains('kdp-focus-mode')), 8000);
      check('focus mode turns off', Boolean(focusOff));

      // Save keyword.
      await page.locator('.kdp-save-btn').first().click();
      await wait(1500);
      await popup.goto(popupUrl); await wait(800);
      check('save keyword stores it', (await popup.innerText('body')).includes('Saved (1)'));

      // CSV export.
      await popup.getByRole('button', { name: /Saved keywords/ }).click();
      await wait(500);
      const [download] = await Promise.all([
        popup.waitForEvent('download', { timeout: 8000 }).catch(() => null),
        popup.getByRole('button', { name: /Export CSV/ }).click(),
      ]);
      let csvOk = false; let csvHead = '';
      if (download) {
        const file = path.join(OUT, 'export.csv');
        await download.saveAs(file);
        const csv = fs.readFileSync(file, 'utf8');
        csvHead = csv.split('\n')[0].slice(0, 60);
        csvOk = csv.split('\n').length >= 2 && csv.includes('cosy mystery');
      }
      check('saved keywords export to CSV', csvOk, csvHead);
    }
    await page.close();
  }

  // Settings persist across a browser restart.
  const opts = await ctx.newPage();
  await opts.goto(`chrome-extension://${id}/src/options/options.html`); await wait(800);
  const sample = opts.getByLabel(/sample size/i).first();
  let persisted = false;
  if (await sample.count()) {
    await sample.fill('4'); await sample.blur(); await wait(800);
    await ctx.close();
    ctx = await launch();
    const o2 = await ctx.newPage();
    await o2.goto(`chrome-extension://${id}/src/options/options.html`); await wait(1000);
    persisted = (await o2.getByLabel(/sample size/i).first().inputValue()) === '4';
  }
  check('settings persist after restarting Chrome', persisted);
  await ctx.close();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} of ${results.length} checks passed`);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  console.log('Screenshots and the CSV are in ' + OUT);
  if (failed.length) process.exitCode = 1;
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
