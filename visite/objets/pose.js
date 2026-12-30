// pose.js — objets du lot « objets » posés dans la visite : mobilier du parc (instances à trois niveaux) et objets isolés (charrette, bicyclette). Matières : ../matieres/.
// parc(L, o) remplace bancs, becs de gaz et orangers d'origine ; objet(nom, o) rend un THREE.LOD à placer soi-même ; maj(camera) à chaque image.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { adopter } from '../matieres/matieres.js?v=12302226';
const TEL = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600, G = new GLTFLoader(), faits = {}, semis = [], P = new THREE.Vector3(), V0 = new THREE.Vector3(1e9, 0, 0);
const DIST = { banc: [5, 22], reverbere: [6, 26], oranger: [6, 24], borne_fontaine: [4, 18], tonneau: [4, 16], caisses: [4, 18], etal: [5, 20], panier: [3, 11], manne: [3, 11], lanterne: [2, 8], charrette: [6, 24], stele: [5, 18], charrette_bras: [5, 20], velo_1900: [5, 40] };
const fichier = (n, l) => new URL(`./glb/${n}${['', '_lod1', '_lod2'][l]}.glb`, import.meta.url).href;
/** Niveaux d'un objet : sur téléphone, le niveau complet n'est pas chargé. */
function niveaux(n) { return faits[n] || (faits[n] = Promise.all((n === 'velo_1900' ? [0, 1] : [0, 1, 2]).filter((l) => l || !TEL).map(async (l) => ({ l, o: adopter((await G.loadAsync(fichier(n, l))).scene) })))); }
const seuil = (n, l) => { const d = DIST[n] || [5, 20]; return l === 0 ? 0 : TEL && l === 1 ? 0 : d[l - 1] * (TEL ? 0.7 : 1); };
/** Un exemplaire à poser. cache : noms de nœuds masqués (charges de la charrette). */
export async function objet(n, { cache = [], ombres = true } = {}) {
  const L = await niveaux(n), g = new THREE.LOD(); g.name = 'Objet_' + n;
  for (const { l, o } of L) { const c = o.clone(true); c.traverse((m) => { if (cache.includes(m.name)) m.visible = false; if (m.isMesh) { m.castShadow = ombres && !/^Verre/.test(m.name); m.receiveShadow = true; } }); g.addLevel(c, seuil(n, l), 0.08); }
  return g;
}
// La quantification glTF met l'échelle sur le nœud : une instance l'ignorerait. Positions remises en mètres dans la géométrie.
function metres(m) { const g = m.geometry.clone(), a = g.attributes.position, F = new Float32Array(a.count * 3), v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).toArray(F, i * 3); g.setAttribute('position', new THREE.BufferAttribute(F, 3)); g.boundingBox = g.boundingSphere = null; return g; }
/** Beaucoup d'exemplaires immobiles : places = [[x, y, z, cap], …]. verre : matière des vitres (allumage). */
export async function semer(racine, n, places, { verre = null, fin = 220 } = {}) {
  const L = await niveaux(n), Y = new THREE.Vector3(0, 1, 0), un = new THREE.Vector3(1, 1, 1), M = places.map(([x, y, z, c = 0]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, c), un));
  const S = { n, places, M, fin, jeux: L.map(({ l, o }) => { o.updateMatrixWorld(true); const im = []; o.traverse((m) => { if (!m.isMesh) return; const v = /^Verre/.test(m.name), i = new THREE.InstancedMesh(metres(m), v && verre ? verre : m.material, places.length); i.name = `Objet_${n}_${l}`; i.count = 0; i.frustumCulled = false; i.castShadow = !v && l < 2; i.receiveShadow = !v; if (v) i.renderOrder = 2; racine.add(i); im.push(i); }); return { d: seuil(n, l), im }; }) };
  semis.push(S); V0.set(1e9, 0, 0); return S;
}
export function maj(cam) {
  cam.getWorldPosition(P); if (P.distanceToSquared(V0) < 0.16) return; V0.copy(P);
  for (const S of semis) { const c = S.jeux.map(() => 0); S.places.forEach(([x, y, z], i) => { const d = Math.hypot(x - P.x, y - P.y, z - P.z); if (d > S.fin) return; let k = 0; for (let j = 1; j < S.jeux.length; j++) if (d >= S.jeux[j].d) k = j; for (const im of S.jeux[k].im) im.setMatrixAt(c[k], S.M[i]); c[k]++; });
    S.jeux.forEach((J, k) => J.im.forEach((im) => { im.count = c[k]; im.visible = c[k] > 0; im.instanceMatrix.needsUpdate = true; })); }
}
/** Parc : L = retour de loadLandscape. sauf(x, z) : places à ne pas garnir (rue refaite ailleurs). Les anciens objets ne sont masqués qu'une fois les nouveaux prêts. */
export async function parc(L, { sauf = () => false } = {}) {
  const T = L.placement, de = (nom) => { const k = T.noms.indexOf(nom); return T.instances.filter((i) => i[0] === k).map((i) => [i[1], i[2], i[3], i[4]]); }, bancs = de('Banc_01'), orangers = de('Oranger_caisse_01'), becs = de('Reverbere_01');
  const vus = (x, z, l) => l.some((p) => Math.hypot(p[0] - x, p[2] - z) < 0.8);
  const w = new THREE.Vector3(), r = new THREE.Vector3(); L.root.updateMatrixWorld(true); L.root.traverse((o) => { if (!/^Ancre_banc_\d+$/.test(o.name)) return; o.getWorldPosition(w); o.getWorldDirection(r); if (!vus(w.x, w.z, bancs)) bancs.push([w.x, w.y - 0.45, w.z, Math.atan2(r.x, r.z)]); });
  const U = []; L.root.traverse((o) => { if (o.name === 'Reverberes' || o.name === 'Bancs') U.push(o); });
  // becs fusionnés d'origine : pied lu dans la maille (lanterne à 2,8 m du sol), la lumière indique la place
  for (const [x, y, z] of T.lumieres) if (!vus(x, z, becs) && !(Math.abs(x) < 14 && z < -83) && y > -25) becs.push([x, y - 3.0, z, 0]);
  const ok = (l) => l.filter((p) => !sauf(p[0], p[2])); await Promise.all([semer(L.root, 'banc', ok(bancs)), semer(L.root, 'reverbere', ok(becs), { verre: L.mats.Lanterne }), semer(L.root, 'oranger', ok(orangers))]);
  L.root.traverse((o) => { if (/^(Banc_01|Reverbere_01|Oranger_caisse_01)_[io]/.test(o.name)) U.push(o); }); for (const o of U) { o.visible = false; if (o.isInstancedMesh) o.layers.disableAll(); }
  return { bancs: bancs.length, becs: becs.length, orangers: orangers.length, semis };
}

/** Cheval attelé (lot « animaux »), à la place du cheval provisoire de la rue. */
export const CHEVAL = new URL('./glb/cheval.glb', import.meta.url).href;
/** Robe : null = bai d'origine ; sinon teinte appliquée à la luminance du pelage (le harnais noir reste noir). */
export function robe(m, c) { if (!c || !/^Pelage/.test(m.name)) return m; const k = new THREE.Color(c), t = `vec3( ${k.toArray().map((x) => (x * 6).toFixed(3)).join(', ')} )`; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb = min( vec3( 0.75 ), max( diffuseColor.r, diffuseColor.b ) * ${t} );`); }; m.customProgramCacheKey = () => 'robe' + c; return m; }
/** Charrette de livraison ; charge : 'caisses' | 'sacs' | 'foin'. cocher : le foin est repoussé pour laisser la place du siège. */
export async function charrette(charge, cocher = false) { const g = await objet('charrette', { cache: ['caisses', 'sacs', 'foin'].filter((k) => k !== charge).map((k) => 'Charge_' + k) }); if (cocher) g.traverse((o) => { if (o.name === 'Charge_foin') { o.scale.z = 0.70; o.position.z = -0.36; } }); return g; }
/** Étals, tonneaux, caisses et borne-fontaine de la rue, aux places de portion.py : [objet, côté, s le long de la rue, distance au mur, angle]. À appeler quand la rue ne porte plus ses versions d'origine ; tant que ce n'est pas fait, seule la borne est posée. */
const RUE = [['borne_fontaine', 'E', 9.6, 0.36, 0], ['tonneau', 'O', 18.6, 0.45, 0], ['tonneau', 'O', 17.9, 0.48, 1.9], ['etal', 'O', 27.4, 0.5, 0], ['etal', 'O', -12.4, 0.5, 0], ['caisses', 'O', 43.5, 0.42, 0], ['caisses', 'O', 25.2, 0.42, 0], ['caisses', 'E', 19.4, 0.4, 0], ['caisses', 'O', 34.2, 0.42, 0], ['caisses', 'E', -10.5, 0.42, 0], ['caisses', 'O', -16.0, 0.45, 0], ['caisses', 'E', -21.0, 0.45, 0], ['manne', 'O', -10.6, 0.5, 0], ['panier', 'O', 21.4, 0.9, 0]];
export async function rue(racine, sol, { mur = 4.8, tout = false } = {}) { for (const [n, c, s, d, a] of RUE) { if (!tout && n !== 'borne_fontaine') continue; const o = await objet(n), t = (c === 'E' ? 1 : -1) * (mur - d); o.position.set(t, sol(t, s), -s); o.rotation.y = (c === 'E' ? -Math.PI / 2 : Math.PI / 2) + a; racine.add(o); } }

/** Stèle des remerciements. texte : { titre, lignes: [...], pied } (./stele-texte.json) ; la gravure est dessinée à l'exécution, donc remplaçable : g.userData.graver(nouveauTexte). */
export async function stele(texte) {
  const g = await objet('stele'), T = texte || await fetch(new URL('./stele-texte.json', import.meta.url)).then((r) => r.json()), W = 0.46, H = 0.506, L = TEL ? 1024 : 2048, h = Math.round(L * H / W), c = document.createElement('canvas'), b = document.createElement('canvas'); c.width = b.width = L; c.height = b.height = h;
  const mc = new THREE.CanvasTexture(c), mb = new THREE.CanvasTexture(b); mc.colorSpace = THREE.SRGBColorSpace; mc.anisotropy = mb.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ name: 'plaque_texte', map: mc, bumpMap: mb, bumpScale: 2.5, metalness: 0.75, roughness: 0.5, envMapIntensity: 1.1 }), q = new THREE.Mesh(new THREE.PlaneGeometry(W, H), m); q.name = 'plaque_texte_gravee';
  const graver = (t) => { const X = c.getContext('2d'), B = b.getContext('2d'), F = "'Cormorant Garamond', 'Times New Roman', serif", marge = L * 0.06, larg = L - 2 * marge;
    X.fillStyle = '#6d5b3a'; X.fillRect(0, 0, L, h); let r = 7; const al = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 420; i++) { const x = al() * L, y = al() * h, R = L * (0.01 + 0.07 * al()), d = X.createRadialGradient(x, y, 0, x, y, R); d.addColorStop(0, i % 3 ? 'rgba(48,38,22,.16)' : 'rgba(84,112,88,.14)'); d.addColorStop(1, 'rgba(0,0,0,0)'); X.fillStyle = d; X.fillRect(x - R, y - R, 2 * R, 2 * R); } B.fillStyle = '#fff'; B.fillRect(0, 0, L, h);
    const couper = (s, k, gras) => { X.font = `${gras ? 700 : 600} ${k}px ${F}`; const o = []; let l = ''; for (const w of s.split(' ')) { if (l && X.measureText(l + ' ' + w).width > larg) { o.push(l); l = w; } else l = l ? l + ' ' + w : w; } o.push(l); return o; };
    let k = L * 0.05, P; for (;; k *= 0.95) { P = [...couper(t.titre, k * 1.7, 1).map((s) => [s, k * 1.7, 1]), ['', k * 0.5], ...t.lignes.flatMap((s) => couper(s, k).map((u) => [u, k])), ...(t.pied ? [['', k * 0.5], ...couper(t.pied, k * 0.85).map((s) => [s, k * 0.85])] : [])]; if (P.reduce((a, p_) => a + p_[1] * 1.22, 0) < h - 2 * marge || k < 10) break; }
    let y = (h - P.reduce((a, p_) => a + p_[1] * 1.22, 0)) / 2; for (const [s, z, gras] of P) { y += z * 1.22; for (const Q of [X, B]) { Q.font = `${gras ? 700 : 600} ${z}px ${F}`; Q.textAlign = 'center'; Q.textBaseline = 'alphabetic'; } X.fillStyle = 'rgba(226,196,130,.55)'; X.fillText(s, L / 2 + L * 0.0011, y - z * 0.24 + L * 0.0014); X.fillStyle = '#1c150b'; X.fillText(s, L / 2, y - z * 0.24); B.fillStyle = '#000'; B.fillText(s, L / 2, y - z * 0.24); }
    for (const [Q, s] of [[X, '#2a2113'], [B, '#333']]) { Q.strokeStyle = s; Q.lineWidth = L * 0.003; Q.strokeRect(marge * 0.45, marge * 0.45, L - marge * 0.9, h - marge * 0.9); } mc.needsUpdate = mb.needsUpdate = true; };
  graver(T); g.traverse((o) => { if (/^plaque_texte/.test(o.name) && o.isMesh) { o.visible = false; } }); q.position.set(...PLAQUE); q.receiveShadow = true; g.add(q); g.userData.graver = graver; return g;
}
const PLAQUE = [0, 0.79, 0.1697];
