// Objets des scènes de vie, modélisés ici (aucun fichier, aucune marque) : petit vélo, verre à absinthe, cuillère percée, sucre, plateau, bouteille, verres.
// Guéridon, chaise, carafe et soucoupe : objets/glb/table_cafe_lod1.glb (lot « objets »), non copiés.
// Repère : mètres, origine au sol ou sous l'objet, avant = +Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, borne } from './acteurs.js?v=12301602';

const Y = V(0, 1, 0), M = (c, r = 0.6, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
const verreMat = () => new THREE.MeshPhysicalMaterial({ color: 0xf2fbf6, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.2, envMapIntensity: 1.0, side: THREE.DoubleSide, depthWrite: false });
const tube = (a, b, r, n = 8) => { const p = V(...a), q = V(...b), g = new THREE.CylinderGeometry(r, r, p.distanceTo(q), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, q.clone().sub(p).normalize())); return g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); };
const fondre = (L) => mergeGeometries(L.map((g) => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); return h; }));
const maille = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = !m.transparent; o.receiveShadow = true; return o; };

// Un objet manipulable. P : position ; incl : inclinaison dans le monde ; yaw : cap. prises : { nom: { p, type } } en repère de l'objet.
export class Objet {
  constructor(type, groupe, prises = {}, o = {}) { Object.assign(this, { type, groupe, prises, P: V(), incl: new THREE.Quaternion(), yaw: 0, porteur: null, solide: 0 }, o); groupe.name = 'Objet_' + type; }
  q() { return this.incl.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y, this.yaw)); }
  versMonde(p) { return V(...(Array.isArray(p) ? p : [p.x, p.y, p.z])).applyQuaternion(this.q()).add(this.P); }
  placer() { this.groupe.position.copy(this.P); this.groupe.quaternion.copy(this.q()); if (this.maj) this.maj(); }
}

// Petite bicyclette d'enfant (roues de 38 cm, pignon fixe, sans frein) : type attesté en 1904 par la Peugeot « Enfant » ; dessin et cotes : évocation, réglés sur le garçon de 1,26 m.
export const VELO = { rayon: 0.19, avant: 0.35, arriere: -0.27, selle: [0, 0.515, -0.17], pedalier: [0, 0.195, -0.02], manivelle: 0.085, ecart: 0.075, poignee: [0.155, 0.70, 0.10], pivot: [0, 0.50, 0.235] };
export function petitVelo() {
  const g = new THREE.Group(), noir = M(0x9c1f17, 0.34, 0.1), nickel = M(0xc9cccd, 0.3, 0.75), gomme = M(0x2e2b28, 0.9), cuir = M(0x5a3015, 0.55), bois = M(0x6b4425, 0.6);
  const roue = () => { const w = new THREE.Group(), pneu = new THREE.TorusGeometry(VELO.rayon - 0.0155, 0.0155, 8, 36), jante = new THREE.TorusGeometry(VELO.rayon - 0.032, 0.0075, 6, 36), R = []; pneu.rotateY(Math.PI / 2); jante.rotateY(Math.PI / 2); w.add(maille(pneu, gomme));
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, b = a + (i % 2 ? 0.5 : -0.5), s = i % 4 < 2 ? 0.018 : -0.018; R.push(tube([s, 0.012 * Math.cos(b), 0.012 * Math.sin(b)], [0, (VELO.rayon - 0.026) * Math.cos(a), (VELO.rayon - 0.026) * Math.sin(a)], 0.0017, 4)); } R.push(tube([-0.03, 0, 0], [0.03, 0, 0], 0.009)); w.add(maille(fondre([jante, ...R]), nickel)); return w; };
  const B = VELO.pedalier, S = [0, 0.455, -0.145], H = VELO.pivot, h2 = [0, 0.415, 0.264], A = [0, VELO.rayon, VELO.arriere];
  g.add(maille(fondre([tube(B, S, 0.0135), tube(S, H, 0.0135), tube(B, h2, 0.0145), tube([0, 0.52, 0.228], [0, 0.395, 0.271], 0.018), ...[-1, 1].flatMap((s) => [tube([s * 0.012, B[1], B[2] - 0.02], [s * 0.032, A[1], A[2]], 0.008), tube([s * 0.008, S[1] - 0.01, S[2]], [s * 0.032, A[1], A[2]], 0.007)])]), noir));
  g.add(maille(fondre([tube(S, [0, 0.50, -0.162], 0.008), tube([-0.035, B[1], B[2]], [0.035, B[1], B[2]], 0.015), tube([-0.035, A[1], A[2]], [0.035, A[1], A[2]], 0.006)]), nickel));
  { const s = new THREE.Shape(); s.moveTo(0, 0.10); s.bezierCurveTo(0.022, 0.10, 0.02, 0.03, 0.05, -0.02); s.bezierCurveTo(0.085, -0.07, 0.05, -0.10, 0, -0.095); s.bezierCurveTo(-0.05, -0.10, -0.085, -0.07, -0.05, -0.02); s.bezierCurveTo(-0.02, 0.03, -0.022, 0.10, 0, 0.10); const e = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 10 }); e.rotateX(Math.PI / 2); e.translate(0, VELO.selle[1] - 0.002, VELO.selle[2] - 0.0); g.add(maille(e, cuir)); }
  const ar = roue(); ar.position.set(...A); g.add(ar);
  // direction : tourne autour de la douille inclinée
  const incl = new THREE.Group(), dir = new THREE.Group(), rep = new THREE.Group(); incl.position.set(...H); incl.rotation.x = -0.33; incl.add(dir); dir.add(rep); rep.rotation.x = 0.33; rep.position.set(0, 0, 0); g.add(incl);
  const d = (p) => [p[0], p[1] - H[1], p[2] - H[2]], av = roue(); av.position.set(...d([0, VELO.rayon, VELO.avant])); rep.add(av);
  rep.add(maille(fondre([tube(d([0, 0.40, 0.27]), d([0, 0.385, 0.275]), 0.024), ...[-1, 1].map((s) => tube(d([s * 0.024, 0.395, 0.272]), d([s * 0.028, VELO.rayon, VELO.avant]), 0.009)), ...[-1, 1].map((s) => tube(d([s * 0.028, VELO.rayon, VELO.avant]), d([s * 0.036, VELO.rayon, VELO.avant]), 0.009))]), noir));
  const G = VELO.poignee, gd = new THREE.CatmullRomCurve3([[-G[0] - 0.035, G[1] - 0.01, G[2] - 0.045], [-G[0], G[1], G[2]], [-0.10, G[1] + 0.012, 0.175], [0, 0.655, 0.20], [0.10, G[1] + 0.012, 0.175], [G[0], G[1], G[2]], [G[0] + 0.035, G[1] - 0.01, G[2] - 0.045]].map((p) => V(...d(p))));
  rep.add(maille(fondre([new THREE.TubeGeometry(gd, 40, 0.0105, 8), tube(d([0, 0.52, 0.228]), d([0, 0.655, 0.20]), 0.009)]), nickel)); for (const s of [-1, 1]) rep.add(maille(tube(d([s * (G[0] - 0.012), G[1] + 0.002, G[2] + 0.022]), d([s * (G[0] + 0.035), G[1] - 0.01, G[2] - 0.045]), 0.0135, 10), bois));
  // pédalier fixe
  const pd = new THREE.Group(); pd.position.set(...B); g.add(pd); const pl = new THREE.TorusGeometry(0.042, 0.004, 6, 28); pl.rotateY(Math.PI / 2); pl.translate(-0.028, 0, 0); const m = VELO.manivelle, e = VELO.ecart;
  pd.add(maille(fondre([pl, tube([-0.028, -0.04, 0], [-0.028, 0.04, 0], 0.004), tube([-0.028, 0, -0.04], [-0.028, 0, 0.04], 0.004), tube([0.036, 0, 0], [0.044, m, 0], 0.006), tube([-0.036, 0, 0], [-0.044, -m, 0], 0.006)]), nickel)); const ped = [1, -1].map((s) => { const p = maille(new THREE.BoxGeometry(0.052, 0.014, 0.046), gomme); p.position.set(s * e, s * m, 0); pd.add(p); return p; });
  g.add(maille(fondre([tube([-0.028, B[1] + 0.042, B[2]], [-0.03, A[1] + 0.018, A[2]], 0.0025, 4), tube([-0.028, B[1] - 0.042, B[2]], [-0.03, A[1] - 0.018, A[2]], 0.0025, 4)]), noir));
  const o = new Objet('petit_velo', g, { poignee_l: { p: G, type: 'barre' }, poignee_r: { p: [-G[0], G[1], G[2]], type: 'barre' }, potence: { p: [0, 0.655, 0.20], type: 'barre', fixe: true }, selle: { p: [0, VELO.selle[1] - 0.01, VELO.selle[2] - 0.06], type: 'barre', fixe: true } }, { distance: 0, braquage: 0, tour: 0, solide: 0.45 });
  const pivote = (p) => { const q = V(p[0], p[1] - H[1], p[2] - H[2]), ax = V(0, Math.cos(0.33), -Math.sin(0.33)); return q.applyAxisAngle(ax, o.braquage).add(V(...H)); };
  Object.assign(o.prises.poignee_l, { get p() { return pivote(G).toArray(); } }); Object.defineProperty(o.prises.poignee_l, 'p', { get: () => pivote(G).toArray() }); Object.defineProperty(o.prises.poignee_r, 'p', { get: () => pivote([-G[0], G[1], G[2]]).toArray() });
  o.pedale = (s) => { const c = s === 'l' ? 1 : -1; return V(c * e, B[1] + c * m * Math.cos(o.tour), B[2] + c * m * Math.sin(o.tour)); };
  o.maj = () => { const a = o.distance / VELO.rayon; av.rotation.x = ar.rotation.x = a; pd.rotation.x = o.tour; ped.forEach((p) => { p.rotation.x = -o.tour; }); dir.rotation.y = o.braquage; }; o.avancer = (d) => { o.distance += d; o.tour += d / VELO.rayon / 1.9; }; return o;
}

// Verre à absinthe à réservoir : pied, renflement qui mesure la dose, calice évasé. niveau 0 à 1 ; trouble 0 (absinthe pure) à 1 (louche).
const PROFIL = [[0.0001, 0.044], [0.011, 0.045], [0.0205, 0.052], [0.022, 0.060], [0.0165, 0.070], [0.0175, 0.074], [0.026, 0.092], [0.033, 0.120], [0.0385, 0.152]];
const rayonA = (y) => { for (let i = 1; i < PROFIL.length; i++) if (y <= PROFIL[i][1]) { const a = PROFIL[i - 1], b = PROFIL[i]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return PROFIL[PROFIL.length - 1][0]; };
function liquide(profilR, y0, y1, r = 0.0012) { // colonne de liquide dont la surface monte ; refaite seulement si le niveau change
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x9fc04a, roughness: 0.12, transparent: true, opacity: 0.6, envMapIntensity: 0.8 }), m = new THREE.Mesh(new THREE.BufferGeometry(), mat); let fait = -1; m.renderOrder = 1;
  return { m, get mat() { return m.material; }, regler(n) { n = borne(n, 0, 1); if (Math.abs(n - fait) < 0.004) return; fait = n; m.visible = n > 0.01; if (!m.visible) return; const h = y0 + (y1 - y0) * n, P = []; for (let i = 0; i <= 10; i++) { const y = y0 + (h - y0) * i / 10; P.push(new THREE.Vector2(Math.max(profilR(y) - r, 0.0002), y)); } P.unshift(new THREE.Vector2(0.0001, y0)); P.push(new THREE.Vector2(0.0001, h)); m.geometry.dispose(); m.geometry = new THREE.LatheGeometry(P, 24); } };
}
export function verreAbsinthe() {
  const g = new THREE.Group(), ext = [[0.0001, 0], [0.034, 0], [0.035, 0.003], [0.02, 0.007], [0.007, 0.014], [0.0055, 0.024], [0.008, 0.036], [0.018, 0.044], [0.0235, 0.052], [0.025, 0.060], [0.019, 0.070], [0.0195, 0.074], [0.028, 0.092], [0.035, 0.120], [0.040, 0.153], [0.0385, 0.154]].concat(PROFIL.slice().reverse());
  g.add(maille(new THREE.LatheGeometry(ext.map(([r, y]) => new THREE.Vector2(r, y)), 32), verreMat())); g.children[0].renderOrder = 2;
  const L = liquide(rayonA, 0.045, 0.145), pur = new THREE.Color(0x8db32e), louche = new THREE.Color(0xdde5b4); g.add(L.m);
  const o = new Objet('verre_absinthe', g, { corps: { p: [0, 0.095, 0], type: 'cote' } }, { niveau: 0, trouble: 0 }); o.maj = () => { L.regler(o.niveau); L.mat.color.copy(pur).lerp(louche, o.trouble); L.mat.opacity = 0.62 + 0.33 * o.trouble; L.mat.roughness = 0.1 + 0.3 * o.trouble; }; o.bord = 0.154; return o;
}
// Petit verre droit à fond épais (vin, amer, bière) ; couleur du contenu réglable.
export function verreSimple(couleur = 0x6d1220, r = 0.03, h = 0.10) {
  const g = new THREE.Group(), P = [[0.0001, 0], [r * 0.82, 0], [r, h], [r - 0.002, h], [r * 0.82 - 0.002, 0.012], [0.0001, 0.012]]; g.add(maille(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), 28), verreMat())); g.children[0].renderOrder = 2;
  const L = liquide((y) => r * (0.82 + 0.18 * y / h) - 0.002, 0.012, h * 0.9); L.mat.color.set(couleur); L.mat.opacity = 0.9; g.add(L.m); const o = new Objet('verre', g, { corps: { p: [0, h * 0.55, 0], type: 'cote' } }, { niveau: 0, bord: h }); o.maj = () => L.regler(o.niveau); return o;
}
// Cuillère plate percée, posée en travers du verre : longueur 16,5 cm, pelle ajourée. Origine au centre de la pelle ; manche vers +Z.
export function cuillere() {
  const s = new THREE.Shape(); s.moveTo(-0.004, 0.115); s.lineTo(-0.0055, 0.108); s.lineTo(-0.0028, 0.05); s.bezierCurveTo(-0.004, 0.036, -0.017, 0.034, -0.018, 0.012); s.bezierCurveTo(-0.019, -0.02, -0.010, -0.040, 0, -0.050); s.bezierCurveTo(0.010, -0.040, 0.019, -0.02, 0.018, 0.012); s.bezierCurveTo(0.017, 0.034, 0.004, 0.036, 0.0028, 0.05); s.lineTo(0.0055, 0.108); s.lineTo(0.004, 0.115); s.closePath();
  for (let j = -2; j <= 2; j++) for (let i = -1; i <= 1; i++) { if (Math.abs(j) === 2 && i) continue; const h = new THREE.Path(), x = i * 0.0095, y = -0.006 + j * 0.0125; h.moveTo(x - 0.0022, y - 0.0042); h.lineTo(x + 0.0022, y - 0.0042); h.lineTo(x + 0.0022, y + 0.0042); h.lineTo(x - 0.0022, y + 0.0042); h.closePath(); s.holes.push(h); }
  const e = new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: false, curveSegments: 10 }); e.rotateX(Math.PI / 2); const g = new THREE.Group(); g.add(maille(e, M(0xc9cacb, 0.25, 0.95))); return new Objet('cuillere', g, { manche: { p: [0, 0, 0.10], type: 'pince' } });
}
export function sucre() { const g = new THREE.Group(), m = maille(new THREE.BoxGeometry(0.019, 0.012, 0.026), M(0xf7f3ea, 0.9)); m.position.y = 0.006; g.add(m); const o = new Objet('sucre', g, { dessus: { p: [0, 0.012, 0], type: 'pince' } }, { reste: 1 }); o.maj = () => { m.visible = o.reste > 0.03; m.scale.set(0.6 + 0.4 * o.reste, Math.max(o.reste, 0.02), 0.6 + 0.4 * o.reste); m.position.y = 0.006 * Math.max(o.reste, 0.02); }; return o; }
export function plateau() { const P = [[0.0001, 0], [0.155, 0], [0.168, 0.004], [0.172, 0.014], [0.174, 0.014], [0.171, 0.002], [0.158, -0.003], [0.0001, -0.003]], g = new THREE.Group(); g.add(maille(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), 48), M(0xc4bfb2, 0.3, 0.92, { side: THREE.DoubleSide }))); return new Objet('plateau', g, { dessous: { p: [0, -0.003, 0], type: 'dessous' }, bord_l: { p: [0.15, 0.002, 0], type: 'barre' } }); }
function etiquette(l1, l2) { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const k = c.getContext('2d'); k.fillStyle = '#e9dfc2'; k.fillRect(0, 0, 512, 256); k.strokeStyle = '#4c5a22'; k.lineWidth = 6; k.strokeRect(14, 14, 484, 228); k.fillStyle = '#3c4a1c'; k.textAlign = 'center'; k.font = 'bold 74px Georgia, serif'; k.fillText(l1, 256, 128); k.font = 'italic 34px Georgia, serif'; k.fillText(l2, 256, 190); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
export function bouteille(l1 = 'ABSINTHE', l2 = 'supérieure', verre = 0x24401c) { // étiquette sans marque
  const P = [[0.0001, 0], [0.036, 0], [0.038, 0.004], [0.038, 0.165], [0.034, 0.19], [0.017, 0.215], [0.0145, 0.225], [0.0145, 0.275], [0.017, 0.277], [0.017, 0.29], [0.011, 0.29], [0.011, 0.22]], g = new THREE.Group(); g.add(maille(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), 32), new THREE.MeshPhysicalMaterial({ color: verre, roughness: 0.08, transparent: true, opacity: 0.88, envMapIntensity: 1.3 }))); g.children[0].castShadow = true;
  const e = new THREE.CylinderGeometry(0.0385, 0.0385, 0.085, 32, 1, true, -1.15, 2.3); e.translate(0, 0.085, 0); g.add(maille(e, new THREE.MeshStandardMaterial({ map: etiquette(l1, l2), roughness: 0.8 }))); return new Objet('bouteille', g, { corps: { p: [0, 0.13, 0], type: 'cote' }, col: { p: [0, 0.215, 0], type: 'cote' } }, { goulot: [0, 0.29, 0] });
}
export function torchon() { const g = new THREE.Group(), e = new THREE.PlaneGeometry(0.17, 0.13, 10, 8), p = e.attributes.position; e.rotateX(-Math.PI / 2); for (let i = 0; i < p.count; i++) p.setY(i, 0.006 + 0.006 * Math.sin(p.getX(i) * 60) * Math.cos(p.getZ(i) * 45)); e.computeVertexNormals(); g.add(maille(e, M(0xe8e2d2, 0.95, 0, { side: THREE.DoubleSide }))); return new Objet('torchon', g, { dessus: { p: [0, 0.012, 0], type: 'plat' } }); }
export function piece() { const g = new THREE.Group(), c = new THREE.CylinderGeometry(0.0135, 0.0135, 0.002, 24); c.translate(0, 0.001, 0); g.add(maille(c, M(0xc8c4b8, 0.35, 0.95))); return new Objet('piece', g, { dessus: { p: [0, 0.002, 0], type: 'pince' } }); }
// Pièces du lot « objets » (table_cafe_lod1.glb).
export function duLot(gltf, noeud) { const n = gltf.scene.getObjectByName(noeud); if (!n) return null; const c = n.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.quaternion.identity(); c.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } }); const g = new THREE.Group(); g.add(c); const P = { Carafe: { corps: { p: [0, 0.125, 0], type: 'cote' } }, Soucoupe_1: { bord: { p: [0.055, 0.012, 0], type: 'pince' } } }[noeud] || {}; return new Objet(noeud.toLowerCase(), g, P, noeud === 'Carafe' ? { goulot: [0.02, 0.228, 0] } : {}); }
// Filet de liquide entre un goulot et un point, avec une légère cambrure.
export class Filet {
  constructor(couleur = 0xdfeef0, r = 0.0016) { this.r = r; this.m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({ color: couleur, roughness: 0.05, transparent: true, opacity: 0.7, envMapIntensity: 1.6 })); this.m.visible = false; this.m.frustumCulled = false; this.m.name = 'Filet'; }
  tracer(a, b, debit = 1) { this.m.visible = debit > 0.02; if (!this.m.visible) return; const m = a.clone().lerp(b, 0.35); m.x = a.x + (b.x - a.x) * 0.75; m.z = a.z + (b.z - a.z) * 0.75; this.m.geometry.dispose(); this.m.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 10, this.r * (0.5 + 0.5 * debit), 6); }
  cacher() { this.m.visible = false; }
}
// Cerceau de bois cintré (diamètre 62 cm), assemblé par une agrafe de fer ; baguette tournée de 40 cm. Le centre du cerceau est à son rayon au-dessus du point de contact.
export const CERCEAU = { rayon: 0.31, tube: 0.011 };
export function cerceau() { const g = new THREE.Group(), axe = new THREE.Group(), t = new THREE.TorusGeometry(CERCEAU.rayon - CERCEAU.tube, CERCEAU.tube, 8, 48); t.scale(1, 1, 1.35); t.rotateY(Math.PI / 2); const bois = M(0x9a6b3a, 0.5), fer = M(0x4a4c50, 0.45, 0.8); bois.userData.matiere = 'bois_cire'; axe.add(maille(t, bois)); const a = new THREE.TorusGeometry(CERCEAU.rayon - CERCEAU.tube, CERCEAU.tube * 1.18, 8, 6, 0.24); a.scale(1, 1, 1.35); a.rotateY(Math.PI / 2); axe.add(maille(a, fer)); axe.position.y = CERCEAU.rayon; g.add(axe); const o = new Objet('cerceau', g, { haut: { p: [0, CERCEAU.rayon * 2 - 0.012, 0], type: 'barre' } }, { tour: 0, solide: 0.3 }); o.maj = () => { axe.rotation.x = o.tour; }; return o; }
export function baguette() { const g = new THREE.Group(), t = new THREE.CylinderGeometry(0.0055, 0.0075, 0.42, 8); t.translate(0, 0.15, 0); g.add(maille(t, M(0xb58a52, 0.55))); return new Objet('baguette', g, { manche: { p: [0, 0, 0], type: 'cote' } }); }
export const FABRIQUES = { cerceau, baguette, petit_velo: petitVelo, verre_absinthe: verreAbsinthe, verre: verreSimple, cuillere, sucre, plateau, bouteille, torchon, piece };
// Chapeaux posés sur les personnages « loin » qui n'en ont pas (les dames et messieurs de la carte Guignol en portent tous). Origine : haut du front.
export const CHAPEAUX = {
  capeline: (paille = 0xd8c08a, garniture = 0x4a5a7a) => { const g = new THREE.Group(), P = [[0.0001, 0.075], [0.07, 0.072], [0.088, 0.045], [0.092, 0.005], [0.15, -0.004], [0.215, -0.022], [0.222, -0.026], [0.15, -0.012], [0.09, -0.006]]; const c = maille(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), 28), M(paille, 0.85, 0, { side: THREE.DoubleSide })); g.add(c, maille(new THREE.CylinderGeometry(0.0915, 0.094, 0.026, 24, 1, true).translate(0, 0.018, 0), M(garniture, 0.7, 0, { side: THREE.DoubleSide }))); const F = []; [[0.07, 0.03, 0.06, 0.032], [0.095, 0.035, 0.02, 0.028], [0.085, 0.05, -0.02, 0.03], [0.06, 0.062, 0.03, 0.026]].forEach(([x, y, z, r]) => F.push(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z))); g.add(maille(fondre(F), M(garniture, 0.9))); g.rotation.x = -0.1; return g; },
  melon: (c = 0x1c1a18) => { const g = new THREE.Group(), P = [[0.0001, 0.105], [0.045, 0.101], [0.078, 0.078], [0.092, 0.04], [0.094, 0.004], [0.118, 0.002], [0.13, 0.012], [0.131, 0.008], [0.115, -0.004], [0.09, -0.004]]; g.add(maille(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), 28), M(c, 0.75, 0, { side: THREE.DoubleSide }))); return g; },
};
