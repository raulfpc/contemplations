// Screenshots for visual review. LOOK at them (Read the PNGs, or the contact
// sheets): taking screenshots is not the same as checking them.
//   node tools/screenshots.js                         default set
//   SIZES=360x640,844x390 STEPS=0,3,25 SCHEME=dark node tools/screenshots.js
//   FRAMES=1 node tools/screenshots.js                also capture mid-transition frames
// Output: out/shots/*.png, plus contact sheets out/shots/sheet-*.png when
// ImageMagick `montage` is available.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { OUT, launch, openPage, makePng, TEXTS, POEM } = require('./lib');

const SIZES = (process.env.SIZES || '360x640,390x760,430x860,844x390,1280x800').split(',');
const STEPS = (process.env.STEPS || '0,2,7').split(',').map(Number);
const SCHEMES = (process.env.SCHEME || 'light,dark').split(',');
const dir = path.join(OUT, 'shots');

(async () => {
  fs.mkdirSync(dir, { recursive: true });
  const browser = await launch();
  const made = [];
  for (const scheme of SCHEMES) {
    for (const s of SIZES) {
      const [width, height] = s.split('x').map(Number);
      const { ctx, page, errors } = await openPage(browser, { width, height, scheme, open: false });
      const shot = async name => { const f = path.join(dir, name + '.png'); await page.screenshot({ path: f }); made.push(f); };
      await shot(`${scheme}-${s}-catalogue`);
      await page.click('.cat-head [data-open-settings]'); await page.waitForTimeout(350); await shot(`${scheme}-${s}-cat-settings`);
      await page.click('#photoNotesBtn'); await page.waitForTimeout(200);
      await page.fill('#notesArea', 'Quando o título estiver todo em maiúsculas, escreve-o só com as iniciais em maiúscula.');
      await shot(`${scheme}-${s}-notes`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(350); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      // Importar (a file with a new text, a changed one and one already there), its comparison, and Partilhar.
      const changed = { ...TEXTS[0], paragraphs: ['Palavra nova ' + TEXTS[0].paragraphs[0].replace('lamparina', 'candeia'), ...TEXTS[0].paragraphs.slice(1)] };
      const arch = { format: 'contemplacoes', version: 1, texts: [POEM, changed, TEXTS[1]], settings: { theme: 'auto' } };
      await page.click('.cat-head [data-open-settings]'); await page.waitForTimeout(350); await page.click('#importBtn'); await page.waitForTimeout(200);
      await page.setInputFiles('#impFile', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(arch)) }); await page.waitForTimeout(400);
      await shot(`${scheme}-${s}-import`);
      await page.click('.imp-see'); await page.waitForTimeout(300); await shot(`${scheme}-${s}-diff`);
      for (let k = 0; k < 4; k++) { await page.keyboard.press("Escape"); await page.waitForTimeout(350); }
      await page.click('.cat-head [data-open-settings]'); await page.waitForTimeout(350); await page.click('#shareBtn'); await page.waitForTimeout(300);
      await shot(`${scheme}-${s}-share`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(350); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.click('.cat-item'); await page.waitForTimeout(200);
      let done = 0;
      for (const n of STEPS) {
        while (done < n) { await page.keyboard.press('ArrowRight'); done++; await page.waitForTimeout(30); }
        await page.waitForTimeout(450);
        await shot(`${scheme}-${s}-step${n}`);
      }
      if (process.env.FRAMES) {
        await page.keyboard.press('ArrowRight');
        for (const t of [40, 50, 50, 60]) { await page.waitForTimeout(t); await shot(`${scheme}-${s}-frame-fwd-${made.length}`); }
        await page.waitForTimeout(400);
        await page.keyboard.press('ArrowLeft');
        for (const t of [40, 50, 50, 60]) { await page.waitForTimeout(t); await shot(`${scheme}-${s}-frame-back-${made.length}`); }
        await page.waitForTimeout(400);
      }
      await page.click('#notesBtn'); await page.waitForTimeout(250);
      await page.fill('#tnArea', 'Propósito: gerar temor do renascimento inferior, para procurar proteção.\n\nObjeto: a determinação de evitar o perigo de renascer nos reinos inferiores.');
      await shot(`${scheme}-${s}-text-notes`); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.click('#modeRead'); await page.waitForTimeout(300); await shot(`${scheme}-${s}-read`);
      await page.click('#modeMem'); await page.click('#settingsBtn'); await page.waitForTimeout(350); await shot(`${scheme}-${s}-settings`);
      // The catalogue with a text lifted for reordering, and a page being cropped.
      await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.click('#backBtn'); await page.waitForTimeout(300);
      const row = await page.locator('.cat-list li[data-own]').first().boundingBox();
      await page.mouse.move(row.x + 60, row.y + row.height / 2); await page.mouse.down();
      await page.mouse.move(row.x + 60, row.y + row.height * 0.9, { steps: 6 }); await page.waitForTimeout(250);
      await shot(`${scheme}-${s}-reorder`);
      await page.keyboard.press('Escape'); await page.mouse.up(); await page.waitForTimeout(400);
      await page.click('#addBtn'); await page.waitForTimeout(250);
      await page.setInputFiles('#edFile', [{ name: 'p.png', mimeType: 'image/png', buffer: makePng(900, 1200) }]); await page.waitForTimeout(300);
      const a = await page.locator('#edCrop').boundingBox();
      if (a) {
        await page.mouse.move(a.x + a.width - 3, a.y + a.height - 3); await page.mouse.down();
        await page.mouse.move(a.x + a.width * 0.8, a.y + a.height * 0.55, { steps: 6 }); await page.mouse.up();
        await page.mouse.move(a.x + 3, a.y + 3); await page.mouse.down();
        await page.mouse.move(a.x + a.width * 0.12, a.y + a.height * 0.2, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200);
        await shot(`${scheme}-${s}-crop`);
        await page.click('#edCropApply'); await page.waitForTimeout(500); await shot(`${scheme}-${s}-pages`);
      }
      if (errors.length) console.log(s, scheme, 'page errors:', errors);
      await ctx.close();
    }
  }
  await browser.close();
  console.log(made.length + ' screenshots in ' + dir);
  try {
    for (const scheme of SCHEMES) for (const s of SIZES) {
      const files = made.filter(f => path.basename(f).startsWith(`${scheme}-${s}-`) && !f.includes('frame'));
      const [w, h] = s.split('x').map(Number);
      const tile = w > h ? '3x' : `${files.length}x1`;
      const g = w > h ? `${Math.min(w, 600)}x+6+6` : 'x560+6+6';
      execSync(`montage ${files.map(f => `"${f}"`).join(' ')} -tile ${tile} -geometry ${g} -background "#888" "${path.join(dir, `sheet-${scheme}-${s}.png`)}"`);
    }
    console.log('contact sheets: ' + path.join(dir, 'sheet-*.png'));
  } catch (e) { console.log('(montage unavailable; view the individual PNGs)'); }
})();
