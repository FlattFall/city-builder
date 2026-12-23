// Tracciato armonioso della strada principale (0.59.0): tante mappe di ogni grandezza e per ognuna
//  - non si è dovuto usare il generatore di prima, la strada è a due carreggiate e da ogni capo si arriva all'altro,
//    niente incroci, una sola linea elettrica;
//  - ogni tile della principale è collegato al successivo (fila e fila accanto);
//  - accanto alla strada (fuori dalle rampe) il terreno è alla stessa quota, a meno che sia acqua o un'altra strada;
//  - niente dossi/buche (salita e discesa entro 8 tile), niente zig-zag (due curve entro 10 tile), niente strisce di
//    terra riempita in mezzo all'acqua lontano dai bordi;
//  - salvata e ricaricata la mappa è uguale.
// Uso: NODE_PATH=/opt/npm-tools/node_modules [COUNTS=128:120,256:60,512:16,1024:1] [ROOT=cartella] node tools/dev/mainroad-grade-test.js
const path = require('path'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '..', '..');
const COUNTS = (process.env.COUNTS || '128:120,256:60,512:16,1024:1').split(',').map(s => s.split(':').map(Number));
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noAutosave = true; });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'warning' && /strada principale/.test(m.text())) errs.push(m.text()); });
  await p.goto('file://' + path.resolve(ROOT, 'index.html')); await p.waitForTimeout(300);
  await p.click('#m-new'); await p.click('#m-size-128'); await p.waitForFunction(() => game.started);
  let bad = 0, tot = 0; const sum = { old: 0, ramps: 0, curves: 0, hump: 0, tight: 0, side: 0, inner: 0, len: 0, bridges: 0, ms: 0 }; const worst = {};
  for (const [size, n] of COUNTS) {
    let msMax = 0;
    for (let k = 0; k < n; k++) {
      const seed = (k * 7919 + size * 31 + 17) % 100000;
      const r = await p.evaluate(({ seed, size, save }) => {
        const t0 = performance.now(); newGame(seed, size); const ms = performance.now() - t0;
        const N = size, B = game.base, P = game.mainPath, msg = [], out = { ms, old: !!game.mainOld, len: P ? P.length : 0 };
        if (!P) return Object.assign(out, { msg: ['niente strada'] });
        const M = P.length, E = entryTiles();
        if (game.mainOld) msg.push('generatore di prima');
        if (E.length !== 4) msg.push('capi ' + E.length);
        else {
          const [a, b2, c, d] = E;
          if (!findRoute([[a[0], a[1], 0]], [b2])) msg.push('niente percorso a->b');
          if (!findRoute([[d[0], d[1], 0]], [c])) msg.push('niente percorso d->c');
          if (findRoute([[b2[0], b2[1], 0]], [a])) msg.push('contromano');
        }
        junctionData(); if (game.junc.list.length) msg.push('incroci ' + game.junc.list.length);
        const py = [...game.buildings.values()].filter(q => q.kind === 'pylon'); buildElecNets();
        const nets = new Set(py.map(q => q.hv)).size; if (nets !== 1) msg.push('reti ' + nets);
        // lungo il percorso
        const pe = P.map(([x, y]) => { const t = game.map[y][x]; return t.path ? t.elev : null; });
        let ramps = 0, curves = 0, hump = 0, tight = 0, ls = 0, lr = -99, lc = -99, unl = 0;
        for (let k = 1; k < M; k++) {
          const dx = P[k][0] - P[k - 1][0], dy = P[k][1] - P[k - 1][1], d = DIRS.findIndex(D => D.dx === dx && D.dy === dy);
          if (pe[k] != null && pe[k - 1] != null) {
            if (!roadLinked(P[k - 1][0], P[k - 1][1], d)) unl++;
            if (pe[k] !== pe[k - 1]) { const s = Math.sign(pe[k] - pe[k - 1]); ramps++; if (ls && s !== ls && k - lr <= 8) hump++; ls = s; lr = k; }
          }
          if (k < M - 1 && (P[k + 1][0] - P[k][0] !== dx || P[k + 1][1] - P[k][1] !== dy)) { curves++; if (k - lc < 10) tight++; lc = k; }
        }
        if (unl) msg.push('scollegati ' + unl);
        // ai lati
        let side = 0;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const t = game.map[y][x];
          if (!t.main || !t.path || rampDir(x, y) !== -1) continue;
          for (const q of DIRS) {
            const nx = x + q.dx, ny = y + q.dy; if (!inMap(nx, ny)) continue;
            const n = game.map[ny][nx];
            if (n.main || n.bridge || n.type === T.WATER || n.building) continue;
            const rd = n.path ? rampDir(nx, ny) : -1; if (rd !== -1) continue;
            if (n.elev !== t.elev) side++;
          }
        }
        // terra fatta sull'acqua lontano dai bordi
        let inner = 0;
        for (let y = 8; y < N - 8; y++) for (let x = 8; x < N - 8; x++) if (B.type[y * N + x] === T.WATER && game.map[y][x].type !== T.WATER) inner++;
        // salva e ricarica
        if (save) {
          const snap = () => { let h = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const t = game.map[y][x]; h = (Math.imul(h, 31) + t.type * 7 + t.elev * 13 + (t.path ? PATH_CODES[t.path] * 17 : 0) + (t.main ? 19 : 0) + ((t.dir ?? 9) * 23) + (t.bridge ? 29 : 0)) | 0; } return h + ':' + game.bridges.size + ':' + game.buildings.size; };
          const h0 = snap(); saveGame('prova-strada', true); const id = game.saveId;
          newGame(1, 128); const ok = loadGame(id); const h1 = snap(); deleteSave(id);
          if (!ok || h0 !== h1) msg.push('salvataggio diverso');
        }
        return Object.assign(out, { msg, ramps, curves, hump, tight, side, inner, bridges: game.bridges.size });
      }, { seed, size, save: k < 3 });
      tot++; msMax = Math.max(msMax, r.ms);
      for (const q of ['ramps', 'curves', 'hump', 'tight', 'side', 'inner', 'len', 'bridges']) sum[q] += r[q] || 0;
      if (r.old) sum.old++;
      if (r.msg.length) { bad++; console.log('NO', size, seed, r.msg.join(', ')); }
      for (const q of ['hump', 'tight', 'side', 'inner']) if (r[q] > (worst[q] ? worst[q][0] : 0)) worst[q] = [r[q], size + ':' + seed];
    }
    console.log('grandezza', size, 'mappe', n, 'tempo massimo', Math.round(msMax), 'ms');
  }
  console.log(JSON.stringify({ tot, bad, perCento: { rampe: +(sum.ramps * 100 / sum.len).toFixed(2), curve: +(sum.curves * 100 / sum.len).toFixed(2) }, dossi: sum.hump, zigzag: sum.tight, gradiniAccanto: sum.side, terraNellAcqua: sum.inner, ponti: sum.bridges, generatoreDiPrima: sum.old, peggiori: worst, errori: errs.slice(0, 5) }));
  await b.close();
  process.exit(bad || errs.length ? 1 : 0);
})();
