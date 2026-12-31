// La calèche au pied de la dune : elle arrive par le cours Desbiey, le cheval se met au pas et s'arrête au portail des lacets ; le cocher descend, tend la main à une dame, un monsieur suit ;
// le couple monte à pied par les lacets, la calèche repart. En 1905 on monte à pied ou en voiture : le funiculaire est de 1913 (scenes/donnees/funiculaire.js, préparé, non affiché).
// Sources : voitures de louage et fiacres sur le cours Desbiey, attestés par les cartes (ville-1900/vie-de-rue.md § 1) ; la course elle-même : évocation. La voiture est une victoria : caisse ouverte, sans portière.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { V, wrap, borne, doux, creerKit } from './kit-rue.js?v=12311432';
const VOIE = -83.7, DEPART = -56, ARRET = -3.4, FIN = 74, TROT = 1.95;
// du portail (Ancre_promenade_64) à la terrasse du pavillon (Ancre_promenade_50)
const LACETS = [[-7.5, -82.2], [-2.86, -78.02], [4.24, -76.82], [10.99, -76.1], [18, -74.34], [20.51, -71.9], [13.49, -70.1], [6.38, -69.2], [-0.77, -69.2], [-7.92, -69.19], [-15, -67.92], [-21.51, -66.24], [-16.74, -65.03], [-9.47, -64.53]];
const POSE = { bassin: [0, 0.9, 0], mg: { e: [0.05, -0.46, 0.12], F: [0, -1, 0.35], N: [-1, 0, 0.1] }, md: { e: [-0.05, -0.46, 0.12], F: [0, -1, 0.35], N: [1, 0, 0.1] } };

export async function donnerCaleche(monde, { troupe, tel, dire, relais, racine }) {
  const { scene, walker, etat } = monde, G = new THREE.Group(); G.name = 'Caleche_du_pied_de_dune'; scene.add(G); const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), glb = (n) => L.loadAsync(new URL(`../../objets/glb/${n}.glb`, racine + 'modeles/').href);
  const { Y0: SOL, hauteur, attendre, ensemble, marcher, cadrer, champ } = creerKit(monde);
  const [ca, ch] = await Promise.all([glb('caleche' + (tel ? '_lod1' : '')), glb('cheval')]); try { const m = await import('../../../../matieres/matieres.js?v=12311432'); m.adopter(ca.scene); m.adopter(ch.scene); } catch (e) { void e; } // matières communes (COORDINATION § 31)
  const Vo = { g: new THREE.Group(), x: DEPART, v: 0, y: SOL, visible: false }; Vo.g.add(ca.scene, ch.scene); ch.scene.position.z = 2.55; Vo.g.rotation.y = Math.PI / 2; Vo.g.traverse((m) => { if (m.isMesh) { m.castShadow = !tel; m.receiveShadow = true; m.frustumCulled = false; } }); G.add(Vo.g);
  const m1 = new THREE.AnimationMixer(ca.scene), m2 = new THREE.AnimationMixer(ch.scene), roule = m1.clipAction(ca.animations[0]).play(), pas = Object.fromEntries(ch.animations.map((c) => [c.name, m2.clipAction(c).play()]));
  const engager = (id, o) => troupe.engager(id, o), cocher = await engager('loin_cocher', {}), dame = await engager('loin_dame_jeune', { teinte: '#efe3cf' }), monsieur = await engager('loin_monsieur_canotier', { teinte: '#d9d2c4', echelle: 1.02 }), tous = [cocher, dame, monsieur]; tous.forEach((A) => { A.holder.visible = false; G.add(A.holder); });
  // guides : des mains du cocher au mors
  const guides = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)), new THREE.LineBasicMaterial({ color: 0x2a1a10 })); guides.frustumCulled = false; G.add(guides); const tete = ch.scene.getObjectByName('tete');

  // Repère de la voiture : z vers l'avant, x > 0 à gauche (nord), x < 0 à droite (sud, côté du portail), y au-dessus du sol.
  const monde_ = (p) => V(Vo.x + p.z, Vo.y + p.y, VOIE - p.x), CAP = Math.PI / 2;
  // Personnage attaché à la voiture : bassin et pieds donnés dans le repère de la voiture, donc aucun glissement.
  const attacher = (A, b, l, r, cap = 0) => { A.at = { b: b.clone(), l: l.clone(), r: r.clone(), cap }; A.v = 0; A.course = 0; A.jouerCles([[0.01, POSE]], {}, { planter: false }); A.moduler = (M) => { const q = A.at; M.P.copy(A.versLocal(monde_(q.b))); for (const s of ['l', 'r']) { M.pieds[s].P.copy(A.versLocal(monde_(q[s]))); M.pieds[s].P.y += A.sq.g('foot_' + s).P0.y; M.pieds[s].pole.set(s === 'l' ? 0.2 : -0.2, 0.1, 1); } }; suivre(A); };
  const suivre = (A) => { const p = monde_(A.at.b); A.x = p.x; A.z = p.z; A.y = Vo.y; A.yaw = CAP + A.at.cap; if (A.tache) A.tache.visible = A.at.b.y < 1.05; };
  const assis = (A, x, y, z, k = 1) => attacher(A, V(x, y + 0.53 * k + (A.genre === 'f' ? 0.07 : 0), z - 0.04), V(x + 0.10, y, z + 0.40), V(x - 0.10, y, z + 0.42));
  // suite de pas : [côté du pied ou null, place du pied, place du bassin, cap, durée]
  function* gravir(A, L) { for (const [s, p, b, cap, d = 0.6] of L) { const q = A.at, p0 = s && q[s].clone(), b0 = q.b.clone(), c0 = q.cap; for (let k = 0; k < 1;) { k = Math.min(1, k + (yield) / d); const e = doux(k); if (s) { q[s].lerpVectors(p0, p, e); q[s].y += 0.10 * Math.sin(Math.PI * k) + Math.max(0, p.y - p0.y) * 0.5 * Math.sin(Math.PI * k); } q.b.lerpVectors(b0, b, e); q.cap = c0 + wrap(cap - c0) * e; } } }
  const detacher = (A) => { const p = monde_(A.at.b); A.x = p.x; A.z = p.z; A.y = Vo.y; A.at = null; A.moduler = null; A.quitterCles(0.45); if (A.tache) A.tache.visible = true; };
  const parler = (A, texte, s = 2.6) => Math.hypot(walker.pos.x - A.x, walker.pos.z - A.z) < 14 && dire({ effet: 'parole', texte, s, pos: A.tete() }), bruit = (id, p) => relais({ effet: 'son', id, scene: 'caleche', pos: p });
  const rouler = (dt, vise) => { const p = walker.pos, dev = p.x - Vo.x; if (Math.abs(p.y - Vo.y) < 2 && Math.abs(p.z - VOIE) < 1.5 && dev > 0 && dev < 7.5) vise = Math.min(vise, Math.max(0, (dev - 4.6) * 0.6)); Vo.v += borne(vise - Vo.v, -1.3 * dt, 0.55 * dt); if (Vo.v < 0.02 && vise === 0) Vo.v = 0; Vo.x += Vo.v * dt; { const y = hauteur(Vo.x, VOIE); Vo.y += borne(y - Vo.y, -0.4 * dt, 0.4 * dt); } };
  const tenirGuides = () => { for (const s of ['l', 'r']) { const g = s === 'l' ? 1 : -1; cocher.viser(s, () => ({ P: monde_(V(g * 0.09, 1.62, 1.20)), F: V(1, -0.1, g * 0.25), N: V(0, -0.5, g * 1), c: 'prise' }), 0.4); } };
  // montée : portail puis lacets, tracé de l'équipe paysage (Ancre_promenade_64 à 50), jusqu'à la terrasse du pavillon
  const lacets = () => LACETS;

  const S = { phase: 'repos', t: 0, tours: 0, funiculaire: false }; let fil = null, repos = 0;
  function* scene_() {
    Vo.x = DEPART; Vo.y = hauteur(DEPART, VOIE); Vo.v = TROT; Vo.visible = true; assis(cocher, 0, 0.85, 0.85); assis(dame, -0.25, 0.48, -0.70, 0.98); assis(monsieur, 0.25, 0.48, -0.70); tenirGuides(); tous.forEach((A) => { A.present = true; A.regarder(null); });
    dame.regarder(() => V(Vo.x + 9, SOL + 9, -66)); S.phase = 'arrive'; let tr = 0;
    while (ARRET - Vo.x > 0.03) { const dt = yield, d = ARRET - Vo.x; tr -= dt; if (tr < 0) { tr = 1.6; bruit('sabots', V(Vo.x + 2.5, SOL, VOIE)); } rouler(dt, d > 13 ? TROT : Math.min(TROT, Math.max(0.12, Math.sqrt(2 * 0.17 * d)))); } Vo.v = 0; S.phase = 'arretee'; parler(cocher, 'Le casino, Madame, Monsieur. On est au pied !'); yield* attendre(1.2);
    // le cocher pose ses guides et descend à droite, face à la voiture
    cocher.relacher('l', 0.5); cocher.relacher('r', 0.5); S.phase = 'descend';
    yield* gravir(cocher, [[null, null, V(-0.10, 1.70, 1.24), -0.5, 0.8], ['r', V(-0.46, 0.82, 1.50), V(-0.30, 1.64, 1.42), -1.1, 0.7], ['l', V(-0.72, 0.42, 1.62), V(-0.60, 1.26, 1.54), -1.4, 0.8], ['r', V(-1.12, 0, 1.52), V(-0.94, 0.90, 1.58), -1.57, 0.75], ['l', V(-1.12, 0, 1.70), V(-1.12, 0.92, 1.61), -1.57, 0.5]]); detacher(cocher); yield* attendre(0.4);
    const w = (x, z) => { const p = monde_(V(x, 0, z)); return [p.x, p.z]; }; yield* marcher(cocher, [w(-1.62, 0.9), w(-1.50, 0.22)], { v: 1.05, face: CAP + Math.PI * 0.82 });
    // il tend la main, la dame la prend et descend
    const paume = () => monde_(V(-1.18, 1.06, -0.14)); cocher.regarder(() => dame.tete()); dame.regarder(() => cocher.tete()); cocher.viser('r', () => ({ P: paume().add(V(0, -0.02, 0)), F: cocher.dirMonde(V(0.25, 0.1, 1)), N: V(0, 1, 0), c: 'plat' }), 0.6); parler(cocher, 'Prenez ma main, Madame. Attention à la marche.', 2.8); yield* attendre(0.9); S.phase = 'dame';
    yield* gravir(dame, [[null, null, V(-0.24, 1.34, -0.36), -0.5, 1.0], ['r', V(-0.46, 0.48, -0.36), V(-0.36, 1.33, -0.36), -1.2, 0.6]]); dame.viser('l', () => ({ P: paume().add(V(0, 0.03, 0)), F: dame.dirMonde(V(-0.15, -0.25, 1)), N: V(0, -1, 0), c: 'plat' }), 0.7); yield* attendre(0.5);
    yield* gravir(dame, [['l', V(-0.80, 0.33, -0.36), V(-0.66, 1.17, -0.40), -1.45, 0.8], ['r', V(-1.12, 0, -0.52), V(-1.00, 0.86, -0.46), -1.57, 0.8], ['l', V(-1.14, 0, -0.34), V(-1.14, 0.88, -0.44), -1.57, 0.5]]); detacher(dame); dame.relacher('l', 0.6); cocher.relacher('r', 0.7); parler(dame, 'Merci, mon ami.', 1.8); yield* attendre(0.5); S.phase = 'monsieur';
    // elle s'écarte vers le portail ; le monsieur descend seul
    yield* ensemble(marcher(dame, [w(-1.75, -1.0), w(-2.0, -1.9)], { v: 0.9, face: CAP + Math.PI * 0.1 }), (function* () { yield* attendre(0.8); monsieur.regarder(() => dame.tete()); yield* gravir(monsieur, [[null, null, V(0.10, 1.40, -0.38), -0.5, 0.8], ['r', V(-0.14, 0.48, -0.38), V(-0.02, 1.38, -0.38), -1.0, 0.5], ['l', V(-0.46, 0.48, -0.36), V(-0.32, 1.38, -0.38), -1.4, 0.5], ['r', V(-0.80, 0.33, -0.50), V(-0.68, 1.22, -0.44), -1.57, 0.6], ['l', V(-1.14, 0, -0.34), V(-1.02, 0.91, -0.42), -1.57, 0.65], ['r', V(-1.14, 0, -0.52), V(-1.14, 0.93, -0.43), -1.57, 0.4]]); detacher(monsieur); })());
    parler(monsieur, 'Nous finirons à pied, par les lacets.', 2.8); S.phase = 'monte'; const P = lacets(), M = P.length ? P : [[-7.5, -82.2]], ecart = (o, g) => () => ((o.u || 0) + g - 0) * 0; void ecart;
    // le couple monte ; pendant ce temps le cocher remonte et la voiture repart
    const couple = ensemble(marcher(dame, M, { v: 0.86, cote: 0.34 }), (function* () { yield* attendre(0.3); yield* marcher(monsieur, [[dame.x, dame.z], ...M], { v: 0.9, cote: -0.34, avance: () => (Math.hypot(monsieur.x - dame.x, monsieur.z - dame.z) - 0.75) * 0.6 }); })());
    const voiture = (function* () { yield* attendre(1.2); cocher.regarder(null); yield* marcher(cocher, [w(-1.62, 0.9), w(-1.16, 1.60)], { v: 1, face: CAP + Math.PI / 2 }); cocher.jouer('Attente', 0.2); attacher(cocher, V(-1.16, 0.92, 1.60), V(-1.16, 0, 1.51), V(-1.16, 0, 1.70), Math.PI / 2);
      yield* gravir(cocher, [['l', V(-0.74, 0.42, 1.52), V(-1.02, 1.00, 1.58), Math.PI / 2, 0.7], ['r', V(-0.46, 0.82, 1.62), V(-0.68, 1.32, 1.56), Math.PI / 2, 0.8], ['l', V(-0.08, 0.85, 1.36), V(-0.32, 1.66, 1.46), Math.PI / 2 - 0.5, 0.7], ['r', V(-0.12, 0.85, 1.27), V(-0.06, 1.66, 1.22), 0.3, 0.6], [null, null, V(0, 1.38, 0.81), 0, 0.8]]); tenirGuides(); yield* attendre(1.2); parler(cocher, 'Allez, ma belle !', 1.6); yield* attendre(0.6); let tr2 = 0; while (Vo.x < FIN) { const dt = yield; tr2 -= dt; if (tr2 < 0) { tr2 = 1.6; bruit('sabots', V(Vo.x + 2.5, SOL, VOIE)); } rouler(dt, Vo.x - ARRET < 6 ? 0.8 : TROT); } Vo.visible = false; cocher.present = false; })();
    yield* ensemble(couple, voiture); S.phase = 'terrasse'; let g = 0; while (g < 240 && (g < 20 || dansVue(dame) || dansVue(monsieur))) g += yield; dame.present = monsieur.present = false; }
  const dansVue = (A) => Math.hypot(A.x - walker.pos.x, A.z - walker.pos.z) < 70 && champ(V(A.x, A.y + 0.9, A.z), 1.4);
  const finir = () => { fil = null; Vo.visible = false; tous.forEach((A) => { A.present = false; A.at = null; A.moduler = null; A.cle = null; A.poidsCle = 0; A.plante = true; A.v = 0; for (const s of ['l', 'r']) { A.mains[s].voulu = 0; A.mains[s].w = 0; } }); };
  const jouer = () => { finir(); fil = scene_(); fil.next(); S.t = 0; S.tours++; return S; }; finir();
  const ici = () => walker.pos.y < -8 && walker.pos.z < -52 && walker.pos.z > -150;
  function maj(dt) { G.visible = walker.pos.z < -40; if (!G.visible) return; cadrer(); if (!fil) { if (ici() && (repos -= dt) < 0) jouer(); } else if (Math.hypot(walker.pos.x, walker.pos.z + 84) < 95) { S.t += dt; try { if (fil.next(dt).done) { finir(); repos = 45; } } catch (e) { etat.erreurs.push('calèche : ' + e.message); console.error(e); finir(); repos = 1e9; } } else return;
    Vo.g.visible = Vo.visible; guides.visible = Vo.visible && cocher.mains.r.w > 0.9; if (Vo.visible) { Vo.g.position.set(Vo.x, Vo.y, VOIE); const tr = THREE.MathUtils.smoothstep(Vo.v, 1.3, 1.7), at = 1 - THREE.MathUtils.smoothstep(Vo.v, 0.02, 0.2); pas.Trot.setEffectiveWeight(tr); pas.Attente.setEffectiveWeight(at); pas.Pas.setEffectiveWeight(Math.max(0, 1 - tr - at)); pas.Pas.timeScale = Vo.v / 0.73; pas.Trot.timeScale = Vo.v / 1.86; roule.timeScale = Vo.v / 2.346; m1.update(dt); if (champ(V(Vo.x + 1, SOL + 1, VOIE), 3.5)) m2.update(dt); }
    for (const A of tous) { A.holder.visible = !!A.present && champ(V(A.x, A.y + 1, A.z), 1.6); if (!A.present) continue; if (A.at) suivre(A); if (A.holder.visible || A.at) A.maj(dt); }
    if (guides.visible) { Vo.g.updateWorldMatrix(true, true); const T = tete.getWorldPosition(V()), P = guides.geometry.attributes.position; ['l', 'r'].forEach((s, i) => { const g = s === 'l' ? 1 : -1, h = monde_(V(g * 0.09, 1.62, 1.20)); P.setXYZ(i * 2, h.x, h.y, h.z); P.setXYZ(i * 2 + 1, T.x + 0.12, T.y - 0.05, T.z - g * 0.09); }); P.needsUpdate = true; } }
  const obstacles = () => { if (!G.visible) return []; const L = tous.filter((A) => A.present && !A.at).map((A) => ({ x: A.x, y: A.y, z: A.z, r: 0.28, state: '' })); if (Vo.visible) for (const d of [-1.3, -0.4, 0.5, 1.4, 2.3, 3.2]) L.push({ x: Vo.x + d, y: Vo.y, z: VOIE, r: d > 1.5 ? 0.5 : 0.85, state: '' }); return L; };
  return { maj, obstacles, jouer, S, Vo, tous, cocher, dame, monsieur, get active() { return !!fil; }, vue: { x: -7.4, y: SOL + 0.6, z: -88.6, vx: -3.7, vz: -83.4, pitch: -0.03 } };
}
