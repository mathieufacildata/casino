// Maquette numérique procédurale du Casino Mauresque d'Arcachon (état d'origine, 1863).
// Repère : x = est, y = haut, z = sud (le nord, vers le Bassin, est en -z). Unité : le mètre.
// Cotes estimées d'après la maquette du parc, les coupoles de 7 m et la vue aérienne IGN 1950-1965.
import * as THREE from 'three';

export const DIM = {
  base: { w: 36, d: 32, h: 3.7 },      // terrasse-soubassement rayée (centre décalé de 3 m vers le nord)
  body: { w: 30, d: 20, h: 7 },        // rez-de-chaussée + attique
  nave: { w: 11, d: 28, h: 9 },        // porche nord, nef, pavillon sud
  drum: 7, bulb: 4.75, top: 20.4,      // tambour, bulbe, sommet du bulbe au-dessus du sol
};

const C = {
  cream: '#f3ead8', red: '#a65642', salmon: '#e59a78', glass: '#1f2d38', tile: '#a5483a',
  wood: '#6b4226', teal: '#2f7d6d', gold: '#d2a63c', lit: '#ffd58a',
};

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, rx = 1, ry = 1) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
};

// Arc outrepassé (« fer à cheval »), signature du style néo-mauresque.
function horseshoe(g, cx, cy, b, bottom) {
  const r = b * 1.18, k = Math.sqrt(r * r - b * b), t = Math.atan2(k, b);
  g.beginPath(); g.moveTo(cx - b, bottom); g.lineTo(cx - b, cy + k);
  g.arc(cx, cy, r, Math.PI - t, 2 * Math.PI + t, false);
  g.lineTo(cx + b, bottom); g.closePath();
}

function frieze(g, W, y, s) {
  [[C.red, 0.16], [C.gold, 0.08], [C.teal, 0.12], [C.gold, 0.08]].forEach(([col, hh]) => {
    g.fillStyle = col; g.fillRect(0, y, W, hh * s); y += hh * s;
  });
  return y;
}

// Façade enduite percée de baies mauresques. Renvoie la texture et sa carte lumineuse (nuit).
function facade(w, h, n, o = {}) {
  const s = Math.min(48, 2048 / w), W = Math.round(w * s), H = Math.round(h * s);
  const c = cv(W, H), g = c.getContext('2d'), e = cv(W, H), ge = e.getContext('2d');
  g.fillStyle = o.bg || C.cream; g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  if (o.stripes) for (let y = 0; y < H; y += 0.9 * s) { g.fillStyle = C.red; g.fillRect(0, y, W, 0.45 * s); }
  frieze(g, W, 0.15 * s, s);
  g.fillStyle = C.red; g.fillRect(0, H - 0.25 * s, W, 0.25 * s);
  const bay = W / n, b = Math.min(bay * 0.27, H * 0.2), top = H * (o.top ?? 0.24), bottom = H * (o.bottom ?? 0.9);
  for (let i = 0; i < n; i++) {
    if (o.skip && o.skip(i)) continue;
    const cx = (i + 0.5) * bay, cy = top + b * 1.2;
    g.fillStyle = C.salmon; g.fillRect(cx - b * 1.55, top - b * 0.35, b * 3.1, bottom - top + b * 0.35);
    g.strokeStyle = C.teal; g.lineWidth = Math.max(1, s * 0.06); g.strokeRect(cx - b * 1.4, top - b * 0.2, b * 2.8, bottom - top + b * 0.05);
    horseshoe(g, cx, cy, b, bottom); g.fillStyle = C.glass; g.fill();
    g.strokeStyle = '#fbf6ea'; g.lineWidth = Math.max(1.5, s * 0.1); g.stroke();
    g.beginPath(); g.moveTo(cx, cy - b); g.lineTo(cx, bottom); g.moveTo(cx - b, cy + b * 0.9); g.lineTo(cx + b, cy + b * 0.9); g.stroke();
    horseshoe(ge, cx, cy, b, bottom); ge.fillStyle = C.lit; ge.fill();
  }
  return { map: tex(c), emissiveMap: tex(e) };
}

// Soubassement : assises rouges et blanches, arcades sombres.
function baseFace(w, h, xs) {
  const s = 2048 / w > 40 ? 40 : 2048 / w, W = Math.round(w * s), H = Math.round(h * s);
  const c = cv(W, H), g = c.getContext('2d');
  g.fillStyle = C.cream; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 0.74 * s) { g.fillStyle = C.red; g.fillRect(0, y, W, 0.37 * s); }
  xs.forEach(x => {
    const cx = (x + w / 2) * s, b = 0.95 * s, cy = H - 1.9 * s;
    horseshoe(g, cx, cy, b * 1.18, H); g.fillStyle = '#fbf6ea'; g.fill();
    horseshoe(g, cx, cy, b, H); g.fillStyle = '#2a1f1c'; g.fill();
  });
  return tex(c);
}

function stripeTex() {
  const c = cv(8, 64), g = c.getContext('2d');
  g.fillStyle = C.cream; g.fillRect(0, 0, 8, 64); g.fillStyle = C.red; g.fillRect(0, 0, 8, 32); return c;
}
function tileTex() {
  const c = cv(128, 128), g = c.getContext('2d');
  g.fillStyle = C.tile; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) for (let x = (y / 16 % 2) * 8; x < 136; x += 16) {
    g.fillStyle = `rgba(${60 + Math.random() * 40},20,10,${0.12 + Math.random() * 0.14})`; g.fillRect(x - 8, y, 15, 15);
  }
  return c;
}
// Balustrade en bois découpé.
function fretTex(col = '#e8dfca') {
  const c = cv(128, 128), g = c.getContext('2d');
  g.fillStyle = col; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2; i++) {
    const cx = 32 + i * 64;
    g.beginPath(); g.moveTo(cx, 22); g.lineTo(cx + 20, 64); g.lineTo(cx, 106); g.lineTo(cx - 20, 64); g.closePath(); g.fill();
    g.beginPath(); g.arc(cx + 32, 30, 9, 0, 7); g.fill(); g.beginPath(); g.arc(cx + 32, 98, 9, 0, 7); g.fill();
  }
  return c;
}
// Lambrequin festonné des marquises.
function fringeTex() {
  const c = cv(128, 64), g = c.getContext('2d');
  g.fillStyle = '#7a4a22'; g.fillRect(0, 0, 128, 22);
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 32, 22); g.lineTo(i * 32 + 16, 62); g.lineTo(i * 32 + 32, 22); g.fill(); }
  g.fillStyle = C.gold; g.fillRect(0, 18, 128, 4);
  return c;
}
// Panneaux d'azulejos du massif central.
function panelTex(n) {
  const c = cv(256 * n, 256), g = c.getContext('2d');
  g.fillStyle = C.cream; g.fillRect(0, 0, c.width, 256); frieze(g, c.width, 6, 60);
  for (let i = 0; i < n; i++) {
    const x = i * 256 + 48, y = 56;
    g.fillStyle = '#dfe9d2'; g.fillRect(x, y, 160, 160); g.strokeStyle = C.teal; g.lineWidth = 8; g.strokeRect(x, y, 160, 160);
    g.strokeStyle = C.gold; g.lineWidth = 5; g.strokeRect(x + 14, y + 14, 132, 132);
    g.save(); g.translate(x + 80, y + 80);
    for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.fillStyle = k % 2 ? C.red : C.teal; g.beginPath(); g.moveTo(0, 0); g.lineTo(14, 44); g.lineTo(0, 58); g.lineTo(-14, 44); g.fill(); }
    g.fillStyle = C.gold; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.restore();
  }
  return tex(c);
}
// Grand porche nord : arc outrepassé, tympan à entrelacs, trois portes.
function porchTex(w, h) {
  const s = 56, W = w * s, H = h * s, c = cv(W, H), g = c.getContext('2d'), e = cv(W, H), ge = e.getContext('2d');
  g.fillStyle = C.cream; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  frieze(g, W, 0.2 * s, s);
  const cx = W / 2, b = W * 0.36, cy = H * 0.5;
  g.fillStyle = '#efe0c6'; g.fillRect(cx - b * 1.25, H * 0.12, b * 2.5, H * 0.88);
  g.strokeStyle = C.teal; g.lineWidth = 5; g.strokeRect(cx - b * 1.25, H * 0.12, b * 2.5, H * 0.88);
  horseshoe(g, cx, cy, b, H); g.fillStyle = C.salmon; g.fill(); g.strokeStyle = '#fbf6ea'; g.lineWidth = 12; g.stroke();
  g.save(); horseshoe(g, cx, cy, b, H); g.clip();
  g.strokeStyle = C.red; g.lineWidth = 6;
  for (let k = -3; k <= 3; k++) { g.beginPath(); g.arc(cx + k * b * 0.33, cy + b * 0.2, b * 0.7, Math.PI, 2 * Math.PI); g.stroke(); }
  g.restore();
  for (let i = -1; i <= 1; i++) {
    const dx = cx + i * b * 0.6, db = b * 0.24, dcy = H * 0.66;
    horseshoe(g, dx, dcy, db, H); g.fillStyle = C.glass; g.fill(); g.strokeStyle = C.wood; g.lineWidth = 6; g.stroke();
    horseshoe(ge, dx, dcy, db, H); ge.fillStyle = C.lit; ge.fill();
  }
  return { map: tex(c), emissiveMap: tex(e) };
}
function domeGlassTex() {
  const c = cv(384, 16), g = c.getContext('2d');
  for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#c8402c' : '#eebf3f'; g.fillRect(i * 16, 0, 16, 16); g.fillStyle = '#5a4a3a'; g.fillRect(i * 16, 0, 2, 16); }
  return tex(c);
}

// Tronc de pyramide à base rectangulaire (toits à croupes, marquises).
function frustum(bw, bd, tw, td, h, cap = true) {
  const B = [[-bw / 2, 0, -bd / 2], [bw / 2, 0, -bd / 2], [bw / 2, 0, bd / 2], [-bw / 2, 0, bd / 2]];
  const T = [[-tw / 2, h, -td / 2], [tw / 2, h, -td / 2], [tw / 2, h, td / 2], [-tw / 2, h, td / 2]];
  const p = [], uv = [];
  const quad = (a, b, c, d, len) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); const u = len / 3; uv.push(0, 0, u, 0, u, 1, 0, 0, u, 1, 0, 1); };
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(B[j], B[i], T[i], T[j], i % 2 ? bd : bw); }
  if (cap) quad(T[0], T[3], T[2], T[1], 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return g;
}

// --- Textures de l'état 1899-1914 (relevé d'après photographies Trutat 1899 et autochrome de 1920) ---
function wingFacade(w, h, n) {
  const s = 48, W = Math.round(w * s), H = Math.round(h * s), c = cv(W, H), g = c.getContext('2d'), e = cv(W, H), ge = e.getContext('2d');
  const Y = (m) => H - m * s;
  g.fillStyle = C.cream; g.fillRect(0, 0, W, H); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  g.fillStyle = '#e4d6bb'; g.fillRect(0, Y(0.45), W, 0.45 * s);
  frieze(g, W, Y(h) + 2, s * 0.8); frieze(g, W, Y(5.05), s * 0.6);
  const bay = W / n;
  for (let i = 0; i < n; i++) {
    const cx = (i + 0.5) * bay, fw = 1.28 * s;
    g.fillStyle = '#eadcc0'; g.fillRect(cx - fw, Y(4.15), fw * 2, 3.7 * s);
    g.strokeStyle = C.teal; g.lineWidth = 3; g.strokeRect(cx - fw, Y(4.15), fw * 2, 3.7 * s);
    g.strokeStyle = C.red; g.lineWidth = 2; g.strokeRect(cx - fw + 6, Y(4.15) + 6, fw * 2 - 12, 3.7 * s - 12);
    for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? C.teal : C.gold; g.fillRect(cx - fw + 10 + k * (fw * 2 - 20) / 8, Y(1.15), (fw * 2 - 20) / 8 - 2, 0.55 * s); }
    for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? C.red : C.gold; g.beginPath(); g.arc(cx - fw + 14 + k * (fw * 2 - 28) / 8, Y(3.85), 4, 0, 7); g.fill(); }
    [-1, 1].forEach(d => {
      const ax = cx + d * 0.56 * s, b = 0.42 * s, cy = Y(2.95);
      horseshoe(g, ax, cy, b, Y(1.2)); g.fillStyle = C.glass; g.fill();
      g.fillStyle = '#fbf6ea'; for (let a = Math.PI * 0.82; a <= Math.PI * 2.2; a += 0.38) { g.beginPath(); g.arc(ax + Math.cos(a) * b * 1.18, cy + Math.sin(a) * b * 1.18, 4.2, 0, 7); g.fill(); }
      horseshoe(ge, ax, cy, b, Y(1.2)); ge.fillStyle = C.lit; ge.fill();
    });
    g.fillStyle = '#fbf6ea'; g.fillRect(cx - 3, Y(2.9), 6, 1.7 * s);
    [-1, 1].forEach(d => { const x = cx + d * 0.62 * s - 0.34 * s; g.fillStyle = C.glass; g.fillRect(x, Y(6.25), 0.68 * s, 0.8 * s); g.strokeStyle = C.red; g.lineWidth = 3; g.strokeRect(x, Y(6.25), 0.68 * s, 0.8 * s); ge.fillStyle = C.lit; ge.fillRect(x, Y(6.25), 0.68 * s, 0.8 * s); });
  }
  return { map: tex(c), emissiveMap: tex(e) };
}
// Écran ajouré du porche : arcs découpés dans un panneau décoré.
function porchScreen(w, h, arcs) {
  const s = 48, W = Math.round(w * s), H = Math.round(h * s), c = cv(W, H), g = c.getContext('2d');
  g.fillStyle = C.cream; g.fillRect(0, 0, W, H); frieze(g, W, 4, s); frieze(g, W, 1.1 * s, s * 0.6);
  for (let x = 0.4 * s; x < W; x += 0.9 * s) { g.fillStyle = C.gold; g.beginPath(); g.arc(x, 0.85 * s, 5, 0, 7); g.fill(); }
  arcs.forEach(([x, b, top]) => { g.strokeStyle = C.teal; g.lineWidth = 5; horseshoe(g, (x + w / 2) * s, H - (top - b * 1.18) * s, b * s * 1.1, H); g.stroke(); });
  g.globalCompositeOperation = 'destination-out';
  arcs.forEach(([x, b, top]) => { horseshoe(g, (x + w / 2) * s, H - (top - b * 1.18) * s, b * s, H); g.fill(); });
  return new THREE.MeshStandardMaterial({ map: tex(c), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
}
function crestTex() {
  const c = cv(128, 64), g = c.getContext('2d'); g.fillStyle = '#e9dfc8';
  g.fillRect(0, 48, 128, 16);
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 32 + 4, 48); g.lineTo(i * 32 + 16, 6); g.lineTo(i * 32 + 28, 48); g.fill(); g.beginPath(); g.arc(i * 32 + 16, 10, 6, 0, 7); g.fill(); }
  return c;
}
function drumTex() {
  const c = cv(1056, 96), g = c.getContext('2d'); g.fillStyle = C.cream; g.fillRect(0, 0, 1056, 96);
  g.strokeStyle = C.red; g.lineWidth = 4; g.beginPath(); for (let x = 0; x <= 1056; x += 22) g.lineTo(x, (x / 22) % 2 ? 8 : 24); g.stroke();
  g.strokeStyle = C.teal; g.beginPath(); for (let x = 0; x <= 1056; x += 22) g.lineTo(x, (x / 22) % 2 ? 16 : 32); g.stroke();
  for (let i = 0; i < 6; i++) { const x = 88 + i * 176; g.fillStyle = '#8b8f86'; g.fillRect(x - 18, 42, 36, 44); g.strokeStyle = '#5c5f58'; g.lineWidth = 2; for (let y = 46; y < 86; y += 6) { g.beginPath(); g.moveTo(x - 18, y); g.lineTo(x + 18, y); g.stroke(); } }
  return tex(c);
}

export function buildCasino() {
  const G = new THREE.Group(), glow = [], T = DIM.base.h;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
  const lit = (f) => { const m = std({ map: f.map, emissiveMap: f.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0 }); glow.push(m); return m; };
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z);
  const flat = (len, hh, mat, x, y, z, rot) => { const m = add(new THREE.PlaneGeometry(len, hh), mat, x, y, z); m.rotation.y = rot; m.castShadow = false; return m; };

  const cream = std({ color: C.cream }), white = std({ color: 0xf2ecde });
  const zinc = std({ color: 0x9aa09c, metalness: 0.45, roughness: 0.55, side: THREE.DoubleSide });
  const woodLight = std({ color: 0xcdbb98 }), terrace = std({ color: 0xd9cdb4 });
  const band = () => tex(stripeTex(), 1, 1 / 0.74);
  const fret = (rx) => std({ map: tex(fretTex(), rx, 1), alphaTest: 0.5, side: THREE.DoubleSide });
  const fringe = (rx) => std({ map: tex(fringeTex(), rx, 1), alphaTest: 0.5, side: THREE.DoubleSide });
  const crest = (rx) => std({ map: tex(crestTex(), rx, 1), alphaTest: 0.5, side: THREE.DoubleSide });

  // --- Terrasse-soubassement 36 × 32 m, corps décalé vers le sud ------------------
  const arc = [-8, -4.8, -1.6, 1.6, 4.8, 8];
  box(36, T, 32, [std({ map: baseFace(32, T, arc.map(a => a - 3)) }), std({ map: baseFace(32, T, arc.map(a => a + 3)) }), terrace, cream,
    std({ map: baseFace(36, T, []) }), std({ map: baseFace(36, T, []) })], 0, 0, -3);
  [-1, 1].forEach(sx => flat(32, 1, fret(20), sx * 18, T + 0.5, -3, Math.PI / 2));

  // Perrons à double rampe (nord et sud) : deux volées montant des angles vers le centre
  const ramp = 12.6, L = Math.hypot(ramp, T), ang = Math.atan2(T, ramp), nS = 22;
  const perron = (dir, zEdge) => {
    const zc = zEdge + dir * 1.2, zf = zEdge + dir * 2.42, doors = std({ map: baseFace(10.8, T, [-2.7, 0, 2.7]) }), plain = std({ map: baseFace(10.8, T, []) });
    box(10.8, T, 2.4, [plain, plain, terrace, cream, dir > 0 ? doors : plain, dir < 0 ? doors : plain], 0, 0, zc);
    flat(10.8, 1, fret(7), 0, T + 0.5, zf, 0);
    [-1, 1].forEach(sx => {
      for (let i = 0; i < nS; i++) box(ramp / nS, (i + 1) * T / nS, 2.4, white, sx * (18 - (i + 0.5) * ramp / nS), 0, zc);
      const tri = new THREE.Shape(); tri.moveTo(sx * 5.4, 0); tri.lineTo(sx * 18, 0); tri.lineTo(sx * 5.4, T); tri.closePath();
      const wall = add(new THREE.ShapeGeometry(tri), std({ map: band(), side: THREE.DoubleSide }), 0, 0, zf);
      const r = flat(L, 1, fret(8), sx * 11.7, T / 2 + 0.5, zf + dir * 0.02, 0); r.rotation.z = -sx * ang;
    });
  };
  perron(-1, -19); perron(1, 13);

  // --- Corps : deux ailes (rez-de-chaussée + attique au même aplomb) et nef centrale ---
  const fN = wingFacade(9.5, 7, 3), fE = wingFacade(20, 7, 6);
  [-1, 1].forEach(sx => {
    const out = lit(fE), ns = lit(fN);
    box(9.5, 7, 20, [sx > 0 ? out : cream, sx < 0 ? out : cream, cream, cream, ns, ns], sx * 10.25, T, 0);
    box(12.6, 0.3, 23.6, white, sx * 11.2, T + 7, 0);
    add(frustum(10.6, 21.8, 4, 14, 0.55), zinc, sx * 10.6, T + 7.3, 0);
    flat(23.6, 0.55, crest(36), sx * 17.5, T + 7.55, 0, Math.PI / 2);
    [-1, 1].forEach(sz => flat(12.6, 0.55, crest(19), sx * 11.2, T + 7.55, sz * 11.8, 0));
  });
  const pT = porchTex(11, 9);
  box(11, 9, 20, [cream, cream, cream, cream, cream, lit(pT)], 0, T, 0);
  const pav = wingFacade(10.8, 7, 3);
  box(10.8, 7, 2.6, [cream, cream, cream, cream, lit(pav), cream], 0, T, 11.3);
  box(10.8, 2, 2.6, [cream, cream, cream, cream, std({ map: panelTex(3) }), cream], 0, T + 7, 11.3);
  // Porche nord ouvert, sur deux niveaux, à trois arcs
  add(new THREE.PlaneGeometry(10.8, 9), porchScreen(10.8, 9, [[0, 3.1, 8.1], [-4.55, 0.6, 5.6], [4.55, 0.6, 5.6]]), 0, T + 4.5, -15.6);
  [-1, 1].forEach(sx => { const m = add(new THREE.PlaneGeometry(5.6, 9), porchScreen(5.6, 9, [[0, 2.1, 7.2]]), sx * 5.4, T + 4.5, -12.8); m.rotation.y = Math.PI / 2; });
  [-5.35, -3.6, 3.6, 5.35].forEach(x => add(new THREE.CylinderGeometry(0.15, 0.18, 5.2, 10), white, x, T + 2.6, -15.6));
  // Toit de la nef : dalle débordante à crête découpée
  box(13, 0.35, 30.4, white, 0, T + 9, -1.5);
  add(frustum(12.2, 29.6, 8.5, 20, 0.5), zinc, 0, T + 9.35, -1.5);
  [-1, 1].forEach(sx => flat(30.4, 0.6, crest(46), sx * 6.5, T + 9.6, -1.5, Math.PI / 2));
  flat(13, 0.6, crest(20), 0, T + 9.6, -16.7, 0); flat(13, 0.6, crest(20), 0, T + 9.6, 13.7, 0);

  // Marquise : auvent plat en bois sur colonnettes de fonte, arrondi aux angles et près des porches
  const yM = T + 4.6, colG = new THREE.CylinderGeometry(0.07, 0.09, 4.6, 8), col = (x, z) => add(colG, white, x, T + 2.3, z);
  const round = (x, z, r) => { add(new THREE.CylinderGeometry(r, r, 0.18, 28), woodLight, x, yM, z); add(new THREE.CylinderGeometry(r, r, 0.6, 28, 1, true), fringe(Math.round(r * 4.4)), x, yM - 0.3, z).castShadow = false; };
  [-1, 1].forEach(sx => {
    [-1, 1].forEach(sz => {
      box(12.9, 0.18, 3.4, woodLight, sx * 11.95, yM - 0.09, sz * 11.7);
      flat(9.4, 0.6, fringe(7), sx * 10.2, yM - 0.3, sz * 13.4, 0); flat(9.4, 0.5, crest(14), sx * 10.2, yM + 0.3, sz * 13.4, 0);
      round(sx * 15, sz * 10, 3.4); round(sx * 8.3, sz * 13.2, 2.4);
      for (let k = 0; k < 4; k++) col(sx * (6.2 + k * 3.2), sz * 12.9);
      col(sx * 17.3, sz * 12.3);
    });
    box(3.4, 0.18, 20, woodLight, sx * 16.7, yM - 0.09, 0);
    flat(20, 0.6, fringe(14), sx * 18.4, yM - 0.3, 0, Math.PI / 2); flat(20, 0.5, crest(30), sx * 18.4, yM + 0.3, 0, Math.PI / 2);
    for (let k = 0; k < 7; k++) col(sx * 17.7, -9.6 + k * 3.2);
  });

  // --- Tambours de 7 m et coupoles (profil du dessin coté du 6 avril 1864) ---------
  const prof = [[3.3, 0], [3.3, 1.2], [2.55, 1.6], [1.95, 2.15], [1.5, 2.7], [1.62, 2.78], [2.1, 3.2], [2.375, 3.75], [2.2, 4.3], [1.6, 4.76], [0.8, 5.03], [0.15, 5.15], [0.01, 5.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const domeGeo = new THREE.LatheGeometry(prof, 20);
  const domeGlass = std({ map: domeGlassTex(), emissiveMap: domeGlassTex(), emissive: 0xffffff, emissiveIntensity: 0.06, roughness: 0.35 });
  const domeZinc = std({ color: 0xc3c6bf, metalness: 0.3, roughness: 0.5, flatShading: true });
  const gold = std({ color: C.gold, metalness: 0.8, roughness: 0.3 }), drum = std({ map: drumTex() }), domes = [];
  [-4, 4].forEach(z => {
    add(new THREE.CylinderGeometry(3.5, 3.5, 2.6, 32), drum, 0, T + 10.2, z);
    add(new THREE.CylinderGeometry(3.65, 3.65, 0.2, 32), white, 0, T + 11.5, z);
    domes.push(add(domeGeo, domeZinc, 0, T + 11.5, z));
    add(new THREE.CylinderGeometry(0.04, 0.07, 3, 6), gold, 0, T + 18.2, z); add(new THREE.SphereGeometry(0.2, 10, 8), gold, 0, T + 17, z);
  });
  // Quatre minarets près des angles, souches de cheminée rayées
  const bulb = new THREE.LatheGeometry(prof.slice(4).map(v => new THREE.Vector2(v.x * 0.34, (v.y - 2.7) * 0.42)), 12);
  const belv = facade(3.6, 1.2, 6, { top: 0.25, bottom: 0.95 }), ring = std({ color: 0xe9dfc8 });
  [-1, 1].forEach(sx => [-1, 1].forEach(sz => {
    const x = sx * 13.7, z = sz * 8, y = T + 7.3;
    add(new THREE.CylinderGeometry(0.6, 0.68, 1.9, 16), std({ map: tex(stripeTex(), 1, 3) }), x, y + 0.95, z);
    add(new THREE.CylinderGeometry(0.85, 0.66, 0.25, 16), ring, x, y + 2, z);
    add(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 16), lit(belv), x, y + 2.65, z);
    add(new THREE.CylinderGeometry(0.9, 0.8, 0.2, 16), ring, x, y + 3.3, z);
    add(bulb, domeZinc, x, y + 3.4, z); add(new THREE.CylinderGeometry(0.025, 0.04, 1.6, 6), gold, x, y + 5.1, z);
  }));
  [[-4.4, 9], [4.4, 9], [-4.4, -9], [4.4, -9]].forEach(([x, z]) => box(0.8, 1.7, 0.8, std({ map: tex(stripeTex(), 1, 2.3) }), x, T + 9.4, z));

  const lamps = new THREE.Group(); lamps.visible = false; G.add(lamps);
  [[0, T + 4, -13], [0, T + 3, 17], [-21, T + 3, 0], [21, T + 3, 0], [-11, T + 3, -15], [11, T + 3, -15]].forEach(p => { const l = new THREE.PointLight(0xffc477, 200, 44, 1.8); l.position.set(...p); lamps.add(l); });

  return {
    group: G, height: T + 19.7,
    setNight(on) { glow.forEach(m => m.emissiveIntensity = on ? 1.25 : 0); domeGlass.emissiveIntensity = on ? 1.5 : 0.06; lamps.visible = on; },
    setDomes(kind) { domes.forEach(d => d.material = kind === 'zinc' ? domeZinc : domeGlass); },
  };
}

// Promeneurs en tenue Second Empire : crinolines, ombrelles, redingotes et hauts-de-forme.
export function buildFigures() {
  const G = new THREE.Group(), m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
  const skin = m(0xe8c4a4), black = m(0x1c1b1f);
  const put = (geo, mat, x, y, z, p) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const lady = (col, parasol) => {
    const g = new THREE.Group();
    put(new THREE.ConeGeometry(0.62, 1.15, 14), m(col), 0, 0.575, 0, g);
    put(new THREE.CylinderGeometry(0.15, 0.2, 0.42, 10), m(col), 0, 1.25, 0, g);
    put(new THREE.SphereGeometry(0.105, 10, 8), skin, 0, 1.56, 0, g);
    put(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), m(0xf2e6c8), 0, 1.66, 0, g);
    if (parasol) { put(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 5), black, 0.3, 1.5, 0, g); put(new THREE.ConeGeometry(0.5, 0.2, 12, 1, true), m(0xf6efe0), 0.3, 2.08, 0, g).material.side = THREE.DoubleSide; }
    return g;
  };
  const gent = (col) => {
    const g = new THREE.Group();
    put(new THREE.CylinderGeometry(0.19, 0.16, 0.85, 10), black, 0, 0.425, 0, g);
    put(new THREE.CylinderGeometry(0.2, 0.22, 0.62, 10), m(col), 0, 1.1, 0, g);
    put(new THREE.SphereGeometry(0.1, 10, 8), skin, 0, 1.52, 0, g);
    put(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 12), black, 0, 1.61, 0, g);
    put(new THREE.CylinderGeometry(0.095, 0.1, 0.2, 12), black, 0, 1.71, 0, g);
    return g;
  };
  const yT = DIM.base.h, cols = [0x7a2f3b, 0x2f5d6b, 0xcdb37a, 0x5b3f6e, 0x8a9a5b, 0xb5694a];
  const spots = [[-3, 0, -27], [-2.1, 0, -27.2], [9, 0, -28], [-12, yT, -16], [-11, yT, -15.6], [12, yT, -16.5], [16.6, yT, -2], [16.7, yT, 3.2],
  [-16.6, yT, 6], [8, yT, -17.2], [-9, 0, 22], [-8, 0, 22.4], [10, 0, 23], [24, 0, -8], [24.9, 0, -8.3], [-25, 0, 5]];
  spots.forEach(([x, y, z], i) => {
    const f = i % 3 === 1 ? gent(i % 2 ? 0x2b2a33 : 0x4a3b2c) : lady(cols[i % cols.length], i % 2 === 0);
    f.position.set(x, y, z); f.rotation.y = i * 1.7; G.add(f);
  });
  return G;
}

// Cadre d'époque : dune, pins maritimes, ville d'été en contrebas et Bassin.
export function buildEnvironment() {
  const G = new THREE.Group();
  const geo = new THREE.PlaneGeometry(700, 700, 70, 70); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = [], sand = new THREE.Color('#cdbd94'), moss = new THREE.Color('#5d6b3e'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, z < -44 ? Math.max(-22, (z + 44) * 0.62) : 0);
    const d = Math.hypot(x * 0.9, z * 0.7); c.copy(sand).lerp(moss, THREE.MathUtils.smoothstep(d, 30, 70)); col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); ground.receiveShadow = true; G.add(ground);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 500), new THREE.MeshStandardMaterial({ color: 0x4f7f96, roughness: 0.12, metalness: 0.55 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -21.6, -500); G.add(sea);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Pins maritimes
  const n = 120, trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.36, 1, 7), new THREE.MeshStandardMaterial({ color: 0x6a4a3a, roughness: 1 }), n);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: 0x2c4a2e, roughness: 1 }), n * 4);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0, k = 0; k < n && i < 6000; i++) {
    const x = (rnd() - 0.5) * 320, z = -40 + rnd() * 220 - (rnd() < 0.25 ? 40 : 0);
    if (Math.hypot(x, z) < 58) continue; if (z < -38 && Math.abs(x) < 55) continue;
    const y = z < -44 ? Math.max(-22, (z + 44) * 0.62) : 0, h = 13 + rnd() * 10, r = 3.2 + rnd() * 2.6;
    q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.12, 0, (rnd() - 0.5) * 0.12));
    trunk.setMatrixAt(k, M.compose(p.set(x, y + h / 2, z), q, s.set(1, h, 1)));
    for (let c = 0; c < 4; c++) { const rr = r * (0.55 + rnd() * 0.5); crown.setMatrixAt(k * 4 + c, M.compose(p.set(x + (rnd() - 0.5) * r * 1.3, y + h + (rnd() - 0.3) * r * 0.5, z + (rnd() - 0.5) * r * 1.3), q, s.set(rr, rr * 0.5, rr))); }
    k++;
  }
  trunk.castShadow = crown.castShadow = true; G.add(trunk, crown);
  // Ville d'été : maisons blanches à toits de tuile
  const hn = 150, walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xf1e9da, roughness: 1 }), hn);
  const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(0.75, 0.5, 4), new THREE.MeshStandardMaterial({ color: 0xb5553f, roughness: 1, flatShading: true }), hn);
  const qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4);
  for (let k = 0; k < hn; k++) {
    let x = (rnd() - 0.5) * 420; const z = -92 - rnd() * 150; if (Math.abs(x) < 7) x += 16;
    const w = 7 + rnd() * 7, h = 5 + rnd() * 5;
    walls.setMatrixAt(k, M.compose(p.set(x, -22 + h / 2, z), q, s.set(w, h, w)));
    roofs.setMatrixAt(k, M.compose(p.set(x, -22 + h + 1.2, z), qr, s.set(w, 4.8, w)));
  }
  G.add(walls, roofs);
  return G;
}

// Évocation de la grande salle des bals et concerts (aucun relevé connu : restitution d'après les textes).
export function buildInterior() {
  const G = new THREE.Group(), W = 10.4, D = 26, H = 8.4;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  const wall = (len) => {
    const s = 40, c = cv(len * s, H * s), g = c.getContext('2d'), n = Math.round(len / 3.5), bay = c.width / n;
    g.fillStyle = '#efe2c6'; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < 2.2 * s; y += 10) { g.fillStyle = (y / 10) % 2 ? '#b4513d' : '#d2a63c'; g.fillRect(0, y, c.width, 5); }
    frieze(g, c.width, 2.3 * s, s);
    for (let i = 0; i < n; i++) {
      const cx = (i + 0.5) * bay, b = bay * 0.3, cy = H * s * 0.52;
      g.fillStyle = '#2f7d6d'; g.fillRect(cx - b * 1.5, cy - b * 1.7, b * 3, c.height);
      g.strokeStyle = '#d2a63c'; g.lineWidth = 5; g.strokeRect(cx - b * 1.4, cy - b * 1.6, b * 2.8, c.height);
      horseshoe(g, cx, cy, b, c.height - 0.6 * s); g.fillStyle = i % 2 ? '#7a2f3b' : '#243a52'; g.fill(); g.strokeStyle = '#fbf6ea'; g.lineWidth = 8; g.stroke();
      for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#d2a63c' : '#b4513d'; g.beginPath(); g.arc(cx - b * 1.2 + k * b * 0.3, cy - b * 1.9, 5, 0, 7); g.fill(); }
    }
    g.fillStyle = '#6b4226'; g.fillRect(0, c.height - 0.6 * s, c.width, 0.6 * s);
    return std({ map: tex(c), side: THREE.BackSide });
  };
  const fl = cv(128, 128), fg = fl.getContext('2d');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { fg.fillStyle = (i + j) % 2 ? '#8a5a33' : '#a8713f'; fg.fillRect(i * 32, j * 32, 32, 32); }
  const floor = std({ map: tex(fl, 8, 14), side: THREE.BackSide, roughness: 0.35 });
  const room = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [wall(D), wall(D), new THREE.MeshBasicMaterial({ visible: false }), floor, wall(W), wall(W)]); room.position.y = H / 2; G.add(room);
  const cs = new THREE.Shape(); cs.moveTo(-W / 2, -D / 2); cs.lineTo(W / 2, -D / 2); cs.lineTo(W / 2, D / 2); cs.lineTo(-W / 2, D / 2); cs.closePath();
  [-4, 4].forEach(z => { const h = new THREE.Path(); h.absarc(0, z, 3.3, 0, Math.PI * 2, true); cs.holes.push(h); });
  const ceiling = new THREE.Mesh(new THREE.ShapeGeometry(cs, 32), std({ color: 0xe9d9b6, side: THREE.DoubleSide })); ceiling.rotation.x = Math.PI / 2; ceiling.position.y = H; G.add(ceiling);
  const glass = std({ map: domeGlassTex(), emissiveMap: domeGlassTex(), emissive: 0xffffff, emissiveIntensity: 1.1, side: THREE.BackSide });
  const gold = std({ color: 0xd2a63c, metalness: 0.8, roughness: 0.3 }), flame = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
  [-1, 1].forEach(sz => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(3.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass); d.scale.y = 1.3; d.position.set(0, H - 0.05, sz * 4); G.add(d);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.18, 8, 32), gold); ring.rotation.x = Math.PI / 2; ring.position.set(0, H - 0.1, sz * 4); G.add(ring);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 6, 24), gold); hoop.rotation.x = Math.PI / 2; hoop.position.set(0, 5.4, sz * 4); G.add(hoop);
    for (let k = 0; k < 12; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), flame); f.position.set(Math.cos(k * 0.5236) * 1.6, 5.55, sz * 4 + Math.sin(k * 0.5236) * 1.6); G.add(f); }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.5, 5), gold); rod.position.set(0, 7.6, sz * 4); G.add(rod);
    const l = new THREE.PointLight(0xffd9a0, 120, 40, 1.6); l.position.set(0, 5.2, sz * 4); G.add(l);
  });
  G.add(new THREE.HemisphereLight(0xfff0d8, 0x5a3a20, 0.9));
  return G;
}
