// Promenade libre à la première personne : collisions (three-mesh-bvh, licence MIT), suivi du sol,
// manette virtuelle tactile, clavier (touches physiques : ZQSD sur AZERTY = WASD sur QWERTY) et souris.
// Contient aussi la grille de navigation (A*) utilisée par la foule (js/crowd.js).
import * as THREE from 'three';
import { MeshBVH } from './vendor/three-mesh-bvh.module.js?v=12311419';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _box = new THREE.Box3(), _seg = new THREE.Line3(), _ray = new THREE.Ray();
const _tp = new THREE.Vector3(), _cp = new THREE.Vector3(), _m = new THREE.Matrix4(), _I = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0), _legs = Array.from({ length: 8 }, () => new THREE.Vector3());

const SOLID = /^(Portiere|Draperie|Rideau|Tenture)/;
// Fusionne les maillages de `roots` (exprimés dans le repère de `frame`) en une seule géométrie de collision.
// opts.skip : expression régulière sur le nom des objets à ignorer (lustres, tentures, etc.).
export function buildCollider(roots, frame, opts = {}) {
  const skip = opts.skip || null, posts = opts.posts || null, chunks = []; let total = 0;
  const inv = new THREE.Matrix4(); if (frame) { frame.updateWorldMatrix(true, false); inv.copy(frame.matrixWorld).invert(); }
  const push = (geo, mat) => {
    const p = geo.attributes.position; if (!p) return; const idx = geo.index, n = idx ? idx.count : p.count, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { _v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(mat); out[i * 3] = _v.x; out[i * 3 + 1] = _v.y; out[i * 3 + 2] = _v.z; }
    chunks.push(out); total += out.length;
  };
  // Tentures et portières restent des obstacles même si l'appelant les met dans sa liste d'exclusion : on y passait la tête au travers.
  const skipped = (o) => { for (let q = o; q; q = q.parent) { if (skip && q.name && skip.test(q.name) && !SOLID.test(q.name)) return true; } return false; };
  const postGeo = new THREE.CylinderGeometry(0.36, 0.36, 1.9, 10); postGeo.translate(0, 0.95, 0); // pot et stipe : volume plein ; on frôle les palmes
  roots.forEach((root) => {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      // Plantes en pot : seules les jardinières arrêtent le promeneur, pas les palmes.
      if (posts && o.name && posts.test(o.name) && !(o.parent && o.parent.name && posts.test(o.parent.name))) { o.getWorldPosition(_v2); _v2.applyMatrix4(inv); push(postGeo, new THREE.Matrix4().makeTranslation(_v2.x, _v2.y, _v2.z)); return; }
      if (!o.isMesh || o.isSkinnedMesh || skipped(o)) return;
      if (o.isInstancedMesh) { const im = new THREE.Matrix4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); push(o.geometry, _m.multiplyMatrices(inv, o.matrixWorld).multiply(im)); } }
      else push(o.geometry, _m.multiplyMatrices(inv, o.matrixWorld));
    });
  });
  const pos = new Float32Array(total); let k = 0; chunks.forEach((c) => { pos.set(c, k); k += c.length; });
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const bvh = new MeshBVH(geometry, { maxLeafTris: 8 });
  geometry.computeBoundingBox();
  const hit = {};
  return {
    bvh, geometry, box: geometry.boundingBox.clone(), triangles: total / 9,
    // Hauteur du premier sol rencontré sous (x, y, z), ou null. Cherche jusqu'à `depth` mètres plus bas.
    floor(x, y, z, depth = 3) {
      _ray.origin.set(x, y, z); _ray.direction.copy(DOWN);
      const h = bvh.raycastFirst(_ray, THREE.DoubleSide, 0, depth); return h ? h.point.y : null;
    },
    // Repousse horizontalement une capsule verticale (pieds en `p`) hors de la géométrie. Renvoie true s'il y a eu contact.
    pushOut(p, radius, yLow, yHigh) {
      _seg.start.set(p.x, p.y + yLow, p.z); _seg.end.set(p.x, p.y + yHigh, p.z);
      _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end); _box.min.addScalar(-radius); _box.max.addScalar(radius);
      let touched = false;
      bvh.shapecast({
        intersectsBounds: (b) => b.intersectsBox(_box),
        intersectsTriangle: (tri) => {
          const d = tri.closestPointToSegment(_seg, _tp, _cp);
          if (d < radius) {
            _v2.subVectors(_cp, _tp); _v2.y = 0; let l = _v2.length();
            if (l < 1e-5) { tri.getNormal(_v2); _v2.y = 0; l = _v2.length(); if (l < 1e-5) return false; }
            _v2.multiplyScalar((radius - d) / l); _seg.start.add(_v2); _seg.end.add(_v2); touched = true;
          }
          return false;
        },
      });
      if (touched) { p.x = _seg.start.x; p.z = _seg.start.z; }
      return touched;
    },
    // Jambes : obstacles bas et minces (barreaux et pieds de chaise, piétements), entre yLow et yHigh au-dessus des pieds, là où la
    // capsule laisse passer les marches. Si l'on peut poser le pied juste derrière le contact, c'est une marche ou une pente : on
    // l'ignore (elle se monte). Sinon on est repoussé, comme par un meuble.
    pushLegs(p, radius, yLow, yHigh, stepUp) {
      // Hauteurs comptées depuis la marche où l'on pose le pied (p.y monte en douceur, donc en retard) : sinon le nez de la marche
      // qu'on vient de passer compte comme un obstacle et l'on reste bloqué au pied des perrons.
      const y0 = Math.max(p.y, this.floor(p.x, p.y + stepUp, p.z, stepUp + 0.1) ?? p.y);
      _seg.start.set(p.x, y0 + yLow, p.z); _seg.end.set(p.x, y0 + yHigh, p.z);
      _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end); _box.min.addScalar(-radius); _box.max.addScalar(radius);
      let nc = 0;
      bvh.shapecast({ intersectsBounds: (b) => b.intersectsBox(_box), intersectsTriangle: (tri) => {
        if (nc < 8 && tri.closestPointToSegment(_seg, _tp, _cp) < radius && _tp.y > y0 + yLow - 0.005 && _tp.y < y0 + yHigh + 0.005) _legs[nc++].copy(_tp); // _tp : point du triangle
        return false; } });
      let touched = false;
      for (let i = 0; i < nc; i++) {
        const c = _legs[i], ux = c.x - p.x, uz = c.z - p.z, dh = Math.hypot(ux, uz); if (dh < 1e-4 || dh >= radius) continue;
        const f = this.floor(c.x + ux / dh * 0.12, y0 + stepUp, c.z + uz / dh * 0.12, stepUp + 0.1);
        if (f != null && f >= c.y - 0.04) continue; // marche, bordure large, pente
        p.x -= ux / dh * (radius - dh); p.z -= uz / dh * (radius - dh); touched = true;
      }
      return touched;
    },
    // Vrai si la capsule verticale (pieds en `p`) ne touche rien : sert de garde-fou après le glissement et à valider une arrivée.
    free(p, radius, yLow, yHigh) {
      _seg.start.set(p.x, p.y + yLow, p.z); _seg.end.set(p.x, p.y + yHigh, p.z);
      _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end); _box.min.addScalar(-radius); _box.max.addScalar(radius);
      return !bvh.shapecast({ intersectsBounds: (b) => b.intersectsBox(_box), intersectsTriangle: (tri) => tri.closestPointToSegment(_seg, _tp, _cp) < radius });
    },
    // Vrai si le segment a → b coupe la géométrie (on ne saute jamais par-dessus une paroi mince).
    blocked(ax, ay, az, bx, by, bz) {
      _v.set(bx - ax, by - ay, bz - az); const l = _v.length(); if (l < 1e-6) return false;
      _ray.origin.set(ax, ay, az); _ray.direction.copy(_v).multiplyScalar(1 / l); return !!bvh.raycastFirst(_ray, THREE.DoubleSide, 0, l);
    },
    // Vrai si la boîte (min, max) touche la géométrie.
    hitsBox(box) { return bvh.intersectsBox(box, _I); },
    hit,
  };
}

// --- Grille de navigation -------------------------------------------------------------
// Cases de `cell` mètres ; une case est libre si un figurant (rayon `radius`) y tient debout sur un sol proche de `floorY`.
export function buildNavGrid(collider, o = {}) {
  const cell = o.cell || 0.25, radius = o.radius ?? 0.27, floorY = o.floorY || 0, b = o.bounds || collider.box;
  const x0 = b.min.x, z0 = b.min.z, nx = Math.max(1, Math.ceil((b.max.x - b.min.x) / cell)), nz = Math.max(1, Math.ceil((b.max.z - b.min.z) / cell));
  const free = new Uint8Array(nx * nz), box = new THREE.Box3();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
    const f = collider.floor(x, floorY + 0.3, z, 0.6); if (f == null || Math.abs(f - floorY) > 0.12) continue;
    box.min.set(x - radius, floorY + 0.22, z - radius); box.max.set(x + radius, floorY + 1.7, z + radius);
    if (!collider.hitsBox(box)) free[j * nx + i] = 1;
  }
  const idx = (x, z) => { const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell); return (i < 0 || j < 0 || i >= nx || j >= nz) ? -1 : j * nx + i; };
  const isFree = (x, z) => { const k = idx(x, z); return k >= 0 && free[k] === 1; };
  const centre = (k) => ({ x: x0 + (k % nx + 0.5) * cell, z: z0 + (Math.floor(k / nx) + 0.5) * cell });
  // Ne garde que la plus grande zone d'un seul tenant contenant `seed` (évite les poches inaccessibles).
  function keepRegion(sx, sz) {
    let s = idx(sx, sz); if (s < 0 || !free[s]) { const n = nearest(sx, sz, 3); if (!n) return 0; s = idx(n.x, n.z); }
    const seen = new Uint8Array(nx * nz), q = [s]; seen[s] = 1; let c = 0;
    while (q.length) { const k = q.pop(); c++; const i = k % nx, j = (k / nx) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, d]) => { const ii = i + a, jj = j + d; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) return; const kk = jj * nx + ii; if (free[kk] && !seen[kk]) { seen[kk] = 1; q.push(kk); } }); }
    for (let k = 0; k < free.length; k++) if (!seen[k]) free[k] = 0; return c;
  }
  function nearest(x, z, maxR = 2.5) {
    if (isFree(x, z)) return { x, z };
    const ci = Math.floor((x - x0) / cell), cj = Math.floor((z - z0) / cell), R = Math.ceil(maxR / cell); let best = null, bd = 1e9;
    for (let j = Math.max(0, cj - R); j <= Math.min(nz - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(nx - 1, ci + R); i++) {
      if (!free[j * nx + i]) continue; const px = x0 + (i + 0.5) * cell, pz = z0 + (j + 0.5) * cell, d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = { x: px, z: pz }; }
    }
    return best;
  }
  function clear(ax, az, bx, bz) { // ligne de vue entre deux points, par pas d'une demi-case
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / (cell * 0.5)));
    for (let s = 0; s <= n; s++) { const t = s / n; if (!isFree(ax + (bx - ax) * t, az + (bz - az) * t)) return false; } return true;
  }
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  function path(ax, az, bx, bz) {
    const A = nearest(ax, az, 3), B = nearest(bx, bz, 3); if (!A || !B) return null;
    const s = idx(A.x, A.z), g = idx(B.x, B.z); if (s === g) return [{ x: B.x, z: B.z }];
    const N = nx * nz, gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), heap = [];
    const hpush = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const hpop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, c = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    const gi = g % nx, gj = (g / nx) | 0; gs[s] = 0; hpush(s, 0); let found = false, guard = 0;
    while (heap.length && guard++ < 40000) {
      const [, k] = hpop(); if (closed[k]) continue; closed[k] = 1; if (k === g) { found = true; break; }
      const i = k % nx, j = (k / nx) | 0;
      for (const [a, d, w] of NB) {
        const ii = i + a, jj = j + d; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const kk = jj * nx + ii; if (!free[kk] || closed[kk]) continue;
        if (a && d && (!free[j * nx + ii] || !free[jj * nx + i])) continue; // pas de coin coupé
        const ng = gs[k] + w; if (ng < gs[kk]) { gs[kk] = ng; from[kk] = k; hpush(kk, ng + Math.hypot(ii - gi, jj - gj)); }
      }
    }
    if (!found) return null;
    const raw = []; for (let k = g; k !== -1; k = from[k]) raw.push(centre(k)); raw.reverse();
    const out = []; let a = 0; // lissage : on saute les points intermédiaires tant que la ligne de vue est libre
    while (a < raw.length - 1) { let c = raw.length - 1; while (c > a + 1 && !clear(raw[a].x, raw[a].z, raw[c].x, raw[c].z)) c--; out.push(raw[c]); a = c; }
    return out;
  }
  function random(rng = Math.random, tries = 60) { for (let t = 0; t < tries; t++) { const k = Math.floor(rng() * free.length); if (free[k]) return centre(k); } return null; }
  return { cell, nx, nz, x0, z0, free, floorY, isFree, nearest, clear, path, random, keepRegion, get count() { let c = 0; for (let k = 0; k < free.length; k++) c += free[k]; return c; } };
}

// --- Promeneur (visiteur) ---------------------------------------------------------------
// Capsule du visiteur : rayon 0,3 m, de 0,25 m (les marches passent dessous) à 1,9 m au-dessus des pieds ; œil à 1,6 m, là où la
// capsule a encore son plein rayon (la tête garde donc 0,3 m de recul devant toute paroi).
export const WALK = { eye: 1.6, speed: 1.3, run: 2.6, radius: 0.3, stepUp: 0.38, maxDrop: 1.1, low: 0.25, high: 1.9, slack: 0.005, legs: 0.28,
  brush: 0.12 }; // personnages : on les frôle (leur rayon + 12 cm) sans entrer dans leur corps ; plus près que d'un mur, sinon un garçon de café arrêté dans un passage étroit enferme le visiteur

export function createWalker(camera, dom, ui = {}) {
  const pos = new THREE.Vector3(), offset = new THREE.Vector3(), keys = new Set();
  const st = { yaw: 0, pitch: 0, enabled: false, vy: 0, bob: 0, bobAmp: 0, moved: 0, speedNow: 0, grounded: true, external: false,
    wishX: 0, wishZ: 0, headX: 0, headZ: -1 }; // wish : direction voulue (monde), nulle à l'arrêt ; head : direction du regard à plat
  let collider = null, getObstacles = null, joy = null, look = null; const stick = { x: 0, y: 0 }, pin = { t: 0, x: 0, z: 0, n: 0 }, h2 = { x: 1e9, z: 1e9 }, press = { who: null, t: 0, idle: 9, side: 0, hold: 0 };
  const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const pad = ui.pad || null, knob = ui.knob || null;

  const sources = []; // chaque équipe y ajoute () => [{ x, y, z, r, state }] ; elles se cumulent
  function setPlace(c, off, obstaclesFn) { collider = c; offset.copy(off || new THREE.Vector3()); let L = [], t = -1; getObstacles = () => { const n = performance.now(); if (n - t > 12) { t = n; L = obstaclesFn ? [...(obstaclesFn() || [])] : []; for (const f of sources) try { L.push(...(f() || [])); } catch { /* une source en panne ne bloque pas la marche */ } } return L; }; }
  function teleport(x, z, yaw, y) {
    pos.set(x, y ?? pos.y, z); if (yaw != null) st.yaw = yaw; st.vy = 0; st.air = false; st.solY = null;
    if (collider) { const f = collider.floor(x, pos.y + 0.3, z, 6) ?? collider.floor(x, pos.y + 1.2, z, 6); if (f != null) pos.y = f; settle(); } // + 0,3 : on arrive au sol, jamais debout sur une table ou un piano
    st.wishX = st.wishZ = 0; apply(0);
  }
  const _pr = new THREE.Vector3(), LO = WALK.low + WALK.radius, HI = WALK.high - WALK.radius;
  // Place libre pour le visiteur : ni mur, ni meuble, ni personnage, et un sol au même niveau.
  function roomAt(x, y, z, margin) {
    _pr.set(x, y, z); if (!collider.free(_pr, WALK.radius + margin, LO, HI) || collider.pushLegs(_pr, WALK.legs + margin, 0.13, 0.6, WALK.stepUp)) return false;
    const f = collider.floor(x, y + WALK.stepUp, z, WALK.stepUp + 0.3); if (f == null || Math.abs(f - y) > 0.3) return false;
    for (const a of (getObstacles ? getObstacles() : [])) { if (Math.abs((a.y ?? y) - y) < 1.5 && Math.hypot(a.x - x, a.z - z) < (a.r || 0.3) + WALK.radius + margin) return false; }
    return true;
  }
  // Arrivée d'une téléportation (porte, bouton, fondu) : si le point demandé est pris, on se pose au plus près, du même côté des murs.
  function settle() {
    if (!collider || roomAt(pos.x, pos.y, pos.z, 0.04)) return true;
    for (let r = 0.15; r <= 2.4; r += 0.15) for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r;
      if (roomAt(x, pos.y, z, 0.04) && !collider.blocked(pos.x, pos.y + 1.0, pos.z, x, pos.y + 1.0, z)) { pos.x = x; pos.z = z; return true; }
    }
    return false;
  }
  function lookAt(x, z) { st.yaw = Math.atan2(-(x - pos.x), -(z - pos.z)); }
  function apply(dt) {
    const bob = st.bobAmp * Math.sin(st.bob) * 0.028;
    camera.position.set(pos.x + offset.x, pos.y + offset.y + WALK.eye + bob, pos.z + offset.z);
    if (!st.external) camera.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
  }
  // « Pardon » : on s'appuie contre quelqu'un qui est debout et libre de ses mouvements (ni assis, ni à son poste, ni en train de valser).
  // Au bout d'un tiers de seconde il s'écarte : d'un côté ou de l'autre s'il a la place, sinon en reculant. Sans cela, dans un
  // passage étroit, visiteur et figurant restaient face à face indéfiniment.
  const MOBILE = /^(marche|pause|cause)$/;
  function yieldTo(a, nx, nz, dt) {
    if (!MOBILE.test(a.state || '')) return; if (press.who !== a || press.idle > 0.4) { press.who = a; press.t = 0; press.side = 0; } press.idle = 0; press.t += dt; if (press.t < 0.33) return;
    press.hold = 1.5; const l = 1.2 * dt, // il cède plus vite qu'il n'avance, et pendant 1,5 s encore après le contact (voir step)
      y = a.y ?? pos.y, first = press.side || 1;
    for (const an of [first * 1.4, -first * 1.4, first * 0.8, -first * 0.8, first * 0.4, -first * 0.4, 0]) {
      const c = Math.cos(an), s = Math.sin(an), x = a.x + (nx * c - nz * s) * l, z = a.z + (nx * s + nz * c) * l;
      _pr.set(x, y, z); if (!collider.free(_pr, 0.24, 0.5, 1.45) || collider.pushLegs(_pr, 0.22, 0.13, 0.6, WALK.stepUp)) continue;
      const f = collider.floor(x, y + 0.3, z, 0.6); if (f == null || Math.abs(f - y) > 0.12) continue;
      if (getObstacles().some((b) => b !== a && Math.hypot(b.x - x, b.z - z) < (b.r || 0.3) + WALK.brush && Math.hypot(b.x - x, b.z - z) < Math.hypot(b.x - a.x, b.z - a.z))) continue;
      a.x = x; a.z = z; press.side = Math.sign(an) || first; return;
    }
  }
  // Il faut la place d'un pied : au moins deux des quatre points voisins (13 cm) à la même hauteur, dont un vers l'avant ou l'arrière.
  function appui(x, z, y) { let n = 0; for (const [a, b] of [[0.13, 0], [-0.13, 0], [0, 0.13], [0, -0.13]]) { const f = collider.floor(x + a, y + 0.24, z + b, 0.4); if (f != null && Math.abs(f - y) < 0.24) n++; } return n >= 3; }
  // Une marche est large ; un tabouret, une caisse, une borne ne le sont pas. Au-delà de 10 cm on ne monte que là où la surface s'étend de 32 cm des deux côtés, dans une direction au moins.
  // Et l'on mesure depuis le sol où l'on a posé le pied, pas depuis la hauteur déjà gagnée : sinon, d'objet en objet, on finit en l'air (client, 31/12 : « il se met en lévitation »).
  function large(x, z, y) { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 8, c = Math.cos(a) * 0.32, s = Math.sin(a) * 0.32; let ok = true; for (const g of [1, -1]) { const f = collider.floor(x + c * g, y + 0.12, z + s * g, 0.24); if (f == null || Math.abs(f - y) > 0.1) { ok = false; break; } } if (ok) return true; } return false; }
  function sauter() { if (!st.enabled || st.air || !collider || pos.y < (st.solY ?? pos.y) - 0.1) return false; st.air = true; st.vy = 3.5; return true; } // 62 cm de haut, 0,7 s
  // Un pas de simulation. fwd/side dans [-1, 1], relatifs au regard. Renvoie la distance parcourue.
  function step(dt, fwd, side, fast) {
    if (!collider) return 0;
    press.idle += dt; let yaw = st.yaw; if (st.external) { camera.getWorldDirection(_v); yaw = Math.atan2(-_v.x, -_v.z); }
    const len = Math.hypot(fwd, side), k = len > 1 ? 1 / len : 1, sp = (fast ? WALK.run : WALK.speed);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const dx = (fx * fwd + rx * side) * k * sp * dt, dz = (fz * fwd + rz * side) * k * sp * dt;
    const ox = pos.x, oy = pos.y, oz = pos.z, dl = Math.hypot(dx, dz);
    if (dl < 1e-7 || (dx * pin.x + dz * pin.z) / dl < 0.97) { pin.t = 0; pin.n = 0; } else if (pin.t > 0) pin.t -= dt;
    st.headX = fx; st.headZ = fz; if (dl > 1e-7) { st.wishX = dx / dl; st.wishZ = dz / dl; } else st.wishX = st.wishZ = 0;
    if (pin.t <= 0) { pos.x += dx; pos.z += dz; } // immobilisé contre un obstacle : on ne pousse plus, mais les personnages peuvent encore nous écarter
    // Personnages : on glisse autour d'eux.
    if (press.hold > 0) { // celui qui nous a déjà laissé la place continue de céder tant qu'on avance vers lui de près
      press.hold -= dt; const a = press.who, ex = a.x - ox, ez = a.z - oz, d = Math.hypot(ex, ez);
      if (dl > 1e-7 && d > 1e-3 && d < (a.r || 0.3) + WALK.brush + 0.5 && (dx * ex + dz * ez) / (dl * d) > 0.3) { press.idle = 0; yieldTo(a, ex / d, ez / d, dt); }
    }
    for (let pass = 0; pass < 2; pass++) {
    let pushed = false;
    if (getObstacles) for (const a of getObstacles()) { const ex = pos.x - a.x, ez = pos.z - a.z, rr = (a.r || 0.3) + WALK.brush, d2 = ex * ex + ez * ez; if (d2 < rr * rr && d2 > 1e-6 && Math.abs((a.y ?? pos.y) - pos.y) < 1.5) { const d = Math.sqrt(d2), k = Math.min(rr - d, 0.08) / d; pos.x += ex * k; pos.z += ez * k; pushed = true; if (!pass && dl > 1e-7 && dx * ex + dz * ez < 0) yieldTo(a, -ex / d, -ez / d, dt); } } // 8 cm par sous-pas au plus : on s'écarte, on ne saute pas
    // Murs et meubles : capsule de 0,25 m à 1,8 m au-dessus des pieds (les marches de moins de 0,25 m passent dessous).
    // On glisse le long des parois ; quatre passes suffisent dans un angle.
    for (let i = 0; i < 4; i++) if (!collider.pushOut(pos, WALK.radius, LO, HI)) break;
    if (!pushed) break; // seconde passe seulement si un personnage nous a déplacés (il ne doit pas nous pousser dans un mur)
    }
    // Jambes (de 13 à 60 cm) : la capsule est arrondie en bas pour laisser passer les marches ; ce cylindre arrête les assises, piétements et barreaux.
    if (collider.pushLegs(pos, WALK.legs, 0.13, 0.6, WALK.stepUp)) collider.pushOut(pos, WALK.radius, LO, HI);
    // Garde-fous : jamais dans une paroi (angle trop serré, personnage qui pousse), jamais à travers une paroi mince.
    // Si la place d'avant était saine on y reste ; sinon (arrivée dans un obstacle) on laisse le glissement nous en sortir.
    if (pos.x !== ox || pos.z !== oz) {
      const bad = !collider.free(pos, WALK.radius - WALK.slack, LO, HI) || collider.pushLegs(_pr.copy(pos), WALK.legs - WALK.slack, 0.13, 0.6, WALK.stepUp) || collider.blocked(ox, oy + 0.4, oz, pos.x, oy + 0.4, pos.z) || collider.blocked(ox, oy + 0.9, oz, pos.x, oy + 0.9, pos.z) || collider.blocked(ox, oy + 1.5, oz, pos.x, oy + 1.5, pos.z);
      if (bad) {
        _pr.set(ox, oy, oz);
        if (collider.free(_pr, WALK.radius - WALK.slack, LO, HI)) {
          // Serré entre un meuble et quelqu'un qui nous touche : la poussée du personnage ne doit pas nous clouer sur place.
          // On retente le même pas sans elle ; il est accepté s'il ne rapproche de personne et reste hors des murs.
          pos.x = ox + dx; pos.z = oz + dz; for (let i = 0; i < 4; i++) if (!collider.pushOut(pos, WALK.radius, LO, HI)) break;
          let ok = dl > 1e-7 && pin.t <= 0 && Math.hypot(pos.x - ox, pos.z - oz) < dl * 1.5 && collider.free(pos, WALK.radius - WALK.slack, LO, HI) && !collider.pushLegs(_pr.copy(pos), WALK.legs - WALK.slack, 0.13, 0.6, WALK.stepUp)
            && !collider.blocked(ox, oy + 0.4, oz, pos.x, oy + 0.4, pos.z) && !collider.blocked(ox, oy + 0.9, oz, pos.x, oy + 0.9, pos.z) && !collider.blocked(ox, oy + 1.5, oz, pos.x, oy + 1.5, pos.z);
          if (ok && getObstacles) for (const a of getObstacles()) { const n = Math.hypot(pos.x - a.x, pos.z - a.z); if (Math.abs((a.y ?? pos.y) - pos.y) < 1.5 && n < (a.r || 0.3) + WALK.brush && n < Math.hypot(ox - a.x, oz - a.z)) { ok = false; break; } }
          if (!ok) { pos.x = ox; pos.z = oz; }
        }
      }
    }
    // Pas de tremblement : si l'on revient au point d'il y a deux pas (va-et-vient entre deux obstacles), ou si l'on recule contre sa
    // propre poussée, on reste en place un instant, tant que la direction voulue ne change pas.
    if (dl > 1e-7 && pin.t <= 0) {
      const mx = pos.x - ox, mz = pos.z - oz, back = mx * dx + mz * dz < -1e-9, pingpong = Math.hypot(pos.x - h2.x, pos.z - h2.z) < 0.004 && Math.hypot(mx, mz) > 0.0015;
      if (back || pingpong) { _pr.set(ox, oy, oz); if (collider.free(_pr, WALK.radius - WALK.slack, LO, HI)) { pos.x = ox; pos.z = oz; } pin.n = Math.min(pin.n + 1, 3); pin.t = 0.5 * 2 ** (pin.n - 1); pin.x = dx / dl; pin.z = dz / dl; } // 0,5 s, puis 1 s, puis 2 s si l'on insiste dans la même direction
    }
    h2.x = ox; h2.z = oz;
    // Sol : on monte les marches, on descend les pentes, on refuse le vide et les chutes.
    const f = collider.floor(pos.x, pos.y + (st.air ? 0.12 : WALK.stepUp), pos.z, WALK.stepUp + WALK.maxDrop + (st.air ? 0.8 : 0));
    if (f == null) { pos.x = ox; pos.z = oz; }
    else if (st.air) { // saut (barre espace) : ballistique simple ; on retombe sur ce qu'il y a dessous
      if (st.vy > 0 && !collider.free(_pr.set(pos.x, pos.y + st.vy * dt, pos.z), WALK.radius - WALK.slack, LO, HI)) st.vy = 0; // plafond
      st.vy -= 9.8 * dt; pos.y += st.vy * dt; if (st.vy <= 0 && pos.y <= f) { pos.y = f; st.vy = 0; st.air = false; st.solY = f; } }
    else if (f > pos.y + 0.06 && (!appui(pos.x, pos.z, f) || (f > pos.y + 0.1 && !(st.solY === f) && !large(pos.x, pos.z, f)))) { pos.x = ox; pos.z = oz; } // rebord étroit (bordure, piquet, dossier) : on ne monte pas dessus, on le contourne ou on saute
    else if (f >= pos.y - 0.02) { pos.y += (f - pos.y) * Math.min(1, dt * 14); st.vy = 0; st.grounded = true; st.solY = f; }
    else { st.vy -= 9.8 * dt; pos.y = Math.max(f, pos.y + st.vy * dt); if (pos.y === f) st.vy = 0; st.solY = f; }
    const moved = Math.hypot(pos.x - ox, pos.z - oz); st.moved += moved; st.speedNow = dt > 0 ? moved / dt : 0;
    const target = (moved > 1e-4 && !reduced()) ? 1 : 0; st.bobAmp += (target - st.bobAmp) * Math.min(1, dt * 6); st.bob += moved / 0.7 * Math.PI;
    return moved;
  }
  function update(dt) {
    if (!st.enabled) return;
    let f = stick.y, s = stick.x, turn = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyA')) s -= 1; if (keys.has('KeyD')) s += 1;
    if (keys.has('ArrowLeft')) turn += 1; if (keys.has('ArrowRight')) turn -= 1;
    st.yaw += turn * 1.6 * dt;
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
    // Image lente (téléphone à 5 images par seconde) : on découpe en sous-pas de 34 ms au plus, soit 9 cm en courant, moins que le rayon.
    let rest = Math.min(dt, 0.25); while (rest > 1e-5) { const h = Math.min(rest, 0.034); step(h, f, s, fast); rest -= h; }
    apply(dt);
  }

  // --- Entrées ---
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '') && e.target.type !== 'range';
  addEventListener('keydown', (e) => { if (e.code !== 'Space' || !st.enabled || typing(e) || /^(BUTTON|A|SUMMARY)$/.test(e.target?.tagName || '') && e.target.matches(':focus-visible')) return; e.preventDefault(); if (!e.repeat) sauter(); });
  const CODES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
  addEventListener('keydown', (e) => { if (!st.enabled || typing(e) || !CODES.includes(e.code)) return; keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); stick.x = stick.y = 0; });
  const JR = 46; // rayon utile de la manette, en pixels
  function showPad(x, y, on) { if (!pad) return; pad.style.opacity = on ? '1' : ''; if (x != null) { pad.style.left = (x - 60) + 'px'; pad.style.top = (y - 60) + 'px'; pad.style.bottom = 'auto'; } else { pad.style.left = pad.style.top = pad.style.bottom = ''; } if (knob) knob.style.transform = 'translate(0px,0px)'; }
  dom.addEventListener('pointerdown', (e) => {
    if (!st.enabled) return;
    const r = dom.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.pointerType === 'touch' && !joy && x < r.width * 0.45 && y > r.height * 0.3) { joy = { id: e.pointerId, x: e.clientX, y: e.clientY }; showPad(x, y, true); }
    else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { dom.setPointerCapture(e.pointerId); } catch { }
  });
  dom.addEventListener('pointermove', (e) => {
    if (joy && e.pointerId === joy.id) {
      let dx = e.clientX - joy.x, dy = e.clientY - joy.y; const l = Math.hypot(dx, dy); if (l > JR) { dx *= JR / l; dy *= JR / l; }
      stick.x = dx / JR; stick.y = -dy / JR; if (Math.hypot(stick.x, stick.y) < 0.12) stick.x = stick.y = 0;
      if (knob) knob.style.transform = `translate(${dx}px,${dy}px)`;
    } else if (look && e.pointerId === look.id && !st.external) {
      const k = e.pointerType === 'touch' ? 0.0045 : 0.004;
      st.yaw += (e.clientX - look.x) * k; st.pitch = THREE.MathUtils.clamp(st.pitch + (e.clientY - look.y) * k, -1.1, 1.2); look.x = e.clientX; look.y = e.clientY;
    }
  });
  const end = (e) => { if (joy && e.pointerId === joy.id) { joy = null; stick.x = stick.y = 0; showPad(null, null, false); } if (look && e.pointerId === look.id) look = null; };
  dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);

  return {
    pos, state: st, stick, sources, setPlace, teleport, lookAt, sauter, step, update, apply, settle,
    get collider() { return collider; },
    enable(on) { st.enabled = !!on; if (!on) { keys.clear(); stick.x = stick.y = 0; joy = look = null; showPad(null, null, false); } },
  };
}
