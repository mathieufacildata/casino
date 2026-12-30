// Percements sans toucher aux modèles ni aux cuissons : on retire d'un maillage tout ce qui tombe dans une boîte (triangles recoupés, attributs interpolés).
// À appeler APRÈS rendu.habiller() : la lumière cuite est déjà posée sur les sommets.
import * as THREE from 'three';
export function decouper(mesh, boite, inverse = null) { // boite : THREE.Box3 dans le repère du monde
  const g0 = mesh.geometry; if (!g0.boundingBox) g0.computeBoundingBox(); mesh.updateWorldMatrix(true, false);
  if (!g0.boundingBox.clone().applyMatrix4(mesh.matrixWorld).intersectsBox(boite)) return false;
  const noms = Object.keys(g0.attributes), A = noms.map((n) => g0.attributes[n]), idx = g0.index, n = idx ? idx.count : A[0].count, M = mesh.matrixWorld, ip = noms.indexOf('position'), v = new THREE.Vector3();
  const lire = (i) => { const o = { a: A.map((t) => { const r = []; for (let k = 0; k < t.itemSize; k++) r.push(t.getComponent(i, k)); return r; }) }; v.fromArray(o.a[ip]).applyMatrix4(M); o.w = [v.x, v.y, v.z]; return o; };
  const entre = (p, q, t) => ({ a: p.a.map((x, i) => x.map((e, k) => e + (q.a[i][k] - e) * t)), w: p.w.map((e, k) => e + (q.w[k] - e) * t) });
  const lo = boite.min.toArray(), hi = boite.max.toArray(), garde = [], neuf = [];
  for (let i = 0; i < n; i += 3) {
    const I = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k)), W = I.map((q) => v.fromBufferAttribute(A[ip], q).applyMatrix4(M).toArray());
    let dehors = false; for (let c = 0; c < 3 && !dehors; c++) if (W.every((w) => w[c] <= lo[c]) || W.every((w) => w[c] >= hi[c])) dehors = true;
    if (dehors) { garde.push(...I); continue; }
    let P = I.map(lire); // polygone restant à l'intérieur ; à chaque plan, la part extérieure est conservée
    for (let c = 0; c < 3 && P.length; c++) for (const [s, b] of [[1, lo[c]], [-1, hi[c]]]) {
      const D = [], H = []; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length], dp = s * (p.w[c] - b), dq = s * (q.w[c] - b); (dp >= 0 ? D : H).push(p); if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const m = entre(p, q, dp / (dp - dq)); D.push(m); H.push(m); } }
      for (let k = 1; k + 1 < H.length; k++) neuf.push(H[0], H[k], H[k + 1]); P = D; if (P.length < 3) { P = []; break; }
    }
  }
  const g = new THREE.BufferGeometry(), N = garde.length + neuf.length;
  A.forEach((t, a) => { const F = new Float32Array(N * t.itemSize); garde.forEach((q, i) => { for (let k = 0; k < t.itemSize; k++) F[i * t.itemSize + k] = t.getComponent(q, k); }); neuf.forEach((o, i) => { for (let k = 0; k < t.itemSize; k++) F[(garde.length + i) * t.itemSize + k] = o.a[a][k]; }); g.setAttribute(noms[a], new THREE.BufferAttribute(F, t.itemSize)); });
  mesh.geometry = g; return true;
}
