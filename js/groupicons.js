// ---------- Icone dei pulsanti della barra strumenti (Mano, Strade, Città, Servizi pubblici, Industrie, Treni, Demolisci) ----------
// (09/12, l'utente: niente pixel art, ma "stesso stile del gioco": la prima prova disegnata a parte sembrava un'altra cosa)
// Ogni icona è una scenetta isometrica disegnata con le funzioni VERE del gioco (strade, case, municipio, fabbrica,
// treno, ruspa) su un'isoletta di 2x2 tile col fianco di terra, a doppia risoluzione (128x96 mostrata 64x48: nitida,
// non a quadretti). Restano fisse: non cambiano con lo strumento scelto. Si fanno in buildIcons (ui.js), quando tutti
// i disegni del gioco sono caricati.
const GROUP_ICONS = {};
function buildGroupIcons() {
  const keep = [DETAIL, FINE];
  DETAIL = true; FINE = true;
  const mk = (name, draw, s = 0.78, dy = 0) => {
    try {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96;
      const c = cv.getContext('2d');
      c.setTransform(2 * s, 0, 0, 2 * s, 64, 2 * (44 + dy) - 2 * TH * 2 * s);
      draw(c);
      GROUP_ICONS[name] = cv.toDataURL();
    } catch (e) { console.warn('icona della barra', name, e); }
  };
  // isoletta n x n: tile del colore dato, fianchi di terra davanti
  const island = (c, n, top, sides = ['#7a5a3a', '#5e4430']) => {
    const P = (u, v) => iso(0, 0, u, v, 0), D = p => [p[0], p[1] + 5];
    poly(c, [P(0, n), P(n, n), D(P(n, n)), D(P(0, n))], sides[0]);
    poly(c, [P(n, n), P(n, 0), D(P(n, 0)), D(P(n, n))], sides[1]);
    for (let u = 0; u < n; u++) for (let v = 0; v < n; v++) {
      const Q = (a, b) => iso(0, 0, u + a, v + b, 0);
      poly(c, [Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1)], typeof top === 'function' ? top(u, v) : top);
    }
  };
  const G = COLORS[T.GRASS][0];
  const tileP = (u, v) => (a, b) => iso(u, v, a, b, 0);
  const tree = (c, u, v, seed) => { const p = iso(0, 0, u, v, 0); drawTree(c, p[0], p[1] - 8, seed, seed * 3 + 1); };
  try {
    // Mano: isoletta col prato, una casetta e un albero, e la mano che la prende
    // Mano: solo la mano (l'utente: con la casetta si confondeva con la Città), grande, col contorno scuro come le cose del gioco
    mk('hand', c => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.save(); c.translate(10, 4); c.scale(0.9, 0.9);
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(70, 92, 30, 5, 0, 0, Math.PI * 2); c.fill();   // ombra
      c.fillStyle = '#f1c27d'; c.strokeStyle = '#6b3f22'; c.lineWidth = 4; c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(44, 88); c.lineTo(42, 60);
      c.quadraticCurveTo(30, 52, 24, 40); c.quadraticCurveTo(21, 33, 28, 32); c.quadraticCurveTo(34, 32, 40, 42); c.lineTo(46, 50);
      c.lineTo(46, 22); c.quadraticCurveTo(46, 15, 52, 15); c.quadraticCurveTo(58, 15, 58, 22); c.lineTo(58, 44);
      c.lineTo(59, 14); c.quadraticCurveTo(59, 8, 65, 8); c.quadraticCurveTo(71, 8, 71, 14); c.lineTo(71, 44);
      c.lineTo(72, 18); c.quadraticCurveTo(72, 12, 78, 12); c.quadraticCurveTo(84, 12, 84, 18); c.lineTo(84, 48);
      c.lineTo(85, 28); c.quadraticCurveTo(85, 23, 90, 23); c.quadraticCurveTo(95, 23, 95, 28); c.lineTo(95, 62);
      c.quadraticCurveTo(95, 80, 84, 88); c.closePath();
      c.stroke(); c.fill();
      c.fillStyle = '#d9a35f'; c.fillRect(46, 80, 40, 7);   // ombra del palmo
      c.fillStyle = 'rgba(255,255,255,0.3)'; for (const [x, y] of [[52, 24], [65, 17], [78, 21], [90, 31]]) { c.beginPath(); c.ellipse(x - 2, y, 1.6, 4, 0, 0, Math.PI * 2); c.fill(); }
      c.strokeStyle = 'rgba(107,63,34,0.6)'; c.lineWidth = 2.5;
      for (const x of [58, 71, 84]) { c.beginPath(); c.moveTo(x, 44); c.lineTo(x, 54); c.stroke(); }
      c.restore();
    });
    // Strade: una strada dritta con l'auto, il prato dietro con l'albero e il lampione
    mk('paths', c => {
      island(c, 2, G);
      for (let u = 0; u < 2; u++) { const P = tileP(u, 1); poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], ROAD_COLOR); drawRoad(c, P, [false, true, false, true], 3 + u, 8, true); }
      tree(c, 0.5, 0.45, 3);
      tree(c, 1.55, 0.5, 9);
      drawVehicle(c, { kind: 'car', color: '#d94141', model: 0, calm: true, pos: { mx: 1.05, my: 1.62, h: 0 }, pts: [[1.05, 1.62], [2.05, 1.62]], seg: 0 });
      drawVehicle(c, { kind: 'car', color: '#3f6fd9', model: 1, calm: true, pos: { mx: 0.45, my: 1.38, h: 0 }, pts: [[0.45, 1.38], [-0.55, 1.38]], seg: 0 });
    }, 0.98, 0);
    // Città: case e un albero sul prato
    mk('homes', c => {
      island(c, 2, G);
      drawHouse(c, 0, 0, 0, 2, 0);
      if (typeof TOWN_LOOKS !== 'undefined' && TOWN_LOOKS[1]) TOWN_LOOKS[1](c, 1, 0, 0, 1); else drawHouse(c, 1, 0, 0, 3, 1);
      if (typeof TOWN_LOOKS !== 'undefined' && TOWN_LOOKS[3]) TOWN_LOOKS[3](c, 0, 1, 0, 0); else drawHouse(c, 0, 1, 0, 0, 0);
      tree(c, 1.5, 1.45, 7);
    }, 0.92, 1);
    // Servizi pubblici: il municipio
    mk('public', c => { island(c, 2, '#b8b4a8'); drawTownHall(c, 0, 0, 0, 0); }, 0.68, 3);
    // Industrie: la fabbrica con la ciminiera
    mk('factories', c => { island(c, 2, GROUND.factory); drawFactory(c, 0, 0, 0, 0); }, 0.8, 1);
    // Trasporti (bus, treni, tram; prima solo Treni): binari con la locomotiva e una carrozza
    mk('transport', c => {
      island(c, 2, G);
      for (let u = 0; u < 2; u++) drawRail(c, tileP(u, 1), [false, true, false, true]);
      drawRailcar(c, 0.55, 1.5, 0, 1, 'coach', {});
      drawRailcar(c, 1.47, 1.5, 0, 1, 'diesel', {});
      tree(c, 0.5, 0.45, 2);
    }, 0.98, 0);
    // Demolisci: macerie di mattoni di una casa buttata giù e la ruspa del gioco che le spinge
    // Demolisci: solo la ruspa, grande (08/12 sera, l'utente: con le macerie sul fondo marrone non si capiva)
    // Demolisci: solo una ruspa grande e tozza (08/12 sera, l'utente: con le macerie sul fondo marrone non si capiva)
    mk('demolish', c => {
      const o = iso(0, 0, 1, 1, 0), k = 1.95;
      c.setTransform(k, 0, 0, k, 62 - k * o[0], 68 - k * o[1]);
      const Y = { l: '#e0a922', r: '#b8861a', t: '#f6c93c', plain: true }, Yd = { l: '#c8941c', r: '#9e7114', t: '#e8b52e', plain: true };
      const K = { l: '#2e2e34', r: '#222227', t: '#45454c', plain: true }, G = { l: '#9fd3ea', r: '#7fb6d0', t: null, plain: true };
      const B = (u0, v0, u1, v1, z, h, col) => box(c, 0, 0, z / STEP, u0, v0, u1, v1, h, col);
      c.fillStyle = 'rgba(0,0,0,0.28)'; { const s0 = iso(0, 0, 1.05, 1.1, 0); c.beginPath(); c.ellipse(s0[0], s0[1], 30, 11, 0, 0, Math.PI * 2); c.fill(); }
      B(0.42, 0.45, 0.68, 1.45, 0, 7, K);                    // cingolo dietro
      B(0.68, 0.5, 1.32, 1.35, 3, 9, Y);                     // corpo
      B(0.7, 0.52, 1.25, 0.92, 12, 10, G);                   // cabina di vetro
      aline(c, iso(0, 0, 0.7, 0.92, 12 / STEP), iso(0, 0, 0.7, 0.92, 22 / STEP), '#b8861a', 1, 1.2);   // montanti
      aline(c, iso(0, 0, 1.25, 0.92, 12 / STEP), iso(0, 0, 1.25, 0.92, 22 / STEP), '#8a6512', 1, 1.2);
      aline(c, iso(0, 0, 1.25, 0.52, 12 / STEP), iso(0, 0, 1.25, 0.52, 22 / STEP), '#8a6512', 1, 1.2);
      B(0.66, 0.48, 1.29, 0.96, 22, 2.5, Yd);                // tetto della cabina
      B(1.12, 1.1, 1.19, 1.17, 12, 8, K);                    // marmitta
      B(1.32, 0.45, 1.58, 1.45, 0, 7, K);                    // cingolo davanti
      for (let i = 0; i < 4; i++) {                          // ruote del cingolo sul fianco
        const p = iso(0, 0, 1.58, 0.6 + i * 0.25, 3 / STEP);
        c.fillStyle = '#5a5a62'; c.beginPath(); c.ellipse(p[0], p[1], 3.2, 2.4, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#8a8a92'; c.beginPath(); c.ellipse(p[0], p[1], 1.3, 1, 0, 0, Math.PI * 2); c.fill();
      }
      B(0.55, 1.36, 0.6, 1.5, 4, 3, K); B(1.4, 1.36, 1.45, 1.5, 4, 3, K);   // bracci della lama
      B(0.3, 1.5, 1.7, 1.62, 0, 10, Yd);                     // lama
      aline(c, iso(0, 0, 0.3, 1.62, 0.4 / STEP), iso(0, 0, 1.7, 1.62, 0.4 / STEP), '#5a5a62', 1, 1.6);   // filo d'acciaio della lama
    });
  } finally { [DETAIL, FINE] = keep; }
}
