// Prima / dopo: le stesse mappe con un'altra copia del gioco (PRIMA=cartella) e con questa: mappa intera, entrata dal mare,
// tratto con più rampe, prima curva. Poi pair.py mette le due foto una sopra l'altra. OUT, LIST="seme:grandezza,..."
// Uso: NODE_PATH=/opt/npm-tools/node_modules PRIMA=/tmp/mainroad/base LIST=20259:128,46963:512 node tools/dev/mainroad/compare.js
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const OUT = process.env.OUT || '/tmp/mainroad/cmp', LIST = (process.env.LIST || '20259:128').split(',').map(s => s.split(':').map(Number));
const ROOTS = { prima: process.env.PRIMA || '/tmp/mainroad/base', dopo: process.env.DOPO || path.resolve(__dirname, '..', '..', '..') };   // PRIMA = un'altra copia del gioco (git worktree add /tmp/mainroad/base <commit>)
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  for (const tag of ['prima', 'dopo']) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await p.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noAutosave = true; window.__noWeather = true; window.__noDayNight = true; window.__noEvents = true; });
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('file://' + path.resolve(ROOTS[tag], 'index.html')); await p.waitForTimeout(300);
    await p.click('#m-new'); await p.click('#m-size-128'); await p.waitForFunction(() => game.started);
    await p.evaluate(() => { const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st); window.__noIcons = true; });
    for (const [seed, size] of LIST) {
      const info = await p.evaluate(({ seed, size }) => {
        newGame(seed, size); game.started = true; game.speed = 0;
        const P = game.mainPath, M = P.length, N = size, B = game.base;
        const w = k => B.type[P[k][1] * N + P[k][0]] === T.WATER;
        let a = 0; while (a < M && w(a)) a++;
        let z = M - 1; while (z > 0 && w(z)) z--;
        const pe = P.map(([x, y]) => { const t = game.map[y][x]; return t.path ? t.elev : null; });
        const ramp = [], curve = [];
        for (let k = 1; k < M - 1; k++) { if (pe[k] != null && pe[k - 1] != null && pe[k] !== pe[k - 1]) ramp.push(k); if (P[k + 1][0] - P[k][0] !== P[k][0] - P[k - 1][0] || P[k + 1][1] - P[k][1] !== P[k][1] - P[k - 1][1]) curve.push(k); }
        let hb = Math.floor(M / 2), hs = -1; for (let k = 14; k < M - 14; k++) { const s = ramp.filter(j => Math.abs(j - k) <= 12).length; if (s > hs) { hs = s; hb = k; } }
        return { M, sea0: a > 3 ? P[Math.max(0, a - 9)] : null, sea1: M - 1 - z > 3 ? P[Math.min(M - 1, z + 9)] : null, hill: P[hb], hillN: hs, curve: curve.length ? P[curve[0]] : null, curves: curve.length, ramps: ramp.length, mid: P[M >> 1] };
      }, { seed, size });
      console.log(tag, seed, size, JSON.stringify(info));
      const shot = async (name, x, y, zi, W, H) => {
        await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(120);
        await p.evaluate(({ x, y, zi }) => { if (typeof resize === 'function') resize(); cam.zi = zi; const z = zoomLevel(), e = game.map[Math.round(y)][Math.round(x)].elev; cam.x = Math.round(view.w / 2 - (x - y) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((x + y) * TH / 2 - e * STEP) * z); game.hover = null; for (let i = 0; i < 4; i++) { requestDraw(); drawFrame(); } }, { x, y, zi });
        await p.waitForTimeout(250); await p.evaluate(() => { for (let i = 0; i < 3; i++) { requestDraw(); drawFrame(); } }); await p.waitForTimeout(120);
        await p.screenshot({ path: path.join(OUT, `${seed}-${name}-${tag}.jpg`), type: 'jpeg', quality: 92 });
      };
      if (size <= 128) await shot('mappa', size / 2, size / 2, 0, 2100, 1120);
      else await shot('mappa', info.mid[0], info.mid[1], 0, 2100, 1120);
      if (info.sea0) await shot('mare', info.sea0[0], info.sea0[1], 2, 1280, 720);
      if (info.sea1) await shot('mare2', info.sea1[0], info.sea1[1], 2, 1280, 720);
      await shot('colline', info.hill[0], info.hill[1], 2, 1280, 720);
      if (info.curve) await shot('curva', info.curve[0], info.curve[1], 2, 1280, 720);
    }
    await p.close();
  }
  await b.close();
})();
