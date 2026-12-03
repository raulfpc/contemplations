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
const { launch, openPage, buildPreview, POEM, POEM_TEXT, TEXTS, check, finish } = require('./lib');

let page, cdp, ctx;
const PAGE = { name: 'p.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex') };
const PREVIEW = buildPreview();
// The same app with the catalogue repeated until it must scroll.
// A library long enough to scroll: the two contemplations repeated.
const LONG = [1, 2, 3, 4, 5, 6, 7].flatMap(k => TEXTS.map(t => ({ ...t, id: t.id + '-' + k, createdAt: t.createdAt + k })));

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
// Like a person: scroll the control into view first, then touch it.
const tap = async sel => { await page.locator(sel).first().scrollIntoViewIfNeeded().catch(() => {}); const c = await center(sel); await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(400); };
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
// A clean start, free of races: the old page may still be syncing as it unloads, so the reset is
// left as a note for the next load, where a script that runs before the app applies it.
// '' = the two contemplations; a JSON list = exactly those texts. The (mock) private store is emptied too.
async function fresh(url = PREVIEW, texts = '', flags = {}) {
  await ev(([t, f]) => {
    sessionStorage.setItem('__fresh', t);
    for (const k of ['nosample', 'noclip']) { if (f[k]) sessionStorage.setItem('__' + k, '1'); else sessionStorage.removeItem('__' + k); }
  }, [texts, flags]);
  await page.goto('about:blank');
  await page.goto(url);
  await page.waitForTimeout(300);
}
const STATES = {
  catalogue: async () => { await fresh(); },
  'catalogue-long': async () => { await seedTexts(LONG); },
  'first-visit': async () => { await seedTexts([]); },
  'memorize-start': async () => { await fresh(); await tap('.cat-item'); },
  'memorize-mid': async () => { await fresh(); await tap('.cat-item'); for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400); },
  'memorize-end': async () => { await fresh(); await tap('.cat-item'); await ev(() => { while (Memorize.next()); }); await page.waitForTimeout(400); },
  read: async () => { await fresh(); await tap('.cat-item'); await tap('#modeRead'); },
  'sheet-from-contemplation': async () => { await fresh(); await tap('.cat-item'); await tap('#settingsBtn'); },
  'sheet-from-catalogue': async () => { await fresh(); await tap('.cat-head [data-open-settings]'); },
  'editor-choose': async () => { await fresh(); await tap('#addBtn'); },
  'editor-chat': async () => { await fresh(PREVIEW, '', { nosample: true }); await tap('#addBtn'); },
  'editor-chat-fallback': async () => { await fresh(PREVIEW, '', { nosample: true, noclip: true }); await tap('#addBtn'); await clickChat(); },
  'editor-pages': async () => { await fresh(); await tap('#addBtn'); await page.setInputFiles('#edFile', [PAGE, PAGE]); await page.waitForTimeout(300); },
  'editor-paste': async () => { await fresh(); await tap('#addBtn'); await tap('#edPaste'); },
  'editor-working': async () => { await fresh(); await tap('#addBtn'); await tap('#edPaste'); await page.fill('#edPasteArea', POEM_TEXT); await tap('#edPasteGo'); },
  'editor-review': async () => { await fresh(); await tap('#addBtn'); await tap('#edPaste'); await page.fill('#edPasteArea', POEM_TEXT); await tap('#edPasteGo'); await page.waitForTimeout(1600); },
  'poem-line': async () => { await seedPoem(); await tap(`.cat-item[data-id="${POEM.id}"]`); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400); },
  'sheet-own-poem': async () => { await seedPoem(); await tap(`.cat-item[data-id="${POEM.id}"]`); await tap('#settingsBtn'); },
};
const seedTexts = texts => fresh(PREVIEW, JSON.stringify(texts));
// Tap "Transcrever fotografias no Claude"; returns the new tab's url (claude.ai is stubbed, never reached).
async function clickChat() {
  const popup = page.waitForEvent('popup', { timeout: 3000 });
  await tap('#edChat');
  const tab = await popup; const url = tab.url(); await tab.close(); await page.waitForTimeout(250);
  return url;
}
const seedPoem = () => seedTexts([...TEXTS, POEM]);

/* ---------- registry: selector → behavioural test ---------- */
const AFFORDANCES = [
  { sel: '.cat-item', does: 'opens that contemplation', test: async () => {
      await STATES.catalogue();
      const titles = TEXTS.map(t => t.title);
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
  { sel: '#emptyAdd', does: 'on the first screen, starts adding a text', test: async () => {
      await STATES['first-visit'](); await tap('#emptyAdd'); return await visible('editor') && await visible('edChoose'); } },
  { sel: '#emptyExample', does: 'adds the example poem and opens it ready to memorize', test: async () => {
      await STATES['first-visit'](); await tap('#emptyExample');
      const opened = await visible('contemplation') && (await ev(() => document.getElementById('cTitle').textContent)) === 'Autopsicografia';
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350);
      const verse = (await ev(() => Memorize.units[Memorize.index].text)) === 'O poeta é um fingidor.';
      await tap('#backBtn');
      return opened && verse && !(await visible('catEmpty')) && (await ev(() => document.querySelectorAll('.cat-item').length)) === 1; } },
  { sel: '#edChat', does: 'opens a new Claude chat with the instructions written in (?q=), and copies them too', test: async () => {
      await STATES['editor-chat']();
      const url = await clickChat();
      const clip = await ev(() => navigator.clipboard.readText());
      return url.startsWith('https://claude.ai/new?q=') && new URL(url).searchParams.get('q') === clip && /palavra por palavra/.test(clip) && await visible('edChatHelp'); } },
  { sel: '#edChatPrompt', does: 'if copying fails, holds the instructions, selected, to copy by hand', test: async () => {
      await STATES['editor-chat-fallback']();
      return await visible('edChatPrompt') && (await ev(() => { const t = document.getElementById('edChatPrompt');
        return t.selectionEnd - t.selectionStart === t.value.length && /palavra por palavra/.test(t.value); })); } },
  { sel: '#addBtn', does: 'opens the editor to add a text', test: async () => {
      await STATES.catalogue(); await tap('#addBtn'); return await visible('editor') && await visible('edChoose'); } },
  { sel: '#edBack', does: 'leaves the editor (to the catalogue, or back to the text being edited)', test: async () => {
      await STATES['editor-choose'](); await tap('#edBack'); const a = await visible('catalogue');
      await STATES['sheet-own-poem'](); await tap('#editText'); await tap('#edBack');
      return a && await visible('contemplation') && (await ev(() => document.getElementById('cTitle').textContent)) === 'Autopsicografia'; } },
  { sel: '#edPhotos', does: 'opens the photo picker (and photos come back transcribed for review)', test: async () => {
      await STATES['editor-choose']();
      const chooser = page.waitForEvent('filechooser', { timeout: 3000 });
      await tap('#edPhotos'); const fc = await chooser;
      await fc.setFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex') });
      await page.waitForTimeout(300);
      return fc.isMultiple() && await visible('edPagesStep') && (await ev(() => document.querySelectorAll('#edPages li').length)) === 1; } },
  { sel: '#edAddPage', does: 'opens the picker again and adds the next page', test: async () => {
      await STATES['editor-pages']();
      const chooser = page.waitForEvent('filechooser', { timeout: 3000 });
      await tap('#edAddPage'); const fc = await chooser; await fc.setFiles(PAGE); await page.waitForTimeout(300);
      return (await ev(() => document.querySelectorAll('#edPages li').length)) === 3; } },
  { sel: '.ed-remove', does: 'takes that page out', test: async () => {
      await STATES['editor-pages'](); await tap('#edPages li:nth-child(1) .ed-remove');
      return (await ev(() => document.querySelectorAll('#edPages li').length)) === 1; } },
  { sel: '#edReadPages', does: 'sends all pages to Claude and opens the review', test: async () => {
      await STATES['editor-pages'](); await tap('#edReadPages'); await page.waitForTimeout(1900);
      return await visible('edReview') && (await ev(() => window.__lastSample.images)) === 2 && (await ev(() => document.querySelectorAll('#edPhotosView img').length)) === 2; } },
  { sel: '#grpSentence', does: 'reveals prose sentence by sentence', test: async () => {
      await STATES['sheet-from-contemplation'](); await tap('#grpSentence'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350);
      return (await ev(() => Memorize.layout)) === 'sentence' && (await ev(() => Memorize.units[Memorize.index].text.endsWith('pelo corpo.'))); } },
  { sel: '#edPaste', does: 'opens the paste box', test: async () => {
      await STATES['editor-choose'](); await tap('#edPaste'); return await visible('edPasteStep'); } },
  { sel: '#edPasteArea', does: 'accepts typed or pasted text', test: async () => {
      await STATES['editor-paste'](); await tap('#edPasteArea'); await page.keyboard.type('Olá');
      return (await page.inputValue('#edPasteArea')) === 'Olá'; } },
  { sel: '#edPasteGo', does: 'continues to the review (via Claude when available)', test: async () => {
      await STATES['editor-review'](); return await visible('edReview') && (await page.inputValue('#edText')) === POEM_TEXT; } },
  { sel: '#edCancel', does: 'stops Claude and returns to the pasted text', test: async () => {
      await STATES['editor-working'](); await tap('#edCancel');
      return await visible('edPasteStep') && (await page.inputValue('#edPasteArea')) === POEM_TEXT; } },
  { sel: '#edTitle', does: 'edits the title that is saved', test: async () => {
      await STATES['editor-review'](); await page.fill('#edTitle', 'Título novo'); await tap('#edSave');
      return (await ev(() => document.getElementById('cTitle').textContent)) === 'Título novo'; } },
  { sel: '#kindPoem, #kindProse', does: 'switches between poem and prose (help text and saved structure follow)', test: async () => {
      await STATES['editor-review'](); await tap('#kindProse');
      const help = await ev(() => document.getElementById('edHelp').textContent);
      await tap('#edSave');
      const prose = await ev(() => Memorize.layout === 'track' && document.getElementById('grpLine').hidden);
      return /parágrafos/.test(help) && prose; } },
  { sel: '#edText', does: 'edits the text that is saved, verse by verse', test: async () => {
      await STATES['editor-review'](); await page.fill('#edText', 'Primeiro verso\nSegundo verso'); await tap('#edSave');
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350);
      return (await ev(() => Memorize.units.map(u => u.text).join('|'))) === 'Primeiro verso|Segundo verso'; } },
  { sel: '#edSave', does: 'saves the text into the catalogue and opens it', test: async () => {
      await STATES['editor-review'](); await tap('#edSave');
      const opened = await visible('contemplation');
      await tap('#backBtn');
      return opened && (await ev(() => [...document.querySelectorAll('.cat-title')].map(t => t.textContent))).length === 3; } },
  { sel: '#edDiscard', does: 'discards the draft and starts again', test: async () => {
      await STATES['editor-review'](); await tap('#edDiscard'); return await visible('edChoose'); } },
  { sel: '#editText', does: 'opens the text in the editor', test: async () => {
      await STATES['sheet-own-poem'](); await tap('#editText');
      return await visible('edReview') && (await page.inputValue('#edText')) === POEM_TEXT; } },
  { sel: '#deleteText', does: 'first tap asks, second tap deletes', test: async () => {
      await STATES['sheet-own-poem'](); await tap('#deleteText');
      const asked = await visible('sheet') && /outra vez/.test(await ev(() => document.getElementById('deleteText').textContent));
      await tap('#deleteText');
      return asked && await visible('catalogue') && !(await ev(() => document.getElementById('catList').textContent.includes('Autopsicografia'))); } },
  { sel: '#grpLine, #grpStanza', does: 'reveal a poem verse by verse, or stanza by stanza', test: async () => {
      await STATES['sheet-own-poem'](); await tap('#grpStanza'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350);
      const stanza = (await ev(() => Memorize.units[Memorize.index].text)).split('\n').length === 4;
      await tap('#settingsBtn'); await tap('#grpLine'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350);
      return stanza && (await ev(() => Memorize.layout)) === 'line' && !(await ev(() => Memorize.units[Memorize.index].text.includes('\n'))); } },
  { sel: '#edBody', scroll: true, does: 'scrolls the editor when the review is longer than the screen', test: async () => {
      await STATES['editor-review']();
      const over = await ev(() => { const b = document.getElementById('edBody'); return b.scrollHeight > b.clientHeight + 2; });
      if (!over) return false;
      const b = await box('#edPhotosView').catch(() => null);
      const c = await center('#edSave'); await drag(c.x + 120, Math.min(c.y, 600), 0, -250);
      return await ev(() => document.getElementById('edBody').scrollTop > 50); } },
];

/* ---------- Back retraces every path ----------
   Walk a path through the app, recording each screen; then press system Back once per step:
   the screens must come back in exactly the reverse order, and Back must never leave the page early. */
const screen = () => ev(() => {
  const vis = id => { const e = document.getElementById(id); return !!e && !e.hidden && !!e.offsetWidth; };
  if (vis('sheet')) return 'sheet';
  if (vis('editor')) return ['edChoose', 'edPagesStep', 'edPasteStep', 'edWorking', 'edReview'].find(vis) || 'editor?';
  if (vis('contemplation')) return 'text';
  if (vis('catalogue')) return 'catalogue';
  return '?';
});
async function retrace(setup, steps) {
  await setup();
  const seen = [await screen()];
  for (const st of steps) { await st(); seen.push(await screen()); }
  const got = [];
  for (let k = 0; k < steps.length; k++) { if (!(await back())) return { ok: false, seen, back: [...got, 'LEFT THE PAGE'] }; got.push(await screen()); }
  const want = seen.slice(0, -1).reverse();
  return { ok: JSON.stringify(got) === JSON.stringify(want), seen, back: got };
}
const PATHS = [
  ['catalogue → options → paste → review', () => STATES.catalogue(), [
    () => tap('#addBtn'), () => tap('#edPaste'),
    async () => { await page.fill('#edPasteArea', POEM_TEXT); await tap('#edPasteGo'); await page.waitForTimeout(1700); }]],
  ['catalogue → options → pages → review', () => STATES.catalogue(), [
    () => tap('#addBtn'),
    async () => { await page.setInputFiles('#edFile', [PAGE]); await page.waitForTimeout(300); },
    async () => { await tap('#edReadPages'); await page.waitForTimeout(1900); }]],
  ['catalogue → text → preferences', () => STATES.catalogue(), [() => tap('.cat-item'), () => tap('#settingsBtn')]],
  ['catalogue → own poem → preferences', () => seedPoem(), [() => tap(`.cat-item[data-id="${POEM.id}"]`), () => tap('#settingsBtn')]],
  ['catalogue → preferences', () => STATES.catalogue(), [() => tap('.cat-head [data-open-settings]')]],
  ['first visit → example poem → preferences', () => STATES['first-visit'](), [() => tap('#emptyExample'), () => tap('#settingsBtn')]],
  ['first visit → options → paste', () => STATES['first-visit'](), [() => tap('#emptyAdd'), () => tap('#edPaste')]],
  ['options → Claude chat (waits in the paste box)', () => fresh(PREVIEW, '', { nosample: true }), [() => tap('#addBtn'), () => clickChat()]],
];

/* ---------- platform conventions ---------- */
const CONVENTIONS = [
  ...PATHS.map(([name, setup, steps]) => ({ name: `Back retraces the path exactly: ${name}`, test: async () => {
    const r = await retrace(setup, steps);
    if (!r.ok) console.log(`   seen: ${r.seen.join(' → ')}\n   back: ${r.back.join(' → ')}`);
    return r.ok; } })),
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
  { name: 'owner report 2026-12-01: + → Colar texto → Back → + shows the options again (not the empty paste box)', test: async () => {
      await STATES['editor-paste'](); const same = await back();
      const onOptions = await visible('edChoose') && await visible('editor');
      await back(); await tap('#addBtn');
      return same && onOptions && await visible('edChoose') && !(await visible('edPasteStep')); } },
  { name: 'the on-screen ‹ steps back one editor screen at a time (paste → options → catalogue)', test: async () => {
      await STATES['editor-paste'](); await tap('#edBack'); const a = await visible('edChoose');
      await tap('#edBack'); return a && await visible('catalogue'); } },
  { name: 'Back walks review → pages → options → catalogue, keeping the pages', test: async () => {
      await STATES['editor-pages'](); await tap('#edReadPages'); await page.waitForTimeout(1900);
      const reviewed = await visible('edReview');
      let same = await back(); const pagesBack = await visible('edPagesStep') && (await ev(() => document.querySelectorAll('#edPages li').length)) === 2;
      same = (await back()) && same; const opts = await visible('edChoose');
      same = (await back()) && same;
      return reviewed && pagesBack && opts && same && await visible('catalogue'); } },
  { name: 'work in progress resumes on +, and Back from it still reaches the options', test: async () => {
      await STATES['editor-paste'](); await page.fill('#edPasteArea', 'Rascunho');
      await back(); await back(); await tap('#addBtn');
      const resumed = await visible('edPasteStep') && (await page.inputValue('#edPasteArea')) === 'Rascunho';
      const same = await back();
      return resumed && same && await visible('edChoose'); } },
  { name: 'removing the last page returns to the options, and Back then leaves', test: async () => {
      await STATES['editor-pages'](); await tap('#edPages li:nth-child(1) .ed-remove'); await tap('#edPages li:nth-child(1) .ed-remove');
      const opts = await visible('edChoose'); const same = await back();
      return opts && same && await visible('catalogue'); } },
  { name: 'system Back while Claude is working cancels it and returns to the options', test: async () => {
      await STATES['editor-working'](); const same = await back(); await page.waitForTimeout(1700);
      return same && await visible('edChoose') && !(await visible('edReview')); } },
  { name: '"Começar de novo" returns to the options, and Back then leaves', test: async () => {
      await STATES['editor-review'](); await tap('#edDiscard'); const opts = await visible('edChoose');
      const same = await back(); return opts && same && await visible('catalogue'); } },
  { name: 'system Back from editing a text returns to that text', test: async () => {
      await STATES['sheet-own-poem'](); await tap('#editText'); const same = await back();
      return same && await visible('contemplation') && !(await visible('editor')); } },
  { name: 'after saving a new text, Back goes to the catalogue (not back into the editor)', test: async () => {
      await STATES['editor-review'](); await tap('#edSave'); const same = await back();
      return same && await visible('catalogue') && !(await visible('editor')); } },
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
  // A signed-in viewer with Claude available (slow enough to see the working step).
  ({ ctx, page } = await openPage(browser, { width: 390, height: 760, touch: true, open: false,
    mock: { sample: { photos: { title: 'T', author: '', kind: 'poem', stanzas: [['Um verso']], doubts: [] }, paste: 'structure', delayMs: 1500 }, db: { writable: true } } }));
  cdp = await ctx.newCDPSession(page);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ctx.route('https://claude.ai/**', r => r.fulfill({ contentType: 'text/html', body: '<title>Claude</title>' }));
  // Flags for the next load: no photo reading (like any viewer but the owner), a clipboard that refuses.
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('__nosample') && window.claude) {
      const use = window.claude.use;
      window.claude = { use: name => (name === 'sample' ? Promise.resolve(null) : use(name)) };
    }
    if (sessionStorage.getItem('__noclip'))
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')), readText: () => Promise.resolve('') } });
  });
  await ctx.addInitScript(fixture => {
    const f = sessionStorage.getItem('__fresh');
    if (f === null) return;
    sessionStorage.removeItem('__fresh');
    localStorage.clear();
    localStorage.setItem('contemplacoes.texts.v1', f === '' ? JSON.stringify(fixture) : f);
  }, TEXTS);
  const selectors = AFFORDANCES.map(a => a.sel);

  // ONLY=<text> runs just the behaviour checks and conventions whose name contains <text> (for debugging).
  const ONLY = process.env.ONLY;
  if (ONLY) {
    for (const a of AFFORDANCES.filter(a => (a.sel + a.does).includes(ONLY))) {
      let ok = false, err = '';
      try { ok = await a.test(); } catch (e) { err = ' (' + e.message.split('\n')[0] + ')'; }
      check(ok, `${a.sel}: ${a.does}${err}`);
    }
    for (const c of CONVENTIONS.filter(c => c.name.includes(ONLY))) {
      let ok = false, err = '';
      try { ok = await c.test(); } catch (e) { err = ' (' + e.message.split('\n')[0] + ')'; }
      check(ok, c.name + err);
    }
    await browser.close(); return finish();
  }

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
