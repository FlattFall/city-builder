// ---------- Treni (richiesta dell'utente del 05/12; disegni approvati con tools/dev/train-proposal.js) ----------
// 4 locomotive dalla più lenta alla più veloce, vagoni merci e passeggeri da attaccare come si vuole,
// stazione e deposito dei treni (da lì escono i treni nuovi e lì si cambiano), via del tram con le fermate.
// Qui: dati, disegni (binari elettrificati, via del tram, ponti, vagoni, stazione, deposito), simulazione e
// finestra del deposito.

// locomotive: velocità (tile/s come le auto: strada = 1), quanti vagoni tira al massimo, costo
const LOCOS = {
  steam:     { name: 'Locomotiva a vapore',  speed: 1.2, wagons: 4, cost: 4000,  year: 1900, kmh: 60 },
  tram:      { name: 'Tram',                 speed: 1.6, wagons: 3, cost: 7000,  year: 1990, kmh: 80, wire: true, tram: true },   // sulla sua via con i fili
  // pair = locomotiva anche in coda (09/12, l'utente: i treni moderni vanno avanti e indietro sullo stesso binario, al ritorno
  // davanti c'è sempre una locomotiva e non un vagone spinto)
  diesel:    { name: 'Locomotiva diesel',    speed: 2.4, wagons: 6, cost: 12000, year: 1960, kmh: 120, pair: true },
  highspeed: { name: 'Alta velocità',        speed: 4.0, wagons: 8, cost: 30000, year: 2000, kmh: 300, wire: true, pair: true },
};
// vagoni: merci (cosa portano e quanto) e passeggeri (posti)
const WAGONS = {
  boxcar:    { name: 'Carro coperto',      kind: 'freight', cap: 30, cargo: 'Merci in casse (cibo, mobili, vestiti)', cost: 800 },
  hopper:    { name: 'Carro tramoggia',    kind: 'freight', cap: 40, cargo: 'Grano, patate, carbone', cost: 900 },
  tank:      { name: 'Carro cisterna',     kind: 'freight', cap: 40, cargo: 'Petrolio, benzina, gasolio, latte', cost: 1100 },
  logs:      { name: 'Pianale per tronchi', kind: 'freight', cap: 30, cargo: 'Tronchi, assi, pannelli', cost: 700 },
  container: { name: 'Pianale container',  kind: 'freight', cap: 35, cargo: 'Tutte le merci (porto)', cost: 1200 },
  coachOld:  { name: 'Carrozza classica',  kind: 'pass', cap: 40, cost: 1000 },
  coach:     { name: 'Carrozza moderna',   kind: 'pass', cap: 60, cost: 1600 },
  coachHs:   { name: 'Carrozza alta velocità', kind: 'pass', cap: 50, cost: 2400, only: 'highspeed' },
  tramMid:   { name: 'Modulo del tram',    kind: 'pass', cap: 45, cost: 1500, only: 'tram' },
};
const CAR_LEN = 0.9, CAR_GAP = 0.08;
const CAR_AS = 1.95, CAR_WS = 1.25;   // i pezzi sono descritti piccoli (a ±0.23, w ±0.11): qui si allungano a un vagone di quasi un tile   // lunghezza di un vagone in tile e spazio tra due vagoni

// Un vagone o una locomotiva centrato in (mx, my) alla quota h, che va verso DIRS[d].
// Pezzi descritti lungo la marcia (a: -0.23 dietro, +0.23 davanti) e di lato (w); si disegnano
// dal più lontano dallo schermo al più vicino.
function drawRailcar(c, mx, my, h, d, type, opt = {}) {
  const f = DIRS[d], sd = [-f.dy, f.dx];
  // in salita o in discesa (rampe e ponti): il vagone si inclina come i binari. La quota di ogni punto cresce
  // con quanto sta avanti lungo i binari (opt.slope = livelli a tile verso il muso); i pezzi sono prismi inclinati
  // (tiltBox), di lato restano dritti. Prima un taglio di tutto il disegno storceva anche i musi e i fianchi.
  const slope = opt.slope || 0, tilt = a => slope * a * CAR_AS * STEP;
  const R = (a0, a1, w0, w1) => {
    const us = [], vs = [];
    for (const a of [a0 * CAR_AS, a1 * CAR_AS]) for (const w of [w0 * CAR_WS, w1 * CAR_WS]) { us.push(mx + f.dx * a + sd[0] * w); vs.push(my + f.dy * a + sd[1] * w); }
    return [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)];
  };
  // rotazione rigida (slopeRot, vehicles.js): gli spigoli girano con il vagone, niente taglio (09/12, l'utente: "deforme")
  const rot = slopeRot(slope);
  const LP = rot ? (a, w, z) => {
    const A = a * CAR_AS, a2 = A * rot.c - z / SLOPE_LZ * rot.s, z2 = A * SLOPE_LZ * rot.s + z * rot.c;
    return iso(0, 0, mx + f.dx * a2 + sd[0] * w * CAR_WS, my + f.dy * a2 + sd[1] * w * CAR_WS, h + z2 / STEP);
  } : (a, w, z) => iso(0, 0, mx + f.dx * a * CAR_AS + sd[0] * w * CAR_WS, my + f.dy * a * CAR_AS + sd[1] * w * CAR_WS, h + z / STEP);
  const toward = f.dx + f.dy > 0;              // il davanti guarda lo schermo
  const nearW = (sd[0] + sd[1]) > 0 ? 1 : -1;   // il fianco che guarda lo schermo
  const parts = [];
  const P = (a0, a1, w0, w1, z0, hp, col, after) => parts.push({ a0, a1, w0, w1, z0, hp, col, after });
  const W = 0.11;
  // ombra: l'impronta del vagone sui binari, un po' spostata e sfumata ai bordi (prima era un ovale)
  const Q = (pts, col) => poly(c, pts.map(([a, w, z]) => LP(a, w, z)), col);
  if (DETAIL && !opt.noShadow) {
    const L0 = opt.shadowLen || 0.25;
    for (const [g, al] of [[0.05, 0.12], [0.02, 0.16], [-0.01, 0.2]]) {
      const pts = [[-L0 - g, -W - g], [L0 + g, -W - g], [L0 + g, W + g], [-L0 - g, W + g]].map(([a, w]) => LP(a + 0.015, w + 0.04 * nearW, 0));
      c.fillStyle = `rgba(0,0,0,${al})`; c.beginPath(); pts.forEach((q, k) => k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill();
    }
  }
  const dark = { l: '#2b2b30', r: '#1e1e22', t: '#3a3a40' };
  const bogie = a => P(a - 0.07, a + 0.07, -W * 0.8, W * 0.8, 0, 1.6, dark, () => {
    if (!DETAIL) return;   // ruote sul fianco che si vede
    for (const k of [-0.04, 0.04]) { const p = LP(a + k, nearW * W * 0.82, 1.2); c.fillStyle = '#9aa1aa'; c.beginPath(); c.arc(p[0], p[1], 0.9, 0, Math.PI * 2); c.fill(); }
  });
  const win = (a0, a1, z0, z1, n, col = '#bfe3f2', frame) => () => {   // finestrini sui due fianchi (si vede quello vicino)
    if (!DETAIL) return;
    const w = nearW * (W + 0.002);
    for (let i = 0; i < n; i++) {
      const s0 = a0 + (a1 - a0) * (i + 0.15) / n, s1 = a0 + (a1 - a0) * (i + 0.85) / n;
      poly(c, [LP(s0, w, z0), LP(s1, w, z0), LP(s1, w, z1), LP(s0, w, z1)], col);
      if (frame) { c.strokeStyle = frame; c.lineWidth = 0.35; c.beginPath(); const q = [LP(s0, w, z0), LP(s1, w, z0), LP(s1, w, z1), LP(s0, w, z1)]; q.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.stroke(); }
    }
  };
  const band = (a0, a1, z0, z1, col) => () => { const w = nearW * (W + 0.003); poly(c, [LP(a0, w, z0), LP(a1, w, z0), LP(a1, w, z1), LP(a0, w, z1)], col); };
  const front = (a, z0, z1, col, w0 = -0.06, w1 = 0.06) => () => {   // vetro davanti (solo se il muso guarda lo schermo)
    if (!toward || !DETAIL) return;
    poly(c, [LP(a, w0, z0), LP(a, w1, z0), LP(a, w1, z1), LP(a, w0, z1)], col);
  };
  const all = (...fs) => () => fs.forEach(fn => fn && fn());
  const rear = (a, fn) => () => { if (toward || !DETAIL) return; fn(a); };   // faccia dietro (si vede solo se il muso è lontano)
  bogie(-0.14); bogie(0.14);
  for (const p of parts) p.under = true;   // carrelli sempre per primi: sono sotto la cassa (prima in due direzioni passavano sopra)
  switch (type) {
    case 'steam': {   // locomotiva a vapore: telaio rosso, caldaia nera, cabina bordeaux, camino che fuma, duomo d'ottone
      P(-0.24, 0.24, -W, W, 1.6, 1.4, { l: '#b3302a', r: '#8a2420', t: '#c9453a' });
      P(-0.06, 0.2, -0.075, 0.075, 3, 5.6, { l: '#2e3036', r: '#1f2024', t: '#3d4048' }, () => {
        if (!DETAIL) return;   // fasce d'ottone sulla caldaia
        for (const a of [0.0, 0.1]) { const w = nearW * 0.078; aline(c, LP(a, w, 3), LP(a, w, 8.6), '#c9a03a', 0.6, 0.9); }
      });
      P(0.2, 0.245, -0.09, 0.09, 1.6, 4, { l: '#2e3036', r: '#1f2024', t: '#3d4048' });   // davanti della caldaia
      P(0.13, 0.18, -0.028, 0.028, 8.6, 4.4, { l: '#2b2b30', r: '#1e1e22', t: '#111114' }, () => { const p = LP(0.155, 0, 13.2); smokePuff(c, p[0], p[1], 0.3); });
      P(0.03, 0.08, -0.03, 0.03, 8.6, 1.6, { l: '#d9b04a', r: '#b08a30', t: '#f0cc6a' });
      P(-0.24, -0.06, -W, W, 3, 8.2, { l: '#7a2a2a', r: '#5c1f1f', t: '#2b2b30' }, all(win(-0.2, -0.09, 7, 9.6, 1, '#f2d98a'), band(-0.24, -0.06, 3, 3.8, '#c9a03a')));
      P(-0.25, -0.05, -W - 0.01, W + 0.01, 11.2, 0.8, { l: '#2b2b30', r: '#1e1e22', t: '#3a3a40' });
      P(0.24, 0.27, -0.07, 0.07, 1, 1.6, { l: '#b3302a', r: '#8a2420', t: '#c9453a' });   // spartineve
      break;
    }
    case 'diesel': {   // diesel europea: cassa rossa con la fascia grigia, cabine ai due capi, griglie, ventole e serbatoio
      const red = { l: '#b8262a', r: '#921d21', t: '#4a4f56' };
      P(-0.07, 0.07, -0.08, 0.08, 0.7, 1.7, { l: '#3a3a40', r: '#2b2b30', t: '#4a4a52' }); parts[parts.length - 1].under = true;   // serbatoio del gasolio
      P(-0.245, 0.245, -W, W, 2.4, 1.2, { l: '#2b2b30', r: '#1e1e22', t: '#3a3a40' });     // telaio
      P(-0.24, 0.24, -W, W, 3.6, 7.2, red, all(
        band(-0.24, 0.24, 3.6, 4.6, '#d6d9de'),                                             // fascia chiara in basso
        win(-0.225, -0.165, 7, 9.6, 1, '#bfe3f2', '#2b2b30'), win(0.165, 0.225, 7, 9.6, 1, '#bfe3f2', '#2b2b30'),
        () => { if (!DETAIL) return; const w = nearW * (W + 0.003);                           // griglie del motore
          for (const a of [-0.13, -0.07, 0.01, 0.07]) { Q([[a, w / CAR_WS * CAR_WS, 5.4], [a + 0.05, w, 5.4], [a + 0.05, w, 9.2], [a, w, 9.2]], '#6e1418');
            for (let z = 5.8; z < 9.2; z += 0.8) aline(c, LP(a + 0.004, w, z), LP(a + 0.046, w, z), '#a83034', 0.4, 0.8); } },
        () => { if (!DETAIL) return; const w = nearW * (W + 0.003);                           // porte delle cabine
          for (const a of [-0.16, 0.13]) Q([[a, w, 4.8], [a + 0.025, w, 4.8], [a + 0.025, w, 9.6], [a, w, 9.6]], '#7a181c'); },
        () => { if (!toward || !DETAIL) return;                                              // muso: vetri, fari, strisce gialle e nere
          const a = 0.243;
          Q([[a, -0.085, 7.2], [a, -0.008, 7.2], [a, -0.008, 9.8], [a, -0.085, 9.8]], '#bfe3f2');
          Q([[a, 0.008, 7.2], [a, 0.085, 7.2], [a, 0.085, 9.8], [a, 0.008, 9.8]], '#bfe3f2');
          for (let k = 0; k < 5; k++) Q([[a, -W + k * 0.044, 3.8], [a, -W + k * 0.044 + 0.022, 3.8], [a, -W + k * 0.044 + 0.022, 5.6], [a, -W + k * 0.044, 5.6]], '#f2c230');
          for (const w of [-0.07, 0.07]) { const q = LP(a, w, 6.2); c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(q[0], q[1], 0.7, 0, Math.PI * 2); c.fill(); }
        },
        rear(-0.243, a => {                                                                  // l'altra cabina: vetri, strisce e fanali rossi
          Q([[a, -0.085, 7.2], [a, -0.008, 7.2], [a, -0.008, 9.8], [a, -0.085, 9.8]], '#bfe3f2');
          Q([[a, 0.008, 7.2], [a, 0.085, 7.2], [a, 0.085, 9.8], [a, 0.008, 9.8]], '#bfe3f2');
          for (let k = 0; k < 5; k++) Q([[a, -W + k * 0.044, 3.8], [a, -W + k * 0.044 + 0.022, 3.8], [a, -W + k * 0.044 + 0.022, 5.6], [a, -W + k * 0.044, 5.6]], '#f2c230');
          for (const w of [-0.07, 0.07]) { const q = LP(a, w, 6.2); c.fillStyle = '#ff4040'; c.beginPath(); c.arc(q[0], q[1], 0.6, 0, Math.PI * 2); c.fill(); }
        })));
      P(-0.235, 0.235, -0.095, 0.095, 10.8, 0.9, { l: '#5a5e66', r: '#4a4f56', t: '#6a7078' }, () => {   // tetto con le ventole
        if (!DETAIL) return;
        for (const a of [-0.08, 0, 0.08]) { const q = LP(a, 0, 11.7); c.fillStyle = '#2b2b30'; c.beginPath(); c.ellipse(q[0], q[1], 2.4, 1.2, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#8a9098'; c.lineWidth = 0.4; c.stroke(); }
      });
      P(-0.03, 0.01, -0.02, 0.02, 11.7, 1.6, { l: '#2b2b30', r: '#1e1e22', t: '#111114' }, () => { const q = LP(-0.01, 0, 13.3); smokePuff(c, q[0], q[1], 0.15); });
      break;
    }
    case 'tram': case 'tramMid': {   // tram moderno a pianale ribassato: bianco, fascia rossa, vetrate grandi, pantografo sul filo
      const mid = type === 'tramMid', nose = !mid;
      const wh = { l: '#f4f5f7', r: '#d2d6dc', t: '#c3c8ce' };
      P(nose ? -0.24 : -0.24, nose ? 0.17 : 0.24, -W, W, 1.6, 8.6, wh, all(
        band(-0.24, nose ? 0.17 : 0.24, 1.6, 3, '#c8102e'),
        rear(-0.243, a => {   // dietro: soffietto verso il modulo dopo (vetro scuro largo)
          Q([[a, -0.07, 3.6], [a, 0.07, 3.6], [a, 0.07, 9.2], [a, -0.07, 9.2]], '#3a4a5a');
          Q([[a, -W, 1.6], [a, W, 1.6], [a, W, 3], [a, -W, 3]], '#c8102e'); }),
        () => { if (!mid || !toward || !DETAIL) return; const a = 0.243;   // modulo di mezzo: soffietto anche davanti
          Q([[a, -0.07, 3.6], [a, 0.07, 3.6], [a, 0.07, 9.2], [a, -0.07, 9.2]], '#3a4a5a');
          Q([[a, -W, 1.6], [a, W, 1.6], [a, W, 3], [a, -W, 3]], '#c8102e'); },
        win(-0.22, nose ? 0.15 : 0.22, 3.8, 8.6, mid ? 4 : 3, '#2a3a4a'),
        () => { if (!DETAIL) return; const w = nearW * (W + 0.004);   // porte doppie
          for (const a of mid ? [-0.02] : [-0.06]) { Q([[a, w, 1.8], [a + 0.06, w, 1.8], [a + 0.06, w, 8.4], [a, w, 8.4]], '#3a4a5a'); aline(c, LP(a + 0.03, w, 1.8), LP(a + 0.03, w, 8.4), '#d2d6dc', 0.4, 1); } }));
      if (nose) {   // muso arrotondato: due scalini e il vetro inclinato
        P(0.17, 0.215, -0.1, 0.1, 1.6, 8, wh, band(0.17, 0.215, 1.6, 3, '#c8102e'));
        P(0.215, 0.245, -0.075, 0.075, 1.6, 6.6, wh, () => {
          if (!toward || !DETAIL) return;
          Q([[0.245, -0.07, 3.6], [0.245, 0.07, 3.6], [0.245, 0.07, 6.4], [0.245, -0.07, 6.4]], '#2a3a4a');
          Q([[0.245, -0.075, 1.6], [0.245, 0.075, 1.6], [0.245, 0.075, 2.8], [0.245, -0.075, 2.8]], '#c8102e');
          for (const w of [-0.05, 0.05]) { const q = LP(0.245, w, 3.2); c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(q[0], q[1], 0.55, 0, Math.PI * 2); c.fill(); }
        });
      }
      P(-0.12, 0.08, -0.06, 0.06, 10.2, 1.4, { l: '#c8102e', r: '#9c0c24', t: '#d83a52' });   // apparecchi sul tetto
      if (nose) P(-0.02, 0.02, -0.02, 0.02, 11.6, 0.1, null, () => {   // pantografo fino al filo (z 18)
        if (!DETAIL) return;
        const q = (a, z) => LP(a, 0, z);
        c.strokeStyle = '#3a3a40'; c.lineWidth = 0.6;
        c.beginPath(); c.moveTo(...q(-0.06, 11.6)); c.lineTo(...q(0.02, 15)); c.lineTo(...q(-0.04, 17.8)); c.stroke();
        c.lineWidth = 0.9; c.beginPath(); c.moveTo(...LP(-0.04, -0.05, 17.9)); c.lineTo(...LP(-0.04, 0.05, 17.9)); c.stroke();
      });
      break;
    }
    case 'highspeed': {   // alta velocità come il Frecciarossa: rosso sopra, grigio argento sotto, fascia nera dei finestrini, muso lungo
      const H = 9.6, Lw = 0.45;
      P(-0.245, 0.3, -W, W, 1.2, 1.2, { l: '#2b2b30', r: '#1e1e22', t: '#3a3a40' }, null);
      P(-0.24, 0.04, -W, W, 2.4, H - 2.4, { l: '#c8102e', r: '#9c0c24', t: '#b8bec6' }, all(
        band(-0.24, 0.04, 2.4, 4.6, '#b8bec6'), band(-0.24, 0.04, 6.2, 7.8, '#1e2228'),
        () => { if (!DETAIL) return; const w = nearW * (W + 0.004); aline(c, LP(-0.24, w, 4.6), LP(0.04, w, 4.6), '#ffffff', 0.5, 0.9); }));
      // muso: lati e dorso inclinati verso la punta (a 0.3)
      P(0.04, 0.3, -W, W, 2.4, 0.2, null, () => {
        const sideC = '#b20d28', topC = '#d81c3a';
        const n = nearW;
        Q([[0.04, n * W, 2.4], [0.3, n * W * Lw, 2.4], [0.3, n * W * Lw, 3.6], [0.04, n * W, H]], sideC);
        Q([[0.04, n * W, 2.4], [0.3, n * W * Lw, 2.4], [0.3, n * W * Lw, 3.2], [0.04, n * W, 4.6]], '#b8bec6');   // argento sotto
        Q([[0.04, -W, H], [0.04, W, H], [0.3, W * Lw, 3.6], [0.3, -W * Lw, 3.6]], topC);                          // dorso
        Q([[0.06, -W * 0.9, H - 0.6], [0.06, W * 0.9, H - 0.6], [0.16, W * 0.72, 7.2], [0.16, -W * 0.72, 7.2]], '#1e2228');   // parabrezza
        if (toward) Q([[0.3, -W * Lw, 2.4], [0.3, W * Lw, 2.4], [0.3, W * Lw, 3.6], [0.3, -W * Lw, 3.6]], '#b8bec6');
        if (DETAIL) { const q = LP(0.26, n * W * 0.5, 3.4); c.fillStyle = '#fff6c8'; c.fillRect(q[0] - 0.7, q[1] - 0.4, 1.4, 0.8); }
      });
      P(-0.2, -0.04, -0.05, 0.05, H, 0.9, { l: '#7a8088', r: '#5f646b', t: '#8a9098' });   // copertura sul tetto
      P(-0.14, -0.1, -0.02, 0.02, H + 0.9, 0.1, null, () => {   // pantografo fino al filo
        if (!DETAIL) return;
        const q = (a, z) => LP(a, 0, z);
        c.strokeStyle = '#3a3a40'; c.lineWidth = 0.6;
        c.beginPath(); c.moveTo(...q(-0.18, H + 0.9)); c.lineTo(...q(-0.1, 14.5)); c.lineTo(...q(-0.16, 17.8)); c.stroke();
        c.lineWidth = 0.9; c.beginPath(); c.moveTo(...LP(-0.16, -0.05, 17.9)); c.lineTo(...LP(-0.16, 0.05, 17.9)); c.stroke();
      });
      break;
    }
    case 'boxcar': {   // carro coperto marrone con la porta scorrevole
      P(-0.23, 0.23, -W, W, 2.4, 8, { l: '#8b4a2e', r: '#6e3a24', t: '#9aa1aa' }, () => {
        if (!DETAIL) return;
        const w = nearW * (W + 0.003);
        poly(c, [LP(-0.06, w, 2.8), LP(0.06, w, 2.8), LP(0.06, w, 9.6), LP(-0.06, w, 9.6)], '#7a3f26');
        for (const a of [-0.18, -0.12, 0.12, 0.18]) aline(c, LP(a, w, 2.6), LP(a, w, 10.2), '#5a2e1a', 0.4, 0.7);
      });
      break;
    }
    case 'hopper': {   // tramoggia aperta con il carico (grano o carbone)
      P(-0.23, 0.23, -W, W, 2.4, 6.4, { l: '#5e7a52', r: '#4a6240', t: opt.coal ? '#2a2a2e' : '#e8c95a' }, () => {
        if (!DETAIL) return;
        const w = nearW * (W + 0.003);
        for (const a of [-0.11, 0, 0.11]) aline(c, LP(a, w, 2.6), LP(a, w, 8.6), '#3f5536', 0.5, 0.8);
      });
      break;
    }
    case 'tank': {   // cisterna argentata (due scatole per sembrare tonda) con il duomo
      P(-0.23, 0.23, -W, W, 2.4, 1.2, dark);
      P(-0.21, 0.21, -0.1, 0.1, 3.6, 3.8, { l: '#c3c8ce', r: '#9aa1aa', t: '#d6dbe0' });
      P(-0.21, 0.21, -0.075, 0.075, 7.4, 1.8, { l: '#d6dbe0', r: '#aab0b8', t: '#e6e9ee' }, band(-0.21, 0.21, 4.8, 5.6, '#e8a33a'));
      P(-0.03, 0.03, -0.03, 0.03, 9.2, 1.4, { l: '#9aa1aa', r: '#7a8088', t: '#c3c8ce' });
      break;
    }
    case 'logs': {   // pianale con i tronchi e i paletti
      P(-0.23, 0.23, -W, W, 2.4, 1.4, { l: '#6b4a2e', r: '#553a22', t: '#8a6a44' });
      for (const [w0, w1, z] of [[-0.09, -0.005, 3.8], [0.005, 0.09, 3.8], [-0.045, 0.045, 6.6]])
        P(-0.2, 0.2, w0, w1, z, 2.8, { l: '#9a6a3a', r: '#7a522c', t: '#c99a6a' });
      for (const a of [-0.19, 0.19]) for (const w of [-0.1, 0.1]) P(a - 0.01, a + 0.01, w - 0.01, w + 0.01, 3.8, 5.6, { l: '#5a3e24', r: '#4a321e', t: '#6b4a2e' });
      break;
    }
    case 'container': {   // pianale con il container colorato
      P(-0.23, 0.23, -W, W, 2.4, 1.4, { l: '#4a4f56', r: '#3a3f46', t: '#5f646b' });
      const C = opt.color || ['#2f6fb3', '#d23a30', '#3f8f4a', '#e8a33a'][(opt.seed || 0) % 4];
      P(-0.21, 0.21, -0.1, 0.1, 3.8, 7, { l: C, r: shade(C, -0.2), t: shade(C, 0.15) }, () => {
        if (!DETAIL) return;   // nervature
        const w = nearW * (0.1 + 0.003);
        for (let k = 1; k < 8; k++) { const a = -0.21 + 0.42 * k / 8; aline(c, LP(a, w, 4), LP(a, w, 10.6), shade(C, -0.3), 0.35, 0.6); }
      });
      break;
    }
    case 'coachOld': {   // carrozza classica verde con la fascia crema
      P(-0.23, 0.23, -W, W, 2.4, 8, { l: '#2f6a3a', r: '#24522c', t: '#7a8088' }, all(band(-0.23, 0.23, 6, 9, '#efe4c4'), win(-0.2, 0.2, 6.4, 8.8, 4, '#3a4a5a')));
      P(-0.22, 0.22, -0.09, 0.09, 10.4, 1.1, { l: '#6a7078', r: '#555a62', t: '#8a9098' });
      break;
    }
    case 'coach': {   // carrozza moderna bianca e blu con i finestrini larghi
      P(-0.23, 0.23, -W, W, 2.4, 8.6, { l: '#eef0f3', r: '#c9ced6', t: '#b8bec6' }, all(band(-0.23, 0.23, 3, 4.4, '#2f5fb8'), win(-0.2, 0.2, 6.4, 9.4, 3, '#2a3a4a'), band(-0.03, 0.03, 2.6, 9.4, '#9aa1aa')));
      break;
    }
    case 'coachHs': {   // carrozza dell'alta velocità: stessa livrea della motrice
      P(-0.245, 0.245, -W, W, 1.2, 1.2, { l: '#2b2b30', r: '#1e1e22', t: '#3a3a40' });
      P(-0.24, 0.24, -W, W, 2.4, 7.2, { l: '#c8102e', r: '#9c0c24', t: '#b8bec6' }, all(
        band(-0.24, 0.24, 2.4, 4.6, '#b8bec6'), band(-0.22, 0.22, 6.2, 7.8, '#1e2228'),
        () => { if (!DETAIL) return; const w = nearW * (W + 0.004); aline(c, LP(-0.24, w, 4.6), LP(0.24, w, 4.6), '#ffffff', 0.5, 0.9);
          for (const a of [-0.2, 0.17]) Q([[a, w, 2.6], [a + 0.03, w, 2.6], [a + 0.03, w, 8], [a, w, 8]], '#8a0a20'); }));
      break;
    }
  }
  // dal più lontano: lungo la marcia secondo dove guarda il muso, poi dal basso in alto
  const key = p => (toward ? (p.a0 + p.a1) : -(p.a0 + p.a1)) * 10 + p.z0 * 0.01;
  parts.sort((p, q) => {
    if (p.under !== q.under) return p.under ? -1 : 1;
    const sa = toward ? p.a1 <= q.a0 : p.a0 >= q.a1, sb = toward ? q.a1 <= p.a0 : q.a0 >= p.a1;
    if (sa && !sb) return -1; if (sb && !sa) return 1;
    if (p.z0 + p.hp <= q.z0 + 0.01) return -1; if (q.z0 + q.hp <= p.z0 + 0.01) return 1;
    return key(p) - key(q);
  });
  // prisma inclinato: le facce che guardano lo schermo (normale +x = colore r, +y = colore l) e il tetto
  const tiltBox = p => {
    const z1 = p.z0 + p.hp, col = p.col;
    const face = (pts, n) => { poly(c, pts, n[0] === 1 ? col.r : col.l); };
    const wS = nearW > 0 ? p.w1 : p.w0, aE = toward ? p.a1 : p.a0;
    face([LP(p.a0, wS, p.z0), LP(p.a1, wS, p.z0), LP(p.a1, wS, z1), LP(p.a0, wS, z1)], [sd[0] * nearW, sd[1] * nearW]);
    face([LP(aE, p.w0, p.z0), LP(aE, p.w1, p.z0), LP(aE, p.w1, z1), LP(aE, p.w0, z1)], toward ? [f.dx, f.dy] : [-f.dx, -f.dy]);
    if (col.t) poly(c, [LP(p.a0, p.w0, z1), LP(p.a1, p.w0, z1), LP(p.a1, p.w1, z1), LP(p.a0, p.w1, z1)], col.t);
    if (DETAIL) {   // contorno come box()
      aline(c, LP(p.a0, wS, p.z0), LP(p.a1, wS, p.z0), '#000000', 0.45);
      aline(c, LP(aE, p.w0, p.z0), LP(aE, p.w1, p.z0), '#000000', 0.45);
      aline(c, LP(aE, wS, p.z0), LP(aE, wS, z1), '#ffffff', 0.35);
    }
  };
  for (const p of parts) {
    const rc = R(p.a0, p.a1, p.w0, p.w1);
    if (p.col && slope) tiltBox(p);
    else if (p.col) box(c, 0, 0, h + p.z0 / STEP, rc[0], rc[1], rc[2], rc[3], p.hp, Object.assign({ plain: true }, p.col));
    if (p.after) p.after();
  }
}

// Un treno intero su un binario dritto: cars = ['steam', 'boxcar', ...], la locomotiva per prima.
// (x0, y0) = centro della locomotiva, d = direzione di marcia.
function drawTrainLine(c, x0, y0, h, d, cars, opt = {}) {
  const f = DIRS[d], step = CAR_LEN + CAR_GAP;
  const list = cars.map((t, i) => ({ t, mx: x0 - f.dx * step * i, my: y0 - f.dy * step * i, i }));
  // dal più lontano al più vicino allo schermo
  list.sort((a, b) => (a.mx + a.my) - (b.mx + b.my));
  for (const k of list) {
    const o = opt[k.i] || {};
    drawRailcar(c, k.mx, k.my, h, o.rev ? (d + 2) & 3 : d, k.t, Object.assign({ seed: k.i }, o));
  }
  // ganci tra un vagone e l'altro
}

// binari dritti disegnati a terra (traversine e rotaie) lungo u (along = 'u') o v
function drawRailStrip(c, x0, y0, n, along, h = 0) {
  for (let i = 0; i < n; i++) {
    const tx = along === 'u' ? x0 + i : x0, ty = along === 'u' ? y0 : y0 + i;
    poly(c, [iso(tx, ty, 0, 0, h), iso(tx, ty, 1, 0, h), iso(tx, ty, 1, 1, h), iso(tx, ty, 0, 1, h)], '#8a8478');   // massicciata
    for (let k = 0; k < 4; k++) {   // traversine
      const s = (k + 0.5) / 4;
      const a = along === 'u' ? [s, 0.28] : [0.28, s], b = along === 'u' ? [s, 0.72] : [0.72, s];
      aline(c, iso(tx, ty, a[0], a[1], h), iso(tx, ty, b[0], b[1], h), '#6b4a2e', 2.2, 1);
    }
    for (const w of [0.38, 0.62]) {   // rotaie
      const a = along === 'u' ? [0, w] : [w, 0], b = along === 'u' ? [1, w] : [w, 1];
      aline(c, iso(tx, ty, a[0], a[1], h), iso(tx, ty, b[0], b[1], h), '#c3c8ce', 1, 1);
    }
  }
}

// ---- Stazione (4x2): edificio dietro con l'orologio, marciapiede davanti; il binario passa fuori, lungo il lato davanti ----
function drawTrainStation(c, ax, ay, base, r) { withRotRect(4, 2, () => drawTrainStation42(c, ax, ay, base, r)); }
function drawTrainStation42(c, ax, ay, base, r) {
  const P = (u, v, z) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base + z / STEP); };
  groundPoly(c, ax, ay, base, r, [[0, 0], [4, 0], [4, 1.05], [0, 1.05]], '#b9b2a2');   // piazzale davanti all'ingresso (dietro)
  const wall = { l: '#e8d8b4', r: '#cbb894', t: '#8a5a3a' };
  const win = (f, list, z0, z1) => list.map(a => ({ face: f, a, b: a + 0.18, z0, z1, color: '#9fd3e8' }));
  const z0 = 0;
  drawParts2(c, ax, ay, base, r, [
    // marciapiede rialzato con la riga gialla verso il binario
    { box: [0.03, 1.0, 3.97, 1.98], h: 2.4, col: { l: '#b8b2a6', r: '#9a9488', t: '#cfc9bd', plain: true }, after() {
      if (!DETAIL) return;
      aline(c, P(0.03, 1.88, 2.4), P(3.97, 1.88, 2.4), '#f2d23c', 0.9, 1);
      for (let k = 1; k < 8; k++) aline(c, P(k / 2, 1.0, 2.4), P(k / 2, 1.98, 2.4), '#bdb7ab', 0.4, 0.8);
    } },
    // edificio della stazione: corpo centrale più alto con l'orologio, due ali
    { group: [
      { box: [1.3, 0.12, 2.7, 0.95], h: 20, z: z0, col: wall, roof: { rh: 7, back: '#7a4a2e', roof: '#9a5a3a', gable: wall.l }, doors: [
        { face: '+v', a: 1.85, b: 2.15, z1: 9, color: '#5a3d2b' }, ...win('+v', [1.45, 2.37], 3, 9), ...win('+v', [1.5, 1.85, 2.2], 12, 17),
        { face: '-v', a: 1.85, b: 2.15, z1: 9, color: '#5a3d2b' }, ...win('-v', [1.45, 2.37], 3, 9), ...win('-v', [1.5, 1.85, 2.2], 12, 17),
        ...win('+u', [0.3, 0.6], 4, 9), ...win('-u', [0.3, 0.6], 4, 9)],
        after() {
          if (!DETAIL) return;   // orologio sul timpano verso il binario o verso il piazzale (quello che si vede)
          for (const [v, nv] of [[0.95, 1], [0.12, -1]]) {
            const n = rotVec(0, nv, r); if (!((n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0))) continue;
            const p = P(2, v, 23.5);
            c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p[0], p[1], 2.4, 0, Math.PI * 2); c.fill();
            c.strokeStyle = '#2b2b30'; c.lineWidth = 0.6; c.stroke();
            c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0], p[1] - 1.6); c.moveTo(p[0], p[1]); c.lineTo(p[0] + 1.1, p[1] + 0.4); c.stroke();
          }
        } },
    ] },
    { box: [0.2, 0.18, 1.3, 0.92], h: 13, col: wall, roof: { rh: 5, back: '#7a4a2e', roof: '#9a5a3a', gable: wall.l }, doors: [
      ...win('+v', [0.35, 0.65, 0.95], 4, 10), ...win('-v', [0.35, 0.65, 0.95], 4, 10), ...win('-u', [0.3, 0.55], 4, 10), ...win('+u', [0.3, 0.55], 4, 10)] },
    { box: [2.7, 0.18, 3.8, 0.92], h: 13, col: wall, roof: { rh: 5, back: '#7a4a2e', roof: '#9a5a3a', gable: wall.l }, doors: [
      ...win('+v', [2.85, 3.15, 3.45], 4, 10), ...win('-v', [2.85, 3.15, 3.45], 4, 10), ...win('+u', [0.3, 0.55], 4, 10), ...win('-u', [0.3, 0.55], 4, 10)] },
    // lampioni sul marciapiede (la pensilina verde copriva l'edificio: tolta su richiesta dell'utente)
    ...[0.5, 1.5, 2.5, 3.5].map(u => ({ box: [u - 0.02, 1.6, u + 0.02, 1.64], h: 9, z: 2.4, col: { l: '#4a4f56', r: '#3a3f46', t: '#5a5e66', plain: true }, after() {
      if (!DETAIL) return; const p = P(u, 1.62, 11.8); c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(p[0], p[1], 1.1, 0, Math.PI * 2); c.fill(); } })),
    // panchine
    { box: [0.9, 1.3, 1.15, 1.38], h: 2, z: 2.4, col: { l: '#8a5a32', r: '#6b4424', t: '#a06a3a', plain: true } },
    { box: [2.85, 1.3, 3.1, 1.38], h: 2, z: 2.4, col: { l: '#8a5a32', r: '#6b4424', t: '#a06a3a', plain: true } },
  ]);
}

// ---- Fermata del tram (1x1): banchina con la pensilina e la palina, girata verso la via del tram ----
function drawTramStop(c, x, y, base, r) {
  const R1 = (u, v) => rotUV(u * 2, v * 2, r).map(k => k / 2);   // come drawParts2 con one = true
  drawParts2(c, x, y, base, r, [
    { box: [0.05, 0.45, 0.95, 0.95], h: 2, col: { l: '#b8b2a6', r: '#9a9488', t: '#cfc9bd', plain: true }, after() {
      if (DETAIL) { const P = (u, v) => { const p = R1(u, v); return iso(x, y, p[0], p[1], base + 2 / STEP); }; aline(c, P(0.05, 0.9), P(0.95, 0.9), '#f2d23c', 0.8, 1); }
    } },
    { group: [
      ...[[0.2, 0.5], [0.8, 0.5]].map(([u, v]) => ({ box: [u - 0.02, v - 0.02, u + 0.02, v + 0.02], h: 10, z: 2, col: { l: '#6a7078', r: '#555a62', t: '#8a9098', plain: true } })),
      { box: [0.18, 0.47, 0.82, 0.5], h: 7, z: 3, col: { l: 'rgba(170,215,235,0.55)', r: 'rgba(140,190,215,0.55)', t: '#9fd3e8', plain: true } },
      { box: [0.3, 0.55, 0.7, 0.62], h: 1, z: 4, col: { l: '#8a5a32', r: '#6b4424', t: '#a06a3a', plain: true } },
      { box: [0.12, 0.42, 0.88, 0.8], h: 1.2, z: 12, col: { l: '#c8102e', r: '#9c0c24', t: '#e0e4ea', plain: true } },
    ] },
    { box: [0.86, 0.82, 0.9, 0.86], h: 13, z: 2, col: { l: '#4a4f56', r: '#3a3f46', t: '#5a5e66', plain: true }, after() {
      if (!DETAIL) return; const p = R1(0.88, 0.84), q = iso(x, y, p[0], p[1], base + 15 / STEP);
      c.fillStyle = '#c8102e'; c.beginPath(); c.arc(q[0], q[1], 2, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 3px monospace'; c.textAlign = 'center'; c.fillText('T', q[0], q[1] + 1.1);
    } },
  ], true);
}

// ---- Deposito dei treni (3x3): rimessa di mattoni con due binari, serbatoio dell'acqua, ufficio ----
function drawTrainDepot(c, ax, ay, base, r, cars) { withRotSize(3, () => drawTrainDepot3(c, ax, ay, base, r, cars)); }
function drawTrainDepot3(c, ax, ay, base, r, cars) {
  const P = (u, v, z) => { const p = rotUV(u, v, r); return iso(ax, ay, p[0], p[1], base + z / STEP); };
  groundPoly(c, ax, ay, base, r, [[0.05, 0.05], [2.95, 0.05], [2.95, 2.95], [0.05, 2.95]], '#9a9488');
  // due binari dalla rimessa verso il davanti, che si uniscono in uno all'uscita (u = 1.5)
  const track = (pts) => { for (const w of [-0.12, 0.12]) groundLine(c, ax, ay, base, r, pts.map(([u, v]) => [u + w, v]), '#c3c8ce', 1); };
  for (let v = 1.5; v < 3; v += 0.25) for (const u of [0.9, 1.5]) groundLine(c, ax, ay, base, r, [[u - 0.2, v], [u + 0.2, v]], '#6b4a2e', 2);
  track([[0.9, 1.2], [0.9, 2.2], [1.5, 2.8], [1.5, 3]]); track([[1.5, 1.2], [1.5, 3]]);
  const brick = { l: '#a8503a', r: '#86402e', t: '#5a5e66' };
  drawParts2(c, ax, ay, base, r, [
    // rimessa con due portoni ad arco (uno aperto con il muso della locomotiva) e il tetto a capriata
    { box: [0.45, 0.1, 1.95, 1.2], h: 18, col: brick, roof: { rh: 6, back: '#4a4f56', roof: '#5f646b', gable: brick.l }, doors: [
      { face: '+v', a: 0.66, b: 1.14, z1: 13, color: '#1e1e22' }, { face: '+v', a: 1.26, b: 1.74, z1: 13, color: '#6b4424' },
      ...[0.3, 0.6, 0.9].map(a => ({ face: '+u', a, b: a + 0.16, z0: 6, z1: 12, color: '#9fd3e8' })),
      ...[0.3, 0.6, 0.9].map(a => ({ face: '-u', a, b: a + 0.16, z0: 6, z1: 12, color: '#9fd3e8' }))],
      after() {
        if (!DETAIL) return;   // archi bianchi sopra i portoni e la scritta "DEPOSITO" (una striscia)
        const n = rotVec(0, 1, r); if (!((n[0] === 0 && n[1] === 1) || (n[0] === 1 && n[1] === 0))) return;
        for (const a of [0.9, 1.5]) { c.strokeStyle = '#efe4c4'; c.lineWidth = 0.8; c.beginPath(); for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI, p = P(a - Math.cos(t) * 0.24, 1.2, 13 + Math.sin(t) * 2.6); k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } c.stroke(); }
        poly(c, [P(0.6, 1.2, 15.6), P(1.8, 1.2, 15.6), P(1.8, 1.2, 17.4), P(0.6, 1.2, 17.4)], '#efe4c4');
      } },
    // locomotiva appena uscita dal portone aperto
    { box: [0.78, 1.22, 1.02, 2.12], h: 12, draw() {
      const p = rotUV(0.9, 1.68, r), dv = rotVec(0, 1, r);
      drawRailcar(c, ax + p[0], ay + p[1], base, DIRS.findIndex(D => D.dx === dv[0] && D.dy === dv[1]), (cars && cars[0]) || 'diesel');
    } },
    // serbatoio dell'acqua su quattro gambe (per le locomotive a vapore)
    { group: [
      ...[[2.25, 0.35], [2.65, 0.35], [2.25, 0.75], [2.65, 0.75]].map(([u, v]) => ({ box: [u - 0.03, v - 0.03, u + 0.03, v + 0.03], h: 12, col: { l: '#6b4a2e', r: '#553a22', t: '#7a5a3a', plain: true } })),
      { box: [2.15, 0.25, 2.75, 0.85], h: 9, z: 12, cyl: true, col: { l: '#7a5a3a', r: '#5a3e24', t: '#3a3a40' } },
    ] },
    // ufficio del capo deposito
    { box: [2.2, 1.3, 2.85, 1.85], h: 10, col: { l: '#e8d8b4', r: '#cbb894', t: '#7d8590', plain: true }, doors: [
      { face: '+v', a: 2.3, b: 2.48, z1: 7, color: '#5a3d2b' }, { face: '+v', a: 2.55, b: 2.78, z0: 3.5, z1: 7.5, color: '#9fd3e8' },
      { face: '-u', a: 1.45, b: 1.7, z0: 3.5, z1: 7.5, color: '#9fd3e8' }, { face: '+u', a: 1.45, b: 1.7, z0: 3.5, z1: 7.5, color: '#9fd3e8' }] },
    // respingenti a fine binario e due casse
    { box: [2.3, 2.2, 2.55, 2.45], h: 3.5, col: { l: '#b8915e', r: '#957347', t: '#c9a574', plain: true } },
    { box: [2.55, 2.3, 2.8, 2.55], h: 3.5, col: { l: '#b8915e', r: '#957347', t: '#c9a574', plain: true } },
    partTree(c, ax, ay, base, 0.25, 2.6, 4), partTree(c, ax, ay, base, 2.7, 2.75, 8),
  ]);
}

// via del tram: lastre di pietra ai lati e l'erba tra le rotaie (come nelle città europee), rotaie a gola
function drawTramStrip(c, x0, y0, n, along, h = 0) {
  for (let i = 0; i < n; i++) {
    const tx = along === 'u' ? x0 + i : x0, ty = along === 'u' ? y0 : y0 + i;
    const T = (a, w) => along === 'u' ? iso(tx, ty, a, w, h) : iso(tx, ty, w, a, h);
    poly(c, [T(0, 0.08), T(1, 0.08), T(1, 0.92), T(0, 0.92)], '#a8a49a');                 // lastre
    poly(c, [T(0, 0.3), T(1, 0.3), T(1, 0.7), T(0, 0.7)], '#6aaa52');                      // erba tra le rotaie
    for (let k = 0; k < 4; k++) aline(c, T((k + 0.5) / 4, 0.08), T((k + 0.5) / 4, 0.28), '#8e8a80', 0.5, 0.8);
    for (let k = 0; k < 4; k++) aline(c, T((k + 0.5) / 4, 0.72), T((k + 0.5) / 4, 0.92), '#8e8a80', 0.5, 0.8);
    for (const w of [0.36, 0.64]) { aline(c, T(0, w - 0.035), T(1, w - 0.035), '#5f646b', 0.6, 1); aline(c, T(0, w), T(1, w), '#c3c8ce', 1, 1); }
    aline(c, T(0, 0.08), T(1, 0.08), '#d6d2c6', 0.8, 1); aline(c, T(0, 0.92), T(1, 0.92), '#d6d2c6', 0.8, 1);   // cordoli
  }
}
// linea aerea (tram e alta velocità): pali sul lato dietro con il braccio, fune portante e filo di contatto
// sopra il centro del binario a quota zw. back = pali e bracci (prima del treno), front = fili (dopo il treno).
function drawCatenary(c, x0, y0, n, along, h, part, zw = 18) {
  const T = (tx, ty, a, w, z) => along === 'u' ? iso(tx, ty, a, w, h + z / STEP) : iso(tx, ty, w, a, h + z / STEP);
  for (let i = 0; i <= n; i++) {
    const tx = along === 'u' ? x0 + i : x0, ty = along === 'u' ? y0 : y0 + i;
    if (part === 'back' && i < n + (i === n ? 0 : 1)) {
      const a = i === n ? 0 : 0.5, bx = i === n ? tx : tx, by = ty;
      if (i === n) continue;
      const foot = T(bx, by, a, 0.05, 0), top = T(bx, by, a, 0.05, zw + 4);
      poly(c, [T(bx, by, a - 0.04, 0.01, 0), T(bx, by, a + 0.04, 0.01, 0), T(bx, by, a + 0.04, 0.09, 0), T(bx, by, a - 0.04, 0.09, 0)], '#8a8a86');   // plinto
      aline(c, foot, top, '#5f646b', 1.6, 1); aline(c, T(bx, by, a, 0.06, 0), T(bx, by, a, 0.06, zw + 4), '#8a9098', 0.5, 1);
      aline(c, T(bx, by, a, 0.05, zw + 3), T(bx, by, a, 0.55, zw + 1.5), '#5f646b', 0.9, 1);   // braccio
      aline(c, T(bx, by, a, 0.05, zw - 0.5), T(bx, by, a, 0.5, zw), '#5f646b', 0.6, 1);
    }
  }
  if (part === 'front') {
    const A = T(x0, y0, 0, 0.5, zw), B = along === 'u' ? T(x0 + n, y0, 0, 0.5, zw) : T(x0, y0 + n, 0, 0.5, zw);
    for (let i = 0; i < n; i++) {   // fune portante che pende tra i pali e i pendini
      const tx = along === 'u' ? x0 + i : x0, ty = along === 'u' ? y0 : y0 + i;
      const pts = [];
      for (let k = 0; k <= 8; k++) { const a = k / 8, fr = (a + 0.5) % 1; pts.push(T(tx, ty, a, 0.5, zw + 3 - 1.8 * Math.sin(Math.PI * fr))); }   // alta sui pali, scende a metà
      c.strokeStyle = 'rgba(40,42,48,0.8)'; c.lineWidth = 0.45; c.beginPath(); pts.forEach((q, k) => k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke();
      for (const a of [0.2, 0.35, 0.65, 0.8]) aline(c, T(tx, ty, a, 0.5, zw), T(tx, ty, a, 0.5, zw + 3 - 1.8 * Math.sin(Math.PI * ((a + 0.5) % 1))), '#3a3a40', 0.35, 0.8);
    }
    aline(c, A, B, '#2b2b30', 0.6, 1);   // filo di contatto
  }
}

// ---- Ponti e tunnel dei binari (proposta: come per le strade si fanno da soli trascinando il binario) ----
// Ponte dritto lungo u dai tile x0 (testa) a x0+n+1 (testa), alla riga y0. Quote ai bordi: sale di 1 livello a tile
// fino a top livelli. ground = colore sotto (acqua o strada), opt.wire = linea aerea.
function bridgeEdgesZ(n, top) { const e = []; for (let k = 0; k <= n + 2; k++) e.push(Math.min(k, n + 2 - k, top) * STEP); return e; }
function drawRailBridgeFront(c, x0, y0, n, top) {   // ringhiera sul lato verso lo schermo: dopo il treno
  const e = bridgeEdgesZ(n, top), P = (i, a, w, z) => iso(x0 + i, y0, a, w, z / STEP);
  for (let i = 0; i <= n + 1; i++) {
    const z0 = e[i], z1 = e[i + 1];
    if (Math.max(z0, z1) <= 4) continue;
    aline(c, P(i, 0, 0.84, z0 + 3), P(i, 1, 0.84, z1 + 3), '#dfe2e6', 0.7, 1);
    for (let k = 0; k < 3; k++) { const a = k / 3, z = z0 + (z1 - z0) * a; aline(c, P(i, a, 0.84, z), P(i, a, 0.84, z + 3), '#dfe2e6', 0.5, 1); }
  }
}
function drawRailBridge(c, x0, y0, n, top, under, opt = {}) {
  const e = bridgeEdgesZ(n, top);
  const P = (i, a, w, z) => iso(x0 + i, y0, a, w, z / STEP);
  // pilastri sui bordi interni (prima: stanno sotto l'impalcato)
  for (let k = 2; k <= n; k++) if (e[k] > 6) {
    const z = e[k] - 3;
    box(c, 0, 0, 0, x0 + k - 0.08, y0 + 0.3, x0 + k + 0.08, y0 + 0.7, z, { l: '#b3b3ba', r: '#8e8e96', t: '#c3c3ca', plain: true });
  }
  for (let i = 0; i <= n + 1; i++) {
    const z0 = e[i], z1 = e[i + 1], th = 3;
    if (Math.max(z0, z1) > 0) {   // fianco dell'impalcato (quello che si vede, +v) e il davanti del tile
      poly(c, [P(i, 0, 0.85, z0 - th), P(i, 1, 0.85, z1 - th), P(i, 1, 0.85, z1), P(i, 0, 0.85, z0)], '#a7a7ae');
      if (i === n + 1) poly(c, [P(i, 1, 0.15, z1 - th), P(i, 1, 0.85, z1 - th), P(i, 1, 0.85, z1), P(i, 1, 0.15, z1)], '#86868e');
    }
    poly(c, [P(i, 0, 0.15, z0), P(i, 1, 0.15, z1), P(i, 1, 0.85, z1), P(i, 0, 0.85, z0)], '#8a8478');   // massicciata
    for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4, z = z0 + (z1 - z0) * a; aline(c, P(i, a, 0.28, z), P(i, a, 0.72, z), '#6b4a2e', 2.2, 1); }
    for (const w of [0.38, 0.62]) aline(c, P(i, 0, w, z0), P(i, 1, w, z1), '#c3c8ce', 1, 1);
    if (Math.max(z0, z1) > 4 && !opt.noRail) for (const w of opt.front ? [0.84] : [0.16]) {   // ringhiera (quella davanti dopo il treno)
      aline(c, P(i, 0, w, z0 + 3), P(i, 1, w, z1 + 3), '#dfe2e6', 0.7, 1);
      for (let k = 0; k < 3; k++) { const a = k / 3, z = z0 + (z1 - z0) * a; aline(c, P(i, a, w, z), P(i, a, w, z + 3), '#dfe2e6', 0.5, 1); }
    }
  }
  return e;
}
// collina a gradoni (blocchi di terra con l'erba sopra) e il portale del tunnel sul lato +u verso lo schermo
function drawHill(c, x0, y0, w, hgt, lv, tunnelRow) {
  const H = lv * STEP;
  for (let y = y0; y < y0 + hgt; y++) for (let x = x0; x < x0 + w; x++) {
    box(c, 0, 0, 0, x, y, x + 1, y + 1, H, { l: '#8a6a44', r: '#6e5436', t: '#6aaa52', plain: true });
    if (DETAIL) for (let k = 0; k < 3; k++) { const p = iso(x, y, hash(x, y, k), hash(y, x, k + 3), lv); c.fillStyle = '#5a9a44'; c.fillRect(p[0] - 1, p[1] - 0.6, 2, 1.2); }
  }
  // portale ad arco sul lato +u (x0+w) della riga del tunnel
  const X = x0 + w, Y = tunnelRow;
  const at = (f, z) => iso(X, Y, 0, f, z / STEP);
  const arch = (f0, f1, zs, zt) => { const pts = [at(f0, 0)]; for (let k = 0; k <= 10; k++) { const f = f0 + (f1 - f0) * k / 10; pts.push(at(f, zs + (zt - zs) * Math.sin(Math.PI * k / 10))); } pts.push(at(f1, 0)); return pts; };
  poly(c, arch(0.08, 0.92, Math.min(H, 9), Math.min(H, 13.5)), '#b9b4aa');
  poly(c, arch(0.18, 0.82, 7, 11.2), '#16161c');
  if (DETAIL) for (let k = 1; k < 6; k++) { const f = 0.08 + 0.84 * k / 6; aline(c, at(f, 7), at(f, 12.5), '#9a958b', 0.4, 0.8); }   // conci
}

// ---------- Disegno dei tile: linea aerea, via del tram, ponti dei binari ----------
const WIRE_Z = 18;   // quota del filo di contatto sopra i binari (px)
function wireArms(links) {
  let arms = [0, 1, 2, 3].filter(d => links[d]);
  if (arms.length === 0) arms = [1, 3];
  else if (arms.length === 1) arms.push((arms[0] + 2) % 4);
  return arms;
}
// filo di contatto sopra il centro del binario e, un tile sì e uno no, il palo con il braccio (dal lato di dietro,
// così sta dietro al treno). noPole = sui ponti (niente pali sull'impalcato)
function drawWires(c, P, links, x, y, detail, noPole) {
  const arms = wireArms(links);
  const up = (p, z) => [p[0], p[1] - z];
  const C = P(0.5, 0.5);
  const onArm = (u, v) => arms.some(d => DIRS[d].dx ? Math.abs(v - 0.5) < 0.25 && (u - 0.5) * DIRS[d].dx > -0.25 : Math.abs(u - 0.5) < 0.25 && (v - 0.5) * DIRS[d].dy > -0.25);
  if (!noPole && (((x + y) & 1) === 0 || arms.length !== 2 || arms[0] % 2 !== arms[1] % 2)) {
    const spot = [[0.5, 0.05], [0.05, 0.5], [0.06, 0.06], [0.94, 0.06], [0.06, 0.94]].find(([u, v]) => !onArm(u, v));
    if (spot) {
      const B = P(...spot), T = up(B, WIRE_Z + 5);
      if (detail) { c.fillStyle = '#8a8a86'; c.fillRect(B[0] - 1.5, B[1] - 0.8, 3, 1.6); }   // plinto
      aline(c, B, T, '#5f646b', 1.6, 1);
      if (detail) aline(c, [B[0] + 0.5, B[1]], [T[0] + 0.5, T[1]], '#8a9098', 0.5, 1);
      aline(c, up(B, WIRE_Z + 4), up(C, WIRE_Z + 2.5), '#5f646b', 0.9, 1);   // braccio
      aline(c, up(B, WIRE_Z - 0.5), up(C, WIRE_Z), '#5f646b', 0.6, 1);
    }
  }
  for (const d of arms) {   // filo di contatto e fune portante più sopra
    const E = P(...MID_UV[d]);
    aline(c, up(C, WIRE_Z), up(E, WIRE_Z), '#2b2b30', 0.6, 1);
    if (detail) { aline(c, up(C, WIRE_Z + 2.5), up(E, WIRE_Z + 1.5), 'rgba(40,42,48,0.8)', 0.4, 0.8); aline(c, up(C, WIRE_Z), up(C, WIRE_Z + 2.5), '#3a3a40', 0.35, 0.8); }
  }
}
// via del tram: lastre di pietra, erba tra le rotaie, rotaie a gola (anche in curva e agli incroci)
function drawTramTile(c, P, links, x, y, detail, noWire) {
  const arms = wireArms(links);
  const rect = (u0, v0, u1, v1, col) => poly(c, [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], col);
  const at = (d, s, o) => { const { dx, dy } = DIRS[d]; return dx ? P(0.5 + dx * s, 0.5 + o) : P(0.5 + o, 0.5 + dy * s); };
  rect(0, 0, 1, 1, '#a8a49a');
  if (detail) for (let k = 1; k < 4; k++) { aline(c, P(k / 4, 0), P(k / 4, 1), '#98948a', 0.4, 0.7); aline(c, P(0, k / 4), P(1, k / 4), '#98948a', 0.4, 0.7); }
  const g = 0.12;
  rect(0.5 - g, 0.5 - g, 0.5 + g, 0.5 + g, '#4f8f3c');
  for (const d of arms) {
    const { dx } = DIRS[d];
    if (dx) rect(Math.min(0.5, 0.5 + dx * 0.5), 0.5 - g, Math.max(0.5, 0.5 + dx * 0.5), 0.5 + g, '#4f8f3c');
    else rect(0.5 - g, Math.min(0.5, 0.5 + DIRS[d].dy * 0.5), 0.5 + g, Math.max(0.5, 0.5 + DIRS[d].dy * 0.5), '#4f8f3c');
  }
  for (const d of arms) for (const o of [-0.14, 0.14]) {
    if (detail) aline(c, at(d, 0, o - 0.03), at(d, 0.5, o - 0.03), '#5f646b', 0.6, 1);
    line(c, at(d, 0, o), at(d, 0.5, o), STEEL);
  }
  for (let d = 0; d < 4; d++) if (!links[d]) { const [A, B] = EDGE_UV[d]; aline(c, P(...A), P(...B), '#d6d2c6', 0.8, 1); }   // cordolo sui lati liberi
  if (!noWire) drawWires(c, P, links, x, y, detail);
}
// impalcato di un ponte dei binari (o del tram): massicciata, rotaie, ringhiere sui due lati e, se c'è, il filo
// noFront = la ringhiera davanti (verso lo schermo) la disegna dopo drawRailDeckFront, sopra al treno che passa
function drawRailDeck(c, x, y, b, P, alongU, bp, noFront) {
  const links = [0, 1, 2, 3].map(d => d === b.d || d === (b.d + 2) % 4);
  if (bp === 'tram') drawTramTile(c, P, links, x, y, DETAIL, true);
  else { poly(c, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], '#8f897c'); drawRail(c, P, links); }
  railDeckRailing(c, P, alongU, false);
  if (!noFront) railDeckRailing(c, P, alongU, true);
  if (PATHS[bp].wire) drawWires(c, P, links, x, y, DETAIL, true);
}
// ringhiera di un lato dell'impalcato: dietro (v o u = 0.04) o davanti (0.96, verso lo schermo)
function railDeckRailing(c, P, alongU, front) {
  const k = front ? 0.96 : 0.04, A = alongU ? [0, k] : [k, 0], B = alongU ? [1, k] : [k, 1];
  const a = P(...A), bb = P(...B), up = p => [p[0], p[1] - 3];
  for (const f of [0, 0.34, 0.67, 1]) { const q = [a[0] + (bb[0] - a[0]) * f, a[1] + (bb[1] - a[1]) * f]; aline(c, q, up(q), '#dfe2e6', 0.6, 1); }
  aline(c, up(a), up(bb), '#dfe2e6', 0.8, 1);
}
// la ringhiera davanti di un ponte dei binari o del tram, dopo i vagoni che ci passano sopra
function drawRailDeckFront(c, x, y, b, i, cars) {
  const bp = bridgePath(b);
  if (bp === 'footpath') { drawFootSpanFront(c, x, y, b, i); return; }   // passerella pedonale (footpath.js)
  if (!PATHS[bp] || PATHS[bp].net === 'road') { if (cars) drawRoadDeckFront(c, x, y, b, i); return; }
  const h = deckCorners(b, i), P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));
  railDeckRailing(c, P, DIRS[b.d].dx !== 0, true);
}

// 17/12 (l'utente: "la macchina sul ponte"): sui ponti delle strade il parapetto (o il guardrail dell'autostrada)
// del lato verso lo schermo si disegnava con l'impalcato, prima delle auto che ci passano sopra: le auto della corsia
// davanti ci finivano sopra e sembravano appoggiate sul parapetto. Con un veicolo sopra si ridisegna dopo di lui
// (solo il parapetto o il guardrail: ridisegnare l'asfalto coprirebbe le auto)
function drawRoadDeckFront(c, x, y, b, i) {
  const h = deckCorners(b, i), P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));
  const alongU = DIRS[b.d].dx !== 0, eF = alongU ? 2 : 1;
  const bp = bridgePath(b), pair = PATHS[bp] && PATHS[bp].pair, hw = bp === 'highway' || bp === 'motorway';
  const kid = b.open && i === b.n - 1 ? bridgeKid(b) : null;
  if (kid && kid.d === eF) return;   // lì il ponte continua di lato
  if (pair) {
    const head = game.map[b.y0] && game.map[b.y0][b.x0], dir = head && head.path === bp && head.dir != null ? head.dir : b.d;
    if (eF === (dir + 3) % 4) return;   // davanti c'è l'altra carreggiata (spartitraffico)
  }
  if (hw) { guardRail(c, P, eF, DETAIL, x, y); return; }
  if (alongU) brgRailing(c, P(0, 0.97), P(1, 0.97), false); else brgRailing(c, P(0.97, 0), P(0.97, 1), false);
}

// ---------- Simulazione ----------
// game.trains = [{ id, depot, loco, wagons: [...], stops: [id stazioni/fermate], name? }] (si salva).
// Lo stato in movimento sta in TRAIN_RUN (non si salva: dopo il caricamento i treni ripartono dal deposito).
// Il treno segue una linea di punti (centro dei tile e bordi tra un tile e l'altro); S = dove sta la testa.
// Alla fermata: scende chi è salito alla fermata prima (biglietti), sale chi aspetta; la merce arrivata va nel
// deposito della stazione (che la manda con i furgoni alle sue destinazioni), quella portata dai furgoni parte.
// Se non si può andare avanti il treno torna indietro (la locomotiva resta in fondo e spinge, come i treni veri
// a navetta). Due treni non si passano attraverso: chi ha davanti un tile occupato aspetta.
const TRAIN = { accel: 0.5, dwell: 6, walk: 8, tramWalk: 6, ticket: 3, freightFee: 1, boardRate: 1 / 90, waitShare: 0.4,
  upkeepEvery: 60, upkeep: { steam: 20, tram: 25, diesel: 40, highspeed: 120 }, look: 1.3, stuck: 25, sellBack: 0.5 };
// merci che prende ogni vagone merci
const WAGON_TAKES = {
  boxcar: g => ['food', 'bakery', 'dairy', 'meat', 'furniture', 'textile', 'clothing', 'fiber', 'animal'].includes(GOODS[g].cat) && g !== 'milk',
  hopper: g => GOODS[g].cat === 'raw' || g === 'coal',
  tank: g => ['crude', 'gasoline', 'diesel', 'milk'].includes(g),
  logs: g => GOODS[g].cat === 'wood' || GOODS[g].cat === 'lumber',
  container: () => true,
};
const TRAIN_RUN = new Map();
function wagonAllowed(loco, w) {
  if (loco === 'tram') return w === 'tramMid';              // il tram si allunga solo con i suoi moduli
  if (loco === 'highspeed') return w === 'coachHs';         // l'alta velocità solo con le sue carrozze
  return !WAGONS[w].only;
}
function trainNetOf(t) { return t.loco === 'tram' ? 'tram' : 'rail'; }
function trainWire(t) { return t.loco === 'highspeed'; }
function trainPair(loco) { return !!(LOCOS[loco] && LOCOS[loco].pair); }   // locomotiva anche in coda
function trainLen(t) { return (1 + t.wagons.length + (trainPair(t.loco) ? 1 : 0)) * (CAR_LEN + CAR_GAP); }
function trainCost(loco, wagons) { return LOCOS[loco].cost + wagons.reduce((s, w) => s + WAGONS[w].cost, 0); }
function trainSeats(t) { return t.wagons.reduce((s, w) => s + (WAGONS[w].kind === 'pass' ? WAGONS[w].cap : 0), 0) + (t.loco === 'tram' ? 40 : 0); }
function trainFreight(t) { return t.wagons.reduce((s, w) => s + (WAGONS[w].kind === 'freight' ? WAGONS[w].cap : 0), 0); }
function trainName(t) { return t.name || (t.loco === 'tram' ? TR('Tram {n}', { n: t.num || t.id }) : TR('Treno {n}', { n: t.num || t.id })); }
function isTrainStop(b) { return b && (b.kind === 'trainStation' || b.kind === 'tramStop'); }
function stopNet(b) { return b.kind === 'tramStop' ? 'tram' : 'rail'; }

// tile di binario dove si ferma il treno: davanti alla stazione (fuori dall'impronta), accanto alla fermata del tram
function stopTilesOf(b, net, wire) {
  const out = [];
  const ok = (x, y) => { if (!inMap(x, y)) return false; const p = game.map[y][x].path; return !!p && PATHS[p].net === net && (!wire || !!PATHS[p].wire); };
  if (b.kind === 'trainStation' && net === 'rail') withRotRect(4, 2, () => {
    for (const u of [0.5, 1.5, 2.5, 3.5]) { const q = rotUV(u, 2.5, b.rot || 0), x = b.ax + Math.floor(q[0]), y = b.ay + Math.floor(q[1]); if (ok(x, y)) out.push([x, y]); }
  });
  if (b.kind === 'tramStop' && net === 'tram') for (const D of DIRS) if (ok(b.ax + D.dx, b.ay + D.dy)) out.push([b.ax + D.dx, b.ay + D.dy]);
  return out;
}
// i 4 tile davanti alla banchina della stazione (dove passa il binario), anche se ancora vuoti
function stationTrackTiles(b) {
  const out = [];
  withRotRect(4, 2, () => { for (const u of [0.5, 1.5, 2.5, 3.5]) { const q = rotUV(u, 2.5, b.rot || 0), x = b.ax + Math.floor(q[0]), y = b.ay + Math.floor(q[1]); if (inMap(x, y)) out.push([x, y]); } });
  return out;
}
// stazione appena costruita: il binario lungo la banchina si mette da solo (richiesta dell'utente del 09/12)
function onStationPlaced(b) {
  let made = 0, bad = 0;
  for (const [x, y] of stationTrackTiles(b)) {
    const t = game.map[y][x];
    if (t.path && netOf(t.path) === 'rail') continue;
    if (!checkTool('rail', x, y) && useTool('rail', x, y).ok) made++; else bad++;
  }
  if (bad && typeof toast === 'function') toast(TR('Binario davanti alla stazione: {n} tile non si possono costruire', { n: bad }));
  return made;
}
// uscita del deposito: il tile davanti al portone (deve esserci il binario o la via del tram)
function depotExit(d) { return entranceOf(d); }
function depotNet(d) { const e = depotExit(d), p = e && inMap(e.rx, e.ry) && game.map[e.ry][e.rx].path; return p ? PATHS[p].net : null; }
function trainBldStatus(b) {
  if (b.kind === 'tramStop') return stopTilesOf(b, 'tram').length ? null : 'noRoad';
  if (b.kind === 'trainStation') {
    if (!stopTilesOf(b, 'rail').length) return 'noRoad';
  } else if (b.kind === 'trainDepot') {
    const n = depotNet(b);
    if (n !== 'rail' && n !== 'tram') return 'noRoad';
  }
  const need = jobsOf(b);
  if (need && (b.workers || 0) < need) return b.workers ? 'fewWorkers' : 'noWorkers';
  return waterStatus(b) || powerStatus(b);
}

// vicini sui binari (come driveNeighbors per le strade): [x, y, livello]
function trainNeighbors(x, y, L, net, wire) {
  const out = [], t = game.map[y][x];
  const ok = p => !!p && PATHS[p] && PATHS[p].net === net && (!wire || !!PATHS[p].wire);
  if (L === 1) {
    const b = t.bridge && game.bridges.get(t.bridge.id);
    if (!b) return out;
    for (const j of [t.bridge.i - 1, t.bridge.i + 1]) { if (j === b.n && b.open) continue; const [nx, ny] = bridgeTile(b, j); out.push([nx, ny, j === 0 || j === b.n ? 0 : 1]); }
    return out;
  }
  for (let d = 0; d < 4; d++) {
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    const br = bridgeFromHead(x, y, d);
    if (br) { if (ok(bridgePath(br))) out.push([nx, ny, 1]); continue; }
    if (!inMap(nx, ny) || !ok(game.map[ny][nx].path) || !roadLinked(x, y, d)) continue;
    out.push([nx, ny, 0]);
  }
  return out;
}
// percorso più corto (in tile) dal nodo start a uno dei tile goals; il primo passo non va su avoid
function trainRoute(start, avoid, goals, net, wire) {
  const gk = new Set(goals.map(([x, y]) => nodeKey(x, y, 0)));
  const sk = nodeKey(...start), ak = avoid ? nodeKey(...avoid) : -2;
  if (gk.has(sk)) return [start];
  const prev = new Map([[sk, null]]), q = [start];
  for (let h = 0; h < q.length; h++) {
    const n = q[h], k = nodeKey(...n);
    for (const m of trainNeighbors(n[0], n[1], n[2], net, wire)) {
      const mk = nodeKey(...m);
      if ((h === 0 && mk === ak) || prev.has(mk)) continue;
      prev.set(mk, n); q.push(m);
      if (gk.has(mk)) { const path = [m]; for (let p = n; p; p = prev.get(nodeKey(...p))) path.push(p); return path.reverse(); }
    }
  }
  return null;
}
// alla fermata il treno va fino in fondo alla banchina (09/12, l'utente: la locomotiva si fermava a metà): la ricerca si
// ferma sul PRIMO tile della fermata, poi si continua dritti finché il tile dopo è ancora della fermata
function extendThroughStop(path, goals, net, wire) {
  if (!path || path.length < 2) return path;
  const gk = new Set(goals.map(([x, y]) => nodeKey(x, y, 0)));
  for (let n = 0; n < 8; n++) {
    const a = path[path.length - 2], b = path[path.length - 1], dx = b[0] - a[0], dy = b[1] - a[1];
    const nx = b[0] + dx, ny = b[1] + dy;
    if (!gk.has(nodeKey(nx, ny, 0))) break;
    const m = trainNeighbors(b[0], b[1], b[2], net, wire).find(q => q[0] === nx && q[1] === ny && !q[2]);
    if (!m) break;
    path.push(m);
  }
  return path;
}
// la testa si ferma in fondo all'ultimo tile della banchina, non al centro (09/12: un treno di 4 pezzi, con la locomotiva in
// coda, sporgeva di mezzo tile): l'ultimo punto della tratta si sposta avanti di STOP_END nella direzione di marcia
const STOP_END = 0.44;
function stopAtPlatformEnd(r) {
  const n = r.pts.length, last = r.pts[n - 1], before = r.pts[n - 2];
  if (!last || !before || !last.node || !last.c) return;
  const dx = last.x - before.x, dy = last.y - before.y, L = Math.hypot(dx, dy) || 1;
  if (Math.abs(dx) > 1e-3 && Math.abs(dy) > 1e-3) return;   // solo in rettilineo
  const x = last.x + dx / L * STOP_END, y = last.y + dy / L * STOP_END;
  r.pts.push({ x, y, h: last.L ? last.h : surfaceHeight(x, y), L: last.L, node: last.node, c: true });
  last.c = false; delete last.node;   // il centro diventa un punto di passaggio: il tile è quello del nuovo punto
  setPts(r, r.pts);
}
// punti da seguire: centro di ogni tile (sull'arco nelle curve) e bordo tra un tile e l'altro
function trainPts(tiles) {
  const pts = [];
  const dirOf = (a, b) => DIRS.findIndex(D => D.dx === Math.sign(b[0] - a[0]) && D.dy === Math.sign(b[1] - a[1]));
  const bidOf = (x, y, L) => L ? game.map[y][x].bridge.id : 0;
  const H = (mx, my, L, bid) => L ? deckHeight(game.bridges.get(bid), mx, my) : surfaceHeight(mx, my);
  for (let i = 0; i < tiles.length; i++) {
    const [x, y, L] = tiles[i], bid = bidOf(x, y, L);
    let cx = x + 0.5, cy = y + 0.5;
    if (i > 0 && i < tiles.length - 1) {
      const dIn = dirOf(tiles[i - 1], tiles[i]), dOut = dirOf(tiles[i], tiles[i + 1]);
      if (dIn >= 0 && dOut >= 0 && dIn % 2 !== dOut % 2) { const m = turnMid(dIn, dOut, 0, 0); cx = x + m[0]; cy = y + m[1]; }
    }
    pts.push({ x: cx, y: cy, h: H(cx, cy, L, bid), L, node: tiles[i], c: true });
    if (i < tiles.length - 1) {
      const [nx, ny, nL] = tiles[i + 1], mx = (x + nx) / 2 + 0.5, my = (y + ny) / 2 + 0.5, Lm = Math.max(L, nL);
      const b = L ? bid : nL ? bidOf(nx, ny, nL) : 0;
      pts.push({ x: mx, y: my, h: H(mx, my, Lm, b), L: Lm, c: false });
    }
  }
  return pts;
}
function setPts(r, pts) {
  r.pts = pts; r.cum = [0];
  for (let i = 1; i < pts.length; i++) r.cum.push(r.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
}
// punto della linea alla distanza s: posizione, quota, livello e direzione (una delle 4, come gli altri veicoli)
function trainAt(r, s) {
  const { pts, cum } = r, n = pts.length;
  s = Math.max(0, Math.min(cum[n - 1], s));
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], len = (cum[hi] - cum[lo]) || 1, f = Math.min(1, (s - cum[lo]) / len);
  return { mx: a.x + (b.x - a.x) * f, my: a.y + (b.y - a.y) * f, h: a.h + (b.h - a.h) * f, layer: Math.max(a.L, b.L), i: lo };
}
function trainDirAt(r, s) {
  const a = trainAt(r, s - 0.3), b = trainAt(r, s + 0.3), dx = b.mx - a.mx, dy = b.my - a.my;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 1 : 3;
  return dy >= 0 ? 2 : 0;
}

// treno nuovo (o tornato) al deposito: esce dal portone, il resto del treno è ancora dentro (non si vede)
function spawnTrain(t) {
  const d = game.buildings.get(t.depot);
  if (!d) return null;
  const e = depotExit(d);
  if (!e || !inMap(e.rx, e.ry) || depotNet(d) !== trainNetOf(t)) return null;
  const tp = game.map[e.ry][e.rx].path;
  if (trainWire(t) && !PATHS[tp].wire) return null;
  if (trainOccupied(nodeKey(e.rx, e.ry, 0), t.id)) return null;   // il binario davanti è occupato: aspetta
  const D = DIRS[e.d], Ltot = trainLen(t), base = game.map[d.ay][d.ax].elev;
  const r = { S: 0, speed: 0, state: 'plan', target: t.target || 0, wait: 0, timer: 0, pass: 0, cargo: t.wagons.map(() => ({})),
    order: [{ type: t.loco, rev: false, i: -1 }, ...t.wagons.map((w, i) => ({ type: w, rev: false, i })), ...(trainPair(t.loco) ? [{ type: t.loco, rev: true, i: -1 }] : [])] };
  const ex = e.rx + 0.5 - D.dx * 0.5, ey = e.ry + 0.5 - D.dy * 0.5;
  setPts(r, [
    { x: e.rx + 0.5 - D.dx * (Ltot + 1.5), y: e.ry + 0.5 - D.dy * (Ltot + 1.5), h: base, L: 0, c: false, inDepot: true },
    { x: ex, y: ey, h: surfaceHeight(ex, ey), L: 0, c: false },
    { x: e.rx + 0.5, y: e.ry + 0.5, h: surfaceHeight(e.rx + 0.5, e.ry + 0.5), L: 0, node: [e.rx, e.ry, 0], c: true },
  ]);
  r.S = r.cum[2];
  r.avoid = [e.x, e.y, 0];
  TRAIN_RUN.set(t.id, r);
  return r;
}
// fermate valide del treno (stessa rete)
function trainStops(t) { return t.stops.map(id => game.buildings.get(id)).filter(b => isTrainStop(b) && stopNet(b) === trainNetOf(t)); }
// prossima tratta: avanti se si può, altrimenti indietro; se no si riprova tra poco
// la linea finisce dove sta la testa adesso (per tornare indietro a metà strada)
function truncAtHead(r) {
  const p = trainAt(r, r.S);
  setPts(r, r.pts.slice(0, p.i + 1).concat([{ x: p.mx, y: p.my, h: p.h, L: p.layer, c: false }]));
  r.S = r.cum[r.cum.length - 1];
}
function planLeg(t, r, backOnly) {
  const stops = trainStops(t);
  if (!stops.length) { r.state = 'wait'; r.timer = 3; r.msg = TR('Scegli le fermate nel deposito'); return; }
  const net = trainNetOf(t), wire = trainWire(t);
  let goals = null, stop = null;
  for (let k = 0; k < stops.length; k++) {
    const s = stops[(r.target + k) % stops.length], g = stopTilesOf(s, net, wire);
    if (g.length) { stop = s; goals = g; r.target = (r.target + k) % stops.length; break; }
  }
  if (!goals) { r.state = 'wait'; r.timer = 3; r.msg = wire ? TR("Le fermate non hanno il binario elettrificato: all'alta velocità serve la linea aerea") : TR('Nessuna fermata ha i binari davanti'); return; }
  if (r.S < r.cum[r.cum.length - 1] - 1e-6) truncAtHead(r);   // fermo prima della fine della tratta (dietro a un altro treno)
  const hi = r.pts.length - 1, head = r.pts[hi];
  r.stopId = stop.id;
  // avanti: dal tile della testa, senza tornare sul tile da cui si arriva
  let prev = r.avoid || null;
  for (let j = hi - 1; j >= 0; j--) if (r.pts[j].c) { prev = r.pts[j].node; break; }
  const fwd = !backOnly && head.node && extendThroughStop(trainRoute(head.node, prev, goals, net, wire), goals, net, wire);
  if (fwd) {
    r.avoid = null;
    if (fwd.length === 1) { arriveStop(t, r); return; }
    const keep = r.S - trainLen(t) - 3;
    let from = 0; while (from + 1 < hi && r.cum[from + 1] < keep) from++;
    const shift = r.cum[from];
    setPts(r, r.pts.slice(from).concat(trainPts(fwd).slice(1)));
    stopAtPlatformEnd(r);
    r.S -= shift; r.state = 'run'; r.msg = ''; r.goalKeys = new Set(goals.map(([x, y]) => nodeKey(x, y, 0)));
    return;
  }
  // indietro: dal primo centro di tile dietro la coda
  const tail = r.S - trainLen(t);
  let j = -1;
  for (let k = hi - 1; k >= 0; k--) if (r.pts[k].c && r.cum[k] <= tail - 0.05) { j = k; break; }
  // appena uscito dal deposito la coda è ancora dentro: si torna indietro dall'ultimo centro di tile dietro la testa
  // (i vagoni ancora nel deposito escono sul binario)
  if (j < 0) for (let k = hi - 1; k >= 0; k--) if (r.pts[k].c && r.pts[k].node) { j = k; break; }
  if (j >= 0) {
    let from2 = null;
    for (let k = j + 1; k <= hi; k++) if (r.pts[k].c) { from2 = r.pts[k].node; break; }
    let back = trainRoute(r.pts[j].node, from2, goals, net, wire);
    if (back && back.length === 1 && from2) back = extendThroughStop([from2, back[0]], goals, net, wire).slice(1);   // indietro dentro la banchina: fino in fondo
    else back = extendThroughStop(back, goals, net, wire);
    if (back) {
      const L0 = r.S;
      setPts(r, r.pts.slice(j, hi + 1).reverse().concat(back.length > 1 ? trainPts(back).slice(1) : []));
      if (back.length > 1) stopAtPlatformEnd(r);
      r.S = L0 - tail;   // la testa adesso è dove era la coda
      r.order.reverse(); for (const o of r.order) o.rev = !o.rev;
      r.avoid = null; r.state = 'run'; r.msg = ''; r.goalKeys = new Set(goals.map(([x, y]) => nodeKey(x, y, 0)));
      return;
    }
  }
  r.state = 'wait'; r.timer = 4; r.msg = TR('Nessun binario fino a {b}', { b: buildingLabel(stop) });
}
// alla fermata: scende la gente (biglietti), sale chi aspetta, si scarica e si carica la merce
function arriveStop(t, r) {
  const b = game.buildings.get(r.stopId);
  r.state = 'dwell'; r.timer = TRAIN.dwell; r.speed = 0;
  r.target = (r.target + 1) % Math.max(1, trainStops(t).length);
  t.target = r.target;
  if (!b) return;
  let earn = 0;
  if (r.pass > 0) { earn += r.pass * TRAIN.ticket * lawFx('fare'); t.carried = (t.carried || 0) + r.pass; b.served = (b.served || 0) + r.pass; r.off = r.pass; r.pass = 0; if (b.kind === 'trainStation' && typeof taxiNote === 'function') taxiNote(b, r.off); }   // chi scende alla stazione chiama un taxi (taxi.js)
  const seats = trainSeats(t);
  if (seats && b.waiting >= 1) { const n = Math.min(Math.floor(b.waiting), seats); b.waiting -= n; r.pass = n; r.on = n; }
  if (b.kind === 'trainStation') {
    b.store = b.store || {}; b.outbox = b.outbox || {};
    let moved = 0;
    for (const cg of r.cargo) for (const [g, q] of Object.entries(cg)) {   // si scarica (quello che ci sta)
      const free = CAPS.trainStation.store - sumOf(b.store) - sumOf(b.outbox), n = Math.min(q, Math.max(0, free));
      if (n > 0) { addTo(b.store, g, n); addTo(cg, g, -n); moved += n; }
    }
    earn += moved * TRAIN.freightFee;
    t.freight = (t.freight || 0) + moved;
    t.wagons.forEach((w, i) => {   // si carica la merce portata dai furgoni, nei vagoni che la prendono
      const take = WAGON_TAKES[w];
      if (!take) return;
      let room = WAGONS[w].cap - sumOf(r.cargo[i]);
      for (const [g, q] of Object.entries(b.outbox)) {
        if (room <= 0) break;
        if (!take(g)) continue;
        const n = Math.min(q, room);
        addTo(r.cargo[i], g, n); addTo(b.outbox, g, -n); room -= n;
      }
    });
  }
  if (earn) { game.money += earn; noteMoney('trains', earn); }
}
// tile occupato da un altro treno?
let TRAIN_OCC = new Map();
function trainOccupied(k, id) { const o = TRAIN_OCC.get(k); return o != null && o !== id; }
function buildOccupancy() {
  TRAIN_OCC = new Map();
  for (const t of game.trains) {
    const r = TRAIN_RUN.get(t.id);
    if (!r) continue;
    for (let s = r.S - trainLen(t); s <= r.S + 0.01; s += 0.25) {
      const p = trainAt(r, s);
      if (r.pts[p.i] && r.pts[p.i].inDepot && p.i === 0) continue;
      TRAIN_OCC.set(nodeKey(Math.floor(p.mx), Math.floor(p.my), p.layer), t.id);
    }
  }
}
function trainBlocked(t, r) {
  const end = r.cum[r.cum.length - 1];
  for (let s = r.S + 0.25; s <= Math.min(end, r.S + TRAIN.look); s += 0.25) {
    const p = trainAt(r, s), k = nodeKey(Math.floor(p.mx), Math.floor(p.my), p.layer);
    const o = TRAIN_OCC.get(k);
    if (o != null && o !== t.id) return o;
  }
  return null;
}
let trainNetTimer = 0, trainUpkeepTimer = 0;
function trainsUpdate(dt) {
  if (!game.trains || !game.trains.length) return;
  trainNetTimer -= dt;
  if (trainNetTimer <= 0 && heavyTurn()) { trainNetTimer = 5; buildTrainNet(); }
  if ((trainUpkeepTimer += dt) >= TRAIN.upkeepEvery) {   // manutenzione dei treni
    trainUpkeepTimer = 0;
    const cost = game.trains.reduce((s, t) => s + (TRAIN.upkeep[t.loco] || 0), 0);
    if (cost) { game.money -= cost; noteMoney('trains', -cost); }
  }
  // gente che aspetta alle fermate servite
  const R = game.trainNet && game.trainNet.res;
  if (R) for (const [id, res] of R) { const b = game.buildings.get(id), cap = res * TRAIN.waitShare; if (b && (b.waiting || 0) < cap) b.waiting = Math.min(cap, (b.waiting || 0) + res * TRAIN.boardRate * dt); }
  buildOccupancy();
  for (const t of game.trains) {
    let r = TRAIN_RUN.get(t.id);
    if (!r) {
      t.spawnT = (t.spawnT || 0) - dt;
      if (t.spawnT > 0) continue;
      t.spawnT = 2;
      r = spawnTrain(t);
      if (!r) continue;
      buildOccupancy();
    }
    if (r.state === 'plan') { planLeg(t, r); continue; }
    if (r.state === 'dwell' || r.state === 'wait') {
      if ((r.timer -= dt) <= 0) { r.on = r.off = 0; planLeg(t, r); }
      continue;
    }
    const end = r.cum[r.cum.length - 1];
    const o = trainBlocked(t, r);
    r.blockBy = o;
    if (o != null) {
      r.wait += dt; r.speed = 0;
      const or = TRAIN_RUN.get(o);
      // davanti c'è un treno fermo alla stessa stazione: ci si ferma qui, in fondo al marciapiede
      if (or && or.state === 'dwell' && or.stopId === r.stopId) { arriveStop(t, r); continue; }
      // uno contro l'altro sullo stesso binario: quello con il numero più alto torna alla fermata di prima
      if (or && or.blockBy === t.id && r.wait > 3 && t.id > o) {
        const n = Math.max(1, trainStops(t).length);
        r.target = (r.target - 1 + n) % n; r.wait = 0; r.speed = 0;
        truncAtHead(r); planLeg(t, r, true);
        continue;
      }
      if (!(r.wait > TRAIN.stuck * 2 && or && or.wait > TRAIN.stuck * 2 && t.id < o)) continue;   // ultima possibilità: dopo tanto uno passa
    } else r.wait = 0;
    const vmax = LOCOS[t.loco].speed;
    r.speed = Math.min(vmax, r.speed + TRAIN.accel * dt, Math.sqrt(2 * TRAIN.accel * Math.max(0, end - r.S)) + 0.15);
    r.S = Math.min(end, r.S + r.speed * dt);
    if (r.S >= end - 1e-6) {
      const last = r.pts[r.pts.length - 1];
      if (last.node && r.goalKeys && r.goalKeys.has(nodeKey(...last.node))) arriveStop(t, r);
      else planLeg(t, r);   // tratta accorciata (binario tolto davanti): si ricalcola
    }
  }
  requestDraw();
}
// binari tolti: chi ci stava sopra torna al deposito, chi doveva passarci si ferma prima e cerca un'altra strada
function trainsOnTrackRemoved(keys) {
  if (!game.trains) return;
  const ks = new Set(keys);
  for (const t of game.trains) {
    const r = TRAIN_RUN.get(t.id);
    if (!r) continue;
    let body = false;
    for (let s = r.S - trainLen(t); s <= r.S && !body; s += 0.25) { const p = trainAt(r, s); if (ks.has(nodeKey(Math.floor(p.mx), Math.floor(p.my), p.layer))) body = true; }
    if (body) { TRAIN_RUN.delete(t.id); t.spawnT = 3; if (typeof toast === 'function') toast(TR('{t}: binario tolto sotto il treno, torna al deposito', { t: trainName(t) })); continue; }
    let k = r.pts.findIndex((p, i) => r.cum[i] > r.S && p.node && ks.has(nodeKey(...p.node)));
    if (k < 0) k = r.pts.findIndex((p, i) => r.cum[i] > r.S && !p.c && i + 1 < r.pts.length && r.pts[i + 1].node && ks.has(nodeKey(...r.pts[i + 1].node)));
    if (k < 0) continue;
    let m = -1;
    for (let i = k - 1; i >= 0; i--) if (r.pts[i].c && r.cum[i] >= r.S) { m = i; break; }
    if (m < 0) { TRAIN_RUN.delete(t.id); t.spawnT = 3; continue; }
    setPts(r, r.pts.slice(0, m + 1));
  }
}
// chi può andare col treno: edifici entro qualche tile da due fermate dello stesso treno (con i posti)
function buildTrainNet() {
  const near = new Map(), res = new Map();
  const all = [...game.buildings.values()];
  const centerOf = s => { const D = dimsOf(s); return [s.ax + (D.w - 1) / 2, s.ay + (D.h - 1) / 2]; };
  for (const t of game.trains) {
    if (!trainSeats(t)) continue;
    const stops = trainStops(t);
    if (stops.length < 2 || !TRAIN_RUN.has(t.id)) continue;
    for (const s of stops) {
      const [cx, cy] = centerOf(s), walk = (s.kind === 'tramStop' ? TRAIN.tramWalk : TRAIN.walk) * lawFx('walk');   // trasporti gratis: si cammina di più (laws.js)
      let people = 0;
      for (const b of all) {
        if (BUILDINGS[b.kind].infra || isTrainStop(b) || b.kind === 'trainDepot') continue;
        if (distToBuilding(b, Math.round(cx), Math.round(cy)) > walk) continue;
        if (!near.has(b.id)) near.set(b.id, new Set());
        near.get(b.id).add(t.id);
        if (isHome(b)) people += b.residents || 0;
      }
      res.set(s.id, Math.max(res.get(s.id) || 0, people));
    }
  }
  game.trainNet = { near, res };
}
function trainLinked(h, b) {
  const N = game.trainNet && game.trainNet.near;
  if (!N) return false;
  const a = N.get(h.id), c = N.get(b.id);
  if (!a || !c) return false;
  for (const d of a) if (c.has(d)) return true;
  return false;
}
// vagoni da disegnare (come veicoli finti 'railcar' in vehiclesByTile)
function trainDrawList() {
  const out = [];
  for (const t of game.trains) {
    const r = TRAIN_RUN.get(t.id);
    if (!r) continue;
    const step = CAR_LEN + CAR_GAP;
    r.order.forEach((o, k) => {
      const s = r.S - CAR_LEN / 2 - k * step, p = trainAt(r, s);
      const tx = Math.floor(p.mx), ty = Math.floor(p.my);
      if (!inMap(tx, ty)) return;
      const tb = game.map[ty][tx].building;
      if (tb && tb.kind === 'trainDepot' && !p.layer) return;   // ancora dentro il deposito
      const d = trainDirAt(r, s), cg = o.i >= 0 ? r.cargo[o.i] : null;
      p.alongU = d % 2 === 1;
            // il vagone appoggia sui due carrelli: pendenza = la corda tra i due punti dei binari sotto i carrelli, quota = la media
      const ha = trainAt(r, s - 0.36).h, hb = trainAt(r, s + 0.36).h, slope = Math.abs(hb - ha) > 0.01 ? (hb - ha) / 0.72 : 0;
      if (slope) p.h = (ha + hb) / 2;
      const rd = o.rev ? (d + 2) & 3 : d;
      out.push({ kind: 'railcar', type: o.type, rpos: p, rdir: rd, pts: true,
        opt: { seed: t.id * 7 + k, coal: !!(cg && cg.coal), shadowLen: 0.24, slope: o.rev ? -slope : slope } });
    });
  }
  return out;
}

// locomotiva che si vede sul portone del deposito: quella dell'ultimo treno del deposito (o il vapore)
function depotLoco(d) { const t = game.trains && game.trains.filter(o => o.depot === d.id).pop(); return t ? t.loco : 'steam'; }

// ---------- Finestra del deposito: comporre i treni (prova approvata: tools/dev/train-panel-mock.js) ----------
// Si apre da sola appena costruito il deposito (il primo treno) e poi dal pannello del deposito.
// 1 locomotiva, 2 vagoni (merci / passeggeri), 3 il treno (✕ toglie, ◀ ▶ o trascinare per cambiare l'ordine),
// 4 le fermate (nell'ordine in cui si cliccano). Un treno cambiato torna al deposito e riparte così.
let TC = null;   // { depot, edit (id del treno che si cambia) | null, loco, wagons, stops, tab }
const TRAIN_ICONS = {};
function carIcon(type, w = 130, h = 64, k = 2.4, back = false) {   // back = girata (la locomotiva in coda)
  const key = type + w + 'x' + h + (back ? 'b' : '');
  if (TRAIN_ICONS[key]) return TRAIN_ICONS[key];
  const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2;
  const c = cv.getContext('2d'), keep = [DETAIL, FINE];
  DETAIL = true; FINE = true;
  try {
    c.scale(2, 2); c.translate(w / 2, h * 0.68); c.scale(k, k);
    const a = iso(0, 0, 1, 0.5, 0); c.translate(-a[0], -a[1]);
    drawRailStrip(c, 0.45, 0, 1, 'u');
    drawRailcar(c, 1, 0.5, 0, back ? 3 : 1, type, { noShadow: false });
  } finally { [DETAIL, FINE] = keep; }
  return (TRAIN_ICONS[key] = cv.toDataURL());
}
function trainsOfDepot(d) { return (game.trains || []).filter(t => t.depot === d.id); }
function onDepotPlaced(d) { setTimeout(() => openDepot(d), 50); }
function depotIsOpen() { const w = document.getElementById('train-win'); return !!w && !w.hidden; }
function closeDepot() { const w = document.getElementById('train-win'); if (w) w.hidden = true; TC = null; }
function openDepot(d, trainId) {
  if (!d) return;
  closeBigWindows('depot');
  const t = trainId != null ? game.trains.find(o => o.id === trainId) : null;
  const net = depotNet(d);
  const view = TC && TC.depot === d.id ? TC.view : null;
  TC = { depot: d.id, edit: t ? t.id : null, loco: t ? t.loco : net === 'tram' ? 'tram' : 'diesel', wagons: t ? t.wagons.slice() : [], stops: t ? t.stops.slice() : [], tab: 'freight', view: t ? view || 'train' : 'train' };
  if (!t) TC.tab = TC.loco === 'tram' ? 'pass' : 'freight';
  let w = document.getElementById('train-win');
  if (!w) {
    w = document.createElement('div'); w.id = 'train-win'; w.className = 'overlay';
    w.innerHTML = '<div class="ov-box wide vw-box"><div class="ov-head"><h2 id="tw-title"></h2><span id="tw-sub" class="ov-sub"></span><button id="tw-close" class="ov-close">✕</button></div><div id="tw-body" class="ov-body"></div></div>';
    document.body.appendChild(w);
    w.querySelector('#tw-close').onclick = closeDepot;
    w.addEventListener('mousedown', e => { if (e.target === w) closeDepot(); });
  }
  w.hidden = false;
  renderDepot();
}
function tcCost() {   // quanto costa: treno nuovo = tutto; treno cambiato = i pezzi nuovi, meno metà di quelli tolti
  const t = TC.edit != null && game.trains.find(o => o.id === TC.edit);
  const all = [TC.loco, ...TC.wagons];
  if (!t) return trainCost(TC.loco, TC.wagons);
  const old = [t.loco, ...t.wagons], left = old.slice();
  let cost = 0;
  for (const k of all) { const i = left.indexOf(k); if (i >= 0) left.splice(i, 1); else cost += (LOCOS[k] || WAGONS[k]).cost; }
  for (const k of left) cost -= Math.round((LOCOS[k] || WAGONS[k]).cost * TRAIN.sellBack);
  return cost;
}
function renderDepot() {
  // finestra semplificata (13/12, richiesta dell'utente: "fai più semplice il menù della stazione"): a sinistra i treni
  // del deposito, a destra due schede (Treno = locomotiva + vagoni, Fermate = percorso), in fondo riepilogo e pulsanti
  const d = TC && game.buildings.get(TC.depot);
  if (!d) { closeDepot(); return; }
  const body = document.getElementById('tw-body');
  document.getElementById('tw-title').textContent = '🚂 ' + buildingName(d);
  document.getElementById('tw-sub').textContent = TC.edit != null ? trainName(game.trains.find(o => o.id === TC.edit)) : TR('Nuovo treno');
  body.innerHTML = '';
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const net = depotNet(d), L = LOCOS[TC.loco], fake = { loco: TC.loco, wagons: TC.wagons }, tnet = trainNetOf(fake);
  const wrap = E('div', 'vw'), side = E('div', 'vw-side'), main = E('div', 'vw-main');
  wrap.append(side, main); body.appendChild(wrap);
  // treni del deposito
  for (const t of trainsOfDepot(d)) {
    const it = E('div', 'vw-item' + (t.id === TC.edit ? ' on' : ''));
    const img = E('img'); img.src = carIcon(t.loco, 90, 44, 1.8); it.appendChild(img);
    const tx = E('div'); tx.appendChild(E('b', null, trainName(t)));
    tx.appendChild(vwLive(E('div', 'small'), () => { const r = TRAIN_RUN.get(t.id); return !t.stops.length ? TR('Senza fermate') : r ? (r.msg || (r.state === 'dwell' ? TR('Fermo in stazione') : r.state === 'run' ? TR('In viaggio') : '')) : TR('Esce dal deposito…'); }));
    it.appendChild(tx);
    it.onclick = () => openDepot(d, t.id);
    side.appendChild(it);
  }
  const nb = E('button', 'vw-new' + (TC.edit == null ? ' on' : ''), TR('+ Nuovo treno')); nb.onclick = () => openDepot(d);
  side.appendChild(nb);
  if (net !== 'rail' && net !== 'tram') main.appendChild(E('div', 'tw-warn', TR('Davanti al portone del deposito serve un binario o la via del tram: senza, i treni non escono.')));
  // schede
  const tabs = E('div', 'vw-tabs');
  for (const [k, name] of [['train', TR('Treno')], ['stops', TR('Fermate ({n})', { n: TC.stops.length })]]) {
    const tb = E('button', 'vw-tab' + ((TC.view || 'train') === k ? ' on' : ''), name); tb.onclick = () => { TC.view = k; renderDepot(); }; tabs.appendChild(tb);
  }
  main.appendChild(tabs);
  if ((TC.view || 'train') === 'train') {
    main.appendChild(E('div', 'vw-lbl', TR('Locomotiva')));
    const locos = E('div', 'vw-opts');
    for (const [k, Lk] of Object.entries(LOCOS)) {
      const ok = (Lk.tram ? net === 'tram' : net !== 'tram');
      if (!ok) continue;   // quelle che qui non vanno non si mostrano
      const card = E('div', 'tw-card vw-opt' + (k === TC.loco ? ' on' : ''));
      const img = E('img'); img.src = carIcon(k, 160, 70, 2.3); card.appendChild(img);
      card.appendChild(E('b', null, TR(Lk.name)));
      card.appendChild(E('div', 'small', TR('{v} km/h · {c}', { v: Lk.kmh, c: money(Lk.cost) })));
      card.title = Lk.tram ? TR('Solo sulla via del tram') : Lk.wire ? TR('Solo sulla ferrovia elettrificata') : TR('Su tutti i binari');
      card.onclick = () => { TC.loco = k; TC.wagons = TC.wagons.filter(w => wagonAllowed(k, w)).slice(0, Lk.wagons); if (k === 'tram') TC.tab = 'pass'; TC.stops = TC.stops.filter(id => { const s = game.buildings.get(id); return s && stopNet(s) === trainNetOf({ loco: k }); }); renderDepot(); };
      locos.appendChild(card);
    }
    main.appendChild(locos);
    const wl = E('div', 'vw-lbl', TR('Vagoni ({a}/{b}) — clic per aggiungere', { a: TC.wagons.length, b: L.wagons }));
    for (const [k, name] of [['freight', TR('Merci')], ['pass', TR('Passeggeri')]]) {
      const tb = E('button', 'vw-mini' + (TC.tab === k ? ' on' : ''), name); tb.onclick = () => { TC.tab = k; renderDepot(); }; wl.appendChild(tb);
    }
    main.appendChild(wl);
    const wg = E('div', 'vw-opts');
    for (const [k, W] of Object.entries(WAGONS)) {
      if (W.kind !== TC.tab || !wagonAllowed(TC.loco, k)) continue;
      const full = TC.wagons.length >= L.wagons;
      const card = E('div', 'tw-card vw-opt' + (full ? ' off' : ''));
      card.appendChild(E('span', 'tw-plus', '+'));
      const img = E('img'); img.src = carIcon(k, 160, 60, 2.2); card.appendChild(img);
      card.appendChild(E('b', null, TR(W.name)));
      card.appendChild(E('div', 'small', W.kind === 'pass' ? TR('{n} posti · {c}', { n: W.cap, c: money(W.cost) }) : TR('{n} pezzi · {c}', { n: W.cap, c: money(W.cost) })));
      if (W.cargo) card.title = TR(W.cargo);
      if (!full) card.onclick = () => { TC.wagons.push(k); renderDepot(); };
      wg.appendChild(card);
    }
    if (!wg.children.length) wg.appendChild(E('div', 'small', TR('Con questa locomotiva niente vagoni di questo tipo.')));
    main.appendChild(wg);
    main.appendChild(E('div', 'vw-lbl', TR('Il tuo treno (✕ toglie, ◀ ▶ o trascina per l\'ordine)')));
    const strip = E('div', 'tw-strip');
    const cars = [TC.loco, ...TC.wagons];
    let dragFrom = null;
    cars.forEach((k, i) => {
      const car = E('div', 'tw-car' + (i === 0 ? ' loco' : ''));
      const img = E('img'); img.src = carIcon(k); img.draggable = false; car.appendChild(img);
      if (i === 0) car.appendChild(E('div', 'tw-mv', TR('locomotiva')));
      else {
        const rm = E('span', 'tw-rm', '✕'); rm.onclick = () => { TC.wagons.splice(i - 1, 1); renderDepot(); }; car.appendChild(rm);
        const mv = E('div', 'tw-mv');
        const lt = E('button', null, '◀'), rt = E('button', null, '▶');
        lt.disabled = i === 1; rt.disabled = i === cars.length - 1;
        lt.onclick = () => { const a = TC.wagons; [a[i - 2], a[i - 1]] = [a[i - 1], a[i - 2]]; renderDepot(); };
        rt.onclick = () => { const a = TC.wagons; [a[i], a[i - 1]] = [a[i - 1], a[i]]; renderDepot(); };
        mv.append(lt, rt); car.appendChild(mv);
        car.draggable = true;
        car.addEventListener('dragstart', e => { dragFrom = i - 1; e.dataTransfer.effectAllowed = 'move'; });
        car.addEventListener('dragover', e => e.preventDefault());
        car.addEventListener('drop', e => { e.preventDefault(); if (dragFrom == null) return; const a = TC.wagons, [x] = a.splice(dragFrom, 1); a.splice(i - 1, 0, x); dragFrom = null; renderDepot(); });
      }
      strip.appendChild(car);
    });
    if (TC.wagons.length < L.wagons) strip.appendChild(E('div', 'tw-empty', '+'));
    if (trainPair(TC.loco)) {   // locomotiva in coda, girata: va avanti e indietro senza girare il treno
      const car = E('div', 'tw-car loco'), img = E('img'); img.src = carIcon(TC.loco, 130, 64, 2.4, true); img.draggable = false;
      car.append(img, E('div', 'tw-mv', TR('locomotiva in coda'))); strip.appendChild(car);
    }
    main.appendChild(strip);
    if (trainWire(fake)) main.appendChild(E('div', 'small', TR("L'alta velocità va solo sulla ferrovia elettrificata: anche davanti al deposito e alle stazioni.")));
  } else {
    // fermate: a sinistra il percorso in ordine, a destra quelle che si possono aggiungere
    const avail = [...game.buildings.values()].filter(s => isTrainStop(s) && stopNet(s) === tnet);
    vwRoute(main, {
      title: TR('Percorso (dopo l\'ultima torna alla prima)'),
      empty: TR('Nessuna fermata: aggiungile dalla lista a destra.'),
      list: TC.stops.map(id => game.buildings.get(id)).filter(Boolean).map(s => ({ id: s.id, name: buildingName(s) })),
      addTitle: tnet === 'tram' ? TR('Fermate del tram') : TR('Stazioni'),
      addEmpty: tnet === 'tram' ? TR('Costruisci le fermate del tram accanto alla via del tram.') : TR('Costruisci le stazioni con il binario davanti.'),
      add: avail.map(s => ({ id: s.id, name: buildingName(s) + (stopTilesOf(s, tnet, trainWire(fake)).length ? '' : ' ⚠'), note: TR('{n} tile', { n: Math.round(Math.hypot(s.ax - d.ax, s.ay - d.ay)) }) })),
      set: ids => { TC.stops = ids; renderDepot(); },
    });
  }
  // riepilogo e pulsanti
  const foot = E('div', 'vw-foot'), cost = tcCost();
  foot.appendChild(E('div', 'vw-sum', TR('{v} km/h · merci {f} · posti {p} · manutenzione {m}/min', { v: L.kmh, f: trainFreight(fake), p: trainSeats(fake), m: money(TRAIN.upkeep[TC.loco]) })));
  const btns = E('div', 'tw-btns');
  if (TC.edit != null) {
    const sell = E('button', 'tw-btn', TR('Vendi ({m})', { m: money(Math.round(trainCost(...(t => [t.loco, t.wagons])(game.trains.find(o => o.id === TC.edit))) * TRAIN.sellBack)) }));
    sell.onclick = () => { sellTrain(TC.edit); openDepot(d); };
    btns.appendChild(sell);
  }
  const go = E('button', 'tw-btn go', TC.edit != null ? (cost > 0 ? TR('Cambia il treno ({m})', { m: money(cost) }) : TR('Cambia il treno')) : TR('Compra e fai partire ({m})', { m: money(cost) }));
  go.onclick = () => {
    if (!TC.stops.length && (TC.view || 'train') === 'train') { TC.view = 'stops'; renderDepot(); toast(TR('Scegli le fermate del treno')); return; }
    const r = confirmTrain();
    if (r.msg) toast(r.msg);
    if (r.ok) { const id = TC.edit; openDepot(d, id != null ? id : game.trains[game.trains.length - 1].id); if (typeof renderPanel === 'function' && panelIsOpen()) renderPanel(); }
  };
  btns.appendChild(go);
  foot.appendChild(btns);
  body.appendChild(foot);
}
// Elenco a due colonne per treni e aerei: percorso in ordine (↑ ↓ ✕) e cose da aggiungere (+)
function vwRoute(box, o) {
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const cols = E('div', 'vw-cols'), a = E('div', 'vw-col'), b = E('div', 'vw-col');
  a.appendChild(E('div', 'vw-lbl', o.title));
  const ids = o.list.map(x => x.id);
  if (!o.list.length) a.appendChild(E('div', 'small', o.empty));
  o.list.forEach((x, i) => {
    const row = E('div', 'vw-row on');
    row.appendChild(E('span', 'vw-n', String(i + 1)));
    row.appendChild(E('span', 'vw-name', x.name));
    const up = E('button', 'vw-ic', '↑'), dn = E('button', 'vw-ic', '↓'), rm = E('button', 'vw-ic rm', '✕');
    up.disabled = i === 0; dn.disabled = i === o.list.length - 1;
    up.onclick = () => { const c = ids.slice(); [c[i - 1], c[i]] = [c[i], c[i - 1]]; o.set(c); };
    dn.onclick = () => { const c = ids.slice(); [c[i + 1], c[i]] = [c[i], c[i + 1]]; o.set(c); };
    rm.onclick = () => { const c = ids.slice(); c.splice(i, 1); o.set(c); };
    row.append(up, dn, rm);
    a.appendChild(row);
  });
  b.appendChild(E('div', 'vw-lbl', o.addTitle));
  if (!o.add.length) b.appendChild(E('div', 'small', o.addEmpty));
  for (const x of o.add) {
    const row = E('div', 'vw-row add');
    row.appendChild(E('span', 'vw-plus', '+'));
    row.appendChild(E('span', 'vw-name', x.name));
    if (x.note) row.appendChild(E('span', 'small', x.note));
    row.onclick = () => o.set(ids.concat([x.id]));
    b.appendChild(row);
  }
  cols.append(a, b);
  box.appendChild(cols);
}
// testi che cambiano nelle finestre di treni e aerei (aggiornati ogni mezzo secondo finché la finestra è aperta)
const VW_LIVE = [];
function vwLive(el, fn) { el.textContent = fn(); VW_LIVE.push([el, fn]); return el; }
setInterval(() => {
  for (let i = VW_LIVE.length - 1; i >= 0; i--) {
    const [el, fn] = VW_LIVE[i];
    if (!el.isConnected) { VW_LIVE.splice(i, 1); continue; }
    try { const t = fn(); if (el.textContent !== t) el.textContent = t; } catch (e) { VW_LIVE.splice(i, 1); }
  }
}, 500);
function confirmTrain() {
  const d = game.buildings.get(TC.depot);
  if (!d) return { msg: TR('Il deposito non c\'è più') };
  const cost = tcCost();
  if (cost > 0 && game.money < cost) return { msg: TR('Fondi insufficienti') };
  game.money -= cost;
  noteMoney('trains', -cost);
  if (TC.edit != null) {
    const t = game.trains.find(o => o.id === TC.edit);
    Object.assign(t, { loco: TC.loco, wagons: TC.wagons.slice(), stops: TC.stops.slice(), target: 0 });
    TRAIN_RUN.delete(t.id); t.spawnT = 0;   // torna al deposito e riparte cambiato
  } else {
    game.nextTrainId = Math.max(game.nextTrainId || 1, ...game.trains.map(o => o.id + 1));
    const used = new Set(game.trains.filter(o => (o.loco === 'tram') === (TC.loco === 'tram')).map(o => o.num));
    let num = 1; while (used.has(num)) num++;
    game.trains.push({ id: game.nextTrainId++, num, depot: d.id, loco: TC.loco, wagons: TC.wagons.slice(), stops: TC.stops.slice(), target: 0 });
  }
  game.dirty = true;
  updateHud();
  return { ok: true, msg: TC.stops.length ? TR('Il treno parte dal deposito') : TR('Treno pronto: scegli le fermate perché parta') };
}
function sellTrain(id) {
  const t = game.trains.find(o => o.id === id);
  if (!t) return;
  const back = Math.round(trainCost(t.loco, t.wagons) * TRAIN.sellBack);
  game.money += back; noteMoney('trains', back);
  game.trains = game.trains.filter(o => o !== t);
  TRAIN_RUN.delete(id);
  game.dirty = true; updateHud();
}
// deposito demolito: i suoi treni vengono venduti; stazione demolita: si toglie dalle fermate
function onTrainBuildingRemoved(b) {
  if (!game.trains) return;
  if (b.kind === 'trainDepot') for (const t of game.trains.filter(o => o.depot === b.id)) sellTrain(t.id);
  if (isTrainStop(b)) for (const t of game.trains) {
    // il numero della prossima fermata (target) conta le fermate valide: togliendone una prima di quella si sposta
    // di uno, se no il treno saltava una stazione; chi andava proprio lì si ferma al prossimo centro di tile e
    // riparte verso la fermata dopo (prima arrivava dove c'era la stazione e ci faceva la sosta)
    const net = trainNetOf(t);
    const list = t.stops.filter(id => { if (id === b.id) return true; const s = game.buildings.get(id); return isTrainStop(s) && stopNet(s) === net; });
    const i = list.indexOf(b.id);
    t.stops = t.stops.filter(id => id !== b.id);
    if (i < 0) continue;
    const n = Math.max(1, list.length - 1), fix = k => ((k || 0) > i ? k - 1 : (k || 0)) % n;
    t.target = fix(t.target);
    const r = TRAIN_RUN.get(t.id);
    if (!r) continue;
    r.target = fix(r.target);
    if (r.stopId === b.id && r.state === 'run') {
      r.goalKeys = new Set();
      const stopAt = r.S + r.speed * r.speed / (2 * TRAIN.accel);
      const m = r.pts.findIndex((p, k) => p.c && p.node && r.cum[k] >= stopAt);
      if (m >= 0 && m < r.pts.length - 1) setPts(r, r.pts.slice(0, m + 1));
    }
  }
}
// pannello del deposito, della stazione e della fermata del tram
function trainSection(box, b) {
  const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  if (b.kind === 'trainDepot') {
    const mine = trainsOfDepot(b);
    box.appendChild(E('div', 'pnote', mine.length ? TR('Treni del deposito: {n}', { n: mine.length }) : TR('Nessun treno: aprilo per comporre il primo.')));
    for (const t of mine) box.appendChild(liveText('div', 'pnote', () => {
      const r = TRAIN_RUN.get(t.id);
      return '🚂 ' + trainName(t) + ' — ' + (r ? (r.msg || (r.state === 'dwell' ? TR('fermo in stazione') : TR('in viaggio'))) : TR('esce dal deposito')) + ' · ' + TR('passeggeri portati: {n}', { n: t.carried || 0 });
    }));
    const btn = E('button', 'pupgrade', TR('🚂 Apri il deposito (treni)'));
    btn.onclick = () => openDepot(b);
    box.appendChild(btn);
    return;
  }
  const users = (game.trains || []).filter(t => t.stops.includes(b.id));
  box.appendChild(E('div', 'pnote', users.length ? TR('Ci passano: {l}', { l: users.map(trainName).join(', ') }) : b.kind === 'tramStop' ? TR('Nessun tram ci passa: scegli questa fermata nel deposito.') : TR('Nessun treno ci passa: scegli questa stazione nel deposito.')));
  box.appendChild(liveText('div', 'pnote', () => TR('Gente che aspetta: {n} · passeggeri arrivati: {m}', { n: Math.floor(b.waiting || 0), m: b.served || 0 })));
  if (b.kind === 'trainStation') {
    box.appendChild(liveText('div', 'pnote', () => TR('Merce in partenza col treno: {n}', { n: sumOf(b.outbox) })));
    box.appendChild(E('div', 'pnote', TR('La merce arrivata col treno va alle destinazioni della stazione (scheda Spedizioni). Mandala qui dalle attività per farla partire.')));
  }
}
