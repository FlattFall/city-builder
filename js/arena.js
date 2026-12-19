// ---------- Stadio professionale 10x8 (0.42.0, 19/12, l'utente: "Adesso facciamo anche uno stadio professionale grande figo") ----------
// Catino chiuso: tribune a due anelli tutto intorno al campo (lati dritti e curve negli angoli), palchi vetrati tra i due
// anelli, tetto trasparente appoggiato sulla facciata con la trave dei fari sul bordo interno, due maxischermi sulle
// curve, facciata blu a lamelle con le strisce LED (di notte accese) e la scritta ARENA; fuori la piazza con le
// biglietterie, la statua, le bandiere, i chioschi, lo shop, i furgoni della TV e il pullman della squadra.
// Partite più lunghe e con più gente dello stadio 6x6 (mall.js stadiumTick: STADIUM_PRO), i gol arrivano durante la
// partita e si vedono sui maxischermi; in più i diritti TV.
// Come è fatto il disegno (per l'ordine dei pezzi, docs/come-disegnare-edifici.md):
//  - il catino è diviso in 8 zone (4 lati, 4 curve: AR_REG) che a terra non si sovrappongono; ogni zona è UN pezzo
//    disegnato a mano con dentro il suo ordine (file di sedili, palchi, facciata, dal più lontano al più vicino);
//  - il tetto di ogni zona è un pezzo a parte, più in alto (z 32): si disegna sempre dopo la sua zona;
//  - campo, porte, cartelloni e giocatori stanno dentro il bordo interno (AR.I) e non toccano le zone;
//  - i lati sono divisi in primo anello e resto (arStandPart 'low' e 'up'): gli ultras sono pezzi piccoli appoggiati
//    sul primo anello delle curve ovest ed est, così stanno tra i due; i maxischermi stanno sul tetto.
// Le tribune sono abbastanza basse (30.5 px per 1.8 tile) da non coprire il campo: la cima della tribuna davanti
// nasconde 30.5 / 16 = 1.9 tile dietro di sé, cioè la tribuna stessa e il bordo del prato. Il tetto davanti invece copre un pezzo di
// campo: è di vetro (trasparente), come negli stadi veri.

const AR = {
  W: 10, H: 8,
  I: [2.3, 2.3, 7.7, 5.7],          // bordo interno del catino (il campo e il prato intorno)
  F: [2.9, 2.6, 7.1, 5.4],          // campo (dentro le linee bianche)
  D: 1.8,                           // profondità delle tribune (anche il raggio delle curve, dal vertice del campo)
  low: [0.05, 0.82], zLow: [3, 11], // primo anello: da dove a dove (tile dal bordo interno) e quote
  up: [0.9, 1.74], zUp: [17, 27],   // secondo anello (tra i due: i palchi vetrati)
  rim: 30.5,                        // cima della facciata (alta abbastanza da nascondere le teste dell'ultima fila da dietro)
  rowsLow: 6, rowsUp: 7, wedges: 8, // file di sedili, spicchi di ogni curva
  roof: { in: 0.78, beam: 0.92, glass: 1.48, out: 1.9, zIn: 36, zOut: 34, th: 1.6 },   // tetto: trave dei fari, vetro, fascia esterna
  ultras: [3.4, 4.6],               // tratto (lungo v) dei tifosi che saltano sulle curve ovest (casa) ed est (ospiti)
  HOME: '#2f5fa8', AWAY: '#d23a3a', SEAT: '#3566b4',
};
const AR_REG = { N: [2.3, 0.5, 7.7, 2.3], S: [2.3, 5.7, 7.7, 7.5], W: [0.5, 2.3, 2.3, 5.7], E: [7.7, 2.3, 9.5, 5.7],
  NW: [0.5, 0.5, 2.3, 2.3], NE: [7.7, 0.5, 9.5, 2.3], SE: [7.7, 5.7, 9.5, 7.5], SW: [0.5, 5.7, 2.3, 7.5] };

// strisce del catino: i 4 lati e gli spicchi delle curve. P(t, p) = punto (u, v) a t (0..1 lungo la striscia) e p tile
// dal bordo interno; n = verso fuori
function arStrips() {
  if (arStrips.s) return arStrips.s;
  const [u0, v0, u1, v1] = AR.I, out = [];
  const side = (reg, a, b, n) => out.push({ reg, n, side: true, len: Math.hypot(b[0] - a[0], b[1] - a[1]),
    P: (t, p) => [a[0] + (b[0] - a[0]) * t + n[0] * p, a[1] + (b[1] - a[1]) * t + n[1] * p] });
  side('N', [u0, v0], [u1, v0], [0, -1]); side('S', [u0, v1], [u1, v1], [0, 1]);
  side('W', [u0, v0], [u0, v1], [-1, 0]); side('E', [u1, v0], [u1, v1], [1, 0]);
  const K = AR.wedges;
  for (const [reg, cu, cv, th0] of [['NW', u0, v0, Math.PI], ['NE', u1, v0, 1.5 * Math.PI], ['SE', u1, v1, 0], ['SW', u0, v1, 0.5 * Math.PI]])
    for (let k = 0; k < K; k++) {
      const a = th0 + k / K * Math.PI / 2, b = th0 + (k + 1) / K * Math.PI / 2, m = (a + b) / 2;
      out.push({ reg, k, corner: true, len: b - a, n: [Math.cos(m), Math.sin(m)],
        P: (t, p) => { const th = a + (b - a) * t; return [cu + Math.cos(th) * p, cv + Math.sin(th) * p]; } });
    }
  return (arStrips.s = out);
}
const arPt = (s, t, p, z) => { const q = s.P(t, p); return agP(q[0], q[1], z); };
const arDepth = (u, v) => { const q = rotUV(u, v, SB_R); return q[0] + q[1]; };
const arDepthS = (s, p) => { const q = s.P(0.5, p); return arDepth(q[0], q[1]); };
const arSees = n => { const w = rotVec(n[0], n[1], SB_R); return w[0] + w[1] > 0.02; };
// colore di una faccia verticale con la normale n (luce da sinistra come le facce dei box: +v chiaro, +u scuro)
const arShade = (n, col) => { const w = rotVec(n[0], n[1], SB_R); return shadeC(col, Math.round((w[1] - w[0]) * 10) / 100); };
// quota dei sedili a distanza p dal bordo interno
function arZ(p) {
  const A = AR;
  if (p <= A.low[0]) return A.zLow[0];
  if (p <= A.low[1]) return A.zLow[0] + (p - A.low[0]) / (A.low[1] - A.low[0]) * (A.zLow[1] - A.zLow[0]);
  if (p < A.up[0]) return A.zUp[0];
  if (p <= A.up[1]) return A.zUp[0] + (p - A.up[0]) / (A.up[1] - A.up[0]) * (A.zUp[1] - A.zUp[0]);
  return A.rim;
}
const arRoofZ = p => { const R = AR.roof; return R.zOut + (R.out - p) / (R.out - R.in) * (R.zIn - R.zOut); };
function arQuad(s, t0, t1, pa, za, pb, zb, col) { sbFill(R_C, [arPt(s, t0, pa, za), arPt(s, t1, pa, za), arPt(s, t1, pb, zb), arPt(s, t0, pb, zb)], col); }
function arWall(s, t0, t1, p, z0, z1, col) { sbFill(R_C, [arPt(s, t0, p, z0), arPt(s, t1, p, z0), arPt(s, t1, p, z1), arPt(s, t0, p, z1)], col); }
// lunghezza della striscia a distanza p (lati: dritti; curve: arco)
const arLen = (s, p) => s.corner ? Math.max(0.001, p) * s.len : s.len;
// t lungo la striscia dove passa la coordinata v (curve ovest ed est) o u: per i tratti degli ultras e dei cancelli
const arTv = (s, v) => (v - AR.I[1]) / (AR.I[3] - AR.I[1]);
const arTu = (s, u) => (u - AR.I[0]) / (AR.I[2] - AR.I[0]);

const AR_LED = [13, 19.5, 26];   // quote delle strisce LED della facciata
const AR_FANS_HOME = ['#2f5fa8', '#f4f1e8', '#2f5fa8', '#3a3f47', '#5d8fd6', '#e8e3d6'];
const AR_FANS_AWAY = ['#d23a3a', '#f4f1e8', '#d23a3a', '#3a3f47'];
const AR_SKIN = ['#e8b48a', '#c98f62', '#f0c8a0', '#8d5a3a'];

// ---- una fila di sedili (striscia s, tra pa e pb) con i tifosi sopra ----
function arRow(s, pa, pb, tier, k, O) {
  const za = arZ(pa + 1e-4), zb = arZ(pb - 1e-4);
  const away = s.reg === 'E', base = tier ? '#2d5aa3' : AR.SEAT;
  // file un po' più chiare e più scure (gli schienali), un po' di luce secondo dove guardano
  const w = rotVec(-s.n[0], -s.n[1], SB_R), lit = (w[1] - w[0]) * 0.05 + (k % 2 ? -0.05 : 0.03);
  let col = shadeC(base, Math.round(lit * 100) / 100);
  if (s.corner && s.k % 4 >= 2) col = shadeC(col, 0.08);                         // spicchi più chiari nelle curve
  arQuad(s, 0, 1, pa, za, pb, zb, col);
  if (!DETAIL) return;
  aline(R_C, arPt(s, 0, pa, za), arPt(s, 1, pa, za), 'rgba(236,240,245,0.8)', 1, 0.45);   // gradino davanti alla fila
  // scalette: righe chiare che attraversano le file
  if (s.side) { const L = s.len, n = Math.round(L / 0.9); for (let i = 1; i < n; i++) { const t = i / n; aline(R_C, arPt(s, t, pa, za), arPt(s, t, pb, zb), '#d8dbe0', 1, 0.8); } }
  else if (s.k % 2 === 0) aline(R_C, arPt(s, 0, pa, za), arPt(s, 0, pb, zb), '#d8dbe0', 1, 0.8);
  if (!O.match || !O.fans) return;
  // tifosi seduti (fermi: l'edificio resta in memoria), un fill per colore; gli ultras sono a parte (pezzi che saltano)
  const pc = (pa + pb) / 2, zc = arZ(pc), L = arLen(s, pc), step = 0.055 / Math.max(0.3, O.dens), n = Math.max(1, Math.floor(L / step));
  const skip = tier === 0 && (s.reg === 'W' || s.reg === 'E') ? [arTv(s, AR.ultras[0]) - 0.02, arTv(s, AR.ultras[1]) + 0.02] : null;
  const pal = away ? AR_FANS_AWAY : AR_FANS_HOME, groups = new Map();
  const add = (cl, x, y, ww, hh) => { let a = groups.get(cl); if (!a) groups.set(cl, a = []); a.push(x, y, ww, hh); };
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    if (skip && t > skip[0] && t < skip[1]) continue;
    const h = (i * 7 + k * 13 + (s.k || 0) * 5) % 17;
    if (O.dens < 1 && h / 17 > O.dens + 0.15) continue;                          // posti vuoti
    const p = arPt(s, t, pc, zc);
    add(pal[(i + k * 3) % pal.length], p[0] - 0.45, p[1] - 1.5, 0.9, 1.2);
    add(AR_SKIN[(i * 3 + k) % 4], p[0] - 0.3, p[1] - 2.1, 0.6, 0.6);
  }
  for (const [cl, a] of groups) { R_C.fillStyle = cl; R_C.beginPath(); for (let i = 0; i < a.length; i += 4) R_C.rect(a[i], a[i + 1], a[i + 2], a[i + 3]); R_C.fill(); }
}
// palchi vetrati tra i due anelli (guardano il campo)
function arRiser(s) {
  const p = AR.low[1], z0 = AR.zLow[1], z1 = AR.zUp[0], n = [-s.n[0], -s.n[1]];
  arWall(s, 0, 1, p, z0, z1, arShade(n, '#2a3c52'));
  arWall(s, 0, 1, p, z1 - 0.7, z1, arShade(n, '#e8ecf0'));                       // bordo bianco in alto
  if (!DETAIL) return;
  const L = arLen(s, p), nb = Math.max(1, Math.round(L / 0.2));
  for (let i = 0; i <= nb; i++) { const t = i / nb; if (s.corner && i === nb) break; aline(R_C, arPt(s, t, p, z0 + 0.3), arPt(s, t, p, z1 - 0.7), '#8fa3b8', 1, 0.5); }
  aline(R_C, arPt(s, 0, p, z0 + 2.4), arPt(s, 1, p, z0 + 2.4), '#5d7690', 1, 0.4);   // parapetto dei palchi
  for (let i = 0; i < nb; i++) { const t = (i + 0.3) / nb; aline(R_C, arPt(s, t, p, z0 + 1), arPt(s, t + 0.25 / nb, p, z1 - 1.4), 'rgba(255,255,255,0.3)', 1, 0.5); }   // riflessi
  winGlow(R_C, [arPt(s, 0, p, z0 + 0.3), arPt(s, 1, p, z0 + 0.3), arPt(s, 1, p, z1 - 0.8), arPt(s, 0, p, z1 - 0.8)]);
}
// muretto a bordo campo (solo i lati: nelle curve il bordo interno è un punto)
function arBarrier(s) {
  const n = [-s.n[0], -s.n[1]];
  arWall(s, 0, 1, 0, 0, AR.zLow[0], arShade(n, '#2b4f8f'));
  if (DETAIL) aline(R_C, arPt(s, 0, 0, AR.zLow[0]), arPt(s, 1, 0, AR.zLow[0]), '#eef2f6', 1, 0.6);
}
// facciata: zoccolo, vetrate dell'atrio con i cancelli, fascia bianca, pannelli blu a lamelle con tre strisce LED, cornice
function arFacade(s, O) {
  const p = AR.D, n = s.n, top = AR.rim, sh = col => arShade(n, col);
  arWall(s, 0, 1, p, 0, top, sh('#2c5aa6'));
  arWall(s, 0, 1, p, 0, 1, sh('#4a4f57'));
  arWall(s, 0, 1, p, 1, 7.5, sh('#3c5468'));
  arWall(s, 0, 1, p, 7.5, 9.5, sh('#e9ecef'));
  arWall(s, 0, 1, p, top - 2, top, sh('#f1f3f5'));
  if (!DETAIL) return;
  const L = arLen(s, p);
  // pannelli: ogni tanto uno più chiaro (ritmo della facciata)
  const np = Math.max(1, Math.round(L / 0.24));
  for (let i = 0; i < np; i++) for (const [z0, z1, j] of [[9.5, 13, 0], [13, 19.5, 1], [19.5, top - 2, 2]]) {
    const hsh = (i * 7 + j * 3 + (s.k || 0) * 11 + s.reg.length) % 5;
    if (hsh < 2) arWall(s, i / np, (i + 1) / np, p, z0 + 0.4, z1 - 0.4, sh(hsh ? '#3a6cc0' : '#24508f'));
  }
  const nf = Math.max(1, Math.round(L / 0.12));
  for (let i = 0; i < nf; i++) { const t = i / nf; aline(R_C, arPt(s, t, p, 9.5), arPt(s, t, p, top - 2), '#f2f5f8', 0.7, 0.6); }   // lamelle
  for (const z of AR_LED) aline(R_C, arPt(s, 0, p, z), arPt(s, 1, p, z), '#a8e6ff', 0.95, 0.55);   // strisce LED
  aline(R_C, arPt(s, 0, p, top - 1.1), arPt(s, 1, p, top - 1.1), AR.HOME, 1, 0.5);
  // vetrate dell'atrio: montanti e riflessi; di notte accese
  const nm = Math.max(1, Math.round(L / 0.18));
  for (let i = 0; i < nm; i++) { const t = i / nm; aline(R_C, arPt(s, t, p, 1), arPt(s, t, p, 7.5), '#7f93a6', 1, 0.45); }
  aline(R_C, arPt(s, 0, p, 4.3), arPt(s, 1, p, 4.3), '#7f93a6', 1, 0.35);
  winGlow(R_C, [arPt(s, 0, p, 1.2), arPt(s, 1, p, 1.2), arPt(s, 1, p, 7.3), arPt(s, 0, p, 7.3)]);
  // cancelli d'ingresso sui lati: vano scuro, tornelli, pensilina e il cartello del settore
  if (s.side) {
    const gates = s.reg === 'N' || s.reg === 'S' ? [3.4, 5.0, 6.6].map(u => arTu(s, u)) : [0.5];
    for (const t of gates) {
      const dw = 0.16 / s.len;
      arWall(s, t - dw, t + dw, p, 1, 6.2, '#1c252e');
      for (let j = 0; j < 4; j++) { const tt = t - dw + (j + 0.5) * dw / 2; aline(R_C, arPt(s, tt, p, 1), arPt(s, tt, p, 2.6), '#c8cdd2', 1, 0.5); }
      aline(R_C, arPt(s, t - dw, p, 2.3), arPt(s, t + dw, p, 2.3), '#c8cdd2', 1, 0.5);
      arWall(s, t - dw * 1.25, t + dw * 1.25, p, 6.2, 7.2, sh('#f2c230'));
    }
  }
}
// curva nord e sud (i lati lunghi): la scritta ARENA; curve est e ovest: lo stemma
function arFacadeSigns(s) {
  if (!DETAIL || !s.side) return;
  const word = lsWord('stadiumPro'), B = [AR.I[0] - AR.D, AR.I[1] - AR.D, AR.I[2] + AR.D, AR.I[3] + AR.D];   // riquadro della facciata
  const face = { N: '-v', S: '+v', W: '-u', E: '+u' }[s.reg];
  if (!sbSeen(face)) return;
  if (s.reg === 'N' || s.reg === 'S') {
    const half = word.length * 0.215;
    lsQuad(face, B, 5 - half - 0.18, 5 + half + 0.18, 11.2, 24.8, '#1d3f7d');
    arLetters(face, B, 5 - half, 5 + half, 18, 11, word, '#ffffff');
  } else arCrest(face, B, 4, 18.2);
}
// lettere grandi che di notte si accendono (ogni quadratino della lettera è una finestra sempre accesa)
function arLetters(face, B, t0, t1, zc, zh, word, col) {
  const n = word.length, cw = (t1 - t0) / (n * 4 - 1), ph = zh / 5;
  const flip = agFacePt(face, B, t1, zc)[0] < agFacePt(face, B, t0, zc)[0];
  for (let i = 0; i < n; i++) {
    const g = LS_FONT[word[i]]; if (!g) continue;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (g[y * 3 + x] === '1') {
      const kk = i * 4 + x, a = flip ? t1 - (kk + 1) * cw : t0 + kk * cw, z = zc + zh / 2 - (y + 1) * ph;
      const q = [agFacePt(face, B, a, z), agFacePt(face, B, a + cw, z), agFacePt(face, B, a + cw, z + ph), agFacePt(face, B, a, z + ph)];
      sbFill(R_C, q, winKeyColor(q) || col);
    }
  }
}
// stemma della squadra (scudo blu bordato di bianco con la fascia rossa e la stella)
function arCrest(face, B, tc, zc, k = 1) {
  const P = (dt, dz) => agFacePt(face, B, tc + dt * k, zc + dz * k);
  const shield = k => [P(-0.42 * k, 6 * k), P(0.42 * k, 6 * k), P(0.42 * k, -1.5 * k), P(0, -6.5 * k), P(-0.42 * k, -1.5 * k)];
  sbFill(R_C, shield(1.12), '#f4f6f8');
  sbFill(R_C, shield(1), AR.HOME);
  sbFill(R_C, [P(-0.42, 1.2), P(0.42, 2.6), P(0.42, 0.4), P(-0.42, -1)], AR.AWAY);
  const st = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1.1; st.push(P(Math.cos(a) * r * 0.16, 3.6 - Math.sin(a) * r * 1.6)); }
  sbFill(R_C, st, '#f2c230');
}

// ---- una zona del catino: tutti i suoi pezzi in ordine, dal più lontano ----
// I lati sono divisi in due pezzi: primo anello (part 'low', da 0 a 0.82 dal campo) e il resto (part 'up': palchi,
// secondo anello, facciata). Così gli ultras, appoggiati sul primo anello, stanno tra i due: dietro la tribuna alta
// quando la curva è davanti (19/12: le loro bandiere passavano sopra la facciata). Le curve negli angoli restano intere.
function arSideBox(reg, p0, p1) {
  const [u0, v0, u1, v1] = AR.I;
  return { N: [u0, v0 - p1, u1, v0 - p0], S: [u0, v1 + p0, u1, v1 + p1], W: [u0 - p1, v0, u0 - p0, v1], E: [u1 + p0, v0, u1 + p1, v1] }[reg];
}
function arStandPart(reg, O, part = 'all') {
  const A = AR, low = part !== 'up', up = part !== 'low';
  const box = part === 'all' ? AR_REG[reg] : part === 'low' ? arSideBox(reg, 0, A.low[1]) : arSideBox(reg, A.low[1], A.D);
  return { box, h: part === 'low' ? A.zLow[1] : A.rim, draw() {
    const els = [];
    for (const s of arStrips()) {
      if (s.reg !== reg) continue;
      const inw = [-s.n[0], -s.n[1]], see = arSees(inw);
      if (low) {
        for (let k = 0; k < A.rowsLow; k++) { const pa = A.low[0] + (A.low[1] - A.low[0]) * k / A.rowsLow, pb = A.low[0] + (A.low[1] - A.low[0]) * (k + 1) / A.rowsLow; els.push({ d: arDepthS(s, (pa + pb) / 2), f: () => arRow(s, pa, pb, 0, k, O) }); }
        els.push({ d: arDepthS(s, A.low[0] / 2), f: () => arQuad(s, 0, 1, 0, A.zLow[0], A.low[0], A.zLow[0], '#c2bdb2') });                                   // corridoio a bordo campo
        if (see && s.side) els.push({ d: arDepthS(s, 0), f: () => arBarrier(s) });
        // ingressi del primo anello (vomitori) sui lati
        if (s.side && DETAIL) {
          const n = Math.round(s.len / 1.35);
          for (let i = 0; i < n; i++) {
            const t = (i + 0.5) / n, dw = 0.07 / s.len;
            if ((s.reg === 'W' || s.reg === 'E') && t > arTv(s, AR.ultras[0]) - 0.05 && t < arTv(s, AR.ultras[1]) + 0.05) continue;
            els.push({ d: arDepthS(s, 0.42) + 0.001, f: () => { arQuad(s, t - dw, t + dw, 0.32, arZ(0.32), 0.5, arZ(0.5), '#1e2630'); aline(R_C, arPt(s, t - dw, 0.32, arZ(0.32)), arPt(s, t + dw, 0.32, arZ(0.32)), '#e8ecf0', 1, 0.5); } });
          }
        }
      }
      if (up) {
        for (let k = 0; k < A.rowsUp; k++) { const pa = A.up[0] + (A.up[1] - A.up[0]) * k / A.rowsUp, pb = A.up[0] + (A.up[1] - A.up[0]) * (k + 1) / A.rowsUp; els.push({ d: arDepthS(s, (pa + pb) / 2), f: () => arRow(s, pa, pb, 1, k, O) }); }
        els.push({ d: arDepthS(s, (A.low[1] + A.up[0]) / 2), f: () => arQuad(s, 0, 1, A.low[1], A.zUp[0], A.up[0], A.zUp[0], '#cfcabf') });                  // corridoio dei palchi
        els.push({ d: arDepthS(s, (A.up[1] + A.D) / 2), f: () => arQuad(s, 0, 1, A.up[1], A.rim, A.D, A.rim, snowTop('#f1f3f5')) });                          // cima della facciata
        if (see) {
          els.push({ d: arDepthS(s, A.low[1]), f: () => arRiser(s) });
          els.push({ d: arDepthS(s, A.up[1]), f: () => { arWall(s, 0, 1, A.up[1], A.zUp[1], A.rim, arShade(inw, '#e6eaee')); if (DETAIL) aline(R_C, arPt(s, 0, A.up[1], A.rim - 1.2), arPt(s, 1, A.up[1], A.rim - 1.2), AR.HOME, 1, 0.5); } });   // muro in cima
        }
        if (arSees(s.n)) els.push({ d: arDepthS(s, A.D) + 0.01, f: () => { arFacade(s, O); arFacadeSigns(s); } });
      }
    }
    els.sort((a, b) => a.d - b.d);
    for (const e of els) e.f();
  } };
}

// ---- tetto di una zona: fascia esterna, vetro con le nervature, trave dei fari; sotto, i puntoni sulla facciata ----
function arRoofBox(reg) {
  const R = AR.roof, [u0, v0, u1, v1] = AR.I;
  return { N: [u0, v0 - R.out, u1, v0 - R.in], S: [u0, v1 + R.in, u1, v1 + R.out], W: [u0 - R.out, v0, u0 - R.in, v1], E: [u1 + R.in, v0, u1 + R.out, v1],
    NW: [u0 - R.out, v0 - R.out, u0, v0], NE: [u1, v0 - R.out, u1 + R.out, v0], SE: [u1, v1, u1 + R.out, v1 + R.out], SW: [u0 - R.out, v1, u0, v1 + R.out] }[reg];
}
function arRoofPart(reg) {
  const R = AR.roof;
  return { box: arRoofBox(reg), z: AR.rim + 1.5, h: R.zIn - AR.rim - 1.5, draw() {
    const els = [];
    for (const s of arStrips()) {
      if (s.reg !== reg) continue;
      const inw = [-s.n[0], -s.n[1]];
      if (arSees(s.n)) els.push({ d: arDepthS(s, AR.D) - 0.01, f: () => arStruts(s) });
      els.push({ d: arDepthS(s, (R.glass + R.out) / 2), f: () => { arQuad(s, 0, 1, R.glass, arRoofZ(R.glass), R.out, arRoofZ(R.out), snowTop('#e9edf1')); if (DETAIL) aline(R_C, arPt(s, 0, R.glass, arRoofZ(R.glass)), arPt(s, 1, R.glass, arRoofZ(R.glass)), '#c9d1d9', 1, 0.5); } });
      els.push({ d: arDepthS(s, (R.beam + R.glass) / 2), f: () => arGlass(s) });
      els.push({ d: arDepthS(s, (R.in + R.beam) / 2), f: () => arQuad(s, 0, 1, R.in, arRoofZ(R.in), R.beam, arRoofZ(R.beam), snowTop('#f4f6f8')) });
      if (arSees(inw)) els.push({ d: arDepthS(s, R.in), f: () => arBeamFace(s) });
      if (arSees(s.n)) els.push({ d: arDepthS(s, R.out), f: () => arFascia(s) });
    }
    els.sort((a, b) => a.d - b.d);
    for (const e of els) e.f();
  } };
}
function arGlass(s) {
  const R = AR.roof, za = arRoofZ(R.beam), zb = arRoofZ(R.glass), c = R_C;
  const ga = c.globalAlpha; c.globalAlpha = ga * 0.3;
  arQuad(s, 0, 1, R.beam, za, R.glass, zb, '#dcebf7');
  c.globalAlpha = ga;
  if (!DETAIL) return;
  // nervature radiali e una trave a metà
  const pm = (R.beam + R.glass) / 2;
  if (s.side) { const n = Math.round(s.len / 0.36); for (let i = 0; i <= n; i++) { const t = i / n; aline(c, arPt(s, t, R.beam, za), arPt(s, t, R.glass, zb), '#f4f7fa', 0.9, 0.55); } }
  else aline(c, arPt(s, 0, R.beam, za), arPt(s, 0, R.glass, zb), '#f4f7fa', 0.9, 0.55);
  aline(c, arPt(s, 0, pm, arRoofZ(pm)), arPt(s, 1, pm, arRoofZ(pm)), '#f4f7fa', 0.7, 0.45);
  for (const f of [0.25, 0.7]) aline(c, arPt(s, f, R.beam + 0.05, za), arPt(s, Math.min(1, f + 0.12), R.glass - 0.05, zb), 'rgba(255,255,255,0.35)', 1, 0.5);   // riflessi
}
// faccia interna della trave del tetto: i fari che guardano il campo
function arBeamFace(s) {
  const R = AR.roof, z1 = arRoofZ(R.in), z0 = z1 - 2.6, inw = [-s.n[0], -s.n[1]];
  arWall(s, 0, 1, R.in, z0, z1, arShade(inw, '#d9dee4'));
  if (!DETAIL) return;
  const L = arLen(s, R.in), n = Math.max(1, Math.round(L / 0.16));
  for (let i = 0; i < n; i++) {
    const t0 = (i + 0.2) / n, t1 = (i + 0.8) / n;
    const q = [arPt(s, t0, R.in, z0 + 0.5), arPt(s, t1, R.in, z0 + 0.5), arPt(s, t1, R.in, z1 - 0.6), arPt(s, t0, R.in, z1 - 0.6)];
    sbFill(R_C, q, '#4a4f57');
    const q2 = [arPt(s, t0 + 0.08 / n, R.in, z0 + 0.8), arPt(s, t1 - 0.08 / n, R.in, z0 + 0.8), arPt(s, t1 - 0.08 / n, R.in, z1 - 0.9), arPt(s, t0 + 0.08 / n, R.in, z1 - 0.9)];
    sbFill(R_C, q2, '#fff4cf');   // spente di notte senza partita: le accende arenaNightGlow
  }
}
// bordo esterno del tetto (bianco con la riga blu) e i puntoni a V tra la facciata e il tetto
function arFascia(s) {
  const R = AR.roof, z1 = arRoofZ(R.out), z0 = z1 - R.th;
  arWall(s, 0, 1, R.out, z0, z1, arShade(s.n, '#eef1f4'));
  if (DETAIL) aline(R_C, arPt(s, 0, R.out, z0 + R.th * 0.45), arPt(s, 1, R.out, z0 + R.th * 0.45), AR.HOME, 1, 0.55);
}
function arStruts(s) {
  if (!DETAIL) return;
  const p = AR.D + 0.03, z0 = AR.rim, z1 = arRoofZ(AR.roof.out) - AR.roof.th, L = arLen(s, p), n = Math.max(1, Math.round(L / 0.45));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, dt = 0.12 / (s.corner ? Math.max(0.01, p * s.len) : s.len);
    aline(R_C, arPt(s, t, p, z0), arPt(s, t - dt, p, z1), '#d5dbe1', 1, 0.6);
    aline(R_C, arPt(s, t, p, z0), arPt(s, t + dt, p, z1), '#aab3bc', 1, 0.6);
  }
}

// ---- maxischermo sul tetto della curva (end 'W' o 'E') ----
function arScreen(end, O) {
  const W = end === 'W', R = AR.roof, ua = W ? AR.I[0] - R.beam : AR.I[2] + R.in, ub = W ? AR.I[0] - R.in : AR.I[2] + R.beam;
  const B = [ua, 3.2, ub, 4.8], face = W ? '+u' : '-u', back = W ? '-u' : '+u', z = R.zIn;
  const LEG = hflat('#9aa1a9', '#7d848c', '#b7bdc4');
  return { group: [
    { box: [ua + 0.02, 3.55, ub - 0.02, 3.61], z, h: 3, col: LEG },
    { box: [ua + 0.02, 4.39, ub - 0.02, 4.45], z, h: 3, col: LEG },
    { box: B, z: z + 3, h: 10, col: hflat('#2a2f36', '#1e2328', '#3a4048'), after() {
      if (!DETAIL) return;
      if (sbSeen(back)) {   // il retro: telaio grigio con le travi
        lsQuad(back, B, 3.25, 4.75, z + 3.4, z + 12.6, '#5a6068');
        for (let t = 3.4; t < 4.7; t += 0.3) enLn(agFacePt(back, B, t, z + 3.5), agFacePt(back, B, t + 0.15, z + 12.5), '#6d747c', 0.5);
        enLn(agFacePt(back, B, 3.25, z + 8), agFacePt(back, B, 4.75, z + 8), '#6d747c', 0.5);
        arCrest(back, B, 4, z + 8.2, 0.55);   // lo stemma sul retro
      }
      if (!sbSeen(face)) return;
      const q = [agFacePt(face, B, 3.26, z + 3.5), agFacePt(face, B, 4.74, z + 3.5), agFacePt(face, B, 4.74, z + 12.5), agFacePt(face, B, 3.26, z + 12.5)];
      sbFill(R_C, q, '#0b111a');
      arScreenShow(face, B, z, O);
    } },
  ] };
}
// cosa c'è sul maxischermo: senza partita la scritta e lo stemma; con la partita il risultato, il minuto e il LIVE;
// subito dopo un gol la scritta GOL che lampeggia
function arScreenShow(face, B, z, O) {
  // la faccia si può guardare "da dietro" (scritte girate da lsLetters): allora la squadra di casa va a destra in t
  const flip = agFacePt(face, B, 4.74, z)[0] < agFacePt(face, B, 3.26, z)[0];
  const Q = (t0, t1, z0, z1, col) => lsQuad(face, B, flip ? 8 - t1 : t0, flip ? 8 - t0 : t1, z + z0, z + z1, col);   // t0..t1 da sinistra a destra come si vede
  if (!O.match) {
    Q(3.3, 4.7, 4, 5, AR.HOME);
    lsLetters(face, B, 3.5, 4.5, z + 8.6, 5.6, lsWord('stadiumPro'), '#ffffff');
    return;
  }
  animSeen = true;
  const goal = O.goalAt != null && animT - O.goalAt >= 0 && animT - O.goalAt < 5;
  if (goal && Math.floor((animT - O.goalAt) * 3) % 2 === 0) {
    Q(3.3, 4.7, 3.6, 12.4, O.goalSide ? AR.AWAY : AR.HOME);
    lsLetters(face, B, 3.56, 4.44, z + 8, 6.4, lsWord('arenaGoal'), '#ffffff');
    return;
  }
  const sc = O.score || [0, 0];
  Q(3.32, 3.98, 10.9, 12.3, AR.HOME); Q(4.02, 4.68, 10.9, 12.3, AR.AWAY);           // le due squadre
  lsLetters(face, B, 3.58, 4.42, z + 7.4, 6, Math.min(9, sc[0]) + '-' + Math.min(9, sc[1]), '#ffffff');
  const f = Math.max(0, Math.min(1, (O.minute || 0) / 90));
  Q(3.32, 4.68, 3.8, 4.3, '#2a3038'); if (f > 0) Q(3.32, 3.32 + 1.36 * f, 3.8, 4.3, '#2fbf5a');   // quanto manca alla fine
  if (Math.floor(animT * 1.5) % 2) Q(4.56, 4.66, 9.6, 10.4, '#ff3b30');            // LIVE che lampeggia
}

// ---- ultras: tifosi che saltano con le bandiere e i fumogeni, sulla curva (end 'W' casa, 'E' ospiti) ----
function arUltras(end, O) {
  const W = end === 'W', p0 = 0.12, p1 = 0.74, [va, vb] = AR.ultras;
  const box = W ? [AR.I[0] - p1, va, AR.I[0] - p0, vb] : [AR.I[2] + p0, va, AR.I[2] + p1, vb];
  // appoggiati sul primo anello (pezzo 'low', alto zLow[1]): così vengono dopo di lui e prima o dopo la tribuna alta
  return { box, z: AR.zLow[1], h: 1, draw() {
    if (!O.match || !O.fans || !DETAIL) return;
    animSeen = true;
    const s = arStrips().find(q => q.reg === end), t0 = arTv(s, va), t1 = arTv(s, vb), team = W ? AR.HOME : AR.AWAY;
    const goal = O.goalAt != null && animT - O.goalAt < 6 && (O.goalSide ? !W : W), c = R_C;
    const groups = new Map(), add = (cl, x, y, w, h) => { let a = groups.get(cl); if (!a) groups.set(cl, a = []); a.push(x, y, w, h); };
    // dal più lontano: sulla curva ovest (casa) le file più vicine al campo sono più avanti se la curva guarda lo schermo
    const rows = [0.2, 0.33, 0.46, 0.59, 0.71].map(p => ({ p, d: arDepthS(s, p) })).sort((a, b) => a.d - b.d);
    for (const { p } of rows) {
      const z = arZ(p), n = Math.round((t1 - t0) * s.len / 0.05);
      for (let i = 0; i < n; i++) {
        const t = t0 + (i + 0.5) / n * (t1 - t0), q = arPt(s, t, p, z);
        const j = Math.max(0, Math.sin(animT * (goal ? 11 : 7) + i * 1.3 + p * 9)) * (goal ? 1.6 : 0.9);
        add(i % 3 === 1 ? '#f4f1e8' : team, q[0] - 0.45, q[1] - 1.5 - j, 0.9, 1.2);
        add(AR_SKIN[i % 4], q[0] - 0.3, q[1] - 2.1 - j, 0.6, 0.6);
        if (i % 4 === 2 && (goal || Math.sin(animT * 2 + i) > 0.2)) add('#e8b48a', q[0] - 0.75, q[1] - 2.6 - j, 0.3, 1);   // braccia alzate
      }
      for (const [cl, a] of groups) { c.fillStyle = cl; c.beginPath(); for (let i = 0; i < a.length; i += 4) c.rect(a[i], a[i + 1], a[i + 2], a[i + 3]); c.fill(); }
      groups.clear();
    }
    // bandiere che sventolano
    for (const [f, ph, pp] of [[0.25, 0, 0.3], [0.6, 1.7, 0.45], [0.85, 3.1, 0.28]]) {
      const t = t0 + (t1 - t0) * f, q = arPt(s, t, pp, arZ(pp)), w = Math.sin(animT * 5 + ph), tp = [q[0] + w * 0.7, q[1] - 9];
      enLn([q[0], q[1] - 1.5], tp, '#5a5f67', 0.4);
      sbFill(c, [tp, [tp[0] + 4.2, tp[1] + 0.5 + w * 0.7], [tp[0] + 4.2, tp[1] + 3 + w * 0.7], [tp[0], tp[1] + 2.5]], team);
      sbFill(c, [[tp[0], tp[1] + 1.1], [tp[0] + 4.2, tp[1] + 1.6 + w * 0.7], [tp[0] + 4.2, tp[1] + 2.1 + w * 0.7], [tp[0], tp[1] + 1.6]], '#ffffff');
    }
    // fumogeni: la fiamma e il fumo colorato che sale
    for (const [f, ph] of [[0.4, 0], [0.75, 2.3]]) {
      const t = t0 + (t1 - t0) * f, q = arPt(s, t, 0.4, arZ(0.4));
      c.fillStyle = '#ffd2a0'; c.fillRect(q[0] - 0.4, q[1] - 3.2, 0.8, 0.8);
      c.fillStyle = '#ff5a3c'; c.fillRect(q[0] - 0.6, q[1] - 2.6, 1.2, 0.6);
      for (let k = 0; k < 6; k++) {
        const a = (animT * 0.45 + k / 6 + ph) % 1, r = 1.2 + a * 3.6;
        c.fillStyle = W ? 'rgba(214,230,255,' + (0.55 * (1 - a)).toFixed(3) + ')' : 'rgba(255,110,110,' + (0.45 * (1 - a)).toFixed(3) + ')';   // casa: fumo chiaro (blu sul blu non si vedeva)
        c.beginPath(); c.arc(q[0] + Math.sin(a * 5 + ph) * 1.5 + a * 3, q[1] - 4 - a * 16, r, 0, Math.PI * 2); c.fill();
      }
    }
  } };
}

// ---- in campo: giocatori, pallone, arbitri (solo durante la partita) ----
const AR_FORM = [[0.03, 0.5], [0.2, 0.14], [0.17, 0.38], [0.17, 0.62], [0.2, 0.86], [0.42, 0.16], [0.38, 0.4], [0.38, 0.6], [0.42, 0.84], [0.6, 0.38], [0.6, 0.62]];
function arPlayer(c, p, k, shirt, shorts, h) {
  const run = Math.sin(animT * 9 + k * 1.7), bob = Math.abs(run) * 0.25;
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(p[0] + 0.4, p[1], 1.3, 0.5, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = shirt; c.fillRect(p[0] - 0.65 + run * 0.25, p[1] - h * 0.42, 0.5, h * 0.42); c.fillRect(p[0] + 0.15 - run * 0.25, p[1] - h * 0.42, 0.5, h * 0.42);   // calzettoni
  c.fillStyle = shorts; c.fillRect(p[0] - 0.75, p[1] - h * 0.62 - bob, 1.5, h * 0.24);
  c.fillStyle = shirt; c.fillRect(p[0] - 0.85, p[1] - h * 0.95 - bob, 1.7, h * 0.36);
  c.fillStyle = '#e8b48a'; c.beginPath(); c.arc(p[0], p[1] - h - 0.25 - bob, 0.62, 0, Math.PI * 2); c.fill();
  c.fillStyle = k % 3 ? '#3a2a20' : '#d8b060'; c.fillRect(p[0] - 0.6, p[1] - h - 0.95 - bob, 1.2, 0.45);
}
function arPitchLife(O) {
  const F = AR.F;
  return { box: F, h: 6, draw() {
    if (!O.match || !DETAIL) return;
    animSeen = true;
    const c = R_C, t = animT, X = x => F[0] + x * (F[2] - F[0]), Y = y => F[1] + y * (F[3] - F[1]);
    const bx = 0.5 + 0.36 * Math.sin(t * 0.19) + 0.08 * Math.sin(t * 0.73), by = 0.5 + 0.3 * Math.sin(t * 0.31 + 1) + 0.08 * Math.sin(t * 1.07);
    const shift = (bx - 0.5) * 0.35, list = [];
    for (const home of [true, false]) AR_FORM.forEach(([x0, y0], i) => {
      const k = i + (home ? 0 : 11), gk = i === 0;
      let x = gk ? x0 : x0 + shift * (home ? 1 : -1), y = y0 + (by - 0.5) * (gk ? 0.25 : 0.18);
      if (!gk) { x += Math.sin(t * (0.6 + (k % 5) * 0.07) + k) * 0.03; y += Math.cos(t * (0.5 + (k % 4) * 0.09) + k * 2) * 0.04; }
      const xx = home ? x : 1 - x;
      list.push({ x: xx, y, home, gk, k });
    });
    // chi è più vicino al pallone ci va sopra
    let best = null, bd = 1e9;
    for (const q of list) { if (q.gk) continue; const d = (q.x - bx) ** 2 + (q.y - by) ** 2; if (d < bd) { bd = d; best = q; } }
    if (best) { best.x += (bx - best.x) * 0.75; best.y += (by - best.y) * 0.75; }
    list.push({ x: bx - 0.07, y: by + 0.12, ref: true, k: 40 });
    list.push({ x: Math.min(0.5, bx), y: -0.03, ref: true, k: 41, flag: true }, { x: Math.max(0.5, bx), y: 1.03, ref: true, k: 42, flag: true });
    const pts = list.map(q => ({ q, p: agP(X(Math.max(0, Math.min(1, q.x))), Y(q.y), 0) })).sort((a, b) => a.p[1] - b.p[1]);
    const bp = agP(X(bx), Y(by), 0), lift = Math.abs(Math.sin(t * 2.6)) * 2.2;
    let ballDone = false;
    for (const { q, p } of pts) {
      if (!ballDone && p[1] > bp[1]) { arBall(c, bp, lift); ballDone = true; }
      if (q.ref) arPlayer(c, p, q.k, '#1e1e24', '#1e1e24', 4.1);
      else if (q.gk) arPlayer(c, p, q.k, q.home ? '#f2c230' : '#2fa37a', '#1e1e24', 4.2);
      else arPlayer(c, p, q.k, q.home ? AR.HOME : AR.AWAY, q.home ? '#f4f4f4' : '#1e1e24', 4.2);
      if (q.flag) { c.fillStyle = '#f2c230'; c.fillRect(p[0] + 0.8, p[1] - 4.4, 1, 0.8); }
    }
    if (!ballDone) arBall(c, bp, lift);
  } };
}
function arBall(c, p, lift) {
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(p[0], p[1], 0.7, 0.3, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p[0], p[1] - 0.7 - lift, 0.6, 0, Math.PI * 2); c.fill();
}
// porta: pali e traversa bianchi, rete dietro (u = linea di porta, ub = fondo della rete)
function arGoal(W) {
  const ul = W ? AR.F[0] : AR.F[2], ub = W ? ul - 0.14 : ul + 0.14, v0 = 3.82, v1 = 4.18, H = 3.4;
  return { box: [Math.min(ul, ub), v0 - 0.01, Math.max(ul, ub), v1 + 0.01], h: H, draw() {
    const c = R_C, net = () => {
      for (let i = 0; i <= 6; i++) { const v = v0 + (v1 - v0) * i / 6; enLn(agP(ul, v, H), agP(ub, v, H * 0.55), 'rgba(235,238,242,0.75)', 0.35); enLn(agP(ub, v, H * 0.55), agP(ub, v, 0), 'rgba(235,238,242,0.75)', 0.35); }
      for (const z of [H * 0.18, H * 0.36]) enLn(agP(ub, v0, z), agP(ub, v1, z), 'rgba(235,238,242,0.6)', 0.3);
      for (const v of [v0, v1]) enLn(agP(ul, v, H), agP(ub, v, 0), 'rgba(235,238,242,0.75)', 0.35);
    };
    const posts = () => { for (const v of [v0, v1]) enLn(agP(ul, v, 0), agP(ul, v, H), '#ffffff', 0.85); enLn(agP(ul, v0, H), agP(ul, v1, H), '#ffffff', 0.85); };
    if (arDepth(ul, 4) < arDepth(ub, 4)) { posts(); net(); } else { net(); posts(); }
  } };
}
// cartelloni pubblicitari a bordo campo (LED colorati verso il campo)
function arBoards() {
  const F = AR.F, COLS = ['#e0453a', '#f2c230', '#2fa37a', '#3f6fd9', '#f4f4f4', '#8a4fd9', '#f08a24'];
  const seg = (face, a0, a1) => { const out = []; const n = Math.round((a1 - a0) / 0.42); for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, col = COLS[(i * 3 + face.length + (face[0] === '+' ? 2 : 0)) % COLS.length];
    out.push({ face, a: a + 0.005, b: b - 0.005, z0: 0.3, z1: 2, color: col, paint(c2, P, q) { sbFill(c2, q, col); if (DETAIL) sbFill(c2, [P(0.15, 0.35), P(0.85, 0.35), P(0.85, 0.65), P(0.15, 0.65)], col === '#f4f4f4' ? '#3f6fd9' : '#ffffff'); } }); } return out; };
  const BC = hflat('#3a3f47', '#2c3138', '#4a5058');
  return [
    { box: [F[0] + 0.1, F[1] - 0.1, F[2] - 0.1, F[1] - 0.07], h: 2.3, col: BC, doors: seg('+v', F[0] + 0.1, F[2] - 0.1) },
    { box: [F[0] + 0.1, F[3] + 0.07, F[2] - 0.1, F[3] + 0.1], h: 2.3, col: BC, doors: seg('-v', F[0] + 0.1, F[2] - 0.1) },
    { box: [F[0] - 0.3, F[1] + 0.25, F[0] - 0.27, F[3] - 0.25], h: 2.3, col: BC, doors: seg('+u', F[1] + 0.25, F[3] - 0.25) },
    { box: [F[2] + 0.27, F[1] + 0.25, F[2] + 0.3, F[3] - 0.25], h: 2.3, col: BC, doors: seg('-u', F[1] + 0.25, F[3] - 0.25) },
  ];
}
// panchine delle squadre (tettoie trasparenti) sul lato nord
function arBench(u) {
  return { box: [u - 0.3, AR.I[1] + 0.05, u + 0.3, AR.I[1] + 0.17], h: 3.4, draw(b, z0) {
    const c = R_C, B = [u - 0.3, AR.I[1] + 0.05, u + 0.3, AR.I[1] + 0.17];
    box(c, SB_X, SB_Y, SB_B, ...rotBox([B[0], B[1], B[2], B[1] + 0.04], SB_R), 3.4, hflat('#3a3f47', '#2c3138', '#4a5058'));
    box(c, SB_X, SB_Y, SB_B, ...rotBox([B[0], B[1] + 0.04, B[2], B[3] - 0.03], SB_R), 1.2, hflat('#2f5fa8', '#244c8a', '#3f6fd9'));
    const ga = c.globalAlpha; c.globalAlpha = ga * 0.35;
    sbFill(c, [agP(B[0], B[1], 3.4), agP(B[2], B[1], 3.4), agP(B[2], B[3], 2.6), agP(B[0], B[3], 2.6)], '#d6e8f5');
    c.globalAlpha = ga;
    enLn(agP(B[0], B[3], 2.6), agP(B[2], B[3], 2.6), '#c8cdd2', 0.5);
  } };
}
const arCornerFlag = (u, v) => ({ box: [u - 0.015, v - 0.015, u + 0.015, v + 0.015], h: 4, draw() {
  const p = agP(u, v, 0), q = agP(u, v, 4); enLn(p, q, '#f4f4f4', 0.5);
  sbFill(R_C, [q, [q[0] + 1.6, q[1] + 0.5], [q[0], q[1] + 1.1]], '#f2c230');
} });

// ---- piazza: biglietterie, statua, chioschi, shop, furgoni della TV, pullman ----
function arBooth(u, v) {
  const B = [u - 0.12, v - 0.08, u + 0.12, v + 0.08];
  return { box: B, h: 6, col: hflat('#f4f6f8', '#d3d8de', AR.HOME), doors: ['+v', '-v'].map(face => ({ face, a: u - 0.08, b: u + 0.08, z0: 2.4, z1: 4.8, color: '#9fc4e0' })),
    after(bx, top) { if (DETAIL) agFlatRoof(B, top, AR.HOME, '#5d8fd6'); } };
}
function arKiosk(u, v, col) {
  const B = [u - 0.1, v - 0.13, u + 0.1, v + 0.13];
  return { box: B, h: 5.5, col: hflat('#f1eee6', '#d3cfc5', col), doors: ['+u', '-u'].map(face => ({ face, a: v - 0.09, b: v + 0.09, z0: 2.2, z1: 4.4, color: '#3a3f47', paint(c2, P, q) {
    sbFill(c2, q, '#3a3f47'); if (!DETAIL) return;
    sbFill(c2, [P(0, 1), P(1, 1), P(1.05, 1.35), P(-0.05, 1.35)], col);   // tenda
    c2.fillStyle = '#f2c230'; const m = P(0.5, 0.5); c2.fillRect(m[0] - 0.5, m[1] - 0.5, 1, 1);
  } })) };
}
function arStatue(u, v) {
  return { group: [
    { box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 3.5, col: hflat('#d8d2c4', '#b5ae9f', '#e6e1d6') },
    { box: [u - 0.04, v - 0.04, u + 0.04, v + 0.04], z: 3.5, h: 7, draw() {
      const c = R_C, p = agP(u, v, 3.5), B1 = '#8a5a2a', B2 = '#6a4220';
      enLn([p[0] - 0.6, p[1]], [p[0] - 0.3, p[1] - 3], B2, 0.9);                // gamba d'appoggio
      enLn([p[0] + 0.3, p[1] - 3], [p[0] + 2.2, p[1] - 1.8], B1, 0.9);           // gamba che calcia
      c.fillStyle = B1; c.fillRect(p[0] - 0.9, p[1] - 5.6, 1.6, 2.8);
      enLn([p[0] - 0.8, p[1] - 5.2], [p[0] - 2, p[1] - 6.6], B2, 0.7); enLn([p[0] + 0.6, p[1] - 5.2], [p[0] + 1.8, p[1] - 4.4], B2, 0.7);
      c.beginPath(); c.arc(p[0] - 0.1, p[1] - 6.4, 0.7, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#c8a070'; c.beginPath(); c.arc(p[0] + 2.7, p[1] - 1.5, 0.55, 0, Math.PI * 2); c.fill();   // il pallone di bronzo
      c.fillStyle = 'rgba(255,230,180,0.5)'; c.fillRect(p[0] - 0.8, p[1] - 5.4, 0.4, 2);
    } },
  ] };
}
function arShop(u, v) {
  const B = [u - 0.13, v - 0.32, u + 0.13, v + 0.32];
  return { box: B, h: 7, col: hflat('#f4f6f8', '#d3d8de', '#e4e8ec'), doors: [
    ...['+u', '-u'].map(face => ({ face, a: v - 0.26, b: v + 0.26, z0: 0.5, z1: 5, color: '#9fc4e0', paint(c2, P, q) {
      sbFill(c2, q, '#bfe0f0'); winGlow(c2, q); if (!DETAIL) return;
      for (let i = 0; i < 4; i++) { const a = 0.12 + i * 0.22; sbFill(c2, [P(a, 0.05), P(a + 0.12, 0.05), P(a + 0.12, 0.6), P(a, 0.6)], i % 2 ? AR.HOME : '#f4f4f4'); }   // magliette in vetrina
    } })),
    ...['+u', '-u', '+v', '-v'].map(face => ({ face, a: face[1] === 'u' ? v - 0.32 : u - 0.13, b: face[1] === 'u' ? v + 0.32 : u + 0.13, z0: 5.4, z1: 6.8, color: AR.HOME }))],
    after(bx, top) { if (DETAIL) agFlatRoof(B, top, '#9aa1a9', '#efeae0'); } };
}
// furgone della televisione con la parabola sul tetto
function arTvVan(u, v) {
  return { box: [u - 0.17, v - 0.08, u + 0.17, v + 0.08], h: 15, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(1, 0, SB_R);
    drawVehicle(R_C, { kind: 'van', color: '#f4f4f4', stripe: '#6a3fb8', pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
    if (!DETAIL) return;
    const p = agP(u - 0.06, v, 11.2), c = R_C;
    enLn([p[0], p[1]], [p[0], p[1] - 2.6], '#8a9098', 0.7);                      // palo della parabola
    c.fillStyle = '#c9cfd6'; c.beginPath(); c.ellipse(p[0] - 0.3, p[1] - 4.6, 2.9, 2.1, -0.55, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#eef1f4'; c.beginPath(); c.ellipse(p[0] - 0.6, p[1] - 4.8, 2.4, 1.7, -0.55, 0, Math.PI * 2); c.fill();
    enLn([p[0] - 0.6, p[1] - 4.8], [p[0] + 1.4, p[1] - 6.4], '#7d848c', 0.45);    // illuminatore
    c.fillStyle = '#3a3f47'; c.fillRect(p[0] + 1.1, p[1] - 6.8, 0.8, 0.8);
    const q = agP(u + 0.1, v, 11.2); enLn(q, [q[0], q[1] - 5], '#5a5f67', 0.35);   // antenna
  } };
}
function arTeamBus(u, v) {
  return { box: [u - 0.4, v - 0.13, u + 0.4, v + 0.13], h: 11, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(1, 0, SB_R);
    drawVehicle(R_C, { kind: 'bus', livery: AR.HOME, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
  } };
}

// ============ disegno ============
function drawStadiumPro(c, ax, ay, base, r, match, fans, score, b) {
  withRotRect(10, 8, () => drawArena(c, ax, ay, base, r, { match: !!match, fans: fans || 0, score: score || [0, 0], dens: Math.min(1, (fans || 0) / 4500),
    goalAt: b && b._goalAt, goalSide: b && b._goalSide, minute: b && b.match > 0 ? Math.floor((1 - b.match / STADIUM_PRO.dur) * 90) + 1 : 0 }));
}
function drawArena(c, ax, ay, base, r, O) {
  agSet(c, ax, ay, base, r);
  const A = AR, I = A.I, F = A.F;
  // piazza
  groundRect(c, ax, ay, base, [0.03, 0.03, 9.97, 7.97], r, '#d6d0c2');
  // prato e aiuole negli angoli della piazza (fuori dalle curve)
  for (const [cu, cv, su, sv] of [[I[0], I[1], -1, -1], [I[2], I[1], 1, -1], [I[2], I[3], 1, 1], [I[0], I[3], -1, 1]]) {
    // solo l'angolo vero (lontano dai lati della piazza): tra il bordo del tetto (raggio 1.95) e l'angolo del lotto
    const E = A.D + 0.42, R0 = 1.95, a0 = Math.asin(1.05 / R0), a1 = Math.PI / 2 - a0, at = (x, y) => [cu + su * x, cv + sv * y];
    const pts = [at(E, E), at(E, 1.05)];
    for (let k = 0; k <= 8; k++) { const a = a0 + (a1 - a0) * k / 8; pts.push(at(R0 * Math.cos(a), R0 * Math.sin(a))); }
    pts.push(at(1.05, E));
    groundPoly(c, ax, ay, base, r, pts, '#6fae55');
    if (DETAIL) { const m = [cu + su * (A.D + 0.27), cv + sv * (A.D + 0.27)]; groundPoly(c, ax, ay, base, r, ellipsePts(m[0], m[1], 0.12, 0.12, 12), '#e07aa0'); groundPoly(c, ax, ay, base, r, ellipsePts(m[0], m[1], 0.06, 0.06, 10), '#f2d65a'); }
  }
  if (DETAIL) {   // lastre della piazza e il cerchio davanti all'ingresso principale
    const L = (pts, col, w) => groundLine(c, ax, ay, base, r, pts, col, w);
    for (const v of [0.14, 0.32]) { L([[1.8, v], [8.2, v]], 'rgba(150,140,120,0.35)', 0.5); L([[1.8, 8 - v], [8.2, 8 - v]], 'rgba(150,140,120,0.35)', 0.5); }
    for (const u of [0.14, 0.32]) { L([[u, 1.8], [u, 6.2]], 'rgba(150,140,120,0.35)', 0.5); L([[10 - u, 1.8], [10 - u, 6.2]], 'rgba(150,140,120,0.35)', 0.5); }
    L([[4.4, 7.52], [5.6, 7.52]], 'rgba(47,95,168,0.6)', 0.8);
  }
  // il campo: resta verde anche d'inverno (prato riscaldato), come nello stadio 6x6
  const pitchRect = (bx, col) => { const [u0, v0, u1, v1] = rotBox(bx, r); poly(c, [iso(ax, ay, u0, v0, base), iso(ax, ay, u1, v0, base), iso(ax, ay, u1, v1, base), iso(ax, ay, u0, v1, base)], col); };
  pitchRect(I, '#3e8a39');
  pitchRect(F, '#4fa046');
  if (DETAIL) {
    const n = 12, w = (F[2] - F[0]) / n;
    for (let k = 1; k < n; k += 2) pitchRect([F[0] + k * w, F[1], F[0] + (k + 1) * w, F[3]], '#5aad4f');   // strisce del prato
    const L = (pts, cl) => groundLine(c, ax, ay, base, r, pts, 'rgba(255,255,255,0.88)', 0.6, cl);
    const cu = (F[0] + F[2]) / 2, cv = (F[1] + F[3]) / 2;
    L([[F[0], F[1]], [F[2], F[1]], [F[2], F[3]], [F[0], F[3]]], true); L([[cu, F[1]], [cu, F[3]]]);
    L(ellipsePts(cu, cv, 0.36, 0.36, 28), true);
    for (const s of [-1, 1]) {
      const ue = s < 0 ? F[0] : F[2], ui = ue - s * 0.66, ug = ue - s * 0.22, us = ue - s * 0.44;
      L([[ue, cv - 0.82], [ui, cv - 0.82], [ui, cv + 0.82], [ue, cv + 0.82]]);
      L([[ue, cv - 0.38], [ug, cv - 0.38], [ug, cv + 0.38], [ue, cv + 0.38]]);
      const arc = []; for (let k = 0; k <= 10; k++) { const a = -0.9 + 1.8 * k / 10; arc.push([us - s * Math.cos(a) * 0.36, cv + Math.sin(a) * 0.36]); }
      L(arc.filter(p => s < 0 ? p[0] >= ui - 1e-3 : p[0] <= ui + 1e-3));
      const sp = agP(us, cv, 0); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(sp[0] - 0.4, sp[1] - 0.2, 0.8, 0.4);
    }
    const cs = agP(cu, cv, 0); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(cs[0] - 0.4, cs[1] - 0.2, 0.8, 0.4);
    groundLine(c, ax, ay, base, r, [[4.3, I[1] + 0.22], [4.3, F[1] - 0.12], [5.7, F[1] - 0.12], [5.7, I[1] + 0.22]], 'rgba(255,255,255,0.6)', 0.5);   // area tecnica
  }
  const parts = [];
  for (const reg of Object.keys(AR_REG)) {
    if (reg.length === 1) parts.push(arStandPart(reg, O, 'low'), arStandPart(reg, O, 'up')); else parts.push(arStandPart(reg, O));
    parts.push(arRoofPart(reg));
  }
  parts.push(arScreen('W', O), arScreen('E', O), arUltras('W', O), arUltras('E', O));
  parts.push(arPitchLife(O), arGoal(true), arGoal(false), ...arBoards(), arBench(4.6), arBench(5.4));
  parts.push(arCornerFlag(F[0] - 0.02, F[1] - 0.02), arCornerFlag(F[2] + 0.02, F[1] - 0.02), arCornerFlag(F[2] + 0.02, F[3] + 0.02), arCornerFlag(F[0] - 0.02, F[3] + 0.02));
  // piazza davanti (+v): biglietterie, statua, bandiere, lampioni
  parts.push(arBooth(3.0, 7.78), arBooth(7.0, 7.78), arStatue(5.0, 7.78));
  for (const u of [2.0, 4.0, 6.0, 8.0]) parts.push(pbFlag(u, 7.86, 15, [AR.HOME, '#ffffff', AR.HOME]));
  parts.push(agLamp(1.1, 7.8, 13), agLamp(8.9, 7.8, 13), agLamp(1.1, 0.2, 13), agLamp(8.9, 0.2, 13));
  // dietro (-v): i furgoni della TV e il pullman della squadra
  parts.push(arTvVan(3.0, 0.24), arTvVan(3.6, 0.24), arTeamBus(6.2, 0.25));
  // curve: chioschi a ovest, lo shop a est
  parts.push(arKiosk(0.24, 2.1, '#e0453a'), arKiosk(0.24, 5.9, '#f2c230'), arShop(9.76, 4.0), arKiosk(9.76, 2.1, '#2fa37a'), arKiosk(9.76, 5.9, '#e0453a'));
  parts.push(svBush(0.25, 3.3, 0.07), svBush(0.25, 4.7, 0.07), svBush(9.78, 2.9, 0.06), svBush(9.78, 5.1, 0.06));
  drawParts2(c, ax, ay, base, r, parts);
}

// ---- di notte (daynight.js nightComposite): strisce LED della facciata, fari sotto il tetto, campo illuminato ----
// contorno del catino a distanza p dal bordo interno (punti del mondo all'altezza z), in ordine lungo il perimetro
function arOutline(p, z) {
  const [u0, v0, u1, v1] = AR.I, out = [];
  for (const [cu, cv, a] of [[u1, v0, -Math.PI / 2], [u1, v1, 0], [u0, v1, Math.PI / 2], [u0, v0, Math.PI]])
    for (let k = 0; k <= 8; k++) { const th = a + k / 8 * Math.PI / 2; out.push(agP(cu + Math.cos(th) * p, cv + Math.sin(th) * p, z)); }
  return out;
}
function arenaNightGlow(c, T, z, k, W, H) {
  if (z < 0.5) return;
  let keep = null;
  for (const b of game.buildings.values()) {
    if (b.kind !== 'stadiumPro' || b.build || b.fire) continue;
    const base = game.map[b.ay][b.ax].elev, d = b.ax + b.ay + 18, match = b.match > 0;
    const m = iso(b.ax, b.ay, 5, 4, base), cx = m[0] * z + T.e, cy = m[1] * z + T.f;
    if (cx < -260 * z || cx > W + 260 * z || cy < -220 * z || cy > H + 160 * z) continue;
    if (!keep) keep = [SB_R, SB_X, SB_Y, SB_B, R_C];
    const g = stadiumLightSprite(), r = b.rot || 0, S = q => [q[0] * z + T.e, q[1] * z + T.f];
    const dot = (p, s, a, sp) => { if (nightHidden(p[0], p[1], d)) return; const x = p[0] * z + T.e, y = p[1] * z + T.f; c.globalAlpha = a; c.drawImage(sp || g, x - s * z, y - s * z, 2 * s * z, 2 * s * z); };
    const path = pts => { c.beginPath(); pts.forEach((q, i) => { const s2 = S(q); i ? c.lineTo(s2[0], s2[1]) : c.moveTo(s2[0], s2[1]); }); c.closePath(); };
    withRotRect(10, 8, () => {
      agSet(c, b.ax, b.ay, base, r);
      if (match) {
        // il campo illuminato tutto uguale, solo dentro il bordo in cima alla facciata: fuori c'è la facciata davanti
        c.save();
        path(arOutline(AR.D, AR.rim)); c.clip();
        const I = AR.I; path([agP(I[0], I[1], 0), agP(I[2], I[1], 0), agP(I[2], I[3], 0), agP(I[0], I[3], 0)]);
        c.globalAlpha = 0.32 * k; c.fillStyle = '#d6e6ff'; c.fill();
        c.restore();
        c.globalAlpha = 0.14 * k; c.drawImage(g, cx - 150 * z, cy - 80 * z, 300 * z, 160 * z);
      }
      const R = AR.roof, chase = match ? animT * 2.2 : 0;
      for (const s of arStrips()) {
        const inw = [-s.n[0], -s.n[1]], see = arSees(inw);
        // fari sotto la trave del tetto (accesi solo con la partita)
        if (match) {
          const L = arLen(s, R.in), n = Math.max(1, Math.round(L / 0.16));
          for (let i = 0; i < n; i++) dot(arPt(s, (i + 0.5) / n, R.in, arRoofZ(R.in) - 1.3), see ? 1.6 : 1.1, (see ? 0.85 : 0.35) * k);
        }
        // strisce LED della facciata: sempre un po' accese, con la partita blu e bianche che si rincorrono
        if (!arSees(s.n)) continue;
        const L = arLen(s, AR.D), n = Math.max(1, Math.round(L / 0.12));
        for (const [zz, j] of AR_LED.map((q, i) => [q, i])) for (let i = 0; i < n; i++) {
          const ph = match ? Math.sin((i * 0.35 + j * 1.3 + (s.k || 0) * 1.05) - chase) : 0;
          dot(arPt(s, (i + 0.5) / n, AR.D, zz), match ? 0.9 + 0.35 * Math.max(0, ph) : 0.7, (match ? 0.35 + 0.35 * Math.max(0, ph) : 0.22) * k);
        }
      }
      // maxischermi accesi (si vede ancora quello che c'è scritto)
      for (const W2 of [true, false]) {
        const face = W2 ? '+u' : '-u'; if (!sbSeen(face)) continue;
        const ua = W2 ? AR.I[0] - R.beam : AR.I[2] + R.in, ub = W2 ? AR.I[0] - R.in : AR.I[2] + R.beam, B = [ua, 3.2, ub, 4.8], zs = R.zIn;
        const q = [agFacePt(face, B, 3.26, zs + 3.5), agFacePt(face, B, 4.74, zs + 3.5), agFacePt(face, B, 4.74, zs + 12.5), agFacePt(face, B, 3.26, zs + 12.5)];
        const mid = agFacePt(face, B, 4, zs + 8); if (nightHidden(mid[0], mid[1], d)) continue;
        c.globalAlpha = 0.42 * k; c.fillStyle = '#7f9cc4'; path(q); c.fill();
        c.globalAlpha = 0.16 * k; const ms = S(mid); c.drawImage(g, ms[0] - 26 * z, ms[1] - 16 * z, 52 * z, 32 * z);
      }
      // fumogeni degli ultras (solo la curva che si vede: quella davanti la copre la tribuna)
      if (match && b.fans > 0) for (const end of ['W', 'E']) {
        const s = arStrips().find(q => q.reg === end); if (!arSees([-s.n[0], -s.n[1]])) continue;
        const t0 = arTv(s, AR.ultras[0]), t1 = arTv(s, AR.ultras[1]);
        for (const f of [0.4, 0.75]) { const p = arPt(s, t0 + (t1 - t0) * f, 0.4, arZ(0.4) + 3); dot(p, 3.2, 0.7 * k, nightRedSprite()); dot(p, 7, 0.25 * k, nightRedSprite()); }
      }
    });
    if (match && DETAIL) animSeen = true;
  }
  if (keep) [SB_R, SB_X, SB_Y, SB_B, R_C] = keep;
}
