// visite.js — la rue à pied : promeneur de la page du casino (walk.js, copie conforme), collisions légères, réglage automatique de la qualité.
// Ordre des économies (COORDINATION § 27) : résolution interne, puis personnages proches, puis distances. Remontée lente.
import * as THREE from 'three';
import { buildCollider, createWalker } from './walk.js?v=12311545';
import { poseVoiture } from './ballet.js?v=12311545';
export const LIEUX = [ // s de la rue (sud négatif) ; certitude dite au visiteur
  { de: 5, a: 90, nom: 'Rue du Casino, vers la plage', note: 'maisons : évocation' }, { de: -7, a: 5, nom: 'Croisement du cours Lamarque', note: 'pharmacie et galerie : d’après une carte postale ; métiers : ceux d’aujourd’hui, évoqués' }, { de: -43, a: -7, nom: 'Rue du Casino', note: 'façades : évocation' },
  { de: -74.5, a: -43, nom: 'La maison à arcades, le magasin de pianos', note: 'attesté par une carte postale' }, { de: -87, a: -74.5, nom: 'Croisement du cours Tartas', note: 'tracé attesté' }, { de: -128, a: -87, nom: 'Rue du Casino', note: 'façades : évocation' }, { de: -200, a: -128, nom: 'Au pied de la dune', note: 'balcon, auvent et pignon rayé : d’après des cartes postales ; magasins : évocation' }];
export const DEPARTS = { cours: { t: 0.6, s: 34, yaw: Math.PI, nom: 'Le cours Lamarque' }, pianos: { t: -2.0, s: -84, yaw: -0.35, nom: 'Le magasin de pianos' }, dune: { t: 0.4, s: -122, yaw: Math.PI, nom: 'Le bas de la rue' } };

export async function collisions(url = 'collision.bin') {
  const a = new Int16Array(await (await fetch(url)).arrayBuffer()), p = new Float32Array(a.length); for (let i = 0; i < a.length; i++) p[i] = a[i] / 100;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return buildCollider([new THREE.Mesh(g)], null, {});
}
/** Personnes et voitures présentes, en repère du monde : le promeneur les contourne. */
export function obstacles(foules, fixes = []) {
  const L = fixes.map((e) => ({ x: e.t, z: -e.s, y: 0, r: (e.r ?? 0.3) * 0.85 })); for (const G of foules) { if (!G || G.dort) continue; for (const F of G.acteurs) { const a = F.a; if (a.visible && !a.voiture) L.push({ x: a.t, z: -a.s, y: 0, r: 0.26 }); }
    const v = G.ballet && G.voiture.pret && G.ballet.V; if (v && v.visible) for (const o of [-1.6, -0.6, 0.4, 1.4, 2.4]) { const w = poseVoiture(v, -o); L.push({ x: w.t, z: -w.s, y: 0, r: 0.75 }); }
    for (const c of G.fixes || []) L.push(c); } return L;
}

export async function brancherVisite({ scene, camera, renderer, composer, foules, ombre, tel, reveiller, pad, knob, lieu, depart = 'cours', encombrants = [] }) {
  const W = createWalker(camera, renderer.domElement, { pad, knob }), col = await collisions(); let memo = [], age = 9;
  W.setPlace(col, null, () => memo); const aller = (n) => { const d = DEPARTS[n] || DEPARTS.cours; memo = obstacles(foules(), encombrants); W.pos.y = 0; W.teleport(d.t, -d.s, d.yaw, 0); W.state.pitch = 0.03; age = 9; }; aller(depart); W.enable(true);
  camera.clearViewOffset(); const cadre = () => { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 68 : 52; camera.near = 0.08; camera.updateProjectionMatrix(); }; cadre(); addEventListener('resize', cadre);
  const dpr = Math.min(devicePixelRatio || 1, tel ? 1.5 : 2), R = { ech: tel ? 0.85 : 1, palier: 0, ms: 16, n: 0, bon: 0, attente: 4 }, omb = new THREE.Vector3(1e9, 0, 0), av = new THREE.Vector3(); let dernier = '';
  const taille = () => { renderer.setPixelRatio(dpr * R.ech); if (composer) { composer.setPixelRatio(dpr * R.ech); composer.setSize(innerWidth, innerHeight); } }; taille();
  const palier = (n) => { R.palier = Math.max(0, Math.min(3, n)); for (const G of foules()) if (G) G.economie(R.palier); };
  function regler(dt) { // toutes les 1,5 s environ ; cible 30 images par seconde avec marge
    if (R.attente > 0) { R.attente -= dt; return; } R.ms += (dt * 1000 - R.ms) * 0.06; if ((R.n += dt) < 1.5) return; R.n = 0;
    if (R.ms > 36) { R.bon = 0; if (R.ech > 0.62) { R.ech = Math.max(0.6, R.ech * 0.86); taille(); } else palier(R.palier + 1); R.attente = 0.8; }
    else if (R.ms < 23) { if (++R.bon >= 5) { R.bon = 0; if (R.palier > 0) palier(R.palier - 1); else if (R.ech < 1) { R.ech = Math.min(1, R.ech * 1.08); taille(); } R.attente = 1.5; } } else R.bon = 0; }
  return { W, R, aller, regler, maj(dt) {
    if ((age += dt) > 0.05) { memo = obstacles(foules(), encombrants); age = 0; } W.update(dt); const s = -W.pos.z, t = W.pos.x; for (const G of foules()) if (G && G.ballet) G.ballet.visiteur = { t, s };
    reveiller(s); av.set(-Math.sin(W.state.yaw), 0, -Math.cos(W.state.yaw)).multiplyScalar(16).add(W.pos); av.x = 0; av.y = 3; if (av.distanceTo(omb) > (tel ? 5 : 1.5)) { omb.copy(av); ombre(new THREE.Vector3(0, 3, Math.round(av.z))); }
    const l = LIEUX.find((q) => s >= q.de && s < q.a); if (lieu && l && l.nom !== dernier) { dernier = l.nom; lieu(l); } } };
}
