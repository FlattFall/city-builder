// Partite giocate da un "bot" per controllare l'economia (11/12, richiesta dell'utente).
//   NODE_PATH=/opt/npm-tools/node_modules [OPT='{"free":1}'] [PROTEST=1] node tools/dev/eco/play.js <strategia> [minuti] [seme]
// Mappa piatta 128: strada principale (riga 64, da bordo a bordo), linea dell'alta tensione (riga 68, gratis come
// nel gioco), mare a sud (y >= 110), bosco a est. Il bot costruisce con i prezzi veri partendo da START_MONEY.
const path = require('path'); const fs = require('fs'); const { chromium } = require('playwright');
const STRAT = process.argv[2] || 'agro', MIN = +(process.argv[3] || 60), SEED = +(process.argv[4] || 7);
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  await page.addInitScript(pr => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); if (!pr) window.__noProtest = true; }, !!process.env.PROTEST);   // manifestazioni (protest.js): spente, se no lo sciopero cambia le misure; PROTEST=1 per accenderle
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(path.join(__dirname, '../../../index.html'))); await page.waitForTimeout(300);
  await page.evaluate(([STRAT, SEED]) => {
    window.ECO = { log: [], acts: [], fail: {}, income: {}, spendBy: {}, strat: STRAT };
    const E = window.ECO;
    const _nm = noteMoney; noteMoney = (k, m) => { if (m) E.income[k] = (E.income[k] || 0) + m; _nm(k, m); };
    newGame(SEED, 128);
    game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.speed = 1;
    drawFrame = () => {}; requestDraw = () => {};
    const N = game.size;
    for (const b of [...game.buildings.values()]) game.buildings.delete(b.id);
    resetBridges();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = game.map[y][x];
      if (t.path) setPath(x, y, null);
      t.main = false; t.bridge = null; t.building = null; t.field = false; t.farm = null; t.pipe = false; t.ramp = null;
      const forest = x >= 84 && x <= 120 && y >= 20 && y <= 60;
      t.type = y >= 110 ? T.WATER : y === 109 ? T.SAND : forest ? T.FOREST : T.GRASS;
      t.elev = y >= 110 ? 0 : 2;
    }
    game.pipes = new Set();
    for (let x = 0; x < N; x++) { setPath(x, 64, 'road'); game.map[64][x].main = true; }
    game.entries = [{ x: 0, y: 64 }, { x: N - 1, y: 64 }];
    game.terrVer = (game.terrVer || 0) + 1;
    recount();   // NON rememberBaseTerrain: così nei salvataggi il terreno del bot c'è (differenze dal terreno generato)
    for (let x = 0; x < N; x += 6) useTool('pylon', x, 68);
    useTool('pylon', N - 1, 68);
    game.money = START_MONEY; game.rotation = 0;
    E.money0 = game.money;
  }, [STRAT, SEED]);

  // ---------------- il bot ----------------
  await page.evaluate(() => {
    const E = window.ECO, N = game.size;
    const cost0 = () => game.money;
    const pay = (tag, before) => { const d = before - game.money; if (d > 0) E.spendBy[tag] = (E.spendBy[tag] || 0) + d; };
    E.road = (x0, y0, x1, y1) => { const b = game.money; for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (!game.map[y][x].path) useTool('road', x, y); pay('strade', b); };
    // posto libero per un edificio, provando le 4 rotazioni, dal più vicino a (cx, cy)
    const NOROAD = new Set(['sewage', 'pylon', 'pole', 'garden', 'park', 'bigPark', 'pitch', 'substation']);
    E.place = (kind, cx, cy, box, test) => {
      const def = BUILDINGS[kind]; if (game.money < def.cost) return null;
      if (toolLocked(kind)) return null;
      const [x0, y0, x1, y1] = box || [18, 30, 72, 63];
      const cands = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cands.push([Math.hypot(x - cx, y - cy), x, y]);
      cands.sort((a, b) => a[0] - b[0]);
      for (const [, x, y] of cands) for (let r = 0; r < 4; r++) {
        game.rotation = r;
        if (test && !test(x, y)) continue;
        if (checkTool(kind, x, y)) continue;
        const before = game.money; const res = useTool(kind, x, y);
        if (res && res.ok) {
          const b = game.map[y][x].building;
          if (b && !NOROAD.has(kind) && !accessTiles(b).length) { game.tool = 'demolish'; useTool('demolish', x, y); game.tool = 'hand'; game.money = before; continue; }
          pay(kind, before); E.acts.push([Math.round(game.simT || 0), kind]); return b; }
      }
      E.fail[kind] = (E.fail[kind] || 0) + 1; return null;
    };
    E.fields = (farm, n) => {
      const before = game.money; let k = 0;
      game.fieldMode = farm.id;
      const fp = []; for (let dy = -6; dy <= 7; dy++) for (let dx = -6; dx <= 7; dx++) fp.push([Math.hypot(dx - 0.5, dy - 0.5), farm.ax + dx, farm.ay + dy]);
      fp.sort((a, b) => a[0] - b[0]);
      for (const [, x, y] of fp) { if (k >= n) break; if (!inMap(x, y)) continue; const r = useTool('field', x, y); if (r && r.ok) k++; }
      exitFieldMode(); game.tool = 'hand'; pay('campi', before); return k;
    };
    E.unlock = id => { if (isUnlocked(id)) return true; const u = UNLOCK_BY_ID[id]; if (!u || game.money < u.cost) return false; const b = game.money; const r = buyUnlock(id); if (r.ok) { pay('sblocchi', b); E.acts.push([Math.round(game.simT || 0), 'SBLOCCO ' + id]); } return r.ok; };
    E.upgrade = b => { const before = game.money; const r = buyUpgrade(b); if (r && r.ok) { pay('miglioramenti', before); E.acts.push([Math.round(game.simT || 0), 'UP ' + b.kind]); } return r && r.ok; };
    E.all = k => [...game.buildings.values()].filter(b => b.kind === k);
    E.dest = (a, b) => { if (a && b && !a.dests.includes(b.id)) a.dests.push(b.id); };
    E.pipeTo = (b) => {   // tubo dallo scarico alla strada più vicina
      const before = game.money; let best = null, bd = 1e9;
      for (let y = 60; y < N; y++) for (let x = 0; x < N; x++) if (game.map[y][x].path) { const d = Math.abs(x - b.ax) + Math.abs(y - b.ay); if (d < bd) { bd = d; best = { x, y }; } }
      for (let y = b.ay - 1; y <= b.ay + 2; y++) for (let x = b.ax - 1; x <= b.ax + 2; x++) if (game.map[y] && game.map[y][x] && game.map[y][x].pipe) { const p = planPipe({ x, y }, best); if (p && !p.bad) layPipes(p); pay('tubi', before); return; }
    };
  });

  await page.evaluate(o => { window.ECO_OPT = o; }, JSON.parse(process.env.OPT || '{}'));
  if (STRAT === 'orders' || STRAT === 'new' || STRAT === 'civic') await page.evaluate(fs.readFileSync(path.join(__dirname, 'strat-chains.js'), 'utf8'));   // gli ordini partono dalla città delle catene
  const strategy = fs.readFileSync(path.join(__dirname, 'strat-' + STRAT + '.js'), 'utf8');
  await page.evaluate(strategy);
  // INV=1: controlli dello stato ogni minuto (tools/dev/invariants.js), problemi nuovi in out.inv
  if (process.env.INV) await page.evaluate(`(${require('../invariants.js').toString()})(); window.__INV = []; window.__INVSEEN = new Set();`);
  const t0 = Date.now();
  const steps = MIN * 60 * 10;
  const chunk = 600; // un minuto alla volta
  for (let s = 0; s < steps; s += chunk) {
    await page.evaluate((chunk) => {
      const E = window.ECO;
      for (let i = 0; i < chunk; i++) {
        simUpdate(0.1);
        game.simT = game.simT || 0;
        if (i % 50 === 0) { try { E.think(); } catch (e) { E.err = (E.err || '') + e.message + '\n'; } }
      }
      const homes = [...game.buildings.values()].filter(isHome);
      const res = homes.reduce((a, h) => a + (h.residents || 0), 0);
      const emp = homes.reduce((a, h) => a + (h.employed || 0), 0);
      let jobs = 0, workers = 0; for (const b of game.buildings.values()) if (!isHome(b)) { jobs += jobsOf(b) || 0; workers += b.workers || 0; }
      if (window.checkInvariants) for (const p of checkInvariants()) { const k = p.replace(/[0-9.]+/g, '#'); if (!__INVSEEN.has(k)) { __INVSEEN.add(k); __INV.push('min ' + (E.log.length + 1) + ': ' + p); } }
      const inc = Object.assign({}, E.income); E.income = {};
      const sp = Object.assign({}, E.spendBy); E.spendBy = {};
      E.log.push({ m: E.log.length + 1, money: Math.round(game.money), pop: res, cap: homes.reduce((a, h) => a + houseCap(h), 0), emp, jobs, workers, happy: game.happy == null ? null : Math.round(game.happy), homes: homes.length, bld: game.buildings.size, inc, sp, cars: vehicles.length, red: game.traffic ? game.traffic.red : 0, water: game.waterSum ? JSON.stringify(game.waterSum) : '', grid: game.grid ? { gen: game.grid.gen, dem: game.grid.demand, imp: game.grid.imported } : null,
        prot: game.protest ? (game.protest.state + (game.protest.cause ? ':' + game.protest.cause + game.protest.level : '') + ' ' + Object.entries(game.protest.meter).map(([k, v]) => k + '=' + v.toFixed(2)).join(',') + ' ' + (game.protest.eval ? Object.entries(game.protest.eval.avg).map(([k, v]) => k + Math.round(v)).join(',') : '')) : '' });   // manifestazioni (protest.js)
    }, chunk);
  }
  const out = await page.evaluate(() => {
    const E = window.ECO; const S = stats();
    const kinds = {}; for (const b of game.buildings.values()) kinds[b.kind] = (kinds[b.kind] || 0) + 1;
    const why = typeof cityHappyWhy === 'function' ? cityHappyWhy() : null;
    const status = {}; for (const b of game.buildings.values()) { const st = buildingStatus(b); if (st) { const k = b.kind + ':' + st; status[k] = (status[k] || 0) + 1; } }
    const H = [...game.buildings.values()].find(isHome); const sb = [...game.buildings.values()].find(b => b.kind === 'sewage'); const py = [...game.buildings.values()].filter(b => b.kind === 'pylon'); const dbg = E.debug ? E.debug() : null;
    let inv = window.__INV || null;
    if (inv) {   // salva e carica: i contatori devono tornare uguali
      const snap = () => ({ pop: game.population, b: game.buildings.size, roads: game.roads, money: Math.round(game.money), br: game.bridges.size, tr: (game.trains || []).length, fields: game.fields });
      const kinds = () => { const o = {}; for (const b of game.buildings.values()) { const k = b.kind + '@' + b.ax + ',' + b.ay; o[k] = 1; } return o; };
      const s0 = snap(), k0 = kinds(); saveGame('inv', true); const id = readSaves()[0].id; loadGame(id);
      const s1 = snap(), k1 = kinds(); for (const k in s0) if (s0[k] !== s1[k]) inv.push('salva e carica: ' + k + ' ' + s0[k] + ' -> ' + s1[k]);
      for (const k in k0) if (!k1[k]) inv.push('salva e carica: sparito ' + k); for (const k in k1) if (!k0[k]) inv.push('salva e carica: nuovo ' + k);
      for (const p of checkInvariants()) inv.push('dopo il caricamento: ' + p);
    }
    return { inv, dbg, log: E.log, acts: E.acts, fail: E.fail, kinds, made: S.total.made, sold: S.total.sold, why, status, err: E.err, crime: game.crime ? { thefts: game.crime.thefts, caught: game.crime.caught, stolen: game.crime.stolen } : null, unlocked: game.unlocked ? [...game.unlocked] : null, tax: taxRate() };
  });
  // SAVEOUT=file.json: salva la città del bot (per tools/dev/zoom-bench.js)
  if (process.env.SAVEOUT) {
    const txt = await page.evaluate(() => {
      let sx = 0, sy = 0, n = 0; for (const b of game.buildings.values()) if (isHome(b)) { sx += b.ax; sy += b.ay; n++; }
      saveGame('bot', true); return JSON.stringify({ supplyville: 1, save: readSaves()[0], cam: [Math.round(sx / n), Math.round(sy / n)] });
    });
    fs.writeFileSync(process.env.SAVEOUT, txt);
  }
  out.errs = errs.slice(0, 10); out.wall = (Date.now() - t0) / 1000;
  fs.writeFileSync((process.env.OUT || '/tmp') + `/eco-${STRAT}-${SEED}.json`, JSON.stringify(out, null, 1));
  // riassunto
  console.log('strategia', STRAT, 'seme', SEED, 'tempo reale', out.wall, 's');
  for (const r of out.log) if (r.m % 5 === 0 || r.m <= 3) {
    const inc = Object.entries(r.inc).map(([k, v]) => k + ':' + Math.round(v)).join(' ');
    const sp = Object.entries(r.sp).map(([k, v]) => k + ':' + Math.round(v)).join(' ');
    console.log(`min ${r.m}: € ${r.money} | ab ${r.pop}/${r.cap} occ ${r.emp} posti ${r.jobs} lav ${r.workers} | fel ${r.happy} | case ${r.homes} ed ${r.bld} | entrate ${inc} | spese ${sp} | auto ${r.cars} rosse ${r.red}${r.prot ? ' | prot ' + r.prot : ''}`);
  }
  console.log('azioni', out.acts.map(a => Math.round(a[0] / 60) + "':" + a[1]).join(', '));
  console.log('fallite', JSON.stringify(out.fail)); console.log('edifici', JSON.stringify(out.kinds));
  console.log('stati', JSON.stringify(out.status)); console.log('felicità', JSON.stringify(out.why));
  if (out.inv) { console.log('CONTROLLI', out.inv.length ? '' : 'nessun problema'); for (const l of out.inv.slice(0, 40)) console.log('  INV ' + l); }
  if (out.errs.length) console.log('ERRORI', out.errs.join(' | '));
  console.log('venduto', JSON.stringify(out.sold)); console.log('prodotto', JSON.stringify(out.made));
  console.log('dbg', JSON.stringify(out.dbg), 'tasse', out.tax);
  if (out.err) console.log('ERR bot', out.err); if (out.errs.length) console.log('ERRORI', out.errs);
  await browser.close();
})();
