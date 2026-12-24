// ---------- Disegni del settore energia e petrolio ----------
// Stesso stile degli altri edifici (box, contorni, parti ordinate con drawParts). Qui ci sono
// anche il cilindro (serbatoi, torri di raffreddamento, colonne) e le parti animate
// (pale eoliche, pompa del pozzo, fiamma): quando si vedono, animSeen = true fa ridisegnare.

// Cilindro verticale con centro (cu, cv) del riquadro, raggio r (in tile), alto hp pixel
function cyl(c, ax, ay, base, cu, cv, r, hp, col) {
  const [x0, y0] = iso(ax, ay, cu, cv, base), [x1, y1] = iso(ax, ay, cu, cv, base + hp / STEP);
  const rx = r * TW * 0.7071, ry = r * TH * 0.7071;
  c.fillStyle = col.l;                                    // metà sinistra (alla luce)
  c.beginPath(); c.moveTo(x1 - rx, y1); c.lineTo(x0 - rx, y0); c.ellipse(x0, y0, rx, ry, 0, Math.PI, Math.PI / 2, true); c.lineTo(x1, y1 + ry); c.closePath(); c.fill();
  c.fillStyle = col.r;                                    // metà destra (in ombra)
  c.beginPath(); c.moveTo(x1, y1 + ry); c.lineTo(x0, y0 + ry); c.ellipse(x0, y0, rx, ry, 0, Math.PI / 2, 0, true); c.lineTo(x1 + rx, y1); c.closePath(); c.fill();
  if (col.band) for (const f of col.band) {               // fasce colorate (camini, colonne)
    const yb = y0 + (y1 - y0) * f;
    c.fillStyle = col.bandColor || '#d94141';
    c.beginPath(); c.ellipse(x0, yb, rx, ry, 0, 0, Math.PI); c.lineTo(x0 - rx, yb - 1.4); c.ellipse(x0, yb - 1.4, rx, ry, 0, Math.PI, 0, true); c.closePath(); c.fill();
  }
  c.fillStyle = col.t;
  c.beginPath(); c.ellipse(x1, y1, rx, ry, 0, 0, Math.PI * 2); c.fill();
  if (col.hollow) { c.fillStyle = col.hollow; c.beginPath(); c.ellipse(x1, y1, rx * 0.75, ry * 0.75, 0, 0, Math.PI * 2); c.fill(); }
  if (DETAIL) {
    c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 0.4;
    c.beginPath(); c.ellipse(x1, y1, rx, ry, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(x1 - rx, y1); c.lineTo(x0 - rx, y0); c.ellipse(x0, y0, rx, ry, 0, Math.PI, 0, true); c.lineTo(x1 + rx, y1); c.stroke();
    aline(c, [x1 - rx * 0.55, y1 + ry * 0.4], [x0 - rx * 0.55, y0 + ry * 0.4], '#ffffff', 0.25);   // riflesso
  }
  return base + hp / STEP;
}

// Parti di un edificio 1x1 (carbonaia, pozzo, distributore): come drawParts ma nel riquadro 1x1
function drawParts1(c, x, y, base, r, parts) {
  const items = parts.map((p, i) => {
    const b = rotBox(p.box.map(v => v * 2), r).map(v => v / 2);
    return { p, b, i, depth: b[2] + b[3] };
  });
  for (const { p, b } of sortParts(items)) {
    if (p.cyl) cyl(c, x, y, base + (p.z || 0) / STEP, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.min(b[2] - b[0], b[3] - b[1]) / 2, p.h, p.col);
    else box(c, x, y, base + (p.z || 0) / STEP, b[0], b[1], b[2], b[3], p.h, p.col);
    if (p.after) p.after(b);
  }
}
// Parti 2x2 con anche i cilindri (cyl: true) e una quota di partenza (z, in pixel)
// group: pezzi che si sovrappongono (es. la gru: gambe, telaio, braccio) si ordinano tra loro come
// gruppo unico rispetto agli altri pezzi; dentro, dal basso verso l'alto e poi dal fondo al davanti
function drawParts2(c, ax, ay, base, r, parts, one) {   // one = edificio 1x1 (riquadri da 0 a 1)
  if (!one && typeof agSet === "function") agSet(c, ax, ay, base, r);   // i pezzi disegnati a mano (panchine, siepi...) usano agP
  if (window.FLOOD_LOT && !window.FLOOD_LOT.done) floodLotDraw(c);   // edificio allagato: l'acqua (o il fango) nel lotto prima dei pezzi (events.js)
  const rb = bx => one ? rotBox(bx.map(v => v * 2), r).map(v => v / 2) : rotBox(bx, r);
  const flat = [];
  for (const p of parts) {
    if (!p.group) { flat.push(p); continue; }
    const bs = p.group.map(q => q.box);
    // quota del gruppo = dal pezzo più basso al più alto (09/12): senza, un gruppo appoggiato su un altro pezzo (cartelli e
    // tabellone sul marciapiede della stazione) si ordinava solo per profondità, l'ordine si incastrava e il marciapiede
    // finiva disegnato sopra il tetto dell'ala in due rotazioni
    const zs = p.group.map(q => q.z || 0), hs = p.group.map(q => q.h), z0 = Math.min(...zs);
    const zr = hs.every(h => h != null) ? { z: z0, h: Math.max(...p.group.map(q => (q.z || 0) + q.h)) - z0 } : {};
    flat.push({ box: [Math.min(...bs.map(b => b[0])), Math.min(...bs.map(b => b[1])), Math.max(...bs.map(b => b[2])), Math.max(...bs.map(b => b[3]))], group: p.group, ...zr });
  }
  // edificio a strati (layers.js): i pezzi sono segmenti del cancello; nel disegno vero si fanno solo quelli che toccano una zona viva
  const G = typeof LGATE !== 'undefined' && c === LGATE && LGATE.mode && !LGATE.lvl ? LGATE : null;
  const call = G ? G.partsBegin(flat.length, ax, ay, base) : 0;
  const items = flat.map((p, i) => { const b = rb(p.box); return { p, b, i, depth: b[2] + b[3] }; });
  // cose del giardino (anim.js): chi esce di casa ci gira intorno (fontane, panchine, siepi, auto, il tronco degli alberi)
  if (DOOR_COLLECT && !one) for (const p of parts) for (const q of (p.group || [p])) {
    if ((q.z || 0) >= 3 || (!q.draw && !(q.h >= 2))) continue;
    const b = rb(q.walk || q.box);
    DOOR_COLLECT.soft.push([ax + b[0], ay + b[1], ax + b[2], ay + b[3]]);
  }
  // passanti che escono o entrano dalla porta (anim.js): pezzi come gli altri, così muri, alberi e siepi davanti li coprono
  if (LOT_CUR && !LOT_CUR.used && !one && LOT_CUR.b.ax === ax && LOT_CUR.b.ay === ay) lotParts(c, LOT_CUR, items, ax, ay);
  if (G && G.mode === 4) { G.collect(call, items, flat.length); G.partsEnd(); return; }   // solo per sapere dove sono i pezzi che si spostano
  let pedsDone = null;   // passanti del lotto già disegnati (per pedOverLow)
  for (const it of (G && (G.mode >= 2 || G.fast) && !G.failed ? layerOrder(G, call, items, flat.length) : sortParts(items))) {
    if (G) G.itemBegin(call, it.i < flat.length ? it.i : -1, it.b, it.p);
    if (!it.p.group) { drawPart2(c, ax, ay, base, r, it.p, it.b, G); if (pedsDone && !it.p.draw) pedOverLow(c, ax, ay, base, pedsDone, it.p, it.b); }
    else {
      const subs = it.p.group.map((q, n) => { const b = rb(q.box); return { q, b, n, z: q.z || 0, depth: b[2] + b[3] }; })
        .sort((x, y) => x.z - y.z || x.depth - y.depth);
      for (const sub of subs) if (!G || G.sub(sub.n)) { drawPart2(c, ax, ay, base, r, sub.q, sub.b, G); if (pedsDone && !sub.q.draw) pedOverLow(c, ax, ay, base, pedsDone, sub.q, sub.b); }   // a strati: ogni pezzo del gruppo è un segmento
    }
    if (it.p.ped) (pedsDone || (pedsDone = [])).push(it.p.ped);
    if (G) G.itemEnd();
  }
  if (G) G.partsEnd();
}
// Passante che sta DIETRO un pezzo più basso di lui (14/12, l'utente: uscendo dalla villa bianca "il suolo gli passa
// sopra"): il pezzo si disegna dopo di lui e il suo tetto (grigio chiaro, sembra il suolo) gli copriva la testa, che
// invece spunta sopra. Dopo il pezzo si ridisegna il passante solo dentro il tetto del pezzo e solo sopra la sua
// altezza: i muri davanti lo coprono ancora, la testa che supera il tetto si vede.
const PED_TALL = 13;   // altezza di un passante (px, con i capelli)
function pedOverLow(c, ax, ay, base, peds, q, b) {
  if (q.h == null || q.ped || q.roof || q.chimney) return;   // col tetto a falde sopra non vale (il tetto è più alto)
  const top = (q.z || 0) + q.h;
  if (top < 2 || top >= PED_TALL) return;
  const zt = base + top / STEP, poly = [iso(ax, ay, b[0], b[1], zt), iso(ax, ay, b[2], b[1], zt), iso(ax, ay, b[2], b[3], zt), iso(ax, ay, b[0], b[3], zt)];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  for (const p of peds) {
    const f = iso(0, 0, p.pos.mx, p.pos.my, p.pos.h), cut = f[1] - top;   // sopra questa riga: più in alto del pezzo
    if (f[0] + 8 < x0 || f[0] - 8 > x1 || f[1] - PED_TALL - 2 > y1 || cut < y0) continue;
    c.save();
    c.beginPath(); c.moveTo(...poly[0]); for (let k = 1; k < 4; k++) c.lineTo(...poly[k]); c.closePath(); c.clip();
    c.beginPath(); c.rect(x0 - 20, y0 - 40, x1 - x0 + 40, cut - (y0 - 40)); c.clip();
    drawPed(c, p);
    c.restore();
  }
}
function drawPart2(c, ax, ay, base, r, p, b, G) {   // G = cancello degli edifici a strati (layers.js), se il pezzo è un suo segmento
  const z0 = base + (p.z || 0) / STEP;
  let top;
  if (p.draw) { p.draw(b, z0); return; }   // pezzo disegnato a mano (es. un veicolo parcheggiato)
  if (DOOR_COLLECT && p.h >= 5 && (p.z || 0) < 2) DOOR_COLLECT.boxes.push([ax + b[0], ay + b[1], ax + b[2], ay + b[3], p.h]);   // muri (anim.js)
  // edificio allagato (events.js): il pezzo parte dal pelo dell'acqua; se è tutto sotto non si disegna
  let fz = 0;
  if (window.FLOOD_LOT) { fz = floodPartCut(ax, ay, b, p); if (fz < 0) return; }
  const zb = fz ? z0 + fz / STEP : z0, hh = fz ? p.h - fz : p.h;
  if (p.cyl) top = cyl(c, ax, ay, zb, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.min(b[2] - b[0], b[3] - b[1]) / 2, hh, p.col);
  else top = box(c, ax, ay, zb, b[0], b[1], b[2], b[3], hh, p.col);
  let chim = null;
  if (p.roof) {
    const alongV = ((r & 1) === 1) !== !!p.roof.cross;   // cross: colmo lungo v (ali lunghe)
    const R = [b[0] - 0.04, b[1] - 0.04, b[2] + 0.04, b[3] + 0.04];
    if (p.chimney) chim = chimneyOn(c, ax, ay, top, R, p.roof.rh, alongV, rotBox(p.chimney.box, r), p.chimney);
    gableRoof(c, ax, ay, top, R[0], R[1], R[2], R[3], p.roof.rh, Object.assign({ gableL: p.col.l }, p.roof), alongV, chim && chim.back ? chim.draw : null);
    if (chim && !chim.back) chim.draw();
  }
  if (p.doors) {
    if (fz > 0) { c.save(); floodClipAbove(c, ax, ay, b, zb); }   // porte e finestre solo sopra l'acqua
    for (const d of p.doors) drawDoor(c, ax, ay, z0, r, p.box, d);
    if (fz > 0) c.restore();
  }
  if (window.FLOOD_LOT && !fz) floodMudBand(c, ax, ay, b, z0, p);   // la riga del fango sui muri dove l'acqua è arrivata
  if (p.after) { if (G) G.after(); p.after(b, top); }   // le decorazioni a mano (bandiere, fumo, insegne): segmento a parte
}

// Camino su un tetto a due falde (richiesta dell'utente del 01/12: i camini erano sospesi o sbucavano davanti al colmo):
// parte dalla superficie del tetto nel suo punto più basso e sale di `over` px sopra il colmo. Sulla falda dietro si
// disegna tra le due falde (la falda davanti copre la base, come in drawHouse), su quella davanti dopo il tetto.
function chimneyOn(c, ax, ay, top, R, rh, alongV, cb, opt) {
  const [u0, v0, u1, v1] = R, mid = alongV ? (u0 + u1) / 2 : (v0 + v1) / 2, half = alongV ? (u1 - u0) / 2 : (v1 - v0) / 2;
  const far = alongV ? Math.max(Math.abs(cb[0] - mid), Math.abs(cb[2] - mid)) : Math.max(Math.abs(cb[1] - mid), Math.abs(cb[3] - mid));
  const zb = top + rh * Math.max(0, 1 - far / half) / STEP;   // livello della base (sul tetto)
  const ztop = top + (rh + (opt.over ?? 3)) / STEP;
  const center = alongV ? (cb[0] + cb[2]) / 2 : (cb[1] + cb[3]) / 2;
  const col = opt.col || { l: '#9c5b45', r: '#7d4637', t: '#5a3a30' };
  return { back: center < mid, draw: () => box(c, ax, ay, zb, cb[0], cb[1], cb[2], cb[3], (ztop - zb) * STEP, col) };
}
function smokePuff(c, x, y, k) {   // nuvolette di fumo che salgono piano
  if (!DETAIL) return;
  animSeen = true;
  for (let i = 0; i < 3; i++) {
    const t = (animT * 0.35 + i / 3 + k) % 1;
    c.fillStyle = 'rgba(210,210,215,' + (0.55 * (1 - t)).toFixed(2) + ')';
    c.beginPath(); c.arc(x + t * 5, y - t * 10, 1.4 + t * 2.4, 0, Math.PI * 2); c.fill();
  }
}

const CONCRETE = { l: '#c9c6bd', r: '#a8a59c', t: '#dcd9d0' };
const STEEL_PART = { l: '#b8bec6', r: '#8f959d', t: '#d6dbe0' };
const TANK = { l: '#f2f2ee', r: '#cfd1cc', t: '#e4e6e2' };
const CRANE = { l: '#e8c23a', r: '#c9a42a', t: '#f2d870' };

// Giacimenti di petrolio: con il pozzo o la piattaforma in mano si vedono le macchie scure
// (0.68.0) giacimenti, falde e zone calde: il valore di ogni tile è un rumore che costa e con lo strumento in mano si
// chiedeva di nuovo per ogni tile a ogni fotogramma. Si ricorda finché non cambiano mappa o terreno.
const SPOT_MEMO = new Map();
function spotAt(fn, x, y) {
  const N = game.size, v = game.terrVer || 0;
  let m = SPOT_MEMO.get(fn);
  if (!m || m.map !== game.map || m.ver !== v || m.seed !== game.seed) SPOT_MEMO.set(fn, m = { map: game.map, ver: v, seed: game.seed, a: new Float32Array(N * N).fill(-1) });
  const i = y * N + x;
  return m.a[i] >= 0 ? m.a[i] : (m.a[i] = fn(x, y));
}
function drawOilSpot(c, x, y) {
  const o = spotAt(oilAt, x, y);
  if (!o) return;
  const P = surface(x, y);
  c.fillStyle = 'rgba(20,16,12,' + (0.15 + 0.45 * o).toFixed(2) + ')';
  c.beginPath(); c.moveTo(...P(0.08, 0.08)); c.lineTo(...P(0.92, 0.08)); c.lineTo(...P(0.92, 0.92)); c.lineTo(...P(0.08, 0.92)); c.closePath(); c.fill();
}

// ---------- Rete elettrica: tralicci, sottostazione, fili ----------
// Traliccio dell'alta tensione: torre a traliccio (4 gambe che si stringono, controventi a X),
// due mensole con gli isolatori. Le mensole stanno di traverso rispetto ai fili (b.armV).
const PYLON_TOP = 44, PYLON_ARM = 34;
function pylonArmEnds(x, y, base, armV) {   // punti dove si attaccano i fili (due per lato)
  const P = (u, v) => iso(x, y, u, v, base + (PYLON_ARM - 3) / STEP);
  return armV ? [P(0.5, 0.08), P(0.5, 0.92)] : [P(0.08, 0.5), P(0.92, 0.5)];
}
function drawPylon(c, x, y, base, armV, onWater) {
  if (onWater) {   // sull'acqua: plinto di cemento che esce dall'acqua
    box(c, x, y, base - 0.15, 0.2, 0.2, 0.8, 0.8, 0.15 * STEP + 3, { l: '#a3a39b', r: '#86867f', t: '#bcbcb4', plain: true });
    base += 3 / STEP;
  }
  const P = (u, v, h) => iso(x, y, u, v, base + h / STEP);
  const at = h => { const k = h / PYLON_TOP, w = 0.22 - 0.16 * k; return [0.5 - w, 0.5 + w]; };   // gambe che si stringono
  const leg = (su, sv, h) => { const [a, b] = at(h); return P(su < 0 ? a : b, sv < 0 ? a : b, h); };
  const line = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); };
  const STEEL_D = '#4d525a', STEEL_L = '#8c929b';
  // ombra a terra
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.beginPath(); for (const [u, v] of [[0.26, 0.26], [0.74, 0.26], [0.74, 0.74], [0.26, 0.74]]) { const p = P(u, v, 0); c.lineTo(...p); } c.closePath(); c.fill();
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const backFirst = legs.slice().sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  const levels = [0, 10, 19, 27, PYLON_ARM, PYLON_TOP];
  for (const [su, sv] of backFirst) {
    const front = su + sv > 0;
    line(leg(su, sv, 0), leg(su, sv, PYLON_TOP), front ? STEEL_L : STEEL_D, DETAIL ? 1.1 : 1.3);
  }
  if (DETAIL) {   // controventi a X sulle due facce visibili, e i traversi
    for (const [a, b] of [[[-1, 1], [1, 1]], [[1, -1], [1, 1]]]) {
      for (let i = 0; i < levels.length - 1; i++) {
        const h0 = levels[i], h1 = levels[i + 1];
        line(leg(...a, h0), leg(...b, h1), STEEL_D, 0.5);
        line(leg(...b, h0), leg(...a, h1), STEEL_D, 0.5);
        line(leg(...a, h1), leg(...b, h1), STEEL_L, 0.6);
      }
    }
  }
  // mensole con gli isolatori
  for (const [h, len] of [[PYLON_ARM, 0.42], [PYLON_ARM + 7, 0.3]]) {
    const A = armV ? P(0.5, 0.5 - len, h) : P(0.5 - len, 0.5, h), B = armV ? P(0.5, 0.5 + len, h) : P(0.5 + len, 0.5, h);
    line(A, B, STEEL_L, 1.3);
    if (DETAIL) for (const p of [A, B]) { line(p, [p[0], p[1] + 3], '#d9dde2', 1.4); }   // isolatori
  }
  line(P(0.5, 0.5, PYLON_TOP), P(0.5, 0.5, PYLON_TOP + 4), STEEL_L, 1);   // punta
}

// Palo della luce di legno (bassa tensione): palo marrone con la traversa e due isolatori
const POLE_TOP = 22;
function drawPole(c, x, y, base, armV, feed) {
  const P = (u, v, h) => iso(x, y, u, v, base + h / STEP);
  const line = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); };
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.beginPath(); c.ellipse(...P(0.5, 0.5, 0), 3, 1.5, 0, 0, Math.PI * 2); c.fill();
  if (feed) {   // collegato al cavo sotto la strada: pozzetto di cemento a terra dalla parte della strada
    const u = 0.5 + feed[0] * 0.28, v = 0.5 + feed[1] * 0.28;
    box(c, x, y, base, u - 0.1, v - 0.1, u + 0.1, v + 0.1, 2, { l: '#9a9a92', r: '#7f7f78', t: '#b4b4ac', plain: true });
  }
  line(P(0.5, 0.5, 0), P(0.5, 0.5, POLE_TOP + 2), '#4a3020', 2.6);
  line(P(0.5, 0.5, 0), P(0.5, 0.5, POLE_TOP + 2), '#7a5434', 1.4);
  const A = armV ? P(0.5, 0.28, POLE_TOP) : P(0.28, 0.5, POLE_TOP), B = armV ? P(0.5, 0.72, POLE_TOP) : P(0.72, 0.5, POLE_TOP);
  line(A, B, '#5e3f27', 1.6);
  for (const p of [A, B]) { c.fillStyle = '#d9dde2'; c.fillRect(p[0] - 0.8, p[1] - 2.5, 1.6, 2.5); }
  if (feed) {   // cavo che scende lungo il palo ed entra nel pozzetto (poi va sotto terra fino alla strada)
    const u = 0.5 + feed[0] * 0.28, v = 0.5 + feed[1] * 0.28;
    const top = P(0.5 + feed[0] * 0.05, 0.5 + feed[1] * 0.05, POLE_TOP - 1), mid = P(0.5 + feed[0] * 0.05, 0.5 + feed[1] * 0.05, 3), bot = P(u, v, 2);
    c.strokeStyle = '#1e1e22'; c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(...top); c.lineTo(...mid); c.lineTo(...bot); c.stroke();
  }
}
function poleArmEnds(x, y, base, armV) {
  const P = (u, v) => iso(x, y, u, v, base + (POLE_TOP + 2.5) / STEP);
  return armV ? [P(0.5, 0.28), P(0.5, 0.72)] : [P(0.28, 0.5), P(0.72, 0.5)];
}

// Fili: alta tensione tra i tralicci (due fili che pendono un po') e dal traliccio alla sottostazione;
// bassa tensione tra i pali di legno e dal palo agli edifici. Sopra la città, dopo tutti i tile.
function drawPowerLines(c) {
  const E = game.elec;
  if (!E) return;
  const elevOf = b => game.map[b.ay][b.ax].elev + (b.kind === 'pylon' && game.map[b.ay][b.ax].type === T.WATER ? 3 / STEP : 0);
  // fili tutti fuori dallo schermo: non si disegnano (13/12: prima si tracciavano sempre tutti i fili della città)
  const T0 = c.getTransform(), vz = T0.a || 1, vx0 = -T0.e / vz - 4, vx1 = (c.canvas.width - T0.e) / vz + 4, vy0 = -T0.f / vz - 4, vy1 = (c.canvas.height - T0.f) / vz + 4;
  const sag = (p, q) => {
    if ((p[0] < vx0 && q[0] < vx0) || (p[0] > vx1 && q[0] > vx1) || (p[1] < vy0 - 24 && q[1] < vy0 - 24) || (p[1] > vy1 && q[1] > vy1)) return;
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 3 + d * 0.06];
    c.beginPath(); c.moveTo(...p); c.quadraticCurveTo(...m, ...q); c.stroke();
  };
  const pair = (ea, eb) => {   // si collegano i due capi più vicini fra loro (così i fili non si incrociano)
    const d0 = Math.hypot(ea[0][0] - eb[0][0], ea[0][1] - eb[0][1]) + Math.hypot(ea[1][0] - eb[1][0], ea[1][1] - eb[1][1]);
    const d1 = Math.hypot(ea[0][0] - eb[1][0], ea[0][1] - eb[1][1]) + Math.hypot(ea[1][0] - eb[0][0], ea[1][1] - eb[0][1]);
    if (d0 <= d1) { sag(ea[0], eb[0]); sag(ea[1], eb[1]); } else { sag(ea[0], eb[1]); sag(ea[1], eb[0]); }
  };
  const top = o => { const d = BUILDINGS[o.kind]; return o.kind === 'substation' ? substationTop(o, elevOf(o)) : iso(o.ax, o.ay, d.w / 2, d.h / 2, elevOf(o) + Math.min(d.height, 30) * 0.6 / STEP); };
  c.lineWidth = DETAIL ? 0.7 : 0.9; c.strokeStyle = 'rgba(28, 30, 36, 0.85)';
  for (const [a, b] of E.wires) pair(pylonArmEnds(a.ax, a.ay, elevOf(a), a.armV), pylonArmEnds(b.ax, b.ay, elevOf(b), b.armV));
  // tralicci sul bordo: i fili escono dalla mappa (si vede che la rete è collegata fuori)
  const N = game.size;
  for (const b of game.buildings.values()) {
    if (b.kind !== 'pylon') continue;
    const dx = b.ax === 0 ? -1 : b.ax === N - 1 ? 1 : 0, dy = b.ay === 0 ? -1 : b.ay === N - 1 ? 1 : 0;
    if (!dx && !dy) continue;
    const ends = pylonArmEnds(b.ax, b.ay, elevOf(b), b.armV);
    const o0 = iso(b.ax, b.ay, 0.5, 0.5, 0), o1 = iso(b.ax + dx * 4, b.ay + dy * 4, 0.5, 0.5, 0);
    const off = [o1[0] - o0[0], o1[1] - o0[1]];
    for (const e of ends) {
      const g = c.createLinearGradient(e[0], e[1], e[0] + off[0], e[1] + off[1]);
      // chiari: fuori dalla mappa lo sfondo è scuro e i fili neri non si vedrebbero
      g.addColorStop(0, 'rgba(28, 30, 36, 0.85)'); g.addColorStop(0.2, 'rgba(170, 180, 196, 0.9)'); g.addColorStop(1, 'rgba(170, 180, 196, 0)');
      c.strokeStyle = g; sag(e, [e[0] + off[0], e[1] + off[1] - 6]);
    }
    // fulmine azzurro dove i fili escono: la rete è collegata fuori mappa
    const m = [(ends[0][0] + ends[1][0]) / 2 + off[0] * 0.55, (ends[0][1] + ends[1][1]) / 2 + off[1] * 0.55 + 2];
    c.globalAlpha = 0.8 + 0.2 * Math.sin(animT * 3); animSeen = true;
    c.fillStyle = '#6fe3ff'; c.beginPath();
    c.moveTo(m[0] + 1.5, m[1] - 7); c.lineTo(m[0] - 3.5, m[1] + 0.5); c.lineTo(m[0] - 0.2, m[1] + 0.5); c.lineTo(m[0] - 1.5, m[1] + 7); c.lineTo(m[0] + 3.5, m[1] - 0.8); c.lineTo(m[0] + 0.2, m[1] - 0.8);
    c.closePath(); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = 'rgba(28, 30, 36, 0.85)';
  }
  for (const [p, o] of E.links) sag(iso(p.ax, p.ay, 0.5, 0.5, elevOf(p) + (PYLON_ARM - 3) / STEP), top(o));
  c.lineWidth = DETAIL ? 0.6 : 0.8; c.strokeStyle = 'rgba(40, 32, 24, 0.8)';
  for (const [a, b] of E.lvWires) pair(poleArmEnds(a.ax, a.ay, elevOf(a), a.armV), poleArmEnds(b.ax, b.ay, elevOf(b), b.armV));
  for (const [p, o] of E.lvLinks) {
    const from = iso(p.ax, p.ay, 0.5, 0.5, elevOf(p) + POLE_TOP / STEP);
    sag(from, top(o));
  }
}
