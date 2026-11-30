// ---------- Strade in linea retta con i ponti automatici (richiesta dell'utente del 30/11) ----------
// Trascinando una strada si costruisce solo in linea retta (l'asse lo decide il movimento più lungo):
// per fare una curva si lascia il tasto e si riparte dall'altra parte. Mentre si trascina si vede l'anteprima
// di tutta la linea ("l'ombra"): tutte e due le file di viale e autostrada a carreggiate e i ponti.
// Il ponte non si sceglie più: si fa da solo sopra l'acqua, sopra i binari e dove la strada non può
// incrociare l'altra allo stesso livello (autostrada a carreggiate con un'altra strada).
// La linea si costruisce al rilascio del tasto (buildRoadLine).

const ROADLINE = { maxHeadGap: 4 };   // tile al massimo tra la testa del ponte e l'ostacolo

// la strada `tool` deve passare sopra al tile (x, y)? (convert = la passata trasforma le strade che incontra)
function lineNeedsBridge(tool, x, y, convert, d) {
  const t = game.map[y][x];
  if (t.bridge) return false;   // sotto un ponte che c'è già: il tile resta com'è
  if (PATHS[tool].net !== 'road') return false;
  if (t.type === T.WATER && !t.path) return true;
  if (!t.path) return false;
  if (t.path === 'rail') return true;
  if (tool === 'motorway' && t.path === 'motorway' && d != null && t.dir % 2 !== d % 2) return true;   // un'autostrada a carreggiate che ne attraversa un'altra: sopra
  if (convert) return false;
  return (tool === 'motorway') !== (t.path === 'motorway');   // l'autostrada a carreggiate non ha incroci
}

// Piano della linea da a a b. Restituisce { tool, d, n, rows: [[{x,y,dir,bridge?}]], bridges: [{row, from, to, plan}], cost, ok, msg }
function planRoadLine(tool, a, b) {
  const P = PATHS[tool];
  let dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0;   // sempre dritto
  const n = Math.abs(dx + dy);
  const d = n ? DIRS.findIndex(D => D.dx === Math.sign(dx) && D.dy === Math.sign(dy)) : (P.oneway ? rotationDir() : 1);
  const convert = !!(netOf(pathAt(a.x, a.y)) === 'road' && P.net === 'road');
  const rowsDef = [{ off: [0, 0], dir: d }];
  if (P.pair) { const L = (d + 3) % 4; rowsDef.push({ off: [DIRS[L].dx, DIRS[L].dy], dir: (d + 2) % 4 }); }
  const plan = { tool, d, n, convert, rows: [], bridges: [], cost: 0, ok: true, msg: '' };
  for (const R of rowsDef) {
    const row = [];
    for (let i = 0; i <= n; i++) {
      const x = a.x + DIRS[d].dx * i + R.off[0], y = a.y + DIRS[d].dy * i + R.off[1];
      row.push({ x, y, dir: P.oneway ? R.dir : undefined, i });
    }
    plan.rows.push(row);
  }
  const inside = plan.rows.every(r => r.every(p => inMap(p.x, p.y)));
  if (!inside) return Object.assign(plan, { ok: false, msg: TR('Fuori dalla mappa') });
  // tratti da passare con il ponte (su tutte le file insieme)
  const need = [];
  for (let i = 0; i <= n; i++) need[i] = plan.rows.some(r => lineNeedsBridge(tool, r[i].x, r[i].y, convert, d));
  const runs = [];
  for (let i = 0; i <= n; i++) {
    if (!need[i]) continue;
    let j = i; while (j + 1 <= n && need[j + 1]) j++;
    runs.push([i, j]); i = j;
  }
  const bridgePath = tool === 'dirt' ? 'road' : tool;
  const spans = [];
  for (let r = 0; r < runs.length; r++) {
    let [s, e] = runs[r];
    // se si attacca allo span di prima, si uniscono
    if (spans.length && s - spans[spans.length - 1].to <= 1) { const p = spans.pop(); s = p.runStart; }
    const search = s => {
      for (let k = 1; k <= ROADLINE.maxHeadGap; k++) {
        const hA = s - k, hB = e + k;
        if (hA < 0 || hB > n) return null;
        if (need[hA] || need[hB]) continue;
        if (spans.length && hA < spans[spans.length - 1].to) return 'overlap';
        const plans = plan.rows.map(row => planBridge(row[hA], row[hB], bridgePath));
        if (plans.every(p => p.ok)) return { from: hA, to: hB, runStart: s, plans };
      }
      return null;
    };
    let found = search(s);
    // troppo vicino al ponte di prima: un ponte solo che passa sopra a tutti e due
    if (found === 'overlap' || (!found && spans.length && s - spans[spans.length - 1].to <= ROADLINE.maxHeadGap * 2)) { const p = spans.pop(); s = p.runStart; found = search(s); }
    if (found === 'overlap') found = null;
    if (found) spans.push(found);
    else { plan.ok = false; plan.msg = s === 0 || e === n ? TR('Il ponte deve finire sulla terraferma: trascina fino all\'altra sponda') : TR('Qui il ponte non ci sta: allunga la strada di qualche tile prima e dopo'); for (let i = s; i <= e; i++) for (const row of plan.rows) row[i].bad = true; }
  }
  for (const sp of spans) {
    for (let i = sp.from + 1; i < sp.to; i++) for (const row of plan.rows) row[i].bridge = true;
    sp.plans.forEach((p, ri) => plan.bridges.push({ row: ri, from: sp.from, to: sp.to, plan: p }));
    plan.cost += sp.plans.reduce((s, p) => s + (p.n - 1) * (bridgePath === 'road' ? BRIDGE.costPerTile : BRIDGE.hwCostPerTile), 0);
  }
  // costo dei tile a terra (quelli che si possono fare)
  const keep = game.convertRoads; game.convertRoads = convert;
  for (const row of plan.rows) for (const p of row) {
    if (p.bridge || p.bad) continue;
    const dirKeep = game.pathDir; if (p.dir != null) game.pathDir = p.dir;
    const bad = checkTool(tool, p.x, p.y);
    game.pathDir = dirKeep;
    if (bad) { p.skip = true; if (bad.msg && !game.map[p.y][p.x].path) p.bad = true; continue; }
    plan.cost += toolCost(tool, p.x, p.y);
  }
  game.convertRoads = keep;
  return plan;
}

// Costruisce la linea: prima i tile a terra (con la loro direzione), poi i ponti (riprogettati sul terreno vero)
function buildRoadLine(plan) {
  if (!plan) return { ok: false };
  if (plan.cost > game.money) return { ok: false, msg: TR('Fondi insufficienti') };
  const keepDir = game.pathDir, keepConv = game.convertRoads;
  game.convertRoads = plan.convert;
  let built = 0, msg = null;
  for (const row of plan.rows) for (const p of row) {
    if (p.bridge || p.bad || p.skip) continue;
    if (p.dir != null) game.pathDir = p.dir;
    const r = useTool(plan.tool, p.x, p.y);
    if (r.ok) built++; else if (r.msg && !msg) msg = r.msg;
  }
  const bridgePath = plan.tool === 'dirt' ? 'road' : plan.tool;
  for (const br of plan.bridges) {
    const row = plan.rows[br.row];
    const p = planBridge(row[br.from], row[br.to], bridgePath);
    const r = buildBridge(p);
    if (r.ok) built++; else if (r.msg && !msg) msg = r.msg;
  }
  game.pathDir = keepDir; game.convertRoads = keepConv;
  if (built) game.dirty = true;
  return { ok: built > 0, msg: built ? null : msg || plan.msg };
}

// piano di adesso (con la memoria: si ricalcola solo se cambia qualcosa): trascinando da game.roadDrag
// al tile sotto il mouse, altrimenti il solo tile sotto il mouse (con la fila accanto per viale/autostrada)
let lineCache = { key: null, plan: null };
function currentLinePlan() {
  const tool = game.tool;
  if (!PATHS[tool]) return null;
  const a = game.roadDrag || game.hover, b = game.hover || game.roadDrag;
  if (!a || !b) return null;
  const key = [tool, a.x, a.y, b.x, b.y, game.pathVer || 0, game.rotation, game.bridges.size, game.nextBridgeId, game.money >= 0].join(',');
  if (lineCache.key !== key) lineCache = { key, plan: planRoadLine(tool, a, b) };
  return lineCache.plan;
}

// ---- anteprima ----
// tutti i tile della linea come se fossero già fatti (la funzione draw disegna il fotogramma), poi si rimette a posto
function withLinePreview(plan, draw) {
  const saved = [];
  if (plan) for (const row of plan.rows) for (const p of row) {
    if (p.bridge || p.bad || p.skip) continue;
    const t = game.map[p.y][p.x];
    saved.push([t, t.path, t.dir, 'dir' in t]);
    t.path = plan.tool;
    if (p.dir != null) t.dir = p.dir; else delete t.dir;
  }
  try { draw(); } finally {
    for (const [t, path, dir, had] of saved) { t.path = path; if (had) t.dir = dir; else delete t.dir; }
  }
}
// contorno verde (si fa) o rosso (non si può) sopra ogni tile della linea
function drawLineMarks(c, plan) {
  for (const row of plan.rows) for (const p of row) {
    if (p.bridge) continue;
    const P = surface(p.x, p.y), a = 0.08, b = 0.92;
    c.strokeStyle = p.bad ? '#ff5d5d' : p.skip ? 'rgba(255,255,255,0.35)' : '#5dff7a'; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(...P(a, a)); c.lineTo(...P(b, a)); c.lineTo(...P(b, b)); c.lineTo(...P(a, b)); c.closePath(); c.stroke();
  }
}
