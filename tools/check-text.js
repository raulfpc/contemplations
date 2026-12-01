// Transcription integrity: every reveal mode, at several screen sizes, must
// rebuild each contemplation's paragraphs exactly, with contiguous units.
// Also prints the grouped units so a human (or Claude) can review the grouping.
//   node tools/check-text.js            -> checks + grouping at 390x760
//   node tools/check-text.js --all      -> also prints grouping per size
const { launch, openPage, POEM_TEXT, check, finish } = require('./lib');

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
        for (const mode of ['smart', 'word', 'sentence']) {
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
  // Poems: verses and stanzas survive every reveal mode exactly, and nothing crosses a verse.
  const { ctx: pctx, page: pp } = await openPage(browser, { width: 390, height: 760, open: false });
  const r = await pp.evaluate(text => {
    const out = {};
    const paragraphs = TextModel.fromEditable(text, 'poem');
    out.stanzas = paragraphs.length;
    out.roundTrip = TextModel.toEditable(paragraphs) === text;
    const as = TextModel.atoms({ kind: 'poem', paragraphs });
    const rebuild = us => {
      let t = '';
      us.forEach((u, k) => {
        if (k) { const a = as[u.a0], b = as[us[k - 1].a1]; t += a.para !== b.para ? '\n\n' : a.line !== b.line ? '\n' : ' '; }
        t += u.text;
      });
      return t;
    };
    for (const mode of ['word', 'smart', 'line', 'stanza']) {
      const us = TextModel.units(as, mode);
      out[mode] = { n: us.length, exact: rebuild(us) === text,
        crosses: us.some(u => mode !== 'stanza' && as[u.a0].line !== as[u.a1].line) };
    }
    // Revealed through the 3rd verse, then switching to stanzas must not uncover verse 4.
    const through = TextModel.units(as, 'line')[2].a1;
    const st = TextModel.units(as, 'stanza', () => true, through);
    out.breakAfter = st.some(u => u.a1 === through) && st.every(u => u.a0 > through || u.a1 <= through);
    const prose = TextModel.fromEditable('Uma linha\nque continua.\n\nOutro parágrafo.', 'prose');
    out.prose = JSON.stringify(prose);
    out.local = Importer.local(text).kind;
    return out;
  }, POEM_TEXT);
  check(r.stanzas === 3 && r.roundTrip, 'poem: 3 stanzas, editable form round-trips exactly');
  const words = POEM_TEXT.split(/\s+/).filter(Boolean).length;
  check(r.word.exact && r.word.n === words, `poem [word]: rebuilds exactly, one unit per word (${r.word.n}/${words})`);
  check(r.smart.exact && !r.smart.crosses, `poem [smart]: rebuilds exactly, no group crosses a verse (${r.smart.n} units)`);
  check(r.line.exact && r.line.n === 12 && !r.line.crosses, `poem [line]: 12 verses, rebuilds exactly`);
  check(r.stanza.exact && r.stanza.n === 3, `poem [stanza]: 3 stanzas, rebuilds exactly`);
  check(r.breakAfter, 'switching to stanzas after 3 verses never uncovers the 4th');
  check(r.prose === JSON.stringify(['Uma linha que continua.', 'Outro parágrafo.']), 'prose: single line breaks are wrapping, blank lines separate paragraphs');
  check(r.local === 'poem', 'a pasted poem is recognised as a poem without Claude');
  // Sentences in the built-in contemplations: each ends at . ? ! (quotes may follow) or a paragraph end.
  const sen = await pp.evaluate(() => CONTEMPLATIONS.map(c => {
    const as = TextModel.atoms(c), us = TextModel.units(as, 'sentence');
    const ends = us.every((u, k) => /[.?!…]["”’»)\]]*\.?$/u.test(u.text) || k === us.length - 1 || as[u.a1 + 1].para !== as[u.a1].para);
    return { id: c.id, n: us.length, ends, first: us[0].text, q: us.map(u => u.text).find(t => t.startsWith('Mantendo')) || '' };
  }));
  check(sen[0].n === 13 && sen[0].ends && sen[0].first.endsWith('não é produzida pelo corpo.'), `sentences: "${sen[0].id}" has 13, each ends at its full stop`);
  check(sen[0].q.endsWith('onde estarei amanhã?'), 'sentences: a question inside quotation marks ends its sentence ("…amanhã?")');
  check(sen[1].n === 2 && sen[1].ends, `sentences: "${sen[1].id}" has 2`);
  await pctx.close();

  await browser.close();
  finish();
})();
