// Foglio della proposta di rifiuti e riciclaggio (js/waste.js): discarica 4x4 vuota/a metà/piena/chiusa,
// inceneritore 2x2, centro di riciclaggio 3x3, camion della spazzatura nelle 4 direzioni.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/waste-proposal.js [file.png] [rotazione]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/proposta-rifiuti.png';
const ROT = +(process.argv[3] || 0);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  if (!(await page.evaluate(() => typeof drawLandfill === 'function'))) await page.addScriptTag({ path: path.resolve(__dirname, '..', '..', 'js', 'waste.js') });
  await page.waitForTimeout(300);
  const data = await page.evaluate((ROT) => {
    DETAIL = true; FINE = true; animT = 1.3;
    const rows = [
      ['Discarica (4x4)', [
        ['Appena costruita', (c, r) => drawLandfill(c, 0, 0, 0, r, 0)],
        ['A metà', (c, r) => drawLandfill(c, 0, 0, 0, r, 0.5)],
        ['Piena', (c, r) => drawLandfill(c, 0, 0, 0, r, 1)],
        ['Chiusa: collina verde', (c, r) => drawLandfill(c, 0, 0, 0, r, 1, true)],
      ], 4, 2.9],
      ['Inceneritore (2x2), centro di riciclaggio (3x3), camion', [
        ['Inceneritore 2x2', (c, r) => drawIncinerator(c, 0, 0, 0, r), 2, 3.9],
        ['Riciclaggio 3x3', (c, r) => drawRecycling(c, 0, 0, 0, r), 3, 2.75],
        ['Camion (4 direzioni)', (c) => {
          for (let d = 0; d < 4; d++) {
            const f = DIRS[d], mx = [0.5, 1.5, 0.5, 1.5][d], my = [0.5, 0.5, 1.5, 1.5][d];
            drawVehicle(c, { kind: 'garbage', pos: { mx, my, h: 0 }, pts: [[mx, my], [mx + f.dx, my + f.dy]], seg: 0 });
          }
        }, 2, 6],
      ], 0, 0],
    ];
    const cellW = 390, cellH = 470, cv = document.createElement('canvas');
    cv.width = cellW * 4 + 20; cv.height = rows.length * (cellH + 40) + 20;
    const c = cv.getContext('2d');
    c.fillStyle = '#1e2430'; c.fillRect(0, 0, cv.width, cv.height);
    rows.forEach(([title, items, nRow, kRow], ri) => {
      const y0 = 10 + ri * (cellH + 40);
      c.fillStyle = '#ffd966'; c.font = 'bold 22px monospace'; c.fillText(title, 16, y0 + 26);
      items.forEach(([name, draw, nI, kI], ci) => {
        const n = nI || nRow, k = kI || kRow, x0 = 10 + ci * cellW;
        c.save();
        c.fillStyle = '#2b3242'; c.fillRect(x0 + 4, y0 + 36, cellW - 8, cellH);
        c.beginPath(); c.rect(x0 + 4, y0 + 36, cellW - 8, cellH); c.clip();
        c.translate(x0 + cellW / 2, y0 + 36 + cellH * 0.68); c.scale(k, k);
        const g = [iso(0, 0, 0, 0, 0), iso(0, 0, n, 0, 0), iso(0, 0, n, n, 0), iso(0, 0, 0, n, 0)];
        c.translate(-(g[0][0] + g[2][0]) / 2, -(g[1][1] + g[3][1]) / 2);
        poly(c, g, '#5fae4c');
        try { draw(c, ROT); } catch (e) { console.error(name, e.message, e.stack); }
        c.restore();
        c.fillStyle = '#ffffff'; c.font = '17px monospace'; c.fillText(name, x0 + 12, y0 + 36 + cellH - 12);
      });
    });
    return cv.toDataURL();
  }, ROT);
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64'));
  if (errs.length) console.log(errs.join('\n'));
  await browser.close();
})();
