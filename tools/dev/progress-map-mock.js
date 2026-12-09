// PROVA (09/12, richiesta dell'utente): finestra dei Progressi come MAPPA CONCETTUALE invece della lista.
// Al centro la città, intorno i settori (cerchi colorati con un edificio), poi gli sblocchi su anelli che vanno verso
// fuori: quello che ne vuole prima un altro sta più fuori, collegato con una linea curva del colore del settore.
// Immagini degli edifici disegnate con le funzioni vere del gioco a 3 volte la grandezza delle icone (nitide).
// Si sposta trascinando, zoom con la rotella / due dita / pulsanti; clic su uno sblocco = scheda con Sblocca.
// Non è ancora nel gioco: tools/dev/progress-map-proposal.js la carica sopra il gioco e fa le foto.

const PM_SECTORS = [   // ordine intorno al cerchio (dall'alto, in senso orario), colore e edificio del cerchio del settore
  ['Agroalimentare', '#8bbf3a', 'farm'], ['Legno', '#b07a3f', 'sawmill'], ['Tessile', '#b65ec9', 'textileMill'],
  ['Petrolio', '#e0703a', 'refinery'], ['Energia', '#f2c230', 'windPlant'], ['Rifiuti', '#4fb08a', 'recycling'],
  ['Servizi', '#e05050', 'hospital'], ['Istruzione', '#4f8ff0', 'university'], ['Parchi', '#3fa34d', 'bigPark'],
  ['Strade', '#9aa6b8', 'busDepot'], ['Treni', '#d9a441', 'trainStation'],
];
const PM = { S: 2900, RH: 450, R0: 790, RD: 210, stagger: 120, gap: 0.9, minW: 2.1 };
const PM_HI = {};   // immagini grandi degli edifici (3x le icone)

// le icone del gioco rifatte a 3x: makeIcon con la tela più grande e setTransform moltiplicato
function pmHiIcons() {
  if (PM_HI.done) return;
  const keepIcons = Object.assign({}, ICONS), keepGroup = Object.assign({}, GROUP_ICONS), keepMake = makeIcon, keep = [DETAIL, FINE];
  const k = 3;
  makeIcon = draw => {
    const cv = document.createElement('canvas'); cv.width = 64 * k; cv.height = 48 * k;
    const c = cv.getContext('2d'), st = c.setTransform.bind(c);
    c.setTransform = (a, b, cc, d, e, f) => st(a * k, b * k, cc * k, d * k, e * k, f * k);
    c.setTransform(1, 0, 0, 1, 0, 0);
    draw(c);
    return cv.toDataURL();
  };
  try { buildIcons(); Object.assign(PM_HI, ICONS); } catch (e) { console.warn(e); }
  makeIcon = keepMake; Object.assign(ICONS, keepIcons); Object.assign(GROUP_ICONS, keepGroup);
  DETAIL = keep[0]; FINE = keep[1];
  for (const g of Object.keys(GOODS)) {   // merci a 3x
    const cv = document.createElement('canvas'); cv.width = cv.height = 72;
    const c = cv.getContext('2d'); c.scale(3, 3); drawGoodIcon(c, g); PM_HI['good:' + g] = cv.toDataURL();
  }
  PM_HI.done = true;
}

const pmSec = u => u._it_sector || u.sector;
function pmMainTool(u) {   // l'edificio più "importante" dello sblocco: il più grande, non le strade
  const ts = (u.tools || []).filter(t => t !== 'goodsWarehouse');
  const b = ts.filter(t => BUILDINGS[t]).sort((a, c) => BUILDINGS[c].w * BUILDINGS[c].h - BUILDINGS[a].w * BUILDINGS[a].h);
  return b[0] || ts[0] || (u.tools || [])[0];
}

// posizioni: settori su un cerchio, sblocchi su anelli (profondità = quante cose servono prima nello stesso settore)
function pmLayout() {
  const nodes = {}, C = PM.S / 2;
  const groups = PM_SECTORS.map(([name, col, tool]) => {
    const us = UNLOCKS.filter(u => pmSec(u) === name);
    for (const u of us) {
      const par = (u.needs || []).find(n => UNLOCK_BY_ID[n] && pmSec(UNLOCK_BY_ID[n]) === name);
      nodes[u.id] = { u, col, par, kids: [], sector: name };
    }
    for (const u of us) { const n = nodes[u.id]; if (n.par) nodes[n.par].kids.push(u.id); }
    const roots = us.filter(u => !nodes[u.id].par).map(u => u.id);
    const w = id => { const n = nodes[id]; return n.w = n.kids.length ? n.kids.reduce((s, k) => s + w(k), 0) : 1; };
    const real = roots.reduce((s, r) => s + w(r), 0), tot = Math.max(PM.minW, real);   // un settore piccolo ha comunque il suo spazio (i cerchi non si toccano)
    return { name, col, tool, us, roots, tot, real };
  });
  const all = groups.reduce((s, g) => s + g.tot + PM.gap, 0);
  let a = -Math.PI / 2 - (groups[0].tot + PM.gap) / all * Math.PI;   // il primo settore in alto al centro
  const hubs = [];
  const place = (id, a0, a1, d, stag) => {   // stag: le radici vicine si alternano su due anelli (e i loro figli con loro)
    const n = nodes[id], am = (a0 + a1) / 2, r = PM.R0 + d * PM.RD + (stag ? PM.stagger : 0);
    Object.assign(n, { a: am, r, x: C + r * Math.cos(am), y: C + r * Math.sin(am) });
    let b = a0;
    for (const k of n.kids) { const span = (a1 - a0) * nodes[k].w / n.w; place(k, b, b + span, d + 1, stag && n.kids.length === 1); b += span; }
  };
  for (const g of groups) {
    const span = (g.tot + PM.gap) / all * Math.PI * 2, a0 = a + span * PM.gap / 2 / (g.tot + PM.gap), a1 = a + span - span * PM.gap / 2 / (g.tot + PM.gap);
    const am = a + span / 2;
    hubs.push(Object.assign(g, { a: am, a0: a, a1: a + span, x: C + PM.RH * Math.cos(am), y: C + PM.RH * Math.sin(am) }));
    let b = a0, i = 0;
    for (const r of g.roots) {
      const s = (a1 - a0) * nodes[r].w / g.real;
      place(r, b, b + s, 0, g.roots.length >= 2 && i++ % 2 === 1);
      b += s;
    }
    a += span;
  }
  return { nodes, hubs, C };
}

const PM_CSS = `
#progress .ov-box.pm-box { max-width: 1240px; height: calc(var(--app-h, 100vh) - 32px); }
#progress-body.pm-body { padding: 0; overflow: hidden; position: relative; flex: 1; }
.pm-wrap { position: absolute; inset: 0; overflow: hidden; cursor: grab; touch-action: none; user-select: none;
  background: radial-gradient(circle at 50% 50%, #34406a 0%, #232947 45%, #171a2e 100%); }
.pm-wrap.drag { cursor: grabbing; }
.pm-stage { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.pm-stage svg { position: absolute; left: 0; top: 0; overflow: visible; }
.pm-node { position: absolute; width: 0; height: 0; }
.pm-disc { position: absolute; left: -46px; top: -46px; width: 92px; height: 92px; border-radius: 50%; cursor: pointer;
  background: radial-gradient(circle at 40% 32%, #ffffff 0%, #e9eef5 45%, #b9c3d3 100%);
  box-shadow: 0 0 0 5px var(--c), 0 0 0 8px #0e0f1a, 0 10px 18px rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center;
  transition: transform .15s; }
.pm-disc:hover { transform: scale(1.08); }
.pm-disc img.main { width: 124px; height: 93px; margin-top: -10px; }
.pm-disc img.good { width: 34px; height: 34px; margin: 0 -4px; filter: drop-shadow(0 2px 1px rgba(0,0,0,.35)); }
.pm-disc .goods { display: flex; flex-wrap: wrap; justify-content: center; width: 80px; }
.pm-extra { position: absolute; right: -14px; bottom: -6px; display: flex; gap: 2px; }
.pm-extra span { width: 34px; height: 34px; border-radius: 50%; background: #f4f6f8; box-shadow: 0 0 0 3px var(--c), 0 0 0 5px #0e0f1a;
  display: flex; align-items: center; justify-content: center; overflow: hidden; }
.pm-extra img { width: 52px; height: 39px; margin-top: -4px; }
.pm-label { position: absolute; left: -62px; width: 124px; top: 52px; text-align: center; font-size: 12px; line-height: 1.15; color: #f4f4f4;
  font-weight: bold; text-shadow: 1px 1px 0 #0e0f1a, -1px 1px 0 #0e0f1a, 1px -1px 0 #0e0f1a, -1px -1px 0 #0e0f1a; pointer-events: none; }
.pm-price { display: inline-block; margin-top: 3px; padding: 1px 7px; border-radius: 9px; font-size: 11px; background: #1a1c2c; border: 2px solid var(--c); color: #ffd966; }
.pm-node.poor .pm-price { color: #ff8b7b; }
.pm-badge { position: absolute; left: 22px; top: -52px; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  font-size: 15px; font-weight: bold; box-shadow: 0 0 0 3px #0e0f1a; pointer-events: none; }
.pm-node.owned .pm-badge { background: #3fa34d; color: #fff; }
.pm-node.wait .pm-badge { background: #44486b; color: #fff; font-size: 13px; }
.pm-node.wait .pm-disc { filter: grayscale(.9) brightness(.62); box-shadow: 0 0 0 5px #5a5f7a, 0 0 0 8px #0e0f1a, 0 10px 18px rgba(0,0,0,.55); }
.pm-node.wait .pm-label { color: #aeb6c8; }
.pm-node.avail .pm-disc { animation: pmGlow 1.6s ease-in-out infinite; }
@keyframes pmGlow { 50% { box-shadow: 0 0 0 5px var(--c), 0 0 0 8px #0e0f1a, 0 0 26px 10px var(--c), 0 10px 18px rgba(0,0,0,.55); } }
.pm-node.sel .pm-disc { box-shadow: 0 0 0 5px #ffd966, 0 0 0 9px #0e0f1a, 0 0 30px 12px #ffd966; }
.pm-hub .pm-disc { left: -66px; top: -66px; width: 132px; height: 132px; cursor: default;
  background: radial-gradient(circle at 40% 32%, color-mix(in srgb, var(--c) 35%, #ffffff) 0%, var(--c) 70%, color-mix(in srgb, var(--c) 60%, #000) 100%);
  box-shadow: 0 0 0 6px #0e0f1a, 0 0 0 9px color-mix(in srgb, var(--c) 50%, #fff), 0 14px 24px rgba(0,0,0,.6); }
.pm-hub .pm-disc:hover { transform: none; }
.pm-hub .pm-disc img.main { width: 168px; height: 126px; margin-top: -16px; }
.pm-hub .pm-label { top: 74px; font-size: 15px; letter-spacing: 1px; text-transform: uppercase; color: #fff; }
.pm-hub .pm-count { display: block; font-size: 11px; letter-spacing: 0; text-transform: none; color: #d8e2ee; font-weight: normal; }
.pm-root .pm-disc { left: -105px; top: -105px; width: 210px; height: 210px;
  background: radial-gradient(circle at 42% 30%, #fff6d6 0%, #ffd966 55%, #c99a1e 100%);
  box-shadow: 0 0 0 7px #0e0f1a, 0 0 0 11px #fff2b3, 0 0 60px 18px rgba(255,217,102,.35), 0 18px 30px rgba(0,0,0,.6); }
.pm-root .pm-disc img.main { width: 256px; height: 192px; margin-top: -26px; }
.pm-root .pm-label { top: 116px; left: -110px; width: 220px; font-size: 20px; color: #ffd966; letter-spacing: 2px; }
.pm-root .pm-label small { display: block; font-size: 12px; color: #d8e2ee; letter-spacing: 0; font-weight: normal; }
.pm-sector-name { font: bold 34px sans-serif; letter-spacing: 6px; text-transform: uppercase; }
.pm-ctrl { position: absolute; right: 12px; top: 12px; display: flex; flex-direction: column; gap: 6px; z-index: 2; }
.pm-ctrl button { width: 38px; height: 38px; font: bold 20px sans-serif; color: #f4f4f4; background: #1a1c2c; border: 2px solid #5d6aa8; border-radius: 6px; cursor: pointer; }
.pm-ctrl button:hover { border-color: #ffd966; }
.pm-legend { position: absolute; left: 12px; bottom: 12px; z-index: 2; display: flex; gap: 12px; padding: 6px 10px; font-size: 12px; color: #d8e2ee;
  background: rgba(14,15,26,.75); border: 2px solid #3a3e5e; border-radius: 6px; }
.pm-legend i { display: inline-block; width: 12px; height: 12px; border-radius: 50%; margin-right: 4px; vertical-align: -1px; }
.pm-card { position: absolute; right: 12px; bottom: 12px; z-index: 3; width: 300px; padding: 12px; color: #f4f4f4; font-size: 13px; line-height: 1.4;
  background: linear-gradient(#2e3456, #1f2340); border: 3px solid var(--c); border-radius: 10px; box-shadow: 0 0 0 3px #0e0f1a, 0 12px 30px rgba(0,0,0,.6); }
.pm-card .pm-cimg { height: 132px; margin: -6px -6px 6px; border-radius: 6px; display: flex; align-items: flex-end; justify-content: center; gap: 4px;
  background: radial-gradient(ellipse at 50% 75%, color-mix(in srgb, var(--c) 45%, #fff) 0%, #dfe6ef 55%, #b9c3d3 100%); }
.pm-card .pm-cimg img { width: 176px; height: 132px; }
.pm-card .pm-cimg img.small { width: 96px; height: 72px; }
.pm-card .pm-cimg img.good { width: 56px; height: 56px; margin-bottom: 30px; }
.pm-card h4 { margin: 0 0 2px; font-size: 17px; color: #ffd966; }
.pm-card .sec { font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: var(--c); font-weight: bold; }
.pm-card .desc { margin: 6px 0; color: #d8e2ee; }
.pm-card .need { color: #ff9b6b; font-size: 12px; margin-bottom: 6px; }
.pm-card .gives { font-size: 12px; color: #aeb6c8; margin-bottom: 8px; }
.pm-card button.buy { width: 100%; font: bold 14px sans-serif; padding: 9px; cursor: pointer; color: #1a1c2c; background: #ffd966; border: 0; border-radius: 6px; box-shadow: 0 3px 0 #b8902a; }
.pm-card button.buy:disabled { background: #5a5f7a; color: #c9d2dc; box-shadow: none; cursor: default; }
.pm-card .owned { color: #a7f070; font-weight: bold; }
.pm-card .x { position: absolute; right: 8px; top: 6px; background: none; border: 0; color: #c9d2dc; font-size: 16px; cursor: pointer; }
@media (max-height: 520px) { .pm-card { width: 250px; top: 8px; bottom: 8px; overflow-y: auto; } .pm-card .pm-cimg { height: 90px; } .pm-card .pm-cimg img { width: 120px; height: 90px; } .pm-legend { display: none; } }
`;

let pmView = null, pmSel = null;
function pmEnsureCss() {
  if (document.getElementById('pm-css')) return;
  const s = document.createElement('style'); s.id = 'pm-css'; s.textContent = PM_CSS; document.head.appendChild(s);
}

function renderProgressMap() {
  pmEnsureCss(); pmHiIcons();
  const body = document.getElementById('progress-body');
  body.parentElement.classList.add('pm-box');
  body.classList.add('pm-body');
  const done = UNLOCKS.filter(u => isUnlocked(u.id)).length;
  document.getElementById('progress-sub').textContent = TR('Sbloccati {a} di {b} - Fondi: {m}', { a: done, b: UNLOCKS.length, m: money(game.money) });
  body.textContent = '';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const wrap = el('div', 'pm-wrap'), stage = el('div', 'pm-stage');
  stage.style.width = stage.style.height = PM.S + 'px';
  wrap.appendChild(stage); body.appendChild(wrap);
  const L = pmLayout(), C = L.C, NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', PM.S); svg.setAttribute('height', PM.S);
  const sv = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); svg.appendChild(e); return e; };
  // spicchi dei settori (colore leggero) e anelli tratteggiati
  for (const h of L.hubs) {
    const r0 = 240, r1 = PM.S / 2 - 20, p = (r, a) => [C + r * Math.cos(a), C + r * Math.sin(a)];
    const [x0, y0] = p(r0, h.a0), [x1, y1] = p(r1, h.a0), [x2, y2] = p(r1, h.a1), [x3, y3] = p(r0, h.a1), big = h.a1 - h.a0 > Math.PI ? 1 : 0;
    sv('path', { d: `M${x0},${y0} L${x1},${y1} A${r1},${r1} 0 ${big} 1 ${x2},${y2} L${x3},${y3} A${r0},${r0} 0 ${big} 0 ${x0},${y0} Z`, fill: h.col, 'fill-opacity': 0.07, stroke: '#0e0f1a', 'stroke-opacity': 0.5, 'stroke-width': 3 });
  }
  for (const r of [PM.RH, PM.R0, PM.R0 + PM.RD, PM.R0 + 2 * PM.RD]) sv('circle', { cx: C, cy: C, r, fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.06, 'stroke-width': 2, 'stroke-dasharray': '4 10' });
  // linee curve: si allontanano dal centro
  const curve = (x0, y0, a0, x1, y1, a1) => {
    const d = Math.hypot(x1 - x0, y1 - y0) * 0.42;
    return `M${x0},${y0} C${x0 + Math.cos(a0) * d},${y0 + Math.sin(a0) * d} ${x1 - Math.cos(a1) * d},${y1 - Math.sin(a1) * d} ${x1},${y1}`;
  };
  const state = u => isUnlocked(u.id) ? 'owned' : missingNeeds(u).length ? 'wait' : 'avail';
  const link = (dPath, col, st) => {
    if (st !== 'wait') sv('path', { d: dPath, fill: 'none', stroke: '#0e0f1a', 'stroke-width': st === 'owned' ? 13 : 10, 'stroke-linecap': 'round' });
    const e = sv('path', { d: dPath, fill: 'none', stroke: st === 'wait' ? '#5a5f7a' : col, 'stroke-width': st === 'owned' ? 8 : st === 'avail' ? 5 : 4, 'stroke-linecap': 'round' });
    if (st === 'wait') e.setAttribute('stroke-dasharray', '2 10');
    if (st === 'avail') { e.setAttribute('stroke-dasharray', '14 10'); e.innerHTML = '<animate attributeName="stroke-dashoffset" from="24" to="0" dur="0.9s" repeatCount="indefinite"/>'; }
  };
  for (const h of L.hubs) {
    const own = h.us.some(u => isUnlocked(u.id));
    link(curve(C, C, h.a, h.x, h.y, h.a), h.col, own ? 'owned' : 'avail');
    for (const id of h.roots) { const n = L.nodes[id]; link(curve(h.x, h.y, h.a, n.x, n.y, n.a), h.col, state(n.u)); }
  }
  for (const n of Object.values(L.nodes)) {
    if (n.par) { const p = L.nodes[n.par]; link(curve(p.x, p.y, p.a, n.x, n.y, n.a), n.col, state(n.u)); }
    for (const nd of n.u.needs || []) {   // serve una cosa di un altro settore (o un secondo genitore): linea sottile tratteggiata
      if (nd === n.par || !L.nodes[nd]) continue;
      const p = L.nodes[nd], other = p.sector !== n.sector;
      sv('path', { d: curve(p.x, p.y, p.a, n.x, n.y, n.a), fill: 'none', stroke: isUnlocked(nd) ? p.col : '#8a90a8', 'stroke-width': 3, 'stroke-opacity': other ? 0.3 : 0.75, 'stroke-dasharray': '8 8', 'stroke-linecap': 'round' });
    }
  }
  stage.appendChild(svg);
  // centro: la città
  const root = el('div', 'pm-node pm-root');
  root.style.left = C + 'px'; root.style.top = C + 'px';
  const nStart = START_TOOLS.filter(t => TOOL_INFO[t] && t !== 'field').length;
  root.innerHTML = `<div class="pm-disc"><img class="main" src="${PM_HI.townHall}"></div><div class="pm-label">${TR('La tua città')}<small>${TR('{n} cose già disponibili', { n: nStart })}</small></div>`;
  root.querySelector('.pm-disc').addEventListener('click', () => pmShowCard(null));
  stage.appendChild(root);
  for (const h of L.hubs) {
    const d = el('div', 'pm-node pm-hub');
    d.style.left = h.x + 'px'; d.style.top = h.y + 'px'; d.style.setProperty('--c', h.col);
    const got = h.us.filter(u => isUnlocked(u.id)).length;
    d.innerHTML = `<div class="pm-disc"><img class="main" src="${PM_HI[h.tool]}"></div><div class="pm-label">${TR(h.name)}<span class="pm-count">${got}/${h.us.length}</span></div>`;
    stage.appendChild(d);
  }
  for (const n of Object.values(L.nodes)) {
    const u = n.u, st = state(u), poor = st === 'avail' && game.money < u.cost;
    const d = el('div', 'pm-node ' + st + (poor ? ' poor' : '') + (pmSel === u.id ? ' sel' : ''));
    d.dataset.unlock = u.id;
    d.style.left = n.x + 'px'; d.style.top = n.y + 'px'; d.style.setProperty('--c', n.col);
    const main = pmMainTool(u);
    const img = main ? `<img class="main" src="${PM_HI[main]}">` : `<div class="goods">${u.crops.map(c => `<img class="good" src="${PM_HI['good:' + c]}">`).join('')}</div>`;
    const extra = (u.tools || []).filter(t => t !== main).slice(0, 2).map(t => `<span><img src="${PM_HI[t]}"></span>`).join('');
    const badge = st === 'owned' ? '✓' : st === 'wait' ? '🔒' : '';
    d.innerHTML = `<div class="pm-disc">${img}<div class="pm-extra">${extra}</div></div>` + (badge ? `<div class="pm-badge">${badge}</div>` : '') +
      `<div class="pm-label">${unlockName(u)}<br>${st === 'owned' ? '' : `<span class="pm-price">${money(u.cost)}</span>`}</div>`;
    d.querySelector('.pm-disc').addEventListener('click', ev => { ev.stopPropagation(); pmShowCard(u.id); });
    stage.appendChild(d);
  }
  // pulsanti, legenda
  const ctrl = el('div', 'pm-ctrl', '<button data-z="1.25">+</button><button data-z="0.8">−</button><button data-z="fit" title="Tutta la mappa">⤢</button>');
  wrap.appendChild(ctrl);
  wrap.appendChild(el('div', 'pm-legend', `<span><i style="background:#3fa34d"></i>${TR('Sbloccato')}</span><span><i style="background:#ffd966"></i>${TR('Si può sbloccare')}</span><span><i style="background:#5a5f7a"></i>${TR('Serve prima un altro')}</span>`));
  // vista: spostare e zoom
  const W = () => wrap.clientWidth, H = () => wrap.clientHeight;
  const fit = () => { const s = Math.min(W(), H()) / PM.S * 1.02; return { s, x: (W() - PM.S * s) / 2, y: (H() - PM.S * s) / 2 }; };
  if (!pmView) { const s = Math.max(0.4, Math.min(W(), H()) / PM.S * 1.45); pmView = { s, x: W() / 2 - C * s, y: H() / 2 - C * s }; }
  const apply = () => { stage.style.transform = `translate(${pmView.x}px,${pmView.y}px) scale(${pmView.s})`; };
  const zoomAt = (f, px, py) => {
    const s = Math.max(0.2, Math.min(1.6, pmView.s * f));
    pmView.x = px - (px - pmView.x) * s / pmView.s; pmView.y = py - (py - pmView.y) * s / pmView.s; pmView.s = s; apply();
  };
  apply();
  ctrl.addEventListener('click', ev => { const z = ev.target.dataset.z; if (!z) return; if (z === 'fit') { pmView = fit(); apply(); } else zoomAt(+z, W() / 2, H() / 2); });
  wrap.addEventListener('wheel', ev => { ev.preventDefault(); const r = wrap.getBoundingClientRect(); zoomAt(ev.deltaY < 0 ? 1.12 : 1 / 1.12, ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
  const pts = new Map(); let pinch = null, moved = 0;
  wrap.addEventListener('pointerdown', ev => { if (ev.target.closest('.pm-ctrl, .pm-card')) return; pts.set(ev.pointerId, [ev.clientX, ev.clientY]); moved = 0; wrap.classList.add('drag'); });
  window.addEventListener('pointermove', ev => {
    if (!pts.has(ev.pointerId)) return;
    const [ox, oy] = pts.get(ev.pointerId); pts.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = wrap.getBoundingClientRect();
      if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      pinch = d; return;
    }
    pmView.x += ev.clientX - ox; pmView.y += ev.clientY - oy; moved += Math.abs(ev.clientX - ox) + Math.abs(ev.clientY - oy); apply();
  });
  const up = ev => { pts.delete(ev.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) wrap.classList.remove('drag'); };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  if (pmSel !== undefined) pmShowCard(pmSel, true);
}

// scheda dello sblocco scelto (o della città, con quello che c'è già)
function pmShowCard(id, keep) {
  const wrap = document.querySelector('.pm-wrap'); if (!wrap) return;
  const old = wrap.querySelector('.pm-card'); if (old) old.remove();
  document.querySelectorAll('.pm-node.sel').forEach(n => n.classList.remove('sel'));
  if (keep && id === null && !pmSel) return;
  pmSel = id;
  const card = document.createElement('div'); card.className = 'pm-card';
  if (id === null) {
    if (keep) return;
    card.style.setProperty('--c', '#ffd966');
    const ts = START_TOOLS.filter(t => TOOL_INFO[t] && t !== 'field' && !['raise', 'lower', 'level', 'demolish', 'hand'].includes(t));
    card.innerHTML = `<button class="x">✕</button><div class="pm-cimg"><img src="${PM_HI.townHall}"></div><div class="sec">${TR('Si parte con')}</div><h4>${TR('La tua città')}</h4>
      <div class="desc">${ts.map(t => TOOL_INFO[t].label.replace(/ \(.*\)$/, '')).join(' · ')}</div><div class="gives">${TR('colture:')} ${START_CROPS.map(c => CROPS[c].name).join(', ')}</div>`;
  } else {
    const u = UNLOCK_BY_ID[id], sec = PM_SECTORS.find(s => s[0] === pmSec(u)), miss = missingNeeds(u), owned = isUnlocked(id);
    card.style.setProperty('--c', sec[1]);
    const main = pmMainTool(u);
    const imgs = main ? `<img src="${PM_HI[main]}">` + (u.tools || []).filter(t => t !== main).slice(0, 2).map(t => `<img class="small" src="${PM_HI[t]}">`).join('')
      : u.crops.map(c => `<img class="good" src="${PM_HI['good:' + c]}">`).join('');
    const gives = (u.tools || []).map(t => TOOL_INFO[t].label.replace(/ \(.*\)$/, '')).concat((u.crops || []).map(c => CROPS[c].name));
    card.innerHTML = `<button class="x">✕</button><div class="pm-cimg">${imgs}</div><div class="sec">${TR(sec[0])}</div><h4>${unlockName(u)}</h4>
      <div class="desc">${u.desc ? TR(u.desc) : (TOOL_INFO[u.tools[0]].desc || '').split('. ')[0].replace(/\.$/, '') + '.'}</div>
      <div class="gives">${TR('Sblocca:')} ${gives.join(', ')}</div>` +
      (miss.length ? `<div class="need">🔒 ${TR('Serve prima: {list}', { list: miss.map(n => unlockName(UNLOCK_BY_ID[n])).join(', ') })}</div>` : '') +
      (owned ? `<div class="owned">✓ ${TR('Sbloccato')}</div>` : `<button class="buy" ${miss.length || game.money < u.cost ? 'disabled' : ''}>${TR('Sblocca - {m}', { m: money(u.cost) })}</button>`);
    const b = card.querySelector('button.buy');
    if (b) b.addEventListener('click', () => { const r = buyUnlock(id); toast(r.msg); renderProgress(); });
    const n = document.querySelector(`.pm-node[data-unlock="${id}"]`); if (n) n.classList.add('sel');
  }
  card.querySelector('.x').addEventListener('click', () => { pmSel = null; card.remove(); document.querySelectorAll('.pm-node.sel').forEach(n => n.classList.remove('sel')); });
  wrap.appendChild(card);
}
