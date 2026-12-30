// Moteur des scènes de vie (lot « scènes »). Une scène = un fichier de données (donnees/*.js) ; le moteur ne connaît aucune scène en particulier.
// Dépendances : three, acteurs.js, objets.js. L'ancien ordonnanceur (heures solaires, allumeur, 64 scènes) est gardé dans ancien/.
// Mode d'emploi, format des données et branchement : SCENES.md, partie B.
import * as THREE from 'three';
import { V, wrap, borne, doux, Acteur } from './acteurs.js';
import { castelet, GESTES } from './marionnettes.js';
import { FABRIQUES, CHAPEAUX, Filet, duLot, VELO } from './objets.js';

export const DEFAUTS = {
  portee: 28,          // m : une scène ne démarre que si son foyer est à moins de `portee` du visiteur…
  champ: true,         // … et dans son champ de vision (sinon il ne la verrait pas commencer)
  cache: 14,           // m : un acteur propre à la scène n'apparaît jamais à moins de `cache` m en vue du visiteur
  rayonAppel: 24,      // m : on réserve des passants dans ce rayon
  attente: [90, 240],  // s entre deux scènes, tirage au sort
  repos: 900,          // s avant de rejouer la même scène au même endroit
  patience: 14,        // s : visiteur resté au milieu de la scène, elle est abandonnée proprement
  dureeMax: 240,
  graine: 1905,
};
const Y = V(0, 1, 0), RAD = Math.PI / 180, G = (s) => (s === 'l' ? 1 : -1);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const hasard = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const TOUT = { ...FABRIQUES, castelet };
const OS = { main_l: ['hand_l', 0], main_r: ['hand_r', 0], genou_l: ['calf_l', 0.05], genou_r: ['calf_r', 0.05], epaule_l: ['upperarm_l', 0.055], epaule_r: ['upperarm_r', 0.055], bras_l: ['lowerarm_l', 0.03], bras_r: ['lowerarm_r', 0.03], dos: ['spine_03', 0.10], tete: ['head', 0.1] };

/** @param o { parent, grille, collider, troupe, foule, camera, gltfTable, options } — voir SCENES.md § B2. */
export function creerScenes(o) {
  const opt = { ...DEFAUTS, ...(o.options || {}) }, rnd = hasard(opt.graine), defs = [], actives = [], memo = new Map(), ecoutes = [], journal = [];
  let horloge = 0, prochaine = opt.premiere ?? 20; const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
  const emettre = (ev) => { journal.push({ t: +horloge.toFixed(2), ...ev }); if (journal.length > 400) journal.shift(); for (const f of ecoutes) f(ev); };
  const sol = (x, z, y = 0) => (o.collider && o.collider.floor(x, y + 0.38, z, 3)) ?? y;
  const visible = (p, r = 1) => { if (!o.camera) return true; _pm.multiplyMatrices(o.camera.projectionMatrix, o.camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); return _fr.intersectsSphere(new THREE.Sphere(V(p.x, (p.y || 0) + 0.9, p.z), r)); };

  // ---------- lieux : en repère de l'ancre de la scène ----------
  function place(S, p) { const a = S.ancre, s = Math.sin(a.yaw), c = Math.cos(a.yaw), x = a.x + p[0] * c + p[p.length > 2 ? 2 : 1] * s, z = a.z - p[0] * s + p[p.length > 2 ? 2 : 1] * c; return V(x, p.length > 2 ? a.y + p[1] : sol(x, z, a.y), z); }
  function lieu(S, n) { // 'nom' de lieux | 'acteur' | 'acteur.genou_r' | 'objet:velo' | 'objet:velo.poignee_l' | 'visiteur' | [x, z] | [x, y, z]
    if (Array.isArray(n)) return place(S, n); if (n === 'visiteur') return S.visiteur ? V(S.visiteur.x, (S.visiteur.y || 0) + 1.55, S.visiteur.z) : null;
    if (n.startsWith('objet:')) { const [a, b] = n.slice(6).split('.'), O = S.objets[a]; return O ? (b ? O.versMonde(b === 'dessus' && !O.prises.dessus ? [0, O.bord || 0, 0] : (O.prises[b] || { p: O[b] }).p) : O.P.clone()) : null; }
    const [a, b] = n.split('.'), A = S.acteurs[a]; if (A) { if (!b) return A.tete(); if (b === 'pieds') return V(A.x, A.y, A.z); if (b === 'bouche') return A.bouche(); return A.versMonde(A.sq.g(OS[b][0]).P); }
    const W = S.ancre.lieux && S.ancre.lieux[n]; if (W) return V(W.x, W.y ?? sol(W.x, W.z), W.z); const L = S.def.lieux[n]; return L ? place(S, L.p || L) : null; }
  const cap = (S, n) => { const W = S.ancre.lieux && S.ancre.lieux[n]; if (W) return W.yaw; const L = S.def.lieux[n]; return L && L.cap != null ? S.ancre.yaw + L.cap * RAD : null; };

  // ---------- prises : où et comment la main se pose ----------
  function prise(O, nom, A, s) { const P = O.prises[nom], g = G(s), L = (x, y, z) => A.dirMonde(V(x, y, z)), tourne = (v) => (P.fixe ? v : v.applyQuaternion(O.incl)); const p = O.versMonde(P.p);
    switch (P.type) { case 'cote': return { P: p, F: tourne(L(-g * 0.35, 0.02, 1)), N: tourne(L(-g, 0, -0.35)), pole: L(g * 0.55, -1, -0.25), c: 'prise' };
      case 'dessous': return { P: p, F: L(-g * 0.25, 0, 1), N: V(0, 1, 0), pole: L(g * 0.5, -1, -0.2), c: 'dessous' };
      case 'pince': return { P: p, F: L(-g * 0.35, -0.75, 0.62), N: L(-g * 0.25, -0.5, -0.7), pole: L(g * 0.7, -0.4, -0.4), c: 'bout' };
      case 'plat': return { P: p, F: L(-g * 0.2, -0.08, 1), N: V(0, -1, 0), pole: L(g * 0.6, -0.4, -0.6), c: 'plat' };
      default: return { P: p, F: tourne(L(0, -0.30, 1)), N: tourne(L(0, -1, -0.30)), pole: L(g * 0.7, -0.6, -0.5), c: 'prise' }; } }
  // Main posée sur quelqu'un ou sur un point : la paume vient du côté de celui qui agit.
  function contact(S, A, n, s, e) { const g = G(s), p = lieu(S, n), b = n.split('.')[1], ep = OS[b] ? OS[b][1] : 0, d = V(A.x - p.x, 0, A.z - p.z).normalize(), L = (x, y, z) => A.dirMonde(V(x, y, z));
    if (e.sens === 'dessus' || /epaule|genou|tete/.test(b || '')) return { P: p.addScaledVector(Y, ep).addScaledVector(d, /epaule/.test(b) ? 0.02 : 0), F: L(-g * 0.3, -0.12, 1), N: V(0, -1, 0).addScaledVector(d, -0.12), pole: L(g * 0.6, -0.7, -0.4), c: 'plat' };
    if (b && b.startsWith('main')) return { P: p.addScaledVector(Y, -0.02), F: L(-g * 0.35, 0.05, 1), N: L(-g * 0.35, 1, 0), pole: L(g * 0.5, -1, -0.2), c: 'plat' };
    return { P: p.addScaledVector(d, ep), F: L(-g * 0.6, 0.15, 0.8), N: d.clone().negate().addScaledVector(L(-g, 0, 0), 0.4), pole: L(g * 0.7, -0.7, -0.3), c: 'plat' }; }

  // Objet porté : il suit une trajectoire ; la main suit l'objet ; puis l'objet est recollé à la main, donc jamais d'air entre les deux.
  function porter(O, A, but, duree = 0.7, arc = 0.04) { const P0 = A.versLocal(O.P), q0 = O.incl.clone(); O.t = 0; O.traj = (dt) => { O.t += dt; const k = doux(O.t / duree), B = but(), D = A.versMonde(P0); O.P.copy(D).lerp(B.P, k); O.P.y += arc * Math.sin(Math.PI * k); O.incl.copy(q0).slerp(B.q || new THREE.Quaternion(), k); if (B.yaw != null) O.yaw += wrap(B.yaw - O.yaw) * Math.min(1, dt * 6); O.arrive = O.t >= duree; }; O.traj(0); }
  const incliner = (A, deg, cote = 0) => new THREE.Quaternion().setFromAxisAngle(A.dirMonde(V(Math.cos(cote * RAD), 0, Math.sin(cote * RAD))), deg * RAD);

  // ---------- étapes : générateurs (un `yield` = une image, dt en retour) ----------
  const attendre = function* (s) { let t = 0; while (t < s) t += yield; };
  const libreDevant = (S, A, nx, nz, r = 0.55) => { for (const B of S.voisins) { if (B === A) continue; const d0 = dist(A, B), d1 = Math.hypot(B.x - nx, B.z - nz); if (d1 < r && d1 < d0) return false; } const v = S.visiteur; if (v) { const d1 = Math.hypot(v.x - nx, v.z - nz); if (d1 < 0.75 && d1 < dist(A, v)) return false; } return true; };
  const pivoter = function* (A, yaw, vit = 2.6) { let g = 0; while (Math.abs(wrap(yaw - A.yaw)) > 0.02 && g < 4) { const dt = yield; g += dt; const d = wrap(yaw - A.yaw); A.yaw += borne(d * 5, -vit, vit) * dt; } A.yaw = Math.abs(wrap(yaw - A.yaw)) < 0.03 ? yaw : A.yaw; };
  const marcher = function* (S, A, but, { allure = 'Marche', pres = 0.05, face = null, chemin = null } = {}) {
    const vit = A.vitesses[allure] || A.vitesses.Marche || 0.9, vmax = vit * A.echelle * (A.rythme || 1); let ch = null, wp = 0, bloque = 0, essais = 0; const G0 = o.grille;
    const tracer = () => { if (chemin) { ch = chemin; chemin = null; return true; } if (!G0) ch = [but]; else { // on contourne ceux qui sont arrêtés
        const F = G0.free, sv = []; if (S.voisins.length) for (const B of S.voisins) { if (B === A || B.v > 0.05 || B.regie) continue; const R = 0.5, i0 = Math.floor((B.x - R - G0.x0) / G0.cell), j0 = Math.floor((B.z - R - G0.z0) / G0.cell), n = Math.ceil(2 * R / G0.cell) + 1; for (let j = Math.max(0, j0); j <= Math.min(G0.nz - 1, j0 + n); j++) for (let i = Math.max(0, i0); i <= Math.min(G0.nx - 1, i0 + n); i++) { const x = G0.x0 + (i + 0.5) * G0.cell, z = G0.z0 + (j + 0.5) * G0.cell, k = j * G0.nx + i; if (F[k] && Math.hypot(x - B.x, z - B.z) < R && Math.hypot(x - but.x, z - but.z) > 0.35 && Math.hypot(x - A.x, z - A.z) > 0.35) { F[k] = 0; sv.push(k); } } }
        ch = G0.path(A.x, A.z, but.x, but.z); sv.forEach((k) => { F[k] = 1; }); if (!ch && sv.length) ch = G0.path(A.x, A.z, but.x, but.z); } wp = 0; if (ch && ch.length && G0.isFree(but.x, but.z)) ch[ch.length - 1] = { x: but.x, z: but.z }; return ch && ch.length; };
    if (Math.hypot(but.x - A.x, but.z - A.z) <= pres + 0.02) { if (face != null) yield* pivoter(A, face); return true; } if (!tracer()) { emettre({ effet: 'chemin_absent', scene: S.def.id, acteur: A.role }); return false; }
    { const w = ch[0], a = Math.atan2(w.x - A.x, w.z - A.z); if (Math.abs(wrap(a - A.yaw)) > 0.9) yield* pivoter(A, a, 3.2); }
    const clip = A.aClip(allure) ? allure : 'Marche', clipV = (A.vitesses[clip] || 0.9) * A.echelle; let en = false;
    for (;;) { const dt = yield, w = ch[wp], dx = w.x - A.x, dz = w.z - A.z, d = Math.hypot(dx, dz), der = wp === ch.length - 1, reste = der ? d - pres : 9;
      if (der ? reste < 0.03 : d < 0.25) { if (der) break; wp++; continue; }
      const df = wrap(Math.atan2(dx, dz) - A.yaw); A.yaw += borne(df * 4, -2.6, 2.6) * dt; const stop = S.pause && A.sensible;
      const vise = stop ? 0 : vmax * Math.max(0.15, Math.cos(Math.min(Math.abs(df), 1.5))) * borne(Math.sqrt(2 * 1.3 * Math.max(reste, 0)) / vmax, 0.12, 1); A.v += borne(vise - A.v, -2.6 * dt, 1.5 * dt); const pas = Math.min(A.v * dt, d);
      // La direction du déplacement rejoint celle du regard ; sur les derniers centimètres on vise le but.
      const cible = der && d < 0.5 ? Math.atan2(dx, dz) : A.yaw, nx = A.x + Math.sin(cible) * pas, nz = A.z + Math.cos(cible) * pas;
      if (!libreDevant(S, A, nx, nz, essais > 2 ? 0.36 : 0.55) || (G0 && !G0.isFree(nx, nz) && G0.isFree(A.x, A.z))) { A.v = Math.max(0, A.v - 4 * dt); bloque += dt; if (bloque > 1.0) { bloque = 0; if (++essais > 7) { A.v = 0; break; } const ang = A.yaw + (essais % 2 ? 1.2 : -1.2), p = G0 && G0.nearest(A.x + Math.sin(ang) * 0.7, A.z + Math.cos(ang) * 0.7, 0.5); tracer(); if (p && essais % 3 === 2 && ch) ch.unshift(p); if (!ch) { A.v = 0; break; } } }
      else { A.x = nx; A.z = nz; bloque = Math.max(0, bloque - dt); }
      A.y += borne(sol(A.x, A.z, A.y) - A.y, -1.5 * dt, 1.5 * dt);
      if (A.v > 0.12) { if (!en || A.anim !== clip) { A.jouer(clip, 0.25); en = true; } A.cur.timeScale = A.v / clipV; } else if (en && A.v < 0.06) { A.jouer('Attente', 0.35); en = false; } }
    A.v = 0; A.jouer('Attente', 0.35); if (face != null) yield* pivoter(A, face); return Math.hypot(but.x - A.x, but.z - A.z) < pres + 0.4; };

  // Laisse au buste le temps d'amener la main au contact (1,8 s au plus).
  const toucher = function* (A, s) { let g = 0; while (A.mains[s].ecart > 0.004 && g < 1.8) g += yield; };
  const VERBES = {
    *aller(S, A, e) { const p = lieu(S, e.vers), f = e.face ? lieu(S, e.face) : null; let but = p; if (e.pres) { const d = V(A.x - p.x, 0, A.z - p.z).normalize().multiplyScalar(e.pres); but = p.clone().add(d); const q = o.grille && o.grille.nearest(but.x, but.z, 1); if (q) but = V(q.x, 0, q.z); } const c = f ? Math.atan2(f.x - but.x, f.z - but.z) : cap(S, e.vers); const ok = yield* marcher(S, A, but, { allure: e.allure, face: c }); if (!ok && !e.facultatif && S.etat === 'joue') { abandonner(S, 'chemin absent vers ' + e.vers); while (true) yield; } },
    *tourner(S, A, e) { const p = e.vers && lieu(S, e.vers); yield* pivoter(A, p ? Math.atan2(p.x - A.x, p.z - A.z) : cap(S, e.cap) ?? A.yaw); },
    *attendre(S, A, e) { yield* attendre(e.s ?? 1); },
    *clip(S, A, e) { A.jouer(e.nom, e.fondu ?? 0.4, { une: e.une }); if (e.s) yield* attendre(e.s); },
    *cles(S, A, e) { const dep = A.capturer(e.redresse ? () => { A.roulis = 0; A.placer(); } : null); const d = A.jouerCles(e.suite, S.def.postures, { depuis: dep, planter: !!e.planter }); if (e.fond !== undefined) A.jouer(e.fond, 0.1); yield* attendre(e.s ?? d); },
    // Le point d'origine de l'acteur revient sous son bassin, sans que rien ne bouge à l'image.
    *recentrer(S, A, e) { const c = A.centre(), f = e.face ? lieu(S, e.face) : null; const L = A.capturer(() => { const O = e.sur && S.objets[e.sur]; if (O) { A.x = O.P.x; A.z = O.P.z; A.yaw = O.yaw; } else { A.x = c.x; A.z = c.z; } if (f) A.yaw = Math.atan2(f.x - c.x, f.z - c.z); A.placer(); }); A.jouerCles([], S.def.postures, { depuis: L, planter: false }); A.cle.L.push([0.01, L]); A.appliquer(L); },
    *finCles(S, A, e) { A.quitterCles(e.s ?? 0.6); yield* attendre(e.s ?? 0.6); },
    *sanglot(S, A, e) { A.sanglot = e.force ?? 1; },
    *regarder(S, A, e) { A.regarder(e.cible ? () => lieu(S, e.cible) : null); if (e.s) yield* attendre(e.s); },
    *main(S, A, e) { const s = e.main; A.viser(s, () => (e.cible.startsWith('objet:') && e.cible.includes('.') && S.objets[e.cible.slice(6).split('.')[0]].prises[e.cible.split('.')[1]] ? prise(S.objets[e.cible.slice(6).split('.')[0]], e.cible.split('.')[1], A, s) : contact(S, A, e.cible, s, e)), e.s ?? 0.6); if (e.tient !== false) yield* attendre(e.s ?? 0.6); if (e.duree) { yield* attendre(e.duree); A.relacher(s, 0.5); yield* attendre(0.5); } },
    *geste(S, A, e) { const p = V(...e.p), F = V(...e.F), N = V(...e.N), s = e.main; A.viser(s, () => { const w = e.bat ? e.bat[1] * Math.sin(A.t * e.bat[0] * 6.283) : 0; return { P: (e.tete ? A.bouche(p.y + w, p.z).add(A.dirMonde(V(p.x, 0, 0))) : A.versMonde(p.clone().multiplyScalar(A.k).add(V(0, w, 0)))), F: A.dirMonde(F), N: A.dirMonde(N), c: e.c || 'plat' }; }, e.s ?? 0.5); yield* attendre((e.s ?? 0.5) + (e.duree || 0)); if (e.duree) { A.relacher(s, 0.5); yield* attendre(0.45); } },
    *relacher(S, A, e) { for (const s of e.main ? [e.main] : ['l', 'r']) if (!A.mains[s].objet) A.relacher(s, e.s ?? 0.5); yield* attendre(e.s ?? 0.5); },
    // La main va à l'objet immobile, le saisit, puis l'emporte en `en` (repère de l'acteur).
    *prendre(S, A, e) { const O = S.objets[e.objet], s = e.main || 'r'; O.support = null; A.viser(s, () => prise(O, e.prise, A, s), e.s ?? 0.7); yield* attendre((e.s ?? 0.7) + 0.06); yield* toucher(A, s); saisir(O, A, s, e.prise); if (e.en) yield* VERBES.porter(S, A, { objet: e.objet, en: e.en, s: e.leve ?? 0.7 }); },
    *porter(S, A, e) { const O = S.objets[e.objet], en = V(...e.en).multiplyScalar(A.k), y0 = O.yaw - A.yaw; porter(O, A, () => ({ P: A.versMonde(en.clone().add(V(0, A.v > 0.05 ? 0.006 * Math.sin(A.t * 9) : 0, 0))), q: e.incline ? incliner(A, e.incline, e.cote) : null, yaw: A.yaw + (e.tour != null ? e.tour * RAD : y0) }), e.s ?? 0.7, e.arc ?? 0.03); if (e.suivi !== false) yield* attendre(e.s ?? 0.7); },
    *poser(S, A, e) { const O = S.objets[e.objet], q = e.sur.startsWith('objet:') ? S.objets[e.sur.slice(6)] : null, but = () => (q ? q.versMonde(e.decal || [0, 0, 0]) : lieu(S, e.sur).add(V(...(e.decal || [0, 0, 0])))), y = cap(S, e.sur); O.pose = true; porter(O, A, () => ({ P: but(), yaw: e.tour != null ? S.ancre.yaw + e.tour * RAD : y }), e.s ?? 0.8, e.arc ?? 0.035); yield* attendre((e.s ?? 0.8) + 0.12); const s = O.main; yield* toucher(A, s); O.ecartPose = O.P.distanceTo(but()); lacher(O); const pose = () => { O.P.copy(but()); O.incl.identity(); if (q) O.support = { sur: q, d: V(...(e.decal || [0, 0, 0])), y: O.yaw - q.yaw }; }; if (O.ecartPose < 0.008) pose(); else S.fils.push((function* () { const a = O.P.clone(), i = O.incl.clone(); let u = 0; while (u < 0.3 && !O.porteur) { u += yield; const k = doux(u / 0.3); O.P.lerpVectors(a, but(), k); O.incl.copy(i).slerp(new THREE.Quaternion(), k); } if (!O.porteur) pose(); })()); emettre({ effet: 'son', id: e.son || 'verre_pose', scene: S.def.id, pos: O.P.clone() }); if (e.garde !== true) { const L = A.sq.lireMain(s), m = A.versMonde(L.P), r = A.dirMonde(V(G(s) * 0.05, 0.05, -0.09)), F = A.dirMonde(L.F), N = A.dirMonde(L.N); A.viser(s, () => ({ P: m.clone().add(r), F, N }), 0.25); yield* attendre(0.2); A.relacher(s, 0.6); } },
    *boire(S, A, e) { const O = S.objets[e.objet], n0 = O.niveau, n1 = Math.max(0, n0 - (e.gorgee ?? 0.2)), haut = O.bord; const but = (deg) => () => { const q = incliner(A, -deg), b = A.bouche(-0.005, 0.012); return { P: b.sub(V(0, haut, 0).applyQuaternion(q)).add(A.dirMonde(V(0, 0, 0.034)).applyQuaternion(q)), q }; };
      porter(O, A, but(12), e.monte ?? 0.95, 0.0); A.regarder(null); yield* attendre(e.monte ?? 0.95); const i0 = 12, i1 = 30 + 26 * (1 - n0); let t = 0, d = e.dure ?? 1.3; O.traj = () => { const k = doux(t / 0.5) * (t < d - 0.4 ? 1 : doux((d - t) / 0.4)), B = but(i0 + (i1 - i0) * k)(); O.P.copy(B.P); O.incl.copy(B.q); }; while (t < d) { t += yield; O.niveau = n0 + (n1 - n0) * borne((t - 0.35) / (d - 0.6), 0, 1); } emettre({ effet: 'son', id: 'gorgee', scene: S.def.id }); },
    // Verser : l'objet tenu s'incline au-dessus d'un verre, un filet relie le goulot à la surface.
    *verser(S, A, e) { const O = S.objets[e.objet], D = S.objets[e.dans], s = O.main, g = G(s), go = V(...O.goulot), deg = e.incline ?? 78, dir = V(-g * 0.9, 0, 0.35).normalize(), axe = () => A.dirMonde(V(dir.z, 0, -dir.x)), q = (a) => new THREE.Quaternion().setFromAxisAngle(axe(), a * RAD), h = e.haut ?? 0.055, sommet = () => D.versMonde([0, (D.bord || 0.1) + h, 0]);
      const but = (a) => () => { const Q = q(a), R = Q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y, O.yaw)); return { P: sommet().sub(go.clone().applyQuaternion(R)), q: Q }; };
      porter(O, A, but(deg * 0.55), e.monte ?? 0.9, 0.05); yield* attendre(e.monte ?? 0.9); const F = S.filets[e.quoi] || (S.filets[e.quoi] = new Filet({ absinthe: 0x8db32e, amer: 0x7a2a12 }[e.quoi] || 0xe6f2f2, e.fin ? 0.0011 : 0.0017)); if (!F.m.parent) S.groupe.add(F.m);
      const n0 = D.niveau, n1 = e.niveau, tr0 = D.trouble || 0, tr1 = e.trouble ?? tr0, su = e.sucre && S.objets[e.sucre]; let t = 0; const T = e.s ?? 4; emettre({ effet: 'son', id: e.fin ? 'goutte' : 'verse', scene: S.def.id, s: T, pos: D.P.clone() });
      while (t < T) { t += yield; const u = t / T, k = doux(borne(t / 0.6, 0, 1)) * doux(borne((T - t) / 0.4, 0, 1)), B = but(deg * (0.55 + 0.45 * k))(); O.traj = () => { O.P.copy(B.P); O.incl.copy(B.q); }; D.niveau = n0 + (n1 - n0) * u; if (e.trouble != null) D.trouble = tr0 + (tr1 - tr0) * doux(u * 1.15); if (su) su.reste = Math.max(e.resteSucre ?? 0, 1 - u * (1 - (e.resteSucre ?? 0)));
        const debit = k > 0.55 ? (e.fin ? 0.55 + 0.25 * Math.sin(t * 21) : 1) : 0; const bas = su && su.reste > 0.05 ? su.P.clone().add(V(0, 0.011, 0)) : D.versMonde([0, 0.045 + 0.1 * D.niveau, 0]); S.apresObjets.push(() => { if (debit > 0) F.tracer(O.versMonde(O.goulot), bas, debit); else F.cacher(); }); }
      F.cacher(); O.traj = () => { const B = but(deg * 0.35)(); O.P.copy(B.P); O.incl.copy(B.q); }; },
    *effetObjet(S, A, e) { Object.assign(S.objets[e.objet], e.valeurs || {}); if (e.cache != null) S.objets[e.objet].groupe.visible = !e.cache; if (e.main) { const O = S.objets[e.objet], n = Object.keys(O.prises)[0], L = A.sq.lireMain(e.main, 'bout'); O.P.copy(A.versMonde(L.P)); saisir(O, A, e.main, n); A.viser(e.main, () => prise(O, n, A, e.main), 0.3); O.traj = null; } },
    // Mouvement propre d'un objet (chute, redressement). suite : [[t, { p:[x,y,z], yaw, roulis }, allure]], repère de l'ancre, ou relatif à sa place de départ avec `relatif`.
    *bouger(S, A, e) { const O = S.objets[e.objet], P0 = O.P.clone(), q0 = O.incl.clone(), y0 = O.yaw, b0 = O.braquage || 0; S.fils.push((function* () { let t = 0, i = 0; let de = { P: P0, q: q0, yaw: y0, b: b0 }; const R = new THREE.Quaternion().setFromAxisAngle(Y, y0);
        for (const [T, c, al] of e.suite) { const axe = V(0, 0, 1).applyQuaternion(R), a = { P: c.p ? (e.relatif ? P0.clone().add(V(...c.p).applyQuaternion(R)) : lieu(S, c.p)) : de.P.clone(), q: c.roulis != null ? new THREE.Quaternion().setFromAxisAngle(axe, c.roulis * RAD) : de.q.clone(), yaw: c.yaw != null ? y0 + c.yaw * RAD : de.yaw, b: c.braquage != null ? c.braquage : de.b }, t0 = i ? e.suite[i - 1][0] : 0;
          while (t < T) { t += yield; const u = borne((t - t0) / (T - t0), 0, 1), k = al === 'chute' ? u * u : al === 'net' ? 1 - (1 - u) ** 2 : doux(u); O.P.lerpVectors(de.P, a.P, k); O.incl.slerpQuaternions(de.q, a.q, k); O.yaw = de.yaw + (a.yaw - de.yaw) * k; O.braquage = de.b + (a.b - de.b) * k; } de = a; i++; } })()); if (e.suivi) yield* attendre(e.suite[e.suite.length - 1][0]); },
    // Enfant en selle : le corps est posé sur la machine (bassin sur la selle, pieds sur les pédales, mains aux poignées).
    *enfourcher(S, A, e) { const O = S.objets[e.velo]; O.cavalier = A; A.jouerCles([[e.s ?? 0.01, S.def.postures[e.posture || 'en_selle']]], S.def.postures, { planter: false }); A.plante = false; const deb = A.t; A.moduler = (M) => { const k = doux((A.t - deb) / (e.s ?? 0.01)); for (const s of ['l', 'r']) { const p = A.versLocal(O.versMonde(O.pedale(s).toArray())), t = Math.sin(O.tour) * G(s); if (!(O.pied && O.pied[s])) { M.pieds[s].P.lerp(V(p.x, p.y + 0.052, p.z - 0.055), k); M.pieds[s].Q.slerp(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.10 + 0.16 * t), k); } const h = prise(O, 'poignee_' + s, A, s), m = M.mains[s]; m.P.lerp(A.versLocal(h.P), k); m.F.lerp(A.dirLocal(h.F), k); m.N.lerp(A.dirLocal(h.N), k); m.c = 'prise'; } }; if (e.s) yield* attendre(e.s); },
    *rouler(S, A, e) { const O = S.objets[e.velo], pts = [O.P.clone(), ...e.par.map((n) => lieu(S, n))]; if (pts[0].distanceTo(pts[1]) < 0.3) pts.shift(); const C = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = C.getLength(), vmax = e.vitesse ?? 1.5; C.arcLengthDivisions = 400; C.updateArcLengths(); let d = 0, v = e.lance ?? 0, yaw0 = O.yaw, arr = 0, t = 0;
      while (d < L - 0.01) { const dt = yield; t += dt; const gene = S.pause, vise = gene ? 0 : Math.min(vmax, e.freine ? Math.sqrt(2 * 0.7 * Math.max(L - d, 0)) + 0.08 : vmax); v += borne(vise - v, -1.6 * dt, 0.7 * dt); if (gene && v < 0.05) { v = 0; if (!O.pied) { O.pied = { l: true }; } arr = Math.min(1, arr + dt * 2.5); } else if (O.pied) { arr = Math.max(0, arr - dt * 2.5); if (arr <= 0) O.pied = null; }
        d = Math.min(L, d + v * dt); const u = d / L, p = C.getPointAt(u), g = C.getTangentAt(u), y = Math.atan2(g.x, g.z), cour = wrap(y - yaw0) / Math.max(v * dt, 1e-3) * (v > 0.05 ? 1 : 0); yaw0 = y; const fin = borne((d - (L - (e.tangue ?? 0))) / Math.max(e.tangue ?? 0, 0.01), 0, 1) * (e.tangue ? 1 : 0), bal = (0.012 + 0.10 * fin) * Math.sin(t * (4.2 + 2 * fin)), w = borne(v / 0.6, 0, 1);
        O.P.set(p.x, sol(p.x, p.z, O.P.y), p.z); O.yaw = y; O.braq = (O.braq || 0) + (borne(cour * 0.62, -0.5, 0.5) - (O.braq || 0)) * Math.min(1, dt * 6); O.braquage = O.braq + (0.03 + 0.5 * fin) * Math.sin(t * (4.2 + 2 * fin) + 0.8) * w; A.roulis = (-O.braq * 0.16 * v + bal) * w - 0.10 * arr; O.incl.setFromAxisAngle(V(Math.sin(y), 0, Math.cos(y)), A.roulis); O.avancer(v * dt); A.x = O.P.x; A.y = O.P.y; A.z = O.P.z; A.yaw = y; A.v = 0; S.vitesse = v; }
      S.vitesse = v; },
    *descendre(S, A, e) { A.moduler = null; S.objets[e.velo].cavalier = null; },
    *dire(S, A, e) { emettre({ effet: 'parole', scene: S.def.id, acteur: A.role, texte: e.texte, s: e.s ?? 2.5, pos: A.tete() }); if (e.suivi) yield* attendre(e.s ?? 2.5); },
    *son(S, A, e) { emettre({ effet: 'son', id: e.id, scene: S.def.id, pos: V(A.x, A.y + 1, A.z) }); },
    *formation(S, A, e) { while (!S.formation || !A.placeFaite) yield; yield* attendre(0.15 + rnd() * 1.1 + Math.min(1.5, dist(A, S.formation.centre) * 0.06)); const c = A.slot; if (!c) return; yield* marcher(S, A, V(c.x, 0, c.z), { allure: e.allure || (dist(A, c) > 5 ? 'Marche_pressee' : 'Marche'), face: Math.atan2(S.formation.centre.x - c.x, S.formation.centre.z - c.z) }); },
    // Théâtre : le régisseur déroule le texte ; chaque réplique anime les marionnettes, s'affiche en sous-titre et peut faire réagir le public.
    *spectacle(S, A, e) { const C = S.objets[e.objet], P = C.P2, T = S.def.textes[e.texte]; S.spectacle = true; for (const r of T) { if (S.couper) { S.couper = false; C.ouvre = 0; C.volee = null; C.bourriche.visible = C.huitre.visible = C.baton.visible = false; for (const m of Object.values(P)) { m.c.h = 0; m.geste = null; m.parle = 0; } break; } let u = 0; while (u < (r.avant ?? 0.25)) { const dt = yield; u += dt; C.temps(dt); }
        if (r.rideau != null) { C.ouvre = r.rideau; emettre({ effet: 'son', id: 'rideau', scene: S.def.id, pos: C.P.clone() }); } if (r.son) emettre({ effet: 'son', id: r.son, scene: S.def.id, pos: C.P.clone() });
        for (const [n, c] of Object.entries(r.place || {})) Object.assign(P[n].c, c); for (const [n, gs] of Object.entries(r.gestes || {})) P[n].geste = { t: 0, s: GESTES[gs][0], f: GESTES[gs][1] }; if (r.objets) { const q = r.objets; if (q.bourriche != null) { C.volee = typeof q.bourriche === 'string' ? q.bourriche : null; C.bourriche.visible = !!q.bourriche; if (q.bourriche === true) C.bourriche.position.set(0.05, 1.545, 0.02); } if (q.huitre != null) C.huitre.visible = q.huitre; if (q.baton != null) C.baton.visible = q.baton; }
        if (r.qui) { P[r.qui].parle = r.s * 0.8; emettre({ effet: 'parole', scene: S.def.id, acteur: r.qui, texte: r.texte, s: r.s, pos: C.P.clone().add(V(0, 1.9, 0)) }); } if (r.public) { S.reaction = { n: (S.reaction ? S.reaction.n : 0) + 1, type: r.public, s: r.ps ?? 1.8 }; emettre({ effet: 'son', id: 'public_' + r.public, scene: S.def.id, pos: C.P.clone() }); if (r.enfants) emettre({ effet: 'parole', scene: S.def.id, acteur: 'enfants', texte: r.enfants, s: r.ps ?? 1.8, pos: C.P.clone() }); }
        u = 0; while (u < (r.s ?? 1) && !S.couper) { const dt = yield; u += dt; C.temps(dt); } } S.spectacle = false; },
    *repos(S, A, e) { const C = S.objets[e.objet]; let u = 0; while (u < e.s || (S.def.tenir && S.def.tenir())) { const dt = yield; u += dt; C.temps(dt); } },
    *installer(S, A, e) { if (A.assis) { A.jouerCles([[0.01, S.def.postures[A.assis]]], S.def.postures, { planter: false }); } else if (A.repos) A.jouer(A.repos, 0); if (A.cur) A.cur.time = rnd() * A.cur.getClip().duration; A.regarder(() => lieu(S, e.regarde)); yield; },
    // Public : chacun attend la prochaine réaction et la joue avec son propre retard et sa propre ampleur.
    *public(S, A, e) { let vu = S.reaction ? S.reaction.n : 0; const f = 0.75 + rnd() * 0.5; while (!S.marques.has(e.jusqua)) { yield; const R = S.reaction; if (!R || R.n === vu) continue; vu = R.n; yield* attendre(0.05 + rnd() * (A.enfant ? 0.3 : 0.6)); yield* reagir(S, A, R, f); } },
    *auHasard(S, A, e) { yield* derouler(S, A, e.choix[Math.floor(rnd() * e.choix.length)]); },
    *jusqua(S, A, e) { while (!S.marques.has(e.marque)) yield* derouler(S, A, e.etapes); },
    *rentrer(S, A) { yield* rentrer(S, A); },
  };
  const saisir = (O, A, s, pr) => { O.porteur = A; O.main = s; O.prise = pr; O.traj = null; O.pose = false; A.mains[s].objet = O; A.mains[s].k = 1; };
  const lacher = (O) => { if (O.porteur) O.porteur.mains[O.main].objet = null; O.porteur = null; O.traj = null; };
  const derouler = function* (S, A, L) { for (const e of L) { if (e.quand) { let g = 0; while (!S.marques.has(e.quand) && g < 90) g += yield; } if (e.delai) yield* attendre(e.delai); while (S.pause && !e.sansPause) yield; if (e.marqueAvant) S.marques.add(e.marqueAvant); A.etape = e.fait; const V_ = VERBES[e.fait]; if (!V_) throw new Error('verbe inconnu : ' + e.fait); yield* V_(S, A, e); if (e.puis) S.marques.add(e.puis); } };
  // Retour à la vie ordinaire : un passant regagne sa boucle, un acteur propre à la scène s'éloigne puis disparaît hors de vue.
  const rentrer = function* (S, A) { A.regarder(null); for (const s of ['l', 'r']) if (!A.mains[s].objet) A.relacher(s, 0.5); if (A.cle) { A.quitterCles(0.6); yield* attendre(0.6); } A.sensible = false; if (A.poste) return; // assis ou de service : il reste
    if (A.passant) { const p = o.foule.retour(A.passant); if (p) yield* marcher(S, A, V(p.x, 0, p.z), {}); rendre(A); return; } const p = lieu(S, A.sortie || 'sortie'); if (p) yield* marcher(S, A, p, {}); let g = 0; while (g < 60 && S.visiteur && visible(A) && dist(A, S.visiteur) < opt.cache * 2) g += yield; };
  const rendre = (A) => { if (!A.passant) return; A.rendreBrut(); A.holder.rotation.set(0, A.yaw, 0); o.foule.rendre(A.passant, A); A.passant = null; A.rendu = true; };

  const lever = (A, s, p, F, N, d, bat = null) => A.viser(s, () => { const g = G(s), w = bat ? bat[1] * Math.sin(A.t * bat[0] + g) : 0, h = A.sq.g('spine_03').P; return { P: A.versMonde(V(g * p[0] * A.k * (A.enfant ? 0.72 : 1), h.y + (p[1] + w) * A.k * (A.enfant ? 0.72 : 1), h.z + p[2] * A.k * (A.enfant ? 0.72 : 1))), F: A.dirMonde(V(g * F[0], F[1], F[2])), N: A.dirMonde(V(g * N[0], N[1], N[2])), c: 'plat' }; }, d);
  const reagir = function* (S, A, R, f) { const s = R.s * f, deux = (...a) => { lever(A, 'l', ...a); lever(A, 'r', ...a); }, bas = function* () { A.relacher('l', 0.35); A.relacher('r', 0.35); yield* attendre(0.3); };
    if (!A.enfant) { if (R.type === 'rire' || R.type === 'cri') { if (rnd() < 0.7) { A.jouer('Rit', 0.4); yield* attendre(s + 0.6); A.jouer(A.repos || 'Attente', 0.5); } else { A.secousse = 1; yield* attendre(s); A.secousse = 0; } } else if (R.type === 'applaudir') { A.jouer('Applaudit', 0.4); yield* attendre(s + 0.5); A.jouer(A.repos || 'Attente', 0.5); } else yield* attendre(s * 0.5); return; }
    if (R.type === 'rire') { A.secousse = 1.6; if (rnd() < 0.45) deux([0.07, 0.02, 0.17], [-0.7, 0.5, 0.3], [0, -0.1, -1], 0.3); yield* attendre(s); A.secousse = 0; yield* bas(); }
    else if (R.type === 'bras') { deux([0.25, 0.80, 0.06], [0.12, 1, 0.1], [0, 0, 1], 0.28, [11, 0.05]); A.bond = A.assis ? 0.3 : 1; yield* attendre(s); A.bond = 0; yield* bas(); }
    else if (R.type === 'cri') { const m = rnd() < 0.5 ? 'l' : 'r', q = m === 'l' ? 'r' : 'l'; lever(A, m, [0.10, 0.34, 0.44], [-0.1, 0.35, 1], [0, -1, 0.3], 0.25, [13, 0.03]); if (rnd() < 0.55) lever(A, q, [0.075, 0.27, 0.13], [-0.45, 0.8, 0.35], [-1, 0, 0.2], 0.3); else lever(A, q, [0.24, 0.78, 0.06], [0.1, 1, 0.1], [0, 0, 1], 0.3, [12, 0.05]); A.bond = A.assis ? 0.3 : 0.9; yield* attendre(s); A.bond = 0; yield* bas(); }
    else if (R.type === 'peur') { deux([0.062, 0.245, 0.125], [-0.15, 1, 0], [-0.8, 0, -0.5], 0.3); A.recul = 1; yield* attendre(s); A.recul = 0; yield* bas(); }
    else if (R.type === 'applaudir') { let u = 0; const p = 9 + rnd() * 4; for (const k of ['l', 'r']) A.viser(k, () => { const g = G(k), h = A.sq.g('spine_03').P, w = 0.018 + 0.05 * Math.abs(Math.sin(A.t * p)), z = 0.72 * A.k; return { P: A.versMonde(V(g * w * A.k, h.y + 0.04 * z, h.z + 0.27 * z)), F: A.dirMonde(V(-g * 0.12, 0.75, 0.65)), N: A.dirMonde(V(-g, 0, 0)), c: 'plat' }; }, 0.3); while (u < s + 0.6) u += yield; yield* bas(); } };

  // ---------- demi-cercle : places naturelles, ouvert du côté du visiteur ----------
  function former(S, def, gens) { const c = lieu(S, def.centre), v = S.visiteur, base = def.fixe ? S.ancre.yaw : v ? Math.atan2(c.x - v.x, c.z - v.z) : S.ancre.yaw, arc = (def.arc || 190) * RAD, pris = S.voisins.filter((B) => !gens.includes(B)).map((B) => (B.slot ? { x: B.slot.x, z: B.slot.z } : { x: B.x, z: B.z })).concat((def.eviter || []).map((n) => lieu(S, n))), C = []; S.formation = { centre: c };
    for (let r = def.rayon[0]; r <= def.rayon[1] + 0.01; r += 0.22) for (let a = -arc / 2; a <= arc / 2; a += 0.55 / r) { const x = c.x + Math.sin(base + a) * r, z = c.z + Math.cos(base + a) * r; if (!o.grille || o.grille.isFree(x, z)) C.push({ x, z, r, a: base + a, n: (r - def.rayon[0]) * 0.7 + rnd() * 0.9 }); }
    gens.sort((A, B) => dist(A, c) - dist(B, c)); for (const A of gens) { let b = null, m = 1e9; for (const q of C) { if (pris.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < (def.ecart || 0.72))) continue; const ang = Math.abs(wrap(Math.atan2(A.x - c.x, A.z - c.z) - q.a)), s = q.n + ang * 0.75 + 0.05 * dist(A, q); if (s < m) { m = s; b = q; } } A.slot = b; A.placeFaite = true; if (b) pris.push(b); } }

  // ---------- distribution ----------
  // Rôle sans corps (le montreur, caché dans le castelet).
  const regisseur = (p, yaw) => ({ x: p.x, y: p.y, z: p.z, yaw, regie: true, mains: { l: {}, r: {} }, maj() {}, regarder() {}, relacher() {}, tete: () => V(p.x, p.y + 1.9, p.z), rendreBrut() {}, liberer() {}, versMonde: (q) => q.clone(), centre: () => V(p.x, p.y, p.z), pieds: { l: {}, r: {} } });
  async function lancer(def, ancre, ctx = {}) {
    const S = { def, ancre, acteurs: {}, liste: [], promis: [], ecartes: [], objets: {}, marques: new Set(), fils: [], filets: {}, apresObjets: [], t: 0, pause: false, gene: 0, visiteur: ctx.visiteur || null, groupe: new THREE.Group(), voisins: [], etat: 'prepare', sauts: 0 }; S.groupe.name = 'Scene_' + def.id; actives.push(S); // réservé dès maintenant
    for (const n of Object.keys(def.lieux)) if (def.acteurs[n]) console.warn(`[scenes] ${def.id} : « ${n} » nomme à la fois un lieu et un acteur (l'acteur l'emporte)`);
    const rater = (r) => { actives.splice(actives.indexOf(S), 1); S.promis.forEach((q) => { q.p.promis = false; }); S.liste.forEach((A) => { if (A.passant) o.foule.rendre(A.passant, A); else if (!A.poste || A.propre) A.liberer(); }); S.groupe.removeFromParent(); emettre({ effet: 'scene_refusee', id: def.id, raison: r }); return null; };
    try {
      for (const [n, d] of Object.entries(def.objets || {})) { let O; if (d.lot) { const g = await o.table(); O = duLot(g, d.lot); } else O = TOUT[d.type](...(d.args || [])); O.id = n; if (d.en) { O.P.copy(lieu(S, d.en)); O.yaw = cap(S, d.en) ?? ancre.yaw; } if (d.sur) { const Q = S.objets[d.sur]; O.support = { sur: Q, d: V(...(d.decal || [0, 0, 0])), y: (d.tour || 0) * RAD }; } Object.assign(O, d.valeurs || {}); S.objets[n] = O; S.groupe.add(O.groupe); if (o.greffeObjet) O.groupe.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); o.greffeObjet(m.material); } }); if (O.reprendre) O.reprendre(); suivre(O); O.placer(); }
      const c = lieu(S, def.foyer), pris = new Set();
      for (const [role, d] of Object.entries(def.acteurs)) {
        if (d.existant) { const A = (ctx.existants || o.existants || {})[d.existant]; if (!A) return rater('acteur absent : ' + d.existant); A.role = role; A.poste = true; A.sensible = false; S.acteurs[role] = A; S.liste.push(A); continue; }
        if (d.passants) { const [mi, ma] = d.passants, L = (o.foule ? o.foule.libres() : []).filter((p) => !pris.has(p) && Math.hypot(p.x - c.x, p.z - c.z) < opt.rayonAppel && (!d.genre || p.genre === d.genre) && (!o.grille || o.grille.path(p.x, p.z, c.x, c.z))).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)).slice(0, ma); if (L.length < mi) return rater(`passants insuffisants pour ${role} : ${L.length}/${mi}`);
          L.forEach((p, i) => { pris.add(p); p.promis = true; S.promis.push({ p, des: d.des, role: ma > 1 ? `${role}_${i + 1}` : role, groupe: role }); }); continue; }
        if (d.regie) { const p = lieu(S, d.en), A = regisseur(p, cap(S, d.en) ?? ancre.yaw); A.role = role; A.poste = true; S.acteurs[role] = A; S.liste.push(A); continue; }
        if (d.places) { const L = await Promise.all(d.places.map(async ([modele, en, plus = {}], i) => { let p = lieu(S, en); if (!p) return null; if (o.collider && !o.collider.free(p, 0.18, 0.25, 1.5)) { const q = o.grille && o.grille.nearest(p.x + 0.3, p.z, 1.2); if (q) p = V(q.x, p.y, q.z); } const A = await o.troupe.engager(modele, { teinte: plus.teinte, echelle: (plus.taille || 1) * (0.97 + 0.06 * ((i * 7) % 5) / 4), leger: true, ...plus, chapeau: plus.chapeau ? () => CHAPEAUX[plus.chapeau[0]](...plus.chapeau.slice(1)) : null }); Object.assign(A, { x: p.x, y: p.y, z: p.z, yaw: (cap(S, en) ?? 0) + (plus.tourne || 0) * RAD, role: `${role}_${i + 1}`, groupe: role, poste: true, propre: true, sensible: false }); A.enfant = A.sq.enfant; A.placer(); o.parent.add(A.holder); return A; })); L.forEach((A) => { if (A) { S.acteurs[A.role] = A; S.liste.push(A); } }); continue; }
        const A = await o.troupe.engager(d.modele, { echelle: d.echelle || 1, rythme: d.rythme || 1, clips: d.clips, assise: !!d.assise, proche: d.proche }), p = lieu(S, d.en); A.x = p.x; A.y = p.y; A.z = p.z; A.yaw = cap(S, d.en) ?? ancre.yaw; A.role = role; A.sortie = d.sortie; A.sensible = d.sensible !== false; A.poste = !!d.reste; A.propre = !!d.reste; if (d.assise) { A.plante = false; A.jouer(d.assise, 0); } (d.montre || []).forEach((k) => { if (A.accessoires[k]) A.accessoires[k].visible = true; }); A.placer(); o.parent.add(A.holder); S.acteurs[role] = A; S.liste.push(A);
      }
      if (def.apparition !== 'libre' && !ctx.installe && S.visiteur) for (const A of S.liste) if (!A.passant && !A.poste && visible(A) && dist(A, S.visiteur) < opt.cache) return rater('apparition en vue du visiteur : ' + A.role);
    } catch (e) { console.error('[scenes]', def.id, e); return rater(String(e.message || e)); }
    for (const [n, d] of Object.entries(def.objets || {})) if (d.tenu) { const O = S.objets[n], A = S.acteurs[d.tenu.par], m = d.tenu.main; O.yaw = A.yaw; O.P.copy(A.versMonde(V(...d.tenu.en).multiplyScalar(A.k))); saisir(O, A, m, d.tenu.prise); A.viser(m, () => prise(O, d.tenu.prise, A, m), 0.05); A.mains[m].w = 1; porter(O, A, () => ({ P: A.versMonde(V(...d.tenu.en).multiplyScalar(A.k)), yaw: A.yaw }), 0.1, 0); }
    o.parent.add(S.groupe); S.voisins = S.liste.slice(); for (const A of S.liste) { A.mesures = { saut: 0, ecart: 0 }; A.av = { x: A.x, z: A.z }; }
    S.liste.forEach((A) => entrer(S, A)); recruter(S);
    if (def.place) { const p = lieu(S, def.place.lieu); emettre({ effet: 'place_assise', id: def.id, texte: def.place.texte, pos: p, yaw: cap(S, def.place.lieu), oeil: def.place.oeil }); } S.etat = 'joue'; memo.set(def.id, { t: horloge }); emettre({ effet: 'scene', etat: 'debut', id: def.id, titre: def.titre, certitude: def.certitude, source: def.source, acteurs: S.liste.map((A) => A.role) }); return S;
  }
  const entrer = (S, A) => { A.mesures = { saut: 0 }; A.av = { x: A.x, z: A.z }; const L = S.def.deroule[A.groupe || A.role] || []; A.fil = (function* () { yield* derouler(S, A, L); if (!A.poste && !A.rendu) yield* rentrer(S, A); A.fini = true; })(); A.fil.next(); };
  // Les passants promis poursuivent leur promenade ; ils n'entrent en scène qu'à la marque `des` (ou tout de suite).
  function recruter(S) { S.promis = S.promis.filter((q) => { if ((q.des && !S.marques.has(q.des)) || q.p.failed) return true; q.p.promis = false; const A = o.foule.reserver(q.p); Object.assign(A, { passant: q.p, role: q.role, groupe: q.groupe, sensible: true, poste: false, rendu: false, fini: false, slot: null, placeFaite: false, leger: false }); S.acteurs[A.role] = A; S.liste.push(A); S.voisins.push(A); entrer(S, A); return false; }); }
  // Les autres promeneurs contournent le groupe au lieu de le traverser.
  function ecarter(S, c, R) { if (!o.foule || !o.grille || S.etat !== 'joue') return; for (const p of (o.foule.tous || o.foule.libres)()) { const x = p.x - c.x, z = p.z - c.z, d = Math.hypot(x, z); if (d > R + 1.6 || (d > R && -(x * Math.sin(p.yaw) + z * Math.cos(p.yaw)) / d < 0.25)) continue; const but = o.foule.apres(p, c, R + 0.8); if (!but) continue; const G0 = o.grille, F = G0.free.slice(); for (let j = 0; j < G0.nz; j++) for (let i = 0; i < G0.nx; i++) if (Math.hypot(G0.x0 + (i + 0.5) * G0.cell - c.x, G0.z0 + (j + 0.5) * G0.cell - c.z) < Math.min(R, d - 0.1)) G0.free[j * G0.nx + i] = 0; const ch = G0.path(p.x, p.z, but.x, but.z); G0.free.set(F); if (!ch) continue;
      const A = o.foule.reserver(p); Object.assign(A, { passant: p, role: 'promeneur', sensible: true, mesures: {}, rendu: false, leger: false }); S.voisins.push(A); const E = { A, fil: marcher(S, A, V(but.x, 0, but.z), { chemin: ch }) }; E.fil.next(); S.ecartes.push(E); } }
  const suivre = (O) => { if (O.support) { const q = O.support.sur; O.yaw = q.yaw + O.support.y; O.incl.copy(q.incl); O.P.copy(q.versMonde(O.support.d)); } };
  function abandonner(S, raison) { if (S.etat === 'abandon') return; S.etat = 'abandon'; S.pause = false; S.fils = []; S.promis.forEach((q) => { q.p.promis = false; }); S.promis = []; Object.values(S.filets).forEach((F) => F.cacher()); emettre({ effet: 'scene', etat: 'abandon', id: S.def.id, raison });
    for (const A of S.liste) { if (A.rendu) continue; A.sanglot = 0; const R = S.def.repli && S.def.repli[A.groupe || A.role]; A.moduler = R && R.selle ? A.moduler : null;
      A.fil = (function* () { for (const s of ['l', 'r']) { const O = A.mains[s].objet; if (O) { const p = S.def.objets[O.id]; if (p && p.repli && Math.hypot(lieu(S, p.repli).x - A.x, lieu(S, p.repli).z - A.z) < 0.9) yield* VERBES.poser(S, A, { objet: O.id, sur: p.repli }); } } if (R && R.etapes) yield* derouler(S, A, R.etapes); if (!A.poste) yield* rentrer(S, A); else { A.regarder(null); A.relacher('l'); A.relacher('r'); } A.fini = true; })(); A.fil.next(); } }
  function finir(S) { const i = actives.indexOf(S); if (i < 0) return; actives.splice(i, 1); S.promis.forEach((q) => { q.p.promis = false; }); S.ecartes.forEach((E) => rendre(E.A)); for (const A of S.liste) { if (A.poste) { for (const s of ['l', 'r']) if (A.mains[s].objet) lacher(A.mains[s].objet); if (A.propre) A.liberer(); continue; } if (A.passant) rendre(A); else if (!A.rendu) A.liberer(); } if (!S.def.garde) S.groupe.removeFromParent(); emettre({ effet: 'scene', etat: 'fin', id: S.def.id, duree: +S.t.toFixed(1) }); }

  // ---------- image ----------
  function maj(dt, ctx = {}) {
    dt = Math.min(dt, 0.1); horloge += dt;
    for (const S of actives.slice()) { if (S.etat === 'prepare') continue; S.t += dt; S.visiteur = ctx.visiteur || null; S.apresObjets.length = 0;
      // visiteur au milieu : on s'arrête, puis on renonce
      if (S.etat === 'joue' && S.visiteur && S.def.espace) { let dedans = false; const v = S.visiteur; for (const E of S.def.espace) { if (E.jusqua && S.marques.has(E.jusqua)) continue; if (E.des && !S.marques.has(E.des)) continue; const p = lieu(S, E.de), q = E.a ? lieu(S, E.a) : p, l = Math.max(dist(p, q) ** 2, 1e-6), u = borne(((v.x - p.x) * (q.x - p.x) + (v.z - p.z) * (q.z - p.z)) / l, 0, 1); if (Math.hypot(v.x - p.x - (q.x - p.x) * u, v.z - p.z - (q.z - p.z) * u) < E.r) dedans = true; } if (dedans !== S.pause) emettre({ effet: 'scene', etat: dedans ? 'pause' : 'reprise', id: S.def.id }); S.pause = dedans; S.gene = dedans ? S.gene + dt : 0; if (S.gene > opt.patience) abandonner(S, 'visiteur'); }
      if (S.promis.length) recruter(S); if ((S.chrono = (S.chrono || 0) + dt) > 0.3) { S.chrono = 0; if (S.formation) ecarter(S, S.formation.centre, S.def.formation.rayon[1] + 0.7); for (const O of Object.values(S.objets)) if (O.cavalier && S.vitesse > 0.2) ecarter(S, { x: O.P.x + Math.sin(O.yaw) * 2.2, z: O.P.z + Math.cos(O.yaw) * 2.2 }, 1.5); }
      S.ecartes = S.ecartes.filter((E) => { const f = E.fil.next(dt).done; E.A.maj(dt); if (f) { S.voisins.splice(S.voisins.indexOf(E.A), 1); rendre(E.A); } return !f; });
      if (S.def.formation && S.marques.has(S.def.formation.des)) { const L = S.liste.filter((A) => A.groupe === S.def.formation.qui && !A.placeFaite); if (L.length) former(S, S.def.formation, L); }
      S.fils = S.fils.filter((f) => { if (!f.init) { f.next(); f.init = true; } return !f.next(dt).done; });
      for (const A of S.liste) if (!A.fini && !A.rendu && A.fil) { const r = A.fil.next(dt); if (r.done) A.fini = true; }
      for (const O of Object.values(S.objets)) if (O.porteur && O.traj) O.traj(dt);
      S.image = (S.image || 0) + 1; for (const [iA, A] of S.liste.entries()) { if (A.rendu) continue; if (A.leger) { A.cumul = (A.cumul || 0) + dt; const v = S.visiteur, n = !v ? 1 : dist(A, v) > 14 ? 3 : 2; if (opt.cadence !== false && (S.image + iA) % n) continue; A.maj(A.cumul); A.cumul = 0; continue; } A.maj(dt); for (const s of ['l', 'r']) { const O = A.mains[s].objet; if (!O) continue; const P = O.prises[O.prise], L = A.sq.lireMain(s, P.type === 'dessous' ? 'dessous' : P.type === 'plat' ? 'plat' : P.type === 'pince' ? 'bout' : 'prise'), w = A.versMonde(L.P), d = w.clone().sub(O.versMonde(P.p)); if (O.traj && !O.libre) O.P.add(d); A.mesures.prise = Math.max(A.mesures.prise || 0, O.libre ? d.length() : 0); }
        const saut = dist(A, A.av); if (saut > A.mesures.saut) A.mesures.saut = saut; A.av.x = A.x; A.av.z = A.z; }
      for (const O of Object.values(S.objets)) { if (!O.porteur) suivre(O); O.placer(); } S.apresObjets.forEach((f) => f());
      if (!S.promis.length && S.liste.every((A) => A.fini || A.rendu)) finir(S); else if (S.t > (S.def.dureeMax || opt.dureeMax)) { if (S.etat !== 'abandon') abandonner(S, 'durée'); else if (S.t > (S.def.dureeMax || opt.dureeMax) + 60) finir(S); }
    }
    if (ctx.auto !== false && horloge >= prochaine && !actives.length && ctx.visiteur) choisir(ctx);
  }
  // ---------- choix : à la bonne heure, près du visiteur, sous ses yeux, jamais deux fois de suite la même ----------
  function permis(def, ctx) { const c = def.conditions || {}; if (c.heures && ctx.heure != null && !c.heures.some(([a, b]) => ctx.heure >= a && ctx.heure < b)) return 'heure'; if (c.mois && ctx.mois && !c.mois.includes(ctx.mois)) return 'saison'; if (c.pluie === false && ctx.pluie > 0.2) return 'pluie'; if (c.ventMax && ctx.vent > c.ventMax) return 'vent'; if (def.lieu && ctx.lieu && def.lieu !== ctx.lieu) return 'lieu'; return null; }
  function choisir(ctx) { const L = []; for (const { def, ancres } of defs) { if (permis(def, ctx)) continue; const m = memo.get(def.id); if (m && horloge - m.t < (def.repos ?? opt.repos)) continue; for (const a of ancres) { const S = { def, ancre: a, acteurs: {}, objets: {} }, f = lieu(S, def.foyer); if (dist(f, ctx.visiteur) > opt.portee || (opt.champ && !visible(f, 1.2))) continue; L.push([def, a]); } }
    prochaine = horloge + (L.length ? opt.attente[0] + rnd() * (opt.attente[1] - opt.attente[0]) : 3); if (L.length) { const [d, a] = L[Math.floor(rnd() * L.length)]; lancer(d, a, ctx).then((S) => { if (!S) prochaine = Math.min(prochaine, horloge + 12); }); } }

  return { maj, journal, actives, options: opt,
    ajouter(def, ancres) { defs.push({ def, ancres: [].concat(ancres) }); return this; },
    jouer(id, ctx = {}, i = 0) { const d = defs.find((x) => x.def.id === id); return d ? lancer(d.def, d.ancres[i], ctx) : Promise.resolve(null); },
    abandonner(raison = 'demande') { actives.slice().forEach((S) => abandonner(S, raison)); },
    surEffet(f) { ecoutes.push(f); return () => ecoutes.splice(ecoutes.indexOf(f), 1); },
    permises: (ctx) => defs.map(({ def }) => [def.id, permis(def, ctx) || 'oui']), lieu, VELO };
}

// ---------- pont avec la foule de la page (casino/js/crowd.js), sans la modifier -------------------------------------------------
// Pendant une scène, le passant porte `failed = true` : crowd.js l'ignore donc entièrement et le moteur le conduit. À remplacer par un vrai drapeau quand le lot gameplay le voudra.
export function fouleCasino(crowd, nom, { grille = null } = {}) {
  const P = () => crowd.places[nom], genre = (A) => crowd.models[A.modelKey]?.genre;
  const choix = (promis) => (P() ? P().actors.filter((A) => A.ready && !A.failed && (promis || !A.promis) && !A.hidden && !A.C && !A.H && A.inst && (A.role === 'promeneur' || (A.role === 'client' && A.state === 'pause')) && !A.tray && !['patissier', 'jardinier'].includes(A.spec.model)).map((A) => Object.assign(A, { genre: genre(A) })) : []);
  return { libres: () => choix(false), tous: () => choix(true),
    reserver(A) { const m = crowd.models[A.modelKey]; A.failed = true; A.holder.visible = true; if (A.blob) A.blob.visible = !A.noBlob; const clips = {}; Object.entries(A.actions).forEach(([n, a]) => { clips[n] = a.getClip(); });
      const B = new Acteur({ id: A.modelKey, genre: genre(A), holder: A.holder, inst: A.inst, mixer: A.mixer, clips, vitesses: m.vitesses, echelle: A.scale, rythme: A.pace, x: A.x, y: A.y, z: A.z, yaw: A.yaw, enCours: A.cur, enCoursNom: A.anim }); return B; },
    // point de la boucle situé après l'obstacle, dans le sens de la marche
    apres(A, c, r) { const L = A.loop; if (!L) return null; for (let k = 1; k < L.length; k++) { const i = (A.li + k * A.dir + L.length * 9) % L.length, p = L[i]; if (Math.hypot(p.x - c.x, p.z - c.z) > r && (!grille || grille.isFree(p.x, p.z))) { A.li = i; return p; } } return null; },
    retour(A) { const L = A.loop; if (!L) return null; let b = null, d = 1e9; L.forEach((p, i) => { const e = Math.hypot(p.x - A.holder.position.x, p.z - A.holder.position.z); if (e < d && (!grille || grille.isFree(p.x, p.z))) { d = e; b = i; } }); if (b == null) return null; A.li = b; return L[b]; },
    rendre(A, B) { A.x = B.x; A.y = B.y; A.z = B.z; if (A.ty != null) A.ty = B.y; A.yaw = B.yaw; A.v = 0; A.cur = B.cur; A.anim = B.anim; A.acc = 0; A.failed = false; if (A.role === 'client') { A.state = 'pause'; A.t = 1; } },
  };
}
