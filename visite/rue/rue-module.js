// rue-module.js — la rue du Casino branchée dans la visite du casino : même repère, même promeneur, pas de changement de page.
// Repère d'accueil : x est, y haut, z sud, origine au centre de la salle mauresque. Raccord : pied des lacets du parc (z = -84), rue vers y = -21,7.
//   const rue = creerRue({ scene, renderer, q, base, parc });          // tout de suite : rien n'est chargé
//   rue.degager();                                                     // AVANT les collisions du parc : retire la rue provisoire du parc là où passe la vraie
//   rue.maj(dt, camera, walker.pos);                                   // à chaque image ; charge la rue quand on approche du haut de la pente
//   rue.quandPrete((maille) => collisions.ajouter('rue', buildCollider([maille], null)));   walker.setPlace(collisions, null, rue.obstacles);
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { creerPatch, vitre } from './matiere.js?v=12311432';
import { creerGens } from './gens.js?v=12311432';
import { creerMaisons } from './maisons/maisons.js?v=12311432';
import { dz } from './pente.js?v=12311432';
import { planter, matiereFeuille } from './arbres.js?v=12311432';
import { obstacles, LIEUX } from './visite.js?v=12311432';
import { poserVelos, poserBacs } from './figurants.js?v=12311432';
import { sol } from './ballet.js?v=12311432';
export const POSE = { x: 0, y: -21.70, z: -262.4 }, PIED = -84;      // rue : t = x, s = -(z + 262,4)
export const versRue = (p) => ({ t: p.x - POSE.x, s: -(p.z - POSE.z), h: p.y - POSE.y });

export function creerRue({ scene, renderer, q = 'bas', base = '', parc = null, gi: force = 1.35, seuil = -24 }) {
  const G = new THREE.Group(); G.name = 'Rue_du_Casino'; G.position.set(POSE.x, POSE.y, POSE.z); scene.add(G); const tel = q === 'bas', foules = { haut: null, bas: null }, attente = [], gi = { value: 1 }, cam = new THREE.Vector3();
  const R = { groupe: G, pret: false, enCours: false, erreurs: [], gi, foules, maille: null, sc: null }, man = new THREE.LoadingManager(); if (tel) man.setURLModifier((u) => u.replace(/(^|\/)tex\/([^/]*(?:col|nrm|orm|atlas|sol)\.jpg)$/, '$1tex_tel/$2'));
  // La rue provisoire du parc (chaussée, trottoirs, becs, arbres) s'efface là où passe la vraie : au nord du pied de la dune, à moins de 14 m de l'axe.
  R.degager = () => { if (!parc) return 0; let n = 0; const p = new THREE.Vector3(), dans = (x, z) => z < PIED + 1 && Math.abs(x) < 14;
    parc.root.updateMatrixWorld(true); parc.root.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry.index || /Bassin|Rive|Ile|Foret|Plaine/.test(o.name) || o.name === 'Terrain' || o.parent?.name === 'Terrain') return; const large = /Toits/.test(o.name + (o.parent?.name || '')), ici = large ? (x, z) => z < PIED - 2 && z > -480 && Math.abs(x) < 132 : dans, g = o.geometry, P = g.attributes.position, I = g.index, K = []; let c = 0;
      for (let i = 0; i < I.count; i += 3) { let tous = true; for (let j = 0; j < 3; j++) { p.fromBufferAttribute(P, I.getX(i + j)).applyMatrix4(o.matrixWorld); if (!ici(p.x, p.z)) { tous = false; break; } } if (tous) c++; else K.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); } if (c) { o.geometry = g.clone(); o.geometry.setIndex(K); n += c; } });
    for (const s of parc.jeux || []) for (let i = 0; i < s.n; i++) if (dans(s.c[i * 4], s.c[i * 4 + 2])) { s.c[i * 4 + 1] = -500; s.m[i * 16 + 13] = -500; n++; } return n; };
  async function charger() {
    R.enCours = true; const tl = new THREE.TextureLoader(man), json = (f) => fetch(base + f).then((r) => r.json()), [sc, ciel, lib, patine, relief, col, gl] = await Promise.all([json('scene.json'), json('tex/ciel.json'), json('libre.json'), tl.loadAsync(base + 'tex/patine_atlas.jpg'), tl.loadAsync(base + 'tex/relief_sol.jpg'), fetch(base + 'collision.bin').then((r) => r.arrayBuffer()), new GLTFLoader(man).setMeshoptDecoder(MeshoptDecoder).loadAsync(base + `rue_casino${tel ? '_lod1' : ''}.min.gltf`)]);
    R.sc = sc; R.lib = lib; patine.colorSpace = THREE.SRGBColorSpace; patine.flipY = relief.flipY = false; patine.anisotropy = relief.anisotropy = 4; gi.value = ciel.gi_echelle * force; const patch = creerPatch({ patine, relief, gi, orig: G.position }), vus = new Set();
    gl.scene.traverse((o) => { if (!o.isMesh) return; const m = o.material; o.castShadow = !m.transparent; o.receiveShadow = true; if (vus.has(m)) return; vus.add(m); if (m.aoMap) patch(m); if (m.name === 'Vitrage') { vitre(m, gi, G.position); o.renderOrder = 2; } if (m.name === 'Lanterne') { m.depthWrite = false; m.roughness = 0.02; o.renderOrder = 2; } for (const k of ['map', 'normalMap', 'aoMap']) if (m[k]) m[k].anisotropy = tel ? 2 : 8; m.shadowSide = THREE.DoubleSide; });
    gl.scene.traverse((o) => { if (o.isMesh && /^(Vitrage|Lanterne)$/.test(o.material.name)) o.castShadow = false; }); const pav = gl.scene.getObjectByName('Pavillon_1905'); if (pav) pav.visible = false;      // dans le parc, le pavillon à mi-pente est celui du lot paysage
    G.visible = false; G.add(gl.scene); const a = new Int16Array(col), P = new Float32Array(a.length); for (let i = 0; i < a.length; i++) P[i] = a[i] / 100; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); R.maille = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); R.maille.name = 'Rue_collisions'; R.maille.position.copy(G.position); R.maille.updateMatrixWorld(true);
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + 'fond_tel/arbres.glb').then(async (ar) => { const ete = await new THREE.TextureLoader().loadAsync(base + 'fond_tel/feuillage_ete.png'); ete.flipY = false; ete.colorSpace = THREE.SRGBColorSpace; ete.wrapS = ete.wrapT = THREE.RepeatWrapping; ete.anisotropy = 4;
      ar.scene.traverse((o) => { if (o.isMesh && /Feuillage/.test(o.material.name)) matiereFeuille(o.material, ete); }); G.add(planter(sc.arbres || [], ar.scene, ['_LOD1', '_LOD2', '_LOD0'])); G.updateMatrixWorld(true); }).catch((e) => { R.erreurs.push('arbres : ' + e.message); });
    poserBacs(sc.bacs || [], G, sol).catch((e) => R.erreurs.push('bacs : ' + e.message)); poserVelos(sc.velos || [], G, sol).then(() => G.updateMatrixWorld(true)).catch((e) => R.erreurs.push('vélos : ' + e.message));
    try { R.maisons = await creerMaisons({ parent: G, base: base + 'maisons/', tel, gi, dz, orig: G.position, sauf: ['NE3', 'NO3'] /* elles bouchaient la rue Jehenne */ }); } catch (e) { R.erreurs.push('maisons : ' + e.message); console.error('maisons', e); } /* avant R.pret : jamais de rue sans ses maisons */
    if (R.maisons && R.maisons.boutiques) try { R.maisons.boutiques.percer(R.maille, ['NE4', 'NE5', 'E3', 'E4', 'O2', 'NO4', 'SE5', 'SO6', 'SO7b']); R.maille.updateMatrixWorld(true); } catch (e) { R.erreurs.push('boutiques : ' + e.message); } /* portes ouvertes, sols et meubles des magasins */
    G.updateMatrixWorld(true); R.pret = true; attente.splice(0).forEach((f) => f(R.maille)); }
  const lance = {}; const naitre = (k, camL) => { if (lance[k]) return; lance[k] = true; creerGens({ scene: G, base: base + 'gens/', profil: q, libreJson: R.lib, debut: 40, moment: k === 'bas' ? 'pp17' : null, cameras: R.sc.cameras }).then((f) => { foules[k] = f; return f.charger(camL); }).catch((e) => { R.erreurs.push('gens ' + k + ' : ' + e.message); console.error(e); }); };
  R.quandPrete = (f) => { if (R.pret) f(R.maille); else attente.push(f); };
  R.dansLaRue = (p) => p.z < PIED + 2 && p.y < -18; R.obstacles = () => (R.dansLaRue(R._p || { z: 0, y: 0 }) ? obstacles([foules.haut, foules.bas], [...(R.sc?.encombrants || []), ...(R.sc?.bacs || [])]).map((o) => ({ ...o, x: o.x + POSE.x, y: POSE.y, z: o.z + POSE.z })) : []);
  R.lieu = (p) => { const { s } = versRue(p), l = R.dansLaRue(p) && LIEUX.find((x) => s >= x.de && s < x.a); return l ? { nom: l.nom, note: l.note } : null; }; R.economie = (n) => { for (const f of Object.values(foules)) if (f) f.economie(n); };
  R.maj = (dt, camera, p) => { R._p = p; if (!R.enCours && p.z < seuil) charger().catch((e) => { R.erreurs.push(e.message); console.error('rue', e); }); if (!R.pret) return; G.visible = p.z < -22; if (!G.visible) return; if (R.maisons) R.maisons.maj(camera); const { t, s, h } = versRue(p); cam.copy(camera.position).sub(G.position);
    if (s > -75 && h < 6) naitre('haut', cam); if (h < 16) naitre('bas', cam); if (foules.haut) { foules.haut.dormir(s < -112 || h > 8); foules.haut.ballet.visiteur = { t, s }; } if (foules.bas) foules.bas.dormir(s > -72 || h > 18); for (const f of Object.values(foules)) if (f && !f.dort) f.maj(dt, camera); };
  return R;
}
