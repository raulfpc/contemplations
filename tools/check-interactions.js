// Behaviour of the memorisation mode on a touch phone (390x760):
// concealment, swipe accuracy (real CDP touch events), keys, persistence,
// mode switching, grouping switches, rotation, end of text and restart.
const { launch, openPage, check, finish } = require('./lib');

(async () => {
  const browser = await launch();
  const { ctx, page: p, errors } = await openPage(browser, { width: 390, height: 760, touch: true });
  const id = await p.evaluate(() => CONTEMPLATIONS[0].id);
  const st = () => p.evaluate(() => ({
    i: Memorize.index,
    n: Memorize.units.length,
    a1: Memorize.index >= 0 ? Memorize.units[Memorize.index].a1 : -1,
    text: Memorize.index >= 0 ? Memorize.units[Memorize.index].text : null,
    dom: [...document.querySelectorAll('#track .u')].map(e => e.textContent),
    track: document.getElementById('track').textContent,
  }));
  // The words (atoms) not yet revealed must not exist anywhere in the reveal track.
  const hiddenLeak = () => p.evaluate(() => {
    const i = Memorize.index, us = Memorize.units;
    const shown = new Set(us.slice(0, i + 1).map(u => u.text));
    return [...document.querySelectorAll('#track .u')].some(e => !shown.has(e.textContent));
  });

  let s = await st();
  check(s.i === -1 && s.dom.length === 0, 'starts with everything concealed');

  const cdp = await ctx.newCDPSession(p);
  async function swipe(dx, dy = 0, ms = 160, steps = 8) {
    const x0 = 250, y0 = 420;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let k = 1; k <= steps; k++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dx * k / steps, y: y0 + dy * k / steps }] });
      await p.waitForTimeout(ms / steps);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(60);
  }

  await swipe(-200); s = await st(); check(s.i === 0, `one long left swipe = exactly one step (got ${s.i})`);
  await swipe(-60, 0, 80, 3); s = await st(); check(s.i === 1, `short flick advances one (got ${s.i})`);
  await swipe(-10, 220); s = await st(); check(s.i === 1, 'vertical drag does nothing');
  await swipe(150); s = await st(); check(s.i === 0, 'right swipe goes back one');
  for (let k = 0; k < 6; k++) await swipe(-120, 0, 100, 5);
  s = await st(); check(s.i === 6, `six swipes = six steps (got ${s.i})`);
  check(!(await hiddenLeak()), 'no unrevealed unit in the DOM');

  await p.click('#nextBtn'); await p.waitForTimeout(50); s = await st();
  check(s.i === 7, 'next arrow advances one');
  await p.click('#prevBtn'); await p.click('#nextBtn'); s = await st();
  check(s.i === 7, 'prev then next arrow returns to the same unit');

  await p.keyboard.down('ArrowRight');
  await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', repeat: true })));
  await p.keyboard.up('ArrowRight');
  const afterKey = (await st()).i; check(afterKey === 8, 'held / repeating key advances only once');

  await p.reload(); await p.waitForTimeout(300);
  check((await st()).i === afterKey, 'reload restores the position');
  check(await p.evaluate(() => !document.getElementById('contemplation').hidden), 'reload reopens the contemplation directly');

  await p.click('#modeRead'); await p.waitForTimeout(300);
  check(await p.evaluate(() => document.getElementById('memorize').hidden && !document.getElementById('read').hidden), 'reading mode shows the full text');
  const readText = await p.evaluate(() => [...document.querySelectorAll('#readText p')].map(e => e.textContent));
  const src = await p.evaluate(() => CONTEMPLATIONS[0].paragraphs);
  check(JSON.stringify(readText) === JSON.stringify(src), 'reading mode uses the same source text');
  await p.click('#modeMem'); await p.waitForTimeout(300);
  check((await st()).i === afterKey, 'switching modes keeps the position');

  const before = (await st()).a1;
  await p.click('#settingsBtn'); await p.waitForTimeout(300);
  await p.click('#grpWord'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  check((await st()).a1 === before, 'switch to word-by-word keeps the same last word');
  for (let k = 0; k < 3; k++) await p.keyboard.press('ArrowRight');
  const revealed = (await st()).a1;
  await p.click('#settingsBtn'); await p.waitForTimeout(200);
  await p.click('#grpSmart'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  s = await st();
  check(s.a1 === revealed && !(await hiddenLeak()), 'switch back to grouped never reveals a hidden word');

  // Preferences sheet: drag down to dismiss, small drags spring back, drags never press buttons.
  const sheetOpen = () => p.evaluate(() => !document.getElementById('sheet').hidden);
  const grouping = () => p.evaluate(() => JSON.parse(localStorage.getItem('contemplacoes.v1')).grouping);
  async function drag(x, y, dy, ms = 200, steps = 10) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let k = 1; k <= steps; k++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * k / steps }] });
      await p.waitForTimeout(ms / steps);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const grip = async () => { const b = await p.locator('.sheet-panel').boundingBox(); return { x: b.x + b.width / 2, y: b.y + 30, h: b.height }; };
  await p.click('#settingsBtn'); await p.waitForTimeout(350);
  let g0 = await grip();
  await drag(g0.x, g0.y, 30, 400); await p.waitForTimeout(400);
  check(await sheetOpen() && Math.abs((await grip()).y - g0.y) < 2, 'small slow drag down springs the sheet back');
  await drag(g0.x, g0.y, -120, 300); await p.waitForTimeout(400);
  check(await sheetOpen() && Math.abs((await grip()).y - g0.y) < 2, 'drag up does not close and springs back');
  const gBefore = await grouping();
  const wordBtn = await p.locator('#grpWord').boundingBox();
  await drag(wordBtn.x + 20, wordBtn.y + 20, 25, 500); await p.waitForTimeout(400);
  check(await grouping() === gBefore, 'a drag starting on a button does not press it');
  await drag(g0.x, g0.y, 200, 250); await p.waitForTimeout(400);
  check(!(await sheetOpen()), 'dragging the sheet down closes it');
  await p.click('#settingsBtn'); await p.waitForTimeout(350); g0 = await grip();
  await drag(g0.x, g0.y, 80, 40, 4); await p.waitForTimeout(400);
  check(!(await sheetOpen()), 'a quick downward flick closes it');
  await p.click('#settingsBtn'); await p.waitForTimeout(350);
  await p.click('.sheet-scrim', { position: { x: 20, y: 20 } }); await p.waitForTimeout(400);
  check(!(await sheetOpen()), 'tapping outside still closes it');
  await p.click('#settingsBtn'); await p.waitForTimeout(350);
  check(await sheetOpen() && Math.abs((await grip()).y - g0.y) < 2, 'reopens in place after closing');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  // Rotation: walk to a unit whose landscape grouping is longer, then rotate.
  await p.click('#restartBtn'); await p.click('#restartBtn'); await p.waitForTimeout(300);
  for (let k = 0; k < 60; k++) { if ((await st()).text === 'a nossa') break; await p.keyboard.press('ArrowRight'); }
  const pr = await st();
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(400);
  s = await st();
  check(pr.text === 'a nossa' && s.a1 === pr.a1 && !s.track.includes('consciência'), 'rotation keeps the place and uncovers nothing');
  await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(300);

  for (let k = 0; k < 500; k++) await p.evaluate(() => Memorize.next());
  await p.waitForTimeout(400); s = await st();
  check(s.i === s.n - 1, `reaches the last unit: ${s.text}`);
  check(await p.evaluate(() => document.getElementById('nextBtn').disabled), 'next arrow disabled at the end');
  check(await p.evaluate(() => document.getElementById('hint').textContent) === 'Fim da contemplação', 'end hint shown');

  await p.click('#restartBtn'); await p.waitForTimeout(200);
  check((await st()).i === s.n - 1, 'first restart tap only arms it');
  await p.click('#restartBtn'); await p.waitForTimeout(450); s = await st();
  check(s.i === -1 && s.dom.length === 0, 'second tap restarts and conceals everything');
  await p.reload(); await p.waitForTimeout(300);
  check((await st()).i === -1, 'restart is persisted');
  check(await p.evaluate(id => JSON.parse(localStorage.getItem('contemplacoes.v1')).through[id], id) === -1, 'stored position is -1 after restart');

  check(errors.length === 0, 'no page errors ' + errors.join('; '));
  await browser.close();
  finish();
})();
