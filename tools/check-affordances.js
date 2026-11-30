// Affordance audit: nothing may LOOK interactive without DOING what it signals.
//
// 1. In every view state, find each element that signals interactivity:
//    buttons/links/inputs, its own pointer/grab cursor, touch-action:none,
//    grips/handles, [data-close], and scrollable regions with overflow.
// 2. Every such element must match an entry in AFFORDANCES below, each with a
//    real behavioural test (touch events, not just .click() where touch is the
//    real input). An unregistered element FAILS: add the behaviour AND its test.
// 3. Platform conventions are always tested: system Back at every layer,
//    Escape, arrow keys, touch scrolling.
//
// Run: node tools/check-affordances.js
const { launch, openPage, buildPreview, check, finish } = require('./lib');

let page, cdp, ctx;
const PREVIEW = buildPreview();
// The same app with the catalogue repeated until it must scroll.
const LONG = buildPreview(h => h.replace(/\n\];\n/, '\n];\nfor (const k of [1, 2, 3, 4, 5, 6]) CONTEMPLATIONS.push(...CONTEMPLATIONS.slice(0, 2).map(c => ({ ...c, id: c.id + "-" + k })));\n'), 'preview-long.html');

/* ---------- touch helpers ---------- */
async function drag(x, y, dx, dy, ms = 200, steps = 10) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let k = 1; k <= steps; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * k / steps, y: y + dy * k / steps }] });
    await page.waitForTimeout(ms / steps);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
}
const box = sel => page.locator(sel).first().boundingBox();
const center = async sel => { const b = await box(sel); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const tap = async sel => { const c = await center(sel); await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(400); };
const ev = (fn, arg) => page.evaluate(fn, arg);
const visible = id => ev(id => { const e = document.getElementById(id); return !!e && !e.hidden && !!e.offsetWidth; }, id);
const idx = () => ev(() => Memorize.index);
const sheetOpen = () => ev(() => !document.getElementById('sheet').hidden);
// System Back. Returns false if Back left the page (a reload or another document),
// which would only fake a pass: the app must handle Back itself.
const back = async () => {
  await ev(() => { window.__sameDocument = true; });
  await page.goBack({ waitUntil: 'commit' }).catch(() => {});
  await page.waitForTimeout(450);
  return ev(() => window.__sameDocument === true).catch(() => false);
};

/* ---------- view states ---------- */
async function fresh(url = PREVIEW) {
  if (page.url() !== url) await page.goto(url);
  await ev(() => localStorage.clear());
  await page.reload(); await page.waitForTimeout(300);
}
const STATES = {
  catalogue: async () => { await fresh(); },
  'catalogue-long': async () => { await fresh(LONG); },
  'memorize-start': async () => { await fresh(); await tap('.cat-item'); },
  'memorize-mid': async () => { await fresh(); await tap('.cat-item'); for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400); },
  'memorize-end': async () => { await fresh(); await tap('.cat-item'); await ev(() => { while (Memorize.next()); }); await page.waitForTimeout(400); },
  read: async () => { await fresh(); await tap('.cat-item'); await tap('#modeRead'); },
  'sheet-from-contemplation': async () => { await fresh(); await tap('.cat-item'); await tap('#settingsBtn'); },
  'sheet-from-catalogue': async () => { await fresh(); await tap('.cat-head [data-open-settings]'); },
};

/* ---------- registry: selector → behavioural test ---------- */
const AFFORDANCES = [
  { sel: '.cat-item', does: 'opens that contemplation', test: async () => {
      await STATES.catalogue();
      const titles = await ev(() => CONTEMPLATIONS.map(c => c.title));
      for (let i = 0; i < titles.length; i++) {
        await STATES.catalogue();
        await tap(`.cat-item >> nth=${i}`);
        if (!(await visible('contemplation')) || (await ev(() => document.getElementById('cTitle').textContent)) !== titles[i]) return false;
      }
      return true; } },
  { sel: '[data-open-settings]', does: 'opens preferences (catalogue and contemplation)', test: async () => {
      await STATES.catalogue(); await tap('.cat-head [data-open-settings]'); const a = await sheetOpen();
      await STATES['memorize-start'](); await tap('#settingsBtn'); return a && await sheetOpen(); } },
  { sel: '#backBtn', does: 'returns to the catalogue', test: async () => {
      await STATES['memorize-mid'](); await tap('#backBtn'); return await visible('catalogue'); } },
  { sel: '#modeRead', does: 'shows the reading text', test: async () => {
      await STATES['memorize-mid'](); await tap('#modeRead'); return await visible('read') && !(await visible('memorize')); } },
  { sel: '#modeMem', does: 'returns to memorizing at the same place', test: async () => {
      await STATES['memorize-mid'](); const i = await idx(); await tap('#modeRead'); await tap('#modeMem');
      return await visible('memorize') && (await idx()) === i; } },
  { sel: '#stage', does: 'swipe left reveals the next unit, swipe right goes back (as the hint promises)', test: async () => {
      await STATES['memorize-start']();
      const hint = await ev(() => document.getElementById('hint').textContent);
      const c = await center('#stage');
      await drag(c.x + 80, c.y, -160, 0); const a = await idx();
      await drag(c.x + 80, c.y, -160, 0); const b = await idx();
      await drag(c.x - 80, c.y, 160, 0); const d = await idx();
      return /Desliza/.test(hint) && a === 0 && b === 1 && d === 0; } },
  { sel: '#nextBtn', does: 'reveals the next unit; at the end it is disabled and looks it', test: async () => {
      await STATES['memorize-start'](); await tap('#nextBtn'); const ok = (await idx()) === 0;
      await STATES['memorize-end']();
      const end = await ev(() => { const b = document.getElementById('nextBtn'); return b.disabled && +getComputedStyle(b).opacity < .5; });
      return ok && end; } },
  { sel: '#prevBtn', does: 'goes back one unit; at the start it is disabled and looks it', test: async () => {
      await STATES['memorize-start']();
      const start = await ev(() => { const b = document.getElementById('prevBtn'); return b.disabled && +getComputedStyle(b).opacity < .5; });
      await STATES['memorize-mid'](); const i = await idx(); await tap('#prevBtn');
      return start && (await idx()) === i - 1; } },
  { sel: '#restartBtn', does: 'first tap asks, second tap restarts; hidden when there is nothing to restart', test: async () => {
      await STATES['memorize-start']();
      const hiddenAtStart = await ev(() => +getComputedStyle(document.getElementById('restartBtn')).opacity === 0);
      await STATES['memorize-mid'](); const i = await idx();
      await tap('#restartBtn'); const armed = (await idx()) === i && await ev(() => document.getElementById('restartBtn').classList.contains('armed'));
      await tap('#restartBtn');
      return hiddenAtStart && armed && (await idx()) === -1; } },
  { sel: '.sheet-panel', does: 'drag down closes; short drags and upward drags spring back', test: async () => {
      await STATES['sheet-from-contemplation']();
      const b0 = await box('.sheet-panel'); const x = b0.x + b0.width / 2, y = b0.y + b0.height * 0.55;
      await drag(x, y, 0, 25, 500); const stays = await sheetOpen() && Math.abs((await box('.sheet-panel')).y - b0.y) < 2;
      await drag(x, y, 0, -100, 300); const stays2 = await sheetOpen() && Math.abs((await box('.sheet-panel')).y - b0.y) < 2;
      await drag(x, y, 0, 220, 250);
      return stays && stays2 && !(await sheetOpen()); } },
  { sel: '.sheet-grip', does: 'dragging the grip down closes the sheet', test: async () => {
      await STATES['sheet-from-contemplation']();
      const g = await center('.sheet-grip'); await drag(g.x, g.y, 0, 200, 250);
      return !(await sheetOpen()); } },
  { sel: '[data-close]', does: 'tapping outside the sheet closes it', test: async () => {
      await STATES['sheet-from-contemplation'](); await page.touchscreen.tap(30, 40); await page.waitForTimeout(450);
      return !(await sheetOpen()); } },
  { sel: '#grpSmart, #grpWord', does: 'switches reveal grouping (unit count changes)', test: async () => {
      await STATES['sheet-from-contemplation']();
      await tap('#grpWord'); const w = await ev(() => Memorize.units.length);
      await tap('#grpSmart'); const s = await ev(() => Memorize.units.length);
      return w > s; } },
  { sel: '#thAuto, #thLight, #thDark', does: 'switches the colour theme', test: async () => {
      await STATES['sheet-from-contemplation']();
      const bg = () => ev(() => getComputedStyle(document.body).backgroundColor);
      await tap('#thDark'); const d = await bg(); await tap('#thLight'); const l = await bg(); await tap('#thAuto');
      return d !== l && await ev(() => !document.documentElement.hasAttribute('data-app-theme')); } },
  { sel: '#catList', scroll: true, does: 'scrolls with a touch drag when the list overflows', test: async () => {
      await STATES['catalogue-long']();
      const over = await ev(() => { const l = document.getElementById('catList'); return l.scrollHeight > l.clientHeight + 2; });
      if (!over) return false;
      const c = await center('#catList'); await drag(c.x, c.y + 100, 0, -250);
      return await ev(() => document.getElementById('catList').scrollTop > 50); } },
  { sel: '#read', scroll: true, does: 'scrolls the text with a touch drag', test: async () => {
      await STATES.read();
      const c = await center('#read'); await drag(c.x, c.y + 150, 0, -250);
      return await ev(() => document.getElementById('read').scrollTop > 50); } },
];

/* ---------- platform conventions ---------- */
const CONVENTIONS = [
  { name: 'system Back closes the preferences sheet (contemplation stays open)', test: async () => {
      await STATES['sheet-from-contemplation'](); const same = await back();
      return same && !(await sheetOpen()) && await visible('contemplation'); } },
  { name: 'system Back closes the preferences sheet on the catalogue', test: async () => {
      await STATES['sheet-from-catalogue'](); const same = await back();
      return same && !(await sheetOpen()) && await visible('catalogue'); } },
  { name: 'system Back from a contemplation returns to the catalogue', test: async () => {
      await STATES['memorize-mid'](); const same = await back(); return same && await visible('catalogue'); } },
  { name: 'system Back from reading mode returns to the catalogue', test: async () => {
      await STATES.read(); const same = await back(); return same && await visible('catalogue'); } },
  { name: 'system Back works after reopening the app straight into a contemplation', test: async () => {
      await STATES['memorize-mid'](); await page.reload(); await page.waitForTimeout(300);
      const restored = await visible('contemplation'); const same = await back();
      return restored && same && await visible('catalogue'); } },
  { name: 'on-screen ‹, outside tap and drag-close leave no stale history (one Back then exits the catalogue layer)', test: async () => {
      await STATES['memorize-start']();
      await tap('#settingsBtn'); await page.touchscreen.tap(30, 40); await page.waitForTimeout(450);
      await tap('#settingsBtn'); const b0 = await box('.sheet-panel'); await drag(b0.x + 100, b0.y + 40, 0, 220, 250);
      await tap('#backBtn');
      return await visible('catalogue') && await ev(() => !history.state || history.state.ctp === 'cat'); } },
  { name: 'Escape closes the sheet', test: async () => {
      await STATES['sheet-from-contemplation'](); await page.keyboard.press('Escape'); await page.waitForTimeout(450);
      return !(await sheetOpen()); } },
  { name: '→ and ← keys step through the text', test: async () => {
      await STATES['memorize-start'](); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowLeft'); return (await idx()) === 0; } },
];

/* ---------- find everything that signals interactivity ---------- */
function scanAffordances(selectors) {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (el.tagName.toLowerCase() === 'svg') continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity === 0 || el.closest('[hidden]')) continue;
    const parent = el.parentElement ? getComputedStyle(el.parentElement) : null;
    const ownCursor = ['pointer', 'grab', 'grabbing', 'move', 'ns-resize', 'ew-resize'].includes(cs.cursor) && (!parent || parent.cursor !== cs.cursor);
    const scrolls = /(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2);
    const signals = el.matches('button, a[href], input, select, textarea, [role=button], [role=tab], [role=slider], [tabindex]:not([tabindex="-1"]), [data-close]') ||
      ownCursor || cs.touchAction === 'none' || /\b(grip|handle)\b/.test(String(el.className)) || scrolls;
    if (!signals) continue;
    if (el.closest('button') && el.tagName.toLowerCase() !== 'button') continue; // contents of a button
    const match = selectors.find(s => el.matches(s));
    const name = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
    out.push({ name, match: match || null, label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24) });
  }
  return out;
}

(async () => {
  const browser = await launch();
  ({ ctx, page } = await openPage(browser, { width: 390, height: 760, touch: true, open: false }));
  cdp = await ctx.newCDPSession(page);
  const selectors = AFFORDANCES.map(a => a.sel);

  console.log('— Discovery: every element that looks interactive must be registered —');
  const seen = new Set();
  for (const [state, enter] of Object.entries(STATES)) {
    await enter();
    const found = await page.evaluate(scanAffordances, selectors);
    for (const f of found) {
      if (!f.match) check(false, `[${state}] UNREGISTERED affordance ${f.name} "${f.label}": give it a behaviour and a test in tools/check-affordances.js`);
      else seen.add(f.match);
    }
  }
  for (const a of AFFORDANCES) check(seen.has(a.sel), `registry entry "${a.sel}" was found on screen in some state (stale entries hide gaps)`);

  console.log('\n— Behaviour: each affordance does what it signals —');
  for (const a of AFFORDANCES) {
    let ok = false, err = '';
    try { ok = await a.test(); } catch (e) { err = ' (' + e.message.split('\n')[0] + ')'; }
    check(ok, `${a.sel}: ${a.does}${err}`);
  }

  console.log('\n— Platform conventions —');
  for (const c of CONVENTIONS) {
    let ok = false, err = '';
    try { ok = await c.test(); } catch (e) { err = ' (' + e.message.split('\n')[0] + ')'; }
    check(ok, c.name + err);
  }
  await browser.close();
  finish();
})();
