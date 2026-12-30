// Fusion par matière : une seule maille par matière et par lot (gros œuvre / détails). À appeler après le perçage, les collisions et l'habillage lumineux.
import * as THREE from 'three';
const DETAIL = /^(Lustre|Chaise|Banc|Table|Suspension|Bras_globe|Banquette|Palmier|Tabouret|Comptoir|Arriere_bar|Billard|Lampe|Porte_queues|Fauteuil|Gueridon|Tapis|Objet|Lanterne|Pend|Fanions|Pupitre|Piano|Equipement)/, DEFAUT = { normal: [0, 1, 0], uv: [0, 0], uv1: [0, 0], color: [1, 1, 1, 1], aCuit: [0, 0, 0, 1] };
export function fusionner(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), lots = { gros: new THREE.Group(), detail: new THREE.Group() }, L = new Map(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(), oter = [];
  g.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material)) return; let d = false, vis = true; for (let q = o; q && q !== g; q = q.parent) { if (DETAIL.test(q.name)) d = true; if (!q.visible) vis = false; } if (!vis) return; const k = (d ? 'd' : 'g') + o.material.uuid; if (!L.has(k)) L.set(k, { d, m: o.material, o: [] }); L.get(k).o.push(o); oter.push(o); });
  for (const { d, m, o } of L.values()) {
    const noms = new Set(['position']); o.forEach((q) => Object.keys(q.geometry.attributes).forEach((n) => { if (n in DEFAUT) noms.add(n); })); let nv = 0, ni = 0; o.forEach((q) => { const c = q.geometry.attributes.position.count; nv += c; ni += q.geometry.index ? q.geometry.index.count : c; });
    const T = {}; noms.forEach((n) => { const s = n === 'position' ? 3 : DEFAUT[n].length; T[n] = { s, a: n === 'color' || n === 'aCuit' ? new Uint8Array(nv * s) : n === 'normal' ? new Int8Array(nv * 4) : new Float32Array(nv * s) }; }); const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let iv = 0, ii = 0;
    for (const q of o) {
      const G = q.geometry, c = G.attributes.position.count; M.multiplyMatrices(inv, q.matrixWorld); N.getNormalMatrix(M); const mir = M.determinant() < 0;
      noms.forEach((n) => { const A = G.attributes[n], { s, a } = T[n]; for (let i = 0; i < c; i++) {
        if (n === 'position') { v.fromBufferAttribute(A, i).applyMatrix4(M); a[(iv + i) * 3] = v.x; a[(iv + i) * 3 + 1] = v.y; a[(iv + i) * 3 + 2] = v.z; }
        else if (n === 'normal') { if (A) v.fromBufferAttribute(A, i).applyMatrix3(N).normalize(); else v.set(0, 1, 0); a[(iv + i) * 4] = v.x * 127; a[(iv + i) * 4 + 1] = v.y * 127; a[(iv + i) * 4 + 2] = v.z * 127; }
        else for (let k = 0; k < s; k++) { const x = A && k < A.itemSize ? A.getComponent(i, k) : DEFAUT[n][k]; a[(iv + i) * s + k] = n === 'color' || n === 'aCuit' ? Math.round(x * 255) : x; } } });
      const X = G.index, k = X ? X.count : c; for (let i = 0; i < k; i += 3) { const p = X ? X.getX(i) : i, r = X ? X.getX(i + 1) : i + 1, t = X ? X.getX(i + 2) : i + 2; I[ii++] = iv + p; I[ii++] = iv + (mir ? t : r); I[ii++] = iv + (mir ? r : t); } iv += c;
    }
    const F = new THREE.BufferGeometry(); noms.forEach((n) => F.setAttribute(n, new THREE.BufferAttribute(T[n].a, n === 'normal' ? 4 : T[n].s, n === 'color' || n === 'aCuit' || n === 'normal'))); F.setIndex(new THREE.BufferAttribute(I, 1)); const x = new THREE.Mesh(F, m); x.name = 'Lot_' + m.name; x.receiveShadow = !d; (d ? lots.detail : lots.gros).add(x);
  }
  const geo = new Set(); oter.forEach((o) => { geo.add(o.geometry); o.removeFromParent(); }); geo.forEach((q) => q.dispose()); g.add(lots.gros, lots.detail); return lots;
}
