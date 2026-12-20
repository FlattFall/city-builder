// ---------- Parco divertimenti di notte (amuse-night.js, 0.48.0) ----------
// 20/12, l'utente: "il luna park deve essere molto più luminoso di notte, molte più luci sparse; l'illuminazione di
// notte è un po' strana". Prima: un alone giallo sui lampioni e qualche puntino sulle giostre, tutto il resto blu scuro.
// Adesso due cose, disegnate da nightComposite (daynight.js) dopo il buio:
// 1) LUCE VERA: pozze 'color-dodge' (nightPool) che riportano i colori delle cose illuminate (non un alone che si somma
//    e sembra nebbia): sotto i lampioni e gli archi dei vialetti, davanti ai chioschi, sulle giostre (colorate).
// 2) TANTE LAMPADINE colorate (nightBulbSprite, 'lighter') che si rincorrono, lampeggiano o cambiano colore: contorni
//    delle giostre e dei chioschi, insegna e torri dell'ingresso, binari, archi sopra i vialetti, lucine nel cordolo.
// Coordinate del mondo (prima dello zoom). Lampadina: x, y, colore (indice in APN_COL), grandezza, effetto, indice.
// Pozza: x, y, rx, ry (px del mondo), luce (APN_L), forza. Le luci dei vialetti si ricordano per parco (e._apNP, finché
// il parco non cambia); quelle delle strutture si rifanno a ogni fotogramma (ruota, calcinculo, torre, nave, treni girano).
// Le strutture sono accese finché il parco è aperto, anche quando sono vuote (si muovono solo con la gente).
const APN_COL = ['#ffe6a0', '#ffd03a', '#ff5048', '#ff6ac8', '#5ad2ff', '#6af27a', '#b07aff', '#ff9a30'];   // caldo, giallo, rosso, rosa, azzurro, verde, viola, arancione
const APN_RB = [2, 7, 1, 5, 4, 6, 3];   // arcobaleno
const APN_L = { lamp: [0.92, 0.8, 0.58], warm: [1, 0.88, 0.66], pink: [1, 0.6, 0.86], cyan: [0.6, 0.92, 1], green: [0.6, 1, 0.68], purple: [0.82, 0.62, 1], amber: [1, 0.72, 0.4], white: [0.96, 0.96, 1], red: [1, 0.55, 0.5] };
// effetti: quanto è accesa la lampadina i al tempo t (0..1)
function apnOn(g, i, t) {
  switch (g) {
    case 'm': return ((i + Math.floor(t * 8)) % 4) ? 1 : 0.12;               // insegna: luci che corrono
    case 'up': return (((i - Math.floor(t * 7)) % 5) + 5) % 5 < 2 ? 1 : 0.3;   // salgono
    case 'ch': return (((i - Math.floor(t * 10)) % 6) + 6) % 6 < 3 ? 1 : 0.22; // inseguimento lungo i binari
    case 'alt': return ((i + Math.floor(t * 2.5)) & 1) ? 1 : 0.35;             // una sì e una no
    case 'tw': return 0.6 + 0.4 * Math.sin(t * 3 + i * 2.1);                  // respirano
    case 'fl': return 0.55 + 0.45 * Math.abs(Math.sin(t * 11 + i * 5) * Math.sin(t * 6.7 + i));   // fiamma che trema
    default: return 1;
  }
}
// raccoglitore delle luci di una struttura (dopo agSet: agP sono coordinate del mondo)
function apnCollector() {
  const bu = [], po = [], hide = [];
  const G = {
    bu, po,
    // volume che copre le lampadine basse che gli stanno dietro (es. le zucche dietro la casa stregata)
    body(B, h) { const cs = []; for (const z of [0, h]) for (const [u, v] of [[B[0], B[1]], [B[2], B[1]], [B[2], B[3]], [B[0], B[3]]]) cs.push(agP(u, v, z)); const xs = cs.map(q => q[0]), ys = cs.map(q => q[1]); hide.push({ B, h, d: apDepth((B[0] + B[2]) / 2, (B[1] + B[3]) / 2), x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }); },
    L(u, v, z, ci, s = 1, g = 'st', i = 0) {
      const p = agP(u, v, z);
      for (const o of hide) if (z < o.h && !(u > o.B[0] && u < o.B[2] && v > o.B[1] && v < o.B[3]) && apDepth(u, v) < o.d && p[0] > o.x0 && p[0] < o.x1 && p[1] > o.y0 && p[1] < o.y1) return;
      bu.push(p[0], p[1], ci, s, g, i);
    },
    Lp(p, ci, s = 1, g = 'st', i = 0) { bu.push(p[0], p[1], ci, s, g, i); },
    // pozza a terra (ellisse 2:1) o "in piedi" (cerchio: la luce su una cosa alta)
    pool(u, v, z, R, L, a, flat = true) { const p = agP(u, v, z), rx = apRpx(R); po.push(p[0], p[1], rx, flat ? rx / 2 : rx, L, a); },
    line(a, b, n, ci, s, g, i0 = 0, cis) { for (let i = 0; i <= n; i++) { const t = i / n; G.L(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, cis ? cis[i % cis.length] : ci, s, g, i0 + i); } },
    // anello di lampadine (front: solo la metà che si vede, quella dietro sta dietro la struttura)
    ring(cu, cv, R, z, n, cis, s, g, front, ph = 0) {
      for (let k = 0; k < n; k++) {
        const q = ph + k / n * Math.PI * 2;
        if (front) { const f = rotVec(Math.cos(q), Math.sin(q), SB_R); if (f[0] + f[1] < -0.3) continue; }
        G.L(cu + Math.cos(q) * R, cv + Math.sin(q) * R, z, cis[k % cis.length], s, g, k);
      }
    },
    // contorno in cima a un riquadro (si vede tutto, da sopra), una lampadina ogni step
    edges(B, z, step, cis, s, g, faces = ['+v', '-v', '+u', '-u']) {
      let i = 0;
      for (const f of faces) { const [a, b] = agFaceSpan(f, B); for (let t = a + step / 2; t < b; t += step) G.Lp(agFacePt(f, B, t, z), cis[i % cis.length], s, g, i++); }
    },
  };
  return G;
}
// luci di una struttura del parco (o dell'ingresso) adesso
function apNightOf(b, open) {
  const G = apnCollector(), base = game.map[b.ay][b.ax].elev, r = b.rot || 0, run = !!b.apRun, T = run ? animT : 0, t = animT;
  const B = BUILDINGS[b.kind], wrap = (W, H, fn) => W === H ? withRotSize(W, fn) : withRotRect(W, H, fn);
  agSet(R_C, b.ax, b.ay, base, r);
  const L = APN_L;
  wrap(B.w, B.h, () => {
    switch (b.kind) {
      case 'amusePark': {
        const S = [1.18, 1.1, 2.82, 1.16], TH = 26;
        // insegna: due file di lampadine che corrono e i lati
        for (const f of ['+v', '-v']) if (sbSeen(f)) {
          let i = 0;
          for (let u = 1.18; u <= 2.825; u += 0.082) { G.Lp(agFacePt(f, S, u, 30.4), 0, 0.75, 'm', i); G.Lp(agFacePt(f, S, u, 20.6), 0, 0.75, 'm', i + 2); i++; }
          for (let z = 22.2; z < 30; z += 1.6) { G.Lp(agFacePt(f, S, 1.18, z), 1, 0.75, 'm', i); G.Lp(agFacePt(f, S, 2.82, z), 1, 0.75, 'm', i++); }
        }
        G.pool(2, 1.13, 25.5, 0.8, L.white, 0.45, false);
        // torri a righe: lampadine sugli spigoli che si vedono (salgono), anello sul cornicione, punta della cupola
        for (const [TB, ci, LL] of [[[1.08, 0.5, 1.5, 1.05], 3, L.pink], [[2.5, 0.5, 2.92, 1.05], 4, L.cyan]]) {
          const cs = [[TB[0], TB[1]], [TB[2], TB[1]], [TB[2], TB[3]], [TB[0], TB[3]]], back = cs.reduce((m, q) => apDepth(q[0], q[1]) < apDepth(m[0], m[1]) ? q : m);
          for (const q of cs) { if (q === back) continue; let k = 0; for (let z = 3; z <= TH; z += 2.6) G.L(q[0], q[1], z, k & 1 ? ci : 0, 0.7, 'up', k++); }
          const cu = (TB[0] + TB[2]) / 2, cv = (TB[1] + TB[3]) / 2;
          G.edges([TB[0] - 0.03, TB[1] - 0.03, TB[2] + 0.03, TB[3] + 0.03], TH + 1.6, 0.1, [1, 0], 0.7, 'alt');
          G.L(cu, cv, TH + 1.6 + 13 + 4.5, 1, 1.5, 'tw');
          G.pool(cu, cv, 15, 0.5, LL, 0.55, false);
        }
        // trave viola sopra il cancello
        for (const f of ['+v', '-v']) if (sbSeen(f)) { let i = 0; for (let u = 1.55; u < 2.5; u += 0.1) G.Lp(agFacePt(f, [1.5, 0.66, 2.5, 0.92], u, 16.2), i & 1 ? 2 : 1, 0.7, 'm', i++); }
        // biglietterie: bordo del tetto, punta, luce davanti allo sportello
        for (const BB of [[0.18, 0.9, 0.95, 1.42], [3.05, 0.9, 3.82, 1.42]]) {
          G.edges(BB, 13.2, 0.11, [0, 2], 0.65, 'alt');
          G.L((BB[0] + BB[2]) / 2, (BB[1] + BB[3]) / 2, 22.6, 1, 1, 'tw');
          G.pool((BB[0] + BB[2]) / 2, BB[3] + 0.32, 0, 0.55, L.warm, 0.85);
        }
        // fili dalle torri alle biglietterie
        for (const [a, c] of [[[1.1, 0.78], [0.55, 1.16]], [[2.9, 0.78], [3.45, 1.16]]]) {
          const A = agP(a[0], a[1], TH - 1), C = agP(c[0], c[1], 21);
          for (let i = 1; i < 12; i++) { const k = i / 12; G.Lp([A[0] + (C[0] - A[0]) * k, A[1] + (C[1] - A[1]) * k + Math.sin(Math.PI * k) * 3.2], [2, 1, 4, 5][i % 4], 0.8, 'tw', i); }
        }
        // lampioni davanti, luce calda davanti e dietro il cancello
        for (const [u, v] of [[1.25, 1.85], [2.75, 1.85]]) { G.L(u, v, 12.4, 0, 1.6); G.pool(u, v, 0, 0.9, L.warm, 0.8); }
        G.pool(2, 1.45, 0, 1.4, L.warm, 0.9); G.pool(2, 0.35, 0, 1.0, L.warm, 0.75);
        break;
      }
      case 'apWheel': {
        const HUB = 31, R = 1.2, th = T * 0.12, P = (q, rr) => agP(1.5 + Math.cos(q) * rr, 0.9, HUB + Math.sin(q) * rr * AP_PXT);
        const sw = Math.floor(t * 3);
        for (let k = 0; k < 36; k++) G.Lp(P(th + k / 36 * Math.PI * 2, R), APN_RB[(k + sw) % APN_RB.length], 0.75);
        for (let k = 0; k < 18; k++) G.Lp(P(th + k / 18 * Math.PI * 2, R * 0.86), 0, 0.55, 'alt', k);
        for (let s = 0; s < 8; s++) for (let j = 1; j <= 4; j++) G.Lp(P(th + s / 8 * Math.PI * 2, R * j / 5), 0, 0.6, 'up', j);
        G.Lp(P(0, 0), 1, 2, 'tw');
        for (let k = 0; k < 12; k++) { const h = P(th + k / 12 * Math.PI * 2, R); G.Lp([h[0], h[1] + 5], 0, 0.9); }   // cabine accese
        { const v = apDepth(1.5, 0.62) > apDepth(1.5, 1.18) ? 0.62 : 1.18; G.line([0.78, v, 0], [1.5, v, HUB - 1], 9, 1, 0.6, 'up'); G.line([2.22, v, 0], [1.5, v, HUB - 1], 9, 1, 0.6, 'up'); }   // solo il telaio davanti
        G.edges([2.35, 1.3, 2.8, 1.75], 11.2, 0.11, [0, 4], 0.6, 'alt');
        G.pool(1.5, 0.9, HUB, 1.45, L.pink, 0.42, false); G.pool(1.5, 0.95, 0, 1.6, L.warm, 0.75);
        break;
      }
      case 'apCarousel': {
        G.ring(1, 1, 0.9, 21, 32, [0, 1], 0.7, 'alt', true);
        for (let k = 0; k < 8; k++) {   // nervature del tetto fino alla punta
          const q = k / 8 * Math.PI * 2, f = rotVec(Math.cos(q), Math.sin(q), SB_R);
          if (f[0] + f[1] < -0.2) continue;
          G.line([1 + Math.cos(q) * 0.82, 1 + Math.sin(q) * 0.82, 21.8], [1 + Math.cos(q) * 0.16, 1 + Math.sin(q) * 0.16, 29.5], 3, 2, 0.6, 'up');
        }
        G.L(1, 1, 35.5, 1, 1.5, 'tw');
        G.line([1, 1, 6], [1, 1, 18], 4, 0, 0.6, 'tw');
        G.ring(1, 1, 0.86, 3.2, 20, [1, 2], 0.55, 'm', true);   // bordo della pedana
        G.pool(1, 1, 3, 1.05, L.warm, 0.95); G.pool(1, 1, 14, 0.95, L.amber, 0.5, false);
        break;
      }
      case 'apCups': {
        G.ring(1, 1, 0.88, 2.4, 26, [3, 4, 1], 0.65, 'alt', true);
        G.ring(1, 1, 0.62, 2.6, 14, [0], 0.5, 'tw', true);
        G.pool(1, 1, 0, 1.1, L.pink, 0.8); G.pool(1, 1, 8, 0.7, L.cyan, 0.35, false);
        break;
      }
      case 'apSwings': {
        const ZT = 31, th = T * 1.4, spin = run ? 0.6 + 0.4 * Math.sin(T * 0.35) : 0, al = spin * 0.95, rr = 0.5 + 15 / AP_PXT * Math.sin(al);
        G.ring(1, 1, 0.64, ZT, 24, [3, 0], 0.7, 'm', true, th);
        G.L(1, 1, ZT + 12.4, 1, 1.4, 'tw');
        for (let k = 0; k < 12; k++) { const q = th + k / 12 * Math.PI * 2; G.L(1 + Math.cos(q) * rr, 1 + Math.sin(q) * rr, ZT - 15 * Math.cos(al) + 0.6, APN_RB[k % APN_RB.length], 0.6); }
        const w = apRpx(0.11) * 0.8; let k = 0;
        for (let z = 4; z <= ZT; z += 3) { const p = agP(1, 1, z); G.Lp([p[0] - w, p[1]], 6, 0.6, 'up', k); G.Lp([p[0] + w, p[1]], 0, 0.6, 'up', k++); }
        G.pool(1, 1, 2, 1.2, L.pink, 0.8); G.pool(1, 1, 22, 0.9, L.purple, 0.4, false);
        break;
      }
      case 'apSpiral': {
        const ZT = 40, TURNS = 2.5, Q0 = Math.PI / 2, n = 46;
        for (let i = 0; i <= n; i++) {
          const f = i / n, q = Q0 + f * TURNS * Math.PI * 2, z = ZT - 2 - (ZT - 4) * f, d = rotVec(Math.cos(q), Math.sin(q), SB_R);
          if (d[0] + d[1] < -0.2) continue;
          G.L(1 + Math.cos(q) * 0.57, 1 + Math.sin(q) * 0.57, z + 1.8, i & 1 ? 1 : 2, 0.6, 'up', n - i);
        }
        G.ring(1, 1, 0.36, ZT + 6.3, 10, [0], 0.6, 'alt', true);
        G.L(1, 1, ZT + 20, 2, 0.9, 'tw');
        G.pool(1, 1, 0, 1.1, L.amber, 0.8); G.pool(1, 1, ZT / 2, 0.7, L.warm, 0.4, false); G.pool(1.42, 1.66, 0, 0.35, L.cyan, 0.6);
        break;
      }
      case 'apDrop': {
        const TOP = 92, z = apDropZ(T), w = apRpx(0.15) * 0.75;
        let k = 0;
        for (let zz = 6; zz <= TOP - 2; zz += 4) { const p = agP(1, 1, zz); G.Lp([p[0] - w, p[1]], 4, 0.6, 'up', k); G.Lp([p[0] + w, p[1]], 0, 0.6, 'up', k++); }
        G.ring(1, 1, 0.24, TOP - 3.5, 12, [2, 1], 0.6, 'alt', true);
        G.L(1, 1, TOP + 12.4, 2, 1.3, 'tw');
        G.ring(1, 1, 0.43, z + 1.5, 14, APN_RB, 0.6, 'st', true, t * 0.5);
        G.edges([1.6, 1.6, 1.92, 1.92], 7.2, 0.1, [0, 4], 0.55, 'alt');
        G.pool(1, 1, 2, 1.0, L.cyan, 0.75); G.pool(1, 1, z, 0.55, L.white, 0.45, false);
        break;
      }
      case 'apBumper': {
        const ZR = 22;
        G.edges([0.12, 0.12, 2.88, 1.88], ZR + 2, 0.14, [0, 4, 1], 0.6, 'm');
        for (const [u, v] of [[0.18, 0.18], [2.82, 0.18], [0.18, 1.82], [2.82, 1.82]]) G.line([u, v, 2], [u, v, ZR - 1], 6, 1, 0.55, 'up');
        if (run) for (let j = 0; j < 3; j++) { const s = Math.floor(t * 7) + j * 13; G.L(0.3 + 2.4 * hash(s, j, 41), 0.3 + 1.4 * hash(s, j, 42), ZR - 0.6, 4, 1.4); }   // scintille sulla rete
        G.pool(1.5, 1, 0, 1.45, L.purple, 0.75); G.pool(1.5, 1, 0, 0.9, L.cyan, 0.4);
        break;
      }
      case 'apHaunted': {
        G.body([0.25, 0.2, 2.0, 0.92], 31); G.body([2.06, 0.22, 2.62, 0.78], 52);
        for (const [u, v] of [[1.75, 1.3], [2.05, 1.55], [2.45, 1.35], [2.6, 1.7]]) G.L(u, v, 1.8, 7, 1.0, 'fl', Math.round(u * 10));
        for (const u of [0.95, 1.45]) G.L(u, 1.08, 11.6, 7, 1.2, 'fl', Math.round(u * 7));
        G.L(2.34, 0.5, 50, 5, 0.8, 'tw');
        G.pool(0.55, 1.45, 0, 0.7, L.green, 0.6); G.pool(1.2, 1.1, 0, 0.45, L.green, 0.8); G.pool(1.1, 0.56, 12, 1.3, L.purple, 0.35, false);
        G.pool(2.2, 1.5, 0, 0.6, L.amber, 0.55);
        break;
      }
      case 'apPirate': {
        const PIV = 38, ARM = 24, ph = run ? 0.95 * Math.sin(T * 1.05) : 0, cp = Math.cos(ph), sp = Math.sin(ph);
        const P = (a, w, z) => { const X = a * AP_PXT, Z = (PIV - ARM) + z - PIV, X2 = X * cp - Z * sp, Z2 = PIV + X * sp + Z * cp; return agP(1.5 + X2 / AP_PXT, 1 + w, Z2); };
        for (const v of [0.36, 1.64]) {   // il telaio dietro la nave: solo la punta
          if (apDepth(1.5, v) >= apDepth(1.5, v === 0.36 ? 1.64 : 0.36)) { G.line([0.68, v, 1], [1.5, v, PIV - 1], 10, 1, 0.6, 'up', 0, [1, 2]); G.line([2.32, v, 1], [1.5, v, PIV - 1], 10, 1, 0.6, 'up', 0, [1, 2]); }
          G.L(1.5, v, PIV + 1.5, 0, 1.2, 'tw');
        }
        const ws = sbSeen('+v') ? 1 : -1, Lh = 1.05;
        for (let k = 0; k <= 14; k++) { const a = -Lh + 2 * Lh * k / 14, w = 0.3 * Math.sqrt(Math.max(0, 1 - Math.pow(a / (Lh + 0.05), 6))), rise = Math.pow(Math.abs(a) / Lh, 3) * 6; G.Lp(P(a, w * ws, rise + 0.6), APN_RB[k % APN_RB.length], 0.6, 'm', k); }
        G.Lp(P(0, 0, 22.5), 2, 1, 'tw');
        G.pool(1.5, 1, 0, 1.6, L.amber, 0.75); G.pool(1.5, 1, 22, 1.0, L.warm, 0.3, false);
        break;
      }
      case 'apStage': {
        G.line([0.25, 0.88, 28.8], [2.75, 0.88, 28.8], 22, 0, 0.6, 'm', 0, APN_RB);
        G.line([0.45, 1.0, 5.4], [2.55, 1.0, 5.4], 12, 0, 0.6, 'st');
        G.edges([0.32, 0.1, 2.68, 0.26], 28, 0.14, [1, 3], 0.55, 'alt');
        for (let k = 0; k < 6; k++) {   // fari che si muovono sul palco
          const on = !run || Math.sin(t * 3 + k * 1.7) > -0.3;
          G.L(0.5 + k * 0.4, 0.88, 24.6, APN_RB[k], 1.1);
          if (on) G.pool(0.5 + k * 0.4 + (run ? Math.sin(t + k) * 0.15 : 0), 0.62, 5, 0.3, [L.pink, L.cyan, L.amber, L.green, L.purple, L.warm][k], 0.85);
        }
        G.pool(1.5, 0.62, 18, 1.2, L.purple, 0.35, false); G.pool(1.5, 1.5, 0, 1.0, L.warm, 0.55);
        break;
      }
      case 'apIce': G.edges([0.2, 0.16, 0.8, 0.6], 11.2, 0.09, [3, 0], 0.55, 'alt'); G.pool(0.5, 0.38, 16, 0.32, L.pink, 0.7, false); G.L(0.5, 0.38, 20.8, 1, 0.8, 'tw'); G.pool(0.5, 0.85, 0, 0.55, L.warm, 0.85); break;
      case 'apCandy': G.edges([0.2, 0.28, 0.8, 0.64], 16.3, 0.09, [2, 0], 0.55, 'alt'); G.L(0.4, 0.46, 11, 1, 0.9, 'tw'); G.pool(0.5, 0.86, 0, 0.5, L.warm, 0.85); G.pool(0.5, 0.46, 12, 0.35, L.amber, 0.45, false); break;
      case 'apGifts': G.edges([0.16, 0.16, 0.7, 0.62], 12.2, 0.09, [6, 1], 0.55, 'alt'); G.pool(0.45, 0.86, 0, 0.5, L.warm, 0.8); G.pool(0.55, 0.4, 14, 0.4, L.purple, 0.4, false); break;
      case 'apFood': G.edges([0.14, 0.12, 1.34, 1.02], 14.6, 0.12, [2, 1], 0.6, 'm'); G.pool(1, 1.5, 0, 0.85, L.warm, 0.9); G.pool(0.74, 0.57, 20, 0.5, L.amber, 0.4, false); break;
      case 'apWC': G.L(0.5, 0.66, 9, 4, 0.8); G.pool(0.5, 0.75, 0, 0.45, L.white, 0.65); break;
      case 'apGarden': for (const [u, v] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) G.L(u, v, 0.6, 1, 0.55, 'tw', Math.round(u * 9 + v * 3)); G.pool(0.5, 0.5, 4, 0.42, L.green, 0.55, false); break;
      case 'apFountain': {
        const ci = Math.floor(t / 2.5) % 4;
        G.ring(1, 1, 0.6, 1.2, 12, [[4, 3, 6, 5][ci], 0], 0.8, 'tw');
        G.pool(1, 1, 1, 0.85, [L.cyan, L.pink, L.purple, L.green][ci], 0.85);
        G.L(1, 1, 13, 0, 1.2, 'tw');
        break;
      }
      case 'apCoaster': case 'apKiddie': case 'apFlume': {
        const TR = b.kind === 'apCoaster' ? apCoasterTrack() : b.kind === 'apKiddie' ? apKiddieTrack() : apFlumeTrack();
        const step = b.kind === 'apKiddie' ? 0.3 : b.kind === 'apCoaster' ? 0.32 : 0.36, cis = b.kind === 'apCoaster' ? [4, 6] : b.kind === 'apKiddie' ? [5, 1] : [0, 4];
        let i = 0;
        for (let s = 0; s < TR.len - 0.05; s += step) {
          const o = apTrackAt(TR, s), lift = b.kind === 'apCoaster' && s > 1.3 && s < 3.4, off = b.kind === 'apFlume' ? 0.15 : 0;
          G.L(o.u - o.hv * off, o.v + o.hu * off, o.z + (b.kind === 'apFlume' ? 3.2 : 0.9), lift ? 2 : cis[i & 1], 0.6, 'ch', i++);
        }
        const tm = AP_TIMES[b.kind === 'apCoaster' ? 'coaster' : b.kind === 'apKiddie' ? 'kiddie' : 'flume'];
        if (run && tm && b.kind !== 'apFlume') { const o = apTrackAt(TR, tm.at(animT) + 0.13); G.L(o.u, o.v, o.z + 3, 0, 1.3); }   // faro del treno
        if (b.kind === 'apCoaster') {
          G.edges([1.22, 3.45, 2.74, 3.92], 13.2, 0.1, [0, 1], 0.6, 'm');
          G.edges([0.3, 3.5, 0.95, 3.95], 10.2, 0.1, [1, 0], 0.55, 'alt');
          const top = apTrackAt(TR, 3.8); G.L(top.u, top.v, top.z + 5, 2, 1.4, 'tw');
          G.pool(2, 3.7, 0, 0.85, L.warm, 0.9); G.pool(3, 2, 0, 1.2, L.cyan, 0.55); G.pool(3, 2, 30, 1.8, L.purple, 0.22, false);
        } else if (b.kind === 'apKiddie') {
          G.L(1.5, 1.7, 21, 5, 0.9, 'tw'); G.pool(1.5, 1.7, 10, 0.6, L.red, 0.55, false); G.pool(1.5, 2.8, 0, 0.7, L.warm, 0.85);
        } else {
          G.edges([0.06, 1.12, 0.38, 2.18], 12.2, 0.1, [0, 5], 0.55, 'alt');
          G.pool(0.25, 1.65, 0, 0.7, L.warm, 0.85); G.pool(4.15, 2.55, 0, 0.75, L.cyan, 0.75); G.pool(2.4, 1.6, 0, 1.0, L.green, 0.4);
        }
        break;
      }
    }
  });
  return G;
}

// luci dei vialetti di un parco: lampioni, archi, lucine nel cordolo (ricordate finché il parco non cambia)
function apPathNight(e) {
  if (e._apNP && e._apNP.ver === AP_STATE.ver) return e._apNP;
  const N = game.size, lamps = [], arches = [], curbs = [], tiles = [];
  for (const key of e._apTiles) {
    const x = key % N, y = (key - x) / N, open = apTileOpen(x, y), pr = apTileProps(x, y, open), h = cornerHeights(x, y), d = x + y + 1;
    const W = (u, v, z) => { const p = iso(x, y, u, v, heightIn(h, u, v)); return [p[0], p[1] - z]; };
    if (pr.lamp) lamps.push({ p: W(pr.lamp[0], pr.lamp[1], 14.6), g: W(pr.lamp[0], pr.lamp[1], 0), d });
    if (pr.arch) { const pts = apArchPts(pr.arch); arches.push({ bulbs: pts.slice(1, -1).map(q => W(q[0], q[1], q[2] - 0.4)), star: W(pts[0][0] + (pts[pts.length - 1][0] - pts[0][0]) / 2, pts[0][1] + (pts[pts.length - 1][1] - pts[0][1]) / 2, AP_ARCH.TOP + 2.2), g: W(0.5, 0.5, 0), d }); }
    for (const q of apTileCurbs(open)) curbs.push(...W(q[0], q[1], 0.8), d);
    { const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => W(u, v, 0)); tiles.push(q[0][0], q[0][1], q[1][0], q[1][1], q[2][0], q[2][1], q[3][0], q[3][1]); }
  }
  return (e._apNP = { ver: AP_STATE.ver, lamps, arches, curbs, tiles });
}

// disegno (chiamato da nightComposite: buio già fatto, 'lighter' attivo, trasformazione dello schermo = identità)
function apNightGlow(c, T, z, k, W, H, gl) {
  if (z < 1) return;
  const parks = apParks().filter(e => e.apOpen && !e.build && e._apTiles);
  if (!parks.length) return;
  const keep = [SB_R, SB_X, SB_Y, SB_B, R_C], t = animT;
  const SX = x => x * z + T.e, SY = y => y * z + T.f;
  const pools = [], bulbs = [], clips = [];   // pozze: x, y, rx, ry, L, a (schermo); lampadine: x, y, colore, raggio, forza
  // lampadine di un gruppo: scarta quelle fuori dallo schermo o dietro un edificio disegnato dopo (prima si scelgono
  // gli edifici che possono coprire il gruppo, così il controllo per ogni lampadina è corto)
  const blds = NIGHT.blds;
  const occl = (x0, y0, x1, y1, d) => { const o = []; for (let i = 0; i < blds.length; i += 5) if (blds[i] > d && blds[i + 3] > x0 && blds[i + 1] < x1 && blds[i + 4] > y0 && blds[i + 2] < y1) o.push(blds[i + 1], blds[i + 2], blds[i + 3], blds[i + 4]); return o; };
  const hid = (o, x, y) => { for (let i = 0; i < o.length; i += 4) if (x > o[i] && x < o[i + 2] && y > o[i + 1] && y < o[i + 3]) return true; return false; };
  const thin = z < 3;
  const addBulb = (o, x, y, ci, s, a) => { if (a * k < 0.03 || hid(o, x, y)) return; const sx = SX(x), sy = SY(y); if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) return; bulbs.push(sx, sy, ci, s * 2.4 * z, a); };
  try {
    for (const e of parks) {
      // vialetti
      const NP = apPathNight(e);
      const small = z < 3;   // da più lontano niente lucine nel cordolo (sarebbero un puntino ciascuna)
      clips.push(NP.tiles);
      for (const L of NP.lamps) {
        if (nightHidden(L.p[0], L.p[1], L.d)) continue;
        pools.push(SX(L.g[0]), SY(L.g[1]), 24 * z, 12 * z, APN_L.lamp, 0.7);
        bulbs.push(SX(L.p[0]), SY(L.p[1]), 0, 3.2 * z, 0.9);
      }
      for (const A of NP.arches) {
        pools.push(SX(A.g[0]), SY(A.g[1]), 24 * z, 12 * z, APN_L.lamp, 0.6);
        const o = occl(A.g[0] - 40, A.g[1] - 40, A.g[0] + 40, A.g[1] + 5, A.d);
        A.bulbs.forEach((q, i) => addBulb(o, q[0], q[1], APN_RB[(i + Math.floor(t * 3)) % APN_RB.length], 0.62, apnOn('m', i, t)));
        addBulb(o, A.star[0], A.star[1], 1, 1.2, apnOn('tw', A.d, t));
      }
      if (!small) { const C = NP.curbs; for (let i = 0; i < C.length; i += 3) { const sx = SX(C[i]), sy = SY(C[i + 1]); if (sx < -10 || sy < -10 || sx > W + 10 || sy > H + 10 || nightHidden(C[i], C[i + 1], C[i + 2])) continue; bulbs.push(sx, sy, 0, 1.1 * z, 0.55 + 0.25 * Math.sin(t * 1.7 + i)); } }
      // strutture accese (anche vuote) finché il parco è aperto
      for (const b of [e, ...(e._apRides || [])]) {
        if (b.build || (b !== e && !b._apLinked)) continue;
        const D = dimsOf(b), d = b.ax + b.ay + D.w + D.h, G = apNightOf(b, true);
        const P = G.po; for (let i = 0; i < P.length; i += 6) pools.push(SX(P[i]), SY(P[i + 1]), P[i + 2] * z, P[i + 3] * z, P[i + 4], P[i + 5]);
        const U = G.bu; if (!U.length) continue;
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let i = 0; i < U.length; i += 6) { if (U[i] < x0) x0 = U[i]; if (U[i] > x1) x1 = U[i]; if (U[i + 1] < y0) y0 = U[i + 1]; if (U[i + 1] > y1) y1 = U[i + 1]; }
        const o = occl(x0, y0, x1, y1, d);
        // da lontano le lampadine piccole si toccano: se ne tiene due su tre (le catene di luci si vedono uguali)
        for (let i = 0, j = 0; i < U.length; i += 6, j++) { if (thin && U[i + 3] < 0.9 && j % 3 === 2) continue; addBulb(o, U[i], U[i + 1], U[i + 2], U[i + 3], apnOn(U[i + 4], U[i + 5], t)); }
      }
    }
  } finally { [SB_R, SB_X, SB_Y, SB_B, R_C] = keep; }
  const PT = window.__APNT; let pt0 = PT ? performance.now() : 0;
  // 1) luce vera: le cose illuminate ritrovano i loro colori. Prima un po' di luce calda su tutti i vialetti (il parco
  // brilla, non solo sotto i lampioni), solo dentro i vialetti: sul prato faceva un bordo verde acceso
  c.globalCompositeOperation = 'color-dodge';
  for (const TL of clips) {
    c.save(); c.beginPath();
    for (let i = 0; i < TL.length; i += 8) { c.moveTo(SX(TL[i]), SY(TL[i + 1])); c.lineTo(SX(TL[i + 2]), SY(TL[i + 3])); c.lineTo(SX(TL[i + 4]), SY(TL[i + 5])); c.lineTo(SX(TL[i + 6]), SY(TL[i + 7])); c.closePath(); }
    c.clip(); c.globalCompositeOperation = 'color-dodge'; c.globalAlpha = 0.42 * k; c.fillStyle = nightLightFill(APN_L.lamp); c.fillRect(0, 0, W, H);
    c.restore();
  }
  if (PT) { PT.clip += performance.now() - pt0; pt0 = performance.now(); }
  c.globalCompositeOperation = 'color-dodge';
  for (let i = 0; i < pools.length; i += 6) nightPool(c, pools[i], pools[i + 1], pools[i + 2], pools[i + 3], pools[i + 4], pools[i + 5] * k);
  if (PT) { PT.pools += performance.now() - pt0; pt0 = performance.now(); PT.np += pools.length / 6; PT.nb += bulbs.length / 5; }
  // 2) lampadine
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < bulbs.length; i += 5) {
    const a = bulbs[i + 4] * k; if (a < 0.03) continue;
    const S = bulbs[i + 3]; c.globalAlpha = Math.min(1, a); c.drawImage(nightBulbSprite(APN_COL[bulbs[i + 2]]), bulbs[i] - S, bulbs[i + 1] - S, 2 * S, 2 * S);
  }
  c.globalAlpha = 1;
  if (PT) { PT.bulbs += performance.now() - pt0; PT.n++; }
  if (DETAIL) animSeen = true;
}
