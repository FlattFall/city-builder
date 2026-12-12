// PROVA (non nel gioco): la stessa cittadina disegnata con il design di adesso e con tre proposte di design,
// applicate a TUTTO cambiando solo le funzioni di base (colori, contorni, facce dei blocchi, ombre a terra).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/style-proposal.js cartella
//   -> cartella/stile-<nome>-citta.png, -super.png, -fattoria.png per attuale, A, B, C
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/stile';
const STYLES = (process.env.STYLES || 'attuale,A,B,C').split(',');

// --- le tre proposte: girano nella pagina, prima di costruire la scena ---
function styleLib(S) {
  let s = 20261209; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;   // scena uguale per tutti gli stili
  window.TCACHE_OFF = true;
  if (S === 'attuale') return;
  // 1) colori: ogni colore usato dal gioco passa di qui
  const memo = new Map(); let RAW = false;
  const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, sa = 0; if (mx !== mn) { const d = mx - mn; sa = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, sa, l]; };
  const rgb = (h, sa, l) => { const f = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; if (!sa) return [l * 255, l * 255, l * 255]; const q = l < 0.5 ? l * (1 + sa) : l + sa - l * sa, p = 2 * l - q; return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255]; };
  const parse = v => {
    let m;
    if (v[0] === '#') { let x = v.slice(1); if (x.length === 3 || x.length === 4) x = x.split('').map(ch => ch + ch).join(''); if (x.length !== 6 && x.length !== 8) return null; const n = parseInt(x.slice(0, 6), 16); if (isNaN(n)) return null; return [n >> 16, (n >> 8) & 255, n & 255, x.length === 8 ? parseInt(x.slice(6), 16) / 255 : 1]; }
    if ((m = /^rgba?\(([^)]+)\)$/.exec(v))) { const p = m[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat); if (p.length < 3 || p.some(isNaN)) return null; return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    return null;
  };
  const cl = x => Math.max(0, Math.min(1, x));
  const mapCol = v => {
    if (RAW || typeof v !== 'string') return v;
    let o = memo.get(v); if (o !== undefined) return o;
    const p = parse(v); o = v;
    if (p) {
      let [h, sa, l] = hsl(p[0], p[1], p[2]);
      if (S === 'A') { sa = cl(sa * 1.22); l = cl(0.5 + (l - 0.5) * 1.14 - 0.012); }                      // colori pieni, più contrasto
      else if (S === 'B') { sa = cl(sa * 1.04); l = cl(l * 1.02 + 0.012); }                                // quasi come adesso, un filo più caldo
      else if (S === 'C') { sa = cl(sa * 0.84); l = cl(l + (1 - l) * 0.17); }                               // pastello: meno saturo, più chiaro
      let [r, g, b] = rgb(h, sa, l);
      if (S === 'B') { r = Math.min(255, r * 1.03 + 2); b = b * 0.955; }
      if (S === 'C') { r = Math.min(255, r * 1.01 + 2); g = Math.min(255, g + 1); }
      o = `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${p[3]})`;
    }
    memo.set(v, o); return o;
  };
  const P = CanvasRenderingContext2D.prototype;
  for (const k of ['fillStyle', 'strokeStyle']) { const d = Object.getOwnPropertyDescriptor(P, k); Object.defineProperty(P, k, { get() { return d.get.call(this); }, set(v) { d.set.call(this, mapCol(v)); } }); }
  const add0 = CanvasGradient.prototype.addColorStop; CanvasGradient.prototype.addColorStop = function (o, col) { return add0.call(this, o, mapCol(col)); };
  const raw = fn => { RAW = true; try { fn(); } finally { RAW = false; } };
  // 2) contorni e righe (aline = tutte le linee sottili di blocchi, tetti, mattoni)
  const aline0 = aline;
  aline = function (c, a, b, color, alpha, w) {
    const al = alpha == null ? 1 : alpha, K = /^#0+$/.test(color), W = /^#f+$/i.test(color);
    if (S === 'A') { const big = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 > 60;   // solo gli spigoli lunghi (sagoma), non finestre e dettagli
      if (K) { if (al >= 0.25 && big) { alpha = Math.min(0.8, al * 1.55); w = Math.max(w || 0.5, 0.72); } else if (al < 0.25) alpha = al * 1.4; } else if (W) alpha = al * 0.85; }
    else if (S === 'B') { if (K) alpha = al * (al >= 0.25 ? 0.45 : 0.75); else if (W) alpha = Math.min(1, al * 1.35); }
    else if (S === 'C') { if (K) { if (al < 0.25) return; alpha = al * 0.28; } else if (W) alpha = Math.min(1, al * 1.1); }
    return aline0(c, a, b, color, alpha, w);
  };
  // 3) facce dei blocchi (box = quasi tutti i muri)
  const box0 = box;
  const face = (c, pts, fill) => raw(() => { c.fillStyle = fill; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fill(); });
  box = function (c, ax, ay, base, u0, v0, u1, v1, hp, col) {
    const top = box0(c, ax, ay, base, u0, v0, u1, v1, hp, col);
    if (!DETAIL || hp < 2.5) return top;
    const Q = (u, v, h) => iso(ax, ay, u, v, h);
    const L = [Q(u0, v1, base), Q(u1, v1, base), Q(u1, v1, top), Q(u0, v1, top)], R = [Q(u1, v1, base), Q(u1, v0, base), Q(u1, v0, top), Q(u1, v1, top)];
    if (S === 'A') { face(c, R, 'rgba(0,0,20,0.10)'); if (col.t) face(c, [Q(u0, v0, top), Q(u1, v0, top), Q(u1, v1, top), Q(u0, v1, top)], 'rgba(255,255,255,0.07)'); }
    if (S === 'B') {
      const yb = Math.max(L[0][1], L[1][1], R[1][1]), yt = Math.min(L[2][1], L[3][1], R[2][1]);
      const grad = (dark, light) => { let g; raw(() => { g = c.createLinearGradient(0, yt, 0, yb); g.addColorStop(0, light); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, dark); }); return g; };
      face(c, L, grad('rgba(60,30,0,0.16)', 'rgba(255,236,170,0.20)'));    // faccia al sole: calda, più scura in basso
      face(c, R, 'rgba(24,34,90,0.10)'); face(c, R, grad('rgba(10,16,60,0.20)', 'rgba(255,255,255,0.04)'));   // faccia in ombra: fredda
      if (col.t) face(c, [Q(u0, v0, top), Q(u1, v0, top), Q(u1, v1, top), Q(u0, v1, top)], 'rgba(255,244,200,0.10)');
    }
    return top;
  };
  // 4) ombre a terra degli edifici (B lunghe, C corte e leggere): ogni tile disegna il suo pezzo
  if (S === 'B' || S === 'C') {
    const DX = 1, DY = -0.32, K = S === 'B' ? 0.2 : 0.07, MAXL = S === 'B' ? 2.3 : 0.5, COL = S === 'B' ? 'rgba(14,24,70,0.26)' : 'rgba(40,50,90,0.14)';
    const drawTile0 = drawTile;
    let list = null, ver = -1;
    const shadows = () => {
      if (list && ver === game.buildings.size) return list;
      ver = game.buildings.size; list = [];
      for (const b of game.buildings.values()) {
        const info = BUILDINGS[b.kind]; if (!info || info.green || ['pylon', 'pole', 'busStop', 'tramStop', 'pitch', 'landfill', 'cemetery'].includes(b.kind)) continue;
        const D = dimsOf(b), hp = topHeightPx(b.ax, b.ay, true) - game.map[b.ay][b.ax].elev * STEP;
        const len = Math.min(MAXL, hp / STEP * K); if (len < 0.08) continue;
        list.push({ b, w: D.w, h: D.h, len, x0: b.ax, y0: b.ay - len, x1: b.ax + D.w + len, y1: b.ay + D.h });
      }
      return list;
    };
    drawTile = function (c, x, y, detail, onlyTop) {
      const r = drawTile0(c, x, y, detail, onlyTop);
      const t = game.map[y][x];
      if (!detail || onlyTop || t.building || t.type === T.WATER || c.canvas.width < 8) return r;
      for (const sh of shadows()) {
        if (x + 1 <= sh.x0 || x >= sh.x1 || y + 1 <= sh.y0 || y >= sh.y1) continue;
        const b = sh.b, e = t.elev, lx = sh.len * DX, ly = sh.len * DY, I = (u, v) => iso(0, 0, u, v, e);
        const hull = [I(b.ax, b.ay + sh.h), I(b.ax, b.ay), I(b.ax + lx, b.ay + ly), I(b.ax + sh.w + lx, b.ay + ly), I(b.ax + sh.w + lx, b.ay + sh.h + ly), I(b.ax + sh.w, b.ay + sh.h)];
        c.save(); c.beginPath(); const d = [I(x, y), I(x + 1, y), I(x + 1, y + 1), I(x, y + 1)]; c.moveTo(d[0][0], d[0][1]); for (let i = 1; i < 4; i++) c.lineTo(d[i][0], d[i][1]); c.closePath(); c.clip();
        face(c, hull, COL); c.restore();
      }
      return r;
    };
  }
}

(async () => {
  const browser = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });
  for (const S of STYLES) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
    await page.waitForTimeout(300);
    await page.evaluate(styleLib, S);
    const pos = await page.evaluate(() => {
      newGame(12345, 256); unlockAll(); game.started = true; if (typeof closeMenu === 'function') closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e12;
      const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
      drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
      const X0 = 60, Y0 = 60;
      for (let y = Y0 - 10; y < Y0 + 26; y++) for (let x = X0 - 10; x < X0 + 36; x++) {
        const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
        t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.farm = null; t.tree = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null;
      }
      const R = Y0 + 6;   // via principale lungo x
      for (let x = X0 - 2; x <= X0 + 24; x++) useTool('road', x, R);
      for (let y = Y0 - 3; y <= Y0 + 14; y++) useTool('road', X0 + 10, y);
      for (let x = X0 + 10; x <= X0 + 24; x++) useTool('road', x, Y0 + 12);
      const put = (kind, x, y, rot, look, f) => { game.rotation = rot || 0; if (look != null && game.lookNext) game.lookNext[kind] = look; const r = useTool(kind, x, y); const b = game.map[y][x].building; if (!r || !r.ok || !b) { console.log('NO ' + kind + ' ' + JSON.stringify(r)); return null; } b.workers = (typeof jobsOf === 'function' ? jobsOf(b) : 0) || 0; if (look != null) b.look = look; if (f) f(b); return b; };
      // a nord della via (facciata verso lo schermo)
      const farm = put('farm', X0 + 1, R - 2, 0);
      put('house', X0 + 4, R - 1, 0, 0); put('house', X0 + 5, R - 1, 0, 1); put('house', X0 + 6, R - 1, 0, 2); put('houseMid', X0 + 7, R - 2, 0, 0);
      const sup = put('supermarket', X0 + 11, R - 2, 0); put('bakery', X0 + 13, R - 1, 0); put('shopHouse', X0 + 14, R - 1, 0, 1);
      put('townHall', X0 + 15, R - 2, 0); put('factory', X0 + 18, R - 2, 0); put('warehouse', X0 + 21, R - 2, 0);
      // a sud (verso la via di sotto)
      put('park', X0 + 1, R + 1, 2, null, b => { b.variant = 0; }); put('school', X0 + 4, R + 1, 2); put('house', X0 + 7, R + 1, 2, 3); put('house', X0 + 8, R + 1, 2, 4);
      put('clinic', X0 + 11, Y0 + 11, 0); put('policeSmall', X0 + 12, Y0 + 11, 0); put('fireSmall', X0 + 13, Y0 + 11, 0); put('houseMid', X0 + 14, Y0 + 10, 0, 2); put('condoPop', X0 + 17, Y0 + 9, 0, 1); put('livestock', X0 + 21, Y0 + 10, 0, null, b => { b.level = 3; });
      put('house', X0 + 11, R + 1, 2, 2); put('house', X0 + 12, R + 1, 2, 1); put('garden', X0 + 13, R + 1, 2, null, b => { b.variant = 1; });
      // campi della fattoria
      if (farm) { farm.crop = 'wheat'; farm.growth = 0.8; for (let y = R - 6; y < R - 2; y++) for (let x = X0 - 1; x < X0 + 5; x++) { const t = game.map[y][x]; if (!t.building && !t.path) { t.field = true; t.farm = farm.id; } }
        for (let y = R - 1; y <= R - 1; y++) for (let x = X0 - 1; x < X0 + 1; x++) { const t = game.map[y][x]; if (!t.building && !t.path) { t.field = true; t.farm = farm.id; } } }
      game.fieldMode = null; game.selected = null;
      // bosco, lago e spiaggia intorno
      for (let y = Y0 - 8; y < Y0 - 3; y++) for (let x = X0 + 12; x < X0 + 26; x++) if ((x * 7 + y * 13) % 5 !== 0) { game.map[y][x].type = T.FOREST; }
      for (let y = Y0 + 14; y < Y0 + 24; y++) for (let x = X0 - 6; x < X0 + 9; x++) { const d = Math.hypot((x - (X0 + 1)) / 1.5, y - (Y0 + 20)); const t = game.map[y][x]; if (d < 4.2) { t.type = T.WATER; t.elev = 0; } else if (d < 5.6) { t.type = T.SAND; t.elev = 1; } else if (d < 6.6) t.elev = 2; }
      game.terrVer = (game.terrVer || 0) + 1; if (typeof recount === 'function') recount();
      // auto e passanti
      const blds = [...game.buildings.values()], pick = k => blds.find(b => b.kind === k);
      const trip = (a, b, kind, color) => { if (!a || !b) return; const st = accessTiles(a), go = accessTiles(b); if (!st.length || !go.length) return; const route = findRoute(st, go); if (!route || route.length < 2) return; const v = spawnVehicle({ kind: kind || 'car', tiles: route, pts: routePoints(route, false), speed: CAR_SPEED, color: color || CAR_COLORS[(vehicles.length * 5 + 3) % CAR_COLORS.length], model: vehicles.length % 4 }); v.__adv = 0; };
      const hs = blds.filter(b => isHome(b));
      trip(hs[0], pick('factory')); trip(pick('warehouse'), hs[1]); trip(pick('townHall'), pick('school')); trip(pick('farm'), pick('supermarket'), 'van'); trip(pick('condoPop'), pick('farm')); trip(pick('clinic'), pick('warehouse')); trip(pick('livestock'), hs[2]);
      const mv = [1.6, 3.2, 2.2, 4.4, 5.5, 1.1, 2.7];
      vehicles.forEach((v, i) => { try { moveVehicle(v, mv[i % mv.length] / (v.speed || 1) * 1.0); } catch (e) { } });
      const e = 3;
      for (const [x, side, dir] of [[2, 0.9, 1], [5.4, 0.9, -1], [9, 0.9, 1], [12.3, 0.9, 1], [14.6, 0.9, -1], [16.2, 0.1, 1], [19.5, 0.1, -1], [7.5, 0.1, 1]]) { const p = newPed([[X0 + x, R + side, e, 1, 0], [X0 + x + dir, R + side, e, 1, 0]]); p.step = x * 3; peds.push(p); }
      return { X0, Y0, R, sup: sup && [sup.ax, sup.ay], farm: farm && [farm.ax, farm.ay] };
    });
    const shot = async (name, zi, cx, cy, w, h) => {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(120);
      for (let k = 0; k < 2; k++) {
        await page.evaluate(([zi, cx, cy]) => {
          cam.zi = zi; const z = zoomLevel();
          cam.x = view.w / 2 - (cx - cy) * TW / 2 * z; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP - 10) * z;
          game.hover = null; game.tool = 'hand'; game.selected = null; game.speed = 0; requestDraw(); drawFrame();
        }, [zi, cx, cy]);
        await page.waitForTimeout(200);
      }
      await page.screenshot({ path: path.join(OUT, `stile-${S}-${name}.png`) });
    };
    await shot('citta', 3, pos.X0 + 9.5, pos.Y0 + 8.5, 1600, 900);
    await shot('super', 5, pos.X0 + 13, pos.R - 0.6, 1100, 640);
    await shot('fattoria', 5, pos.X0 + 3.4, pos.R - 1.4, 1100, 640);
    if (errs.length) console.log(S, 'ERRORI:', errs.slice(0, 4));
    await page.close();
  }
  await browser.close();
})();
