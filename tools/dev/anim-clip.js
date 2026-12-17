// Video delle animazioni nei dettagli (anim.js): porte delle case e parcheggio del supermercato.
// Disegna i fotogrammi uno per uno (simulazione a passi fissi) in una cartella; poi con ffmpeg si fa il video:
//   NODE_PATH=/opt/npm-tools/node_modules SCENE=porte node tools/dev/anim-clip.js /tmp/clip
//   ffmpeg -y -framerate 30 -i /tmp/clip/f%04d.jpg -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" video.mp4
// SCENE = porte (OPT=2 case staccate) | ville | condominio | torre | parcheggio; ROT = rotazione delle case / del supermercato (0-3);
// Z = indice dello zoom (5 = il più vicino); FRAMES, FPS, W, H; SIDE = lato della strada (porte); CAP = scritta in basso; LAYEROFF=1 senza strati
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/clip';
const E = process.env, SCENE = E.SCENE || 'porte', ROT = +(E.ROT || 0), FPS = +(E.FPS || 30), FRAMES = +(E.FRAMES || 240), W = +(E.W || 960), H = +(E.H || 600), Z = +(E.Z || 5);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^f\d+\.(png|jpg)$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  if (E.LOT) await page.addInitScript(k => { window.__lotKind = k; }, E.LOT);
  if (E.LAYEROFF) await page.addInitScript(() => { window.LAYER_OFF = true; });   // LAYEROFF=1: senza gli edifici a strati (confronto)
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); else if (m.text().startsWith('PROBE')) console.log(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const info = await page.evaluate(([SCENE, ROT, Z, SIDE, opt, cap, zoom, dbg]) => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.money = 1e9; game.speed = 0;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas):not(#clipcap){display:none!important} #clipcap{position:fixed;left:24px;bottom:22px;z-index:99;background:rgba(20,26,34,.82);color:#fff;font:600 24px/1.25 system-ui,"DejaVu Sans",sans-serif;padding:10px 18px;border-radius:12px;border:2px solid rgba(255,255,255,.25)}'; document.head.appendChild(st);
    if (cap) { const d = document.createElement('div'); d.id = 'clipcap'; d.textContent = cap; document.body.appendChild(d); }
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    spawnResident = () => {}; tripsTick = () => {}; spawnPed = () => {};   // niente traffico a caso: solo quello della scena
    let seed = 7; Math.random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const x0 = 50, y0 = 50;
    for (let y = y0 - 22; y < y0 + 22; y++) for (let x = x0 - 22; x < x0 + 22; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.type = (x * 7 + y * 13) % 23 === 0 && Math.abs(y - y0) > 4 ? T.FOREST : T.GRASS; t.elev = 3; t.bridge = null; t.main = false;
    }
    for (const b of [...game.buildings.values()]) if (Math.abs(b.ax - x0) < 26 && Math.abs(b.ay - y0) < 26) game.buildings.delete(b.id);
    vehicles.length = 0; peds.length = 0; game.terrVer = (game.terrVer || 0) + 1;
    const line = (kind, ax, ay, bx, by) => { game.tool = kind; const p = planRoadLine(kind, { x: ax, y: ay }, { x: bx, y: by }); if (p) buildRoadLine(p); game.tool = 'hand'; };
    const put = (kind, look, x, y, rot) => { game.rotation = rot ?? ROT; game.lookNext = game.lookNext || {}; game.lookNext[kind] = look; const r = useTool(kind, x, y); const b = game.map[y][x].building; if (b && isHome(b)) b.residents = 3; return b; };
    const S = window.__S = { acts: [], cam: [x0, y0], z: Z, follow: null };
    // un passante esce da `from` e va a `to` (tutti e due case: la porta si apre all'uscita e all'arrivo)
    S.walk = (from, to, look) => {
      const o = { b: from, doors: pedDoors(from) };
      for (let k = 0; k < 40; k++) {
        const w = planWalk(o, b => (b === to ? 1 : 0), 1);
        if (!w) continue;
        const p = newPed(pedPoints(w)); Object.assign(p, look || {}); peds.push(p); return p;
      }
      return null;
    };
    if (SCENE === 'porte') {
      // una via con una fila di case sul lato dietro (porta verso la strada con ROT 0; GAP 2 = staccate, per le porte di lato e dietro)
      const GAP = +opt || 1;
      line('road', x0 - 9, y0, x0 + 9, y0);
      line('road', x0 - 9, y0 - 5, x0 + 9, y0 - 5); line('road', x0 - 9, y0 - 5, x0 - 9, y0); line('road', x0 + 9, y0 - 5, x0 + 9, y0);
      const row = [['house', 0], ['houseTown', 0], ['houseTown', 1], ['houseTown', 2], ['houseTown', 3]];
      const A = S.up = row.map(([k, l], i) => put(k, l, x0 + (i - 2) * GAP, y0 - 1, ROT));
      if (GAP > 1) for (let i = 0; i < 4; i++) put('garden', i, x0 + (i - 2) * GAP + 1, y0 - 2, 0);
      S.cam = GAP > 1 ? [x0 - 0.3, y0 - 1.0] : [x0 - 0.2, y0 - 1.2]; if (GAP > 1) S.z = Math.min(Z, 4);
      S.acts = [
        [0.4, () => S.walk(A[1], A[3], { shirt: '#d94141', hairStyle: 0, dress: null, jacket: null, dog: null })],
        [1.5, () => S.walk(A[2], A[0], { shirt: '#3f6fd9', hairStyle: 1, dress: '#3f8fd9', dog: null })],
        [2.6, () => S.walk(A[0], A[4], { shirt: '#e8c23a', hairStyle: 5, dog: '#c8955a', dress: null })],
        [3.8, () => S.walk(A[3], A[1], { shirt: '#3fa34d', hairStyle: 2, dress: null, dog: null, bag: true })],
        [5.0, () => S.walk(A[4], A[2], { shirt: '#8e5bd1', jacket: '#3a4a6a', dress: null, dog: null })],
      ];
    } else if (SCENE === 'ville') {
      line('road', x0 - 9, y0, x0 + 9, y0); line('road', x0 - 9, y0 - 6, x0 + 9, y0 - 6); line('road', x0 - 9, y0 - 6, x0 - 9, y0); line('road', x0 + 9, y0 - 6, x0 + 9, y0);
      S.v = [0, 1, 2, 3].map(l => put('houseMid', l, x0 - 4 + l * 2, y0 - 2, ROT));
      S.focus = S.v[opt === '' ? 1 : +opt];   // la casa seguita con DBG=3 (OPT = aspetto, di base la villa bianca)
      S.cam = [x0 - 1.1, y0 - 1.7];
      S.acts = [
        [0.4, () => S.walk(S.v[0], S.v[2], { shirt: '#d94141', dress: null, dog: null })],
        [1.5, () => S.walk(S.v[1], S.v[3], { shirt: '#3f6fd9', dress: '#d94f6b', dog: null })],
        [2.8, () => S.walk(S.v[3], S.v[0], { shirt: '#e8c23a', dress: null, dog: '#2b2b30' })],
        [4.0, () => S.walk(S.v[2], S.v[1], { shirt: '#3fa34d', dress: null, dog: null, bag: true })],
      ];
    } else if (SCENE === 'condominio') {
      line('road', x0 - 9, y0, x0 + 9, y0); line('road', x0 - 9, y0 - 7, x0 + 9, y0 - 7); line('road', x0 - 9, y0 - 7, x0 - 9, y0); line('road', x0 + 9, y0 - 7, x0 + 9, y0);
      S.c = [put('condoPop', 1, x0 - 5, y0 - 3, ROT), put('condoPop', 0, x0 - 1, y0 - 3, ROT), put('condoLux', 1, x0 + 3, y0 - 3, ROT)];
      S.cam = [x0 + 0.5, y0 - 1]; S.z = Math.min(Z, 4);
      S.acts = [
        [0.4, () => S.walk(S.c[0], S.c[1], { shirt: '#d94141', dress: null, dog: null })],
        [1.2, () => S.walk(S.c[1], S.c[2], { shirt: '#3f6fd9', dress: null, dog: null })],
        [2.0, () => S.walk(S.c[2], S.c[0], { shirt: '#e8c23a', dress: '#7a4fb0', dog: null })],
        [3.0, () => S.walk(S.c[0], S.c[2], { shirt: '#3fa34d', dress: null, dog: '#f2ead8' })],
      ];
    }
    if (SCENE === 'torre') {   // grattacielo di lusso: porte di vetro scorrevoli
      line('road', x0 - 9, y0, x0 + 9, y0);
      const tw = put('condoLux', 0, x0 - 1, y0 - 3, ROT), h1 = put('houseTown', 1, x0 + 3, y0 - 1, 0), h2 = put('houseTown', 3, x0 - 3, y0 - 1, 0);
      S.focus = tw;
      S.cam = [x0 + 0.1, y0 - 0.6];
      S.acts = [
        [0.4, () => S.walk(tw, h1, { shirt: '#d94141', dress: null, dog: null })],
        [1.4, () => S.walk(h2, tw, { shirt: '#3f6fd9', dress: null, dog: null, jacket: '#2f2f36' })],
        [3.0, () => S.walk(tw, h2, { shirt: '#e8c23a', dress: '#d94f6b', dog: null })],
        [4.2, () => S.walk(h1, tw, { shirt: '#3fa34d', dress: null, dog: '#c8955a' })],
      ];
    }
    if (SCENE === 'strada' || SCENE === 'vialetto' || SCENE === 'posteggio') {
      // auto di casa (parking.js): strada = parcheggio lungo il marciapiede; vialetto = ville con il posto auto;
      // posteggio = case con un Parcheggio vicino. Un supermercato lontano come meta dei viaggi.
      line('road', x0 - 13, y0, x0 + 13, y0);
      const mk = put('supermarket', 0, x0 + 9, y0 - 2, 0); mk.workers = 4;
      const far = put('houseTown', 3, x0 - 11, y0 - 1, 0);
      let H;
      if (SCENE === 'vialetto') { H = [put('houseMid', 0, x0 - 3, y0 - 2, 0), put('houseMid', 1, x0 - 1, y0 - 2, 0), put('houseMid', 0, x0 + 1, y0 - 2, 0)]; S.cam = [x0 - 0.2, y0 - 1.0]; }
      else if (SCENE === 'posteggio') {
        const LK = window.__lotKind || 'parking', D = dimsOf(LK, 0);
        H = [0, 1, 2].map(i => put('houseTown', i, x0 - 3 + i, y0 - 1, 0));
        if (LK !== 'parking') H.push(put('houseTown', 3, x0 + D.w, y0 - 1, 0), put('houseTown', 0, x0 + D.w + 1, y0 - 1, 0));
        S.lot = put(LK, 0, x0, y0 - D.h, 0);
        S.cam = LK === 'parking' ? [x0 - 1.6, y0 - 1.2] : LK === 'parkingMid' ? [x0 + 1.2, y0 - 0.5] : [x0 + 1.0, y0 - 0.9];
      }
      else { H = [0, 1, 2, 3, 0].map((l, i) => put('houseTown', l, x0 - 3 + i, y0 - 1, 0)); S.cam = [x0 - 1.4, y0 - 0.5]; }
      for (const h of H) h.residents = 4;
      far.residents = 4;
      TRIPS.backMin = 7; TRIPS.backMax = 8;
      const back = (from, h, n, col, model) => () => { const ok = spawnCommute(from, h, h, true, n); if (ok) { const v = vehicles[vehicles.length - 1]; v.color = col; v.model = model; } return ok || null; };
      const trip = (h, n) => () => homeCarTrip(h, mk, n) || null;
      S.acts = [[0.2, back(mk, H[1], 2, '#d94141', 0)], [1.6, back(far, H[2], 1, '#3f6fd9', 1)], [3.4, back(mk, H[0], 2, '#e8c23a', 2)],
        [9.5, trip(H[1], 2)], [13, trip(H[2], 1)]].slice(0, +opt || 9);
      if (H.length > 3) S.acts.push([5.2, back(mk, H[3], 1, '#3fa34d', 3)], [6.8, back(far, H[4], 2, '#e8e8e8', 0)], [15.5, trip(H[3], 1)], [17, trip(H[0], 2)]);
      S.note = () => pk().list.map(c => c.type + ':' + c.state + (c.call ? '(' + c.call.sent + '/' + c.call.here + ')' : '')).join(' ') + ' v' + vehicles.length + ' p' + peds.length;
      S.tick = () => { const T = tripsState(); for (let i = T.back.length - 1; i >= 0; i--) { const r = T.back[i]; if (r.t > game.simT) continue; T.back.splice(i, 1); const fb = game.buildings.get(r.from), tb = game.buildings.get(r.to), hb = game.buildings.get(r.home); if (r.car != null && fb && lotCarLeave(fb, r)) continue; if (fb && tb && hb) spawnCommute(fb, tb, hb, true, r.people || 1); } };
    }
    if (SCENE === 'parcheggio') {
      // supermercato con la strada davanti; case lontane ai due capi: le auto arrivano dai due sensi, parcheggiano,
      // la gente fa la spesa e riparte. OPT = quante auto
      const f = rotVec(0, 1, ROT), s = rotVec(1, 0, ROT);                 // davanti e di lato (mappa)
      const bx = x0, by = y0;                                             // supermercato in (x0, y0)..(x0+1, y0+1)
      const mk = put('supermarket', 0, bx, by, ROT); mk.workers = 4;
      const ent = entrancesOf(mk), R0 = [ent[0].rx, ent[0].ry], R1 = [ent[1].rx, ent[1].ry], d = [Math.sign(R1[0] - R0[0]), Math.sign(R1[1] - R0[1])];
      line('road', R0[0] - d[0] * 10, R0[1] - d[1] * 10, R1[0] + d[0] * 10, R1[1] + d[1] * 10);
      const hA = put('houseTown', 0, R0[0] - d[0] * 7 - f[0], R0[1] - d[1] * 7 - f[1], ROT), hB = put('houseTown', 2, R1[0] + d[0] * 7 - f[0], R1[1] + d[1] * 7 - f[1], ROT);
      TRIPS.backMin = 9; TRIPS.backMax = 10;
      S.cam = lotFront(mk) ? [bx + 1 + f[0] * 0.2 - Math.abs(f[1]) * 0.24, by + 1 + f[1] * 0.2 - Math.abs(f[0]) * 0.24] : [bx + 1 + f[0] * 0.35, by + 1 + f[1] * 0.35];   // parcheggio davanti: al centro il piazzale
      const go = (h, n, col, model) => () => { const before = vehicles.length; const ok = spawnCommute(h, mk, h, false, n); if (ok) { const v = vehicles[vehicles.length - 1]; v.color = col; v.model = model; } return ok || null; };
      const N = +opt || 3;
      S.acts = [[0.2, go(hA, 2, '#d94141', 0)], [2.2, go(hB, 1, '#3f6fd9', 1)], [4.6, go(hA, 3, '#e8c23a', 2)], [7.5, go(hB, 2, '#f2f2f2', 3)]].slice(0, N);
      window.tripsTick0 = null;
      S.note = () => (mk._lot ? mk._lot.cars.map(c => c.state).join(',') + ' p' + mk._lot.peds.length : '') + ' back' + (game.trips ? game.trips.back.length : 0);
      // i ritorni: tripsTick è spento in questa scena, qui si guarda solo la lista dei ritorni
      S.tick = () => { const T = tripsState(); for (let i = T.back.length - 1; i >= 0; i--) { const r = T.back[i]; if (r.t > game.simT) continue; T.back.splice(i, 1); const fb = game.buildings.get(r.from); if (r.car != null && fb) lotCarLeave(fb, r); } };
    }
    if (SCENE === 'spesa') {
      // supermercato: gente che arriva a piedi dalle case vicine e furgoni che portano la merce
      const f = rotVec(0, 1, ROT), bx = x0, by = y0;
      const mk = put('supermarket', 0, bx, by, ROT); mk.workers = 4;
      const ent = entrancesOf(mk), R0 = [ent[0].rx, ent[0].ry], R1 = [ent[1].rx, ent[1].ry], d = [Math.sign(R1[0] - R0[0]), Math.sign(R1[1] - R0[1])];
      line('road', R0[0] - d[0] * 12, R0[1] - d[1] * 12, R1[0] + d[0] * 12, R1[1] + d[1] * 12);
      const hs = [-4, -2, 3, 5].map((k, i) => put('houseTown', i % 4, (k < 0 ? R0 : R1)[0] + d[0] * k - f[0], (k < 0 ? R0 : R1)[1] + d[1] * k - f[1], ROT));
      const wh = put('warehouse', 0, R1[0] + d[0] * 9 - f[0] * 2, R1[1] + d[1] * 9 - f[1] * 2, ROT); wh.workers = 2; initEconomy(wh);
      S.cam = lotW(mk, 1.2, 1.7);
      const walk = h => () => S.walk(h, mk);
      const van = () => () => { addTo(wh.store, 'bread', 20); const ok = sendGoods(wh, mk, 'bread', 10); return ok || null; };
      S.acts = [[0.2, walk(hs[0])], [1.0, van()], [1.8, walk(hs[2])], [3.5, walk(hs[1])], [5.5, walk(hs[3])], [8, () => S.walk(mk, hs[0])], [11, () => S.walk(mk, hs[3])]];
      S.note = () => vehicles.map(v => v.kind + (v.load ? 'L' : '')).join(',') + ' p' + peds.length + (mk._lot ? ' lot' + mk._lot.peds.length : '');
    }
    if (zoom) { ZOOMS.push(zoom); S.z = ZOOMS.length - 1; }   // ZOOM = zoom a piacere (es. 10: più vicino del gioco, per vedere i dettagli)
    if (dbg === 2) S.note = () => { const m = vehiclesByTile(); const out = []; for (const [k, l] of m) for (const v of l) if (v.kind === 'ped') out.push([k % game.size, Math.floor(k / game.size) % game.size, v.pos.mx.toFixed(3), v.pos.my.toFixed(3), v._strip ? 'S' + v._strip : '']); return JSON.stringify(out) + ' lot:' + [...LOT_PEDS.values()].map(l => l.length).join(','); };
    if (dbg === 3) S.note = () => { const z = zoomLevel(); const sc = (mx, my, h) => [Math.round(cam.x + (mx - my) * TW / 2 * z), Math.round(cam.y + ((mx + my) * TH / 2 - h * STEP) * z)]; const F = S.focus; return JSON.stringify({ f: F ? sc(F.ax + dimsOf(F).w / 2, F.ay + dimsOf(F).h / 2, F.elev || 3) : null, p: peds.filter(p => p.pos).map(p => sc(p.pos.mx, p.pos.my, p.pos.h)) }); };   // DBG=3: dove sono i passanti sullo schermo
    if (dbg && !S.note) S.note = () => peds.map(p => p.pos ? [p.pos.mx.toFixed(3), p.pos.my.toFixed(3), p.pos.h.toFixed(2), p.seg, p.waitDoor ? 'w' : ''].join(',') : '-').join(' | ');
    cam.zi = S.z;
    return { acts: S.acts.length };
  }, [SCENE, ROT, Z, +(E.SIDE || 0), E.OPT || '', E.CAP || '', +(E.ZOOM || 0), +(E.DBG || 0)]);
  let n = 0, lastMove = 0;
  for (let f = 0; f < FRAMES; f++) {
    const r = await page.evaluate(([f, FPS, PROBE, OVERPED]) => {
      const S = window.__S, t = f / FPS;
      for (const a of S.acts) if (!a.done && a[0] <= t) { a.done = true; a.res = a[1](); }
      if (f > 0) { simUpdate(1 / FPS); if (S.tick) S.tick(); }
      animT = t;
      const z = zoomLevel(); let [cx, cy] = S.cam;
      if (S.follow && S.follow()) [cx, cy] = S.follow();
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * z; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * z;
      const probe = f === +PROBE;   // PROBE=n: nel fotogramma n l'ordine dei pezzi dopo ogni passante del lotto
      let keep = null; if (probe) { window.__probe = []; keep = sortParts; sortParts = items => { const out = keep(items); const k = out.findIndex(it => it.p && it.p.h === 8 && it.p.draw && String(it.p.draw).includes('drawPed')); if (k >= 0) window.__probe.push(out.slice(k).map(it => [it.i, it.b.map(v => +v.toFixed(2)).join(' '), 'z' + (it.p.z || 0), 'h' + it.p.h, it.p.draw ? 'draw' : '', it.p.group ? 'grp' : ''].join(' '))); return out; }; }
      // OVERPED=n: nel fotogramma n i passanti ridisegnati sopra tutto (trasparenti), per vedere cosa li copre
      if (!window.__dfw) { window.__dfw = 1; const d0 = drawFrame; drawFrame = function () { d0.apply(this, arguments); if (!window.__overped) return; const z = zoomLevel(); ctx.save(); ctx.setTransform(z, 0, 0, z, Math.round(cam.x), Math.round(cam.y)); ctx.globalAlpha = 0.6; for (const p of peds) if (p.pos) drawPed(ctx, p); ctx.restore(); }; }
      window.__overped = f === +OVERPED;
      game.hover = null; game.tool = 'hand'; game.selected = null; requestDraw(); drawFrame();
      if (probe) { sortParts = keep; console.log('PROBE ' + JSON.stringify(window.__probe, null, 1)); }

      return { peds: peds.length, veh: vehicles.length, bad: S.acts.filter(a => a.done && a.res === null).length, note: S.note ? S.note() : '' };
    }, [f, FPS, E.PROBE || -1, E.OVERPED || -1]);
    if (r.peds || r.veh || /in|stop|parked|return|ready|out/.test(r.note)) lastMove = f;
    if (E.DBG && f % (+E.DBGN || 15) === 0) console.log(f, JSON.stringify(r));
    await page.screenshot({ path: path.join(OUT, 'f' + String(n++).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 });
  }
  console.log(SCENE, ROT, JSON.stringify(info), 'fotogrammi', n, 'ultimo movimento', lastMove, errs.length ? 'ERRORI ' + errs.slice(0, 5).join(' | ') : 'nessun errore');
  await browser.close();
})();
