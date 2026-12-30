// panorama-module.js — l'observatoire Sainte-Cécile refait et tout ce qu'on voit d'en haut (Arcachon vers 1905). Même repère que la visite : x est, y haut, z sud, mètres.
//   const pano = creerPanorama({ scene, renderer, camera, q, base, parc, ville });  // après ville.preparer(), avant les collisions du parc
//   pano.collisions.forEach((m, i) => collisions.ajouter('observatoire' + i, buildCollider([m], null)));
//   pano.maj(dt, camera, walker);   // à chaque image, après walker.update
import * as THREE from 'three';
import { creerObservatoire, COTES } from './observatoire.js?v=12301721';
import { creerVilleLoin } from './ville-loin.js?v=12301721';
import { monuments } from './monuments.js?v=12301721';
import { creerRelief, creerSol, creerArbres, creerForet, creerBassin, MER } from './paysage-loin.js?v=12301721';
export function creerPanorama({ scene, renderer, camera, q = 'bas', base = '', parc = null, ville = null, front = null }) {
  const R = { erreurs: [], q }; parc?.root.updateMatrixWorld(true);
  const terrains = []; parc?.root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && (o.name === 'Terrain' || o.parent?.name === 'Terrain')) terrains.push(o); });
  const rc = new THREE.Raycaster(), bas = new THREE.Vector3(0, -1, 0); R.hauteur = (x, z) => { rc.set(new THREE.Vector3(x, 80, z), bas); let y = null; for (const t of terrains) { const c = t.material.side; t.material.side = THREE.DoubleSide; const h = rc.intersectObject(t, false)[0]; t.material.side = c; if (h && (y == null || h.point.y > y)) y = h.point.y; } return y ?? (parc?.height ? parc.height(x, z) : 0); };
  // l'ancienne tour s'en va ; invisible, elle ne compte plus dans parc.colliders
  const vieux = parc?.root.getObjectByName('Observatoire'); if (vieux) { vieux.visible = false; vieux.removeFromParent(); }
  const O = R.observatoire = creerObservatoire({ scene, parc, hauteur: R.hauteur, leger: q === 'bas', pont: null }); /* passerelle Saint-Paul : faite par le lot Ville d'Hiver */ R.collisions = O.collisions;
  if (parc) parc.observatoire = Object.assign(new THREE.Vector3(O.arrivee.x, O.arrivee.y, O.arrivee.z), { cap: O.arrivee.cap });
  // Dans la vis, le regard suit le tour de l'escalier : avancer suffit pour monter.
  let a0 = null; const guider = (w) => { const p = w.pos, dx = p.x - O.tour.position.x, dz = p.z - O.tour.position.z, r = Math.hypot(dx, dz), y = p.y - O.base; if (r > COTES.RM || r < .2 || y < .15 || y > COTES.H - .1) { a0 = null; return; } const a = Math.atan2(dz, dx); if (a0 != null && !w.state.external) { let d = a - a0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < .6) w.state.yaw -= d; } a0 = a; };
  // Échappée de la plate-forme vers le casino : les pins du parc qui la coupent sont ramenés à une taille plus jeune (au chargement, avant les collisions ; fichiers du parc intacts).
  { const A = O.arrivee, ox = A.x, oz = A.z, oy = A.y + 1.6, L = Math.hypot(ox, oz), ux = -ox / L, uz = -oz / L; R.baisses = 0; for (const s of parc?.jeux || []) if (s.H > 4) for (let i = 0; i < s.n; i++) { const c = s.c, dx = c[i * 4] - ox, dz = c[i * 4 + 2] - oz, t = dx * ux + dz * uz, d = Math.abs(dx * uz - dz * ux); if (t < 14 || t > L - 14 || d > 15 + s.R * .5 || c[i * 4 + 1] < -100) continue; const lim = oy + (7 - oy) * t / L - 1.5, h = s.H * c[i * 4 + 3], k = Math.max(.3, (lim - c[i * 4 + 1]) / h); if (k < 1) { for (let j = 0; j < 11; j++) s.m[i * 16 + j] *= k; c[i * 4 + 3] *= k; R.baisses++; } } }
  // ---------------------------------------------------------------- lot 2 : ce qu'on voit d'en haut
  const U = { uBr: { value: new THREE.Color(.62, .74, .88) }, uBd: { value: 10500 }, uNuit: { value: 0 }, uT: { value: 0 } }, G = R.groupe = new THREE.Group(); G.name = 'Panorama'; scene.add(G); R.uniformes = U;
  const soleil = scene.children.find((o) => o.isDirectionalLight && o.castShadow), S = soleil ? soleil.position.clone().sub(soleil.target.position).normalize() : new THREE.Vector3(-.52, .56, .64).normalize();
  R.brume = (h = 34, couv = .1) => { const f = parc?.ciel?.couleurBrume; if (f) U.uBr.value.copy(f(h, couv)); };  try { R.brume(); } catch { /* teinte par défaut */ }
  const zoneRue = (x, z) => Math.abs(x) < 30 && z < -86 && z > -320, zoneFront = (x, z) => Math.abs(x) < 141 && z <= -320;
  // les décors lointains provisoires du parc laissent la place
  const retirer = () => parc?.root.traverse((o) => { if (/^(Bassin|Rive_|Ile_aux|Foret_lointaine|Plaine_ville|Toits_ville)/.test(o.name)) o.visible = false; });
  async function charger() { const [D, H] = await Promise.all([fetch(base + 'ville.json').then((r) => r.json()), fetch(base + 'relief.bin').then((r) => r.arrayBuffer())]); R.credits = D.credits; const relief = R.relief = creerRelief(D, new Int16Array(H)), ex = new Set((ville?.villas || []).map((v) => v.id));
    const V = R.ville = creerVilleLoin({ D, U, q, exclure: ex, zoneRue, zoneFront, monuments: monuments(D, relief.sol) }); G.add(V.groupe); const pause = () => new Promise((r) => setTimeout(r, 0)); await pause();
    const c = new Set(), T = 22, cle = (x, z) => Math.floor(x / T) + '_' + Math.floor(z / T); for (const s of parc?.jeux || []) if (s.H > 4) for (let i = 0; i < s.n; i++) if (s.c[i * 4 + 1] > -100) c.add(cle(s.c[i * 4], s.c[i * 4 + 2]));
    const occupe = (x, z) => c.has(cle(x, z)) || (Math.abs(x) < 34 && z < -84) || zoneFront(x, z) || Math.hypot(x + 201.8, z + 51.5) < 26 || (Math.abs(x) < 125 && z > -84 && z < 140) || !!(ville?.contour && ville.dansLaVille?.(x, z));
    G.add(R.sol = creerSol({ D, R: relief, U, q, S })); await pause(); G.add(R.foret = creerForet({ R: relief, U, q })); G.add(R.bassin = creerBassin({ U, q })); await pause();
    try { R.arbres = creerArbres({ D, R: relief, U, q, renderer, scene, parc, soleil, occupe }); if (R.arbres) G.add(R.arbres); } catch (e) { R.erreurs.push('arbres : ' + e.message); console.error(e); }
    retirer(); G.traverse((o) => { o.castShadow = o.receiveShadow = false; }); G.updateMatrixWorld(true); R.pret = true;
    import(new URL('../front/lointains.js', import.meta.url).href).then((m) => { R.bateaux = m.createLointains(scene, { niveauMer: MER, zRivage: -640, nbVoiles: q === 'bas' ? 6 : 9, nbRames: q === 'bas' ? 2 : 4, nbChalands: q === 'bas' ? 1 : 3, faune: '1900', cheminees: V.cheminees.filter((_, i) => i % 8 === 0).slice(0, 48), pixelRatio: renderer.getPixelRatio() }); }).catch((e) => R.erreurs.push('bateaux : ' + e.message)); }
  charger().catch((e) => { R.erreurs.push(e.message); console.error('panorama', e); });
  let coupe = null; R.nuit = (k) => { U.uNuit.value = k; }; if (/[?&]moment=soir/.test(globalThis.location?.search || '')) R.nuit(1);
  R.lieu = (p) => { const r = Math.hypot(p.x - O.tour.position.x, p.z - O.tour.position.z), y = p.y - O.base; return r < 3.4 && y > -1 ? { nom: 'Observatoire Sainte-Cécile', note: y > COTES.H - 1 ? '1862-1863, à 25 mètres du sol' : 'tour de rails, 1862-1863 ; détails évoqués' } : null; };
  R.maj = (dt, cam, walker, autres = {}) => { if (walker) guider(walker); O.maj(cam); U.uT.value += dt; if (!R.pret) return; const y = cam.position.y, bas = y < -15.4, fr = autres.front, fv = !!(fr?.pret && fr.groupe?.visible), rv = !!(autres.rue?.pret && autres.rue.groupe?.visible);
    // en haut seulement : plan de coupe lointain ; en bas, le front de mer règle le sien
    if (!bas && !coupe) { coupe = [cam.near, cam.far]; cam.far = 14000; cam.near = .09; cam.updateProjectionMatrix(); } else if (bas && coupe) { [cam.near, cam.far] = coupe; coupe = null; cam.updateProjectionMatrix(); }
    if (coupe) { const n = y > 24 ? .16 : .09; if (cam.near !== n) { cam.near = n; cam.updateProjectionMatrix(); } }
    R.ville.maj(cam.position); const s = R.ville.secteurs; if (s.has('rue')) s.get('rue').o.visible = !rv; if (s.has('front')) s.get('front').o.visible = !fv; R.bassin.visible = !fv; R.sol.userData.abaisser(y < -8);
    // lointains provisoires du module « rue » (eau, rive, quartiers) : cachés tant qu'on est en haut, rendus en bas
    if (rv) { if (!R.fondsRue) { R.fondsRue = []; autres.rue.groupe.traverse((o) => { if (/^(Nord|Quartier_est|Quartier_ouest)$/.test(o.name) || (o.isMesh && /^(Eau|Rive|terre)$/.test(o.material.name))) R.fondsRue.push([o, o.visible]); }); } const h = y > -8; for (const [o, v] of R.fondsRue) o.visible = v && !h; }
    if (R.bateaux) { const v = !bas && y > 0; R.bateaux.setVisible(v); if (v) { const pk = R.bateaux.groupe?.getObjectByName('Parcs_a_huitres'); if (pk) pk.visible = false; } /* de si loin, les piquets se lisent comme un défaut */ if (v) R.bateaux.update(dt, { date: new Date(1905, 6, 14, 15, 0), heure: 15, mois: 7, jour: 1 - U.uNuit.value, maree: .5, meteo: { ventKmh: 14, ventDir: 270, pluie: 0, visibilite: 30000, temperature: 12 } }); } };
  return R;
}
