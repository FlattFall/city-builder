// Città di prova con TUTTI gli edifici del gioco (ogni tipo, ogni aspetto), un quartiere di case, strade, un treno,
// aeroporto, mare con porto e piattaforma. Si usa dentro la pagina: page.evaluate(require('./perf-town.js'))
// (tools/dev/perf-all.js, layer-lot-check.js). Lascia window.__town (posti), __keep() (lavoratori al completo), __center, __fps.
module.exports = function buildTown() {
  newGame(12, 256); unlockAll(); game.started = true; game.money = 1e12; if (typeof closeMenu === 'function') closeMenu();
  ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; if (typeof WASTE !== 'undefined') WASTE.minPop = 1e9;
  groundwaterAt = () => 1; if (typeof oilAt === 'function') oilAt = () => 1; if (typeof oreAt === 'function') oreAt = () => 1; if (typeof geoAt === 'function') geoAt = () => 1;
  const X0 = 24, Y0 = 24, X1 = 215, Y1 = 215;
  for (let y = Y0 - 4; y < Y1; y++) for (let x = X0 - 4; x < X1; x++) {
    const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
    t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; t.ramp = null; t.air = null;
  }
  if (typeof resetBridges === 'function') resetBridges();
  game.interchanges = []; recount();
  const miss = [], placed = {};
  const special = new Set(['oilPlatform', 'port', 'waterPlant', 'sewage', 'airport', 'fishery']);
  const list = [];
  for (const kind of Object.keys(BUILDINGS)) {
    if (special.has(kind)) continue;
    let n = 1, mode = '';
    if (typeof HOME_LOOKS !== 'undefined' && HOME_LOOKS[kind]) { n = HOME_LOOKS[kind]; mode = 'look'; }
    else if (typeof PARKS !== 'undefined' && PARKS[kind]) { n = 5; mode = 'variant'; }
    else if (kind === 'pitch') { n = 3; mode = 'variant'; }
    else if (kind === 'shopHouse' || kind === 'shopCorner') { n = 5; mode = 'look'; }
    else if (kind === 'livestock') { n = 4; mode = 'animal'; }
    for (let i = 0; i < n; i++) list.push({ kind, i, mode });
  }
  let x = X0 + 1, yRoad = Y0 + 8, rowH = 0;
  const rows = [];
  const ANIMALS = ['cowFarm', 'chickenFarm', 'pigFarm', 'sheepFarm'];
  for (const it of list) {
    game.rotation = 0;
    const D = dimsOf(it.kind, 0);
    if (x + D.w > X0 + 76) { for (let i = X0; i <= X0 + 78; i++) useTool('road', i, yRoad); rows.push(yRoad); yRoad += 12; x = X0 + 1; }
    if (it.mode === 'look' && game.lookNext) game.lookNext[it.kind] = it.i;
    if (it.mode === 'variant' && game.parkNext) game.parkNext[it.kind] = it.i;
    let res;
    try { res = useTool(it.kind, x, yRoad - D.h); } catch (e) { res = { ok: false, msg: 'ECCEZIONE ' + e.message }; }
    if (!res || !res.ok) miss.push(it.kind + ': ' + (res && res.msg));
    else {
      const b = game.map[yRoad - D.h][x].building;
      if (b) { if (it.mode === 'look') b.look = it.i; if (it.mode === 'variant') b.variant = it.i; if (it.mode === 'animal') b.animal = ANIMALS[it.i]; if (it.kind === 'livestock') b.level = 3; if (it.kind === 'landfill') b.fill = 0.5; placed[it.kind] = (placed[it.kind] || 0) + 1; }
    }
    x += D.w + 1;
  }
  for (let i = X0; i <= X0 + 78; i++) useTool('road', i, yRoad); rows.push(yRoad);
  for (let y = rows[0]; y <= yRoad; y++) { useTool('road', X0, y); useTool('road', X0 + 78, y); }
  // quartiere di case (tutti i tipi) a destra, con strade ogni 5 tile
  const HX = X0 + 84, HK = ['house', 'houseTown', 'houseTown', 'shopHouse', 'house', 'houseTown'];
  let homes = 0;
  for (let r = 0; r < 12; r++) {
    const ry = Y0 + 6 + r * 6;
    for (let i = 0; i <= 60; i++) useTool('road', HX + i, ry);
    if (r % 3 === 2) { for (let i = 1; i < 58; i += 4) { game.rotation = 0; if (useTool(r % 2 ? 'condoPop' : 'houseMid', HX + i, ry - (r % 2 ? 3 : 2)).ok) homes++; } }
    else for (let i = 1; i < 60; i++) { if (i % 10 === 0) continue; game.rotation = 0; if (useTool(HK[(i + r) % HK.length], HX + i, ry - 1).ok) homes++; game.rotation = 2; if (useTool(HK[(i * 3 + r) % HK.length], HX + i, ry + 1).ok) homes++; }
  }
  for (let y = Y0 + 6; y <= Y0 + 6 + 11 * 6; y++) for (let i = 0; i <= 60; i += 10) useTool('road', HX + i, y);
  for (let i = X0 + 78; i <= HX; i++) useTool('road', i, rows[0]);
  // un treno su una linea dritta con due stazioni
  const TY = yRoad + 16;
  const p = planRoadLine('rail', { x: X0 + 2, y: TY }, { x: X0 + 70, y: TY }); buildRoadLine(p);
  game.rotation = 0; useTool('trainStation', X0 + 6, TY - 2); useTool('trainStation', X0 + 56, TY - 2);
  game.rotation = 2; useTool('trainDepot', X0 + 30, TY + 1);
  const st = [...game.buildings.values()].filter(b => b.kind === 'trainStation' && b.ay === TY - 2), dp = [...game.buildings.values()].find(b => b.kind === 'trainDepot' && b.ay === TY + 1);
  let train = null;
  if (dp && st.length === 2 && typeof openDepot === 'function') {
    try { openDepot(dp); TC.loco = 'diesel'; TC.wagons = ['coach', 'boxcar', 'hopper']; TC.stops = st.map(s => s.id); renderDepot(); train = confirmTrain(); closeDepot(); } catch (e) { miss.push('treno: ' + e.message); }
  }
  // aeroporto con tre aerei in viaggio
  game.rotation = 0; const ar = useTool('airport', X0 + 90, Y0 + 82); if (!ar.ok) miss.push('airport: ' + ar.msg);
  const ap = [...game.buildings.values()].find(b => b.kind === 'airport');
  if (ap) { airportBuy(ap, 'pax'); airportBuy(ap, 'cargo'); airportBuy(ap, 'pax'); for (const q of ap.planes) { q.active = true; q.route = ['giro']; } }
  // mare, porto, depuratore, scarico, piattaforma
  const SY = yRoad + 30;
  for (let y = SY; y < SY + 14; y++) for (let xx = X0; xx < X0 + 70; xx++) { const t = game.map[y][xx]; t.type = T.WATER; t.elev = 0; }
  game.terrVer = (game.terrVer || 0) + 1;
  for (let i = X0; i <= X0 + 70; i++) useTool('road', i, SY - 4);
  let cx = X0 + 2;
  for (const k of ['port', 'waterPlant', 'sewage', 'port', 'fishery']) { game.rotation = 2; const r2 = useTool(k, cx, SY - 2); if (!r2.ok) miss.push(k + ': ' + r2.msg); else placed[k] = (placed[k] || 0) + 1; cx += 6; }
  game.rotation = 0; const op = useTool('oilPlatform', X0 + 30, SY + 6); if (!op.ok) miss.push('oilPlatform: ' + op.msg);
  game.rotation = 0;
  game.freePeople = true; game.tool = 'hand';
  window.__keep = () => { for (const b of game.buildings.values()) { if (!isHome(b) && !b.build) b.workers = jobsOf(b) || 0; if (b.kind === 'airport') b.waiting = 60; if (b.kind === 'pitch') b.players = 8; } };
  window.__town = { X0, Y0, rows, HX, TY, SY, yRoad, AP: [X0 + 95, Y0 + 85] };
  window.__center = (cx, cy, zi) => { cam.zi = zi; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (cx - cy) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * z); requestDraw(); };
  window.__fps = (ms) => new Promise(res => { let n = 0, t0 = 0, worst = 0, last = 0; const f = t => { if (!t0) { t0 = last = t; } else { n++; worst = Math.max(worst, t - last); last = t; } if (t - t0 >= ms) res([+(n * 1000 / (t - t0)).toFixed(1), Math.round(worst)]); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  return { miss, kinds: Object.keys(placed).length, buildings: game.buildings.size, homes, train: !!(train && train.ok !== false), rows };
};
