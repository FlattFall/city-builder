// ---------- Mappe a colori (mapviews.js, 0.44.0, 19/12, richiesta dell'utente: "Facciamo 1 3 4") ----------
// Il pulsante in alto che prima era "Traffico" ora è "Mappe" (tasto T): apre il riquadro in alto a sinistra con le
// mappe da scegliere e la legenda. Traffico (traffic.js, game.trafficView: strade colorate), Inquinamento
// (pollution.js: colori a terra sotto gli edifici + quelli che inquinano in marrone trasparente), Felicità, Criminalità e Servizi
// (blocchi colorati trasparenti sopra le case, gli edifici della polizia o dei servizi in blu).
// game.mapView = 'power' (0.64.0: carico dei cavi, powergrid.js) | 'pollution' | 'happy' | 'crime' | 'services' (null con il traffico o senza mappa); MV.last =
// l'ultima mappa scelta (il tasto T la riapre). Disegno in drawMapView (render.js, dopo il meteo, come il traffico);
// i colori a terra dell'inquinamento li mette drawPollTile tile per tile (drawNode in render.js).
const MAP_VIEWS = [
  { id: 'traffic', name: 'Traffico' },
  { id: 'power', name: 'Corrente' },
  { id: 'net', name: 'Segnale' },
  { id: 'pollution', name: 'Inquinamento' },
  { id: 'happy', name: 'Felicità' },
  { id: 'crime', name: 'Criminalità' },
  { id: 'services', name: 'Servizi' },
];
const MV = { last: 'traffic', t: 0 };
const MV_COL = { good: '#4cd964', ok: '#b4ec6c', mid: '#ffd966', bad: '#ff9a4a', worst: '#ff4d4d', none: '#9aa0b0', svc: '#4d8dff', src: '#8a5a3c' };
// colori dell'inquinamento: [valore, r, g, b, opacità], si sfuma tra uno e l'altro
const POLL_STOPS = [[0.08, 236, 232, 110, 0.22], [0.15, 250, 214, 70, 0.42], [0.35, 255, 140, 50, 0.55], [0.6, 226, 52, 46, 0.62], [1, 146, 36, 112, 0.7]];
const POLL_NB = 24, POLL_COLS = [];   // tinte già pronte (una per gradino)
function pollRGBA(p) {
  if (p < POLL_STOPS[0][0]) return null;
  let i = 0;
  while (i < POLL_STOPS.length - 1 && p > POLL_STOPS[i + 1][0]) i++;
  const A = POLL_STOPS[i], B = POLL_STOPS[Math.min(POLL_STOPS.length - 1, i + 1)];
  const k = B === A ? 0 : Math.max(0, Math.min(1, (p - A[0]) / (B[0] - A[0])));
  const m = j => A[j] + (B[j] - A[j]) * k;
  return `rgba(${Math.round(m(1))},${Math.round(m(2))},${Math.round(m(3))},${m(4).toFixed(3)})`;
}
const SVC_KEYS = ['safety', 'fireSafety', 'health', 'school', 'parks'];
const MV_LEGEND = {
  traffic: () => [[trafficLevelColor(0), 'Scorre'], [trafficLevelColor(TRAFFIC.yellow), 'Rallenta'], [trafficLevelColor(TRAFFIC.red), 'Ingorgo']],
  pollution: () => [['#5ead49', 'Aria pulita'], [pollRGBA(0.25), 'Un po\' inquinata'], [pollRGBA(0.47), 'Inquinata'], [pollRGBA(0.8), 'Molto inquinata'], [MV_COL.src, 'Edifici che inquinano']],
  power: () => typeof elecCapOn === 'function' && elecCapOn()
    ? [[CAB_COL[0], 'Cavo scarico · edificio con la corrente'], [CAB_COL[1], 'Cavo oltre il 60% · edificio con poca corrente'], [CAB_COL[2], 'Cavo oltre il 90%'], [CAB_COL[3], 'Cavo al limite · edificio senza corrente'], [MV_COL.svc, 'Centrali, sottostazioni e batterie']]
    : [[CAB_COL[0], 'Strada con il cavo · edificio con la corrente'], [MV_COL.mid, 'Edificio con poca corrente'], [MV_COL.worst, 'Edificio senza corrente'], [MV_COL.svc, 'Centrali, sottostazioni e batterie']],   // (stessi colori per cavi ed edifici: legenda corta, sul telefono non ci sta di più)
  net: () => [['rgb(86,206,255)', 'Zona con il segnale'], ['rgb(160,134,255)', 'Segnale e radio e TV (torre)'], [MV_COL.good, 'Case e uffici con il segnale'], [MV_COL.worst, 'Senza segnale'], [MV_COL.svc, 'Antenne, torri e server farm']],   // telecom.js
  happy: () => [[MV_COL.good, 'Molto felici (75 e più)'], [MV_COL.ok, 'Felici (60-74)'], [MV_COL.mid, 'Così così (45-59)'], [MV_COL.bad, 'Scontenti (30-44)'], [MV_COL.worst, 'Molto scontenti (sotto 30)'], [MV_COL.none, 'Case vuote']],
  crime: () => [[MV_COL.good, 'Protette dalla polizia'], [MV_COL.ok, 'Ancora niente ladri'], [MV_COL.bad, 'Senza polizia vicina'], [MV_COL.worst, 'Furto da poco'], [MV_COL.svc, 'Polizia']],
  services: () => [[MV_COL.good, 'Tutti i servizi'], [MV_COL.ok, 'Ne manca 1'], [MV_COL.mid, 'Ne mancano 2'], [MV_COL.bad, 'Ne mancano 3'], [MV_COL.worst, 'Ne mancano 4 o 5'], [MV_COL.svc, 'Edifici dei servizi']],
};
const MV_TIPS = {
  traffic: 'Le strade rosse sono intasate: aggiungi fermate del bus, viali o strade in più.',
  pollution: 'Fabbriche, centrali, discariche e traffico sporcano l\'aria; alberi e parchi la puliscono. Pianta un bosco (Demolisci, Pianta alberi) e tieni le case lontane.',
  power: 'La corrente va dalle sottostazioni alle case per le strade più corte, e si divide tra due strade solo se sono lunghe uguali. Se un cavo è rosso metti una sottostazione più vicina alle case, costruisci una centrale lì o fai una seconda strada altrettanto corta. Clicca una strada per vedere quanta corrente passa.',
  net: 'Le case e gli uffici vogliono telefono e internet: un\'antenna radio copre poco, una torre molto di più. Con una server farm chi ha il segnale ha l\'internet veloce. Tieni le antenne lontane dal radiotelescopio.',
  happy: 'Clicca una casa con la Mano per vedere cosa la rende felice o scontenta.',
  crime: 'Metti un posto o una stazione di polizia vicino alle case scoperte.',
  services: 'Servizi: polizia, pompieri, clinica o ospedale, scuola elementare e parco. Clicca una casa per vedere cosa manca.',
};
function currentMapView() { return game.trafficView ? 'traffic' : game.mapView || null; }
function setMapView(id) {
  if (!game.started && id) return;
  game.trafficView = id === 'traffic';
  game.mapView = id && id !== 'traffic' ? id : null;
  if (id) MV.last = id;
  if (game.mapView === 'pollution') pollUpdate();   // dati freschi, senza aspettare 5 secondi
  if (game.mapView === 'net' && typeof netRefresh === 'function') netRefresh();
  mapViewUi();
  requestDraw();
}
// tasto T e pulsante Mappe: apre l'ultima mappa scelta o chiude (prima solo la vista del traffico, traffic.js)
function toggleTrafficView() { if (!game.started) return; setMapView(currentMapView() ? null : MV.last); }
function mapViewsUpdate(dt) {   // felicità, ladri e servizi cambiano ogni 2 secondi; l'inquinamento ogni 5 (pollUpdate ridisegna)
  if (!game.mapView || (MV.t -= dt) > 0) return;
  MV.t = 1;
  if (game.mapView === 'pollution') mvStat(); else { if (game.mapView === 'power' || game.mapView === 'net') mvStat(); requestDraw(); }
}
function mvStat() {
  if (!MV.stat) return;
  if (game.mapView === 'power') {
    const bn = typeof gridBottlenecks === 'function' ? gridBottlenecks() : [0, 0, 0], on = typeof elecCapOn === 'function' && elecCapOn();
    MV.stat.textContent = !on ? TR('In questa partita la rete non ha limiti di capacità.') : bn[0] + bn[1] + bn[2] ? TR('Colli di bottiglia: cavi {c} · sottostazioni {s} · linee verso fuori {l}', { c: bn[2], s: bn[0], l: bn[1] }) : TR('Nessun collo di bottiglia.');
    return;
  }
  if (game.mapView === 'net') { MV.stat.textContent = typeof netMapStat === 'function' ? netMapStat() : ''; return; }
  const P = pollCity();
  MV.stat.textContent = P.n ? TR('Respira aria inquinata il {p}% degli abitanti.', { p: Math.round(P.bad / P.n * 100) }) : '';
}
function mapViewUi() {
  const cur = currentMapView();
  document.body.classList.toggle('mapview', !!cur);
  const btn = document.getElementById('traffic-btn');
  if (btn) btn.classList.toggle('active', !!cur);
  const box = document.getElementById('view-legend');
  if (!box) return;
  box.hidden = !cur;
  box.textContent = '';
  if (!cur) return;
  const head = el('div', 'mv-head');
  const close = el('button', 'mv-close', '✕');
  close.title = TR('Chiudi la mappa');
  close.addEventListener('click', e => { e.currentTarget.blur(); setMapView(null); });
  head.append(el('b', null, TR('Mappe')), close);
  const tabs = el('div', 'mv-tabs');
  for (const v of MAP_VIEWS) {
    const b = el('button', 'mv-tab' + (v.id === cur ? ' on' : ''), TR(v.name));
    b.dataset.view = v.id;
    b.addEventListener('click', e => { e.currentTarget.blur(); setMapView(v.id); });
    tabs.appendChild(b);
  }
  const leg = el('div', 'mv-legend');
  for (const [col, label] of MV_LEGEND[cur]()) {
    const r = el('div', 'mv-row'), sw = el('span', 'mv-sw');
    sw.style.background = col;
    r.append(sw, el('span', null, TR(label)));
    leg.appendChild(r);
  }
  box.append(head, tabs, leg);
  if (cur === 'pollution' || cur === 'power' || cur === 'net') { MV.stat = el('div', 'mv-stat'); box.appendChild(MV.stat); mvStat(); } else MV.stat = null;
  if (MV_TIPS[cur]) box.appendChild(el('div', 'mv-tip', TR(MV_TIPS[cur])));
}

// ---- disegno ----
function drawMapView(c) {
  const v = game.mapView;
  if (v !== 'pollution' && v !== 'net') {   // inquinamento e segnale: i colori stanno a terra sotto gli edifici (drawPollTile da drawNode), niente velo scuro
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = 'rgba(14,18,26,0.55)'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }
  const z = zoomLevel(), list = [];
  for (const b of game.buildings.values()) {
    if (b.build) continue;
    const col = mvColorOf(v, b);
    if (!col) continue;
    const D = dimsOf(b), e = game.map[b.ay][b.ax].elev;
    const p = iso(b.ax, b.ay, D.w / 2, D.h / 2, e), sx = p[0] * z + cam.x, sy = p[1] * z + cam.y;
    if (sx < -260 || sx > view.w + 260 || sy < -60 || sy > view.h + 360) continue;
    list.push([b.ax + b.ay + D.w + D.h, b, col]);
  }
  list.sort((a, b) => a[0] - b[0]);
  for (const [, b, col] of list) mvBlock(c, b, col, v === 'pollution' ? 0.42 : v === 'power' ? 0.5 : v === 'net' ? 0.55 : 0.62);
  // corrente: i cavi si disegnano dopo gli edifici, sopra a tutto come le strade della mappa del traffico (quelli dietro i palazzi si devono vedere)
  if (v === 'power') { drawPowerMap(c); drawCablePins(c); }
}
function mvColorOf(v, b) {
  if (v === 'pollution') return POLL_SRC[b.kind] && pollEmission(b) > 0.12 ? MV_COL.src : null;
  if (v === 'power') {
    if (POWER[b.kind] || b.kind === 'substation' || b.kind === 'batteryBank') return MV_COL.svc;
    if (!isConsumer(b)) return null;
    const p = game.freePeople ? 1 : b.lv == null ? 0 : b.powered || 0;
    return p >= 0.97 ? MV_COL.good : p >= 0.5 ? MV_COL.mid : MV_COL.worst;
  }
  if (v === 'net') return typeof netMapColor === 'function' ? netMapColor(b) : null;
  if (v === 'crime') {
    if (isPoliceSt(b)) return MV_COL.svc;
    if (!isHome(b)) return null;
    const why = b.happyWhy || {};
    if (why.crime < 0 || b.theftT > 0) return MV_COL.worst;
    if (why.safety > 0) return MV_COL.good;
    return (game.population || 0) < CRIME.minPop ? MV_COL.ok : MV_COL.bad;
  }
  if (v === 'services') {
    if (isPoliceSt(b) || SVC[b.kind] || SCHOOLS[b.kind] || PARKS[b.kind] || b.kind === 'healthLab' || b.kind === 'crematorium' || (typeof RS_KINDS !== 'undefined' && RS_KINDS[b.kind])) return MV_COL.svc;
    if (!isHome(b)) return null;
    const why = b.happyWhy || {};
    const miss = SVC_KEYS.filter(k => !(why[k] > 0)).length;
    return [MV_COL.good, MV_COL.ok, MV_COL.mid, MV_COL.bad, MV_COL.worst, MV_COL.worst][miss];
  }
  if (v === 'happy') {
    if (!isHome(b)) return null;
    if (!(b.residents > 0) || b.happy == null) return MV_COL.none;
    const h = b.happy;
    return h >= 75 ? MV_COL.good : h >= 60 ? MV_COL.ok : h >= 45 ? MV_COL.mid : h >= 30 ? MV_COL.bad : MV_COL.worst;
  }
  return null;
}
// blocco colorato trasparente grande come l'edificio
function mvBlock(c, b, col, a) {
  const D = dimsOf(b), e = game.map[b.ay][b.ax].elev;
  const hp = Math.max(6, Math.min(110, topHeightPx(b.ax, b.ay, true) - e * STEP)), H = hp / STEP;
  const i = 0.06, u0 = i, v0 = i, u1 = D.w - i, v1 = D.h - i;
  const P = (u, v, z) => iso(b.ax, b.ay, u, v, e + z);
  c.globalAlpha = a;
  poly(c, [P(u1, v0, 0), P(u1, v1, 0), P(u1, v1, H), P(u1, v0, H)], shadeC(col, -0.18));   // faccia verso +u
  poly(c, [P(u0, v1, 0), P(u1, v1, 0), P(u1, v1, H), P(u0, v1, H)], shadeC(col, -0.32));   // faccia verso +v
  poly(c, [P(u0, v0, H), P(u1, v0, H), P(u1, v1, H), P(u0, v1, H)], col);                  // sopra
  c.globalAlpha = 1;
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.6;
  c.beginPath(); const t = [P(u0, v0, H), P(u1, v0, H), P(u1, v1, H), P(u0, v1, H)];
  c.moveTo(t[0][0], t[0][1]); for (let k = 1; k < 4; k++) c.lineTo(t[k][0], t[k][1]); c.closePath(); c.stroke();
}
// inquinamento a terra: un rombo colorato per tile, con le quote degli angoli, subito dopo il tile (render.js drawNode,
// solo dove non c'è un edificio: così gli edifici davanti lo coprono, come la zona di un servizio scelto)
function drawPollTile(c, x, y) {
  const p = pollAt(x, y);
  if (p < POLL_STOPS[0][0]) return;
  const k = Math.min(POLL_NB, Math.round(Math.min(1, p) * POLL_NB));
  const col = POLL_COLS[k] || (POLL_COLS[k] = pollRGBA(Math.max(POLL_STOPS[0][0], k / POLL_NB)));
  const h = cornerHeights(x, y), P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));
  const a = P(0, 0), b = P(1, 0), d = P(1, 1), e = P(0, 1);
  c.fillStyle = col; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath(); c.fill();
}
addEventListener('load', () => mapViewUi());
