// Le auto da vicino: 4 modelli (righe) nelle 4 direzioni (colonne). Uso: node tools/dev/car-sheet.js [file.png]
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/auto.png';
(async () => { const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  const data = await page.evaluate(() => { DETAIL = true; FINE = true; const k = 14, cw = 300, ch = 200, cols = ['#d94141', '#3f6fd9', '#e8c23a', '#3fa34d'];
    const cv = document.createElement('canvas'); cv.width = cw * 4; cv.height = ch * 4; const c = cv.getContext('2d'); c.fillStyle = '#1e2430'; c.fillRect(0, 0, cv.width, cv.height);
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let m = 0; m < 4; m++) dirs.forEach(([dx, dy], i) => { c.save(); c.translate(i * cw + cw / 2, m * ch + ch * 0.6); c.scale(k, k); const o = iso(0, 0, 0.5, 0.5, 0); c.translate(-o[0], -o[1]);
      poly(c, [iso(0,0,0,0,0), iso(0,0,1,0,0), iso(0,0,1,1,0), iso(0,0,0,1,0)], '#5c5f66');
      try { drawVehicle(c, { kind: 'car', model: m, color: cols[m], pos: { mx: 0.5, my: 0.5, h: 0 }, pts: [[0.5, 0.5], [0.5 + dx, 0.5 + dy]], seg: 0 }); } catch (e) { console.error(e.stack); } c.restore(); });
    return cv.toDataURL(); });
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64')); if (errs.length) console.log(errs.join('\n')); await b.close(); })();
