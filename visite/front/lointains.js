// Lointains vivants — Arcachon vers 1900, vus du belvédère de l'observatoire Sainte-Cécile.
// Module autonome (dépend seulement de three). Voir README.md et sources.md.
// Repère de la page : x = est, y = haut, z = sud (le bassin est donc vers z négatif). Unité : le mètre.
import * as THREE from 'three';

// ───────────────────────────── 1. MARÉE ─────────────────────────────
// Modèle harmonique à cinq ondes ajusté par moindres carrés sur 69 pleines et basses mers du SHOM pour Arcachon
// (décembre 2026 et juillet 2027, voir test/fit_maree.py). Hauteurs en mètres au-dessus du zéro des cartes.
// Précision constatée sur ces deux mois : 0,08 m en moyenne quadratique (0,17 m au pire) sur la hauteur des extrêmes,
// 23 min en moyenne quadratique (49 min au pire) sur leur heure. Aucune correction nodale : hors 2026-2028, non vérifié.
export const MAREE = {
  Z0: 2.37, t0: Date.UTC(2026, 0, 1), basse: 0.30, haute: 4.60,
  ondes: [ // [nom, vitesse en degrés par heure, amplitude en m, phase en degrés]
    ['M2', 28.9841042, 1.4378, 45.75], ['S2', 30.0, 0.5429, 152.15], ['N2', 28.4397295, 0.2840, 29.56],
    ['K2', 30.0821373, 0.1582, 303.68], ['M4', 57.9682084, 0.0591, 103.38]],
};
const RAD = Math.PI / 180;
export function hauteurMaree(date) {
  const t = ((date instanceof Date ? date.getTime() : +date) - MAREE.t0) / 3600000;
  let h = MAREE.Z0;
  for (const o of MAREE.ondes) h += o[2] * Math.cos((o[1] * t - o[3]) * RAD);
  return h;
}
// table : liste triée d'extrêmes réels [{ t: Date ou ms, h: mètres }] (annuaire du SHOM). Interpolation en cosinus entre deux extrêmes.
function hauteurTable(table, ms) {
  let a = null, b = null;
  for (let i = 0; i < table.length - 1; i++) { const ta = +table[i].t, tb = +table[i + 1].t; if (ms >= ta && ms <= tb) { a = table[i]; b = table[i + 1]; break; } }
  if (!a) return null;
  const u = (ms - +a.t) / (+b.t - +a.t);
  return a.h + (b.h - a.h) * (0.5 - 0.5 * Math.cos(Math.PI * u));
}
export function etatMaree(date, table) {
  const ms = date instanceof Date ? date.getTime() : +date;
  let h = table && table.length > 1 ? hauteurTable(table, ms) : null; const source = h == null ? 'harmonique' : 'table';
  if (h == null) h = hauteurMaree(ms);
  const h2 = source === 'table' ? (hauteurTable(table, ms + 600000) ?? h) : hauteurMaree(ms + 600000);
  return { hauteur: h, niveau: THREE.MathUtils.clamp((h - MAREE.basse) / (MAREE.haute - MAREE.basse), 0, 1), montante: h2 > h, source };
}

// ───────────────────────────── 2. OUTILS ─────────────────────────────
function alea(graine) { let s = graine >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const lisse = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const tourne = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // ramène un angle dans [-pi, pi]

// Écrit une matrice (lacet autour de y, tangage, roulis, échelles) dans un tableau d'instances. L'avant local est +z.
function ecrireM(e, i, x, y, z, lacet, tang, roul, sx, sy, sz) {
  const c = Math.cos(lacet), s = Math.sin(lacet), cp = Math.cos(tang), sp = Math.sin(tang), cr = Math.cos(roul), sr = Math.sin(roul), o = i * 16;
  e[o] = (c * cr + s * sp * sr) * sx; e[o + 1] = cp * sr * sx; e[o + 2] = (-s * cr + c * sp * sr) * sx; e[o + 3] = 0;
  e[o + 4] = (-c * sr + s * sp * cr) * sy; e[o + 5] = cp * cr * sy; e[o + 6] = (s * sr + c * sp * cr) * sy; e[o + 7] = 0;
  e[o + 8] = s * cp * sz; e[o + 9] = -sp * sz; e[o + 10] = c * cp * sz; e[o + 11] = 0;
  e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
}
const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), mC = new THREE.Matrix4();

// Petit constructeur de géométrie à facettes colorées.
class Facettes {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let i = 0; i < 3; i++) this.c.push(col[0], col[1], col[2]); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  boite(cx, cy, cz, lx, ly, lz, col, rotY = 0, rotX = 0) {
    const hx = lx / 2, hy = ly / 2, hz = lz / 2, cy_ = Math.cos(rotY), sy_ = Math.sin(rotY), cx_ = Math.cos(rotX), sx_ = Math.sin(rotX);
    const P = (x, y, z) => { const y1 = y * cx_ - z * sx_, z1 = y * sx_ + z * cx_; return [cx + x * cy_ + z1 * sy_, cy + y1, cz - x * sy_ + z1 * cy_]; };
    const v = [P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(-hx, hy, -hz), P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz)];
    this.quad(v[1], v[0], v[3], v[2], col); this.quad(v[4], v[5], v[6], v[7], col); this.quad(v[0], v[4], v[7], v[3], col);
    this.quad(v[5], v[1], v[2], v[6], col); this.quad(v[3], v[7], v[6], v[2], col); this.quad(v[0], v[1], v[5], v[4], col);
  }
  // personnage sommaire : jambes, buste, tête, coiffure. assis = jambes repliées.
  bonhomme(x, y, z, o = {}) {
    const veste = o.veste || [0.16, 0.19, 0.27], bas = o.bas || [0.2, 0.2, 0.22], peau = [0.72, 0.55, 0.43], coiffe = o.coiffe || [0.1, 0.1, 0.12], ry = o.rotY || 0, pen = o.penche || 0;
    if (o.assis) { this.boite(x, y + 0.12, z + 0.16 * Math.cos(ry), 0.34, 0.2, 0.5, bas, ry); this.boite(x, y + 0.5, z, 0.42, 0.62, 0.26, veste, ry, pen); this.boite(x, y + 0.93, z + pen * 0.3, 0.2, 0.22, 0.2, peau, ry); this.boite(x, y + 1.06, z + pen * 0.3, 0.27, 0.07, 0.27, coiffe, ry); }
    else { this.boite(x, y + 0.42, z, 0.32, 0.84, 0.22, bas, ry); this.boite(x, y + 1.14, z + pen * 0.25, 0.42, 0.62, 0.25, veste, ry, pen); this.boite(x, y + 1.58, z + pen * 0.6, 0.2, 0.23, 0.2, peau, ry); this.boite(x, y + 1.72, z + pen * 0.6, o.large || 0.28, 0.07, o.large || 0.28, coiffe, ry); }
  }
  geo(lisser = false) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals();
    if (lisser) { // moyenne des normales des sommets confondus (toile de la voile)
      const n = g.attributes.normal.array, p = this.p, somme = new Map(), cle = (i) => Math.round(p[i] * 500) + '_' + Math.round(p[i + 1] * 500) + '_' + Math.round(p[i + 2] * 500);
      for (let i = 0; i < p.length; i += 3) { const k = cle(i), a = somme.get(k) || [0, 0, 0]; a[0] += n[i]; a[1] += n[i + 1]; a[2] += n[i + 2]; somme.set(k, a); }
      for (let i = 0; i < p.length; i += 3) { const a = somme.get(cle(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; n[i] = a[0] / l; n[i + 1] = a[1] / l; n[i + 2] = a[2] / l; }
    }
    return g; }
  get triangles() { return this.p.length / 9; }
}

// ───────────────────────────── 3. MODÈLES ─────────────────────────────
// Pinasse : longue, étroite, « en forme de navette », fond plat, avant très relevé (attesté). 8 m × 1,7 m (pinasse ordinaire : 7,5 à 8 m en 1909).
const GOUDRON = [0.085, 0.075, 0.065], BORDE = [0.36, 0.3, 0.22], PIN = [0.5, 0.41, 0.28];
function geoPinasse() {
  const f = new Facettes(), N = 10, L = 4.0;
  const sec = (i) => {
    const s = -1 + 2 * i / N, a = Math.abs(s);
    const b = 0.86 * Math.pow(Math.max(0, 1 - Math.pow(a, 2.4)), 0.62) + 0.015;      // demi-largeur
    const haut = 0.5 + 0.85 * Math.pow(Math.max(0, s), 2.6) + 0.22 * Math.pow(Math.max(0, -s), 2.2); // tonture : étrave très relevée
    const fond = -0.2 + 0.62 * Math.pow(a, 3.2) * (s > 0 ? 1.25 : 0.7);               // fond plat qui remonte aux extrémités
    return { z: s * L, b, haut, fond, bf: b * 0.62 };
  };
  for (let i = 0; i < N; i++) {
    const A = sec(i), B = sec(i + 1);
    for (const k of [1, -1]) {
      const g = (S, y, larg) => [k * larg, y, S.z];
      const milA = lerp(A.fond, A.haut, 0.7), milB = lerp(B.fond, B.haut, 0.7), lA = lerp(A.bf, A.b, 0.8), lB = lerp(B.bf, B.b, 0.8);
      const q = (a, b, c, d, col) => (k > 0 ? f.quad(a, b, c, d, col) : f.quad(d, c, b, a, col));
      q(g(A, A.fond, A.bf), g(A, milA, lA), g(B, milB, lB), g(B, B.fond, B.bf), GOUDRON);     // bordé bas goudronné
      q(g(A, milA, lA), g(A, A.haut, A.b), g(B, B.haut, B.b), g(B, milB, lB), BORDE);         // virure haute
      q(g(B, B.fond + 0.1, B.bf * 0.9), g(B, B.haut - 0.01, B.b * 0.93), g(A, A.haut - 0.01, A.b * 0.93), g(A, A.fond + 0.1, A.bf * 0.9), PIN); // intérieur
      q(g(A, A.haut, A.b), g(A, A.haut - 0.01, A.b * 0.93), g(B, B.haut - 0.01, B.b * 0.93), g(B, B.haut, B.b), BORDE); // plat-bord
    }
    f.quad([A.bf, A.fond, A.z], [B.bf, B.fond, B.z], [-B.bf, B.fond, B.z], [-A.bf, A.fond, A.z], GOUDRON);              // fond
    f.quad([-A.bf * 0.9, A.fond + 0.1, A.z], [-B.bf * 0.9, B.fond + 0.1, B.z], [B.bf * 0.9, B.fond + 0.1, B.z], [A.bf * 0.9, A.fond + 0.1, A.z], PIN); // plancher
  }
  for (const z of [-2.2, -0.7, 0.9, 2.3]) f.boite(0, 0.3, z, 1.5 * (1 - Math.abs(z) / 9), 0.05, 0.24, PIN); // bancs
  // équipage : trois hommes assis, vareuse sombre et béret (tenue des hommes : attestée sans date)
  f.bonhomme(0.05, 0.3, -2.25, { assis: true, veste: [0.13, 0.17, 0.27], coiffe: [0.07, 0.07, 0.1] });
  f.bonhomme(-0.12, 0.3, -0.7, { assis: true, veste: [0.24, 0.25, 0.3], coiffe: [0.09, 0.08, 0.1], penche: -0.2 });
  f.bonhomme(0.14, 0.3, 0.9, { assis: true, veste: [0.17, 0.2, 0.3], coiffe: [0.1, 0.09, 0.1], penche: -0.15 });
  f.boite(0.3, 0.42, 1.75, 0.6, 0.2, 0.7, [0.33, 0.27, 0.19]); // filets et paniers en tas (évocation)
  return f;
}
// Mât et voile, origine au pied du mât, l'arrière est -z, le creux de la voile vers +x.
// Voile au tiers (probable vers 1900, voir sources.md), écrue ; mât non haubané (attesté).
const MAT_Z = 1.35;
function geoVoile() {
  const f = new Facettes(), toile = [0.83, 0.78, 0.66], toile2 = [0.74, 0.69, 0.57], bois = [0.4, 0.31, 0.2];
  f.boite(0, 2.75, 0, 0.09, 5.5, 0.09, bois);
  const coin = { a: [-0.95, 0.85], b: [3.5, 0.95], c: [3.05, 6.0], d: [-1.25, 4.15] }; // amure, écoute, pic, gorge (abscisse vers l'arrière, hauteur)
  const P = (u, v) => {
    const x0 = lerp(coin.a[0], coin.b[0], u), y0 = lerp(coin.a[1], coin.b[1], u), x1 = lerp(coin.d[0], coin.c[0], u), y1 = lerp(coin.d[1], coin.c[1], u);
    const ax = lerp(x0, x1, v), ay = lerp(y0, y1, v), creux = 0.5 * Math.sin(Math.PI * u) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v * 1.15)));
    return [0.07 + creux, ay, -ax];
  };
  const n = 5, m = 4;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) f.quad(P(i / n, j / m), P((i + 1) / n, j / m), P((i + 1) / n, (j + 1) / m), P(i / n, (j + 1) / m), (i % 2) ? toile2 : toile); // laizes
  const d = P(0, 1), c = P(1, 1), mx = (d[2] + c[2]) / 2, my = (d[1] + c[1]) / 2, lon = Math.hypot(c[2] - d[2], c[1] - d[1]) + 0.5;
  f.boite(0.07, my + 0.04, mx, 0.07, 0.07, lon, bois, 0, Math.atan2(c[1] - d[1], -(c[2] - d[2])) * -1); // vergue
  return f;
}
// Aviron : origine au tolet, la pelle vers +x.
function geoRame() { const f = new Facettes(), b = [0.47, 0.38, 0.25]; f.boite(1.05, 0, 0, 3.3, 0.05, 0.05, b); f.boite(2.5, 0, 0, 0.75, 0.03, 0.15, b); return f; }
// Chaland : barque plate goudronnée qui porte tuiles, piquets et clôtures (attesté), 9 m × 2,5 m ; homme debout à la perche (évocation).
function geoChaland() {
  const f = new Facettes(), N = 6, L = 4.5;
  const sec = (i) => { const s = -1 + 2 * i / N, a = Math.abs(s); return { z: s * L, b: 1.25 * (1 - 0.3 * Math.pow(a, 3)), haut: 0.42 + 0.1 * a * a, fond: -0.16 + 0.42 * Math.pow(a, 4) }; };
  for (let i = 0; i < N; i++) {
    const A = sec(i), B = sec(i + 1);
    for (const k of [1, -1]) {
      const q = (a, b, c, d, col) => (k > 0 ? f.quad(a, b, c, d, col) : f.quad(d, c, b, a, col));
      q([k * A.b * 0.92, A.fond, A.z], [k * A.b, A.haut, A.z], [k * B.b, B.haut, B.z], [k * B.b * 0.92, B.fond, B.z], GOUDRON);
      q([k * B.b * 0.9, B.fond + 0.12, B.z], [k * B.b * 0.94, B.haut, B.z], [k * A.b * 0.94, A.haut, A.z], [k * A.b * 0.9, A.fond + 0.12, A.z], [0.2, 0.17, 0.14]);
    }
    f.quad([A.b * 0.92, A.fond, A.z], [B.b * 0.92, B.fond, B.z], [-B.b * 0.92, B.fond, B.z], [-A.b * 0.92, A.fond, A.z], GOUDRON);
    f.quad([-A.b * 0.9, A.fond + 0.12, A.z], [-B.b * 0.9, B.fond + 0.12, B.z], [B.b * 0.9, B.fond + 0.12, B.z], [A.b * 0.9, A.fond + 0.12, A.z], [0.24, 0.2, 0.16]);
  }
  const e0 = sec(0), e1 = sec(N);
  f.quad([-e0.b, e0.haut, e0.z], [e0.b, e0.haut, e0.z], [e0.b * 0.92, e0.fond, e0.z], [-e0.b * 0.92, e0.fond, e0.z], GOUDRON);
  f.quad([e1.b, e1.haut, e1.z], [-e1.b, e1.haut, e1.z], [-e1.b * 0.92, e1.fond, e1.z], [e1.b * 0.92, e1.fond, e1.z], GOUDRON);
  const chaux = [0.8, 0.78, 0.72];
  for (let i = 0; i < 3; i++) f.boite(-0.45 + i * 0.45, 0.36, 0.6 + (i % 2) * 0.5, 0.42, 0.62 - i * 0.12, 0.9, chaux);  // tuiles chaulées en piles
  f.boite(0.5, 0.2, -1.3, 0.5, 0.3, 2.6, [0.33, 0.26, 0.17]);                                                        // fagot de piquets
  f.boite(-0.55, 0.22, -1.6, 0.7, 0.34, 0.7, [0.42, 0.36, 0.26]);                                                    // panier
  f.bonhomme(0.2, 0.05, -3.2, { veste: [0.15, 0.18, 0.26], coiffe: [0.08, 0.08, 0.1] });
  f.boite(0.62, 1.5, -3.0, 0.045, 4.4, 0.045, [0.42, 0.34, 0.22], 0, 0.3);                                           // perche
  return f;
}
// Travailleur à pied : blanc partout sauf visage, teinté par instance (jambes = teinte, buste assombri, coiffe éclaircie).
function geoPieton() {
  const f = new Facettes();
  f.boite(0, 0.42, 0, 0.34, 0.84, 0.24, [1, 1, 1]); f.boite(0, 1.14, 0.06, 0.44, 0.62, 0.27, [0.5, 0.5, 0.55], 0, 0.22);
  f.boite(0, 1.56, 0.17, 0.2, 0.22, 0.2, [0.8, 0.62, 0.5]); f.boite(0, 1.7, 0.16, 0.42, 0.1, 0.42, [1.7, 1.7, 1.7]);
  f.boite(0.3, 0.75, 0.3, 0.36, 0.3, 0.3, [0.6, 0.55, 0.45]); // panier au bras
  return f;
}
// Wake : nappe d'écume derrière la coque, origine à la poupe, s'étend vers -z. Alpha par sommet.
function geoSillage() {
  const p = [], c = [], n = 6, L = 17;
  for (let i = 0; i < n; i++) for (const k of [1, -1]) {
    const u0 = i / n, u1 = (i + 1) / n, w = (u) => 0.35 + 1.5 * Math.pow(u, 0.8), al = (u) => 0.3 * Math.pow(1 - u, 1.6) * lisse(0, 0.08, u);
    const q = [[0, 0, -u0 * L, 0.45 * al(u0)], [k * w(u0), 0, -u0 * L - 1.5, al(u0)], [k * w(u1), 0, -u1 * L - 1.5, al(u1)], [0, 0, -u1 * L, 0.45 * al(u1)]];
    for (const j of (k > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])) { p.push(q[j][0], q[j][1], q[j][2]); c.push(1, 1, 1, q[j][3]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); return g;
}
// Oiseau générique, envergure 1 (x de -0,5 à 0,5), bec vers +z. aV = (rang le long de l'aile signé, partie, bout d'aile, queue).
// partie : 0 corps, 1 cou et tête (allongés par aForme.x), 2 queue ou pattes (allongées par aForme.y).
function geoOiseau() {
  const p = [], v = [];
  const S = (x, y, z, w = 0, part = 0, bout = 0, queue = 0) => ({ x, y, z, w, part, bout, queue });
  const T = (a, b, c) => { for (const s of [a, b, c]) { p.push(s.x, s.y, s.z); v.push(s.w, s.part, s.bout, s.queue); } };
  // corps : fuseau à quatre pans
  const nez = S(0, 0.005, 0.15), cul = S(0, 0, -0.16, 0, 0, 0, 0.6), h = S(0, 0.04, 0), b = S(0, -0.035, 0.01), g = S(0.035, 0, 0), d = S(-0.035, 0, 0);
  T(nez, h, g); T(nez, d, h); T(nez, g, b); T(nez, b, d); T(cul, g, h); T(cul, h, d); T(cul, b, g); T(cul, d, b);
  // cou et tête (partie 1) : z de 0,15 à 0,45 quand aForme.x = 1
  const c0h = S(0, 0.02, 0.13, 0, 1), c0b = S(0, -0.012, 0.13, 0, 1), c0g = S(0.014, 0.004, 0.13, 0, 1), c0d = S(-0.014, 0.004, 0.13, 0, 1);
  const c1h = S(0, 0.022, 0.37, 0, 1), c1b = S(0, 0, 0.37, 0, 1), c1g = S(0.016, 0.011, 0.38, 0, 1), c1d = S(-0.016, 0.011, 0.38, 0, 1), bec = S(0, 0.006, 0.47, 0, 1);
  T(c0h, c1h, c0g); T(c0g, c1h, c1g); T(c0d, c1h, c0h); T(c0d, c1d, c1h); T(c0g, c1g, c0b); T(c0b, c1g, c1b); T(c0b, c1d, c0d); T(c0b, c1b, c1d);
  T(c1h, bec, c1g); T(c1d, bec, c1h); T(c1g, bec, c1b); T(c1b, bec, c1d);
  // queue ou pattes (partie 2) : z de -0,16 à -0,4 quand aForme.y = 1
  const q0g = S(0.022, 0, -0.14, 0, 2, 0, 0.7), q0d = S(-0.022, 0, -0.14, 0, 2, 0, 0.7), q1g = S(0.03, -0.004, -0.4, 0, 2, 0, 1), q1d = S(-0.03, -0.004, -0.4, 0, 2, 0, 1);
  T(q0g, q0d, q1d); T(q0g, q1d, q1g);
  // ailes : trois tronçons, poignet avancé, main en flèche
  for (const k of [1, -1]) {
    const R = [0.03, 0.2, 0.36, 0.5], av = [0.075, 0.1, 0.06, -0.035], ar = [-0.075, -0.07, -0.065, -0.07];
    for (let i = 0; i < 3; i++) {
      const w0 = R[i] * 2, w1 = R[i + 1] * 2, b0 = i === 2 ? 0.45 : (i === 1 ? 0.0 : 0), b1 = i === 2 ? 1 : (i === 1 ? 0.45 : 0);
      const A = S(k * R[i], 0, av[i], k * w0, 0, b0), B = S(k * R[i + 1], 0, av[i + 1], k * w1, 0, b1), C = S(k * R[i + 1], 0, ar[i + 1], k * w1, 0, b1), D = S(k * R[i], 0, ar[i], k * w0, 0, b0);
      if (k > 0) { T(A, B, C); T(A, C, D); } else { T(A, C, B); T(A, D, C); }
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('aV', new THREE.Float32BufferAttribute(v, 4)); return geo;
}

// ───────────────────────────── 4. ESPÈCES ─────────────────────────────
// env : envergure en m ; forme : [cou, queue ou pattes, corde de l'aile] ; batt : battements par seconde ; amp : amplitude (radians) ; v : vitesse en m/s.
const ESPECES = {
  bernache: { env: 1.12, forme: [0.55, 0.3, 1.0], corps: [0.15, 0.14, 0.13], bout: [0.07, 0.07, 0.07], queue: [0.86, 0.85, 0.82], batt: 3.6, amp: 0.62, v: 16 },
  grue: { env: 2.2, forme: [1.0, 1.05, 1.25], corps: [0.5, 0.5, 0.52], bout: [0.09, 0.09, 0.1], queue: [0.2, 0.2, 0.21], batt: 1.9, amp: 0.42, v: 14 },
  cormoran: { env: 1.4, forme: [0.8, 0.55, 0.95], corps: [0.07, 0.075, 0.07], bout: [0.05, 0.05, 0.05], queue: [0.05, 0.05, 0.05], batt: 3.0, amp: 0.5, v: 15 },
  goeland: { env: 1.38, forme: [0.22, 0.32, 0.85], corps: [0.86, 0.86, 0.85], bout: [0.1, 0.1, 0.11], queue: [0.95, 0.95, 0.94], batt: 2.4, amp: 0.1, v: 10 },
  mouette: { env: 1.0, forme: [0.2, 0.3, 0.8], corps: [0.9, 0.9, 0.9], bout: [0.16, 0.16, 0.17], queue: [0.96, 0.96, 0.95], batt: 3.2, amp: 0.5, v: 9 },
  sterne: { env: 1.0, forme: [0.25, 0.6, 0.55], corps: [0.94, 0.94, 0.94], bout: [0.5, 0.5, 0.52], queue: [0.97, 0.97, 0.97], batt: 3.4, amp: 0.62, v: 9 },
  heron: { env: 1.85, forme: [0.22, 1.0, 1.3], corps: [0.55, 0.57, 0.6], bout: [0.13, 0.14, 0.16], queue: [0.4, 0.38, 0.3], batt: 1.9, amp: 0.55, v: 10.5 },
  becasseau: { env: 0.4, forme: [0.22, 0.25, 0.75], corps: [0.5, 0.46, 0.4], bout: [0.25, 0.23, 0.2], queue: [0.9, 0.9, 0.88], batt: 6.0, amp: 0.7, v: 14 },
};
// Présence par mois (1 à 12), de 0 à 1. Données ornithologiques ACTUELLES (voir sources.md) : la situation de 1900 n'est pas chiffrée.
const CALENDRIER = {
  bernache: [1, 0.85, 0.45, 0.1, 0, 0, 0, 0, 0.1, 0.55, 1, 1],
  cormoran: [1, 1, 0.7, 0.2, 0, 0, 0, 0.2, 0.7, 1, 1, 1],
  goeland: [1, 1, 0.9, 0.8, 0.7, 0.7, 0.8, 0.9, 1, 1, 1, 1],
  mouette: [1, 1, 0.8, 0.3, 0.15, 0.15, 0.4, 0.8, 1, 1, 1, 1],
  sterne: [0, 0, 0.2, 0.8, 1, 1, 1, 1, 0.9, 0.4, 0, 0],
  heron: [0.6, 0.6, 0.6, 0.6, 0.6, 0.8, 1, 1, 1, 0.8, 0.6, 0.6],
  becasseau: [1, 1, 0.8, 0.6, 0.5, 0, 0, 0.5, 0.7, 0.9, 1, 1],
};
// Grue cendrée : passage d'automne (du nord vers le sud) de la mi-octobre à la fin novembre ; passage de retour de la mi-février à la mi-mars.
function passageGrues(mois, jour) {
  if ((mois === 10 && jour >= 12) || mois === 11) return -1; // vers le sud
  if ((mois === 2 && jour >= 10) || (mois === 3 && jour <= 20)) return 1; // vers le nord
  return 0;
}

// ───────────────────────────── 5. FOND PROVISOIRE ─────────────────────────────
// Altitude du fond en mètres par rapport au niveau moyen de la mer. PROVISOIRE : remplacer par le relief du paysagiste (opts.fond).
// Chenal profond le long de la plage d'Arcachon, puis crassats (vasières) qui découvrent à mi-marée, entaillés d'esteys.
export function fondProvisoire(x, z, zRivage = -640) {
  const d = zRivage - z; // distance au rivage vers le large
  if (d < 0) return 1.5 + Math.min(4, -d * 0.05);
  if (d < 70) return 1.5 - 5.5 * lisse(0, 70, d);
  const bord = 1180 + 130 * Math.sin(x * 0.0021 + 1.3) + 60 * Math.sin(x * 0.0057);
  const chenal = -4 - 4.5 * Math.sin(Math.PI * clamp((d - 70) / (bord - 70), 0, 1));
  const plat = -0.55 + 0.55 * Math.sin(x * 0.0043 + z * 0.0031) * Math.sin(z * 0.0052 - x * 0.0017 + 0.7) + 0.2 * Math.sin(x * 0.019 + z * 0.013);
  const estey = Math.exp(-Math.pow((Math.sin(x * 0.0031 + z * 0.0012 + 0.4) * 520 + (d - 2050)) / 55, 2)) * 3.2 + Math.exp(-Math.pow((x - 620 - 0.3 * d + 90 * Math.sin(d * 0.004)) / 45, 2)) * 3.0;
  return lerp(chenal, plat - estey, lisse(bord, bord + 160, d));
}

// ───────────────────────────── 6. MATÉRIAUX SPÉCIAUX ─────────────────────────────
function matOiseaux() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uLum: { value: new THREE.Color(1, 1, 1) }, uMin: { value: 0 } }]),
    fog: true, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 aV; attribute vec4 aAnim; attribute vec3 aForme; attribute vec3 aCorps; attribute vec3 aBout; attribute vec3 aQueue;
      uniform float uT; uniform float uMin; varying vec3 vCol; varying float vOmbre;
      #include <fog_pars_vertex>
      void main(){
        vec3 p = position;
        if (aV.y > 0.5 && aV.y < 1.5) p.z = 0.13 + (p.z - 0.13) * aForme.x;
        if (aV.y > 1.5) p.z = -0.14 + (p.z + 0.14) * aForme.y;
        float w = abs(aV.x), cote = sign(aV.x);
        float ph = aAnim.x + uT * aAnim.y * 6.2831853;
        if (w > 0.0) {
          p.z *= aForme.z;
          float ang = aAnim.z * sin(ph) + aAnim.w + w * w * (0.55 * aAnim.z * sin(ph - 1.1) - 0.35 * aAnim.w);
          float r = w * 0.5;
          p.x = cote * r * cos(ang); p.y += r * sin(ang);
        }
        p.y -= 0.03 * aAnim.z * sin(ph) * (1.0 - w);
        vCol = mix(mix(aCorps, aBout, aV.z), aQueue, aV.w);
        vOmbre = 0.82 + 0.18 * sin(ph) * w;
        // lisibilité : un oiseau lointain garde une envergure minimale à l'écran (uMin = angle minimal en radians, 0 = taille vraie)
        vec4 centre = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float env = length(instanceMatrix[0].xyz);
        p *= clamp(uMin * -centre.z / env, 1.0, 6.0);
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vec4 mvPosition = mv;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uLum; varying vec3 vCol; varying float vOmbre;
      #include <fog_pars_fragment>
      void main(){ gl_FragColor = vec4(vCol * uLum * vOmbre, 1.0);
        #include <fog_fragment>
      }`,
  });
}
function matFumee() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uVent: { value: new THREE.Vector2() }, uDens: { value: 0 }, uLum: { value: new THREE.Color(1, 1, 1) } }]),
    fog: true, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec3 aBase; attribute vec4 aGr; // aGr = phase, rang d'allumage, teinte, force
      uniform float uT; uniform vec2 uVent; uniform float uDens; varying vec2 vUv; varying float vA; varying float vTeinte;
      #include <fog_pars_vertex>
      void main(){
        float vie = 11.0 + 5.0 * fract(aGr.x * 7.31);
        float a = fract(uT / vie + aGr.x);
        float allume = smoothstep(aGr.y - 0.06, aGr.y + 0.02, uDens);
        float vent = length(uVent);
        float monte = (2.2 + 4.5 * aGr.w) * (1.0 - exp(-2.6 * a)) / (1.0 + 0.22 * vent) + 1.1 * a;
        vec3 c = aBase + vec3(uVent.x, 0.0, uVent.y) * vie * a * (0.2 + 0.25 * a) + vec3(0.0, monte, 0.0);
        c.x += sin(uT * 0.7 + aGr.x * 40.0) * 0.6 * a; c.z += cos(uT * 0.6 + aGr.x * 31.0) * 0.6 * a;
        float taille = (1.3 + 5.0 * pow(a, 0.65)) * (0.75 + 0.5 * aGr.w);
        vec4 mv = modelViewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * taille;
        vUv = position.xy;
        vA = allume * smoothstep(0.0, 0.05, a) * pow(1.0 - a, 1.3) * (0.2 + 0.16 * aGr.w);
        vTeinte = aGr.z;
        gl_Position = projectionMatrix * mv;
        vec4 mvPosition = mv;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform vec3 uLum; varying vec2 vUv; varying float vA; varying float vTeinte;
      #include <fog_pars_fragment>
      void main(){
        float d = dot(vUv, vUv) * 4.0; if (d > 1.0) discard;
        float al = vA * (1.0 - d) * (1.0 - d);
        vec3 col = mix(vec3(0.3, 0.3, 0.32), vec3(0.8, 0.82, 0.86), vTeinte) * uLum; // charbon sombre, bois clair et bleuté
        gl_FragColor = vec4(col, al);
        #include <fog_fragment>
      }`,
  });
}
function matFanaux() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec2 aF; // intensité, graine
      uniform float uT; uniform float uPx; varying float vI;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vI = aF.x * (0.82 + 0.18 * sin(uT * 7.0 + aF.y * 50.0) * sin(uT * 3.1 + aF.y * 17.0));
        gl_PointSize = aF.x > 0.0 ? clamp(1500.0 / -mv.z, 4.0, 16.0) * uPx : 0.0;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying float vI;
      void main(){ vec2 u = gl_PointCoord - 0.5; float d = dot(u, u) * 4.0; if (d > 1.0) discard;
        float g = (1.0 - d); gl_FragColor = vec4(vec3(1.0, 0.66, 0.3) * vI * (0.9 * g * g + 1.2 * pow(g, 6.0)), 1.0); }`, // flamme de pétrole : 2000 à 2400 K
  });
}

// ───────────────────────────── 7. CONTEXTE ─────────────────────────────
const fmtParis = typeof Intl !== 'undefined' ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }) : null;
function heureParis(date) {
  if (!fmtParis) return { mois: date.getMonth() + 1, jour: date.getDate(), heure: date.getHours() + date.getMinutes() / 60 };
  const o = {}; for (const p of fmtParis.formatToParts(date)) o[p.type] = +p.value;
  return { mois: o.month, jour: o.day, heure: (o.hour % 24) + o.minute / 60 };
}
// Hauteur du soleil (degrés) pour Arcachon : formule courte, suffisante pour décider jour ou nuit quand la page ne le fournit pas.
export function hauteurSoleil(date) {
  const j = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000, dec = -23.44 * Math.cos(2 * Math.PI * (j + 10) / 365.25) * RAD;
  const hUTC = date.getUTCHours() + date.getUTCMinutes() / 60, ah = ((hUTC + (-1.1728) / 15 - 12) * 15) * RAD, lat = 44.6589 * RAD;
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ah)) / RAD;
}
const SAISON_MOIS = { hiver: 1, printemps: 4, ete: 7, 'été': 7, automne: 10 };

// Seuils des fumées (voir README) : rien au-dessus de 14 °C hors feux de cuisine, plein régime à 4 °C et moins.
export const FUMEE = { seuilHaut: 14, seuilBas: 4, cuisine: 0.14 };
export function densiteFumee(temp, heure) {
  const froid = 1 - lisse(FUMEE.seuilBas, FUMEE.seuilHaut, temp);
  const matin = Math.exp(-Math.pow((heure - 7.5) / 1.6, 2)), soir = Math.exp(-Math.pow((heure - 19) / 2.4, 2));
  const rythme = clamp(0.3 + 0.25 * lisse(6, 9, heure) * (1 - lisse(22, 24, heure)) + 0.7 * Math.max(matin, soir), 0, 1); // nuit : feux couverts
  const repas = FUMEE.cuisine * Math.max(Math.exp(-Math.pow((heure - 11.5) / 1.1, 2)), Math.exp(-Math.pow((heure - 18.5) / 1.2, 2)), 0.6 * matin);
  return clamp(Math.max(froid * rythme, repas), 0, 1);
}

// ───────────────────────────── 8. LE MODULE ─────────────────────────────
export function createLointains(scene, opts = {}) {
  const o = Object.assign({
    niveauMer: -26,          // y (repère de la page) du niveau moyen de la mer. PROVISOIRE : la rue est vers -23.
    zRivage: -640,           // z du bord de l'eau devant la ville (plage d'Arcachon, environ 620 m au nord du casino)
    xMin: -3200, xMax: 3600, // étendue est-ouest parcourue
    observatoire: { x: -203, y: 25, z: -50 }, // belvédère : 203 m à l'ouest et 50 m au nord du casino (coordonnées de perimetre.md), plancher à +25 m
    fond: null,              // fonction (x, z) → altitude du fond par rapport au niveau moyen ; défaut : fondProvisoire
    cheminees: null,         // [{ x, y, z, force (0..1, optionnel), teinte (0 charbon .. 1 bois, optionnel) }]
    parcs: null,             // [{ x, z, lx, lz, rot }] parcs à huîtres ; défaut : cinq parcs provisoires sur les crassats
    tableMarees: null,       // extrêmes réels du SHOM [{ t, h }] ; sinon modèle harmonique
    nbVoiles: 9, nbRames: 4, nbChalands: 3,
    faune: 'actuelle',       // 'actuelle' : espèces et effectifs d'aujourd'hui ; '1900' : retire ce qui n'est pas plausible vers 1900 (aigrette : déjà absente)
    pixelsMinOiseaux: 3,     // envergure minimale à l'écran, en pixels, pour que les vols lointains restent lisibles (0 = taille vraie)
    pixelsMinPietons: 3,     // hauteur minimale à l'écran des travailleurs à pied, grossissement plafonné à 2,5 (0 = taille vraie)
    echelleBateaux: 1,       // 1 = taille vraie. Toute autre valeur est une tricherie d'affichage assumée.
    graine: 1900, pixelRatio: 1,
  }, opts);
  const R = alea(o.graine), zR = o.zRivage;
  const fond = o.fond || ((x, z) => fondProvisoire(x, z, zR));
  const groupe = new THREE.Group(); groupe.name = 'Lointains_vivants'; scene.add(groupe);
  const lambert = (extra) => new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true }, extra));
  const inst = (geo, mat, n, nom) => { const m = new THREE.InstancedMesh(geo, mat, n); m.name = nom; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); groupe.add(m); return m; };
  const tris = {};

  // ── bateaux ──
  const NV = o.nbVoiles, NR = o.nbRames, NP = NV + NR, NC = o.nbChalands;
  const fP = geoPinasse(), fV = geoVoile(), fR = geoRame(), fC = geoChaland(), fH = geoPieton();
  tris.pinasse = fP.triangles + fV.triangles + 4 * fR.triangles; tris.chaland = fC.triangles; tris.pieton = fH.triangles;
  const mCoques = inst(fP.geo(), lambert({ side: THREE.DoubleSide }), NP, 'Pinasses'), mVoiles = inst(fV.geo(true), lambert({ side: THREE.DoubleSide }), NP, 'Voiles');
  const mRames = inst(fR.geo(), lambert(), NP * 4, 'Avirons'), mChalands = inst(fC.geo(), lambert({ side: THREE.DoubleSide }), Math.max(1, NC), 'Chalands');
  const matSillage = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mSillages = inst(geoSillage(), matSillage, NP + NC, 'Sillages'); mSillages.renderOrder = 3;
  // nœuds de navigation dans le chenal (devant la plage, à l'ouest vers les passes, à l'est vers La Teste) et lieux de pêche
  const noeud = (x, d) => ({ x, z: zR - d });
  // les neuf premiers sont devant la ville (ce qu'on voit du belvédère), les six autres plus loin à l'ouest et à l'est
  const NOEUDS = [noeud(-900, 300), noeud(-450, 230), noeud(-150, 420), noeud(250, 260), noeud(700, 380), noeud(-700, 620), noeud(-200, 760), noeud(350, 640), noeud(950, 720),
    noeud(-2500, 520), noeud(-1700, 400), noeud(-1500, 820), noeud(1700, 520), noeud(2700, 640), noeud(1900, 880)];
  const NPRES = 9, noeudAuHasard = () => NOEUDS[R() < 0.7 ? Math.floor(R() * NPRES) : NPRES + Math.floor(R() * (NOEUDS.length - NPRES))];
  const mouillage = (i) => ({ x: -520 + i * 92 + 30 * Math.sin(i * 2.3), z: zR - 34 - 26 * ((i * 7) % 3) }); // devant la plage, où les pêcheurs débarquent (attesté)
  const parcs = o.parcs || [
    { x: -980, z: zR - 1520, lx: 70, lz: 42, rot: 0.15 }, { x: -380, z: zR - 1600, lx: 60, lz: 46, rot: -0.1 }, { x: 170, z: zR - 1500, lx: 76, lz: 40, rot: 0.3 },
    { x: 1060, z: zR - 1560, lx: 64, lz: 44, rot: -0.25 }, { x: -1650, z: zR - 1640, lx: 58, lz: 40, rot: 0.05 }];
  const bateaux = [];
  for (let i = 0; i < NP; i++) {
    const voile = i < NV, m = mouillage(i), n0 = NOEUDS[(i * 4 + 1) % NOEUDS.length];
    bateaux.push({ i, voile, x: n0.x + (R() - 0.5) * 200, z: n0.z + (R() - 0.5) * 120, cap: R() * 6.28, v: 0, gite: 0, toile: voile ? 1 : 0, bord: 1, tBord: 20 + R() * 60, mode: 'route',
      cible: NOEUDS[(i * 7 + 3) % NOEUDS.length], attente: 0, mouillage: m, parc: voile ? null : parcs[(i - NV) % parcs.length], phase: R() * 6.28, rame: 0, echoue: false, fanal: 0, rang: (i * 0.61803) % 1, sx: 0.92 + R() * 0.2 });
  }
  const chalands = []; for (let i = 0; i < NC; i++) chalands.push({ suit: bateaux[NV + (i % Math.max(1, NR))], x: 0, z: 0, cap: 0, v: 0, init: false });

  // ── parcs : pignots (branches de pin plantées qui clôturent le parc), collecteurs de tuiles chaulées ──
  const fPa = new Facettes(), rp = alea(o.graine + 7), piquet = [0.2, 0.17, 0.13], chaux = [0.78, 0.77, 0.72];
  const postes = []; // emplacements de travail à pied
  for (const pc of parcs) {
    const c = Math.cos(pc.rot || 0), s = Math.sin(pc.rot || 0), W = (u, v) => [pc.x + u * c + v * s, pc.z - u * s + v * c];
    const pieu = (u, v) => { const [x, z] = W(u, v), h = 1.5 + rp() * 1.1, y = o.niveauMer + fond(x, z), a = rp() * 3.14, r = 0.035 + rp() * 0.03, t = (rp() - 0.5) * 0.35;
      fPa.quad([x - r * Math.cos(a), y - 0.2, z - r * Math.sin(a)], [x + r * Math.cos(a), y - 0.2, z + r * Math.sin(a)], [x + t + 2.2 * r * Math.cos(a), y + h, z + 2.2 * r * Math.sin(a)], [x + t - 2.2 * r * Math.cos(a), y + h, z - 2.2 * r * Math.sin(a)], piquet); };
    for (let u = -pc.lx / 2; u <= pc.lx / 2; u += 2.6) { pieu(u, -pc.lz / 2); pieu(u, pc.lz / 2); }
    for (let v = -pc.lz / 2 + 2.6; v < pc.lz / 2; v += 2.6) { pieu(-pc.lx / 2, v); pieu(pc.lx / 2, v); }
    for (let k = 0; k < 14; k++) { const u = (rp() - 0.5) * pc.lx * 0.8, v = -pc.lz * 0.36 + (k % 4) * pc.lz * 0.24, [x, z] = W(u, v); fPa.boite(x, o.niveauMer + fond(x, z) + 0.28, z, 2.2, 0.56, 1.0, chaux, -(pc.rot || 0)); } // ruches de tuiles chaulées
    for (let k = 0; k < 6; k++) { const u = (rp() - 0.5) * pc.lx * 0.85, v = (rp() - 0.5) * pc.lz * 0.8, [x, z] = W(u, v); postes.push({ x, z, a: rp() * 6.28, ph: rp() * 6.28, parc: pc, r: 1.5 + rp() * 5, rouge: rp() < 0.55 }); }
  }
  const mParcs = new THREE.Mesh(fPa.geo(), lambert({ side: THREE.DoubleSide })); mParcs.name = 'Parcs_a_huitres'; groupe.add(mParcs); tris.parcs = fPa.triangles;
  const mPietons = inst(fH.geo(), lambert(), postes.length, 'Parqueurs');
  const tmpC = new THREE.Color();
  postes.forEach((p, i) => { // pantalon rouge des parqueuses : probable (voir sources.md) ; hommes en bleu sombre
    if (p.rouge) tmpC.setRGB(0.62 + rp() * 0.12, 0.13, 0.11); else tmpC.setRGB(0.16, 0.2 + rp() * 0.05, 0.3); mPietons.setColorAt(i, tmpC); });
  mPietons.instanceColor.needsUpdate = true;

  // ── fanaux ──
  const NF = NP * 3, gF = new THREE.BufferGeometry(), posF = new Float32Array(NF * 3), aF = new Float32Array(NF * 2);
  for (let i = 0; i < NF; i++) aF[i * 2 + 1] = R();
  gF.setAttribute('position', new THREE.BufferAttribute(posF, 3).setUsage(THREE.DynamicDrawUsage)); gF.setAttribute('aF', new THREE.BufferAttribute(aF, 2).setUsage(THREE.DynamicDrawUsage));
  const fanauxMat = matFanaux(); fanauxMat.uniforms.uPx.value = o.pixelRatio;
  const mFanaux = new THREE.Points(gF, fanauxMat); mFanaux.name = 'Fanaux'; mFanaux.frustumCulled = false; mFanaux.renderOrder = 4; groupe.add(mFanaux);

  // ── oiseaux ──
  const NO = 240, gO = geoOiseau(); tris.oiseau = gO.attributes.position.count / 3;
  const oAnim = new Float32Array(NO * 4), oForme = new Float32Array(NO * 3), oCorps = new Float32Array(NO * 3), oBout = new Float32Array(NO * 3), oQueue = new Float32Array(NO * 3);
  const attrAnim = new THREE.InstancedBufferAttribute(oAnim, 4).setUsage(THREE.DynamicDrawUsage);
  gO.setAttribute('aAnim', attrAnim); gO.setAttribute('aForme', new THREE.InstancedBufferAttribute(oForme, 3)); gO.setAttribute('aCorps', new THREE.InstancedBufferAttribute(oCorps, 3));
  gO.setAttribute('aBout', new THREE.InstancedBufferAttribute(oBout, 3)); gO.setAttribute('aQueue', new THREE.InstancedBufferAttribute(oQueue, 3));
  const oiseauxMat = matOiseaux(), mOiseaux = new THREE.InstancedMesh(gO, oiseauxMat, NO); mOiseaux.name = 'Oiseaux'; mOiseaux.frustumCulled = false; mOiseaux.instanceMatrix.setUsage(THREE.DynamicDrawUsage); groupe.add(mOiseaux);
  // angle d'un pixel et position de l'œil, relevés au moment du rendu (aucune caméra à passer à update)
  const oeil = { x: 0, y: 0, z: 0, pix: 0 }, taille2 = new THREE.Vector2();
  mOiseaux.onBeforeRender = (renderer, sc, camera) => { renderer.getSize(taille2); oeil.pix = camera.isPerspectiveCamera ? (camera.fov * RAD / camera.zoom) / Math.max(1, taille2.y) : 0; oeil.x = camera.position.x; oeil.y = camera.position.y; oeil.z = camera.position.z; oiseauxMat.uniforms.uMin.value = o.pixelsMinOiseaux * oeil.pix; };
  mCoques.onBeforeRender = (renderer, sc, camera) => { renderer.getSize(taille2); oeil.pix = camera.isPerspectiveCamera ? (camera.fov * RAD / camera.zoom) / Math.max(1, taille2.y) : 0; oeil.x = camera.position.x; oeil.y = camera.position.y; oeil.z = camera.position.z; };
  let vols = [], nbOiseaux = 0, cleVols = '';
  const OB = o.observatoire;
  function espece(i, nom, ech = 1) {
    const e = ESPECES[nom];
    oForme.set(e.forme, i * 3); oCorps.set(e.corps, i * 3); oBout.set(e.bout, i * 3); oQueue.set(e.queue, i * 3);
    oAnim[i * 4] = R() * 6.28; oAnim[i * 4 + 1] = e.batt * (0.92 + R() * 0.16); oAnim[i * 4 + 2] = e.amp; oAnim[i * 4 + 3] = nom === 'goeland' ? 0.12 : 0.03;
    return e.env * ech * (0.94 + R() * 0.12);
  }
  // Compose la liste des vols selon le mois, la marée et le temps. Reconstruite seulement quand la clé change.
  function composerVols(mois, jour, marBasse, calme, estVent) {
    vols = []; let n = 0;
    const cal = (nom) => CALENDRIER[nom][mois - 1] * calme;
    const prendre = (k, nom, ech) => { const ids = []; for (let j = 0; j < k && n < NO; j++) { const env = espece(n, nom, ech); ids.push({ i: n++, env, ph: R() * 6.28, dx: (R() - 0.5), dy: (R() - 0.5), dz: (R() - 0.5) }); } return ids; };
    const transit = (nom, k, forme, alt, zMin, zMax, sensEO) => { const v = { type: 'transit', nom, forme, alt, zMin, zMax, sensEO, b: prendre(k, nom), t: 0, pause: vols.length % 2 ? R() * 20 : 0, neuf: true, lance: false, esp: ESPECES[nom] }; vols.push(v); };
    // bernaches cravants : hivernantes, bandes basses et bruyantes qui vont et viennent entre les herbiers
    const nb = Math.round(3 * cal('bernache')); for (let k = 0; k < nb; k++) transit('bernache', 20 + Math.floor(R() * 9), k % 2 ? 'V' : 'ligne', 8 + R() * 22, zR - 220, zR - 1700, true);
    if (cal('cormoran') > 0.4) transit('cormoran', 9, 'ligne', 5 + R() * 5, zR - 250, zR - 900, true);
    const sens = passageGrues(mois, jour); if (sens !== 0 && calme > 0.5) { const v = { type: 'transit', nom: 'grue', forme: 'V', alt: 190 + R() * 110, sensNS: sens, b: prendre(34, 'grue'), t: 0, pause: 0, neuf: true, lance: false, esp: ESPECES.grue, repos: estVent ? 60 : 160 }; vols.push(v); }
    // isolés : goélands planeurs (dont quelques-uns près du belvédère), mouettes, héron
    const ng = Math.round(7 * CALENDRIER.goeland[mois - 1] * Math.max(calme, 0.6)); for (let k = 0; k < ng; k++) { const pres = k < 3;
      vols.push({ type: 'cercle', nom: 'goeland', b: prendre(1, 'goeland'), cx: pres ? OB.x + (R() - 0.5) * 260 : -1500 + R() * 3200, cz: pres ? OB.z - 60 - R() * 330 : zR + 40 - R() * 600, r: 28 + R() * 70, alt: pres ? o.niveauMer + 36 + R() * 34 : o.niveauMer + 14 + R() * 50, sens: R() < 0.5 ? 1 : -1, ph: R() * 6.28, esp: ESPECES.goeland }); }
    const nm = Math.round(8 * cal('mouette')); for (let k = 0; k < nm; k++) vols.push({ type: 'erre', nom: 'mouette', b: prendre(1, 'mouette'), x: -1200 + R() * 2600, z: zR - 20 - R() * 500, cap: R() * 6.28, alt: 6 + R() * 22, tVire: 0, vire: 0, esp: ESPECES.mouette, zMin: zR - 700, zMax: zR + 120 });
    const ns = Math.round(7 * cal('sterne')); for (let k = 0; k < ns; k++) vols.push({ type: 'sterne', nom: 'sterne', b: prendre(1, 'sterne'), x: -1000 + R() * 2200, z: zR - 60 - R() * 420, cap: R() * 6.28, alt: 9 + R() * 6, tVire: 0, vire: 0, etat: 0, tEtat: 6 + R() * 20, y: 12, esp: ESPECES.sterne, zMin: zR - 600, zMax: zR - 30 });
    const nh = CALENDRIER.heron[mois - 1] > 0.9 ? 2 : 1; for (let k = 0; k < nh; k++) vols.push({ type: 'erre', nom: 'heron', b: prendre(1, 'heron'), x: -800 + R() * 1800, z: zR - 100 - R() * 900, cap: R() * 6.28, alt: 10 + R() * 18, tVire: 0, vire: 0, esp: ESPECES.heron, zMin: zR - 1500, zMax: zR - 40, lent: true });
    // bécasseaux : nuées tournoyantes au-dessus des vasières découvertes
    if (marBasse && cal('becasseau') > 0.3) { const pc = parcs[1 % parcs.length]; vols.push({ type: 'nuee', nom: 'becasseau', b: prendre(Math.round(70 * cal('becasseau')), 'becasseau', 1.6), cx: pc.x + 260, cz: pc.z + 180, t: R() * 100, esp: ESPECES.becasseau }); }
    nbOiseaux = n; mOiseaux.count = n;
    for (const a of ['aAnim', 'aForme', 'aCorps', 'aBout', 'aQueue']) gO.attributes[a].needsUpdate = true;
  }

  // ── fumées ──
  let cheminees = o.cheminees;
  if (!cheminees) { // PROVISOIRE : maisons de la rue du Casino et de la ville d'été (en contrebas, au nord) et villas de la Ville d'Hiver (sur la dune, à l'ouest et au sud)
    cheminees = []; const rc = alea(o.graine + 3);
    for (let k = 0; k < 16; k++) cheminees.push({ x: (k % 2 ? 9 : -9) + (rc() - 0.5) * 4, y: -23 + 9.5 + rc() * 2, z: -70 - k * 24 - rc() * 10 });
    for (let k = 0; k < 18; k++) cheminees.push({ x: -420 + rc() * 840, y: -23 + 8 + rc() * 4, z: -260 - rc() * 330 });
    for (let k = 0; k < 14; k++) { const a = Math.PI * (0.25 + rc() * 1.1), d = 90 + rc() * 260; cheminees.push({ x: -Math.cos(a) * d - 60, y: -6 + rc() * 12 + 11, z: Math.sin(a) * d * 0.8 }); }
  }
  const PAR = 16, NFu = cheminees.length * PAR, gFu = new THREE.InstancedBufferGeometry();
  gFu.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  const fuBase = new Float32Array(NFu * 3), fuGr = new Float32Array(NFu * 4), rf = alea(o.graine + 11);
  cheminees.forEach((c, k) => { const rang = rf(), teinte = c.teinte ?? (0.35 + rf() * 0.6), force = c.force ?? (0.3 + rf() * 0.7), dec = rf();
    for (let j = 0; j < PAR; j++) { const i = k * PAR + j; fuBase.set([c.x, c.y, c.z], i * 3); fuGr.set([(j / PAR + dec) % 1, 0.04 + rang * 0.9, teinte, force], i * 4); } });
  gFu.setAttribute('aBase', new THREE.InstancedBufferAttribute(fuBase, 3)); gFu.setAttribute('aGr', new THREE.InstancedBufferAttribute(fuGr, 4)); gFu.instanceCount = NFu;
  const fumeeMat = matFumee(), mFumees = new THREE.Mesh(gFu, fumeeMat); mFumees.name = 'Fumees'; mFumees.frustumCulled = false; mFumees.renderOrder = 5; groupe.add(mFumees);

  // ── état ──
  const etat = { maree: { hauteur: MAREE.Z0, niveau: 0.5, montante: true, source: 'harmonique', yEau: o.niveauMer }, fumee: 0, activite: 1, jour: 1, mois: 1, heure: 12, vent: { kmh: 0, dir: 270, x: 0, z: 0 }, oiseaux: 0, bateauxEnMer: 0, aPied: 0, fanaux: 0 };
  let T = 0, premier = true, tCtx = 1e9, dernierNiveau = -1, parisCache = null, parisMs = -1e15;
  const lum = new THREE.Color(1, 1, 1);
  const profondeur = (x, z) => etat.maree.yEau - o.niveauMer - fond(x, z);

  function lireContexte(ctx) {
    const date = ctx.date instanceof Date ? ctx.date : new Date(ctx.date ?? Date.now()), ms = date.getTime();
    if (Math.abs(ms - parisMs) > 20000) { parisCache = heureParis(date); parisMs = ms; }
    let { mois, jour, heure } = parisCache;
    if (ctx.heure != null) heure = ctx.heure;
    if (ctx.mois != null) mois = ctx.mois; else if (ctx.date == null && SAISON_MOIS[ctx.saison]) mois = SAISON_MOIS[ctx.saison]; // la date l'emporte sur la saison
    const mt = ctx.meteo || {}, kmh = mt.ventKmh ?? mt.wind ?? 8, dir = mt.ventDir ?? mt.windDir ?? 270; // défaut : vent d'ouest, le plus fréquent
    const pluie = mt.pluie ?? mt.rain ?? 0, vis = mt.visibilite ?? mt.vis ?? 30000, temp = mt.temperature ?? mt.temp;
    let j = ctx.jour; if (j == null) j = ctx.nuit != null ? (ctx.nuit ? 0 : 1) : lisse(-6, 6, hauteurSoleil(date));
    let mar; if (ctx.maree != null) { mar = { niveau: clamp(ctx.maree, 0, 1), hauteur: MAREE.basse + clamp(ctx.maree, 0, 1) * (MAREE.haute - MAREE.basse), montante: ctx.mareeMontante ?? true, source: 'contexte' }; } else mar = etatMaree(date, o.tableMarees);
    return { date, mois, jour, heure, kmh, dir, pluie, vis, temp, j, mar };
  }

  function majBateaux(dt, c) {
    const E = mCoques.instanceMatrix.array, EV = mVoiles.instanceMatrix.array, ER = mRames.instanceMatrix.array, ES = mSillages.instanceMatrix.array, EC = mChalands.instanceMatrix.array;
    const ms = c.kmh / 3.6, wx = etat.vent.x, wz = etat.vent.z, wn = Math.hypot(wx, wz) || 1, yEau = etat.maree.yEau, nuit = c.j < 0.25;
    const saut = premier || Math.abs(c.mar.niveau - dernierNiveau) > 0.15; dernierNiveau = c.mar.niveau;
    let enMer = 0, nf = 0;
    for (const b of bateaux) {
      const actif = b.rang < etat.activite;
      // ── décision ──
      if (b.voile) {
        if (!actif && b.mode !== 'mouillage') { b.mode = 'rentre'; b.cible = b.mouillage; }
        if (actif && (b.mode === 'mouillage' || b.mode === 'rentre')) { b.mode = 'route'; b.cible = noeudAuHasard(); }
        if (nuit && actif && b.mode === 'route' && saut) { b.mode = 'peche'; b.attente = 1e6; const n = NOEUDS[(b.i * 2 + 1) % NPRES]; b.x = n.x + 60 * Math.sin(b.phase); b.z = n.z + 40 * Math.cos(b.phase * 2); }   // la nuit : quelques bateaux en pêche au fanal, immobiles
        if (!nuit && b.mode === 'peche' && b.attente > 1e5) b.attente = 20;
      } else {
        const versParc = actif && c.mar.niveau < 0.52;
        const but = versParc ? { x: b.parc.x + 8, z: b.parc.z + b.parc.lz / 2 + 7 } : (actif ? (b.mode === 'tour' ? b.cible : b.mouillage) : b.mouillage);
        if (!versParc && actif && b.mode !== 'tour' && Math.hypot(b.x - b.mouillage.x, b.z - b.mouillage.z) < 6) { b.attente -= dt; if (b.attente <= 0) { b.mode = 'tour'; b.cible = NOEUDS[5 + Math.floor(R() * 4)]; } }
        if (b.mode === 'tour' && Math.hypot(b.x - b.cible.x, b.z - b.cible.z) < 12) { b.mode = 'retour'; b.attente = 40 + R() * 90; }
        if (versParc) b.mode = 'parc';
        b.but = but;
      }
      if (saut) { // premier appel ou saut de contexte : chacun à sa place, sans traversée instantanée visible
        if (b.voile) { if (b.mode === 'rentre') { b.x = b.mouillage.x; b.z = b.mouillage.z; b.mode = 'mouillage'; } }
        else { b.x = b.but.x; b.z = b.but.z; if (b.mode !== 'parc' && actif) { const n = NOEUDS[5 + (b.i % 4)]; b.x = lerp(b.mouillage.x, n.x, 0.25 + 0.5 * b.rang); b.z = lerp(b.mouillage.z, n.z, 0.25 + 0.5 * b.rang); b.mode = 'tour'; b.cible = n; b.but = n; } }
      }
      // ── navigation ──
      const prof = profondeur(b.x, b.z); b.echoue = prof < 0.28;
      let cible = b.voile ? b.cible : b.but, vCible = 0, capVoulu = b.cap, sousVoile = false;
      const dx = cible.x - b.x, dz = cible.z - b.z, dist = Math.hypot(dx, dz);
      const arrive = dist < (b.mode === 'rentre' || !b.voile ? 5 : 45);
      if (b.voile && b.mode === 'route' && arrive) { if (R() < 0.45) { b.mode = 'peche'; b.attente = 50 + R() * 110; } else b.cible = noeudAuHasard(); }
      if (b.voile && b.mode === 'rentre' && arrive) b.mode = 'mouillage';
      if (b.mode === 'peche') { b.attente -= dt; if (b.attente <= 0) { b.mode = 'route'; b.cible = noeudAuHasard(); } }
      const enRoute = !b.echoue && !arrive && (b.mode === 'route' || b.mode === 'rentre' || !b.voile);
      if (enRoute) {
        capVoulu = Math.atan2(dx, dz);
        const auVent = Math.atan2(-wx, -wz);                 // cap qui ferait face au vent
        let ecart = tourne(capVoulu - auVent);
        sousVoile = b.voile && c.kmh >= 5 && (b.mode === 'route' || dist > 150);
        if (sousVoile) {
          const pres = 52 * RAD;                             // on ne remonte pas plus près que 52° du vent : on tire des bords
          if (Math.abs(ecart) < pres) { b.tBord -= dt; const hors = b.z > zR - 160 ? -1 : (b.z < zR - 1050 ? 1 : 0); // demi-tour avant la plage ou les crassats
            if (b.tBord <= 0 || (hors !== 0 && Math.sign(Math.cos(auVent + b.bord * pres)) === -hors)) { b.bord = -b.bord; b.tBord = 45 + R() * 70; }
            capVoulu = auVent + b.bord * pres; ecart = b.bord * pres; }
          const beta = Math.abs(ecart), rend = beta < 1.75 ? lerp(0.55, 1, lisse(0.9, 1.75, beta)) : lerp(1, 0.82, lisse(1.75, 3.14, beta));
          vCible = Math.min(3.3, 0.4 * ms * rend) * (c.kmh > 38 ? 0.85 : 1);
        } else vCible = b.voile ? 1.15 : 1.3;                // à l'aviron
      } else if (b.mode === 'peche' && !b.echoue) { vCible = 0.12; capVoulu = b.cap + 0.02 * Math.sin(T * 0.1 + b.phase); }
      const dCap = tourne(capVoulu - b.cap); b.cap += clamp(dCap, -0.35 * dt, 0.35 * dt) * (b.echoue ? 0 : 1);
      b.v += (vCible * (Math.abs(dCap) > 0.9 ? 0.35 : 1) - b.v) * Math.min(1, dt * 0.5);
      if (b.echoue) b.v = 0;
      b.x += Math.sin(b.cap) * b.v * dt; b.z += Math.cos(b.cap) * b.v * dt;
      // ── allure : voile bordée sous le vent, gîte ──
      const gx = Math.cos(b.cap), gz = -Math.sin(b.cap), sousLeVent = (wx * gx + wz * gz) >= 0 ? 1 : -1; // +1 : le vent pousse vers bâbord (+x local)
      const beta = Math.acos(clamp(-(Math.sin(b.cap) * wx + Math.cos(b.cap) * wz) / wn, -1, 1));
      const toileCible = sousVoile ? (c.kmh > 38 ? 0.78 : 1) : 0;
      b.toile += clamp(toileCible - b.toile, -dt * 0.3, dt * 0.3);
      const ouv = clamp((beta - 0.6) * 0.62, 0.1, 1.45);
      const giteCible = b.toile > 0.05 ? -sousLeVent * clamp(0.0075 * ms * ms * Math.sin(beta) * b.toile, 0, 0.3) : 0;
      b.gite += (giteCible - b.gite) * Math.min(1, dt * 0.8);
      const houle = clamp(c.kmh / 40, 0.1, 1) * (b.echoue ? 0 : 1), roul = b.gite + 0.035 * houle * Math.sin(T * 1.1 + b.phase) + (b.echoue ? 0.05 * Math.sin(b.phase * 3) : 0), tang = 0.025 * houle * Math.sin(T * 0.9 + b.phase * 2);
      const y = Math.max(yEau, o.niveauMer + fond(b.x, b.z) + 0.2) + 0.02 * houle * Math.sin(T * 1.3 + b.phase);
      ecrireM(E, b.i, b.x, y, b.z, b.cap, tang, roul, b.sx * o.echelleBateaux, b.sx * o.echelleBateaux, b.sx * o.echelleBateaux);
      // voile : matrice coque × translation au mât × rotation d'ouverture × miroir du creux
      if (b.toile > 0.02) {
        mA.fromArray(E, b.i * 16); mB.makeRotationY(-sousLeVent * ouv); mB.setPosition(0, 0.1, MAT_Z); mC.makeScale(sousLeVent, b.toile, 1); mA.multiply(mB).multiply(mC); mA.toArray(EV, b.i * 16);
      } else ecrireM(EV, b.i, 0, -9999, 0, 0, 0, 0, 0, 0, 0);
      // avirons : quatre par bateau quand il avance sans voile
      const rameCible = (!sousVoile && b.v > 0.3) ? 1 : 0; b.rame += clamp(rameCible - b.rame, -dt, dt);
      for (let k = 0; k < 4; k++) {
        const o4 = b.i * 4 + k;
        if (b.rame < 0.05) { ecrireM(ER, o4, 0, -9999, 0, 0, 0, 0, 0, 0, 0); continue; }
        const cote = k % 2 ? 1 : -1, zB = k < 2 ? -0.75 : 0.85, ph = T * 2.6 + b.phase, bal = 0.5 * Math.sin(ph), plonge = 0.2 + 0.16 * Math.cos(ph);
        mA.fromArray(E, b.i * 16); mB.makeRotationY(cote > 0 ? bal : Math.PI - bal); mC.makeRotationZ(-plonge); mB.multiply(mC); mB.setPosition(cote * 0.72, 0.55, zB); mA.multiply(mB); mA.toArray(ER, o4 * 16);
      }
      // sillage
      const sl = clamp(b.v / 2.6, 0, 1); if (sl > 0.06 && !b.echoue) ecrireM(ES, b.i, b.x - Math.sin(b.cap) * 3.4, yEau + 0.06, b.z - Math.cos(b.cap) * 3.4, b.cap, 0, 0, 0.5 + 0.5 * sl, 1, 0.25 + 0.75 * sl); else ecrireM(ES, b.i, 0, -9999, 0, 0, 0, 0, 0, 0, 0);
      // fanal : seulement la nuit, sur les bateaux en mer
      const allume = nuit && actif && !b.echoue && b.mode !== 'mouillage' ? 1 : 0; b.fanal += clamp(allume - b.fanal, -dt * 0.5, dt * 0.5);
      const hf = b.toile > 0.3 ? 3.2 : 1.5, f3 = b.i * 3;
      for (let k = 0; k < 3; k++) { const i3 = (f3 + k) * 3; posF[i3] = b.x + (k ? 0.25 * Math.sin(T * 2 + k + b.phase) : 0); posF[i3 + 1] = k === 0 ? y + hf : yEau + 0.05 - (k - 1) * 0.9; /* reflets : deux points plus faibles sous le fanal */ posF[i3 + 2] = b.z + (k ? 0.25 * Math.cos(T * 1.7 + k + b.phase) : 0); aF[(f3 + k) * 2] = b.fanal * (k === 0 ? 1 : 0.28 / k); }
      if (b.fanal > 0.5) nf++;
      if (actif && b.mode !== 'mouillage' && !b.echoue) enMer++;
    }
    // chalands : à la remorque d'une pinasse de travail, échoués près du parc à marée basse
    chalands.forEach((ch, k) => {
      const b = ch.suit, bx = b.x - Math.sin(b.cap) * 11 + Math.cos(b.cap) * 1.2, bz = b.z - Math.cos(b.cap) * 11 - Math.sin(b.cap) * 1.2;
      if (!ch.init || saut) { ch.x = bx; ch.z = bz; ch.cap = b.cap + 0.2; ch.init = true; }
      const ech = profondeur(ch.x, ch.z) < 0.22, dx = b.x - ch.x, dz = b.z - ch.z, d = Math.hypot(dx, dz);
      if (!ech && d > 11) { const a = Math.min(1, (d - 11) / d); const nx = ch.x + dx * a, nz = ch.z + dz * a; ch.v = Math.hypot(nx - ch.x, nz - ch.z) / Math.max(dt, 1e-3); ch.x = nx; ch.z = nz; ch.cap += clamp(tourne(Math.atan2(dx, dz) - ch.cap), -0.4 * dt, 0.4 * dt); } else ch.v = 0;
      const y = Math.max(yEau, o.niveauMer + fond(ch.x, ch.z) + 0.17);
      ecrireM(EC, k, ch.x, y, ch.z, ch.cap, 0, ech ? 0.03 : 0.02 * Math.sin(T + k), o.echelleBateaux, o.echelleBateaux, o.echelleBateaux);
      const sl = clamp(ch.v / 2, 0, 1); if (sl > 0.1 && !ech) ecrireM(ES, NP + k, ch.x - Math.sin(ch.cap) * 4, yEau + 0.06, ch.z - Math.cos(ch.cap) * 4, ch.cap, 0, 0, 0.7, 1, 0.2 + 0.4 * sl); else ecrireM(ES, NP + k, 0, -9999, 0, 0, 0, 0, 0, 0, 0);
    });
    for (const m of [mCoques, mVoiles, mRames, mSillages, mChalands]) m.instanceMatrix.needsUpdate = true;
    gF.attributes.position.needsUpdate = true; gF.attributes.aF.needsUpdate = true; mFanaux.visible = nf > 0 || bateaux.some((b) => b.fanal > 0.01);
    etat.bateauxEnMer = enMer; etat.fanaux = nf;
    // travailleurs à pied : de jour, par temps maniable, quand leur parc a découvert
    const EP = mPietons.instanceMatrix.array; let np = 0;
    const dehors = c.j > 0.3 && etat.activite > 0.4;
    postes.forEach((p, i) => {
      const sec = profondeur(p.x, p.z) < 0.12 && dehors && (i / postes.length) < etat.activite + 0.2;
      if (!sec) { ecrireM(EP, i, 0, -9999, 0, 0, 0, 0, 0, 0, 0); return; }
      const t = T * 0.11 + p.ph, x = p.x + Math.sin(t) * p.r, z = p.z + Math.sin(t * 0.63 + 1) * p.r * 0.6, cap = Math.atan2(Math.cos(t) * p.r, Math.cos(t * 0.63 + 1) * p.r * 0.38);
      const penche = 0.08 + 0.24 * Math.max(0, Math.sin(T * 0.5 + p.ph * 3)); // on se courbe pour ramasser
      const g = clamp(o.pixelsMinPietons * oeil.pix * Math.hypot(x - oeil.x, z - oeil.z) / 1.75, 1, 2.5);
      ecrireM(EP, i, x, o.niveauMer + fond(x, z), z, cap, penche, 0, g, g, g); np++;
    });
    mPietons.instanceMatrix.needsUpdate = true; etat.aPied = np;
    mParcs.visible = true;
  }

  function majOiseaux(dt, c) {
    const E = mOiseaux.instanceMatrix.array, yEau = etat.maree.yEau, ventX = etat.vent.x, ventZ = etat.vent.z;
    for (const v of vols) {
      const e = v.esp;
      if (v.type === 'transit') {
        if (!v.lance) { v.pause -= dt; if (v.pause > 0) { for (const b of v.b) ecrireM(E, b.i, 0, -9999, 0, 0, 0, 0, 0, 0, 0); continue; }
          v.lance = true; v.t = 0;
          if (v.sensNS) { v.x0 = -1800 + R() * 3400; v.z0 = v.sensNS < 0 ? zR - 4500 : 1500; v.cap = (v.sensNS < 0 ? 0 : Math.PI) + (R() - 0.5) * 0.35; v.long = 6200; v.y0 = o.niveauMer + v.alt; }
          else { const s = R() < 0.5 ? 1 : -1; v.x0 = s > 0 ? o.xMin : o.xMax; v.z0 = lerp(v.zMin, v.zMax, R()); v.cap = (s > 0 ? Math.PI / 2 : -Math.PI / 2) + (R() - 0.5) * 0.5; v.long = (o.xMax - o.xMin) * 1.05; v.y0 = yEau + v.alt; }
          if (v.neuf) { v.t = (0.2 + R() * 0.5) * v.long / e.v; v.neuf = false; } // à la création, le vol est déjà en route
        }
        v.t += dt; const dist = v.t * e.v; if (dist > v.long) { v.lance = false; v.pause = (v.repos || 12) + R() * (v.repos || 30); continue; }
        const cap = v.cap + 0.12 * Math.sin(v.t * 0.05), sx = Math.sin(v.cap), sz = Math.cos(v.cap), lx = v.x0 + sx * dist + Math.cos(v.cap) * 60 * Math.sin(v.t * 0.04), lz = v.z0 + sz * dist - Math.sin(v.cap) * 60 * Math.sin(v.t * 0.04), ly = v.y0 + (v.sensNS ? 6 : 3) * Math.sin(v.t * 0.21);
        v.px = lx; v.py = ly; v.pz = lz;
        const esp = e.env * (v.forme === 'V' ? 1.25 : 1.05), n = v.b.length;
        for (let k = 0; k < n; k++) {
          const b = v.b[k]; let ox, oz;
          if (v.forme === 'V') { const r = Math.ceil(k / 2), cote = k % 2 ? 1 : -1; ox = cote * r * esp * 0.95; oz = -r * esp * (cote > 0 ? 1.05 : 0.95); }
          else { ox = Math.sin(k * 0.55 + v.t * 0.08) * esp * 1.3 + (k - n / 2) * esp * 0.35; oz = -k * esp * 0.75; }
          ox += b.dx * esp * 0.7 + 0.35 * e.env * Math.sin(v.t * 0.7 + b.ph); oz += b.dz * esp * 0.7 + 0.4 * e.env * Math.sin(v.t * 0.5 + b.ph * 2);
          const oy = b.dy * e.env * 0.9 + 0.3 * e.env * Math.sin(v.t * 0.9 + b.ph * 3);
          const c2 = Math.cos(cap), s2 = Math.sin(cap);
          ecrireM(E, b.i, lx + ox * c2 + oz * s2, ly + oy, lz - ox * s2 + oz * c2, cap + 0.05 * Math.sin(v.t * 0.6 + b.ph), 0.03 * Math.sin(v.t * 0.9 + b.ph * 3), 0.06 * Math.sin(v.t * 0.7 + b.ph), b.env, b.env, b.env);
        }
      } else if (v.type === 'cercle') { // goéland qui plane en orbes, porté par le vent
        const b = v.b[0], w = e.v / v.r * v.sens; v.ph += w * dt; v.cx += ventX * dt * 0.05; v.cz += ventZ * dt * 0.05;
        if (Math.abs(v.cx) > 3000 || v.cz < zR - 900 || v.cz > 300) { v.cx = OB.x + (R() - 0.5) * 300; v.cz = OB.z - 150 - R() * 250; }
        const x = v.cx + Math.cos(v.ph) * v.r, z = v.cz + Math.sin(v.ph) * v.r, cap = Math.atan2(-Math.sin(v.ph) * v.sens, Math.cos(v.ph) * v.sens);
        const bat = Math.sin(T * 0.13 + b.ph) > 0.72 ? 0.42 : 0.07; oAnim[b.i * 4 + 2] += (bat - oAnim[b.i * 4 + 2]) * Math.min(1, dt * 2);
        { const yg = v.alt + 5 * Math.sin(T * 0.07 + b.ph); v.px = x; v.py = yg; v.pz = z; }
        ecrireM(E, b.i, x, v.py, z, cap, 0, v.sens * 0.42, b.env, b.env, b.env);
      } else if (v.type === 'erre' || v.type === 'sterne') {
        const b = v.b[0]; v.tVire -= dt; if (v.tVire <= 0) { v.tVire = 4 + R() * 9; v.vire = (R() - 0.5) * 0.5; }
        if (v.z < v.zMin) v.vire = tourne(Math.PI - v.cap) > 0 ? 0.5 : -0.5; if (v.z > v.zMax) v.vire = tourne(0 - v.cap) > 0 ? -0.5 : 0.5; // revient vers l'eau
        if (v.x < -2600) v.vire = tourne(Math.PI / 2 - v.cap) > 0 ? 0.5 : -0.5; if (v.x > 2600) v.vire = tourne(-Math.PI / 2 - v.cap) > 0 ? 0.5 : -0.5;
        let vit = e.v, tang = 0, yv = yEau + v.alt + 1.5 * Math.sin(T * 0.3 + b.ph), amp = e.amp, fr = e.batt;
        if (v.type === 'sterne') { // patrouille bec baissé, vol sur place, plongeon, remontée
          v.tEtat -= dt;
          if (v.etat === 0 && v.tEtat <= 0) { v.etat = 1; v.tEtat = 1.6 + R(); }
          else if (v.etat === 1) { vit = 0.6; amp = 0.85; fr = 5.5; v.vire = 0; if (v.tEtat <= 0) { v.etat = 2; v.tEtat = 0.75; } }
          else if (v.etat === 2) { vit = 3; tang = 1.2; amp = 0.05; yv = yEau + 0.3 + (v.alt - 0.3) * Math.pow(Math.max(0, v.tEtat / 0.75), 1.6); if (v.tEtat <= 0) { v.etat = 3; v.tEtat = 2.2; } }
          else if (v.etat === 3) { tang = -0.45; amp = 0.8; fr = 4.5; yv = yEau + 0.3 + (v.alt - 0.3) * (1 - Math.max(0, v.tEtat / 2.2)); if (v.tEtat <= 0) { v.etat = 0; v.tEtat = 8 + R() * 22; } }
          oAnim[b.i * 4 + 1] = fr;
        } else if (v.lent) amp = e.amp; else amp = Math.sin(T * 0.21 + b.ph) > 0.5 ? 0.1 : e.amp; // la mouette alterne battements et glissades
        oAnim[b.i * 4 + 2] += (amp - oAnim[b.i * 4 + 2]) * Math.min(1, dt * 3);
        v.cap += v.vire * dt; v.x += (Math.sin(v.cap) * vit + ventX * 0.08) * dt; v.z += (Math.cos(v.cap) * vit + ventZ * 0.08) * dt;
        v.px = v.x; v.py = yv; v.pz = v.z;
        ecrireM(E, b.i, v.x, yv, v.z, v.cap, tang, -v.vire * 0.9, b.env, b.env, b.env);
      } else if (v.type === 'nuee') { // bécasseaux : chaque oiseau suit le meneur avec un retard, la nuée s'étire et se retourne
        v.t += dt; const P = (t) => [v.cx + 190 * Math.sin(t * 0.21) + 70 * Math.sin(t * 0.57 + 1), yEau + 9 + 6 * Math.sin(t * 0.33) + 3 * Math.sin(t * 0.9), v.cz + 120 * Math.sin(t * 0.17 + 2) + 60 * Math.cos(t * 0.49)];
        { const a0 = P(v.t); v.px = a0[0]; v.py = a0[1]; v.pz = a0[2]; }
        v.b.forEach((b, k) => { const t = v.t - k * 0.045 - b.dx * 0.5, a = P(t), a2 = P(t + 0.25), cap = Math.atan2(a2[0] - a[0], a2[2] - a[2]);
          ecrireM(E, b.i, a[0] + b.dx * 9 + 2 * Math.sin(t * 2 + b.ph), a[1] + b.dy * 5, a[2] + b.dz * 9 + 2 * Math.cos(t * 1.7 + b.ph), cap, 0, 0.6 * Math.sin(t * 0.8), b.env, b.env, b.env); });
      }
    }
    mOiseaux.instanceMatrix.needsUpdate = true; attrAnim.needsUpdate = true;
  }

  function update(dt, ctx = {}) {
    dt = Math.min(Math.max(dt || 0, 0), 0.25); T += dt; tCtx += dt;
    const c = lireContexte(ctx);
    // marée
    const mar = c.mar; etat.maree = { hauteur: mar.hauteur, niveau: mar.niveau, montante: mar.montante, source: mar.source, yEau: o.niveauMer + (mar.hauteur - MAREE.Z0) };
    // vent : direction météorologique (d'où il vient, 0 = nord, 90 = est) → vecteur de déplacement de l'air en m/s
    const ms = c.kmh / 3.6, a = c.dir * RAD; etat.vent = { kmh: c.kmh, dir: c.dir, x: -Math.sin(a) * ms, z: Math.cos(a) * ms };
    etat.jour = c.j; etat.mois = c.mois; etat.heure = c.heure;
    // activité : pleine de jour par temps maniable ; réduite la nuit, par gros temps, pluie forte ou brume épaisse
    const temps = (c.kmh > 50 ? 0.2 : c.kmh > 38 ? 0.6 : 1) * (c.pluie > 6 ? 0.3 : c.pluie > 2 ? 0.7 : 1) * (c.vis < 400 ? 0.3 : c.vis < 1500 ? 0.65 : 1);
    etat.activite = clamp((c.j > 0.25 ? 1 : 0.3) * temps, 0, 1);
    // lumière des matériaux non éclairés (oiseaux, fumées, sillages)
    if (ctx.teinte) lum.set(ctx.teinte); else { const j = c.j, chaud = Math.sin(Math.PI * clamp(j, 0, 1)) * (j < 0.6 ? 1 : 0.4); lum.setRGB(lerp(0.05, 1, j) + 0.1 * chaud, lerp(0.065, 1, j), lerp(0.11, 1, j) - 0.12 * chaud); }
    oiseauxMat.uniforms.uLum.value.copy(lum); fumeeMat.uniforms.uLum.value.copy(lum); matSillage.color.copy(lum);
    oiseauxMat.uniforms.uT.value = T; fumeeMat.uniforms.uT.value = T; fanauxMat.uniforms.uT.value = T;
    // fumées
    const temp = c.temp ?? [7, 8, 11, 13, 17, 20, 22, 22, 19, 15, 10, 8][c.mois - 1]; // sans météo : normale mensuelle approximative
    etat.fumee = densiteFumee(temp, c.heure) * (c.pluie > 2 ? 0.8 : 1);
    fumeeMat.uniforms.uDens.value = etat.fumee; { const k = Math.min(1, 5 / Math.max(ms, 0.01)); fumeeMat.uniforms.uVent.value.set(etat.vent.x * k, etat.vent.z * k); } // panache plafonné à 5 m/s pour rester lisible mFumees.visible = etat.fumee > 0.02;
    // oiseaux : rien la nuit
    const jourOiseaux = c.j > 0.12, calme = c.kmh > 60 ? 0.3 : (c.pluie > 4 ? 0.5 : 1), marBasse = mar.niveau < 0.6, estVent = c.dir > 45 && c.dir < 135 && c.kmh > 15;
    const cle = [c.mois, passageGrues(c.mois, c.jour), marBasse, calme, estVent].join('|');
    if (cle !== cleVols) { cleVols = cle; composerVols(c.mois, c.jour, marBasse, calme, estVent); }
    mOiseaux.visible = jourOiseaux && nbOiseaux > 0; etat.oiseaux = jourOiseaux ? nbOiseaux : 0;
    majBateaux(dt, c);
    if (mOiseaux.visible) majOiseaux(dt, c);
    premier = false;
    return etat;
  }

  return {
    update, groupe, etat, fond, parcs, cheminees,
    setVisible(v) { groupe.visible = !!v; },
    // positions courantes, pour une longue-vue, une légende ou un son : bateaux, chalands, vols d'oiseaux
    reperes() { return {
      bateaux: bateaux.map((b) => ({ x: b.x, y: Math.max(etat.maree.yEau, o.niveauMer + fond(b.x, b.z)), z: b.z, voile: b.toile > 0.5, mode: b.mode, echoue: b.echoue, vitesse: b.v })),
      chalands: chalands.map((c) => ({ x: c.x, y: etat.maree.yEau, z: c.z })),
      vols: vols.filter((v) => v.px != null && (v.type !== 'transit' || v.lance)).map((v) => ({ espece: v.nom, type: v.type, effectif: v.b.length, x: v.px, y: v.py, z: v.pz })),
      parcs: parcs.map((p) => ({ x: p.x, y: o.niveauMer + fond(p.x, p.z), z: p.z, decouvert: profondeur(p.x, p.z) < 0.1 })) }; },
    get maree() { return etat.maree; },
    hauteurMaree, etatMaree: (d) => etatMaree(d, o.tableMarees),
    stats() { let appels = 0; groupe.traverse((m) => { if ((m.isMesh || m.isPoints) && m.visible) appels++; }); return { appels, triangles: tris, pinasses: NP, chalands: NC, oiseaux: etat.oiseaux, cheminees: cheminees.length, bouffees: NFu, parqueurs: postes.length }; },
    dispose() { scene.remove(groupe); groupe.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); },
  };
}
