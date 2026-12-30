// rues-module.js : rues commerçantes d'Arcachon vers 1905 : boulevard de la Plage (de la rue du Casino à l'avenue Gambetta), avenue Gambetta, place et jetée Thiers.
// Repère de la rue du Casino (x = est, y haut, z = -s). Se charge à l'approche ; prend la suite du front de mer sans marche au sol (src/trace.py). Certitudes : fiches.json et rues-commercantes/DOCUMENTS.md.
//   const rues = creerRues({ scene, q, base, baseRue, front, rue });   rues.quandPret(() => { collisions 'front' et 'rues' })   rues.maj(dt, camera, walker.pos)   rues.lieu(pos)   rues.personnes()   rues.arrivees
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { creerMaisons } from './maisons-rues.js?v=12302234';
import { planter, matiereFeuille } from '../rue/arbres.js?v=12302234';
export const POSE = { x: 0, y: -21.70, z: -262.4 };
const T0 = 22.35;          // le premier immeuble du front de mer gardé finit à t = 22,3
const G0 = [299.2, 175], GU = [0.1794, -0.9838];
const axe = (R, t) => { const L = R.info.axe_boulevard; if (t <= 140) return 141.65; for (let i = 1; i < L.length; i++) if (t <= L[i][0]) return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * (t - L[i - 1][0]) / (L[i][0] - L[i - 1][0]); return L[L.length - 1][1]; };

export function creerRues({ scene, q = 'bas', base = '', baseRue = '../rue/', front, rue, parc = null, gens = true }) {
  const G = new THREE.Group(); G.name = 'Rues_commercantes'; G.position.set(POSE.x, POSE.y, POSE.z); G.visible = false; scene.add(G);
  const tel = q === 'bas', R = { groupe: G, pret: false, enCours: false, erreurs: [], maille: null, maisons: null, get gerants() { return R.boutiques && R.boutiques.gerants; } }, attente = [], v = new THREE.Vector3();

  /** Retire du front de mer la rangée provisoire que ces maisons remplacent, la jetée schématique et le mur invisible qui barrait le boulevard à t = 124. */
  function couper(o, dedans) { const g = o.geometry, P = g.attributes.position, I = g.index, K = [], T = [0, 1, 2].map(() => new THREE.Vector3()), n = I ? I.count : P.count; o.updateWorldMatrix(true, false); let c = 0;
    for (let i = 0; i < n; i += 3) { const id = [0, 1, 2].map((j) => (I ? I.getX(i + j) : i + j)); id.forEach((k, j) => { T[j].fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld); T[j].set(T[j].x - POSE.x, T[j].y - POSE.y, -(T[j].z - POSE.z)); }); if (dedans(T)) c++; else K.push(...id); }
    if (!c) return 0; const h = new THREE.BufferGeometry(); if (I) { for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(K); } else { const A = new Float32Array(K.length * 3); K.forEach((k, i) => { A[i * 3] = P.getX(k); A[i * 3 + 1] = P.getY(k); A[i * 3 + 2] = P.getZ(k); }); h.setAttribute('position', new THREE.BufferAttribute(A, 3)); } h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; o.geometry = h; return c; }
  const moy = (T, k) => (T[0][k] + T[1][k] + T[2][k]) / 3;
  function raccorder() { let n = 0; /* toits et plaine schématiques du parc sous les nouvelles rues */ if (parc) parc.root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && /Toits|Plaine/.test(o.name + (o.parent?.name || ''))) n += couper(o, (T) => { const t = moy(T, 'x'), s = moy(T, 'z'); return t > 138 && t < 372 && s > 20 && s < 420; }); }); const rang = (T) => { const t = moy(T, 'x'), s = moy(T, 'z'); return t > T0 && t < 150 && s > 123.5 && s < 139.4; };
    for (const z of ['bd', 'bde', 'cote']) { const Z = front.zones[z]; if (Z) for (const g of Z.niv) if (g) g.traverse((o) => { if (!o.isMesh) return; n += couper(o, z === 'cote' ? (T) => { const t = moy(T, 'x'), s = moy(T, 'z'); return t > 140 && t < 352 && s < 232 || Math.abs(t - 290) < 9 && s > 229; } : (T) => rang(T) && moy(T, 'y') > 1.0); }); }
    n += couper(front.maille, (T) => (rang(T) && Math.max(T[0].y, T[1].y, T[2].y) > 2.3) || T.every((p) => Math.abs(p.x - 124) < 0.05) || T.every((p) => p.x > 123.9 && p.y > 5.5)); front.maille.updateMatrixWorld(true); return n; }

  async function charger() { R.enCours = true; const lire = (u, k) => fetch(base + u).then((r) => { if (!r.ok) throw new Error(u + ' ' + r.status); return r[k](); });
    const [gl, col, info, gj] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'sol.glb'), lire('sol.bin', 'arrayBuffer'), lire('rues.json', 'json'), gens ? lire('gerants.json', 'json').catch(() => null) : null]); R.info = info;
    const pr = rue && rue.maisons && rue.maisons.U; R.maisons = await creerMaisons({ parent: G, base, tel, gi: rue.gi, orig: G.position, partage: pr || null, baseMat: baseRue + 'maisons/', basePl: baseRue + 'boutiques/' }); R.boutiques = R.maisons.boutiques;
    const F = front.mats; R.sol = new THREE.Group(); R.sol.name = 'Rues_sol'; R.jetee = new THREE.Group(); G.add(R.sol, R.jetee); for (const o of [...gl.scene.children]) { const [z, l, m] = o.name.split('|').length === 3 ? o.name.split('|') : o.name.split(/[|_]/); if (l !== '0') continue; if (!F[m]) R.erreurs.push('matière ' + m); o.material = F[m] || F.uni; o.castShadow = z !== 'sol' && m !== 'ajour'; o.receiveShadow = true; (z === 'jetee' ? R.jetee : R.sol).add(o); }
    // collisions : sol et mobilier, maisons, puis portes ouvertes et meubles des magasins
    const a = new Int16Array(col), K = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { K[i] = a[i] / 100 + 250; K[i + 1] = a[i + 1] / 100; K[i + 2] = a[i + 2] / 100 - 200; } const mm = R.maisons.collisions().geometry.attributes.position.array, Q = new Float32Array(K.length + mm.length); Q.set(K); Q.set(mm, K.length);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Q, 3)); R.maille = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); R.maille.name = 'Rues_collisions'; R.maille.position.copy(G.position); if (R.boutiques) R.boutiques.percer(R.maille); R.maille.updateMatrixWorld(true);
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(baseRue + 'fond_tel/arbres.glb').then((ar) => { const ete = new THREE.TextureLoader().load(baseRue + 'fond_tel/feuillage_ete.png'); ete.flipY = false; ete.colorSpace = THREE.SRGBColorSpace; ete.wrapS = ete.wrapT = THREE.RepeatWrapping; ar.scene.traverse((o) => { if (o.isMesh && /Feuillage/.test(o.material.name)) matiereFeuille(o.material, ete); }); R.arbres = planter(info.arbres, ar.scene, ['_LOD1', '_LOD2']); R.arbres.name = 'Arbres_rues'; G.add(R.arbres); G.updateMatrixWorld(true); }).catch((e) => R.erreurs.push('arbres : ' + e.message));
    if (gj) { R.fiches = gj; R.noms = gj.noms; }          // habitants et dialogues : à lire par dialogues.js ; les personnes sont créées par boutiques-rues.js
    R.coupes = raccorder(); G.updateMatrixWorld(true); R.pret = true; attente.splice(0).forEach((f) => f(R.maille)); }

  const arr = (t, s, h, cap) => ({ x: t + POSE.x, y: +(h + 0.05 + POSE.y).toFixed(2), z: +(POSE.z - s).toFixed(1), cap });
  R.arrivees = { boulevard: arr(60, 141.6, 1.9, -1.571), mairie: arr(200, 156.2, 2.95, -1.3), gambetta: arr(300.4, 168, 2.6, -2.96), thiers: arr(296.5, 190, 2.4, 0.18), jetee: arr(289, 236, 1.0, 0) };
  R.quandPret = (f) => { if (R.pret) f(R.maille); else attente.push(f); };
  const ici = (p) => p.y < -14 && p.x > T0 - 40 && -(p.z - POSE.z) > 40;
  R.lieu = (p) => { if (!R.pret || !ici(p)) return null; const t = p.x - POSE.x, s = -(p.z - POSE.z), h = p.y - POSE.y; const m = R.boutiques && R.boutiques.dedans(p.x, p.z); if (m) return { nom: m.nom_court || R.noms?.[m.id] || 'Le magasin', note: '\u00c9vocation, vers 1905' };
    if (Math.abs(t - 289) < 7.2 && s > 231 && h > 0) return { nom: 'La jet\u00e9e Thiers', note: 'Ouverte en 1903' }; if (t < 24) return null; const a = axe(R, t), g = (t - G0[0]) * GU[0] + (s - G0[1]) * GU[1], w = -(t - G0[0]) * GU[1] + (s - G0[1]) * GU[0];
    if (s < a - 5.5 && g > 4 && Math.abs(w) < 12) return { nom: 'Avenue Gambetta', note: 'Trac\u00e9 attest\u00e9 en 1883' }; if (Math.abs(s - a) < 6.5) return { nom: 'Boul. de la Plage', note: 'Commerces d\u2019apr\u00e8s l\u00e9gendes' }; if (s < a && t > 200 && t < 216) return { nom: 'Rue de la Mairie', note: 'Vers les halles de 1885' }; if (s > a && s < 231 && t > 262 && t < 322) return { nom: 'Place Thiers', note: 'Cr\u00e9\u00e9e vers 1883' }; if (s > 231 && t > 140) return { nom: 'La plage', note: 'Sans promenade en 1905' }; return null; };
  /** Gérants visibles, au format « personne » de dialogues.js ; textes : gerants.json (habitants, dialogues). */
  R.personnes = () => (R.boutiques && R.boutiques.personnes && G.visible ? R.boutiques.personnes() : []);
  // Loin de la rue du Casino (t > 170), ce qu'on ne peut plus voir ne se dessine plus : la rue, les gens et les arbres du parc. Tout revient en repartant.
  let caches = null; function alleger(oui) { if (oui) { if (rue && rue.groupe) rue.groupe.visible = false; caches ||= [scene.getObjectByName('Vie_du_parc'), parc ? parc.root.getObjectByName('Arbres') : null].filter((o) => o && o.visible); for (const o of caches) o.visible = false; } else if (caches) { for (const o of caches) o.visible = true; caches = null; if (rue && rue.groupe) rue.groupe.visible = true; } }
  R.maj = (dt, camera, p) => { const t = p.x - POSE.x, s = -(p.z - POSE.z), bas = p.y < -14; if (!R.enCours && !R.rate && bas && front && front.pret && s > 104 && t > -26) charger().catch((e) => { R.rate = true; R.erreurs.push(e.message); console.error('rues', e); }); if (!R.pret) return; alleger(bas && t > (caches ? 160 : 172) && s > 40);
    G.visible = bas && s > 60 && t > -70; if (!G.visible) return; const loin = Math.hypot(Math.max(0, 140 - t), 0) > (tel ? 90 : 140); R.sol.visible = !loin || s > 128; R.jetee.visible = true; if (R.arbres) R.arbres.visible = t > 20; R.maisons.maj(camera); };
  return R;
}
