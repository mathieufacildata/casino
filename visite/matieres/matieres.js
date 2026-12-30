// matieres.js — 20 matières physiques communes à la visite (three r160, WebGL 2). Provenance et licences : MATIERES.md.
// Principe : couleur, relief, brillance et masque de peinture de toutes les matières sont empilés dans deux tableaux de textures, projetés sur l'objet EN MÈTRES
// d'après sa forme. Aucun UV n'est nécessaire, les textures sont partagées, et une maille à plusieurs matières (attribut aMat) reste UN SEUL appel de rendu.
// Coût par pixel : deux lectures de texture, comme une matière three.js avec couleur et relief. Téléphone : mêmes matières en 256 px (13 Mo de mémoire graphique, 0,6 Mo à charger).
import * as THREE from 'three';

const BASE = new URL('./atlas/', import.meta.url).href;
export const TEL = matchMedia('(pointer:coarse)').matches || /[?&]qualite=(bas|moyen)/.test(location.search);
// nom : [taille d'une répétition (m), métal, relief, teinte, velouté, gain, brillance moyenne] ; valeurs issues de atlas/matieres.json (outils/tuiles.py)
const T = {
  bois_peint: [0.5, 0, 1.0, '#2f4a3c', 1, 2.814, 0.461],
  bois_sculpte: [0.24, 0, 1.0, '#d9a07c', 1, 2.216, 0.455],
  bois_cire: [0.6, 0, 0.7, '#6b3a20', 1, 3.678, 0.283],
  bois_brut: [0.42, 0, 1.0, '#8a7355', 1, 3.077, 0.847],
  toile_rayee: [0.264, 0, 0.9, '#8f2b26', 1, 3.181, 0.892],
  toile: [0.13, 0, 0.9, '#cfc3a6', 1, 2.821, 0.88],
  velours: [0.42, 0, 0.8, '#7c1a1f', 0.4, 3.679, 0.89],
  drap: [0.17, 0, 1.0, '#5b3a22', 0.6, 3.358, 0.94],
  soie: [0.2, 0, 0.6, '#b3202a', 1, 2.537, 0.474],
  cuir: [0.16, 0, 1.0, '#5a3015', 1, 3.605, 0.495],
  laiton: [0.17, 1, 0.6, '#c79a4a', 1, 2.209, 0.17],
  nickel: [0.15, 1, 0.5, '#cfccc4', 1, 1.763, 0.188],
  zinc: [0.52, 0.92, 0.6, '#a3a7a6', 1, 2.534, 0.344],
  dorure: [0.34, 0.85, 0.8, '#c69a45', 1, 2.506, 0.335],
  fonte: [0.36, 0, 0.9, '#1d2620', 1, 2.933, 0.407],
  marbre: [0.62, 0, 0.15, '#e6e1d6', 1, 3.1, 0.181],
  pierre: [0.8, 0, 1.0, '#c2b394', 1, 3.02, 0.86],
  enduit: [1.2, 0, 0.8, '#e2d5b8', 1, 2.279, 0.88],
  email: [0.2, 0, 0.35, '#f0ebdd', 1, 1.656, 0.127],
  osier: [0.14, 0, 1.0, '#a67c46', 1, 4.075, 0.675],
};
export const MATIERES = Object.keys(T), ENV = {"exterieur": 37.247, "cafe": 40.0, "salle": 40.0};
const NB = MATIERES.length, idx = (n) => { const i = MATIERES.indexOf(n); if (i < 0) throw new Error('matière inconnue : ' + n); return i; }, AXE = { x: 0, y: 1, z: 2 };
export const teinte = (n) => T[n][3];

// ---- tableaux de textures : d'abord une teinte moyenne par matière (jamais de noir), puis les vraies images
const U = { mCol: { value: null }, mRel: { value: null } };
function tableau(d, n, srgb) { const t = new THREE.DataArrayTexture(d, n, n, NB); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = TEL ? 2 : 6; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
{ const a = new Uint8Array(NB * 4), b = new Uint8Array(NB * 4); MATIERES.forEach((n, i) => { const g = Math.round(255 * Math.pow(1 / T[n][5], 1 / 2.2)); a.set([g, g, g, 255], i * 4); b.set([128, 128, Math.round(T[n][6] * 255), 255], i * 4); }); U.mCol.value = tableau(a, 1, true); U.mRel.value = tableau(b, 1); }
async function pixels(f) { const b = await (await fetch(BASE + f)).blob(), i = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const k = c.getContext('2d', { willReadFrequently: true }); k.drawImage(i, 0, 0); i.close(); return k.getImageData(0, 0, c.width, c.height).data; }
let promesse = null;
/** Charge les textures (une seule fois). Les matières s'affichent avant, en teinte moyenne. */
export function charger() {
  return promesse || (promesse = (async () => {
    const n = TEL ? 256 : 512, D = TEL ? 'tel/' : '', A = new Uint8Array(n * n * 4 * NB), B = new Uint8Array(n * n * 4 * NB), pc = TEL ? 16 : 4, cc = TEL ? 4 : 2, pr = TEL ? 4 : 1, L = [];
    const copie = (src, x0, y0, i, f) => { const o = i * n * n * 4; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) f(src, ((y0 + y) * 1024 + x0 + x) * 4, o + (y * n + x) * 4); };
    for (let q = 0; q * pc < NB; q++) L.push(pixels(`${D}couleur_${q}.webp`).then((s) => { for (let k = 0; k < pc && q * pc + k < NB; k++) copie(s, k % cc * n, Math.floor(k / cc) * n, q * pc + k, (s, a, b) => { A[b] = s[a]; A[b + 1] = s[a + 1]; A[b + 2] = s[a + 2]; }); }));
    for (let q = 0; q * pr < NB; q++) L.push(pixels(`${D}relief_${TEL ? q : String(q).padStart(2, '0')}.webp`).then((s) => { for (let k = 0; k < pr && q * pr + k < NB; k++) for (let p = 0; p < 4; p++) { const i = q * pr + k, x = TEL ? p * n : p % 2 * n, y = TEL ? k * n : (p >> 1) * n; copie(s, x, y, i, p < 3 ? (s, a, b) => { B[b + p] = s[a]; } : (s, a, b) => { A[b + 3] = s[a]; B[b + 3] = 255; }); } }));
    await Promise.all(L); const v = [U.mCol.value, U.mRel.value]; U.mCol.value = tableau(A, n, true); U.mRel.value = tableau(B, n); v.forEach((t) => t.dispose());
  })().catch((e) => { console.warn('matières : teintes moyennes seulement', e.message); }));
}

// ---- greffe dans une matière three.js existante (MeshStandard ou MeshPhysical)
const f4 = (x) => (+x).toFixed(4), TAB = `const vec4 M1[ ${NB} ] = vec4[ ${NB} ]( ${MATIERES.map((n) => `vec4( ${f4(1 / T[n][0])}, ${f4(T[n][1])}, ${f4(T[n][2])}, ${f4(T[n][5])} )`).join(', ')} );\nconst float M2[ ${NB} ] = float[ ${NB} ]( ${MATIERES.map((n) => f4(1 - T[n][4])).join(', ')} );`;
const VERTEX = `{ mat4 mM = modelMatrix;
#ifdef USE_INSTANCING
 mM = mM * instanceMatrix;
#endif
 vec3 mS = max( vec3( length( mM[ 0 ].xyz ), length( mM[ 1 ].xyz ), length( mM[ 2 ].xyz ) ), vec3( 1e-6 ) ); vMP = position * mS; vMN = normal; mat3 mV = mat3( viewMatrix ); vMX = mV * ( mM[ 0 ].xyz / mS.x ); vMY = mV * ( mM[ 1 ].xyz / mS.y ); vMZ = mV * ( mM[ 2 ].xyz / mS.z );
#ifdef M_MULTI
 vMat = int( aMat + 0.5 );
#endif
}`;
const LECTURE = `
 vec3 mA = abs( vMN ); { vec3 mH = floor( vMP * 900.0 ); float mB = fract( sin( dot( mH, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ) - 0.5; mA += vec3( mB, -mB, mB * 0.5 ) * 0.12 * step( 0.02, 1.0 - max( mA.x, max( mA.y, mA.z ) ) ); } // passage fondu d'une face à l'autre sur les formes rondes
 int mX = mA.x > mA.y ? ( mA.x > mA.z ? 0 : 2 ) : ( mA.y > mA.z ? 1 : 2 );
#ifdef M_MULTI
 int mK = vMat;
#else
 int mK = uMat;
#endif
 int mF = mK / 32, mL = mK - mF * 32; vec4 m1 = M1[ mL ]; int mI = mF == mX ? ( mF + 1 ) % 3 : mF, mJ = 3 - mX - mI; float mT = m1.x * uReg.w; vec3 mDx = dFdx( vMP ) * mT, mDy = dFdy( vMP ) * mT;
 vec3 mUV = vec3( vec2( vMP[ mI ], vMP[ mJ ] ) * mT + float( mX ) * 0.37 + ( vMN[ mX ] > 0.0 ? 0.13 : 0.0 ), float( mL ) );
 vec2 mGx = vec2( mDx[ mI ], mDx[ mJ ] ), mGy = vec2( mDy[ mI ], mDy[ mJ ] ); vec4 mC = textureGrad( mCol, mUV, mGx, mGy ), mR = textureGrad( mRel, mUV, mGx, mGy );
#ifdef M_GARDE
 diffuseColor.rgb = mix( mC.rgb, diffuseColor.rgb * mix( 1.0, min( dot( mC.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * m1.w, 1.6 ), 0.85 ), mC.a );
#else
 diffuseColor.rgb = mC.rgb * mix( vec3( 1.0 ), diffuseColor.rgb * m1.w, mC.a );
#endif`;
const NORMALE = `
 { vec2 mP = ( mR.xy * 2.0 - 1.0 ) * m1.z * uReg.x; vec3 mE[ 3 ]; mE[ 0 ] = vMX; mE[ 1 ] = vMY; mE[ 2 ] = vMZ; normal = normalize( normal + mE[ mI ] * mP.x - mE[ mJ ] * mP.y );
 float mV2 = M2[ mL ]; if ( mV2 > 0.0 ) { float mQ = 1.0 - max( dot( normal, normalize( vViewPosition ) ), 0.0 ); diffuseColor.rgb *= mix( 1.0, 0.62 + 2.3 * mQ * mQ, mV2 ); } }`;
/** Donne à `m` la matière `nom`. o : { fil: 'x'|'y'|'z' (sens du bois, des raies, du brossage), relief, brillance (>1 = plus mat), mat (ajout de rugosité), echelle, garde: true (garde l'image et la couleur de la matière d'origine), teinte } */
export function greffer(m, nom, o = {}) {
  if (m.userData.matiere) return m; const multi = nom == null, garde = !multi && (o.garde ?? !!m.map), R = { value: new THREE.Vector4(o.relief ?? 1, o.brillance ?? 1, o.mat ?? 0, 1 / (o.echelle ?? 1)) }, K = { value: multi ? 0 : idx(nom) + 32 * AXE[o.fil || 'y'] };
  m.userData.matiere = nom || 'multi'; if (o.teinte) m.color.set(o.teinte); m.metalness = 0; const avant = m.onBeforeCompile, cle = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { if (avant) avant.call(m, s, r); s.uniforms.mCol = U.mCol; s.uniforms.mRel = U.mRel; s.uniforms.uReg = R; s.uniforms.uMat = K; const D = (multi ? '#define M_MULTI\n' : '') + (garde ? '#define M_GARDE\n' : '');
    s.vertexShader = D + s.vertexShader.replace('#include <common>', `#include <common>\nvarying highp vec3 vMP; varying vec3 vMN; varying vec3 vMX; varying vec3 vMY; varying vec3 vMZ;\n#ifdef M_MULTI\nattribute float aMat; flat varying int vMat;\n#endif`).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERTEX);
    s.fragmentShader = D + s.fragmentShader.replace('#include <common>', `#include <common>\nprecision mediump sampler2DArray;\nuniform sampler2DArray mCol; uniform sampler2DArray mRel; uniform vec4 uReg; uniform int uMat;\nvarying highp vec3 vMP; varying vec3 vMN; varying vec3 vMX; varying vec3 vMY; varying vec3 vMZ;\n#ifdef M_MULTI\nflat varying int vMat;\n#endif\n${TAB}`)
      .replace('#include <color_fragment>', '#include <color_fragment>' + LECTURE).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( mR.z * uReg.y + uReg.z, 0.04, 1.0 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = m1.y * mC.a;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + NORMALE); };
  m.customProgramCacheKey = () => cle + '|mat' + (multi ? 'M' : '') + (garde ? 'G' : ''); m.needsUpdate = true; charger(); return m;
}
/** Matière simple, neuve. */
export const matiere = (nom, o = {}) => { const { fil, relief, brillance, mat, echelle, garde, teinte: c, ...reste } = o; const m = new THREE.MeshStandardMaterial({ color: c ?? T[nom][3], name: 'M_' + nom, ...reste }); return greffer(m, nom, { fil, relief, brillance, mat, echelle, garde }); };
/** Matière multiple : la maille porte l'attribut aMat (voir marquer) et ses teintes aux sommets. */
export const multiple = (o = {}) => greffer(new THREE.MeshStandardMaterial({ vertexColors: true, name: 'M_multiple', ...o }), null);
export function marquer(g, nom, fil = 'y') { const n = g.attributes.position.count; g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(n).fill(idx(nom) + 32 * AXE[fil]), 1)); return g; }

/** Objets du lot « objets » (attribut _MAT) : pose la matière multiple partagée. */
let commune = null;
let vitre = null;
export function adopter(o) { o.traverse((q) => { const a = q.isMesh && q.geometry.attributes._mat; if (!a) return; if (/^Verre/.test(q.name)) { q.geometry.deleteAttribute('_mat'); q.material = vitre || (vitre = verre({ corps: 0.14, bord: 0.65 })); q.castShadow = false; q.renderOrder = 2; return; } q.geometry.setAttribute('aMat', a); q.geometry.deleteAttribute('_mat'); q.material = commune || (commune = multiple({ side: THREE.DoubleSide })); }); return o; }

// ---- verre : transparent de face, réfléchissant sur les bords, éclats jamais effacés par la transparence. Pas de passe supplémentaire.
export function vitrer(m, o = {}) { const { corps = 0.10, bord = 0.75 } = o; if (m.userData.matiere) return m; m.userData.matiere = 'verre'; Object.assign(m, { roughness: 0.04, metalness: 0, transparent: true, opacity: corps, depthWrite: false, side: THREE.DoubleSide, map: null }); const avant = m.onBeforeCompile, cle = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { if (avant) avant.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n { float q = 1.0 - abs( dot( normalize( vViewPosition ), normal ) ); q = q * q * q; float e = max( totalSpecular.r, max( totalSpecular.g, totalSpecular.b ) ), a = clamp( diffuseColor.a + ${f4(bord)} * q + e, 0.0, 1.0 ); gl_FragColor = vec4( ( totalDiffuse * ( diffuseColor.a + ${f4(bord)} * q ) + totalSpecular ) / max( a, 0.001 ), a ); }`); }; m.customProgramCacheKey = () => cle + '|verre' + bord; m.needsUpdate = true; return m; }
export const verre = (o = {}) => { const { corps, bord, ...r } = o; return vitrer(new THREE.MeshStandardMaterial({ name: 'M_verre', color: 0xdfeee8, envMapIntensity: 1.4, ...r }), { corps, bord }); };

// ---- environnements réfléchis : 'exterieur' (ciel, pins, sable), 'cafe' (gaz), 'salle'. Lumière moyenne ramenée à 1 : régler par envMapIntensity.
const envs = {};
export function environnement(renderer, nom) {
  return envs[nom] || (envs[nom] = (async () => { const d = await pixels(`env_${nom}.webp`), M = ENV[nom], n = d.length / 4, a = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { const y = 127 - (i >> 8), j = (y * 256 + (i & 255)) * 4; for (let k = 0; k < 3; k++) { const v = d[i * 4 + k] / 255; a[j + k] = THREE.DataUtils.toHalfFloat(v * v * M); } a[j + 3] = 15360; }
    const t = new THREE.DataTexture(a, 256, 128, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; const p = new THREE.PMREMGenerator(renderer), r = p.fromEquirectangular(t).texture; p.dispose(); t.dispose(); return r; })());
}

/** habiller(objet, table, o) : table = { 'nom de matière three ou de maille' ou /motif/ : 'bois_cire' | { m: 'laiton', fil: 'x', … } | 'verre' }. L'ordre compte : première règle qui convient.
 *  o.env : texture d'environnement, o.force : intensité des reflets. Renvoie le nombre de matières habillées. Les matières sont modifiées sur place (partage conservé). */
export function habiller(objet, table, o = {}) {
  const R = table instanceof Map ? [...table] : Array.isArray(table) ? table : Object.entries(table), faits = new Map(); let n = 0;
  const trouve = (...noms) => { for (const [k, v] of R) if (noms.some((q) => q && (k instanceof RegExp ? k.test(q) : k === q))) return v; return null; };
  objet.traverse((q) => { if (!q.isMesh) return; const f = (m) => { if (faits.has(m)) return faits.get(m); const v = trouve(m.name, q.name); let s = m;
    if (v && !m.userData.matiere && (m.isMeshStandardMaterial)) { const c = typeof v === 'string' ? { m: v } : v; if (c.m === 'verre') vitrer(m, c); else { const { m: nom, env, ...r } = c; if (r.garde === false) m.map = null; greffer(m, nom, r); } n++; if (o.env) { s.envMap = o.env; } if (o.force != null) s.envMapIntensity = o.force * (c.env ?? 1); }
    faits.set(m, s); return s; }; q.material = Array.isArray(q.material) ? q.material.map(f) : f(q.material); });
  return n;
}
