// Paysage livré par le lot « paysage » : terrain et mobilier (paysage.glb), bibliothèque d'arbres à trois niveaux de détail
// (arbres.glb) posés d'après placement.json, chemins de promenade (ancres Ancre_promenade_NN). Tout est facultatif :
// si models/paysage/placement.json est absent, la fonction renvoie null et la page garde son décor d'origine.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadLandscape(base = 'models/paysage/') {
  let P; try { const r = await fetch(base + 'placement.json'); if (!r.ok) return null; P = await r.json(); } catch { return null; }
  const loader = new GLTFLoader(), get = (f) => new Promise((res) => loader.load(base + f, res, undefined, () => res(null)));
  const [land, lib, obs] = await Promise.all([get('paysage.glb'), get('arbres.glb'), fetch(base + 'observatoire.glb', { method: 'HEAD' }).then((r) => r.ok ? get('observatoire.glb') : null).catch(() => null)]);
  if (!land) return null;
  const root = new THREE.Group(); root.name = 'Paysage'; root.add(land.scene); if (obs) { obs.scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); root.add(obs.scene); }
  root.updateMatrixWorld(true); let observatoire = null; root.traverse((o) => { if (o.name === 'Ancre_observatoire_plateforme') observatoire = o.getWorldPosition(new THREE.Vector3()); });
  // Vent : balancement des houppiers, réglé par la page (uWind de 0 à 1,6).
  const wind = { uTime: { value: 0 }, uWind: { value: 0.2 } }, swayed = new Set();
  const sway = (m) => { if (!m || swayed.has(m) || !/Feuillage|Haie/.test(m.name)) return; swayed.add(m); m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, wind); sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float sw = uWind * max(position.y, 0.0) * 0.011; transformed.x += sin(uTime * 1.3 + instanceMatrix[3].x * 0.31 + position.y * 0.2) * sw; transformed.z += cos(uTime * 1.05 + instanceMatrix[3].z * 0.27) * sw;\n#endif'); }; m.customProgramCacheKey = () => 'vent'; };
  const lanterns = [];
  land.scene.traverse((o) => { if (!o.isMesh) return; o.receiveShadow = true; o.castShadow = !/^(Terrain|Nappes)/.test(o.name) && !/^(Terrain|Nappes)/.test(o.parent?.name || ''); const m = o.material; if (m && m.name === 'Lanterne' && !lanterns.includes(m)) lanterns.push(m); });
  // --- Arbres : un InstancedMesh par (modèle, niveau de détail, matériau), rempli selon la distance à la caméra ---
  const dist = (P.lod && P.lod.distances) || [26, 75], sets = {}, trees = new THREE.Group(); trees.name = 'Arbres'; root.add(trees);
  const byModel = {}; (P.instances || []).forEach((i) => (byModel[i.modele] || (byModel[i.modele] = [])).push(i));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  if (lib) Object.entries(byModel).forEach(([name, list]) => {
    const lods = [0, 1, 2].map((k) => { const o = lib.scene.getObjectByName(`${name}_LOD${k}`); if (!o) return null; const out = []; o.traverse((c) => { if (c.isMesh) { sway(c.material); const im = new THREE.InstancedMesh(c.geometry, c.material, list.length); im.count = 0; im.frustumCulled = false; im.castShadow = k === 0 && !/Herbe/.test(name); im.receiveShadow = k === 0; trees.add(im); out.push(im); } }); return out; });
    const mats = list.map((i) => M.compose(p.set(...i.pos), q.setFromAxisAngle(Y, i.rot || 0), s.setScalar(i.ech || 1)).clone());
    sets[name] = { list, lods, mats };
  });
  const last = new THREE.Vector3(1e9, 0, 0);
  function update(camPos) {
    if (camPos.distanceToSquared(last) < 9) return; last.copy(camPos);
    for (const { list, lods, mats } of Object.values(sets)) {
      const n = [0, 0, 0];
      for (let i = 0; i < list.length; i++) { const ip = list[i].pos, d = Math.hypot(ip[0] - camPos.x, ip[2] - camPos.z), k = d < dist[0] ? 0 : d < dist[1] ? 1 : 2; if (!lods[k]) continue; for (const im of lods[k]) im.setMatrixAt(n[k], mats[i]); n[k]++; }
      lods.forEach((l, k) => l && l.forEach((im) => { im.count = n[k]; im.instanceMatrix.needsUpdate = true; }));
    }
  }
  // --- Collisions : terrain et mobilier tels quels, un poteau par tronc d'arbre ---
  const trunks = (P.instances || []).filter((i) => /pin|chene|feuillu/.test((P.modeles[i.modele] || {}).essence || ''));
  const postGeo = new THREE.BoxGeometry(0.5, 3, 0.5); postGeo.translate(0, 1.4, 0);
  const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshBasicMaterial(), Math.max(1, trunks.length)); posts.count = trunks.length;
  trunks.forEach((i, k) => posts.setMatrixAt(k, M.makeTranslation(i.pos[0], i.pos[1], i.pos[2]))); posts.updateMatrixWorld(true);
  // --- Chemins : boucles fermées telles quelles, allées ouvertes en aller-retour ---
  const loops = Object.values(P.chemins || {}).map((c) => { const pts = c.points.map(([x, , z]) => ({ x, z })); return c.boucle ? pts : pts.concat(pts.slice(1, -1).reverse()); });
  const T = P.terrain;
  return {
    root, loops, update, wind, observatoire, lamps: (P.lumieres || []).map((l) => l.pos), colliders: obs ? [land.scene, obs.scene, posts] : [land.scene, posts], skip: /^(Nappes|Lumiere)/, placement: P,
    names: Object.keys(P.chemins || {}),
    height(x, z) { if (!T) return 0; const i = Math.round((x - T.x0) / T.pas), j = Math.round((z - T.z0) / T.pas); return (T.h[j] && T.h[j][i]) ?? 0; },
    setNight(on) { lanterns.forEach((m) => { m.emissive = m.emissive || new THREE.Color(); if (m.emissive.getHex() === 0) m.emissive.set(0xffb868); m.emissiveIntensity = on ? 6 : 0.15; }); },
  };
}
