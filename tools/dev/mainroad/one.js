// Una mappa: mappa dall'alto grande e foto nel gioco lungo la strada. ROOT, OUT, SEED, SIZE, ZI, KS="0.2,0.5,0.8" (punti lungo il percorso) o AT="x,y;x,y"
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '..', '..', '..'), OUT = process.env.OUT || '/tmp/mainroad/one', ZI = +(process.env.ZI || 2);
const SEED = +(process.env.SEED || 1), SIZE = +(process.env.SIZE || 128), TAG = process.env.TAG || 'a';
const KS = (process.env.KS || '0.25,0.5,0.75').split(',').map(Number);
const AT = process.env.AT ? process.env.AT.split(';').map(s => s.split(',').map(Number)) : null;
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
  await p.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noAutosave = true; window.__noWeather = true; window.__noDayNight = true; window.__noEvents = true; });
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') console.log('LOG', m.text()); });
  await p.goto('file://' + path.resolve(ROOT, 'index.html')); await p.waitForTimeout(300);
  await p.click('#m-new'); await p.click('#m-size-128'); await p.waitForFunction(() => game.started);
  await p.addScriptTag({ path: path.join(__dirname, 'metrics.js') });
  await p.evaluate(() => { const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st); window.__noIcons = true; });
  const r = await p.evaluate(({ seed, size }) => { newGame(seed, size); game.started = true; const m = mrMetrics(); m.top = mrTop(Math.max(768, size * 3)); m.P = game.mainPath; m.prof = game.mainPath.map(([x, y]) => { const t = game.map[y][x]; return t.bridge || t.type === T.WATER ? -1 : t.elev; }).join(''); m.nat = game.mainPath.map(([x, y]) => { const i = y * game.size + x; return game.base.type[i] === T.WATER ? '~' : game.base.elev[i].toString(16); }).join(''); return m; }, { seed: SEED, size: SIZE });
  fs.writeFileSync(path.join(OUT, `${TAG}-top-${SEED}.png`), Buffer.from(r.top.split(',')[1], 'base64'));
  console.log('vecchio generatore:', r.old, 'rampe', r.ramps, 'curve', r.curves, 'dossi', r.hump, 'alzati', r.raised, 'abbassati', r.lowered, 'sabbia', r.sand, 'ponti', r.bridges, r.bridgeT);
  console.log('nat ', r.nat.replace(/-1/g, '_')); console.log('prof', r.prof.replace(/-1/g, '_'));
  const pts = AT || KS.map(f => r.P[Math.min(r.P.length - 1, Math.floor(f * r.P.length))]);
  let j = 0;
  for (const [x, y] of pts) {
    await p.evaluate(({ x, y, zi }) => { cam.zi = zi; const z = zoomLevel(), e = game.map[y][x].elev; cam.x = view.w / 2 - (x - y) * TW / 2 * z; cam.y = view.h / 2 - ((x + y) * TH / 2 - e * STEP) * z; game.hover = null; requestDraw(); drawFrame(); drawFrame(); }, { x, y, zi: ZI });
    await p.waitForTimeout(80); await p.evaluate(() => drawFrame());
    await p.screenshot({ path: path.join(OUT, `${TAG}-${SEED}-${j}.jpg`), type: 'jpeg', quality: 90 });
    console.log('foto', j, 'a', x, y); j++;
  }
  await b.close();
})();
