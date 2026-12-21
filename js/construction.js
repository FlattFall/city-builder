// Cantiere (11/12, richiesta dell'utente: "per ogni edificio che viene costruito parte un cantiere nella zona
// dell'edificio e tarda un pochino a costruirsi, con una gru, e poi diventa la struttura vera e propria").
// L'edificio costruito dal giocatore (paintTo in input.js) riceve b.build = { t, d } (secondi di gioco, salvato con
// l'edificio): finché c'è non lavora (updateJobs), nelle case non arriva nessuno (houseCap), niente icone di stato.
// Disegno (drawBuildingOn in render.js -> drawConstruction), coordinate del mondo (niente rotazione):
//   recinzione da cantiere, terra battuta, ruspa, operai, materiali (niente percentuale sopra: l'utente non la voleva, si vede nel pannello); fondazione con i ferri; gru a torre nell'angolo
//   dietro (sale all'inizio, il braccio gira, il carrello porta su i carichi); poi la struttura GREZZA sale dal basso
//   (cemento grigio con il ponteggio e la rete verde, bordo fresco più scuro in cima) e dietro di lei sale l'edificio
//   FINITO. Tutti e due hanno la forma vera dell'edificio: si disegna in una tela a parte (siteRise) e si taglia
//   sotto la linea dei due lati davanti all'altezza zr / zc (siteCut). Alla fine via recinzione e gru, e la polvere.
// Nei test useTool non avvia il cantiere (lo fa solo il giocatore), così le prove vecchie restano come prima.

const CONSTRUCT = {
  on: !(typeof window !== 'undefined' && window.__noConstruct), base: 4, perSide: 2.5, home: 1.1,   // durata = base + perSide x radice dell'area (1x1 6,5 s, 2x2 9 s, 3x3 11,5 s), le case x home (casa piccola ~7 s, villa ~10, condominio ~12,5); 13/12 l'utente: prima era tanto lenta (12/16/20 s); 14/12: le case un po' più lunghe (prima x 0,7: non si vedeva)
  skip: new Set(['pylon', 'pole', 'busStop', 'tramStop', 'oilPlatform']),
  // senza scheletro (parchi, parcheggi, piazzali): ruspa e operai a terra; la gru solo se c'è qualcosa di alto
  flat: new Set(['garden', 'park', 'bigPark', 'pitch', 'parking', 'parkingMid', 'solarPlant', 'landfill', 'cemetery', 'sewage', 'airport', 'windPlant']),
  puff: 1.5,     // durata della polvere alla fine (s)
};
const SITE = {
  dirt: '#9c7b55', dirtD: '#7f6243', slab: '#b9b6ad', rebar: '#9a4f2a',
  crane: '#f2b519', craneD: '#c48c0c', pole: '#9ea7ae', plank: '#b98a52', net: 'rgba(64,158,92,0.30)',
};
function constructDur(b) { const D = dimsOf(b); return (CONSTRUCT.base + CONSTRUCT.perSide * Math.sqrt(D.w * D.h)) * (isHome(b) ? CONSTRUCT.home : 1); }
function startConstruction(b) {
  if (!CONSTRUCT.on || !b || b.build || CONSTRUCT.skip.has(b.kind) || !BUILDINGS[b.kind]) return;
  b.build = { t: 0, d: Math.round(constructDur(b) * 10) / 10 };
}
function buildProgress(b) { return b.build ? Math.min(1, b.build.t / b.build.d) : 1; }
// avanzamento (da economyUpdate, con il tempo del gioco: si ferma in pausa e va più in fretta a 2x/5x)
function constructionTick(dt) {
  for (const b of game.buildings.values()) {
    if (!b.build) continue;
    b.build.t += dt;
    if (b.build.t < b.build.d) continue;
    delete b.build; delete b._site;
    b._puff = animT;   // nuvola di polvere (solo disegno)
    game.dirty = true;
    if (!isHome(b) && typeof toast === 'function') toast(TR('{name}: lavori finiti, è pronto.', { name: buildingLabel(b) }), null, 'ok');
    if (typeof requestDraw === 'function') requestDraw();
  }
}

const sEase = q => q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q);
const sSpan = (p, a, b) => sEase((p - a) / (b - a));
function siteHash(b, k) { const s = Math.sin(b.ax * 12.9898 + b.ay * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); }

// ---------- disegno ----------
function drawConstruction(c, x, y, b) {
  const D = dimsOf(b), W = D.w, H = D.h;
  if (x !== b.ax + W - 1 || y !== b.ay + H - 1) return;   // tutto sul tile più avanti (gli altri sono già disegnati)
  const def = BUILDINGS[b.kind], base = game.map[b.ay][b.ax].elev, p = buildProgress(b), t = animT;
  const flat = CONSTRUCT.flat.has(b.kind), small = W * H === 1;
  const crane = !flat || def.height >= 40;
  const set = () => agSet(c, b.ax, b.ay, base, 0);   // rotazione 0: (u, v) = coordinate del mondo dall'angolo dietro
  set();
  const P = (u, v, z) => agP(u, v, z || 0);
  animSeen = true;
  // tempi: fondazione, struttura grezza che sale (zr), edificio finito che sale dietro (zc), pulizia
  const T = flat ? { fou: [0.04, 0.16], raw: [0.12, 0.55], fin: [0.3, 0.9], cl: [0.88, 1] }
                 : { fou: [0.05, 0.15], raw: [0.13, 0.64], fin: [0.46, 0.93], cl: [0.9, 1] };
  const zmax = def.height * 1.05 + (W + H) * TH / 2 + 10;   // sopra questa linea non c'è più niente dell'edificio
  const zr = zmax * sSpan(p, T.raw[0], T.raw[1]), zc = zmax * sSpan(p, T.fin[0], T.fin[1]);
  const clean = sSpan(p, T.cl[0], T.cl[1]), siteA = 1 - clean;
  const mastH = def.height + 26;
  const mastNow = mastH * sSpan(p, 0, 0.12);
  const cu = small ? 0.2 : Math.min(0.42, 0.18 + 0.06 * Math.min(W, H)), cv = cu;

  // 1. terreno del cantiere (terra battuta con i solchi delle ruote)
  c.save(); c.globalAlpha *= sSpan(p, 0, 0.05) * (1 - 0.9 * clean);
  sbFill(c, [P(0.02, 0.02, 0.4), P(W - 0.02, 0.02, 0.4), P(W - 0.02, H - 0.02, 0.4), P(0.02, H - 0.02, 0.4)], SITE.dirt);
  if (DETAIL) {
    for (let k = 0; k < 3; k++) { const v = H * (0.35 + 0.18 * k); aline(c, P(0.08, v, 0.4), P(W - 0.08, v + 0.06, 0.4), SITE.dirtD, 0.45, 1.1); }
    for (let k = 0; k < 6 * W * H; k++) { const q = P(0.1 + siteHash(b, k) * (W - 0.2), 0.1 + siteHash(b, k + 50) * (H - 0.2), 0.4); c.fillStyle = k % 2 ? '#b89a72' : '#6f553b'; c.fillRect(q[0], q[1], 0.9, 0.6); }
  }
  c.restore();
  // 2. recinzione dietro
  c.save(); c.globalAlpha *= siteA; siteFence(c, P, W, H, 'back', sSpan(p, 0, 0.04)); c.restore();
  // 3. bagno chimico nell'angolo dietro a destra (prima della struttura: poi l'edificio lo copre)
  if (!small && DETAIL && clean < 1) {
    c.save(); c.globalAlpha *= siteA;
    box(c, b.ax, b.ay, base, W - 0.3, 0.1, W - 0.18, 0.22, 7, { l: '#3f7fc4', r: '#2f62a0', t: '#5a97d8', plain: true });
    c.restore(); set();
  }
  // 4. fusto della gru (dietro: l'edificio davanti lo copre)
  if (crane && mastNow > 0) { c.save(); c.globalAlpha *= 1 - sSpan(p, 0.93, 1); craneMast(c, P, cu, cv, mastNow); c.restore(); }
  // 5. fondazione con i ferri
  const fou = sSpan(p, T.fou[0], T.fou[1]), fm = flat ? 0.06 : small ? 0.14 : 0.12;
  if (fou > 0 && p < T.fin[1]) {
    c.save(); c.globalAlpha *= fou;
    sbFill(c, [P(fm, fm, 1.2), P(W - fm, fm, 1.2), P(W - fm, H - fm, 1.2), P(fm, H - fm, 1.2)], flat ? '#a89a7c' : SITE.slab);
    if (DETAIL && !flat && zr < 6) {
      for (let u = fm + 0.08; u < W - fm; u += 0.12) aline(c, P(u, fm + 0.03, 1.4), P(u, H - fm - 0.03, 1.4), SITE.rebar, 0.6, 0.5);
      for (let v = fm + 0.08; v < H - fm; v += 0.12) aline(c, P(fm + 0.03, v, 1.4), P(W - fm - 0.03, v, 1.4), SITE.rebar, 0.6, 0.5);
    }
    c.restore();
  }
  // 6. l'edificio che sale: grezzo (grigio, col ponteggio e la rete) fino a zr, finito fino a zc. Si disegna in una
  //    tela a parte con la forma VERA dell'edificio, così ponteggio e grezzo non stanno mai per aria sopra prati o cortili
  if (zr > 0) siteRise(c, x, y, b, P, W, H, zr, zc, zmax, flat, clean);
  set();
  // 7. operai, materiali, ruspa (a terra, dentro la recinzione)
  if (DETAIL) {
    c.save(); c.globalAlpha *= siteA;
    if (p < (flat ? 0.4 : 0.3) && !small) wsDozerDraw(0.3 + (W - 0.6) * (0.5 + 0.42 * Math.sin(t * 0.5)), H * 0.62, false, 0.4, Math.min(1.25, 0.8 + 0.15 * Math.min(W, H)));
    set();
    siteMaterials(c, b, P, W, H, p);
    const n = small ? 1 : Math.min(4, 1 + Math.round(Math.sqrt(W * H)));
    for (let k = 0; k < n; k++) {
      const f = 0.5 + 0.45 * Math.sin(t * (0.3 + 0.07 * k) + k * 2.1);
      // a terra lungo i due lati davanti, fuori dall'edificio (tra la struttura e la recinzione)
      const along = k % 2 === 0, u = along ? 0.12 + f * (W - 0.24) : W - 0.09, v = along ? H - 0.09 : 0.12 + f * (H - 0.24);
      siteWorker(c, P(u, v, 0.5), t, k, k === 1);
    }
    c.restore();
  }
  // 8. recinzione davanti con il cancello e il cartello
  c.save(); c.globalAlpha *= siteA; siteFence(c, P, W, H, 'front', sSpan(p, 0, 0.04)); c.restore();
  // 9. testa della gru (sopra tutto): braccio che gira, carrello, gancio con il carico sopra la parte in lavorazione
  if (crane && mastNow >= mastH - 0.5) {
    c.save(); c.globalAlpha *= 1 - sSpan(p, 0.93, 1);
    const L = Math.max(0.9, Math.min(4, Math.max(W, H) * 0.85));
    // il braccio sta quasi sempre di lato (verso +u o verso +v) e gira piano da una parte all'altra: puntato verso
    // chi guarda si confondeva con il fusto
    const sw = Math.sin(t * 0.21 + siteHash(b, 3) * 6), a = Math.PI / 4 + (Math.PI / 4 - 0.1) * Math.tanh(sw * 3) / Math.tanh(3);
    craneTop(c, P, cu, cv, mastH, L, a, t, Math.min(def.height, Math.max(4, zr - (W + H) * 4)), b);
    c.restore();
  }
}

// tela a parte per l'edificio che sale (riusata)
let SITE_CV = null;
function siteCanvas(w, h) {
  if (!SITE_CV) SITE_CV = document.createElement('canvas');
  if (SITE_CV.width < w || SITE_CV.height < h) { SITE_CV.width = Math.max(w, SITE_CV.width); SITE_CV.height = Math.max(h, SITE_CV.height); }
  return SITE_CV;
}
// regione sotto (below) o sopra la linea dei due lati davanti all'altezza z (px): è il "taglio" orizzontale
function siteCut(g, P, W, H, z, below) {
  const e = 0.3, L = P(-e, H + e, z), M = P(W + e, H + e, z), R = P(W + e, -e, z), far = below ? 3000 : -3000;
  g.beginPath();
  g.moveTo(L[0] - 80, L[1]); g.lineTo(L[0], L[1]); g.lineTo(M[0], M[1]); g.lineTo(R[0], R[1]); g.lineTo(R[0] + 80, R[1]);
  g.lineTo(R[0] + 80, M[1] + far); g.lineTo(L[0] - 80, M[1] + far); g.closePath();
}
// 13/12 (l'utente: gioco lento; 16 cantieri = 9 fotogrammi al secondo): prima l'edificio vero si ridisegnava TUTTO a
// ogni fotogramma per ogni cantiere. Ora (siteRiseFast) l'edificio si disegna una volta in una tela (b._site.src) e il
// grezzo che sale si rifà solo quando cambia di mezzo pixel (b._site.cv); negli altri fotogrammi si copia.
function siteRiseFast(c, x, y, b, P, W, H, zr, zc, zmax, flat, clean) {
  const M = c.getTransform(), s = M.a;
  if (window.BCACHE_OFF || s < 1 || s > 6.01 || M.b || M.c || s !== Math.round(s) || game.buildings.get(b.id) !== b) return false;
  const base = game.map[b.ay][b.ax].elev, sig = bcacheSig(b) + '|' + base + '|' + s;
  let S = b._site;
  if (!S || S.sig !== sig) {
    const old = b.build; b.build = null;
    let src; try { src = bcacheRender(b, x, y, s, base); } finally { b.build = old; }
    agSet(c, b.ax, b.ay, base, 0);   // il disegno dell'edificio cambia i riferimenti: si rimettono quelli del cantiere
    if (!src) return false;
    S = b._site = { sig, src, cv: null, key: '' };
  }
  const src = S.src;
  if (!src.w) return true;
  const pad = 14 * s, w = src.w + 2 * pad, h = src.h + 2 * pad, X0 = src.x0 - pad / s, Y0 = src.y0 - pad / s;
  const key = Math.round(zr * 2) + '|' + Math.round(zc * 2) + '|' + Math.round(clean * 20);
  if (!S.cv || S.key !== key) {
    if (!S.cv) { S.cv = document.createElement('canvas'); S.cv.width = w; S.cv.height = h; }
    const g = S.cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
    g.drawImage(src.cv, pad, pad);   // a. l'edificio vero intero
    g.setTransform(s, 0, 0, s, -X0 * s, -Y0 * s);
    agSet(g, b.ax, b.ay, base, 0);
    if (zr < zmax - 0.5) { g.save(); g.globalCompositeOperation = 'destination-out'; siteCut(g, P, W, H, zr, false); g.fill(); g.restore(); }
    if (zc < zmax - 0.5) {
      g.save(); siteCut(g, P, W, H, zc, false); g.clip();
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = flat ? 'rgba(150,128,96,0.78)' : 'rgba(178,175,166,0.84)'; g.fillRect(-1e5, -1e5, 2e5, 2e5);
      if (!flat) {
        g.save(); siteCut(g, P, W, H, zr - 2.2, false); g.clip(); g.fillStyle = 'rgba(96,92,86,0.85)'; g.fillRect(-1e5, -1e5, 2e5, 2e5); g.restore();
        siteScaffold(g, P, W, H, 0.12, zmax, 1 - clean, zr);
      }
      g.restore();
    }
    agSet(c, b.ax, b.ay, base, 0);
    S.key = key;
  }
  c.drawImage(S.cv, X0, Y0, w / s, h / s);
  return true;
}
function siteRise(c, x, y, b, P, W, H, zr, zc, zmax, flat, clean) {
  if (siteRiseFast(c, x, y, b, P, W, H, zr, zc, zmax, flat, clean)) return;
  const def = BUILDINGS[b.kind], M = c.getTransform();
  // riquadro sullo schermo (pixel veri) di tutto l'edificio
  const top = P(0, 0, def.height * 1.6 + 40), lft = P(0, H, 0), rgt = P(W, 0, 0), bot = P(W, H, 0);
  const X0 = Math.floor(M.a * (lft[0] - 50) + M.e), X1 = Math.ceil(M.a * (rgt[0] + 50) + M.e);
  const Y0 = Math.floor(M.d * (top[1] - 10) + M.f), Y1 = Math.ceil(M.d * (bot[1] + 30) + M.f);
  const w = X1 - X0, h = Y1 - Y0;
  if (w <= 0 || h <= 0 || w > 4096 || h > 4096) return;
  const cv = siteCanvas(w, h), g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
  g.setTransform(M.a, 0, 0, M.d, M.e - X0, M.f - Y0);
  // a. l'edificio vero intero (la sua forma)
  const old = b.build; b.build = null;
  try { drawBuildingOn0(g, x, y, b); } finally { b.build = old; }
  agSet(g, b.ax, b.ay, game.map[b.ay][b.ax].elev, 0);
  // b. via tutto quello che sta sopra il grezzo
  if (zr < zmax - 0.5) { g.save(); g.globalCompositeOperation = 'destination-out'; siteCut(g, P, W, H, zr, false); g.fill(); g.restore(); }
  // c. sopra il finito: grezzo (cemento grigio sopra i colori), ponteggio e rete
  if (zc < zmax - 0.5) {
    g.save(); siteCut(g, P, W, H, zc, false); g.clip();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = flat ? 'rgba(150,128,96,0.78)' : 'rgba(178,175,166,0.84)'; g.fillRect(-1e5, -1e5, 2e5, 2e5);
    if (!flat) {
      // bordo fresco in alto (dove si getta il cemento): striscia più scura appena sotto zr
      g.save(); siteCut(g, P, W, H, zr - 2.2, false); g.clip(); g.fillStyle = 'rgba(96,92,86,0.85)'; g.fillRect(-1e5, -1e5, 2e5, 2e5); g.restore();
      siteScaffold(g, P, W, H, 0.12, zmax, 1 - clean, zr);
    }
    g.restore();
  }
  // d. sulla città
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(cv, 0, 0, w, h, X0, Y0, w, h); c.restore();
}

// recinzione: pannelli di rete con i piedi di cemento; 'back' = lati dietro (v = 0, u = 0), 'front' = davanti
function siteFence(c, P, W, H, which, grow) {
  if (grow <= 0) return;
  const e = 0.03, hz = 5.5 * grow;
  const edges = which === 'back' ? [[[e, e], [W - e, e]], [[e, e], [e, H - e]]] : [[[W - e, e], [W - e, H - e]], [[e, H - e], [W - e, H - e]]];
  const gate = which === 'front' && W >= 2 ? [W / 2 - 0.28, W / 2 + 0.28] : null;
  for (const [[u0, v0], [u1, v1]] of edges) {
    const len = Math.hypot(u1 - u0, v1 - v0), n = Math.max(2, Math.round(len / 0.25));
    const front = v0 === v1 && v0 > 0.5;   // lato davanti lungo u: qui il cancello
    for (let k = 0; k < n; k++) {
      const a = k / n, b2 = (k + 1) / n;
      const A = [u0 + (u1 - u0) * a, v0 + (v1 - v0) * a], B = [u0 + (u1 - u0) * b2, v0 + (v1 - v0) * b2];
      if (front && gate && (A[0] + B[0]) / 2 > gate[0] && (A[0] + B[0]) / 2 < gate[1]) continue;   // cancello aperto
      sbFill(c, [P(A[0], A[1], 0.6), P(B[0], B[1], 0.6), P(B[0], B[1], hz), P(A[0], A[1], hz)], 'rgba(235,238,240,0.22)');
      if (DETAIL) {
        aline(c, P(A[0], A[1], hz), P(B[0], B[1], hz), '#d9dde0', 0.9, 0.6);
        aline(c, P(A[0], A[1], 1.2), P(B[0], B[1], 1.2), '#c9cdd0', 0.7, 0.5);
        if (k % 2 === 0 && which === 'front') aline(c, P(A[0], A[1], 2.4), P(B[0], B[1], 2.4), '#e0602a', 0.9, 0.9);   // nastro bianco e rosso
      }
      const f = P(A[0], A[1], 0.4);
      c.fillStyle = '#7d7f82'; c.fillRect(f[0] - 0.9, f[1] - 0.9, 1.8, 1.1);   // piede di cemento
      aline(c, P(A[0], A[1], 0.6), P(A[0], A[1], hz + 0.3), '#b7bcc0', 1, 0.6);
    }
    aline(c, P(u1, v1, 0.6), P(u1, v1, hz + 0.3), '#b7bcc0', 1, 0.6);
  }
  if (which === 'front' && DETAIL && grow >= 1) {
    // cartello giallo di pericolo e tabella del cantiere sul lato davanti
    const s = P(Math.min(0.32, W * 0.3), H - e + 0.005, 3.6);
    c.fillStyle = '#ffd21a'; c.strokeStyle = '#1f1f22'; c.lineWidth = 0.4;
    c.beginPath(); c.moveTo(s[0], s[1] - 2.2); c.lineTo(s[0] + 2, s[1] + 1.3); c.lineTo(s[0] - 2, s[1] + 1.3); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#1f1f22'; c.fillRect(s[0] - 0.2, s[1] - 1, 0.45, 1.3); c.fillRect(s[0] - 0.2, s[1] + 0.55, 0.45, 0.45);
    if (W >= 2) {
      const q0 = P(W - 0.75, H - e + 0.005, 1.6), q1 = P(W - 0.35, H - e + 0.005, 1.6);
      sbFill(c, [q0, q1, [q1[0], q1[1] - 4.2], [q0[0], q0[1] - 4.2]], '#f4f4f0');
      sbFill(c, [[q0[0], q0[1] - 4.2], [q1[0], q1[1] - 4.2], [q1[0], q1[1] - 3.2], [q0[0], q0[1] - 3.2]], '#2f62a0');
      for (let k = 0; k < 3; k++) aline(c, [q0[0] + 0.6, q0[1] - 2.4 + k * 0.8], [q1[0] - 0.6, q1[1] - 2.4 + k * 0.8], '#5a5f66', 0.7, 0.35);
    }
  }
}

// ponteggio (nella tela dell'edificio, solo sopra i suoi pixel): montanti, correnti, tavole, diagonali; la rete verde
// negli ultimi piani sotto il bordo del grezzo zr (le facce +u e +v ai bordi del lotto)
function siteScaffold(c, P, W, H, m, top, alpha, zr) {
  const o = 0.04, uF = W - m + o, vF = H - m + o;
  const faces = [{ a: m - 0.03, b: vF, fix: uF, onU: true }, { a: m - 0.03, b: uF, fix: vF, onU: false }];
  c.save(); c.globalAlpha *= alpha;
  for (const F of faces) {
    const pt = (s, z) => F.onU ? P(F.fix, s, z) : P(s, F.fix, z);
    const len = F.b - F.a, n = Math.max(2, Math.round(len / 0.26));
    for (let z = 4; z <= top; z += 5) {
      aline(c, pt(F.a, z), pt(F.b, z), SITE.pole, 0.95, 0.5);
      if (DETAIL) aline(c, pt(F.a, z - 0.6), pt(F.b, z - 0.6), SITE.plank, 0.9, 0.9);   // tavole
    }
    for (let k = 0; k <= n; k++) {
      const s = F.a + len * k / n;
      aline(c, pt(s, 0.5), pt(s, top), SITE.pole, 1, 0.55);
      if (DETAIL && k < n && k % 2 === 0) {
        const s2 = F.a + len * (k + 1) / n;
        for (let z = 0; z + 5 <= top; z += 10) aline(c, pt(s, z + 0.5), pt(s2, z + 5.5), '#7f8891', 0.8, 0.4);
      }
    }
  }
  c.restore();
  // rete verde: una fascia larga sotto il bordo del grezzo (sopra la parte già finita)
  c.save(); c.globalAlpha *= alpha;
  siteCut(c, P, W, H, zr - 14, false); c.clip();
  c.fillStyle = 'rgba(64,150,88,0.34)'; c.fillRect(-1e5, -1e5, 2e5, 2e5);
  c.restore();
}

// operaio: tuta arancione con la striscia, casco giallo; ogni tanto con la carriola
function siteWorker(c, q, t, k, barrow) {
  const [x, y] = q, sw = Math.sin(t * 5 + k * 1.7) * 0.8, dir = Math.cos(t * (0.35 + 0.07 * k) + k * 2.1) >= 0 ? 1 : -1;
  c.strokeStyle = '#2f3b55'; c.lineWidth = 0.8;
  c.beginPath(); c.moveTo(x - 0.4, y - 2.6); c.lineTo(x - 0.4 + sw * 0.5, y); c.moveTo(x + 0.4, y - 2.6); c.lineTo(x + 0.4 - sw * 0.5, y); c.stroke();
  c.fillStyle = '#ff7a1a'; c.fillRect(x - 1.1, y - 5.6, 2.2, 3.1);
  c.fillStyle = '#f2f2ee'; c.fillRect(x - 1.1, y - 4.3, 2.2, 0.45);
  c.strokeStyle = '#ff7a1a'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x - 1, y - 5.2); c.lineTo(x - 1.4 - sw * 0.3, y - 3); c.moveTo(x + 1, y - 5.2); c.lineTo(x + 1.4 + sw * 0.3, y - 3); c.stroke();
  c.fillStyle = '#e8b98f'; c.beginPath(); c.arc(x, y - 6.4, 0.85, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffd21a'; c.beginPath(); c.arc(x, y - 6.7, 1.0, Math.PI, 0); c.fill(); c.fillRect(x - 1.25, y - 6.8, 2.5, 0.35);
  if (barrow) {   // carriola davanti
    const bx = x + dir * 2.2;
    c.fillStyle = '#3f7fc4'; c.beginPath(); c.moveTo(bx - 1.4, y - 2.6); c.lineTo(bx + 1.4, y - 2.6); c.lineTo(bx + 0.9, y - 1.2); c.lineTo(bx - 0.9, y - 1.2); c.closePath(); c.fill();
    c.fillStyle = '#9a9a92'; c.fillRect(bx - 1.1, y - 3.1, 2.2, 0.6);
    c.fillStyle = '#2b2b30'; c.beginPath(); c.arc(bx + dir * 1.1, y - 0.6, 0.6, 0, Math.PI * 2); c.fill();
  }
}

// materiali vicino alla recinzione davanti: bancale di mattoni, mucchio di sabbia, fascio di ferri
function siteMaterials(c, b, P, W, H, p) {
  if (p > 0.9 || W * H < 2) return;
  const v = H - 0.1, u = W * 0.55;
  const z = 0.5, br = P(u, v - 0.02, z);
  c.fillStyle = '#b07a46'; c.fillRect(br[0] - 2.4, br[1] - 0.8, 4.8, 0.8);   // bancale
  for (let r = 0; r < 3; r++) { c.fillStyle = r % 2 ? '#b8553a' : '#a84a32'; c.fillRect(br[0] - 2.1, br[1] - 1.6 - r * 0.8, 4.2, 0.8); }
  const sd = P(Math.min(W - 0.2, u + 0.4), v - 0.05, z);   // sabbia
  c.fillStyle = '#d9c08a'; c.beginPath(); c.ellipse(sd[0], sd[1] - 0.3, 2.6, 1.6, 0, Math.PI, 0); c.fill();
  c.fillStyle = '#c9ad74'; c.beginPath(); c.ellipse(sd[0] + 0.6, sd[1] - 0.3, 1.4, 0.8, 0, Math.PI, 0); c.fill();
  const r0 = P(Math.max(0.25, u - 0.5), v - 0.04, z + 0.8), r1 = P(Math.max(0.25, u - 0.5) + 0.3, v - 0.04, z + 0.8);
  for (let k = 0; k < 4; k++) aline(c, [r0[0], r0[1] - k * 0.35], [r1[0], r1[1] - k * 0.35], SITE.rebar, 1, 0.5);
}

// fusto della gru a traliccio (facce +u e +v che si vedono) con il basamento di cemento
function craneMast(c, P, cu, cv, h) {
  const s = 0.045;
  sbFill(c, [P(cu - s - 0.03, cv - s - 0.03, 0.5), P(cu + s + 0.03, cv - s - 0.03, 0.5), P(cu + s + 0.03, cv + s + 0.03, 0.5), P(cu - s - 0.03, cv + s + 0.03, 0.5)], '#8d8a83');
  const A = [cu + s, cv - s], B = [cu + s, cv + s], C2 = [cu - s, cv + s];
  for (const [u, v] of [A, B, C2]) aline(c, P(u, v, 0.5), P(u, v, h), SITE.crane, 1, 0.8);
  if (!DETAIL) return;
  for (let z = 0.5, k = 0; z + 3.5 <= h; z += 3.5, k++) {
    const z2 = z + 3.5;
    aline(c, P(A[0], A[1], k % 2 ? z : z2), P(B[0], B[1], k % 2 ? z2 : z), SITE.craneD, 0.9, 0.45);    // faccia +u
    aline(c, P(B[0], B[1], k % 2 ? z : z2), P(C2[0], C2[1], k % 2 ? z2 : z), SITE.craneD, 0.9, 0.45);  // faccia +v
    aline(c, P(A[0], A[1], z2), P(B[0], B[1], z2), SITE.craneD, 0.6, 0.35);
    aline(c, P(B[0], B[1], z2), P(C2[0], C2[1], z2), SITE.craneD, 0.6, 0.35);
  }
}

// testa della gru: controbraccio con i contrappesi (dietro), cabina, cuspide con i tiranti, braccio a traliccio,
// carrello e gancio con il carico che sale e scende sopra il piano dove si lavora
function craneTop(c, P, cu, cv, h, L, a, t, work, b) {
  const d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]];
  const at = (s, o, z) => P(cu + d[0] * s + n[0] * o, cv + d[1] * s + n[1] * o, z);
  const zb = h + 1, w = 0.032;
  // controbraccio
  const Lc = 0.45 * L;
  aline(c, at(0, -w, zb), at(-Lc, -w, zb), SITE.crane, 1, 0.7);
  aline(c, at(0, w, zb), at(-Lc, w, zb), SITE.crane, 1, 0.7);
  if (DETAIL) for (let s = 0; s <= Lc; s += 0.1) aline(c, at(-s, -w, zb), at(-s, w, zb), SITE.craneD, 0.7, 0.4);
  const cw = at(-Lc + 0.06, 0, zb + 0.5);
  c.fillStyle = '#9a9790'; c.fillRect(cw[0] - 2, cw[1] - 3.2, 4, 3.6); c.fillStyle = '#7f7c76'; c.fillRect(cw[0] - 2, cw[1] - 0.6, 4, 1);
  if (DETAIL) aline(c, [cw[0] - 2, cw[1] - 1.9], [cw[0] + 2, cw[1] - 1.9], '#6d6a64', 0.8, 0.4);
  // ralla, cabina e cuspide
  const r = P(cu, cv, h), cab = at(0.05, -0.07, h - 0.5);
  c.fillStyle = '#4a4f57'; c.fillRect(r[0] - 1.8, r[1] - 1.2, 3.6, 1.4);
  c.fillStyle = '#f0ece2'; c.fillRect(cab[0] - 1.5, cab[1] - 3.6, 3, 3.4);
  c.fillStyle = '#5a7fa8'; c.fillRect(cab[0] - 1.2, cab[1] - 3.2, 2.4, 1.4);
  const peak = P(cu, cv, h + 9);
  aline(c, at(0.03, -0.03, zb), peak, SITE.crane, 1, 0.8); aline(c, at(-0.03, 0.03, zb), peak, SITE.crane, 1, 0.8);
  aline(c, peak, at(-Lc, 0, zb + 0.5), '#5a5f66', 0.9, 0.35);   // tiranti
  aline(c, peak, at(L * 0.62, 0, zb + 3.5), '#5a5f66', 0.9, 0.35);
  // braccio: due correnti sotto e uno sopra, con le diagonali
  const zt = s => zb + 5.5 - 2.5 * s / L;
  aline(c, at(0, -w, zb), at(L, -w, zb), SITE.craneD, 1, 1.0);
  aline(c, at(0, w, zb), at(L, w, zb), SITE.crane, 1, 1.0);
  aline(c, at(0, 0, zt(0)), at(L, 0, zt(L)), SITE.crane, 1, 0.9);
  if (DETAIL) for (let s = 0, k = 0; s < L; s += 0.09, k++) {
    const s2 = Math.min(L, s + 0.09);
    aline(c, at(s, k % 2 ? -w : w, zb), at(s2, 0, zt(s2)), SITE.craneD, 0.85, 0.4);
    aline(c, at(s, -w, zb), at(s, w, zb), SITE.craneD, 0.6, 0.35);
  }
  // carrello e gancio
  const ds = L * (0.3 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.31 + 1.3)));
  const tr = at(ds, 0, zb - 0.3);
  c.fillStyle = '#3a3f47'; c.fillRect(tr[0] - 1.2, tr[1] - 0.6, 2.4, 1.2);
  const zh = Math.min(h - 6, work + 7 + 5 * (0.5 + 0.5 * Math.sin(t * 0.55)));
  const hk = at(ds, 0, zh);
  aline(c, [tr[0] - 0.4, tr[1]], [hk[0] - 0.4, hk[1] - 1.2], '#2b2b30', 1, 0.35);
  aline(c, [tr[0] + 0.4, tr[1]], [hk[0] + 0.4, hk[1] - 1.2], '#2b2b30', 1, 0.35);
  c.fillStyle = '#e0602a'; c.fillRect(hk[0] - 0.9, hk[1] - 1.6, 1.8, 1.1);   // bozzello
  // carico: cambia ogni tanto (secchione del calcestruzzo, bancale di mattoni, trave d'acciaio)
  const kind = Math.floor(t / 9 + siteHash(b, 9) * 3) % 3, y = hk[1] + 1.4;
  aline(c, [hk[0], hk[1] - 0.5], [hk[0], y - 1.2], '#2b2b30', 1, 0.35);
  if (kind === 0) { c.fillStyle = '#8d8f93'; c.beginPath(); c.moveTo(hk[0] - 1.6, y - 1.2); c.lineTo(hk[0] + 1.6, y - 1.2); c.lineTo(hk[0] + 0.6, y + 1.6); c.lineTo(hk[0] - 0.6, y + 1.6); c.closePath(); c.fill(); c.fillStyle = '#b6b3aa'; c.fillRect(hk[0] - 1.6, y - 1.4, 3.2, 0.5); }
  else if (kind === 1) { c.fillStyle = '#b07a46'; c.fillRect(hk[0] - 2, y + 0.6, 4, 0.6); for (let k = 0; k < 2; k++) { c.fillStyle = k ? '#b8553a' : '#a84a32'; c.fillRect(hk[0] - 1.8, y - 0.2 - k * 0.8, 3.6, 0.8); } aline(c, [hk[0], y - 1.2], [hk[0] - 1.8, y - 0.9], '#2b2b30', 1, 0.3); aline(c, [hk[0], y - 1.2], [hk[0] + 1.8, y - 0.9], '#2b2b30', 1, 0.3); }
  else { const e = at(ds + 0.12, 0, zh - 1.6), f = at(ds - 0.12, 0, zh - 1.6); aline(c, e, f, '#4a4f57', 1, 1.4); aline(c, [hk[0], y - 1.2], e, '#2b2b30', 0.8, 0.3); aline(c, [hk[0], y - 1.2], f, '#2b2b30', 0.8, 0.3); }
  if (DETAIL) { const lt = P(cu, cv, h + 9.6); c.fillStyle = Math.sin(t * 3) > 0 ? '#ff3a2a' : '#7a1a14'; c.fillRect(lt[0] - 0.5, lt[1] - 0.5, 1, 1); }
}

// polvere quando il cantiere finisce
function drawConstructionPuff(c, b) {
  const q = (animT - b._puff) / CONSTRUCT.puff;
  if (q >= 1 || q < 0) { delete b._puff; return; }
  animSeen = true;
  const D = dimsOf(b), base = game.map[b.ay][b.ax].elev;
  agSet(c, b.ax, b.ay, base, 0);
  const pts = [];
  for (let k = 0; k < 10; k++) { const a = k / 10; pts.push(k < 5 ? [D.w * (0.1 + a * 1.6), D.h + 0.05] : [D.w + 0.05, D.h * (0.1 + (a - 0.5) * 1.6)]); }
  c.save();
  for (const [u, v] of pts) {
    const p = agP(u, v, 2 + q * 6), r = 2 + q * 6;
    c.globalAlpha = 0.45 * (1 - q); c.fillStyle = '#d8cdb8';
    c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}
