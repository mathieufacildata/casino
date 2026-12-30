// Personnages et objets animés des salles cuites : ils prennent la lumière calculée de l'endroit où ils se tiennent (rendu.personnage). Lot « plan ».
// Passe toutes les secondes sur les groupes des autres lots, sans modifier leurs modules : seules les matières standard pas encore greffées sont touchées.
import * as THREE from 'three';
export function creerEclairage({ scene, pieces, etat }) {
  let t = 1, n = 0; const p = new THREE.Vector3(), q = new THREE.Vector3();
  const poser = (g, P) => { if (!P || !P.cuit || !P.B || !P.B.sondes || !g.visible) return; g.traverse((o) => { if (!o.isMesh || !o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.isMeshStandardMaterial && !m.userData.rendu) { P.rendu.personnage(m); n++; } }); };
  const salleDe = (o) => { o.getWorldPosition(p); for (const k in pieces) { q.copy(p); q.y += 0.6; if (pieces[k].boite.containsPoint(q)) return pieces[k]; } return null; };
  return { get nombre() { return n; }, maj(dt) { if ((t += dt) < 1) return; t = 0; for (const g of scene.children) {
    if (g.name === 'Fete') poser(g, pieces.bal);
    else if (g.name === 'Salons') for (const s of g.children) { const S = etat.salons && etat.salons.SALLES[s.name.slice(6)]; if (S) poser(s, pieces[S.piece]); }
    else if (g.name === 'Vie_des_cafes') for (const s of g.children) poser(s, salleDe(s)); } } };
}
