// Navi da vicino: petroliera, portacontainer e traghetto (righe, ROWS=ferry per una sola) in 8 direzioni (colonne), sull'acqua.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/ship-sheet.js [file.png] [scala] [n direzioni]
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/navi.png', K = +(process.argv[3] || 6), ND = +(process.argv[4] || 8);
(async () => { const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  const data = await page.evaluate(([k, ND, ROWS]) => { DETAIL = true; FINE = true; const cw = k * 40, ch = k * 36;
    const rows = ROWS.split(',');
    const cv = document.createElement('canvas'); cv.width = cw * Math.min(ND, 8); cv.height = ch * rows.length * Math.ceil(ND / 8); const c = cv.getContext('2d'); c.fillStyle = '#2f6f9a'; c.fillRect(0, 0, cv.width, cv.height);
    rows.forEach((type, ri) => { for (let i = 0; i < ND; i++) { const ang = i / ND * Math.PI * 2, dx = Math.cos(ang), dy = Math.sin(ang);
      const col = i % 8, row = ri * Math.ceil(ND / 8) + Math.floor(i / 8);
      c.save(); c.translate(col * cw + cw / 2, row * ch + ch * 0.62); c.scale(k, k); const o = iso(0, 0, 0.5, 0.5, 0); c.translate(-o[0], -o[1]);
      animT = 0.3; try { drawShip(c, { kind: 'ship', shipType: type, from: 3, pos: { mx: 0.5, my: 0.5, h: 0 }, pts: [[0.5, 0.5], [0.5 + dx * 3, 0.5 + dy * 3], [0.5 + dx * 6, 0.5 + dy * 6]], seg: 0, s: 0 }); } catch (e) { console.error(e.stack); } c.restore();
      c.fillStyle = '#ffd966'; c.font = 'bold 13px sans-serif'; c.fillText(type + ' ' + Math.round(ang * 180 / Math.PI) + '°', col * cw + 6, row * ch + 16); } });
    return cv.toDataURL(); }, [K, ND, process.env.ROWS || 'tanker,cargo,ferry']);
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64')); if (errs.length) console.log(errs.join('\n')); await b.close(); })();
