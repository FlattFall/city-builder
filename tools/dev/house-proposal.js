// Foglio della proposta delle varianti delle case: 3 tipi x 4 aspetti (il primo è quello di adesso), da vicino.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/house-proposal.js [file.png]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/proposta-case.png';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'house-proposal-draw.js'), 'utf8') });
  const data = await page.evaluate(() => {
    DETAIL = true; FINE = true;
    const rows = [
      ['Casa piccola', [['1. Casetta (adesso)', (c, r) => drawHouse(c, 0, 0, 0, 0, r, 1)], ['2. Bungalow di legno', (c, r) => propSmallBungalow(c, 0, 0, 0, r)], ['3. Casetta di mattoni con l\'orto', (c, r) => propSmallBrick(c, 0, 0, 0, r)], ['4. Chalet di montagna', (c, r) => propSmallChalet(c, 0, 0, 0, r)]], 1],
      ['Casa media', [['1. Villetta americana (adesso)', (c, r) => drawAmericanHouse(c, 0, 0, 0, 0, r)], ['2. Villa moderna con piscina', (c, r) => propMidModern(c, 0, 0, 0, r)], ['3. Villa mediterranea', (c, r) => propMidMediterranean(c, 0, 0, 0, r)], ['4. Cottage inglese', (c, r) => propMidCottage(c, 0, 0, 0, r)]], 1],
      ['Condominio (2x2)', [['1. Palazzo di sei piani (adesso)', (c, r) => drawCondo(c, 0, 0, 0, r, 0)], ['2. Torre di vetro', (c, r) => propCondoTower(c, 0, 0, 0, r)], ['3. Palazzine di mattoni', (c, r) => propCondoBrick(c, 0, 0, 0, r)], ['4. Condominio a gradoni', (c, r) => propCondoTerraces(c, 0, 0, 0, r)]], 2],
    ];
    const cellW = 380, cellH = 360, cv = document.createElement('canvas');
    cv.width = cellW * 4 + 20; cv.height = rows.length * (cellH + 40) + 20;
    const c = cv.getContext('2d');
    c.fillStyle = '#1e2430'; c.fillRect(0, 0, cv.width, cv.height);
    rows.forEach(([title, items, n], ri) => {
      const y0 = 10 + ri * (cellH + 40);
      c.fillStyle = '#ffd966'; c.font = 'bold 22px monospace'; c.fillText(title, 16, y0 + 26);
      items.forEach(([name, draw], ci) => {
        const x0 = 10 + ci * cellW;
        c.save();
        c.fillStyle = '#2b3242'; c.fillRect(x0 + 4, y0 + 36, cellW - 8, cellH);
        c.beginPath(); c.rect(x0 + 4, y0 + 36, cellW - 8, cellH); c.clip();
        const k = n === 2 ? 1.75 : 4.2;
        c.translate(x0 + cellW / 2, y0 + 36 + cellH * (n === 2 ? 0.66 : 0.6)); c.scale(k, k);
        // erba sotto
        const g = [iso(0, 0, 0, 0, 0), iso(0, 0, n, 0, 0), iso(0, 0, n, n, 0), iso(0, 0, 0, n, 0)];
        c.translate(-(g[0][0] + g[2][0]) / 2, -(g[1][1] + g[3][1]) / 2);
        poly(c, g, '#5fae4c');
        try { draw(c, 0); } catch (e) { console.error(name, e.message); }
        c.restore();
        c.fillStyle = '#ffffff'; c.font = '17px monospace'; c.fillText(name, x0 + 12, y0 + 36 + cellH - 12);
      });
    });
    return cv.toDataURL();
  });
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64'));
  if (errs.length) console.log(errs.join('\n'));
  await browser.close();
})();
