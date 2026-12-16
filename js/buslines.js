// ---------- Linee dei bus (richiesta dell'utente del 09/12) ----------
// Ogni deposito ha le sue linee (d.lines = [{ id, num, color, stops: [id delle fermate in ordine], buses }], salvate
// con l'edificio). Un bus di linea parte dal deposito, passa dalle fermate nell'ordine e torna (busTrip in bus.js).
// Appena costruito il deposito si crea la Linea 1 e si passa allo strumento Fermata: ogni fermata messa si aggiunge
// alla linea. La finestra delle linee (#bus-win) sta di lato, così la mappa si vede: con la finestra aperta un clic
// con la Mano su una fermata la aggiunge o la toglie dalla linea scelta, e sulla mappa si vede il giro della linea.
// Un deposito senza linee (salvataggi di prima) fa passare i bus da tutte le fermate, come prima.
const BUS_LINE_COLORS = ['#e0453a', '#2f78d8', '#2fa84f', '#f2a81e', '#9b4fd9', '#1fb5b0', '#e05aa8', '#7a5230'];
const BUS_LINE_MAX_BUSES = 4;
let BL = null;   // finestra aperta: { depot, line }

function busLinesOf(d) { return d.lines || (d.lines = []); }
function busLineName(l) { return TR('Linea {n}', { n: l.num }); }
function newBusLine(d) {
  const lines = busLinesOf(d);
  const num = lines.reduce((m, l) => Math.max(m, l.num || 0), 0) + 1;
  const l = { id: (d.lineSeq = (d.lineSeq || 0) + 1), num, color: BUS_LINE_COLORS[(num - 1) % BUS_LINE_COLORS.length], stops: [], buses: 1 };
  lines.push(l);
  return l;
}
function busLineOf(d, id) { return d && busLinesOf(d).find(l => l.id === id); }
function busLinesChanged() { if (game.bus) game.bus.timer = 0; BL_ROUTE.key = null; requestDraw(); }

// appena costruito il deposito: Linea 1 e strumento Fermata
function onBusDepotPlaced(d) {
  const l = newBusLine(d);
  setTimeout(() => {
    openBusLines(d, l.id);
    if (typeof setTool === 'function') setTool('busStop');
    toast(TR('Ora metti le fermate della {l}: clic accanto a una strada. Si aggiungono alla linea nell\'ordine in cui le metti.', { l: busLineName(l) }));
  }, 50);
}
// fermata costruita con la finestra delle linee aperta: va nella linea scelta
function onBusStopPlaced(s) {
  const d = BL && game.buildings.get(BL.depot), l = busLineOf(d, BL && BL.line);
  if (!l || l.stops.includes(s.id)) return;
  l.stops.push(s.id); busLinesChanged(); renderBusLines();
}
// clic con la Mano su una fermata con la finestra aperta: la aggiunge o la toglie dalla linea scelta
function busLineClick(b) {
  if (!busLinesOpen() || b.kind !== 'busStop') return false;
  const d = game.buildings.get(BL.depot), l = busLineOf(d, BL.line);
  if (!l) return false;
  const i = l.stops.indexOf(b.id);
  if (i >= 0) l.stops.splice(i, 1); else l.stops.push(b.id);
  busLinesChanged(); renderBusLines();
  return true;
}
// demolizioni: le fermate tolte escono dalle linee
function busLinesCleanup() {
  for (const d of game.buildings.values()) if (d.kind === 'busDepot' && d.lines)
    for (const l of d.lines) l.stops = l.stops.filter(id => { const s = game.buildings.get(id); return s && s.kind === 'busStop'; });
}

// ---------- Finestra ----------
function busLinesOpen() { const w = document.getElementById('bus-win'); return !!w && !w.hidden && !!BL; }
function closeBusLines() { const w = document.getElementById('bus-win'); if (w) w.hidden = true; BL = null; requestDraw(); }
function openBusLines(d, lineId) {
  if (!d) return;
  closeBigWindows('bus');
  const lines = busLinesOf(d);
  if (!lines.length) newBusLine(d);
  BL = { depot: d.id, line: lineId ?? (busLineOf(d, BL && BL.line) ? BL.line : lines[0].id) };
  let w = document.getElementById('bus-win');
  if (!w) {
    w = document.createElement('div'); w.id = 'bus-win';
    w.innerHTML = '<div class="bw-head"><b id="bw-title"></b><button id="bw-close" class="ov-close">✕</button></div><div id="bw-body"></div>';
    document.body.appendChild(w);
    w.querySelector('#bw-close').onclick = closeBusLines;
    w.addEventListener('mousedown', e => e.stopPropagation());
  }
  w.hidden = false;
  const tb = document.getElementById('topbar');   // sotto la barra in alto (su schermi stretti va su due righe)
  if (tb) w.style.top = Math.round(tb.getBoundingClientRect().bottom + 6) + 'px';
  renderBusLines(); requestDraw();
}
function renderBusLines() {
  const w = document.getElementById('bus-win');
  if (!w || w.hidden || !BL) return;
  const d = game.buildings.get(BL.depot);
  if (!d || d.kind !== 'busDepot') { closeBusLines(); return; }
  busLinesCleanup();
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  document.getElementById('bw-title').textContent = '🚌 ' + TR('Linee dei bus') + ' · ' + buildingName(d);
  const body = document.getElementById('bw-body');
  body.innerHTML = '';
  if (!(d.workers > 0)) body.appendChild(E('div', 'bw-warn', TR('Il deposito non ha ancora autisti: i bus partono quando arrivano i lavoratori.')));
  if (!accessTiles(d).length) body.appendChild(E('div', 'bw-warn', TR('Davanti al portone del deposito serve una strada.')));
  // linee
  const list = E('div', 'bw-lines');
  for (const l of busLinesOf(d)) {
    const row = E('div', 'bw-line' + (l.id === BL.line ? ' on' : ''));
    const sw = E('span', 'bw-sw'); sw.style.background = l.color; row.appendChild(sw);
    const info = E('div', 'bw-info');
    info.appendChild(E('b', null, busLineName(l)));
    const nb = vehicles.filter(v => v.kind === 'bus' && v.from === d.id && v.line === l.id).length;
    info.appendChild(E('div', 'small', TR('{s} fermate · bus in giro {b}/{m}', { s: l.stops.length, b: nb, m: l.buses || 1 })));
    row.appendChild(info);
    const ctl = E('div', 'bw-ctl');
    const minus = E('button', null, '−'), plus = E('button', null, '+'), del = E('button', 'bw-del', '🗑');
    minus.title = TR('Meno bus'); plus.title = TR('Più bus'); del.title = TR('Togli la linea');
    minus.onclick = e => { e.stopPropagation(); l.buses = Math.max(1, (l.buses || 1) - 1); renderBusLines(); };
    plus.onclick = e => { e.stopPropagation(); l.buses = Math.min(BUS_LINE_MAX_BUSES, (l.buses || 1) + 1); renderBusLines(); };
    del.onclick = e => { e.stopPropagation(); d.lines = d.lines.filter(o => o !== l); if (!d.lines.length) newBusLine(d); BL.line = d.lines[0].id; busLinesChanged(); renderBusLines(); };
    ctl.append(minus, E('span', 'bw-n', String(l.buses || 1)), plus, del);
    row.appendChild(ctl);
    row.onclick = () => { BL.line = l.id; BL_ROUTE.key = null; renderBusLines(); requestDraw(); };
    list.appendChild(row);
  }
  const add = E('button', 'bw-btn', TR('+ Nuova linea'));
  add.onclick = () => { const l = newBusLine(d); BL.line = l.id; busLinesChanged(); renderBusLines(); };
  list.appendChild(add);
  body.appendChild(list);
  // fermate della linea scelta
  const l = busLineOf(d, BL.line);
  if (!l) return;
  const head = E('div', 'bw-lbl');
  const sw = E('span', 'bw-sw'); sw.style.background = l.color; head.append(sw, E('span', null, TR('Fermate della {l}, in ordine', { l: busLineName(l) })));
  body.appendChild(head);
  const ol = E('ol', 'bw-stops');
  l.stops.forEach((id, i) => {
    const s = game.buildings.get(id);
    if (!s) return;
    const li = E('li');
    const num = E('span', 'bw-num', String(i + 1)); num.style.background = l.color; li.appendChild(num);
    li.appendChild(E('span', 'bw-sname', buildingName(s)));
    if (game.bus && game.bus.served && !game.bus.served.has(s.id) && d.workers > 0) li.appendChild(E('span', 'bw-bad', TR('non raggiungibile')));
    const up = E('button', null, '↑'), dn = E('button', null, '↓'), x = E('button', null, '✕');
    up.title = TR('Prima'); dn.title = TR('Dopo'); x.title = TR('Togli dalla linea');
    up.disabled = i === 0; dn.disabled = i === l.stops.length - 1;
    up.onclick = () => { [l.stops[i - 1], l.stops[i]] = [l.stops[i], l.stops[i - 1]]; busLinesChanged(); renderBusLines(); };
    dn.onclick = () => { [l.stops[i + 1], l.stops[i]] = [l.stops[i], l.stops[i + 1]]; busLinesChanged(); renderBusLines(); };
    x.onclick = () => { l.stops.splice(i, 1); busLinesChanged(); renderBusLines(); };
    li.append(up, dn, x);
    ol.appendChild(li);
  });
  if (l.stops.length) body.appendChild(ol);
  body.appendChild(E('div', 'small bw-help', l.stops.length
    ? TR('Clic con la Mano su una fermata della mappa per aggiungerla o toglierla. Il bus si ferma solo dalla parte della strada dove sta la fermata: se arriva dall\'altra parte fa il giro.')
    : TR('Nessuna fermata: clic con la Mano sulle fermate della mappa per aggiungerle, oppure costruiscine di nuove.')));
  const build = E('button', 'bw-btn', TR('🚏 Costruisci fermate per questa linea'));
  build.onclick = () => { if (typeof setTool === 'function') setTool('busStop'); };
  const done = E('button', 'bw-btn', TR('Fatto'));
  done.onclick = () => { closeBusLines(); if (typeof setTool === 'function') setTool('hand'); };
  const row = E('div', 'bw-row'); row.append(build, done);
  body.appendChild(row);
}

// ---------- Sulla mappa: il giro della linea scelta e i numeri sulle fermate ----------
const BL_ROUTE = { key: null, pts: null };
function drawBusLineOverlay(c) {
  if (!busLinesOpen()) return;
  const d = game.buildings.get(BL.depot), l = busLineOf(d, BL.line);
  if (!l) return;
  const stops = l.stops.map(id => game.buildings.get(id)).filter(s => s && s.kind === 'busStop');
  const key = l.id + '|' + l.stops.join(',') + '|' + (game.pathVer || 0);
  if (BL_ROUTE.key !== key) {
    BL_ROUTE.key = key;
    const r = stops.length ? busTrip(d, stops) : null;
    BL_ROUTE.pts = r ? routePoints(r, false) : null;
  }
  if (BL_ROUTE.pts) {
    const P = BL_ROUTE.pts.map(p => iso(0, 0, p[0], p[1], p[2] + 1 / STEP));
    const line = (col, w, a) => { c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); };
    line('#10131a', 5, 0.45); line(l.color, 3, 0.9);
    // frecce del verso di marcia
    c.globalAlpha = 0.95; c.fillStyle = '#ffffff';
    for (let i = 6; i < P.length - 1; i += 10) {
      const a = P[i], b = P[i + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      c.save(); c.translate(a[0], a[1]); c.rotate(ang); c.beginPath(); c.moveTo(3, 0); c.lineTo(-2, -2.2); c.lineTo(-2, 2.2); c.closePath(); c.fill(); c.restore();
    }
    c.globalAlpha = 1;
  }
  // fermate: numero nel colore della linea, le altre con un "+" grigio
  for (const s of game.buildings.values()) {
    if (s.kind !== 'busStop') continue;
    const i = l.stops.indexOf(s.id), e = game.map[s.ay][s.ax].elev;
    const p = iso(s.ax, s.ay, 0.5, 0.5, e + 24 / STEP);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(p[0] + 0.6, p[1] + 1, 5.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = i >= 0 ? l.color : '#8a8f9a'; c.beginPath(); c.arc(p[0], p[1], 5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#ffffff'; c.font = 'bold 6.5px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(i >= 0 ? String(i + 1) : '+', p[0], p[1] + 0.3);
  }
}
