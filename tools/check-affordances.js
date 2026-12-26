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
const { launch, openPage, buildPreview, makePng, POEM, POEM_TEXT, TEXTS, check, finish } = require('./lib');

let page, cdp, ctx;
// A 600×800 "photographed page" (a real image, so crops can be measured).
const PAGE = { name: 'p.png', mimeType: 'image/png', buffer: makePng(600, 800) };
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
// Press and hold (a long press), then drag by dy, optionally resting at the end before letting go.
async function hold(x, y, dy, { holdMs = 650, steps = 12, rest = 0 } = {}) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(holdMs);
  for (let k = 1; k <= steps; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * k / steps }] });
    await page.waitForTimeout(30);
  }
  if (rest) await page.waitForTimeout(rest);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
}
const titles = () => ev(() => [...document.querySelectorAll('.cat-item')].map(b => b.dataset.id));
const cropRect = () => ev(() => { const a = document.getElementById('edCrop').getBoundingClientRect(), b = document.getElementById('edCropBox').getBoundingClientRect();
  return { ax: a.x, ay: a.y, aw: a.width, ah: a.height, x: b.x - a.x, y: b.y - a.y, w: b.width, h: b.height }; });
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
    for (const k of ['nosample', 'noclip', 'viewer']) { if (f[k]) sessionStorage.setItem('__' + k, '1'); else sessionStorage.removeItem('__' + k); }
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
  'editor-crop': async () => { await STATES['editor-pages'](); await tap('#edPages li:nth-child(1) .ed-page-open'); await page.waitForTimeout(200); },
  notes: async () => { await fresh(); await tap('.cat-head [data-open-settings]'); await tap('#photoNotesBtn'); },
  'import-choose': async () => { await fresh(); await catSheet(); await tap('#importBtn'); },
  'import-preview': async () => { await STATES['import-choose'](); await page.setInputFiles('#impFile', ARCH); await page.waitForTimeout(400); },
  'import-diff': async () => { await STATES['import-preview'](); await tap('.imp-see'); },
  'import-long': async () => { await STATES['import-choose'](); await page.setInputFiles('#impFile', ARCH_LONG); await page.waitForTimeout(400); },
  'share-owner': async () => { await fresh(); await catSheet(); await tap('#shareBtn'); await page.waitForTimeout(200); },
  'share-owner-link': async () => { await STATES['share-owner'](); await tap('#shareMake'); await page.waitForTimeout(300); },
  'share-viewer': async () => { await fresh(PREVIEW, '', { viewer: true }); await catSheet(); await tap('#shareBtn'); await page.waitForTimeout(200); },
  'share-text': async () => { await seedPoem(); await tap(`.cat-item[data-id="${POEM.id}"]`); await tap('#settingsBtn'); await tap('#shareTextBtn'); await page.waitForTimeout(200); },
  'text-notes': async () => { await fresh(); await tap('.cat-item'); await tap('#notesBtn'); },
  'text-notes-long': async () => { await seedTexts([{ ...TEXTS[0], notes: 'Uma linha de notas sobre este texto. '.repeat(90) }]); await tap('.cat-item'); await tap('#notesBtn'); },
  'text-notes-pages': async () => { await STATES['text-notes'](); await page.setInputFiles('#tnFile', [PAGE, PAGE]); await page.waitForTimeout(400); },
  'editor-paste': async () => { await fresh(); await tap('#addBtn'); await tap('#edPaste'); },
  'editor-working': async () => { await fresh(); await tap('#addBtn'); await tap('#edPaste'); await page.fill('#edPasteArea', POEM_TEXT); await tap('#edPasteGo'); },
  'editor-review': async () => { await fresh(); await tap('#addBtn'); await tap('#edPaste'); await page.fill('#edPasteArea', POEM_TEXT); await tap('#edPasteGo'); await page.waitForTimeout(1600); },
  'poem-line': async () => { await seedPoem(); await tap(`.cat-item[data-id="${POEM.id}"]`); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400); },
  'sheet-own-poem': async () => { await seedPoem(); await tap(`.cat-item[data-id="${POEM.id}"]`); await tap('#settingsBtn'); },
};
const seedTexts = texts => fresh(PREVIEW, JSON.stringify(texts));
// An exported library: the test poem (new), the first contemplation changed (two words added), the second as it is,
// with settings (theme, reveal mode, a position, instructions) and an order.
const CHANGED = { ...TEXTS[0], paragraphs: ['Palavra nova ' + TEXTS[0].paragraphs[0], ...TEXTS[0].paragraphs.slice(1)] };
const ARCHIVE = { format: 'contemplacoes', version: 1, texts: [POEM, CHANGED, TEXTS[1]], order: [POEM.id, TEXTS[1].id, TEXTS[0].id],
  settings: { theme: 'dark', grouping: 'word', photoNotes: 'Instruções do ficheiro', through: { [TEXTS[1].id]: 7 } } };
const ARCH = { name: 'contemplacoes.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ARCHIVE)) };
const ARCH_LONG = { name: 'muitos.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'contemplacoes', version: 1, texts: LONG })) };
const catSheet = () => tap('.cat-head [data-open-settings]');
const listTitles = () => ev(() => [...document.querySelectorAll('.cat-title')].map(t => t.textContent));
const downloads = () => ev(() => window.__downloads || []);
const store = () => ev(() => Store.get());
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
  { sel: '#prevTextBtn, #nextTextBtn', does: '《 》 open the previous / next text of the list (its order), disabled and faded at the ends', test: async () => {
      await seedPoem();
      const list = await ev(() => [...document.querySelectorAll('.cat-title')].map(t => t.textContent));
      await tap('.cat-item');
      const title = () => ev(() => document.getElementById('cTitle').textContent);
      const faded = id => ev(id => { const b = document.getElementById(id); return b.disabled && +getComputedStyle(b).opacity < .5; }, id);
      const atFirst = await faded('prevTextBtn');
      await tap('#nextTextBtn'); const t1 = await title();
      await tap('#nextTextBtn'); const t2 = await title();
      const atLast = await faded('nextTextBtn');
      await tap('#prevTextBtn'); const t3 = await title();
      const ok = list.length === 3 && atFirst && t1 === list[1] && t2 === list[2] && atLast && t3 === list[1] && await visible('memorize');
      // The list's own order (rearranged by the reader) is the order of the buttons.
      await ev(ids => Store.set({ order: ids }), [TEXTS[1].id, TEXTS[0].id, POEM.id]);
      // Now on TEXTS[0], second in the new order: 《 goes to TEXTS[1], and the start is reached.
      await tap('#prevTextBtn'); const t4 = await title();
      if (!ok) console.log('   skip', { list, atFirst, t1, t2, atLast, t3, t4 });
      return ok && t3 === TEXTS[0].title && t4 === TEXTS[1].title && await faded('prevTextBtn'); } },
  { sel: '#notesBtn', does: 'opens this text\'s notes', test: async () => {
      await STATES['text-notes']();
      return await visible('tnView') && (await ev(() => document.getElementById('tnTitle').textContent)) === TEXTS[0].title; } },
  { sel: '#tnArea', does: 'is always editable and saved as typed: kept after a reload, sent to the store, the text and the position untouched', test: async () => {
      await STATES['memorize-mid'](); const i = await idx(); await tap('#notesBtn'); await tap('#tnArea');
      await page.keyboard.type('O propósito'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('End'); await page.keyboard.type(' e o objeto.');
      await back(); const same = (await idx()) === i && await visible('memorize');
      const inStore = await ev(id => Object.entries(JSON.parse(localStorage.getItem('__mockdb') || '{}')).some(([k, v]) => k.endsWith('/texts/' + id) && v.notes === 'O propósito e o objeto.'), TEXTS[0].id);
      await page.reload(); await page.waitForTimeout(500); await tap('#notesBtn');
      const kept = (await page.inputValue('#tnArea')) === 'O propósito e o objeto.';
      const text = await ev(([id, p]) => JSON.stringify(Library.find(id).paragraphs) === p, [TEXTS[0].id, JSON.stringify(TEXTS[0].paragraphs)]);
      if (!(same && inStore && kept && text)) console.log('   tnArea', { same, inStore, kept, text });
      return same && inStore && kept && text; } },
  { sel: '#tnBack', does: 'returns to the text', test: async () => {
      await STATES['text-notes'](); await tap('#tnBack');
      return !(await visible('tnView')) && await visible('contemplation'); } },
  { sel: '#tnBody', scroll: true, does: 'scrolls long notes with a touch drag', test: async () => {
      await STATES['text-notes-long']();
      const c = await center('#tnBody'); await drag(c.x, c.y + 120, 0, -250);
      return await ev(() => document.getElementById('tnBody').scrollTop > 50); } },
  { sel: '#tnPhotos', does: 'has Claude write the notes from photos of the pages: they replace the old ones, the text is untouched', test: async () => {
      await fresh(); await ev(id => { Library.save({ ...Library.find(id), notes: 'Notas antigas' }); Store.set({ photoNotes: 'Nas notas, só o objeto.' }); }, TEXTS[0].id);
      await tap('.cat-item'); await tap('#notesBtn');
      const chooser = page.waitForEvent('filechooser', { timeout: 3000 });
      await tap('#tnPhotos'); const fc = await chooser; await fc.setFiles(PAGE); await page.waitForTimeout(400);
      const cropping = fc.isMultiple() && await visible('edCropStep'); await tap('#edCropApply');
      const lead = await ev(() => document.getElementById('edPagesLead').textContent);
      const warned = lead.includes(TEXTS[0].title) && /Substituem/.test(lead);
      await tap('#edReadPages'); await page.waitForTimeout(2000);
      const written = await visible('tnView') && (await page.inputValue('#tnArea')) === 'Resumo do Claude.';
      const call = await ev(() => window.__lastSample);
      const asked = call.images === 1 && call.effort === 'high' && call.input.includes(TEXTS[0].title) && call.input.includes('Nas notas, só o objeto.');
      const t = await ev(id => Library.find(id), TEXTS[0].id);
      const kept = JSON.stringify(t.paragraphs) === JSON.stringify(TEXTS[0].paragraphs) && t.title === TEXTS[0].title && t.notes === 'Resumo do Claude.';
      const same = await back() && await visible('contemplation') && await back() && await visible('catalogue');
      if (!(cropping && warned && written && asked && kept && same)) console.log('   tnPhotos', { cropping, warned, written, asked, kept, same });
      return cropping && warned && written && asked && kept && same; } },
  { sel: '#edNotes', does: 'edits the notes saved with the text (Claude\'s, when it read photos)', test: async () => {
      await STATES['editor-pages'](); await tap('#edReadPages'); await page.waitForTimeout(1900);
      const fromClaude = (await page.inputValue('#edNotes')) === 'Resumo do Claude.';
      await page.fill('#edNotes', 'As minhas notas'); await tap('#edSave'); await tap('#notesBtn');
      return fromClaude && (await page.inputValue('#tnArea')) === 'As minhas notas'; } },
  { sel: '#readPrevBtn, #readNextBtn', does: '《 》 while reading: the previous / next text, still reading, from its top; faded at the ends; positions untouched', test: async () => {
      await STATES['catalogue-long'](); await ev(id => Store.setThrough(id, 1e6), LONG[1].id);
      const list = await ev(() => [...document.querySelectorAll('.cat-item')].map(b => b.dataset.id));
      await tap('.cat-item'); const m = await box('#nextTextBtn'); await tap('#modeRead'); const r = await box('#readNextBtn');
      const cur = () => ev(() => Store.get().currentId);
      const faded = id => ev(id => { const b = document.getElementById(id); return b.disabled && +getComputedStyle(b).opacity < .5; }, id);
      const samePlace = Math.abs(m.x - r.x) < 1 && Math.abs(m.y - r.y) < 1, atFirst = await faded('readPrevBtn');
      await ev(() => { document.getElementById('read').scrollTop = 300; });
      await tap('#readNextBtn'); const one = await cur();
      const top = await ev(() => document.getElementById('read').scrollTop === 0) && await visible('read');
      const shown = await ev(() => document.getElementById('readText').textContent.startsWith(Library.find(Store.get().currentId).paragraphs[0]));
      const kept = (await ev(id => Store.get().through[id], LONG[1].id)) === 1e6;
      await tap('#readNextBtn'); const two = await cur(); await tap('#readPrevBtn'); const back1 = await cur();
      await ev(ids => Store.set({ order: ids }), [...list.slice(2), list[0], list[1]]); await tap('#readPrevBtn'); await tap('#readNextBtn');
      const atLast = await faded('readNextBtn');
      const same = await back() && await visible('catalogue');
      const ok = samePlace && atFirst && one === list[1] && top && shown && kept && two === list[2] && back1 === list[1] && atLast && same;
      if (!ok) console.log('   read skips', { samePlace, atFirst, one, top, shown, kept, two, back1, atLast, same, list: list.slice(0, 3) });
      return ok; } },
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
      await fc.setFiles(PAGE); await page.waitForTimeout(300);
      const cropping = await visible('edCropStep') && (await ev(() => document.getElementById('edCropImg').naturalWidth)) === 600;
      await tap('#edCropApply');
      return fc.isMultiple() && cropping && await visible('edPagesStep') && (await ev(() => document.querySelectorAll('#edPages li').length)) === 1; } },
  { sel: '#edAddPage', does: 'opens the picker again and adds the next page', test: async () => {
      await STATES['editor-pages']();
      const chooser = page.waitForEvent('filechooser', { timeout: 3000 });
      await tap('#edAddPage'); const fc = await chooser; await fc.setFiles(PAGE); await page.waitForTimeout(300);
      const cropping = await visible('edCropStep') && (await ev(() => document.getElementById('edHeading').textContent)) === 'Recortar a página 3';
      await tap('#edCropApply');
      return cropping && await visible('edPagesStep') && (await ev(() => document.querySelectorAll('#edPages li').length)) === 3; } },
  { sel: '#edCropRetake', does: 'opens the camera/picker again; the new photo replaces this page, uncropped', test: async () => {
      await STATES['editor-crop']();
      const r = await cropRect(); await drag(r.ax + r.aw - 4, r.ay + r.ah - 4, -r.aw / 2, -r.ah / 2, 300);
      const chooser = page.waitForEvent('filechooser', { timeout: 3000 });
      await tap('#edCropRetake'); const fc = await chooser;
      await fc.setFiles({ name: 'q.png', mimeType: 'image/png', buffer: makePng(800, 500) }); await page.waitForTimeout(400);
      const r2 = await cropRect();
      const replaced = await visible('edCropStep') && (await ev(() => document.getElementById('edCropImg').naturalWidth)) === 800
        && Math.abs(r2.w - r2.aw) < 2 && Math.abs(r2.h - r2.ah) < 2 && r2.aw > r2.ah;
      await tap('#edCropApply');
      const tiles = await ev(() => document.querySelectorAll('#edPages li').length);
      await tap('#edReadPages'); await page.waitForTimeout(1900);
      const dims = await ev(() => window.__lastDims);
      return replaced && tiles === 2 && dims[0][0] === 800 && dims[0][1] === 500; } },
  { sel: '.ed-remove', does: 'takes that page out', test: async () => {
      await STATES['editor-pages'](); await tap('#edPages li:nth-child(1) .ed-remove');
      return (await ev(() => document.querySelectorAll('#edPages li').length)) === 1; } },
  { sel: '#edReadPages', does: 'sends all pages to Claude and opens the review', test: async () => {
      await STATES['editor-pages'](); await tap('#edReadPages'); await page.waitForTimeout(1900);
      return await visible('edReview') && (await ev(() => window.__lastSample.images)) === 2 && (await ev(() => document.querySelectorAll('#edPhotosView img').length)) === 2; } },
  { sel: '.ed-page-open', does: 'opens that page to crop it', test: async () => {
      await STATES['editor-pages'](); await tap('#edPages li:nth-child(2) .ed-page-open');
      return await visible('edCropStep') && (await ev(() => document.getElementById('edHeading').textContent)) === 'Recortar a página 2'
        && (await ev(() => document.getElementById('edCropImg').naturalWidth)) === 600; } },
  { sel: '.crop', does: 'a corner or side resizes the crop, inside moves it, the dimmed part draws a new one', test: async () => {
      await STATES['editor-crop']();
      const r0 = await cropRect();
      const whole = Math.abs(r0.w - r0.aw) < 2 && Math.abs(r0.h - r0.ah) < 2;
      await drag(r0.ax + r0.aw - 4, r0.ay + r0.ah - 4, -r0.aw / 2, -r0.ah / 2, 300); // bottom-right corner
      const r1 = await cropRect();
      const resized = Math.abs(r1.w - r0.aw / 2) < 8 && Math.abs(r1.h - r0.ah / 2) < 8 && r1.x < 2 && r1.y < 2;
      await drag(r1.ax + r1.w / 2, r1.ay + r1.h / 2, 40, 30, 300); // inside: move
      const r2 = await cropRect();
      const moved = Math.abs(r2.x - 40) < 4 && Math.abs(r2.y - 30) < 4 && Math.abs(r2.w - r1.w) < 2;
      await drag(r2.ax + r2.x, r2.ay + r2.y + r2.h / 2, -30, 0, 300); // left side
      const r3 = await cropRect();
      const side = Math.abs(r3.x - 10) < 4 && Math.abs(r3.w - (r2.w + 30)) < 4 && Math.abs(r3.h - r2.h) < 2;
      await drag(r3.ax + r3.aw * 0.7, r3.ay + r3.ah * 0.7, r3.aw * 0.2, r3.ah * 0.2, 300); // dimmed part: a new crop
      const r4 = await cropRect();
      const drawn = Math.abs(r4.x - r3.aw * 0.7) < 4 && Math.abs(r4.w - r3.aw * 0.2) < 4 && Math.abs(r4.h - r3.ah * 0.2) < 4;
      if (!(whole && resized && moved && side && drawn)) console.log('   crop', { whole, resized, moved, side, drawn });
      return whole && resized && moved && side && drawn && await visible('edCropStep'); } },
  { sel: '#edCropApply', does: 'keeps the crop: the page shows it, and only that part is sent to Claude', test: async () => {
      await STATES['editor-crop']();
      const r = await cropRect();
      await drag(r.ax + r.aw - 4, r.ay + r.ah - 4, -r.aw / 2, -r.ah / 2, 300);
      await tap('#edCropApply');
      const tile = await ev(() => { const i = document.querySelector('#edPages li:nth-child(1) img'); return { alt: i.alt, w: i.naturalWidth }; });
      const back = await visible('edPagesStep') && /recortada/.test(tile.alt) && Math.abs(tile.w - 300) < 6;
      await tap('#edReadPages'); await page.waitForTimeout(1900);
      const dims = await ev(() => window.__lastDims);
      const sent = Math.abs(dims[0][0] - 300) < 6 && Math.abs(dims[0][1] - 400) < 6 && dims[1][0] === 600 && dims[1][1] === 800;
      const shown = await ev(() => document.querySelector('#edPhotosView img').naturalWidth);
      if (!(back && sent)) console.log('   apply', tile, dims);
      return back && sent && Math.abs(shown - 300) < 6 && await visible('edReview'); } },
  { sel: '#edCropReset', does: 'goes back to the whole page (and is disabled when it already is)', test: async () => {
      await STATES['editor-crop']();
      const off = await ev(() => document.getElementById('edCropReset').disabled);
      const r = await cropRect();
      await drag(r.ax + 4, r.ay + 4, r.aw / 3, r.ah / 3, 300);
      const on = await ev(() => !document.getElementById('edCropReset').disabled);
      await tap('#edCropReset');
      const r2 = await cropRect();
      return off && on && Math.abs(r2.w - r2.aw) < 2 && Math.abs(r2.h - r2.ah) < 2 && r2.x < 1 && await ev(() => document.getElementById('edCropReset').disabled); } },
  { sel: '#photoNotesBtn', does: 'opens the reader\'s instructions for Claude', test: async () => {
      await STATES['sheet-from-catalogue'](); await tap('#photoNotesBtn');
      return await visible('notesView') && await visible('notesArea'); } },
  { sel: '#notesArea', does: 'keeps the instructions (after a reload too) and sends them, with effort high, with every photo reading and in the chat prompt', test: async () => {
      const NOTE = 'Títulos em maiúsculas: só as iniciais em maiúscula.';
      await STATES.notes(); await tap('#notesArea'); await page.keyboard.type(NOTE); await page.waitForTimeout(200);
      await page.reload(); await page.waitForTimeout(400);
      await tap('.cat-head [data-open-settings]');
      const summary = (await ev(() => document.getElementById('photoNotesNote').textContent)).includes('Títulos em maiúsculas');
      await tap('#photoNotesBtn'); const kept = (await page.inputValue('#notesArea')) === NOTE;
      await back(); await back(); await tap('#addBtn');
      await page.setInputFiles('#edFile', [PAGE, PAGE]); await page.waitForTimeout(300); await tap('#edReadPages'); await page.waitForTimeout(1900);
      const call = await ev(() => window.__lastSample);
      const sent = call.input.includes(NOTE) && call.effort === 'high' && call.tier === 'complex';
      await fresh(PREVIEW, '', { nosample: true }); await tap('.cat-head [data-open-settings]'); await tap('#photoNotesBtn');
      await tap('#notesArea'); await page.keyboard.type(NOTE); await back(); await back(); await tap('#addBtn');
      const url = await clickChat();
      const chat = new URL(url).searchParams.get('q').includes(NOTE) && (await ev(() => navigator.clipboard.readText())).includes(NOTE);
      if (!(summary && kept && sent && chat)) console.log('   notes', { summary, kept, sent, chat, effort: call.effort });
      return summary && kept && sent && chat; } },
  { sel: '#notesBack', does: 'returns to the preferences, still open', test: async () => {
      await STATES.notes(); await tap('#notesBack');
      return !(await visible('notesView')) && await sheetOpen() && await visible('catalogue'); } },
  { sel: '#exportBtn', does: 'saves one file with everything that is the reader\'s: texts, order, positions, settings, instructions', test: async () => {
      await STATES['sheet-from-catalogue']();
      await ev(id => { Store.set({ photoNotes: 'Nota minha', grouping: 'sentence' }); Store.setThrough(id, 3); }, TEXTS[1].id);
      await tap('#exportBtn'); await page.waitForTimeout(300);
      const d = await downloads(); const f = d.length === 1 && JSON.parse(d[0].text);
      return /^contemplacoes-\d{4}-\d\d-\d\d\.json$/.test(d[0].filename) && f.format === 'contemplacoes' && f.texts.length === 2 && f.order.length === 2
        && f.settings.photoNotes === 'Nota minha' && f.settings.grouping === 'sentence' && f.settings.through[TEXTS[1].id] === 3
        && /exportada/.test(await ev(() => document.getElementById('libNote').textContent)); } },
  { sel: '#importBtn', does: 'opens Importar above the preferences', test: async () => {
      await STATES['sheet-from-catalogue'](); await tap('#importBtn');
      return await visible('impChoose') && await sheetOpen(); } },
  { sel: '#impPick', does: 'opens the file picker; the chosen file shows what it brings: new, different, already yours', test: async () => {
      await STATES['import-choose']();
      const chooser = page.waitForEvent('filechooser', { timeout: 3000 });
      await tap('#impPick'); const fc = await chooser; await fc.setFiles(ARCH); await page.waitForTimeout(400);
      const text = await ev(() => document.getElementById('impList').textContent);
      const at = s => text.indexOf(s);
      return await visible('impPreview') && at('Novos') < at(POEM.title) && at(POEM.title) < at('Diferentes') && at('Diferentes') < at(TEXTS[0].title)
        && at(TEXTS[0].title) < at('Já tens') && at('Já tens') < at(TEXTS[1].title); } },
  { sel: '.pick input:not(#impSettings)', does: 'ticks a text in or out: of an import (a new text), or of a share', test: async () => {
      await STATES['import-preview'](); await tap('#impList .pick input'); await tap('#impApply');
      const notAdded = !(await listTitles()).includes(POEM.title);
      await STATES['share-viewer'](); await tap('#shareList .pick input'); await tap('#shareFile'); await page.waitForTimeout(300);
      const d = await downloads(); const f = d.length && JSON.parse(d[0].text);
      return notAdded && f.texts.length === 1 && f.texts[0].id === TEXTS[1].id; } },
  { sel: '.imp-choice button', does: 'per text that differs: keep mine (chosen at first) or use the one received', test: async () => {
      await STATES['import-preview']();
      const first = await ev(() => document.querySelector('.imp-choice button.on').dataset.value);
      await tap('.imp-choice [data-value="theirs"]'); await tap('#impApply');
      const taken = await ev(id => Library.find(id).paragraphs[0].startsWith('Palavra nova'), TEXTS[0].id);
      await STATES['import-preview'](); await tap('#impApply');
      const kept = await ev(([id, p]) => Library.find(id).paragraphs[0] === p, [TEXTS[0].id, TEXTS[0].paragraphs[0]]);
      return first === 'mine' && taken && kept; } },
  { sel: '.imp-see', does: 'shows the two versions with the different words marked', test: async () => {
      await STATES['import-preview'](); await tap('.imp-see');
      const ins = await ev(() => [...document.querySelectorAll('#diffBody ins')].map(e => e.textContent));
      const del = await ev(() => document.querySelectorAll('#diffBody del').length);
      return await visible('impDiff') && JSON.stringify(ins) === '["Palavra","nova"]' && del === 0; } },
  { sel: '#diffKeep, #diffTake', does: 'choose the version from the comparison, and return to the list with that choice', test: async () => {
      await STATES['import-diff'](); await tap('#diffTake');
      const a = await visible('impPreview') && (await ev(() => document.querySelector('.imp-choice button.on').dataset.value)) === 'theirs';
      await tap('.imp-see'); const marked = await ev(() => document.getElementById('diffTake').classList.contains('on'));
      await tap('#diffKeep');
      return a && marked && (await ev(() => document.querySelector('.imp-choice button.on').dataset.value)) === 'mine'; } },
  { sel: '#impSettings', does: 'ticked: the file\'s settings, positions, instructions and order are used; unticked: they are not', test: async () => {
      await STATES['import-preview'](); const ticked = await ev(() => document.getElementById('impSettings').checked);
      await tap('#impApply'); const s = await store();
      const used = s.theme === 'dark' && s.grouping === 'word' && s.photoNotes === 'Instruções do ficheiro' && s.through[TEXTS[1].id] === 7
        && (await listTitles())[0] === POEM.title;
      await STATES['import-preview'](); await tap('#impSettings'); await tap('#impApply'); const s2 = await store(); const t2 = await listTitles();
      return ticked && used && s2.theme === 'auto' && s2.photoNotes === '' && t2[t2.length - 1] === POEM.title; } },
  { sel: '#impApply', does: 'adds the texts and returns to the catalogue, the screens and the sheet closed', test: async () => {
      await STATES['import-preview'](); await tap('#impApply');
      return await visible('catalogue') && !(await visible('xView')) && !(await sheetOpen()) && (await listTitles()).includes(POEM.title)
        && await ev(() => !history.state || history.state.ctp === 'cat'); } },
  { sel: '#emptyImport', does: 'on the first screen (as after clearing the browser), restores an export: texts, order, settings', test: async () => {
      await STATES['first-visit'](); await tap('#emptyImport');
      const choose = await visible('impChoose');
      await page.setInputFiles('#impFile', ARCH); await page.waitForTimeout(400); await tap('#impApply');
      const t = await listTitles(); const s = await store();
      return choose && JSON.stringify(t) === JSON.stringify([POEM.title, TEXTS[1].title, TEXTS[0].title]) && s.theme === 'dark' && s.through[TEXTS[1].id] === 7
        && (await ev(id => Library.find(id).paragraphs[0].startsWith('Palavra nova'), TEXTS[0].id)); } },
  { sel: '#shareBtn', does: 'opens Partilhar with every text ticked (the owner can make a link)', test: async () => {
      await STATES['share-owner']();
      const boxes = await ev(() => [...document.querySelectorAll('#shareList input')].map(b => b.checked));
      return await visible('shareStep') && boxes.length === 2 && boxes.every(Boolean) && await visible('shareMake') && !(await visible('shareFile')); } },
  { sel: '#shareTextBtn', does: 'from a text\'s preferences, shares just that text', test: async () => {
      await STATES['share-text']();
      return await visible('shareStep') && (await ev(() => document.getElementById('shareList').innerText)).includes(POEM.title)
        && (await ev(() => document.querySelectorAll('#shareList .x-item').length)) === 1 && (await ev(() => !document.querySelector('#shareList input'))); } },
  { sel: '#shareMake', does: 'stores the chosen texts and makes a link to them', test: async () => {
      await STATES['share-owner'](); await tap('#shareList .pick:nth-child(2) input'); await tap('#shareMake'); await page.waitForTimeout(300);
      const link = await page.inputValue('#shareUrl'); const m = link.match(/^https:\/\/claude\.ai\/artifact\/PDXtrAH1Bn8z3TXtqrvWWG#p-([a-z0-9]{10})$/);
      const doc = m && await ev(code => JSON.parse(localStorage.getItem('__mockdb'))['shares/' + code], m[1]);
      return !!doc && doc.texts.length === 1 && doc.texts[0].id === TEXTS[0].id && await visible('shareResult'); } },
  { sel: '#shareCopy', does: 'copies the link', test: async () => {
      await STATES['share-owner-link'](); await tap('#shareCopy');
      return (await ev(() => navigator.clipboard.readText())) === (await page.inputValue('#shareUrl')); } },
  { sel: '#shareWa', does: 'opens WhatsApp with a message holding the link, to choose the contact', test: async () => {
      await STATES['share-owner-link'](); const link = await page.inputValue('#shareUrl');
      const popup = page.waitForEvent('popup', { timeout: 3000 }); await tap('#shareWa');
      const tab = await popup; const url = tab.url(); await tab.close(); await page.waitForTimeout(200);
      return url.startsWith('https://wa.me/') && new URL(url).searchParams.get('text').includes(link); } },
  { sel: '#shareUrl', does: 'holds the link, readable and selectable', test: async () => {
      await STATES['share-owner-link']();
      return /#p-[a-z0-9]{10}$/.test(await page.inputValue('#shareUrl')) && await ev(() => document.getElementById('shareUrl').readOnly); } },
  { sel: '#shareFile', does: 'a Viewer (who cannot make links) saves a file with only the chosen texts', test: async () => {
      await STATES['share-viewer']();
      const linkHidden = !(await visible('shareMake'));
      await tap('#shareFile'); await page.waitForTimeout(300);
      const d = await downloads(); const f = d.length && JSON.parse(d[0].text);
      return linkHidden && /^contemplacoes-partilha-\d{4}-\d\d-\d\d\.json$/.test(d[0].filename) && f.texts.length === 2 && !('settings' in f) && !('order' in f); } },
  { sel: '#xBack', does: 'steps back one screen (comparison → list → choose a file → preferences)', test: async () => {
      await STATES['import-diff'](); await tap('#xBack'); const a = await visible('impPreview');
      await tap('#xBack'); const b = await visible('impChoose');
      await tap('#xBack');
      return a && b && !(await visible('xView')) && await sheetOpen(); } },
  { sel: '#xBody', scroll: true, does: 'scrolls a long list (here, a file with many texts) with a touch drag', test: async () => {
      await STATES['import-long']();
      const over = await ev(() => { const b = document.getElementById('xBody'); return b.scrollHeight > b.clientHeight + 2; });
      const c = await center('#xBody'); await drag(c.x, c.y + 120, 0, -250);
      return over && await ev(() => document.getElementById('xBody').scrollTop > 50); } },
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
  if (vis('tnView')) return 'text notes';
  if (vis('xView')) return ['impChoose', 'impPreview', 'impDiff', 'shareStep'].find(vis) || 'x?';
  if (vis('notesView')) return 'notes';
  if (vis('sheet')) return 'sheet';
  if (vis('editor')) return ['edChoose', 'edPagesStep', 'edCropStep', 'edPasteStep', 'edWorking', 'edReview'].find(vis) || 'editor?';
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
  ['catalogue → options → a photo (straight to cropping it)', () => STATES.catalogue(), [
    () => tap('#addBtn'),
    async () => { await page.setInputFiles('#edFile', [PAGE]); await page.waitForTimeout(300); }]],
  ['catalogue → options → pages → add one more photo (cropping it)', () => STATES.catalogue(), [
    () => tap('#addBtn'),
    async () => { await page.setInputFiles('#edFile', [PAGE, PAGE]); await page.waitForTimeout(300); },
    async () => { await page.setInputFiles('#edFile', [PAGE]); await page.waitForTimeout(300); }]],
  ['catalogue → options → pages → review', () => STATES.catalogue(), [
    () => tap('#addBtn'),
    async () => { await page.setInputFiles('#edFile', [PAGE, PAGE]); await page.waitForTimeout(300); },
    async () => { await tap('#edReadPages'); await page.waitForTimeout(1900); }]],
  ['catalogue → options → pages → crop a page', () => STATES.catalogue(), [
    () => tap('#addBtn'),
    async () => { await page.setInputFiles('#edFile', [PAGE, PAGE]); await page.waitForTimeout(300); },
    () => tap('#edPages li:nth-child(2) .ed-page-open')]],
  ['catalogue → text → preferences', () => STATES.catalogue(), [() => tap('.cat-item'), () => tap('#settingsBtn')]],
  ['catalogue → text → notes', () => STATES.catalogue(), [() => tap('.cat-item'), () => tap('#notesBtn')]],
  ['catalogue → text → notes → a photo (cropping it)', () => STATES.catalogue(), [() => tap('.cat-item'), () => tap('#notesBtn'),
    async () => { await page.setInputFiles('#tnFile', [PAGE]); await page.waitForTimeout(400); }]],
  ['catalogue → text → notes → pages → crop a page', () => STATES.catalogue(), [() => tap('.cat-item'), () => tap('#notesBtn'),
    async () => { await page.setInputFiles('#tnFile', [PAGE, PAGE]); await page.waitForTimeout(400); }, () => tap('#edPages li:nth-child(1) .ed-page-open')]],
  ['catalogue → own poem → preferences', () => seedPoem(), [() => tap(`.cat-item[data-id="${POEM.id}"]`), () => tap('#settingsBtn')]],
  ['catalogue → preferences', () => STATES.catalogue(), [() => tap('.cat-head [data-open-settings]')]],
  ['catalogue → preferences → Importar → a file → its differences', () => STATES.catalogue(), [
    () => catSheet(), () => tap('#importBtn'),
    async () => { await page.setInputFiles('#impFile', ARCH); await page.waitForTimeout(400); }, () => tap('.imp-see')]],
  ['catalogue → preferences → Partilhar', () => STATES.catalogue(), [() => catSheet(), () => tap('#shareBtn')]],
  ['own text → preferences → Partilhar (this text)', () => seedPoem(), [() => tap(`.cat-item[data-id="${POEM.id}"]`), () => tap('#settingsBtn'), () => tap('#shareTextBtn')]],
  ['first visit → restore → a file', () => STATES['first-visit'](), [() => tap('#emptyImport'),
    async () => { await page.setInputFiles('#impFile', ARCH); await page.waitForTimeout(400); }]],
  ['catalogue → preferences → instructions for Claude', () => STATES.catalogue(), [() => tap('.cat-head [data-open-settings]'), () => tap('#photoNotesBtn')]],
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
  { name: 'Escape on the instructions returns to the preferences; Escape again closes them', test: async () => {
      await STATES.notes(); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      const a = !(await visible('notesView')) && await sheetOpen();
      await page.keyboard.press('Escape'); await page.waitForTimeout(450);
      return a && !(await sheetOpen()) && await visible('catalogue') && await ev(() => !history.state || history.state.ctp === 'cat'); } },
  { name: 'the instructions are offered only from the catalogue\'s preferences (not inside a text)', test: async () => {
      await STATES['sheet-from-contemplation'](); const inText = await visible('photoNotesBtn');
      await STATES['sheet-from-catalogue'](); return !inText && await visible('photoNotesBtn'); } },
  { name: '《 》: a text resumes where it was left, a finished one starts again; Back then goes straight to the list', test: async () => {
      await STATES['memorize-mid'](); const mid = await idx();
      await ev(id => Store.setThrough(id, 1e6), TEXTS[1].id); // the next text was finished
      await tap('#nextTextBtn'); const fresh2 = (await idx()) === -1;
      await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
      await tap('#prevTextBtn'); const resumed = (await idx()) === mid;
      await tap('#nextTextBtn'); const kept = (await idx()) === 1;
      const same = await back();
      return fresh2 && resumed && kept && same && await visible('catalogue') && await ev(() => !history.state || history.state.ctp === 'cat'); } },
  { name: '《 》 are not shown when the list has a single text', test: async () => {
      await seedTexts([TEXTS[0]]); await tap('.cat-item'); await tap('#modeRead');
      const reading = await visible('read') && !(await visible('readPrevBtn')) && !(await visible('readNextBtn')); await tap('#modeMem');
      return reading && !(await visible('prevTextBtn')) && !(await visible('nextTextBtn')) && await visible('prevBtn') && await visible('nextBtn'); } },
  { name: 'at 360 px wide, "Recomeçar?" fits between the step arrows', test: async () => {
      await page.setViewportSize({ width: 360, height: 640 });
      await STATES['memorize-mid'](); await tap('#restartBtn');
      const r = await box('#restartBtn'), a = await box('#prevBtn'), b = await box('#nextBtn');
      const icon = x => ({ l: x.x + x.width / 2 - 15, r: x.x + x.width / 2 + 15 });
      const fits = r.x >= icon(a).r && r.x + r.width <= icon(b).l;
      await page.setViewportSize({ width: 390, height: 760 });
      if (!fits) console.log('   restart', r, a, b);
      return fits; } },
  { name: 'a link ending in #importar opens Importar; Back returns to the catalogue', test: async () => {
      await fresh(PREVIEW + '#importar'); const a = await visible('impChoose');
      const same = await back();
      return a && same && await visible('catalogue') && !(await visible('xView')); } },
  { name: 'a shared link (#p-…) opens its texts, ready to add; Back returns to the catalogue', test: async () => {
      await fresh();
      await ev(p => { const o = JSON.parse(localStorage.getItem('__mockdb') || '{}'); o['shares/abc123def4'] = { texts: [p], createdAt: 1 }; localStorage.setItem('__mockdb', JSON.stringify(o)); }, POEM);
      await page.goto(PREVIEW + '#p-abc123def4'); await page.waitForTimeout(500);
      const shown = await visible('impPreview') && (await ev(() => document.getElementById('impList').innerText)).includes(POEM.title) && !(await visible('impSettingsRow'));
      const same = await back(); const backOk = same && await visible('catalogue');
      await page.goto(PREVIEW + '#p-abc123def4'); await page.waitForTimeout(500); await tap('#impApply');
      return shown && backOk && (await listTitles()).includes(POEM.title) && await ev(() => location.hash === ''); } },
  { name: 'a shared link that no longer exists says so', test: async () => {
      await fresh(); await page.goto(PREVIEW + '#p-zzzz9999zz'); await page.waitForTimeout(500);
      return await visible('impChoose') && /já não é válida/.test(await ev(() => document.getElementById('impError').textContent)); } },
  { name: 'Escape on the import screens goes back one screen at a time, then closes the sheet', test: async () => {
      await STATES['import-preview'](); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      const a = await visible('impChoose'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      const b = !(await visible('xView')) && await sheetOpen(); await page.keyboard.press('Escape'); await page.waitForTimeout(450);
      return a && b && !(await sheetOpen()); } },
  { name: 'a file that is not an export is refused with a clear message', test: async () => {
      await STATES['import-choose'](); await page.setInputFiles('#impFile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') }); await page.waitForTimeout(300);
      return await visible('impChoose') && /não é uma exportação/.test(await ev(() => document.getElementById('impError').textContent)); } },
  { name: 'notes: Escape returns to the text; arrow keys while typing do not step through it', test: async () => {
      await STATES['memorize-mid'](); const i = await idx(); await tap('#notesBtn'); await tap('#tnArea');
      await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      return !(await visible('tnView')) && await visible('contemplation') && (await idx()) === i; } },
  { name: 'notes: Cancelar while Claude reads returns to the pages, and Back to the notes, unchanged', test: async () => {
      await STATES['text-notes-pages'](); await tap('#edReadPages'); await tap('#edCancel');
      const pages = await visible('edPagesStep'); const same = await back(); await page.waitForTimeout(1700);
      return pages && same && await visible('tnView') && (await page.inputValue('#tnArea')) === ''; } },
  { name: 'notes: a new text in progress (its pages) waits untouched while notes are read for another', test: async () => {
      await STATES['editor-pages'](); await back(); await back();
      await tap('.cat-item'); await tap('#notesBtn'); await page.setInputFiles('#tnFile', [PAGE, PAGE, PAGE]); await page.waitForTimeout(400);
      const three = (await ev(() => document.querySelectorAll('#edPages li').length)) === 3;
      await tap('#edReadPages'); await page.waitForTimeout(1900); await back(); await back(); await tap('#addBtn');
      return three && await visible('edPagesStep') && (await ev(() => document.querySelectorAll('#edPages li').length)) === 2
        && (await ev(() => document.getElementById('edHeading').textContent)) === 'Novo texto'; } },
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
  { name: 'Back (or ‹) from cropping returns to the pages and leaves the page as it was', test: async () => {
      await STATES['editor-crop']();
      const r = await cropRect(); await drag(r.ax + r.aw - 4, r.ay + r.ah - 4, -r.aw / 2, -r.ah / 2, 300);
      const same = await back();
      const a = await visible('edPagesStep') && !/recortada/.test(await ev(() => document.querySelector('#edPages li img').alt));
      await tap('#edPages li:nth-child(1) .ed-page-open'); const r2 = await cropRect();
      const fresh = Math.abs(r2.w - r2.aw) < 2; // reopening starts from the page as it is, not the abandoned box
      await drag(r2.ax + r2.aw - 4, r2.ay + r2.ah - 4, -r2.aw / 2, -r2.ah / 2, 300);
      await tap('#edBack');
      const b = await visible('edPagesStep') && !/recortada/.test(await ev(() => document.querySelector('#edPages li img').alt));
      await tap('#edReadPages'); await page.waitForTimeout(1900);
      const dims = await ev(() => window.__lastDims);
      return same && a && fresh && b && dims[0][0] === 600; } },
  { name: 'right after a photo, Back (or ‹) drops it, as the camera\'s own cancel would; "Usar" keeps it', test: async () => {
      await STATES['editor-choose'](); await page.setInputFiles('#edFile', [PAGE]); await page.waitForTimeout(300);
      const a = await visible('edCropStep'); const same = await back();
      const dropped = await visible('edChoose') && (await ev(() => document.querySelectorAll('#edPages li').length)) === 0;
      await page.setInputFiles('#edFile', [PAGE]); await page.waitForTimeout(300); await tap('#edBack');
      const dropped2 = await visible('edChoose');
      await STATES['editor-pages'](); await page.setInputFiles('#edFile', [PAGE]); await page.waitForTimeout(300);
      const same2 = await back();
      const kept2 = await visible('edPagesStep') && (await ev(() => document.querySelectorAll('#edPages li').length)) === 2;
      await page.setInputFiles('#edFile', [PAGE]); await page.waitForTimeout(300); await tap('#edCropApply');
      const kept3 = await visible('edPagesStep') && (await ev(() => document.querySelectorAll('#edPages li').length)) === 3;
      const same3 = await back(); // after "Usar", Back goes to the options, not into the cropper again
      if (!(a && same && dropped && dropped2 && same2 && kept2 && kept3 && same3)) console.log('   snap', { a, same, dropped, dropped2, same2, kept2, kept3 });
      return a && same && dropped && dropped2 && same2 && kept2 && kept3 && same3 && await visible('edChoose'); } },
  { name: 'a cropped page reopens with its crop, and can be cropped again', test: async () => {
      await STATES['editor-crop']();
      const r = await cropRect(); await drag(r.ax + r.aw - 4, r.ay + r.ah - 4, -r.aw / 2, -r.ah / 2, 300);
      await tap('#edCropApply'); await tap('#edPages li:nth-child(1) .ed-page-open');
      const r2 = await cropRect();
      return Math.abs(r2.w - r2.aw / 2) < 8 && Math.abs(r2.h - r2.ah / 2) < 8; } },
  { name: 'reorder: press and hold a text, drag it down, let go — it moves there (not opened), and stays after reload', test: async () => {
      await STATES.catalogue();
      const before = await titles();
      const b = await box('.cat-list li[data-own]');
      await hold(b.x + b.width / 2, b.y + b.height / 2, b.height * 1.1);
      const after = await titles();
      const moved = JSON.stringify(after) === JSON.stringify([before[1], before[0]]) && await visible('catalogue') && !(await visible('contemplation'));
      await page.reload(); await page.waitForTimeout(400);
      const kept = JSON.stringify(await titles()) === JSON.stringify(after);
      const synced = await ev(() => JSON.parse(localStorage.getItem('contemplacoes.v1@u_test')).order.join(','));
      await tap('.cat-item'); // and a tap afterwards opens normally
      const opens = await visible('contemplation') && (await ev(() => Store.get().currentId)) === after[0];
      if (!(moved && kept && opens)) console.log('   reorder', before, after, synced);
      return moved && kept && opens && synced.startsWith(after.join(',')); } },
  { name: 'reorder: a quick drag still scrolls the list and moves nothing; a quick tap still opens', test: async () => {
      await STATES['catalogue-long']();
      const before = await titles();
      const c = await center('#catList'); await drag(c.x, c.y + 100, 0, -250);
      const scrolled = await ev(() => document.getElementById('catList').scrollTop > 50);
      const same = JSON.stringify(await titles()) === JSON.stringify(before);
      await tap('.cat-list li[data-own]:nth-child(6) .cat-item');
      return scrolled && same && await visible('contemplation'); } },
  { name: 'reorder: holding a lifted text near the bottom edge scrolls the list, so it can go far', test: async () => {
      await STATES['catalogue-long']();
      const before = await titles();
      const b = await box('.cat-list li[data-own]'); const l = await box('#catList');
      await hold(b.x + b.width / 2, b.y + b.height / 2, l.y + l.height - 20 - (b.y + b.height / 2), { rest: 1500 });
      const after = await titles();
      return after.indexOf(before[0]) > 6 && after.length === before.length; } },
  { name: 'reorder: dragging with a mouse moves a text; Escape mid-drag puts it back; Alt+↑/↓ moves the focused one', test: async () => {
      await STATES.catalogue();
      const before = await titles();
      const b = await box('.cat-list li[data-own]');
      await page.mouse.move(b.x + 40, b.y + b.height / 2); await page.mouse.down();
      for (let k = 1; k <= 10; k++) { await page.mouse.move(b.x + 40, b.y + b.height / 2 + b.height * 1.1 * k / 10); await page.waitForTimeout(20); }
      await page.mouse.up(); await page.waitForTimeout(500);
      const mouse = JSON.stringify(await titles()) === JSON.stringify([before[1], before[0]]) && !(await visible('contemplation'));
      const b2 = await box('.cat-list li[data-own]');
      await page.mouse.move(b2.x + 40, b2.y + b2.height / 2); await page.mouse.down();
      for (let k = 1; k <= 10; k++) { await page.mouse.move(b2.x + 40, b2.y + b2.height / 2 + b2.height * 1.1 * k / 10); await page.waitForTimeout(20); }
      await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.mouse.up(); await page.waitForTimeout(400);
      const esc = JSON.stringify(await titles()) === JSON.stringify([before[1], before[0]]);
      await page.focus('.cat-list li[data-own]:nth-child(1) .cat-item'); await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(200);
      const keys = JSON.stringify(await titles()) === JSON.stringify(before) && (await ev(() => document.activeElement.dataset.id)) === before[1];
      if (!(mouse && esc && keys)) console.log('   mouse/keys', { mouse, esc, keys });
      return mouse && esc && keys; } },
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
    mock: { sample: { photos: { title: 'T', author: '', kind: 'poem', stanzas: [['Um verso']], doubts: [], about: 'Resumo do Claude.' }, paste: 'structure', delayMs: 1500 }, db: { writable: true } } }));
  cdp = await ctx.newCDPSession(page);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ctx.route('https://claude.ai/**', r => r.fulfill({ contentType: 'text/html', body: '<title>Claude</title>' }));
  await ctx.route('https://wa.me/**', r => r.fulfill({ contentType: 'text/html', body: '<title>WhatsApp</title>' }));
  // Flags for the next load: no photo reading (like any viewer but the owner), a clipboard that refuses.
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('__nosample') && window.claude) {
      const use = window.claude.use;
      window.claude = { use: name => (name === 'sample' ? Promise.resolve(null) : use(name)) };
    }
    if (sessionStorage.getItem('__viewer') && window.claude) { // a Viewer: reads, never writes the store
      const use = window.claude.use;
      window.claude = { use: async name => { const r = await use(name); return name === 'user' && r ? { ...r, isOwner: async () => false, canEdit: async () => false, can: async () => false } : r; } };
    }
    if (sessionStorage.getItem('__noclip'))
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')), readText: () => Promise.resolve('') } });
  });
  await ctx.addInitScript(fixture => {
    const f = sessionStorage.getItem('__fresh');
    if (f === null) return;
    sessionStorage.removeItem('__fresh');
    localStorage.clear();
    localStorage.setItem('contemplacoes.texts.v1@u_test', f === '' ? JSON.stringify(fixture) : f);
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

  // SHARD=0/n: discovery only; SHARD=1/n … (n-1)/n: an equal part each of the behaviours and conventions. All = the
  // whole audit (tools/check-all.js runs them side by side). Without SHARD, everything runs in order.
  const [shard, shards] = (process.env.SHARD || '').split('/').map(Number);
  const mine = k => !shards || (shard > 0 && k % (shards - 1) === shard - 1);
  if (!shards || shard === 0) {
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
  }

  console.log('\n— Behaviour: each affordance does what it signals —');
  for (const [k, a] of AFFORDANCES.entries()) {
    if (!mine(k)) continue;
    let ok = false, err = '';
    try { ok = await a.test(); } catch (e) { err = ' (' + e.message.split('\n')[0] + ')'; }
    check(ok, `${a.sel}: ${a.does}${err}`);
  }

  console.log('\n— Platform conventions —');
  for (const [k, c] of CONVENTIONS.entries()) {
    if (!mine(k)) continue;
    let ok = false, err = '';
    try { ok = await c.test(); } catch (e) { err = ' (' + e.message.split('\n')[0] + ')'; }
    check(ok, c.name + err);
  }
  await browser.close();
  finish();
})();
