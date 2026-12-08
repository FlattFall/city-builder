// ---------- Icone dei pulsanti della barra strumenti (Mano, Strade, Città, Servizi pubblici, Industrie, Treni, Demolisci) ----------
// (09/12, l'utente: "non le voglio in pixel art, le voglio normali e belle") disegnate lisce a 128x96 con sfumature,
// luci e ombre, nello stesso stile delle icone della barra in alto (topicons.js); mostrate a 64x48. Restano fisse:
// non cambiano più con lo strumento scelto nel sottomenu (lì ci sono le icone disegnate col gioco).
const GROUP_ICONS = {};
(() => {
  const mk = draw => { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96; const c = cv.getContext('2d'); c.lineJoin = c.lineCap = 'round'; draw(c); return cv.toDataURL(); };
  const lin = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col)); return g; };
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const sh = (c, on, b = 6, y = 3) => { c.shadowColor = on ? 'rgba(0,0,0,0.45)' : 'transparent'; c.shadowBlur = on ? b : 0; c.shadowOffsetY = on ? y : 0; };
  const fillR = (c, x, y, w, h, r, g) => { rr(c, x, y, w, h, r); c.fillStyle = g; c.fill(); };
  const gloss = (c, x, y, w, h, r) => { c.save(); rr(c, x, y, w, h * 0.42, r); c.fillStyle = 'rgba(255,255,255,0.22)'; c.fill(); c.restore(); };
  const ground = (c, col = ['#7fd15a', '#4a9a30']) => { sh(c, true, 8, 3); c.fillStyle = lin(c, 0, 72, 0, 92, col); c.beginPath(); c.ellipse(64, 80, 54, 12, 0, 0, Math.PI * 2); c.fill(); sh(c, false); };

  // Mano: mano aperta che afferra la mappa
  GROUP_ICONS.hand = mk(c => {
    const skin = lin(c, 40, 10, 92, 90, ['#ffe2c2', '#f6b98a', '#e0965f']);
    sh(c, true, 7, 3); c.fillStyle = skin; c.strokeStyle = '#a8603a'; c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(44, 88); c.lineTo(42, 60);
    c.quadraticCurveTo(30, 52, 24, 40); c.quadraticCurveTo(21, 33, 28, 32); c.quadraticCurveTo(34, 32, 40, 42); c.lineTo(46, 50);   // pollice
    c.lineTo(46, 22); c.quadraticCurveTo(46, 15, 52, 15); c.quadraticCurveTo(58, 15, 58, 22); c.lineTo(58, 44);                    // indice
    c.lineTo(59, 14); c.quadraticCurveTo(59, 8, 65, 8); c.quadraticCurveTo(71, 8, 71, 14); c.lineTo(71, 44);                       // medio
    c.lineTo(72, 18); c.quadraticCurveTo(72, 12, 78, 12); c.quadraticCurveTo(84, 12, 84, 18); c.lineTo(84, 48);                    // anulare
    c.lineTo(85, 28); c.quadraticCurveTo(85, 23, 90, 23); c.quadraticCurveTo(95, 23, 95, 28); c.lineTo(95, 62);                    // mignolo
    c.quadraticCurveTo(95, 80, 84, 88); c.closePath();
    c.fill(); sh(c, false); c.stroke();
    c.strokeStyle = 'rgba(168,96,58,0.55)'; c.lineWidth = 2;
    for (const x of [58, 71, 84]) { c.beginPath(); c.moveTo(x, 44); c.lineTo(x, 52); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.35)'; for (const [x, y] of [[50, 22], [63, 15], [76, 19], [88, 30]]) { c.beginPath(); c.ellipse(x, y, 2, 4, 0, 0, Math.PI * 2); c.fill(); }
    fillR(c, 42, 82, 44, 10, 4, lin(c, 0, 82, 0, 92, ['#4f8ef0', '#2a5fb8']));   // polsino
  });
  // Strade: un'isoletta di prato tagliata da una strada con la mezzeria gialla, un albero e un lampione
  GROUP_ICONS.paths = mk(c => {
    sh(c, true, 8, 4);
    c.fillStyle = lin(c, 0, 50, 0, 92, ['#8a6a44', '#5a4028']); c.beginPath(); c.ellipse(64, 60, 58, 28, 0, 0, Math.PI * 2); c.fill();   // fianco di terra
    sh(c, false);
    c.fillStyle = lin(c, 0, 26, 0, 82, ['#9ae070', '#4f9e34']); c.beginPath(); c.ellipse(64, 54, 58, 28, 0, 0, Math.PI * 2); c.fill();
    c.save(); c.beginPath(); c.ellipse(64, 54, 58, 28, 0, 0, Math.PI * 2); c.clip();
    const A = [-6, 78], B = [134, 30], n = [0.32, 0.95], w = 15;   // asse della strada e verso di traverso
    const at = (t, o) => [A[0] + (B[0] - A[0]) * t + n[0] * o, A[1] + (B[1] - A[1]) * t + n[1] * o];
    c.fillStyle = lin(c, 0, 30, 0, 90, ['#767b88', '#454952']); c.beginPath(); c.moveTo(...at(0, -w)); c.lineTo(...at(1, -w)); c.lineTo(...at(1, w)); c.lineTo(...at(0, w)); c.closePath(); c.fill();
    c.strokeStyle = '#d8d4ca'; c.lineWidth = 3; for (const o of [-w, w]) { c.beginPath(); c.moveTo(...at(0, o)); c.lineTo(...at(1, o)); c.stroke(); }
    c.strokeStyle = '#ffd23a'; c.lineWidth = 2.6; c.lineCap = 'butt';
    for (let t = 0.04; t < 1; t += 0.12) { c.beginPath(); c.moveTo(...at(t, 0)); c.lineTo(...at(t + 0.06, 0)); c.stroke(); }
    c.restore();
    c.fillStyle = '#6b4428'; c.fillRect(31, 30, 4, 14);
    sh(c, true, 4, 2); c.fillStyle = lin(c, 0, 12, 0, 36, ['#7fd15a', '#3a8226']); c.beginPath(); c.arc(33, 26, 11, 0, Math.PI * 2); c.fill(); sh(c, false);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(29, 22, 4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#2f4a3a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(92, 64); c.lineTo(92, 36); c.quadraticCurveTo(92, 31, 86, 31); c.stroke();
    c.fillStyle = '#fff3b0'; c.beginPath(); c.ellipse(85, 33, 4, 2, 0, 0, Math.PI * 2); c.fill();
  });
  // Città: palazzi di altezze diverse con le finestre accese e un alberello
  GROUP_ICONS.homes = mk(c => {
    ground(c);
    const bld = (x, y, w, h, g, roof, wins) => {
      sh(c, true, 6, 3); fillR(c, x, y, w, h, 3, lin(c, x, 0, x + w, 0, g)); sh(c, false);
      if (roof) { c.fillStyle = roof; c.beginPath(); c.moveTo(x - 4, y + 2); c.lineTo(x + w / 2, y - 16); c.lineTo(x + w + 4, y + 2); c.closePath(); c.fill(); }
      for (let r = 0; r < wins[1]; r++) for (let k = 0; k < wins[0]; k++) {
        const wx = x + 5 + k * (w - 10) / wins[0], wy = y + 6 + r * 11, ww = (w - 10) / wins[0] - 4;
        fillR(c, wx, wy, ww, 7, 1.5, (r + k) % 3 ? lin(c, 0, wy, 0, wy + 7, ['#fff3b0', '#ffc94a']) : lin(c, 0, wy, 0, wy + 7, ['#bfe6ff', '#6fb0e0']));
      }
      gloss(c, x, y, w, h, 3);
    };
    bld(54, 10, 30, 74, ['#7d9ee8', '#4f6fc0'], null, [2, 6]);
    bld(22, 40, 32, 44, ['#ffb35a', '#e0803a'], '#c0452f', [2, 3]);
    bld(84, 34, 26, 50, ['#9ad4a0', '#5fa86a'], null, [2, 4]);
    c.fillStyle = '#6b4428'; c.fillRect(104, 70, 4, 14);
    c.fillStyle = lin(c, 0, 52, 0, 76, ['#7fd15a', '#3f8a28']); c.beginPath(); c.arc(106, 64, 11, 0, Math.PI * 2); c.fill();
  });
  // Servizi pubblici: palazzo con le colonne e il frontone, bandiera
  GROUP_ICONS.public = mk(c => {
    ground(c);
    sh(c, true, 6, 3);
    fillR(c, 20, 74, 88, 10, 2, lin(c, 0, 74, 0, 84, ['#e8e2d4', '#b8b0a0']));   // gradini
    fillR(c, 24, 40, 80, 36, 2, lin(c, 24, 0, 104, 0, ['#fbf7ee', '#d8d0bf']));
    sh(c, false);
    c.fillStyle = lin(c, 0, 14, 0, 40, ['#fbf7ee', '#cfc6b2']); c.beginPath(); c.moveTo(18, 40); c.lineTo(64, 14); c.lineTo(110, 40); c.closePath(); c.fill();
    c.strokeStyle = '#a89c84'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#4f7fd8'; c.beginPath(); c.arc(64, 31, 5, 0, Math.PI * 2); c.fill();
    for (let k = 0; k < 6; k++) { const x = 30 + k * 13; fillR(c, x, 44, 7, 30, 2, lin(c, x, 0, x + 7, 0, ['#ffffff', '#c8bfae'])); }
    fillR(c, 56, 56, 16, 18, 2, lin(c, 0, 56, 0, 74, ['#8a5a3a', '#5a3820']));   // porta
    c.strokeStyle = '#7a7f8a'; c.lineWidth = 2; c.beginPath(); c.moveTo(64, 14); c.lineTo(64, 2); c.stroke();
    c.fillStyle = '#2f78d8'; c.beginPath(); c.moveTo(64, 2); c.lineTo(78, 5); c.lineTo(64, 9); c.closePath(); c.fill();
    c.fillStyle = '#ffd23a'; c.beginPath(); c.moveTo(64, 5.5); c.lineTo(71, 5.5); c.lineTo(64, 7.6); c.closePath(); c.fill();
  });
  // Industrie: capannone a denti di sega con la ciminiera che fuma
  GROUP_ICONS.factories = mk(c => {
    ground(c, ['#c8c0a8', '#8f8670']);
    c.fillStyle = 'rgba(220,224,230,0.85)'; for (const [x, y, r] of [[96, 12, 9], [104, 6, 7], [88, 18, 7]]) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    sh(c, true, 6, 3); fillR(c, 84, 18, 14, 64, 2, lin(c, 84, 0, 98, 0, ['#e06a4a', '#a83a26'])); sh(c, false);
    c.fillStyle = '#ffffff'; c.fillRect(84, 26, 14, 5); c.fillRect(84, 38, 14, 5);
    sh(c, true, 6, 3);
    c.fillStyle = lin(c, 0, 30, 0, 84, ['#9aa8bf', '#5f6c85']);
    c.beginPath(); c.moveTo(18, 84); c.lineTo(18, 42);
    for (let k = 0; k < 3; k++) { const x = 18 + k * 22; c.lineTo(x + 18, 28); c.lineTo(x + 22, 42); }
    c.lineTo(84, 42); c.lineTo(84, 84); c.closePath(); c.fill(); sh(c, false);
    for (let k = 0; k < 3; k++) { const x = 18 + k * 22; c.fillStyle = lin(c, x, 28, x + 18, 42, ['#c8ecff', '#6fb0e0']); c.beginPath(); c.moveTo(x + 2, 41); c.lineTo(x + 18, 30); c.lineTo(x + 18, 41); c.closePath(); c.fill(); }
    for (let k = 0; k < 3; k++) fillR(c, 24 + k * 19, 52, 13, 12, 2, lin(c, 0, 52, 0, 64, ['#fff3b0', '#ffc94a']));
    fillR(c, 40, 68, 22, 16, 2, lin(c, 0, 68, 0, 84, ['#f2a81e', '#c07a10']));   // portone
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1.5; for (let y = 72; y < 84; y += 4) { c.beginPath(); c.moveTo(41, y); c.lineTo(61, y); c.stroke(); }
  });
  // Treni: tram/treno visto davanti, sui binari
  GROUP_ICONS.trains = mk(c => {
    c.strokeStyle = '#6b4428'; c.lineWidth = 5; for (const y of [84, 90]) { c.beginPath(); c.moveTo(22, y); c.lineTo(106, y); c.stroke(); }
    c.strokeStyle = '#9aa2ac'; c.lineWidth = 3; c.beginPath(); c.moveTo(44, 92); c.lineTo(52, 78); c.moveTo(84, 92); c.lineTo(76, 78); c.stroke();
    sh(c, true, 8, 3);
    rr(c, 32, 10, 64, 72, 16); c.fillStyle = lin(c, 32, 0, 96, 0, ['#f05a4a', '#c8302a', '#a82420']); c.fill(); sh(c, false);
    fillR(c, 32, 56, 64, 8, 0, '#f4f4f4');
    fillR(c, 38, 18, 52, 30, 8, lin(c, 0, 18, 0, 48, ['#d8f2ff', '#5aa8e0', '#2f6fb3']));
    c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(42, 22); c.lineTo(58, 22); c.lineTo(46, 44); c.lineTo(42, 44); c.closePath(); c.fill();
    for (const x of [44, 84]) { const g = c.createRadialGradient(x - 1, 69, 0.5, x, 70, 5); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffd23a'); c.fillStyle = g; c.beginPath(); c.arc(x, 70, 4.5, 0, Math.PI * 2); c.fill(); }
    fillR(c, 56, 66, 16, 8, 2, '#2a2d36');
    c.strokeStyle = '#2a2d36'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(64, 10); c.lineTo(56, 2); c.lineTo(72, 2); c.stroke();
    gloss(c, 32, 10, 64, 72, 16);
  });
  // Demolisci: ruspa gialla con la lama e i cingoli
  GROUP_ICONS.demolish = mk(c => {
    ground(c, ['#c8a878', '#8f7048']);
    sh(c, true, 6, 3);
    rr(c, 28, 66, 66, 20, 10); c.fillStyle = lin(c, 0, 66, 0, 86, ['#4a4f5c', '#22252c']); c.fill(); sh(c, false);
    c.fillStyle = '#8a909c'; for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(40 + k * 14, 76, 5, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#5a606c'; for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(40 + k * 14, 76, 2.2, 0, Math.PI * 2); c.fill(); }
    sh(c, true, 6, 3);
    fillR(c, 34, 44, 54, 24, 4, lin(c, 0, 44, 0, 68, ['#ffd84a', '#f0a81e', '#c88210']));   // corpo
    fillR(c, 58, 18, 28, 30, 5, lin(c, 58, 0, 86, 0, ['#ffd84a', '#e09a18']));   // cabina
    sh(c, false);
    fillR(c, 62, 22, 20, 16, 3, lin(c, 0, 22, 0, 38, ['#d8f2ff', '#5aa8e0']));
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.moveTo(64, 24); c.lineTo(70, 24); c.lineTo(65, 36); c.lineTo(64, 36); c.closePath(); c.fill();
    fillR(c, 40, 34, 6, 12, 2, '#3a3e48');   // marmitta
    c.strokeStyle = '#3a3e48'; c.lineWidth = 4; c.beginPath(); c.moveTo(36, 54); c.lineTo(22, 62); c.moveTo(36, 72); c.lineTo(22, 74); c.stroke();   // bracci della lama
    sh(c, true, 5, 2);
    c.fillStyle = lin(c, 6, 0, 22, 0, ['#c8ccd4', '#7a808c']); c.beginPath(); c.moveTo(12, 48); c.quadraticCurveTo(24, 66, 14, 88); c.lineTo(24, 88); c.quadraticCurveTo(32, 66, 22, 48); c.closePath(); c.fill();
    sh(c, false);
    gloss(c, 34, 44, 54, 24, 4);
  });
})();
