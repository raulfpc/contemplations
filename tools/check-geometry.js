// Every unit of every contemplation, at many screen sizes, in both reveal
// modes: the current unit must not be clipped and must not touch the arrows,
// restart button, mode toggle or title. Reports the smallest and largest
// font size so legibility regressions are obvious.
const { launch, openPage, check, finish } = require('./lib');

const SIZES = ['320x568', '360x600', '360x640', '390x760', '430x860', '640x360', '780x360', '800x320', '844x390', '932x430', '768x1024', '1280x800'];

(async () => {
  const browser = await launch();
  for (const s of SIZES) {
    const [width, height] = s.split('x').map(Number);
    const { ctx, page, errors } = await openPage(browser, { width, height, open: false });
    const ids = await page.evaluate(() => CONTEMPLATIONS.map(c => c.id));
    for (const id of ids) {
      await page.evaluate(id => [...document.querySelectorAll('.cat-item')][CONTEMPLATIONS.findIndex(c => c.id === id)].click(), id);
      await page.waitForTimeout(150);
      for (const mode of ['smart', 'word']) {
        const r = await page.evaluate(mode => {
          document.getElementById(mode === 'smart' ? 'grpSmart' : 'grpWord').click();
          document.getElementById('sheet').hidden = true;
          const obstacles = ['prevBtn', 'nextBtn', 'restartBtn', 'modeSeg', 'cTitle'].map(id => [id, document.getElementById(id)]);
          const stage = document.getElementById('stage').getBoundingClientRect();
          let minFs = 1e9, maxFs = 0, minU = '';
          const bad = [];
          const units = Memorize.units;
          for (let i = 0; i < units.length; i++) {
            Memorize.load(units, i);
            const el = [...document.querySelectorAll('#track .u')].find(e => e.textContent === units[i].text && e.style.opacity === '1');
            const rc = el.getBoundingClientRect();
            const fs = rc.height / 1.25;
            if (fs < minFs) { minFs = fs; minU = units[i].text; }
            maxFs = Math.max(maxFs, fs);
            if (rc.left < stage.left + 8 || rc.right > stage.right - 8 || rc.top < stage.top || rc.bottom > stage.bottom) bad.push('clipped: ' + units[i].text);
            for (const [id, node] of obstacles) {
              const b = node.getBoundingClientRect();
              if (!b.width || (node.disabled && id === 'restartBtn')) continue;
              if (rc.left < b.right && rc.right > b.left && rc.top < b.bottom && rc.bottom > b.top) bad.push(id + ': ' + units[i].text);
            }
          }
          Memorize.load(units, -1);
          return { minFs: Math.round(minFs), minU, maxFs: Math.round(maxFs), bad };
        }, mode);
        check(r.bad.length === 0, `${s.padEnd(9)} ${id} [${mode.padEnd(5)}] font ${r.minFs}–${r.maxFs}px (smallest: "${r.minU}") ${r.bad.slice(0, 4).join(', ')}`);
      }
      await page.click('#backBtn');
    }
    check(errors.length === 0, `${s} no page errors ${errors.join('; ')}`);
    await ctx.close();
  }
  await browser.close();
  finish();
})();
