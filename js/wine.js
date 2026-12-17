// ---------- Vino (0.34.0, 15/12, dalla lista "aggiungi tutto": nuove catene) ----------
// L'uva è una coltura nuova della fattoria (campi a filari con i pali e il filo, i grappoli viola quando è matura);
// la cantina (2x2) fa il vino (2 uva) e il succo d'uva (1 uva; dalla 0.39.0, prima 3 e 2), che si vendono al supermercato. Anche l'uva fresca.

// ============ Cantina 2x2: davanti (+v) l'entrata a u 0.5 ============
// casale di pietra color ocra col tetto di coppi, portone di legno, persiane verdi, insegna con la bottiglia;
// dietro le vasche d'acciaio per la fermentazione; a destra le botti; davanti il pergolato con i tavoli della
// degustazione e l'uva appesa, cassette d'uva, cipressi nell'angolo dietro
function drawWinery(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#c9b48c');                // aia di ghiaia
  groundRect(c, ax, ay, base, [0.03, 1.42, 1.1, 1.97], r, '#a99d88');                 // piazzale davanti
  groundRect(c, ax, ay, base, [1.14, 1.42, 1.94, 1.94], r, '#b8775a');                // terrazza di cotto
  if (DETAIL) {
    for (let u = 1.24; u < 1.94; u += 0.1) groundLine(c, ax, ay, base, r, [[u, 1.42], [u, 1.94]], 'rgba(120,60,35,0.35)', 0.4);
    for (let v = 1.52; v < 1.94; v += 0.1) groundLine(c, ax, ay, base, r, [[1.14, v], [1.94, v]], 'rgba(120,60,35,0.35)', 0.4);
    groundLine(c, ax, ay, base, r, [[0.42, 1.36], [0.42, 1.97]], 'rgba(255,255,255,0.0)', 0.1);
  }
  const STUCCO = hflat('#e8c99a', '#c7a676', '#e8c99a'), STEEL = hflat('#d6dbe0', '#aab1b8', '#e6e9ec');
  const HB = [0.12, 0.56, 1.1, 1.34];
  const vat = (u0, v0) => { const B = [u0, v0, u0 + 0.22, v0 + 0.22]; return { box: B, h: 17, cyl: true, col: STEEL, after(bx, top) {
    agTankLines(B, SB_B, top, '#9aa1a8'); agCone(B, top, '#c4cad0', 4);
    if (!DETAIL) return; const p = sbP(u0 + 0.11, v0 + 0.11, SB_B + 6 / STEP); R_C.fillStyle = '#7a2a3a'; R_C.fillRect(p[0] - 1.6, p[1] - 0.8, 3.2, 1.6);   // targhetta col vino
  } }; };
  const barrel = (u, v, z = 0) => { const B = [u - 0.055, v - 0.055, u + 0.055, v + 0.055];
    return { box: B, h: 4.2, z, cyl: true, col: Object.assign(hflat('#9a6436', '#7a4c28', '#b07a48'), { band: [0.18, 0.82], bandColor: '#3a3a40' }), after(bx, top) {
      if (!DETAIL) return; const p = sbP(u, v, top); R_C.fillStyle = '#6b4424'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 1.5, 0.75, 0, 0, Math.PI * 2); R_C.fill();
    } }; };
  const crate = (u, v, z = 0) => ({ box: [u - 0.045, v - 0.035, u + 0.045, v + 0.035], z, h: 2.2, col: hflat('#b98a52', '#9a6e3c', '#c99a62'), after(bx, top) {
    if (!DETAIL) return; for (const [du, dv] of [[-0.02, 0], [0.015, -0.01], [0.01, 0.015]]) { const p = agP(u + du, v + dv, z + 2.6); R_C.fillStyle = '#5a2a6a'; R_C.beginPath(); R_C.arc(p[0], p[1], 0.9, 0, Math.PI * 2); R_C.fill(); R_C.fillStyle = 'rgba(220,180,240,0.5)'; R_C.fillRect(p[0] - 0.5, p[1] - 0.6, 0.5, 0.4); }
  } });
  const cypress = (u, v) => ({ box: [u - 0.07, v - 0.07, u + 0.07, v + 0.07], h: 24, draw() {
    const p = agP(u, v, 0), cc = R_C;
    if (DETAIL) { cc.fillStyle = 'rgba(0,0,0,0.18)'; cc.beginPath(); cc.ellipse(p[0], p[1] + 0.5, 3, 1.3, 0, 0, Math.PI * 2); cc.fill(); }
    cc.fillStyle = '#5a3d2b'; cc.fillRect(p[0] - 0.5, p[1] - 3, 1, 3);
    cc.fillStyle = '#2a5228'; cc.beginPath(); cc.moveTo(p[0], p[1] - 25); cc.quadraticCurveTo(p[0] + 4.2, p[1] - 12, p[0] + 2.4, p[1] - 2.5);
    cc.lineTo(p[0] - 2.4, p[1] - 2.5); cc.quadraticCurveTo(p[0] - 4.2, p[1] - 12, p[0], p[1] - 25); cc.fill();
    cc.fillStyle = '#3f7a39'; cc.beginPath(); cc.moveTo(p[0], p[1] - 24); cc.quadraticCurveTo(p[0] - 3.8, p[1] - 12, p[0] - 2.2, p[1] - 3); cc.lineTo(p[0], p[1] - 3); cc.fill();
  } });
  // pergolato: pali, tavoli con le sedie sotto, tetto di foglie con i grappoli appesi
  const PG = [1.2, 1.5, 1.88, 1.9];
  const post = (u, v) => ({ box: [u - 0.015, v - 0.015, u + 0.015, v + 0.015], h: 10, col: hflat('#8a5a32', '#6b4424', '#9a6a3c') });
  const table = (u, v) => [
    { box: [u - 0.012, v - 0.012, u + 0.012, v + 0.012], h: 3.2, col: AGC.dark },
    { box: [u - 0.07, v - 0.05, u + 0.07, v + 0.05], h: 0.6, z: 3.2, col: hflat('#f2efe6', '#d6d2c6', '#fbf8f0') },
  ];
  drawParts2(c, ax, ay, base, r, [
    // vasche d'acciaio dietro
    vat(0.18, 0.14), vat(0.5, 0.14), vat(0.82, 0.14),
    // cantina
    { box: HB, h: 13, col: STUCCO, roof: { rh: 7, back: '#9a4a2c', roof: '#c0603a', gable: '#c7a676' }, doors: [
      { face: '+v', a: 0.32, b: 0.58, z1: 9.5, color: '#6b3f24', door: true },
      ...agWins('+v', [0.18, 0.7, 0.9], 4.5, 8.5, 0.1, '#4a6a5a'),
      agSign('+v', HB, 0.66, 1.04, 9.5, 12, '#7a2a3a', ['wine', 'grapeJuice']),
      { face: '-v', a: 0.4, b: 0.7, z1: 9, color: '#6b3f24' }, ...agWins('-v', [0.2, 0.85], 4.5, 8.5, 0.1, '#4a6a5a'),
      ...agWins('+u', [0.7, 0.98], 4.5, 8.5, 0.12, '#4a6a5a'), ...agWins('-u', [0.7, 0.98], 4.5, 8.5, 0.12, '#4a6a5a'),
      ...['+v', '-v'].map(face => ({ face, a: 0.12, b: 1.1, z0: 0, z1: 1.4, color: '#a89878' })),
      ...['+u', '-u'].map(face => ({ face, a: 0.56, b: 1.34, z0: 0, z1: 1.4, color: '#a89878' }))],
      after() {
        agSignPaint(HB, this.doors);
        if (!DETAIL || !sbSeen('+v')) return;
        // arco di pietra sopra il portone e le persiane verdi ai lati delle finestre
        const fv = HB[3], A = agP(0.32, fv, 9.5), B2 = agP(0.58, fv, 9.5), m = agP(0.45, fv, 12);
        R_C.strokeStyle = '#d9cbb0'; R_C.lineWidth = 1.2; R_C.beginPath(); R_C.moveTo(A[0], A[1]); R_C.quadraticCurveTo(m[0], m[1], B2[0], B2[1]); R_C.stroke();
        aline(R_C, agP(0.45, fv, 0.3), agP(0.45, fv, 9.4), '#4a2a16', 0.5);
        for (const a of [0.18, 0.7, 0.9]) { for (const s of [-0.03, 0.1]) sbFill(R_C, [agP(a + s, fv, 4.3), agP(a + s + 0.03, fv, 4.3), agP(a + s + 0.03, fv, 8.7), agP(a + s, fv, 8.7)], '#3f7a4a'); }
      } },
    // botti a destra (due file, una sopra l'altra)
    barrel(1.3, 0.68), barrel(1.44, 0.68), barrel(1.58, 0.68), barrel(1.3, 0.84), barrel(1.44, 0.84),
    { group: [barrel(1.58, 0.84), barrel(1.58, 0.84, 4.2)] },
    // cipressi nell'angolo dietro
    cypress(1.82, 0.2), cypress(1.82, 0.46), cypress(1.56, 0.2),
    // cassette d'uva vicino al portone
    { group: [crate(0.92, 1.48), crate(0.92, 1.48, 2.2)] }, crate(1.02, 1.5),
    // auto davanti a sinistra
    agVehicle('car', 0.16, 1.7, true),
    // pergolato della degustazione
    { group: [
      post(PG[0], PG[1]), post(PG[2], PG[1]), post(PG[0], PG[3]), post(PG[2], PG[3]),
      ...table(1.36, 1.62), ...table(1.68, 1.62), ...table(1.36, 1.8), ...table(1.68, 1.8),
      { box: [PG[0] - 0.02, PG[1] - 0.02, PG[2] + 0.02, PG[3] + 0.02], z: 10, h: 1.4, col: hflat('#5f9a3e', '#4a8030', '#6fae48'), after(bx, top) {
        if (!DETAIL) return;
        for (let i = 0; i < 26; i++) {   // foglie e grappoli appesi
          const u = PG[0] + 0.03 + fieldHash(i, 3, 7) * (PG[2] - PG[0] - 0.06), v = PG[1] + 0.03 + fieldHash(i, 5, 9) * (PG[3] - PG[1] - 0.06), p = agP(u, v, 11.6);
          R_C.fillStyle = i % 2 ? '#7cc35a' : '#4f8a34'; R_C.beginPath(); R_C.ellipse(p[0], p[1], 1.6, 0.9, 0, 0, Math.PI * 2); R_C.fill();
        }
        for (const [u, v] of [[PG[0] + 0.15, PG[3] + 0.02], [PG[0] + 0.45, PG[3] + 0.02], [PG[2] + 0.02, PG[1] + 0.2]]) {
          const p = agP(u, v, 9.6); R_C.fillStyle = '#4a1f5a';
          for (const [dx, dy] of [[0, 0], [-0.8, -0.6], [0.8, -0.6], [0, 0.8], [-0.4, 1.4], [0.4, 1.4]]) { R_C.beginPath(); R_C.arc(p[0] + dx, p[1] + dy, 0.7, 0, Math.PI * 2); R_C.fill(); }
        }
      } },
    ] },
    agLamp(0.06, 1.38), agLamp(1.1, 1.97),
  ]);
}

// ---- campi d'uva: filari con i pali e il filo, viti con le foglie, grappoli (render.js drawField chiama questa) ----
function drawVineField(c, P, stage, L) {
  const s = stage === 1 ? 0.45 : stage === 2 ? 0.8 : 1, ripe = stage === 3, H = 7;
  const rows = FIELD_ROWS.filter((v, i) => i % 2 === 0);   // filari radi: tra uno e l'altro si vede la terra
  for (const v of rows) {   // dalla fila dietro a quella davanti
    const top = u => { const p = P(u, v); return [p[0], p[1] - H]; };
    if (stage >= 1) {
      for (const u of [0.08, 0.5, 0.92]) { const p = P(u, v); aline(c, p, [p[0], p[1] - H - 0.5], '#7a5a36', 0.7); }
      aline(c, top(0.08), top(0.92), 'rgba(70,70,70,0.6)', 0.3);
    }
    for (let k = 0; k < L.n; k++) {
      const u = 0.16 + k / (L.n - 1) * 0.68, p = P(u, v), h = fieldHash(k, v, 6);
      c.strokeStyle = '#6b4a2a'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] + (h - 0.5) * 0.6, p[1] - H * 0.6); c.stroke();   // ceppo
      const n = Math.round(2 + 3 * s);
      for (let j = 0; j < n; j++) {   // chioma lungo il filo
        const t = n > 1 ? (j / (n - 1) - 0.5) : 0, q = P(u + t * 0.15, v);
        c.fillStyle = L.leaf[(j + k) % 2]; c.beginPath(); c.ellipse(q[0], q[1] - H * (0.75 + 0.2 * s) + Math.abs(t) * 1.4, 1.2 * s + 0.4, 0.9 * s + 0.3, 0, 0, Math.PI * 2); c.fill();
      }
      if (stage >= 2) for (let j = 0; j < 1; j++) {   // grappoli appesi sotto le foglie, dalla parte che si vede: verdi, poi viola
        const q = P(u + (h - 0.5) * 0.08, v + 0.02), x = q[0], y = q[1] - H * 0.58;
        c.fillStyle = ripe ? L.ripe[(j + k) % 2] : '#a8c86a';
        for (const [dx, dy] of [[-0.5, 0], [0.5, 0], [0, 0.6], [0, 1.15]]) { c.beginPath(); c.arc(x + dx, y + dy, ripe ? 0.55 : 0.42, 0, Math.PI * 2); c.fill(); }
        if (ripe) { c.fillStyle = 'rgba(230,200,255,0.55)'; c.fillRect(x - 0.8, y - 0.3, 0.45, 0.35); }
      }
    }
  }
}
