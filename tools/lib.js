// Shared helpers for the local preview and checks.
// Uses the Playwright + Chromium that cloud sessions have pre-installed
// (require('playwright') works from any directory; do NOT `playwright install`).
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
// PAGE can be overridden to test another version, e.g. PAGE=/tmp/old.html node tools/check-affordances.js
const PAGE = process.env.PAGE ? path.resolve(process.env.PAGE) : path.join(ROOT, 'app', 'index.html');
const OUT = path.join(ROOT, 'out');

// Wrap app/index.html exactly like the Artifact publisher does: the page is
// authored without <html>/<head>/<body>; publishing adds this skeleton.
// transform(html) lets a check build a variant (e.g. a catalogue long enough to scroll).
function buildPreview(transform = h => h, name = 'preview.html') {
  fs.mkdirSync(OUT, { recursive: true });
  const skeleton =
    '<!doctype html><html><head><meta charset=utf8>' +
    '<meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">' +
    '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}' +
    'body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style>' +
    '</head><body>';
  const file = path.join(OUT, name);
  fs.writeFileSync(file, skeleton + transform(fs.readFileSync(PAGE, 'utf8')) + '</body></html>');
  return 'file://' + file;
}

async function launch() {
  const { chromium } = require('playwright');
  return chromium.launch();
}

// Open the preview at a size, collect page errors, optionally open the first contemplation.
async function openPage(browser, { width = 390, height = 760, scheme = 'light', touch = false, open = true } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height }, colorScheme: scheme, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(buildPreview());
  if (open) { await page.click('.cat-item'); await page.waitForTimeout(200); }
  return { ctx, page, errors };
}

let failures = 0;
function check(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) failures++;
}
function finish() {
  if (failures) { console.log(`\n${failures} check(s) failed`); process.exit(1); }
  console.log('\nAll checks passed');
}

module.exports = { ROOT, PAGE, OUT, buildPreview, launch, openPage, check, finish };
