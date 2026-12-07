// Foglio dei palazzi con l'attività sotto (shops.js): le 5 attività nel 1x1 e nel 2x2, da vicino.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/shopbld-proposal.js [file.png]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/proposta-botteghe.png';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const data = await page.evaluate(() => {
    DETAIL = true; FINE = true;
    const K = ['bar', 'pizzeria', 'bakery', 'grocery', 'restaurant'];
    const rows = [
      ['Palazzo con bottega (1x1)', K.map((k, i) => [SB_SHOPS[k].name, (c, r) => drawShopHouse(c, 0, 0, 0, r, i, i & 1)]), 1],
      ['Palazzo d\'angolo (2x2)', K.map((k, i) => [SB_SHOPS[k].name, (c, r) => drawShopCorner(c, 0, 0, 0, r, i)]), 2],
    ];
    const cellW = 340, cellH = 500, cv = document.createElement('canvas');
    cv.width = cellW * 5 + 20; cv.height = rows.length * (cellH + 40) + 20;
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
        const k = n === 2 ? 3.9 : 6.0;
        c.translate(x0 + cellW / 2, y0 + 36 + cellH * (n === 2 ? 0.9 : 0.9)); c.scale(k, k);
        const g = [iso(0, 0, 0, 0, 0), iso(0, 0, n, 0, 0), iso(0, 0, n, n, 0), iso(0, 0, 0, n, 0)];
        c.translate(-(g[0][0] + g[2][0]) / 2, -(g[1][1] + g[3][1]) / 2);
        poly(c, g, '#5fae4c');
        try { draw(c, 0); } catch (e) { console.error(name, e.message, e.stack); }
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
