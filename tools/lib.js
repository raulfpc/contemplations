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
  return serverUrl() + name;
}

// The preview is served over http, like the real app (https). Opened as file://, Chromium sometimes
// lost localStorage and history.state across a reload (2 in 20 runs; 0 in 20 over http), which made
// reload checks flaky for reasons that have nothing to do with the app.
let server = null, port = 0;
function serverUrl() {
  if (!server) {
    const { execFileSync } = require('child_process');
    // Find a free port synchronously, then serve OUT from a small static server in this process.
    port = Number(execFileSync(process.execPath, ['-e',
      "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"]).toString().trim());
    server = require('http').createServer((req, res) => {
      const f = path.join(OUT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, ''));
      if (!f.startsWith(OUT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    }).listen(port, '127.0.0.1');
    server.unref();
  }
  return `http://127.0.0.1:${port}/`;
}

async function launch() {
  const { chromium } = require('playwright');
  return chromium.launch();
}

// The test poem (Fernando Pessoa, "Autopsicografia", public domain) as an own text.
const POEM_TEXT = fs.readFileSync(path.join(__dirname, 'fixtures', 'autopsicografia.txt'), 'utf8').trim();
const POEM = {
  id: 'tpoem', title: 'Autopsicografia', author: 'Fernando Pessoa', kind: 'poem', createdAt: 1, updatedAt: 1,
  paragraphs: POEM_TEXT.split(/\n\s*\n/).map(s => s.trim()),
};

// A stand-in for the claude.ai viewer (window.claude), injected before the page runs.
//   sample: false | { photos: result | {error: code}, paste: 'structure' | 'alter' | {error}, delayMs }
//   db:     false | { writable: true|false }   (an in-memory private store that survives reloads)
function mockClaude({ sample = false, db = false, user = true } = {}) {
  return ({ sample, db, user: signedIn = true }) => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const reject = (code) => Promise.reject({ code, message: code });
    const sampleFn = sample && Object.assign(async () => ({ text: '' }), {
      // sample.tiers: the model families this view accepts (a Free plan may lack "complex");
      // a call asking for one outside it rejects, as the platform does when it has no model for it.
      limits: async () => ({ maxInputBytes: 1e6, images: { maxCount: 5, maxInputBytes: sample.imageBytes || 8e6, mediaTypes: ['image/jpeg', 'image/png'] },
        ...(sample.tiers ? { modelTiers: sample.tiers } : {}) }),
      json: async (input, opts = {}) => {
        window.__sampleCalls = (window.__sampleCalls || 0) + 1;
        window.__lastSample = { input: String(input), images: opts.images ? opts.images.length : 0, tier: opts.modelTier,
          bytes: opts.images ? [...opts.images].reduce((n, b) => n + b.size, 0) : 0 };
        if (sample.tiers && opts.modelTier && !sample.tiers.includes(opts.modelTier)) return reject('invalid_request');
        await new Promise((res, rej) => {
          const t = setTimeout(res, sample.delayMs || 50);
          if (opts.signal) opts.signal.addEventListener('abort', () => { clearTimeout(t); rej({ code: 'cancelled' }); });
        });
        if (opts.images) return sample.photos && sample.photos.error ? reject(sample.photos.error) : sample.photos;
        if (sample.paste && sample.paste.error) return reject(sample.paste.error);
        // 'structure': rebuild stanzas from the pasted text exactly; 'alter': also change a word.
        const raw = String(input).split('The text:\n')[1] || '';
        const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
        const stanzas = []; for (let k = 0; k < lines.length; k += 4) stanzas.push(lines.slice(k, k + 4));
        if (sample.paste === 'alter') stanzas[0][0] = stanzas[0][0].replace(/\S+$/, 'mudado');
        return { title: '', kind: 'poem', stanzas };
      },
    });
    const KEY = '__mockdb';
    const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
    const store = (o) => localStorage.setItem(KEY, JSON.stringify(o));
    const docRef = (path) => ({
      path,
      get: async () => { const o = load(); return { id: path.split('/').pop(), exists: path in o, data: () => o[path] }; },
      set: async (data) => { if (!db.writable) return reject('invalid_argument'); const o = load(); o[path] = data; store(o); },
      collection: (name) => colRef(path + '/' + name),
    });
    const colRef = (path) => ({
      path,
      doc: (id) => docRef(path + '/' + id),
      get: async () => {
        const o = load();
        const docs = Object.keys(o).filter(k => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/'))
          .map(k => ({ id: k.split('/').pop(), exists: true, data: () => o[k] }));
        return { docs, size: docs.length, empty: !docs.length };
      },
    });
    const dbApi = db && { doc: docRef, collection: colRef };
    const writable = !!(db && db.writable);
    const user = { id: async () => (signedIn ? 'u_test' : null), me: async () => ({ id: signedIn ? 'u_test' : null, name: '' }),
      isOwner: async () => writable, canEdit: async () => writable, can: async () => writable };
    window.claude = { use: async (name) => (name === 'sample' ? sampleFn || null : name === 'db' ? dbApi || null : name === 'user' ? user || null : null) };
  };
}

// The owner's two contemplations, exactly as in his library (extracted from the app on 2026-12-01).
// The app ships with no built-in texts, so tests use these as the reader's own texts.
const TEXTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'contemplations.json'), 'utf8'));

// Open the preview at a size, collect page errors, optionally open the first text.
//   seed: own texts placed in this browser's storage before load. Default: the two contemplations.
//         [] = a first-time visitor with no texts; [...TEXTS, POEM] = add the test poem.
//   mock: options for mockClaude, or null for no viewer at all
async function openPage(browser, { width = 390, height = 760, scheme = 'light', touch = false, open = true, seed = TEXTS, mock = null } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height }, colorScheme: scheme, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1,
  });
  if (seed) await ctx.addInitScript(texts => { if (!localStorage.getItem('contemplacoes.texts.v1')) localStorage.setItem('contemplacoes.texts.v1', JSON.stringify(texts)); }, seed);
  if (mock) await ctx.addInitScript(mockClaude(mock), mock);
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

module.exports = { ROOT, PAGE, OUT, POEM, POEM_TEXT, TEXTS, buildPreview, launch, openPage, mockClaude, check, finish };
