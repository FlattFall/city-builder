// 100 mappe: misure del terreno lungo la principale, mappe dall'alto e foto del punto peggiore.
// Uso: NODE_PATH=/opt/npm-tools/node_modules [ROOT=cartella] [OUT=cartella] [COUNT=100] [SHOTS=1] [ZI=1] node survey.js
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '..', '..', '..'), OUT = process.env.OUT || '/tmp/mainroad/out', COUNT = +(process.env.COUNT || 100);
const SHOTS = process.env.SHOTS === '1', ZI = +(process.env.ZI || 1);
fs.mkdirSync(OUT, { recursive: true });
function plan() { const L = []; for (let i = 0; i < COUNT; i++) { const size = i % 10 < 4 ? 128 : i % 10 < 8 ? 256 : 512; L.push({ seed: (i * 7919 + 4421) % 100000, size }); } return L; }
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noAutosave = true; window.__noWeather = true; window.__noDayNight = true; window.__noEvents = true; });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + path.resolve(ROOT, 'index.html')); await p.waitForTimeout(300);
  await p.click('#m-new'); await p.click('#m-size-128'); await p.waitForFunction(() => game.started);
  await p.addScriptTag({ path: path.join(__dirname, 'metrics.js') });
  await p.evaluate(() => { const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st); window.__noIcons = true; });
  const all = [];
  let i = 0;
  for (const { seed, size } of plan()) {
    const r = await p.evaluate(({ seed, size }) => { const t0 = performance.now(); newGame(seed, size); game.started = true; const m = mrMetrics(); m.ms = Math.round(performance.now() - t0); m.top = mrTop(256); return m; }, { seed, size });
    fs.writeFileSync(path.join(OUT, `top-${String(i).padStart(3, '0')}.png`), Buffer.from(r.top.split(',')[1], 'base64')); delete r.top;
    r.i = i; all.push(r);
    if (SHOTS && r.worst) {
      await p.evaluate(({ x, y, zi }) => { cam.zi = zi; const z = zoomLevel(), e = game.map[y][x].elev; cam.x = view.w / 2 - (x - y) * TW / 2 * z; cam.y = view.h / 2 - ((x + y) * TH / 2 - e * STEP) * z; game.hover = null; requestDraw(); drawFrame(); drawFrame(); }, { x: r.worst.x, y: r.worst.y, zi: ZI });
      await p.waitForTimeout(60);
      await p.evaluate(() => { drawFrame(); });
      await p.screenshot({ path: path.join(OUT, `shot-${String(i).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 88 });
    }
    i++;
  }
  fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify(all));
  const sum = k => all.reduce((s, r) => s + (r[k] || 0), 0), L = sum('len');
  const keys = ['raised', 'lowered', 'big', 'sand', 'ramps', 'curves', 'sbend', 'hump', 'cliff', 'wallUp', 'wallDn', 'trench', 'bank', 'bridges', 'bridgeT', 'landStep'];
  console.log('generatore di prima in', all.filter(r => r.old).map(r => r.seed + ':' + r.size).join(' ') || 'nessuna'); const ms = z => { const v = all.filter(r => r.size === z).map(r => r.ms).sort((a, b) => a - b); return v.length ? v[v.length >> 1] + '/' + v[v.length - 1] : '-'; }; console.log('ms (mediana/max) 128:', ms(128), '256:', ms(256), '512:', ms(512));
  console.log('mappe', all.length, 'senza strada', all.filter(r => !r.len).length, 'tile di percorso', L);
  for (const k of keys) console.log(k.padEnd(8), String(sum(k)).padStart(6), ' per 100 tile:', (sum(k) * 100 / L).toFixed(2), ' mappe con >0:', all.filter(r => r[k] > 0).length);
  await b.close();
})();
