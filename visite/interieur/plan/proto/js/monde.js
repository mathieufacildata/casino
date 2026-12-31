// Prototype « un seul bâtiment » : le parc, les perrons, la galerie et toutes les salles dans un même repère, sans téléportation.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCollider, createWalker, WALK } from '../../../../casino/js/walk.js?v=12311407';
import { createRendu } from './rendu-piece.js?v=12311407';
import { decouper } from './decoupe.js?v=12311407';
import { assembler } from './collisions.js?v=12311407';
import { PIECES, LIEUX, visibles, NON_SOLIDES, SOUS } from './pieces.js?v=12311407';
import { creerPlan } from './plan.js?v=12311407';
import { brancherDeplacements } from './deplacements.js?v=12311407'; // radar, clic sur la carte, vélo
import { fusionner } from './fusion.js?v=12311407';
import { creerEclairage } from './eclairage.js?v=12311407';
import * as OBJETS from '../../../../objets/pose.js?v=12311407'; // bancs, becs de gaz, orangers (lot « objets »)
import * as MATIERES from '../../../../matieres/appliquer.js?v=12311407'; // bois, métaux, verres, tissus (lot « objets »)
import { creerRue } from '../../../../rue/rue-module.js?v=12311407'; // la rue du Casino (lot ville-gen)
import { creerVilleHiver } from '../../../../ville-hiver/ville-hiver-module.js?v=12311407'; let ville = null;
import { creerPanorama } from '../../../../panorama/panorama-module.js?v=12311407'; let pano = null;
let rue = null;
import { creerFront } from '../../../../front/front-module.js?v=12311407'; /* front de mer (lot front-de-mer) */
let front = null;
import { creerMarins } from '../../../../marins/marins-module.js?v=12311407'; /* chapelle et croix des Marins, jetées (lot marins) */
let marins = null;
import { creerRues } from '../../../../rues/rues-module.js?v=12311407'; /* rues commerçantes (lot rues-commercantes) */
let rues = null;

const QS = new URLSearchParams(location.search), $ = (i) => document.getElementById(i), canvas = $('gl'), stage = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
THREE.Cache.enabled = true; // les matières photographiques, demandées par chaque pièce, ne sont lues qu'une fois
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, 0.06, 900);
const principal = createRendu(renderer, QS); renderer.setPixelRatio(Math.min(devicePixelRatio, principal.qualite.pixel));
const loader = new GLTFLoader(), charger = (u) => new Promise((ok, ko) => loader.load(u, ok, undefined, ko));
const pm = new THREE.PMREMGenerator(renderer), envDehors = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
const soir = QS.get('moment') === 'soir', EXPO = { dehors: soir ? 0.95 : 0.62, dedans: 1.08 };

// --- dehors : lumière du jour, sol provisoire (le vrai parc se branche avec ?parc=1)
scene.background = new THREE.Color(soir ? 0x26304a : 0xb9cfe6); scene.fog = new THREE.Fog(scene.background, 90, 420);
const soleil = new THREE.DirectionalLight(soir ? 0xffa86a : 0xfff0d8, soir ? 0.9 : 3.4), ciel = new THREE.HemisphereLight(soir ? 0x5c6f9c : 0xdce9ff, 0x9a8660, soir ? 0.8 : 1.5);
soleil.position.set(-46, 52, 60); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); Object.assign(soleil.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 190 }); soleil.shadow.bias = -0.0006; soleil.shadow.normalBias = 0.05; soleil.shadow.autoUpdate = false; scene.add(soleil, ciel);
// Version d'essai : lumière d'appoint tant que la lumière des salles n'est pas calculée (cuisson).
const appoint = new THREE.HemisphereLight(0xe6eeff, 0xc9b38c, 1.6), lampe = new THREE.PointLight(0xffd9a0, 0, 26, 1.2), JOUR = new THREE.Color(0xe6eeff), GAZ = new THREE.Color(0xffe2b8); scene.add(appoint, lampe); let forceSoleil = null;
const AMB = { bal: 2.3, cafe_est: 1.7, cafe_ouest: 1.7, cercle: 1.6, passages: 1.9, musique: 1.7, lecture: 1.7, galerie: 1.8, parc: 1.7 }, LAMPE = { bal: [0, 9, 0, 60], cafe_est: [11, 2.7, -13, 14], cafe_ouest: [-11, 2.7, -13, 14], cercle: [-11, 2.7, -3, 14], musique: [10.2, 7.6, -3.1, 34], lecture: [-10.2, 7.6, -3.1, 34], 'passagesGrande cuisine': [10.9, 2.5, -0.5, 12] };
const sol = new THREE.Mesh(new THREE.PlaneGeometry(500, 500, 40, 40), new THREE.MeshStandardMaterial({ color: 0xcdb98f, roughness: 1 })); sol.rotation.x = -Math.PI / 2; sol.name = 'Sol'; sol.receiveShadow = true; sol.position.y = -0.004;

const collisions = assembler(), pieces = {}, etat = { lieu: 'parc', pret: false, erreurs: [], expo: EXPO.dehors, marche: 0, chargees: 0, total: Object.keys(PIECES).length };
const walker = createWalker(camera, canvas, { pad: $('pad'), knob: $('knob') });

// Bouchon : tant qu'une pièce n'est pas prête, on ne peut pas y entrer (jamais d'écran noir ni de vide).
function bouchon(nom, on) {
  const cle = 'bouchon-' + nom; if (!on) return collisions.retirer(cle);
  const g = new THREE.Group(); LIEUX.filter((l) => l[0] === nom).forEach(([, b]) => { const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), m = new THREE.Mesh(new THREE.BoxGeometry(s.x, Math.min(s.y, 3.4), s.z)); m.position.set(c.x, b.min.y + 0.6 + Math.min(s.y, 3.4) / 2, c.z); g.add(m); }); g.updateMatrixWorld(true); collisions.ajouter(cle, buildCollider([g], null));
}
const transparent = (m, o) => { m.transparent = true; m.opacity = o; m.depthWrite = false; m.side = THREE.DoubleSide; m.needsUpdate = true; };
async function batiment() {
  const b = await charger('../batiment/batiment_visite.glb'), R = [b.scene]; R.forEach((r) => { r.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const m = o.material; if (etat.parc) { m.envMap = null; m.envMapIntensity = 1.5; } else { m.envMap = envDehors; m.envMapIntensity = 0.35; }
    if (m.name === 'Vitrage_clair') { transparent(m, 0.2); o.castShadow = false; } if (m.name === 'Lanterne') m.emissiveIntensity = soir ? 3 : 0.3; if (/^Coupole_[NS]$/.test(m.name)) { m.emissive.set(0xffffff); m.emissiveIntensity = soir ? 0.5 : 0; }
    if (/_zinc$/.test(o.name) || /_zinc$/.test(m.name)) o.visible = false; }); scene.add(r); });
  // Fonds sombres derrière les vitres et les portes d'une salle de l'étage tant qu'elle n'est pas affichée (vue de loin).
  const noir = new THREE.MeshBasicMaterial({ color: 0x120b08 }), fb = new THREE.Mesh(new THREE.BoxGeometry(11, 8, 0.1), noir), aile = (x) => { const o = new THREE.Mesh(new THREE.BoxGeometry(8.7, 8.0, 14.8), noir); o.position.set(x, 7.78, -0.25); scene.add(o); return o; }; fb.position.set(0, 7.75, -7.55); scene.add(fb); etat.fonds = { bal: fb, musique: aile(10.5), lecture: aile(-10.5) };
  etat.pres = b.scene; charger('../batiment/batiment_loin.glb').then((q) => { q.scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material; m.envMap = etat.parc ? null : envDehors; m.envMapIntensity = etat.parc ? 1.5 : 0.35; if (/_zinc$/.test(o.name)) o.visible = false; } }); q.scene.visible = false; scene.add(q.scene); etat.loin = q.scene; }).catch(() => {});
  scene.updateMatrixWorld(true); collisions.ajouter('batiment', buildCollider(R, null, { skip: /^(Coupole)/ })); soleil.shadow.needsUpdate = true;
}
async function piece(nom) {
  const D = PIECES[nom], rendu = createRendu(renderer, QS, { base: 'rendu/', mat: '../../../casino/models/rendu/mat/', tour: !!D.tour });
  const leger = D.tel && /bas|moyen/.test(principal.niveau), voulu = soir ? 'soir' : 'jour', C = D.cuites || [], amb = C.includes(voulu) ? voulu : C[0]; // lumière calculée : ambiance demandée, sinon celle qui existe
  const [gl, B] = await Promise.all([charger(leger ? D.tel : D.url), amb ? rendu.chargerCuisson(leger && D.cuissonTel || D.cuisson, amb) : null]), g = new THREE.Group(), root = gl.scene; g.name = 'Piece_' + nom; root.updateMatrixWorld(true);
  const cuit = !!(B && rendu.habiller(root, gl.parser, B)); g.add(root); g.position.fromArray(D.pos); if (D.tour) g.rotation.y = Math.PI; scene.add(g); g.updateMatrixWorld(true);
  for (const q of D.objets || []) try { const a = root.getObjectByName(q.ancre), o = (await charger(q.tel && /bas|moyen/.test(principal.niveau) ? q.tel : q.url)).scene; o.name = 'Objet_' + q.ancre.slice(13); o.position.copy(a.position); o.quaternion.copy(a.quaternion); root.add(o); o.traverse((m) => { if (m.isMesh) { m.userData.objet = true; m.material.envMap = envDehors; } }); } catch (e) { etat.erreurs.push(q.url + ' : ' + e.message); }
  g.updateMatrixWorld(true); if (D.deplacer) { const l = []; root.traverse((o) => { if (D.deplacer.si.test(o.name) && !(o.parent && D.deplacer.si.test(o.parent.name))) l.push(o); }); l.forEach((o) => { o.position.z += D.deplacer.dz; }); const src = []; root.traverse((o) => { let h = o; while (h && !D.deplacer.copie.test(h.name)) h = h.parent; if (o.isMesh && h) src.push(o); }); src.forEach((o) => { const c = o.clone(false); c.name = 'Copie_mur_nord'; o.parent.add(c); c.updateWorldMatrix(true, false); if (!decouper(c, D.deplacer.oter) || !c.geometry.attributes.position.count) { c.removeFromParent(); return; } c.position.z += D.deplacer.dz; }); g.updateMatrixWorld(true); }
  if (D.ecarter) { const vus = new Set(); root.traverse((o) => { let h = o; while (h && !D.ecarter.test(h.name)) h = h.parent; if (!o.isMesh || !h || vus.has(o.geometry)) return; vus.add(o.geometry); const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < 2.5) { const x = P.getX(i); P.setX(i, x < 0 ? -0.7 + (x + 0.7) * 0.36 : 0.7 - (0.7 - x) * 0.6); } P.needsUpdate = true; o.geometry.computeVertexNormals(); }); }
  const aCacher = []; root.traverse((o) => { if (D.cacher && D.cacher.test(o.name)) aCacher.push(o); }); aCacher.forEach((o) => o.removeFromParent());
  const mailles = []; root.traverse((o) => { if (o.isMesh) mailles.push(o); });
  for (const p of D.percer || []) for (const m of mailles) { let n = m; if (p.sauf) { let h = m; while (h && !p.sauf.test(h.name)) h = h.parent; if (h) continue; } if (p.si) { while (n && !p.si.test(n.name)) n = n.parent; if (!n) continue; } decouper(m, p.b); }
  mailles.forEach((m) => (Array.isArray(m.material) ? m.material : [m.material]).forEach((q) => { if (/^Vitrage/.test(q.name)) transparent(q, 0.22); if (!cuit) { q.envMap = envDehors; q.envMapIntensity = 0.5; q.emissive && q.emissiveIntensity > 6 && (q.emissiveIntensity = 6); } }));
  if (/^(cafe|cercle)/.test(nom)) await MATIERES.piece(g, renderer, cuit);
  if (B) { rendu.activer(B, g.position); g.traverse((o) => { if (o.isMesh && o.userData.objet && !Array.isArray(o.material)) o.material = rendu.personnage(o.material); }); } g.visible = false; const cB = new THREE.Box3().setFromObject(g), c = buildCollider([g], null, { skip: NON_SOLIDES, posts: /^Palmier/ });
  const lots = QS.get('fusion') === '0' ? { gros: g, detail: new THREE.Group() } : fusionner(g); // une maille par matière : gros œuvre d'un côté, meubles et lustres de l'autre
  const miroirs = []; if (!cuit) g.traverse((o) => { if (o.isMesh && o.material.name === 'Miroir') { o.material = new THREE.MeshBasicMaterial({ name: 'Miroir', color: 0xa39a88 }); miroirs.push(o); } });
  pieces[nom] = { miroirs, nom, boite: cB, lots, D, g, root, rendu, B, cuit, collider: c }; collisions.ajouter(nom, c); bouchon(nom, false); etat.chargees++; $('charge').textContent = etat.chargees < etat.total ? 'Les salles arrivent : ' + etat.chargees + ' sur ' + etat.total : ''; return pieces[nom];
}
// Glaces sans cuisson : une seule prise de vue de la pièce, à la première visite, sert de reflet.
function refleter(q) {
  const M = q.miroirs; q.miroirs = []; const cible = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.CubeCamera(0.1, 60, cible); c.position.copy(q.boite.getCenter(new THREE.Vector3())); c.position.y = walker.pos.y + 1.9;
  scene.add(c); M.forEach((m) => { m.visible = false; }); c.update(renderer, scene); scene.remove(c); M.forEach((m) => { m.visible = true; m.material.envMap = cible.texture; m.material.color.set(0xf4f0e6); m.material.needsUpdate = true; });
}
let tMiroir = 0;
const lieuDe = (p) => { for (const [n, b] of LIEUX) if (b.containsPoint({ x: p.x, y: p.y + 0.4, z: p.z })) return n; return 'parc'; };
const NOMS = { parc: ['Parc du casino', ''], galerie: ['Galerie et terrasse', 'attesté'] };
function majLieu() {
  const n = lieuDe(walker.pos); if (n !== etat.lieu) { etat.lieu = n; dispatchEvent(new CustomEvent('casino:place', { detail: n })); }
  const D = PIECES[n], ss = SOUS({ x: walker.pos.x, y: walker.pos.y + 0.4, z: walker.pos.z }), [t, c] = D ? [ss || D.nom, D.certitude] : NOMS[n]; if ($('ou').dataset.n !== n + ss) { $('ou').dataset.n = n + ss; $('ou').querySelector('b').textContent = t; $('ou').querySelector('small').textContent = c; }
  const V = visibles(n, walker.pos.x, -walker.pos.z, ss); for (const k in pieces) { const q = pieces[k], ici = k === n, d = ici ? 0 : q.boite.distanceToPoint(camera.position), v = ici || (V.includes(k) && d < 20); q.g.visible = v; if (v) q.lots.detail.visible = ici || d < 5.5 || ss === 'Escalier intérieur' && k !== 'bal'; }
  for (const k in etat.fonds || {}) etat.fonds[k].visible = !(pieces[k] && pieces[k].g.visible);
  if (etat.loin) { const f = Math.hypot(Math.max(0, Math.abs(walker.pos.x) - 18), Math.max(0, Math.abs(walker.pos.z) - 18)) > 24; etat.pres.visible = !f; etat.loin.visible = f; }
}
function aller(nom) { // raccourci : seul déplacement qui ne se fait pas en marchant
  const D = PIECES[nom], P = { parc: [-9, -30, -0.35, 0.5], galerie: [-13, 14.6, 0.6, 3.8] }[nom] || D.depart; if (D && !pieces[nom]) return; walker.pos.y = P[3]; walker.teleport(P[0], -P[1], P[2], P[3]); walker.state.pitch = 0; majLieu();
}
const plan = creerPlan($('plan'), { aller, pret: (n) => n === 'parc' || n === 'galerie' || !!pieces[n] });
$('bPlan').onclick = () => plan.basculer();
if ($('bRue')) $('bRue').addEventListener('click', () => { if (!rue) { location.href = '../../../rue/'; return; } if (walker.pos.y < -12) return aller('parc'); walker.pos.y = -21.6; walker.teleport(0.5, -92, 0, -21.6); walker.state.pitch = 0; }); // raccourci, même page

function taille() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix(); }
addEventListener('resize', taille); taille();
let avant = performance.now(), images = 0; const perf = { ms: 0 };
// Économie : ce que le relief ou la distance cachent sort de l'image par son calque (sans toucher à .visible, que d'autres pilotent).
const ECO = { t: 0, H: new Map() };
function economiser() { if (++ECO.t % 20) return; const p = walker.pos, bas = p.y < -14 && p.z < -105, V = new THREE.Vector3(); const mettre = (o, cache) => { if (!o || ECO.H.get(o) === cache && !cache) return; ECO.H.set(o, cache); o.traverse((q) => { if (cache) { if (q.layers.isEnabled(0)) { q.layers.disable(0); q.userData.eco = true; } } else if (q.userData.eco) { q.layers.enable(0); q.userData.eco = false; } }); };
  if (etat.parc) for (const o of (ECO.M ||= (() => { const T = []; etat.parc.root.traverse((q) => { if (/^(Mobilier$|Objet_)/.test(q.name)) T.push(q); }); return T; })())) mettre(o, bas);
  const C = ECO.C ||= scene.getObjectByName('Caleche_du_pied_de_dune'); if (C && C.children[0]) mettre(C, Math.abs(p.z + 95) > 85); const L = scene.getObjectByName('Voiture_de_louage'); if (L) { L.getWorldPosition(V); mettre(L, Math.hypot(V.x - p.x, V.z - p.z) > 80); } }
function image(now = performance.now(), dtForce, sansDessin) {
  const dt = dtForce ?? Math.min(0.1, (now - avant) / 1000); perf.ms += ((now - avant) - perf.ms) * 0.1; avant = now; if (!etat.pret) return;
  walker.update(dt); majLieu();
  if (ville) ville.maj(dt, camera, walker.pos); if (pano) pano.maj(dt, camera, walker, { front, rue });
  if (rue) { if (!(front && front.eteintRue && walker.pos.z < -414)) rue.maj(dt, camera, walker.pos); if (front) front.maj(dt, camera, walker.pos); if (rues) rues.maj(dt, camera, walker.pos); const l = etat.lieu === 'parc' && ((marins && marins.lieu(walker.pos)) || (rues && rues.lieu(walker.pos)) || (front && front.lieu(walker.pos)) || rue.lieu(walker.pos) || (ville && ville.lieu(walker.pos))), n = l ? l.nom : 'parc'; if ($('ou').dataset.rue !== n) { $('ou').dataset.rue = n; if (l) { $('ou').querySelector('b').textContent = l.nom; $('ou').querySelector('small').textContent = l.note; } else $('ou').dataset.n = ''; } etat.rue = rue; if (marins) marins.maj(dt, camera, walker.pos); if (walker.pos.y < -12) for (const k in pieces) pieces[k].g.visible = false; } // en bas, aucune salle n'est visible
  const dedans = !!PIECES[etat.lieu]; { if (forceSoleil == null) forceSoleil = soleil.intensity; const k = Math.min(1, dt * 3); const cuite = dedans && pieces[etat.lieu] && pieces[etat.lieu].cuit; appoint.intensity += ((AMB[etat.lieu] ?? 1.7) * (QS.get('amb') || 1) * (cuite ? 0.35 : 1) - appoint.intensity) * k; appoint.color.lerp(dedans ? GAZ : JOUR, k); soleil.intensity += ((dedans ? forceSoleil * 0.12 : forceSoleil) - soleil.intensity) * k; const l = !cuite && (LAMPE[$('ou').dataset.n] || LAMPE[etat.lieu]); if (l) { lampe.position.set(l[0], l[1], l[2]); } if (!dedans && etat.lieu === 'parc' && walker.pos.z < -8) appoint.intensity = Math.min(3, appoint.intensity + k * 2.2); lampe.intensity += ((l ? l[3] : 0) - lampe.intensity) * k; } etat.expo += ((dedans ? EXPO.dedans : EXPO.dehors) - etat.expo) * Math.min(1, dt * 2.6); renderer.toneMappingExposure = etat.expo; // l'oeil s'habitue en une demi-seconde
  { const q = pieces[etat.lieu]; tMiroir = q && q.miroirs.length ? tMiroir + dt : 0; if (tMiroir > 1.2 && !sansDessin) { tMiroir = 0; refleter(q); } } // la lumière est installée : on prend le reflet
  plan.maj(walker.pos.x, -walker.pos.z, walker.pos.y > 2 ? 1 : 0, walker.state.yaw); if (etat.depl) etat.depl.maj(dt); if (etat.tierce) etat.tierce.maj(dt); if (etat.vie) etat.vie.maj(dt); if (etat.fete) etat.fete.maj(dt); if (etat.salons) etat.salons.maj(dt); (etat.eclairage ||= creerEclairage({ scene, pieces, etat })).maj(dt); if (etat.parc) { etat.parc.update(camera); OBJETS.maj(camera); economiser(); } images++;
  if (etat.son) etat.son.maj(dt); if (etat.dialogues) etat.dialogues.maj(dt); /* après la rue et la vie du parc */ // son (lot « son »)
  if (!sansDessin) principal.dessiner(scene, camera, true, dt); if (dtForce == null) regler(now);
}
// Finesse automatique : baisse la résolution si le téléphone peine, la remonte doucement s'il est à l'aise.
const PR = Math.min(devicePixelRatio, principal.qualite.pixel); let pr = PR, tF = 0, nF = 0, aise = 0;
function regler(now) { nF++; if (!tF) { tF = now; nF = 0; return; } if (now - tF < 2000) return; const f = nF * 1000 / (now - tF); tF = now; nF = 0; $('ips').textContent = Math.round(f) + ' images/s'; if (!etat.complet || document.hidden) return; let n = pr; if (f < (etat.vise || 27)) { n = Math.max(etat.vise ? 0.9 : 0.6, pr * 0.85); /* etat.vise : cadence demandée par une salle (bal : 40 sur ordinateur) */ aise = 0; } else if (f > 50 && ++aise > 3) { n = Math.min(PR, pr * 1.1); aise = 0; } if (Math.abs(n - pr) > 0.02) { pr = n; renderer.setPixelRatio(pr); taille(); } }
async function lancer() {
  $('etatc').textContent = 'Le casino ouvre ses portes…'; scene.add(sol); sol.updateMatrixWorld(true); Object.keys(PIECES).forEach((n) => bouchon(n, true));
  if (QS.get('parc') === '1') try { // le vrai parc de l'équipe paysage, lu dans casino/ (jamais modifié)
    const { loadLandscape } = await import('../../../../casino/js/landscape.js?v=12311407'), L = await loadLandscape('../../../casino/models/paysage/', renderer);
    if (L) { sol.visible = false; /* le sol provisoire traversait celui du parc */ const lune = new THREE.DirectionalLight(0x9fb4ff, 0); scene.add(lune, L.root); const h = 34, S = new THREE.Vector3(-0.52, 0.56, 0.64).normalize(); EXPO.dehors = 0.32 * L.regler({ sun: soleil, moonL: lune, hemi: ciel, dirSoleil: S, dirLune: S, h, phase: 0.5, lune: 0, couvert: 0.1, brume: 0, mois: 6, fog: null }); scene.environment = L.env; MATIERES.parc(L.mats); OBJETS.parc(L, { sauf: (x, z) => QS.get('rue') !== '0' && Math.abs(x) < 14 && z < -83 }).then(async (r) => { const g = await OBJETS.stele(), y = L.height(-7, 47); g.position.set(-7, y, 47); g.rotation.y = -0.211; L.root.add(g); etat.stele = g; const k = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 1.7)); k.position.set(-7, y + 0.9, 47); k.rotation.y = -0.211; k.updateMatrixWorld(true); collisions.ajouter('stele', buildCollider([k], null)); etat.mobilier = r; }).catch((e) => { etat.erreurs.push('mobilier : ' + e.message); console.error(e); }); scene.fog = null; scene.background = null; L.root.updateMatrixWorld(true); if (QS.get('ville') !== '0') try { ville = etat.ville = creerVilleHiver({ scene, renderer, q: /haut|film/.test(principal.niveau) ? 'haut' : 'bas', base: '../../../ville-hiver/', parc: L }); await ville.preparer(); collisions.ajouter('ville-hiver', buildCollider([ville.maille], null)); L.root.traverse((o) => { const n = /^Terrain/.test(o.name) && o.isMesh && o.geometry.attributes.normal; if (!n) return; for (let i = 0; i < n.count; i++) { const d = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); if (!(d > 1e-3)) n.setXYZ(i, 0, 1, 0); } n.needsUpdate = true; }); } catch (e) { ville = etat.ville = null; etat.erreurs.push('ville : ' + e.message); } if (QS.get('pano') !== '0') try { pano = etat.pano = creerPanorama({ scene, renderer, camera, q: /haut|film/.test(principal.niveau) ? 'haut' : 'bas', base: '../../../panorama/', parc: L, ville }); pano.collisions.forEach((m, i) => collisions.ajouter('observatoire' + i, buildCollider([m], null))); } catch (e) { pano = etat.pano = null; etat.erreurs.push('panorama : ' + e.message); } if (QS.get('rue') !== '0') { rue = creerRue({ scene, renderer, q: /haut|film/.test(principal.niveau) ? 'haut' : 'bas', base: '../../../rue/', parc: L }); rue.degager(); rue.quandPrete((m) => collisions.ajouter('rue', buildCollider([m], null))); front = etat.front = creerFront({ scene, renderer, camera, q: /haut|film/.test(principal.niveau) ? 'haut' : 'bas', base: '../../../front/', baseRue: '../../../rue/', parc: L, rue }); marins = etat.marins = creerMarins({ scene, renderer, camera, q: /haut|film/.test(principal.niveau) ? 'haut' : 'bas', base: '../../../marins/', baseRue: '../../../rue/', etat, walker }); marins.quandPret((n, m) => collisions.ajouter(n, buildCollider([m], null))); front.quandPret((m) => { collisions.ajouter('rue', buildCollider([rue.maille], null)); collisions.ajouter('front', buildCollider([m], null)); }); etat.ouvrirRues = () => { if (rues) return; rues = etat.rues = creerRues({ scene, q: /haut|film/.test(principal.niveau) ? 'haut' : 'bas', base: '../../../rues/', baseRue: '../../../rue/', front, rue, parc: L }); rues.quandPret((m) => { collisions.ajouter('front', buildCollider([front.maille], null)); collisions.ajouter('rues', buildCollider([m], null)); }); }; if (QS.get('rues') === '1') etat.ouvrirRues(); /* rues commerçantes : chargées quand on les choisit sur la carte (poids à mesurer) */ } collisions.ajouter('parc', buildCollider(L.colliders, null, { skip: /^(Coupole|Figurant|Nappes|Lumiere|Arbres)/ })); scene.remove(sol); etat.parc = L; }
  } catch (e) { etat.erreurs.push('parc : ' + e.message); }
  if (!etat.parc) collisions.ajouter('parc', buildCollider([sol], null));
  await batiment(); walker.setPlace(collisions, null, rue ? rue.obstacles : null); walker.enable(true); etat.pret = true; aller('parc'); etat.depl = brancherDeplacements(window.__monde, WALK); import('./tierce.js?v=12311407').then((m) => { etat.tierce = m.brancherTierce(window.__monde); }).catch((e) => etat.erreurs.push('tierce : ' + e.message)); import('./menu.js?v=12311407').then((m) => { etat.menu = m.brancherMenu(window.__monde); }).catch((e) => etat.erreurs.push('menu : ' + e.message)); $('etatc').textContent = ''; stage.dataset.pret = '1';
  for (const n of Object.keys(PIECES)) { try { await piece(n); } catch (e) { etat.erreurs.push(n + ' : ' + e.message); console.error(n, e); } plan.rafraichir(); }
  // la mise en route du post-traitement demande une cuisson active : on prend celle de la première pièce
  const B = Object.values(pieces).map((p) => p.B).find(Boolean); if (B) principal.activer(B, new THREE.Vector3()); etat.complet = true; import('./vie.js?v=12311407').then((m) => m.donnerVie(window.__monde)).then((v) => { etat.vie = v; }).catch((e) => { etat.erreurs.push('vie : ' + e.message); console.error(e); }); window.__complet = true;
}
renderer.setAnimationLoop((t) => { if (!etat.manuel) image(performance.now()); });
window.__monde = { THREE, scene, camera, renderer, walker, etat, pieces, collisions, PIECES, LIEUX, aller, image, lieuDe, buildCollider, WALK, plan, perf, principal };
import('./son.js?v=12311407').then((m) => { etat.son = m.brancherSon(window.__monde); }).catch((e) => { etat.erreurs.push('son : ' + e.message); console.error(e); }); // rien n'est lu avant le premier geste
if (QS.get('dialogues') !== '0') import('../../../../dialogues/dialogues.js?v=12311407').then((m) => m.brancher(window.__monde)).then((d) => { etat.dialogues = d; }).catch((e) => { etat.erreurs.push('dialogues : ' + e.message); console.error(e); });
lancer().catch((e) => { $('etatc').textContent = 'Chargement impossible.'; etat.erreurs.push(e.message); console.error(e); });
if (QS.get('fete') !== '0') import('./fete.js?v=12311407').then((m) => { etat.fete = m.brancherFete(window.__monde); }).catch((e) => { etat.erreurs.push('fête : ' + e.message); console.error(e); }); // bal, concert, banquet dans la Salle Mauresque (lot « fête », /home/claude/fete)
if (QS.get('salons') !== '0') import('./salons.js?v=12311407').then((m) => { etat.salons = m.peupler(window.__monde); }).catch((e) => { etat.erreurs.push('salons : ' + e.message); console.error(e); }); // gens des salles (lot « fête », /home/claude/fete)
