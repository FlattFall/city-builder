// Prova del traffico (traffic.js): città costruita con useTool, poi simulazione veloce.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/traffic-test.js [cartella foto]
const path = require('path');
const { chromium } = require('playwright');
const SHOTS = process.argv[2] || '/tmp/traffic-shots';
require('fs').mkdirSync(SHOTS, { recursive: true });
function check(cond, msg) { console.log((cond ? 'OK   ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; }

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.click('#m-new'); await page.click('#m-size-128');
  await page.waitForFunction(() => game.started);
  const info = await page.evaluate(() => {
    ACCIDENT.maxChance = 0; WATER.required = false; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    unlockAll(); game.money = 1e7;
    // tile della strada principale con un'area piatta e libera a lato
    let spot = null, N = game.size;
    for (let seed = 1; seed <= 40 && !spot; seed++) {
    newGame(seed, 128); unlockAll(); game.money = 1e7; N = game.size;
    for (const k of game.pathKeys) {
      const x = k % N, y = (k - x) / N, t = game.map[y][x];
      if (!t.main) continue;
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        let ok = true;
        for (let j = 1; j <= 11 && ok; j++) for (let i = -6; i <= 6 && ok; i++) {
          const xx = x + dx * j + (dy ? i : 0), yy = y + dy * j + (dx ? i : 0);
          if (!inMap(xx, yy)) { ok = false; break; }
          const q = game.map[yy][xx];
          if (q.path || q.building || q.type === T.WATER || Math.abs(q.elev - t.elev) > 1 || !isBuildable(q)) ok = false;
        }
        if (ok) { spot = { x, y, dx, dy }; break; }
      }
      if (spot) break;
    }
    }
    if (!spot) return null;
    const { x, y, dx, dy } = spot, at = (j, i) => [x + dx * j + (dy ? i : 0), y + dy * j + (dx ? i : 0)];
    // strada che parte dalla principale, poi due traverse
    for (let j = 1; j <= 11; j++) useTool('road', ...at(j, 0));
    for (const j of [4, 9]) for (let i = -6; i <= 6; i++) if (i) useTool('road', ...at(j, i));
    // case lungo le strade
    let houses = 0;
    for (const j of [3, 5, 8, 10]) for (let i = -5; i <= 5; i++) if (Math.abs(i) > 1 && useTool('house', ...at(j, i)).ok) houses++;
    for (let j = 1; j <= 3; j++) for (const i of [-1, 1]) if (useTool('house', ...at(j, i)).ok) houses++;
    // un supermercato e un'azienda per avere lavoro e negozi
    game.rotation = 0;
    for (const [j, i] of [[10, 3], [10, -4], [5, 4], [3, -4]]) { const [bx, by] = at(j, i); for (const k of ['supermarket', 'factory', 'school', 'park']) { /* uno per tipo */ } }
    const big = [];
    for (const kind of ['supermarket', 'factory', 'school']) {
      let done = false;
      for (let j = 1; j <= 11 && !done; j++) for (let i = -6; i <= 6 && !done; i++) for (let r = 0; r < 4 && !done; r++) {
        game.rotation = r; const [bx, by] = at(j, i);
        if (useTool(kind, bx, by).ok) { done = true; big.push(kind); }
      }
    }
    game.rotation = 0;
    centerCamera();
    const [cx, cy] = at(6, 0); cam.x = view.w / 2 - (cx - cy) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - (cx + cy) * TH / 2 * zoomLevel();
    requestDraw();
    return { spot, houses, big: [...game.buildings.values()].filter(b => b.kind !== 'house').map(b => b.kind).join(',') };
  });
  check(info && info.houses > 20, 'città di prova costruita: ' + JSON.stringify(info));
  // incroci: la strada che entra nella principale ha lo stop; le traverse sono precedenza a destra
  const j = await page.evaluate(() => { const jd = junctionData(); return jd.list.map(J => J.type + ':' + J.tiles.size + ':' + J.arms.map(a => a.cls).join('')); });
  check(j.some(s => s.startsWith('stop')) && j.some(s => s.startsWith('yield')), 'incroci: ' + j.join(' '));
  // avanti veloce: 6 minuti di gioco
  const sim = await page.evaluate(() => {
    let maxCars = 0, commute = 0, held = 0;
    for (let i = 0; i < 3600; i++) {
      simUpdate(0.1);
      maxCars = Math.max(maxCars, vehicles.length);
      commute = Math.max(commute, vehicles.filter(v => v.commute).length);
      held += vehicles.filter(v => (v.jWait || 0) > 0).length;
    }
    const m = game.trips.last || game.trips.cur;
    const lv = [...game.buildings.values()].filter(b => b.kind === 'house').map(b => b.hlevel || 1);
    return { pop: game.population, maxCars, commute, held, modes: m, red: game.traffic.red, levels: lv.join(''), cars: vehicles.length };
  });
  check(sim.pop > 50, 'abitanti arrivati: ' + sim.pop);
  check(sim.commute > 0 && sim.modes.car > 0, 'viaggi quotidiani in auto: ' + JSON.stringify(sim));
  check(sim.held > 0, 'qualcuno si è fermato a uno stop/precedenza: ' + sim.held);
  await page.screenshot({ path: SHOTS + '/city.png' });
  await page.evaluate(() => { toggleTrafficView(); drawFrame(); });
  await page.screenshot({ path: SHOTS + '/traffic-view.png' });
  await page.evaluate(() => { toggleTrafficView(); });
  // ---- viale: due viali che si incrociano (semaforo), case intorno ----
  const av = await page.evaluate(() => {
    let spot = null, N;
    for (let seed = 1; seed <= 60 && !spot; seed++) {
      newGame(seed, 256); unlockAll(); game.money = 1e7; N = game.size;
      for (const b of [...game.buildings.values()]) if (b.kind === 'pylon') { game.map[b.ay][b.ax].building = null; game.buildings.delete(b.id); }   // la linea elettrica già pronta qui non serve
      for (const k of game.pathKeys) {
        const x = k % N, y = (k - x) / N, t = game.map[y][x];
        if (!t.main) continue;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          let ok = true;
          for (let j = 1; j <= 13 && ok; j++) for (let i = -7; i <= 7 && ok; i++) {
            const xx = x + dx * j + (dy ? i : 0), yy = y + dy * j + (dx ? i : 0);
            if (!inMap(xx, yy)) { ok = false; break; }
            const q = game.map[yy][xx];
            if (q.path || q.building || q.bridge) ok = false;
          }
          if (ok) { spot = { x, y, dx, dy }; break; }
        }
        if (spot) break;
      }
    }
    if (!spot) return null;
    { const { x, y, dx, dy } = spot, e = Math.max(1, game.map[y][x].elev); for (let j = 1; j <= 13; j++) for (let i = -7; i <= 7; i++) { const q = game.map[y + dy * j + (dy ? 0 : i)][x + dx * j + (dx ? 0 : i)]; q.type = T.GRASS; q.elev = e; } }
    const { x, y, dx, dy } = spot, at = (j, i) => [x + dx * j + (dy ? i : 0), y + dy * j + (dx ? i : 0)];
    const dJ = DIRS.findIndex(D => D.dx === dx && D.dy === dy), dI = DIRS.findIndex(D => D.dx === (dy ? 1 : 0) && D.dy === (dx ? 1 : 0));
    const lay = (tiles, d) => { for (const [a, b] of tiles) { game.pathDir = d; useTool('avenue', a, b); placePartner({ x: a, y: b }); } };
    lay([...Array(12)].map((_, k) => at(k + 1, 0)), dJ);
    lay([...Array(13)].map((_, k) => at(7, k - 6)), dI);
    // in fondo ai viali una strada di traverso: lì si gira e si torna indietro (senza, l'altra fila non si raggiunge)
    for (let i = -2; i <= 2; i++) useTool('road', ...at(13, i));
    for (const i of [-7, 7]) for (let j = 5; j <= 9; j++) useTool('road', ...at(j, i));
    let houses = 0;
    for (let j = 1; j <= 13; j++) for (let i = -7; i <= 7; i++) { const [hx, hy] = at(j, i); if (!game.map[hy][hx].path && DIRS.some(D => roadAt(hx + D.dx, hy + D.dy)) && useTool('house', hx, hy).ok) houses++; }
    for (const i of [-7, 7]) for (let j = 2; j <= 12; j++) { }
    const jd = junctionData();
    const pairs = [...game.pathKeys].filter(k => game.map[(k - k % N) / N][k % N].path === 'avenue').length;
    window.__c = at(7, 0);
    HAPPY.noArrive = -100; HAPPY.leave = -100;   // qui si prova il traffico, non la felicità
    for (let i = 0; i < 3000; i++) simUpdate(0.1);
    const stuck = vehicles.filter(v => (v.jWait || 0) > JUNC.maxWait).length;
    const hs = [...game.buildings.values()].filter(b => b.kind === 'house');
    return { unreach: hs.filter(b => b.unreachable).length, noAccess: hs.filter(b => !accessTiles(b).length).length, full: hs.filter(b => b.residents >= houseCap(b)).length, houses, pairs, junc: jd.list.map(J => J.type + ':' + J.tiles.size).join(' '), pop: game.population, cars: vehicles.length, stuck, onAvenue: vehicles.filter(v => v.tiles && v.tiles.some(([a, b]) => game.map[b][a].path === 'avenue')).length };
  });
  check(av && av.pairs >= 46 && /light:4/.test(av.junc), 'viale: due file, semaforo 2x2 dove si incrociano: ' + JSON.stringify(av));
  check(av && av.pop > 60 && av.stuck === 0 && av.unreach === 0, 'viale: la gente arriva, nessuno bloccato: ' + JSON.stringify(av));
  // ---- tanto traffico: deve diventare rosso, ma senza blocchi per sempre ----
  const jam = await page.evaluate(() => {
    TRIPS.cycle = 25 * HOUSE_CAPACITY / 4;   // stessa quantità di viaggi di prima (le case piccole ora hanno più abitanti)
    let maxRed = 0, done = 0, stuck = 0, maxCars = 0, overlap = 0;
    const arrive0 = new Set();
    for (let i = 0; i < 3000; i++) {
      const before = new Set(vehicles);
      simUpdate(0.1);
      for (const v of before) if (!vehicles.includes(v)) done++;
      maxRed = Math.max(maxRed, game.traffic.red || 0);
      maxCars = Math.max(maxCars, vehicles.length);
      stuck = Math.max(stuck, vehicles.filter(v => (v.jWait || 0) > JUNC.maxWait).length);
      if (i % 5 === 0) {   // macchine una sopra l'altra (stessa direzione, centri a meno di 0.3 tile)
        const ps = vehicles.filter(v => v.kind !== 'ship' && v.pts).map(v => { const p = vehiclePos(v), a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)]; return { p, dx: b[0] - a[0], dy: b[1] - a[1], v }; });
        for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) {
          const A = ps[a], B = ps[b];
          if (Math.abs(A.p.h - B.p.h) > 0.7 || A.dx * B.dx + A.dy * B.dy <= 0) continue;
          if (Math.hypot(A.p.mx - B.p.mx, A.p.my - B.p.my) < 0.3) overlap++;
        }
      }
    }
    TRIPS.cycle = 260;
        return { maxRed, done, stuck, maxCars, overlap, lights: junctionData().list.filter(J => J.type === 'light').length, modes: game.trips.last };
  });
  check(jam.maxRed > 0 && jam.done > 300, 'tanto traffico: strade rosse ma i viaggi finiscono: ' + JSON.stringify(jam));
  check(jam.overlap < 9000, 'in coda quasi nessuno sopra a quello davanti (coppie a meno di 0.3 tile in 600 fotogrammi, prima ~350000; restano i cambi di corsia e gli ingorghi a griglia sbloccati per forza dopo 30 s): ' + jam.overlap);
  await page.screenshot({ path: SHOTS + '/jam.png' });
  await page.evaluate(() => { cam.zi = 3; const [cx, cy] = window.__c, e = game.map[cy][cx].elev; cam.x = view.w / 2 - (cx - cy) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - ((cx + cy) * TH / 2 - e * STEP) * zoomLevel(); requestDraw(); drawFrame(); });
  await page.waitForTimeout(200);
  await page.screenshot({ path: SHOTS + '/avenue.png' });
  await page.evaluate(() => { cam.zi = 5; const [cx, cy] = window.__c, e = game.map[cy][cx].elev; cam.x = view.w / 2 - (cx - cy) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - ((cx + cy) * TH / 2 - e * STEP) * zoomLevel(); window.__noIcons = true; requestDraw(); drawFrame(); });
  await page.waitForTimeout(150);
  await page.screenshot({ path: SHOTS + '/avenue-close.png' });
  // ---- semaforo a richiesta: se dall'altra parte non c'è nessuno, chi arriva ha subito il verde ----
  const lt = await page.evaluate(() => {
    const J = { type: 'light', phase: 0, phaseT: 7, allRed: 0, app: [], green: 3 };
    const car = d => ({ _ap: { d } });
    J.app = [car(1)];                       // arriva qualcuno sull'asse rosso, sull'altro nessuno
    let t = 0; while (J.phase === 0 && t < 20) { updateLights({ list: [J] }, 0.1); t += 0.1; }
    let t2 = 0; while (J.allRed > 0 || J.amber > 0) { updateLights({ list: [J] }, 0.1); t2 += 0.1; }
    const quick = t + t2;
    J.app = [];                             // nessuno: il verde resta dov'è
    for (let i = 0; i < 300; i++) updateLights({ list: [J] }, 0.1);
    const rest = J.phase;
    J.app = [car(1), car(0)];               // tutti e due: si alterna
    const seen = new Set(); for (let i = 0; i < 600; i++) { updateLights({ list: [J] }, 0.1); seen.add(J.phase); }
    return { quick: +quick.toFixed(1), rest, both: seen.size };
  });
  check(lt.quick < 3 && lt.rest === 1 && lt.both === 2, 'semaforo a richiesta: ' + JSON.stringify(lt));
  // ---- autostrada a carreggiate: si entra e si esce solo a destra, non si attraversa ----
  const mw = await page.evaluate(() => {
    newGame(5, 128); unlockAll(); game.money = 1e7;
    const N = game.size, x0 = 40, y0 = 60;
    for (let y = y0 - 6; y <= y0 + 6; y++) for (let x = x0 - 2; x <= x0 + 14; x++) { const q = game.map[y][x]; q.type = T.GRASS; q.elev = 2; q.path = null; q.building = null; q.bridge = null; game.pathKeys.delete(y * N + x); }
    // autostrada verso +x sulla riga y0: la fila che va al contrario è a sinistra (y0 - 1)
    for (let x = x0; x <= x0 + 12; x++) { game.pathDir = 1; useTool('motorway', x, y0); placePartner({ x, y: y0 }); }
    for (let y = y0 + 1; y <= y0 + 4; y++) useTool('road', x0 + 6, y);          // strada a destra della fila +x
    for (let y = y0 - 5; y <= y0 - 2; y++) useTool('road', x0 + 6, y);          // strada dall'altra parte
    const nb = (x, y) => driveNeighbors(x, y, 0).map(([a, b]) => (a - x) + ',' + (b - y)).sort().join(' ');
    const r = {
      partner: game.map[y0 - 1][x0 + 3].path === 'motorway' && game.map[y0 - 1][x0 + 3].dir === 3,
      fromRamp: nb(x0 + 6, y0 + 1),          // dalla strada sotto: si entra sulla fila +x (0,-1)
      onA: nb(x0 + 6, y0),                   // dalla fila +x: avanti o a destra sulla rampa, non sull'altra fila
      onB: nb(x0 + 6, y0 - 1),               // dalla fila -x: avanti o a destra sulla strada sopra
      cross: (findRoute([[x0 + 6, y0 + 4, 0]], [[x0 + 6, y0 - 5]]) || []).length,   // attraversare no (e niente inversioni in fondo)
      junc: (junctionData(), (junctionAt(x0 + 6, y0) || {}).type),
    };
    return r;
  });
  check(mw.partner && mw.fromRamp.includes('0,-1') && !mw.onA.includes('0,-1') && mw.onA.includes('0,1') && mw.onB.includes('0,-1') && !mw.onB.includes('0,1') && mw.cross === 0 && mw.junc === 'stop',
    'autostrada a carreggiate: rampe a destra, niente attraversamenti: ' + JSON.stringify(mw));

  // ---- viale trascinato con il mouse: due file, sensi opposti, la seconda a sinistra ----
  const drag = await page.evaluate(() => {
    newGame(5, 128); unlockAll(); game.money = 1e7;
    const N = game.size, x0 = 40, y0 = 60;
    for (let y = y0 - 4; y <= y0 + 4; y++) for (let x = x0 - 2; x <= x0 + 10; x++) { const q = game.map[y][x]; q.type = T.GRASS; q.elev = 2; q.path = null; q.building = null; q.bridge = null; game.pathKeys.delete(y * N + x); }
    cam.zi = 3; const cx = x0 + 4, cy = y0; cam.x = view.w / 2 - (cx - cy) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 2 * STEP) * zoomLevel();
    requestDraw(); drawFrame(); setTool('avenue');
    const sc = (x, y) => ({ x: cam.x + (x - y) * TW / 2 * zoomLevel(), y: cam.y + ((x + y) * TH / 2 - 2 * STEP + TH / 2) * zoomLevel() });
    return { a: sc(x0, y0), b: sc(x0 + 8, y0), x0, y0 };
  });
  await page.mouse.move(drag.a.x, drag.a.y); await page.mouse.down(); await page.mouse.move(drag.b.x, drag.b.y, { steps: 16 }); await page.mouse.up(); await page.keyboard.press('Enter');   // conferma della linea (0.8.0)
  const dr = await page.evaluate(({ x0, y0 }) => {
    const row = y => [...Array(9)].map((_, i) => game.map[y][x0 + i]).map(t => t.path === 'avenue' ? t.dir : '-').join('');
    return { main: row(y0), left: row(y0 - 1), right: row(y0 + 1) };
  }, drag);
  check(dr.main === '111111111' && dr.left === '333333333' && dr.right === '---------', 'viale trascinato: ' + JSON.stringify(dr));
  await page.screenshot({ path: SHOTS + '/avenue-drag.png' });

  // ---- linea elettrica già pronta lungo la strada principale (mappe nuove) ----
  const pl = await page.evaluate(() => {
    const out = [];
    for (const [size, seed] of [[128, 1], [128, 7], [256, 3], [512, 2]]) {
      const m0 = (newGame(seed, size), game.money);
      const py = [...game.buildings.values()].filter(b => b.kind === 'pylon');
      buildElecNets();
      const one = new Set(py.map(b => b.hv)).size === 1, out_ = py.some(b => b.ax === 0 || b.ay === 0 || b.ax === size - 1 || b.ay === size - 1);
      out.push({ size, n: py.length, one, outside: out_, money: m0 === START_MONEY });
    }
    return out;
  });
  check(pl.every(r => r.n > 10 && r.one && r.outside && r.money), 'linea elettrica già pronta, collegata fuori, gratis: ' + JSON.stringify(pl));

  // ---- case che crescono: livelli 1-4 nelle 4 rotazioni ----
  const lv = await page.evaluate(() => {
    newGame(5, 128); unlockAll(); game.money = 1e7;
    const N = game.size, x0 = 40, y0 = 60;
    for (let y = y0 - 3; y <= y0 + 12; y++) for (let x = x0 - 3; x <= x0 + 12; x++) { const q = game.map[y][x]; q.type = T.GRASS; q.elev = 2; q.path = null; q.building = null; q.bridge = null; game.pathKeys.delete(y * N + x); }
    for (let x = x0 - 2; x <= x0 + 10; x++) for (const y of [y0, y0 + 3, y0 + 6, y0 + 9]) useTool('road', x, y);
    let n = 0;
    for (let r = 0; r < 4; r++) for (let L = 1; L <= 4; L++) { game.rotation = r; const x = x0 + 2 * L, y = y0 + 1 + 3 * r; if (useTool('house', x, y).ok) { game.map[y][x].building.hlevel = L; n++; } }
    // le case NON crescono da sole: le sceglie il giocatore (piccola, media, condominio)
    const h = [...game.buildings.values()].find(b => b.kind === 'house' && b.hlevel === 1);
    h.residents = 4; h.powered = 1; h.happy = 80; h.happyWhy = { shops: 6 };
    houseLevelTick(h, 1000);
    const grew = h.hlevel !== 1;
    const m0 = game.money, ok = [['house', 1, HOUSE_CAPACITY, 'house', x0 - 2, y0 + 11], ['houseMid', 2, 4, 'houseMid', x0 - 1, y0 + 11], ['condoPop', 4, 60, 'condoPop', x0 + 9, y0 + 10]].every(([tool, L, cap, kind, x, y]) => {
      const r = useTool(tool, x, y); const b = game.map[y][x].building;
      return r.ok && b && b.kind === kind && isHome(b) && b.hlevel === L && houseCap(b) === cap && b.look != null;
    });
    const mid = game.map[y0 + 11][x0 - 1].building; houseHappiness(mid, { shops: [], police: [], noisy: [], hall: false, parks: [] });
    const comfort = mid.happyWhy.comfort === HOUSE_COMFORT;
    const spent = m0 - game.money;
    cam.zi = 4; const cx = x0 + 5, cy = y0 + 6; cam.x = view.w / 2 - (cx - cy) * TW / 2 * zoomLevel(); cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 2 * STEP) * zoomLevel();
    window.__noIcons = true; requestDraw(); drawFrame();
    return { n, grew, ok, spent, comfort, top: topHeightPx(x0 + 8, y0 + 1, true) };
  });
  check(lv.n === 16 && !lv.grew && lv.ok && lv.spent === 3200 && lv.comfort && lv.top > 60, 'case scelte dal giocatore (piccola, media, condominio), niente crescita: ' + JSON.stringify(lv));
  await page.waitForTimeout(150);
  await page.screenshot({ path: SHOTS + '/house-levels.png' });
  check(errors.length === 0, 'nessun errore: ' + errors.slice(0, 5).join(' | '));
  await browser.close();
})();
