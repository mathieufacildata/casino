// costume.js — « costumier » en réalité augmentée pour le Casino Mauresque d'Arcachon.
// Habille en tenue d'époque (Second Empire / Belle Époque) les personnes filmées par le téléphone.
// Module ES sans dépendance ; MediaPipe Tasks Vision est chargé à la demande par import().
// Voir costume-notes.md pour le fonctionnement, les limites et l'intégration.

export const MEDIAPIPE_VERSION = '1.5.0';
const DEFAULT_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const DEFAULT_MODEL = './models/pose_landmarker_lite.task';
const DEFAULT_ANIMAL_MODEL = './models/efficientdet_lite0.tflite';

// famille : 'monsieur' | 'dame' | 'enfant' ; classe : 'bourgeoisie' | 'villegiature' | 'populaire'
export const OUTFITS = [
  { id: 'monsieur-1865', label: 'Monsieur 1865', family: 'monsieur', classe: 'bourgeoisie' },
  { id: 'madame-1865', label: 'Madame 1865', family: 'dame', classe: 'bourgeoisie' },
  { id: 'canotier-1900', label: 'Canotier 1900', family: 'monsieur', classe: 'villegiature' },
  { id: 'elegante-1900', label: 'Élégante 1900', family: 'dame', classe: 'villegiature' },
  { id: 'marin-pecheur', label: 'Marin-pêcheur', family: 'monsieur', classe: 'populaire' },
  { id: 'parqueuse', label: 'Parqueuse d\u2019huîtres', family: 'dame', classe: 'populaire' },
  { id: 'resinier', label: 'Résinier', family: 'monsieur', classe: 'populaire' },
  { id: 'domestique', label: 'Domestique', family: 'dame', classe: 'populaire' },
  { id: 'echassier', label: 'Échassier landais', family: 'monsieur', classe: 'populaire' },
  { id: 'robe-noeud', label: 'Robe à nœud et cerceau', family: 'enfant', classe: 'bourgeoisie' },
  { id: 'petit-marin', label: 'Petit marin', family: 'enfant', classe: 'villegiature' },
  { id: 'gamin-port', label: 'Gamin du port', family: 'enfant', classe: 'populaire' },
];
const OUTFIT_BY_ID = Object.fromEntries(OUTFITS.map((o) => [o.id, o]));

// ───────────────────────────── outils géométriques ─────────────────────────────
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const len = (a) => Math.hypot(a[0], a[1]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const perp = (a) => [-a[1], a[0]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;

// Repère local : origine O, vecteurs X et Y (en pixels) pour une unité locale.
function frame(O, X, Y) {
  return {
    m: { a: X[0], b: X[1], c: Y[0], d: Y[1], e: O[0], f: O[1] },
    pt: (x, y) => [O[0] + X[0] * x + Y[0] * y, O[1] + X[1] * x + Y[1] * y],
  };
}
const pathCache = new Map();
function P(F, d) { // chaîne SVG (statique, mise en cache) → Path2D en pixels
  let p = pathCache.get(d);
  if (!p) { p = new Path2D(d); pathCache.set(d, p); }
  const out = new Path2D();
  out.addPath(p, F.m);
  return out;
}
function B(F) { // constructeur de chemin dynamique dans un repère
  const p = new Path2D();
  const api = {
    p,
    M(x, y) { const a = F.pt(x, y); p.moveTo(a[0], a[1]); return api; },
    L(x, y) { const a = F.pt(x, y); p.lineTo(a[0], a[1]); return api; },
    Q(x1, y1, x, y) { const a = F.pt(x1, y1), b = F.pt(x, y); p.quadraticCurveTo(a[0], a[1], b[0], b[1]); return api; },
    C(x1, y1, x2, y2, x, y) { const a = F.pt(x1, y1), b = F.pt(x2, y2), c = F.pt(x, y); p.bezierCurveTo(a[0], a[1], b[0], b[1], c[0], c[1]); return api; },
    Z() { p.closePath(); return api; },
  };
  return api;
}
const ell = (cx, cy, rx, ry) => `M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${2 * rx},0a${rx},${ry} 0 1,0 ${-2 * rx},0Z`;

// Couleurs : triplets [teinte 0-360, saturation 0-1, luminosité 0-1]
function c(hsl, dl = 0, a = 1) {
  return `hsla(${Math.round(hsl[0])},${Math.round(clamp(hsl[1], 0, 1) * 100)}%,${Math.round(clamp(hsl[2] + dl, 0, 1) * 100)}%,${a})`;
}
const INK = 'rgba(24,16,10,.55)';
const WHITE = [42, 0.25, 0.95];
function lin(ctx, F, x0, y0, x1, y1, stops) {
  const a = F.pt(x0, y0), b = F.pt(x1, y1);
  const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
  for (const s of stops) g.addColorStop(s[0], s[1]);
  return g;
}
// dégradé « tissu » horizontal : bord sombre, lumière au tiers, bord sombre
const cloth = (ctx, F, x0, x1, y, col, k = 1) => lin(ctx, F, x0, y, x1, y, [
  [0, c(col, -0.09 * k)], [0.3, c(col, 0.07 * k)], [0.55, c(col, 0.02 * k)], [1, c(col, -0.11 * k)]]);
function paint(ctx, path, fill, stroke, lw) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(path); }
}
// teinte de la tenue adaptée aux vêtements réellement portés
function tinted(def, t, smax = 0.5, l = def[2]) {
  if (!t || t.s < 0.14) return def;
  return [t.h, clamp(t.s * 0.85, 0.18, smax), l];
}

// Membre articulé (manche, jambe de pantalon) : segments effilés, ombrés en travers.
function limb(ctx, pts, ws, col, k = 1, flat = false) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], wa = ws[i], wb = ws[i + 1];
    const d = sub(b, a);
    if (len(d) < 0.5) continue;
    const n = perp(norm(d)), w = Math.max(wa, wb);
    const g = ctx.createLinearGradient(a[0] - n[0] * w, a[1] - n[1] * w, a[0] + n[0] * w, a[1] + n[1] * w);
    g.addColorStop(0, c(col, -0.1 * k)); g.addColorStop(0.35, c(col, 0.06 * k)); g.addColorStop(1, c(col, -0.12 * k));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(a[0] + n[0] * wa, a[1] + n[1] * wa); ctx.lineTo(b[0] + n[0] * wb, b[1] + n[1] * wb);
    ctx.lineTo(b[0] - n[0] * wb, b[1] - n[1] * wb); ctx.lineTo(a[0] - n[0] * wa, a[1] - n[1] * wa); ctx.closePath(); ctx.fill();
    if (flat) continue;
    ctx.beginPath(); ctx.arc(a[0], a[1], wa, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(b[0], b[1], wb, 0, TAU); ctx.fill();
  }
}
function line(ctx, a, b, w, color) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
}
function disc(ctx, p, r, fill, stroke, lw) {
  ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

// ───────────────────────────── squelette → repères ─────────────────────────────
// lm : 33 repères MediaPipe en pixels {x, y, visibility?}. Renvoie null si les épaules manquent.
function geometry(lm) {
  const ok = (i) => lm[i] && Number.isFinite(lm[i].x) && Number.isFinite(lm[i].y);
  const vis = (i) => ok(i) && (lm[i].visibility === undefined || lm[i].visibility > 0.3);
  if (!ok(11) || !ok(12)) return null;
  const pt = (i) => [lm[i].x, lm[i].y];
  // côté « gauche de l'image » / « droite de l'image » (indépendant du miroir et du dos tourné)
  const flip = lm[11].x > lm[12].x;
  const Li = flip ? { s: 12, e: 14, w: 16, h: 24, k: 26, a: 28, ear: 8, f: 32 } : { s: 11, e: 13, w: 15, h: 23, k: 25, a: 27, ear: 7, f: 31 };
  const Ri = flip ? { s: 11, e: 13, w: 15, h: 23, k: 25, a: 27, ear: 7, f: 31 } : { s: 12, e: 14, w: 16, h: 24, k: 26, a: 28, ear: 8, f: 32 };
  const sL = pt(Li.s), sR = pt(Ri.s), S = mix(sL, sR, 0.5), W = Math.max(len(sub(sR, sL)), 1);
  let hL, hR;
  if (vis(Li.h) && vis(Ri.h)) { hL = pt(Li.h); hR = pt(Ri.h); } else {
    let dn = perp(norm(sub(sR, sL))); if (dn[1] < 0) dn = mul(dn, -1);
    const H0 = add(S, mul(dn, 1.32 * W)); const hx = mul(norm(sub(sR, sL)), 0.27 * W);
    hL = sub(H0, hx); hR = add(H0, hx);
  }
  const H = mix(hL, hR, 0.5);
  const T = Math.max(len(sub(H, S)), 0.6 * W);
  const ey = norm(sub(H, S));
  let ex = W > 0.35 * T ? norm(sub(sR, sL)) : perp(ey);
  if (ex[0] < 0) ex = mul(ex, -1);
  const U = Math.max(W, 0.66 * T);
  const side = (I, sh, hip, sgn) => {
    const e = vis(I.e) ? pt(I.e) : add(add(sh, mul(ey, 0.48 * T)), mul(ex, sgn * 0.1 * U));
    const w = vis(I.w) ? pt(I.w) : add(e, mul(ey, 0.42 * T));
    const k = vis(I.k) ? pt(I.k) : add(hip, mul(ey, 0.7 * T));
    const a = vis(I.a) ? pt(I.a) : add(k, mul(ey, 0.7 * T));
    const f = vis(I.f) ? pt(I.f) : add(add(a, mul(ey, 0.07 * T)), mul(ex, sgn * 0.06 * U));
    return { s: sh, e, w, h: hip, k, a, f, wristSeen: vis(I.w), ankleSeen: vis(I.a) };
  };
  const L = side(Li, sL, hL, -1), R = side(Ri, sR, hR, 1);
  // tête
  let C, h, hx = ex;
  const earsOK = vis(7) && vis(8);
  const earD = earsOK ? len(sub(pt(7), pt(8))) : 0;
  if (earsOK) {
    C = mix(pt(7), pt(8), 0.5);
    if (earD > 0.22 * U) { hx = norm(sub(pt(Ri.ear), pt(Li.ear))); if (hx[0] < 0) hx = mul(hx, -1); }
  } else if (ok(0)) C = pt(0); else C = sub(S, mul(ey, 0.42 * T));
  h = clamp(earD * 1.04, 0.36 * U, 0.85 * U);
  let hy = perp(hx); if (hy[0] * ey[0] + hy[1] * ey[1] < 0) hy = mul(hy, -1);
  const nose = ok(0) ? pt(0) : C;
  const mouth = ok(9) && ok(10) ? mix(pt(9), pt(10), 0.5) : add(nose, mul(hy, 0.3 * h));
  const A = mix(L.a, R.a, 0.5);
  const waist = mix(S, H, 0.8);
  const kv = sub(A, waist), Lk = Math.max(len(kv), 0.5 * T);
  let kx = perp(norm(kv)); if (kx[0] < 0) kx = mul(kx, -1);
  return {
    S, H, W, T, U, ex, ey, L, R, C, h, hx, hy, nose, mouth, A, waist, Lk,
    lw: Math.max(0.8, U * 0.013),
    TF: frame(S, mul(ex, U * 1.06), mul(ey, T)), // torse : x en largeurs d'épaules, y=0 épaules, y=1 hanches
    HF: frame(C, mul(hx, h * 1.14), mul(hy, h * 1.14)), // tête : unité = largeur de tête, origine entre les oreilles
    KF: frame(waist, mul(kx, Lk), mul(norm(kv), Lk)), // jupe : y=0 taille, y=1 chevilles
    MF: frame(mix(nose, mouth, 0.55), mul(hx, h), mul(hy, h)), // moustache
    legAxis: norm(sub(A, H)), legLen: Math.max(len(sub(A, H)), 0.6 * T),
  };
}

// ───────────────────────────── pièces de costume ─────────────────────────────
function groundShadow(ctx, g, hw) {
  const F = g.KF;
  ctx.fillStyle = 'rgba(0,0,0,.16)';
  ctx.fill(B(F).M(-hw, 1.04).C(-hw, 1.12, hw, 1.12, hw, 1.04).C(hw, 0.98, -hw, 0.98, -hw, 1.04).Z().p);
}

function trousers(ctx, g, col, o = {}) {
  const U = g.U, w = o.w || [0.235, 0.175, 0.135], to = o.to === undefined ? 1 : o.to;
  limb(ctx, [g.L.h, g.R.h], [w[0] * U, w[0] * U], col);
  for (const s of [g.L, g.R]) {
    const end = mix(s.k, s.a, to), wend = w[1] + (w[2] - w[1]) * to;
    limb(ctx, [s.h, s.k, end], [w[0] * U, w[1] * U, wend * U], col);
  }
}
function lowerLegs(ctx, g, col, from, w = 0.1) { // bas, chaussettes, guêtres
  for (const s of [g.L, g.R]) limb(ctx, [mix(s.k, s.a, from), s.a], [(w + 0.015) * g.U, w * g.U], col);
}
function shoes(ctx, g, col, o = {}) {
  const U = g.U;
  for (const s of [g.L, g.R]) {
    const toe = add(s.a, mul(norm(sub(s.f, s.a)), Math.max(len(sub(s.f, s.a)), 0.12 * U)));
    if (o.patin) { // patins de parqueuse : planchettes carrées sous le pied
      const n = g.ex, d = g.ey, cpt = add(mix(s.a, toe, 0.6), mul(d, 0.1 * U));
      const p = new Path2D();
      p.moveTo(cpt[0] - n[0] * 0.24 * U, cpt[1] - n[1] * 0.24 * U); p.lineTo(cpt[0] + n[0] * 0.24 * U, cpt[1] + n[1] * 0.24 * U);
      p.lineTo(cpt[0] + n[0] * 0.24 * U + d[0] * 0.06 * U, cpt[1] + n[1] * 0.24 * U + d[1] * 0.06 * U);
      p.lineTo(cpt[0] - n[0] * 0.24 * U + d[0] * 0.06 * U, cpt[1] - n[1] * 0.24 * U + d[1] * 0.06 * U); p.closePath();
      paint(ctx, p, c([32, 0.45, 0.55]), INK, g.lw);
    }
    limb(ctx, [s.a, toe], [0.11 * U, 0.1 * U], col);
  }
}
function sleeves(ctx, g, col, o = {}) {
  const U = g.U, w = o.w || [0.15, 0.13, 0.105];
  for (const s0 of [g.L, g.R]) {
    const s = { s: add(add(s0.s, mul(g.ey, 0.05 * g.T)), mul(g.ex, (s0 === g.L ? 1 : -1) * 0.03 * U)), e: s0.e, w: s0.w };
    const to = o.to === undefined ? 2 : o.to;
    const end = to <= 1 ? mix(s.s, s.e, to) : mix(s.e, s.w, to - 1);
    const pts = to <= 1 ? [s.s, end] : [s.s, s.e, end];
    const ws = to <= 1 ? [w[0] * U, w[1] * U] : [w[0] * U, w[1] * U, w[2] * U];
    if (o.puff) disc(ctx, add(s.s, mul(sub(s.e, s.s), 0.12)), o.puff * U, c(col, 0.02));
    limb(ctx, pts, ws, col);
    if (o.cuff) { // manchette au bout de la manche
      const prev = pts[pts.length - 2], d = norm(sub(end, prev));
      limb(ctx, [sub(end, mul(d, 0.1 * U)), add(end, mul(d, 0.03 * U))], [(ws[ws.length - 1] + 0.012 * U), (ws[ws.length - 1] + 0.012 * U) * (o.flare || 1)], o.cuff, 0.5, true);
    }
  }
}

const COAT = {
  long: 'M-.17,-.13L-.62,.02C-.67,.3 -.5,.6 -.46,.8C-.5,1.1 -.57,1.4 -.6,1.62Q0,1.7 .6,1.62C.57,1.4 .5,1.1 .46,.8C.5,.6 .67,.3 .62,.02L.17,-.13Q0,-.02 -.17,-.13Z',
  short: 'M-.17,-.13L-.62,.02C-.66,.3 -.52,.6 -.5,.8C-.51,.95 -.53,1.1 -.54,1.24Q0,1.3 .54,1.24C.53,1.1 .51,.95 .5,.8C.52,.6 .66,.3 .62,.02L.17,-.13Q0,-.02 -.17,-.13Z',
};
function shirtFront(ctx, g, o = {}) {
  const F = g.TF;
  if (o.vest) paint(ctx, P(F, 'M-.2,-.1L0,.68L.2,-.1Q0,0 -.2,-.1Z'), cloth(ctx, F, -0.2, 0.2, 0, o.vest), INK, g.lw * 0.6);
  paint(ctx, P(F, o.vest ? 'M-.13,-.13L0,.3L.13,-.13Q0,-.04 -.13,-.13Z' : 'M-.18,-.12L0,.62L.18,-.12Q0,-.02 -.18,-.12Z'), c(WHITE), null);
  paint(ctx, P(F, 'M-.15,-.17L-.02,-.03L-.13,.03ZM.15,-.17L.02,-.03L.13,.03Z'), c(WHITE, 0.03), INK, g.lw * 0.5);
  if (o.vest) for (const y of [0.38, 0.47, 0.56]) disc(ctx, F.pt(0, y), g.U * 0.014, c([45, 0.6, 0.6]));
  else for (const y of [0.16, 0.3, 0.44]) disc(ctx, F.pt(0, y), g.U * 0.011, c([30, 0.1, 0.7]));
  if (o.chain) paint(ctx, B(F).M(0, 0.47).Q(-0.07, 0.6, -0.15, 0.5).p, null, c([45, 0.75, 0.55]), g.lw);
}
function necktie(ctx, g, kind, col) {
  const F = g.TF;
  if (kind === 'lavalliere') {
    paint(ctx, P(F, 'M0,-.05C-.1,-.13 -.2,-.1 -.17,-.01C-.14,.06 -.06,.02 0,-.03C.06,.02 .14,.06 .17,-.01C.2,-.1 .1,-.13 0,-.05Z'), c(col), INK, g.lw * 0.5);
    paint(ctx, P(F, 'M-.02,-.03L-.07,.17L0,.13L.07,.17L.02,-.03Z'), c(col, 0.03), INK, g.lw * 0.5);
  } else if (kind === 'papillon') {
    paint(ctx, P(F, 'M0,-.06L-.14,-.13L-.14,.02ZM0,-.06L.14,-.13L.14,.02Z'), c(col), INK, g.lw * 0.5);
    disc(ctx, F.pt(0, -0.055), g.U * 0.028, c(col, -0.08));
  } else if (kind === 'foulard') {
    paint(ctx, P(F, 'M-.19,-.14C-.1,-.02 .1,-.02 .19,-.14L.2,-.04C.1,.06 -.1,.06 -.2,-.04Z'), c(col), INK, g.lw * 0.5);
    paint(ctx, P(F, 'M-.02,.02L-.1,.22L-.01,.16L.05,.25L.04,.02Z'), c(col, -0.04), INK, g.lw * 0.5);
  }
}
function coat(ctx, g, col, o = {}) {
  const F = g.TF, d = COAT[o.len || 'long'], hem = o.len === 'short' ? 1.24 : 1.62;
  const body = P(F, d);
  paint(ctx, body, cloth(ctx, F, -0.62, 0.62, 0.5, col), null);
  if (o.stripes) {
    ctx.save(); ctx.clip(body);
    for (let x = -0.6; x <= 0.61; x += 0.08) paint(ctx, B(F).M(x, -0.2).L(x * 1.05, hem + 0.1).p, null, c(o.stripes, 0, 0.45), g.lw * 0.7);
    ctx.restore();
  }
  paint(ctx, body, null, INK, g.lw);
  shirtFront(ctx, g, o);
  // revers
  const lap = c(col, o.lapel === undefined ? 0.06 : o.lapel);
  paint(ctx, P(F, 'M-.17,-.13L-.34,.2L-.21,.27L-.03,.68L-.2,-.1Z'), lap, INK, g.lw * 0.7);
  paint(ctx, P(F, 'M.17,-.13L.34,.2L.21,.27L.03,.68L.2,-.1Z'), lap, INK, g.lw * 0.7);
  paint(ctx, B(F).M(0, 0.68).Q(0.03, 1.1, 0.02, hem + 0.03).p, null, INK, g.lw * 0.8);
  const bc = o.buttons || c(col, 0.18);
  if (o.db) for (const y of [0.8, 0.98]) { disc(ctx, F.pt(-0.11, y), g.U * 0.02, bc); disc(ctx, F.pt(0.11, y), g.U * 0.02, bc); } else for (const y of [0.78, 0.94]) disc(ctx, F.pt(0.045, y), g.U * 0.02, bc);
  if (o.pocket) paint(ctx, P(F, 'M.27,.3L.34,.22L.4,.3L.42,.36L.27,.36Z'), c(WHITE), INK, g.lw * 0.4);
  if (o.len !== 'short') paint(ctx, B(F).M(-0.46, 0.8).Q(-0.2, 0.86, -0.02, 0.8).p, null, 'rgba(0,0,0,.25)', g.lw);
}

// blouse ample : vareuse de marin, sarrau d'écolier, marinière
const SMOCK = 'M-.17,-.13L-.62,.02C-.65,.4 -.58,.9 -.58,1.2Q0,1.27 .58,1.2C.58,.9 .65,.4 .62,.02L.17,-.13Q0,-.03 -.17,-.13Z';
function smock(ctx, g, col, o = {}) {
  const F = g.TF, body = P(F, SMOCK);
  paint(ctx, body, cloth(ctx, F, -0.62, 0.62, 0.5, col), INK, g.lw);
  if (o.band) { ctx.save(); ctx.clip(body); paint(ctx, B(F).M(-0.7, 1.08).Q(0, 1.15, 0.7, 1.08).L(0.7, 1.4).L(-0.7, 1.4).Z().p, c(o.band), null); ctx.restore(); paint(ctx, body, null, INK, g.lw); }
  if (o.slit) { // fente d'encolure et petit col
    paint(ctx, P(F, 'M-.13,-.13L0,.28L.13,-.13Q0,-.04 -.13,-.13Z'), c(o.slit), INK, g.lw * 0.6);
    paint(ctx, P(F, 'M-.17,-.13L-.27,.1L-.1,.14L0,.28L-.13,-.1ZM.17,-.13L.27,.1L.1,.14L0,.28L.13,-.1Z'), c(col, 0.07), INK, g.lw * 0.6);
  }
  if (o.pocket) paint(ctx, P(F, 'M.18,.72L.44,.72L.43,.98Q.31,1.02 .19,.98Z'), c(col, 0.04), INK, g.lw * 0.6);
  if (o.stitch) { ctx.save(); ctx.setLineDash([g.U * 0.03, g.U * 0.03]); paint(ctx, B(F).M(-0.57, 1.1).Q(0, 1.17, 0.57, 1.1).p, null, c(col, 0.25, 0.8), g.lw * 0.6); ctx.restore(); }
  if (o.yoke) { paint(ctx, B(F).M(-0.6, 0.22).Q(0, 0.3, 0.6, 0.22).p, null, INK, g.lw * 0.6); for (const y of [0.4, 0.6, 0.8, 1.0]) disc(ctx, F.pt(0, y), g.U * 0.016, c(col, -0.2)); paint(ctx, B(F).M(0, 0.26).L(0, 1.22).p, null, 'rgba(0,0,0,.2)', g.lw * 0.6); }
  if (o.belt) paint(ctx, B(F).M(-0.6, 0.82).Q(0, 0.9, 0.6, 0.82).L(0.6, 0.93).Q(0, 1.01, -0.6, 0.93).Z().p, c(o.belt), INK, g.lw * 0.5);
}

// corsage ajusté (taille marquée) pour les robes
const BODICE = 'M-.16,-.13L-.6,.02C-.62,.3 -.44,.58 -.37,.8Q0,.98 .37,.8C.44,.58 .62,.3 .6,.02L.16,-.13Q0,0 -.16,-.13Z';
function bodice(ctx, g, col, o = {}) {
  const F = g.TF;
  paint(ctx, P(F, BODICE), cloth(ctx, F, -0.6, 0.6, 0.4, col), INK, g.lw);
  if (o.highCollar) {
    paint(ctx, P(F, 'M-.14,-.3Q0,-.25 .14,-.3L.17,-.12Q0,-.03 -.17,-.12Z'), c(o.lace || WHITE), INK, g.lw * 0.6);
    paint(ctx, P(F, 'M-.4,-.04C-.3,.3 -.12,.42 0,.44C.12,.42 .3,.3 .4,-.04L.17,-.12Q0,-.03 -.17,-.12Z'), c(o.lace || WHITE, 0.02, 0.92), INK, g.lw * 0.5);
    ctx.save(); ctx.setLineDash([g.U * 0.02, g.U * 0.035]);
    for (const k of [0.3, 0.55, 0.8]) paint(ctx, B(F).M(-0.4 * k, -0.06).C(-0.3 * k, 0.3 * k, 0.3 * k, 0.3 * k, 0.4 * k, -0.06).p, null, 'rgba(120,100,80,.5)', g.lw * 0.6);
    ctx.restore();
    disc(ctx, F.pt(0, -0.15), g.U * 0.03, c([40, 0.7, 0.6]), INK, g.lw * 0.4); // camée
  }
  if (o.buttons) for (const y of [0.1, 0.24, 0.38, 0.52, 0.66]) disc(ctx, F.pt(0, y), g.U * 0.014, c(col, 0.3));
  if (o.collar) paint(ctx, P(F, 'M-.17,-.13Q-.2,.04 -.03,.04L0,-.04L.03,.04Q.2,.04 .17,-.13Q0,-.02 -.17,-.13Z'), c(WHITE), INK, g.lw * 0.5);
  if (o.belt) paint(ctx, P(F, 'M-.39,.74Q0,.9 .39,.74L.37,.86Q0,1.02 -.37,.86Z'), cloth(ctx, F, -0.4, 0.4, 0.8, o.belt), INK, g.lw * 0.5);
}

// jupe : 'dome' (crinoline), 'cloche' (1900), 'droite' (jupe de travail)
function skirt(ctx, g, col, o = {}) {
  const F = g.KF, hw = o.hw || 0.5, hem = o.hem || 1.03, w0 = 0.4 * g.U / g.Lk, shape = o.shape || 'dome';
  const b = B(F).M(-w0, 0);
  if (shape === 'dome') b.C(-hw * 0.8, 0.0, -hw, 0.42 * hem, -hw, hem).Q(0, hem + 0.2 * hw + 0.03, hw, hem).C(hw, 0.42 * hem, hw * 0.8, 0.0, w0, 0);
  else if (shape === 'cloche') b.C(-w0 * 1.45, 0.2, -hw * 0.5, 0.72 * hem, -hw, hem).Q(0, hem + 0.07, hw, hem).C(hw * 0.5, 0.72 * hem, w0 * 1.45, 0.2, w0, 0);
  else b.C(-w0 * 1.2, 0.15, -hw * 0.9, 0.6 * hem, -hw, hem).Q(0, hem + 0.05, hw, hem).C(hw * 0.9, 0.6 * hem, w0 * 1.2, 0.15, w0, 0);
  b.Q(0, 0.06, -w0, 0).Z();
  paint(ctx, b.p, cloth(ctx, F, -hw, hw, 0.5, col, 1.2), null);
  ctx.save(); ctx.clip(b.p);
  // plis rayonnants
  const n = o.folds || 8;
  for (let i = 1; i < n; i++) {
    const t = i / n * 2 - 1, x = t * hw * 0.96;
    const path = B(F).M(t * w0 * 0.9, 0.03).Q(x * (shape === 'dome' ? 0.95 : 0.5), 0.45 * hem, x, hem + 0.08).p;
    paint(ctx, path, null, 'rgba(0,0,0,.13)', g.lw * 1.6);
    paint(ctx, B(F).M(t * w0 * 0.9 + 0.012, 0.03).Q(x * (shape === 'dome' ? 0.95 : 0.5) + 0.014, 0.45 * hem, x + 0.016, hem + 0.08).p, null, 'rgba(255,255,255,.12)', g.lw);
  }
  // volants
  const tiers = o.tiers || 0;
  for (let k = 1; k <= tiers; k++) {
    const y = hem * (0.3 + 0.7 * k / (tiers + 1));
    paint(ctx, B(F).M(-hw, y - 0.02).Q(0, y + 0.2 * hw, hw, y - 0.02).p, null, 'rgba(0,0,0,.22)', g.lw * 1.5);
    paint(ctx, B(F).M(-hw, y - 0.005).Q(0, y + 0.2 * hw + 0.015, hw, y - 0.005).p, null, c(o.trim || col, 0.14, 0.85), g.lw * 1.2);
  }
  if (o.band) { // galon près de l'ourlet
    const y = hem - 0.09;
    paint(ctx, B(F).M(-hw, y).Q(0, y + 0.2 * hw + 0.03, hw, y).L(hw, y + 0.035).Q(0, y + 0.2 * hw + 0.065, -hw, y + 0.035).Z().p, c(o.band, 0, 0.9), null);
  }
  if (o.lace) { // dentelle de jupon à l'ourlet
    ctx.setLineDash([g.Lk * 0.012, g.Lk * 0.012]);
    paint(ctx, B(F).M(-hw, hem - 0.012).Q(0, hem + 0.2 * hw + 0.02, hw, hem - 0.012).p, null, c(WHITE, 0.02, 0.95), g.lw * 2.4);
    ctx.setLineDash([]);
  }
  // ombre vers le bas
  ctx.fillStyle = lin(ctx, F, 0, 0, 0, hem + 0.1, [[0, 'rgba(0,0,0,0)'], [0.6, 'rgba(0,0,0,.02)'], [1, 'rgba(0,0,0,.2)']]);
  ctx.fill(b.p);
  ctx.restore();
  paint(ctx, b.p, null, INK, g.lw);
  return { hw, hem, w0 };
}
function apron(ctx, g, o = {}) {
  const F = g.KF, T = g.TF, w0 = 0.36 * g.U / g.Lk, hw = o.hw || 0.2, hem = o.hem || 0.86;
  const col = WHITE;
  const b = B(F).M(-w0, 0.01).C(-w0 * 1.2, 0.3, -hw, 0.6, -hw, hem - 0.04).Q(-hw, hem, -hw + 0.04, hem).L(hw - 0.04, hem).Q(hw, hem, hw, hem - 0.04).C(hw, 0.6, w0 * 1.2, 0.3, w0, 0.01).Q(0, 0.07, -w0, 0.01).Z();
  paint(ctx, b.p, cloth(ctx, F, -hw, hw, 0.5, col, 0.6), INK, g.lw * 0.8);
  for (const t of [-0.5, 0, 0.5]) paint(ctx, B(F).M(t * w0, 0.06).L(t * hw * 1.5, hem - 0.03).p, null, 'rgba(90,80,70,.2)', g.lw);
  ctx.save(); ctx.setLineDash([g.Lk * 0.01, g.Lk * 0.012]);
  paint(ctx, B(F).M(-hw + 0.02, hem - 0.035).L(hw - 0.02, hem - 0.035).p, null, 'rgba(120,110,100,.55)', g.lw * 1.2); ctx.restore();
  if (o.bib) {
    paint(ctx, P(T, 'M-.2,.1L.2,.1L.25,.8Q0,.9 -.25,.8Z'), cloth(ctx, T, -0.25, 0.25, 0.4, col, 0.6), INK, g.lw * 0.8);
    paint(ctx, P(T, 'M-.2,.1L-.3,-.08L-.24,-.1L-.13,.1ZM.2,.1L.3,-.08L.24,-.1L.13,.1Z'), c(col), INK, g.lw * 0.6);
  }
  // ceinture nouée
  paint(ctx, B(T).M(-0.39, 0.78).Q(0, 0.92, 0.39, 0.78).p, null, c(col, -0.02), g.lw * 3.2);
}

function shawl(ctx, g, col, border) {
  const F = g.TF;
  const d = 'M-.18,-.13C-.5,-.1 -.78,.08 -.9,.56C-.62,.86 -.26,1.02 0,1.16C.26,1.02 .62,.86 .9,.56C.78,.08 .5,-.1 .18,-.13L0,.36Z';
  const p = P(F, d);
  paint(ctx, p, lin(ctx, F, -0.9, 0, 0.9, 0.3, [[0, c(col, -0.1)], [0.3, c(col, 0.05)], [0.5, c(col, -0.03)], [0.7, c(col, 0.04)], [1, c(col, -0.12)]]), null);
  ctx.save(); ctx.clip(p);
  paint(ctx, P(F, 'M-.84,.52C-.58,.8 -.25,.95 0,1.08C.25,.95 .58,.8 .84,.52'), null, c(border, 0, 0.9), g.lw * 5);
  paint(ctx, P(F, 'M-.72,.46C-.5,.68 -.22,.82 0,.94C.22,.82 .5,.68 .72,.46'), null, c(border, 0.12, 0.7), g.lw * 1.4);
  for (let i = -3; i <= 3; i++) if (i) disc(ctx, F.pt(i * 0.2, 0.92 - Math.abs(i) * 0.135), g.U * 0.022, c([45, 0.7, 0.62]));
  paint(ctx, P(F, 'M-.18,-.13L0,.36L.18,-.13'), null, c(border, 0, 0.8), g.lw * 2.5);
  // plis
  for (const s of [-1, 1]) for (const k of [0.3, 0.5, 0.7]) paint(ctx, B(F).M(s * 0.2 * (1 + k), -0.08).Q(s * (0.3 + 0.45 * k), 0.3, s * 0.5 * k, 0.5 + 0.5 * (1 - k)).p, null, 'rgba(60,30,10,.13)', g.lw * 1.5);
  ctx.restore();
  paint(ctx, p, null, INK, g.lw);
  // franges
  ctx.strokeStyle = c(col, -0.08, 0.9); ctx.lineWidth = g.lw * 0.9; ctx.beginPath();
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, s = t < 0.5 ? -1 : 1, k = Math.abs(t - 0.5) * 2; // k : 0 pointe, 1 côté
    const x = s * (0.88 * k), y = 1.15 - 0.6 * Math.pow(k, 1.25);
    const a = F.pt(x, y), b2 = F.pt(x * 1.02, y + 0.09);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]);
  }
  ctx.stroke();
  disc(ctx, F.pt(0, 0.36), g.U * 0.035, c([42, 0.75, 0.58]), INK, g.lw * 0.5); // broche
}

function sheepskin(ctx, g) {
  const F = g.TF, col = [40, 0.3, 0.84];
  const d = 'M-.2,-.13L-.6,0C-.66,.06 -.6,.14 -.64,.2C-.7,.28 -.6,.34 -.63,.42C-.68,.5 -.58,.56 -.61,.64C-.66,.72 -.57,.78 -.6,.86C-.65,.94 -.57,1 -.6,1.08C-.64,1.16 -.57,1.2 -.58,1.3C-.5,1.36 -.44,1.28 -.36,1.34C-.28,1.4 -.22,1.3 -.14,1.36C-.06,1.42 0,1.32 .06,1.37C.14,1.42 .2,1.31 .28,1.35C.36,1.4 .42,1.3 .5,1.33C.56,1.36 .6,1.3 .6,1.26C.56,1.18 .65,1.12 .61,1.04C.57,.96 .66,.9 .62,.82C.58,.74 .67,.68 .63,.6C.59,.52 .68,.46 .64,.38C.6,.3 .69,.24 .65,.16C.61,.1 .66,.04 .6,0L.2,-.13L.04,.5L0,1.3L-.04,.5Z';
  const p = P(F, d);
  paint(ctx, p, cloth(ctx, F, -0.65, 0.65, 0.5, col, 0.9), null);
  ctx.save(); ctx.clip(p);
  ctx.strokeStyle = 'rgba(120,95,60,.38)'; ctx.lineWidth = g.lw * 0.9; ctx.beginPath();
  let seed = 7;
  for (let y = 0; y < 1.4; y += 0.11) for (let x = -0.62; x < 0.64; x += 0.12) { // bouclettes de laine
    seed = (seed * 16807) % 2147483647; const j = (seed % 100) / 100;
    const a = F.pt(x + j * 0.06, y + j * 0.05), r = g.U * 0.035;
    ctx.moveTo(a[0] + r, a[1]); ctx.arc(a[0], a[1], r, 0, Math.PI * (0.9 + j * 0.6));
  }
  ctx.stroke(); ctx.restore();
  paint(ctx, p, null, 'rgba(90,65,35,.6)', g.lw);
  paint(ctx, P(F, 'M-.2,-.13L-.04,.5L0,1.3L.04,.5L.2,-.13Q0,.0 -.2,-.13Z'), c([25, 0.25, 0.3]), null); // tricot dessous
  for (const y of [0.45, 0.75]) paint(ctx, B(F).M(-0.09, y).L(0.09, y + 0.03).p, null, c([25, 0.5, 0.25]), g.lw * 1.6); // brides
}

// ── coiffures (repère tête : origine entre les oreilles, unité = largeur de tête, y vers le bas) ──
function topHat(ctx, g, col = [220, 0.08, 0.1]) {
  const F = g.HF;
  const silk = lin(ctx, F, -0.55, 0, 0.55, 0, [[0, c(col, -0.04)], [0.22, c(col, 0.22)], [0.4, c(col, 0.04)], [0.75, c(col, 0)], [0.9, c(col, 0.12)], [1, c(col, -0.03)]]);
  paint(ctx, P(F, ell(0, -0.47, 0.8, 0.13)), lin(ctx, F, -0.8, 0, 0.8, 0, [[0, c(col, 0.04)], [0.3, c(col, 0.2)], [1, c(col, -0.02)]]), INK, g.lw);
  paint(ctx, P(F, 'M-.47,-.5C-.47,-.9 -.5,-1.3 -.54,-1.52Q0,-1.64 .54,-1.52C.5,-1.3 .47,-.9 .47,-.5Q0,-.4 -.47,-.5Z'), silk, INK, g.lw);
  paint(ctx, P(F, 'M-.47,-.5Q0,-.4 .47,-.5L.47,-.68Q0,-.58 -.47,-.68Z'), c([220, 0.05, 0.3]), null);
  paint(ctx, P(F, 'M-.53,-1.5Q0,-1.42 .53,-1.5'), null, 'rgba(255,255,255,.22)', g.lw);
  paint(ctx, P(F, 'M-.8,-.47A.8,.13 0 0,0 .8,-.47'), null, 'rgba(255,255,255,.25)', g.lw * 0.8);
}
function boater(ctx, g, o = {}) {
  const F = g.HF, straw = o.straw || [44, 0.6, 0.74], rib = o.ribbon || [222, 0.5, 0.25], br = o.brim || 0.86, y0 = -0.47;
  const brim = P(F, ell(0, y0, br, 0.15));
  paint(ctx, brim, lin(ctx, F, -br, 0, br, 0, [[0, c(straw, -0.1)], [0.3, c(straw, 0.1)], [1, c(straw, -0.14)]]), null);
  ctx.save(); ctx.clip(brim);
  for (const k of [0.45, 0.62, 0.8, 0.95]) paint(ctx, P(F, ell(0, y0, br * k, 0.15 * k)), null, 'rgba(120,85,20,.3)', g.lw * 0.6);
  ctx.restore();
  paint(ctx, brim, null, INK, g.lw);
  const cr = o.dome ? 'M-.47,-.5C-.5,-.9 -.3,-1.02 0,-1.02C.3,-1.02 .5,-.9 .47,-.5Q0,-.4 -.47,-.5Z' : 'M-.48,-.5L-.5,-.9Q0,-.99 .5,-.9L.48,-.5Q0,-.4 -.48,-.5Z';
  paint(ctx, P(F, cr), lin(ctx, F, -0.5, 0, 0.5, 0, [[0, c(straw, -0.1)], [0.3, c(straw, 0.1)], [1, c(straw, -0.14)]]), INK, g.lw);
  if (!o.dome) paint(ctx, P(F, ell(0, -0.9, 0.5, 0.075)), c(straw, 0.08), INK, g.lw * 0.6);
  paint(ctx, P(F, 'M-.48,-.5Q0,-.4 .48,-.5L.49,-.7Q0,-.6 -.49,-.7Z'), cloth(ctx, F, -0.5, 0.5, 0, rib), null);
  if (o.stripe) paint(ctx, P(F, 'M-.485,-.6Q0,-.5 .485,-.6'), null, c(o.stripe), g.lw * 1.6);
  if (o.tails) { // rubans flottants
    paint(ctx, P(F, 'M.4,-.58C.7,-.5 .8,-.2 .72,.2L.84,.16C.9,-.2 .78,-.56 .46,-.66Z'), c(rib), INK, g.lw * 0.5);
    paint(ctx, P(F, 'M.42,-.56C.6,-.45 .62,-.15 .55,.1L.66,.1C.74,-.2 .68,-.5 .46,-.62Z'), c(rib, -0.07), INK, g.lw * 0.5);
  }
}
function beret(ctx, g, col = [220, 0.2, 0.13], o = {}) {
  const F = g.HF;
  const d = 'M-.56,-.5C-.8,-.72 -.5,-1.02 .0,-1.03C.5,-1.04 .92,-.9 .8,-.62C.72,-.45 .3,-.42 -.05,-.44C-.3,-.45 -.48,-.44 -.56,-.5Z';
  paint(ctx, P(F, d), lin(ctx, F, -0.7, -1, 0.8, -0.4, [[0, c(col, 0.02)], [0.35, c(col, 0.14)], [1, c(col, -0.05)]]), INK, g.lw);
  paint(ctx, P(F, 'M-.56,-.5C-.4,-.4 .2,-.38 .5,-.5'), null, c(col, -0.06), g.lw * 2.4);
  if (o.pompon) {
    const pp = F.pt(0.05, -1.08), r = g.h * 0.14;
    const rg = ctx.createRadialGradient(pp[0] - r * 0.3, pp[1] - r * 0.3, r * 0.1, pp[0], pp[1], r);
    rg.addColorStop(0, c(o.pompon, 0.2)); rg.addColorStop(1, c(o.pompon, -0.08));
    disc(ctx, pp, r, rg, INK, g.lw * 0.6);
  } else paint(ctx, P(F, 'M.1,-1.03L.12,-1.11'), null, c(col, 0.05), g.lw * 1.8);
}
function bachi(ctx, g, col = [222, 0.5, 0.2]) { // bonnet de marin à pompon rouge
  const F = g.HF;
  paint(ctx, P(F, 'M-.72,-.72C-.74,-.98 -.4,-1.06 0,-1.06C.4,-1.06 .74,-.98 .72,-.72C.5,-.6 -.5,-.6 -.72,-.72Z'), lin(ctx, F, -0.7, 0, 0.7, 0, [[0, c(WHITE, -0.1)], [0.3, c(WHITE, 0.03)], [1, c(WHITE, -0.14)]]), INK, g.lw);
  paint(ctx, P(F, 'M-.52,-.48Q0,-.38 .52,-.48L.6,-.7Q0,-.58 -.6,-.7Z'), cloth(ctx, F, -0.6, 0.6, 0, col), INK, g.lw);
  paint(ctx, P(F, 'M-.52,-.57Q0,-.47 .52,-.57'), null, c([45, 0.7, 0.6]), g.lw * 0.9);
  const pp = F.pt(0, -1.08), r = g.h * 0.15;
  const rg = ctx.createRadialGradient(pp[0] - r * 0.3, pp[1] - r * 0.3, r * 0.1, pp[0], pp[1], r);
  rg.addColorStop(0, 'hsl(0,80%,62%)'); rg.addColorStop(1, 'hsl(355,75%,38%)');
  disc(ctx, pp, r, rg, INK, g.lw * 0.6);
}
// coiffes encadrant le visage : capote 1865, benaize des parqueuses
const HORSESHOE = 'M-.7,.5C-.98,-.3 -.62,-1.16 0,-1.16C.62,-1.16 .98,-.3 .7,.5L.5,.44C.64,-.2 .42,-.74 0,-.74C-.42,-.74 -.64,-.2 -.5,.44Z';
function capote(ctx, g, col, ribbon) {
  const F = g.HF, p = P(F, HORSESHOE);
  paint(ctx, p, lin(ctx, F, -0.9, -1, 0.9, 0.4, [[0, c(col, 0.06)], [0.4, c(col, 0.13)], [1, c(col, -0.1)]]), null);
  ctx.save(); ctx.clip(p);
  for (let i = -4; i <= 4; i++) { const a = i * 0.36; paint(ctx, B(F).M(Math.sin(a) * 0.5, -0.1 - Math.cos(a) * 0.62).L(Math.sin(a) * 1.0, -0.1 - Math.cos(a) * 1.15).p, null, 'rgba(0,0,0,.12)', g.lw); }
  ctx.restore();
  paint(ctx, p, null, INK, g.lw);
  // ruché de dentelle au bord du visage
  ctx.save(); ctx.setLineDash([g.h * 0.045, g.h * 0.03]);
  paint(ctx, P(F, 'M-.52,.42C-.66,-.2 -.44,-.77 0,-.77C.44,-.77 .66,-.2 .52,.42'), null, c(WHITE, 0.03), g.lw * 3); ctx.restore();
  // fleurs
  for (const [x, y, r, hue] of [[-0.5, -0.93, 0.09, 350], [-0.36, -1.04, 0.075, 40], [-0.62, -0.78, 0.07, 350], [0.5, -0.93, 0.08, 40], [0.62, -0.8, 0.065, 350]]) {
    disc(ctx, F.pt(x, y), g.h * r, c([hue, 0.6, 0.7]), INK, g.lw * 0.4); disc(ctx, F.pt(x, y), g.h * r * 0.35, c([45, 0.8, 0.6]));
  }
  // brides nouées sous le menton
  paint(ctx, P(F, 'M-.62,.44C-.5,.78 -.2,.9 0,.92C.2,.9 .5,.78 .62,.44L.52,.42C.42,.7 .2,.8 0,.82C-.2,.8 -.42,.7 -.52,.42Z'), c(ribbon), INK, g.lw * 0.5);
  paint(ctx, P(F, 'M0,.87C-.12,.72 -.34,.76 -.32,.92C-.3,1.06 -.1,1 0,.9C.1,1 .3,1.06 .32,.92C.34,.76 .12,.72 0,.87Z'), c(ribbon, 0.05), INK, g.lw * 0.5);
  paint(ctx, P(F, 'M-.03,.9L-.16,1.4L-.05,1.34L0,1.44L.03,.9ZM.03,.9L.2,1.36L.1,1.32L.07,1.42L0,.92Z'), c(ribbon, -0.03), INK, g.lw * 0.5);
}
function benaize(ctx, g) {
  const F = g.HF, col = [45, 0.2, 0.93];
  // bavolet protégeant la nuque, retombant sur les épaules
  paint(ctx, P(F, 'M-.7,.3C-.86,.62 -.98,.86 -1.04,1.02Q-.76,1.08 -.52,.98C-.56,.76 -.56,.58 -.5,.4ZM.7,.3C.86,.62 .98,.86 1.04,1.02Q.76,1.08 .52,.98C.56,.76 .56,.58 .5,.4Z'), cloth(ctx, F, -1, 1, 0.7, col, 0.7), INK, g.lw);
  const p = P(F, 'M-.72,.5C-1.08,-.34 -.68,-1.24 0,-1.24C.68,-1.24 1.08,-.34 .72,.5L.5,.44C.66,-.2 .44,-.72 0,-.72C-.44,-.72 -.66,-.2 -.5,.44Z');
  paint(ctx, p, lin(ctx, F, -1, -1, 1, 0.4, [[0, c(col, -0.05)], [0.4, c(col, 0.04)], [1, c(col, -0.14)]]), null);
  ctx.save(); ctx.clip(p);
  for (let i = -5; i <= 5; i++) { const a = i * 0.3; paint(ctx, B(F).M(Math.sin(a) * 0.5, -0.1 - Math.cos(a) * 0.62).L(Math.sin(a) * 1.1, -0.1 - Math.cos(a) * 1.2).p, null, 'rgba(110,100,85,.4)', g.lw); } // lattes
  ctx.restore();
  paint(ctx, p, null, INK, g.lw);
  paint(ctx, P(F, 'M-.5,.44C-.3,.74 .3,.74 .5,.44'), null, c(col, -0.1), g.lw * 1.4);
}
function maidCap(ctx, g) {
  const F = g.HF, col = WHITE;
  paint(ctx, P(F, 'M-.5,-.46C-.62,-.5 -.6,-.64 -.5,-.66C-.56,-.78 -.44,-.86 -.36,-.82C-.36,-.96 -.2,-1 -.14,-.92C-.08,-1.04 .08,-1.04 .14,-.92C.2,-1 .36,-.96 .36,-.82C.44,-.86 .56,-.78 .5,-.66C.6,-.64 .62,-.5 .5,-.46Q0,-.36 -.5,-.46Z'), lin(ctx, F, -0.6, 0, 0.6, 0, [[0, c(col, -0.1)], [0.35, c(col, 0.03)], [1, c(col, -0.12)]]), INK, g.lw);
  paint(ctx, P(F, 'M-.5,-.48Q0,-.38 .5,-.48L.5,-.58Q0,-.48 -.5,-.58Z'), c([0, 0, 0.12]), null);
}
function plumeHat(ctx, g, col, trim) {
  const F0 = g.HF;
  // chapeau légèrement incliné
  const k = -0.12, z = 1.18, O = F0.pt(0, -0.12), X = sub(F0.pt(Math.cos(k) * z, Math.sin(k) * z - 0.12), O), Y = sub(F0.pt(-Math.sin(k) * z, Math.cos(k) * z - 0.12), O);
  const F = frame(O, X, Y);
  const brim = P(F, ell(0, -0.56, 1.22, 0.27));
  paint(ctx, brim, lin(ctx, F, -1.2, -0.7, 1.2, -0.4, [[0, c(col, -0.12)], [0.35, c(col, 0.04)], [1, c(col, -0.16)]]), INK, g.lw);
  paint(ctx, P(F, ell(0, -0.52, 0.86, 0.15)), 'rgba(0,0,0,.1)', null);
  paint(ctx, P(F, 'M-.52,-.6C-.56,-.95 -.3,-1.08 0,-1.08C.3,-1.08 .56,-.95 .52,-.6Q0,-.48 -.52,-.6Z'), lin(ctx, F, -0.5, 0, 0.5, 0, [[0, c(col, -0.1)], [0.3, c(col, 0.05)], [1, c(col, -0.14)]]), INK, g.lw);
  paint(ctx, P(F, 'M-.52,-.6Q0,-.48 .52,-.6L.53,-.76Q0,-.64 -.53,-.76Z'), cloth(ctx, F, -0.5, 0.5, 0, trim), null);
  // plumes d'autruche
  const feather = (d, spine, fc) => {
    const p = P(F, d);
    paint(ctx, p, c(fc), 'rgba(90,70,60,.45)', g.lw * 0.6);
    ctx.save(); ctx.clip(p); ctx.setLineDash([g.h * 0.02, g.h * 0.02]);
    paint(ctx, P(F, spine), null, 'rgba(120,100,90,.5)', g.lw * 3.5); ctx.restore();
    paint(ctx, P(F, spine), null, 'rgba(110,90,80,.6)', g.lw * 0.7);
  };
  feather('M.3,-.78C.5,-1.3 1.0,-1.5 1.36,-1.2C1.5,-1.06 1.44,-.86 1.3,-.9C1.3,-1.06 1.0,-1.16 .74,-.9C.6,-.76 .44,-.68 .3,-.78Z', 'M.34,-.78C.6,-1.2 1.0,-1.3 1.36,-1.06', [40, 0.3, 0.96]);
  feather('M.2,-.84C.2,-1.4 .56,-1.74 1.0,-1.62C1.16,-1.56 1.16,-1.38 1.02,-1.38C.94,-1.5 .66,-1.44 .52,-1.1C.44,-.9 .34,-.78 .2,-.84Z', 'M.24,-.84C.3,-1.3 .6,-1.56 1.04,-1.5', trim.slice(0, 2).concat(0.82));
  feather('M.1,-.86C-.1,-1.3 -.5,-1.52 -.86,-1.34C-.98,-1.26 -.94,-1.1 -.82,-1.14C-.74,-1.26 -.5,-1.2 -.3,-.96C-.2,-.84 -.02,-.76 .1,-.86Z', 'M.06,-.86C-.2,-1.2 -.5,-1.36 -.86,-1.24', [40, 0.25, 0.93]);
  // roses
  for (const [x, y, r] of [[0.08, -0.8, 0.12], [-0.14, -0.74, 0.1], [0.28, -0.74, 0.09]]) {
    disc(ctx, F.pt(x, y), g.h * r, c(trim, 0.08), INK, g.lw * 0.4);
    disc(ctx, F.pt(x, y), g.h * r * 0.55, null, c(trim, -0.12), g.lw * 0.6);
  }
}
function moustache(ctx, g, col = [25, 0.4, 0.14]) {
  const F = g.MF;
  paint(ctx, P(F, 'M0,-.01C-.07,-.07 -.17,-.07 -.24,-.01C-.28,.03 -.31,.0 -.33,-.06C-.34,.05 -.27,.1 -.18,.08C-.1,.07 -.04,.05 0,.03C.04,.05 .1,.07 .18,.08C.27,.1 .34,.05 .33,-.06C.31,.0 .28,.03 .24,-.01C.17,-.07 .07,-.07 0,-.01Z'), c(col), 'rgba(0,0,0,.35)', g.lw * 0.4);
}

// ── accessoires tenus à la main ──
function handSide(g, o, want) { // côté tenant l'accessoire : +1 droite de l'image, −1 gauche
  if (o && (o.propSide === 1 || o.propSide === -1)) return o.propSide * (want || 1);
  const raised = g.L.w[1] - g.R.w[1]; // > 0 : la main droite de l'image est plus haute
  let s = 1;
  if (raised < -0.35 * g.T) s = -1;
  return s * (want || 1);
}
function parasol(ctx, g, col, trim, side) {
  const hand = side > 0 ? g.R.w : g.L.w, U = g.U;
  const up = mul(g.ey, -1);
  const rim = add(add(g.C, mul(up, 1.25 * g.h + 0.45 * U)), mul(g.ex, side * 0.82 * U));
  const d = norm(sub(rim, hand));
  const F = frame(rim, mul(perp(d), -U * side), mul(d, -U)); // y positif vers la main
  const apex = F.pt(0, -0.56);
  line(ctx, sub(hand, mul(d, 0.24 * U)), apex, U * 0.028, c([30, 0.5, 0.3]));
  line(ctx, sub(hand, mul(d, 0.24 * U)), sub(hand, mul(d, 0.1 * U)), U * 0.045, c([40, 0.5, 0.75]));
  const p = P(F, 'M-1,0C-.94,-.42 -.42,-.56 0,-.56C.42,-.56 .94,-.42 1,0Q.75,-.1 .5,0Q.25,-.1 0,0Q-.25,-.1 -.5,0Q-.75,-.1 -1,0Z');
  ctx.save(); ctx.globalAlpha *= 0.93;
  paint(ctx, p, lin(ctx, F, -1, 0, 1, 0, [[0, c(col, -0.12)], [0.3, c(col, 0.06)], [0.6, c(col, -0.02)], [1, c(col, -0.14)]]), null);
  ctx.restore();
  ctx.save(); ctx.clip(p);
  for (const x of [-0.5, 0, 0.5]) paint(ctx, B(F).M(0, -0.56).Q(x * 0.8, -0.45, x, 0).p, null, 'rgba(0,0,0,.2)', g.lw);
  ctx.setLineDash([U * 0.03, U * 0.025]);
  paint(ctx, P(F, 'M-1,0Q-.75,-.1 -.5,0Q-.25,-.1 0,0Q.25,-.1 .5,0Q.75,-.1 1,0'), null, c(trim, 0, 0.95), g.lw * 4.5);
  ctx.restore();
  paint(ctx, p, null, INK, g.lw);
  line(ctx, apex, F.pt(0, -0.66), U * 0.022, c([40, 0.5, 0.7]));
  disc(ctx, F.pt(0, -0.67), U * 0.022, c([40, 0.6, 0.75]));
}
function cane(ctx, g, side) {
  const s = side > 0 ? g.R : g.L, U = g.U;
  const ground = add(s.w, mul(g.legAxis, Math.max(0.2 * U, (g.A[1] - s.w[1]) / Math.max(0.3, g.legAxis[1]) + 0.05 * U)));
  const top = sub(s.w, mul(g.legAxis, 0.12 * U));
  line(ctx, top, ground, U * 0.035, c([20, 0.5, 0.18]));
  line(ctx, ground, sub(ground, mul(g.legAxis, 0.06 * U)), U * 0.037, c([45, 0.5, 0.6]));
  disc(ctx, top, U * 0.045, c([45, 0.75, 0.62]), INK, g.lw * 0.5);
}
function staff(ctx, g, side, o = {}) { // long bâton : échassier, épuisette
  const s = side > 0 ? g.R : g.L, U = g.U, up = mul(g.legAxis, -1);
  const lean = add(up, mul(g.ex, side * (o.lean === undefined ? 0.12 : o.lean)));
  const d = norm(lean);
  const top = add(s.w, mul(d, o.up * U)), bottom = sub(s.w, mul(d, o.down * U));
  line(ctx, bottom, top, U * (o.w || 0.04), c(o.col || [30, 0.45, 0.4]));
  line(ctx, bottom, top, U * (o.w || 0.04) * 0.3, 'rgba(255,255,255,.15)');
  return { top, bottom, d };
}
function shrimpNet(ctx, g, side) {
  const { top, d } = staff(ctx, g, side, { up: 1.5, down: 0.5, w: 0.03, lean: 0.3 });
  const U = g.U, F = frame(top, mul(perp(d), U), mul(d, -U));
  const hoopPath = P(F, ell(0, -0.2, 0.3, 0.2));
  const net = P(F, 'M-.3,-.2C-.26,.25 -.1,.45 0,.48C.1,.45 .26,.25 .3,-.2C.2,-.02 -.2,-.02 -.3,-.2Z');
  paint(ctx, net, 'rgba(235,230,210,.35)', null);
  ctx.save(); ctx.clip(net); ctx.strokeStyle = 'rgba(90,80,60,.6)'; ctx.lineWidth = g.lw * 0.6; ctx.beginPath();
  for (let i = -6; i <= 6; i++) { const a = F.pt(i * 0.1 - 0.4, -0.3), b = F.pt(i * 0.1 + 0.4, 0.5), c2 = F.pt(i * 0.1 + 0.4, -0.3), e = F.pt(i * 0.1 - 0.4, 0.5); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(c2[0], c2[1]); ctx.lineTo(e[0], e[1]); }
  ctx.stroke(); ctx.restore();
  paint(ctx, hoopPath, null, c([30, 0.45, 0.35]), U * 0.03);
}
function hoop(ctx, g, side) { // cerceau et baguette
  const s = side > 0 ? g.R : g.L, U = g.U, r = 0.5 * g.legLen;
  const foot = add(side > 0 ? g.R.a : g.L.a, mul(g.ex, side * (0.55 * U + r * 0.8)));
  const ctr = sub(add(foot, mul(g.legAxis, 0.08 * U)), mul(g.legAxis, r));
  ctx.save(); ctx.translate(ctr[0], ctr[1]); ctx.rotate(Math.atan2(g.legAxis[0], g.legAxis[1]) * -1); ctx.scale(0.8, 1);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.restore();
  ctx.strokeStyle = c([32, 0.55, 0.42]); ctx.lineWidth = U * 0.06; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,.35)'; ctx.lineWidth = U * 0.018; ctx.stroke();
  const tip = add(ctr, add(mul(g.legAxis, -r * 0.55), mul(g.ex, -side * r * 0.62)));
  const d = norm(sub(tip, s.w));
  line(ctx, sub(s.w, mul(d, 0.1 * U)), tip, U * 0.03, c([30, 0.5, 0.3]));
}
function basket(ctx, g, side) { // panier d'huîtres
  const s = side > 0 ? g.R : g.L, U = g.U;
  const F = frame(add(s.w, mul(g.ey, 0.1 * U)), mul(g.ex, U), mul(perp(g.ex)[1] > 0 ? perp(g.ex) : mul(perp(g.ex), -1), U));
  paint(ctx, P(F, 'M-.26,.22C-.26,-.1 .26,-.1 .26,.22'), null, c([30, 0.45, 0.32]), U * 0.03);
  const p = P(F, 'M-.32,.2L.32,.2L.25,.58Q0,.64 -.25,.58Z');
  paint(ctx, p, lin(ctx, F, -0.32, 0, 0.32, 0, [[0, c([32, 0.45, 0.4])], [0.35, c([36, 0.5, 0.58])], [1, c([30, 0.45, 0.36])]]), null);
  ctx.save(); ctx.clip(p);
  for (const y of [0.28, 0.36, 0.44, 0.52]) paint(ctx, B(F).M(-0.35, y).L(0.35, y).p, null, 'rgba(70,40,10,.4)', g.lw * 0.8);
  for (let x = -0.3; x <= 0.31; x += 0.075) paint(ctx, B(F).M(x, 0.2).L(x * 0.8, 0.62).p, null, 'rgba(70,40,10,.3)', g.lw * 0.6);
  ctx.restore();
  paint(ctx, p, null, INK, g.lw);
  for (const [x, y] of [[-0.18, 0.18], [0, 0.15], [0.17, 0.18], [-0.08, 0.2], [0.09, 0.2]]) paint(ctx, P(F, ell(x, y, 0.085, 0.045)), c([60, 0.08, 0.6]), 'rgba(40,40,30,.6)', g.lw * 0.5); // huîtres
}
function hapchot(ctx, g, side) { // hachette du résinier
  const { top, d } = staff(ctx, g, side, { up: 0.5, down: 0.75, w: 0.04, lean: 0.25, col: [30, 0.45, 0.45] });
  const U = g.U, F = frame(top, mul(perp(d), U * side), mul(d, -U));
  paint(ctx, P(F, 'M-.03,.02L.06,-.06C.2,-.1 .3,-.02 .32,.1C.22,.08 .12,.1 .04,.16L-.03,.12Z'), lin(ctx, F, 0, -0.1, 0.3, 0.15, [[0, 'hsl(210,8%,45%)'], [0.6, 'hsl(210,10%,75%)'], [1, 'hsl(210,8%,55%)']]), INK, g.lw * 0.7);
}
function stilts(ctx, g) {
  const U = g.U, wood = [30, 0.5, 0.36], ext = 0.72 * g.legLen;
  for (const [s, sgn] of [[g.L, -1], [g.R, 1]]) {
    const off = mul(g.ex, sgn * 0.17 * U);
    const top = add(mix(s.k, s.a, -0.08), off), bot = add(add(s.a, mul(g.legAxis, ext)), mul(off, 1.15));
    limb(ctx, [top, bot], [0.05 * U, 0.04 * U], wood);
    const rest = add(s.a, mul(g.legAxis, 0.1 * U)); // repose-pied
    limb(ctx, [add(rest, mul(g.ex, -sgn * 0.14 * U)), add(rest, off)], [0.04 * U, 0.045 * U], wood);
    for (const t of [0.25, 0.6]) { // lanières de cuir
      const m = mix(s.k, s.a, t);
      line(ctx, add(m, mul(g.ex, -sgn * 0.13 * U)), add(add(m, off), mul(g.ex, sgn * 0.05 * U)), U * 0.04, c([20, 0.5, 0.22]));
    }
    disc(ctx, bot, 0.045 * U, c(wood, -0.1));
  }
}

// ───────────────────────────── les tenues ─────────────────────────────
const DRAW = {
  'monsieur-1865'(ctx, g, o) {
    const co = tinted([225, 0.1, 0.11], o.tint && o.tint.torso, 0.3, 0.14);
    const tr = tinted([35, 0.06, 0.4], o.tint && o.tint.legs, 0.2, 0.36);
    trousers(ctx, g, tr); shoes(ctx, g, [0, 0, 0.08]);
    cane(ctx, g, handSide(g, o, -1));
    coat(ctx, g, co, { len: 'long', vest: [38, 0.4, 0.72], chain: true, db: true, pocket: true, lapel: 0.1 });
    necktie(ctx, g, 'lavalliere', [0, 0, 0.07]);
    sleeves(ctx, g, co, { cuff: WHITE });
    topHat(ctx, g);
    if (o.moustache !== false) moustache(ctx, g);
  },
  'canotier-1900'(ctx, g, o) {
    const co = tinted([42, 0.4, 0.86], o.tint && o.tint.torso, 0.35, 0.84);
    trousers(ctx, g, [45, 0.22, 0.9]); shoes(ctx, g, [30, 0.3, 0.55]);
    coat(ctx, g, co, { len: 'short', stripes: [215, 0.4, 0.5], pocket: false, buttons: c([30, 0.3, 0.55]), lapel: 0.05 });
    necktie(ctx, g, 'papillon', [355, 0.65, 0.4]);
    sleeves(ctx, g, co, { cuff: WHITE });
    boater(ctx, g, { stripe: [355, 0.7, 0.45] });
    if (o.moustache) moustache(ctx, g);
  },
  'marin-pecheur'(ctx, g, o) {
    const va = tinted([14, 0.5, 0.42], o.tint && o.tint.torso, 0.5, 0.4);
    trousers(ctx, g, tinted([216, 0.3, 0.26], o.tint && o.tint.legs, 0.35, 0.26), { w: [0.24, 0.2, 0.17] });
    shoes(ctx, g, [32, 0.5, 0.52]); // sabots
    smock(ctx, g, va, { slit: [45, 0.2, 0.9], pocket: true, stitch: true });
    necktie(ctx, g, 'foulard', [222, 0.45, 0.28]);
    sleeves(ctx, g, va, { w: [0.16, 0.14, 0.12] });
    beret(ctx, g, [222, 0.35, 0.16]);
    if (o.moustache) moustache(ctx, g);
  },
  resinier(ctx, g, o) {
    const gi = tinted([25, 0.25, 0.24], o.tint && o.tint.torso, 0.35, 0.26), F = g.TF;
    trousers(ctx, g, tinted([32, 0.25, 0.34], o.tint && o.tint.legs, 0.3, 0.34), { w: [0.24, 0.19, 0.15] });
    shoes(ctx, g, [32, 0.5, 0.52]);
    hapchot(ctx, g, handSide(g, o, 1));
    smock(ctx, g, [44, 0.3, 0.88], {}); // chemise écrue
    shirtFront(ctx, g, {});
    paint(ctx, P(F, 'M-.18,-.12L-.6,.03C-.6,.4 -.52,.8 -.5,1.12L-.2,1.2L-.07,.5ZM.18,-.12L.6,.03C.6,.4 .52,.8 .5,1.12L.2,1.2L.07,.5Z'), cloth(ctx, F, -0.6, 0.6, 0.5, gi), INK, g.lw); // gilet ouvert
    paint(ctx, P(F, 'M-.5,.8Q0,.9 .5,.8L.52,1.04Q0,1.14 -.52,1.04Z'), cloth(ctx, F, -0.5, 0.5, 0.9, [357, 0.68, 0.42]), INK, g.lw * 0.7); // ceinture de flanelle rouge
    for (const y of [0.88, 0.96, 1.03]) paint(ctx, B(F).M(-0.5, y - 0.06).Q(0, y + 0.04, 0.5, y - 0.06).p, null, 'rgba(60,0,0,.25)', g.lw * 0.7);
    necktie(ctx, g, 'foulard', [357, 0.6, 0.4]);
    sleeves(ctx, g, [44, 0.3, 0.88], { w: [0.15, 0.14, 0.115], to: 1.75, cuff: [44, 0.3, 0.8] }); // manches retroussées
    beret(ctx, g, [0, 0, 0.1]);
    if (o.moustache) moustache(ctx, g);
  },
  echassier(ctx, g, o) {
    stilts(ctx, g);
    trousers(ctx, g, tinted([28, 0.22, 0.28], o.tint && o.tint.legs, 0.3, 0.28));
    lowerLegs(ctx, g, [40, 0.28, 0.8], 0.05, 0.13); // guêtres de peau (« camanos »)
    shoes(ctx, g, [28, 0.35, 0.3]);
    staff(ctx, g, handSide(g, o, 1), { up: 1.1, down: g.legLen / g.U * 1.5 + 0.3, w: 0.045, lean: 0.08 });
    sleeves(ctx, g, tinted([25, 0.22, 0.3], o.tint && o.tint.torso, 0.35, 0.3), { cuff: [25, 0.2, 0.2] });
    sheepskin(ctx, g);
    beret(ctx, g, [220, 0.15, 0.12]);
    if (o.moustache) moustache(ctx, g);
  },
  'madame-1865'(ctx, g, o) {
    const dr = tinted([282, 0.3, 0.44], o.tint && o.tint.torso, 0.42, 0.42);
    parasol(ctx, g, [dr[0], dr[1] * 0.7, 0.8], WHITE, handSide(g, o, 1));
    groundShadow(ctx, g, 0.8);
    skirt(ctx, g, dr, { shape: 'dome', hw: 0.7, tiers: 3, folds: 11, band: [dr[0], 0.3, 0.2] });
    bodice(ctx, g, dr, { buttons: true });
    sleeves(ctx, g, dr, { w: [0.14, 0.15, 0.17], to: 1.8, cuff: WHITE, flare: 0.8 }); // manches pagode, engageantes blanches
    shawl(ctx, g, [38, 0.5, 0.82], [355, 0.6, 0.42]);
    capote(ctx, g, [dr[0], dr[1], 0.55], [dr[0], 0.35, 0.72]);
  },
  'elegante-1900'(ctx, g, o) {
    const dr = tinted([42, 0.3, 0.93], o.tint && o.tint.torso, 0.3, 0.88);
    const trim = o.tint && o.tint.torso && o.tint.torso.s > 0.14 ? [o.tint.torso.h, 0.4, 0.6] : [345, 0.45, 0.66];
    parasol(ctx, g, [42, 0.3, 0.95], trim, handSide(g, o, 1));
    groundShadow(ctx, g, 0.46);
    skirt(ctx, g, dr, { shape: 'cloche', hw: 0.43, folds: 7, tiers: 1, lace: true, trim: WHITE });
    bodice(ctx, g, dr, { highCollar: true, belt: trim });
    sleeves(ctx, g, dr, { w: [0.15, 0.125, 0.1], puff: 0.2, cuff: WHITE });
    plumeHat(ctx, g, [42, 0.35, 0.9], trim);
  },
  parqueuse(ctx, g, o) {
    const ca = tinted([215, 0.25, 0.32], o.tint && o.tint.torso, 0.4, 0.34);
    lowerLegs(ctx, g, [0, 0, 0.14], 0.6, 0.095); // bas noirs
    shoes(ctx, g, [0, 0, 0.12], { patin: true });
    trousers(ctx, g, [2, 0.66, 0.42], { w: [0.26, 0.22, 0.2], to: 0.72 }); // culotte de flanelle rouge
    basket(ctx, g, handSide(g, o, 1));
    smock(ctx, g, ca, { belt: [0, 0, 0.15] });
    bodice(ctx, g, ca, { buttons: true, collar: true });
    sleeves(ctx, g, ca, { w: [0.15, 0.13, 0.11], to: 1.7, cuff: [215, 0.2, 0.22] });
    benaize(ctx, g);
  },
  domestique(ctx, g, o) {
    const dr = tinted([230, 0.08, 0.14], o.tint && o.tint.torso, 0.25, 0.17);
    groundShadow(ctx, g, 0.36);
    skirt(ctx, g, dr, { shape: 'droite', hw: 0.33, folds: 6 });
    bodice(ctx, g, dr, { collar: true });
    sleeves(ctx, g, dr, { cuff: WHITE });
    apron(ctx, g, { bib: true, hw: 0.22 });
    maidCap(ctx, g);
  },
  'robe-noeud'(ctx, g, o) {
    const dr = tinted([345, 0.5, 0.82], o.tint && o.tint.torso, 0.5, 0.8), sash = [dr[0], 0.55, 0.5], F = g.TF;
    hoop(ctx, g, handSide(g, o, 1));
    lowerLegs(ctx, g, [40, 0.1, 0.94], -0.3, 0.085); // bas blancs
    shoes(ctx, g, [0, 0, 0.1]);
    skirt(ctx, g, dr, { shape: 'dome', hw: 0.44, hem: 0.6, folds: 8, lace: true, tiers: 1, trim: WHITE });
    bodice(ctx, g, dr, {});
    paint(ctx, P(F, 'M-.17,-.13L-.48,-.02C-.4,.2 -.2,.3 0,.32C.2,.3 .4,.2 .48,-.02L.17,-.13Q0,0 -.17,-.13Z'), c(WHITE), INK, g.lw * 0.6); // empiècement
    ctx.save(); ctx.setLineDash([g.U * 0.025, g.U * 0.025]);
    paint(ctx, P(F, 'M-.44,.0C-.36,.17 -.18,.25 0,.27C.18,.25 .36,.17 .44,.0'), null, 'rgba(150,130,120,.6)', g.lw); ctx.restore();
    sleeves(ctx, g, dr, { w: [0.17, 0.16], to: 0.75, puff: 0.2, cuff: WHITE }); // manches ballon
    paint(ctx, P(F, 'M-.38,.72Q0,.88 .38,.72L.37,.88Q0,1.04 -.37,.88Z'), cloth(ctx, F, -0.4, 0.4, 0.8, sash), INK, g.lw * 0.6);
    // grand nœud à la taille
    paint(ctx, P(F, 'M-.2,.86L-.36,1.5L-.24,1.44L-.16,1.54L-.12,.88ZM-.14,.88L.02,1.42L-.06,1.4L-.08,1.5L-.22,.9Z'), c(sash, -0.04), INK, g.lw * 0.6);
    paint(ctx, P(F, 'M-.18,.84C-.3,.6 -.56,.62 -.54,.84C-.52,1.06 -.3,1.0 -.18,.86C-.06,1.0 .16,1.06 .18,.84C.2,.62 -.06,.6 -.18,.84Z'), cloth(ctx, F, -0.55, 0.2, 0.8, sash), INK, g.lw * 0.6);
    disc(ctx, F.pt(-0.18, 0.85), g.U * 0.045, c(sash, -0.08), INK, g.lw * 0.5);
    boater(ctx, g, { dome: true, brim: 0.98, ribbon: sash, tails: true, straw: [44, 0.55, 0.78] });
  },
  'petit-marin'(ctx, g, o) {
    const navy = tinted([222, 0.5, 0.22], o.tint && o.tint.torso, 0.5, 0.24), F = g.TF, wh = [210, 0.12, 0.95];
    lowerLegs(ctx, g, wh, 0.25, 0.085); // chaussettes
    shoes(ctx, g, [0, 0, 0.1]);
    trousers(ctx, g, navy, { w: [0.24, 0.2, 0.19], to: 0.06 }); // culotte courte
    smock(ctx, g, wh, { band: navy });
    // plastron rayé et grand col marin
    const dick = P(F, 'M-.17,-.14L0,.34L.17,-.14Q0,-.03 -.17,-.14Z');
    paint(ctx, dick, c(wh), null);
    ctx.save(); ctx.clip(dick); for (const y of [-0.04, 0.04, 0.12, 0.2]) paint(ctx, B(F).M(-0.2, y).L(0.2, y).p, null, c(navy, 0.1), g.lw * 1.3); ctx.restore();
    const col = P(F, 'M-.17,-.14L-.6,.0L-.57,.22L-.3,.24L0,.56L.3,.24L.57,.22L.6,.0L.17,-.14L0,.34Z');
    paint(ctx, col, cloth(ctx, F, -0.6, 0.6, 0.2, navy), INK, g.lw * 0.8);
    paint(ctx, P(F, 'M-.2,-.08L-.54,.03L-.52,.17L-.28,.19L0,.48L.28,.19L.52,.17L.54,.03L.2,-.08'), null, c(wh, 0, 0.9), g.lw * 1.1);
    paint(ctx, P(F, 'M0,.52L-.1,.86L-.01,.8L.06,.9L.05,.52Z'), c([357, 0.7, 0.45]), INK, g.lw * 0.5); // cravate rouge
    disc(ctx, F.pt(0, 0.53), g.U * 0.04, c([357, 0.7, 0.4]), INK, g.lw * 0.5);
    sleeves(ctx, g, wh, { w: [0.15, 0.13, 0.11], cuff: navy });
    bachi(ctx, g, navy);
  },
  'gamin-port'(ctx, g, o) {
    const bl = tinted([212, 0.22, 0.42], o.tint && o.tint.torso, 0.4, 0.42);
    shoes(ctx, g, [32, 0.5, 0.55]); // sabots
    trousers(ctx, g, tinted([30, 0.18, 0.3], o.tint && o.tint.legs, 0.3, 0.3), { w: [0.24, 0.19, 0.17], to: 0.45 });
    shrimpNet(ctx, g, handSide(g, o, 1));
    smock(ctx, g, bl, { yoke: true, belt: [25, 0.4, 0.22] });
    necktie(ctx, g, 'foulard', [357, 0.65, 0.45]);
    sleeves(ctx, g, bl, { w: [0.155, 0.135, 0.12], to: 1.8, cuff: bl });
    beret(ctx, g, [220, 0.25, 0.15]);
  },
};

/**
 * Dessine une tenue sur un squelette. Fonction pure (aucun état, aucune caméra).
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} outfitId  identifiant de OUTFITS
 * @param {Array<{x:number,y:number,visibility?:number}>} landmarks 33 repères MediaPipe en pixels du canvas
 * @param {{tint?:{torso?:{h,s,l},legs?:{h,s,l}}, moustache?:boolean, propSide?:1|-1, alpha?:number}} [opts]
 * @returns {boolean} true si la tenue a été dessinée
 */
export function drawOutfit(ctx, outfitId, landmarks, opts = {}) {
  const fn = DRAW[outfitId];
  if (!fn || !landmarks) return false;
  const g = geometry(landmarks);
  if (!g || g.U < 6) return false;
  ctx.save();
  ctx.globalAlpha *= opts.alpha === undefined ? 0.97 : opts.alpha;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.setLineDash([]);
  try { fn(ctx, g, opts); } finally { ctx.restore(); }
  return true;
}

/**
 * Parure d'animal de compagnie à partir d'une simple boîte englobante (approximatif).
 * kind : 'dog' | 'cat' | 'horse' ; box : {x, y, w, h} en pixels ; opts.headSide : −1 tête à gauche, +1 à droite, 0 de face.
 */
export function drawAnimal(ctx, kind, box, opts = {}) {
  const { x, y, w, h } = box, s = Math.min(w, h), lw = Math.max(1, s * 0.012);
  const frontal = opts.headSide === 0 || (opts.headSide === undefined && h > 1.15 * w);
  const hs = opts.headSide || -1;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (kind === 'horse') {
    // collier d'attelage à pompons, en travers de l'encolure
    const cx = frontal ? x + w * 0.5 : x + w * (hs < 0 ? 0.3 : 0.7), top = [cx - hs * w * 0.05, y + h * 0.2], bot = [cx + hs * w * 0.04, y + h * 0.62];
    const ctl = [cx - hs * w * 0.1, y + h * 0.45];
    ctx.strokeStyle = 'hsl(25,45%,22%)'; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.quadraticCurveTo(ctl[0], ctl[1], bot[0], bot[1]); ctx.stroke();
    ctx.strokeStyle = 'hsl(45,70%,55%)'; ctx.lineWidth = s * 0.012; ctx.stroke();
    const hues = [357, 45, 215];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, a = mix(mix(top, ctl, t), mix(ctl, bot, t), t), r = s * 0.035;
      const rg = ctx.createRadialGradient(a[0] - r * 0.3, a[1] - r * 0.3, r * 0.1, a[0], a[1], r);
      rg.addColorStop(0, `hsl(${hues[i % 3]},80%,65%)`); rg.addColorStop(1, `hsl(${hues[i % 3]},70%,38%)`);
      disc(ctx, a, r, rg, INK, lw * 0.6);
    }
    const fh = frontal ? [x + w * 0.5, y + h * 0.1] : [x + w * (hs < 0 ? 0.1 : 0.9), y + h * 0.12]; // pompon de frontal
    disc(ctx, fh, s * 0.04, 'hsl(357,75%,48%)', INK, lw * 0.6); disc(ctx, add(fh, [0, s * 0.06]), s * 0.028, 'hsl(45,80%,58%)', INK, lw * 0.6);
  } else {
    const k = kind === 'cat' ? 0.85 : 1;
    const cpt = frontal ? [x + w * 0.5, y + h * 0.44] : [x + w * (hs < 0 ? 0.27 : 0.73), y + h * 0.46];
    const half = (frontal ? w * 0.2 : s * 0.17) * k, tilt = frontal ? 0 : hs * 0.5;
    ctx.translate(cpt[0], cpt[1]); ctx.rotate(tilt);
    const rib = kind === 'cat' ? [200, 0.55, 0.5] : [357, 0.7, 0.45];
    ctx.strokeStyle = c(rib, -0.1); ctx.lineWidth = half * 0.36; ctx.beginPath(); ctx.moveTo(-half, -half * 0.25); ctx.quadraticCurveTo(0, half * 0.35, half, -half * 0.25); ctx.stroke();
    ctx.strokeStyle = c(rib, 0.1); ctx.lineWidth = half * 0.2; ctx.stroke();
    // nœud
    ctx.fillStyle = c(rib); ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.7;
    const bx = half * 0.62, by = -half * 0.02, r = half * 0.3;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - r, by - r * 0.8); ctx.lineTo(bx - r, by + r * 0.8); ctx.closePath(); ctx.moveTo(bx, by); ctx.lineTo(bx + r, by - r * 0.8); ctx.lineTo(bx + r, by + r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
    disc(ctx, [bx, by], r * 0.3, c(rib, -0.1), INK, lw * 0.5);
    // grelot
    const gy = half * 0.42, gr = half * 0.24;
    const rg = ctx.createRadialGradient(-gr * 0.35, gy - gr * 0.35, gr * 0.1, 0, gy, gr);
    rg.addColorStop(0, 'hsl(48,95%,80%)'); rg.addColorStop(0.6, 'hsl(44,85%,55%)'); rg.addColorStop(1, 'hsl(38,80%,35%)');
    disc(ctx, [0, gy], gr, rg, INK, lw * 0.7);
    ctx.strokeStyle = 'rgba(70,40,0,.8)'; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(-gr * 0.55, gy + gr * 0.15); ctx.lineTo(gr * 0.55, gy + gr * 0.15); ctx.stroke();
    disc(ctx, [0, gy + gr * 0.5], gr * 0.12, 'rgba(70,40,0,.8)');
  }
  ctx.restore();
}

// ───────────────────────────── analyse : âge, couleurs ─────────────────────────────
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d > 1e-4) {
    s = d / (1 - Math.abs(2 * l - 1) + 1e-6);
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: clamp(s, 0, 1), l };
}
/** Classe sociale suggérée par les vêtements portés (heuristique sur teinte / luminosité). */
export function classFromClothes(torso, legs) {
  if (!torso) return 'villegiature';
  const lt = torso.l, st = torso.s, ll = legs ? legs.l : lt;
  if (st > 0.5 && lt > 0.25 && lt < 0.72) return 'populaire'; // couleurs vives : sport, travail
  if (lt < 0.3 && ll < 0.42) return 'bourgeoisie'; // sombre et habillé
  if (lt > 0.6) return 'villegiature'; // clair, décontracté
  return 'populaire';
}
// mesures d'une personne en coordonnées vidéo normalisées (corrigées du rapport largeur/hauteur)
function bodyMeasures(n, aspect) {
  const P2 = (i) => [n[i].x * aspect, n[i].y];
  const v = (i) => n[i].v > 0.45;
  const sw = len(sub(P2(11), P2(12)));
  const ankles = v(27) && v(28);
  const height = ankles ? len(sub(mix(P2(27), P2(28), 0.5), P2(0))) : 0;
  const ear = v(7) && v(8) ? len(sub(P2(7), P2(8))) : 0;
  const eye = len(sub(P2(2), P2(5)));
  const head = Math.max(ear, eye * 2.1);
  return { sw, height, head, size: height || sw * 4.2, footY: ankles ? (n[27].y + n[28].y) / 2 : null };
}

// ───────────────────────────── le costumier (caméra + MediaPipe) ─────────────────────────────
const FR = {
  noVideo: 'Élément <video> ou <canvas> manquant.',
  noCanvas: 'Le navigateur ne permet pas de dessiner sur le canvas (contexte 2D indisponible).',
  lib: 'Impossible de charger la bibliothèque MediaPipe (connexion ou CDN bloqué).',
  model: (u, why) => `Modèle de détection introuvable (${u})${why ? ' : ' + why : ''}. Placez le fichier pose_landmarker_lite.task dans le dossier models/.`,
  init: 'Impossible de démarrer la détection de pose (fichier modèle invalide, ou WebGL / WebAssembly indisponible sur cet appareil).',
};

/**
 * Crée le costumier. Ne lève jamais d'exception : en cas d'échec, renvoie { ready:false, error }.
 * Options : video, canvas, modelUrl, wasmUrl, maxPeople=4, mirror=false,
 *           fit='cover'|'contain', libUrl, animals=false, animalModelUrl, delegate='GPU', onFrame(info).
 */
export async function createCostumer({
  video, canvas, modelUrl = DEFAULT_MODEL, wasmUrl = DEFAULT_WASM, maxPeople = 4, mirror = false,
  fit = 'cover', libUrl, animals = false, animalModelUrl = DEFAULT_ANIMAL_MODEL, delegate = 'GPU', onFrame = null,
} = {}) {
  const noop = () => {};
  const failed = (error) => ({ ready: false, error, start: noop, stop: noop, setOutfit: noop, setFamily: noop, setMirror: noop, cycleOutfitAt: () => null, people: () => [], fps: 0 });
  if (!video || !canvas) return failed(FR.noVideo);
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return failed(FR.noCanvas);

  let vision, lib, landmarker = null, detector = null, usedDelegate = delegate, animalError = null;
  try {
    lib = await import(/* @vite-ignore */ libUrl || wasmUrl.replace(/\/wasm\/?$/, '') + '/vision_bundle.mjs');
    vision = await lib.FilesetResolver.forVisionTasks(wasmUrl);
  } catch (e) { return failed(FR.lib); }
  const fetchModel = async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length < 100000) throw new Error('fichier trop petit, sans doute une page d\u2019erreur');
    return buf;
  };
  let modelBuf;
  try { modelBuf = await fetchModel(modelUrl); } catch (e) { return failed(FR.model(modelUrl, e && e.message)); }
  const tryDelegates = async (make) => {
    const order = usedDelegate === 'GPU' ? ['GPU', 'CPU'] : ['CPU'];
    let last;
    for (const d of order) { try { const r = await make(d); usedDelegate = d; return r; } catch (e) { last = e; } }
    throw last;
  };
  try {
    landmarker = await tryDelegates((d) => lib.PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetBuffer: modelBuf, delegate: d },
      runningMode: 'VIDEO', numPoses: clamp(maxPeople | 0, 1, 6),
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    }));
  } catch (e) { return failed(FR.init); }
  if (animals) { // détecteur d'animaux, facultatif : un échec ne bloque pas les costumes
    try {
      const buf = await fetchModel(animalModelUrl);
      detector = await lib.ObjectDetector.createFromOptions(vision, {
        baseOptions: { modelAssetBuffer: buf, delegate: usedDelegate }, runningMode: 'VIDEO',
        categoryAllowlist: ['dog', 'cat', 'horse'], scoreThreshold: 0.4, maxResults: 4,
      });
    } catch (e) { animalError = 'Détection des animaux indisponible (' + animalModelUrl + ').'; }
  }

  // ── état ──
  let running = false, raf = 0, vfc = 0, lastVideoTime = -1, lastTs = 0, frameNo = 0, nextId = 1;
  let forcedOutfit = 'auto', forcedFamily = 'auto', isMirror = !!mirror;
  let tracks = [], pets = [], fps = 0, lastT = 0, map = null;
  const sampler = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const sctx = sampler ? sampler.getContext('2d', { willReadFrequently: true }) : null;

  const computeMap = () => { // vidéo normalisée → pixels du canvas (object-fit cover / contain, miroir)
    const dpr = Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
    const cw = Math.max(1, Math.round(canvas.clientWidth * dpr)) || canvas.width, ch = Math.max(1, Math.round(canvas.clientHeight * dpr)) || canvas.height;
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
    const sc = fit === 'contain' ? Math.min(cw / vw, ch / vh) : Math.max(cw / vw, ch / vh);
    map = { cw, ch, vw, vh, sc, dx: (cw - vw * sc) / 2, dy: (ch - vh * sc) / 2, dpr };
  };
  const toPx = (nx, ny) => { const x = nx * map.vw * map.sc + map.dx; return [isMirror ? map.cw - x : x, ny * map.vh * map.sc + map.dy]; };

  const sampleColours = () => {
    if (!sctx) return;
    const sw = 96, sh = Math.max(8, Math.round(96 * map.vh / map.vw));
    if (sampler.width !== sw || sampler.height !== sh) { sampler.width = sw; sampler.height = sh; }
    let data;
    try { sctx.drawImage(video, 0, 0, sw, sh); data = sctx.getImageData(0, 0, sw, sh).data; } catch (e) { return; }
    const at = (p, acc) => {
      const x = Math.round(p[0] * (sw - 1)), y = Math.round(p[1] * (sh - 1));
      if (x < 0 || y < 0 || x >= sw || y >= sh) return;
      const i = (y * sw + x) * 4; acc[0] += data[i]; acc[1] += data[i + 1]; acc[2] += data[i + 2]; acc[3]++;
    };
    for (const t of tracks) {
      const n = t.n, q = (i) => [n[i].x, n[i].y], torso = [0, 0, 0, 0], legs = [0, 0, 0, 0];
      for (const u of [0.3, 0.5, 0.7]) for (const v of [0.2, 0.4, 0.6, 0.8]) at(mix(mix(q(11), q(12), u), mix(q(23), q(24), u), v), torso);
      for (const [a, b] of [[23, 25], [24, 26]]) if (n[a + 2].v > 0.4) for (const v of [0.3, 0.5, 0.7, 0.9]) at(mix(q(a), q(b), v), legs);
      const upd = (key, acc) => {
        if (acc[3] < 3) return;
        const rgb = [acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3]];
        t[key] = t[key] ? t[key].map((v, i) => v + (rgb[i] - v) * 0.3) : rgb;
      };
      upd('rgbTorso', torso); upd('rgbLegs', legs);
      if (!t.tintLocked) {
        t.tint = { torso: t.rgbTorso && rgbToHsl(...t.rgbTorso), legs: t.rgbLegs && rgbToHsl(...t.rgbLegs) };
        t.classe = classFromClothes(t.tint.torso, t.tint.legs);
      }
    }
  };

  const assessChildren = () => {
    const aspect = map.vw / map.vh;
    const ms = tracks.map((t) => bodyMeasures(t.n, aspect));
    const tallest = Math.max(0, ...ms.map((m) => m.size));
    tracks.forEach((t, i) => {
      const m = ms[i]; let vote = 0;
      if (m.height > 0 && m.head > 0) { const r = m.head / m.height; vote += r > 0.132 ? 1 : r < 0.118 ? -1 : 0; } // grosse tête relative = enfant
      if (tracks.length > 1 && tallest > 0) {
        const big = ms.find((o) => o.size === tallest);
        const sameGround = m.footY === null || big.footY === null || Math.abs(m.footY - big.footY) < 0.12 * tallest;
        if (sameGround && m.size < 0.72 * tallest) vote += 1.5; else if (m.size > 0.85 * tallest) vote -= 0.5;
      }
      t.childScore = clamp((t.childScore || 0) * 0.9 + vote * 0.1, -1, 1);
      const was = t.child;
      if (t.childScore > 0.35) t.child = true; else if (t.childScore < 0.1) t.child = false;
      if (was !== t.child && !t.manual) t.outfit = null; // changement de catégorie : nouvelle tenue
    });
  };

  const candidates = (t) => {
    if (forcedFamily !== 'auto') return OUTFITS.filter((o) => o.family === forcedFamily);
    return OUTFITS.filter((o) => (o.family === 'enfant') === !!t.child);
  };
  const assignOutfit = (t) => {
    if (forcedOutfit !== 'auto' && OUTFIT_BY_ID[forcedOutfit]) { t.outfit = forcedOutfit; return; }
    if (t.manual && t.outfit) return;
    if (t.outfit && t.age > 14) return; // tenue figée après quelques images
    let list = candidates(t);
    if (forcedFamily === 'auto' && !t.child) list = list.filter((o) => o.family === t.family);
    const used = new Set(tracks.filter((o) => o !== t && o.outfit).map((o) => o.outfit));
    const score = (o) => (o.classe === t.classe ? 0 : 2) + (used.has(o.id) ? 3 : 0) + (o.id === t.outfit ? -0.5 : 0);
    let best = null, bs = 1e9;
    for (const o of list) { const s = score(o); if (s < bs) { bs = s; best = o; } }
    if (best) t.outfit = best.id;
    if (t.age > 14) t.tintLocked = true;
  };

  const updateTracks = (poses, now) => {
    const dets = poses.map((lm) => ({ lm, c: [(lm[11].x + lm[12].x + lm[23].x + lm[24].x) / 4, (lm[11].y + lm[12].y + lm[23].y + lm[24].y) / 4], size: Math.hypot(lm[11].x - lm[12].x, lm[11].y - lm[12].y) + Math.hypot((lm[11].y + lm[12].y - lm[23].y - lm[24].y) / 2, 0) }));
    const pairs = [];
    tracks.forEach((t, ti) => dets.forEach((d, di) => { const dist = Math.hypot(t.c[0] - d.c[0], t.c[1] - d.c[1]); if (dist < Math.max(0.12, 0.9 * Math.max(d.size, t.size))) pairs.push([dist, ti, di]); }));
    pairs.sort((a, b) => a[0] - b[0]);
    const tUsed = new Set(), dUsed = new Set();
    for (const [, ti, di] of pairs) {
      if (tUsed.has(ti) || dUsed.has(di)) continue;
      tUsed.add(ti); dUsed.add(di);
      const t = tracks[ti], d = dets[di];
      for (let i = 0; i < 33; i++) { // lissage exponentiel adaptatif : ferme au repos, réactif en mouvement
        const a = t.n[i], b = d.lm[i], sp = Math.hypot(b.x - a.x, b.y - a.y) / (t.size || 0.1);
        const k = clamp(0.3 + sp * 4, 0.3, 0.9);
        a.x += (b.x - a.x) * k; a.y += (b.y - a.y) * k; a.v += ((b.visibility === undefined ? 1 : b.visibility) - a.v) * 0.4;
      }
      t.c = [t.c[0] + (d.c[0] - t.c[0]) * 0.6, t.c[1] + (d.c[1] - t.c[1]) * 0.6]; t.size += (d.size - t.size) * 0.3;
      t.seen = now; t.age++;
    }
    dets.forEach((d, di) => {
      if (dUsed.has(di) || tracks.length >= maxPeople + 2) return;
      const id = nextId++;
      tracks.push({ id, n: d.lm.map((p) => ({ x: p.x, y: p.y, v: p.visibility === undefined ? 1 : p.visibility })), c: d.c, size: d.size, seen: now, age: 0, outfit: null, manual: false, child: false, childScore: 0, family: id % 2 ? 'dame' : 'monsieur', classe: 'villegiature', tint: null, tintLocked: false });
    });
    tracks = tracks.filter((t) => now - t.seen < 700);
  };

  const render = (now) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pets) {
      if (now - p.seen > 500) continue;
      const a = toPx(p.box.x, p.box.y), b = toPx(p.box.x + p.box.w, p.box.y + p.box.h);
      drawAnimal(ctx, p.kind, { x: Math.min(a[0], b[0]), y: a[1], w: Math.abs(b[0] - a[0]), h: b[1] - a[1] }, { headSide: p.headSide ? (isMirror ? -p.headSide : p.headSide) : undefined });
    }
    const order = tracks.filter((t) => now - t.seen < 250 && t.outfit).sort((a, b) => a.size - b.size); // les plus proches par-dessus
    for (const t of order) {
      t.px = t.n.map((p) => { const q = toPx(p.x, p.y); return { x: q[0], y: q[1], visibility: p.v }; });
      drawOutfit(ctx, t.outfit, t.px, { tint: t.tint, alpha: Math.min(0.97, 0.25 + t.age * 0.12) });
    }
  };

  const step = () => {
    if (!running) return;
    schedule();
    if (video.readyState < 2 || !video.videoWidth || video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    const now = performance.now(), ts = Math.max(lastTs + 1, Math.round(now)); lastTs = ts;
    computeMap();
    let res = null;
    try { res = landmarker.detectForVideo(video, ts); } catch (e) { api.error = 'Erreur pendant la détection : ' + (e && e.message || e); }
    if (res && res.landmarks) updateTracks(res.landmarks.filter((lm) => lm && lm.length >= 29), now);
    if (detector && frameNo % 4 === 0) { // animaux : une image sur quatre
      try {
        const r = detector.detectForVideo(video, ts);
        for (const d of r.detections || []) {
          const bb = d.boundingBox, kind = d.categories && d.categories[0] && d.categories[0].categoryName;
          if (!bb || !kind) continue;
          const box = { x: bb.originX / map.vw, y: bb.originY / map.vh, w: bb.width / map.vw, h: bb.height / map.vh }, cx = box.x + box.w / 2;
          let p = pets.find((q) => q.kind === kind && Math.abs(q.cx - cx) < Math.max(q.box.w, box.w) * 0.6);
          if (!p) { p = { kind, box, cx, headSide: 0 }; pets.push(p); } else {
            const dx = cx - p.cx; if (Math.abs(dx) > box.w * 0.04) p.headSide = dx < 0 ? -1 : 1; // un animal avance tête la première
            for (const k of ['x', 'y', 'w', 'h']) p.box[k] += (box[k] - p.box[k]) * 0.5; p.cx = cx;
          }
          p.seen = now;
        }
        pets = pets.filter((p) => now - p.seen < 1500);
      } catch (e) { /* détection d'animaux ignorée pour cette image */ }
    }
    if (frameNo % 3 === 0) assessChildren();
    if (frameNo % 6 === 0) sampleColours();
    for (const t of tracks) assignOutfit(t);
    render(now);
    frameNo++;
    if (lastT) fps = fps ? fps * 0.9 + (1000 / Math.max(1, now - lastT)) * 0.1 : 1000 / Math.max(1, now - lastT);
    lastT = now; api.fps = Math.round(fps);
    if (onFrame) { try { onFrame({ fps: api.fps, people: api.people(), delegate: usedDelegate }); } catch (e) { /* rappel de l'intégrateur */ } }
  };
  const schedule = () => {
    if (video.requestVideoFrameCallback) vfc = video.requestVideoFrameCallback(step); else raf = requestAnimationFrame(step);
  };

  const api = {
    ready: true, error: animalError, fps: 0, delegate: usedDelegate, animals: !!detector,
    start() { if (running) return; running = true; lastVideoTime = -1; schedule(); },
    stop() {
      running = false;
      if (vfc && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(vfc);
      if (raf) cancelAnimationFrame(raf);
      tracks = []; pets = []; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    /** Force une tenue pour tout le monde (identifiant de OUTFITS) ou 'auto'. */
    setOutfit(id) { forcedOutfit = id && OUTFIT_BY_ID[id] ? id : 'auto'; for (const t of tracks) { t.manual = false; if (forcedOutfit === 'auto') { t.outfit = null; t.age = Math.min(t.age, 10); t.tintLocked = false; } } },
    /** Force la famille de tenues : 'dame' | 'monsieur' | 'enfant' | 'auto'. */
    setFamily(f) { forcedFamily = ['dame', 'monsieur', 'enfant'].includes(f) ? f : 'auto'; for (const t of tracks) { t.manual = false; t.outfit = null; t.age = Math.min(t.age, 10); } },
    setMirror(m) { isMirror = !!m; },
    /** Toucher : (x, y) en pixels CSS relatifs au canvas. Fait défiler les tenues de la personne touchée. */
    cycleOutfitAt(x, y) {
      if (!map) return null;
      const X = x * map.dpr, Y = y * map.dpr; let best = null, bd = 1e9;
      for (const t of tracks) {
        if (!t.px) continue;
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (const p of t.px) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
        const mx = (x1 - x0) * 0.25 + 20, my = (y1 - y0) * 0.12 + 20;
        if (X < x0 - mx || X > x1 + mx || Y < y0 - my || Y > y1 + my) continue;
        const d = Math.abs(X - (x0 + x1) / 2); if (d < bd) { bd = d; best = t; }
      }
      if (!best) return null;
      const list = candidates(best), i = list.findIndex((o) => o.id === best.outfit);
      const next = list[(i + 1) % list.length];
      best.outfit = next.id; best.manual = true; forcedOutfit = 'auto';
      return { id: next.id, label: next.label, person: best.id };
    },
    people() { return tracks.map((t) => ({ id: t.id, outfit: t.outfit, child: !!t.child, classe: t.classe, family: OUTFIT_BY_ID[t.outfit] ? OUTFIT_BY_ID[t.outfit].family : null })); },
    close() { api.stop(); try { landmarker.close(); if (detector) detector.close(); } catch (e) { /* déjà fermé */ } },
  };
  return api;
}
