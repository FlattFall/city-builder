// Foglio delle icone di stato (drawStatusIcon): grandi, a grandezza del gioco e tonde come nel pannello.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/icons-sheet.js [file.png]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/icone.png';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const data = await page.evaluate(() => {
    const keys = Object.keys(STATUS_COLORS), W = 130, cv = document.createElement('canvas');
    cv.width = W * 7; cv.height = Math.ceil(keys.length / 7) * 150;
    const c = cv.getContext('2d');
    c.fillStyle = '#7fb455'; c.fillRect(0, 0, cv.width, cv.height);
    keys.forEach((k, i) => {
      const x0 = (i % 7) * W, y0 = Math.floor(i / 7) * 150;
      c.save(); c.translate(x0 + 45, y0 + 50); c.scale(5, 5); drawStatusIcon(c, k, 0, 0); c.restore();
      c.save(); c.translate(x0 + 105, y0 + 30); c.scale(2, 2); drawStatusIcon(c, k, 0, 0); c.restore();
      c.save(); c.translate(x0 + 105, y0 + 80); c.scale(2, 2); drawStatusIcon(c, k, 0, 0, true); c.restore();
      c.fillStyle = '#10141c'; c.font = '13px monospace'; c.fillText(k, x0 + 8, y0 + 140);
    });
    return cv.toDataURL();
  });
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64'));
  await browser.close();
})();
