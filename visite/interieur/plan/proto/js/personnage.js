// personnage.js — les personnages que le visiteur peut incarner : fiche, modèle, choix mémorisé. Sert à l'accueil, à la troisième personne, au vélo et aux dialogues.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Squelette } from '../../../../casino/js/humains.js?v=12301746';
import { charger, Marcheur, ALLURES } from '../../../../scenes/demarche.js?v=12301746';
import { creerJupe } from '../../../../scenes/jupe.js?v=12301746';
const MODELES = new URL('../../../../scenes/modeles/', import.meta.url).href, L = new GLTFLoader();
// nom : à l'écran ; adresse : façon dont les habitants lui parlent ; yeux : hauteur du regard (m). Prénoms et phrases : à relire par l'équipe missions.
export const PERSONNAGES = {
  jeune: { nom: 'Un jeune homme', prenom: 'Armand', phrase: 'Bordelais en congé, venu par le train pour l’air de la mer.', adresse: 'jeune homme', titre: 'monsieur', genre: 'h', modele: 'monsieur_canotier', simple: true, /* pas encore de modèle intermédiaire : retirer « simple » quand monsieur_canotier_moyen.glb existe */ allures: 'joueur', yeux: 1.6 },
  gentilhomme: { nom: 'Un gentilhomme', prenom: 'Auguste', phrase: 'Parisien. Son médecin lui a prescrit l’air des pins.', adresse: 'monsieur', titre: 'monsieur', genre: 'h', modele: 'medecin', chapeau: 'haut', allures: 'joueur', yeux: 1.62 },
  dame: { nom: 'Une gente dame', prenom: 'Louise', phrase: 'Elle rejoint sa sœur en cure, et ne veut pas manquer le concert.', adresse: 'madame', titre: 'madame', genre: 'f', modele: 'dame_jeune', allures: 'joueuse', yeux: 1.5 },
  garcon: { nom: 'Un garçon', prenom: 'Paul', phrase: 'En vacances avec ses parents.', adresse: 'mon petit', titre: 'jeune homme', genre: 'e', modele: 'garcon_marin', allures: 'e', yeux: 1.18, menu: true },
  fillette: { nom: 'Une fillette', prenom: 'Jeanne', phrase: 'En vacances avec ses parents.', adresse: 'ma petite', titre: 'mademoiselle', genre: 'e', modele: 'fillette', allures: 'e', yeux: 1.12, menu: true } };
const CLE = 'arcachon.personnage', lire = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } };
export const visiteur = { id: PERSONNAGES[lire(CLE)] ? lire(CLE) : null, get fiche() { return PERSONNAGES[this.id || 'jeune']; } };
export function choisirVisiteur(id) { if (!PERSONNAGES[id]) return; visiteur.id = id; ecrire(CLE, id); dispatchEvent(new CustomEvent('visiteur:choix', { detail: { id, ...PERSONNAGES[id] } })); }
export const souvenir = { lire: (k) => lire('arcachon.' + k), ecrire: (k, v) => ecrire('arcachon.' + k, v) };

// Haut-de-forme de soie noire : forme légèrement cintrée, bord roulé, galon de gros-grain.
function hautDeForme() { const g = new THREE.Group(), soie = new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.24, metalness: 0.12, side: THREE.DoubleSide }), galon = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.75 }), tour = (p, m, n = 36) => { const o = new THREE.Mesh(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n), m); g.add(o); return o; };
  tour([[0.098, 0], [0.096, 0.03], [0.093, 0.07], [0.094, 0.11], [0.099, 0.142], [0.1, 0.147], [0.097, 0.15], [0, 0.152]], soie); tour([[0.0995, 0.003], [0.0985, 0.028], [0.097, 0.03]], galon);
  const b = tour([[0.096, 0], [0.118, -0.002], [0.136, 0.003], [0.142, 0.01], [0.139, 0.0135], [0.118, 0.004], [0.097, 0.006]], soie), P = b.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), r = Math.hypot(x, P.getZ(i)); P.setY(i, P.getY(i) + 0.022 * Math.max(0, (r - 0.1) / 0.042) * (x / r) ** 4); } b.geometry.computeVertexNormals(); g.scale.set(0.95, 1, 1.12); g.children.forEach((m) => { m.castShadow = true; }); return g; }

const lus = {}; const ouvrir = (f) => lus[f] || (lus[f] = L.loadAsync(MODELES + f).catch((e) => { delete lus[f]; throw e; }));
// Corps complet : { holder, S (squelette), mx (mixeur), M (marche), J (jupe), ref (mains au repos), epaule, tete }. Une seule instance de chaque à la fois.
export async function creerCorps(id, { ombres = true, graine = 7 } = {}) {
  const f = PERSONNAGES[id], [bas] = await Promise.all([ouvrir(f.modele + '_lod2.glb'), charger(MODELES + 'demarche.json')]); let vue = bas; if (!f.simple) try { vue = await ouvrir(f.modele + '_moyen.glb'); } catch { /* pas de modèle intermédiaire : le simple suffit */ }
  const r = vue.scene, G = new THREE.Group(), holder = new THREE.Group(); holder.name = 'Mon_personnage'; if (r.parent) r.removeFromParent(); G.add(r); holder.add(G); r.traverse((o) => { if (o.name === 'Haut_de_forme') o.userData.fait = true; });
  r.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = ombres; o.receiveShadow = true; o.material.shadowSide = THREE.BackSide; }); const S = new Squelette(r); if (r.userData.pose) S.os.forEach((o, i) => { o.t0.copy(r.userData.pose[i][0]); o.q0.copy(r.userData.pose[i][1]); }); else r.userData.pose = S.os.map((o) => [o.t0.clone(), o.q0.clone()]); S.repos(); S.mesurer();
  const at = bas.animations.find((c) => c.name === 'Attente_naturelle') || bas.animations[0], mx = new THREE.AnimationMixer(r), ref = {}; if (at) { const c = at.clone(); c.tracks = c.tracks.filter((t) => S.i[t.name.slice(0, t.name.lastIndexOf('.'))] != null && !/^jupe_/.test(t.name)); mx.clipAction(c).play(); c.tracks.forEach((t) => { if (/\.quaternion$/.test(t.name)) ref[t.name.slice(0, -11)] = new THREE.Quaternion().fromArray(t.values, 0); }); }
  const t = S.g('head'); if (f.chapeau === 'haut' && !t.b.getObjectByName('Haut_de_forme')) { const h = hautDeForme(); h.name = 'Haut_de_forme'; const q = t.Q0.clone().invert(); h.position.copy(new THREE.Vector3(0, 0.118, 0.012).applyQuaternion(q)); h.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.07)); t.b.add(h); }
  return { id, fiche: f, holder, r, S, mx, ref, M: new Marcheur(S, { genre: f.genre, graine, allures: ALLURES[f.allures], style: { jeune: 'jeune', gentilhomme: 'bourgeois', dame: 'elegante' }[id] }), J: creerJupe(r), epaule: S.g('upperarm_l').P0.y, tete: t.P0.y }; }
