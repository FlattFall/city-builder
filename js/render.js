// ---------- Disegno ----------
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

const ROAD_COLOR = '#5c5c66';
const RAMP_LIGHT = '#6b6b76';   // rampa che sale verso il fondo (guarda verso di noi)
const RAMP_DARK = '#4d4d57';    // rampa che sale verso il davanti
const CURB_COLOR = '#a0a0a8';
const LANE_COLOR = '#e8d24a';
const DIRT_COLORS = ['#a07c4c', '#ad8a59', '#8c6a3d'];  // piano, rampa chiara, rampa scura
const DIRT_EDGE = '#7d5f38';
const HW_COLORS = ['#44444e', '#51515c', '#393942'];     // autostrada: piano, rampa chiara, rampa scura
const HW_LINE = '#f2f2f2', RAIL_GUARD = '#8f959d', GUARD_POST = '#7e848c';
const DECK = { top: ROAD_COLOR, l: '#a7a7ae', r: '#86868e', pillarL: '#b3b3ba', pillarR: '#8e8e96', rail: '#dfe2e6' };
const BALLAST = '#8d8273', SLEEPER = '#5e4128', STEEL = '#d5dade';
const SOIL = '#8b5e34';
const GROUND = { farm: '#b89a5e', warehouse: '#9a9a92', factory: '#8f8f88', supermarket: '#9a9a92', hypermarket: '#73777d',
  cowFarm: '#7cbf5a', chickenFarm: '#c9b07a', pigFarm: '#9a7a52', sheepFarm: '#8fc96a', dairy: '#9a9a92', slaughterhouse: '#8f8f88',
  forestry: '#8a6a40', sawmill: '#a08a64', furnitureFactory: '#8f8f88', furnitureStore: '#9a9a92',
  goodsWarehouse: '#9a9a92', textileMill: '#8f8f88', clothingFactory: '#8f8f88', clothingStore: '#9a9a92',
  charcoalKiln: '#7a6a50', coalPlant: '#7a7a74', solarPlant: '#a9c48a', refinery: '#8f8f88', port: '#9a9a92', oilWell: '#8a7a5a', gasStation: '#8f8f88', fishery: '#aaa69b', cannery: '#a7a59e', winery: '#c9b48c',
  hotel: '#cfc9bc', museum: '#d8d0bf', cinema: '#cfc9bc', theatre: '#d8d0bf', library: '#cfc9bc', pool: '#e8e4da', prison: '#bdb8ae', court: '#d8d0bf', postOffice: '#c9c6bd', bank: '#cfcabe', mall: '#7d8187', officeSmall: '#cdc9bf', officeMid: '#cfcbc1', officeTower: '#d4d0c6', stadium: '#cfcabe', stadiumPro: '#d6d0c2', mine: '#9b8a78', steelMill: '#8d8a84', carFactory: '#9a9a92', carDealer: '#c9c6bd' };   // terreno sotto gli edifici grandi

// colori delle case: muri (l = lato sinistro, r = destro), tetto, falda dietro, persiane
const HOUSE_STYLES = [
  { l: '#efe0c2', r: '#cdbb9a', roof: '#c4533f', back: '#8f372d', shutter: '#4f9f57', door: '#6b4424', mail: '#c94a3a' },
  { l: '#f4f4f0', r: '#d2d4d6', roof: '#4f74b0', back: '#385782', shutter: '#5f718c', door: '#8b2f2f', mail: '#3a5a8a' },
  { l: '#d6e3c4', r: '#b2c2a0', roof: '#9a6540', back: '#6b432a', shutter: '#bd8640', door: '#2f5f4a', mail: '#c99a2e' },
];

function poly(c, pts, color) {
  c.fillStyle = color; c.strokeStyle = color; c.lineWidth = 1;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath(); c.fill(); c.stroke();
}

// Livello di dettaglio: falso quando lo zoom è lontano (si disegna più semplice per andare veloci)
let DETAIL = true;
let animT = 0;      // tempo (secondi) per le animazioni (acqua)
let waterSeen = false;   // nell'ultimo fotogramma si vedeva acqua (allora si anima)
let animSeen = false;    // si vedevano pale eoliche, pompe, fumo o navi: si ridisegna più spesso (movimento fluido)
let FINE = true;    // dettagli minuti (ciuffi, sassi, alberi elaborati): solo da zoom 2 in su

// linea sottile (mezzo pixel del mondo = 1 pixel dello schermo a zoom normale) con trasparenza
function aline(c, a, b, color, alpha, w) {
  const ga = c.globalAlpha;
  c.globalAlpha = ga * (alpha == null ? 1 : alpha);
  c.strokeStyle = color; c.lineWidth = w || 0.5;
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
  c.globalAlpha = ga;
}

function line(c, a, b, color) {
  c.strokeStyle = color; c.lineWidth = 1;
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
}

// Punto (u, v) del tile (x, y) all'altezza h (in livelli) -> coordinate mondo.
// u e v possono andare oltre 1: serve per gli edifici grandi.
function iso(x, y, u, v, h) {
  return [(x + u - y - v) * TW / 2, (x + u + y + v) * TH / 2 - h * STEP];
}

// Altezza dentro al tile, interpolata tra i 4 angoli (serve per le rampe)
function heightIn(h, u, v) {
  return h[0] * (1 - u) * (1 - v) + h[1] * u * (1 - v) + h[2] * u * v + h[3] * (1 - u) * v;
}

// Funzione che trasforma (u, v) del tile in un punto sullo schermo, seguendo la sua superficie
function surface(x, y) {
  const h = cornerHeights(x, y);
  return (u, v) => iso(x, y, u, v, heightIn(h, u, v));
}

// Alberi: pini e latifoglie (scelti a caso ma sempre uguali per ogni tile), con ombra a terra,
// luce da sinistra e un po' di variazione di grandezza. Da lontano la versione semplice.
// Alberi. 08/12 più curati (richiesta dell'utente: "fallo anche per gli alberi"): pino a quattro palchi con il
// bordo frastagliato, l'ombra sotto ogni palco e gli aghi chiari al sole, con la neve sopra se accanto c'è neve;
// latifoglia con la chioma a ciuffi (ombra dentro, ciuffi chiari in alto a sinistra, foglie che brillano), tre
// verdi diversi, rami che si vedono e le radici alla base. Posizione e grandezza come prima (partTree e l'ordine
// di disegno contano su questo).
function treeSnowy(x, y) {
  if (!inMap(x, y) || game.map[y][x].type !== T.FOREST) return false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(x + dx, y + dy) && game.map[y + dy][x + dx].type === T.SNOW) return true;
  return false;
}
const BROAD_GREENS = [['#357a34', '#46963d', '#5cae4c', '#8acd68'], ['#3c7a2e', '#55993a', '#72b446', '#a2d474'], ['#2e6c3a', '#3f8a4c', '#56a65c', '#82c47c']];   // 08/12 più chiari
// 17/12 (l'utente: zoomando gli alberi "passano dalla bassa all'alta risoluzione e si vede"): da zoom 1 (senza FINE)
// prima erano 4 rettangoli uguali per tutti, poi diventavano di colpo pini e latifoglie. Ora la versione semplice è
// lo stesso albero in piccolo: stesso tipo (pino o latifoglia), stessa grandezza, stesso verde e stessa stagione,
// solo con meno pezzi; così passando a zoom 2 si aggiungono i dettagli e la forma resta quella
function drawTreeSimple(c, bx, by, s, H, fillEll, x, y) {
  const fill = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill(); };
  fillEll(bx + 1.8, by + 0.2, 5.4 * s, 2.1 * s, 'rgba(10,30,10,0.18)');              // ombra
  const pine = H(13) < 0.55, th = (pine ? 4 : 5) * s;
  c.fillStyle = '#5b3a1e'; c.fillRect(bx - 1, by - th, 2, th + 0.4);                    // tronco
  if (pine) {
    const snow = SEASON_LOOK === 3 || treeSnowy(x, y);
    const PG = ['#26692f', '#348a3b', '#45a045', '#66b85c'];
    for (let i = 0; i < 4; i++) {
      const w = (6.3 - i * 1.3) * s, yb = by - (2.8 + i * 3.1) * s, hh = (i === 3 ? 6.4 : 5.4) * s, yt = yb - hh;
      fill([[bx, yt], [bx + w, yb], [bx - w, yb]], PG[1]);
      fill([[bx, yt], [bx + w, yb], [bx + w * 0.1, yb]], PG[0]);                          // lato in ombra
      fillEll(bx - w * 0.34, yb - hh * 0.36, w * 0.32, hh * 0.22, PG[2]);                 // ciuffo al sole
      if (snow) fillEll(bx - w * 0.2, yb - hh * 0.8, w * 0.3, w * 0.13, '#f6f6f1');
    }
    fill([[bx, by - 18.6 * s], [bx + 0.9 * s, by - 16.4 * s], [bx - 0.9 * s, by - 16.4 * s]], snow ? '#f6f6f1' : PG[2]);
  } else if (SEASON_LOOK === 3) {
    drawBareTree(c, bx, by, s, H);
  } else {
    const G = BROAD_GREENS[Math.floor(H(29) * 3)], cy = by - 9.2 * s;
    fillEll(bx + 0.6 * s, cy + 0.8 * s, 5.4 * s, 4.2 * s, G[0]);                          // chioma in ombra
    fillEll(bx - 0.6 * s, cy - 1.2 * s, 4.4 * s, 3.6 * s, G[1]);
    fillEll(bx - 1.2 * s, cy - 2.8 * s, 2.8 * s, 2.2 * s, G[2]);                          // al sole
    fillEll(bx - 2.2 * s, cy - 3.6 * s, 1.2 * s, 0.9 * s, G[3]);                          // luce
    if (H(19) > 0.7 && SEASON_LOOK < 2) { c.fillStyle = H(23) > 0.5 ? '#e84a4a' : '#f2e66a'; c.fillRect(bx - 2 * s, cy, 1, 1); c.fillRect(bx + 2 * s, cy - s, 1, 1); }
  }
}
function drawTree(c, sx, sy, x, y) {
  const ox = Math.round((hash(x, y, 5) - 0.5) * 10);
  const oy = Math.round((hash(x, y, 9) - 0.5) * 4);
  const bx = Math.round(sx) + ox, by = Math.round(sy) + 8 + oy;
  const s = 0.85 + hash(x, y, 17) * 0.35;
  const H = k => hash(x, y, k);
  const fillEll = (cx, cy, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
  if (!FINE) { drawTreeSimple(c, bx, by, s, H, fillEll, x, y); return; }
  fillEll(bx + 1.8, by + 0.2, 5.4 * s, 2.1 * s, 'rgba(10,30,10,0.18)');              // ombra
  const pine = H(13) < 0.55;
  const th = (pine ? 4 : 5) * s;
  poly(c, [[bx - 1.8, by + 0.4], [bx - 0.9, by - 1], [bx, by + 0.2]], '#4a2f18');     // radici
  poly(c, [[bx + 1.8, by + 0.5], [bx + 0.9, by - 1], [bx, by + 0.2]], '#3e2714');
  c.fillStyle = '#5b3a1e'; c.fillRect(bx - 1, by - th, 2, th + 0.4);                    // tronco
  c.fillStyle = '#7a5230'; c.fillRect(bx - 1, by - th, 0.75, th + 0.4);
  c.fillStyle = '#3e2714'; c.fillRect(bx + 0.5, by - th, 0.5, th + 0.4);
  if (pine) {
    const snow = SEASON_LOOK === 3 || treeSnowy(x, y);   // d'inverno tutti i pini con la neve (weather.js)
    // 09/12 (controllo dello stile, seconda versione): il pino è fatto come le latifoglie, a ciuffi tondi sovrapposti
    // (prima palchi triangolari divisi a metà, chiari a sinistra e scuri a destra: sembravano di carta). Quattro palchi
    // che si stringono verso l'alto; in ogni palco prima i ciuffi in ombra (sotto e a destra), poi quelli al sole
    const PG = ['#26692f', '#348a3b', '#45a045', '#66b85c'];
    for (let i = 0; i < 4; i++) {
      const w = (6.3 - i * 1.3) * s, yb = by - (2.8 + i * 3.1) * s, hh = (i === 3 ? 6.4 : 5.4) * s, yt = yb - hh;
      if (i > 0) fillEll(bx + w * 0.15, yb + 0.9 * s, w * 0.9, 1.2 * s, 'rgba(10,35,15,0.22)');   // ombra sul palco sotto
      poly(c, [[bx, yt], [bx + w * 0.92, yb - 0.6 * s], [bx - w * 0.92, yb - 0.6 * s]], PG[1]);   // sagoma piena
      const n = i < 2 ? 4 : 3, R = w / n;
      for (let k = 0; k < n; k++) {   // bordo in basso a ciuffi tondi: chiari a sinistra, in ombra a destra
        const fx = bx - w + R * (2 * k + 1), jy = (H(30 + i * 5 + k) - 0.5) * 0.5;
        fillEll(fx, yb - 0.7 * s + jy, R * 1.1, R * 0.62, k >= n / 2 ? PG[0] : PG[1]);
      }
      sbFill(c, [[bx + w * 0.08, yt + hh * 0.3], [bx + w * 0.86, yb - 0.9 * s], [bx + w * 0.1, yb - 0.6 * s]], PG[0]);   // ombra morbida a destra
      fillEll(bx - w * 0.34, yb - hh * 0.38, w * 0.36, hh * 0.24, PG[2]);   // ciuffo al sole
      fillEll(bx - w * 0.1, yb - hh * 0.66, w * 0.2, hh * 0.16, PG[2]);
      fillEll(bx - w * 0.4, yb - hh * 0.45, w * 0.15, hh * 0.09, PG[3]);   // luce
      c.fillStyle = PG[3]; c.fillRect(bx - w * 0.62, yb - hh * 0.22, 0.8, 0.6);
      if (snow) {                                                                      // neve sui ciuffi in alto
        fillEll(bx - w * 0.15, yb - hh * 0.85, w * 0.3, w * 0.14, '#f6f6f1');
        fillEll(bx - w * 0.55, yb - hh * 0.45, w * 0.2, w * 0.1, '#f6f6f1');
        fillEll(bx + w * 0.4, yb - hh * 0.4, w * 0.18, w * 0.08, '#dcdcd6');
      }
    }
    poly(c, [[bx, by - 18.6 * s], [bx + 0.9 * s, by - 16.4 * s], [bx - 0.9 * s, by - 16.4 * s]], snow ? '#f6f6f1' : PG[2]);   // punta
  } else if (SEASON_LOOK === 3) {
    drawBareTree(c, bx, by, s, H);   // d'inverno spoglio con la neve sui rami (weather.js)
  } else {
    const G = BROAD_GREENS[Math.floor(H(29) * 3)];
    const cy = by - 9.2 * s;
    aline(c, [bx, cy + 3 * s], [bx - 2.4 * s, cy - 0.5 * s], '#5b3a1e', 1, 0.9);        // rami
    aline(c, [bx, cy + 2.6 * s], [bx + 2.2 * s, cy - 0.2 * s], '#4a2f18', 1, 0.8);
    // ciuffi: prima quelli in ombra (sotto e a destra), poi quelli al sole
    const clumps = [
      [0.6, 1.6, 4.4, 3.0, 0], [3.2, 0.4, 2.8, 2.4, 0], [-3.0, 0.6, 2.8, 2.4, 0],
      [1.2, -1.2, 3.8, 3.2, 1], [-1.6, -1.6, 3.4, 3.0, 1], [2.6, -2.4, 2.4, 2.1, 1],
      [-2.2, -3.0, 2.4, 2.0, 2], [0.2, -3.8, 2.6, 2.0, 2], [-3.4, -1.0, 1.6, 1.4, 2],
    ];
    for (const [dx, dy, rx, ry, k] of clumps) {
      const jx = (H(40 + dx * 3 + dy) - 0.5) * 0.6;
      fillEll(bx + dx * s + jx, cy + dy * s, rx * s, ry * s, G[k]);
      if (k === 0) fillEll(bx + dx * s + jx + 0.4, cy + dy * s + ry * s * 0.45, rx * s * 0.8, ry * s * 0.45, 'rgba(8,30,10,0.16)');
    }
    fillEll(bx + 1.6 * s, cy + 0.4 * s, 1.4 * s, 1 * s, 'rgba(8,30,10,0.18)');           // buchi scuri tra i ciuffi
    fillEll(bx - 0.8 * s, cy + 1.6 * s, 1.1 * s, 0.7 * s, 'rgba(8,30,10,0.16)');
    fillEll(bx - 2.4 * s, cy - 3.6 * s, 1.3 * s, 0.9 * s, G[3]);                       // luce in alto a sinistra
    fillEll(bx - 0.4 * s, cy - 4.4 * s, 1.1 * s, 0.7 * s, G[3]);
    for (let i = 0; i < 6; i++) {                                                     // foglie che brillano
      const fx = bx + (H(50 + i) - 0.65) * 7 * s, fy = cy + (H(56 + i) - 0.7) * 6 * s;
      c.fillStyle = G[3]; c.fillRect(fx, fy, 0.8, 0.6);
    }
    if (H(19) > 0.7 && SEASON_LOOK < 2) for (const [fx, fy] of [[-2, 0], [2, -1], [0, -3], [-3.4, -2]])   // frutti o fiori
      { c.fillStyle = H(23) > 0.5 ? '#e84a4a' : '#f2e66a'; c.fillRect(bx + fx * s, cy + fy * s, 0.9, 0.9); }
  }
}

// Piccoli dettagli sul terreno (solo da vicino). 08/12 più curati (richiesta dell'utente: "il suolo, sabbia,
// terra, pietra e acqua"): erba con più fili e qualche macchia; sabbia con la grana, le increspature curve del
// vento, conchiglie e sassolini, la riva bagnata più scura verso l'acqua e qualche ciuffo d'erba verso il prato;
// roccia con lastre più chiare, crepe che si dividono, sassi con la luce sopra e l'ombra sotto e qualche lichene
function terrainDetail(c, x, y, t, P, col) {
  const H = k => hash(x, y, k);
  const dot = (u, v, color, w, h) => { const p = P(u, v); c.fillStyle = color; c.fillRect(p[0], p[1], w || 0.5, h || 0.5); };
  const fill = (pts, color) => { c.fillStyle = color; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.closePath(); c.fill(); };
  const nType = d => { const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy; return inMap(nx, ny) ? game.map[ny][nx].type : -1; };
  if (t.type === T.GRASS || t.type === T.FOREST) {
    if (H(58) > 0.6) {                                                        // macchia d'erba più scura o più chiara
      const u = 0.25 + H(59) * 0.5, v = 0.25 + H(60) * 0.5, r = 0.1 + H(57) * 0.08, pts = [];
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; pts.push(P(u + Math.cos(a) * r * (0.8 + H(160 + k) * 0.4), v + Math.sin(a) * r * (0.8 + H(170 + k) * 0.4))); }
      fill(pts, H(56) > 0.5 ? shadeC(col[0], -0.05) : shadeC(col[0], 0.05));
    }
    for (let i = 0; i < 7; i++) {                                             // fili d'erba
      const u = 0.08 + H(20 + i) * 0.84, v = 0.08 + H(40 + i) * 0.84, p = P(u, v);
      c.fillStyle = i % 3 === 0 ? shadeC(col[0], 0.18) : i % 3 === 1 ? col[1] : shadeC(col[0], -0.12);
      c.fillRect(p[0], p[1] - 1, 0.5, 1); c.fillRect(p[0] + 0.5, p[1] - 0.5, 0.5, 0.5);
    }
    if (H(61) > 0.78 && SEASON_LOOK < 2) dot(0.2 + H(62) * 0.6, 0.2 + H(63) * 0.6, ['#ffffff', '#f2e66a', '#e87aa8', '#a98ae8'][Math.floor(H(64) * 4)], 1, 1);
    if (SEASON_LOOK === 2) for (let i = 0; i < (t.type === T.FOREST ? 6 : 3); i++) dot(0.1 + H(240 + i) * 0.8, 0.1 + H(250 + i) * 0.8, ['#d9702a', '#b83a22', '#e0b03a', '#9a5a22'][Math.floor(H(260 + i) * 4)], 1, 0.6);   // foglie cadute in autunno (weather.js)
  } else if (t.type === T.SAND) {
    for (let d = 0; d < 4; d++) {                                             // riva bagnata verso l'acqua
      if (nType(d) !== T.WATER) continue;
      const [A, B] = EDGE_UV[d], inw = INWARD[d];
      fill([P(...A), P(...B), P(...uvAt(B, inw, 0.22)), P(...uvAt(A, inw, 0.22))], shadeC(col[0], -0.1));
      fill([P(...A), P(...B), P(...uvAt(B, inw, 0.1)), P(...uvAt(A, inw, 0.1))], shadeC(col[0], -0.2));
      aline(c, P(...uvAt(A, inw, 0.22)), P(...uvAt(B, inw, 0.22)), '#ffffff', 0.25, 0.6);
    }
    for (let i = 0; i < 12; i++)                                              // grana
      dot(0.05 + H(200 + i) * 0.9, 0.05 + H(220 + i) * 0.9, i % 2 ? shadeC(col[0], -0.13) : shadeC(col[0], 0.12));
    for (let i = 0; i < 2; i++) {                                             // increspature del vento, curve
      const u = 0.12 + H(30 + i) * 0.5, v = 0.2 + H(50 + i) * 0.6, w = 0.22 + H(35 + i) * 0.12;
      c.strokeStyle = shadeC(col[0], -0.16); c.globalAlpha = 0.7; c.lineWidth = 0.6; c.beginPath();
      for (let k = 0; k <= 6; k++) { const f = k / 6, p = P(u + w * f, v - Math.sin(f * Math.PI) * 0.05); k ? c.lineTo(...p) : c.moveTo(...p); }
      c.stroke();
      c.strokeStyle = shadeC(col[0], 0.14); c.beginPath();
      for (let k = 0; k <= 6; k++) { const f = k / 6, p = P(u + w * f, v + 0.03 - Math.sin(f * Math.PI) * 0.05); k ? c.lineTo(...p) : c.moveTo(...p); }
      c.stroke(); c.globalAlpha = 1;
    }
    if (H(66) > 0.65) { const p = P(0.3 + H(67) * 0.4, 0.3 + H(68) * 0.4);    // conchiglia
      c.fillStyle = '#f8f2e2'; c.beginPath(); c.ellipse(p[0], p[1], 1, 0.6, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e0b8a0'; c.fillRect(p[0] - 0.2, p[1] - 0.5, 0.4, 0.8); }
    if (H(69) > 0.7) { const p = P(0.2 + H(70) * 0.6, 0.2 + H(71) * 0.6);     // sassolino
      c.fillStyle = '#8f877a'; c.beginPath(); c.ellipse(p[0], p[1], 0.9, 0.5, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#c4bcae'; c.fillRect(p[0] - 0.4, p[1] - 0.4, 0.5, 0.3); }
    for (let d = 0; d < 4; d++) {                                             // ciuffi d'erba verso il prato
      if (nType(d) !== T.GRASS && nType(d) !== T.FOREST) continue;
      const [A, B] = EDGE_UV[d];
      for (let k = 0; k < 2; k++) {
        if (H(240 + d * 3 + k) < 0.35) continue;
        const f = 0.15 + H(250 + d * 3 + k) * 0.7, p = P(...uvAt([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f], INWARD[d], 0.06 + H(260 + k) * 0.08));
        c.strokeStyle = '#7f9a3e'; c.lineWidth = 0.5; c.beginPath();
        for (const dx of [-0.9, 0, 0.9]) { c.moveTo(p[0], p[1]); c.lineTo(p[0] + dx, p[1] - 2); }
        c.stroke();
      }
    }
  } else if (t.type === T.ROCK) {
    if (H(29) > 0.45) {                                                       // lastra più chiara (non su tutti i tile)
      const u0 = 0.25 + H(31) * 0.4, v0 = 0.25 + H(32) * 0.4, r = 0.14 + H(33) * 0.1, slab = [];
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + H(34); slab.push([u0 + Math.cos(a) * r * (0.7 + H(180 + k) * 0.5), v0 + Math.sin(a) * r * (0.7 + H(190 + k) * 0.5)]); }
      fill(slab.map(q => P(...q)), shadeC(col[0], 0.06));
      for (let k = 1; k < 4; k++) aline(c, P(...slab[k]), P(...slab[k + 1]), '#2e2a26', 0.2, 0.6);   // spigolo in ombra
      aline(c, P(...slab[4]), P(...slab[5]), '#ffffff', 0.2, 0.6);
    }
    if (H(28) > 0.5) {                                                        // crepa che si divide
      let cu = 0.1 + H(35) * 0.3, cv = 0.55 + H(36) * 0.3;
      for (let k = 0; k < 3; k++) {
        const nu = cu + 0.08 + H(37 + k) * 0.08, nv = cv + (H(40 + k) - 0.6) * 0.14;
        aline(c, P(cu, cv), P(nu, nv), col[2], 0.55, 0.5);
        if (k === 1) aline(c, P(nu, nv), P(nu + 0.03, nv + 0.1), col[2], 0.45, 0.5);
        cu = nu; cv = nv;
      }
    }
    for (let i = 0; i < 4; i++) {                                             // sassi: ombra, sasso, luce
      if (H(65 + i) < 0.45) continue;
      const p = P(0.1 + H(70 + i) * 0.8, 0.1 + H(75 + i) * 0.8), w = 0.7 + H(80 + i) * 0.8;
      c.fillStyle = shadeC(col[0], -0.3); c.beginPath(); c.ellipse(p[0] + 0.3, p[1] + 0.3, w, w * 0.55, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = shadeC(col[0], i % 2 ? 0.04 : -0.08); c.beginPath(); c.ellipse(p[0], p[1], w, w * 0.55, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = shadeC(col[0], 0.25); c.fillRect(p[0] - w * 0.5, p[1] - w * 0.4, w * 0.6, 0.35);
    }
    if (H(85) > 0.65) for (let i = 0; i < 4; i++)                             // lichene
      dot(0.2 + H(86) * 0.5 + (H(90 + i) - 0.5) * 0.12, 0.2 + H(87) * 0.5 + (H(95 + i) - 0.5) * 0.12, i % 2 ? '#a9ae5c' : '#8c9648', 1, 0.6);
  } else if (t.type === T.SNOW) {
    // 08/12 seconda versione (l'utente: "sembra ghiaccio"): neve fresca e morbida, bianco caldo, niente macchie
    // azzurre né cristalli; cumuli tondi con la luce sopra e un'ombra grigio-lilla tenue sotto, sassi e ciuffi
    // che spuntano con il cappuccio di neve, ogni tanto le orme
    const soft = (cx, cy, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
    if (H(100) > 0.45) {                                                     // un cumulo largo e basso: si vede appena
      const p = P(0.3 + H(102) * 0.4, 0.3 + H(104) * 0.4), r = 6 + H(106) * 3;
      soft(p[0] + 0.8, p[1] + r * 0.22, r, r * 0.3, 'rgba(150,145,165,0.08)');
      soft(p[0] - r * 0.15, p[1] - r * 0.06, r * 0.75, r * 0.24, 'rgba(255,255,255,0.45)');
    }
    if (H(98) > 0.55) {                                                      // conca morbida
      const p = P(0.3 + H(99) * 0.4, 0.3 + H(97) * 0.4);
      soft(p[0], p[1], 5, 1.8, 'rgba(160,155,175,0.07)');
    }
    if (H(110) > 0.55) {                                                     // sasso che spunta
      const p = P(0.2 + H(111) * 0.6, 0.2 + H(112) * 0.6), w = 1 + H(113) * 0.8;
      soft(p[0] + 0.7, p[1] + 0.6, w * 1.4, w * 0.55, 'rgba(120,115,130,0.22)');
      soft(p[0], p[1], w, w * 0.6, '#6f6b66');
      soft(p[0] - 0.2, p[1] - w * 0.32, w * 0.85, w * 0.36, '#fbfbf8');
    }
    if (H(115) > 0.7) for (let i = 0; i < 3; i++) {                             // ciuffi d'erba secca
      const p = P(0.15 + H(116) * 0.6 + i * 0.05, 0.2 + H(117) * 0.6);
      aline(c, p, [p[0] + (i - 1) * 0.7, p[1] - 1.6], '#a8925e', 0.9, 0.5);
    }
    if (H(120) > 0.86) for (let i = 0; i < 5; i++) {                             // orme
      const f = i / 4, side = i % 2 ? 0.03 : -0.03;
      dot(0.15 + f * 0.7 + side, 0.3 + H(121) * 0.4 + f * 0.1 - side, 'rgba(140,135,155,0.45)', 0.8, 0.5);
    }
    for (let i = 0; i < 3; i++) dot(0.08 + H(80 + i) * 0.84, 0.08 + H(85 + i) * 0.84, '#ffffff', 0.6, 0.5);
  }
}

// Profondità dell'acqua (08/12): 1 = accanto alla terra ... 5 = mare aperto. Calcolata una volta per tutta la
// mappa e rifatta quando cambia il terreno (game.terrVer, alzato da setElevation e undoTerrain)
let WDEPTH = null;
function waterDepth(x, y) {
  const N = game.size, ver = game.terrVer || 0;
  if (!WDEPTH || WDEPTH.map !== game.map || WDEPTH.ver !== ver) {
    const d = new Uint8Array(N * N).fill(5), q = [];
    for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) {
      if (game.map[yy][xx].type !== T.WATER) { d[yy * N + xx] = 0; continue; }
    }
    for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) {
      const i = yy * N + xx; if (d[i] === 0) continue;
      for (let k = 0; k < 4; k++) { const nx = xx + DIRS[k].dx, ny = yy + DIRS[k].dy; if (nx >= 0 && ny >= 0 && nx < N && ny < N && d[ny * N + nx] === 0) { d[i] = 1; q.push(i); break; } }
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], xx = i % N, yy = (i - xx) / N, nd = d[i] + 1;
      if (nd >= 5) continue;
      for (let k = 0; k < 4; k++) { const nx = xx + DIRS[k].dx, ny = yy + DIRS[k].dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const j = ny * N + nx; if (d[j] > nd) { d[j] = nd; q.push(j); } }
    }
    WDEPTH = { map: game.map, ver, d };
  }
  return WDEPTH.d[y * N + x];
}
// colore dell'acqua secondo la profondità: verde acqua chiaro sulla riva, blu scuro al largo
const WATER_TONES = [null, ['#62c2d2', 0.6], ['#52a8d0', 0.42], ['#4290c6', 0.22], [null, 0], ['#1d5290', 0.4]];
function waterTone(x, y, base) {
  const t = WATER_TONES[waterDepth(x, y)];
  return t && t[0] ? mixHex(base, t[0], t[1]) : base;
}

// Acqua animata: le increspature scorrono piano e brillano a turno, la schiuma sulle rive pulsa
function waterDetail(c, x, y, P) {
  const H = k => hash(x, y, k);
  for (let i = 0; i < 3; i++) {
    const ph = animT * 0.9 + H(100 + i) * 6.28;
    const a = 0.35 + 0.45 * Math.max(0, Math.sin(ph));                 // brilla e si spegne
    if (a < 0.4) continue;
    const drift = ((animT * 0.06 + H(90 + i)) % 1) * 0.6;              // scivola lungo il tile
    const u = 0.1 + drift, v = 0.15 + H(95 + i) * 0.7;
    aline(c, P(u, v), P(u + 0.16, v - 0.04), i ? '#7fb6e6' : '#cfe6f8', a, 0.8);
  }
}

// Colore della parete di terra sotto un tile (le scarpate d'erba mostrano la terra sotto)
const WALL_COLORS = {
  [T.GRASS]: ['#8a6a44', '#6f5536'], [T.FOREST]: ['#7d6040', '#654c32'],
  [T.SNOW]: ['#7c766c', '#655f57'],   // 08/12 (seconda versione: roccia calda come le altre, non azzurra): sotto la neve si vede la roccia, con la neve sopra (drawWall)
};
function wallColor(t, side, col) {
  const w = WALL_COLORS[t.type];
  if (!w) return col[side];
  return shadeC(w[side - 1], Math.max(-0.3, Math.min(0.2, (t.elev - 3) * 0.04)));
}

// ---------- Percorsi ----------
// P(u, v) segue la superficie del tile (funziona anche sulle rampe);
// links[d] = true se il percorso è collegato al vicino in direzione d.
const EDGE_UV = [[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]];
const MID_UV = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];

// ---------- Strade più dettagliate ----------
// Asfalto con un po' di grana, marciapiedi lastricati con cordolo sui lati senza collegamento,
// angoli di marciapiede agli incroci, mezzeria tratteggiata, qualche tombino.
// (x, y) servono solo per scegliere sempre gli stessi dettagli per ogni tile; detail = zoom vicino.
const SIDEWALK = '#b9b5ab', SIDE_CURB = '#8b877e', SIDE_JOINT = '#a6a298', SIDE_LIGHT = '#cfcbc1';
const SW = 0.15;                                   // larghezza del marciapiede (in tile)
const INWARD = DIRS.map(D => [-D.dx, -D.dy]);       // dal bordo d verso il centro

function uvAt(a, inw, w) { return [a[0] + inw[0] * w, a[1] + inw[1] * w]; }

function asphaltGrain(c, P, x, y, light, dark) {
  for (let i = 0; i < 14; i++) {
    const u = 0.08 + hash(x, y, 60 + i) * 0.84, v = 0.08 + hash(x, y, 80 + i) * 0.84;
    const p = P(u, v);
    c.fillStyle = i % 3 ? dark : light;
    c.fillRect(p[0], p[1], 0.5, 0.5);
  }
}
// usura dell'asfalto (08/12, strade più curate): nei tratti dritti due fasce più scure dove passano le ruote
// e la cunetta scura lungo il cordolo; ogni tanto una toppa di asfalto nuovo o una crepa sottile
function asphaltWear(c, P, links, x, y, lanes) {
  const n = links.filter(Boolean).length;
  const H = k => hash(x || 0, y || 0, k);
  if (n === 2 && links[0] === links[2]) {                 // dritto: fasce delle ruote
    const alongU = links[1];
    const at = (s, o) => alongU ? P(s, 0.5 + o) : P(0.5 + o, s);
    for (const o of lanes) aline(c, at(0, o), at(1, o), '#2a2a32', 0.09, 2.2);
  }
  for (let d = 0; d < 4; d++) {                           // cunetta lungo i cordoli
    if (links[d]) continue;
    const [A, B] = EDGE_UV[d], inw = INWARD[d];
    aline(c, P(...uvAt(A, inw, SW + 0.025)), P(...uvAt(B, inw, SW + 0.025)), '#2a2a32', 0.16, 1);
  }
  if (H(201) > 0.8) {                                      // toppa
    const u = 0.25 + H(202) * 0.3, v = 0.25 + H(203) * 0.3, w = 0.12 + H(204) * 0.1, h = 0.1 + H(205) * 0.1;
    const pts = [P(u, v), P(u + w, v), P(u + w, v + h), P(u, v + h)];
    c.fillStyle = 'rgba(30,30,38,0.28)'; c.beginPath(); c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q); c.closePath(); c.fill();
  } else if (H(206) > 0.75) {                              // crepa
    let u = 0.3 + H(207) * 0.4, v = 0.3 + H(208) * 0.4, p0 = P(u, v);
    for (let k = 0; k < 4; k++) { u += (H(210 + k) - 0.5) * 0.12; v += 0.05 + H(215 + k) * 0.04; const p1 = P(u, v); aline(c, p0, p1, '#2a2a32', 0.4, 0.5); p0 = p1; }
  }
}

// marciapiedi sui lati liberi e angoli tra due bracci collegati (da lontano solo il cordolo).
// 08/12: marciapiede rialzato di un pixel (si vede il cordolo di pietra), lastre a scacchi, angoli tondi.
// Seconda passata (l'utente: "il marciapiede non si unisce bene"): prima tutti i fianchi, poi tutti i piani e
// per ultime le righe, così negli angoli dove due marciapiedi si toccano (fondo chiuso, fuori della curva) non
// restano tacche; nelle curve il marciapiede di fuori segue la curva (arco intorno all'angolo di dentro).
const SW_UP = 1.1;
function sidewalks(c, P, links, detail, noCorner, bay = -1) {   // noCorner: lati dove non vanno gli angoli (lo spartitraffico del viale); bay: lato con il golfo del bus
  if (!detail) { for (let d = 0; d < 4; d++) if (!links[d] && d !== bay) line(c, P(...EDGE_UV[d][0]), P(...EDGE_UV[d][1]), SIDEWALK); return; }
  const up = p => [p[0], p[1] - SW_UP], Pu = (u, v) => up(P(u, v));
  const fill = (pts, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q); c.closePath(); c.fill(); };
  const stroke = (pts, col, w = 0.6) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke(); };
  const lerp = (Q, R, f) => [Q[0] + (R[0] - Q[0]) * f, Q[1] + (R[1] - Q[1]) * f];
  const shapes = [];   // { pts (uv), slabs: [[uv...]], joints: [[uv, uv]], inner: [uv...], outer: [[uv, uv]] }
  // curva: due bracci collegati uno accanto all'altro, gli altri due liberi
  const curve = [0, 1, 2, 3].find(d => links[d] && links[(d + 1) % 4] && !links[(d + 2) % 4] && !links[(d + 3) % 4]);
  const cornerOf = (d, e) => ({ C: EDGE_UV[d][1], a: INWARD[d], b: INWARD[e] });   // angolo tra il lato d e il lato e = d+1
  if (false && curve !== undefined) {   // marciapiede curvo fuori della curva: provato, all'utente piace di più l'angolo dritto di prima
    const { C, a, b } = cornerOf(curve, (curve + 1) % 4), r = 1 - SW;
    const at = (s, t) => [C[0] + a[0] * s + b[0] * t, C[1] + a[1] * s + b[1] * t];
    const arc = []; for (let k = 0; k <= 12; k++) { const th = k / 12 * Math.PI / 2; arc.push(at(r * Math.cos(th), r * Math.sin(th))); }
    const joints = [1, 2, 3, 4, 5].map(k => { const th = k / 6 * Math.PI / 2, co = Math.cos(th), si = Math.sin(th); const m = Math.min(1 / Math.max(co, si), 2); return [at(r * co, r * si), at(m * co, m * si)]; });
    shapes.push({ pts: [at(r, 0), at(1, 0), at(1, 1), at(0, 1), at(0, r), ...arc.slice().reverse()], slabs: [], joints, inner: arc,
      outer: [[at(1, 0), at(1, 1)], [at(1, 1), at(0, 1)]] });
  } else for (let d = 0; d < 4; d++) {
    if (links[d]) continue;
    const [A, B] = EDGE_UV[d], inw = INWARD[d];
    if (d === bay) {   // golfo della fermata del bus: il marciapiede rientra, restano due cunei che si stringono verso la fermata
      const xe = BUS_BAY.xe;
      for (const [Q, R] of [[A, B], [B, A]]) {
        const Q2 = uvAt(Q, inw, SW), Qe = lerp(Q, R, xe);
        shapes.push({ pts: [Q, Q2, Qe], slabs: [], joints: [], inner: [Q2, Qe], outer: [] });
      }
      continue;
    }
    // dove il lato accanto è libero anche lui il bordo di dentro parte dopo l'angolo (niente righe che si incrociano)
    const prevFree = !links[(d + 3) % 4], nextFree = !links[(d + 1) % 4];
    const A2 = uvAt(A, inw, SW), B2 = uvAt(B, inw, SW);
    const slabs = [];
    for (let k = 0; k < 4; k++) if ((k + (d & 1)) % 2) { const q0 = lerp(A, B, k / 4), q1 = lerp(A, B, (k + 1) / 4); slabs.push([q0, q1, uvAt(q1, inw, SW * 0.5), uvAt(q0, inw, SW * 0.5)]); }
    shapes.push({ pts: [A, B, B2, A2], slabs, joints: [0.25, 0.5, 0.75].map(f => { const q = lerp(A, B, f); return [q, uvAt(q, inw, SW)]; }),
      inner: [lerp(A2, B2, prevFree ? SW : 0), lerp(A2, B2, nextFree ? 1 - SW : 1)], outer: [[A, B]] });
  }
  for (let d = 0; d < 4; d++) {                                     // angoli tondi agli incroci e nelle curve (dentro)
    const e = (d + 1) % 4;
    if (!links[d] || !links[e] || (noCorner && (noCorner[d] || noCorner[e]))) continue;
    const { C, a, b } = cornerOf(d, e), arc = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI / 2; arc.push([C[0] + a[0] * SW * Math.cos(t) + b[0] * SW * Math.sin(t), C[1] + a[1] * SW * Math.cos(t) + b[1] * SW * Math.sin(t)]); }
    shapes.push({ pts: [C, ...arc], slabs: [], joints: [], inner: arc, outer: [] });
  }
  for (const sh of shapes) fill(sh.pts.map(q => P(...q)), SIDE_CURB);           // 1: fianchi del cordolo
  for (const sh of shapes) fill(sh.pts.map(q => Pu(...q)), SIDEWALK);           // 2: piani, rialzati
  for (const sh of shapes) for (const sl of sh.slabs) fill(sl.map(q => Pu(...q)), '#c1bdb3');
  for (const sh of shapes) {                                                    // 3: giunte e spigoli
    for (const [q0, q1] of sh.joints) line(c, Pu(...q0), Pu(...q1), SIDE_JOINT);
    stroke(sh.inner.map(q => Pu(...q)), '#d8d4ca');
    for (const [q0, q1] of sh.outer) line(c, Pu(...q0), Pu(...q1), SIDE_LIGHT);
  }
}

// strisce pedonali all'ingresso del braccio d di un incrocio (al posto della linea di stop)
function zebra(c, P, d, hw = 0.33) {
  const { dx, dy } = DIRS[d];
  const at = (s, o) => P(0.5 + dx * s - dy * o, 0.5 + dy * s + dx * o);
  for (let o = -hw + 0.03; o < hw - 0.02; o += 0.09) {
    const pts = [at(0.31, o), at(0.45, o), at(0.45, o + 0.05), at(0.31, o + 0.05)];
    c.fillStyle = '#e8e8e2'; c.beginPath(); c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q); c.closePath(); c.fill();
  }
}

// tratti di linea lungo il braccio d, da s0 a s1 dal centro, spostati di o di lato
function armLine(c, P, d, s0, s1, o, color) {
  const { dx, dy } = DIRS[d];
  line(c, P(0.5 + dx * s0 - dy * o, 0.5 + dy * s0 + dx * o), P(0.5 + dx * s1 - dy * o, 0.5 + dy * s1 + dx * o), color);
}

// Strada asfaltata
function drawRoad(c, P, links, x, y, detail) {
  if (detail) { asphaltGrain(c, P, x || 0, y || 0, '#666670', '#54545d'); asphaltWear(c, P, links, x, y, [-0.2, 0.2]); }
  sidewalks(c, P, links, detail, null, busBaySide(x, y));
  const n = links.filter(Boolean).length;
  if (!detail) { if (n <= 2) for (let d = 0; d < 4; d++) if (links[d]) line(c, P(0.5, 0.5), P(...MID_UV[d]), LANE_COLOR); return; }
  const curve = [0, 1, 2, 3].find(d => n === 2 && links[d] && links[(d + 1) % 4]);
  if (false && curve !== undefined) {   // mezzeria ad arco: provata, all'utente piace di più come prima                                        // curva: mezzeria ad arco intorno all'angolo di dentro
    const C = EDGE_UV[curve][1], a = INWARD[curve], b = INWARD[(curve + 1) % 4];
    const at = th => P(C[0] + (a[0] * Math.cos(th) + b[0] * Math.sin(th)) * 0.5, C[1] + (a[1] * Math.cos(th) + b[1] * Math.sin(th)) * 0.5);
    for (const [f0, f1] of [[0.04, 0.22], [0.4, 0.6], [0.78, 0.96]]) {
      c.strokeStyle = LANE_COLOR; c.lineWidth = 1; c.beginPath();
      for (let k = 0; k <= 4; k++) { const p = at((f0 + (f1 - f0) * k / 4) * Math.PI / 2); k ? c.lineTo(...p) : c.moveTo(...p); }
      c.stroke();
    }
  } else if (n <= 2) for (let d = 0; d < 4; d++) if (links[d]) {   // mezzeria tratteggiata (agli incroci niente)
    armLine(c, P, d, 0.02, 0.16, 0, LANE_COLOR);
    armLine(c, P, d, 0.3, 0.44, 0, LANE_COLOR);
  }
  if (n >= 3) for (let d = 0; d < 4; d++) if (links[d]) zebra(c, P, d);   // strisce pedonali all'ingresso dell'incrocio
}

// Strada a senso unico: come la strada, con le frecce bianche nella direzione di marcia
function drawOneway(c, P, links, dir, x, y, detail) {
  if (detail) { asphaltGrain(c, P, x || 0, y || 0, '#666670', '#54545d'); asphaltWear(c, P, links, x, y, [-0.2, 0.2]); }
  sidewalks(c, P, links, detail, null, busBaySide(x, y));
  if (detail && links.filter(Boolean).length >= 3) { for (let d = 0; d < 4; d++) if (links[d]) zebra(c, P, d); return; }
  const { dx, dy } = DIRS[dir ?? 1];
  const at = (s, o) => P(0.5 + dx * s - dy * o, 0.5 + dy * s + dx * o);   // s lungo la freccia, o di lato
  line(c, at(-0.3, 0), at(0.16, 0), HW_LINE);
  poly(c, [at(0.33, 0), at(0.12, -0.13), at(0.12, 0.13)], HW_LINE);
}

// Guardrail dell'autostrada sul lato libero d (08/12 più curato): banchina di asfalto più chiaro, paletti
// scuri e la lama d'acciaio a doppia onda con il riflesso, catarifrangenti ogni tanto
function guardRail(c, P, d, detail, x, y) {
  const [A, B] = EDGE_UV[d], inw = INWARD[d];
  const A2 = uvAt(A, inw, 0.1), B2 = uvAt(B, inw, 0.1);
  if (detail) { poly(c, [P(...A), P(...B), P(...B2), P(...A2)], '#4c4c56'); aline(c, P(...A2), P(...B2), '#2a2a32', 0.25, 0.7); }
  const R0 = uvAt(A, inw, 0.03), R1 = uvAt(B, inw, 0.03), a = P(...R0), b = P(...R1);
  const at = (f, h) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - h];
  for (const f of [0.0625, 0.3125, 0.5625, 0.8125]) { const q = at(f, 0); c.fillStyle = '#3d4249'; c.fillRect(q[0] - 0.45, q[1] - 3.2, 0.9, 3.2); }
  if (!detail) { line(c, at(0, 2.4), at(1, 2.4), RAIL_GUARD); return; }
  c.fillStyle = '#9aa1aa'; c.beginPath(); c.moveTo(...at(0, 3.4)); c.lineTo(...at(1, 3.4)); c.lineTo(...at(1, 1.8)); c.lineTo(...at(0, 1.8)); c.closePath(); c.fill();
  aline(c, at(0, 3.3), at(1, 3.3), '#e4e8ec', 0.9, 0.6);
  aline(c, at(0, 2.6), at(1, 2.6), '#6c737c', 0.8, 0.5);
  if (hash(x || 0, y || 0, 400 + d) > 0.5) { const q = at(0.5625, 2.6); c.fillStyle = '#ffb02a'; c.fillRect(q[0] - 0.4, q[1] - 0.4, 0.8, 0.8); }
}
// Autostrada: asfalto scuro, linee bianche tratteggiate in mezzo, guardrail sui lati liberi
function drawHighway(c, P, links, x, y, detail) {
  if (detail) { asphaltGrain(c, P, x || 0, y || 0, '#5a5a64', '#34343c'); asphaltWear(c, P, links, x, y, [-0.3, -0.1, 0.1, 0.3]); }
  for (let d = 0; d < 4; d++) {
    if (links[d]) {
      armLine(c, P, d, 0.06, 0.2, 0, HW_LINE);
      armLine(c, P, d, 0.34, 0.48, 0, HW_LINE);
      continue;
    }
    guardRail(c, P, d, detail, x, y);
  }
}

// Viale e autostrada a carreggiate (traffic.js, richiesta dell'utente del 30/11): ogni tile ha un senso di
// marcia e 2 corsie (linea bianca tratteggiata in mezzo); dal lato della fila che va al contrario c'è lo
// spartitraffico (aiuola nel viale, muretto di cemento in autostrada). Prima di un incrocio le frecce dicono
// le corsie (interna: sinistra, esterna: dritto). In autostrada dove entra una rampa c'è il tratteggio.
// icon = disegno per l'icona dello strumento (senza la mappa intorno)
// Lati del tile (x, y) di viale/autostrada a carreggiate che danno sull'altra carreggiata: lì va lo spartitraffico.
// Nei tratti dritti è il lato a sinistra del senso; negli angoli delle curve dell'autostrada (segnalazione
// dell'utente: nelle curve della principale il divisore mancava) è ogni lato verso un'altra autostrada
// collegata a terra dove le auto non passano in nessuno dei due sensi.
function pairDividers(x, y, t) {
  const out = [false, false, false, false];
  for (let e = 0; e < 4; e++) {
    if (pairedSide(x, y, e)) {   // in fondo all'autostrada con l'inversione niente spartitraffico tra le due carreggiate
      if (!(PATHS[t.path].motor && (motorTurnEnd(x, y) || motorTurnEnd(x + DIRS[e].dx, y + DIRS[e].dy)))) out[e] = true;
      continue;
    }
    if (!PATHS[t.path].motor) continue;
    const nx = x + DIRS[e].dx, ny = y + DIRS[e].dy;
    if (!inMap(nx, ny)) continue;
    const n = game.map[ny][nx];
    if (!PATHS[n.path] || !PATHS[n.path].motor || !roadLinked(x, y, e)) continue;
    const b = (e + 2) % 4;
    const go = onewayOk(t, e) && onewayOk(n, e) && pairMoveOk(x, y, e, nx, ny);
    const back = onewayOk(n, b) && onewayOk(t, b) && pairMoveOk(nx, ny, b, x, y);
    if (!go && !back) out[e] = true;
  }
  return out;
}
// curva di una carreggiata: il lato da cui arriva la corsia se non è quello dietro (-1 = dritto o fine)
function pairCurveFrom(x, y, t) {
  const d = t.dir ?? 1;
  let side = -1;
  for (let k = 0; k < 4; k++) {
    if (k === d) continue;
    const nx = x + DIRS[k].dx, ny = y + DIRS[k].dy;
    if (!inMap(nx, ny)) continue;
    const n = game.map[ny][nx];
    if (n.path !== t.path || n.dir !== (k + 2) % 4 || !roadLinked(x, y, k)) continue;   // il vicino entra in questo tile
    if (k === (d + 2) % 4) return -1;   // arriva da dietro: dritto
    side = k;
  }
  return side;
}
function drawPairRoad(c, P, links, t, x, y, detail, icon) {
  const motor = t.path === 'motorway', d = t.dir ?? 1, L = (d + 3) % 4, R = (d + 1) % 4;
  if (detail) asphaltGrain(c, P, x || 0, y || 0, motor ? '#5a5a64' : '#666670', motor ? '#34343c' : '#54545d');
  if (detail && !icon) {   // fasce delle ruote nelle due corsie
    const at0 = (s, o) => P(0.5 + DIRS[d].dx * s - DIRS[d].dy * o, 0.5 + DIRS[d].dy * s + DIRS[d].dx * o);
    if (links[d] && links[(d + 2) % 4]) for (const o of [-0.3, -0.1, 0.1, 0.3]) aline(c, at0(-0.5, o), at0(0.5, o), '#2a2a32', 0.08, 2);
  }
  const inJ = !icon && !!junctionAt(x, y);
  const div = icon ? [L === 0, L === 1, L === 2, L === 3] : pairDividers(x, y, t);   // lati con lo spartitraffico (anche negli angoli delle curve)
  const side = links.slice(); for (let e = 0; e < 4; e++) if (div[e]) side[e] = true;
  const at = (s, o) => P(0.5 + DIRS[d].dx * s - DIRS[d].dy * o, 0.5 + DIRS[d].dy * s + DIRS[d].dx * o);   // s avanti, o a destra
  if (motor) {   // guardrail sui lati liberi
    for (let e = 0; e < 4; e++) {
      if (side[e] || (!icon && rampBeside(x, y, e))) continue;   // dove esce o entra una rampa dello svincolo niente guardrail
      guardRail(c, P, e, detail && !icon, x, y);
    }
  } else sidewalks(c, P, side, detail, inJ ? null : div, icon ? -1 : busBaySide(x, y));   // niente angoli di marciapiede lungo lo spartitraffico (sembravano giunte)
  if (!inJ) for (let e = 0; e < 4; e++) if (div[e]) {   // spartitraffico sul bordo verso l'altra fila
    const [A, B] = EDGE_UV[e], inw = INWARD[e], w = motor ? 0.05 : 0.08;
    const A2 = uvAt(A, inw, w), B2 = uvAt(B, inw, w);
    c.lineJoin = 'bevel';   // angoli smussati: negli angoli stretti delle curve il contorno faceva una punta che usciva
    const cont = end => {   // il muretto continua nel tile accanto lungo lo stesso bordo?
        const q = EDGE_UV[e][end], ax = EDGE_UV[e][1][0] - EDGE_UV[e][0][0], ay = EDGE_UV[e][1][1] - EDGE_UV[e][0][1];
        const sx = end ? Math.sign(ax) : -Math.sign(ax), sy = end ? Math.sign(ay) : -Math.sign(ay), nx = x + sx, ny = y + sy;
        if (icon || !inMap(nx, ny)) return !!icon;
        const n = game.map[ny][nx];
        return n.path === t.path && !junctionAt(nx, ny) && pairDividers(nx, ny, n)[e];
      };
    const wall3d = motor && detail && !icon;
    if (wall3d && e !== 0 && e !== 3) { c.lineJoin = 'miter'; continue; }   // il muretto lo disegna la fila davanti
    if (wall3d) {   // muretto di cemento vero (08/12): fianco scuro, piano chiaro alzato di 2.5 px.
      // Lo disegna INTERO (tutte e due le metà) solo la fila davanti (spartitraffico sul lato 0 o 3), che viene
      // disegnata dopo quella dietro; il piano alzato della fine di un tile sporge nel tile dietro quello dopo,
      // che lo ricopre con l'asfalto: per questo il muretto si allunga un po' verso il tile disegnato prima.
      // Prima ognuno faceva la sua metà e a ogni giunta restava una tacca (segnalazione dell'utente)
      const ax = B[0] - A[0], ay = B[1] - A[1], earlyEnd = (Math.sign(ax) + Math.sign(ay)) > 0 ? 0 : 1;   // capo verso -x/-y
      const ext = f => [A[0] + ax * f, A[1] + ay * f];
      // dove il muretto non continua dritto (curva o fine) si allunga di w: nelle curve i due pezzi si
      // sovrappongono nell'angolo e non resta la tacca (segnalazione dell'utente del 08/12)
      const c0 = cont(0), c1 = cont(1);
      // l'allungo di 0.2 nel tile disegnato prima solo se tutti e due sono in piano alla stessa quota: con una
      // rampa il pezzo allungato restava per aria (segnalazione dell'utente del 08/12, salite e discese)
      const flatWith = end => {
        if (icon) return true;
        const ax2 = B[0] - A[0], ay2 = B[1] - A[1], sx = end ? Math.sign(ax2) : -Math.sign(ax2), sy = end ? Math.sign(ay2) : -Math.sign(ay2);
        const nx = x + sx, ny = y + sy; if (!inMap(nx, ny)) return false;
        return rampDir(x, y) < 0 && rampDir(nx, ny) < 0 && game.map[ny][nx].elev === t.elev;
      };
      const EA = ext(c0 ? (earlyEnd === 0 && flatWith(0) ? -0.2 : 0) : -w), EB = ext(c1 ? (earlyEnd === 1 && flatWith(1) ? 1.2 : 1) : 1 + w);
      const Ao = uvAt(EA, inw, -w), Bo = uvAt(EB, inw, -w), foot = [Ao, Bo, uvAt(EB, inw, w), uvAt(EA, inw, w)];
      const sh = h => foot.map(q => { const p = P(...q); return [p[0], p[1] - h]; });
      const fillP = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill(); };
      const g = sh(0), tp = sh(2.5);
      // fianchi che si vedono (quelli in basso sullo schermo), anche le testate dove il muretto gira o finisce:
      // nelle curve l'angolo fuori resta pieno
      const cyM = (g[0][1] + g[1][1] + g[2][1] + g[3][1]) / 4;
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        if ((g[i][1] + g[j][1]) / 2 <= cyM + 0.01) continue;
        const along = i === 0 || i === 2;
        aline(c, g[i], g[j], '#2a2a32', 0.35, 0.8);
        fillP([g[i], g[j], tp[j], tp[i]], along ? '#8c8e96' : '#7c7e87');
      }
      fillP(tp, '#c4c6cd');
    } else {
      poly(c, [P(...A), P(...B), P(...B2), P(...A2)], motor ? '#b9b9c2' : '#6fbf4a');
      line(c, P(...A2), P(...B2), motor ? '#8a8a94' : SIDE_CURB);
    }
    c.lineJoin = 'miter';
    if (!motor && detail && !icon) {   // aiuola del viale: cespugli tondi e fiori (08/12)
      const lerp = f => uvAt([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f], inw, 0.035);
      for (const f of [0.2, 0.5, 0.8]) {
        const q = P(...lerp(f));
        if ((f === 0.5) !== (((x || 0) + (y || 0)) % 2 === 0)) {
          c.fillStyle = '#2f7a34'; c.beginPath(); c.ellipse(q[0], q[1] - 1.2, 1.9, 1.5, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#4f9e45'; c.beginPath(); c.ellipse(q[0] - 0.4, q[1] - 1.7, 1.2, 0.9, 0, 0, Math.PI * 2); c.fill();
        } else { c.fillStyle = ['#f2d23c', '#e86a9a', '#ffffff'][Math.floor(hash(x || 0, y || 0, 300 + f * 10) * 3)]; c.fillRect(q[0] - 0.5, q[1] - 0.6, 1, 1); }
      }
    }
    if (motor) {   // riga chiara in cima al muretto: accorciata dove il muretto finisce o gira (nelle curve sporgeva, segnalazione dell'utente)
      const early = (Math.sign(B[0] - A[0]) + Math.sign(B[1] - A[1])) > 0 ? 0 : 1, ex = wall3d ? 0.2 : 0;
      const k0 = cont(0) ? (early === 0 ? -ex : 0) : (wall3d ? -w : 0.12), k1 = cont(1) ? (early === 1 ? 1 + ex : 1) : (wall3d ? 1 + w : 0.88);
      const lerp = f => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
      const a = P(...lerp(k0)), b = P(...lerp(k1));
      line(c, [a[0], a[1] - (detail ? 2.5 : 1.5)], [b[0], b[1] - (detail ? 2.5 : 1.5)], '#e2e2e8');
    }
  }
  if (!detail || inJ) return;
  // linea tra le due corsie: nelle curve segue la curva (richiesta dell'utente del 01/12: prima restava dritta)
  const k = icon ? -1 : pairCurveFrom(x, y, t);
  if (k >= 0) {
    const m1 = MID_UV[k], m2 = MID_UV[d], C = [m1[0] + m2[0] - 0.5, m1[1] + m2[1] - 0.5];
    const arc = f => { const a = f * Math.PI / 2, co = Math.cos(a), si = Math.sin(a); return P(C[0] + (m1[0] - C[0]) * co + (m2[0] - C[0]) * si, C[1] + (m1[1] - C[1]) * co + (m2[1] - C[1]) * si); };
    for (const [f0, f1] of [[0.06, 0.34], [0.58, 0.86]]) { let p0 = arc(f0); for (let j = 1; j <= 4; j++) { const p1 = arc(f0 + (f1 - f0) * j / 4); line(c, p0, p1, HW_LINE); p0 = p1; } }
  } else for (const [s0, s1] of [[-0.42, -0.2], [0.04, 0.26]]) line(c, at(s0, 0), at(s1, 0), HW_LINE);
  if (motor && links[R] && k !== R) for (const [s0, s1] of [[-0.45, -0.3], [-0.15, 0], [0.15, 0.3]]) line(c, at(s0, 0.43), at(s1, 0.43), HW_LINE);   // rampa
  // frecce prima di un incrocio
  const nx = (x || 0) + DIRS[d].dx, ny = (y || 0) + DIRS[d].dy;
  if (!icon && inMap(nx, ny) && junctionAt(nx, ny)) {
    for (const o of [-0.2, 0.2]) {
      line(c, at(-0.3, o), at(0.12, o), HW_LINE);
      if (o < 0) { line(c, at(0.12, o), at(0.12, o - 0.12), HW_LINE); poly(c, [at(0.12, o - 0.2), at(0.05, o - 0.12), at(0.19, o - 0.12)], HW_LINE); }
      else poly(c, [at(0.3, o), at(0.12, o - 0.07), at(0.12, o + 0.07)], HW_LINE);
    }
  }
}

// Strada di terra (08/12 più curata): due solchi scuri delle ruote con il dosso d'erba in mezzo, bordi
// d'erba irregolari con i ciuffi, sassolini, ogni tanto una pozzanghera
function drawDirt(c, P, links, x, y, detail) {
  const H = k => hash(x || 0, y || 0, k);
  if (detail) for (let i = 0; i < 12; i++) {
    const p = P(0.1 + H(70 + i) * 0.8, 0.1 + H(50 + i) * 0.8);
    c.fillStyle = i % 3 === 0 ? '#c2a378' : i % 3 === 1 ? '#7d5f38' : '#d8c9a8'; c.fillRect(p[0], p[1], 0.6, 0.5);
  }
  const arms = [0, 1, 2, 3].filter(d => links[d]);
  for (let d = 0; d < 4; d++) {
    if (!links[d]) {
      line(c, P(...EDGE_UV[d][0]), P(...EDGE_UV[d][1]), DIRT_EDGE);
      if (detail) {
        const [A, B] = EDGE_UV[d];
        for (let k = 0; k < 5; k++) {                 // ciuffi d'erba sparsi sul bordo
          if (H(90 + k + d * 7) < 0.45) continue;
          const f = 0.1 + H(140 + k + d * 7) * 0.8, q = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
          const p = P(...uvAt(q, INWARD[d], 0.02 + H(160 + k + d * 7) * 0.04));
          c.fillStyle = '#4f9a3e'; c.fillRect(p[0] - 0.5, p[1] - 1, 1, 1);
          c.fillStyle = '#6fc054'; c.fillRect(p[0], p[1] - 1.5, 0.5, 0.6);
        }
      }
      continue;
    }
    const { dx, dy } = DIRS[d];
    const at = (s, o) => P(0.5 + dx * s - dy * o, 0.5 + dy * s + dx * o);
    for (const o of [-0.17, 0.17]) {                  // solchi delle ruote
      if (detail) aline(c, at(0, o), at(0.5, o), '#6e5230', 0.55, 2);
      else line(c, at(0, o), at(0.5, o), DIRT_COLORS[2]);
    }
    if (detail && arms.length <= 2) for (const s of [0.15, 0.4]) {   // un po' d'erba sul dosso in mezzo
      if (H(120 + s * 10 + d) < 0.5) continue;
      const p = at(s, (H(125 + s * 10 + d) - 0.5) * 0.06); c.fillStyle = '#6a9a48'; c.fillRect(p[0] - 0.5, p[1] - 0.6, 1, 0.8);
    }
  }
  if (detail && H(130) > 0.82) {                    // pozzanghera
    const p = P(0.5 + (H(131) - 0.5) * 0.3, 0.5 + (H(132) - 0.5) * 0.3);
    c.fillStyle = '#6f8fa8'; c.beginPath(); c.ellipse(p[0], p[1], 2.6, 1.2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(p[0] - 1.2, p[1] - 0.5, 1.4, 0.4);
  }
}

// Binari: massicciata, traversine e due rotaie per ogni braccio collegato.
// Un binario isolato o alla fine della linea viene disegnato dritto.
function drawRail(c, P, links) {
  let arms = [0, 1, 2, 3].filter(d => links[d]);
  if (arms.length === 0) arms = [1, 3];
  else if (arms.length === 1) arms.push((arms[0] + 2) % 4);
  const w = 0.3;
  const rect = (u0, v0, u1, v1, col) => poly(c, [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], col);
  // punto a distanza s dal centro lungo il braccio d, spostato di o di lato
  const at = (d, s, o) => {
    const { dx, dy } = DIRS[d];
    return dx ? P(0.5 + dx * s, 0.5 + o) : P(0.5 + o, 0.5 + dy * s);
  };
  rect(0.5 - w, 0.5 - w, 0.5 + w, 0.5 + w, BALLAST);
  for (const d of arms) {
    const { dx, dy } = DIRS[d];
    if (dx) rect(Math.min(0.5, 0.5 + dx * 0.5), 0.5 - w, Math.max(0.5, 0.5 + dx * 0.5), 0.5 + w, BALLAST);
    else rect(0.5 - w, Math.min(0.5, 0.5 + dy * 0.5), 0.5 + w, Math.max(0.5, 0.5 + dy * 0.5), BALLAST);
  }
  if (DETAIL) for (let i = 0; i < 10; i++) {                                     // ghiaia della massicciata
    const p = P(0.22 + ((i * 37) % 10) / 18, 0.22 + ((i * 53) % 10) / 18);
    c.fillStyle = i % 2 ? '#a59a8a' : '#6f6658'; c.fillRect(p[0], p[1], 0.5, 0.5);
  }
  for (const d of arms) for (const s of [0.08, 0.25, 0.42]) {
    line(c, at(d, s, -0.24), at(d, s, 0.24), SLEEPER);
    if (DETAIL) aline(c, at(d, s - 0.02, -0.24), at(d, s - 0.02, 0.24), '#8a6440', 0.8);   // luce sulle traversine
  }
  for (const d of arms) for (const o of [-0.12, 0.12]) {
    line(c, at(d, 0, o), at(d, 0.5, o), STEEL);
    if (DETAIL) aline(c, at(d, 0, o + 0.03), at(d, 0.5, o + 0.03), '#6b7178', 0.8);          // ombra della rotaia
  }
}

// Campo coltivabile (09/12, l'utente: "migliora la texture di tutte le verdure e dei campi coltivati"):
// terra arata con i solchi (cresta chiara, fondo scuro, grumi), bordo d'erba, e le piante disegnate a mano per
// ogni coltura e ogni fase. crop = coltura della fattoria (null = campo senza fattoria), stage = 0 semina,
// 1 germogli, 2 piante, 3 maturo. Le piante si disegnano dalla più lontana alla più vicina (u + v).
const FIELD_ROWS = [0.14, 0.32, 0.5, 0.68, 0.86];
const FIELD_LOOK = {   // quante piante per fila e colori
  wheat:   { n: 12, leaf: ['#7fb83c', '#94c94a'], ripe: ['#e0b94c', '#c99a32', '#f0d27a'] },
  carrot:  { n: 7, leaf: ['#4f9e34', '#6cbf44'], ripe: ['#f0852a', '#d96a1c'] },
  potato:  { n: 5, leaf: ['#4d8f34', '#6aae44'], ripe: ['#b7a35a', '#8f9a3e'] },
  corn:    { n: 5, leaf: ['#4f9a34', '#72b84a'], ripe: ['#f2cc44', '#c8a24a'] },
  tomato:  { n: 5, leaf: ['#3f8a30', '#5fae3e'], ripe: ['#e2402f', '#f06b3a'] },
  cabbage: { n: 5, leaf: ['#5ea84a', '#7cc35a'], ripe: ['#a9dc84', '#cdeaa6'] },
  cotton:  { n: 6, leaf: ['#4f8f3a', '#6aa84a'], ripe: ['#f7f5ee', '#e4e0d4'] },
  grapes:  { n: 4, leaf: ['#4f8f3a', '#6fae48'], ripe: ['#4a1f5a', '#6a2f7a'] },
};
function fieldHash(u, v, k) { const s = Math.sin(u * 127.1 + v * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }
// d'inverno i campi sono sotto la neve (weather.js)
function drawField(c, P, crop, stage) {
  if (SEASON_LOOK === 3) { drawField0(c, P, null, 0); drawFieldSnow(c, P, FIELD_ROWS); return; }
  drawField0(c, P, crop, stage);
}
function drawField0(c, P, crop, stage) {
  const detail = DETAIL;
  // ---- terra: solchi lungo u (fondo scuro tra le file, cresta chiara sulla fila)
  const band = (v0, v1, col) => poly(c, [P(0.04, v0), P(0.96, v0), P(0.96, v1), P(0.04, v1)], col);
  if (!detail) {
    for (const v of FIELD_ROWS) line(c, P(0.08, v), P(0.92, v), crop && stage >= 2 ? (stage === 3 ? CROPS[crop].ripe : CROPS[crop].young) : '#6e4826');
    return;
  }
  for (let i = 0; i <= FIELD_ROWS.length; i++) {   // fondo dei solchi
    const v0 = i ? FIELD_ROWS[i - 1] + 0.05 : 0.04, v1 = i < FIELD_ROWS.length ? FIELD_ROWS[i] - 0.05 : 0.96;
    if (v1 > v0) band(v0, v1, '#6f4726');
  }
  for (const v of FIELD_ROWS) {   // creste: lato in ombra e lato alla luce
    band(v - 0.055, v, '#9a6a3c');
    band(v, v + 0.05, '#7d5230');
    aline(c, P(0.05, v - 0.03), P(0.95, v - 0.03), 'rgba(255,230,190,0.28)', 0.6);
  }
  for (let i = 0; i < 18; i++) {   // grumi e sassolini
    const u = 0.06 + fieldHash(i, 1, 3) * 0.88, v = 0.06 + fieldHash(i, 2, 5) * 0.88, p = P(u, v);
    c.fillStyle = i % 3 ? 'rgba(60,35,15,0.45)' : 'rgba(200,170,120,0.5)';
    c.fillRect(p[0] - 0.4, p[1] - 0.25, 0.8 + (i % 2) * 0.4, 0.5);
  }
  aline(c, P(0.04, 0.04), P(0.96, 0.04), 'rgba(40,25,10,0.35)', 0.6);   // bordo del campo
  aline(c, P(0.04, 0.04), P(0.04, 0.96), 'rgba(40,25,10,0.35)', 0.6);
  if (!crop) return;
  const L = FIELD_LOOK[crop] || FIELD_LOOK.wheat;
  if (stage === 0) {   // semina: semi nella cresta e qualche punta verde appena spuntata
    for (const v of FIELD_ROWS) for (let k = 0; k < 6; k++) {
      const p = P(0.12 + k * 0.15 + fieldHash(k, v, 1) * 0.04, v);
      c.fillStyle = '#4a2c14'; c.fillRect(p[0] - 0.4, p[1] - 0.3, 0.8, 0.6);
      if (k % 2 === 0) { c.fillStyle = L.leaf[1]; c.fillRect(p[0] - 0.2, p[1] - 1.2, 0.5, 0.9); }
    }
    return;
  }
  if (crop === 'grapes') { drawVineField(c, P, stage, L); return; }   // filari con i pali e il filo (wine.js)
  const s = stage === 1 ? 0.38 : stage === 2 ? 0.75 : 1;   // grandezza della pianta
  const ripe = stage === 3;
  const plants = [];
  for (const v of FIELD_ROWS) for (let k = 0; k < L.n; k++) {
    const u = 0.08 + (k + 0.5) / L.n * 0.84 + (fieldHash(k, v, 2) - 0.5) * 0.3 / L.n;
    plants.push([u, v + (fieldHash(k, v, 4) - 0.5) * 0.02, fieldHash(k, v, 6)]);
  }
  plants.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  const blade = (x0, y0, dx, dy, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x0 + dx * 0.3, y0 + dy * 0.6, x0 + dx, y0 + dy); c.stroke(); };
  const blob = (x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
  const shadow = (x, y, r) => blob(x + 0.4, y + 0.2, r, r * 0.45, 'rgba(30,20,5,0.28)');
  for (const [u, v, h] of plants) {
    const [x, y] = P(u, v), lean = (h - 0.5) * 0.8;
    if (crop === 'wheat') {   // ciuffo di steli; maturo = dorato con la spiga
      const n = 3, H = 6.5 * s;
      for (let j = 0; j < n; j++) {
        const dx = (j - 1) * 0.6 + lean, col = ripe ? L.ripe[(j + (h > 0.5 ? 1 : 0)) % 2] : L.leaf[j % 2];
        blade(x + (j - 1) * 0.35, y, dx, -H * (0.85 + 0.15 * ((j + 1) % 2)), col, 0.55);
        if (ripe) { const tx = x + (j - 1) * 0.35 + dx, ty = y - H * (0.85 + 0.15 * ((j + 1) % 2)); blob(tx, ty - 0.5, 0.45, 1.1, L.ripe[2]); blob(tx - 0.15, ty - 0.7, 0.2, 0.5, 'rgba(255,255,255,0.45)'); }
      }
    } else if (crop === 'carrot') {   // ciuffo di foglie sottili; maturo = spalla arancione che spunta
      if (ripe) { blob(x, y - 0.2, 0.9, 0.55, L.ripe[1]); blob(x - 0.2, y - 0.35, 0.5, 0.3, L.ripe[0]); }
      const H = 5 * s;
      for (let j = 0; j < 5; j++) { const a = (j - 2) * 0.55 + lean * 0.5; blade(x, y - 0.4, Math.sin(a) * H * 0.7, -Math.cos(a) * H, L.leaf[j % 2], 0.5); }
      if (s > 0.5) for (let j = 0; j < 4; j++) { const a = (j - 1.5) * 0.7; blob(x + Math.sin(a) * H * 0.55, y - 0.4 - Math.cos(a) * H * 0.8, 0.7, 0.45, L.leaf[(j + 1) % 2]); }
    } else if (crop === 'potato') {   // cespuglio basso e tondo; maturo = foglie che ingialliscono, fiorellini, patate a terra
      const R = 2.6 * s;
      shadow(x, y, R);
      if (ripe) { blob(x + 1.6, y + 0.3, 0.8, 0.5, '#c79a5c'); blob(x - 1.5, y + 0.4, 0.7, 0.45, '#b88a4e'); }
      blob(x, y - R * 0.6, R, R * 0.75, ripe ? L.ripe[1] : L.leaf[0]);
      blob(x - R * 0.35, y - R * 0.85, R * 0.6, R * 0.45, ripe ? L.ripe[0] : L.leaf[1]);
      blob(x + R * 0.4, y - R * 0.7, R * 0.5, R * 0.4, ripe ? L.ripe[0] : L.leaf[1]);
      if (stage === 2 && h > 0.45) blob(x + (h - 0.7) * R, y - R * 1.15, 0.32, 0.32, h > 0.75 ? '#c9a2e0' : '#f4f2ea');   // qualche fiorellino
    } else if (crop === 'corn') {   // stelo alto con le foglie arcuate; maturo = pannocchia e pennacchio
      const H = 11 * s;
      shadow(x, y, 1.3 * s + 0.4);
      blade(x, y, lean * 0.5, -H, ripe ? '#8faa3a' : L.leaf[0], 0.8);
      for (let j = 0; j < 4; j++) {
        const yy = y - H * (0.25 + j * 0.18), dir = j % 2 ? 1 : -1;
        const x0 = x + lean * 0.5 * (0.25 + j * 0.18), L2 = 3.2 * s * (1 - j * 0.12);   // foglia ad arco: sale e poi ricade
        c.strokeStyle = ripe && j < 2 ? '#a9a84a' : L.leaf[(j + 1) % 2]; c.lineWidth = 0.7; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x0, yy); c.quadraticCurveTo(x0 + dir * L2 * 0.45, yy - 2.2 * s, x0 + dir * L2, yy + 0.6 * s); c.stroke();
      }
      if (ripe) {
        blob(x + 0.7, y - H * 0.55, 0.6, 1.5, '#f2cc44'); blob(x + 0.95, y - H * 0.55 - 0.2, 0.3, 1.1, '#ffe27a');
        blade(x + 0.7, y - H * 0.55 - 1.4, 0.4, -1.1, '#c8a24a', 0.35);
        for (let j = -1; j <= 1; j++) blade(x + lean * 0.5, y - H, j * 0.9, -1.6, '#d8b45a', 0.35);
      }
    } else if (crop === 'tomato') {   // palo con la pianta legata; maturo = pomodori rossi
      const H = 8 * s;
      shadow(x, y, 1.6 * s + 0.3);
      if (stage >= 2) { c.strokeStyle = '#8a6a42'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x + 0.6, y); c.lineTo(x + 0.6, y - 9); c.stroke(); }
      for (let j = 0; j < 4; j++) blob(x + (j % 2 ? 0.9 : -0.7) * s, y - H * (0.25 + j * 0.2), 1.5 * s + 0.2, 1.1 * s + 0.2, L.leaf[j % 2]);
      if (ripe) for (let j = 0; j < 3; j++) { const tx = x + [-1.2, 1.1, -0.2][j], ty = y - H * [0.32, 0.5, 0.72][j]; blob(tx, ty, 0.62, 0.62, L.ripe[(j + (h > 0.5 ? 1 : 0)) % 2]); blob(tx - 0.2, ty - 0.22, 0.2, 0.16, 'rgba(255,255,255,0.55)'); }
      else if (stage === 2) for (let j = 0; j < 2; j++) blob(x + (j ? 1 : -1), y - H * (0.4 + j * 0.25), 0.5, 0.5, '#9fd06a');
    } else if (crop === 'cabbage') {   // rosetta di foglie larghe e la palla chiara in mezzo
      const R = 2.6 * s;
      shadow(x, y, R + 0.3);
      for (let j = 0; j < 5; j++) { const a = j / 5 * Math.PI * 2 + h; blob(x + Math.cos(a) * R * 0.75, y - R * 0.35 + Math.sin(a) * R * 0.38, R * 0.62, R * 0.36, L.leaf[j % 2]); }
      if (stage >= 2) {
        blob(x, y - R * 0.65, R * (ripe ? 0.66 : 0.48), R * (ripe ? 0.54 : 0.4), ripe ? L.ripe[0] : '#8fcc66');   // la palla cresce e schiarisce
        blob(x - R * 0.15, y - R * 0.8, R * 0.32, R * 0.22, ripe ? L.ripe[1] : '#a9d884');
        c.strokeStyle = 'rgba(60,110,40,0.5)'; c.lineWidth = 0.3; c.beginPath(); c.arc(x, y - R * 0.6, R * 0.4, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      }
    } else if (crop === 'cotton') {   // arbusto; maturo = bambagia bianca
      const H = 6 * s;
      shadow(x, y, 1.5 * s + 0.3);
      blade(x, y, lean * 0.4, -H * 0.6, '#6b5434', 0.5);
      for (let j = 0; j < 3; j++) blob(x + (j - 1) * 1.1 * s, y - H * (0.5 + (j % 2) * 0.2), 1.4 * s + 0.2, 1 * s + 0.2, L.leaf[j % 2]);
      if (ripe) for (let j = 0; j < 3; j++) { const tx = x + [-1.2, 1.1, -0.1][j], ty = y - H * [0.55, 0.62, 0.86][j]; blob(tx, ty, 0.62, 0.52, L.ripe[0]); blob(tx + 0.2, ty + 0.18, 0.36, 0.26, L.ripe[1]); }
    }
  }
}

function fieldLook(t) {
  const farm = t.farm && game.buildings.get(t.farm);
  if (!farm) return [null, 0];
  return [farm.crop, Math.min(3, Math.floor(farm.growth * 4))];
}

// ---------- Rotonda ----------
// Ogni tile disegna la sua parte (un quarto) dell'isola e della corsia circolare,
// ritagliata dentro il proprio rombo. Sul gradino i tile bassi sono inclinati.
const ISLAND_COLOR = '#5aa845';
const ISLAND_INNER = '#4a9a3c';
function drawRoundabout(c, x, y, P) {
  const rb = game.map[y][x].rb;
  const qx = x - rb.ax, qy = y - rb.ay;            // quale quarto del quadrato 2x2
  const B = (U, V) => P(U - qx, V - qy);            // (U, V) da 0 a 2 nel quadrato -> schermo
  const circle = r => {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2;
      pts.push(B(1 + r * Math.cos(a), 1 + r * Math.sin(a)));
    }
    return pts;
  };
  const path = pts => {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  };
  const RING = 0.72; // raggio della corsia (in tile)

  // ritaglio = rombo del tile allargato di ~1 pixel: copre il bordo che il tile appena
  // disegnato lascia sui vicini, così nell'isola non restano righe tra i 4 quarti
  const ex = 0.06;
  c.save();
  path([P(-ex, -ex), P(1 + ex, -ex), P(1 + ex, 1 + ex), P(-ex, 1 + ex)]);
  c.clip();

  // ingressi: linea gialla dal bordo collegato fino alla corsia circolare
  for (let d = 0; d < 4; d++) {
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    if (sameRoundabout(x, y, nx, ny) || !roadLinked(x, y, d)) continue;
    const mU = qx + MID_UV[d][0], mV = qy + MID_UV[d][1];
    const len = Math.hypot(mU - 1, mV - 1);
    line(c, B(mU, mV), B(1 + (mU - 1) / len * RING, 1 + (mV - 1) / len * RING), LANE_COLOR);
  }

  c.setLineDash([3, 3]);
  path(circle(RING));
  c.strokeStyle = LANE_COLOR; c.lineWidth = 1; c.stroke();
  c.setLineDash([]);

  path(circle(0.42));
  c.fillStyle = ISLAND_COLOR; c.fill();
  c.strokeStyle = CURB_COLOR; c.lineWidth = 1; c.stroke();
  path(circle(0.22));
  c.fillStyle = ISLAND_INNER; c.fill();
  c.restore();

  // cordoli sui lati esterni senza strada collegata
  for (let d = 0; d < 4; d++) {
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    if (sameRoundabout(x, y, nx, ny) || roadLinked(x, y, d)) continue;
    line(c, P(...EDGE_UV[d][0]), P(...EDGE_UV[d][1]), CURB_COLOR);
  }
}

// ---------- Edifici ----------
// La casa è uno sprite in pixel art (assets/sprites/house.png: colonne = rotazioni, righe = colori).
// Finché l'immagine non è caricata si usa il disegno semplice qui sotto.
// Casa 1x1, disegnata come gli altri edifici: muri, tetto a due falde con il comignolo,
// porta (sul lato che dice la rotazione: 0 = +v, 1 = -u, 2 = -v, 3 = +u), finestre con persiane,
// vialetto e cespugli. Due tipi (villetta e casa a due piani) e tre colori.
const TALL_HOUSES = false;   // case a due piani in pausa (scelta dell'utente): true per riattivarle
// level = livello della casa (city.js, richiesta dell'utente del 30/11): 1 casetta, 2 villetta a due piani,
// 3 palazzina a 3 piani, 4 condominio a 6 piani. Stesso tile: la città cresce in altezza.
function drawHouse(c, x, y, base, variant, rot, level) {
  if (level >= 3) { drawApartment(c, x, y, base, variant, rot, level === 3 ? 3 : 6); return; }
  if (level === 2) { drawAmericanHouse(c, x, y, base, variant, rot); return; }   // casa media: villetta all'americana con il giardino
  const s = HOUSE_STYLES[(variant || 0) % HOUSE_STYLES.length];
  const r = (rot || 0) & 3;
  const tall = level === 2 || (TALL_HOUSES && hash(x, y, 42) > 0.6);   // casa a due piani
  const P = (u, v, z) => iso(x, y, u, v, base + z / STEP);
  const A = 0.17, B = 0.83, H = tall ? 21 : 12;   // 09/12: porta e finestre alla scala delle case del centro (prima grandi il doppio)
  const doorFace = ['+v', '-u', '-v', '+u'][r];
  // quadrilatero su un lato del muro: face '+v' (v = B) o '+u' (u = B), da a0 a a1, alto da z0 a z1
  const onFace = (face, a0, a1, z0, z1, color) => {
    const pt = (a, z) => face === '+v' ? P(a, B, z) : P(B, a, z);
    const q = [pt(a0, z0), pt(a1, z0), pt(a1, z1), pt(a0, z1)];
    poly(c, q, color);
    return q;
  };
  const lerp = (p, r2, f) => [p[0] + (r2[0] - p[0]) * f, p[1] + (r2[1] - p[1]) * f];
  const windowOn = (face, a, z0, flowers) => {
    if (!DETAIL) { onFace(face, a - 0.05, a + 0.05, z0, z0 + 4.5, '#9fd3e8'); return; }
    const pt = (aa, z) => face === '+v' ? P(aa, B, z) : P(B, aa, z);
    const q = [pt(a - 0.05, z0), pt(a + 0.05, z0), pt(a + 0.05, z0 + 4.5), pt(a - 0.05, z0 + 4.5)];
    drawHouseWindow(c, q, { a, z0, face, win: { shutter: s.shutter, sw: 0.3, box: flowers } }, lerp);
  };
  // vialetto davanti alla porta e due cespugli
  const toEdge = { '+v': [0.43, B, 0.57, 1], '+u': [B, 0.43, 1, 0.57], '-v': [0.43, 0, 0.57, A], '-u': [0, 0.43, A, 0.57] }[doorFace];
  poly(c, [P(toEdge[0], toEdge[1], 0), P(toEdge[2], toEdge[1], 0), P(toEdge[2], toEdge[3], 0), P(toEdge[0], toEdge[3], 0)], '#c9bfa8');
  if (window.FLOOD_LOT) floodLotDraw(c);   // alluvione: l'acqua (o il fango) nel lotto, sotto la casa (events.js)
  const bush = { l: '#4a9a3c', r: '#3a7f30', t: '#5aae48', plain: true };
  // porte e passanti (anim.js): dove sta la porta; chi cammina dietro la casa si disegna prima dei muri
  if (DOOR_COLLECT) {
    const D = { '+v': [0.44, B, 0.56, B, 0, 1], '-u': [A, 0.44, A, 0.56, -1, 0], '-v': [0.44, A, 0.56, A, 0, -1], '+u': [B, 0.44, B, 0.56, 1, 0] }[doorFace];
    DOOR_COLLECT.doors.push({ x0: x + D[0], y0: y + D[1], x1: x + D[2], y1: y + D[3], n: [D[4], D[5]], zb: base, z1: 7.2, color: s.door || '#6b4424' });
    DOOR_COLLECT.boxes.push([x + A, y + A, x + B, y + B]);
  }
  const lot = LOT_CUR && !LOT_CUR.used && LOT_CUR.b.ax === x && LOT_CUR.b.ay === y ? LOT_CUR : null;
  if (lot) { lot.used = true; for (const p of lot.out) if (p.pos.mx - x < A || p.pos.my - y < A) drawPed(c, p); }
  // corpo della casa (senza coperchio: sopra c'è il tetto)
  const top = box(c, x, y, base, A, A, B, B, H, { l: s.l, r: s.r });
  if (DETAIL) for (const face of ['+v', '+u']) {   // 09/12 come le case del centro: zoccolo di pietra, cantonali chiari, fascia sotto la gronda
    onFace(face, A, B, 0, 1.8, face === '+v' ? '#bdb19c' : '#a3977f');
    const tr = face === '+v' ? '#f6f3ec' : '#dcd7cc';
    onFace(face, B - 0.035, B, 1.8, H, tr); onFace(face, A, A + 0.035, 1.8, H, tr);
    onFace(face, A, B, H - 1.1, H, tr);
  }
  const alongV = (r & 1) === 1;                           // il colmo è parallelo al lato della porta
  const chim = alongV ? [0.3, 0.6, 0.4, 0.7] : [0.6, 0.3, 0.7, 0.4];
  gableRoof(c, x, y, top, A - 0.07, A - 0.07, B + 0.07, B + 0.07, 8, { back: s.back, roof: s.roof, gable: s.r, gableL: s.l }, alongV,
    () => box(c, x, y, top, chim[0], chim[1], chim[2], chim[3], 10.5, { l: '#b5634a', r: '#8f4a36', t: '#3a3034', plain: true }));
  // porta, finestre (sui due lati che si vedono)
  for (const face of ['+v', '+u']) {
    const floors = tall ? [4, 12] : [4];
    if (face === doorFace) {
      const q = onFace(face, 0.44, 0.56, 0, 7.2, s.door || '#6b4424');
      if (DETAIL) {
        const st = lot ? lotDoorState(x + (face === '+v' ? 0.5 : B), y + (face === '+v' ? B : 0.5)) : null;
        drawHouseDoor(c, q, { color: s.door || '#6b4424', z1: 7.2 }, lerp, st && { open: st.open, inside: st.inside, ax: x, ay: y,
          A: face === '+v' ? [0.44, B] : [B, 0.44], B: face === '+v' ? [0.56, B] : [B, 0.56], n: face === '+v' ? [0, 1] : [1, 0], z0: base, z1: base + 7.2 / STEP });
      }
      const fl = hash(x, y, 31) > 0.4;                                            // fioriere sotto le finestre
      windowOn(face, 0.28, 3.6, fl); windowOn(face, 0.72, 3.6, fl);
      if (tall) { windowOn(face, 0.3, 12); windowOn(face, 0.7, 12); }
    } else for (const z of floors) { windowOn(face, 0.33, z - 0.4); windowOn(face, 0.67, z - 0.4); }
  }
  if (window.FLOOD_LOT) floodHouseBand(c, x, y, base, A, B);   // alluvione: l'acqua (poi la riga del fango) sui due muri davanti
  // cespugli tondi agli angoli davanti, con i fiori
  for (const [u, v] of [[0.09, 0.91], [0.91, 0.09]]) {
    const p = P(u, v, 0);
    if (!DETAIL) { box(c, x, y, base, u - 0.05, v - 0.05, u + 0.05, v + 0.05, 3, bush); continue; }
    c.fillStyle = 'rgba(20,50,20,0.3)'; c.beginPath(); c.ellipse(p[0] + 0.8, p[1] + 0.3, 3.4, 1.4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3a7f30'; c.beginPath(); c.ellipse(p[0], p[1] - 1.5, 2.4, 1.9, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#4f9f40'; c.beginPath(); c.ellipse(p[0] - 0.5, p[1] - 2.1, 1.7, 1.35, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#6cbd52'; c.fillRect(p[0] - 1.3, p[1] - 3.0, 0.8, 0.7);
    c.fillStyle = hash(x, y, 33) > 0.5 ? '#f06a8a' : '#f4d34a'; c.fillRect(p[0] + 0.5, p[1] - 2.1, 0.75, 0.75); c.fillRect(p[0] - 1.1, p[1] - 1.2, 0.75, 0.75);
  }
  if (DETAIL && (doorFace === '+v' || doorFace === '+u')) {                     // cassetta delle lettere sul vialetto (con la porta dietro la casa non si vede: prima restava appesa al muro)
    const mb = { '+v': [0.62, 0.95], '+u': [0.95, 0.62], '-v': [0.62, 0.05], '-u': [0.05, 0.62] }[doorFace], p = P(mb[0], mb[1], 0);
    aline(c, p, [p[0], p[1] - 3.2], '#4a4f57', 1, 0.7);
    c.fillStyle = s.mail || '#c94a3a'; c.fillRect(p[0] - 1.1, p[1] - 4.6, 2.2, 1.6); c.fillStyle = shadeC(s.mail || '#c94a3a', 0.3); c.fillRect(p[0] - 1.1, p[1] - 4.6, 2.2, 0.5);
  }
  if (lot) { drawDoorLeaves(c, lot); for (const p of lot.out) if (!(p.pos.mx - x < A || p.pos.my - y < A)) drawPed(c, p); }   // anta aperta, poi i passanti davanti alla casa
}

// Palazzina (3 piani) e condominio (6 piani): case cresciute di livello. Finestre su tutti e due i lati che si
// vedono, portone sul lato della rotazione, tetto piatto con il parapetto; il condominio ha i balconi e il
// locale delle scale sul tetto.
const APT_STYLES = [
  { l: '#e6d3b3', r: '#c9b493', roof: '#8d8579', band: '#b5634a' },
  { l: '#d9c4c0', r: '#b9a19c', roof: '#7f7a80', band: '#6a7fa8' },
  { l: '#c8d4dc', r: '#a6b4be', roof: '#7c8288', band: '#d9a441' },
  { l: '#e2d9b0', r: '#c4ba8e', roof: '#857f6c', band: '#5a9a5a' },
];
const APT_FLOOR = 9;
function apartmentHeightPx(floors) { return floors * APT_FLOOR + 4 + (floors > 3 ? 6 : 0); }
function drawApartment(c, x, y, base, variant, rot, floors) {
  const s = APT_STYLES[(variant || 0) % APT_STYLES.length], r = (rot || 0) & 3;
  const A = 0.12, B = 0.88, H = floors * APT_FLOOR + 4;
  const P = (u, v, z) => iso(x, y, u, v, base + z / STEP);
  const doorFace = ['+v', '-u', '-v', '+u'][r];
  const onFace = (face, a0, a1, z0, z1, color) => {
    const pt = (a, z) => face === '+v' ? P(a, B, z) : P(B, a, z);
    const q = [pt(a0, z0), pt(a1, z0), pt(a1, z1), pt(a0, z1)];
    poly(c, q, color);
    return q;
  };
  // marciapiede davanti al portone
  const toEdge = { '+v': [0.38, B, 0.62, 1], '+u': [B, 0.38, 1, 0.62], '-v': [0.38, 0, 0.62, A], '-u': [0, 0.38, A, 0.62] }[doorFace];
  poly(c, [P(toEdge[0], toEdge[1], 0), P(toEdge[2], toEdge[1], 0), P(toEdge[2], toEdge[3], 0), P(toEdge[0], toEdge[3], 0)], '#c9bfa8');
  box(c, x, y, base, A, A, B, B, H, { l: s.l, r: s.r, t: s.roof });
  for (const face of ['+v', '+u']) {
    onFace(face, A, B, 0, 3, s.band);                                     // zoccolo colorato
    for (let f = 0; f < floors; f++) {
      const z0 = 4 + f * APT_FLOOR;
      for (const a of [0.25, 0.5, 0.75]) {
        if (f === 0 && face === doorFace && a === 0.5) continue;
        const q = onFace(face, a - 0.07, a + 0.07, z0, z0 + 5, '#9fd3e8');
        if (DETAIL) { for (let k = 0; k < 4; k++) aline(c, q[k], q[(k + 1) % 4], '#ffffff', 0.8); }
      }
      if (floors > 3 && f > 0 && DETAIL) onFace(face, 0.18, 0.82, z0 - 1.2, z0, '#efeae0');   // balconi
    }
    if (face === doorFace) {
      const q = onFace(face, 0.42, 0.58, 0, 8, '#5a3a22');
      if (DETAIL) for (let k = 0; k < 4; k++) aline(c, q[k], q[(k + 1) % 4], '#f2f0ea', 0.9);
    }
  }
  // parapetto e (nel condominio) il locale delle scale sul tetto
  const top = base + H / STEP;
  const edge = [P(A, A, H), P(B, A, H), P(B, B, H), P(A, B, H)];
  c.strokeStyle = shadeC(s.roof, -0.15); c.lineWidth = 1.2; c.beginPath(); c.moveTo(...edge[0]); for (const p of edge.slice(1)) c.lineTo(...p); c.closePath(); c.stroke();
  if (floors > 3) box(c, x, y, top, 0.3, 0.3, 0.55, 0.55, 6, { l: s.l, r: s.r, t: s.roof, plain: true });
  else box(c, x, y, top, 0.6, 0.25, 0.75, 0.4, 3, { l: '#b8b8c0', r: '#9a9aa2', t: '#d0d0d8', plain: true });   // antenna/cassone
}

// Parallelepipedo da (u0, v0) a (u1, v1) rispetto all'angolo (ax, ay), alla quota base, alto hp pixel
// Con il dettaglio: righe leggere sui muri (mattoni / doghe), spigolo davanti illuminato,
// ombra alla base e contorno scuro come nella pixel art.
function box(c, ax, ay, base, u0, v0, u1, v1, hp, col) {
  const top = base + hp / STEP;
  const P = (u, v, h) => iso(ax, ay, u, v, h);
  // pezzi sottili (tettoie, mantovane, fasce): con gli angoli vivi il contorno delle facce strette faceva punte che uscivano
  const thin = hp < 3 || u1 - u0 < 0.06 || v1 - v0 < 0.06;
  if (thin) c.lineJoin = 'round';
  poly(c, [P(u0, v1, base), P(u1, v1, base), P(u1, v1, top), P(u0, v1, top)], col.l); // lato sinistro
  poly(c, [P(u1, v1, base), P(u1, v0, base), P(u1, v0, top), P(u1, v1, top)], col.r); // lato destro
  if (DETAIL && hp >= 7 && !col.plain) {
    for (let z = 3; z < hp - 1.5; z += 3) {
      const h = base + z / STEP;
      aline(c, P(u0, v1, h), P(u1, v1, h), '#000000', 0.09);
      aline(c, P(u1, v1, h), P(u1, v0, h), '#000000', 0.09);
    }
  }
  if (col.t) poly(c, [P(u0, v0, top), P(u1, v0, top), P(u1, v1, top), P(u0, v1, top)], SEASON_LOOK === 3 && hp >= 6 && !col.nosnow ? snowTop(col.t) : col.t);   // sopra (d'inverno con la neve, weather.js; nosnow: gradoni dello stadio, puliti per la partita)
  if (thin) c.lineJoin = 'miter';
  if (DETAIL) {
    aline(c, P(u1, v1, base), P(u1, v1, top), '#ffffff', 0.35);                     // spigolo davanti
    if (col.t) { aline(c, P(u0, v1, top), P(u1, v1, top), '#ffffff', 0.3); aline(c, P(u1, v1, top), P(u1, v0, top), '#ffffff', 0.2); }
    aline(c, P(u0, v1, base), P(u1, v1, base), '#000000', 0.45);                    // base
    aline(c, P(u1, v1, base), P(u1, v0, base), '#000000', 0.45);
    aline(c, P(u0, v1, base), P(u0, v1, top), '#000000', 0.4);                      // contorno
    aline(c, P(u1, v0, base), P(u1, v0, top), '#000000', 0.4);
    if (col.t) { aline(c, P(u0, v1, top), P(u0, v0, top), '#000000', 0.3); aline(c, P(u0, v0, top), P(u1, v0, top), '#000000', 0.3); }
  }
  return top;
}

// Tetto a due falde con il colmo lungo u, appoggiato alla quota top, alto rh pixel
// mid = disegno da fare tra la falda dietro e quella davanti (es. il comignolo)
function gableRoof(c, ax, ay, top, u0, v0, u1, v1, rh, col, alongV, mid) {
  const P = (u, v, h) => iso(ax, ay, u, v, h);
  if (SEASON_LOOK === 3) col = Object.assign({}, col, { roof: snowTop(col.roof, 0.86), back: snowTop(col.back, 0.86) });   // neve sul tetto (weather.js)
  const ridge = top + rh / STEP;
  if (!alongV) {
    const vm = (v0 + v1) / 2;
    poly(c, [P(u0, v0, top), P(u1, v0, top), P(u1, vm, ridge), P(u0, vm, ridge)], col.back);
    if (mid) mid();
    poly(c, [P(u1, v1, top), P(u1, v0, top), P(u1, vm, ridge)], col.gable);
    poly(c, [P(u0, v1, top), P(u1, v1, top), P(u1, vm, ridge), P(u0, vm, ridge)], col.roof);
    if (DETAIL) roofLines(c, P(u0, v1, top), P(u1, v1, top), P(u0, vm, ridge), P(u1, vm, ridge));
  } else { // colmo lungo v (edificio ruotato)
    const um = (u0 + u1) / 2;
    poly(c, [P(u0, v0, top), P(u0, v1, top), P(um, v1, ridge), P(um, v0, ridge)], col.back);
    if (mid) mid();
    poly(c, [P(u0, v1, top), P(u1, v1, top), P(um, v1, ridge)], col.gableL || col.gable);
    poly(c, [P(u1, v0, top), P(u1, v1, top), P(um, v1, ridge), P(um, v0, ridge)], col.roof);
    if (DETAIL) roofLines(c, P(u1, v0, top), P(u1, v1, top), P(um, v0, ridge), P(um, v1, ridge));
  }
}
// file di tegole parallele alla gronda (a-b), colmo (c1-c2) chiaro, gronda scura
function roofLines(c, a, b, c1, c2) {
  const lerp = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  for (const f of [0.22, 0.44, 0.66, 0.88]) aline(c, lerp(a, c1, f), lerp(b, c2, f), '#000000', 0.16);
  aline(c, c1, c2, '#ffffff', 0.4);
  aline(c, a, b, '#000000', 0.45);
}

// ---------- Edifici grandi ruotabili ----------
// Le parti sono descritte senza rotazione nel riquadro 2x2 (u, v da 0 a 2), con l'entrata
// davanti a sinistra (lato +v). Vengono ruotate, ordinate dalla più lontana alla più vicina e disegnate.
function rotVec(du, dv, r) {
  switch (r & 3) { case 0: return [du, dv]; case 1: return [-dv, du]; case 2: return [-du, -dv]; default: return [dv, -du]; }
}
function rotBox(bx, r) {
  const A = rotUV(bx[0], bx[1], r), B = rotUV(bx[2], bx[3], r);
  return [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[0], B[0]), Math.max(A[1], B[1])];
}
// quadrilatero piano sul terreno (vialetti)
function groundRect(c, ax, ay, base, bx, r, color) {
  const [u0, v0, u1, v1] = rotBox(bx, r);
  const q = [iso(ax, ay, u0, v0, base), iso(ax, ay, u1, v0, base), iso(ax, ay, u1, v1, base), iso(ax, ay, u0, v1, base)];
  poly(c, q, seasonGreen(color));
  if (DETAIL) for (let k = 0; k < 4; k++) aline(c, q[k], q[(k + 1) % 4], '#000000', 0.18);
}
// porta/insegna su una faccia (+v o +u) della parte; si vede solo se dopo la rotazione guarda verso di noi
function drawDoor(c, ax, ay, base, r, bx, d) {
  // facce: +u, -u, +v, -v (si vede solo se, girata, guarda verso lo schermo)
  const onU = d.face[1] === 'u', sg = d.face[0] === '-' ? -1 : 1;
  const n = rotVec(onU ? sg : 0, onU ? 0 : sg, r);
  const fu = sg > 0 ? bx[2] : bx[0], fv = sg > 0 ? bx[3] : bx[1];
  const pa = onU ? [fu, d.a] : [d.a, fv];
  const pb = onU ? [fu, d.b] : [d.b, fv];
  const A = rotUV(pa[0], pa[1], r), B = rotUV(pb[0], pb[1], r);
  const realDoor = d.door === true && d.color !== '#9fd3e8' && d.z1 - (d.z0 || 0) >= 6;
  // porte delle case (anim.js): dove sono, anche quelle sui lati che non si vedono (da lì la gente esce dietro la casa)
  if (DOOR_COLLECT && (realDoor || d.slide) && !(d.z0 > 2)) DOOR_COLLECT.doors.push({ x0: ax + A[0], y0: ay + A[1], x1: ax + B[0], y1: ay + B[1], n, zb: base, z1: d.z1, th: d.z0 || 0, color: d.color, slide: !!d.slide });
  if (!((n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0))) return;
  const z0 = base + (d.z0 || 0) / STEP, z1 = base + d.z1 / STEP;
  const q = [iso(ax, ay, A[0], A[1], z0), iso(ax, ay, B[0], B[1], z0), iso(ax, ay, B[0], B[1], z1), iso(ax, ay, A[0], A[1], z1)];
  const winKey = WIN_COLLECT && isNightWindow(d) ? winCollect(q) : null;   // finestre che di notte si accendono (daynight.js)   // finestre che di notte si accendono (daynight.js)
  // edificio a strati (layers.js): si sta ridisegnando solo intorno a un passante o a una porta: le finestre lontane no
  if (LAYER_CULL && c === LGATE && !layerQuadHit(q, d.paint ? 12 : 6)) return;
  if (DETAIL && (d.win || d.paint)) {   // finestre e dettagli delle case: senza il bordo di poly (sulle finestre piccole le allargava)
    const lerp = (p, r2, f) => [p[0] + (r2[0] - p[0]) * f, p[1] + (r2[1] - p[1]) * f];
    if (d.win) drawHouseWindow(c, q, d, lerp); else d.paint(c, (fa, fz) => lerp(lerp(q[0], q[1], fa), lerp(q[3], q[2], fa), fz), q);
    if (winKey) winKeyPaint(c, q, winKey);
    return;
  }
  if (d.paint) return;
  poly(c, q, d.color);
  if (d.cross) { line(c, q[0], q[2], '#f2f5f8'); line(c, q[1], q[3], '#f2f5f8'); }
  if (!DETAIL) return;
  const lerp = (p, r2, f) => [p[0] + (r2[0] - p[0]) * f, p[1] + (r2[1] - p[1]) * f];
  if (realDoor) {   // porta vera; se qualcuno sta uscendo o entrando è aperta (anim.js)
    const st = LOT_CUR ? lotDoorState(ax + (A[0] + B[0]) / 2, ay + (A[1] + B[1]) / 2) : null;
    drawHouseDoor(c, q, d, lerp, st && { open: st.open, inside: st.inside, ax, ay, A, B, n, z0, z1 });
    return;
  }
  if (d.slide) {   // porta di vetro scorrevole (grattacielo): due ante che si aprono dal centro quando passa qualcuno (anim.js)
    const P = (fa, fz) => lerp(lerp(q[0], q[1], fa), lerp(q[3], q[2], fa), fz);
    const st = LOT_CUR ? lotDoorState(ax + (A[0] + B[0]) / 2, ay + (A[1] + B[1]) / 2) : null, o = st ? st.open * 0.44 : 0;
    if (o > 0.01) {
      sbFill(c, [P(0.5 - o, 0), P(0.5 + o, 0), P(0.5 + o, 0.94), P(0.5 - o, 0.94)], '#22303a');
      sbFill(c, [P(0.5 - o, 0), P(0.5 + o, 0), P(0.5 + o, 0.25), P(0.5 - o, 0.25)], 'rgba(160,150,120,0.35)');
      if (st.inside.length) { c.save(); c.beginPath(); c.moveTo(...P(0.5 - o, -0.08)); c.lineTo(...P(0.5 + o, -0.08)); c.lineTo(...P(0.5 + o, 0.94)); c.lineTo(...P(0.5 - o, 0.94)); c.closePath(); c.clip(); for (const p of st.inside) drawPed(c, p); c.restore(); }
      animSeen = true;
    }
    for (const f of [0.5 - o, 0.5 + o]) aline(c, P(f, 0), P(f, 0.94), '#eef6fa', 0.9, 0.5);
    aline(c, P(0, 0.94), P(1, 0.94), '#eef6fa', 0.8, 0.5);
    for (let i = 0; i < 4; i++) aline(c, q[i], q[(i + 1) % 4], '#000000', 0.35);
    return;
  }
  if (d.color === '#9fd3e8') {                       // vetrate: divisori, riflesso in alto
    const n = Math.max(1, Math.round(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 5));
    for (let k = 1; k < n; k++) aline(c, lerp(q[0], q[1], k / n), lerp(q[3], q[2], k / n), '#e8f4fa', 0.8);
    aline(c, lerp(q[3], q[0], 0.25), lerp(q[2], q[1], 0.25), '#ffffff', 0.55);
  }
  aline(c, q[0], q[1], '#000000', 0.35); aline(c, q[1], q[2], '#000000', 0.35);
  aline(c, q[2], q[3], '#000000', 0.35); aline(c, q[3], q[0], '#000000', 0.35);
  if (winKey) winKeyPaint(c, q, winKey);
}
// Finestre e porte delle case (08/12, richiesta dell'utente "ora per le case"): q = i 4 angoli sullo schermo
// (basso sinistra, basso destra, alto destra, alto sinistra). Finestra: vetro più scuro in basso, riflesso in
// diagonale, a volte le tende, telaio chiaro con la croce, davanzale che sporge con l'ombra sotto.
function drawHouseWindow(c, q, d, lerp) {
  const fr = d.win.frame || '#f6f4ee', P = (fa, fz) => lerp(lerp(q[0], q[1], fa), lerp(q[3], q[2], fa), fz);
  const pane = (a0, a1, z0, z1, col) => sbFill(c, [P(a0, z0), P(a1, z0), P(a1, z1), P(a0, z1)], col);
  const k = Math.abs(Math.sin(d.a * 91.7 + (d.z0 || 0) * 7.3 + d.face.charCodeAt(1)));
  pane(0, 1, 0, 1, d.win.glass || '#5f9cc2');                                   // vetro: più chiaro in alto, più scuro in basso
  pane(0, 1, 0.55, 1, 'rgba(190,228,246,0.3)'); pane(0, 1, 0, 0.3, 'rgba(20,50,80,0.25)');
  if (k > 0.8) {                                                               // tende
    const tc = ['rgba(244,233,208,0.85)', 'rgba(242,214,208,0.85)', 'rgba(240,230,184,0.85)'][Math.floor(k * 37) % 3];
    pane(0.05, 0.2, 0.08, 0.92, tc); pane(0.8, 0.95, 0.08, 0.92, tc);
  } else if (k < 0.1) pane(0.06, 0.94, 0.62, 0.94, 'rgba(250,240,215,0.7)');   // tenda a pacchetto tirata su
  sbFill(c, [P(0.08, 0.92), P(0.4, 0.92), P(0.08, 0.5)], 'rgba(255,255,255,0.3)');   // riflesso
  const w = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), hgt = Math.abs(q[3][1] - q[0][1]);
  if (w > 2.5) aline(c, P(0.5, 0), P(0.5, 1), fr, 0.85, 0.4);                               // croce del telaio
  if (hgt > 3.5) aline(c, P(0, 0.62), P(1, 0.62), fr, 0.85, 0.4);
  for (let i = 0; i < 4; i++) aline(c, q[i], q[(i + 1) % 4], fr, 1, w > 6 ? 0.65 : 0.5);   // telaio
  if (d.win.shutter) {                                                          // persiane con le stecche
    const sw = d.win.sw || 0.45;
    for (const [s0, s1] of [[-sw, 0], [1, 1 + sw]]) {
      pane(s0, s1, -0.02, 1.02, d.win.shutter);
      for (let z = 0.15; z < 1; z += 0.2) aline(c, P(s0, z), P(s1, z), '#000000', 0.2, 0.5);
    }
  }
  const s0 = lerp(P(-0.12, 0), P(1.12, 0), 0), s1 = P(1.12, 0);               // davanzale
  aline(c, [s0[0], s0[1] + 0.5], [s1[0], s1[1] + 0.5], '#000000', 0.25, 0.8);
  aline(c, s0, s1, d.win.sill || '#f2f0ea', 1, 1);
  if (d.win.box) {                                                              // fioriera sotto la finestra
    pane(0, 1, -0.32, -0.06, '#8a5a32');
    for (let i = 0; i < 5; i++) { const p = P(0.1 + i * 0.2, -0.04); c.fillStyle = ['#e85a7a', '#f4d34a', '#ffffff', '#e8604a', '#4f9a3c'][(i + Math.floor(k * 10)) % 5]; c.fillRect(p[0] - 0.6, p[1] - 0.9, 1.2, 1.2); }
  }
}
// Porta: telaio chiaro, due pannelli, vetrino in alto, maniglia dorata, gradino e lampada accanto
// open (anim.js) = la porta si sta aprendo o chiudendo: vano buio, chi è ancora dentro si vede solo attraverso il
// vano, anta girata in fuori sui cardini del lato più lontano (così chi esce le passa davanti)
function drawHouseDoor(c, q, d, lerp, open) {
  const P = (fa, fz) => lerp(lerp(q[0], q[1], fa), lerp(q[3], q[2], fa), fz);
  const pane = (a0, a1, z0, z1, col) => sbFill(c, [P(a0, z0), P(a1, z0), P(a1, z1), P(a0, z1)], col);
  if (open && open.open > 0.01) drawDoorOpen(c, q, d, P, open);
  else {
    pane(0.18, 0.82, 0.1, 0.42, shadeC(d.color, -0.14)); pane(0.18, 0.82, 0.5, 0.72, shadeC(d.color, -0.14));
    aline(c, P(0.18, 0.42), P(0.82, 0.42), shadeC(d.color, 0.25), 0.7, 0.5); aline(c, P(0.18, 0.72), P(0.82, 0.72), shadeC(d.color, 0.25), 0.7, 0.5);
    pane(0.2, 0.8, 0.8, 0.93, '#bfe3f2');                                         // vetrino
    const kn = P(q[0][1] <= q[1][1] ? 0.68 : 0.32, 0.46); c.fillStyle = '#f2d14a'; c.fillRect(kn[0] - 0.4, kn[1] - 0.4, 0.9, 0.9);   // maniglia dalla parte vicina: i cardini stanno su quella lontana (anim.js)
  }
  for (let i = 0; i < 4; i++) aline(c, q[i], q[(i + 1) % 4], d.frame || '#f4f2ec', 1, DOOR.frameLine);   // sottile: l'anta che si apre (anim.js) è grande come la porta dentro la cornice
  const g0 = P(-0.25, 0), g1 = P(1.25, 0);                                      // gradino
  sbFill(c, [g0, g1, [g1[0], g1[1] + 1.4], [g0[0], g0[1] + 1.4]], '#b9b4aa');
  aline(c, g0, g1, '#e2ded5', 1, 0.7);
  if (d.lamp !== false) {                                                       // lampada
    const l = P(1.35, 0.78); c.fillStyle = '#2b2b30'; c.fillRect(l[0] - 0.9, l[1] - 1.6, 1.8, 2.6);
    c.fillStyle = '#ffe9a0'; c.fillRect(l[0] - 0.5, l[1] - 1.1, 1, 1.5);
  }
}
// Ordine dei pezzi (dal più lontano al più vicino): A va prima di B se gli sta tutto dietro,
// cioè dalla parte delle u o delle v più piccole. Prima si usava solo la somma dell'angolo più
// lontano e una cassa davanti a un capannone poteva finire disegnata prima (e coperta).
// Pezzi che si sovrappongono a terra (camini e insegne dentro un edificio) restano nell'ordine
// di prima: il più piccolo prima, così l'edificio copre la parte bassa e sporge solo la cima.
function partBefore(A, B) {
  if (B.after && B.after.has(A)) return true;     // l'anta di una porta aperta va dopo il muro della sua porta (anim.js)
  if (A.after && A.after.has(B)) return false;
  if (B.p && B.p.afterP && B.p.afterP.has(A.p)) return true;   // pezzo che deve stare sopra altri pezzi scelti (carrelli delle giostre sui binari, amuse-rides.js)
  if (A.p && A.p.afterP && A.p.afterP.has(B.p)) return false;
  const a = A.b, b = B.b, e = 1e-6;
  const aBehind = a[2] <= b[0] + e || a[3] <= b[1] + e;
  const bBehind = b[2] <= a[0] + e || b[3] <= a[1] + e;
  if (aBehind && !bBehind) return true;
  if (bBehind && !aBehind) return false;
  if (aBehind && bBehind) return A.i < B.i;       // non si coprono sullo schermo: ordine qualsiasi
  // a terra si sovrappongono: un pezzo appoggiato sopra l'altro (torre, insegna, luci sul tetto)
  // si disegna sempre dopo, se no il corpo dell'edificio lo copre in due rotazioni
  if (A.p && B.p && A.p.h != null && B.p.h != null) {
    const az = A.p.z || 0, bz = B.p.z || 0;
    if (bz >= az + A.p.h - e) return true;
    if (az >= bz + B.p.h - e) return false;
  }
  return A.depth < B.depth || (A.depth === B.depth && A.i < B.i);
}
function sortParts(items) {
  // Due pezzi che non si coprono (uno è dietro sull'asse u, l'altro sull'asse v) non creano un
  // vincolo: prima davano un ordine per indice che poteva chiudere un giro (corpo -> antenna ->
  // volante -> corpo) e allora il primo pezzo finiva disegnato a caso (la volante sopra il muro).
  // 13/12: stesso ordine di prima, ma i confronti tra i pezzi si fanno una volta sola (prima si rifacevano a ogni
  // pezzo scelto: con 40-60 pezzi erano centinaia di migliaia di confronti a ogni edificio disegnato dal vivo).
  const n = items.length;
  if (n < 2) return items.slice();
  const e = 1e-6, free = (a, b) => (a.b[2] <= b.b[0] + e || a.b[3] <= b.b[1] + e) && (b.b[2] <= a.b[0] + e || b.b[3] <= a.b[1] + e);
  const M = new Uint8Array(n * n), inc = new Int32Array(n), gone = new Uint8Array(n), out = [];   // M[b * n + a] = b va prima di a
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b && !free(items[a], items[b]) && partBefore(items[b], items[a])) { M[b * n + a] = 1; inc[a]++; }
  for (let left = n; left > 0; left--) {
    let k = -1;
    for (let a = 0; a < n; a++) if (!gone[a] && inc[a] === 0) { k = a; break; }
    // giro: il più lontano, ma mai un pezzo che deve stare DOPO un altro ancora da disegnare (l'anta di una porta aperta
    // dopo il suo muro: nel giro veniva scelta per prima, la più lontana, e il muro la copriva; 17/12, villa moderna)
    if (k < 0) {
      const waits = a => { const A = items[a].after; if (A) for (let j = 0; j < n; j++) if (!gone[j] && A.has(items[j])) return true; return false; };
      for (let a = 0; a < n; a++) if (!gone[a] && !waits(a) && (k < 0 || items[a].depth < items[k].depth)) k = a;
      if (k < 0) for (let a = 0; a < n; a++) if (!gone[a] && (k < 0 || items[a].depth < items[k].depth)) k = a;
    }
    gone[k] = 1; out.push(items[k]);
    for (let a = 0, r = k * n; a < n; a++) if (M[r + a]) inc[a]--;
  }
  return out;
}
function drawParts(c, ax, ay, base, r, parts) {
  const items = sortParts(parts.map((p, i) => { const b = rotBox(p.box, r); return { p, b, i, depth: b[2] + b[3] }; }));
  for (const { p, b } of items) {
    const top = box(c, ax, ay, base, b[0], b[1], b[2], b[3], p.h, p.col);
    if (p.roof) gableRoof(c, ax, ay, top, b[0] - 0.04, b[1] - 0.04, b[2] + 0.04, b[3] + 0.04, p.roof.rh,
      Object.assign({ gableL: p.col.l }, p.roof), (r & 1) === 1);
    if (p.doors) for (const d of p.doors) drawDoor(c, ax, ay, base, r, p.box, d);
    if (p.after) p.after(b, top);
  }
}

// Fattoria 2x2: fienile rosso con il portone verso l'entrata, silo, casetta, balle di fieno
// e il vialetto di terra che parte dall'entrata
// Disegna la parte di edificio di un tile: case subito, edifici grandi sul tile più avanti
// dell'impronta (così sono già stati disegnati tutti i tile su cui poggiano)
// ---------- Edifici già disegnati (02/12, il gioco andava a scatti) ----------
// Un edificio fermo si disegna una volta in una tela a parte (per zoom e aspetto) e poi a ogni fotogramma si copia
// con drawImage: prima ogni casa rifaceva centinaia di linee e poligoni (il 70% del tempo di un fotogramma).
// L'ordine di disegno non cambia (la copia si fa nello stesso punto). Non si mettono in memoria: edifici in
// fiamme, quelli animati (pale, pompe, fumo, fontane, anatre, luci: si scopre da solo disegnandoli due volte
// con tempi diversi), l'anteprima e gli zoom fuori da 1-4. window.BCACHE_OFF = true per disegnare come prima.
// memoria (in pixel: 4 byte l'uno): meno sui telefoni
const CACHE_SMALL = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const BCACHE = new Map(), BCACHE_ANIM = new Map(), BCACHE_MAX = CACHE_SMALL ? 8e6 : 24e6;
// (0.58.0) i limiti delle memorie erano pensati per 1920x1080: su uno schermo più grande i tile visibili non ci stavano
// tutti e il resto si ridisegnava dal vivo a ogni fotogramma. Ora crescono con lo schermo (fino a 4 volte)
function cacheMax(base) { const k = typeof view !== 'undefined' && view.w ? view.w * view.h / 2.1e6 : 1; return base * Math.max(1, Math.min(4, k)); }
let bcachePx = 0;
// Ogni fotogramma (CACHE_FRAME) le memorie non buttano quello che serve allo stesso fotogramma: se tutto quello
// che si vede non ci sta (schermo grande e zoom vicino) il resto si disegna dal vivo invece di buttare e rifare
// le tele a ogni fotogramma (02/12, l'utente: "va super male"; a 1920x1080 zoom 3-5 si scendeva a 3-5 fps).
//
// Cambio di zoom senza scatti (12/12, l'utente: "quando dai un po' di zoom il gioco inizia a laggare"). Prima ogni
// tile e ogni edificio aveva UNA tela, per lo zoom di adesso: a ogni cambio di zoom si buttava tutto e si rifaceva a
// 10 ms a fotogramma, e intanto il resto si disegnava dal vivo (100-200 ms a fotogramma per 2-3 secondi; lo stesso
// tornando a uno zoom già visto). Adesso:
// - una tela per ZOOM (chiave = cosa x 16 + zoom): tornare a uno zoom già visto non costa niente;
// - se manca la tela di questo zoom ma c'è quella di un altro (stessa firma = stesso disegno) si copia quella
//   ingrandita o rimpicciolita (per qualche fotogramma si vede un po' meno nitido) e quelle giuste si fanno a
//   CACHE_MS millisecondi a fotogramma: il fotogramma costa come a regime;
// - se non c'è nessuna tela (zona mai vista) si fa subito: farla costa poco più che disegnare dal vivo, ma una volta
//   sola (fino a CACHE_COLD_MS a fotogramma, poi dal vivo e si continua al fotogramma dopo);
// Le tele sono tagliate sul disegno (prima ogni tile aveva i margini vuoti intorno: 3-6 volte i pixel che servono),
// così ci stanno più zoom nella stessa memoria e le copie sono più piccole.
let CACHE_FRAME = 0, cacheNewMs = 0, cacheBehind = false;
const CACHE_MS = 8, CACHE_COLD_MS = 250;
const CACHE_STAT = { hit: 0, made: 0, alt: 0, live: 0 };   // per le prove: copie giuste, tele nuove, copie di un altro zoom, dal vivo
function cacheFrameStart() { CACHE_FRAME++; cacheNewMs = 0; if (cacheBehind) { cacheBehind = false; requestDraw(); } tmemoFrame(); }
// ---- Cose ricordate per tile tra un fotogramma e l'altro (0.60.0) ----
// La firma dell'immagine di un tile (tileCacheSig: i 25 tile intorno) e il lampione del tile (lampSpot0, traffic.js) si
// rifacevano per OGNI tile a OGNI fotogramma: a zoom 1 in città 3 + 4 ms di solo JavaScript. Ora si ricordano finché
// la chiave TMEMO.key (strade, terreno, alberi, edifici, ponti, svincoli, vialetti del parco, stagione) resta uguale.
// Sicurezze: (1) ogni voce scade comunque da sola dopo 40-70 fotogrammi (ognuna a un momento suo, così non si rifanno
// tutte insieme): un cambio che la chiave non vede si sistema in un secondo; (2) le anteprime, che cambiano la mappa
// solo per un fotogramma senza toccare la chiave, non leggono e non scrivono qui: withPreview spegne tutto (off),
// withLinePreview solo i tile vicini alla linea (skip); (3) con un'altra mappa (tutorial, icone) niente memoria.
const TMEMO = { map: null, key: '', n: 0, minF: 0, off: 0, skip: null, sig: null, sigF: null, ex: null, full: null, lamp: null, lampF: null };
function tmemoFrame() {
  const M = TMEMO, N = game.size, n = N * N;
  if (!game.map || window.TMEMO_OFF) { M.map = null; return; }
  const key = (game.pathVer || 0) + '|' + (game.terrVer || 0) + '|' + (game.natVer || 0) + '|' + game.buildings.size + '|' + (game.bridges ? game.bridges.size : 0) + '|' + (game.nextBridgeId || 0)
    + '|' + (typeof RAMP !== 'undefined' ? RAMP.ver : 0) + '|' + (game.interchanges || []).length + '|' + SEASON_LOOK + '|' + (typeof AP_STATE !== 'undefined' ? AP_STATE.ver : 0) + '|' + (game.junc ? game.junc.ver || 0 : -1);
  if (M.map === game.map && M.n === n) { if (M.key !== key) { M.key = key; M.minF = CACHE_FRAME - 1; } return; }
  M.map = game.map; M.n = n; M.key = key; M.minF = CACHE_FRAME - 1;
  M.sig = new Array(n); M.ex = new Array(n); M.full = new Array(n); M.lamp = new Array(n);
  M.sigF = new Int32Array(n); M.lampF = new Int32Array(n);
}
function tmemoOk(i) { const M = TMEMO; return M.map === game.map && !M.off && !(M.skip !== null && M.skip.has(i)); }
function tmemoLamp(x, y, t) {
  const M = TMEMO, i = y * game.size + x, ok = tmemoOk(i);
  if (ok) { const f = M.lampF[i]; if (f > M.minF && CACHE_FRAME - f < 40 + (i & 31)) return M.lamp[i]; }
  const L = lampSpot0(x, y, t);
  if (ok) { M.lamp[i] = L; M.lampF[i] = CACHE_FRAME; }
  return L;
}
// c'è qualcosa da disegnare con le auto su questo tile di strada (lampione, semaforo, stop)?
function tilePropsHere(x, y, t) { return lampSpot(x, y, t) !== null || (game.junc ? junctionAt(x, y) !== null : false); }
// tile vicini a quelli che un'anteprima sta cambiando (raggio r): lì la memoria non vale per questo fotogramma
function tmemoSkipAround(keys, r) {
  const N = game.size, S = new Set();
  for (const k of keys) { const x0 = k % N, y0 = (k - x0) / N; for (let y = Math.max(0, y0 - r); y <= Math.min(N - 1, y0 + r); y++) for (let x = Math.max(0, x0 - r); x <= Math.min(N - 1, x0 + r); x++) S.add(y * N + x); }
  return S;
}
// posto per una tela nuova di px pixel? toglie le più vecchie non usate in questo fotogramma
function cacheRoom(map, used, max, px) {
  let tot = used;
  while (tot + px > max && map.size) {
    const [k, o] = map.entries().next().value;
    if (o.f === CACHE_FRAME) return -1;   // le più vecchie servono già a questo fotogramma: niente posto
    map.delete(k); tot -= o.px;
  }
  return tot;
}
// troppo tempo speso a fare tele in questo fotogramma? (alt = c'è la tela di un altro zoom da copiare intanto)
function cacheOver(alt) { if (cacheNewMs > (alt ? CACHE_MS : CACHE_COLD_MS)) { cacheBehind = true; return true; } return false; }
// zoom nella chiave: lo zoom intero (1..6) e se il disegno è quello fine (da zoom 2); gli altri zoom da provare
// quando manca la tela, dal più vicino
const cacheZk = s => s | (FINE ? 8 : 0);
const CACHE_ALT = (() => {
  const zs = [1, 2, 3, 4, 6], out = {};
  for (const s of zs) out[s] = zs.filter(o => o !== s).sort((p, q) => Math.abs(Math.log(p / s)) - Math.abs(Math.log(q / s)) || q - p).map(o => o | (o >= 2 ? 8 : 0));
  return out;
})();
// Foglio di lavoro: le tele si disegnano qui, si misura il disegno (pixel non trasparenti) e si copia solo quello.
// sh = quale foglio (i veicoli hanno il loro: un'auto si può disegnare mentre si sta facendo la tela di un edificio)
const CACHE_SHEET = { cv: null, g: null };
function cacheScratchCtx(W, H, sh = CACHE_SHEET) {
  if (!sh.cv) {
    sh.cv = document.createElement('canvas'); sh.cv.width = Math.max(512, W); sh.cv.height = Math.max(512, H);
    sh.g = sh.cv.getContext('2d', { willReadFrequently: true });
  }
  if (sh.cv.width < W || sh.cv.height < H) { sh.cv.width = Math.max(sh.cv.width, W); sh.cv.height = Math.max(sh.cv.height, H); }
  const g = sh.g;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  g.save();   // chi disegna può lasciare spessori, trasparenze...: cacheCut rimette tutto com'era (come una tela nuova)
  return g;
}
// riquadro dei pixel non trasparenti del foglio (W x H): [L, T, R, B, pixel letti] o null
function cacheBounds(W, H, sh = CACHE_SHEET) {
  const g = sh.g;
  g.restore(); g.setTransform(1, 0, 0, 1, 0, 0);
  const img = g.getImageData(0, 0, W, H), d = img.data, row = W * 4;
  let T = 0, B = H - 1, L = W, R = -1;
  top: for (; T < H; T++) for (let i = T * row + 3, n = i + row; i < n; i += 4) if (d[i]) break top;
  if (T === H) return null;
  bot: for (; B > T; B--) for (let i = B * row + 3, n = i + row; i < n; i += 4) if (d[i]) break bot;
  for (let y = T; y <= B; y++) {
    const o = y * row + 3;
    for (let x = 0; x < L; x++) if (d[o + x * 4]) { L = x; break; }
    for (let x = W - 1; x > R; x--) if (d[o + x * 4]) { R = x; break; }
  }
  return [L, T, R, B, img];
}
// la parte disegnata del foglio (W x H) in una tela sua: { cv, L, T, w, h } (L, T a passi di s: la copia resta su
// pixel interi del mondo), null se non c'è niente. I pixel si copiano da quelli già letti (putImageData): con
// drawImage dal foglio il browser ne terrebbe una copia intera a ogni tela
function cacheCut(W, H, s, sh = CACHE_SHEET) {
  const bb = cacheBounds(W, H, sh);
  if (!bb) return null;
  const L = Math.floor(bb[0] / s) * s, T = Math.floor(bb[1] / s) * s;
  const w = bb[2] - L + 1, h = bb[3] - T + 1, cv = document.createElement('canvas');
  cv.width = w; cv.height = h; cv.getContext('2d').putImageData(bb[4], -L, -T, L, T, w, h);
  return { cv, L, T, w, h };
}
// Tela fatta direttamente (senza foglio di lavoro né misura): se c'è già la tela dello stesso disegno a un altro
// zoom (ref, con il disegno fine) il riquadro è lo stesso, con un piccolo margine. Avvicinando
// lo zoom le tele sono grandi e misurarle (leggere tutti i pixel del foglio) costava più che disegnarle.
function cacheDirect(ref, s, draw) {
  if (!ref.w) return { cv: null, x0: ref.x0, y0: ref.y0, w: 0, h: 0, px: 1 };
  const X = Math.floor(ref.x0), Y = Math.floor(ref.y0), m = Math.ceil(s / 2);   // m = margine in pixel dello schermo (mezzo pixel del mondo: qualche sfumatura del bordo)
  const W = (Math.ceil(ref.x0 + ref.w / ref.s) - X) * s + 2 * m, H = (Math.ceil(ref.y0 + ref.h / ref.s) - Y) * s + 2 * m;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.setTransform(s, 0, 0, s, m - X * s, m - Y * s);
  draw(g);
  return { cv, x0: X - m / s, y0: Y - m / s, w: W, h: H, px: W * H };
}
function bcacheSig(b) {
  return [b.kind, b.ax, b.ay, b.rot | 0, b.variant | 0, b.look | 0, b.level | 0, b.hlevel | 0, b.animal || '', b.armV ? 1 : 0, b.feed ? b.feed.join(',') : '', b.small ? 1 : 0, b.fillStep | 0, b.closed ? 1 : 0, b.kind === 'trainDepot' ? depotLoco(b) : '', b.kind === 'pitch' ? b.players | 0 : '', b.kind === 'pool' ? b.swimmers | 0 : '', b.kind === 'stadium' ? (b.match > 0 ? 'm' + Math.min(9, Math.ceil((b.fans || 0) / 250)) + (b.score || []).join('') : '') : '', b.kind === 'stadiumPro' ? (b.match > 0 ? 'm' + Math.min(12, Math.ceil((b.fans || 0) / 750)) : '') : '', b.kind === 'prison' ? Math.min(6, (b.inmates || []).length) : '', (LEISURE[b.kind] || LS_WORDS[b.kind]) ? LANG : '', b.kind === 'busStop' ? busBaySig(b) : '', b.kind === 'airport' ? airportSig(b) : '', b.kind === 'sewage' ? (b.flow > 0 ? 1 : 0) : '', b.kind === 'batteryBank' ? batLevel(b) : '', b.kind === 'crematorium' ? (cremBurning(b) ? 1 : 0) : '', typeof RS_KINDS !== 'undefined' && RS_KINDS[b.kind] ? rsLive(b) : '', b.prod || '', typeof NET_KINDS !== 'undefined' && NET_KINDS[b.kind] ? netLive(b) : '', PARKED_KINDS.has(b.kind) ? parkEpoch() : '', b._lot ? lotSig(b) : '', BUILDINGS[b.kind] && BUILDINGS[b.kind].apark ? (b.apRun ? 'r' : '-') : '', SEASON_LOOK].join('|');
}
// riquadro (pixel del mondo) dove può disegnare l'edificio: impronta + margini, in alto l'altezza + 80 (fumo, antenne)
function bcacheBox(b, base) {
  const D = dimsOf(b), def = BUILDINGS[b.kind];
  const cs = [iso(b.ax, b.ay, 0, 0, base), iso(b.ax, b.ay, D.w, 0, base), iso(b.ax, b.ay, 0, D.h, base), iso(b.ax, b.ay, D.w, D.h, base)];
  const up = Math.max(def.height || 30, b.kind === 'condoLux' ? 120 : 0, topHeightPx(b.ax, b.ay, true) - base * STEP) + 80;
  return { x0: Math.floor(Math.min(...cs.map(p => p[0])) - 26), x1: Math.ceil(Math.max(...cs.map(p => p[0])) + 26),
    y0: Math.floor(Math.min(...cs.map(p => p[1])) - up), y1: Math.ceil(Math.max(...cs.map(p => p[1])) + 14) };
}
function bcacheRender(b, x, y, s, base, ref) {
  const lc = LOT_CUR; LOT_CUR = null;   // nella tela mai chi cammina nel lotto né le porte aperte (anim.js)
  try { return bcacheRender0(b, x, y, s, base, ref); } finally { LOT_CUR = lc; }
}
function bcacheRender0(b, x, y, s, base, ref) {
  if (ref) {
    const ws = waterSeen, as = animSeen;
    const sp = typeof LAYER_SPRITE !== 'undefined' ? LAYER_SPRITE : null;
    const e = cacheDirect(ref, s, g => { if (sp) { try { LGATE.start(g, 5, sp); drawBuildingOn0(LGATE, x, y, b); } finally { LGATE.finish(); } } else drawBuildingOn0(g, x, y, b); });
    waterSeen = ws; animSeen = as; e.s = s;
    return e;
  }
  const { x0, y0, x1, y1 } = bcacheBox(b, base);
  const W = Math.ceil((x1 - x0) * s), H = Math.ceil((y1 - y0) * s);
  if (W * H > 6e6) return null;
  const g = cacheScratchCtx(W, H);
  g.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
  const ws = waterSeen, as = animSeen;
  let cut;
  try {
    if (typeof LAYER_SPRITE !== 'undefined' && LAYER_SPRITE) { try { LGATE.start(g, 5, LAYER_SPRITE); drawBuildingOn0(LGATE, x, y, b); } finally { LGATE.finish(); } }   // senza i pezzi che si spostano (layers.js)
    else drawBuildingOn0(g, x, y, b);
  } finally { cut = cacheCut(W, H, s); }
  waterSeen = ws; animSeen = as;
  if (!cut) return { cv: null, x0, y0, px: 1, w: 0, h: 0, s };
  return { cv: cut.cv, x0: x0 + cut.L / s, y0: y0 + cut.T / s, px: cut.w * cut.h, w: cut.w, h: cut.h, s };
}
// l'edificio cambia nel tempo? (si disegna due volte in piccolo con animT diversi e si confrontano i pixel)
// stato che decide se un edificio si muove (18/12: lo stadio vuoto è fermo, con la partita no; il carcere si muove solo con i
// detenuti nel cortile; la piscina d'inverno è chiusa): senza, il primo edificio visto fermo restava fermo per sempre
// (tifosi immobili sugli spalti) e il rilievo veloce degli edifici a strati non vedeva i pezzi che si muovono
function bcacheAnimState(b) {
  switch (b.kind) {
    case 'stadium': return b.match > 0 ? 'm' : '';
    case 'stadiumPro': return b.match > 0 ? 'm' : '';
    case 'prison': return (b.inmates || []).length ? 'i' : '';
    case 'pool': return (b.swimmers | 0) + ',' + (SEASON_LOOK | 0);
    case 'pitch': return (b.players | 0) > 0 ? 'p' : '';
    case 'sewage': return b.flow > 0 ? 'f' : '';
    case 'landfill': return b.closed ? 'c' : '';
    case 'crematorium': return cremBurning(b) ? 'b' : '';   // il camino fuma solo dopo un arrivo (healthedu.js)
    case 'radioTelescope': case 'geoCenter': case 'collider': return rsLive(b);   // fermo o al lavoro (research-bld.js)
    case 'radioMast': case 'telecomTower': case 'serverFarm': return netLive(b);   // spenta o al lavoro (telecom-bld.js)
  }
  if (BUILDINGS[b.kind] && BUILDINGS[b.kind].apark) return b.apRun ? 'r' : '';   // giostre del parco: si muovono solo quando lavorano (amuse.js)
  return '';
}
function bcacheAnimKey(b) { return b.kind + '|' + (b.variant | 0) + '|' + (b.look | 0) + '|' + (b.animal || '') + '|' + (b.level | 0) + '|' + (FINE ? 1 : 0) + '|' + bcacheAnimState(b); }
function bcacheAnimated(b, x, y, base) {
  const k = bcacheAnimKey(b);
  if (BCACHE_ANIM.has(k)) return BCACHE_ANIM.get(k);
  const t = animT, as = animSeen;
  animSeen = false; animT = 1.3; const a = bcacheRender(b, x, y, 1, base);
  let anim = animSeen; animT = 7.9; const c2 = bcacheRender(b, x, y, 1, base); animT = t;
  if (!anim && a && c2) {
    if (a.w !== c2.w || a.h !== c2.h || a.x0 !== c2.x0 || a.y0 !== c2.y0) anim = true;
    else if (a.w) {
      const p = a.cv.getContext('2d').getImageData(0, 0, a.w, a.h).data, q = c2.cv.getContext('2d').getImageData(0, 0, a.w, a.h).data;
      for (let i = 0; i < p.length; i += 4) if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2] || p[i + 3] !== q[i + 3]) { anim = true; break; }
    }
  }
  animSeen = as;
  BCACHE_ANIM.set(k, anim);
  return anim;
}
// tela dell'edificio b allo zoom s (già in memoria o fatta adesso), null se non si può (animato, niente posto)
function bcacheGet(b, x, y, s, base, sig, ref, force) {   // force (layers.js): anche se è animato (la tela è la parte ferma)
  const key = b.id * 16 + cacheZk(s);
  let e = BCACHE.get(key);
  if (e && e.sig !== sig) { bcachePx -= e.px; BCACHE.delete(key); e = null; }
  if (e) return e;
  if (!force && bcacheAnimated(b, x, y, base)) return null;
  const room = cacheRoom(BCACHE, bcachePx, cacheMax(BCACHE_MAX), 0);
  if (room < 0) return null;
  bcachePx = room;
  e = bcacheRender(b, x, y, s, base, ref);
  if (!e) return null;
  const r2 = cacheRoom(BCACHE, bcachePx, cacheMax(BCACHE_MAX), e.px);
  if (r2 < 0) return null;
  bcachePx = r2 + e.px; e.sig = sig; e.k = key;
  BCACHE.set(key, e);
  return e;
}
function drawBuildingCached(c, x, y, b) {
  if (window.BCACHE_OFF || !DETAIL || !b.id || game.buildings.get(b.id) !== b) return false;
  const D = dimsOf(b);
  if (x !== b.ax + D.w - 1 || y !== b.ay + D.h - 1) return false;   // solo il tile dove si disegna davvero
  const T = c.getTransform(), s = T.a;
  if (s < 1 || s > 6.01 || T.b || T.c || s !== Math.round(s)) return false;
  if (b.kind === 'airport' && airportMoving(b)) return false;   // un aereo si muove dentro l'aeroporto: dal vivo
  if (b._lot && lotLive(b)) return false;                       // auto o persone che si muovono nel parcheggio (anim.js)
  // animato (fumo, pale, fontane, bandiere...): non da qui (lo fa drawBuildingLayered in layers.js: tela ferma + solo
  // le zone che si muovono dal vivo)
  if (BCACHE_ANIM.get(bcacheAnimKey(b)) === true) return false;
  const base = game.map[b.ay][b.ax].elev;
  const e = bcacheEntry(b, x, y, s, base, bcacheSig(b) + '|' + base, false);
  if (!e) return false;
  if (e.w) c.drawImage(e.cv, e.x0, e.y0, e.w / e.s, e.h / e.s);   // con lo zoom giusto = pixel per pixel
  return true;
}
// la tela dell'edificio allo zoom s (quella giusta, o intanto quella di un altro zoom), null = non si può adesso
function bcacheEntry(b, x, y, s, base, sig, force) {
  const k0 = b.id * 16, key = k0 + cacheZk(s);
  let e = BCACHE.get(key);
  if (e && e.sig !== sig) { bcachePx -= e.px; BCACHE.delete(key); e = null; }
  if (e) CACHE_STAT.hit++;
  else {
    let alt = null, ref = null;   // la tela di un altro zoom, se il disegno è lo stesso (ref: con il disegno fine come questo)
    for (const zk of CACHE_ALT[s] || []) {
      const a = BCACHE.get(k0 + zk);
      if (!a) continue;
      if (a.sig !== sig) { bcachePx -= a.px; BCACHE.delete(k0 + zk); continue; }
      if (!alt) alt = a;
      if (FINE && (zk & 8)) { ref = a; break; }
    }
    if (!cacheOver(alt)) {
      const t0 = performance.now();
      try { e = bcacheGet(b, x, y, s, base, sig, ref, force); } finally { cacheNewMs += performance.now() - t0; }
      if (e) CACHE_STAT.made++;
    }
    if (!e) {
      if (!alt) { CACHE_STAT.live++; return null; }
      e = alt; CACHE_STAT.alt++;
    }
  }
  e.f = CACHE_FRAME;
  BCACHE.delete(e.k); BCACHE.set(e.k, e);   // in fondo = usata da poco
  return e;
}
// Edificio in fiamme (services.js): disegnato con i colori bruciati, poi le fiamme e il fumo sopra
// lot (anim.js): qualcuno esce o entra dalla porta di questa casa, o un'auto si muove nel parcheggio: l'edificio si
// disegna dal vivo (non dalla memoria), con la porta aperta e i passanti in ordine con i suoi pezzi
let DOOR_COLLECT = null, LOT_CUR = null;
function drawBuildingOn(c, x, y, b) {
  if (b.build && typeof drawConstruction === 'function') { drawConstruction(c, x, y, b); return; }   // cantiere (construction.js)
  if (b._puff != null && typeof drawConstructionPuff === 'function') {   // appena finito: dal vivo con la polvere
    const D = dimsOf(b);
    drawBuildingOn1(c, x, y, b, true);
    if (x === b.ax + D.w - 1 && y === b.ay + D.h - 1) drawConstructionPuff(c, b);
    return;
  }
  const lot = DETAIL && typeof lotBegin === 'function' ? lotBegin(x, y, b) : null;
  if (lot) { LOT_CUR = lot; try { drawBuildingOn1(c, x, y, b, true); lotEnd(c, lot); } finally { LOT_CUR = null; } }
  else drawBuildingOn1(c, x, y, b, false);
  if (NIGHT.on || NIGHT.pre) nightBuilding(c, x, y, b);   // finestre accese di notte (daynight.js)
}
function drawBuildingOn1(c, x, y, b, live) {
  if (!b.fire) {
    if (!live && drawBuildingCached(c, x, y, b)) return;
    if (typeof drawBuildingLayered === 'function' && drawBuildingLayered(c, x, y, b, live)) return;   // tela ferma + solo le zone vive (layers.js)
    drawBuildingOn0(c, x, y, b); return;
  }
  const D = dimsOf(b), last = (D.w === 1 && D.h === 1) || (x === b.ax + D.w - 1 && y === b.ay + D.h - 1);
  if (last && drawBurnedSprite(c, x, y, b)) { drawBurning(c, b); return; }
  if (DETAIL) {   // troppo grande per una tela (aeroporto allo zoom più vicino): disegno normale senza il filtro, che è lentissimo
    if (live || !drawBuildingCached(c, x, y, b)) drawBuildingOn0(c, x, y, b);
  } else {        // da lontano si disegna una volta sola nella piastrella: lì il filtro va bene
    c.save(); c.filter = 'brightness(0.55) sepia(0.45) saturate(0.7)';
    drawBuildingOn0(c, x, y, b);
    c.restore();
  }
  if (last) drawBurning(c, b);
}
// Edificio in fiamme come immagine (13/12, l'utente: con un aeroporto in fiamme il gioco era lentissimo): prima si
// ridisegnava TUTTO l'edificio a ogni fotogramma con c.filter, e il filtro si applica a ogni singolo poligono (un
// aeroporto = 12 secondi a fotogramma senza scheda video). Ora l'edificio si disegna una volta in una tela, il colore
// bruciato si dà una volta sola a tutta la tela e a ogni fotogramma si copia; sopra, dal vivo, solo fiamme e fumo.
const FIRE_SPR = new Map();   // id x 16 + zoom -> { cv, x0, y0, w, h, s, sig }
function drawBurnedSprite(c, x, y, b) {
  if (window.BCACHE_OFF || !b.id || game.buildings.get(b.id) !== b) return false;
  const T = c.getTransform(), s = T.a;
  if (s < 1 || s > 6.01 || T.b || T.c || s !== Math.round(s)) return false;
  const base = game.map[b.ay][b.ax].elev, key = b.id * 16 + cacheZk(s), sig = bcacheSig(b) + '|' + base;
  let e = FIRE_SPR.get(key);
  if (!e || e.sig !== sig) {
    const t0 = performance.now();
    const src = bcacheRender(b, x, y, s, base);   // anche se è animato: fermo com'è adesso
    if (!src) return false;
    e = { cv: null, x0: src.x0, y0: src.y0, w: src.w, h: src.h, s, sig };
    if (src.w) {
      const cv = document.createElement('canvas'); cv.width = src.w; cv.height = src.h;
      const g = cv.getContext('2d');
      if ('filter' in g) { g.filter = 'brightness(0.55) sepia(0.45) saturate(0.7)'; g.drawImage(src.cv, 0, 0); g.filter = 'none'; }
      else {   // Safari non ha c.filter: velo scuro e caldo solo dove c'è l'edificio
        g.drawImage(src.cv, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(46,28,14,0.55)'; g.fillRect(0, 0, src.w, src.h);
      }
      e.cv = cv;
    }
    if (FIRE_SPR.size > 40) FIRE_SPR.delete(FIRE_SPR.keys().next().value);
    FIRE_SPR.set(key, e);
    cacheNewMs += performance.now() - t0;
  }
  if (e.cv) c.drawImage(e.cv, e.x0, e.y0, e.w / e.s, e.h / e.s);
  return true;
}
// BLD_CUR = l'edificio vero che si sta disegnando (null per icone e anteprime): i disegni delle case ci leggono le
// auto parcheggiate nel vialetto (ownCarParts, parking.js)
function drawBuildingOn0(c, x, y, b) {
  const old = BLD_CUR;
  BLD_CUR = game.buildings.get(b.id) === b ? b : null;
  try { drawBuildingOn00(c, x, y, b); } finally { BLD_CUR = old; }
}
function drawBuildingOn00(c, x, y, b) {
  const def = BUILDINGS[b.kind];
  if (b.kind === 'house') {
    const t = game.map[y][x];
    if ((b.hlevel || 1) === 1 && b.look && typeof TOWN_LOOKS !== 'undefined' && TOWN_LOOKS[b.look]) TOWN_LOOKS[b.look](c, x, y, t.elev, b.rot || 0);   // casa del centro
    else drawHouse(c, x, y, t.elev, b.variant, b.rot, b.hlevel || 1);
    return;
  }
  if (b.kind === 'houseTown') { const t = game.map[y][x]; TOWN_LOOKS[1 + ((b.look | 0) % 4)](c, x, y, t.elev, b.rot || 0); return; }   // casa media = casa del centro
  if (b.kind === 'bakery') { drawBakery(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'policeSmall') { drawPoliceSmall(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'fireSmall') { drawFireSmall(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'clinic') { drawClinic(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'shopHouse') { drawShopHouse(c, x, y, game.map[y][x].elev, b.rot || 0, b.look | 0, (b.ax * 7 + b.ay * 13) & 1); return; }   // facciata ocra o rosa secondo il posto
  if (b.kind === 'charcoalKiln') { drawCharcoalKiln(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'waterWell') { drawWaterWell(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'garden') { drawGarden(c, x, y, game.map[y][x].elev, b.rot || 0, parkVariant(b)); return; }
  if (b.kind === 'busStop') { drawBusStop(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'metroStation' && b.small) { drawMetroStation(c, x, y, game.map[y][x].elev, b.rot || 0); return; }   // stazione 1x1 dei salvataggi di prima (metro.js)
  if (b.kind === 'tramStop') { drawTramStop(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'pylon') { drawPylon(c, x, y, game.map[y][x].elev, b.armV !== false, game.map[y][x].type === T.WATER); return; }
  if (b.kind === 'pole') { drawPole(c, x, y, game.map[y][x].elev, b.armV !== false, b.feed); return; }
  if (b.kind === 'substation') { drawSubstation(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'oilWell') { drawOilWell(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  if (b.kind === 'gasStation') { drawGasStation(c, x, y, game.map[y][x].elev, b.rot || 0); return; }
  { const D = dimsOf(b); if (x !== b.ax + D.w - 1 || y !== b.ay + D.h - 1) return; }
  const base = game.map[b.ay][b.ax].elev;
  if (b.kind === 'airport') drawAirport(c, b.ax, b.ay, base, b.rot || 0, b);
  else if (b.kind === 'farm') drawFarm(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'warehouse') drawWarehouse(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'goodsWarehouse') drawWarehouse(c, b.ax, b.ay, base, b.rot || 0, true);
  else if (b.kind === 'exportHub') drawExportHub(c, b.ax, b.ay, base, b.rot || 0);   // orders.js
  else if (b.kind === 'textileMill') drawTextileMill(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'clothingFactory') drawClothingFactory(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'clothingStore') drawClothingStore(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'factory') drawFactory(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'hypermarket') drawHypermarket(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'supermarket') drawSupermarket(c, b.ax, b.ay, base, b.rot || 0, game.buildings.get(b.id) === b ? b : null);
  else if (b.kind === 'dairy') drawDairy(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'slaughterhouse') drawSlaughterhouse(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'forestry') drawForestry(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'sawmill') drawSawmill(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'furnitureFactory') drawFurnitureFactory(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'furnitureStore') drawFurnitureStore(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'sewage') drawSewage(c, b.ax, b.ay, base, b.rot || 0, b.flow || 0);
  else if (b.kind === 'waterPlant') drawWaterPlant(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'busDepot') { if (b.small) drawBusDepot(c, b.ax, b.ay, base, b.rot || 0); else drawBusDepotBig(c, b.ax, b.ay, base, b.rot || 0); }   // small = deposito 2x2 dei salvataggi di prima
  else if (b.kind === 'metroDepot') drawMetroDepot(c, b.ax, b.ay, base, b.rot || 0);   // metro.js
  else if (b.kind === 'ferryTerminal') drawFerryTerminal(c, b.ax, b.ay, base, b.rot || 0);   // ferry.js
  else if (b.kind === 'taxiDepot') drawTaxiDepot(c, b.ax, b.ay, base, b.rot || 0);   // taxi.js
  else if (b.kind === 'roadDepot') drawRoadDepot(c, b.ax, b.ay, base, b.rot || 0);   // roadcare.js
  else if (b.kind === 'townHall') drawTownHall(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'police') drawPolice(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'fireStation') { if (b.small) drawFireStation(c, b.ax, b.ay, base, b.rot || 0); else drawFireStationBig(c, b.ax, b.ay, base, b.rot || 0); }   // small = caserma 2x2 dei salvataggi di prima
  else if (b.kind === 'hospital') { if (b.small) drawHospitalOld(c, b.ax, b.ay, base, b.rot || 0); else drawHospital(c, b.ax, b.ay, base, b.rot || 0); }   // small = ospedale 3x3 dei salvataggi di prima
  else if (b.kind === 'cemetery') drawCemetery(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'landfill') drawLandfill(c, b.ax, b.ay, base, b.rot || 0, Math.min(1, (b.fill || 0) / WASTE.landfillCap), !!b.closed);
  else if (b.kind === 'incinerator') drawIncinerator(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'recycling') drawRecycling(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'trainStation') drawTrainStation(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'trainDepot') drawTrainDepot(c, b.ax, b.ay, base, b.rot || 0, [depotLoco(b)]);
  else if (b.kind === 'apartments') drawCondo(c, b.ax, b.ay, base, b.rot || 0, b.variant || 0);
  else if (b.kind === 'shopCorner') drawShopCorner(c, b.ax, b.ay, base, b.rot || 0, b.look | 0);
  else if (b.kind === 'houseMid') drawMidHouse(c, b.ax, b.ay, base, b.rot || 0, b.look);
  else if (b.kind === 'condoPop' || b.kind === 'condoLux') drawCondo3(c, b.ax, b.ay, base, b.rot || 0, b.kind, b.look);
  else if (b.kind === 'school') drawSchool(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'highSchool') drawHighSchool(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'university') drawUniversity(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'park') drawPark(c, b.ax, b.ay, base, b.rot || 0, parkVariant(b));
  else if (b.kind === 'parking') drawParking(c, b.ax, b.ay, base, b.rot || 0, BLD_CUR);
  else if (b.kind === 'parkingMid') drawParkingMid(c, b.ax, b.ay, base, b.rot || 0, BLD_CUR);
  else if (b.kind === 'parkingTower') drawParkingTower(c, b.ax, b.ay, base, b.rot || 0, BLD_CUR);
  else if (b.kind === 'pitch') drawPitch(c, b.ax, b.ay, base, b.rot || 0, pitchLook(b), b.players | 0);
  else if (b.kind === 'bigPark') drawBigPark(c, b.ax, b.ay, base, b.rot || 0, parkVariant(b));
  else if (b.kind === 'livestock') drawLivestock(c, b.ax, b.ay, base, b.rot || 0, b.animal || 'cowFarm', b.level || 0);
  else if (b.kind === 'coalPlant') drawCoalPlant(c, b.ax, b.ay, base, b.rot || 0, b.small);   // small = centrale 2x2 dei salvataggi di prima
  else if (b.kind === 'solarPlant') drawSolarPlant(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'windPlant') drawWindPlant(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'hydroPlant') drawHydroPlant(c, b.ax, b.ay, base, b.rot || 0);   // energy.js
  else if (b.kind === 'metroStation') drawMetroStation2(c, b.ax, b.ay, base, b.rot || 0);   // 2x1 (metro.js)
  else if (b.kind === 'nuclearPlant') drawNuclearPlant(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'geoPlant') drawGeoPlant(c, b.ax, b.ay, base, b.rot || 0);   // powergrid-bld.js
  else if (b.kind === 'gasPlant') drawGasPlant(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'batteryBank') drawBatteryBank(c, b.ax, b.ay, base, b.rot || 0, batLevel(b));
  else if (b.kind === 'crematorium') drawCrematorium(c, b.ax, b.ay, base, b.rot || 0, cremBurning(b));   // healthedu-bld.js
  else if (b.kind === 'healthLab') drawHealthLab(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'techUni') drawTechUni(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'medUni') drawMedUni(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'radioMast') drawRadioMast(c, b.ax, b.ay, base, b.rot || 0, netLive(b));   // telecom-bld.js
  else if (b.kind === 'telecomTower') drawTelecomTower(c, b.ax, b.ay, base, b.rot || 0, netLive(b));
  else if (b.kind === 'serverFarm') drawServerFarm(c, b.ax, b.ay, base, b.rot || 0, netLive(b));
  else if (b.kind === 'radioTelescope') drawRadioTelescope(c, b.ax, b.ay, base, b.rot || 0, rsLive(b));   // research-bld.js
  else if (b.kind === 'geoCenter') drawGeoCenter(c, b.ax, b.ay, base, b.rot || 0, rsLive(b));
  else if (b.kind === 'collider') drawCollider(c, b.ax, b.ay, base, b.rot || 0, rsLive(b));
  else if (b.kind === 'oilPlatform') drawOilPlatform(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'port') drawPort(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'refinery') drawRefinery(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'fishery') drawFishery(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'cannery') drawCannery(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'winery') drawWinery(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'mine') drawMine(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'hotel') drawHotel(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'museum') drawMuseum(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'cinema') drawCinema(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'theatre') drawTheatre(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'prison') drawPrison(c, b.ax, b.ay, base, b.rot || 0, (b.inmates || []).length);
  else if (b.kind === 'court') drawCourt(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'postOffice') drawPostOffice(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'pharmacy') drawPharmacy(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'bank') drawBank(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'mall') drawMall(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'officeSmall') drawOfficeSmall(c, b.ax, b.ay, base, b.rot || 0, b.prod);   // offices.js (prod: colore e marchio del prodotto, telecom.js)
  else if (b.kind === 'officeMid') drawOfficeMid(c, b.ax, b.ay, base, b.rot || 0, b.prod);
  else if (b.kind === 'officeTower') drawOfficeTower(c, b.ax, b.ay, base, b.rot || 0, b.prod);
  else if (b.kind === 'stadium') drawStadium(c, b.ax, b.ay, base, b.rot || 0, b.match > 0, b.fans, b.score);
  else if (b.kind === 'stadiumPro') drawStadiumPro(c, b.ax, b.ay, base, b.rot || 0, b.match > 0, b.fans, b.score, b);
  else if (b.kind === 'library') drawLibrary(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'pool') drawPool(c, b.ax, b.ay, base, b.rot || 0, b.swimmers || 0, SEASON_LOOK);
  else if (b.kind === 'steelMill') drawSteelMill(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'carFactory') drawCarFactory(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'carDealer') drawCarDealer(c, b.ax, b.ay, base, b.rot || 0);
  else if (b.kind === 'amusePark') drawAmusePark(c, b.ax, b.ay, base, b.rot || 0);   // parco divertimenti (amuse-bld.js)
  else if (BUILDINGS[b.kind].apark) drawApBuilding(c, b, base);
}

// ---------- Tile ----------
// Parete sul lato davanti verso la direzione d (1 = destra/SE, 2 = sinistra/SW):
// va dal bordo del tile fino al bordo del vicino (o al suolo fuori mappa)
// lip = colore del bordo in cima (l'erba che sporge sopra la terra); con il dettaglio si vedono gli strati
function drawWall(c, x, y, h, d, color, lip) {
  const [ka, kb] = d === 1 ? [1, 2] : [3, 2];
  const na = neighborCornerHeight(x, y, d, ka), nb = neighborCornerHeight(x, y, d, kb);
  const ba = Math.min(h[ka], na), bb = Math.min(h[kb], nb);
  if (h[ka] <= ba && h[kb] <= bb) return;
  const [ua, va] = CORNERS[ka], [ub, vb] = CORNERS[kb];
  poly(c, [iso(x, y, ua, va, h[ka]), iso(x, y, ub, vb, h[kb]), iso(x, y, ub, vb, bb), iso(x, y, ua, va, ba)], color);
  if (!DETAIL) return;
  // 08/12 pareti più curate secondo il terreno: terra (sotto l'erba) con lo strato scuro sotto il prato, le
  // radici e i sassi con la luce; roccia a blocchi con le fratture; sabbia a strati chiari ondulati
  const tt = inMap(x, y) ? game.map[y][x].type : T.GRASS;
  const W = (f, z) => iso(x, y, ua + (ub - ua) * f, va + (vb - va) * f, (h[ka] + (h[kb] - h[ka]) * f) - z);   // f lungo la parete, z livelli sotto il bordo
  const depth = Math.min(h[ka] - ba, h[kb] - bb);
  const earth = tt === T.GRASS || tt === T.FOREST;
  if (earth && depth > 0.2) {                                                      // humus scuro sotto il prato
    const z = Math.min(0.28, depth * 0.5);
    c.fillStyle = shadeC(color, -0.22); c.beginPath(); c.moveTo(...W(0, 0)); c.lineTo(...W(1, 0)); c.lineTo(...W(1, z)); c.lineTo(...W(0, z)); c.closePath(); c.fill();
    if (FINE) for (let k = 0; k < 3; k++) {                                       // radici
      const f = 0.15 + hash(x * 5 + d, y, 140 + k) * 0.7, p = W(f, 0.1), q = W(f + 0.04, 0.1 + 0.25 * hash(x, y * 5 + d, 145 + k));
      aline(c, p, q, '#3d2a18', 0.7, 0.5);
    }
  }
  if (tt === T.ROCK && depth > 0.3) {                                              // roccia: fratture e blocchi
    for (let k = 0; k < 3; k++) {
      const f = 0.15 + hash(x * 3 + d, y, 150 + k) * 0.7, z1 = depth * (0.4 + hash(x, y + d, 155 + k) * 0.6);
      aline(c, W(f, 0), W(f + (hash(x, y, 160 + k) - 0.5) * 0.1, z1), '#000000', 0.25, 0.7);
      aline(c, W(f + 0.02, 0.05), W(f + 0.02, z1 * 0.8), '#ffffff', 0.12, 0.6);
    }
  }
  if ((tt === T.SNOW || (SEASON_LOOK === 3 && earth)) && depth > 0.1) {          // neve: roccia sotto (o terra d'inverno), strato bianco sopra
    for (let k = 0; k < 2 && depth > 0.5 && tt === T.SNOW; k++) {
      const f = 0.2 + hash(x * 3 + d, y, 170 + k) * 0.6, z1 = depth * (0.5 + hash(x, y + d, 175 + k) * 0.5);
      aline(c, W(f, 0.3), W(f + (hash(x, y, 180 + k) - 0.5) * 0.1, z1), '#000000', 0.22, 0.7);
    }
    // strato di neve sopra la roccia: bordo morbido a cuscini che sporge un po' (niente ghiaccioli, sembravano ghiaccio)
    const zz = Math.min(0.32, depth * 0.6);
    const edge = []; for (let j = 0; j <= 10; j++) { const f = j / 10; edge.push(W(f, zz * (0.6 + 0.4 * Math.abs(Math.sin(f * Math.PI * 3 + hash(x, y + d, 185) * 6))))); }
    c.fillStyle = d === 1 ? '#dedfde' : '#ebebe6'; c.beginPath(); c.moveTo(...W(0, 0)); c.lineTo(...W(1, 0));
    for (let j = 10; j >= 0; j--) c.lineTo(...edge[j]);
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(120,115,125,0.25)'; c.lineWidth = 0.7; c.beginPath();
    edge.forEach((p, j) => j ? c.lineTo(p[0], p[1] + 0.4) : c.moveTo(p[0], p[1] + 0.4)); c.stroke();
    aline(c, W(0, 0.02), W(1, 0.02), '#ffffff', 0.7, 0.8);
  }
  if (FINE && earth) for (let k = 1; h[ka] - k > ba + 0.1 && h[kb] - k > bb + 0.1; k++)     // strati
    aline(c, iso(x, y, ua, va, h[ka] - k), iso(x, y, ub, vb, h[kb] - k), '#000000', 0.16);
  if (FINE && tt === T.SAND) for (let k = 1; k <= Math.floor(depth * 3); k++) {              // strati di sabbia ondulati
    c.strokeStyle = k % 2 ? shadeC(color, 0.14) : shadeC(color, -0.1); c.lineWidth = 0.6; c.beginPath();
    for (let j = 0; j <= 6; j++) { const f = j / 6, p = W(f, k / 3 + Math.sin(f * 6 + k + x) * 0.04); j ? c.lineTo(...p) : c.moveTo(...p); }
    c.stroke();
  }
  if (FINE && earth && depth >= 0.6) for (let k = 0; k < 3; k++) {                        // qualche sasso nella terra
    if (hash(x, y * 7 + d, 128 + k) < 0.4) continue;
    const f = 0.08 + hash(x * 7 + d, y, 110 + k) * 0.84, z = 0.35 + hash(x, y * 3 + d, 120 + k) * (depth - 0.5);
    const p = W(f, z), r = 0.45 + hash(x, y, 125 + k) * 0.45;
    c.fillStyle = shadeC(color, -0.28); c.beginPath(); c.ellipse(p[0], p[1], r * 1.3, r, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = shadeC(color, 0.22); c.fillRect(p[0] - r * 0.7, p[1] - r * 0.8, r, 0.35);
  }
  if (lip) { aline(c, iso(x, y, ua, va, h[ka]), iso(x, y, ub, vb, h[kb]), lip, 1, 1.4); }   // bordo d'erba
  aline(c, iso(x, y, ua, va, ba), iso(x, y, ub, vb, bb), '#000000', 0.3);         // ombra alla base
}

// Colore della superficie di un percorso: più chiaro/scuro se è una rampa
function slopeShade(x, y, colors) {
  const r = rampDir(x, y);
  return r < 0 ? colors[0] : (r === 0 || r === 3 ? colors[1] : colors[2]);
}

// shade() con la memoria: nei disegni ripetuti (erba, sassi, pareti) non si ricalcola il colore
const shadeMem = new Map();
function shadeC(hex, f) {
  const k = hex + f;
  let v = shadeMem.get(k);
  if (!v) {
    v = shade(hex, f);
    // 20/12 (partita lunga): con valori di f sempre diversi (animazioni) la memoria cresceva senza fine (780.000 colori,
    // decine di MB in pochi minuti): oltre 20.000 si ricomincia da capo
    if (shadeMem.size > 20000) shadeMem.clear();
    shadeMem.set(k, v);
  }
  return v;
}

// Tono leggermente diverso per ogni tile (5 gradini, in memoria)
const varyCache = new Map();
function varyTone(color, r) {
  const k = color + ((r * 5) | 0);
  let v = varyCache.get(k);
  if (!v) { v = shade(color, (((r * 5) | 0) - 2) * 0.005); varyCache.set(k, v); }
  return v;
}

// Colori del terreno un po' più chiari in alto e più scuri in basso: così si capisce la quota
const tintCache = new Map();
function tint(type, elev, i) {
  const k = ((type * 64 + elev) * 3 + i) * 4 + SEASON_LOOK;   // la stagione cambia prato e bosco (weather.js)
  let c = tintCache.get(k);
  if (!c) {
    c = type === T.WATER ? COLORS[type][i] : shade(COLORS[type][i], Math.max(-0.35, Math.min(type === T.SNOW ? 0.12 : 0.3, (elev - 3) * 0.05)));   // la neve in alto non diventa bianco puro
    tintCache.set(k, c);
  }
  return c;
}

// onlyTop = disegna solo la superficie e l'oggetto sopra (usato per l'anteprima)
const mixCache = new Map();
function mixHex(a, b, f) {   // colore tra a e b (f = 0..1), con memoria
  f = Math.round(f * 20) / 20;
  const k = a + b + f;
  let v = mixCache.get(k);
  if (v) return v;
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = sh => Math.round(((pa >> sh) & 255) * (1 - f) + ((pb >> sh) & 255) * f);
  v = '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  if (mixCache.size > 5000) mixCache.clear();
  mixCache.set(k, v);
  return v;
}
// ---------- Strade già disegnate (02/12, come gli edifici) ----------
// Un tile di strada (asfalto, marciapiedi, strisce, muri sotto) si disegna una volta in una tela e poi si copia.
// La firma guarda i 5x5 tile intorno (collegamenti, incroci vicini, quote): se cambia qualcosa si ridisegna.
// Semafori e stop si disegnano sempre dal vivo (cambiano colore). window.TCACHE_OFF = true per come prima.
const TCACHE = new Map(), TCACHE_MAX = CACHE_SMALL ? 8e6 : 28e6;
let tcachePx = 0, TILE_NOPROPS = false;
// (13/12: era una stringa lunga rifatta per ogni tile a ogni fotogramma, 10-15 ms a fotogramma a zoom 2: ora due numeri
// mescolati dagli stessi campi dei 25 tile intorno; se cambia un campo cambia la firma)
const TILE_PATH_NUM = {};
function tileCacheSig(x, y) {
  if (!TILE_PATH_NUM.road) { let n = 1; for (const k in PATHS) TILE_PATH_NUM[k] = n++; }
  const N = game.size, map = game.map;
  let h1 = 0x811c9dc5 | 0, h2 = 0x1234567;
  for (let j = -2; j <= 2; j++) {
    const Y = y + j, row = Y >= 0 && Y < N ? map[Y] : null;
    for (let i = -2; i <= 2; i++) {
      const X = x + i;
      let v = -1, w = 0;
      if (row && X >= 0 && X < N) {
        const t = row[X];
        v = (t.path ? TILE_PATH_NUM[t.path] | 0 : 0) | (((t.dir ?? 7) & 7) << 5) | ((t.elev & 255) << 8) | ((t.type & 31) << 16) | (t.building ? 1 << 21 : 0) | (t.rb ? 1 << 22 : 0) | (t.main ? 1 << 23 : 0) | (t.ramp ? 1 << 24 : 0) | (t.ap ? 1 << 25 : 0) | (t.cds ? 1 << 26 : 0);
        w = (t.bridge ? t.bridge.id + 1 : 0) + (t.ap ? (t.ap + 1) * 65536 : 0);
      }
      h1 = Math.imul(h1 ^ v, 16777619); h1 = Math.imul(h1 ^ w, 16777619);
      h2 = (Math.imul(h2, 0x9E3779B1) + v + Math.imul(w, 40503)) | 0; h2 ^= h2 >>> 15;
    }
  }
  return (h1 >>> 0).toString(36) + '.' + (h2 >>> 0).toString(36) + '|' + SEASON_LOOK;   // stagione (weather.js)
}
// tela del tile (x, y) allo zoom s: disegnata sul foglio di lavoro e tagliata sul disegno; null se non c'è posto
function tileCacheBuild(x, y, t, s, detail, sig, key, ref) {
  if (ref) {
    const room = cacheRoom(TCACHE, tcachePx, cacheMax(TCACHE_MAX), TW * TH * s * s);
    if (room < 0) return null;
    tcachePx = room;
    const ws = waterSeen, as = animSeen;
    let e;
    TILE_NOPROPS = true;
    try { e = cacheDirect(ref, s, g => drawTile(g, x, y, detail)); } finally { TILE_NOPROPS = false; }
    waterSeen = ws; animSeen = as;
    if (!e.cv) return null;
    e.sig = sig; e.s = s; e.k = key;
    tcachePx += e.px;
    TCACHE.set(key, e);
    return e;
  }
  const h = cornerHeights(x, y), top = Math.max(...h);
  // margini: solo gli alberi escono di molto sopra il tile; sotto basta arrivare al vicino più basso (muri)
  const tall = t.tree || t.type === T.FOREST || t.ap || (t.path && PATHS[t.path].wire), mx = tall ? 16 : 6, x0 = Math.floor(iso(x, y, 0, 1, 0)[0] - mx), x1 = Math.ceil(iso(x, y, 1, 0, 0)[0] + mx);
  let low = Math.min(...h);
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) low = Math.min(low, inMap(x + dx, y + dy) ? game.map[y + dy][x + dx].elev : 0);
  const y0 = Math.floor(iso(x, y, 0, 0, top)[1] - (tall ? 46 : 12)), y1 = Math.ceil(iso(x, y, 1, 1, Math.max(0, low - 1))[1] + 8);
  const W = (x1 - x0) * s, H = (y1 - y0) * s;
  if (W * H > 4e6 || W <= 0 || H <= 0) return null;
  const room = cacheRoom(TCACHE, tcachePx, cacheMax(TCACHE_MAX), TW * TH * s * s);   // più o meno quanto resta dopo il taglio
  if (room < 0) return null;
  tcachePx = room;
  const g = cacheScratchCtx(W, H);
  g.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
  const ws = waterSeen, as = animSeen;
  let cut;
  TILE_NOPROPS = true;
  try { drawTile(g, x, y, detail); } finally { TILE_NOPROPS = false; cut = cacheCut(W, H, s); }
  waterSeen = ws; animSeen = as;
  if (!cut) return null;
  const e = { cv: cut.cv, x0: x0 + cut.L / s, y0: y0 + cut.T / s, w: cut.w, h: cut.h, px: cut.w * cut.h, sig, s, k: key };
  tcachePx += e.px;
  TCACHE.set(key, e);
  return e;
}
const TSIG_B = {};
// si può tenere in memoria il disegno di questo tile? La firma del disegno (senza lo zoom), null se no
function tileCacheContent(x, y, t) {
  if (t.type === T.WATER || t.ramp) return null;
  // anche prato, bosco e campi (alberi, ciuffi, muri): nella firma anche il campo (coltura e crescita) e i tagli degli alberi
  let extra = '';
  if (t.field) { const [crop, stage] = fieldLook(t); extra += crop + stage; }
  if (t.building) { const gk = t.building.kind === 'livestock' ? t.building.animal : t.building.kind; extra += TSIG_B[gk] || (TSIG_B[gk] = 'B' + gk); }   // il suolo sotto l'edificio (colore secondo il tipo)
  else if (!t.path && !t.ap && !FINE && !t.tree && t.type !== T.FOREST) return null;   // da lontano un prato è un poligono: copiarlo costa di più (provato di nuovo il 12/12 con le tele tagliate: uguale o peggio)
  if (typeof treeCutState === 'function' && treeCutState(x, y)) return null;   // albero che cade: animato
  if (t.tree || t.type === T.FOREST) extra += 'T' + (typeof treeCutSig === 'function' ? treeCutSig(x, y) : '') + (t.tree ? 1 : 0);
  if (t.path) extra += roadTileSig(x, y, t);   // strada con le crepe, le buche o la neve (roadcare.js)
  // (0.60.0) la firma dei 25 tile intorno si ricorda (TMEMO); il resto (campo, edificio, alberi) si guarda ogni volta
  const M = TMEMO, i = y * game.size + x;
  if (!tmemoOk(i)) return tileCacheSig(x, y) + extra;
  const f = M.sigF[i];
  if (!(f > M.minF && CACHE_FRAME - f < 40 + (i & 31))) { M.sig[i] = tileCacheSig(x, y); M.sigF[i] = CACHE_FRAME; M.ex[i] = null; }
  if (M.ex[i] === extra) return M.full[i];
  M.ex[i] = extra;
  return M.full[i] = extra ? M.sig[i] + extra : M.sig[i];
}
// l'immagine di questo tile allo zoom s è già in memoria? (true anche per i tile che in memoria non ci vanno: non c'è da aspettare)
function tileCacheReady(x, y, s) {
  if (window.TCACHE_OFF) return true;
  const t = game.map[y][x], sig = tileCacheContent(x, y, t);
  if (sig === null) return true;
  const e = TCACHE.get((y * game.size + x) * 16 + cacheZk(s));
  return !!e && e.sig === sig;
}
const TC_SCALE = { f: -1, s: 0 };
// zoom intero della tela del gioco in questo fotogramma (0 = un'altra tela o una trasformazione che non è solo zoom)
function ctxScale(c) {
  if (c !== ctx) return 0;
  if (TC_SCALE.f !== CACHE_FRAME) { const T0 = c.getTransform(); TC_SCALE.s = T0.b || T0.c ? 0 : T0.a; TC_SCALE.f = CACHE_FRAME; }
  return TC_SCALE.s;
}
function drawTileCached(c, x, y, detail) {
  const t = game.map[y][x];
  if (window.TCACHE_OFF || !detail) return false;
  const sig = tileCacheContent(x, y, t);
  if (sig === null) return false;
  // lo zoom del canvas: per la tela del gioco si chiede una volta a fotogramma (getTransform crea un oggetto ogni volta)
  let s;
  if (c === ctx && TC_SCALE.f === CACHE_FRAME) s = TC_SCALE.s;
  else { const T0 = c.getTransform(); s = T0.b || T0.c ? 0 : T0.a; if (c === ctx) { TC_SCALE.f = CACHE_FRAME; TC_SCALE.s = s; } }
  if (s < 1 || s > 6.01 || s !== Math.round(s)) return false;
  const k0 = (y * game.size + x) * 16, key = k0 + cacheZk(s);
  let e = TCACHE.get(key);
  if (e && e.sig !== sig) { tcachePx -= e.px; TCACHE.delete(key); e = null; }
  if (e) CACHE_STAT.hit++;
  else {
    let alt = null, ref = null;   // la tela di un altro zoom, se il disegno è lo stesso (ref: con il disegno fine come questo)
    for (const zk of CACHE_ALT[s] || []) {
      const a = TCACHE.get(k0 + zk);
      if (!a) continue;
      if (a.sig !== sig) { tcachePx -= a.px; TCACHE.delete(k0 + zk); continue; }
      if (!alt) alt = a;
      if (FINE && (zk & 8)) { ref = a; break; }
    }
    // (0.58.0) natura: fare l'immagine di un albero costa come disegnarlo 8 volte, quindi mai tutte insieme (natLazy)
    const lazy = c === ctx && NAT.pend ? natLazy(x, y, t) : 0;
    if (lazy === 2 && !alt) { CACHE_STAT.live++; return false; }
    if (lazy !== 2 && !cacheOver(alt)) {
      const t0 = performance.now();
      e = tileCacheBuild(x, y, t, s, detail, sig, key, ref);
      cacheNewMs += performance.now() - t0;
      if (e) CACHE_STAT.made++;
    }
    if (!e) {
      if (!alt) { CACHE_STAT.live++; return false; }
      e = alt; CACHE_STAT.alt++;
    }
  }
  e.f = CACHE_FRAME;
  if (!(CACHE_FRAME - e.r < 30)) { e.r = CACHE_FRAME; TCACHE.delete(e.k); TCACHE.set(e.k, e); }   // in fondo = usata da poco (basta ogni tanto: le tele in uso non si buttano comunque)
  c.drawImage(e.cv, e.x0, e.y0, e.w / e.s, e.h / e.s);
  if (t.building) drawBuildingOn(BLD_LAYER && c === ctx ? BLD_LAYER : c, x, y, t.building);   // nella tela c'è solo il suolo sotto
  else if (t.path && netOf(t.path) === 'road' && tilePropsHere(x, y, t)) { const h = cornerHeights(x, y); drawJunctionProps(c, x, y, (u, v) => iso(x, y, u, v, heightIn(h, u, v))); }   // (0.60.0) solo dove c'è un lampione o un incrocio
  return true;
}
function drawTile(c, x, y, detail, onlyTop) {
  const t = game.map[y][x];
  const h = cornerHeights(x, y);
  const col = [tint(t.type, t.elev, 0), tint(t.type, t.elev, 1), tint(t.type, t.elev, 2)];
  const P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));

  if (!onlyTop) {
    const lip = (t.type === T.GRASS || t.type === T.FOREST || t.type === T.SNOW) && !t.path ? col[0] : null;
    drawWall(c, x, y, h, 2, wallColor(t, 1, col), lip); // sinistra, verso (x, y+1)
    drawWall(c, x, y, h, 1, wallColor(t, 2, col), lip); // destra, verso (x+1, y)
  }

  let top = col[0];
  if (t.path === 'road' || t.path === 'oneway' || t.path === 'avenue') top = slopeShade(x, y, [ROAD_COLOR, RAMP_LIGHT, RAMP_DARK]);
  else if (t.path === 'highway' || t.path === 'motorway') top = slopeShade(x, y, HW_COLORS);
  else if (t.path === 'dirt') top = slopeShade(x, y, DIRT_COLORS);
  else if (t.field) top = SOIL;
  else if (t.ap) top = AP_PAVE;   // vialetto del parco divertimenti (amuse-bld.js)
  else if (t.building && GROUND[t.building.kind === 'livestock' ? t.building.animal : t.building.kind]) top = GROUND[t.building.kind === 'livestock' ? t.building.animal : t.building.kind];
  else if (detail && t.type !== T.WATER) top = varyTone(top, hash(x, y, 7));   // un po' di variazione: il prato non sembra una scacchiera
  if (t.type === T.WATER) top = waterTone(x, y, top);   // più chiara vicino alla riva, più scura al largo
  if (t.type !== T.WATER || t.path || t.field || t.building) {}
  else if (detail && !GRD.baking) {              // l'acqua cambia tono piano piano, a onde (nei blocchi è ferma: groundWaterAnim)
    waterSeen = true;
    const w = Math.sin(animT * 0.8 + x * 0.55 + y * 0.85) + Math.sin(animT * 0.5 - x * 0.3 + y * 0.2) * 0.5;
    top = shadeC(top, Math.round(w * 2) * 0.012);
  }
  // acqua sporca vicino agli scarichi: il colore del tile stesso diventa marrone (prima era un velo
  // sopra ogni tile e tra un tile e l'altro si vedevano le righe)
  if (t.type === T.WATER && game.water && game.water.stain) {
    const a = game.water.stain.get(y * game.size + x);
    if (a) top = mixHex(top, '#7a582c', a);
  }
  poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], top);
  if (detail && t.type === T.WATER && !t.path) {   // passaggio morbido verso l'acqua accanto più chiara o più scura (prima si vedevano i quadrati)
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (!inMap(nx, ny) || game.map[ny][nx].type !== T.WATER) continue;
      if (waterDepth(nx, ny) === waterDepth(x, y)) continue;
      const other = waterTone(nx, ny, col[0]), [A, B] = EDGE_UV[d], inw = INWARD[d];
      for (const [w0, w1, f] of [[0, 0.12, 0.45], [0.12, 0.26, 0.25], [0.26, 0.4, 0.1]]) {
        const pts = [P(...uvAt(A, inw, w0)), P(...uvAt(B, inw, w0)), P(...uvAt(B, inw, w1)), P(...uvAt(A, inw, w1))];
        c.fillStyle = mixHex(top, other, f); c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.closePath(); c.fill();
      }
    }
  }
  if (detail && t.type === T.WATER && !GRD.baking) {
    waterDetail(c, x, y, P);
    drawStain(c, x, y, P);
    const foam = 0.45 + 0.35 * Math.sin(animT * 1.6 + (x + y) * 0.7);   // schiuma lungo la riva
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (!inMap(nx, ny) || game.map[ny][nx].type === T.WATER) continue;
      const [A, B] = EDGE_UV[d], inw = [-DIRS[d].dx * 0.08, -DIRS[d].dy * 0.08];
      aline(c, P(A[0] + inw[0], A[1] + inw[1]), P(B[0] + inw[0], B[1] + inw[1]), '#e4f3fb', foam, 0.8);
      const k2 = 0.16 + 0.04 * Math.sin(animT * 1.6 + (x + y) * 0.7 + 1.5);
      const in2 = [-DIRS[d].dx * k2, -DIRS[d].dy * k2];
      aline(c, P(A[0] + in2[0] + 0.2 * (B[0] - A[0]), A[1] + in2[1] + 0.2 * (B[1] - A[1])),
        P(A[0] + in2[0] + 0.8 * (B[0] - A[0]), A[1] + in2[1] + 0.8 * (B[1] - A[1])), '#bfe0f4', foam * 0.6, 0.6);
    }
  }

  // bordo scuro sui lati dietro dove il terreno scende: si vede subito che dietro c'è un salto
  if (!onlyTop && t.type !== T.WATER) {
    c.strokeStyle = 'rgba(20, 24, 30, 0.45)'; c.lineWidth = 1;
    for (const [d, ka, kb] of [[0, 0, 1], [3, 3, 0]]) {
      if (t.path && (roadLinked(x, y, d) || bridgeFromHead(x, y, d) || rampArm(x, y, d))) continue;   // la strada continua (anche sul ponte): niente riga nera
      if (neighborCornerHeight(x, y, d, ka) < h[ka] || neighborCornerHeight(x, y, d, kb) < h[kb]) {
        const a = P(...CORNERS[ka]), b = P(...CORNERS[kb]);
        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
      }
    }
  }

  if (t.path) {
    // collegato anche verso un ponte che parte da qui
    const links = [0, 1, 2, 3].map(d => roadLinked(x, y, d) || !!bridgeFromHead(x, y, d) || rampArm(x, y, d));   // anche verso una rampa fatta a mano (ramps.js)
    if (t.rb) drawRoundabout(c, x, y, P);
    else if (t.path === 'road') { drawRoad(c, P, links, x, y, detail); if (t.cds && cdsLinks(x, y) === 1) drawCulDeSac(c, P, links, x, y, detail); }   // piazzola di fine strada (footpath.js)
    else if (t.path === 'oneway') drawOneway(c, P, links, t.dir, x, y, detail);
    else if (t.path === 'highway') drawHighway(c, P, links, x, y, detail);
    else if (t.path === 'avenue' || t.path === 'motorway') drawPairRoad(c, P, links, t, x, y, detail);
    else if (t.path === 'dirt') drawDirt(c, P, links, x, y, detail);
    else if (t.path === 'tram') drawTramTile(c, P, links, x, y, detail);
    else if (t.path === 'footpath') {   // via pedonale (footpath.js): il prato resta, sopra la striscia di lastre fino ai tile dove si passa a piedi
      if (detail && FINE && !onlyTop) terrainDetail(c, x, y, SEASON_LOOK === 3 && (t.type === T.GRASS || t.type === T.FOREST) ? WINTER_T : t, P, col);
      drawFootTile(c, P, [0, 1, 2, 3].map(d => links[d] || pedLinked(x, y, d)), x, y, detail);
    }
    else { drawRail(c, P, links); if (t.path === 'railEl') drawWires(c, P, links, x, y, detail); }
    if (detail && netOf(t.path) === 'road' && !t.rb) roadTileFx(c, P, x, y, t);   // crepe, buche e neve sulla strada (roadcare.js)
    if (detail && netOf(t.path) === 'road' && !TILE_NOPROPS) drawJunctionProps(c, x, y, P);   // semafori e stop (traffic.js)
    if (t.ramp) drawRampTile(c, x, y, detail);   // rampa dello svincolo che esce o entra (interchange.js)
    return;
  }
  if (t.ramp) { drawRampTile(c, x, y, detail); return; }   // rampe dello svincolo sul prato (interchange.js)
  if (t.ap) { drawApTile(c, P, x, y, detail); return; }   // vialetto del parco divertimenti (amuse-bld.js)
  if (t.field) { const [crop, stage] = fieldLook(t); drawField(c, P, crop, stage); return; }

  const sx = (x - y) * TW / 2;
  const sy = (x + y) * TH / 2 - t.elev * STEP;
  if (detail && FINE && !onlyTop && !t.building) terrainDetail(c, x, y, SEASON_LOOK === 3 && (t.type === T.GRASS || t.type === T.FOREST) ? WINTER_T : t, P, col);   // d'inverno sul prato la neve (weather.js)

  if (t.building) { if (!TILE_NOPROPS) drawBuildingOn(BLD_LAYER && c === ctx ? BLD_LAYER : c, x, y, t.building); return; }   // (TILE_NOPROPS: tela del tile, solo il suolo)
  if (t.type === T.FOREST && !onlyTop) drawForestTile(c, sx, sy, x, y);   // con i tagli dell'azienda forestale (forest.js)
}

// ---------- Ponti ----------
// Impalcato del tile i del ponte b (sopra il tile x, y): pilastri ai lati, fianco visibile,
// strada con cordoli e ringhiere. alpha < 1 per l'anteprima.
const DECK_T = 0.4;   // spessore dell'impalcato (livelli)
function drawBridgeSpan(c, x, y, b, i, noFront) {
  const h = deckCorners(b, i);
  const P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));
  const Pd = (u, v, dz) => iso(x, y, u, v, heightIn(h, u, v) - dz);
  const alongU = DIRS[b.d].dx !== 0;
  const ground = Math.max(...cornerHeights(x, y));
  const low = Math.min(...h) - DECK_T;
  // pilastri ai due lati, ma mai sopra strade, binari o case: lì il ponte passa sopra senza appoggiarsi
  const under = game.map[y] && game.map[y][x];
  const free = !(under && (under.path || under.building));
  if (low > ground + 0.15 && free) {
    for (const o of [0.1, 0.9]) {
      const [u0, v0, u1, v1] = alongU ? [0.43, o - 0.06, 0.57, o + 0.06] : [o - 0.06, 0.43, o + 0.06, 0.57];
      box(c, x, y, ground, u0, v0, u1, v1, (heightIn(h, 0.5, 0.5) - DECK_T - ground) * STEP, { l: DECK.pillarL, r: DECK.pillarR });
    }
  }
  // fianco davanti (quello che si vede) e fine dell'impalcato verso le teste
  if (alongU) poly(c, [P(0, 1), P(1, 1), Pd(1, 1, DECK_T), Pd(0, 1, DECK_T)], DECK.l);
  else poly(c, [P(1, 0), P(1, 1), Pd(1, 1, DECK_T), Pd(1, 0, DECK_T)], DECK.r);
  const bp = bridgePath(b), hw = bp === 'highway' || bp === 'motorway';
  if (PATHS[bp] && PATHS[bp].net !== 'road') { drawRailDeck(c, x, y, b, P, alongU, bp, noFront); return; }   // ponte dei binari o del tram (trains.js)
  const pair = PATHS[bp] && PATHS[bp].pair;
  poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], hw ? HW_COLORS[0] : DECK.top);
  const links = [0, 1, 2, 3].map(d => d === b.d || d === (b.d + 2) % 4);
  let pairL = -1;
  if (pair) {   // viale / autostrada a carreggiate: come a terra, con lo spartitraffico verso l'altra carreggiata
    const head = game.map[b.y0] && game.map[b.y0][b.x0];
    const dir = head && head.path === bp && head.dir != null ? head.dir : b.d;
    pairL = (dir + 3) % 4;
    drawPairRoad(c, P, links, { path: bp, dir }, x, y, DETAIL, true);
  } else if (hw) drawHighway(c, P, links, x, y, DETAIL); else drawRoad(c, P, links, x, y, true);
  // ringhiere sui due lati lunghi (con viale/autostrada a carreggiate non sul lato dello spartitraffico; l'autostrada ha già il guardrail)
  const sides = (alongU ? [[[0, 0], [1, 0], 0], [[0, 1], [1, 1], 2]] : [[[0, 0], [0, 1], 3], [[1, 0], [1, 1], 1]])
    .filter(([, , e]) => !pair || (e !== pairL && bp !== 'motorway'));
  for (const [A, B] of sides) {
    const a = P(...A), bb = P(...B), up = p => [p[0], p[1] - 3];
    for (const f of [0, 0.34, 0.67, 1]) {
      const q = [a[0] + (bb[0] - a[0]) * f, a[1] + (bb[1] - a[1]) * f];
      line(c, q, up(q), GUARD_POST);
    }
    line(c, up(a), up(bb), DECK.rail);
  }
}

// Bocca del tunnel: arco di pietra sul fianco della collina verso la testa (solo sui lati che si vedono)
function drawPortal(c, x, y, face, floor) {
  if (face !== 1 && face !== 2) return;
  const [k1, k2] = EDGES[face];
  const [u1, v1] = CORNERS[k1], [u2, v2] = CORNERS[k2];
  const at = (f, z) => iso(x, y, u1 + (u2 - u1) * f, v1 + (v2 - v1) * f, floor + z);
  const arch = (f0, f1, z0, zs, zt) => {
    const pts = [at(f0, z0)];
    for (let k = 0; k <= 8; k++) { const f = f0 + (f1 - f0) * k / 8; pts.push(at(f, zs + (zt - zs) * Math.sin(Math.PI * k / 8))); }
    pts.push(at(f1, z0));
    return pts;
  };
  const s = Math.max(0.5, Math.min(1, (game.map[y][x].elev - floor) / 1.25));   // collina bassa: arco più basso
  poly(c, arch(0.1, 0.9, 0, 0.75 * s, 1.25 * s), face === 2 ? '#b9b4aa' : '#9a958b');   // cornice di pietra
  poly(c, arch(0.2, 0.8, 0, 0.6 * s, 1.0 * s), '#16161c');                               // galleria buia
  line(c, at(0.2, 0.02), at(0.8, 0.02), '#2c2c34');
}

// Anteprima del tunnel: entrata e uscita evidenziate, percorso tratteggiato sopra la collina
function drawTunnelPlanTile(c, x, y, plan, i) {
  const P = surface(x, y), a = 0.1, b = 0.9;
  const shape = () => { c.beginPath(); c.moveTo(...P(a, a)); c.lineTo(...P(b, a)); c.lineTo(...P(b, b)); c.lineTo(...P(a, b)); c.closePath(); };
  const head = i === 0 || i === plan.n;
  if (head) {
    shape();
    c.fillStyle = plan.ok ? (i === 0 ? 'rgba(93,255,122,0.35)' : 'rgba(93,200,255,0.45)') : 'rgba(255,93,93,0.35)'; c.fill();
    c.strokeStyle = plan.ok ? (i === 0 ? '#5dff7a' : '#5dc8ff') : '#ff5d5d'; c.lineWidth = 1.5; c.stroke();
    if (plan.ok && plan.n > 0) drawPortal(c, ...(i === 0 ? bridgeTile(plan, 1) : bridgeTile(plan, plan.n - 1)), i === 0 ? (plan.d + 2) % 4 : plan.d, plan.e[i === 0 ? 0 : plan.n - 1]);
    return;
  }
  c.setLineDash([3, 2]);
  shape(); c.strokeStyle = plan.ok ? '#ffd966' : '#ff5d5d'; c.lineWidth = 1; c.stroke();
  c.setLineDash([]);
}

// Anteprima del ponte che si sta trascinando: impalcato trasparente se va bene,
// contorno rosso sui tile se non si può fare
function drawBridgePlanTile(c, x, y, plan, i) {
  if (plan.kind === 'tunnel') { drawTunnelPlanTile(c, x, y, plan, i); return; }
  if (plan.ok && i > 0 && i < plan.n) {
    c.globalAlpha = 0.5;   // fantasma: si capisce che non c'è ancora
    drawBridgeSpan(c, x, y, plan, i);
    c.globalAlpha = 1;
    return;
  }
  const P = surface(x, y), a = 0.1, b = 0.9;
  c.strokeStyle = plan.ok ? '#5dff7a' : '#ff5d5d'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(...P(a, a)); c.lineTo(...P(b, a)); c.lineTo(...P(b, b)); c.lineTo(...P(a, b)); c.closePath(); c.stroke();
}

// ---------- Anteprima (fantasma) di quello che si sta per costruire ----------
function isBuildTool(tool) { return !!(PATHS[tool] || BUILDINGS[tool] || tool === 'field'); }

function previewTile() {
  const h = game.hover;
  if (!h || !isBuildTool(game.tool) || PATHS[game.tool]) return null;   // strade: anteprima della linea (roadline.js)
  return canUseTool(game.tool, h.x, h.y) ? h : null;
}

// Tile da ridisegnare in anteprima: per i percorsi anche quelli vicini (possono diventare
// rampe, rotonde o collegarsi), per gli edifici tutta l'impronta
function previewTiles(p) {
  if (BUILDINGS[game.tool]) {
    const fp = footprint(game.tool, p.x, p.y);
    // stazione: anche i 4 tile del binario che verrà messo da solo (09/12, l'utente: nell'anteprima non si vedevano)
    if (game.tool === 'trainStation' && typeof stationTrackTiles === 'function')
      for (const [x, y] of stationTrackTiles({ ax: p.x, ay: p.y, rot: game.rotation })) fp.push({ x, y });
    return fp;
  }
  const list = [p];
  if (PATHS[game.tool])
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
      if ((dx || dy) && pathAt(p.x + dx, p.y + dy)) list.push({ x: p.x + dx, y: p.y + dy });
  return list;
}

// Esegue draw() come se l'oggetto fosse già costruito, poi rimette tutto com'era
function withPreview(p, draw) {
  const tool = game.tool;
  const t = game.map[p.y][p.x];
  const saved = footprint(BUILDINGS[tool] ? tool : 'house', p.x, p.y).map(q => [q, game.map[q.y][q.x].building]);
  const savedField = t.field, savedPipe = t.pipe, savedAp = t.ap;
  const old = { path: t.path, main: t.main, dir: t.dir }, railPrev = [];
  if (PATHS[tool]) {
    if (old.path) t.path = tool; else setPath(p.x, p.y, tool);
    if (PATHS[tool].oneway) t.dir = game.pathDir;
    updateRoundabouts();
  }
  else if (tool === 'field') t.field = true;
  else if (tool === 'apPath' && !checkTool('apPath', p.x, p.y)) t.ap = game.parkEdit;   // vialetto del parco (amuse.js)
  else if (tool === 'pipe' && !checkTool('pipe', p.x, p.y)) t.pipe = true;
  else if (BUILDINGS[tool]) {
    const hl = houseToolLevel(tool);
    const b = { kind: hl ? 'house' : tool, hlevel: hl || undefined, look: nextLook(tool), variant: buildVariant(hl ? 'house' : tool, p.x, p.y), ax: p.x, ay: p.y, rot: tool === 'metroStation' && typeof metroStationRot === 'function' ? metroStationRot(p.x, p.y, game.rotation) : game.rotation, animal: tool === 'livestock' ? defaultAnimal(p.x, p.y) : undefined };
    for (const [q] of saved) game.map[q.y][q.x].building = b;
    // la stazione mostra anche il binario che verrà messo da solo
    if (tool === 'trainStation' && typeof stationTrackTiles === 'function') for (const [x, y] of stationTrackTiles(b)) {
      const q = game.map[y][x]; if (q.path || q.building || checkTool('rail', x, y)) continue;
      q.path = 'rail'; game.pathKeys.add(y * game.size + x); railPrev.push([x, y]);   // senza setPath: niente ricalcolo delle reti a ogni fotogramma
    }
  }
  TMEMO.off++;   // la mappa è cambiata per finta: niente cose ricordate per tile
  try { draw(); } finally {
    TMEMO.off--;
    for (const [x, y] of railPrev) { const q = game.map[y][x]; q.path = null; delete q.dir; game.pathKeys.delete(y * game.size + x); }
    if (PATHS[tool]) {
      if (old.path) Object.assign(t, old); else setPath(p.x, p.y, null);
      if (old.dir === undefined) delete t.dir;
      updateRoundabouts();
    }
    t.field = savedField; t.pipe = savedPipe; t.ap = savedAp;
    for (const [q, b] of saved) game.map[q.y][q.x].building = b;
  }
}

// Dimensioni dell'impronta dello strumento (1x1 per tutto tranne gli edifici grandi)
function toolSize(tool) { return BUILDINGS[tool] ? dimsOf(tool, game.rotation || 0) : { w: 1, h: 1 }; }

// Tile su cui disegnare il contorno: il più avanti dell'impronta (dentro la mappa)
function hoverAnchorTile() {
  const h = game.hover, s = toolSize(game.tool);
  return { x: Math.min(h.x + s.w - 1, game.size - 1), y: Math.min(h.y + s.h - 1, game.size - 1) };
}

// Ponte sotto il mouse (0.37.2, l'utente: "sull'acqua non so se sono esattamente sopra il ponte"): con il mouse
// sull'impalcato (Mano, Demolisci, una strada sulla punta) si illumina tutto il ponte alla sua quota, non più il
// quadratino sull'acqua; con la ruspa in arancione quello che si toglie (il ponte e quelli che partono dalla punta)
let HOVER_BRIDGE = null;
function hoverBridgeOf(h) {
  if (!h || h.deck !== true || !inMap(h.x, h.y)) return null;
  const b = bridgeOver(game.map[h.y][h.x]);
  if (!b) return null;
  if (game.tool === 'demolish') return { list: [b, ...bridgeKids(b)], col: '#ffb347', h };
  if (game.tool === 'hand') { const r = bridgeRoot(b); return { list: [r, ...bridgeKids(r)], col: '#ffffff', h }; }
  if (PATHS[game.tool] && openBridgeAt(h.x, h.y, game.tool === 'dirt' ? 'road' : game.tool)) return { list: [b], col: '#5dff7a', h };
  return null;
}
function drawBridgeHover(c) {
  const H = HOVER_BRIDGE;
  if (!H) return;
  c.save(); c.lineJoin = 'round';
  for (const b of H.list) for (let i = 1; i < b.n; i++) {
    const [x, y] = bridgeTile(b, i), hc = deckCorners(b, i), P = (u, v) => iso(x, y, u, v, heightIn(hc, u, v) + 0.03);
    const q = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], cur = x === H.h.x && y === H.h.y;
    c.globalAlpha = cur ? 0.38 : 0.2; c.fillStyle = H.col;
    c.beginPath(); q.forEach((p, k) => k ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill();
    // bordo: i due lati lunghi, e in fondo dove il ponte finisce
    const alongU = DIRS[b.d].dx !== 0, sides = alongU ? [[0, 1], [3, 2]] : [[0, 3], [1, 2]];
    if (i === 1 && !b.from) sides.push(b.d === 1 ? [0, 3] : b.d === 3 ? [1, 2] : b.d === 2 ? [0, 1] : [3, 2]);
    if (i === b.n - 1 && b.open && !bridgeKid(b)) sides.push(b.d === 1 ? [1, 2] : b.d === 3 ? [0, 3] : b.d === 2 ? [3, 2] : [0, 1]);
    c.globalAlpha = 0.95; c.strokeStyle = H.col; c.lineWidth = 2;
    c.beginPath(); for (const [a, e] of sides) { c.moveTo(...q[a]); c.lineTo(...q[e]); } c.stroke();
  }
  c.restore();
}
function drawHover(c) {
  const h = game.hover;
  if (!h) return;
  if (HOVER_BRIDGE) return;   // il mouse è sul ponte: si illumina il ponte (drawBridgeHover), non il quadrato sull'acqua
  let color = '#ffffff';
  if (game.tool === 'demolish') color = canUseTool('demolish', h.x, h.y) ? '#ffb347' : '#888888';
  else if (game.tool !== 'hand') color = canUseTool(game.tool, h.x, h.y) ? '#5dff7a' : '#ff5d5d';
  const s = toolSize(game.tool);

  const draw = () => {
    // 1x1: segue la superficie (rampe); edifici grandi: rettangolo piano alla quota del tile
    let pts;
    if (s.w === 1 && s.h === 1) {
      const P = surface(h.x, h.y), a = 0.1, b = 0.9;
      pts = [P(a, a), P(b, a), P(b, b), P(a, b)];
    } else {
      const e = game.map[h.y][h.x].elev, a = 0.1;
      pts = [iso(h.x, h.y, a, a, e), iso(h.x, h.y, s.w - a, a, e), iso(h.x, h.y, s.w - a, s.h - a, e), iso(h.x, h.y, a, s.h - a, e)];
    }
    c.strokeStyle = color; c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
    c.closePath(); c.stroke();
  };
  // con l'anteprima il contorno segue la forma finale (es. la rampa)
  if (previewTile()) withPreview(h, draw); else draw();
  if (BUILDINGS[game.tool] && s.w > 1) drawEntrance(c, { kind: game.tool, ax: h.x, ay: h.y, rot: game.rotation });
}

// Segno dell'entrata (lato da collegare alla strada): verde se la strada c'è già, giallo se manca
function drawEntrance(c, b) { for (const ent of entrancesOf(b)) drawEntranceMark(c, b, ent); }
function drawEntranceMark(c, b, ent) {
  if (!inMap(ent.x, ent.y)) return;
  const e = game.map[b.ay][b.ax].elev;
  const [k1, k2] = EDGES[ent.d];
  const A = iso(ent.x, ent.y, ...CORNERS[k1], e), B = iso(ent.x, ent.y, ...CORNERS[k2], e);
  const M = iso(ent.x, ent.y, 0.5 + DIRS[ent.d].dx * 0.5, 0.5 + DIRS[ent.d].dy * 0.5, e);
  const O = iso(ent.x, ent.y, 0.5 + DIRS[ent.d].dx * 1.0, 0.5 + DIRS[ent.d].dy * 1.0, e);
  const ok = roadAt(ent.rx, ent.ry);
  c.strokeStyle = ok ? '#5dff7a' : '#ffd966'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke();
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(M[0], M[1]); c.lineTo(O[0], O[1]); c.stroke();
}

// Segna quali tile sono già stati disegnati in questo fotogramma (senza azzerare ogni volta)
let drawStampData = null;
function drawStamp(N) {
  if (!drawStampData || drawStampData.arr.length !== N * N) drawStampData = { arr: new Uint32Array(N * N), id: 0 };
  drawStampData.id++;
  if (drawStampData.id > 4e9) { drawStampData.arr.fill(0); drawStampData.id = 1; }
  return drawStampData;
}

let drawStampData2 = null;
function drawStamp2(N) {
  if (!drawStampData2 || drawStampData2.arr.length !== N * N) drawStampData2 = { arr: new Uint32Array(N * N), id: 0 };
  drawStampData2.id++;
  return drawStampData2;
}

// Ordine del pittore (vedi drawFrame): fila per fila, ogni tile aspetta quello a sinistra e quello sopra,
// gli edifici grandi il loro tile più avanti, e chi sta davanti a un veicolo il tile del veicolo.
// Usato per lo schermo e per le immagini della vista da lontano (farcache).
function paintTiles(N, y0, y1, rowA, rowB, visible, foot, drawNode) {
  const stamp = drawStamp(N);
  const onStack = drawStamp2(N);
  const isDone = k => stamp.arr[k] === stamp.id;
  // tile da aspettare al posto di (px, py), visto da (x, y)
  const before = (px, py, x, y) => {
    if (px < 0 || py < 0 || !visible(px, py)) return -1;
    const b = game.map[py][px].building;
    if (b) {   // anche le case grandi (media 2x2, condomini 3x3): prima erano escluse e si disegnavano sopra la collina davanti
      const d = dimsOf(b);
      if (d.w > 1 || d.h > 1) {
        if (game.map[y][x].building !== b) {
          const fx = b.ax + d.w - 1, fy = b.ay + d.h - 1;
          return inMap(fx, fy) && visible(fx, fy) ? fy * N + fx : -1;
        }
        // dentro lo stesso edificio grande l'ordine resta quello dei suoi tile, anche se un passante o un
        // veicolo ci mette piede: prima il tile entrava in attesa del passante, veniva disegnato DOPO
        // l'edificio e il suo pavimento grigio copriva il supermercato per un attimo (segnalazione dell'utente)
        return py * N + px;
      }
    }
    const pk = py * N + px, va = foot.get(pk);
    // un veicolo che sporge in questo tile: chi gli sta davanti aspetta il tile dove si disegna il veicolo
    if (va !== undefined && va !== y * N + x && foot.get(y * N + x) !== va) {
      const ax = va % N, ay = (va - ax) / N;
      if (visible(ax, ay)) return va;
    }
    return pk;
  };
  const stack = [];
  const run = k0 => {
    if (isDone(k0)) return;
    stack.push(k0);
    while (stack.length) {
      const k = stack[stack.length - 1];
      if (isDone(k)) { stack.pop(); continue; }
      const x = k % N, y = (k - x) / N;
      const a = before(x - 1, y, x, y), b = before(x, y - 1, x, y);
      // (onStack: se un tile è già in attesa più giù nella pila non si aspetta di nuovo: niente giri infiniti)
      if (a >= 0 && !isDone(a) && a !== k && onStack.arr[a] !== onStack.id) { onStack.arr[a] = onStack.id; stack.push(a); continue; }
      if (b >= 0 && !isDone(b) && b !== k && onStack.arr[b] !== onStack.id) { onStack.arr[b] = onStack.id; stack.push(b); continue; }
      stamp.arr[k] = stamp.id;
      stack.pop();
      drawNode(x, y);
    }
  };
  for (let y = y0; y <= y1; y++) {
    const xa = rowA(y), xb = rowB(y);
    for (let x = xa; x <= xb; x++) if (visible(x, y)) run(y * N + x);
  }
}

// strade in linea retta (roadline.js): durante il fotogramma la linea c'è già (anteprima vera, con rampe e
// collegamenti), poi si rimette tutto com'era
// Edifici trasparenti mentre si costruiscono strade (richiesta dell'utente del 01/12: gli edifici alti coprivano
// dove si costruisce): con uno strumento delle strade, da vicino, gli edifici si disegnano su una tela a parte
// (BLD_LAYER, nello stesso ordine, così tra loro si coprono giusti) che poi va sopra la città semitrasparente.
let BLD_LAYER = null, ghostCanvas = null;
const GHOST_ALPHA = 0.35;
function ghostBuildings() {
  const t = game.tool;
  return !!t && ((PATHS[t] && t !== 'field') || isBridgeTool(t) || isTunnelTool(t));
}
function drawFrame() {
  cacheFrameStart();
  const lp = game.map && typeof currentLinePlan === 'function' ? currentLinePlan() : null;
  if (lp) withLinePreview(lp, () => drawFrameInner(lp)); else drawFrameInner(null);
  if (game.roadEnd && typeof placeRoadAsk === 'function') placeRoadAsk();   // finestrella di conferma della strada
}
function drawFrameInner(linePlan) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1a1c2c';
  ctx.fillRect(0, 0, view.w, view.h);
  if (!game.map) return;

  clampCamera(); // la telecamera non esce dai bordi della mappa
  const z = zoomLevel();
  ctx.setTransform(z, 0, 0, z, Math.round(cam.x), Math.round(cam.y));
  ctx.imageSmoothingEnabled = false;
  DETAIL = z >= 1; FINE = z >= 2;
  animT = performance.now() / 1000; waterSeen = false; animSeen = false; if (typeof airFast !== 'undefined') airFast = false;
  nightFrameStart(ctx);   // giorno e notte (daynight.js)
  HOVER_BRIDGE = hoverBridgeOf(game.hover);

  const r = visibleRange();
  const detail = z >= 1;
  const pv = previewTile();
  const pvList = pv ? previewTiles(pv) : [];
  const inPreview = (x, y) => pvList.some(p => p.x === x && p.y === y);
  const ha = game.hover ? hoverAnchorTile() : null;
  const vmap = vehiclesByTile();
  const sel = game.selected && game.buildings.get(game.selected);
  const selFront = sel ? [sel.ax + dimsOf(sel).w - 1, sel.ay + dimsOf(sel).h - 1] : null;
  const plan = game.bridgePlan;
  const planList = plan ? [plan] : linePlan ? linePlan.bridges.map(b => b.plan) : [];
  const oilView = game.tool && BUILDINGS[game.tool] && BUILDINGS[game.tool].oil;   // con pozzo o piattaforma si vedono i giacimenti
  const oreView = game.tool && BUILDINGS[game.tool] && BUILDINGS[game.tool].ore;   // con la miniera si vede il minerale (heavy.js)
  const geoView = game.tool && BUILDINGS[game.tool] && BUILDINGS[game.tool].geo;   // con la centrale geotermica le zone calde (powergrid.js)
  let planKeys = null;   // tile dei ponti in anteprima -> [piano, indice]
  for (const pl of planList) for (let i = pl.skip0 ? 1 : 0; i < pl.tiles.length; i++) { const p = pl.tiles[i]; (planKeys || (planKeys = new Map())).set(p.y * game.size + p.x, [pl, i]); }

  // zona visibile in coordinate mondo (con margine per pareti, alberi ed edifici alti)
  const left = -cam.x / z - TW, right = (view.w - cam.x) / z + TW;
  const topY = -cam.y / z - TH, bottomY = (view.h - cam.y) / z + 48;

  // dal fondo al fronte (ordine del pittore), fila per fila.
  // Anteprima e contorno della selezione si disegnano subito dopo il loro tile:
  // così i blocchi davanti li coprono, come farebbero con l'oggetto vero.
  // Edifici grandi (2x2): si disegnano sul tile più avanti dell'impronta, ma i tile alla loro
  // destra nelle file di dietro (es. una casa accanto alla fattoria) stanno davanti e vanno disegnati
  // DOPO: ogni tile aspetta il tile a sinistra e quello sopra; se uno dei due è di un edificio
  // grande, aspetta il tile più avanti di quell'edificio (che a sua volta aspetta i suoi tile).
  // Prima la casa accanto alla fattoria veniva coperta dalla fattoria (segnalazione dell'utente).
  const N = game.size;
  // le file si percorrono un po' più larghe: un edificio grande si disegna sul suo tile più avanti, che può stare
  // fuori dallo schermo mentre l'edificio si vede (09/12: guardando il terminal dell'aeroporto 10x7 da vicino
  // spariva tutto l'aeroporto). Per i tile normali vale il riquadro stretto di prima.
  const WIDE = 6;
  const rowA = y => Math.max(r.x0, Math.floor(y + left / (TW / 2)) - WIDE);
  const rowB = y => Math.min(r.x1, Math.ceil(y + right / (TW / 2)) + WIDE);
  const bigSeen = (x, y) => {   // tile più avanti di un edificio grande: si guarda il riquadro di tutto l'edificio
    const b = game.map[y][x].building;
    if (!b) return false;
    const D = dimsOf(b);
    if (D.w * D.h < 2 || x !== b.ax + D.w - 1 || y !== b.ay + D.h - 1) return false;
    const e = game.map[b.ay][b.ax].elev, cs = [iso(b.ax, b.ay, 0, 0, e), iso(b.ax, b.ay, D.w, 0, e), iso(b.ax, b.ay, 0, D.h, e), iso(b.ax, b.ay, D.w, D.h, e)];
    const xs = cs.map(q => q[0]), ys = cs.map(q => q[1]), up = (BUILDINGS[b.kind].height || 30) + 40;
    return Math.max(...xs) >= left && Math.min(...xs) <= right && Math.max(...ys) >= topY && Math.min(...ys) - up <= bottomY;
  };
  const visible = (x, y) => {
    if (y < r.y0 || y > r.y1 || x < rowA(y) || x > rowB(y)) return false;
    const gy = (x + y) * TH / 2;
    const tight = x >= Math.floor(y + left / (TW / 2)) && x <= Math.ceil(y + right / (TW / 2)) && !(gy - game.map[y][x].elev * STEP > bottomY || gy + TH < topY);
    return tight || bigSeen(x, y);
  };
  // zona dei campi della fattoria (modalità campi, o fattoria in mano): si colora tile per tile alla
  // quota di ogni tile, così segue il terreno (prima una linea sola alla quota della fattoria sembrava
  // sollevata e non si capiva quali tile ne facevano parte)
  const fArea = (() => {
    // parco divertimenti: la zona dove si mettono vialetti e giostre (editor aperto o ingresso in mano), in rosa (amuse.js)
    const ae = game.parkEdit ? game.buildings.get(game.parkEdit) : game.tool === 'amusePark' && game.hover ? { kind: 'amusePark', ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : null;
    if (ae) { const R = AP.radius, D = dimsOf(ae); return { x0: ae.ax - R, y0: ae.ay - R, x1: ae.ax + D.w - 1 + R, y1: ae.ay + D.h - 1 + R, apark: true }; }
    const f = game.fieldMode ? game.buildings.get(game.fieldMode) : (game.tool === 'farm' && game.hover ? { ax: game.hover.x, ay: game.hover.y } : null);
    if (f) { const R = FARM.fieldRadius; return { x0: f.ax - R, y0: f.ay - R, x1: f.ax + 1 + R, y1: f.ay + 1 + R }; }
    // azienda forestale: la zona dove prende il legno (in mano o selezionata), in verde (richiesta dell'utente)
    const po = isPoliceSt({ kind: game.tool }) && game.hover ? { ax: game.hover.x, ay: game.hover.y, kind: game.tool } : sel && isPoliceSt(sel) ? sel : null;
    if (po) { const R = policeRadius(po), S = po.kind === 'policeSmall' ? 0 : 1; return { x0: po.ax - R, y0: po.ay - R, x1: po.ax + S + R, y1: po.ay + S + R, elec: true }; }
    // vigili del fuoco e ospedale: la zona che coprono (services.js), in azzurro come la polizia
    const tx = game.tool === 'taxiDepot' && game.hover ? { kind: 'taxiDepot', ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : sel && sel.kind === 'taxiDepot' ? sel : null;   // zona dei taxi (taxi.js)
    if (tx) { const R = TAXI.radius, D = dimsOf(tx); return { x0: tx.ax - R, y0: tx.ay - R, x1: tx.ax + D.w - 1 + R, y1: tx.ay + D.h - 1 + R, elec: true }; }
    const rd = game.tool === 'roadDepot' && game.hover ? { kind: 'roadDepot', ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : sel && sel.kind === 'roadDepot' ? sel : null;   // zona della manutenzione delle strade (roadcare.js)
    if (rd) { const R = ROADCARE.radius, D = dimsOf(rd); return { x0: rd.ax - R, y0: rd.ay - R, x1: rd.ax + D.w - 1 + R, y1: rd.ay + D.h - 1 + R, elec: true }; }
    const sv = SVC[game.tool] && game.hover ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y, rot: game.rotation }
      : sel && SVC[sel.kind] ? sel : null;
    if (sv) { const R = svcRadius(sv), D = dimsOf(sv); return { x0: sv.ax - R, y0: sv.ay - R, x1: sv.ax + D.w - 1 + R, y1: sv.ay + D.h - 1 + R, elec: true }; }
    // rifiuti: la zona dove passano i camion della spazzatura (waste.js)
    const ws = WASTE_KINDS[game.tool] && game.hover ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y, rot: game.rotation }
      : sel && WASTE_KINDS[sel.kind] && !sel.closed ? sel : null;
    if (ws) { const R = WASTE_KINDS[ws.kind].radius, D = dimsOf(ws); return { x0: ws.ax - R, y0: ws.ay - R, x1: ws.ax + D.w - 1 + R, y1: ws.ay + D.h - 1 + R, elec: true }; }
    // scuole: la zona da cui arrivano gli studenti a piedi (city.js)
    const sc = SCHOOLS[game.tool] && game.hover ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y } : sel && SCHOOLS[sel.kind] ? sel : null;
    if (sc) { const R = SCHOOLS[sc.kind].radius, D = dimsOf(sc.id ? sc : sc.kind); return { x0: sc.ax - R, y0: sc.ay - R, x1: sc.ax + D.w - 1 + R, y1: sc.ay + D.h - 1 + R, elec: true }; }
    // parchi: la zona delle case che diventano più felici, in verde
    const pk = PARKS[game.tool] && game.hover ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y } : sel && PARKS[sel.kind] ? sel : null;
    if (pk) { const R = PARKS[pk.kind].radius, W = BUILDINGS[pk.kind].w - 1; return { x0: pk.ax - R, y0: pk.ay - R, x1: pk.ax + W + R, y1: pk.ay + W + R, forest: true }; }
    // svago e cultura: le case più felici (leisure.js)
    const ls = LEISURE_KINDS.includes(game.tool) && game.hover ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : sel && LEISURE_KINDS.includes(sel.kind) ? sel : null;
    if (ls) { const R = LEISURE[ls.kind].radius, D = dimsOf(ls); return { x0: ls.ax - R, y0: ls.ay - R, x1: ls.ax + D.w - 1 + R, y1: ls.ay + D.h - 1 + R, forest: true }; }
    // hotel: la zona delle attrazioni; museo: le case più felici (tourism.js)
    const tu = (game.tool === 'hotel' || game.tool === 'museum') && game.hover ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : sel && (sel.kind === 'hotel' || sel.kind === 'museum') ? sel : null;
    if (tu) { const R = tu.kind === 'hotel' ? TOURISM.hotel.radius : TOURISM.museum.radius, D = dimsOf(tu); return { x0: tu.ax - R, y0: tu.ay - R, x1: tu.ax + D.w - 1 + R, y1: tu.ay + D.h - 1 + R, forest: true }; }
    // campetto da calcio: la zona delle case più felici, in verde (pitch.js)
    const sp = SPORT[game.tool] && game.hover ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : sel && SPORT[sel.kind] ? sel : null;
    if (sp) { const R = SPORT[sp.kind].radius, D = dimsOf(sp); return { x0: sp.ax - R, y0: sp.ay - R, x1: sp.ax + D.w - 1 + R, y1: sp.ay + D.h - 1 + R, forest: true }; }
    // stazione della metro: la zona da cui la gente ci va a piedi (metro.js)
    const mt = game.tool === 'metroStation' && game.hover ? { kind: 'metroStation', ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : sel && sel.kind === 'metroStation' ? sel : null;
    if (mt) { const R = Math.round(METRO.walk * lawFx('walk')), D = dimsOf(mt); return { x0: mt.ax - R, y0: mt.ay - R, x1: mt.ax + D.w - 1 + R, y1: mt.ay + D.h - 1 + R, elec: true }; }
    const fo = game.tool === 'forestry' && game.hover ? { ax: game.hover.x, ay: game.hover.y } : sel && sel.kind === 'forestry' ? sel : null;
    if (fo) { const R = FORESTRY.forestry.radius; return { x0: fo.ax - R, y0: fo.ay - R, x1: fo.ax + 1 + R, y1: fo.ay + 1 + R, forest: true }; }
    // antenna radio e torre: la zona del segnale (telecom.js)
    const nt = (game.tool === 'radioMast' || game.tool === 'telecomTower') && game.hover ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : sel && (sel.kind === 'radioMast' || sel.kind === 'telecomTower') ? sel : null;
    if (nt) { const R = TELECOM[nt.kind].radius, D = dimsOf(nt); return { x0: nt.ax - R, y0: nt.ay - R, x1: nt.ax + D.w - 1 + R, y1: nt.ay + D.h - 1 + R, elec: true }; }
    // radiotelescopio: la zona di silenzio radio, dove ogni edificio toglie segnale (research.js)
    const rt = game.tool === 'radioTelescope' && game.hover ? { kind: 'radioTelescope', ax: game.hover.x, ay: game.hover.y, rot: game.rotation } : sel && sel.kind === 'radioTelescope' ? sel : null;
    if (rt) { const R = RESEARCH.quiet, D = dimsOf(rt); return { x0: rt.ax - R, y0: rt.ay - R, x1: rt.ax + D.w - 1 + R, y1: rt.ay + D.h - 1 + R, elec: true }; }
    // attività: la zona da cui arrivano i lavoratori (15/12), in arancione; selezionata solo se le mancano lavoratori
    const jb = jobToolPreview() ? { kind: game.tool, ax: game.hover.x, ay: game.hover.y, rot: game.rotation }
      : sel && jobsOf(sel) && !isHome(sel) && !sel.build && (sel.workers || 0) < jobsBase(sel) ? sel : null;
    if (jb) { const R = jobRadiusOf(jb.kind), D = dimsOf(jb); return { x0: jb.ax - R, y0: jb.ay - R, x1: jb.ax + D.w - 1 + R, y1: jb.ay + D.h - 1 + R, jobs: true }; }
    return null;
  })();
  const inArea = (x, y) => fArea && x >= fArea.x0 && x <= fArea.x1 && y >= fArea.y0 && y <= fArea.y1;
  const drawAreaTile = (x, y) => {
    const h = cornerHeights(x, y), P = k => iso(x, y, CORNERS[k][0], CORNERS[k][1], h[k]);
    const pts = [0, 1, 2, 3].map(P);
    ctx.fillStyle = fArea.apark ? 'rgba(255, 120, 210, 0.16)' : fArea.forest ? 'rgba(120, 230, 110, 0.15)' : fArea.elec ? 'rgba(111, 227, 255, 0.13)' : fArea.jobs ? 'rgba(255, 160, 80, 0.11)' : 'rgba(255, 217, 102, 0.16)';
    ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = fArea.apark ? '#ff8ad8' : fArea.forest ? '#8dff7a' : fArea.elec ? '#6fe3ff' : fArea.jobs ? '#ffa860' : '#ffd966'; ctx.lineWidth = 1.4;
    for (let d = 0; d < 4; d++) {
      if (inArea(x + DIRS[d].dx, y + DIRS[d].dy)) continue;   // bordo solo verso fuori
      const [a, b] = EDGES[d];
      ctx.beginPath(); ctx.moveTo(...pts[a]); ctx.lineTo(...pts[b]); ctx.stroke();
    }
  };
  const drawNode = (x, y) => {
    if (NAT.any && natSkip(x, y)) return;   // natura già copiata in una piastrella intera (groundcache.js)
    const signs = JUNC_DEFER = [];   // semafori e stop: dopo, in ordine con le auto del tile
    const lg = LINE_GHOST && LINE_GHOST.get(y * N + x);   // strada in anteprima: trasparente sopra il tile com'è (roadline.js)
    if (lg) drawGhostLineTile(ctx, x, y, detail, lg);
    else if (GRD.active && groundSkip(x, y)) { const gb = game.map[y][x].building; if (gb) drawBuildingOn(BLD_LAYER || ctx, x, y, gb); }   // terreno già nei blocchi (groundcache.js): resta da disegnare l'edificio, se c'è
    else if (!drawTileCached(ctx, x, y, detail)) drawTile(ctx, x, y, detail);
    JUNC_DEFER = null;
    if (inArea(x, y) && !game.map[y][x].building) drawAreaTile(x, y);
    if (game.mapView === 'pollution' && !game.map[y][x].building) drawPollTile(ctx, x, y);   // mappa dell'inquinamento (mapviews.js)
    else if (game.mapView === 'net' && !game.map[y][x].building) drawNetTile(ctx, x, y);   // mappa del segnale (telecom.js)
    if (EVS.fl && !game.map[y][x].building) drawFloodTile(ctx, x, y);   // alluvione (events.js): l'acqua sopra il tile; sotto gli edifici ci pensa la loro immagine
    if (EVS.cr && !game.map[y][x].building) drawQuakeTile(ctx, x, y);   // terremoto: la crepa nel terreno
    if (oilView) drawOilSpot(ctx, x, y);
    if (oreView) drawOreSpot(ctx, x, y);
    if (geoView) drawGeoSpot(ctx, x, y);
    if (game.tool === 'waterWell') drawWaterSpot(ctx, x, y);
    if (pv && inPreview(x, y)) {
      ctx.globalAlpha = 0.75;
      withPreview(pv, () => drawTile(ctx, x, y, detail, true));
      ctx.globalAlpha = 1;
    }
    if (ha && x === ha.x && y === ha.y) drawHover(ctx);
    if (selFront && x === selFront[0] && y === selFront[1]) drawSelection(ctx, sel);
    const vs = vmap.get(y * N + x);
    if (signs.length) {   // chi sta dietro al cartello prima del cartello, chi sta davanti dopo
      signs.sort((a, b) => a.depth - b.depth);
      let k = 0;
      if (vs) for (const v of vs) { while (k < signs.length && signs[k].depth < v.pos.mx + v.pos.my) signs[k++].draw(); drawVehicle(ctx, v); }
      while (k < signs.length) signs[k++].draw();
    } else if (vs) for (const v of vs) drawVehicle(ctx, v);
    // impalcati di tile dietro che aspettavano un veicolo passato sotto (vehiclesByTile, m.deck): dopo di lui
    const dq = DECK_WAIT.get(y * N + x);
    if (dq) { DECK_WAIT.delete(y * N + x); for (const f of dq) f(); }
    const dw = vmap.deck && vmap.deck.get(y * N + x);
    if (dw != null && dw !== y * N + x) {
      const l = DECK_WAIT.get(dw);
      if (l) l.push(() => drawUpper(x, y)); else DECK_WAIT.set(dw, [() => drawUpper(x, y)]);
    } else drawUpper(x, y);
  };
  const DECK_WAIT = new Map();
  // quello che sta sopra il tile: ponte o strada alzata, le auto che ci passano sopra, la ringhiera davanti
  const drawUpper = (x, y) => {
    const tb = game.map[y][x].bridge;
    if (tb) {
      const br = game.bridges.get(tb.id);
      if (!isTunnel(br)) drawBridgeSpan(ctx, x, y, br, tb.i, true);   // ringhiera davanti dei binari dopo il treno (sotto)
      else if (tb.i === 1) drawPortal(ctx, x, y, (br.d + 2) % 4, br.e[0]);           // bocca verso la prima testa
      if (isTunnel(br) && tb.i === br.n - 1) drawPortal(ctx, x, y, br.d, br.e[br.n - 1]);  // e verso l'altra
    }
    if (planKeys && planKeys.has(y * N + x)) { const [pl, i] = planKeys.get(y * N + x); drawBridgePlanTile(ctx, x, y, pl, i); }
    if (RAMP.air.size) drawSkyTile(ctx, x, y, detail);   // strade alzate in curva (elevated.js), prima delle auto che ci passano sopra
    const vb = vmap.get(nodeKey(x, y, 1));
    if (vb) for (const v of vb) drawVehicle(ctx, v);
    if (tb) { const br = game.bridges.get(tb.id); if (br && !isTunnel(br)) {
      drawRailDeckFront(ctx, x, y, br, tb.i, !!vb);
      // il vagone (o l'auto) sta anche sul tile dietro: la ringhiera davanti di quel tile va ridisegnata sopra di lui
      if (vb) for (const [qx, qy] of [[x - 1, y], [x, y - 1]]) { const q = inMap(qx, qy) && game.map[qy][qx].bridge; if (q && q.id === tb.id) drawRailDeckFront(ctx, qx, qy, br, q.i, true); }
    } }
  };
  GRD.active = false; NAT.any = false; NAT.pend = false; NAT.nr = 0;
  if (z < 1 && FAR_CACHE && !window.FAR_OFF) {
    // vista da lontano: il paesaggio fermo viene dalle immagini in memoria (farcache), sopra si
    // disegnano solo le cose che cambiano (anteprima, contorni, veicoli, icone)
    drawFar(z, r, rowA, rowB, visible);
    for (let y = r.y0; y <= r.y1; y++) for (let x = rowA(y), xb = rowB(y); x <= xb; x++) {
      if (!visible(x, y)) continue;
      if (inArea(x, y) && !game.map[y][x].building) drawAreaTile(x, y);
      if (game.mapView === 'pollution') drawPollTile(ctx, x, y);   // da lontano anche sotto gli edifici (sono già nelle immagini)
      else if (game.mapView === 'net') drawNetTile(ctx, x, y);
      if (EVS.fl) drawFloodTile(ctx, x, y, true);   // alluvione (events.js)
      if (oilView) drawOilSpot(ctx, x, y);
    if (oreView) drawOreSpot(ctx, x, y);
    if (geoView) drawGeoSpot(ctx, x, y);
      if (game.tool === 'waterWell') drawWaterSpot(ctx, x, y);
    }
    if (pv) { ctx.globalAlpha = 0.75; for (const p of pvList) if (inMap(p.x, p.y)) withPreview(pv, () => drawTile(ctx, p.x, p.y, false, true)); ctx.globalAlpha = 1; }
    if (linePlan) for (const row of linePlan.rows) for (const p of row) if (!p.bridge && !p.bad && !p.skip && inMap(p.x, p.y)) drawTile(ctx, p.x, p.y, false, true);
    if (planKeys) for (const [k, [pl, i]] of planKeys) { const x = k % N; drawBridgePlanTile(ctx, x, (k - x) / N, pl, i); }
    if (ha) drawHover(ctx);
    if (sel) drawSelection(ctx, sel);
    const vs = [];
    for (const list of vmap.values()) vs.push(...list);
    vs.sort((a, b) => (a.pos.mx + a.pos.my) - (b.pos.mx + b.pos.my));
    for (const v of vs) drawVehicle(ctx, v);
  } else {
    const ghost = ghostBuildings();
    if (ghost) {
      if (!ghostCanvas) ghostCanvas = document.createElement('canvas');
      if (ghostCanvas.width !== ctx.canvas.width || ghostCanvas.height !== ctx.canvas.height) { ghostCanvas.width = ctx.canvas.width; ghostCanvas.height = ctx.canvas.height; }
      BLD_LAYER = ghostCanvas.getContext('2d');
      BLD_LAYER.setTransform(1, 0, 0, 1, 0, 0); BLD_LAYER.clearRect(0, 0, ghostCanvas.width, ghostCanvas.height);
      BLD_LAYER.setTransform(ctx.getTransform()); BLD_LAYER.imageSmoothingEnabled = false;
    }
    // natura in piastrelle (groundcache.js): dove c'è solo natura ferma si copia un pezzo di schermo già pronto; non
    // quando il gioco disegna qualcosa sopra i tile (anteprime, zone, mappe a colori, alluvione...): lì tutto come prima
    // Le piastrelle di natura (groundcache.js) solo con la Mano e niente disegnato sopra i tile: con uno strumento in
    // mano (anteprime, zone, terreno che cambia a ogni passata) tutto come prima
    const natOff = !!(game.tool !== 'hand' || pv || linePlan || LINE_GHOST || planKeys || fArea || ghost || sel || game.mapView || game.trafficView || game.underground || EVS.fl || EVS.cr || oilView || oreView || geoView
      || game.roadDrag || game.roadEnd || game.pipePlan || game.metroPlan || game.cloverPlan || game.rampStart || game.bridgePlan || game.fieldMode || game.parkEdit);
    natBegin(z, vmap, ha, natOff);
    const natClip = NAT.any;
    if (natClip) natClipLive();
    try { groundBlit(z);   // il terreno semplice in blocchi (groundcache.js), sotto tutto il resto
      paintTiles(N, r.y0, r.y1, rowA, rowB, visible, vmap.foot, drawNode); for (const l of DECK_WAIT.values()) for (const f of l) f(); DECK_WAIT.clear(); }
    finally { BLD_LAYER = null; if (natClip) ctx.restore(); }
    if (ghost) {   // gli edifici sopra, semitrasparenti: si vede la strada dietro
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = GHOST_ALPHA; ctx.drawImage(ghostCanvas, 0, 0); ctx.restore();
    }
  }
  if (linePlan) { drawLineMarks(ctx, linePlan); drawLiftHint(ctx, linePlan); }   // contorni verdi/rossi della strada in anteprima, altezza col ▲
  drawPowerLines(ctx);
  drawSewagePipes(ctx);   // tubo dello scarico sopra il mare (dopo i tile d'acqua, così non ci finisce sotto)
  if (typeof drawAirTraffic === 'function') drawAirTraffic(ctx);   // aerei in volo sopra la città (airport.js)
  nightComposite(ctx);   // buio, finestre accese, lampioni e fari (daynight.js): prima delle viste e delle icone
  if (typeof weatherComposite === 'function') weatherComposite(ctx);   // nuvole, pioggia, neve, lampi (weather.js)
  drawBridgeHover(ctx);   // il ponte sotto il mouse, sopra a tutto
  if (pipeViewOn()) drawPipeOverlay(ctx);   // mappa dei tubi sopra tutto (anche sotto le case)
  if (typeof metroViewOn === 'function' && metroViewOn()) drawMetroOverlay(ctx);   // gallerie e treni della metro (metro.js)
  if (game.trafficView) drawTrafficOverlay(ctx);   // vista del traffico (traffic.js, tasto T)
  else if (game.mapView) drawMapView(ctx);   // mappe a colori: inquinamento, felicità, criminalità, servizi (mapviews.js)
  if ((game.tool === 'roadCurve' || game.tool === 'mwRamp') && game.cloverPlan) drawCloverPlan(ctx, game.cloverPlan);   // svincolo, anello, uscita in anteprima (interchange.js, ramps.js)
  if (game.tool === 'mwRamp' || game.tool === 'roadCurve') drawRampStart(ctx);   // tile del primo clic dell'uscita
  if (typeof drawBusLineOverlay === 'function') drawBusLineOverlay(ctx);   // giro della linea del bus scelta (buslines.js)
  if ((game.tool === 'pylon' || game.tool === 'pole') && game.hover) drawPylonPreview(ctx, game.hover, game.tool === 'pole');
  if (game.tool === 'substation' && game.hover) drawSubstationPreview(ctx, game.hover);
  if (game.tool === 'forestry' && game.hover) drawForestPreview(ctx, game.hover);   // quanti alberi nella zona
  if (jobToolPreview()) drawJobPreview(ctx, game.hover);   // quanti lavoratori troverebbe qui
  if (game.tool === 'radioTelescope' && game.hover && typeof drawSignalPreview === 'function') drawSignalPreview(ctx, game.hover);   // segnale del radiotelescopio (research.js)
  if (ELEC_TOOLS.includes(game.tool)) drawPowerIcons(ctx);
  if (typeof drawFireHose === 'function') drawFireHose(ctx);   // getto d'acqua dei pompieri (services.js)
  if (!game.trafficView && !game.mapView) drawWorkerIcons(ctx);   // con una mappa a colori le icone si tolgono: si vedono i colori
  if (!game.trafficView && !game.mapView && typeof drawCablePins === 'function') drawCablePins(ctx);   // cavi al limite (powergrid.js)
  for (const v of vehicles) if (v.crash > 0 && v.pos) drawCrash(ctx, v);   // incidenti: sopra a tutto, si devono vedere
  if (typeof drawProtestPin === 'function' && !game.trafficView && !game.mapView) drawProtestPin(ctx);   // corteo visto da lontano (protest.js)
  if (sel) drawOwnVehicles(ctx, sel);
  DETAIL = true; FINE = true;   // icone e altri disegni fuori dal fotogramma: sempre dettagliati
}

// Edificio selezionato: sopra i suoi furgoni (e le sue navi) una freccia gialla che dondola, così si
// vede quali sono (richiesta dell'utente)
function drawOwnVehicles(c, b) {
  const d = BUILDINGS[b.kind], e = game.map[b.ay][b.ax].elev;
  const [bx, by] = iso(b.ax, b.ay, d.w / 2, d.h / 2, e + (d.height || 20) * 0.6 / STEP);   // dal centro dell'edificio
  for (const v of vehicles) {
    if (v.from !== b.id || !v.pos) continue;
    const p = v.pos, ship = v.kind === 'ship';
    const [sx, sy] = iso(0, 0, p.mx, p.my, p.h + (ship ? 14 : 7) / STEP);
    const y = sy - 3 - Math.sin(animT * 5) * 1.5;
    // linea tratteggiata che scorre dall'edificio al veicolo (richiesta dell'utente: si vede meglio)
    // ad arco sopra la mappa e azzurra, così non si confonde con le strisce gialle della strada
    const mx = (bx + sx) / 2, my = (by + y - 6) / 2 - 18 - Math.hypot(sx - bx, y - by) * 0.18;
    const path = () => { c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(mx, my, sx, y - 6); };
    c.save();
    c.strokeStyle = 'rgba(16, 18, 32, 0.6)'; c.lineWidth = 3; path(); c.stroke();
    c.setLineDash([5, 3]); c.lineDashOffset = -animT * 14;
    c.strokeStyle = '#6fe3ff'; c.lineWidth = 1.5; path(); c.stroke();
    c.restore();
    c.fillStyle = '#6fe3ff'; c.strokeStyle = '#1a1c2c'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(sx - 4, y - 6); c.lineTo(sx + 4, y - 6); c.lineTo(sx, y); c.closePath(); c.fill(); c.stroke();
    animSeen = true;
  }
}

// Con il traliccio (o il palo) in mano: linee tratteggiate verso quelli a cui si collegherebbe.
// Traliccio vicino al bordo: freccia che esce dalla mappa = si compra e si vende la corrente fuori.
const ELEC_TOOLS = ['pylon', 'pole', 'substation', 'coalPlant', 'solarPlant', 'windPlant', 'hydroPlant', 'nuclearPlant', 'geoPlant', 'gasPlant', 'batteryBank'];
function drawPylonPreview(c, h, lv) {
  if (!inMap(h.x, h.y)) return;
  const N = game.size, t = game.map[h.y][h.x];
  const e = t.elev + (!lv && t.type === T.WATER ? 3 / STEP : 0);
  const from = iso(h.x, h.y, 0.5, 0.5, e + (lv ? POLE_TOP : PYLON_ARM - 3) / STEP);
  c.save(); c.setLineDash([4, 3]); c.lineWidth = 1.4; c.strokeStyle = lv ? '#ffd34d' : '#6fe3ff';
  for (const b of game.buildings.values()) {
    let ok = false, to;
    const be = game.map[b.ay][b.ax].elev, d = BUILDINGS[b.kind];
    if (lv) {
      if (b.kind === 'pole') { ok = (b.ax - h.x) ** 2 + (b.ay - h.y) ** 2 <= ELEC.poleRange ** 2; to = iso(b.ax, b.ay, 0.5, 0.5, be + POLE_TOP / STEP); }
      else if (b.kind !== 'pylon' && !d.water) { ok = distToBuilding(b, h.x, h.y) <= ELEC.poleReach && b.lv == null; to = iso(b.ax, b.ay, d.w / 2, d.h / 2, be + Math.min(d.height, 30) * 0.6 / STEP); }
    } else {
      if (b.kind === 'pylon') { ok = (b.ax - h.x) ** 2 + (b.ay - h.y) ** 2 <= ELEC.pylonRange ** 2; to = iso(b.ax, b.ay, 0.5, 0.5, be + (PYLON_ARM - 3) / STEP); }
      else if (b.kind === 'substation') { ok = distToBuilding(b, h.x, h.y) <= ELEC.linkRange; to = iso(b.ax, b.ay, 0.7, 0.62, be + 17 / STEP); }
    }
    if (!ok || (b.ax === h.x && b.ay === h.y)) continue;
    c.beginPath(); c.moveTo(...from); c.lineTo(...to); c.stroke();
  }
  c.restore();
  if (lv) return;
  // il bordo più vicino: se è entro la portata del traliccio, freccia verso fuori mappa
  const ds = [[h.y, 0, -1], [N - 1 - h.x, 1, 0], [N - 1 - h.y, 0, 1], [h.x, -1, 0]];   // [distanza, dx, dy]
  ds.sort((a, b) => a[0] - b[0]);
  const [dist, dx, dy] = ds[0];
  if (dist > ELEC.pylonRange) return;
  const ex = h.x + dx * dist, ey = h.y + dy * dist;   // tile sul bordo
  const ee = game.map[ey][ex].elev;
  const A = iso(ex, ey, 0.5 + dx * 0.5, 0.5 + dy * 0.5, ee + 1), B = iso(ex, ey, 0.5 + dx * 3, 0.5 + dy * 3, ee + 1);
  const pulse = 0.6 + 0.4 * Math.sin(animT * 4); animSeen = true;
  c.save();
  if (dist > 0) { c.setLineDash([2, 4]); c.strokeStyle = 'rgba(111,227,255,0.7)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(...from); c.lineTo(...A); c.stroke(); c.setLineDash([]); }
  const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
  c.globalAlpha = pulse; c.strokeStyle = '#6fe3ff'; c.fillStyle = '#6fe3ff'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(...A); c.lineTo(B[0] - Math.cos(ang) * 6, B[1] - Math.sin(ang) * 6); c.stroke();
  c.beginPath(); c.moveTo(...B);
  c.lineTo(B[0] - Math.cos(ang - 0.5) * 10, B[1] - Math.sin(ang - 0.5) * 10);
  c.lineTo(B[0] - Math.cos(ang + 0.5) * 10, B[1] - Math.sin(ang + 0.5) * 10); c.closePath(); c.fill();
  c.globalAlpha = 1;
  const txt = dist === 0 ? TR('⚡ Fuori mappa: compra e vende corrente') : TR('⚡ Fuori mappa tra {n} tile: compra e vende corrente', { n: dist });
  // scritta a grandezza fissa sullo schermo (non cresce con lo zoom)
  const T0 = c.getTransform(), sx = T0.a * from[0] + T0.e, sy = T0.d * from[1] + T0.f;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.font = 'bold 12px monospace'; c.textAlign = 'center';
  const tw = c.measureText(txt).width;
  c.fillStyle = 'rgba(14,15,26,0.85)'; c.fillRect(sx - tw / 2 - 5, sy - 40 * T0.a / 2 - 16, tw + 10, 18);
  c.fillStyle = '#6fe3ff'; c.fillText(txt, sx, sy - 40 * T0.a / 2 - 3);
  c.restore();
}
// Con la sottostazione in mano (richiesta dell'utente): prima di piazzarla si vede a cosa si collegherà.
// Azzurro = il traliccio più vicino entro ELEC.linkRange (alta tensione); giallo = la bassa tensione
// (strada asfaltata accanto o palo della luce entro ELEC.poleReach). Se manca qualcosa, una scritta lo dice.
// Attività in mano (15/12, l'utente: la gente lavora solo vicino e non si capiva): sotto il mouse quanti abitanti
// senza lavoro ci sono nella zona e quanti ne servono. Si ricalcola al massimo 4 volte al secondo.
function jobToolPreview() {
  const k = game.tool;
  return !!(game.hover && BUILDINGS[k] && JOBS[k] && !isHome({ kind: k }) && inMap(game.hover.x, game.hover.y));
}
let JOB_PV = null;
function drawJobPreview(c, h) {
  const now = performance.now(), key = game.tool + ':' + h.x + ':' + h.y + ':' + game.rotation;
  if (!JOB_PV || JOB_PV.key !== key || now - JOB_PV.t > 250) JOB_PV = { key, t: now, J: jobsNear({ kind: game.tool, ax: h.x, ay: h.y, rot: game.rotation }) };
  const J = JOB_PV.J, need = JOBS[game.tool];
  const text = !J.homes ? TR('Nessuna casa entro {r} tile: qui non lavorerebbe nessuno', { r: J.R })
    : J.req && !J.eduHomes ? TR('Nessuna casa entro {r} tile ha studiato abbastanza: qui non lavorerebbe nessuno', { r: J.R })   // uffici (offices.js)
    : J.req ? TR('Lavoratori che hanno studiato entro {r} tile: {n} (ne servono {m})', { r: J.R, n: J.free, m: need })
    : TR('Lavoratori liberi entro {r} tile: {n} (ne servono {m})', { r: J.R, n: J.free, m: need });
  const z = zoomLevel(), p = iso(h.x, h.y, 1, 1, game.map[h.y][h.x].elev);
  const sx = p[0] * z + Math.round(cam.x), sy = p[1] * z + Math.round(cam.y) + (game.tool === 'forestry' ? 50 : 26);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.font = 'bold 13px monospace';
  const w = c.measureText(text).width + 16;
  c.fillStyle = 'rgba(20,24,40,0.85)'; c.fillRect(sx - w / 2, sy - 11, w, 22);
  c.strokeStyle = J.free >= need ? '#8dff7a' : J.free > 0 ? '#ffd966' : '#ff7a6a'; c.lineWidth = 2; c.strokeRect(sx - w / 2, sy - 11, w, 22);
  c.fillStyle = '#f4f4f4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, sx, sy + 1);
  c.restore();
}
function drawSubstationPreview(c, h) {
  if (!inMap(h.x, h.y)) return;
  const e = game.map[h.y][h.x].elev, from = iso(h.x, h.y, 0.7, 0.62, e + 17 / STEP);
  const fake = { kind: 'substation', ax: h.x, ay: h.y };
  let pyl = null, pd = Infinity;
  for (const b of game.buildings.values()) {
    if (b.kind !== 'pylon') continue;
    const d = distToBuilding(fake, b.ax, b.ay);
    if (d <= ELEC.linkRange && d < pd) { pyl = b; pd = d; }
  }
  let road = null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = h.x + dx, y = h.y + dy;
    if (inMap(x, y) && cablePath(game.map[y][x])) { road = [x, y]; break; }
  }
  let pole = null;
  if (!road) {
    let bd = Infinity;
    for (const b of game.buildings.values()) {
      if (b.kind !== 'pole') continue;
      const d = distToBuilding(fake, b.ax, b.ay);
      if (d <= ELEC.poleReach && d < bd) { pole = b; bd = d; }
    }
  }
  c.save(); c.setLineDash([4, 3]); c.lineWidth = 1.6;
  if (pyl) {
    c.strokeStyle = '#6fe3ff';
    c.beginPath(); c.moveTo(...from); c.lineTo(...iso(pyl.ax, pyl.ay, 0.5, 0.5, game.map[pyl.ay][pyl.ax].elev + (game.map[pyl.ay][pyl.ax].type === T.WATER ? 3 / STEP : 0) + (PYLON_ARM - 3) / STEP)); c.stroke();
  }
  c.strokeStyle = '#ffd34d';
  if (road) { c.beginPath(); c.moveTo(...iso(h.x, h.y, 0.5, 0.5, e + 2 / STEP)); c.lineTo(...iso(road[0], road[1], 0.5, 0.5, game.map[road[1]][road[0]].elev + 1 / STEP)); c.stroke(); }
  else if (pole) { c.beginPath(); c.moveTo(...from); c.lineTo(...iso(pole.ax, pole.ay, 0.5, 0.5, game.map[pole.ay][pole.ax].elev + POLE_TOP / STEP)); c.stroke(); }
  c.setLineDash([]);
  // scritta a grandezza fissa: cosa c'è e cosa manca
  const lines = [
    [pyl ? '#6fe3ff' : '#ff8a8a', pyl ? TR('✓ Traliccio collegato (alta tensione)') : TR('✗ Nessun traliccio entro {n} tile', { n: ELEC.linkRange })],
    [road || pole ? '#ffd34d' : '#ff8a8a', road ? TR('✓ Strada accanto (bassa tensione)') : pole ? TR('✓ Palo della luce collegato (bassa tensione)') : TR('✗ Serve una strada asfaltata accanto o un palo della luce')],
  ];
  const T0 = c.getTransform(), sx = T0.a * from[0] + T0.e, sy = T0.d * from[1] + T0.f;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.font = 'bold 12px monospace'; c.textAlign = 'left';
  const w = Math.max(...lines.map(l => c.measureText(l[1]).width)) + 10, top = sy + 30 * T0.a / 2 + 6;   // sotto, così non copre i fili
  c.fillStyle = 'rgba(14,15,26,0.85)'; c.fillRect(sx - w / 2, top, w, 36);
  lines.forEach(([col, t], i) => { c.fillStyle = col; c.fillText(t, sx - w / 2 + 5, top + 14 + i * 16); });
  c.restore();
}

// Con gli strumenti dell'energia: sopra case e attività un fulmine giallo (corrente) o grigio (senza)
function drawPowerIcons(c) {
  for (const b of game.buildings.values()) {
    if (!isConsumer(b)) continue;
    const d = BUILDINGS[b.kind], e = game.map[b.ay][b.ax].elev;
    const [x, y] = iso(b.ax, b.ay, d.w / 2, d.h / 2, e + (Math.min(d.height, 30) + 8) / STEP);
    const on = (b.powered || 0) > 0.5;
    c.fillStyle = on ? '#ffd34d' : '#5b5b66'; c.strokeStyle = '#1a1c2c'; c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(x + 1, y - 5); c.lineTo(x - 2.5, y + 0.5); c.lineTo(x, y + 0.5); c.lineTo(x - 1, y + 5); c.lineTo(x + 2.5, y - 0.5); c.lineTo(x, y - 0.5); c.closePath(); c.fill(); c.stroke();
  }
}

// Contorno giallo dell'edificio selezionato (pannello aperto)
function drawSelection(c, b) {
  const d = BUILDINGS[b.kind], e = game.map[b.ay][b.ax].elev, a = 0.05;
  const pts = [iso(b.ax, b.ay, a, a, e), iso(b.ax, b.ay, d.w - a, a, e), iso(b.ax, b.ay, d.w - a, d.h - a, e), iso(b.ax, b.ay, a, d.h - a, e)];
  c.strokeStyle = '#ffd966'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  c.closePath(); c.stroke();
  if (d.w > 1) drawEntrance(c, b);
}

// Icona sopra le attività senza abbastanza lavoratori: rossa se non c'è nessuno, arancione se ne mancano
// Icone di stato sopra le attività:
//  persona rossa/arancione = mancano lavoratori, scatola arancione = deposito pieno,
//  cassa vuota blu = mancano materie prime, scaffale viola = supermercato senza merce
// colori dei segnaposto (04/12, richiesta dell'utente: icone più belle; trash = spazzatura, waste.js)
const STATUS_COLORS = { noWorkers: '#e04848', fewWorkers: '#f0a030', full: '#e8782f', noInput: '#3f76e0', empty: '#9560d8', noRoad: '#6c717e', noPower: '#e0920e',
  noWater: '#2f8fe6', noSewage: '#8d5c32', fault: '#e8b020', overload: '#e2622a', theft: '#b8344a', unhappy: '#9560d8', fire: '#ee5a26', sick: '#f6f6f6', trash: '#3f9a52', noDest: '#1f9e8f' };
function drawWorkerIcons(c) {
  if (window.__noIcons) return;   // solo per le foto delle prove
  // 13/12: prima per OGNI edificio della città, a ogni fotogramma, si calcolava lo stato (strade intorno, acqua,
  // corrente...) e si disegnava l'icona anche fuori dallo schermo. Ora solo per quelli che si vedono, e lo stato si
  // ricalcola al massimo 4 volte al secondo.
  const z = zoomLevel(), x0 = -cam.x / z - 14, x1 = (view.w - cam.x) / z + 14, y0 = -cam.y / z - 18, y1 = (view.h - cam.y) / z + 12;   // l'icona sta da 10 sopra a 16 sotto il suo punto
  const now = performance.now();
  for (const b of game.buildings.values()) {
    const d = dimsOf(b), e = game.map[b.ay][b.ax].elev;
    const [x, y] = iso(b.ax, b.ay, d.w / 2, d.h / 2, e + (BUILDINGS[b.kind].height + 10) / STEP);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    let m = b._stat;
    if (!m || now - m.t > 250 || now < m.t) m = b._stat = { t: now - (b.id % 16) * 8, st: buildingStatus(b) };   // non tutti nello stesso fotogramma
    if (m.st && !(m.st === 'damaged' && b._qd > animT)) drawStatusIconCached(c, m.st, x, y);   // (terremoto: l'icona arriva con l'onda, events.js)
  }
}
// icone di stato già disegnate (una tela per tipo e zoom): sopra una città grande ce ne sono centinaia
const ICON_CACHE = new Map();
function drawStatusIconCached(c, st, x, y) {
  const T = c.getTransform(), s = T.a;
  if (window.BCACHE_OFF || T.b || T.c || s !== Math.round(s) || s < 1) return drawStatusIcon(c, st, x, y);
  const k = st + '|' + s;
  let cv = ICON_CACHE.get(k);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = 24 * s; cv.height = 26 * s;
    const g = cv.getContext('2d'); g.setTransform(s, 0, 0, s, 12 * s, 10 * s);
    drawStatusIcon(g, st, 0, 0);
    ICON_CACHE.set(k, cv);
  }
  c.drawImage(cv, x - 12, y - 10, 24, 26);
}

// Icona di stato (04/12, rifatte su richiesta dell'utente: "falle più belle"): segnaposto tondo con la punta verso
// l'edificio, colore sfumato, bordo scuro, cerchio chiaro dentro, riflesso e il simbolo bianco con l'ombra.
// flat = solo il tondo (pannello e manuale). Centrata in (x, y).
function drawStatusIcon(c, st, x, y, flat) {
  const col = STATUS_COLORS[st] || '#888888', R = 6.3, light = st === 'sick';
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  const shape = (dx, dy) => {
    c.beginPath();
    if (flat) c.arc(x + dx, y + dy, R, 0, Math.PI * 2);
    else { c.arc(x + dx, y + dy, R, Math.PI * 0.68, Math.PI * 2.32); c.lineTo(x + dx, y + dy + R + 3.8); c.closePath(); }
  };
  shape(0.9, 1.1); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fill();                       // ombra
  const g = c.createLinearGradient(x, y - R, x, y + R);
  g.addColorStop(0, shadeC(col, light ? 0 : 0.3)); g.addColorStop(1, shadeC(col, light ? -0.12 : -0.2));
  shape(0, 0); c.fillStyle = g; c.fill();
  c.lineWidth = 1.1; c.strokeStyle = '#1a1c2c'; c.stroke();
  c.beginPath(); c.arc(x, y, R - 1.15, 0, Math.PI * 2); c.lineWidth = 0.6; c.strokeStyle = light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.5)'; c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(x - 2, y - 3.3, 2.4, 1.1, -0.5, 0, Math.PI * 2); c.fill();   // riflesso
  // simbolo: prima l'ombra scura spostata, poi bianco
  const sym = STATUS_SYMBOLS[st];
  if (sym) { sym(c, x + 0.45, y + 0.55, 'rgba(0,0,0,0.35)', true); sym(c, x, y, '#ffffff', false); }
  c.restore();
}
// barra rossa con il bordo bianco: "senza..." (strada, acqua, corrente, scarico)
function iconSlash(c, x, y, shadow) {
  if (shadow) return;
  c.lineCap = 'round';
  c.strokeStyle = '#ffffff'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - 3.9, y - 3.9); c.lineTo(x + 3.9, y + 3.9); c.stroke();
  c.strokeStyle = '#e8303a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x - 3.9, y - 3.9); c.lineTo(x + 3.9, y + 3.9); c.stroke();
}
const STATUS_SYMBOLS = {
  noDest(c, x, y, k, sh) {   // furgone sbarrato: la merce non ha dove andare (15/12)
    c.fillStyle = k;
    c.fillRect(x - 4.4, y - 3.2, 5.2, 4.6);                                     // cassone
    c.beginPath(); c.moveTo(x + 1.3, y - 1.4); c.lineTo(x + 3.2, y - 1.4); c.lineTo(x + 4.4, y + 0.2); c.lineTo(x + 4.4, y + 1.4); c.lineTo(x + 1.3, y + 1.4); c.closePath(); c.fill();   // cabina
    c.beginPath(); c.arc(x - 2.6, y + 2.3, 1.25, 0, Math.PI * 2); c.arc(x + 2.6, y + 2.3, 1.25, 0, Math.PI * 2); c.fill();   // ruote
    if (!sh) { c.fillStyle = '#1f9e8f'; c.beginPath(); c.arc(x - 2.6, y + 2.3, 0.45, 0, Math.PI * 2); c.arc(x + 2.6, y + 2.3, 0.45, 0, Math.PI * 2); c.fill(); }
    iconSlash(c, x, y, sh);
  },
  noWorkers(c, x, y, k, sh) {   // persona: testa e spalle
    c.fillStyle = k;
    c.beginPath(); c.arc(x, y - 2.2, 1.75, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(x - 3.3, y + 3.6); c.quadraticCurveTo(x - 3.3, y + 0.2, x, y + 0.2); c.quadraticCurveTo(x + 3.3, y + 0.2, x + 3.3, y + 3.6); c.closePath(); c.fill();
    if (!sh) { c.fillStyle = '#e04848'; c.beginPath(); c.arc(x + 2.9, y - 2.6, 1.5, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.fillRect(x + 2.2, y - 2.85, 1.4, 0.5); }   // meno
  },
  fewWorkers(c, x, y, k, sh) {
    c.fillStyle = k;
    c.beginPath(); c.arc(x - 0.8, y - 2.2, 1.6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(x - 3.9, y + 3.6); c.quadraticCurveTo(x - 3.9, y + 0.2, x - 0.8, y + 0.2); c.quadraticCurveTo(x + 2.3, y + 0.2, x + 2.3, y + 3.6); c.closePath(); c.fill();
    c.globalAlpha = sh ? 1 : 0.55;   // il secondo, sbiadito: ne manca uno
    c.beginPath(); c.arc(x + 2.4, y - 1.4, 1.3, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(x + 0.4, y + 3.6); c.quadraticCurveTo(x + 0.6, y + 0.8, x + 2.4, y + 0.8); c.quadraticCurveTo(x + 4.4, y + 0.8, x + 4.4, y + 3.6); c.closePath(); c.fill();
    c.globalAlpha = 1;
  },
  full(c, x, y, k, sh) {   // tre casse impilate con le assi
    c.fillStyle = k;
    for (const [bx, by] of [[-3.8, 0.2], [0.2, 0.2], [-1.8, -3.6]]) {
      c.fillRect(x + bx, y + by, 3.6, 3.6);
      if (!sh) { c.strokeStyle = '#e8782f'; c.lineWidth = 0.5; c.strokeRect(x + bx + 0.6, y + by + 0.6, 2.4, 2.4); c.beginPath(); c.moveTo(x + bx + 0.6, y + by + 0.6); c.lineTo(x + bx + 3, y + by + 3); c.stroke(); }
    }
  },
  noInput(c, x, y, k, sh) {   // scatola aperta vuota con la freccia che dovrebbe entrare
    c.strokeStyle = k; c.fillStyle = k; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(x - 3.6, y - 0.4); c.lineTo(x - 3.6, y + 3.6); c.lineTo(x + 3.6, y + 3.6); c.lineTo(x + 3.6, y - 0.4); c.stroke();
    c.beginPath(); c.moveTo(x - 3.6, y - 0.4); c.lineTo(x - 4.6, y - 1.6); c.moveTo(x + 3.6, y - 0.4); c.lineTo(x + 4.6, y - 1.6); c.stroke();
    c.beginPath(); c.moveTo(x, y - 4.6); c.lineTo(x, y - 0.2); c.stroke();
    c.beginPath(); c.moveTo(x - 1.7, y - 1.8); c.lineTo(x, y + 0.4); c.lineTo(x + 1.7, y - 1.8); c.closePath(); c.fill();
  },
  empty(c, x, y, k) {   // scaffale vuoto
    c.strokeStyle = k; c.lineWidth = 1;
    c.strokeRect(x - 3.8, y - 3.8, 7.6, 7.6);
    c.beginPath(); c.moveTo(x - 3.8, y - 1.2); c.lineTo(x + 3.8, y - 1.2); c.moveTo(x - 3.8, y + 1.4); c.lineTo(x + 3.8, y + 1.4); c.stroke();
  },
  noRoad(c, x, y, k, sh) {   // pezzo di strada con la riga a tratti, sbarrato
    c.fillStyle = k;
    c.beginPath(); c.moveTo(x - 1.6, y - 4.4); c.lineTo(x + 1.6, y - 4.4); c.lineTo(x + 3.8, y + 4.2); c.lineTo(x - 3.8, y + 4.2); c.closePath(); c.fill();
    if (!sh) { c.fillStyle = '#6c717e'; c.fillRect(x - 0.35, y - 3.4, 0.7, 1.6); c.fillRect(x - 0.4, y - 0.6, 0.8, 1.8); c.fillRect(x - 0.45, y + 2.2, 0.9, 1.6); }
    iconSlash(c, x, y, sh);
  },
  noWater(c, x, y, k, sh) {   // goccia sbarrata
    c.fillStyle = k;
    c.beginPath(); c.moveTo(x, y - 4.6); c.bezierCurveTo(x + 1.4, y - 2.4, x + 3.4, y - 0.4, x + 3.4, y + 1.4); c.arc(x, y + 1.4, 3.4, 0, Math.PI); c.bezierCurveTo(x - 3.4, y - 0.4, x - 1.4, y - 2.4, x, y - 4.6); c.fill();
    if (!sh) { c.fillStyle = 'rgba(47,143,230,0.6)'; c.beginPath(); c.ellipse(x - 1.4, y + 1.6, 0.7, 1.2, 0, 0, Math.PI * 2); c.fill(); }
    iconSlash(c, x, y, sh);
  },
  noSewage(c, x, y, k, sh) {   // tubo che perde acqua sporca, sbarrato
    c.fillStyle = k;
    c.fillRect(x - 4.6, y - 3, 5.6, 2.6); c.fillRect(x + 0.6, y - 3.9, 2, 4.2);
    if (!sh) { c.fillStyle = '#d9a86a'; c.beginPath(); c.moveTo(x + 1.6, y + 1); c.quadraticCurveTo(x + 3.4, y + 3.4, x + 1.6, y + 4.4); c.quadraticCurveTo(x - 0.2, y + 3.4, x + 1.6, y + 1); c.fill(); }
    iconSlash(c, x, y, sh);
  },
  overload(c, x, y, k, sh) {   // fulmine dentro un imbuto stretto: sottostazione al limite (collo di bottiglia, powergrid.js)
    c.fillStyle = k;
    c.beginPath(); c.moveTo(x + 1.2, y - 4.2); c.lineTo(x - 2.4, y + 0.5); c.lineTo(x - 0.2, y + 0.5); c.lineTo(x - 1.1, y + 4.2); c.lineTo(x + 2.5, y - 0.8); c.lineTo(x + 0.3, y - 0.8); c.closePath(); c.fill();
    c.strokeStyle = k; c.lineWidth = 1.1; c.lineCap = 'round';
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + s * 5, y - 4.6); c.lineTo(x + s * 3.6, y - 1.2); c.lineTo(x + s * 3.6, y + 1.2); c.lineTo(x + s * 5, y + 4.6); c.stroke(); }
    c.lineCap = 'butt';
  },
  fault(c, x, y, k, sh) {   // chiave inglese: guasto (centrale nucleare, energy.js)
    c.save(); c.translate(x, y); c.rotate(-0.75); c.fillStyle = k;
    c.fillRect(-0.9, -0.6, 1.8, 5.2);
    c.beginPath(); c.arc(0, -2.4, 2.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = sh ? 'rgba(0,0,0,0)' : '#e8b020'; if (!sh) { c.fillRect(-0.85, -5.2, 1.7, 2.6); }
    c.restore();
  },
  noPower(c, x, y, k, sh) {   // fulmine sbarrato
    c.fillStyle = k;
    c.beginPath(); c.moveTo(x + 1.6, y - 5); c.lineTo(x - 3.2, y + 0.8); c.lineTo(x - 0.3, y + 0.8); c.lineTo(x - 1.4, y + 5); c.lineTo(x + 3.3, y - 0.9); c.lineTo(x + 0.4, y - 0.9); c.closePath(); c.fill();
    if (!sh) { c.strokeStyle = '#8a5200'; c.lineWidth = 0.5; c.stroke(); }
    iconSlash(c, x, y, sh);
  },
  theft(c, x, y, k, sh) {   // faccia con la mascherina nera
    if (sh) { c.fillStyle = k; c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill(); return; }
    c.fillStyle = '#f2cda8'; c.beginPath(); c.arc(x, y + 0.3, 3.9, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#26262c'; c.beginPath(); c.arc(x, y - 0.6, 4.05, Math.PI * 1.08, Math.PI * 1.92); c.fill();   // berretto
    c.fillRect(x - 4.1, y - 0.6, 8.2, 2.1);
    c.fillStyle = '#ffffff'; c.fillRect(x - 2.4, y - 0.1, 1.3, 1); c.fillRect(x + 1.1, y - 0.1, 1.3, 1);
    c.strokeStyle = '#8a4a3a'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x - 1.2, y + 2.6); c.lineTo(x + 1.2, y + 2.6); c.stroke();
  },
  unhappy(c, x, y, k, sh) {   // faccina gialla triste
    c.fillStyle = sh ? k : '#ffd84a'; c.beginPath(); c.arc(x, y, 4.2, 0, Math.PI * 2); c.fill();
    if (sh) return;
    c.fillStyle = '#3a2a1a'; c.beginPath(); c.arc(x - 1.5, y - 1, 0.6, 0, Math.PI * 2); c.arc(x + 1.5, y - 1, 0.6, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 0.8; c.beginPath(); c.arc(x, y + 3.1, 1.9, Math.PI * 1.2, Math.PI * 1.8); c.stroke();
    c.fillStyle = '#5ab0f0'; c.beginPath(); c.ellipse(x + 2.4, y + 0.6, 0.5, 0.8, 0, 0, Math.PI * 2); c.fill();   // lacrima
  },
  fire(c, x, y, k, sh) {   // fiamma a due colori
    c.fillStyle = sh ? k : '#ffd34d';
    c.beginPath(); c.moveTo(x, y - 4.8); c.bezierCurveTo(x + 2.2, y - 2.4, x + 4, y - 0.6, x + 3.4, y + 2); c.quadraticCurveTo(x + 2.6, y + 4.4, x, y + 4.4); c.quadraticCurveTo(x - 2.6, y + 4.4, x - 3.4, y + 2); c.bezierCurveTo(x - 3.8, y - 0.2, x - 2, y - 1, x - 1.6, y - 2.6); c.quadraticCurveTo(x - 0.4, y - 1.4, x, y - 4.8); c.fill();
    if (sh) return;
    c.fillStyle = '#fff6c8'; c.beginPath(); c.moveTo(x + 0.2, y - 0.4); c.quadraticCurveTo(x + 2.2, y + 1.6, x + 1.4, y + 3.4); c.quadraticCurveTo(x, y + 4.2, x - 1.4, y + 3.4); c.quadraticCurveTo(x - 1.8, y + 1.6, x + 0.2, y - 0.4); c.fill();
  },
  sick(c, x, y, k, sh) {   // croce rossa
    c.fillStyle = sh ? 'rgba(0,0,0,0.15)' : '#e0303a';
    c.fillRect(x - 1.35, y - 4, 2.7, 8); c.fillRect(x - 4, y - 1.35, 8, 2.7);
  },
  trash(c, x, y, k, sh) {   // sacco della spazzatura chiuso con il nodo e due mosche
    c.fillStyle = sh ? k : '#2b2f36';
    c.beginPath(); c.moveTo(x - 1.2, y - 2.4); c.quadraticCurveTo(x - 4.4, y - 0.6, x - 3.8, y + 2.6); c.quadraticCurveTo(x - 3.2, y + 4.4, x, y + 4.4); c.quadraticCurveTo(x + 3.2, y + 4.4, x + 3.8, y + 2.6); c.quadraticCurveTo(x + 4.4, y - 0.6, x + 1.2, y - 2.4); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(x, y - 2.2); c.lineTo(x - 1.8, y - 4.6); c.lineTo(x - 0.2, y - 3.6); c.lineTo(x + 1.8, y - 4.6); c.closePath(); c.fill();   // nodo
    if (sh) return;
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x - 2.2, y - 0.2); c.quadraticCurveTo(x - 2.8, y + 1.6, x - 1.8, y + 3); c.stroke();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + 3.4, y - 3.2, 0.55, 0, Math.PI * 2); c.arc(x + 4.4, y - 1.6, 0.45, 0, Math.PI * 2); c.fill();
  },
};

// In modalità campi: zona tratteggiata dove si possono mettere i campi della fattoria
function drawFieldArea(c, f) {
  f = f || game.buildings.get(game.fieldMode);
  if (!f || !inMap(f.ax, f.ay)) return;
  const R = FARM.fieldRadius, e = game.map[f.ay][f.ax].elev;
  const x0 = f.ax - R, y0 = f.ay - R, w = 2 + 2 * R;
  const pts = [iso(x0, y0, 0, 0, e), iso(x0, y0, w, 0, e), iso(x0, y0, w, w, e), iso(x0, y0, 0, w, e)];
  c.setLineDash([4, 3]);
  c.strokeStyle = '#ffd966'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
  c.closePath(); c.stroke();
  c.setLineDash([]);
}

// Ridisegna al prossimo frame (evita di disegnare più volte inutilmente)
let needsDraw = true;
function requestDraw() { needsDraw = true; }
