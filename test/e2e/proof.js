// End-to-end proof that the release package installs into Chrome and works.
//
// 1. Packs the release zip (the file uploaded to the Chrome Web Store) and
//    unzips it, so the proof runs against the shipped artifact.
// 2. Installs it into a fresh Chrome profile and checks Chrome lists it as
//    installed and enabled (screenshot of chrome://extensions).
// 3. Opens a sample article over http, opens the extension's real toolbar
//    popup, and changes every setting by clicking the popup's own controls.
//    After each change it asserts the rendered article and screenshots it.
// 4. Relaunches Chrome on the same profile and checks the saved settings
//    are applied again on a fresh page load.
//
//   pnpm proof                 # builds and packs first, then runs
//   node test/e2e/proof.js     # reuse an existing build/dyslexia-friendly.zip
//
// Output: .claude/screenshots/e2e-proof-<timestamp>/ (PNGs, proof.mp4 in
// H.264, report.json). Set PROOF_OUT to write elsewhere, HEADLESS=false to
// watch. Exits non-zero if any check fails or a page throws.
//
// Limits: Chrome only accepts store-signed .crx files from the Web Store
// itself, so the zip is installed unpacked, the same as "Load unpacked" in
// developer mode. Everything after installation runs the shipped code.

import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { isDeepStrictEqual } from 'util';
import puppeteer from 'puppeteer';
import ffmpegPath from 'ffmpeg-static';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const zipPath = path.join(root, 'build/dyslexia-friendly.zip');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir =
  process.env.PROOF_OUT ||
  path.join(root, '.claude/screenshots', `e2e-proof-${stamp}`);
const headless = process.env.HEADLESS !== 'false';

const ARTICLE = `<!doctype html><html><head><meta charset="utf-8">
<title>Proof article</title>
<style>
  body { font-family: Georgia, serif; background: #ffffff; color: #222222;
         max-width: 760px; margin: 40px auto; padding: 0 24px; line-height: 1.6; }
  h1 { font-size: 2.125rem; }
  p { font-size: 1.125rem; }
</style></head><body>
<h1>Reading on the web</h1>
<p id="p1">Dyslexia affects how people read and process written language. Small
changes, like a heavier-bottomed typeface, a softer background or a guide that
follows the line being read, can make long passages much easier to follow.</p>
<p>This page is a fixture for the Dyslexia Friendly extension's end-to-end
proof run. Each step changes one setting in the popup and checks the page.</p>
<p>The quick brown fox jumps over the lazy dog. Pack my box with five dozen
liquor jugs. How vexingly quick daft zebras jump. Sphinx of black quartz,
judge my vow.</p>
</body></html>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const pageErrors = [];
const record = (step, ok, observed) => {
  results.push({ step, ok: Boolean(ok), observed });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}`);
};

if (!fs.existsSync(zipPath)) {
  console.error(`No package at ${zipPath}. Run "pnpm build && pnpm package".`);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'df-proof-'));
const unpacked = path.join(work, 'extension');
const profile = path.join(work, 'profile');
execFileSync('unzip', ['-q', zipPath, '-d', unpacked]);
const manifest = JSON.parse(
  fs.readFileSync(path.join(unpacked, 'manifest.json'), 'utf8'),
);

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(ARTICLE);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const launch = () =>
  puppeteer.launch({
    headless,
    pipe: true,
    // Same as Chrome's "Load unpacked": the extension is registered in this
    // profile at launch, and its storage lives in the profile.
    enableExtensions: [unpacked],
    userDataDir: profile,
    args: ['--no-first-run', '--no-default-browser-check'],
  });

const readArticle = (page) =>
  page.evaluate(() => {
    const p = document.querySelector('#p1');
    const cs = getComputedStyle(p);
    const altFont = [...document.fonts].find(
      (font) =>
        font.family === 'opendyslexicalta' &&
        font.style === 'normal' &&
        font.weight === '400',
    );
    const ruler = document.querySelector('#dyslexia-friendly-ruler');
    return {
      wordHighlight: document.querySelector('#dyslexia-friendly-word-highlight')
        ?.getBoundingClientRect().toJSON(),
      bodyClass: document.body.className,
      font: cs.fontFamily,
      altFontLoaded: altFont?.status === 'loaded',
      paragraphBackground: cs.backgroundColor,
      fontSize: cs.fontSize,
      color: cs.color,
      background: getComputedStyle(document.body).backgroundColor,
      ruler: ruler
        ? {
            visible: getComputedStyle(ruler).display !== 'none',
            top: getComputedStyle(ruler).top,
          }
        : null,
    };
  });

const openArticle = async (browser) => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.bringToFront();
  await sleep(1500);
  return page;
};

const readStoredSettings = async (browser, id, markProfile = false) => {
  const page = await browser.newPage();
  try {
    await page.goto(`chrome-extension://${id}/options.html`);
    return await page.evaluate(async (markProfile) => {
      if (markProfile) await chrome.storage.local.set({ proofProfileMarker: true });
      const [{ config }, { proofProfileMarker }] = await Promise.all([
        chrome.storage.sync.get('config'),
        chrome.storage.local.get('proofProfileMarker'),
      ]);
      return { config: config ?? null, proofProfileMarker };
    }, markProfile);
  } finally {
    await page.close();
  }
};

let recorder;
let browser = await launch();
try {
  // --- Install ------------------------------------------------------------
  await sleep(1000);
  const ext = [...(await browser.extensions()).values()].find(
    (e) => e.name === manifest.name,
  );
  const installed = ext && (await browser.extensions()).get(ext.id);
  record(
    '01-installed',
    installed?.enabled &&
      installed.name === manifest.name &&
      installed.version === manifest.version,
    { id: ext?.id, name: installed?.name, version: installed?.version },
  );
  const extPage = await browser.newPage();
  await extPage.setViewport({ width: 900, height: 640, deviceScaleFactor: 2 });
  await extPage.goto('chrome://extensions');
  await sleep(800);
  await extPage.screenshot({ path: path.join(outDir, '01-installed.png') });
  await extPage.close();

  // --- Use it through the real popup --------------------------------------
  const page = await openArticle(browser);
  recorder = await page.screencast({
    path: path.join(outDir, 'proof.webm'),
    ffmpegPath,
  });

  const step = async (name, check) => {
    await sleep(1500);
    const s = await readArticle(page);
    let ok = false;
    try {
      ok = check(s);
    } catch {
      ok = false;
    }
    await page.screenshot({ path: path.join(outDir, `${name}.png`) });
    record(name, ok, s);
  };

  // Defaults apply on first load with no setup.
  await step('02-defaults-after-install', (s) => /opendyslexic/i.test(s.font));

  // Click the toolbar icon, which opens the real popup for this tab.
  let popup;
  const openPopup = async () => {
    if (popup && !popup.isClosed()) return popup;
    await page.triggerExtensionAction(ext);
    const target = await browser.waitForTarget((t) =>
      t.url().endsWith('/popup.html'),
    );
    popup = await target.asPage();
    await popup.waitForSelector('#configForm');
    await sleep(500);
    return popup;
  };
  const click = async (selector) => (await openPopup()).click(selector);
  const setValue = async (selector, value) =>
    (await openPopup()).$eval(
      selector,
      (el, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      },
      value,
    );

  await openPopup();
  await popup.screenshot({ path: path.join(outDir, '03-popup-opened.png') });

  // The popup's Ko-fi tip link opens the Ko-fi page in a new tab.
  const supportLink = await popup.$eval('#support-link', (a) => ({
    href: a.href,
    target: a.target,
    visible: a.getBoundingClientRect().height > 0,
  }));
  record(
    '03a-popup-support-link',
    supportLink.href === 'https://ko-fi.com/dyslexiafriendly' &&
      supportLink.target === '_blank' &&
      supportLink.visible,
    supportLink,
  );

  await click('#font-opendyslexicalta-radio');
  await step(
    '03b-popup-font-open-dyslexic-alt-a',
    (s) => s.font.includes('opendyslexicalta') && s.altFontLoaded,
  );
  await popup.screenshot({
    path: path.join(outDir, '03b-popup-alt-a-selected.png'),
  });

  await click('#font-comicsans-radio');
  await step('04-popup-font-comicsans', (s) => /comic/i.test(s.font));

  await setValue('#font-size-range', '1.3');
  await step('05-popup-font-size', (s) => parseFloat(s.fontSize) > 20);

  await click('#background-switch-checkbox');
  await click('#background-cream-radio');
  await step(
    '06-popup-background-cream',
    (s) => s.background === 'rgb(253, 246, 227)',
  );

  await click('#font-color-switch-checkbox');
  await setValue('#font-color', '#1a3c8f');
  await step('07-popup-font-color', (s) => s.color === 'rgb(26, 60, 143)');

  for (let y = 150; y <= 300; y += 10) {
    await page.mouse.move(400, y);
    await sleep(40);
  }
  await step(
    '08-ruler-follows-mouse',
    (s) => s.ruler?.visible && s.ruler.top === '300px',
  );

  await page.mouse.move(0, 0);
  await step(
    '08b-alternating-shading-default',
    (s) => s.paragraphBackground === 'rgba(0, 0, 0, 0.06)',
  );
  await click('#paragraph-shading-switch-checkbox');
  await step(
    '08c-alternating-shading-disabled',
    (s) => s.paragraphBackground === 'rgba(0, 0, 0, 0)',
  );
  await page.hover('#p1');
  await step(
    '08d-hover-highlighting-remains',
    (s) => s.paragraphBackground === 'rgba(0, 0, 0, 0.1)',
  );
  await click('#word-highlight-switch-checkbox');
  await page.waitForSelector('#dyslexia-friendly-word-highlight');
  const firstWord = await page.$eval('#p1', (p) => {
    const range = document.createRange();
    range.setStart(p.firstChild, 0);
    range.setEnd(p.firstChild, p.firstChild.textContent.indexOf(' '));
    return range.getBoundingClientRect().toJSON();
  });
  await page.mouse.move(firstWord.x + firstWord.width / 2, firstWord.y + firstWord.height / 2);
  await step('08d-word-under-cursor', (s) =>
    ['x', 'y', 'width', 'height'].every(
      (key) => Math.abs(s.wordHighlight[key] - firstWord[key]) < 1,
    ),
  );
  await click('#word-highlight-switch-checkbox');
  await page.mouse.move(0, 0);

  const openInactiveArticle = async () => {
    const inactive = await browser.newPage();
    inactive.on('pageerror', (e) => pageErrors.push(e.message));
    await page.bringToFront();
    await inactive.goto(url, { waitUntil: 'networkidle0' });
    return inactive;
  };
  // Keep this document in the background throughout the setting change.
  const inactive = await openInactiveArticle();
  const readInactiveRuler = () =>
    inactive.evaluate(() => {
      const ruler = document.querySelector('#dyslexia-friendly-ruler');
      return {
        visible: ruler ? getComputedStyle(ruler).display !== 'none' : null,
        timeOrigin: performance.timeOrigin,
        hidden: document.hidden,
      };
    });
  const before = await readInactiveRuler();
  await click('#ruler-switch-checkbox');
  await step('08e-ruler-disabled', (s) => s.ruler?.visible === false);
  const after = await readInactiveRuler();
  record(
    '08f-existing-inactive-page-updates-ruler',
    before.hidden &&
      after.hidden &&
      before.timeOrigin === after.timeOrigin &&
      before.visible === true &&
      after.visible === false,
    { before, after },
  );
  await inactive.close();

  // A fresh background document reads the saved settings on first load.
  const fresh = await openInactiveArticle();
  const freshState = await readArticle(fresh);
  record(
    '08g-fresh-inactive-page-uses-saved-settings',
    /comic/i.test(freshState.font) && freshState.ruler?.visible === false,
    freshState,
  );
  await fresh.close();

  await (
    await openPopup()
  ).screenshot({
    path: path.join(outDir, '09-popup-after-changes.png'),
  });

  await click('#master-switch-checkbox');
  await step(
    '10-popup-disabled',
    (s) =>
      !s.bodyClass.includes('dyslexia-friendly') && /georgia/i.test(s.font),
  );
  await click('#master-switch-checkbox');
  await step('11-popup-reenabled', (s) => /comic/i.test(s.font) && s.ruler?.visible === false);
  await sleep(500);
  await recorder.stop();
  recorder = undefined;
  const beforeRelaunch = await readStoredSettings(browser, ext.id, true);
  await browser.close();

  // --- Relaunch the same profile ------------------------------------------
  browser = await launch();
  // An unpacked extension can register asynchronously on startup. Wait before
  // navigating so the document_start scripts are registered for this page.
  let restored;
  for (let attempt = 0; attempt < 50; attempt++) {
    restored = (await browser.extensions()).get(ext.id);
    if (restored?.enabled) break;
    await sleep(200);
  }
  if (!restored?.enabled) {
    throw new Error('Extension did not register after relaunch');
  }
  const again = await openArticle(browser);
  const kept = (s) =>
    /comic/i.test(s.font) &&
    parseFloat(s.fontSize) > 20 &&
    s.background === 'rgb(253, 246, 227)' &&
    s.color === 'rgb(26, 60, 143)' &&
    s.paragraphBackground === 'rgba(0, 0, 0, 0)' &&
    s.ruler?.visible === false;
  let s = await readArticle(again);
  for (let i = 0; i < 50 && !kept(s); i++) {
    await sleep(200);
    s = await readArticle(again);
  }
  await again.screenshot({ path: path.join(outDir, '12-after-relaunch.png') });
  const afterRelaunch = await readStoredSettings(browser, ext.id);
  record(
    '12-settings-kept-after-relaunch',
    kept(s) &&
      afterRelaunch.proofProfileMarker === true &&
      beforeRelaunch.config !== null &&
      isDeepStrictEqual(beforeRelaunch.config, afterRelaunch.config),
    { ...s, beforeRelaunch, afterRelaunch },
  );
} finally {
  if (recorder) await recorder.stop();
  await browser.close();
  server.close();
  fs.rmSync(work, { recursive: true, force: true });
}

// Transcode to H.264 so the video plays inline in chat and on GitHub.
const webm = path.join(outDir, 'proof.webm');
if (fs.existsSync(webm)) {
  execFileSync(ffmpegPath, [
    '-loglevel',
    'error',
    '-y',
    '-i',
    webm,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    path.join(outDir, 'proof.mp4'),
  ]);
  fs.rmSync(webm);
}

const failed = results.filter((r) => !r.ok);
const report = {
  package: zipPath,
  manifestVersion: manifest.version,
  outDir,
  results,
  pageErrors,
  passed: failed.length === 0 && pageErrors.length === 0,
};
fs.writeFileSync(
  path.join(outDir, 'report.json'),
  JSON.stringify(report, null, 2),
);
console.log(
  `\n${results.length - failed.length}/${results.length} checks passed`,
);
if (pageErrors.length) console.log('Page errors:', pageErrors);
console.log(`Proof written to ${outDir}`);
process.exit(report.passed ? 0 : 1);
