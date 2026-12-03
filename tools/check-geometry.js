// Every unit of every contemplation, at many screen sizes, in both reveal
// modes: the current unit must not be clipped and must not touch the arrows,
// restart button, mode toggle or title. Reports the smallest and largest
// font size so legibility regressions are obvious.
const { launch, openPage, POEM, TEXTS, check, finish } = require('./lib');

const SIZES = ['320x568', '360x600', '360x640', '390x760', '430x860', '640x360', '780x360', '800x320', '844x390', '932x430', '768x1024', '1280x800'];

(async () => {
  const browser = await launch();
  for (const s of SIZES) {
    const [width, height] = s.split('x').map(Number);
    // The built-in contemplations plus a poem added by the reader (verse and stanza modes too).
    const { ctx, page, errors } = await openPage(browser, { width, height, open: false, seed: [...TEXTS, POEM] });
    const ids = await page.evaluate(() => [...document.querySelectorAll('.cat-item')].map(b => b.dataset.id));
    for (const id of ids) {
      await page.evaluate(id => document.querySelector(`.cat-item[data-id="${id}"]`).click(), id);
      await page.waitForTimeout(150);
      const modes = id === POEM.id ? ['smart', 'word', 'line', 'stanza'] : ['smart', 'word', 'sentence'];
      for (const mode of modes) {
        const r = await page.evaluate(mode => {
          document.getElementById({ smart: 'grpSmart', word: 'grpWord', line: 'grpLine', stanza: 'grpStanza', sentence: 'grpSentence' }[mode]).click();
          document.getElementById('sheet').hidden = true;
          const obstacles = ['prevBtn', 'nextBtn', 'restartBtn', 'modeSeg', 'cTitle', 'hint'].map(id => [id, document.getElementById(id)]);
          const stage = document.getElementById('stage').getBoundingClientRect();
          let minFs = 1e9, maxFs = 0, minU = '';
          const bad = [];
          const units = Memorize.units, layout = Memorize.layout;
          for (let i = 0; i < units.length; i++) {
            Memorize.load(units, i, layout);
            // The hint appears at the start and the end; measure the end state with its text.
            const atEnd = i === units.length - 1;
            document.getElementById('hint').textContent = atEnd ? 'Fim da contemplação' : '';
            document.getElementById('memorize').classList.toggle('at-end', atEnd);
            const el = [...document.querySelectorAll('#track [data-i]')].find(e => +e.dataset.i === i && e.style.opacity === '1');
            if (!el) { bad.push('missing: ' + units[i].text); continue; }
            const rc = el.getBoundingClientRect();
            const fs = el.classList.contains('b') ? parseFloat(el.style.fontSize) : rc.height / 1.25;
            if (el.classList.contains('b') && el.scrollWidth > el.clientWidth + 1) bad.push('overflowing verse: ' + units[i].text);
            if (fs < minFs) { minFs = fs; minU = units[i].text; }
            maxFs = Math.max(maxFs, fs);
            if (rc.left < stage.left + 8 || rc.right > stage.right - 8 || rc.top < stage.top || rc.bottom > stage.bottom) bad.push('clipped: ' + units[i].text);
            for (const [id, node] of obstacles) {
              const b = node.getBoundingClientRect();
              if (!b.width || (node.disabled && id === 'restartBtn') || (id === 'hint' && !node.textContent)) continue;
              if (id === 'hint') { const r = document.createRange(); r.selectNodeContents(node); const t = r.getBoundingClientRect(); if (rc.left < t.right && rc.right > t.left && rc.top < t.bottom && rc.bottom > t.top) bad.push('hint: ' + units[i].text); continue; }
              if (rc.left < b.right && rc.right > b.left && rc.top < b.bottom && rc.bottom > b.top) bad.push(id + ': ' + units[i].text);
            }
          }
          Memorize.load(units, -1, layout);
          return { minFs: Math.round(minFs), minU, maxFs: Math.round(maxFs), bad };
        }, mode);
        check(r.bad.length === 0, `${s.padEnd(9)} ${id} [${mode.padEnd(6)}] font ${r.minFs}–${r.maxFs}px (smallest: "${r.minU}") ${r.bad.slice(0, 4).join(', ')}`);
      }
      await page.click('#backBtn');
    }
    check(errors.length === 0, `${s} no page errors ${errors.join('; ')}`);
    await ctx.close();
  }
  await browser.close();
  finish();
})();
