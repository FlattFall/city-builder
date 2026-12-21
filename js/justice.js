// ---------- Giustizia: carcere e tribunale (0.41.0, 18/12, l'utente: "carcere e cose così", "strutture più grandi e
// di differenti grandezze") ----------
// Prima il ladro preso dalla polizia spariva. Ora la volante, se c'è un carcere con posto raggiungibile per strada, ce lo
// porta (senza sirena) e poi torna alla stazione; il ladro resta dentro per la pena (JAIL.sentence secondi di gioco, il
// doppio con un tribunale che lavora). Senza carcere (o pieno) il ladro torna libero: justiceState().free sale e i furti
// diventano più frequenti (crimeMul, chiamata da crimeTick in city.js); un ladro libero "si calma" ogni JAIL.freeDecay s.
// Il tribunale con i giudici al lavoro taglia i furti di tutta la città (courtCut) e raddoppia le pene; le case entro il suo
// raggio sono un po' più contente. Le case vicine al carcere sono un po' meno contente (civicHappy in civic.js).
// Disegni: carcere 5x4 (muro di cinta con le torrette di guardia e il filo spinato, due blocchi delle celle, cortile col
// campo da basket e i detenuti in arancione, laboratorio, palazzina d'ingresso con la scritta, cancello dei mezzi,
// parcheggio con il cellulare), tribunale 3x2 (palazzo di pietra con il portico a sei colonne, il frontone con la
// bilancia, la cupola, la scritta, le bandiere e la statua). Si seguono le regole di docs/come-disegnare-edifici.md.

const JAIL = { cap: 40, sentence: 900, courtMul: 2, near: 6, unhappy: -3, freeMul: 0.1, freeMax: 0.5, freeDecay: 240,
  courtCut: 0.8, court: { radius: 16, happy: 2 } };

function justiceState() {
  if (!game.justice || game.justice.map !== game.map) game.justice = { map: game.map, free: 0, decay: JAIL.freeDecay, jailed: 0, released: 0, tip: false };
  return game.justice;
}
const prisonCap = b => Math.round(JAIL.cap * Math.min(1, staffOf(b)));
function courtWorks() { for (const b of game.buildings.values()) if (b.kind === 'court' && !b.build && (b.workers || 0) > 0) return true; return false; }
function jailSentence() { return JAIL.sentence * (courtWorks() ? JAIL.courtMul : 1); }
// i ladri liberati rubano ancora; il tribunale taglia i furti
function crimeMul() { const J = justiceState(); return (1 + Math.min(JAIL.freeMax, J.free * JAIL.freeMul)) * (courtWorks() ? JAIL.courtCut : 1); }

// la volante ha preso il ladro (city.js commitTheft): se c'è un carcere con posto lo porta lì e restituisce true
function jailTake(cop, route, t) {
  const J = justiceState();
  const end = route.slice(-1);
  const list = [...game.buildings.values()].filter(b => b.kind === 'prison' && !b.build && (b.inmates || []).length + (b._coming || 0) < prisonCap(b))
    .sort((a, b) => distHome(a, t) - distHome(b, t));
  for (const p of list) {
    const go = findRoute(end, accessTiles(p));
    if (!go) continue;
    p._coming = (p._coming || 0) + 1;
    const back = () => {
      const st = game.buildings.get(cop.id), r2 = st && findRoute(go.slice(-1), accessTiles(st));
      if (r2) spawnVehicle({ kind: 'police', from: cop.id, tiles: r2, pts: routePoints(r2, false), speed: POLICE.carSpeed * 0.7, color: '#f4f4f4', calm: true, arrive() {}, cancel() {} });
    };
    spawnVehicle({ kind: 'police', from: cop.id, tiles: go, pts: routePoints(go, false), speed: POLICE.carSpeed * 0.8, color: '#f4f4f4', calm: true, prisoner: true,
      arrive() {
        const pb = game.buildings.get(p.id);
        if (pb) { pb._coming = Math.max(0, (pb._coming || 1) - 1); (pb.inmates || (pb.inmates = [])).push(jailSentence()); J.jailed++; }
        else J.free++;
        back();
      },
      cancel() { const pb = game.buildings.get(p.id); if (pb) pb._coming = Math.max(0, (pb._coming || 1) - 1); J.free++; } });
    toast(TR('Ladro arrestato vicino a {name}: la volante lo porta in carcere.', { name: buildingLabel(t) }), null, 'ok');
    return true;
  }
  J.free++;
  if (!J.tip && game.population >= 60) {   // la prima volta si dice perché serve il carcere
    J.tip = true;
    toast(list.length || [...game.buildings.values()].some(b => b.kind === 'prison')
      ? TR('Il carcere è pieno o non si raggiunge: il ladro tornerà libero e ruberà ancora.')
      : TR('Senza un carcere i ladri arrestati tornano liberi e rubano ancora. Il carcere si sblocca nei Progressi.'), 6000);
  }
  return false;
}

function justiceTick(dt) {
  const J = justiceState();
  if ((J.decay -= dt) <= 0) { J.decay = JAIL.freeDecay; if (J.free > 0) J.free--; }
  for (const b of game.buildings.values()) if (b.kind === 'prison' && b.inmates && b.inmates.length) {
    const n0 = b.inmates.length;
    for (let i = 0; i < n0; i++) b.inmates[i] -= dt;
    b.inmates = b.inmates.filter(s => s > 0);
    if (b.inmates.length < n0) J.released += n0 - b.inmates.length;
  }
}

function prisonSection(box, b) {
  const J = justiceState();
  box.appendChild(liveText('div', 'pnote', () => TR('Detenuti: {n} su {c} posti.', { n: (b.inmates || []).length, c: prisonCap(b) })));
  box.appendChild(liveText('div', 'pnote', () => TR('Pena: {m} minuti di gioco ({t}).', { m: Math.round(jailSentence() / 60), t: courtWorks() ? TR('doppia grazie al tribunale') : TR('con un tribunale sarebbe doppia') })));
  box.appendChild(liveText('div', 'pnote', () => TR('Ladri liberi in città: {n} (più sono, più furti).', { n: J.free })));
  box.appendChild(el('div', 'pnote', TR('La polizia porta qui i ladri che arresta. Servono le guardie; le case entro {r} tile sono un po\' meno contente.', { r: JAIL.near })));
}
function courtSection(box, b) {
  box.appendChild(el('div', 'pnote', TR('Con i giudici al lavoro i furti in tutta la città calano del {p}% e le pene in carcere sono doppie.', { p: Math.round((1 - JAIL.courtCut) * 100) })));
  box.appendChild(el('div', 'pnote', TR('Le case entro {r} tile si sentono più sicure (+{h}).', { r: JAIL.court.radius, h: JAIL.court.happy })));
}

// ============ disegni ============
// finestre strette con le sbarre (celle)
function jailBars(face, list, z0, z1, w = 0.05) {
  return list.map(a => ({ face, a, b: a + w, z0, z1, color: '#3a3f47', paint(c2, P, q) {
    sbFill(c2, q, '#2f343b');
    if (!DETAIL) return;
    for (const t of [0.25, 0.5, 0.75]) aline(c2, P(t, 0.05), P(t, 0.95), '#a8adb4', 1, 0.45);
    aline(c2, P(0, 1), P(1, 1), '#d8d4ca', 1, 0.6);   // davanzale
  } }));
}
// filo spinato in cima a un muro (riquadro B, quota z): spire lungo le facce che si vedono e sopra
function jailWire(B, z) {
  if (!DETAIL) return;
  const alongU = B[2] - B[0] > B[3] - B[1];
  const a = alongU ? B[0] : B[1], b = alongU ? B[2] : B[3], m = alongU ? (B[1] + B[3]) / 2 : (B[0] + B[2]) / 2;
  const P = t => alongU ? agP(t, m, z + 1.4) : agP(m, t, z + 1.4);
  R_C.strokeStyle = 'rgba(70,75,82,0.85)'; R_C.lineWidth = 0.35;
  for (let t = a + 0.03; t < b - 0.02; t += 0.05) { const p = P(t); R_C.beginPath(); R_C.ellipse(p[0], p[1], 0.9, 0.9, 0, 0, Math.PI * 2); R_C.stroke(); }
  for (const s of [-1, 1]) { const q0 = alongU ? agP(a, m + s * 0.02, z) : agP(m + s * 0.02, a, z), q1 = alongU ? agP(b, m + s * 0.02, z) : agP(m + s * 0.02, b, z); aline(R_C, [q0[0], q0[1] - 0.6], [q1[0], q1[1] - 0.6], '#5a5f67', 1, 0.4); }
}
// detenuto in tuta arancione, in piedi (h = altezza in px)
function jailPerson(p, k, col = '#f08a24', h = 4.6) {
  const c = R_C, bob = Math.abs(Math.sin(animT * 4 + k)) * 0.3;
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p[0], p[1], 1.2, 0.5, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = shadeC(col, -0.2); c.fillRect(p[0] - 0.7, p[1] - h * 0.45 - bob, 0.55, h * 0.45); c.fillRect(p[0] + 0.15, p[1] - h * 0.45 - bob, 0.55, h * 0.45);
  c.fillStyle = col; c.fillRect(p[0] - 0.9, p[1] - h * 0.85 - bob, 1.8, h * 0.45);
  c.fillStyle = '#e8b48a'; c.beginPath(); c.arc(p[0], p[1] - h - 0.2 - bob, 0.65, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3a2a20'; c.fillRect(p[0] - 0.6, p[1] - h - 0.9 - bob, 1.2, 0.45);
}

function drawPrison(c, ax, ay, base, r, inmates) { withRotRect(5, 4, () => drawPrison54(c, ax, ay, base, r, inmates || 0)); }
function drawPrison54(c, ax, ay, base, r, inmates) {
  agSet(c, ax, ay, base, r);
  const WALL = hflat('#cfcabf', '#a9a498', '#dedad0'), CELL = hflat('#d9d3c5', '#b3ad9f', '#c4bfb3'), DARK = hflat('#6a6f77', '#4f545b', '#7a7f87');
  const TOWER = hflat('#c6c1b5', '#a09b8f', '#d6d2c8'), ADMIN = hflat('#e4ded0', '#beb7a8', '#d2ccbe');
  const BLUE = '#2f4f86';
  // terreno: prato, cortile di cemento, piazzale d'asfalto davanti, vialetto d'ingresso
  groundRect(c, ax, ay, base, [0.03, 0.03, 4.97, 3.97], r, '#8fae6a');
  groundRect(c, ax, ay, base, [0.25, 0.3, 4.75, 2.95], r, '#c8c3b6');
  groundRect(c, ax, ay, base, [0.12, 3.08, 4.88, 3.95], r, '#7d8187');
  groundRect(c, ax, ay, base, [2.22, 3.4, 2.78, 3.97], r, '#cfcabe');
  groundRect(c, ax, ay, base, [0.6, 1.5, 1.85, 2.7], r, '#b0705a');   // campo da basket di cemento rosso
  groundRect(c, ax, ay, base, [1.95, 1.5, 3.4, 2.72], r, '#9cb37a');  // prato dell'ora d'aria
  if (DETAIL) {
    const L = (pts, col, w, cl) => groundLine(c, ax, ay, base, r, pts, col, w, cl);
    L([[0.62, 1.52], [1.83, 1.52], [1.83, 2.68], [0.62, 2.68]], 'rgba(255,255,255,0.75)', 0.6, true);
    L([[1.22, 1.52], [1.22, 2.68]], 'rgba(255,255,255,0.75)', 0.5);
    L(ellipsePts(1.22, 2.1, 0.18, 0.18, 20), 'rgba(255,255,255,0.75)', 0.5, true);
    L(ellipsePts(1.97, 2.12, 0.34, 0.3, 20).filter(q => q[0] <= 1.84), 'rgba(255,255,255,0.7)', 0.5);
    L(ellipsePts(2.68, 2.1, 0.62, 0.46, 32), 'rgba(170,150,120,0.75)', 1.4, true);   // sentiero dell'ora d'aria
    for (let k = 0; k < 7; k++) L([[0.22 + k * 0.17, 3.15], [0.22 + k * 0.17, 3.55]], 'rgba(255,255,255,0.7)', 0.5);   // posti auto
    L([[3.78, 3.05], [3.78, 3.95]], 'rgba(245,200,60,0.8)', 0.5); L([[4.22, 3.05], [4.22, 3.95]], 'rgba(245,200,60,0.8)', 0.5);
    L([[3.78, 3.0], [4.22, 3.0]], 'rgba(245,200,60,0.9)', 0.8);
  }
  // pezzi
  const wall = (B, h = 11) => ({ box: B, h, col: WALL, doors: B[2] - B[0] > B[3] - B[1]
    ? ['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: h - 1.3, z1: h - 0.6, color: '#b5b0a4' }))
    : ['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: h - 1.3, z1: h - 0.6, color: '#b5b0a4' })),
    after(bx, top) { jailWire(B, h); } });
  const tower = (u, v, k) => ({ group: [
    { box: [u - 0.15, v - 0.15, u + 0.15, v + 0.15], h: 20, col: TOWER, doors: [
      ...['+v', '-v'].map(face => ({ face, a: u - 0.04, b: u + 0.04, z0: 10, z1: 13, color: '#2f343b' })),
      ...['+u', '-u'].map(face => ({ face, a: v - 0.04, b: v + 0.04, z0: 10, z1: 13, color: '#2f343b' }))] },
    { box: [u - 0.19, v - 0.19, u + 0.19, v + 0.19], h: 0.9, z: 20, col: DARK },   // ballatoio
    { box: [u - 0.16, v - 0.16, u + 0.16, v + 0.16], h: 5, z: 20.9, col: hflat('#3a3f47', '#2f343b', '#5a5f67'), doors: [
      ...['+v', '-v'].map(face => ({ face, a: u - 0.13, b: u + 0.13, z0: 0.8, z1: 4.2, color: '#9fd3e8', paint(c2, P, q) {
        sbFill(c2, q, '#a9cfe0'); winGlow(c2, q, true);
        if (DETAIL) { aline(c2, P(0.5, 0), P(0.5, 1), '#3a3f47', 1, 0.5); jailPerson(P(0.3, 0.05), k, BLUE, 2.6); }
      } })),
      ...['+u', '-u'].map(face => ({ face, a: v - 0.13, b: v + 0.13, z0: 0.8, z1: 4.2, color: '#9fd3e8', paint(c2, P, q) { sbFill(c2, q, '#a9cfe0'); winGlow(c2, q, true); if (DETAIL) aline(c2, P(0.5, 0), P(0.5, 1), '#3a3f47', 1, 0.5); } }))] },
    { box: [u - 0.21, v - 0.21, u + 0.21, v + 0.21], h: 1, z: 25.9, col: DARK, after(bx, top) {
      if (!DETAIL) return;
      const p = agP(u, v, 27);   // faro di ricerca sul tetto
      R_C.fillStyle = '#4a4f57'; R_C.fillRect(p[0] - 1, p[1] - 1.8, 2, 1.8); R_C.fillStyle = '#fff3b0'; R_C.fillRect(p[0] - 0.7, p[1] - 1.5, 1.4, 0.8);
      enLn(p, [p[0], p[1] - 3.6], '#5a5f67', 0.35);   // antenna
    } },
  ] });
  const cellBlock = (B, name) => ({ group: [
    { box: B, h: 24, col: CELL, doors: [
      ...jailBars('+v', [0.1, 0.27, 0.44, 0.61, 0.78, 0.95, 1.12, 1.29, 1.46, 1.63].map(t => B[0] + t).filter(t => t < B[2] - 0.08), 3, 6.5),
      ...jailBars('+v', [0.1, 0.27, 0.44, 0.61, 0.78, 0.95, 1.12, 1.29, 1.46, 1.63].map(t => B[0] + t).filter(t => t < B[2] - 0.08), 10, 13.5),
      ...jailBars('+v', [0.1, 0.27, 0.44, 0.61, 0.78, 0.95, 1.12, 1.29, 1.46, 1.63].map(t => B[0] + t).filter(t => t < B[2] - 0.08), 17, 20.5),
      ...jailBars('-v', [0.18, 0.5, 0.82, 1.14, 1.46].map(t => B[0] + t).filter(t => t < B[2] - 0.08), 10, 13.5),
      ...['+u', '-u'].flatMap(face => [...jailBars(face, [B[1] + 0.12, B[1] + 0.36, B[1] + 0.6], 3, 6.5), ...jailBars(face, [B[1] + 0.12, B[1] + 0.36, B[1] + 0.6], 10, 13.5), ...jailBars(face, [B[1] + 0.12, B[1] + 0.36, B[1] + 0.6], 17, 20.5)]),
      ...['+v', '-v'].flatMap(face => [8, 15].map(z => ({ face, a: B[0], b: B[2], z0: z, z1: z + 0.7, color: '#bdb6a6' }))),
      ...['+u', '-u'].flatMap(face => [8, 15].map(z => ({ face, a: B[1], b: B[3], z0: z, z1: z + 0.7, color: '#bdb6a6' }))),
      ...['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: 22, z1: 23.2, color: BLUE })),
      ...['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: 22, z1: 23.2, color: BLUE }))],
      after(bx, top) {
        agFlatRoof(B, top, '#8d9198', '#e4e0d6');
        if (DETAIL && sbSeen('+v')) { const m = (B[0] + B[2]) / 2; lsQuad('+v', B, m - 0.05, m + 0.05, 0, 7.4, '#5a5f67'); lsQuad('+v', B, m - 0.04, m + 0.04, 0, 6.8, '#3a3f47'); }   // porta di ferro
        if (DETAIL && sbSeen('+v')) { const m = (B[0] + B[2]) / 2; lsQuad('+v', B, m - 0.06, m + 0.06, 7.8, 9.6, '#f4f1e8'); lsLetters('+v', B, m - 0.045, m + 0.045, 8.7, 1.2, name, '#2f4f86'); }
      } },
    { box: [B[0] + 0.25, B[1] + 0.2, B[0] + 0.55, B[1] + 0.45], z: 24, h: 3.5, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2') },   // condizionatori e sfiati sul tetto
    { box: [B[2] - 0.5, B[1] + 0.3, B[2] - 0.3, B[1] + 0.5], z: 24, h: 2.5, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2'), after(bx, top) { if (DETAIL) { const p = agP(B[2] - 0.4, B[1] + 0.4, (top - SB_B) * STEP); R_C.strokeStyle = '#6a7078'; R_C.lineWidth = 0.4; R_C.beginPath(); R_C.ellipse(p[0], p[1], 1.6, 0.8, 0, 0, Math.PI * 2); R_C.stroke(); } } },
  ] });
  const AD = [1.7, 2.72, 3.3, 3.42];   // palazzina d'ingresso, a cavallo del muro
  const word = lsWord('prison');
  const yard = { box: [1.95, 1.55, 3.4, 2.7], h: 5, draw() {   // detenuti nell'ora d'aria: camminano piano sul sentiero
    if (!DETAIL) return;
    animSeen = true;
    const n = Math.min(6, inmates);
    const list = [];
    for (let k = 0; k < n; k++) { const a = animT * 0.12 + k * Math.PI * 2 / Math.max(3, n); list.push([2.68 + Math.cos(a) * 0.6, 2.1 + Math.sin(a) * 0.44, k]); }
    list.sort((a, b) => agP(a[0], a[1], 0)[1] - agP(b[0], b[1], 0)[1]);
    for (const [u, v, k] of list) jailPerson(agP(u, v, 0), k);
  } };
  const hoop = (u, v, dir) => ({ box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 10, draw() {
    const p = agP(u, v, 0), t = agP(u, v, 9);
    enLn(p, t, '#5a5f67', 0.6);
    const q = agP(u + dir * 0.06, v, 9);
    R_C.fillStyle = '#f4f4f0'; R_C.fillRect(q[0] - 1.3, q[1] - 2.6, 2.6, 2.2);
    R_C.strokeStyle = '#e0453a'; R_C.lineWidth = 0.4; R_C.strokeRect(q[0] - 0.6, q[1] - 1.8, 1.2, 1);
    const ring = agP(u + dir * 0.1, v, 7.6); R_C.strokeStyle = '#f08a24'; R_C.lineWidth = 0.5; R_C.beginPath(); R_C.ellipse(ring[0], ring[1], 1, 0.45, 0, 0, Math.PI * 2); R_C.stroke();
  } });
  drawParts2(c, ax, ay, base, r, [
    // muro di cinta (le torrette negli angoli; davanti la palazzina e il cancello dei mezzi)
    wall([0.41, 0.26, 4.59, 0.34]),
    wall([0.21, 0.46, 0.29, 2.79]), wall([4.71, 0.46, 4.79, 2.79]),
    wall([0.41, 2.91, 1.7, 2.99]), wall([3.3, 2.91, 3.75, 2.99]), wall([4.25, 2.91, 4.59, 2.99]),
    { box: [3.75, 2.92, 4.25, 2.98], h: 9.5, col: hflat('#8a9098', '#6f757c', '#a9aeb4'), after() {   // cancello scorrevole dei mezzi
      if (!DETAIL) return;
      for (const f of ['+v', '-v']) if (sbSeen(f)) { const B = [3.75, 2.92, 4.25, 2.98]; for (let t = 3.79; t < 4.24; t += 0.06) aline(R_C, agFacePt(f, B, t, 0.3), agFacePt(f, B, t, 9.2), '#5a5f67', 1, 0.5); for (const z of [1, 9]) lsQuad(f, B, 3.75, 4.25, z - 0.4, z + 0.4, '#f2c230'); }
    } },
    tower(0.27, 0.32, 1), tower(4.73, 0.32, 2), tower(0.27, 2.93, 3), tower(4.73, 2.93, 4),
    // blocchi delle celle e corridoio
    cellBlock([0.5, 0.48, 2.3, 1.32], 'A'), cellBlock([2.7, 0.48, 4.5, 1.32], 'B'),
    { box: [2.3, 0.7, 2.7, 1.1], h: 13, col: CELL, doors: [...jailBars('+v', [2.38, 2.57], 5, 9), ...jailBars('-v', [2.47], 5, 9)], after(bx, top) { agFlatRoof([2.3, 0.7, 2.7, 1.1], top, '#8d9198', '#e4e0d6'); } },
    // laboratorio e mensa
    { box: [3.6, 1.55, 4.5, 2.62], h: 12, col: hflat('#cdd3d9', '#a7aeb6', '#b9c0c7'), doors: [
      { face: '-u', a: 1.9, b: 2.2, z1: 7, color: '#5a5f67', paint(c2, P, q) { sbFill(c2, q, '#5a5f67'); if (DETAIL) for (let k = 1; k < 7; k++) aline(c2, P(0, k / 7), P(1, k / 7), '#3f444b', 1, 0.5); } },
      ...jailBars('-u', [1.7, 2.35], 3, 6.5, 0.08), ...jailBars('+v', [3.75, 3.95, 4.15, 4.35], 3, 6.5, 0.08),
      ...jailBars('-v', [3.8, 4.2], 3, 6.5, 0.08), ...jailBars('+u', [1.75, 2.05, 2.35], 3, 6.5, 0.08),
      ...['+v', '-v'].map(face => ({ face, a: 3.6, b: 4.5, z0: 9.5, z1: 10.5, color: BLUE })), ...['+u', '-u'].map(face => ({ face, a: 1.55, b: 2.62, z0: 9.5, z1: 10.5, color: BLUE }))],
      after(bx, top) {
        agFlatRoof([3.6, 1.55, 4.5, 2.62], top, '#8d9198', '#e4e0d6');
        agSkylight(3.75, 1.75, 4.35, 1.95, top); agSkylight(3.75, 2.2, 4.35, 2.4, top);
      } },
    // cortile: canestro, panchine, detenuti
    hoop(0.66, 2.1, 1), hoop(1.79, 2.1, -1),
    bench(2.0, 2.72, true), bench(3.3, 1.62, true),
    yard,
    // palazzina d'ingresso con la scritta, lo stemma e il portone
    { group: [
      { box: AD, h: 18, col: ADMIN, doors: [
        { face: '+v', a: 2.36, b: 2.64, z1: 8, color: '#5a5f67', door: true, lamp: false, paint(c2, P, q) {
          sbFill(c2, q, '#3a3f47'); sbFill(c2, [P(0.08, 0), P(0.92, 0), P(0.92, 0.82), P(0.08, 0.82)], '#8fb7cf');
          winGlow(c2, [P(0.08, 0), P(0.92, 0), P(0.92, 0.82), P(0.08, 0.82)], true);
          if (DETAIL) { aline(c2, P(0.5, 0), P(0.5, 0.82), '#3a3f47', 1, 0.6); aline(c2, P(0.15, 0.75), P(0.3, 0.2), 'rgba(255,255,255,0.4)', 1, 0.5); }
        } },
        ...agWins('+v', [1.82, 2.06, 2.82, 3.06], 3, 7, 0.14, '#7d93a6'), ...agWins('+v', [1.82, 2.06, 2.82, 3.06], 11, 15, 0.14, '#7d93a6'),
        ...agWins('-v', [1.9, 2.2, 2.6, 2.9], 11, 15, 0.14, '#7d93a6'),
        ...['+u', '-u'].flatMap(face => [...agWins(face, [2.95, 3.18], 3, 7, 0.12, '#7d93a6'), ...agWins(face, [2.95, 3.18], 11, 15, 0.12, '#7d93a6')]),
        ...['+v', '-v'].map(face => ({ face, a: AD[0], b: AD[2], z0: 15.8, z1: 17.4, color: BLUE })), ...['+u', '-u'].map(face => ({ face, a: AD[1], b: AD[3], z0: 15.8, z1: 17.4, color: BLUE }))],
        after(bx, top) {
          agFlatRoof(AD, top, '#9aa1a9', '#efeae0');
          if (!DETAIL || !sbSeen('+v')) return;
          lsQuad('+v', AD, 2.5 - word.length * 0.055, 2.5 + word.length * 0.055, 8.8, 10.8, '#f4f1e8');
          lsLetters('+v', AD, 2.5 - word.length * 0.045, 2.5 + word.length * 0.045, 9.8, 1.5, word, BLUE);
          sbOnFace(R_C, 'v', 2.5, AD[3], SB_B + 13 / STEP, 1, cc => {   // stemma: scudo blu con la stella
            cc.fillStyle = '#d4af37'; cc.beginPath(); cc.moveTo(-1.6, -1.6); cc.lineTo(1.6, -1.6); cc.lineTo(1.6, 0.4); cc.quadraticCurveTo(0, 2.2, 0, 2.2); cc.quadraticCurveTo(0, 2.2, -1.6, 0.4); cc.closePath(); cc.fill();
            cc.fillStyle = BLUE; cc.beginPath(); cc.moveTo(-1.2, -1.2); cc.lineTo(1.2, -1.2); cc.lineTo(1.2, 0.3); cc.lineTo(0, 1.6); cc.lineTo(-1.2, 0.3); cc.closePath(); cc.fill();
            cc.fillStyle = '#f4f1e8'; cc.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.35 : 0.8; cc.lineTo(Math.cos(a) * rr, -0.1 + Math.sin(a) * rr); } cc.closePath(); cc.fill();
          });
        } },
    ] },
    { box: [2.25, 3.42, 2.75, 3.62], z: 8.5, h: 0.8, col: hflat('#2f4f86', '#24406c', '#3a5f9c') },   // pensilina dell'ingresso (fuori dal gruppo: girata la copre la palazzina)
    // piazzale: cellulare, auto, bandiere, lampioni, sbarra
    agVehicle('van', 4.0, 3.55, true, '#f4f4f4', 0.16),
    agVehicle('car', 0.3, 3.36, true), agVehicle('car', 0.64, 3.36, true), agVehicle('car', 0.98, 3.36, true), agVehicle('car', 1.32, 3.36, true),
    pbFlag(1.55, 3.62, 20, ['#2f55a8', '#f2c230']), pbFlag(3.45, 3.62, 20, ['#2f55a8', '#f2c230']),
    agLamp(0.12, 3.9), agLamp(3.62, 3.9), agLamp(4.88, 3.9),
    svBush(1.95, 3.78, 0.1), svBush(3.05, 3.78, 0.1),
  ]);
}

// ============ Tribunale 3x2 ============
function drawCourt(c, ax, ay, base, r) { withRotRect(3, 2, () => drawCourt32(c, ax, ay, base, r)); }
function drawCourt32(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const STONE = hflat('#ece4d2', '#c9bfa8', '#e0d7c2'), STONE2 = hflat('#ddd3bd', '#b9ae96', '#d3c9b2'), GOLD = '#c9a44a';
  groundRect(c, ax, ay, base, [0.03, 0.03, 2.97, 1.97], r, '#d6cfbf');
  groundRect(c, ax, ay, base, [0.08, 1.62, 2.92, 1.95], r, '#e4dccb');
  if (DETAIL) for (let k = 1; k < 5; k++) groundLine(c, ax, ay, base, r, [[0.08, 1.62 + k * 0.066], [2.92, 1.62 + k * 0.066]], 'rgba(150,140,120,0.3)', 0.5);
  const B = [0.26, 0.24, 2.74, 1.24], H = 30, word = lsWord('court');
  const cols = [0.82, 1.09, 1.36, 1.64, 1.91, 2.18];
  const column = u => ({ box: [u - 0.045, 1.42, u + 0.045, 1.51], z: 3, h: 20, cyl: true, col: { l: '#f4eedf', r: '#d6cdb7', t: '#efe8d6' }, after() {
    if (!DETAIL) return;
    const p = agP(u, 1.465, 3), q = agP(u, 1.465, 23);
    R_C.fillStyle = '#e8e0cc'; R_C.fillRect(p[0] - 2, p[1] - 1, 4, 1); R_C.fillRect(q[0] - 2, q[1] - 0.2, 4, 1);   // base e capitello
    for (const k of [-0.6, 0.6]) aline(R_C, [p[0] + k, p[1] - 1], [q[0] + k, q[1] + 0.8], 'rgba(150,135,110,0.45)', 1, 0.35);   // scanalature
  } });
  drawParts2(c, ax, ay, base, r, [
    // palazzo: piano terra bugnato, finestre alte ad arco, cornicione, attico; sul tetto la cupola
    { group: [
      { box: B, h: H, col: STONE2, doors: [
        ...[0.45, 0.7, 2.3, 2.55].map(a => ({ face: '+v', a: a - 0.07, b: a + 0.07, z0: 3, z1: 11, color: '#8fb7cf', paint: lsArch() })),
        ...[0.45, 0.7, 2.3, 2.55].map(a => ({ face: '+v', a: a - 0.07, b: a + 0.07, z0: 15, z1: 24, color: '#8fb7cf', paint: lsArch() })),
        ...[0.5, 0.85, 1.2, 1.55, 1.9, 2.25].map(a => ({ face: '-v', a: a - 0.07, b: a + 0.07, z0: 15, z1: 24, color: '#8fb7cf', paint: lsArch() })),
        ...[0.5, 0.85, 1.2, 1.55, 1.9, 2.25].map(a => ({ face: '-v', a: a - 0.07, b: a + 0.07, z0: 3, z1: 11, color: '#8fb7cf', paint: lsArch() })),
        ...['+u', '-u'].flatMap(face => [0.48, 0.74, 1.0].flatMap(a => [{ face, a: a - 0.07, b: a + 0.07, z0: 3, z1: 11, color: '#8fb7cf', paint: lsArch() }, { face, a: a - 0.07, b: a + 0.07, z0: 15, z1: 24, color: '#8fb7cf', paint: lsArch() }])),
        { face: '+v', a: 1.32, b: 1.68, z0: 3, z1: 15, color: '#5a3a22', door: true, lamp: false, paint(c2, P, q) {   // portone di legno con l'arco
          sbFill(c2, q, '#4a2e1c');
          if (!DETAIL) return;
          aline(c2, P(0.5, 0), P(0.5, 0.85), '#2e1c10', 1, 0.6);
          for (const t of [0.25, 0.75]) for (const z of [0.25, 0.55]) sbFill(c2, [P(t - 0.15, z), P(t + 0.15, z), P(t + 0.15, z + 0.22), P(t - 0.15, z + 0.22)], '#5e3a24');
          c2.fillStyle = '#d4af37'; const h1 = P(0.44, 0.45), h2 = P(0.56, 0.45); c2.fillRect(h1[0] - 0.3, h1[1] - 0.3, 0.6, 0.6); c2.fillRect(h2[0] - 0.3, h2[1] - 0.3, 0.6, 0.6);
        } },
        ...['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: 12.6, z1: 13.8, color: '#cfc4ab' })),
        ...['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: 12.6, z1: 13.8, color: '#cfc4ab' })),
        ...['+v', '-v'].map(face => ({ face, a: B[0], b: B[2], z0: 26.5, z1: 28.6, color: '#d9cfb8' })),
        ...['+u', '-u'].map(face => ({ face, a: B[1], b: B[3], z0: 26.5, z1: 28.6, color: '#d9cfb8' }))],
        after(bx, top) {
          agFlatRoof(B, top, '#a9a294', '#efe7d4');
          if (!DETAIL) return;
          for (const f of ['+v', '-v', '+u', '-u']) if (sbSeen(f)) {
            const [a, b] = agFaceSpan(f, B);
            for (let z = 2.3; z < 12.4; z += 2.05) aline(R_C, agFacePt(f, B, a, z), agFacePt(f, B, b, z), 'rgba(120,100,70,0.3)', 1, 0.45);   // bugnato
            for (const t of [a + 0.03, b - 0.03]) lsQuad(f, B, t - 0.03, t + 0.03, 13.8, 26.5, '#efe7d4');   // lesene d'angolo
            for (let t = a + 0.04; t < b - 0.02; t += 0.07) enLn(agFacePt(f, B, t, H), agFacePt(f, B, t, H + 2.2), '#efe7d4', 0.5);   // balaustra
            enLn(agFacePt(f, B, a, H + 2.2), agFacePt(f, B, b, H + 2.2), '#efe7d4', 0.7);
          }
        } },
      // tamburo e cupola di rame con la lanterna
      { box: [1.18, 0.42, 1.82, 1.02], z: H, h: 7, cyl: true, col: { l: '#e6dcc5', r: '#c3b89e', t: '#d9cfb8' }, doors: [], after(bx, top) {
        if (DETAIL) for (let k = 0; k < 8; k++) { const a = Math.PI * (0.05 + k * 0.12), p = agP(1.5 + Math.cos(a) * 0.32, 0.72 + Math.sin(a) * 0.3, H + 2), q = agP(1.5 + Math.cos(a) * 0.32, 0.72 + Math.sin(a) * 0.3, H + 5.5); if (p[1] > agP(1.5, 0.72, H + 2)[1]) enLn(p, q, '#7d93a6', 0.9); }
        agDome([1.18, 0.42, 1.82, 1.02], top, '#5f9e8a', 8);
        if (!DETAIL) return;
        const p = agP(1.5, 0.72, H + 7), tip = [p[0], p[1] - 8 - 0.32 * TW * 0.7071 * TH / TW];
        R_C.fillStyle = '#e6dcc5'; R_C.fillRect(tip[0] - 1.2, tip[1] - 2.6, 2.4, 2.6);
        R_C.fillStyle = '#5f9e8a'; R_C.beginPath(); R_C.moveTo(tip[0] - 1.5, tip[1] - 2.6); R_C.lineTo(tip[0] + 1.5, tip[1] - 2.6); R_C.lineTo(tip[0], tip[1] - 4.6); R_C.closePath(); R_C.fill();
        R_C.fillStyle = '#d4af37'; R_C.beginPath(); R_C.arc(tip[0], tip[1] - 5.2, 0.6, 0, Math.PI * 2); R_C.fill();
      } },
    ] },
    // scalinata del portico
    { group: [
      { box: [0.7, 1.24, 2.3, 1.6], h: 1, col: STONE },
      { box: [0.72, 1.24, 2.28, 1.56], z: 1, h: 1, col: STONE },
      { box: [0.74, 1.24, 2.26, 1.53], z: 2, h: 1, col: STONE },
    ] },
    ...cols.map(column),
    // trabeazione con la scritta e frontone con la bilancia della giustizia
    { group: [
      { box: [0.72, 1.24, 2.28, 1.56], z: 23, h: 4, col: STONE, after() {
        if (!DETAIL || !sbSeen('+v')) return;
        lsQuad('+v', [0.72, 1.24, 2.28, 1.56], 1.5 - word.length * 0.065, 1.5 + word.length * 0.065, 23.8, 26.4, '#e6dcc5');
        lsLetters('+v', [0.72, 1.24, 2.28, 1.56], 1.5 - word.length * 0.055, 1.5 + word.length * 0.055, 25.1, 1.6, word, '#8a6d2a');
      } },
      { box: [0.7, 1.24, 2.3, 1.58], z: 27, h: 1, col: STONE, roof: { rh: 8, cross: true, back: '#b9ae96', roof: '#9c8f74', gable: '#ece4d2' }, after() {
        if (!DETAIL || !sbSeen('+v')) return;
        sbOnFace(R_C, 'v', 1.5, 1.58, SB_B + 30.6 / STEP, 1, cc => {   // bilancia dorata
          cc.strokeStyle = GOLD; cc.fillStyle = GOLD; cc.lineWidth = 0.45;
          cc.beginPath(); cc.moveTo(0, -2.6); cc.lineTo(0, 1.6); cc.moveTo(-2.4, -1.8); cc.lineTo(2.4, -1.8); cc.stroke();
          cc.fillRect(-1, 1.4, 2, 0.5);
          for (const s of [-1, 1]) { cc.beginPath(); cc.moveTo(s * 2.4, -1.8); cc.lineTo(s * 1.7, 0); cc.moveTo(s * 2.4, -1.8); cc.lineTo(s * 3.1, 0); cc.stroke(); cc.beginPath(); cc.ellipse(s * 2.4, 0.1, 0.9, 0.35, 0, 0, Math.PI); cc.fill(); }
          cc.beginPath(); cc.arc(0, -2.8, 0.4, 0, Math.PI * 2); cc.fill();
        });
      } },
    ] },
    // statua della giustizia, bandiere, lampioni, aiuole, panchine
    statue(c, ax, ay, 0.32, 1.78), statue(c, ax, ay, 2.68, 1.78),
    pbFlag(0.55, 1.66, 22, ['#2f55a8', '#f2c230']), pbFlag(2.45, 1.66, 22, ['#2f55a8', '#f2c230']),
    agLamp(1.0, 1.85, 13), agLamp(2.0, 1.85, 13),
    bench(1.5, 1.9, true),
    svBush(0.12, 1.3, 0.09), svBush(2.88, 1.3, 0.09), svBush(0.12, 0.5, 0.09), svBush(2.88, 0.5, 0.09),
  ]);
}
