// Promenade libre à la première personne : collisions (three-mesh-bvh, licence MIT), suivi du sol,
// manette virtuelle tactile, clavier (touches physiques : ZQSD sur AZERTY = WASD sur QWERTY) et souris.
// Contient aussi la grille de navigation (A*) utilisée par la foule (js/crowd.js).
import * as THREE from 'three';
import { MeshBVH } from './vendor/three-mesh-bvh.module.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _box = new THREE.Box3(), _seg = new THREE.Line3(), _ray = new THREE.Ray();
const _tp = new THREE.Vector3(), _cp = new THREE.Vector3(), _m = new THREE.Matrix4(), _I = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);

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
  const skipped = (o) => { for (let q = o; q; q = q.parent) { if (skip && q.name && skip.test(q.name)) return true; } return false; };
  const postGeo = new THREE.BoxGeometry(0.5, 1.3, 0.5); postGeo.translate(0, 0.65, 0);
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
export const WALK = { eye: 1.6, speed: 1.3, run: 2.6, radius: 0.3, stepUp: 0.38, maxDrop: 1.1 };

export function createWalker(camera, dom, ui = {}) {
  const pos = new THREE.Vector3(), offset = new THREE.Vector3(), keys = new Set();
  const st = { yaw: 0, pitch: 0, enabled: false, vy: 0, bob: 0, bobAmp: 0, moved: 0, speedNow: 0, grounded: true, external: false };
  let collider = null, getObstacles = null, joy = null, look = null; const stick = { x: 0, y: 0 };
  const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const pad = ui.pad || null, knob = ui.knob || null;

  function setPlace(c, off, obstaclesFn) { collider = c; offset.copy(off || new THREE.Vector3()); getObstacles = obstaclesFn || null; }
  function teleport(x, z, yaw, y) {
    pos.set(x, y ?? pos.y, z); if (yaw != null) st.yaw = yaw; st.vy = 0;
    if (collider) { const f = collider.floor(x, pos.y + 1.2, z, 6); if (f != null) pos.y = f; }
    apply(0);
  }
  function lookAt(x, z) { st.yaw = Math.atan2(-(x - pos.x), -(z - pos.z)); }
  function apply(dt) {
    const bob = st.bobAmp * Math.sin(st.bob) * 0.028;
    camera.position.set(pos.x + offset.x, pos.y + offset.y + WALK.eye + bob, pos.z + offset.z);
    if (!st.external) camera.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
  }
  // Un pas de simulation. fwd/side dans [-1, 1], relatifs au regard. Renvoie la distance parcourue.
  function step(dt, fwd, side, fast) {
    if (!collider) return 0;
    let yaw = st.yaw; if (st.external) { camera.getWorldDirection(_v); yaw = Math.atan2(-_v.x, -_v.z); }
    const len = Math.hypot(fwd, side), k = len > 1 ? 1 / len : 1, sp = (fast ? WALK.run : WALK.speed);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const dx = (fx * fwd + rx * side) * k * sp * dt, dz = (fz * fwd + rz * side) * k * sp * dt;
    const ox = pos.x, oy = pos.y, oz = pos.z;
    pos.x += dx; pos.z += dz;
    // Personnages : on glisse autour d'eux.
    if (getObstacles) for (const a of getObstacles()) { const ex = pos.x - a.x, ez = pos.z - a.z, rr = (a.r || 0.3) + WALK.radius, d2 = ex * ex + ez * ez; if (d2 < rr * rr && d2 > 1e-6 && Math.abs((a.y ?? pos.y) - pos.y) < 1.5) { const d = Math.sqrt(d2); pos.x += ex / d * (rr - d); pos.z += ez / d * (rr - d); } }
    // Murs et meubles : capsule de 0,25 m à 1,8 m au-dessus des pieds (les marches de moins de 0,25 m passent dessous).
    for (let i = 0; i < 3; i++) if (!collider.pushOut(pos, WALK.radius, 0.25 + WALK.radius, 1.8 - WALK.radius)) break;
    // Sol : on monte les marches, on descend les pentes, on refuse le vide et les chutes.
    const f = collider.floor(pos.x, pos.y + WALK.stepUp, pos.z, WALK.stepUp + WALK.maxDrop);
    if (f == null) { pos.x = ox; pos.z = oz; }
    else if (f >= pos.y - 0.02) { pos.y += (f - pos.y) * Math.min(1, dt * 14); st.vy = 0; st.grounded = true; }
    else { st.vy -= 9.8 * dt; pos.y = Math.max(f, pos.y + st.vy * dt); if (pos.y === f) st.vy = 0; }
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
    let rest = Math.min(dt, 0.1); while (rest > 1e-5) { const h = Math.min(rest, 0.034); step(h, f, s, fast); rest -= h; }
    apply(dt);
  }

  // --- Entrées ---
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '') && e.target.type !== 'range';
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
    pos, state: st, stick, setPlace, teleport, lookAt, step, update, apply,
    get collider() { return collider; },
    enable(on) { st.enabled = !!on; if (!on) { keys.clear(); stick.x = stick.y = 0; joy = look = null; showPad(null, null, false); } },
  };
}
