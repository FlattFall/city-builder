// Strada principale a carreggiate su 75 mappe (128/256/512): da ogni capo si arriva all'altro, niente incroci né inversioni, una sola linea elettrica.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/mainroad-test.js [cartella foto]
const path = require('path'); const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file://' + path.resolve(path.resolve(__dirname, '..', '..', 'index.html'))); await p.waitForTimeout(300);
await p.click('#m-new'); await p.click('#m-size-128'); await p.waitForFunction(() => game.started);
const r = await p.evaluate(() => {
  const out = []; let bad = 0, twin = 0, tot = 0, bridges = 0;
  for (const size of [128, 256, 512]) for (let seed = 1; seed <= 25; seed++) {
    newGame(seed, size); tot++;
    const E = entryTiles();
    const tw = E.length === 4; if (tw) twin++;
    bridges += game.bridges.size;
    // da ogni entrata d'ingresso si arriva all'altro capo e si esce
    let ok = true; const msg = [];
    if (tw) {
      const [a, b, c, d] = E;   // a,b fila principale (a->b), c,d seconda fila (d->c)
      const r1 = findRoute([[a[0], a[1], 0]], [b]), r2 = findRoute([[d[0], d[1], 0]], [c]);
      const r3 = findRoute([[a[0], a[1], 0]], [c]), r4 = findRoute([[b[0], b[1], 0]], [a]);
      if (!r1 || !r2) { ok = false; msg.push('noroute', !!r1, !!r2); }
      if (r3 && r3.length < 6) { ok = false; msg.push('uturn'); }
      if (r4) { ok = false; msg.push('against'); }
      // nessun tile della principale è un incrocio
      junctionData(); const j = game.junc.list.length; if (j) { ok = false; msg.push('junc' + j); }
      // rampe: tutti i tile collegati al successivo
    }
    // power line
    const py = [...game.buildings.values()].filter(b => b.kind === 'pylon'); buildElecNets();
    const nets = new Set(py.map(b => b.hv)).size; if (nets !== 1) { ok = false; msg.push('nets' + nets); }
    if (!ok) { bad++; out.push(size + ':' + seed + ':' + msg.join(',')); }
  }
  return { tot, twin, bad, bridges, out };
});
console.log(JSON.stringify(r));
for (const seed of [1, 2, 3, 4]) {
  await p.evaluate(seed => { newGame(seed, 128); const m = game.mainPath[Math.floor(game.mainPath.length / 3)]; cam.zi = 2; const e = game.map[m[1]][m[0]].elev; cam.x = view.w / 2 - (m[0] - m[1]) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - ((m[0] + m[1]) * TH / 2 - e * STEP) * zoomLevel(); requestDraw(); drawFrame(); }, seed);
  await p.waitForTimeout(150); await p.screenshot({ path: (process.argv[2] || '/tmp') + '/main-' + seed + '.png' });
}
await b.close(); })();
