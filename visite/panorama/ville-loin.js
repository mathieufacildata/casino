// ville-loin.js — la ville vue d'en haut : maisons générées d'après leurs emprises. Une seule matière.
// Attributs : uv (façade : travées, niveaux ; toit : mètres), aF = (genre, hasard, fenêtres). genres : 0 mur, 1 tuile, 2 ardoise, 3 uni, 4 zinc.
import * as THREE from 'three';
import { hasard } from './kit.js?v=12302226';
const c8 = (r, g, b) => [r, g, b].map((v) => Math.pow(v / 255, 2.2));
const MURS = [[214, 200, 170], [206, 178, 128], [222, 212, 190], [204, 162, 108], [196, 138, 106], [182, 166, 138], [212, 190, 150], [166, 88, 62], [182, 116, 84], [198, 192, 176], [170, 170, 156], [200, 156, 136], [186, 148, 96], [160, 98, 74]].map((c) => c8(...c));
const TUILES = [[170, 82, 46], [182, 96, 56], [152, 70, 44], [190, 112, 66], [132, 62, 42], [164, 100, 66], [142, 90, 62], [176, 86, 58]].map((c) => c8(...c)), ARDOISES = [[82, 86, 90], [94, 96, 98], [74, 77, 82]].map((c) => c8(...c)), BOIS = [[238, 232, 218], [120, 72, 48], [92, 110, 92], [214, 206, 190], [150, 60, 48]].map((c) => c8(...c));

export class Bati {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.f = []; this.i = []; }
  poly(P, col, genre, s = 0, uv = null, fen = 0) {
    const a = P[0], b = P[1], c = P[P.length - 1], k = this.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    for (let j = 0; j < P.length; j++) { this.p.push(...P[j]); this.n.push(...n); this.c.push(...col); this.u.push(...(uv ? uv[j] : [0, 0])); this.f.push(genre, s, fen); }
    for (let j = 1; j < P.length - 1; j++) this.i.push(k, k + j, k + j + 1);
  }
  rep(x, y, z, a) { const c = Math.cos(a), s = Math.sin(a); return (u, h, v) => [x + u * c - v * s, y + h, z + u * s + v * c]; } // repère de la maison -> monde
  murs(T, x0, z0, x1, z1, h0, h1, col, s, fen = 1, pas = 2.9, genre = 0) {
    const F = [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]], b = Math.max(0, h0), nv = Math.max(1, Math.round((h1 - b) / 3.1)), v0 = Math.min(0, h0) * nv / (h1 - b);
    for (const [a, q] of F) { const L = Math.hypot(q[0] - a[0], q[1] - a[1]), n = Math.max(1, Math.round(L / pas)); this.poly([T(a[0], h0, a[1]), T(q[0], h0, q[1]), T(q[0], h1, q[1]), T(a[0], h1, a[1])], col, genre, s, [[0, v0], [n, v0], [n, nv], [0, nv]], fen && L > 1.8 ? 1 : 0); }
  }
  toit2(T, x0, z0, x1, z1, h, f, d, col, g, s, mur, sens = 0) { // deux pans ; faîte suivant x (sens 0) ou z (sens 1)
    const inv = !!sens, U = inv ? (u, y, v) => T(v, y, u) : T; if (inv) [x0, z0, x1, z1] = [z0, x0, z1, x1];
    const m = (z0 + z1) / 2, w = (z1 - z0) / 2, b = h - f * d / w, L = Math.hypot(w + d, f + h - b), uv = [[x0 - d, 0], [x1 + d, 0], [x1 + d, L], [x0 - d, L]];
    const P = (A, c, k, q) => this.poly(inv ? [...A].reverse() : A, c, k, s, q && (inv ? [...q].reverse() : q));
    P([U(x0 - d, b, z1 + d), U(x1 + d, b, z1 + d), U(x1 + d, h + f, m), U(x0 - d, h + f, m)], col, g, uv);
    P([U(x1 + d, b, z0 - d), U(x0 - d, b, z0 - d), U(x0 - d, h + f, m), U(x1 + d, h + f, m)], col, g, uv);
    if (mur) { P([U(x1, h, z1), U(x1, h, z0), U(x1, h + f, m)], mur, 3); P([U(x0, h, z0), U(x0, h, z1), U(x0, h + f, m)], mur, 3); }
  }
  toit4(T, x0, z0, x1, z1, h, f, d, col, g, s) { // quatre pans
    x0 -= d; x1 += d; z0 -= d; z1 += d; const w = Math.min(x1 - x0, z1 - z0) / 2, lx = x1 - x0 >= z1 - z0, m = (z0 + z1) / 2, q = (x0 + x1) / 2, y = h - .12, L = Math.hypot(w, f), e = w * .95;
    const A = lx ? T(x0 + e, h + f, m) : T(q, h + f, z0 + e), C = lx ? T(x1 - e, h + f, m) : T(q, h + f, z1 - e), U = (l) => [[0, 0], [l, 0], [l - w, L], [w, L]], K = (l) => [[0, 0], [l, 0], [l / 2, L]], a = T(x0, y, z1), b = T(x1, y, z1), c = T(x1, y, z0), o = T(x0, y, z0);
    if (lx) { this.poly([a, b, C, A], col, g, s, U(x1 - x0)); this.poly([c, o, A, C], col, g, s, U(x1 - x0)); this.poly([b, c, C], col, g, s, K(z1 - z0)); this.poly([o, a, A], col, g, s, K(z1 - z0)); }
    else { this.poly([b, c, A, C], col, g, s, U(z1 - z0)); this.poly([o, a, C, A], col, g, s, U(z1 - z0)); this.poly([a, b, C], col, g, s, K(x1 - x0)); this.poly([c, o, A], col, g, s, K(x1 - x0)); }
  }
  bloc(T, x0, z0, x1, z1, h0, h1, col, g = 3, s = 0, sans = false) { this.murs(T, x0, z0, x1, z1, h0, h1, col, s, 0, 2.9, g); if (!sans) this.poly([T(x0, h1, z1), T(x1, h1, z1), T(x1, h1, z0), T(x0, h1, z0)], col, g, s); }
  cone(T, x, z, r, h0, h1, col, g, n = 8, r1 = 0) { for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832, p = (t, q, h) => T(x + q * Math.cos(t), h, z + q * Math.sin(t)); this.poly(r1 ? [p(b, r, h0), p(a, r, h0), p(a, r1, h1), p(b, r1, h1)] : [p(b, r, h0), p(a, r, h0), T(x, h1, z)], col, g); } }
  geometrie() {
    const g = new THREE.BufferGeometry(), o8 = (A, f) => { const t = new Uint8Array(A.length); for (let i = 0; i < t.length; i++) t[i] = f(A[i]); return t; }, n8 = new Int8Array(this.n.length); for (let i = 0; i < n8.length; i++) n8[i] = Math.round(this.n[i] * 127);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(o8(this.c, (v) => Math.min(255, Math.round(Math.sqrt(Math.max(0, v)) * 255))), 3, true)); // racine carrée, remise au carré dans la matière
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(this.f), 3)); return g;
  }
}

// Une maison à la finesse voulue : 0 près, 1 moyen, 2 silhouette.
function maison(b, m, niv, cheminees) {
  const [x, z, y, hx, hz, a, h, , sorte] = m, r = hasard(Math.round(x * 71 + z * 1319)), villa = sorte === 1, s = r(), T = b.rep(x, y, z, a), mur = MURS[(r() * 14) | 0].map((v) => v * (.88 + .2 * r())), ard = r() < (villa ? .26 : .05), g = ard ? 2 : 1, te = (ard ? ARDOISES : TUILES)[(r() * (ard ? 3 : 8)) | 0].map((v) => v * (.82 + .34 * r())), bois = BOIS[(r() * 5) | 0], quatre = r() < (villa ? .3 : .42), petit = hx * hz < 12, f = Math.min(villa ? 4.6 : 3.2, hz * (villa ? .62 : .42) * (.85 + .3 * r())), d = niv === 2 ? .35 : villa ? .75 : .4;
  // les tirages sont faits avant tout test de finesse : la maison garde la même forme d'un niveau à l'autre
  const tc = r(), tu = r(), th = r(), tf = r(), td = r(), n2 = r(), n3 = r(), ch = [0, 1, 2].map(() => [r(), r(), r()]), tg = r(), ts = r(), tl = r(), tL = r(), tp = r(), hc = h + f;
  b.murs(T, -hx, -hz, hx, hz, -2.2, h, mur, s); if (quatre) b.toit4(T, -hx, -hz, hx, hz, h, f, d, te, g, s); else b.toit2(T, -hx, -hz, hx, hz, h, f, d, te, g, s, mur);
  if (niv < 2 && villa && !petit && hx > 4 && tc < .75) { const cu = (tu - .5) * hx * .8, cw = Math.min(hx * .42, 2.6), la = hz + 1.1, h2 = h + (th < .4 ? 1.6 : .2), f2 = cw * (.75 + .3 * tf);
    for (const e of td < .5 ? [1] : [1, -1]) { b.murs(T, cu - cw, e > 0 ? hz - .1 : -la, cu + cw, e > 0 ? la : .1 - hz, -2.2, h2, mur, s, 1, 2.3); b.toit2(T, cu - cw, e > 0 ? -.4 : -la, cu + cw, e > 0 ? la : .4, h2, f2, d * .9, te, g, s, mur, 1); } }
  const nc = petit ? 0 : 1 + (n2 < .5) + (villa && n3 < .4);
  for (let k = 0; k < nc; k++) { const u = [-1, 1, .1][k] * hx * (quatre ? .45 : .72), v = (ch[k][0] - .5) * hz * .5, top = hc + .7 + ch[k][1] * .7; if (niv < 2 || k === 0) b.bloc(T, u - .38, v - .28, u + .38, v + .28, h + .1, top, c8(188, 120, 92), 3, s); if (cheminees && ch[k][2] < .35) { const p = T(u, top, v); cheminees.push({ x: p[0], y: p[1], z: p[2] }); } }
  if (niv < 2 && villa && !petit) { const lz = hz + d, yb = quatre ? h - .12 : h - f * d / hz, q = (A, c = bois) => { b.poly(A, c, 3, s); b.poly([...A].reverse(), c, 3, s); };
    for (const e of [1, -1]) q([T(-hx - d, yb - .38, e * lz), T(hx + d, yb - .38, e * lz), T(hx + d, yb + .03, e * lz), T(-hx - d, yb + .03, e * lz)]); // lambrequin
    if (h > 5 && tg < .8) { const e = ts < .5 ? 1 : -1, y1 = 3.1, p0 = e * hz, p1 = e * (hz + 1.7), u0 = -hx * (.3 + .7 * tl), u1 = hx; q([T(u0, y1, p0), T(u1, y1, p0), T(u1, y1, p1), T(u0, y1, p1)]); q([T(u0, y1 + .1, p1), T(u1, y1 + .1, p1), T(u1, y1 + 1, p1), T(u0, y1 + 1, p1)], bois.map((v) => v * .8)); // galerie
      if (niv === 0) { q([T(u0, y1 + 2.9, p1), T(u1, y1 + 2.9, p1), T(u1, y1 + 3.3, p0), T(u0, y1 + 3.3, p0)], te.map((v) => v * .9)); const n = Math.max(2, Math.round((u1 - u0) / 2.4)); for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n; b.bloc(T, u - .07, p1 - .07, u + .07, p1 + .07, -1, y1 + 2.9, bois, 3, s, true); } } } }
  if (niv === 0 && !villa && h > 5) b.bloc(T, -hx - .06, hz, hx + .06, hz + .12, 3.3, 3.5, mur.map((v) => v * 1.1), 3, s);
  if (niv === 0 && !quatre && f > 1.6 && tL < .6) for (const e of [1, -1]) { const u = (tp - .5) * hx, v0 = e > 0 ? hz * .25 : -hz * .8, v1 = e > 0 ? hz * .8 : -hz * .25; b.murs(T, u - .6, v0, u + .6, v1, h + .1, h + f * .72, mur, s, 1, 1.2); b.toit2(T, u - .6, e > 0 ? 0 : -hz * .8, u + .6, e > 0 ? hz * .8 : 0, h + f * .72, .5, .15, te, g, s, mur, 1); } // lucarnes
}

export const BRUIT = 'float vl_h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y);} float vl_b(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(vl_h(i),vl_h(i+vec2(1,0)),f.x),mix(vl_h(i+vec2(0,1)),vl_h(i+vec2(1,1)),f.x),f.y);}\n';
export const BRUME = 'uniform vec3 uBr; uniform float uBd; vec3 vl_brume(vec3 c, float d){ return mix(c, uBr, 1. - exp(-pow(d / uBd, 1.25))); }\n';
export function matiereVille(U) {
  const m = new THREE.MeshStandardMaterial({ name: 'Ville_lointaine', vertexColors: true, roughness: .9, metalness: 0, envMapIntensity: .55 });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec3 aF; varying vec3 vF; varying vec2 vU; varying vec3 vPm;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = aF; vU = uv; vPm = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = 'varying vec3 vF; varying vec2 vU; varying vec3 vPm; uniform float uNuit; float vit_ = 0.; float bri_ = .9;\n' + BRUIT + BRUME + sh.fragmentShader.replace('#include <color_fragment>', `diffuseColor.rgb = vColor * vColor; { float g = floor(vF.x + .5), s = vF.y;
      if (g < .5) { diffuseColor.rgb *= .84 + .26 * vl_b(vec2(vPm.x + vPm.z, vPm.y * .6) * .35); diffuseColor.rgb *= mix(.72, 1., smoothstep(-.1, .35, vU.y));
        if (vF.z > .5 && vU.y > 0.) { vec2 q = fract(vU), c = floor(vU), w = fwidth(vU) * .7 + .004; float r = vl_h(c + s * 57.), po = step(c.y, .5) * step(.66, r); vec2 b0 = vec2(.32, po > .5 ? .0 : .24), b1 = vec2(.68, .80), e = smoothstep(b0 - w, b0 + w, q) * (1. - smoothstep(b1 - w, b1 + w, q)); float f = e.x * e.y;
          float vo = (smoothstep(.13 - w.x, .13 + w.x, q.x) * (1. - smoothstep(.87 - w.x, .87 + w.x, q.x)) - e.x) * e.y * step(po, .5); vec2 k0 = b0 - vec2(.05, .04), k1 = b1 + .05, k = smoothstep(k0 - w, k0 + w, q) * (1. - smoothstep(k1 - w, k1 + w, q));
          vec3 volet = s < .3 ? vec3(.16, .25, .19) : s < .55 ? vec3(.42, .43, .40) : s < .75 ? vec3(.22, .28, .34) : s < .9 ? vec3(.30, .14, .09) : vec3(.55, .52, .44); float ferme = step(.80, vl_h(c * 1.7 + s * 31.));
          diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(.62), diffuseColor.rgb * 1.18), k.x * k.y * .7); diffuseColor.rgb = mix(diffuseColor.rgb, volet, clamp(vo, 0., 1.) * .9);
          vec3 v = mix(vec3(.030, .036, .042), vec3(.30, .28, .24), .4 * step(q.y, .5) * vl_h(c + 3.)); v = mix(v, vec3(.55), .7 * (1. - smoothstep(0., .02 + w.x, abs(q.x - .5)))); diffuseColor.rgb = mix(diffuseColor.rgb, mix(v, volet, max(ferme, po * .8)), f); vit_ = f * (1. - ferme) * (1. - po); bri_ = mix(.9, .25, vit_); } }
      else if (g < 1.5) { float n = vl_b(vPm.xz * .55 + s * 9.), n2 = vl_b(vU * vec2(4.6, 2.6)), o = 1. - clamp(fwidth(vU.x) * 3.2, 0., 1.), l = abs(fract(vU.x * 4.6) - .5), p = fract(vU.y * 2.9); diffuseColor.rgb *= .74 + .36 * n + .26 * (n2 - .5); diffuseColor.rgb *= mix(1., .66 + .62 * l + .16 * smoothstep(0., .2, p), o); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .13, .085), .42 * smoothstep(.55, .9, vl_b(vPm.xz * .23 + 5.))); }
      else if (g < 2.5) { float o = 1. - clamp(fwidth(vU.y) * 4., 0., 1.); diffuseColor.rgb *= .80 + .22 * vl_b(vPm.xz * .4) + .22 * (vl_b(vU * vec2(5., 7.) + s * 40.) - .5); diffuseColor.rgb *= mix(1., .80 + .25 * smoothstep(0., .25, fract(vU.y * 4.5)), o); bri_ = .88; diffuseColor.rgb *= vec3(.88, .84, .74); }
      else if (g < 3.5) diffuseColor.rgb *= .9 + .16 * vl_b(vPm.xy * 1.3 + vPm.z); else { diffuseColor.rgb *= .82 + .3 * vl_b(vPm.xz * .5); bri_ = .5; } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bri_;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vit_ * uNuit * vec3(2.2, 1.3, .55) * step(.45, vl_h(floor(vU) + vF.y * 13.));').replace('#include <opaque_fragment>', 'outgoingLight = vl_brume(outgoingLight, length(vPm - cameraPosition));\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'ville-loin'; return m;
}

// Secteurs de 420 m : un maillage par secteur, index recomposé quand le visiteur se déplace de plus de 8 m.
export function creerVilleLoin({ D, U, q, exclure, zoneRue, zoneFront, monuments }) {
  const G = new THREE.Group(); G.name = 'Ville_lointaine'; const mat = matiereVille(U), T = 420, S = new Map(), cheminees = [], reg = q === 'bas' ? [-1, 240] : [150, 520]; let exclues = 0;
  const secteur = (cl) => { if (!S.has(cl)) S.set(cl, { cl, L: [], b: new Bati(), k: 0 }); return S.get(cl); };
  // rues de traverse du lot « rue » et du front de mer : leur tracé, droit, diffère un peu de l'axe réel ; on laisse le passage libre près de l'axe
  const genante = (m) => Math.abs(m[0]) < 130 && [-150, -262.4, -342, -403.5].some((z) => Math.abs(m[1] - z) < 5.5 + Math.max(m[4], Math.abs(Math.sin(m[5])) * m[3]));
  for (const m of D.maisons) { if (m[9] && exclure.has(m[9])) { exclues++; continue; } if (genante(m)) continue; const s = secteur(zoneRue(m[0], m[1]) ? 'rue' : zoneFront(m[0], m[1]) ? 'front' : Math.floor(m[0] / T) + '_' + Math.floor(m[1] / T)), o = { x: m[0], z: m[1], r: Math.hypot(m[3], m[4]), l: -1, n: [null, null, null] };
    for (let n = reg[0] < 0 ? 1 : 0; n < 3; n++) { const a = s.b.i.length; maison(s.b, m, n, n === 2 ? cheminees : null); o.n[n] = [a, s.b.i.length]; } s.L.push(o); }
  for (const [cl, f] of monuments) { const s = secteur(cl), a = s.b.i.length, c = f(s.b), e = [a, s.b.i.length]; s.L.push({ x: c[0], z: c[1], r: 0, l: -1, n: [e, e, e] }); }
  for (const s of S.values()) { const g = s.b.geometrie(); s.src = new Uint32Array(s.b.i); s.b = null; const mx = s.L.reduce((t, o) => t + Math.max(...o.n.map((e) => (e ? e[1] - e[0] : 0))), 0); g.setIndex(new THREE.BufferAttribute(new Uint32Array(mx), 1)); g.index.setUsage(THREE.DynamicDrawUsage); g.computeBoundingSphere(); s.o = new THREE.Mesh(g, mat); s.o.name = 'Ville_loin_' + s.cl; G.add(s.o); }
  const pos = new THREE.Vector3(1e9, 0, 0), R = { groupe: G, mat, secteurs: S, cheminees, exclues, tri: 0 };
  R.maj = (p) => { if (pos.distanceToSquared(p) < 64) return; pos.copy(p); R.tri = 0;
    for (const s of S.values()) { let ch = false; for (const o of s.L) { const d = Math.hypot(o.x - p.x, o.z - p.z) - o.r, l = d < reg[0] && reg[0] > 0 ? 0 : d < reg[1] * (o.l === 1 ? 1.08 : 1) ? 1 : 2; if (l !== o.l) { o.l = l; ch = true; } }
      if (ch) { const g = s.o.geometry, A = g.index.array; let k = 0; for (const o of s.L) { const e = o.n[o.l]; A.set(s.src.subarray(e[0], e[1]), k); k += e[1] - e[0]; } g.setDrawRange(0, k); g.index.needsUpdate = true; s.k = k; } R.tri += s.k / 3; } };
  return R;
}
