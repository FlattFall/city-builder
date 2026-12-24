// ---------- Ricerca (research.js, 0.66.0, 24/12, quinto gruppo della lista dell'utente dopo il confronto con
// Cities: Skylines II: "ricerca: radiotelescopio, centro di ricerca geologica, acceleratore di particelle") ----------
// Tre centri di ricerca, uno solo per città ciascuno (`unique`). Ci lavora solo chi ha fatto l'università (EDU_WORK in
// healthedu.js: stesse regole degli uffici). Un centro LAVORA (rsWhy null) con almeno metà dei ricercatori di base e la
// corrente; mentre lavora costa `upkeep` € al minuto (voce 'research' della finestra Produzione) e la ricerca avanza:
// b.rp (secondi di ricerca, salvato) sale di rsSpeed(b) al secondo e ogni `every` secondi c'è una SCOPERTA con il suo
// premio (voce 'grants'), un messaggio verde e il nome nel pannello (b.found, b.earned, b.last salvati).
// RADIOTELESCOPIO (`radioTelescope`, 3x3): vuole silenzio radio. Ogni edificio entro RESEARCH.quiet tile toglie
//   RESEARCH.perBld di segnale (parchi, pali e tralicci no), mai sotto minSignal: la ricerca va in proporzione. Con il
//   telescopio in mano o selezionato si vede la zona. Mentre lavora in città arrivano più turisti (tourismArrive).
// CENTRO DI RICERCA GEOLOGICA (`geoCenter`, 3x2): miniere, pozzi e piattaforme di petrolio e centrali geotermiche
//   rendono di più (rsMineMul), un terremoto danneggia meno edifici (rsQuakeMul in quakeStart) e nella siccità i
//   pozzi dell'acqua perdono la metà (rsWellMul in evWellMul).
// ACCELERATORE DI PARTICELLE (`collider`, 6x6): tanta corrente (use 40), scoperte dal premio grande, gli uffici di
//   tutta la città rendono di più (rsOfficeMul in officeRate) e gli altri due centri fanno ricerca più in fretta.
// Stato in game.research (non salvato: si rifà da solo ogni secondo di gioco). Disegni in research-bld.js.
const RESEARCH = {
  staff: 0.5, bill: 20,
  quiet: 8, perBld: 0.04, minSignal: 0.2,
  radioTelescope: { upkeep: 40, every: 480, prize: 2400, tourists: 1.15 },
  geoCenter: { upkeep: 35, every: 600, prize: 2000, mine: 1.15, quake: 0.6, drought: 0.5 },
  collider: { upkeep: 150, every: 480, prize: 8000, offices: 1.1, speed: 1.5 },
};
const RS_KINDS = { radioTelescope: 1, geoCenter: 1, collider: 1 };
// cosa si scopre (i nomi passano da TR)
const RS_FOUND = {
  radioTelescope: ['una pulsar mai vista', 'un pianeta attorno a un\'altra stella', 'una galassia lontanissima', 'un lampo radio veloce', 'una nube di gas tra le stelle', 'una cometa nuova'],
  geoCenter: ['una falda d\'acqua profonda', 'un nuovo giacimento di minerale', 'una faglia sconosciuta', 'i fossili di un mare antico', 'un cristallo mai catalogato', 'una sorgente calda'],
  collider: ['una particella nuova', 'un nuovo stato della materia', 'un magnete superconduttore migliore', 'una misura da record', 'antimateria tenuta in trappola', 'un decadimento rarissimo'],
};

function rsState() {
  if (!game.research || game.research.map !== game.map) game.research = { map: game.map, tel: 0, geo: 0, col: 0, t: 0, bill: RESEARCH.bill };
  return game.research;
}
function rsOk(b) { return !!b && !b.build && !b.fire && !b.dmg; }
// perché il centro non lavora (null = lavora)
function rsWhy(b) {
  if (!rsOk(b)) return 'off';
  if ((b.workers || 0) < jobsBase(b) * RESEARCH.staff) return 'staff';
  if (!game.freePeople && (b.powered || 0) < 0.5) return 'power';
  return null;
}
// ---- radiotelescopio: silenzio radio ----
// quanti edifici disturbano (b può essere finto: lo strumento in mano)
function rsNoise(b) {
  let n = 0;
  for (const o of game.buildings.values()) {
    if (o === b || (b.id && o.id === b.id)) continue;
    const D = BUILDINGS[o.kind];
    if (!D || D.green || o.kind === 'pole' || o.kind === 'pylon') continue;
    if (distHome(b, o) <= RESEARCH.quiet) n += (o.kind === 'radioMast' || o.kind === 'telecomTower') && typeof TELECOM !== 'undefined' ? TELECOM.noise : 1;   // un'antenna vale come tanti edifici (telecom.js)
  }
  return n;
}
function rsNoiseText(n) { return n === 1 ? TR('un edificio entro {r} tile lo disturba', { r: RESEARCH.quiet }) : n ? TR('{n} edifici entro {r} tile lo disturbano', { n, r: RESEARCH.quiet }) : TR('nessun edificio lo disturba'); }
function rsSignalOf(n) { return Math.max(RESEARCH.minSignal, 1 - n * RESEARCH.perBld); }
// segnale del telescopio (ricordato un secondo di gioco): { n edifici, s 0..1 }
function rsSignal(b) {
  const t = game.simT || 0;
  if (!b._sig || b._sig.map !== game.map || t - b._sig.t >= 1 || t < b._sig.t) { const n = rsNoise(b); b._sig = { t, n, s: rsSignalOf(n), map: game.map }; }
  return b._sig;
}
// quanto corre la ricerca adesso (0 = ferma, 1 = normale)
function rsSpeed(b) {
  if (rsWhy(b)) return 0;
  let k = staffOf(b) * (typeof strikeMul === 'function' ? strikeMul() : 1);
  if (b.kind === 'radioTelescope') k *= rsSignal(b).s;
  if (b.kind !== 'collider' && rsState().col) k *= RESEARCH.collider.speed;
  return k;
}
function rsRefresh() {
  const S = rsState();
  let tel = 0, geo = 0, col = 0;
  for (const b of game.buildings.values()) {
    if (!RS_KINDS[b.kind] || rsWhy(b)) continue;
    if (b.kind === 'radioTelescope') tel = b.id; else if (b.kind === 'geoCenter') geo = b.id; else col = b.id;
  }
  S.tel = tel; S.geo = geo; S.col = col;
}
// effetti sulla città
function rsTourMul() { return rsState().tel ? RESEARCH.radioTelescope.tourists : 1; }
function rsMineMul() { return rsState().geo ? RESEARCH.geoCenter.mine : 1; }
function rsQuakeMul() { return rsState().geo ? RESEARCH.geoCenter.quake : 1; }
function rsWellMul(m) { return rsState().geo ? m + (1 - m) * RESEARCH.geoCenter.drought : m; }
function rsOfficeMul() { return rsState().col ? RESEARCH.collider.offices : 1; }

function rsDiscover(b) {
  const R = RESEARCH[b.kind], L = RS_FOUND[b.kind];
  b.rp = Math.max(0, (b.rp || 0) - R.every);
  let i = Math.floor(Math.random() * L.length);
  if (i === b.last) i = (i + 1) % L.length;   // mai due volte di fila la stessa
  b.last = i; b.found = (b.found || 0) + 1; b.earned = (b.earned || 0) + R.prize;
  game.money += R.prize; noteMoney('grants', R.prize); updateHud();
  toast(TR('{b}: nuova scoperta, {x}! Premio di ricerca: {m}', { b: buildingName(b), x: TR(L[i]), m: money(R.prize) }), 6000, 'ok');
}
function rsTick(dt) {
  const S = rsState();
  if ((S.t -= dt) <= 0) {
    S.t += 1; if (S.t < 0) S.t = 1;
    rsRefresh();
    for (const b of game.buildings.values()) {
      if (!RS_KINDS[b.kind]) continue;
      const k = rsSpeed(b);
      if (!(k > 0)) continue;
      b.rp = (b.rp || 0) + k;
      if (b.rp >= RESEARCH[b.kind].every) rsDiscover(b);
    }
  }
  if ((S.bill -= dt) <= 0) {   // fondi della ricerca
    S.bill += RESEARCH.bill;
    let up = 0;
    if (S.tel) up += RESEARCH.radioTelescope.upkeep;
    if (S.geo) up += RESEARCH.geoCenter.upkeep;
    if (S.col) up += RESEARCH.collider.upkeep;
    if (up) { const cost = Math.round(up * RESEARCH.bill / 60); game.money -= cost; noteMoney('research', -cost); updateHud(); }
  }
}
// ---- pannello ----
function rsSection(box, b) {
  const S = rsState();
  if (RS_KINDS[b.kind]) {
    const R = RESEARCH[b.kind];
    box.appendChild(liveText('div', 'prow', () => {
      const w = rsWhy(b);
      return w === 'staff' ? '⚠ ' + TR('Ricerca ferma: servono almeno {n} ricercatori (ci lavora solo chi ha fatto l\'università).', { n: Math.ceil(jobsBase(b) * RESEARCH.staff) })
        : w === 'power' ? '⚠ ' + TR('Ricerca ferma: i laboratori vogliono la corrente.') : w ? '' : '✓ ' + TR('Ricerca in corso');
    }));
    if (b.kind === 'radioTelescope') {
      box.appendChild(liveText('div', 'prow', () => { const g = rsSignal(b); return TR('Segnale: {p}%', { p: Math.round(g.s * 100) }) + ' · ' + rsNoiseText(g.n); }));
      box.appendChild(bar(() => rsSignal(b).s, 1));
      box.appendChild(el('div', 'pnote', TR('Vuole silenzio radio: ogni edificio entro {r} tile toglie il {p}% di segnale (parchi, pali della luce e tralicci no). Meno segnale, ricerca più lenta.', { r: RESEARCH.quiet, p: Math.round(RESEARCH.perBld * 100) })));
    }
    box.appendChild(el('div', 'plabel', TR('Prossima scoperta')));
    box.appendChild(barWithLabels(() => Math.min(R.every, b.rp || 0), R.every,
      () => { const k = rsSpeed(b); return k > 0 ? TR('fra circa {m} min', { m: Math.max(1, Math.ceil((R.every - (b.rp || 0)) / k / 60)) }) : TR('ferma'); },
      () => TR('premio {m}', { m: money(R.prize) })));
    box.appendChild(liveText('div', 'prow', () => TR('Scoperte: {n} · premi: {m}', { n: b.found || 0, m: money(b.earned || 0) })));
    box.appendChild(liveText('div', 'pnote', () => b.last != null && b.found ? TR('Ultima scoperta: {x}', { x: TR(RS_FOUND[b.kind][b.last]) }) : ''));
    box.appendChild(el('div', 'pnote', b.kind === 'radioTelescope'
      ? TR('Mentre lavora, in città arriva il {n}% di turisti in più.', { n: Math.round((R.tourists - 1) * 100) })
      : b.kind === 'geoCenter'
        ? TR('Mentre lavora: miniere, pozzi di petrolio e centrali geotermiche rendono il {a}% in più, un terremoto danneggia meno edifici e nella siccità i pozzi dell\'acqua perdono la metà.', { a: Math.round((R.mine - 1) * 100) })
        : TR('Mentre lavora: gli uffici di tutta la città rendono il {a}% in più e gli altri centri di ricerca vanno il {b}% più in fretta. Consuma tantissima corrente.', { a: Math.round((R.offices - 1) * 100), b: Math.round((R.speed - 1) * 100) })));
    box.appendChild(el('div', 'pnote', TR('Fondi della ricerca: {m} al minuto mentre lavora. Uno solo per città.', { m: money(R.upkeep) })));
    return;
  }
  // chi riceve l'aiuto lo dice nel suo pannello
  if (b.kind === 'mine' || b.kind === 'oilWell' || b.kind === 'oilPlatform' || b.kind === 'geoPlant')
    box.appendChild(liveText('div', 'pnote', () => S.geo ? '✓ ' + TR('Centro di ricerca geologica: rende il {a}% in più.', { a: Math.round((RESEARCH.geoCenter.mine - 1) * 100) }) : ''));
  else if (b.kind === 'hotel')
    box.appendChild(liveText('div', 'pnote', () => S.tel ? '✓ ' + TR('Radiotelescopio: più turisti in città.') : ''));
  else if (typeof isOffice === 'function' && isOffice(b))
    box.appendChild(liveText('div', 'pnote', () => S.col ? '✓ ' + TR('Acceleratore di particelle: gli uffici rendono il {a}% in più.', { a: Math.round((RESEARCH.collider.offices - 1) * 100) }) : ''));
}

// ---- con il telescopio in mano: il segnale che avrebbe qui (render.js, dopo drawJobPreview) ----
let RS_PV = null;
function drawSignalPreview(c, h) {
  if (!inMap(h.x, h.y)) return;
  const now = performance.now(), key = h.x + ':' + h.y + ':' + game.rotation;
  if (!RS_PV || RS_PV.key !== key || now - RS_PV.t > 250) { const n = rsNoise({ kind: 'radioTelescope', ax: h.x, ay: h.y, rot: game.rotation }); RS_PV = { key, t: now, n, s: rsSignalOf(n) }; }
  const g = RS_PV, text = TR('Segnale: {p}%', { p: Math.round(g.s * 100) }) + ' · ' + rsNoiseText(g.n);
  const z = zoomLevel(), p = iso(h.x, h.y, 1, 1, game.map[h.y][h.x].elev);
  const sx = p[0] * z + Math.round(cam.x), sy = p[1] * z + Math.round(cam.y) + 52;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.font = 'bold 13px monospace';
  const w = c.measureText(text).width + 16;
  c.fillStyle = 'rgba(20,24,40,0.85)'; c.fillRect(sx - w / 2, sy - 11, w, 22);
  c.strokeStyle = g.s >= 0.8 ? '#8dff7a' : g.s >= 0.5 ? '#ffd966' : '#ff7a6a'; c.lineWidth = 2; c.strokeRect(sx - w / 2, sy - 11, w, 22);
  c.fillStyle = '#f4f4f4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, sx, sy + 1);
  c.restore();
}
