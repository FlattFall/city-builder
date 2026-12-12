// Campi coltivati: ogni coltura (righe) in ogni fase 0..3 (colonne), 2x2 tile di campo sul prato.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/field-sheet.js foto.png [scala]
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/campi.png', K = +(process.argv[3] || 4);
(async () => { const b = await chromium.launch(); const page = await b.newPage();
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  const data = await page.evaluate(k => { DETAIL = true; FINE = true;
    const crops = Object.keys(CROPS), cw = 74 * k, ch = 44 * k;
    const cv = document.createElement('canvas'); cv.width = cw * 5; cv.height = ch * crops.length; const c = cv.getContext('2d');
    c.fillStyle = '#2a3340'; c.fillRect(0, 0, cv.width, cv.height);
    crops.forEach((crop, ri) => { for (let st = -1; st < 4; st++) {
      c.save(); c.translate((st + 1) * cw + cw / 2, ri * ch + ch * 0.28); c.scale(k, k);
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        const P = (u, v) => iso(x, y, u, v, 0);
        poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], SOIL);
        drawField(c, P, st < 0 ? null : crop, Math.max(0, st));
      }
      c.restore();
      c.fillStyle = '#ffd966'; c.font = 'bold 13px sans-serif'; c.fillText(crop + (st < 0 ? ' vuoto' : ' ' + st), (st + 1) * cw + 6, ri * ch + 16);
    } });
    return cv.toDataURL(); }, K);
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64')); if (errs.length) console.log(errs.join('\n')); await b.close(); })();
