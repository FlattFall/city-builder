// ---------- Progressi come MAPPA CONCETTUALE (richiesta dell'utente del 09/12, prova approvata) ----------
// Al centro la città, intorno i settori (cerchi colorati con un edificio), poi gli sblocchi su anelli che vanno verso
// fuori: quello che ne vuole prima un altro sta più fuori, collegato con una linea curva del colore del settore.
// Immagini degli edifici disegnate con le funzioni vere del gioco a 3 volte la grandezza delle icone e centrate.
// Si sposta trascinando, zoom con la rotella / due dita / pulsanti; clic su uno sblocco = scheda con Sblocca.
// Stile in style.css (.pm-*). Prova a parte: tools/dev/progress-map-proposal.js (foto).

const PM_SECTORS = [   // ordine intorno al cerchio (dall'alto, in senso orario), colore e edificio del cerchio del settore
  ['Agroalimentare', '#8bbf3a', 'farm'], ['Legno', '#b07a3f', 'sawmill'], ['Tessile', '#b65ec9', 'textileMill'],
  ['Industria', '#8a8f99', 'steelMill'], ['Petrolio', '#e0703a', 'refinery'], ['Energia', '#f2c230', 'windPlant'], ['Rifiuti', '#4fb08a', 'recycling'],
  ['Servizi', '#e05050', 'hospital'], ['Istruzione', '#4f8ff0', 'university'], ['Parchi', '#3fa34d', 'bigPark'], ['Cultura', '#9b59d0', 'theatre'], ['Turismo', '#e86aa8', 'hotel'], ['Commercio', '#e0803a', 'mall'],
  ['Strade', '#9aa6b8', 'busDepot'], ['Trasporti', '#d9a441', 'trainStation'],
];
const PM = { S: 2900, RH: 530, R0: 830, RD: 210, stagger: 120, gap: 0.9, minW: 2.1 };   // RH 530 (era 450): con 15 settori i cerchi di Turismo e Commercio si toccavano
const PM_HI = {};   // immagini grandi degli edifici (3x le icone)

// immagine spostata in mezzo alla tela (alcune icone, come la stazione 4x2, non erano centrate)
function pmCentered(cv) {
  const W = cv.width, H = cv.height, d = cv.getContext('2d').getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return cv.toDataURL();
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  out.getContext('2d').drawImage(cv, Math.round((W - (x1 - x0 + 1)) / 2) - x0, Math.round((H - (y1 - y0 + 1)) / 2) - y0);
  return out.toDataURL();
}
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
    return pmCentered(cv);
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


let pmView = null, pmSel = null, pmCenter = null;
// trascinare e pizzicare: un solo gruppo di ascoltatori sulla finestra (la mappa si ridisegna spesso)
const PM_DRAG = { pts: new Map(), pinch: null, moved: 0, wrap: null };
window.addEventListener('pointermove', ev => {
  const D = PM_DRAG; if (!D.pts.has(ev.pointerId) || !D.wrap) return;
  const [ox, oy] = D.pts.get(ev.pointerId); D.pts.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (D.pts.size === 2) {
    const [a, b] = [...D.pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = D.wrap.getBoundingClientRect();
    if (D.pinch) D.zoomAt(d / D.pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
    D.pinch = d; D.moved += 99; return;
  }
  pmView.x += ev.clientX - ox; pmView.y += ev.clientY - oy; D.moved += Math.abs(ev.clientX - ox) + Math.abs(ev.clientY - oy); D.apply();
});
const pmUp = ev => { const D = PM_DRAG; D.pts.delete(ev.pointerId); if (D.pts.size < 2) D.pinch = null; if (!D.pts.size && D.wrap) D.wrap.classList.remove('drag'); };
window.addEventListener('pointerup', pmUp); window.addEventListener('pointercancel', pmUp);

function renderProgressMap() {
  pmHiIcons();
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
  root.querySelector('.pm-disc').addEventListener('click', () => { if (PM_DRAG.moved < 8) pmShowCard(null); });
  stage.appendChild(root);
  for (const h of L.hubs) {
    const d = el('div', 'pm-node pm-hub');
    d.style.left = h.x + 'px'; d.style.top = h.y + 'px'; d.style.setProperty('--c', h.col);
    const got = h.us.filter(u => isUnlocked(u.id)).length;
    d.innerHTML = `<div class="pm-disc"><img class="main" src="${PM_HI[h.tool]}"></div><div class="pm-label">${h.us.length ? h.us[0].sector : TR(h.name)}<span class="pm-count">${got}/${h.us.length}</span></div>`;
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
    d.querySelector('.pm-disc').addEventListener('click', ev => { ev.stopPropagation(); if (PM_DRAG.moved < 8) pmShowCard(u.id); });
    stage.appendChild(d);
  }
  // pulsanti, legenda
  const ctrl = el('div', 'pm-ctrl', `<button data-z="1.25">+</button><button data-z="0.8">−</button><button data-z="fit" title="${TR('Tutta la mappa')}">⤢</button>`);
  wrap.appendChild(ctrl);
  wrap.appendChild(el('div', 'pm-legend', `<span><i style="background:#3fa34d"></i>${TR('Sbloccato')}</span><span><i style="background:#ffd966"></i>${TR('Si può sbloccare')}</span><span><i style="background:#5a5f7a"></i>${TR('Serve prima un altro')}</span>`));
  // vista: spostare e zoom
  const W = () => wrap.clientWidth, H = () => wrap.clientHeight;
  const fit = () => { const s = Math.min(W(), H()) / PM.S * 1.02; return { s, x: (W() - PM.S * s) / 2, y: (H() - PM.S * s) / 2 }; };
  if (!pmView) { const s = Math.max(0.4, Math.min(W(), H()) / PM.S * 1.45); pmView = { s, x: W() / 2 - C * s, y: H() / 2 - C * s }; }
  if (pmCenter && L.nodes[pmCenter]) {   // aperta da uno strumento bloccato: quello sblocco in mezzo, ingrandito
    const n = L.nodes[pmCenter], s = Math.max(pmView.s, 0.8); pmView = { s, x: W() * 0.4 - n.x * s, y: H() / 2 - n.y * s }; pmSel = pmCenter; pmCenter = null;
  }
  const apply = () => { stage.style.transform = `translate(${pmView.x}px,${pmView.y}px) scale(${pmView.s})`; };
  const zoomAt = (f, px, py) => {
    const s = Math.max(0.2, Math.min(1.6, pmView.s * f));
    pmView.x = px - (px - pmView.x) * s / pmView.s; pmView.y = py - (py - pmView.y) * s / pmView.s; pmView.s = s; apply();
  };
  apply();
  ctrl.addEventListener('click', ev => { const z = ev.target.dataset.z; if (!z) return; if (z === 'fit') { pmView = fit(); apply(); } else zoomAt(+z, W() / 2, H() / 2); });
  wrap.addEventListener('wheel', ev => { ev.preventDefault(); const r = wrap.getBoundingClientRect(); zoomAt(ev.deltaY < 0 ? 1.12 : 1 / 1.12, ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
  wrap.addEventListener('pointerdown', ev => { if (ev.target.closest('.pm-ctrl, .pm-card')) return; PM_DRAG.pts.set(ev.pointerId, [ev.clientX, ev.clientY]); PM_DRAG.moved = 0; wrap.classList.add('drag'); });
  PM_DRAG.wrap = wrap; PM_DRAG.zoomAt = zoomAt; PM_DRAG.apply = apply;
  if (pmSel) pmShowCard(pmSel, true);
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
    card.innerHTML = `<button class="x">✕</button><div class="pm-cimg">${imgs}</div><div class="sec">${u.sector}</div><h4>${unlockName(u)}</h4>
      <div class="desc">${u.desc ? u.desc : (TOOL_INFO[u.tools[0]].desc || '').split('. ')[0].replace(/\.$/, '') + '.'}</div>
      <div class="gives">${TR('Sblocca:')} ${gives.join(', ')}</div>` +
      (miss.length ? `<div class="need">🔒 ${TR('Serve prima: {list}', { list: miss.map(n => unlockName(UNLOCK_BY_ID[n])).join(', ') })}</div>` : '') +
      (typeof scenUnlockBanned === 'function' && scenUnlockBanned(u) && !owned ? `<div class="need">⛔ ${TR('Vietato in questo scenario')}</div>` :
      owned ? `<div class="owned">✓ ${TR('Sbloccato')}</div>` : `<button class="buy" id="unlock-${id}" ${miss.length || game.money < u.cost ? 'disabled' : ''}>${TR('Sblocca - {m}', { m: money(u.cost) })}</button>`);
    const b = card.querySelector('button.buy');
    if (b) b.addEventListener('click', () => { const r = buyUnlock(id); toast(r.msg); renderProgress(); });
    const n = document.querySelector(`.pm-node[data-unlock="${id}"]`); if (n) n.classList.add('sel');
  }
  card.querySelector('.x').addEventListener('click', () => { pmSel = null; card.remove(); document.querySelectorAll('.pm-node.sel').forEach(n => n.classList.remove('sel')); });
  wrap.appendChild(card);
}
