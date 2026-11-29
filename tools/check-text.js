// Transcription integrity: every reveal mode, at several screen sizes, must
// rebuild each contemplation's paragraphs exactly, with contiguous units.
// Also prints the grouped units so a human (or Claude) can review the grouping.
//   node tools/check-text.js            -> checks + grouping at 390x760
//   node tools/check-text.js --all      -> also prints grouping per size
const { launch, openPage, check, finish } = require('./lib');

const SIZES = [[360, 640], [390, 760], [844, 390], [1280, 800]];

(async () => {
  const browser = await launch();
  for (const [w, h] of SIZES) {
    const { ctx, page, errors } = await openPage(browser, { width: w, height: h, open: false });
    const res = await page.evaluate(() => {
      const out = [];
      for (const c of CONTEMPLATIONS) {
        const atoms = TextModel.atoms(c);
        // Same width test the app uses (see App.buildUnits).
        document.getElementById('catalogue').hidden = true;
        document.getElementById('contemplation').hidden = false;
        document.getElementById('memorize').hidden = false;
        const limit = Memorize.groupLimit();
        const fits = t => limit === null || Memorize.width(t) <= limit;
        for (const mode of ['smart', 'word']) {
          const us = TextModel.units(atoms, mode, fits);
          const exact = c.paragraphs.every((p, i) =>
            us.filter(u => u.para === i).map(u => u.text).join(' ') === p.trim().replace(/\s+/g, ' '));
          const contiguous = us.every((u, i) => (i === 0 ? u.a0 === 0 : u.a0 === us[i - 1].a1 + 1)) &&
            us[us.length - 1].a1 === atoms.length - 1;
          out.push({ id: c.id, mode, n: us.length, exact, contiguous, groups: us.filter(u => u.a1 > u.a0).map(u => u.text) });
        }
      }
      return out;
    });
    for (const r of res) {
      check(r.exact && r.contiguous, `${w}x${h} ${r.id} [${r.mode}] rebuilds the source exactly (${r.n} units)`);
      if (r.mode === 'smart' && (process.argv.includes('--all') || (w === 390)))
        console.log(`   groups @${w}x${h}: ` + r.groups.join(' | ') + '\n');
    }
    check(errors.length === 0, `${w}x${h} no page errors ${errors.join('; ')}`);
    await ctx.close();
  }
  await browser.close();
  finish();
})();
