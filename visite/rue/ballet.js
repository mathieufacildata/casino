// ballet.js — qui va où, qui parle à qui. JavaScript pur (ni three.js ni page) : la même logique tourne dans la page et dans le testeur Node.
// Repère de la portion : t = est (+) / ouest (-), s = nord ; mètres. Cap (yaw) : 0 = vers le sud (+Z de three), PI/2 = vers l'est.
// Gens et métiers : sources dans ville-1900/vie-de-rue.md ; les rencontres elles-mêmes sont des évocations.
const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI));
import { dz } from './pente.js?v=01020014';
const cap = (dt, ds) => Math.atan2(dt, -ds);
export const DC = 3.1, SUD = -90, NORD = 106;
export const sol = (t, s) => solPlat(t, s) + dz(t, s);
function solPlat(t, s) { // altitude du sol : chaussée bombée, trottoirs
  const a = Math.abs(t), rue = (x) => -0.13 + 0.10 * Math.max(0, 1 - (x / 2.75) ** 2), k = clamp((a - DC + 0.10) / 0.22, 0, 1), e = k * k * (3 - 2 * k), tr = -0.02;
  if (s > -6.4 && s < 5.0 && a > DC) { const m = Math.min(s + 6.4, 5.0 - s), q = clamp((1.7 - m) / 0.2 + 0.5, 0, 1); return -0.15 + (-0.028 + 0.15) * q; }
  return rue(a) * (1 - e) + tr * e; }
export function grille(j) { const b = typeof atob === 'function' ? Uint8Array.from(atob(j.b64), (c) => c.charCodeAt(0)) : Buffer.from(j.b64, 'base64');
  return (t, s) => { const i = Math.floor((t - j.t0) / j.pas), k = Math.floor((s - j.s0) / j.pas); if (i < 0 || k < 0 || i >= j.nt || k >= j.ns) return s < j.s0 || s > j.s0 + j.ns * j.pas; const n = k * j.nt + i; return (b[n >> 3] >> (7 - (n & 7)) & 1) === 1; }; }

// ---- distribution ------------------------------------------------------------------------------------------------------------------------
// étapes : va [points], ici (secondes, geste, vers), rdv (nom, secondes) : on attend l'autre puis on se parle ; cache : sorti du champ, revient ailleurs.
const G = (nom, genre, v, etapes, o = {}) => Object.assign({ nom, genre, v, etapes }, o);
export const TROUPE = [
  G('facteur', 'h', 1.28, [{ va: [[4.1, 104], [4.1, 45], [4.12, 34.8]] }, { ici: 5, geste: 'Attente', vers: [6, 34.8] }, { va: [[4.05, 30], [4.05, 23.4]] }, { ici: 4, geste: 'Attente', vers: [6, 21.6] }, { va: [[4.0, 19], [3.7, 16], [4.05, 13.4]] }, { ici: 5, geste: 'Attente', vers: [6, 13.4] },
    { va: [[4.0, 11], [2.6, 7.5], [-1, 6], [-2.55, 9], [-2.6, 15.5], [-3.05, 19.2]] }, { rdv: 'courrier', s: 11 }, { va: [[-2.7, 24], [-3.9, 27.5], [-4.05, 34.2]] }, { ici: 4, geste: 'Attente', vers: [-6, 34.2] }, { va: [[-4.0, 38], [-3.7, 45], [-4.0, 52], [-4.0, 104]] }, { cache: 5 }], { sac: true, depart: 0.02 }),
  G('fleuriste', 'f', 0.8, [{ hote: ['fleurs', 'courrier'], vers: [[0, 20], [0, 28], [-3.6, 22], [0, 12]] }], { pos: [-4.1, 19.95] }),
  G('boucher', 'h', 0.9, [{ hote: ['viande'], vers: [[2, 8], [-3, 4], [12, 2]] }], { pos: [5.75, -3.55] }),
  G('epicier', 'h', 0.9, [{ hote: ['pain'], vers: [[2, 38], [2, 52], [-3, 30]], duree: 22 }, { va: [[-3.9, 47.2]] }, { ici: 5, geste: 'Attente', vers: [-6, 48] }, { va: [[-3.95, 45.4]] }], { pos: [-3.95, 45.4] }),
  G('boulanger', 'h', 1.22, [{ va: [[-4.0, 104], [-3.9, 56], [-3.4, 48.2], [-3.05, 45.9]] }, { rdv: 'pain', s: 13 }, { va: [[-3.3, 40], [-3.0, 33], [-2.4, 26], [-2.35, 8], [-2.5, -10], [-2.5, -36], [-2.5, -70], [-2.5, -77.5], [-15, -80]] }, { cache: 6 }, { va: [[15, -80], [2.45, -77.5], [2.45, -70], [2.45, -36], [2.5, -10], [2.5, 6], [2.55, 24], [2.2, 36], [2.5, 48], [2.6, 104]] }, { cache: 8 }], { depart: 0.30, panier: 'pain' }),
  G('dame_jeune', 'f', 0.98, [{ va: [[-15, -80], [-2.3, -77.5], [-2.3, -70], [-2.3, -36], [-2.3, -12], [-2.35, 6], [-2.3, 18], [-1.75, 25.2]] }, { rdv: 'rencontre', s: 20 }, { va: [[-2.2, 30], [-2.35, 44], [-2.35, 104]] }, { cache: 5 }, { va: [[3.72, 104], [3.72, 50], [3.7, 32], [3.7, 22], [3.72, 9], [2.6, 3], [2.25, -8], [2.25, -36], [2.25, -70], [2.25, -77.5], [15, -80]] }, { cache: 7 }], { ombrelle: true, depart: 0.19, teinte: '#cfa695' }),
  G('monsieur_canotier', 'h', 0.98, [], { suit: 'dame_jeune', lat: 0.62, av: 0.03, canne: true, rdv: true }),
  G('medecin', 'h', 1.15, [{ va: [[21, 4.0], [9, 4.05], [4.0, 5.0], [3.7, 10], [3.6, 14.5], [3.8, 17.0]] }, { rdv: 'ordonnance', s: 15 }, { va: [[3.0, 18.5], [0.6, 22.5], [-0.6, 25.7]] }, { rdv: 'rencontre', s: 20 }, { va: [[0.8, 30], [2.4, 40], [2.6, 104]] }, { cache: 6 }], { canne: true, depart: 0.10, chapeau: 'melon' }),
  G('vieille_dame_noir', 'f', 0.62, [{ va: [[4.1, 52], [4.1, 40], [4.05, 26], [4.05, 19.0], [4.15, 18.2]] }, { rdv: 'ordonnance', s: 15 }, { va: [[4.0, 11], [4.0, 6], [5.5, 4.0], [21, 4.0]] }, { cache: 3 }], { canne: true, depart: 0.45, chapeau: 'capote' }),
  G('bonne_enfants', 'f', 0.86, [{ va: [[-2.5, 104], [-2.6, 42], [-2.5, 28], [-2.75, 20.7]] }, { rdv: 'fleurs', s: 16 }, { va: [[-2.4, 16], [-2.45, 6], [-2.4, -8], [-2.4, -36], [-2.4, -70], [-2.4, -77.5], [-15, -80]] }, { cache: 5 }, { va: [[15, -80], [2.6, -77.5], [2.6, -70], [2.6, -36], [2.5, -9], [2.5, 4], [2.6, 20], [3.75, 27], [3.8, 60], [3.8, 104]] }, { cache: 4 }], { depart: 0.27, chapeau: 'bonnet' }),
  G('garcon_marin', 'h', 0.86, [], { suit: 'bonne_enfants', lat: 0.10, av: 0.80, enfant: true }), G('fillette', 'f', 0.86, [], { suit: 'bonne_enfants', lat: -0.50, av: 0.05, enfant: true }),
  G('ostreiculteur', 'h', 1.05, [{ va: [[15, -80], [1.9, -77.5], [1.9, -70], [1.9, -36], [1.6, -12], [-0.6, 2.5], [-2.35, 8.2]] }, { rdv: 'huitres', s: 15 }, { va: [[-2.4, 14], [-2.5, 22], [-2.6, 40], [-2.6, 104]] }, { cache: 8 }, { va: [[3.9, 104], [3.85, 47], [3.85, 32], [2.5, 24], [2.5, 8], [2.4, -10], [2.4, -36], [2.4, -70], [2.4, -77.5], [15, -80]] }, { cache: 6 }], { panier: 'huitres', depart: 0.12 }),
  G('parqueuse', 'f', 1.05, [], { suit: 'ostreiculteur', lat: -0.66, av: -0.25 }),
  G('garcon_cafe', 'h', 0.95, [{ hote: ['huitres'], vers: [[0, 14], [0, 4], [-4.3, 9.6], [0, 24]], duree: 26 }, { va: [[-2.95, 14], [-3.35, 16.9]] }, { ici: 6, geste: 'Attente', vers: [-6, 17.5] }, { va: [[-2.95, 14], [-3.0, 9.6]] }], { pos: [-3.0, 9.6], plateau: true }),
  G('dame_mure', 'f', 0.92, [{ va: [[15, -80], [4.05, -77.5], [4.05, -70], [4.05, -36], [4.05, -12], [4.1, -6.0], [4.5, -3.35]] }, { rdv: 'viande', s: 14 }, { va: [[3.4, -1.5], [3.0, 3.5], [3.75, 7], [3.7, 20], [3.75, 33], [3.8, 48], [3.9, 104]] }, { cache: 6 }, { va: [[-3.9, 104], [-3.3, 52], [-3.2, 40], [-3.4, 30], [-1.5, 22], [-1.6, 4], [-2.6, -9], [-3.95, -14], [-3.95, -36], [-3.95, -70], [-3.95, -77.5], [-15, -80]] }, { cache: 5 }], { panier: 'marche', depart: 0.14 }),
  // renfort (évocation) : mêmes modèles, autres vêtements ; présents dès le premier regard au départ du cours Lamarque
  G('causeur_a', 'h', 0.9, [{ ici: 13, geste: 'Discute', vers: [2.5, 24.0] }, { ici: 8, geste: 'Attente', vers: [2.5, 24.0] }, { ici: 5, geste: 'Rit', vers: [2.5, 24.0] }], { modele: 'medecin', c: '#5a4a3a', pos: [2.42, 25.0], chapeau: 'melon' }),
  G('causeur_b', 'h', 0.9, [{ ici: 8, geste: 'Attente', vers: [2.42, 25.0] }, { ici: 13, geste: 'Discute', vers: [2.42, 25.0] }, { ici: 6, geste: 'Attente', vers: [0, 14] }], { modele: 'monsieur_canotier', c: '#8c8473', pos: [2.5, 24.0] }),
  G('dame_grise', 'f', 0.9, [{ va: [[-15, -80], [-2.4, -77.5], [-2.4, -70], [-2.4, -36], [-2.35, -6], [-2.4, 14], [-2.45, 34], [-2.5, 104]] }, { cache: 6 }, { va: [[-2.5, 104], [-2.35, 38], [-2.4, 12], [-2.4, -36], [-2.4, -70], [-2.4, -77.5], [-15, -80]] }, { cache: 5 }], { modele: 'dame_jeune', c: '#7d7c80', depart: 0.36 }),
  G('commis', 'h', 1.25, [{ va: [[3.95, 28.6], [2.4, 21.5], [0.2, 19.5], [-2.5, 17.4]] }, { ici: 6, geste: 'Attente', vers: [-6, 17.4] }, { va: [[-2.5, 17.4], [0, 13.6], [2.5, 12.4], [3.95, 11.6]] }, { ici: 7, geste: 'Attente', vers: [6, 11.6] }, { va: [[3.95, 11.6], [3.9, 19], [3.95, 28.6]] }, { ici: 5, geste: 'Attente', vers: [6, 28.6] }], { modele: 'epicier', c: '#5d5348', pos: [3.95, 28.6] }),
  G('ouvrier', 'h', 1.2, [{ va: [[2.5, 104], [2.45, 46], [2.35, 12], [2.45, -8], [2.45, -36], [2.45, -70], [2.45, -77.5], [15, -80]] }, { cache: 6 }, { va: [[-15, -80], [-2.5, -77.5], [-2.5, -70], [-2.5, -36], [-2.4, -4], [-2.4, 20], [-2.5, 104]] }, { cache: 6 }], { modele: 'ostreiculteur', c: '#4d5560', depart: 0.22 }),
  G('gamin', 'h', 0.95, [{ va: [[0.0, 14.5], [-0.3, 9], [0.4, 3]] }, { ici: 4, geste: 'Attente', vers: [0, 14] }, { va: [[0.4, 3], [0.8, 9], [0.0, 14.5]] }, { ici: 5, geste: 'Rit', vers: [-2, 20] }], { modele: 'garcon_marin', c: '#6b5f50', pos: [0.0, 14.5], enfant: true, tete: true }),
  G('officier', 'h', 0, [], { assis: [-4.34, 10.24], vers: [-4.34, 9], geste: 'Assis_discute' }), G('curiste', 'h', 0, [], { assis: [-4.34, 8.96], vers: [-4.34, 10.2], geste: 'Assis_cafe' }),
];
// Voiture de louage : un aller et retour, au pas (0,73 m/s) puis au petit trot hors du champ.
export const VOITURE = { v: 1.05, boucle: [{ voie: 1.0, de: -138, a: 84 }, { voie: -1.0, de: 84, a: -138 }], long: 2.6, large: 0.74 };
/** Place réelle de la voiture : au sud de s = -77 elle tourne dans le cours Tartas (ouest) au lieu de traverser le bas de la rue, où jouent les enfants. */
export function poseVoiture(V, recul = 0) { const s = V.s - recul * V.sens, sud = V.sens < 0, deb = sud ? -77 : -79, q = deb - s; if (q <= 0) return { t: V.voie, s, a: sud ? 0 : Math.PI }; const R = 3, arc = R * Math.PI / 2, a = Math.min(q, arc) / R, x = Math.max(0, q - arc), cx = sud ? -4 : -2, t = cx + R * Math.cos(a) - x, y = deb - R * Math.sin(a); return { t, s: y, a: sud ? -a : Math.PI - a }; }

// ---- moteur ------------------------------------------------------------------------------------------------------------------------------
function lisser(pts, libre) { // courbe de Catmull-Rom centripète, au pas de 0,1 m ; tout point occupé est repoussé vers le côté libre le plus proche
  const P = pts.length === 1 ? [pts[0], pts[0]] : pts, L = [];
  for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.1));
    const lb = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, la = Math.hypot(b[0] - a[0], b[1] - a[1]) || lb, lc = Math.hypot(d[0] - c[0], d[1] - c[1]) || lb;
    for (let k = i ? 1 : 0; k <= n; k++) { const u = k / n, q = [0, 1].map((j) => { const m1 = ((c[j] - a[j]) / (la + lb)) * lb, m2 = ((d[j] - b[j]) / (lb + lc)) * lb, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b[j] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * c[j] + (u3 - u2) * m2; }); L.push(q); } }
  let bouge = 0; const D = L.map(() => 0), N = L.map((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const marge = (x, y) => libre(x, y) && libre(x + 0.12, y) && libre(x - 0.12, y);
  L.forEach((p, i) => { if (!marge(p[0], p[1])) for (let e = 0.05; e < 1.6; e += 0.05) { let ok = false; for (const g of [1, -1]) if (marge(p[0] + N[i][0] * e * g, p[1] + N[i][1] * e * g)) { D[i] = e * g; bouge++; ok = true; break; } if (ok) break; } });
  if (bouge) { const M = D.map((_, i) => { let v = 0; for (let k = -9; k <= 9; k++) { const x = D[i + k]; if (x && Math.abs(x) > Math.abs(v)) v = x; } return v; }); L.forEach((p, i) => { let s = 0, w = 0; for (let k = -7; k <= 7; k++) if (M[i + k] !== undefined) { s += M[i + k]; w++; } p[0] += N[i][0] * s / w; p[1] += N[i][1] * s / w; }); }
  const U = [0]; for (let i = 1; i < L.length; i++) U.push(U[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); return { L, U, l: U[U.length - 1] };
}
function lire(C, u) { u = clamp(u, 0, C.l); let a = 0, b = C.U.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (C.U[m] <= u) a = m; else b = m; } const d = C.U[b] - C.U[a] || 1, k = (u - C.U[a]) / d, p = C.L[a], q = C.L[b]; let x = q[0] - p[0], y = q[1] - p[1]; const l = Math.hypot(x, y) || 1; return { t: p[0] + (q[0] - p[0]) * k, s: p[1] + (q[1] - p[1]) * k, dx: x / l, dy: y / l }; }

export function creerBallet({ libre, garder = null, graine = 7 }) {
  let r = graine; const alea = () => { r = r + 0x6D2B79F5 | 0; let t = Math.imul(r ^ r >>> 15, 1 | r); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const BL = { visiteur: null };
  const troupe = TROUPE.filter((g) => !garder || garder.includes(g.nom)), noms = new Set(troupe.map((g) => g.nom)), R = {}, T = { t: 0 };
  const A = troupe.map((g, i) => ({ g, i, t: 0, s: 0, z: 0, yaw: 0, v: 0, u: 0, dev: 0, dc: 0, k: 0, reste: 0, geste: 'Attente', visible: true, bloque: 0, C: null, face: null, attente: 0, ph: alea() * 6 })), par = Object.fromEntries(A.map((a) => [a.g.nom, a]));
  // un rendez-vous dont l'autre est absent (version allégée) devient une simple pause
  const inscrits = {}; for (const a of A) for (const e of a.g.etapes) for (const n of e.rdv ? [e.rdv] : e.hote || []) (inscrits[n] ??= []).push(a);
  const chemins = new Map(); const chemin = (e) => { if (!chemins.has(e)) chemins.set(e, lisser(e.va, libre)); return chemins.get(e); };
  const V = { i: 0, s: VOITURE.boucle[0].de, voie: VOITURE.boucle[0].voie, sens: 1, v: VOITURE.v, visible: true };
  function entrer(a, k) { const n = a.g.etapes.length; if (!n) return; a.k = ((k % n) + n) % n; const e = a.g.etapes[a.k]; a.face = null; a.geste = 'Attente';
    if (e.va) { let C = e.va.length > 1 ? chemin(e) : null; const p = C && C.L[0]; if (!C || Math.hypot(p[0] - a.t, p[1] - a.s) > 0.05 && !a.saut) { C = lisser([[a.t, a.s], ...(e.va.length > 1 && Math.hypot(e.va[0][0] - a.t, e.va[0][1] - a.s) < 0.6 ? e.va.slice(1) : e.va)], libre); } if (a.saut) { a.t = p[0]; a.s = p[1]; a.saut = false; const q = lire(C, 0); a.yaw = cap(q.dx, q.dy); } a.C = C; a.u = 0; a.dev = a.dc = 0; }
    else if (e.ici) { a.reste = e.ici * (0.8 + 0.5 * alea()); a.geste = e.geste; a.face = cap(e.vers[0] - a.t, e.vers[1] - a.s); }
    else if (e.rdv) { if ((inscrits[e.rdv] || []).length < 2) { a.reste = 5; a.seul = true; } else { a.seul = false; a.reste = e.s; a.attente = 0; const q = R[e.rdv] ??= { la: new Set(), t: 0, fini: false }; q.la.add(a); } }
    else if (e.hote) { a.reste = e.duree || 1e9; a.regard = 0; a.tr = 0; }
    else if (e.cache) { a.visible = false; a.reste = e.cache * (0.7 + 0.8 * alea()); }
  }
  const suivant = (a) => { const e = a.g.etapes[a.k]; if (e.cache) { a.visible = true; a.saut = true; } entrer(a, a.k + 1); };
  for (const a of A) { const g = a.g; if (g.assis) { [a.t, a.s] = g.assis; a.yaw = cap(g.vers[0] - a.t, g.vers[1] - a.s); a.geste = g.geste; a.z = -0.02; continue; } if (g.pos) { [a.t, a.s] = g.pos; entrer(a, 0); } else if (!g.suit) { a.saut = true; entrer(a, 0); } }
  // mise en place : chacun est lancé à un moment différent de son parcours
  for (const a of A) if (a.g.depart && a.C) { a.u = a.C.l * a.g.depart * 1.6 % a.C.l; const p = lire(a.C, a.u); a.t = p.t; a.s = p.s; a.yaw = cap(p.dx, p.dy); a.v = a.g.v; }

  const voitureDevant = (t, s, av, ar) => { if (!V.visible) return false; const f = (s - V.s) * V.sens; const arret = V.v < 0.15; return Math.abs(t - V.voie) < VOITURE.large + (arret ? 0.28 : 0.42) && f > -ar && f < (arret ? Math.min(av, 2.9) : av); };
  const suite = {}; for (const a of A) if (a.g.suit) (suite[a.g.suit] ??= []).push(a);
  const lateraux = (a) => a.file > 0 ? [0] : [0, ...(suite[a.g.nom] || []).filter((x) => x.latc !== undefined).map((x) => x.latc)];
  const memeRdv = (a, b) => { const e = a.g.etapes[(a.k + 1) % a.g.etapes.length], f = b.g.etapes[b.k]; return e && e.rdv && f && (f.rdv === e.rdv || (f.hote && f.hote.includes(e.rdv))); };
  function eviter(a, p) { // devant soi : on suit, on s'écarte de tous les gêneurs à la fois, sinon on attend
    let vmax = a.g.v; const nx = -p.dy, ny = p.dx, O = [], fin = a.C.l - a.u; let pres = 9;
    for (const b of A) { if (b === a || !b.visible || b.g.suit === a.g.nom) continue; if (fin < 2.5 && (memeRdv(a, b) || (b.g.suit && par[b.g.suit] && memeRdv(a, par[b.g.suit])))) continue; const x = b.t - a.t, y = b.s - a.s, f = x * p.dx + y * p.dy, l = x * nx + y * ny; if (f < -0.35 || f > 3.8 || Math.abs(l) > 3) continue;
      const vb = b.v * (Math.sin(b.yaw) * p.dx - Math.cos(b.yaw) * p.dy); if (vb > 0.25 && f > 0.1) { if (Math.abs(l) < 0.6 && f < 1.6 && vb < vmax) vmax = Math.max(0, vb * 0.97 - (f < 0.9 ? 0.3 : 0)); if (vb > a.g.v * 0.8) continue; }
      O.push([a.dev + l, b.g.assis ? 0.42 : b.g.enfant ? 0.58 : 0.72, f, vb]); }
    if (BL.visiteur) { const x = BL.visiteur.t - a.t, y = BL.visiteur.s - a.s, f = x * p.dx + y * p.dy, l = x * nx + y * ny; if (f > -0.35 && f < 3.8 && Math.abs(l) < 3) O.push([a.dev + l, 0.85, f, 0]); }      // le visiteur aussi : on le contourne
    if (V.v < 0.3) for (const o of [-2.2, -1.1, 0, 1.1, 2.2, 2.9]) { const x = V.voie - a.t, y = V.s + o * V.sens - a.s, f = x * p.dx + y * p.dy, l = x * nx + y * ny; if (f > -0.6 && f < 4.5 && Math.abs(l) < 3) O.push([a.dev + l, 1.12, f, 0]); }      // voiture arrêtée : on en fait le tour
    if (!O.length) return [vmax, 0, false]; const La = lateraux(a), pris = (w, f0 = 99) => O.some(([l, bes, f]) => f < f0 && La.some((q) => Math.abs(l - w - q) < bes)); if (!pris(0)) return [vmax, 0, false];
    let mieux = null, cout = 1e9; const fs = [0.3, ...O.map((o) => clamp(o[2], 0.3, 2.6))]; for (let k = -30; k <= 30; k++) { const w = k * 0.1, c = Math.abs(w) + 0.8 * Math.abs(w - a.dev) + (a.dc && Math.sign(w) !== Math.sign(a.dc) ? 0.5 : 0) - 0.05 * w * Math.sign(1); if (c >= cout || pris(w)) continue; if (fs.every((f) => { const e = lire(a.C, a.u + f); if (V.v > 0.1 && La.some((q) => voitureDevant(e.t - e.dy * (w + q), e.s + e.dx * (w + q), 9, 3.6))) return false; return La.every((q) => libre(e.t - e.dy * (w + q), e.s + e.dx * (w + q)) || q !== 0 && libre(e.t - e.dy * (w - q), e.s + e.dx * (w - q))); })) { mieux = w; cout = c; } }
    for (const [l, bes, f] of O) if (f > 0 && La.some((q) => Math.abs(l - a.dev - q) < bes * 0.72)) pres = Math.min(pres, f);
    if (mieux !== null) { a.dc = mieux; if (pres < 1.0) vmax = Math.min(vmax, 0.30); else if (pres < 1.8) vmax = Math.min(vmax, 0.62); return [vmax, mieux, pres < 0.55]; } return [vmax, a.dev, pres < 1.1]; }
  function marcher(a, dt) {
    const p = lire(a.C, a.u), rest = a.C.l - a.u; let [vm, dc, stop] = eviter(a, p); if (rest < 1.2) dc *= clamp(rest / 1.2, 0, 1);
    const q = lire(a.C, a.u + 0.9), La = lateraux(a); if (!La.some((l) => voitureDevant(a.t - p.dy * l, a.s + p.dx * l, 3.2, 2.7)) && La.some((l) => voitureDevant(q.t - q.dy * (a.dev + l), q.s + q.dx * (a.dev + l), 8, 3.4)) && !voitureDevant(a.t, a.s, 3.2, 2.7)) stop = true;
    a.bloque = stop && a.v < 0.1 ? a.bloque + dt : 0; if (a.bloque > 1.2 && suite[a.g.nom] && !a.g.enfants) a.file = 6; a.file = Math.max(0, (a.file || 0) - dt);      /* la voiture arrive : on se met en file */ if (a.bloque > 5 + (a.i % 7)) { if (!voitureDevant(q.t, q.s, 8, 3.4)) { stop = false; vm = 0.35; } if (a.bloque > 7 + (a.i % 7)) a.bloque = 0; }
    const cible = stop ? 0 : Math.min(vm, Math.sqrt(Math.max(0, 2 * 0.75 * (rest - 0.02))) + 0.05); a.v += clamp(cible - a.v, -2.4 * dt, 0.9 * dt); a.u = Math.min(a.C.l, a.u + a.v * dt);
    const dd = clamp(dc - a.dev, -1, 1), pas = 0.62 * dt * clamp(a.v / 0.6, stop ? 0.45 : 0.3, 1); a.dev += clamp(dd, -pas, pas); const n = lire(a.C, a.u), ot = a.t, os = a.s; { const nt = n.t - n.dy * a.dev, ns = n.s + n.dx * a.dev; // garde-fou : jamais dans la voiture, jamais dans quelqu'un
      const dansV = (t, s) => Math.abs(t - V.voie) < VOITURE.large + 0.12 && Math.abs(s - V.s) < VOITURE.long + 0.2; let non = V.visible && dansV(nt, ns) && !dansV(ot, os);
      if (!non) for (const c of A) if (c !== a && c.visible && c.g.suit !== a.g.nom && !c.g.assis) { const d = Math.hypot(nt - c.t, ns - c.s); if (d < 0.5 && d < Math.hypot(ot - c.t, os - c.s) - 1e-5) { non = a.bloque < 6; break; } }
      if (non) { a.u = Math.max(0, a.u - a.v * dt); a.v = 0; a.bloque = Math.max(a.bloque, 0) + dt; } else { a.t = nt; a.s = ns; } }
    if (a.v > 0.05) { const m = lire(a.C, a.u + 0.35), lat = clamp((dc - a.dev) * 0.5, -0.35, 0.35) * (Math.abs(dc - a.dev) > 0.04 ? 1 : 0), y = cap(m.dx, m.dy) + 0; const vise = y - Math.atan2(lat, 1); a.yaw += clamp(wrap(vise - a.yaw), -2.6 * dt, 2.6 * dt); } void ot; void os;
    if (rest < 0.04) { a.v = 0; suivant(a); }
  }
  const tourner = (a, dt) => { if (a.face != null) a.yaw += clamp(wrap(a.face - a.yaw), -2.0 * dt, 2.0 * dt); };
  function parler(a, e, dt) { const q = R[e.rdv], tous = inscrits[e.rdv].length; a.attente += dt;
    if (q.la.size < tous) { a.geste = 'Attente'; if (a.attente > (e.max || 26)) { q.la.delete(a); suivant(a); } return; }
    const L = [...q.la]; const hote = L.find((x) => x.g.etapes[x.k].hote); if (L.find((x) => x !== hote) === a) { q.t += dt; if (q.t > e.s) q.fini = true; }
    const autres = L.filter((b) => b !== a); let x = 0, y = 0; autres.forEach((b) => { x += b.t; y += b.s; }); a.face = cap(x / autres.length - a.t, y / autres.length - a.s);
    const tour = Math.floor(q.t / 5.5), moi = L.indexOf(a) === tour % L.length; a.geste = moi ? 'Discute' : (tour * 7 + a.i) % 5 === 4 ? 'Rit' : 'Attente';
    if (q.fini) { q.sortis = (q.sortis || 0) + 1; if (q.sortis >= tous - (hote ? 1 : 0)) R[e.rdv] = undefined; const ref = q; suivant(a); if (R[e.rdv] === undefined) delete R[e.rdv]; void ref; } }
  function accueillir(a, e, dt) { // commerçant sur sa porte : il regarde la rue, et reçoit qui vient
    const n = e.hote.find((x) => R[x] && !R[x].fini && R[x].la.size >= 1 && ![...R[x].la].every((q) => q === a)); if (n) { R[n].la.add(a); const v = [...R[n].la].find((q) => q !== a), q = R[n]; a.face = cap(v.t - a.t, v.s - a.s); const tour = Math.floor(q.t / 5.5); a.geste = [...q.la].indexOf(a) === tour % q.la.size ? 'Discute' : tour % 4 === 3 ? 'Rit' : 'Attente'; return; }
    a.geste = 'Attente'; a.tr -= dt; if (a.tr <= 0) { a.tr = 6 + 7 * alea(); a.regard = (a.regard + 1 + Math.floor(alea() * (e.vers.length - 1))) % e.vers.length; const v = e.vers[a.regard]; a.face = cap(v[0] - a.t, v[1] - a.s); } a.reste -= dt; if (a.reste <= 0) suivant(a); }
  function pas(dt) {
    T.t += dt;
    { // voiture : ralentit et s'arrête derrière quiconque est sur sa voie
      const B = VOITURE.boucle[V.i]; let v = Math.abs(V.s) > 80 ? 2.4 : VOITURE.v; for (const a of A) { if (!a.visible) continue; const f = (a.s - V.s) * V.sens; if (Math.abs(a.t - V.voie) < VOITURE.large + 0.30 && f > 0 && f < 6.5) v = Math.min(v, Math.max(0, (f - 3.9) * 0.6)); } V.v += clamp(v - V.v, -1.6 * dt, 0.5 * dt); V.s += V.v * V.sens * dt; if ((B.a - V.s) * V.sens <= 0) { V.i = (V.i + 1) % 2; const N = VOITURE.boucle[V.i]; V.s = N.de; V.voie = N.voie; V.sens = Math.sign(N.a - N.de); } }
    for (const a of A) { if (a.g.assis || a.g.suit) continue; const e = a.g.etapes[a.k];
      if (e.va) marcher(a, dt); else if (e.hote) { a.v = 0; accueillir(a, e, dt); tourner(a, dt); } else if (e.rdv && !a.seul) { a.v = 0; parler(a, e, dt); tourner(a, dt); } else { a.v = 0; tourner(a, dt); a.reste -= dt; if (a.reste <= 0) suivant(a); } a.z = sol(a.t, a.s); }
    for (const a of A) { if (!a.g.suit) continue; const b = par[a.g.suit]; if (!b) { a.visible = false; continue; } a.visible = b.visible; if (!b.visible) { a.la = false; continue; } // compagnons : à côté du meneur, avec leur propre flottement
      const e = b.g.etapes[b.k]; let ct, cs, cy; const enf = a.g.enfant, w = enf ? 0.10 : 0.03;
      if (e.va) { if (a.avc === undefined || !a.la) a.avc = a.g.av; const p = lire(b.C, b.u + a.avc + w * Math.sin(T.t * 0.5 + a.ph)), m = lire(b.C, b.u + 0.5); let lat = a.g.lat; const essai = (l) => libre(p.t - p.dy * (b.dev + l), p.s + p.dx * (b.dev + l)); if (b.C.l - b.u < a.g.av + 0.35 && !(b.file > 0)) lat = Math.sign(lat || 1) * Math.max(0.46, Math.abs(lat)); { const K = [1, 0.85, -1, -0.85], hors = (l) => Math.abs(p.t - p.dy * (b.dev + l)) > 2.0; const c = K.find((k) => essai(lat * k) && hors(lat * k)) ?? K.find((k) => essai(lat * k)); lat *= c ?? 0.8; } { // changer de côté : on se laisse distancer, on passe derrière le meneur, on revient à sa hauteur
          if (a.latc === undefined || !a.la) a.latc = lat; const croise = Math.abs(a.g.lat) > 0.3 && lat * a.latc < 0 || Math.abs(a.g.lat) > 0.3 && Math.abs(a.latc) < 0.44, arr = b.file > 0 ? -0.8 + (enf ? -0.35 * (a.i % 2) : 0) : croise ? -0.75 : a.g.av; if (b.file > 0) lat *= 0.15; a.avc += clamp(arr - a.avc, -0.55 * dt, 0.35 * dt); if (!croise && !(b.file > 0) || a.avc < -0.6 || lat * a.latc > 0) a.latc += clamp(lat - a.latc, -0.7 * dt, 0.7 * dt); } ct = p.t - p.dy * (b.dev + a.latc + w * Math.sin(T.t * 0.37 + a.ph * 2)); cs = p.s + p.dx * (b.dev + a.latc); cy = cap(m.dx, m.dy); a.face = null; a.pose = null; }
      else { ct = a.t; cs = a.s; cy = a.yaw; if (e.rdv && !b.seul && R[e.rdv] && R[e.rdv].la.size > 1) { const o = [...R[e.rdv].la].find((x) => x !== b); cy = cap(o.t - a.t, o.s - a.s) + (enf ? 0.5 * Math.sin(T.t * 0.23 + a.ph) : 0); a.geste = !enf && Math.floor(R[e.rdv].t / 5.5) % 3 === 2 ? 'Discute' : 'Attente'; } else { a.geste = 'Attente'; if (b.face != null) cy = b.face; } }
      if (!a.la) { a.t = ct; a.s = cs; a.yaw = cy; a.la = true; } const dx = ct - a.t, dy = cs - a.s, d = Math.hypot(dx, dy), vm = Math.max(b.v * 1.35, 0.5), m = Math.min(d, vm * dt); if (d > 1e-4) { a.t += dx / d * m; a.s += dy / d * m; } const vi = dt > 0 ? m / dt : 0; a.v += (vi - a.v) * Math.min(1, dt * 6); a.yaw += clamp(wrap(cy - a.yaw), -2.4 * dt, 2.4 * dt); a.z = sol(a.t, a.s); }
  }
  return Object.assign(BL, { A, V, T, R, pas, avancer(sec, h = 1 / 15) { for (let k = Math.round(sec / h); k > 0; k--) pas(h); } });
}
