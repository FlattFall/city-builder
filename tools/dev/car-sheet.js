// Tutti i veicoli di strada da vicino: auto (4 modelli), polizia, carro funebre, furgone, pompieri, ambulanza,
// spazzatura, bus (righe) nelle 4 direzioni (colonne). Uso: node tools/dev/car-sheet.js [file.png] [scala]
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/auto.png', K = +(process.argv[3] || 14);
(async () => { const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  const data = await page.evaluate(k => { DETAIL = true; FINE = true; const cw = k * 22, ch = k * 15;
    const rows = [['car', 0, '#d94141'], ['car', 1, '#3f6fd9'], ['car', 2, '#e8c23a'], ['car', 3, '#3fa34d'], ['police', 0, '#f4f4f4'], ['taxi', 0, '#f2c21f'], ['taxi', 1, '#f2c21f'], ['roadwork', 0, '#f28c1e'], ['roadwork', 1, '#f28c1e'], ['hearse', 0, '#232328'],
      ['van', 0, '#f2f2f2'], ['farm', 0, ''], ['fire', 0, ''], ['ambulance', 0, ''], ['garbage', 0, ''], ['bus', 0, '']];
    const cv = document.createElement('canvas'); cv.width = cw * 4; cv.height = ch * rows.length; const c = cv.getContext('2d'); c.fillStyle = '#1e2430'; c.fillRect(0, 0, cv.width, cv.height);
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    rows.forEach(([kind, m, col], ri) => dirs.forEach(([dx, dy], i) => { c.save(); c.translate(i * cw + cw / 2, ri * ch + ch * 0.62); c.scale(k, k); const o = iso(0, 0, 0.5, 0.5, 0); c.translate(-o[0], -o[1]);
      poly(c, [iso(0,0,0,0,0), iso(0,0,1,0,0), iso(0,0,1,1,0), iso(0,0,0,1,0)], '#5c5f66');
      animT = i * 0.4 + 0.02; try { drawVehicle(c, { kind: kind === 'farm' ? 'van' : kind, farm: kind === 'farm', load: 20, good: 'carrot', model: m, fare: kind === 'taxi' ? m : 0, plow: kind === 'roadwork' && m === 1, color: kind === 'car' ? CAR_COLORS[(m * 4 + i * 5) % CAR_COLORS.length] : col, stripe: '#3fa34d', pos: { mx: 0.5, my: 0.5, h: 0 }, pts: [[0.5, 0.5], [0.5 + dx, 0.5 + dy]], seg: 0 }); } catch (e) { console.error(e.stack); } c.restore();
      if (i === 0) { c.fillStyle = '#ffd966'; c.font = 'bold 16px sans-serif'; c.fillText(kind + (kind === 'car' ? ' ' + m : ''), 8, ri * ch + 20); } }));
    return cv.toDataURL(); }, K);
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64')); if (errs.length) console.log(errs.join('\n')); await b.close(); })();
