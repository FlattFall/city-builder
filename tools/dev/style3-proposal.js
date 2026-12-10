// Foto della prova "3 stili" (casa, fattoria, supermercato in stile Mediterraneo, Moderno, Alpino).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/style3-proposal.js cartella [chiavi]
//   cartella/stili.png        = i tre stili uno sotto l'altro (casa, fattoria, supermercato)
//   cartella/rot-<chiave>.png = ogni edificio nelle 4 rotazioni (per controllare cosa copre cosa)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/style3';
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'style3-proposal-draw.js'), 'utf8') });
  const ZK = +(process.env.ZK || 1);
  const res = await page.evaluate(([ONLY, ZK]) => {
    DETAIL = true; FINE = true; animT = 1.3;
    const B = {
      AHouse: ['Casa', 1, 'sAHouse'], AFarm: ['Fattoria', 2, 'sAFarm'], AMarket: ['Supermercato', 2, 'sAMarket'],
      BHouse: ['Casa', 1, 'sBHouse'], BFarm: ['Fattoria', 2, 'sBFarm'], BMarket: ['Supermercato', 2, 'sBMarket'],
      CHouse: ['Casa', 1, 'sCHouse'], CFarm: ['Fattoria', 2, 'sCFarm'], CMarket: ['Supermercato', 2, 'sCMarket'],
    };
    const STY = { A: 'A · Mediterraneo', B: 'B · Moderno', C: 'C · Alpino' };
    const out = {};
    // un edificio in una cella: k = scala, n = lato in tile
    const cell = (c, x0, y0, W, H, key, r, k) => {
      const [, n, fn] = B[key];
      if (typeof window[fn] !== 'function') return;
      c.save(); c.beginPath(); c.rect(x0, y0, W, H); c.clip();
      c.translate(x0 + W / 2, y0 + H * 0.72); c.scale(k, k);
      const g = [iso(0, 0, 0, 0, 0), iso(0, 0, n, 0, 0), iso(0, 0, n, n, 0), iso(0, 0, 0, n, 0)];
      c.translate(-(g[0][0] + g[2][0]) / 2, -(g[1][1] + g[3][1]) / 2);
      // un po' di prato intorno, così si vede l'edificio sul terreno
      const m = 0.25, gg = [iso(0, 0, -m, -m, 0), iso(0, 0, n + m, -m, 0), iso(0, 0, n + m, n + m, 0), iso(0, 0, -m, n + m, 0)];
      poly(c, gg, '#5ead49');
      try { window[fn](c, 0, 0, 0, r); } catch (e) { console.error(key, e.message, e.stack.split('\n')[1]); }
      c.restore();
    };
    const keys = Object.keys(B).filter(k => !ONLY || ONLY.includes(k));
    for (const key of keys) {   // 4 rotazioni
      const n = B[key][1], W = (n === 1 ? 300 : 420) * ZK, H = (n === 1 ? 300 : 380) * ZK, k = (n === 1 ? 4.2 : 3.1) * ZK;
      const cv = document.createElement('canvas'); cv.width = W * 4; cv.height = H + 30; const c = cv.getContext('2d');
      c.fillStyle = '#1e2430'; c.fillRect(0, 0, cv.width, cv.height);
      for (let r = 0; r < 4; r++) { c.fillStyle = '#2b3242'; c.fillRect(r * W + 2, 28, W - 4, H); cell(c, r * W + 2, 28, W - 4, H, key, r, k); }
      c.fillStyle = '#ffd966'; c.font = 'bold 18px sans-serif'; c.fillText(STY[key[0]] + ' — ' + B[key][0] + ' (4 rotazioni)', 10, 20);
      out['rot-' + key] = cv.toDataURL();
    }
    if (!ONLY) {   // foglio dei tre stili
      const CW = [380, 560, 560], RH = 470, cv = document.createElement('canvas');
      cv.width = CW.reduce((a, b) => a + b) + 40; cv.height = 70 + 3 * (RH + 50);
      const c = cv.getContext('2d');
      c.fillStyle = '#1b2130'; c.fillRect(0, 0, cv.width, cv.height);
      c.fillStyle = '#ffffff'; c.font = 'bold 30px sans-serif'; c.fillText('Supplyville — tre stili per casa, fattoria e supermercato', 20, 44);
      ['A', 'B', 'C'].forEach((s, i) => {
        const y0 = 70 + i * (RH + 50);
        c.fillStyle = '#ffd966'; c.font = 'bold 24px sans-serif'; c.fillText(STY[s], 20, y0 + 30);
        let x0 = 20;
        ['House', 'Farm', 'Market'].forEach((t, j) => {
          const key = s + t, n = B[key][1];
          c.fillStyle = '#28303f'; c.fillRect(x0, y0 + 42, CW[j] - 10, RH);
          cell(c, x0, y0 + 42, CW[j] - 10, RH, key, 0, n === 1 ? 6.6 : 4.5);
          c.fillStyle = '#dfe6f0'; c.font = '17px sans-serif'; c.fillText(B[key][0], x0 + 10, y0 + 42 + RH - 12);
          x0 += CW[j];
        });
      });
      out.stili = cv.toDataURL();
    }
    return out;
  }, [ONLY, ZK]);
  for (const [k, v] of Object.entries(res)) fs.writeFileSync(path.join(OUT, k + '.png'), Buffer.from(v.split(',')[1], 'base64'));
  if (errs.length) console.log('ERRORI:\n' + errs.join('\n'));
  console.log(Object.keys(res).join(' '));
  await browser.close();
})();
