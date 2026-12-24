// Controllo degli edifici a strati (js/layers.js): per OGNI tipo di edificio, aspetto e rotazione il disegno a strati
// (tela ferma + zone vive) deve essere uguale al disegno tutto dal vivo, pixel per pixel, a tempi diversi da quelli del
// rilievo. Dice anche quante zone vive ha ogni edificio, quanta parte della sua area, e quanto si risparmia.
// Poi, in una città che gira, lo stesso per le case con qualcuno che cammina nel lotto o con una porta aperta.
// Uso: NODE_PATH=/opt/npm-tools/node_modules [ONLY=tipo,tipo] [ZS=2,3] [SHOT=cartella] [FAST=1] node tools/dev/layer-check.js
//   FAST=1: prova anche il rilievo veloce (quello che si fa dal terzo edificio uguale in poi)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '..', '..');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.resolve(ROOT, 'index.html'));
  await page.waitForTimeout(500);
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const zs = (process.env.ZS || '2,3').split(',').map(Number);
  const shotDir = process.env.SHOT; if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  const res = await page.evaluate(([only, zs, wantShot, fastMode]) => {
    newGame(12, 512); unlockAll(); game.started = true; game.money = 1e12; closeMenu(); game.speed = 0;
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    groundwaterAt = () => 1; if (typeof oilAt === 'function') oilAt = () => 1; if (typeof oreAt === 'function') oreAt = () => 1; if (typeof geoAt === 'function') geoAt = () => 1;
    for (let y = 10; y < 500; y++) for (let x = 10; x < 500; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount();
    for (const k in BUILDINGS) { const d = BUILDINGS[k]; d.unique = false; d.coast = false; d.water = false; d.grass = false; d.groundwater = false; d.oil = false; }
    const ANIMALS = ['cowFarm', 'chickenFarm', 'pigFarm', 'sheepFarm'];
    const list = [];
    for (const kind of Object.keys(BUILDINGS)) {
      if (only && !only.includes(kind)) continue;
      let n = 1, mode = '';
      if (typeof HOME_LOOKS !== 'undefined' && HOME_LOOKS[kind]) { n = HOME_LOOKS[kind]; mode = 'look'; }
      else if (typeof PARKS !== 'undefined' && PARKS[kind]) { n = 5; mode = 'variant'; }
      else if (kind === 'pitch') { n = 3; mode = 'variant'; }
      else if (kind === 'shopHouse' || kind === 'shopCorner') { n = 5; mode = 'look'; }
      else if (kind === 'livestock') { n = 4; mode = 'animal'; }
      for (let i = 0; i < n; i++) for (let r = 0; r < 4; r++) list.push({ kind, i, mode, r });
    }
    if (typeof apCheck === 'function') apCheck = () => undefined;   // strutture del parco divertimenti: senza l'editor (amuse.js)
    let x = 14, y = 14, rowH = 0; const made = [], miss = [];
    for (const it of list) {
      game.rotation = it.r;
      const D = dimsOf(it.kind, it.r);
      if (x + D.w > 480) { x = 14; y += rowH + 3; rowH = 0; }
      if (it.mode === 'look' && game.lookNext) game.lookNext[it.kind] = it.i;
      if (it.mode === 'variant' && game.parkNext) game.parkNext[it.kind] = it.i;
      let r; try { r = useTool(it.kind, x, y); } catch (e) { r = { ok: false, msg: 'ECCEZIONE ' + e.message }; }
      const b = r && r.ok ? game.map[y][x].building : null;
      if (!b) miss.push(it.kind + ' r' + it.r + ': ' + (r && r.msg));
      else {
        if (it.mode === 'look') b.look = it.i; if (it.mode === 'variant') b.variant = it.i; if (it.mode === 'animal') b.animal = ANIMALS[it.i];
        if (it.kind === 'livestock') b.level = 3; if (it.kind === 'landfill') b.fill = 0.5 * WASTE.landfillCap; if (it.kind === 'pitch') b.players = 8;
        b.workers = jobsOf(b) || 0; if (it.kind === 'sewage') b.flow = 100;
        if (typeof RS_KINDS !== 'undefined' && RS_KINDS[it.kind]) b.powered = 1;
        if (typeof NET_KINDS !== 'undefined' && NET_KINDS[it.kind]) b.powered = 1;   // antenna, torre e server farm accese (luci, ventole)   // centri di ricerca al lavoro (fasci, ventole, taglia della torre)
        if (it.kind === 'stadium' || it.kind === 'stadiumPro') { b.match = 1e9; b.fans = it.kind === 'stadium' ? 2000 : 6000; b.score = [2, 1]; } if (it.kind === 'prison') b.inmates = new Array(6).fill(1e9); if (it.kind === 'pool') b.swimmers = 10; if (BUILDINGS[it.kind].apark) b.apRun = true;   // con la partita, i detenuti, i nuotatori
        made.push({ id: b.id, name: it.kind + (it.mode ? '/' + it.i : '') + ' r' + it.r });
      }
      x += D.w + 3; rowH = Math.max(rowH, D.h);
    }
    game.rotation = 0;
    // conta le operazioni del canvas
    const P = CanvasRenderingContext2D.prototype; let OPS = 0;
    for (const m of ['fill', 'stroke', 'drawImage', 'fillRect', 'strokeRect', 'fillText']) { const o = P[m]; P[m] = function () { OPS++; return o.apply(this, arguments); }; }
    const A = document.createElement('canvas'), Bc = document.createElement('canvas');
    const gA = A.getContext('2d', { willReadFrequently: true }), gB = Bc.getContext('2d', { willReadFrequently: true });
    const TIMES = [20.37, 33.11, 47.77, 61.3, 75.02, 88.9];
    const out = [], shots = [];
    for (const s of zs) {
      DETAIL = true; FINE = s >= 2;
      for (const m of made) {
        const b = game.buildings.get(m.id), D = dimsOf(b), bx = b.ax + D.w - 1, by = b.ay + D.h - 1, base = game.map[b.ay][b.ax].elev;
        const box = bcacheBox(b, base), W = (box.x1 - box.x0) * s, H = (box.y1 - box.y0) * s;
        if (W * H > 6e6) { out.push({ name: m.name, s, skip: 'grande' }); continue; }
        A.width = Bc.width = W; A.height = Bc.height = H;
        const anim = bcacheAnimated(b, bx, by, base);
        // rilievo fino in fondo
        let p = null, guard = 0;
        const sig = bcacheSig(b) + '|' + base;
        while (guard++ < 40) { CACHE_FRAME++; cacheNewMs = 0; p = layerPlan(b, bx, by, base, sig, anim); const q = LAYER.plans.get(b.id * 2 + (FINE ? 1 : 0)); if (p || (q && q.ready)) break; }
        let q = LAYER.plans.get(b.id * 2 + (FINE ? 1 : 0));
        let fastDiff = '';
        if (fastMode && q && !q.bad && anim) {   // lo stesso con il rilievo veloce (come per il terzo edificio uguale in una città): deve dare le stesse zone
          const z0 = JSON.stringify(q.rects.map(r => [r.slice(), r.segs]));
          const kn = LAYER.known.get(q.kk); if (kn) kn.n = 2;
          LAYER.plans.delete(q.key); p = null; guard = 0;
          while (guard++ < 40) { CACHE_FRAME++; cacheNewMs = 0; p = layerPlan(b, bx, by, base, sig, anim); const q2 = LAYER.plans.get(b.id * 2 + (FINE ? 1 : 0)); if (p || (q2 && q2.ready)) break; }
          q = LAYER.plans.get(b.id * 2 + (FINE ? 1 : 0));
          if (!q.fast) fastDiff = 'non veloce'; else if (JSON.stringify(q.rects.map(r => [r.slice(), r.segs])) !== z0) fastDiff = 'zone diverse';
        }
        const rec = { name: m.name, s, anim, bad: q && q.bad, rects: q ? q.rects.length : 0, area: q ? Math.round(q.rects.reduce((a, r) => a + (r[2] - r[0]) * (r[3] - r[1]), 0) * 100 / ((box.x1 - box.x0) * (box.y1 - box.y0))) : 0, segs: q ? q.seq.length : 0, diff: 0, worst: 0, fastDiff };
        if (!anim) { out.push(rec); continue; }   // non animato: è la copia semplice di sempre (cache-check.js)
        let opsLive = 0, opsLay = 0, tLive = 0, tLay = 0;
        for (const t of TIMES) {
          animT = t;
          gA.setTransform(1, 0, 0, 1, 0, 0); gA.clearRect(0, 0, W, H); gA.setTransform(s, 0, 0, s, -box.x0 * s, -box.y0 * s);
          OPS = 0; let t0 = performance.now(); drawBuildingOn0(gA, bx, by, b); tLive += performance.now() - t0; opsLive += OPS;
          gB.setTransform(1, 0, 0, 1, 0, 0); gB.clearRect(0, 0, W, H); gB.setTransform(s, 0, 0, s, -box.x0 * s, -box.y0 * s);
          CACHE_FRAME++; cacheNewMs = -1e6;
          drawBuildingOn1(gB, bx, by, b, false);   // la prima volta fa la tela
          gB.setTransform(1, 0, 0, 1, 0, 0); gB.clearRect(0, 0, W, H); gB.setTransform(s, 0, 0, s, -box.x0 * s, -box.y0 * s);
          OPS = 0; t0 = performance.now(); drawBuildingOn1(gB, bx, by, b, false); tLay += performance.now() - t0; opsLay += OPS;
          const a = gA.getImageData(0, 0, W, H).data, c2 = gB.getImageData(0, 0, W, H).data;
          let n = 0, worst = 0;
          for (let i = 0; i < a.length; i += 4) { const ka = a[i + 3] / 255, kb = c2[i + 3] / 255; const d = Math.max(Math.abs(a[i] * ka - c2[i] * kb), Math.abs(a[i + 1] * ka - c2[i + 1] * kb), Math.abs(a[i + 2] * ka - c2[i + 2] * kb), Math.abs(a[i + 3] - c2[i + 3])); if (d > 24) n++; if (d > worst) worst = Math.round(d); }   // colori pesati con l'opacità (nei pixel quasi trasparenti il colore non conta)
          if (n > rec.diff) { rec.diff = n; rec.worst = worst; if (wantShot && shots.length < 12 && n > 12) shots.push({ name: m.name + ' z' + s, a: A.toDataURL(), b: Bc.toDataURL() }); }
        }
        rec.ops = Math.round(opsLive / TIMES.length) + ' -> ' + Math.round(opsLay / TIMES.length); rec.ms = (tLive / TIMES.length).toFixed(2) + ' -> ' + (tLay / TIMES.length).toFixed(2);
        rec.opsLive = opsLive / TIMES.length; rec.opsLay = opsLay / TIMES.length;
        out.push(rec);
      }
    }
    return { out, miss, shots, stat: LAYER.stat };
  }, [only, zs, !!shotDir, !!process.env.FAST]);
  if (res.miss.length) console.log('non piazzati: ' + res.miss.join('; '));
  let bad = 0, wrong = 0, tl = 0, ty = 0;
  const byKind = new Map();
  for (const r of res.out) {
    if (!r.anim) continue;
    const k = r.name.replace(/ r\d$/, '') + ' z' + r.s;
    const o = byKind.get(k) || { rows: [] }; o.rows.push(r); byKind.set(k, o);
    tl += r.opsLive || 0; ty += r.opsLay || 0;
  }
  for (const [k, o] of byKind) {
    const rs = o.rows, b = rs.find(r => r.bad), d = Math.max(...rs.map(r => r.diff));
    if (b) bad++; if (d > 12) wrong++;
    console.log((b ? 'NO   ' : d > 12 ? 'DIVERSO ' : 'ok   ') + k.padEnd(26) + ' zone ' + rs.map(r => r.rects + '/' + r.area + '%').join(' ') + ' | op ' + rs.map(r => r.ops).join(', ') + (b ? ' | NON A STRATI: ' + b.bad : '') + (rs.some(r => r.fastDiff) ? ' | RILIEVO VELOCE: ' + rs.map(r => r.fastDiff || '=').join(' ') : '') + (d > 12 ? ' | PIXEL DIVERSI ' + rs.map(r => r.diff).join(' ') + ' (max ' + Math.max(...rs.map(r => r.worst)) + ')' : ''));
  }
  console.log(`\nedifici animati: ${byKind.size} (tipo x aspetto x zoom), non a strati ${bad}, diversi ${wrong}; operazioni dal vivo ${Math.round(tl)} -> a strati ${Math.round(ty)}`, JSON.stringify(res.stat));
  if (shotDir) for (const s of res.shots) { const n = s.name.replace(/[^\w]+/g, '_'); fs.writeFileSync(path.join(shotDir, n + '-vivo.png'), Buffer.from(s.a.split(',')[1], 'base64')); fs.writeFileSync(path.join(shotDir, n + '-strati.png'), Buffer.from(s.b.split(',')[1], 'base64')); }
  if (errs.length) console.log('ERRORI', [...new Set(errs)].slice(0, 6).join('\n'));
  await browser.close();
})();
