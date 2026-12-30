// kit.js — fabrique de maillages : triangles à normale franche, réunis par matière. Aucune dépendance que three.
import * as THREE from 'three';
export class Maille {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; this.t = [1, 1, 1]; }
  teinte(r, g, b) { this.t = [r, g, b]; return this; }
  // polygone plan convexe, sommets dans l'ordre direct vu de l'extérieur ; uv facultatif
  poly(P, uv = null, nr = null) { const a = P[0], b = P[1], c = P[P.length - 1], k = this.p.length / 3; let n = nr;
    if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l); }
    for (let j = 0; j < P.length; j++) { this.p.push(...P[j]); this.n.push(...n); this.c.push(...this.t); this.u.push(...(uv ? uv[j] : [0, 0])); } for (let j = 1; j < P.length - 1; j++) this.i.push(k, k + j, k + j + 1); return this; }
  // barre de section rectangulaire ou polygonale entre deux points
  barre(a, b, r, cotes = 4, bouts = false, larg = r, tour = Math.PI / 4) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, w = d.map((v) => v / L); let h = Math.abs(w[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]; let s = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]]; const ls = Math.hypot(...s); s = s.map((v) => v / ls); const t = [s[1] * w[2] - s[2] * w[1], s[2] * w[0] - s[0] * w[2], s[0] * w[1] - s[1] * w[0]];
    const A = [], B = [], N = []; for (let k = 0; k < cotes; k++) { const an = tour + k * 2 * Math.PI / cotes, x = Math.cos(an) * larg, y = Math.sin(an) * r; A.push(a.map((v, q) => v + s[q] * x + t[q] * y)); B.push(b.map((v, q) => v + s[q] * x + t[q] * y)); N.push(s.map((v, q) => v * Math.cos(an) + t[q] * Math.sin(an))); }
    for (let k = 0; k < cotes; k++) { const m = (k + 1) % cotes, e = 2 * r * Math.sin(Math.PI / cotes); const nq = cotes > 5 ? null : null; this.poly([A[k], B[k], B[m], A[m]], [[0, 0], [L, 0], [L, e], [0, e]], nq); if (cotes > 5) { const q = this.n.length - 12; [N[k], N[k], N[m], N[m]].forEach((v, j) => { for (let z = 0; z < 3; z++) this.n[q + j * 3 + z] = v[z]; }); } }
    if (bouts) { this.poly([...A], null); this.poly([...B].reverse(), null); } return this; }
  // boîte orientée : centre, demi-dimensions, angle autour de y ; faces : 'dessus','dessous','cotes'
  boite(cx, cy, cz, hx, hy, hz, a = 0, sans = '') { const c = Math.cos(a), s = Math.sin(a), P = (x, y, z) => [cx + x * hx * c - z * hz * s, cy + y * hy, cz + x * hx * s + z * hz * c], U = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
    this.poly([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], U(2 * hx, 2 * hy)); this.poly([P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)], U(2 * hx, 2 * hy)); this.poly([P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1)], U(2 * hz, 2 * hy)); this.poly([P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)], U(2 * hz, 2 * hy));
    if (!sans.includes('h')) this.poly([P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], U(2 * hx, 2 * hz)); if (!sans.includes('b')) this.poly([P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], U(2 * hx, 2 * hz)); return this; }
  get triangles() { return this.i.length / 3; }
  geometrie() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n.map((v) => Math.round(v * 127))), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c.map((v) => Math.max(0, Math.min(255, Math.round(v * 255))))), 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); const nv = this.p.length / 3; g.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(this.i) : new Uint32Array(this.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
// Hasard reproductible (mulberry32)
export const hasard = (g) => () => { g |= 0; g = g + 0x6D2B79F5 | 0; let t = Math.imul(g ^ g >>> 15, 1 | g); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
