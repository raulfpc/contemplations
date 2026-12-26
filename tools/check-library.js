// The reader's own texts: adding (paste, photographs), the review step, verse and
// stanza modes, editing, deleting, persistence and sync. Runs three viewers:
//   A. no Claude viewer at all (a plain browser): paste only, saved locally
//   B. signed-in owner: Claude reads photographs and structures pastes; texts sync
//   C. a visitor who may only view: Claude works, but texts stay on the device
// Claude and the store are stand-ins (tools/lib.js mockClaude); what is tested is
// the app's behaviour around them, including refusing a structure that changed words.
const zlib = require('zlib');
const { launch, openPage, makePng, POEM, POEM_TEXT, TEXTS, check, finish } = require('./lib');

// A tiny valid PNG to "photograph".
function png() {
  const crc = b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(8 * 25, 0xcc); for (let r = 0; r < 8; r++) raw[r * 25] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const STANZAS = POEM_TEXT.split(/\n\s*\n/).map(s => s.split('\n'));
// Claude sometimes puts explanations where only words belong; the app must keep them apart.
const PHOTO_RESULT = { title: 'Autopsicografia', author: 'Fernando Pessoa', kind: 'poem', stanzas: STANZAS,
  doubts: ['lêem', 'The first stanza continues from a previous page not shown, so its beginning may be missing.', 'palavrainexistente'],
  notes: ['O texto parece continuar numa página seguinte.'] };

// PART=AB runs only those sections (tools/check-all.js runs the parts side by side); without it, all of them.
const on = letter => !process.env.PART || process.env.PART.includes(letter);

(async () => {
  const browser = await launch();
  const vis = (p, id) => p.evaluate(id => { const e = document.getElementById(id); return !!e && !e.hidden && !!e.offsetWidth; }, id);
  const txt = (p, id) => p.evaluate(id => document.getElementById(id).textContent, id);
  const cur = p => p.evaluate(() => Memorize.index >= 0 ? Memorize.units[Memorize.index].text : null);
  const back = async p => { await p.goBack({ waitUntil: 'commit' }).catch(() => {}); await p.waitForTimeout(400); };

  /* ---------- A. a plain browser ---------- */
  if (on('A')) {
    const { page: p, errors } = await openPage(browser, { open: false, touch: true });
    await p.tap('#addBtn'); await p.waitForTimeout(300);
    check(await vis(p, 'editor') && await vis(p, 'edChoose'), 'A: + opens the editor at the choice step');
    check(!(await vis(p, 'edPhotos')) && await vis(p, 'edChat'), 'A: outside Claude, "Fotografias" is replaced by transcribing photos in a Claude chat');
    await p.tap('#edPaste'); await p.waitForTimeout(200);
    check(await vis(p, 'edPasteStep') && await p.evaluate(() => document.activeElement.id) === 'edPasteArea', 'A: "Colar texto" opens the paste box, focused');
    await p.tap('#edPasteGo'); await p.waitForTimeout(150);
    check((await txt(p, 'edPasteError')).length > 0, 'A: continuing with an empty box explains what to do');
    await p.fill('#edPasteArea', POEM_TEXT);
    await p.tap('#edPasteGo'); await p.waitForTimeout(300);
    check(await vis(p, 'edReview'), 'A: continuing goes straight to the review (no Claude needed)');
    check(await p.inputValue('#edText') === POEM_TEXT, 'A: the review holds the pasted text exactly');
    check(await p.evaluate(() => document.querySelector('#kindSeg button.on').dataset.value) === 'poem', 'A: the text is recognised as a poem');
    check(await vis(p, 'edLocal'), 'A: the review says the text stays on this device');
    await p.fill('#edTitle', 'Autopsicografia');
    await p.tap('#edSave'); await p.waitForTimeout(400);
    check(await vis(p, 'contemplation') && await txt(p, 'cTitle') === 'Autopsicografia', 'A: saving opens the new poem');
    check(await p.evaluate(() => Memorize.layout) === 'line', 'A: a poem opens verse by verse');
    check(/primeiro verso/.test(await txt(p, 'hint')), 'A: the hint promises a verse');
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(350);
    check(await cur(p) === STANZAS[0][0], 'A: the first step reveals exactly the first verse');
    check(!(await p.evaluate(v => document.getElementById('track').textContent.includes(v), STANZAS[0][1])), 'A: the next verse is not in the page');
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(350);
    await p.reload(); await p.waitForTimeout(400);
    check(await txt(p, 'cTitle') === 'Autopsicografia' && await cur(p) === STANZAS[0][1], 'A: after a reload the poem reopens at the same verse');
    await p.tap('#modeRead'); await p.waitForTimeout(250);
    check(await p.evaluate(() => document.querySelector('#readText p').innerText.split('\n').length) === 4, 'A: reading mode keeps the verses on their own lines');
    await p.tap('#modeMem'); await p.waitForTimeout(250);
    await p.tap('#settingsBtn'); await p.waitForTimeout(350);
    check(await vis(p, 'grpLine') && await vis(p, 'grpStanza') && await vis(p, 'optText'), 'A: a poem offers Verso and Estrofe, and Editar / Apagar');
    await p.tap('#grpStanza'); await p.waitForTimeout(250);
    await p.keyboard.press('Escape'); await p.waitForTimeout(350);
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(350);
    check(await cur(p) === STANZAS[0].slice(2).join('\n'), 'A: switching to stanzas continues with the rest of the stanza, uncovering nothing early');
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(350);
    check(await cur(p) === STANZAS[1].join('\n'), 'A: then a whole stanza per step');
    // Edit
    await p.tap('#settingsBtn'); await p.waitForTimeout(350);
    await p.tap('#editText'); await p.waitForTimeout(400);
    check(await vis(p, 'edReview') && await p.inputValue('#edText') === POEM_TEXT && !(await vis(p, 'edDiscard')), 'A: Editar opens the review with the saved text');
    await p.fill('#edTitle', 'Autopsicografia (Pessoa)');
    await p.tap('#edSave'); await p.waitForTimeout(450);
    check(await vis(p, 'contemplation') && await txt(p, 'cTitle') === 'Autopsicografia (Pessoa)', 'A: saving an edit returns to the poem with the change');
    check(await cur(p) === STANZAS[1].join('\n'), 'A: a title-only edit keeps the place in the poem');
    await back(p);
    check(await vis(p, 'catalogue'), 'A: Back after an edit goes to the catalogue (no stale editor layer)');
    check(/Guardados só neste dispositivo/.test(await txt(p, 'catList')), 'A: the catalogue says own texts are only on this device');
    // Delete
    await p.tap('.cat-item:has-text("Autopsicografia")'); await p.waitForTimeout(300);
    await p.tap('#settingsBtn'); await p.waitForTimeout(350);
    await p.tap('#deleteText'); await p.waitForTimeout(150);
    check(await vis(p, 'sheet') && /Toca outra vez/.test(await txt(p, 'deleteText')), 'A: the first tap on Apagar only asks');
    await p.tap('#deleteText'); await p.waitForTimeout(600);
    check(await vis(p, 'catalogue') && !(await txt(p, 'catList')).includes('Autopsicografia'), 'A: the second tap deletes and returns to the catalogue');
    check(await p.evaluate(() => !history.state || history.state.ctp === 'cat'), 'A: after deleting, history is back at the catalogue layer (Back will not reopen the deleted text)');
    await p.reload(); await p.waitForTimeout(300);
    check(!(await txt(p, 'catList')).includes('Autopsicografia'), 'A: the deletion persists');
    check(errors.length === 0, 'A: no page errors ' + errors.join('; '));
  }

  /* ---------- B. signed-in owner: Claude and sync ---------- */
  if (on('B')) {
    const { page: p, errors } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: PHOTO_RESULT, paste: 'structure', delayMs: 400 }, db: { writable: true } } });
    await p.waitForTimeout(300);
    await p.tap('#addBtn'); await p.waitForTimeout(400);
    check(await vis(p, 'edPhotos') && !(await vis(p, 'edChooseNote')), 'B: with Claude, the photo option is offered');
    // Pages are collected first: two from the gallery, then one more "from the camera".
    await p.setInputFiles('#edFile', [{ name: 'p1.png', mimeType: 'image/png', buffer: png() }, { name: 'p2.png', mimeType: 'image/png', buffer: png() }]);
    await p.waitForTimeout(200);
    const pagesN = () => p.evaluate(() => document.querySelectorAll('#edPages li').length);
    check(await vis(p, 'edPagesStep') && await pagesN() === 2 && !(await p.evaluate(() => window.__sampleCalls)), 'B: chosen photos are collected as pages, nothing is sent yet');
    const chooser = p.waitForEvent('filechooser');
    await p.tap('#edAddPage'); const fc = await chooser;
    await fc.setFiles({ name: 'p3.png', mimeType: 'image/png', buffer: png() }); await p.waitForTimeout(200);
    check(await vis(p, 'edCropStep'), 'B: one new photo (as the camera returns it) opens straight in the cropper');
    await p.tap('#edCropApply'); await p.waitForTimeout(300);
    check(await pagesN() === 3 && (await p.evaluate(() => [...document.querySelectorAll('.ed-page-n')].map(n => n.textContent).join(''))) === '123', 'B: "Adicionar página" adds the next page, numbered in order');
    await p.tap('#edPages li:nth-child(2) .ed-remove'); await p.waitForTimeout(200);
    check(await pagesN() === 2 && (await txt(p, 'edReadPages')) === 'Ler as 2 páginas', 'B: a page can be taken out, and the rest renumber');
    await p.tap('#edReadPages'); await p.waitForTimeout(150);
    check(await vis(p, 'edWorking') && /2 páginas/.test(await txt(p, 'edWorkingText')), 'B: reading the pages shows progress');
    await p.waitForTimeout(700);
    const call = await p.evaluate(() => window.__lastSample);
    check(call.images === 2 && call.tier === 'complex', 'B: both photos go to Claude, in order, on the careful model tier');
    check(await vis(p, 'edReview') && await p.inputValue('#edText') === POEM_TEXT && await p.inputValue('#edTitle') === 'Autopsicografia', 'B: the transcription arrives in the review, with its title');
    const notes = await p.evaluate(() => [...document.querySelectorAll('#edReviewNote p')].map(n => n.textContent));
    check(notes.some(n => /fotografias/.test(n)), 'B: the review asks to check against the photos');
    check(notes.some(n => n === 'Palavras a confirmar: lêem'), 'B: only real words from the text are listed as words to confirm (explanations and invented words are dropped)');
    check(notes.includes('O texto parece continuar numa página seguinte.'), 'B: Claude\'s note to the reader is shown on its own line');
    check(await p.evaluate(() => document.querySelectorAll('#edPhotosView img').length) === 2, 'B: the photos are shown beside the text for checking');
    check(!(await vis(p, 'edLocal')), 'B: no "only on this device" note when texts sync');
    await p.tap('#edSave'); await p.waitForTimeout(500);
    const stored = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('__mockdb') || '{}')).filter(k => k.includes('/library/texts/')).length);
    check(stored === 3, 'B: the saved text joins the reader\'s two others in the private store (syncs to other devices)');
    check(!/Guardados só neste dispositivo/.test(await txt(p, 'catList')), 'B: the catalogue does not claim local-only');
    // Paste a damaged poem (every verse separated by a blank line): Claude rebuilds stanzas.
    await back(p);
    await p.tap('#addBtn'); await p.waitForTimeout(300);
    await p.tap('#edPaste'); await p.fill('#edPasteArea', POEM_TEXT.replace(/\n+/g, '\n\n'));
    await p.tap('#edPasteGo'); await p.waitForTimeout(100);
    check(await vis(p, 'edWorking'), 'B: structuring a paste shows progress');
    await p.waitForTimeout(700);
    check(await p.inputValue('#edText') === POEM_TEXT && /automaticamente/.test(await txt(p, 'edReviewNote')), 'B: a double-spaced paste is rebuilt into its stanzas, and the review says so');
    await p.tap('#edDiscard'); await p.waitForTimeout(200);
    check(await vis(p, 'edChoose'), 'B: "Começar de novo" discards the draft');
    errors.length && check(false, 'B: page errors ' + errors.join('; '));
    // Claude changes a word: the structure must be refused and the paste kept verbatim.
    const { page: q, errors: e2 } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: PHOTO_RESULT, paste: 'alter', delayMs: 100 }, db: { writable: true } } });
    await q.waitForTimeout(300);
    await q.tap('#addBtn'); await q.waitForTimeout(300); await q.tap('#edPaste');
    await q.fill('#edPasteArea', POEM_TEXT);
    await q.tap('#edPasteGo'); await q.waitForTimeout(500);
    check(await q.inputValue('#edText') === POEM_TEXT && !/automaticamente/.test(await q.evaluate(() => document.getElementById('edReviewNote').textContent)),
      'B: if Claude alters any word, its version is refused and the pasted text is kept exactly');
    // Cancel while working keeps the paste.
    const { page: r, errors: e3 } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: { error: 'not_granted' }, paste: 'structure', delayMs: 3000 }, db: { writable: true } } });
    await r.waitForTimeout(300);
    await r.tap('#addBtn'); await r.waitForTimeout(300); await r.tap('#edPaste');
    await r.fill('#edPasteArea', POEM_TEXT); await r.tap('#edPasteGo'); await r.waitForTimeout(150);
    await r.tap('#edCancel'); await r.waitForTimeout(200);
    check(await vis(r, 'edPasteStep') && await r.inputValue('#edPasteArea') === POEM_TEXT, 'B: Cancelar stops Claude and keeps the pasted text');
    await r.tap('#edBack'); await r.waitForTimeout(300);
    check(await vis(r, 'edChoose'), 'B: ‹ from the paste box goes back to the options');
    await r.tap('#edBack'); await r.waitForTimeout(300);
    await r.tap('#addBtn'); await r.waitForTimeout(300);
    check(await vis(r, 'edPasteStep') && await r.inputValue('#edPasteArea') === POEM_TEXT, 'B: leaving and coming back resumes the paste in progress');
    await r.evaluate(() => document.getElementById('edPasteArea').value = '');
    await r.tap('#edBack'); await r.waitForTimeout(300);
    await r.tap('#edBack'); await r.waitForTimeout(300);
    await r.tap('#addBtn'); await r.waitForTimeout(300);
    check(await vis(r, 'edChoose'), 'B: with nothing in progress, + opens the options');
    await r.setInputFiles('#edFile', [{ name: 'p1.png', mimeType: 'image/png', buffer: png() }]);
    await r.waitForTimeout(200); await r.tap('#edCropApply'); await r.waitForTimeout(300); await r.tap('#edReadPages'); await r.waitForTimeout(200);
    await r.tap('#edCancel'); await r.waitForTimeout(200);
    check(await vis(r, 'edPagesStep') && await r.evaluate(() => document.querySelectorAll('#edPages li').length) === 1, 'B: Cancelar while reading returns to the pages, all kept');
    await r.tap('#edReadPages'); await r.waitForTimeout(3400);
    check(await vis(r, 'edPagesStep') && /autorização/.test(await txt(r, 'edPagesError')), 'B: if Claude is not allowed, the pages stay and the reason is shown');
    check(e2.length + e3.length === 0, 'B: no page errors ' + e2.concat(e3).join('; '));
  }

  /* ---------- C. a visitor who may only view ---------- */
  if (on('C')) {
    const { page: p, errors } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: PHOTO_RESULT, paste: 'structure', delayMs: 50 }, db: { writable: false } } });
    await p.waitForTimeout(300);
    await p.tap('#addBtn'); await p.waitForTimeout(300); await p.tap('#edPaste');
    await p.fill('#edPasteArea', POEM_TEXT); await p.tap('#edPasteGo'); await p.waitForTimeout(400);
    check(await vis(p, 'edLocal'), 'C: a view-only visitor is told the text stays on this device');
    await p.tap('#edSave'); await p.waitForTimeout(400);
    await p.reload(); await p.waitForTimeout(400);
    check(await txt(p, 'cTitle') !== '' && await vis(p, 'contemplation'), 'C: the visitor\'s poem is kept in this browser across reloads');
    check(errors.length === 0, 'C: no page errors ' + errors.join('; '));
  }

  /* ---------- E. inside Claude, but photo reading not offered ---------- */
  if (on('E')) for (const [label, mock] of [
    ['signed out', { sample: false, db: false, user: false }],
    ['another account (Claude runs only for the owner)', { sample: false, db: { writable: false } }],
  ]) {
    const { ctx, page: p, errors } = await openPage(browser, { open: false, touch: true, mock });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await ctx.route('https://claude.ai/**', r => r.fulfill({ contentType: 'text/html', body: '<title>Claude</title>' }));
    await p.waitForTimeout(300);
    await p.tap('#addBtn'); await p.waitForTimeout(400);
    const words = (await txt(p, 'edChoose')).toLowerCase();
    check(!(await vis(p, 'edPhotos')) && await vis(p, 'edChat') && !/só funciona para quem|inicia sessão/.test(words),
      `E: ${label}: no photo option and no talk of a feature they can't use; "Transcrever fotografias no Claude" instead`);
    const popup = p.waitForEvent('popup');
    await p.tap('#edChat');
    const tab = await popup; await tab.waitForLoadState().catch(() => {});
    const clip = await p.evaluate(() => navigator.clipboard.readText());
    const q = new URL(tab.url()).searchParams.get('q');
    check(tab.url().startsWith('https://claude.ai/new?q=') && q === clip, `E: ${label}: it opens a new Claude chat with the instructions written in the message box (?q=)`);
    check(/palavra por palavra/.test(clip) && /bloco de código/.test(clip) && /linha em branco entre estrofes/.test(clip),
      `E: ${label}: and copies the transcription instructions (verbatim rules, one code block, stanzas)`);
    check(await vis(p, 'edPasteStep') && await vis(p, 'edChatHelp') && /já estão escritas/.test(await txt(p, 'edChatMsg')) && /cola-o aqui/.test(await txt(p, 'edChatMsg')) && !(await vis(p, 'edChatPrompt')),
      `E: ${label}: and the app waits in the paste box, saying what to do`);
    await tab.close();
    // The chat's reply, copied from its code block and pasted here: straight to the review, all filled in.
    const reply = '```\nTÍTULO: Autopsicografia\nTIPO: poema\n---\n' + POEM_TEXT + '\n```';
    await p.evaluate(r => navigator.clipboard.writeText(r), reply);
    await p.focus('#edPasteArea'); await p.keyboard.press('Control+V'); await p.waitForTimeout(400);
    check(await vis(p, 'edReview') && await p.inputValue('#edTitle') === 'Autopsicografia' && await p.inputValue('#edText') === POEM_TEXT
      && await p.evaluate(() => document.querySelector('#kindSeg button.on').dataset.value) === 'poem',
      `E: ${label}: pasting the chat's reply opens the review with title, kind and text filled in`);
    await p.tap('#edSave'); await p.waitForTimeout(400);
    check(await vis(p, 'contemplation') && await txt(p, 'cTitle') === 'Autopsicografia' && await p.evaluate(() => Memorize.layout) === 'line',
      `E: ${label}: and "Guardar" saves it as a poem, ready to memorize`);
    check(errors.length === 0, 'E: no page errors ' + errors.join('; '));
  }
  if (on('E')) {
    // The clipboard refuses: the instructions are shown, selected, ready to copy by hand.
    const { ctx, page: p, errors } = await openPage(browser, { open: false, touch: true, mock: { sample: false, db: false } });
    await ctx.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } }); });
    await ctx.route('https://claude.ai/**', r => r.fulfill({ contentType: 'text/html', body: '<title>Claude</title>' }));
    await p.reload(); await p.waitForTimeout(300);
    await p.tap('#addBtn'); await p.waitForTimeout(400);
    const popup = p.waitForEvent('popup'); await p.tap('#edChat'); (await popup).close();
    await p.waitForTimeout(200);
    const sel = await p.evaluate(() => { const t = document.getElementById('edChatPrompt'); return t.selectionEnd - t.selectionStart === t.value.length && /palavra por palavra/.test(t.value); });
    check(await vis(p, 'edChatPrompt') && sel && /copia-as daqui/.test(await txt(p, 'edChatMsg')), 'E: if copying is refused, the instructions are also shown selected, to copy by hand');
    check(errors.length === 0, 'E: no page errors ' + errors.join('; '));
  }
  if (on('E')) {
    // The reply typed or pasted without a paste event (e.g. dictated): "Continuar" recognises it too; prose stays prose.
    const { page: p, errors } = await openPage(browser, { open: false, touch: true, mock: { sample: false, db: false } });
    await p.waitForTimeout(300); await p.tap('#addBtn'); await p.waitForTimeout(300); await p.tap('#edPaste');
    await p.fill('#edPasteArea', 'TÍTULO: Sem título\nTIPO: prosa\n---\nUm parágrafo. Outra frase.\n\nSegundo parágrafo.');
    await p.tap('#edPasteGo'); await p.waitForTimeout(300);
    check(await vis(p, 'edReview') && await p.inputValue('#edTitle') === '' && await p.inputValue('#edText') === 'Um parágrafo. Outra frase.\n\nSegundo parágrafo.'
      && await p.evaluate(() => document.querySelector('#kindSeg button.on').dataset.value) === 'prose', 'E: "Continuar" also recognises the reply ("Sem título" leaves the title empty, prose stays prose)');
    await p.goBack(); await p.waitForTimeout(300);
    await p.fill('#edPasteArea', POEM_TEXT); await p.tap('#edPasteGo'); await p.waitForTimeout(300);
    check(await vis(p, 'edReview') && await p.inputValue('#edText') === POEM_TEXT && await p.inputValue('#edTitle') === '', 'E: an ordinary paste still works as before');
    check(errors.length === 0, 'E: no page errors ' + errors.join('; '));
  }
  if (on('E')) {
    const { page: p } = await openPage(browser, { open: false, touch: true, mock: { sample: { photos: PHOTO_RESULT }, db: { writable: true } } });
    await p.waitForTimeout(300); await p.tap('#addBtn'); await p.waitForTimeout(400);
    check(await vis(p, 'edPhotos') && !(await vis(p, 'edChat')), 'E: the owner, who has photo reading, sees "Fotografias" and not the chat option');
  }

  /* ---------- F. a Free plan: no "complex" model family, fewer bytes per call ---------- */
  if (on('F')) {
    // A photo of noise compresses badly: a large page, like a phone photo of print.
    const W = 1600, raw = Buffer.alloc(W * (W * 3 + 1));
    let x = 2463534242; for (let i = 0; i < raw.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; raw[i] = x & 255; }
    for (let r = 0; r < W; r++) raw[r * (W * 3 + 1)] = 0;
    const crcPng = (w, data) => { // reuse png()'s chunk format for a w×w RGB image
      const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
      const crc = b => { let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
      const chunk = (type, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(type), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
      const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(w, 4); ihdr[8] = 8; ihdr[9] = 2;
      return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(data, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
    };
    const photo = crcPng(W, raw);
    const LIMIT = 1.2e6;
    const { page: p, errors } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: PHOTO_RESULT, tiers: ['default', 'quick'], imageBytes: LIMIT, delayMs: 50 }, db: { writable: true } } });
    await p.waitForTimeout(300); await p.tap('#addBtn'); await p.waitForTimeout(400);
    await p.setInputFiles('#edFile', [{ name: 'p1.png', mimeType: 'image/png', buffer: photo }]);
    await p.waitForTimeout(300); await p.tap('#edCropApply'); await p.waitForTimeout(300); await p.tap('#edReadPages'); await p.waitForTimeout(2500);
    const call = await p.evaluate(() => window.__lastSample);
    check(call && call.tier === 'default', 'F: where "complex" is not offered (Free plan), photos are read on the everyday model family');
    check(call && call.bytes > 0 && call.bytes <= LIMIT, `F: pages are made smaller to fit what this view accepts (${call && call.bytes} ≤ ${LIMIT} bytes, from ${photo.length})`);
    check(await vis(p, 'edReview') && await p.inputValue('#edText') === POEM_TEXT, 'F: and the transcription arrives in the review');
    check(errors.length === 0, 'F: no page errors ' + errors.join('; '));
  }
  if (on('F')) {
    const { page: p } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: { error: 'transform_error' } }, db: { writable: true } } });
    await p.waitForTimeout(300); await p.tap('#addBtn'); await p.waitForTimeout(400);
    await p.setInputFiles('#edFile', [{ name: 'p1.png', mimeType: 'image/png', buffer: png() }]);
    await p.waitForTimeout(200); await p.tap('#edCropApply'); await p.waitForTimeout(300); await p.tap('#edReadPages'); await p.waitForTimeout(400);
    check(await vis(p, 'edPagesStep') && /\(transform_error\)$/.test(await txt(p, 'edPagesError')), 'F: an unexpected failure shows its code, small, so it can be reported');
    const { page: q } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: { error: 'invalid_json' } }, db: { writable: true } } });
    await q.waitForTimeout(300); await q.tap('#addBtn'); await q.waitForTimeout(400);
    await q.setInputFiles('#edFile', [{ name: 'p1.png', mimeType: 'image/png', buffer: png() }]);
    await q.waitForTimeout(200); await q.tap('#edCropApply'); await q.waitForTimeout(300); await q.tap('#edReadPages'); await q.waitForTimeout(400);
    check(/incompleta/.test(await txt(q, 'edPagesError')), 'F: a reply cut short says so, and suggests fewer pages');
  }

  /* ---------- G. photos taken sideways are shown upright in the review, without the reader turning them ---------- */
  if (on('G')) {
    const { page: p, errors } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: { ...PHOTO_RESULT, turn: [90, 0] }, delayMs: 50 }, db: { writable: true } } });
    await p.waitForTimeout(300); await p.tap('#addBtn'); await p.waitForTimeout(400);
    const pg = { mimeType: 'image/png', buffer: makePng(600, 800) };
    await p.setInputFiles('#edFile', [{ name: 'a.png', ...pg }, { name: 'b.png', ...pg }]); await p.waitForTimeout(300);
    check(!(await p.evaluate(() => !!document.getElementById('edCropRotate'))), 'G: there is no turn button to press: turning is the app\'s job');
    await p.tap('#edReadPages'); await p.waitForTimeout(1200);
    const dims = await p.evaluate(() => [...document.querySelectorAll('#edPhotosView img')].map(i => [i.naturalWidth, i.naturalHeight]));
    const sent = await p.evaluate(() => window.__lastDims);
    check(dims.length === 2 && dims[0][0] === 800 && dims[0][1] === 600 && dims[1][0] === 600, 'G: the page Claude found sideways is shown turned upright; the other as it was (' + JSON.stringify(dims) + ')');
    check(sent[0][0] === 600 && sent[0][1] === 800, 'G: photos are still sent as taken (Claude reads them either way)');
    const input = await p.evaluate(() => window.__lastSample.input);
    check(/"turn"/.test(input) && /tu"/.test(input) && /Do not write a note when the photographs are clear/.test(input), 'G: Claude is asked how each photo lies, and for notes only when worth checking, addressing the reader as tu');
    check(errors.length === 0, 'G: no page errors ' + errors.join('; '));
  }

  /* ---------- H. Exportar, clear the browser, Importar: everything comes back ---------- */
  if (on('H')) {
    const { page: p, ctx, errors } = await openPage(browser, { open: false, touch: true, seed: [...TEXTS, POEM], mock: { sample: false, db: false } });
    await p.waitForTimeout(300);
    await p.evaluate(([a, b]) => {
      Store.set({ order: [b, a, 'tpoem'], theme: 'dark', grouping: 'sentence', poemGrouping: 'stanza', mode: 'read', photoNotes: 'Títulos só com iniciais.' });
      Store.setThrough(a, 12); Store.setThrough('tpoem', 4);
    }, [TEXTS[0].id, TEXTS[1].id]);
    await p.evaluate(() => location.reload()); await p.waitForTimeout(400);
    const want = await p.evaluate(() => ({ titles: [...document.querySelectorAll('.cat-title')].map(t => t.textContent), texts: JSON.stringify(Library.all()),
      s: (({ theme, grouping, poemGrouping, mode, photoNotes, through, order }) => ({ theme, grouping, poemGrouping, mode, photoNotes, through, order }))(Store.get()) }));
    await p.tap('.cat-head [data-open-settings]'); await p.waitForTimeout(400); await p.tap('#exportBtn'); await p.waitForTimeout(400);
    const file = (await p.evaluate(() => window.__downloads))[0];
    await ctx.close();
    // A browser with nothing in it (the data was cleared): the first screen offers the restore.
    const { page: q, errors: e2 } = await openPage(browser, { open: false, touch: true, seed: [], mock: { sample: false, db: false } });
    await q.waitForTimeout(300);
    check(await vis(q, 'catEmpty') && await vis(q, 'emptyImport'), 'H: after clearing the browser, the first screen offers "Restaurar uma cópia ou importar textos"');
    await q.tap('#emptyImport'); await q.waitForTimeout(300);
    await q.setInputFiles('#impFile', { name: file.filename, mimeType: 'application/json', buffer: Buffer.from(file.text) }); await q.waitForTimeout(400);
    await q.tap('#impApply'); await q.waitForTimeout(400);
    const got = await q.evaluate(() => ({ titles: [...document.querySelectorAll('.cat-title')].map(t => t.textContent),
      texts: Library.all().map(t => JSON.stringify([t.id, t.title, t.kind, t.paragraphs, t.createdAt])),
      s: (({ theme, grouping, poemGrouping, mode, photoNotes, through, order }) => ({ theme, grouping, poemGrouping, mode, photoNotes, through, order }))(Store.get()) }));
    const wantTexts = JSON.parse(want.texts).map(t => JSON.stringify([t.id, t.title, t.kind, t.paragraphs, t.createdAt]));
    check(JSON.stringify(got.titles) === JSON.stringify(want.titles), 'H: the texts come back in the same order (' + got.titles.length + ')');
    check(JSON.stringify(got.texts.sort()) === JSON.stringify(wantTexts.sort()), 'H: every text comes back word for word, with its id and date');
    const ws = want.s, gs = got.s;
    check(gs.theme === 'dark' && gs.grouping === 'sentence' && gs.poemGrouping === 'stanza' && gs.mode === 'read' && gs.photoNotes === ws.photoNotes,
      'H: the settings and the instructions for Claude come back');
    check(gs.through[TEXTS[0].id] === 12 && gs.through.tpoem === 4, 'H: where the reader stopped in each text comes back');
    check(errors.length + e2.length === 0, 'H: no page errors ' + errors.concat(e2).join('; '));
  }

  /* ---------- I. one browser, several claude.ai accounts; old copies; deletions that must reach the store ---------- */
  if (on('I')) {
    const titles = q => q.evaluate(() => [...document.querySelectorAll('.cat-title')].map(t => t.textContent));
    const as = async (q, who) => { await q.evaluate(w => { if (w) localStorage.setItem('__mockuser', JSON.stringify(w)); else localStorage.removeItem('__mockuser'); }, who); await q.reload(); await q.waitForTimeout(500); };
    const { page: p, errors } = await openPage(browser, { open: false, touch: true, mock: { sample: false, db: { writable: true } } });
    await p.waitForTimeout(500);
    const ownerTitles = await titles(p);
    check(ownerTitles.length === 2, 'I: the owner sees his two texts');
    await as(p, { id: 'u_viewer', owner: false });
    check(await vis(p, 'catEmpty') && (await titles(p)).length === 0, 'I: another account signed in on the same browser sees none of them (its own, empty library)');
    await p.tap('#emptyExample'); await p.waitForTimeout(300);
    await as(p, null);
    check(JSON.stringify(await titles(p)) === JSON.stringify(ownerTitles), 'I: back as the owner: his texts, kept aside, and not the other account\'s');
    check(!(await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('__mockdb') || '{}')).some(k => k.includes('exemplo')))), 'I: nothing of the other account reached the owner\'s store');
    await as(p, { id: 'u_viewer', owner: false });
    check(JSON.stringify(await titles(p)) === '["Autopsicografia"]', 'I: back as the other account: only its own text');
    // Copies from before the update carry no account: the owner adopts one; anyone else starts clean.
    const legacy = async (who, texts) => {
      await p.evaluate(([w, t]) => {
        for (const k of Object.keys(localStorage)) if (k.startsWith('contemplacoes.')) localStorage.removeItem(k);
        localStorage.setItem('contemplacoes.texts.v1', JSON.stringify(t)); localStorage.setItem('contemplacoes.v1', JSON.stringify({ theme: 'dark', updatedAt: 1 }));
        if (w) localStorage.setItem('__mockuser', JSON.stringify(w)); else localStorage.removeItem('__mockuser');
        localStorage.removeItem('__mockdb');
      }, [who, texts]);
      await p.reload(); await p.waitForTimeout(500);
      return p.evaluate(() => ({ old: localStorage.getItem('contemplacoes.texts.v1') !== null, theme: Store.get().theme }));
    };
    let r = await legacy({ id: 'u_viewer', owner: false }, TEXTS);
    check(await vis(p, 'catEmpty') && !r.old && r.theme === 'auto', 'I: an old unmarked copy is dropped when a Viewer is the first to sign in after the update');
    r = await legacy(null, TEXTS);
    check((await titles(p)).length === 2 && !r.old && r.theme === 'dark', 'I: an old unmarked copy is adopted when the owner is the first to sign in');
    // A deletion that fails once (no connection) still reaches the store.
    await p.evaluate(() => localStorage.setItem('__mockfails', '1'));
    const gone = TEXTS[0].id;
    await p.evaluate(id => Library.remove(id), gone);
    await p.waitForTimeout(500);
    const notYet = await p.evaluate(id => { const d = JSON.parse(localStorage.getItem('__mockdb') || '{}'); const k = Object.keys(d).find(k => k.endsWith('/texts/' + id)); return !k || !d[k].deleted; }, gone);
    await p.waitForTimeout(4000);
    const arrived = await p.evaluate(id => { const d = JSON.parse(localStorage.getItem('__mockdb') || '{}'); const k = Object.keys(d).find(k => k.endsWith('/texts/' + id)); return !!k && d[k].deleted === true; }, gone);
    check(notYet && arrived, 'I: a deletion that failed (no connection) is retried and reaches the store');
    check(errors.length === 0, 'I: no page errors ' + errors.join('; '));
    // An account opening the app on a browser it never used: while its library comes from the store, the list is
    // blank (no first-visit screen offering buttons for a moment), then the texts appear.
    {
      const { page: w } = await openPage(browser, { open: false, touch: true, seed: null, mock: { sample: false, db: { writable: true, delayMs: 1500 } } });
      await w.evaluate(t => { const o = {}; for (const x of t) o['data/users/u_test/library/texts/' + x.id] = x; localStorage.setItem('__mockdb', JSON.stringify(o)); }, TEXTS);
      await w.reload(); await w.waitForTimeout(600);
      const blank = !(await vis(w, 'catEmpty')) && (await titles(w)).length === 0;
      await w.waitForTimeout(1800);
      check(blank && (await titles(w)).length === 2 && !(await vis(w, 'catEmpty')), 'I: while the library comes from the store the list stays blank (no first-visit screen in between), then the texts appear');
      const { page: v } = await openPage(browser, { open: false, touch: true, seed: null, mock: { sample: false, db: { writable: false, delayMs: 1500 } } });
      await v.waitForTimeout(700);
      check(await vis(v, 'catEmpty'), 'I: a Viewer with no texts sees the first-visit screen without waiting');
    }
    const { page: q } = await openPage(browser, { open: false, seed: null });
    await q.evaluate(t => localStorage.setItem('contemplacoes.texts.v1', JSON.stringify(t)), TEXTS); await q.reload(); await q.waitForTimeout(400);
    check((await titles(q)).length === 2, 'I: outside claude.ai (a plain browser, no accounts) the copy is used as it is');
  }

  /* ---------- J. notes: from photos, from the chat, in files and in the comparison ---------- */
  if (on('J')) {
    const NOTED = { ...TEXTS[0], notes: 'As minhas notas de sempre' };
    const pg = { name: 'a.png', mimeType: 'image/png', buffer: makePng(600, 800) };
    const arch = texts => ({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'contemplacoes', version: 1, texts })) });
    const { page: p, errors } = await openPage(browser, { open: false, touch: true, seed: [NOTED, TEXTS[1]],
      mock: { sample: { photos: { ...PHOTO_RESULT, about: '' }, delayMs: 50 }, db: { writable: true } } });
    const noteOf = id => p.evaluate(id => Library.find(id).notes, id);
    await p.waitForTimeout(400);
    // The pages say nothing about it: nothing is replaced, and the reader is told.
    await p.tap('.cat-item'); await p.waitForTimeout(300); await p.tap('#notesBtn'); await p.waitForTimeout(300);
    await p.setInputFiles('#tnFile', [pg, pg]); await p.waitForTimeout(300); await p.tap('#edReadPages'); await p.waitForTimeout(900);
    check(await noteOf(NOTED.id) === NOTED.notes && /ficaram como estavam/.test(await txt(p, 'edPagesError')), 'J: when the pages say nothing for the notes, the old ones stay and the reader is told');
    await back(p); await back(p); await back(p);
    // Exported, and sent with a share.
    const all = await p.evaluate(async () => { document.querySelector('.cat-head [data-open-settings]').click(); await new Promise(r => setTimeout(r, 400)); document.getElementById('exportBtn').click(); await new Promise(r => setTimeout(r, 400)); return JSON.parse(window.__downloads[0].text); });
    check(all.texts.find(t => t.id === NOTED.id).notes === NOTED.notes && all.texts.find(t => t.id === TEXTS[1].id).notes === '', 'J: an export carries the notes');
    await p.tap('#shareBtn'); await p.waitForTimeout(400); await p.tap('#shareMake'); await p.waitForTimeout(400);
    const shared = await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('__mockdb')); return o[Object.keys(o).find(k => k.startsWith('shares/'))].texts; });
    check(shared.find(t => t.id === NOTED.id).notes === NOTED.notes, 'J: a shared link carries the notes');
    await back(p);
    // Received with other notes: different, compared word by word, and taken only if chosen.
    await p.tap('#importBtn'); await p.waitForTimeout(300);
    await p.setInputFiles('#impFile', arch([{ ...TEXTS[0], notes: 'As minhas notas novas' }, TEXTS[1]])); await p.waitForTimeout(400);
    await p.tap('.imp-see'); await p.waitForTimeout(300);
    const diff = await p.evaluate(() => ({ del: [...document.querySelectorAll('#diffBody del')].map(e => e.textContent).join(' '), ins: [...document.querySelectorAll('#diffBody ins')].map(e => e.textContent).join(' '), who: document.getElementById('diffBody').textContent }));
    check(diff.del === 'de sempre' && diff.ins === 'novas' && /As tuas notas/.test(diff.who), 'J: a text whose notes differ is "Diferente do teu", and the comparison shows the notes');
    await p.tap('#diffTake'); await p.waitForTimeout(400); await p.tap('#impApply'); await p.waitForTimeout(500);
    check(await noteOf(NOTED.id) === 'As minhas notas novas', 'J: choosing the received version brings its notes');
    // A file from before notes existed says nothing about them: not a difference, and never erases them.
    await p.tap('.cat-head [data-open-settings]'); await p.waitForTimeout(400); await p.tap('#importBtn'); await p.waitForTimeout(300);
    await p.setInputFiles('#impFile', arch([TEXTS[0]])); await p.waitForTimeout(400);
    const same = /Já tens/.test(await txt(p, 'impList')) && !/Diferentes/.test(await txt(p, 'impList'));
    await back(p);
    await p.setInputFiles('#impFile', arch([{ ...TEXTS[0], title: 'Outro título' }])); await p.waitForTimeout(400);
    await p.tap('.imp-choice [data-value="theirs"]'); await p.tap('#impApply'); await p.waitForTimeout(500);
    check(same && await noteOf(NOTED.id) === 'As minhas notas novas' && await p.evaluate(id => Library.find(id).title, NOTED.id) === 'Outro título', 'J: a file from before notes existed never counts as different for them, nor erases them');
    check(errors.length === 0, 'J: no page errors ' + errors.join('; '));
    // The chat route (no photo reading here): the reply's NOTAS go to the notes, and the button is not offered.
    const { page: q } = await openPage(browser, { open: false, touch: true, mock: { sample: false, db: false } });
    await q.waitForTimeout(400); await q.tap('.cat-item'); await q.waitForTimeout(300); await q.tap('#notesBtn'); await q.waitForTimeout(400);
    const hidden = !(await vis(q, 'tnPhotos')) && await vis(q, 'tnArea'); await back(q); await back(q);
    const reply = async (notes) => {
      await q.tap('#addBtn'); await q.waitForTimeout(400); await q.tap('#edPaste'); await q.waitForTimeout(200);
      await q.fill('#edPasteArea', 'TÍTULO: Um título\nTIPO: prosa\n' + notes + '---\nO texto.'); await q.tap('#edPasteGo'); await q.waitForTimeout(400);
      const r = [await q.inputValue('#edTitle'), await q.inputValue('#edText'), await q.inputValue('#edNotes')].join('|');
      await q.tap('#edDiscard'); await q.waitForTimeout(400); await back(q); return r;
    };
    check(hidden, 'J: without photo reading, notes are typed: "Ler das fotografias" is not offered');
    check(await reply('NOTAS: O propósito.\nO objeto.\n') === 'Um título|O texto.|O propósito.\nO objeto.' && await reply('NOTAS: Sem notas\n') === 'Um título|O texto.|' && await reply('') === 'Um título|O texto.|',
      'J: a chat reply fills in the notes ("Sem notas" and older replies leave them empty)');
  }

  /* ---------- D. closing the app right after saving ---------- */
  if (on('D')) for (const writable of [false, true]) {
    const { page: p, errors } = await openPage(browser, { open: false, touch: true,
      mock: { sample: { photos: PHOTO_RESULT, paste: 'structure', delayMs: 30 }, db: { writable } } });
    await p.waitForTimeout(300);
    await p.tap('#addBtn'); await p.waitForTimeout(250); await p.tap('#edPaste');
    await p.fill('#edPasteArea', POEM_TEXT); await p.tap('#edPasteGo'); await p.waitForTimeout(300);
    await p.fill('#edTitle', 'Guardado à pressa');
    await p.tap('#edSave'); await p.waitForTimeout(50);
    await p.reload(); await p.waitForTimeout(500);
    const okD = await vis(p, 'contemplation') && await txt(p, 'cTitle') === 'Guardado à pressa';
    if (!okD) console.log('   state:', JSON.stringify(await p.evaluate(() => ({ cat: !document.getElementById('catalogue').hidden, ed: !document.getElementById('editor').hidden, step: ['edChoose','edPasteStep','edReview'].find(i => !document.getElementById(i).hidden), title: document.getElementById('cTitle').textContent, hs: history.state, len: history.length, view: JSON.parse(localStorage.getItem('contemplacoes.v1') || '{}').view, texts: (JSON.parse(localStorage.getItem('contemplacoes.texts.v1')) || []).map(t => t.title) }))));
    check(okD, `D: reloading 50 ms after saving keeps the new text, open (${writable ? 'synced' : 'this device only'})`);
    await back(p);
    check(await vis(p, 'catalogue'), `D: and Back from it goes to the catalogue (${writable ? 'synced' : 'this device only'})`);
    check(errors.length === 0, 'D: no page errors ' + errors.join('; '));
  }

  await browser.close();
  finish();
})();
