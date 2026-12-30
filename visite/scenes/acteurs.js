// Acteurs des scènes de vie : chargement, clips, poses clés, mains posées sur les objets, pieds plantés au sol.
// Repère d'un acteur : mètres, origine au sol entre les pieds, regard vers +Z, gauche = +X (contrat § 1).
// Cinématique inverse : classe Squelette de casino/js/humains.js (réutilisée, non modifiée). Convient aux squelettes de 23, 24, 25 os et à ceux qui ont des doigts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloner } from 'three/addons/utils/SkeletonUtils.js';
import { Squelette, creerHumains, basques } from '../casino/js/humains.js?v=12301523';
import { adapterClip } from '../casino/js/peau.js?v=12301523';
import { creerJupe } from './jupe.js?v=12301523'; // équipe humains : la jupe est poussée par les jambes (COORDINATION § 28)

import { charger as chargerDemarche, greffer } from './demarche.js?v=12301523'; // équipe démarche : marches tirées de vraies captures
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const QT = () => new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), RAD = Math.PI / 180;
export const borne = THREE.MathUtils.clamp;
export const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
export const doux = (k) => { k = borne(k, 0, 1); return k * k * (3 - 2 * k); };
const euler = (r) => QT().setFromEuler(new THREE.Euler((r[0] || 0) * RAD, (r[1] || 0) * RAD, (r[2] || 0) * RAD, 'YXZ'));
const v3 = (a) => (Array.isArray(a) ? V(...a) : V(a.x, a.y, a.z));

// Direction des doigts (F) et de la paume (N) en pose de repos, mesurées sur le squelette à doigts, qui a la même pose de repos.
const F0 = { l: V(0.436, -0.466, 0.77), r: V(-0.436, -0.466, 0.77) }, N0 = { l: V(-0.743, -0.669, 0.016), r: V(0.743, -0.669, 0.016) };
// Points de contact de la main, mesurés sur les maillages : distance au poignet le long des doigts (f) et sous la paume (n), en mètres.
const CONTACT = { adulte: { prise: [0.084, 0.052], bout: [0.122, 0.078], plat: [0.075, 0.024], dessous: [0.085, 0.042] }, enfant: { prise: [0.064, 0.033], bout: [0.096, 0.048], plat: [0.058, 0.014], dessous: [0.06, 0.03] } };

export class Corps extends Squelette {
  mesurer() {
    this.fk(); this.figer(); this.ax = {}; this.L = {}; const inv = (n, v) => v.clone().applyQuaternion(this.g(n).Q0.clone().invert()), P = (n) => this.g(n).P0;
    for (const s of ['l', 'r']) {
      this.ax['thigh_' + s] = inv('thigh_' + s, X); this.ax['calf_' + s] = inv('calf_' + s, X);
      const n = P('lowerarm_' + s).clone().sub(P('upperarm_' + s)).cross(P('hand_' + s).clone().sub(P('lowerarm_' + s))).normalize(); this.ax['upperarm_' + s] = inv('upperarm_' + s, n); this.ax['lowerarm_' + s] = inv('lowerarm_' + s, n);
      const F = F0[s].clone().normalize(), N = N0[s].clone().addScaledVector(F, -N0[s].dot(F)).normalize(); this.ax['F_' + s] = inv('hand_' + s, F); this.ax['N_' + s] = inv('hand_' + s, N);
      for (const [a, b] of [['thigh_', 'calf_'], ['calf_', 'foot_'], ['upperarm_', 'lowerarm_'], ['lowerarm_', 'hand_']]) this.L[a + s] = P(a + s).distanceTo(P(b + s));
      this.L['relH_' + s] = this.g('hand_' + s).q0.clone();
    }
    this.haut = P('pelvis').y; this.enfant = this.haut < 0.75; this.contact = CONTACT[this.enfant ? 'enfant' : 'adulte'];
  }
  // Pose le point de contact c de la main s en p. F : doigts, N : paume. Renvoie l'écart restant (bras trop court), en mètres.
  poserMain(s, p, F, N, pole, c = 'prise') {
    const f = F.clone().normalize(), n = N.clone().addScaledVector(f, -N.dot(f)).normalize(), [a, b] = this.contact[c], w = p.clone().addScaledVector(f, -a).addScaledVector(n, -b);
    const e = this.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, w, pole); this.main(s, f, n); return e.distanceTo(w);
  }
  lireMain(s, c = 'prise') { const o = this.g('hand_' + s), F = this.ax['F_' + s].clone().applyQuaternion(o.Q), N = this.ax['N_' + s].clone().applyQuaternion(o.Q), [a, b] = this.contact[c]; return { P: o.P.clone().addScaledVector(F, a).addScaledVector(N, b), F, N }; }
}

const TRONC = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r'];
const COTES = ['l', 'r'];

// ---- chargement --------------------------------------------------------------------------------------------------------------
// registre : { id: { url, lib, genre } } (format de crowd.models). base : préfixe des chemins.
export function creerTroupe({ base = '', registre = {}, ombre = null, greffe = null, humains = null, ombres = true } = {}) {
  let usine = null; // personnages réalistes de casino/js/humains.js, créés à la demande
  const L = new GLTFLoader(), memo = {}; const lire = (u) => memo[u] || (memo[u] = L.loadAsync(base + u));
  return { registre, lire,
    async engager(id, options = {}) {
      const m = registre[id]; if (!m) throw new Error('personnage inconnu : ' + id); if (options.demarche !== false) await chargerDemarche(new URL('./modeles/demarche.json', import.meta.url).href).catch((e) => console.warn('démarche : ' + e.message));
      if (m.humain) { usine = usine || creerHumains({ base: '/casino/models/humains/', niveau: 'haut', ...(humains || {}) }); const H = await usine.creer(m.humain, m.genre); for (const n of options.clips || ['Marche', 'Discute']) await H.clip(n); H.sq.repos(); const clips = {}; Object.values(H.clips).forEach((c) => { if (c) clips[c.name === 'Attente_naturelle' ? 'Attente' : c.name] = c; }); if (options.proche) await H.chargerA(), H.montrer('a');
        const holder = new THREE.Group(); holder.name = 'Scene_' + id; holder.add(H.groupe); H.groupe.traverse((k) => { if (k.isMesh) { k.castShadow = !k.material.transparent; k.receiveShadow = true; } }); const r = H.sq.g('pelvis').P0.y / 0.93, A = new Acteur({ id, genre: m.genre, holder, inst: H.racine, vitesses: { Marche: 0.9 * r, Sert: 0.9 * r }, ...options, clips }); A.H = H; A.ref = H.ref;
        if (options.assise) { const u = H.jupe; u.jRayon.value = 0.12; u.jAssis.value.set(1, A.sq.L.thigh_l, 0, 0); u.jSiege.value.set(0.45, 0.2); }
        A.suites = [() => { for (const o of H.sq.os) { const n = A.sq.os[A.sq.i[o.b.name]]; o.P.copy(n.P); o.Q.copy(n.Q); } H.jambes(); if (H.genre === 'h' && H.sq.g('pans_l1')) basques(H, A.v > 0.1 ? 0.5 : 0, 0, 0, !!options.assise); }]; const lib = A.liberer.bind(A); A.liberer = () => { lib(); H.liberer(); }; return A; }
      const [g, l] = await Promise.all([lire(m.url), m.lib ? lire(m.lib) : null]); const inst = cloner(g.scene), clips = {}; g.animations.forEach((c) => { clips[c.name] = c; }); if (m.adapte && l) { const h = l.scene.getObjectByName('pelvis').position.length(); l.animations.forEach((c) => { const d = adapterClip(c, inst, h); d.tracks = d.tracks.filter((t) => inst.getObjectByName(t.name.slice(0, t.name.lastIndexOf('.')))); if (!clips[c.name]) clips[c.name] = d; }); clips.Attente = clips.Attente_naturelle || clips.Attente; } else if (m.adapte) clips.Attente = clips.Attente_naturelle; else if (l) l.animations.forEach((c) => { clips[c.name] = c; });
      inst.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = ombres; o.receiveShadow = true; if (m.adapte) { o.material = o.material.clone(); if (options.teinte) o.material.color.set(options.teinte); o.material.transparent = false; o.material.roughness = 0.82; o.material.shadowSide = THREE.BackSide; } if (greffe) greffe(o); });
      if (options.chapeau) { const t = inst.getObjectByName('head'), h = options.chapeau(); inst.updateMatrixWorld(true); const w = t.getWorldPosition(V()), q = t.getWorldQuaternion(QT()).invert(); h.position.copy(V(0, 0.17, -0.005).applyQuaternion(q)); h.quaternion.copy(q); void w; t.add(h); }
      const holder = new THREE.Group(); holder.name = 'Scene_' + id; holder.add(inst); const tache = ombre ? ombre() : null; if (tache) holder.add(tache); let vit = m.vitesses || {}; inst.traverse((k) => { if (k.userData.vitesses) vit = { ...vit, ...k.userData.vitesses }; });
      const A = new Acteur({ id, tache, genre: m.genre, holder, inst, vitesses: vit, ...options, clips });
      if (m.adapte) { const at = g.animations.find((c) => c.name === 'Attente_naturelle'); if (at && A.sq.i.index_01_l != null) { A.ref = {}; at.tracks.forEach((t) => { if (/\.quaternion$/.test(t.name)) A.ref[t.name.slice(0, -11)] = QT().fromArray(t.values, 0); }); }
        const j = creerJupe(inst); if (j) { A.jupe = j; A.suites = [...(A.suites || []), (a, dt) => j.maj(dt)]; } }
      if (options.demarche !== false) greffer(A, { nom: id, ...(options.demarche || {}) });
      return A;
    } };
}

// Pose de liaison d'un squelette, exprimée en transformations locales (sans tenir compte de la place du personnage dans la scène).
function reposer(k) { const W = new Map(); k.bones.forEach((b, i) => W.set(b, k.boneInverses[i].clone().invert())); k.bones.forEach((b) => { const m = W.get(b).clone(); if (b.parent && W.has(b.parent)) m.premultiply(W.get(b.parent).clone().invert()); const s = V(); m.decompose(b.position, b.quaternion, s); }); }

// ---- acteur ------------------------------------------------------------------------------------------------------------------
export class Acteur {
  constructor(o) {
    Object.assign(this, { x: 0, y: 0, z: 0, yaw: 0, roulis: 0, v: 0, echelle: 1, t: 0 }, o);
    this.inst.scale.setScalar(this.echelle); this.mixer = o.mixer || new THREE.AnimationMixer(this.inst); this.actions = {}; for (const [n, c] of Object.entries(this.clips)) this.actions[n] = this.mixer.clipAction(c);
    this.accessoires = {}; this.inst.traverse((k) => { if (/^Accessoire_/.test(k.name)) { this.accessoires[k.name.slice(11)] = k; k.visible = false; } });
    // Passant pris en pleine marche : on lit la pose de repos, puis on lui rend la pose qu'il avait.
    const os = []; this.inst.traverse((b) => { if (b.isBone) os.push([b, b.position.clone(), b.quaternion.clone()]); }); if (o.enCours) { let k = null; this.inst.traverse((m) => { if (m.isSkinnedMesh && !k) k = m.skeleton; }); const M = this.inst.parent; void M; reposer(k); }
    this.sq = new Corps(this.inst); this.sq.repos(); this.sq.mesurer(); if (o.enCours) os.forEach(([b, p, q]) => { b.position.copy(p); b.quaternion.copy(q); }); this.k = this.sq.haut / (this.sq.enfant ? 0.648 : 0.924);
    this.os = this.sq.os; this.brut = null; this.cur = null; this.anim = null;
    this.cle = null; this.poidsCle = 0; this.regard = { w: 0, cible: null, lacet: 0, tangage: 0 };
    this.mains = {}; for (const s of COTES) this.mains[s] = { w: 0, voulu: 0, cible: null, ecart: 0, objet: null, de: null, k: 1, duree: 0.5 };
    this.pieds = {}; for (const s of COTES) this.pieds[s] = { pose: null, pas: null, w: 0 };
    this.plante = true; this.mesures = {}; this.sanglot = 0; if (o.enCours) { this.cur = o.enCours; this.anim = o.enCoursNom; } else this.jouer('Attente', 0); this.mixer.update(0); this.garder(); this.sq.fk();
  }
  garder() { this.brut = this.os.map((o) => [o.b.position.clone(), o.b.quaternion.clone()]); }
  rendreBrut() { if (this.brut) this.os.forEach((o, i) => { o.b.position.copy(this.brut[i][0]); o.b.quaternion.copy(this.brut[i][1]); }); }
  aClip(n) { return !!this.actions[n]; }
  jouer(nom, fondu = 0.35, { une = false, depart = 0 } = {}) {
    if (nom === 'Marche_pressee' && !this.actions[nom]) nom = 'Marche'; if (!this.actions[nom]) nom = 'Attente'; if (this.anim === nom) return; const a = this.actions[nom]; if (!a) return;
    a.reset().setEffectiveTimeScale(1).setEffectiveWeight(1); a.setLoop(une ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = une; a.time = depart; a.play();
    if (this.cur && fondu > 0) this.cur.crossFadeTo(a, fondu, false); else if (this.cur) this.cur.stop(); this.cur = a; this.anim = nom;
  }
  // -- repères
  versMonde(p) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), q = p.clone().multiplyScalar(this.echelle); if (this.roulis) q.applyAxisAngle(Z, this.roulis); return V(this.x + q.x * c + q.z * s, this.y + q.y, this.z - q.x * s + q.z * c); }
  versLocal(p) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = p.x - this.x, dz = p.z - this.z, q = V(dx * c - dz * s, p.y - this.y, dx * s + dz * c); if (this.roulis) q.applyAxisAngle(Z, -this.roulis); return q.multiplyScalar(1 / this.echelle); }
  dirLocal(d) { const q = d.clone().applyAxisAngle(Y, -this.yaw); return this.roulis ? q.applyAxisAngle(Z, -this.roulis) : q; }
  dirMonde(d) { const q = d.clone(); if (this.roulis) q.applyAxisAngle(Z, this.roulis); return q.applyAxisAngle(Y, this.yaw); }
  tete() { return this.versMonde(this.sq.g('head').P.clone().add(V(0, 0.09 * this.k, 0.06))); }
  // Bouche : 6,5 cm au-dessus de l'articulation de la tête, 11 cm devant (mesuré sur h_canotier, tête droite).
  bouche(dy = 0, dz = 0) { const h = this.sq.g('head'); return this.versMonde(V(0, (0.035 + dy) * this.k, (0.112 + dz) * this.k).applyQuaternion(h.Q.clone().multiply(h.Q0.clone().invert())).add(h.P)); }
  centre() { return this.versMonde(this.sq.g('pelvis').P); }

  // -- poses clés : { bassin:[x,y,z], rot, dos, tete, pg:{p,r}, pd, mg:{p|e,F,N,coude,c}, md, gg, gd }. Longueurs en mètres pour un corps de référence (enfant 0,648 ; adulte 0,924 au bassin).
  resoudre(d) {
    const S = this.sq, k = this.k; S.repos(); const A = { P: S.g('pelvis').P0.clone(), Q: euler(d.rot || [0, 0, 0]), loc: {}, pieds: {}, mains: {} }; if (d.bassin) A.P.copy(v3(d.bassin).multiplyScalar(k));
    S.setP('pelvis', A.P); S.setQ('pelvis', A.Q.clone().multiply(S.g('pelvis').Q0)); let R = A.Q.clone();
    const plie = (n, r) => { R = R.multiply(euler(r)); S.setQ(n, R.clone().multiply(S.g(n).Q0)); };
    const dos = (d.dos || [0, 0, 0]).map((a) => a / 3), te = (d.tete || [0, 0, 0]).map((a) => a / 2); plie('spine_01', dos); plie('spine_02', dos); plie('spine_03', dos); plie('neck_01', te); plie('head', te);
    if (d.epaules) COTES.forEach((s, i) => S.tourner('clavicle_' + s, Z, (i ? -1 : 1) * d.epaules));
    for (const n of TRONC) A.loc[n] = S.g(n).b.quaternion.clone();
    const Rt = S.g('spine_03').Q.clone().multiply(S.g('spine_03').Q0.clone().invert());
    COTES.forEach((s, i) => { const g = i ? -1 : 1, q = d[i ? 'pd' : 'pg'] || {}, r = euler(q.r || [0, 0, 0]), P = q.p ? v3(q.p).multiplyScalar(k).add(V(0, S.g('foot_' + s).P0.y, 0)) : S.g('foot_' + s).P0.clone(); if (!q.p) P.x = g * 0.09 * k;
      A.pieds[s] = { P, Q: r, pole: v3(d[i ? 'gd' : 'gg'] || [g * 0.15, 0, 1]) };
      const m = d[i ? 'md' : 'mg'] || { e: [g * 0.06, -0.52 * (S.enfant ? 0.72 : 1), 0.06], F: [0, -1, 0.12], N: [-g, 0, 0.1] }; let p; if (m.e) p = v3(m.e).multiplyScalar(k).applyQuaternion(Rt).add(S.g('upperarm_' + s).P); else p = v3(m.p).multiplyScalar(k);
      const dir = (a, b) => { const u = v3(a || b); return m.e ? u.applyQuaternion(Rt) : u; }; A.mains[s] = { P: p, F: dir(m.F, [0, -1, 0.1]), N: dir(m.N, [-g, 0, 0]), pole: v3(m.coude || [g * 0.4, -0.5, -1]), c: m.c || 'prise' }; });
    return A;
  }
  // Pose courante, exprimée dans le repère de l'acteur après `changer()` (par exemple un nouveau point d'origine).
  capturer(changer = null) {
    const S = this.sq, q0 = QT().setFromAxisAngle(Y, this.yaw).multiply(QT().setFromAxisAngle(Z, this.roulis)), W = {}; const mp = (n) => this.versMonde(S.g(n).P), prendre = { P: mp('pelvis'), Q: S.g('pelvis').Q.clone().multiply(S.g('pelvis').Q0.clone().invert()), loc: {}, pieds: {}, mains: {} };
    for (const n of TRONC) prendre.loc[n] = S.g(n).b.quaternion.clone();
    for (const s of COTES) { const h = mp('thigh_' + s), g = mp('calf_' + s), c = mp('foot_' + s); W[s] = { P: c, Q: S.g('foot_' + s).Q.clone().multiply(S.g('foot_' + s).Q0.clone().invert()), pole: g.sub(h.add(c).multiplyScalar(0.5)) };
      const m = S.lireMain(s), ep = mp('upperarm_' + s), co = mp('lowerarm_' + s), po = mp('hand_' + s); prendre.mains[s] = { P: this.versMonde(m.P), F: this.dirMonde(m.F), N: this.dirMonde(m.N), pole: co.sub(ep.add(po).multiplyScalar(0.5)), c: 'prise' }; }
    if (changer) changer(); const q1 = QT().setFromAxisAngle(Y, this.yaw).multiply(QT().setFromAxisAngle(Z, this.roulis)).invert().multiply(q0);
    const A = { P: this.versLocal(prendre.P), Q: q1.clone().multiply(prendre.Q), loc: prendre.loc, pieds: {}, mains: {} };
    for (const s of COTES) { A.pieds[s] = { P: this.versLocal(W[s].P), Q: q1.clone().multiply(W[s].Q), pole: this.dirLocal(W[s].pole) }; const m = prendre.mains[s]; A.mains[s] = { P: this.versLocal(m.P), F: this.dirLocal(m.F), N: this.dirLocal(m.N), pole: this.dirLocal(m.pole), c: 'prise' }; }
    return A;
  }
  appliquer(A) {
    const S = this.sq; S.repos(); S.setP('pelvis', A.P); S.setQ('pelvis', A.Q.clone().multiply(S.g('pelvis').Q0)); for (const n of TRONC) { S.g(n).b.quaternion.copy(A.loc[n]); } S.desc('spine_01');
    for (const s of COTES) { const f = A.pieds[s]; S.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, f.P, f.pole); S.setQ('foot_' + s, f.Q.clone().multiply(S.g('foot_' + s).Q0)); const m = A.mains[s]; S.poserMain(s, m.P, m.F, m.N, m.pole, m.c); }
  }
  static meler(a, b, k) {
    const l = (u, v) => u.clone().lerp(v, k), q = (u, v) => u.clone().slerp(v, k), R = { P: l(a.P, b.P), Q: q(a.Q, b.Q), loc: {}, pieds: {}, mains: {} }; for (const n of TRONC) R.loc[n] = q(a.loc[n], b.loc[n]);
    for (const s of COTES) { R.pieds[s] = { P: l(a.pieds[s].P, b.pieds[s].P), Q: q(a.pieds[s].Q, b.pieds[s].Q), pole: l(a.pieds[s].pole, b.pieds[s].pole) }; const m = a.mains[s], n = b.mains[s]; R.mains[s] = { P: l(m.P, n.P), F: l(m.F, n.F), N: l(m.N, n.N), pole: l(m.pole, n.pole), c: k < 0.5 ? m.c : n.c }; } return R;
  }
  // suite : [[t, pose, allure?], …] ; allure 'chute' accélère, 'net' freine, sinon adouci. depuis : capture (par défaut : pose courante).
  jouerCles(suite, postures, { depuis = null, planter = false } = {}) {
    const L = [[0, depuis || this.capturer()]]; for (const [t, p, al] of suite) L.push([t, this.resoudre(typeof p === 'string' ? postures[p] : p), al]); this.sq.repos();
    this.cle = { L, t: 0, duree: L[L.length - 1][0], sortie: 0 }; this.poidsCle = 1; this.plante = planter; if (!planter) for (const s of COTES) this.pieds[s].pose = null; return this.cle.duree;
  }
  // Rend le corps au clip courant, en `duree` secondes ; les pieds restent plantés et font un pas s'il le faut.
  quitterCles(duree = 0.6) { if (this.cle) { this.cle.sortie = 1 / Math.max(duree, 0.05); this.plante = true; } }
  // -- mains. cible : () => { P, F, N, pole?, c? } en repère du monde.
  viser(s, cible, duree = 0.5) { const m = this.mains[s]; m.de = m.w > 0.01 && m.derniere ? m.derniere : null; m.cible = cible; m.k = 0; m.duree = Math.max(duree, 0.05); m.voulu = 1; }
  relacher(s, duree = 0.5) { const m = this.mains[s]; m.voulu = 0; m.duree = Math.max(duree, 0.05); }
  regarder(cible) { this.regard.cible = cible; }

  // -- image
  maj(dt) {
    this.t += dt; const S = this.sq; this.rendreBrut(); this.mixer.update(dt); this.garder(); S.fk();
    // 1. pose clé
    if (this.cle) { const C = this.cle; C.t += dt; let i = 1; while (i < C.L.length - 1 && C.t > C.L[i][0]) i++; const a = C.L[i - 1], b = C.L[i], u = borne((C.t - a[0]) / Math.max(b[0] - a[0], 1e-3), 0, 1), e = b[2] === 'chute' ? u * u : b[2] === 'net' ? 1 - (1 - u) * (1 - u) : b[2] === 'droit' ? u : doux(u);
      if (C.sortie) this.poidsCle -= dt * C.sortie; if (this.poidsCle <= 0) { this.cle = null; this.poidsCle = 0; } else { const w = doux(this.poidsCle), M = Acteur.meler(a[1], b[1], e), clip = w < 1 ? this.brut : null; if (this.moduler) this.moduler(M); this.appliquer(M);
        if (clip) { this.os.forEach((o, j) => { o.b.quaternion.slerp(clip[j][1], 1 - w); o.b.position.lerp(clip[j][0], 1 - w); }); S.fk(); } } }
    // réactions du public : épaules secouées par le rire, sautillement, recul
    { const a = 1 - Math.exp(-dt * 6); this.sec = (this.sec || 0) + ((this.secousse || 0) - (this.sec || 0)) * a; this.bon = (this.bon || 0) + ((this.bond || 0) - (this.bon || 0)) * a; this.rec = (this.rec || 0) + ((this.recul || 0) - (this.rec || 0)) * a;
      if (this.sec > 0.02) { const h = Math.sin(this.t * 14 + this.x * 5); S.tourner('spine_02', X, 2.2 * this.sec * h - 2 * this.sec); S.tourner('head', X, -5 * this.sec); } if (this.rec > 0.02) { S.tourner('spine_01', X, -9 * this.rec); S.tourner('head', X, 6 * this.rec); }
      if (this.bon > 0.02) { const p = S.g('pelvis').P.clone(); p.y += 0.035 * this.bon * Math.abs(Math.sin(this.t * 8 + this.z * 3)); if (this.leger && !this.assis) { this.saute = p.y - S.g('pelvis').P.y; } else S.setP('pelvis', p); } else this.saute = 0; }
    // course d'enfant : buste penché, bras pliés, petit envol à chaque foulée (accordé à la marche accélérée, donc pas de pied qui glisse)
    this.crs = (this.crs || 0) + ((this.course || 0) - (this.crs || 0)) * (1 - Math.exp(-dt * 5)); if (this.crs > 0.02) { const c = this.crs, u = this.cur ? this.cur.time / this.cur.getClip().duration * 2 * Math.PI : 0; S.tourner('spine_01', X, 7 * c); S.tourner('spine_02', X, 4 * c); S.tourner('head', X, -8 * c);
      this.tangage = this.tangage || { l: 0, r: 0 }; for (const s of COTES) { const h = S.g('thigh_' + s).P, n = S.g('calf_' + s).P, a = Math.atan2(n.z - h.z, h.y - n.y), va = dt > 0 ? (a - this.tangage[s]) / dt : 0; this.tangage[s] = a; S.tourner('thigh_' + s, X, -a / RAD * 0.7 * c - 6 * c * Math.max(0, a)); S.tourner('calf_' + s, X, 46 * c * borne(va / 3.5, 0, 1) * (1 - borne(a / 0.6, 0, 1) * 0.5)); }
      this.saute = Math.max(this.saute || 0, 0.045 * c * this.k * Math.max(0, Math.sin(2 * u + 0.6)) ** 1.2);
      for (const s of COTES) { if (this.mains[s].w > 0.3) continue; const g = s === 'l' ? 1 : -1, b = Math.sin(u + (g > 0 ? 0 : Math.PI)), e = S.g('upperarm_' + s).P, r = 0.72 * this.k, p = V(e.x + g * 0.05 * r, e.y - (0.27 - 0.06 * b) * r, e.z + (0.12 + 0.20 * b) * r), n = S.lireMain(s); p.lerpVectors(n.P, p, c); S.poserMain(s, p, V(-g * 0.3, 0.35, 1), V(-g, 0, 0), V(g * 0.4, -0.5, -1), 'prise'); } }
    if (this.sanglot > 0) { const h = Math.max(0, Math.sin(this.t * 7.5)) * this.sanglot; S.tourner('spine_03', X, 3.5 * h); S.tourner('head', X, 2.5 * h); }
    // 2. pieds plantés
    if (!this.leger) this.planterPieds(dt);
    // 3. regard : cou et tête, borné
    { const r = this.regard; let ly = 0, tg = 0, v = 0; const c = r.cible && r.cible(); if (c) { const h = S.g('head'), d = this.versLocal(c).sub(h.P).applyQuaternion(S.g('spine_03').Q.clone().multiply(S.g('spine_03').Q0.clone().invert()).invert()); ly = Math.atan2(d.x, d.z); tg = -Math.atan2(d.y - 0.07, Math.hypot(d.x, d.z)); v = Math.abs(ly) > 2.3 ? 0 : 1; ly = borne(ly, -1.15, 1.15); tg = borne(tg, -0.5, 0.75); }
      const a = 1 - Math.exp(-dt * 5); r.w += (v - r.w) * a; if (v) { r.lacet += (ly - r.lacet) * a; r.tangage += (tg - r.tangage) * a; }
      if (r.w > 0.01) { const R3 = S.g('spine_03').Q.clone().multiply(S.g('spine_03').Q0.clone().invert()), tourne = (n, part) => { const o = S.g(n), vise = R3.clone().multiply(QT().setFromEuler(new THREE.Euler(r.tangage * part, r.lacet * part, 0, 'YXZ'))).multiply(o.Q0); S.setQ(n, o.Q.clone().slerp(vise, r.w)); }; tourne('neck_01', 0.45); tourne('head', 1); } }
    // 4. mains ; le buste se penche de lui-même quand la cible est trop loin pour le bras (jamais plus de 49 degrés)
    { let px = 0, pz = 0; if (!this.fixe) for (const s of COTES) { const m = this.mains[s]; if (m.w <= 0 || !m.cible) continue; const p = this.versLocal(m.cible().P), e = S.g('upperarm_' + s).P, d = p.clone().sub(e), L = (S.L['upperarm_' + s] + S.L['lowerarm_' + s]) * 0.94 + 0.05 * this.k, x = d.length() - L; if (x > 0) { const h = Math.hypot(d.x, d.z) || 1, a = Math.min(x / (0.42 * this.k) + (this.sup || 0), 0.85) * doux(m.w); if (a > Math.hypot(px, pz)) { px = d.x / h * a; pz = d.z / h * a; } } }
      { let r = 0; for (const s of COTES) if (this.mains[s].w > 0.5) r = Math.max(r, this.mains[s].ecart || 0); this.sup = borne((this.sup || 0) + (r > 0.003 ? Math.min(r * 14, 1.2) : -0.25) * dt, 0, 0.5); }
      const k = 1 - Math.exp(-dt * 9); this.px = (this.px || 0) + (px - (this.px || 0)) * k; this.pz = (this.pz || 0) + (pz - (this.pz || 0)) * k; const a = Math.hypot(this.px, this.pz); if (a > 0.004) { const axe = V(this.pz / a, 0, -this.px / a), g = a / RAD; S.tourner('spine_01', axe, g * 0.4); S.tourner('spine_02', axe, g * 0.35); S.tourner('spine_03', axe, g * 0.25); S.tourner('head', axe, -g * 0.45); } }
    for (const s of COTES) { const m = this.mains[s]; m.w = borne(m.w + Math.sign(m.voulu - m.w) * dt / m.duree, 0, 1); if (Math.abs(m.voulu - m.w) < 1e-4) m.w = m.voulu; if (m.w <= 0 || !m.cible) { m.ecart = 0; m.derniere = null; continue; }
      m.k = Math.min(1, m.k + dt / m.duree); const g = s === 'l' ? 1 : -1; let T = m.cible(); if (m.de && m.k < 1) { const e = doux(m.k), D = m.de; T = { P: D.P.clone().lerp(T.P, e).add(V(0, 0.03 * Math.sin(Math.PI * e), 0)), F: D.F.clone().lerp(T.F, e), N: D.N.clone().lerp(T.N, e), pole: T.pole, c: T.c }; } m.derniere = { P: T.P.clone(), F: T.F.clone(), N: T.N.clone() };
      const c = T.c || 'prise', p = this.versLocal(T.P), F = this.dirLocal(T.F), N = this.dirLocal(T.N), pole = T.pole ? this.dirLocal(T.pole) : V(g * 0.45, -0.8, -0.55);
      if (m.w < 1) { const b = S.lireMain(s, c), e = doux(m.w); p.lerpVectors(b.P, p, e); F.lerpVectors(b.F, F, e); N.lerpVectors(b.N, N, e); if (F.lengthSq() < 0.01) F.set(0, -0.3, 1); } m.ecart = S.poserMain(s, p, F, N, pole, c); m.contact = c; }
    if (this.ref && !this.leger) for (const s of COTES) { const m = this.mains[s], c = m.w > 0.4 ? m.contact : 'repos', [d, t] = ({ prise: [[34, 44, 28], 26], bout: [[44, 34, 16], 30], plat: [[5, 8, 6], 4], dessous: [[1, 2, 1], 0] })[c] || [[14, 20, 14], 8], D = m.doigts || (m.doigts = { d: [...d], t }), k = 1 - Math.exp(-dt * 9); for (let i = 0; i < 3; i++) D.d[i] += (d[i] - D.d[i]) * k; D.t += (t - D.t) * k; S.plier(s, this.ref, D.d, D.t, 0.7); }
    // 5. jupe : elle se tasse quand le corps descend, au lieu de traverser le sol
    const j = S.g('jupe'); if (j) { const h = borne(S.g('pelvis').P.y / S.haut, 0.2, 1), e = h < 0.985 ? borne((h - 0.02) / 0.98, 0.2, 1) : 1; j.b.scale.set(1 + (1 - e) * 0.35, e, 1 + (1 - e) * 0.35); if (e < 1) S.setQ('jupe', S.g('jupe').Q0); }
    if (this.tache) { const p = S.g('pelvis').P, b = 1 - borne(p.y / S.haut, 0, 1); this.tache.position.set(p.x, 0.012 - (this.saute || 0), p.z); this.tache.scale.setScalar(1 + 0.35 * b); }
    this.placer(); for (const f of this.suites || []) f(this, dt);
  }
  placer() { this.holder.position.set(this.x, this.y + (this.saute || 0), this.z); this.holder.rotation.set(0, 0, 0); this.holder.quaternion.setFromAxisAngle(Y, this.yaw); if (this.roulis) this.holder.quaternion.multiply(QT().setFromAxisAngle(Z, this.roulis)); }

  // Pied d'appui verrouillé au sol, en marche comme à l'arrêt ; à l'arrêt, un vrai petit pas dès que la pose s'écarte de l'appui.
  planterPieds(dt) {
    const S = this.sq; if (!this.plante) { for (const s of COTES) { this.pieds[s].pose = null; this.pieds[s].appui = false; } return; } const marche = this.v > 0.04, vise = {};
    for (const s of COTES) { const a = S.g('foot_' + s), b = S.g('ball_' + s), Q = a.Q.clone().multiply(a.Q0.clone().invert()); vise[s] = { a: this.versMonde(a.P), b: this.versMonde(b.P), h: (b.P.y - b.P0.y) * this.echelle, ha: (a.P.y - a.P0.y) * this.echelle, Q: QT().setFromAxisAngle(Y, this.yaw).multiply(Q) }; }
    for (const s of COTES) { const f = this.pieds[s], c = vise[s], autre = this.pieds[s === 'l' ? 'r' : 'l'];
      if (!f.pose) { if (!marche || c.h < 0.014) f.pose = { a: c.a.clone(), b: c.b.clone(), Q: c.Q.clone() }; f.pas = null; }
      else if (marche) { f.pas = null; const e = Math.hypot(c.b.x - f.pose.b.x, c.b.z - f.pose.b.z); const h = this.versMonde(S.g('thigh_' + s).P), long = Math.hypot(h.x - f.pose.b.x - c.a.x + c.b.x, h.y - c.a.y, h.z - f.pose.b.z - c.a.z + c.b.z) > (S.L['thigh_' + s] + S.L['calf_' + s]) * this.echelle * 0.997; if (c.h > 0.018 || e > 0.16 || long) { f.reste = { d: V(f.pose.b.x - c.b.x, 0, f.pose.b.z - c.b.z), t: 0 }; f.pose = null; } }
      else { const e = Math.hypot(c.b.x - f.pose.b.x, c.b.z - f.pose.b.z), r = 2 * Math.acos(Math.min(1, Math.abs(c.Q.dot(f.pose.Q)))); if (!f.pas && !autre.pas && (e > 0.045 || r > 0.3)) f.pas = { t: 0, de: { a: f.pose.a.clone(), b: f.pose.b.clone(), Q: f.pose.Q.clone() }, d: borne(0.22 + e * 0.5, 0.24, 0.42) };
        if (f.pas) { f.pas.t += dt; const u = borne(f.pas.t / f.pas.d, 0, 1), k = doux(u), D = f.pas.de; f.pose.a.lerpVectors(D.a, c.a, k); f.pose.b.lerpVectors(D.b, c.b, k); f.pose.a.y += 0.05 * Math.sin(Math.PI * u) * this.k; f.pose.b.y += 0.035 * Math.sin(Math.PI * u) * this.k; f.pose.Q.copy(D.Q).slerp(c.Q, k); if (u >= 1) f.pas = null; } }
      let corr = null, Q = null; if (f.pose) { corr = marche ? V(f.pose.b.x - c.b.x, 0, f.pose.b.z - c.b.z) : f.pose.a.clone().sub(c.a); if (!marche) Q = f.pose.Q; } else if (f.reste) { f.reste.t += dt; const k = 1 - doux(f.reste.t / 0.18); if (k <= 0) f.reste = null; else corr = f.reste.d.clone().multiplyScalar(k); }
      f.appui = !!f.pose && !f.pas && (!marche || c.h < 0.018); f.etat = f.appui ? 'appui' : 'air';
      if (corr && (corr.lengthSq() > 1e-8 || Q)) { const cible = this.versLocal(c.a.clone().add(corr)), genou = S.g('calf_' + s).P.clone().sub(S.g('thigh_' + s).P.clone().add(S.g('foot_' + s).P).multiplyScalar(0.5)), Qp = Q ? QT().setFromAxisAngle(Y, -this.yaw).multiply(Q).multiply(S.g('foot_' + s).Q0) : S.g('foot_' + s).Q.clone(), Qb = S.g('ball_' + s).b.quaternion.clone(); if (genou.lengthSq() < 1e-4) genou.set(0, 0, 1); genou.normalize().add(V(0, 0, 0.25)); S.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, cible, genou); S.setQ('foot_' + s, Qp); S.g('ball_' + s).b.quaternion.copy(Qb); S.desc('ball_' + s); } }
  }
  liberer() { this.mixer.stopAllAction(); this.holder.removeFromParent(); this.inst.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
}
