// La fête dans la Salle Mauresque : bal (concert et banquet à la suite). Module séparé (lot « intégration humains », /home/claude/fete).
// Branché par deux lignes de monde.js :
//   import('./fete.js').then((m) => { etat.fete = m.brancherFete(window.__monde); });      // à la fin du fichier, comme le son
//   if (etat.fete) etat.fete.maj(dt);                                                      // à chaque image, après etat.vie
// Personnages : casino/js/humains.js et casino/models/humains/ (niveaux a, b, c). Rien n'est chargé tant que la salle et la vie du parc ne sont pas prêtes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloner } from 'three/addons/utils/SkeletonUtils.js';
import { buildCollider } from '../../../../casino/js/walk.js';
import { creerHumains, creerCouple, basques } from '../../../../casino/js/humains.js';
import { fusionner } from './fusion.js';
import { decorMarine, tableHuitres, couteau } from './fete-decor.js';

const ICI = import.meta.url, HUM = new URL('../../../../casino/models/humains/', ICI).href, MOB = new URL('../../../fete/', ICI).href;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, borne = THREE.MathUtils.clamp, lisse = THREE.MathUtils.smoothstep, wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI)), Y0 = 3.714;
const DAME = /^bal_(ivoire|rose|eau|mauve|ciel|nuit|paille|noire|perle|corail|verte|grise)$|^dame_/;
const TEMPS = 1.031 / 3; // un temps de la valse jouée (s) : le Beau Danube bleu à 58 mesures par minute environ (son/v2/sons/sons.json)

// ---- programme. Attesté = cité par les sources du dossier (casino/histoire.md, recherche-style/typicite-bassin.md) ; le reste est une évocation.
// Placements en repère de la salle (x est, z sud, sol à 0). luxe : retiré sur téléphone.
export const PROGRAMME = {
  bal: { nom: 'La fête de la Marine : le bal', note: 'Attesté : banquet, concert et bal donnés ici le 5 août 1904, en l’honneur du « Cassini », de la « Baliste » et de la « Bombarde ». Évocation : invités, décor, huîtres, musique.', mobilier: 'mobilier-bal.glb', preparer: (m) => { const L = []; m.traverse((o) => { if (/^(Chaise_bal_1[123]|Pupitre_0[345])$/.test(o.name)) L.push(o); else if (/^Pupitre_0[12]$/.test(o.name)) { o.scale.y = 0.80; o.position.x += 0.30; o.rotation.y -= 0.35; } }); L.forEach((o) => o.removeFromParent()); }, danse: true, table: [-2.5, 0, 4.12],
    piste: { cx: 0, cz: -0.05, rx: 2.62, rz: 2.95 },
    couples: [['bal_habit_jeune', 'bal_ivoire'], ['fete_officier_a', 'bal_rose'], ['bal_habit_c', 'bal_eau'], ['fete_officier_b', 'bal_mauve'], ['bal_habit_mur', 'bal_paille'], ['bal_habit_e', 'bal_perle', 1], ['bal_habit_f', 'bal_corail', 1]],
    gens: [
      { h: 'croupier', p: [3.02, 0, 4.55, 0], a: 'Pianiste' }, { h: 'bal_mus_a', p: [-1.6, 0.75, 6.80, PI], a: 'Violoniste', assis: 1 }, { h: 'bal_mus_b', p: [-2.6, 0.75, 6.90, PI - 0.06], a: 'Violoniste', assis: 1 },
      { h: 'bal_noire', p: [4.55, 0, -6.98, -PI / 2], a: 'Assis_discute', applaudit: 1 }, { h: 'bal_ciel', p: [4.55, 0, -6.28, -PI / 2], a: 'Assis_cafe', applaudit: 1 },
      { h: 'fete_ecailler_a', p: [-2.95, 0, 4.80, PI], a: 'Attente', ouvre: 0 }, { h: 'fete_ecailler_b', p: [-1.95, 0, 4.80, PI], a: 'Attente', ouvre: 1.9, luxe: 1 },
      { h: 'fete_garcon_b', p: [3.8, 0, -3.4, PI], luxe: 1, sert: [[3.95, -3.5, -PI / 2, 5], [3.95, 3.3, -PI / 2, 5]] }, { h: 'fete_garcon_c', p: [-0.6, 0, 4.45, PI], luxe: 1, a: 'Attente', plateau: 1 },
      { h: 'garcon_cafe', p: [-2.75, 0, -5.9, PI / 2], sert: [[-2.75, -5.9, PI / 2, 5], [-3.95, -3.6], [-3.95, 2.0, 0.5, 4], [-3.95, -3.6], [-1.9, -5.1], [2.0, -5.1], [3.7, -5.6, 1.9, 5], [2.0, -5.1]] },
      { h: 'bal_nuit', p: [2.05, 0, -6.55, 0.9], a: 'Discute', applaudit: 1, luxe: 1 },
      { h: 'bal_habit_age', p: [2.8, 0, -6.0, -2.35], a: 'Attente', applaudit: 1, luxe: 1 }, { h: 'bal_maitre', p: [-4.52, 0, -6.2, PI / 2], a: 'Attente', luxe: 1 }, { h: 'bal_habit_d', p: [-4.6, 0, -1.45, PI / 2], a: 'Assis_discute', luxe: 1 },
      { h: 'fete_officier_c', p: [-3.55, 0, 3.22, 0.75], a: 'Discute', applaudit: 1, luxe: 1 }, { h: 'bal_verte', p: [-2.72, 0, 3.30, -0.9], a: 'Rit', applaudit: 1, luxe: 1 },
      { h: 'fete_boulanger', p: [-2.6, 0, -7.0, 1.45], a: 'Rit', applaudit: 1, luxe: 1 }, { h: 'bal_habit_g', p: [-1.75, 0, -7.1, 0.3], a: 'Attente', applaudit: 1, luxe: 1 }, { h: 'bal_grise', p: [-1.5, 0, -6.25, -2.9], a: 'Discute', applaudit: 1, luxe: 1 }],
    sieges: [[4.6, -1.45, -PI / 2], [4.6, 1.45, -PI / 2], [-4.6, 1.45, PI / 2], [-4.6, 1.95, PI / 2]] },
};
const HEURES = [['bal', 0, 24]]; // concert et banquet : à venir

export function brancherFete(monde) {
  const { scene, camera, walker, etat, pieces, collisions } = monde, QS = new URLSearchParams(location.search), tel = matchMedia('(pointer:coarse)').matches || /bas/.test(QS.get('qualite') || ''), calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const G = new THREE.Group(); G.name = 'Fete'; G.position.y = Y0; G.visible = false; scene.add(G);
  const charge = new GLTFLoader(); charge.setMeshoptDecoder(MeshoptDecoder); const pause = (ms = 25) => new Promise((r) => setTimeout(r, ms));
  let env = null; const lumiere = (m) => { m.envMap = env; m.envMapIntensity = 0.42; m.needsUpdate = true; return m; };
  const U = creerHumains({ base: HUM, niveau: tel ? 'moyen' : 'haut', greffe: lumiere });
  let acteurs = [], couples = [], prog = null, nomProg = '', mobilier = null, decor = null, enCours = null, pret = false, choixVisiteur = null;

  // ---- ombres de contact
  let ombre = null; const geoO = new THREE.CircleGeometry(0.42, 20).rotateX(-PI / 2);
  function disque(o, sx, sz, y) { if (!ombre) { const c = document.createElement('canvas'); c.width = c.height = 128; const k = c.getContext('2d'), g = k.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [p, a] of [[0, 1], [0.34, 0.95], [0.44, 0.74], [0.58, 0.42], [0.78, 0.14], [1, 0]]) g.addColorStop(p, `rgba(0,0,0,${a})`); k.fillStyle = g; k.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); ombre = {}; for (const q of [0.34, 0.5, 0.66]) ombre[q] = new THREE.MeshBasicMaterial({ map: t, color: 0x1a0d06, transparent: true, opacity: q, depthWrite: false, toneMapped: false }); }
    const b = new THREE.Mesh(geoO, ombre[o]); b.scale.set(sx, 1, sz); b.position.y = y; b.renderOrder = 1; return b; }
  function ombrer(H, assis) { const f = H.genre === 'f', g = new THREE.Group(); g.add(disque(0.34, f ? 2.1 : 1.7, f ? 2.4 : 1.5, 0.004)); H.appuis = f ? [disque(0.5, 1.25, 1.6, 0.006)] : [disque(0.66, 0.42, 0.72, 0.006), disque(0.66, 0.42, 0.72, 0.006)]; if (f) { H.appuis[0].position.z = -0.16; H.appuis[0].visible = !assis; } g.add(...H.appuis); H.groupe.add(g); H.ombres = g; }
  function suivreOmbres(H) { if (H.genre === 'f') return; ['l', 'r'].forEach((s, i) => { const p = H.sq.g('ball_' + s).P, a = H.sq.g('foot_' + s).P, o = H.appuis[i]; o.position.x = p.x * 0.65 + a.x * 0.35; o.position.z = p.z * 0.65 + a.z * 0.35; o.rotation.y = Math.atan2(p.x - a.x, p.z - a.z); }); }

  // ---- un figurant
  const plateau = () => { const g = new THREE.Group(), M = (c, m, r, o) => lumiere(new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r, ...(o ? { transparent: true, opacity: o } : {}) })), t = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.014, 24), M(0xc9c2b4, 0.95, 0.25)), v = new THREE.LatheGeometry([[0.0, 0], [0.024, 0], [0.004, 0.008], [0.004, 0.05], [0.026, 0.07], [0.03, 0.13]].map(([x, y]) => new THREE.Vector2(x, y)), 12), vm = M(0xe9d9a0, 0.05, 0.08, 0.6); vm.side = THREE.DoubleSide; g.add(t); [[0.08, 0.05], [-0.07, 0.07], [0.0, -0.09], [0.1, -0.06], [-0.1, -0.03]].forEach(([x, z]) => { const m = new THREE.Mesh(v, vm); m.position.set(x, 0.008, z); g.add(m); }); return g; };
  let violon = null;
  async function figurant(s) {
    const H = await U.creer(s.h, DAME.test(s.h) ? 'f' : 'h'), A = { s, H: [H], x: s.p[0], y: s.p[1], z: s.p[2], yaw: s.p[3], v: 0, acc: 0, dist: 9, r: 0.3, halte: 3, wp: 0, state: '' }; A.holder = new THREE.Group(); A.holder.add(H.groupe);
    const noms = new Set(['Attente', s.a || 'Attente']); if (s.applaudit) noms.add('Applaudit'); if (s.sert) noms.add('Sert'); for (const n of noms) await H.clip(n);
    if (s.assis) { const bas = /^(Root|pelvis|thigh|calf|foot|ball)/, q = await H.clip('Assis_cafe').then(() => H.clips.Assis_cafe), v = H.clips[s.a], fixe = (k) => { const c = k.clone(), n = k.getValueSize(); c.times = k.times.slice(0, 1); c.values = k.values.slice(0, n); return c; }; H.clips[s.a] = new THREE.AnimationClip(s.a + '_assis', v.duration, [...v.tracks.filter((k) => !bas.test(k.name)), ...q.tracks.filter((k) => bas.test(k.name)).map(fixe)]); delete H.clips.Assis_cafe; }
    H.sq.repos(); H.sq.doigts('l', H.ref, 1); H.sq.doigts('r', H.ref, 1); A.mixer = new THREE.AnimationMixer(H.racine); A.actions = {}; for (const [n, c] of Object.entries(H.clips)) if (c) A.actions[n] = A.mixer.clipAction(c);
    if (s.sert || s.plateau) { A.tray = plateau(); A.holder.add(A.tray); H.jupe.jRayon.value = 0.15; }
    if (s.a === 'Violoniste') { violon = violon || charge.loadAsync(HUM + 'violon.glb'); const o = cloner((await violon).scene), os = {}, L = []; H.racine.traverse((b) => { if (b.isBone) os[b.name] = b; }); o.traverse((m) => { if (m.isMesh) L.push(m); }); L.forEach((m) => { m.frustumCulled = false; m.material = lumiere(m.material.clone()); H.racine.add(m); if (m.isSkinnedMesh) m.bind(new THREE.Skeleton(m.skeleton.bones.map((b) => os[b.name] || os.head), m.skeleton.boneInverses), m.bindMatrix); }); }
    if (s.assis || /Assis|Pianiste/.test(s.a || '')) { A.assise = true; const u = H.jupe; if (H.genre === 'h') u.jRayon.value = 0.12; u.jAssis.value.set(1, H.sq.L.thigh_l, 0, 0); u.jSiege.value.set(0.45, 0.2); }
    if (s.ouvre != null) { H.jupe.jRayon.value = 0.15; A.lame = couteau(lumiere); A.coquille = huitre(); A.holder.add(A.lame, A.coquille); }
    ombrer(H, A.assise); jouer(A, s.a || 'Attente', 0); A.cur.time = Math.random() * A.cur.getClip().duration; A.mixer.update(0); poser(A); A.holder.position.set(A.x, A.y, A.z); A.holder.rotation.y = A.yaw; return A;
  }
  function jouer(A, n, f = 0.4) { const a = A.actions[n] || A.actions.Attente; if (!a || a === A.cur) return; a.reset().setEffectiveWeight(1).play(); if (A.cur) { if (f) A.cur.crossFadeTo(a, f, false); else A.cur.stop(); } A.cur = a; A.anim = n; }
  const W = V, _a = V(), _b = V(), _c = V();
  function poser(A) { // après l'animation : mains, jupe, basques, ombres, plateau
    const H = A.H[0], S = H.sq; S.fk();
    if (A.tray) { const k = S.g('upperarm_l').P0.y / 1.42; _a.set(0.20 * k, 1.17 * k, 0.33 * k); S.bras('l', _a, _b.set(-0.35, 0.05, 1), _c.set(0, 1, 0), W(0.5, -1, -0.2)); S.plier('l', H.ref, [6, 8, 6], 0, 0.3); A.tray.position.set(_a.x, _a.y + 0.022, _a.z); const w = 0.012 * Math.sin(A.cur.time / A.cur.getClip().duration * 6.283) * (A.v > 0.1 ? 6 : 1); _a.set(-0.225 * k, 0.80 * k, 0.05 + w); S.bras('r', _a, _b.set(0.03, -1, 0.10), _c.set(1, 0, 0), W(-0.25, 0, -1)); S.plier('r', H.ref, [14, 20, 14], 8, 0.7); }
    if (A.lame) ecailler(A, S, H);
    if (A.assise && !/Pianiste|Applaudit|Violon/.test(A.anim)) { const p = S.g('pelvis').P; if (H.genre === 'f') { S.bras('l', W(p.x + 0.035, p.y + 0.135, p.z + 0.215), W(-0.8, -0.06, 0.55), W(0, -1, 0.15), W(0.7, -1, -0.6)); S.bras('r', W(p.x - 0.03, p.y + 0.158, p.z + 0.235), W(0.8, -0.06, 0.5), W(0, -1, 0.15), W(-0.7, -1, -0.6)); } else ['l', 'r'].forEach((s) => { const g = s === 'l' ? 1 : -1, a = S.g('thigh_' + s).P, k = S.g('calf_' + s).P; S.bras(s, a.clone().lerp(k, 0.62).add(W(0, 0.098, 0)), W(-0.25 * g, -0.12, 1), W(0, -1, 0), W(0.8 * g, -0.7, -0.5)); }); ['l', 'r'].forEach((s) => S.plier(s, H.ref, [12, 16, 10], 8, 0.8)); }
    H.jambes(); suivreOmbres(H); if (H.genre === 'h' && S.i.pans_l1 != null) basques(H, A.v > 0.1 ? 0.5 : 0, 0.6 * Math.sin(A.x * 7 + t * 1.1), 0, A.assise);
  }
  let geoH = null; const huitre = () => { if (!geoH) { geoH = new THREE.SphereGeometry(0.045, 14, 9); const q = geoH.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), k = 1 + 0.09 * Math.sin(a * 5) + 0.05 * Math.sin(a * 13); q.setXYZ(i, x * k * 1.15, y * 0.36 + 0.0025 * Math.sin(x * 260), z * k * 0.88); } geoH.computeVertexNormals(); } return new THREE.Mesh(geoH, lumiere(new THREE.MeshStandardMaterial({ color: 0x8b8573, roughness: 0.86 }))); };
  // L'écailler : l'huître tenue de la main gauche au-dessus de la table, la lame entre à la charnière, fait levier, il pose et reprend (6 s).
  function ecailler(A, S, H) { const c = (t + A.s.ouvre) % 6.2, k = S.g('upperarm_l').P0.y / 1.42, entre = lisse(c, 0.7, 1.5) - lisse(c, 3.3, 3.8), force = c > 1.5 && c < 2.6 ? Math.sin(t * 17) * 0.005 : 0, tour = lisse(c, 2.6, 3.0) - lisse(c, 3.3, 3.7), prend = lisse(c, 3.9, 4.6) - lisse(c, 5.3, 6.0), ch = (S.g('head').b.getWorldPosition(_h2), 0); void ch;
    S.tourner('spine_03', X_, 7); S.tourner('neck_01', X_, 13); S.tourner('head', X_, 12 - 5 * prend);
    const g = _a.set(0.075 + 0.17 * prend, (1.035 - 0.085 * prend) * k, 0.31 + 0.03 * prend); S.bras('l', g, _b.set(-0.62, 0.05, 0.75), _c.set(0.25, 0.95, -0.15), W(0.9, -0.8, -0.35)); S.plier('l', H.ref, [22, 34, 22], 14, 0.8); A.coquille.position.set(g.x - 0.012, g.y + 0.026, g.z + 0.008); A.coquille.rotation.set(0.1, 0.5, 0.12); A.coquille.visible = !(c > 4.4 && c < 5.1);
    const d = 0.115 - 0.050 * entre + force, m = _a.set(g.x * (1 - prend) + 0.075 * prend - d - 0.012, 1.066 * k + 0.012 * tour, 0.315); S.bras('r', m, _b.set(0.80, 0.02, 0.45), _c.set(0.15, -0.85 + 0.5 * tour, 0.35), W(-0.9, -0.7, -0.3)); S.plier('r', H.ref, [46, 58, 36], 26, 0.9); A.lame.position.set(m.x + 0.022, m.y - 0.012, m.z + 0.012); A.lame.rotation.set(tour * 0.9, 0, -PI / 2); }
  const X_ = V(1, 0, 0), _h2 = V();
  function servir(A, dt) { // le garçon : d'un point à l'autre, il s'arrête devant les invités et devant le visiteur
    const L = A.s.sert, w = L[A.wp], dx = w[0] - A.x, dz = w[1] - A.z, d = Math.hypot(dx, dz), ex = walker.pos.x - A.x, ez = walker.pos.z - A.z, e = Math.hypot(ex, ez), gene = e < 1.15 && (ex * Math.sin(A.yaw) + ez * Math.cos(A.yaw)) > 0.2 * e && Math.abs(walker.pos.y - Y0) < 1; let vise = 0;
    if (A.halte > 0) { A.halte -= dt; if (w[2] != null) A.yaw += borne(wrap(w[2] - A.yaw), -2.5 * dt, 2.5 * dt); if (A.halte <= 0) A.wp = (A.wp + 1) % L.length; } else if (d < 0.12) { if (w[3]) A.halte = w[3] * (0.8 + Math.random() * 0.6); else A.wp = (A.wp + 1) % L.length; }
    else { const q = wrap(Math.atan2(dx, dz) - A.yaw); A.yaw += borne(q, -3 * dt, 3 * dt); vise = gene ? 0 : 0.86 * Math.max(0.1, Math.cos(Math.min(Math.abs(q), 1.57))) * Math.min(1, 0.3 + d); }
    A.v += borne(vise - A.v, -3 * dt, 1.5 * dt); A.x += Math.sin(A.yaw) * A.v * dt; A.z += Math.cos(A.yaw) * A.v * dt; if (A.v > 0.1) { jouer(A, 'Sert', 0.3); A.cur.timeScale = A.v / 0.9; } else jouer(A, 'Attente', 0.35);
  }

  // ---- la danse. u : temps de valse écoulés (3 par mesure). Avec le son, u suit la mesure entendue ; sans, il avance au même tempo.
  let u = 0, allure = 1, fin = 0, silence = false, t = 0; const DUREE = 101.7;
  const cheminDe = (P, i, n) => { const M = [6, 3.5, 4, 3, 4.5, 3.5, 4][i % 7] * (calme ? 2.5 : 1), w = 2 * PI / (3 * M * TEMPS); return (s) => { const yaw = i * 1.3 - s * w; if (!i) { const a = s * 0.16; return { x: P.cx + Math.cos(a) * 0.3, z: P.cz + Math.sin(a) * 0.5, yaw }; } const a = -s * 0.115 + (i - 1) / n * 2 * PI, f = 0.94 + 0.06 * Math.sin(s * (0.05 + 0.013 * i) + i * 2.4); return { x: P.cx + Math.cos(a) * P.rx * f, z: P.cz + Math.sin(a) * P.rz * f, yaw }; }; };
  function musique() { const o = etat.son && etat.son.marche && etat.son.orchestre; if (!o) return null; const s = o.source; if (prog && prog.danse && s.def.pistes.length > 1) { s.def.pistes = ['valse']; s.ti = 0; } const p = o.position(); if (!p) return null; if (p.piste !== 'valse') return { silence: true }; const m = etat.son.moteur.info('valse')?.mesures; if (!m) return null; const k = borne(p.mesure - 1, 0, m.length - 1), a = m[k], b = m[k + 1] ?? DUREE; return { u: 3 * (k + borne((p.t - a) / (b - a), 0, 1)), reste: DUREE - p.t }; }
  function battre(dt) {
    const m = musique(); let vise = 1; fin += dt;
    if (m) { silence = !!m.silence || m.reste < 1.2; fin = silence ? DUREE : 0; } else { if (fin > DUREE + 9) fin = 0; silence = fin > DUREE; }
    if (silence) { const r = Math.ceil(u / 3 - 1e-4) * 3 - u; vise = r < 0.02 ? 0 : Math.min(1, r * 0.9 + 0.12); if (r < 0.02) { u = Math.round(u / 3) * 3; vise = 0; } } // ils finissent la mesure, pieds posés
    else if (m && m.u != null) { const e = m.u - u, q = e - 3 * Math.round(e / 3); vise = 1 + borne(q * 0.9, -0.35, 0.35); }
    allure += (vise - allure) * Math.min(1, dt * (silence ? 14 : 4)); if (silence && vise === 0) allure = 0; u += allure * dt / TEMPS;
    if (silence !== battre.s) { battre.s = silence; for (const A of acteurs) if (A.s.applaudit) jouer(A, silence ? 'Applaudit' : A.s.a, 0.5); }
  }

  // ---- mise en place d'un programme
  const nettoyer = () => { for (const A of [...acteurs, ...couples]) { if (A.mixer) A.mixer.stopAllAction(); A.H.forEach((H) => H.liberer()); A.holder.removeFromParent(); } acteurs = []; couples = []; if (mobilier) { mobilier.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); mobilier.removeFromParent(); mobilier = null; } if (decor) { decor.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); decor.removeFromParent(); decor = null; } collisions.retirer('fete'); pret = false; };
  async function monter(nom) {
    if (nom === nomProg) return enCours; quitter(true); nomProg = nom; const P = PROGRAMME[nom]; nettoyer(); prog = P; const moi = nom, abandon = () => nomProg !== moi; titrer();
    return enCours = (async () => {
      const q = pieces.bal; q.g.traverse((o) => { if (!env && o.isMesh && o.material.envMap) env = o.material.envMap; });
      const mob = (await charge.loadAsync(MOB + P.mobilier)).scene; if (abandon()) return; if (P.preparer) P.preparer(mob); let table = null; if (P.table) { table = tableHuitres({ lumiere, tel }); table.position.fromArray(P.table); decor = decorMarine({ lumiere, tel }); } mob.traverse((o) => { if (o.isMesh) lumiere(o.material); }); mobilier = new THREE.Group(); mobilier.add(mob); G.add(mobilier); const plein = new THREE.Group(); plein.add(mob); if (table) { const b = new THREE.Mesh(table.userData.solide); b.position.copy(table.position); plein.add(b); } mobilier.add(plein); G.updateMatrixWorld(true); collisions.ajouter('fete', buildCollider([plein], null)); if (table) plein.children[1].removeFromParent(); fusionner(mobilier); if (table) { mobilier.add(table); G.add(decor); G.updateMatrixWorld(true); }
      // le premier couple, le pianiste, puis tout le monde : on rend la main entre deux arrivées
      const C = (P.couples || []).filter((c) => !(tel && c[2])), n = Math.max(1, C.length - 1), F = P.gens.filter((s) => !(tel && s.luxe)), file = []; C.forEach((c, i) => file.push(async () => { const [m, f] = await Promise.all([U.creer(c[0], 'h'), U.creer(c[1], 'f')]), A = { i, H: [m, f], C: creerCouple(m, f, { temps: TEMPS, graine: i * 1.7 }), chemin: cheminDe(P.piste, i, n), holder: new THREE.Group(), r: 0.62, y: 0, x: 0, z: 0, acc: 0, dist: 9 }; A.holder.add(A.C.G); [m, f].forEach((H) => ombrer(H)); A.C.maj(u * TEMPS, A.chemin, 0, 1); if (abandon()) return [m, f].forEach((H) => H.liberer()); couples.push(A); G.add(A.holder); }));
      F.forEach((s, i) => file.splice(Math.min(file.length, 1 + i * 2), 0, async () => { const A = await figurant(s); if (abandon()) return A.H[0].liberer(); acteurs.push(A); G.add(A.holder); }));
      for (const f of file) { if (abandon()) return; try { await f(); } catch (e) { etat.erreurs.push('fête : ' + e.message); console.warn('fête', e); } await pause(tel ? 60 : 20); }
      pret = true; peindre();
    })();
  }

  // ---- niveaux de détail : budget réglé sur les images par seconde mesurées (COORDINATION § 27)
  const ETAGES = [[0, 0, 0], [0, 0, 3.6], [1, 1.9, 4.6], [1, 2.6, 6.5], [2, 3.2, 8], [4, 4, 10], [8, 5, 14]]; let etage = tel ? 2 : 5, tR = 0, nR = 0, bien = 0;
  function regler(dt) { tR += dt; nR++; if (tR < 3) return; const f = nR / tR; tR = nR = 0; if (etat.manuel || document.hidden || !G.visible) return; if (f < 26 && etage > 0) { etage--; bien = 0; } else if (f > 45 && etage < (tel ? 4 : 6)) { if (++bien > 2) { bien = 0; etage++; } } else bien = 0; }
  function detail() { const [n, da, db] = ETAGES[etage], L = []; for (const A of [...couples, ...acteurs]) for (const H of A.H) if (!H.soi) L.push([A.dist + (H.partenaire ? -9 : 0), H]); L.sort((a, b) => a[0] - b[0]); L.forEach(([d, H], i) => { const k = H.niveau === 'a' ? 1.12 : 1, l = H.niveau === 'c' ? 0.9 : 1; if (H.partenaire || (i < n && d < da * k)) { if (!H.etatA) H.chargerA(); H.montrer('a'); } else H.montrer(d < db * l ? 'b' : 'c'); }); }

  // ---- le visiteur : danser, s'asseoir
  const css = document.createElement('style'); css.textContent = `#feteB{position:absolute;top:134px;right:12px;display:flex;flex-direction:column;gap:8px;align-items:flex-end}#feteB[hidden],#feteP[hidden],#feteI[hidden]{display:none}#feteB button,#feteP button,#feteI button{min-height:50px;padding:0 16px;border:0;border-radius:12px;background:#7a2a1e;color:#fff4df;font:700 17px system-ui,sans-serif;box-shadow:0 2px 8px #0006}#feteB button.s{background:#1a120cd9;font-weight:600;font-size:15px}
#feteI{position:absolute;left:12px;right:12px;bottom:176px;margin:auto;max-width:400px;background:#1a120cd9;color:#fff4df;border-radius:12px;padding:9px 14px;font-size:14px;line-height:1.35}@media (pointer:fine){#feteI{bottom:18px}}#feteI b{display:block;font-size:16px;margin-bottom:2px}#feteI div{display:flex;gap:8px;margin-top:10px}#feteI div:empty{display:none}#feteI button{flex:1}#feteI button.s{background:#fff4df;color:#2a211c}
#feteN{position:absolute;inset:0;background:#0d0906;opacity:0;transition:opacity .35s;pointer-events:none}@media (prefers-reduced-motion:reduce){#feteN{transition:none}}`; document.head.append(css);
  const stage = document.getElementById('stage'), el = (id, h = '') => { const d = document.createElement('div'); d.id = id; d.innerHTML = h; stage.append(d); return d; }, nuit = el('feteN'), B = el('feteB'), I = el('feteI'); I.setAttribute('role', 'status'); B.hidden = I.hidden = true; let tI = 0, offre = null;
  const bouton = (txt, f, c, ou = B) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (c) b.className = c; b.onclick = f; ou.append(b); return b; };
  const bD = bouton('Danser', () => (mode ? quitter() : proposer())), bS = bouton('S’asseoir', () => (mode ? quitter() : asseoir()), 's');
  function dire(titre, txt, s, choix = []) { I.innerHTML = '<b></b><span></span><div></div>'; I.firstChild.textContent = titre; I.children[1].textContent = txt; for (const [n, f, c] of choix) bouton(n, () => { I.hidden = true; tI = 0; f && f(); }, c, I.lastChild); I.hidden = false; tI = s; }
  let titre = ''; function titrer() { if (prog) titre = prog.nom; }
  let mode = null; // null | 'cavalier' | 'dame' | 'assis'
  function peindre() { const danse = prog && prog.danse && couples.some((c) => !c.i); bD.hidden = !(danse || mode); bD.textContent = mode === 'assis' ? 'Se lever' : mode ? 'Quitter la danse' : 'Danser'; bS.hidden = !!mode || !(prog && prog.sieges) || !mobilier; }
  const proposer = () => dire('Entrer dans la valse', 'Un tour de piste au milieu des couples. Avance ou touche le bouton pour t’arrêter.', 0, [['Inviter une dame', () => danser('cavalier')], ['Être invitée', () => danser('dame'), 's']]);
  const fondu = async (f) => { nuit.style.opacity = 1; await pause(calme ? 30 : 380); f(); await pause(60); nuit.style.opacity = 0; };
  let soi = null, regard0 = 0, lent = null, retour = null, bouge = 0;
  async function danser(role) {
    const A = couples.find((c) => !c.i); if (!A || mode) return; retour = [walker.pos.x, walker.pos.z, walker.state.yaw]; const H = A.H[role === 'dame' ? 1 : 0], P = A.H[role === 'dame' ? 0 : 1]; H.chargerA(); P.partenaire = true; await fondu(() => { mode = role; soi = { A, H, P }; H.soi = true; lent = null; regard0 = walker.state.yaw = 0; walker.state.pitch = -0.05; bouge = 0; I.hidden = true; peindre(); });
  }
  const MOI = /^(Gants|Veste|Manche(?!ron)|Mancheron)/; // en vue subjective : seulement les bras
  function voirSoi() { const H = soi.H; H.b.forEach((m) => { m.visible = false; }); H.c.forEach((m) => { m.visible = false; }); (H.a || []).forEach((m) => { m.visible = !H.bras; }); if (!H.bras && H.a) { H.a.forEach((m) => { m.visible = false; }); H.bras = H.a.filter((m) => MOI.test(m.name) && m.isSkinnedMesh).map(manches).filter(Boolean); } (H.bras || []).forEach((m) => { m.visible = true; }); H.niveau = 'soi'; }
  function manches(m) { // copie du vêtement réduite aux triangles portés par les bras : ni dos ni col devant les yeux
    const G0 = m.geometry, I0 = G0.index, si = G0.attributes.skinIndex, sw = G0.attributes.skinWeight, B = m.skeleton.bones.map((b) => /^(lowerarm|hand|index|middle|ring|pinky|thumb)/.test(b.name) ? 1 : /^upperarm/.test(b.name) ? 0.75 : 0); const ok = (i) => { let w = 0; for (let k = 0; k < 4; k++) w += B[si.getComponent(i, k)] * sw.getComponent(i, k); return w > 0.35; }, L = []; for (let i = 0; i < I0.count; i += 3) { const a = I0.getX(i), b = I0.getX(i + 1), c = I0.getX(i + 2); if (ok(a) && ok(b) && ok(c)) L.push(a, b, c); } if (!L.length) return null;
    const g = new THREE.BufferGeometry(); for (const n in G0.attributes) g.setAttribute(n, G0.attributes[n]); g.setIndex(L); const o = new THREE.SkinnedMesh(g, m.material); o.bind(m.skeleton, m.bindMatrix); o.frustumCulled = false; o.name = 'Bras_' + m.name; m.parent.add(o); return o; }
  function asseoir(q) { const L = prog.sieges.filter(([x, z]) => !acteurs.some((A) => Math.hypot(A.x - x, A.z - z) < 0.4)); q = q || L.sort((a, b) => Math.hypot(a[0] - walker.pos.x, a[1] - walker.pos.z) - Math.hypot(b[0] - walker.pos.x, b[1] - walker.pos.z))[0]; if (!q) return; retour = [q[0] + Math.sin(q[2]) * 0.75, q[1] + Math.cos(q[2]) * 0.75, q[2] + PI]; fondu(() => { mode = 'assis'; soi = { q, depuis: 0 }; walker.state.yaw = q[2] + PI; walker.state.pitch = -0.04; bouge = 0; I.hidden = true; peindre(); }); }
  function quitter(sec) { if (!mode) return; const f = () => { if (soi && soi.H) { soi.H.soi = false; soi.P.partenaire = false; (soi.H.bras || []).forEach((m) => { m.visible = false; }); soi.H.niveau = ''; soi.H.montrer('b'); } mode = null; soi = null; const [x, z, y] = retour; walker.pos.y = Y0; walker.teleport(x, z, y, Y0); walker.state.pitch = 0; peindre(); }; if (sec === true) f(); else fondu(f); }
  const _h = V(), clavier = new Set(); addEventListener('keydown', (e) => { if (/^(KeyW|KeyS|ArrowUp|ArrowDown)$/.test(e.code)) clavier.add(e.code); }); addEventListener('keyup', (e) => clavier.delete(e.code)); addEventListener('blur', () => clavier.clear());
  function conduire(dt) { // la caméra suit la tête du danseur ou la chaise ; le doigt ou la souris tournent toujours le regard
    const st = walker.state; bouge = Math.abs(walker.stick.y) > 0.5 || clavier.size ? bouge + dt : 0; if (bouge > 0.55) { bouge = -9; quitter(); }
    if (mode === 'assis') { const q = soi.q; walker.pos.set(q[0], Y0, q[1]); camera.position.set(q[0] + Math.sin(q[2]) * 0.10, Y0 + 1.17, q[1] + Math.cos(q[2]) * 0.10); camera.rotation.set(st.pitch, st.yaw, 0, 'YXZ'); soi.depuis += dt; if (!soi.offre && soi.depuis > 9 && prog.danse && !silence && couples.some((c) => !c.i)) { soi.offre = true; dire('On t’invite à danser', '« Mademoiselle, voulez-vous me faire l’honneur de cette valse ? »', 14, [['Accepter', () => { quitter(true); danser('dame'); }], ['Plus tard', null, 's']]); } return; }
    const { A, H, P } = soi; voirSoi(); H.sq.g('head').b.getWorldPosition(_h); P.sq.g('head').b.getWorldPosition(_p); const c = A.chemin(u * TEMPS), dx = _p.x - _h.x, dz = _p.z - _h.z, vers = Math.atan2(-dx, -dz), YEUX = 0.075; // vers : cap qui met le visage au centre de l'image
    const rec = mode === 'dame' ? 0.26 : 0.12, X = _h.x + Math.sin(vers) * rec, Z = _h.z + Math.cos(vers) * rec, Y = _h.y + YEUX + (_p.y - _h.y) * 0.8; if (!lent) lent = { x: X, y: Y, z: Z, yaw: vers }; const k = 1 - Math.exp(-dt * 12), kr = 1 - Math.exp(-dt * 10); lent.x += (X - lent.x) * k; lent.y += (Y - lent.y) * k; lent.z += (Z - lent.z) * k; lent.yaw += wrap(vers - lent.yaw) * kr;
    st.yaw = borne(st.yaw, -1.9, 1.9); camera.position.set(lent.x, lent.y, lent.z); camera.rotation.set(st.pitch, lent.yaw + st.yaw, 0, 'YXZ'); walker.pos.set(c.x, Y0, c.z); st.speedNow = 0;
    regarder(P, camera.position); }
  const _p = V(), _r = V(), _f1 = V(), _q1 = new THREE.Quaternion();
  function regarder(P, cible) { // le ou la partenaire tourne la nuque puis la tête vers tes yeux, sans dépasser ce qu'un cou permet
    const S = P.sq, o = S.g('head'), r = S.os[0].b.parent; r.updateWorldMatrix(true, false); r.worldToLocal(_r.copy(cible)); S.fk(); _r.sub(o.P); _r.y -= 0.075; _f1.set(0, 0, 1).applyQuaternion(_q1.copy(o.Q0).invert()).applyQuaternion(o.Q);
    const ya = borne(wrap(Math.atan2(_r.x, _r.z) - Math.atan2(_f1.x, _f1.z)), -1.15, 1.15) * 180 / PI, pi = borne(Math.atan2(_f1.y, Math.hypot(_f1.x, _f1.z)) - Math.atan2(_r.y, Math.hypot(_r.x, _r.z)), -0.35, 0.35) * 180 / PI;
    S.tourner('neck_01', Y_, ya * 0.4); S.tourner('head', Y_, ya * 0.6); const w = Math.atan2(_r.x, _r.z); _f1.set(Math.cos(w), 0, -Math.sin(w)); S.tourner('head', _f1, pi); }
  const Y_ = V(0, 1, 0);

  // ---- obstacles : on s'ajoute aux promeneurs du parc et de la rue, sans les remplacer
  { const poserPlace = walker.setPlace, miens = () => { const L = []; if (!G.visible || mode) return L; for (const A of couples) L.push({ x: A.x, y: Y0, z: A.z, r: A.r, state: 'valse' }); for (const A of acteurs) if (!A.assise) L.push({ x: A.x, y: Y0 + A.y, z: A.z, r: A.r, state: '' }); return L; }; walker.setPlace = (c, o, f) => poserPlace(c, o, () => [...(f ? f() || [] : []), ...miens()]); if (walker.collider) walker.setPlace(walker.collider, null, etat.rue ? etat.rue.obstacles : null); }

  // ---- à chaque image
  const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(); let image = 0, tD = 0, annonce = false, attente = 0;
  const auProgramme = () => { if (choixVisiteur) return choixVisiteur; const h = +new Date().toLocaleString('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }) % 24; return (HEURES.find(([, a, b]) => h >= a && h < b) || HEURES[0])[0]; };
  function maj(dt) {
    dt = Math.min(dt, 0.1); t += dt; image++; const q = pieces.bal, dedans = etat.lieu === 'bal'; if (!q) return;
    if (!nomProg) { attente += dt; if (dedans || (etat.vie && attente > 3) || attente > 45) monter(auProgramme()).catch((e) => etat.erreurs.push('fête : ' + e.message)); return; }
    G.visible = q.g.visible; B.hidden = !dedans; if (!dedans) { I.hidden = true; annonce = false; if (mode) quitter(true); }
    if (!G.visible) return; if (tI > 0 && (tI -= dt) <= 0) I.hidden = true; if (dedans && !annonce && prog) { annonce = true; dire(titre, prog.note, 9); peindre(); }
    if (decor) decor.userData.maj(t); if (prog.danse) battre(dt); regler(dt); camera.updateMatrixWorld(); _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _f.setFromProjectionMatrix(_m); const cam = camera.position;
    for (const A of couples) { const c = A.chemin(u * TEMPS); A.x = c.x; A.z = c.z; _s.center.set(A.x, Y0 + 0.9, A.z); _s.radius = 1.5; const moi = soi && soi.A === A, on = moi || _f.intersectsSphere(_s); A.dist = _s.center.distanceTo(cam); A.holder.visible = on; A.acc += dt; if (!on) { A.acc = Math.min(A.acc, 0.1); continue; } if (!moi && tel && A.dist > 3.5 && (image + A.i) % 2) continue; A.C.maj(u * TEMPS, A.chemin, Math.min(A.acc, 0.1), Math.min(1, allure)); A.H.forEach(suivreOmbres); A.acc = 0; }
    acteurs.forEach((A, i) => { if (A.s.sert) { servir(A, dt); A.holder.position.set(A.x, A.y, A.z); A.holder.rotation.y = A.yaw; } _s.center.set(A.x, Y0 + A.y + 0.9, A.z); _s.radius = 1.2; const on = _f.intersectsSphere(_s); A.dist = _s.center.distanceTo(cam); A.holder.visible = on; A.acc += dt; if (!on) return; if ((image + i) % (A.dist < 3.5 && !tel ? 1 : A.dist < 6 ? 2 : 3)) return; A.mixer.update(Math.min(A.acc, 0.25)); A.acc = 0; poser(A); });
    if ((tD += dt) > 0.15) { tD = 0; detail(); } if (mode) conduire(dt);
  }
  return { maj, G, PROGRAMME, danser, asseoir, quitter, choisir(n) { choixVisiteur = n; return monter(n); }, get acteurs() { return acteurs; }, get couples() { return couples; }, get pret() { return pret; }, get mode() { return mode; }, get etat() { return { u, allure, silence, etage, nomProg }; }, monter };
}
