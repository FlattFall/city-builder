// Controllo degli edifici a strati con la gente nel lotto (js/layers.js): in una città che gira, per ogni casa con
// qualcuno che cammina nel giardino o con una porta aperta, il disegno a strati (tela + zone vive) deve essere uguale
// al disegno tutto dal vivo. Dice anche quante operazioni si risparmiano.
// Uso: NODE_PATH=/opt/npm-tools/node_modules [ZS=2,3] [ROUNDS=30] [SHOT=cartella] node tools/dev/layer-lot-check.js
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(require('./perf-town.js'));
  await page.evaluate(() => { game.speed = 0; for (let i = 0; i < 600; i++) { simUpdate(0.1); if (i % 100 === 0) __keep(); } });
  const shotDir = process.env.SHOT; if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  const res = await page.evaluate(([zs, rounds, wantShot]) => {
    const P = CanvasRenderingContext2D.prototype; let OPS = 0;
    for (const m of ['fill', 'stroke', 'drawImage', 'fillRect', 'strokeRect', 'fillText']) { const o = P[m]; P[m] = function () { OPS++; return o.apply(this, arguments); }; }
    const A = document.createElement('canvas'), Bc = document.createElement('canvas');
    const gA = A.getContext('2d', { willReadFrequently: true }), gB = Bc.getContext('2d', { willReadFrequently: true });
    const byKind = {}, shots = []; let cases = 0, notLayered = 0;
    for (let round = 0; round < rounds; round++) {
      for (let i = 0; i < 7; i++) simUpdate(0.1);
      animT = 40 + round * 0.731;
      for (const s of zs) {
        DETAIL = true; FINE = s >= 2;
        vehiclesByTile();   // posizioni di oggi e chi sta in quale lotto (LOT_PEDS)
        const ids = new Set([...LOT_PEDS.keys()]);
        for (const b of game.buildings.values()) if (b._doorsOpen) ids.add(b.id);
        for (const id of ids) {
          const b = game.buildings.get(id); if (!b || b.build || b.fire) continue;
          const D = dimsOf(b), bx = b.ax + D.w - 1, by = b.ay + D.h - 1, base = game.map[b.ay][b.ax].elev;
          const box = bcacheBox(b, base), W = (box.x1 - box.x0) * s, H = (box.y1 - box.y0) * s;
          A.width = Bc.width = W; A.height = Bc.height = H;
          const draw = (g, off) => {
            vehiclesByTile();   // lotBegin sposta chi sta sulla soglia: posizioni da capo ogni volta
            g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(s, 0, 0, s, -box.x0 * s, -box.y0 * s);
            window.LAYER_OFF = off; CACHE_FRAME++; cacheNewMs = -1e6;
            const before = LAYER.stat.layered;
            OPS = 0; drawBuildingOn(g, bx, by, b);
            window.LAYER_OFF = false;
            return [OPS, LAYER.stat.layered > before];
          };
          const [opsLive] = draw(gA, true);
          let r = draw(gB, false);
          for (let k = 0; k < 30 && !r[1]; k++) r = draw(gB, false);   // rilievo e tele pronti
          if (!r[1]) { notLayered++; (byKind[b.kind] = byKind[b.kind] || { n: 0, live: 0, lay: 0, diff: 0, worst: 0, no: 0 }).no++; continue; }
          r = draw(gB, false);
          const a = gA.getImageData(0, 0, W, H).data, c2 = gB.getImageData(0, 0, W, H).data;
          let n = 0, worst = 0;
          for (let i = 0; i < a.length; i += 4) { const ka = a[i + 3] / 255, kb = c2[i + 3] / 255; const d = Math.max(Math.abs(a[i] * ka - c2[i] * kb), Math.abs(a[i + 1] * ka - c2[i + 1] * kb), Math.abs(a[i + 2] * ka - c2[i + 2] * kb), Math.abs(a[i + 3] - c2[i + 3])); if (d > 24) n++; if (d > worst) worst = Math.round(d); }
          const k = byKind[b.kind + '/' + (b.look | 0)] = byKind[b.kind + '/' + (b.look | 0)] || { n: 0, live: 0, lay: 0, diff: 0, worst: 0, no: 0, bad: 0 };
          k.n++; k.live += opsLive; k.lay += r[0]; if (n > k.diff) { k.diff = n; k.worst = worst; } if (n > 12) k.bad++; cases++;
          if (wantShot && n > 12 && shots.length < 14) shots.push({ name: b.kind + '_' + (b.look | 0) + '_r' + (b.rot | 0) + '_z' + s + '_' + round, a: A.toDataURL(), b: Bc.toDataURL() });
        }
      }
    }
    return { byKind, cases, notLayered, shots, stat: LAYER.stat };
  }, [(process.env.ZS || '2,3').split(',').map(Number), +(process.env.ROUNDS || 30), !!shotDir]);
  let bad = 0, tl = 0, ty = 0;
  for (const [k, o] of Object.entries(res.byKind).sort()) {
    if (o.bad) bad++; tl += o.live; ty += o.lay;
    console.log((o.bad ? 'DIVERSO ' : 'ok   ') + k.padEnd(16) + ' casi ' + String(o.n).padStart(4) + (o.no ? ' (non a strati ' + o.no + ')' : '') + ' | op ' + Math.round(o.live / Math.max(1, o.n)) + ' -> ' + Math.round(o.lay / Math.max(1, o.n)) + (o.diff ? ' | pixel diversi al massimo ' + o.diff + ' (max ' + o.worst + '), casi sopra 12: ' + o.bad : ''));
  }
  console.log(`\ncasi ${res.cases}, non a strati ${res.notLayered}, tipi con differenze ${bad}; operazioni dal vivo ${tl} -> a strati ${ty}`, JSON.stringify(res.stat));
  if (shotDir) for (const s of res.shots) { fs.writeFileSync(path.join(shotDir, s.name + '-vivo.png'), Buffer.from(s.a.split(',')[1], 'base64')); fs.writeFileSync(path.join(shotDir, s.name + '-strati.png'), Buffer.from(s.b.split(',')[1], 'base64')); }
  if (errs.length) console.log('ERRORI', [...new Set(errs)].slice(0, 6).join('\n'));
  await browser.close();
})();
