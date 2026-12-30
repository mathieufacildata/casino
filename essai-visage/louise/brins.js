// brins.js — cheveux, barbe, moustache, sourcils en vraie geometrie (rubans effiles tournes vers l'oeil), attaches a l'os de tete.
// const d = await chargerBrins(url); const g = poserBrins(racine, d, 'film'); g.niveau('pres') ; aucune texture, aucune transparence.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// distances conseillees : film < 1,5 m ; pres < 4 m ; moyen de 4 a 12 m (au-dela : _lod2, sans brins). « moyen » ne doit pas etre montre de pres.
export const NIVEAUX = { film: { part: 1, saut: 1, larg: 1.0 }, pres: { part: 0.40, saut: 2, larg: 1.75 }, joueur: { part: .75, saut: 3, larg: 2.0 }, moyen: { part: 0.12, saut: 3, larg: 3.6 } };
export async function chargerBrins(url) {
  const b = await (await fetch(url)).arrayBuffer(), v = new DataView(b), n = v.getUint32(4, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))); return { b, base: 8 + n, ...j };
}
const px = { value: 0.0009 };      // largeur d'un pixel a 1 m : reglerPixels(camera, hauteur)
export function reglerPixels(camera, hauteur) { px.value = 2 * Math.tan(camera.fov * Math.PI / 360) / hauteur; }
function materiau(rug) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: rug, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  m.onBeforeCompile = s => {
    s.uniforms.px = px; const V = 'vNormal = normalize( transformedNormal );';
    s.vertexShader = 'attribute vec3 tang; attribute vec2 cl; uniform float px; varying vec3 vT;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec3 tv = normalize( normalMatrix * tang ); vec3 c = normalize( cross( mvPosition.xyz, tv ) ); float w = max( abs( cl.x ), px * -mvPosition.z * 0.55 * cl.y ); mvPosition.xyz += c * sign( cl.x ) * w; gl_Position = projectionMatrix * mvPosition; vNormal = normalize( vNormal + c * sign( cl.x ) * 0.55 ); vT = tv; }`);
    const P = THREE.ShaderChunk.lights_physical_pars_fragment, a = 'vec3 irradiance = dotNL * directLight.color;';
    s.fragmentShader = 'varying vec3 vT;\n' + s.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb *= vColor.rgb * vColor.rgb;").replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;').replace('#include <lights_physical_pars_fragment>', P.replace(a, `float nlW = clamp( ( dot( geometryNormal, directLight.direction ) + 0.30 ) / 1.30, 0.0, 1.0 ); vec3 irradiance = nlW * directLight.color;
        { vec3 hv = normalize( directLight.direction + geometryViewDir ); float th = dot( normalize( vT ), hv ), st = sqrt( max( 0.0, 1.0 - th * th ) ); reflectedLight.directSpecular += nlW * directLight.color * ( pow( st, 90.0 ) * 0.045 + pow( st, 22.0 ) * material.diffuseColor * 0.35 ); }`))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 0.09 ) );');
  };
  m.customProgramCacheKey = () => 'brins'; return m;
}
const mats = {}; const mat = r => mats[r] || (mats[r] = materiau(r));
function geometrie(d, c, niv) {
  const cle = c.pos + ':' + JSON.stringify(niv); d.cache = d.cache || {}; if (d.cache[cle]) return d.cache[cle];      // partagee entre personnages identiques
  const n = Math.max(1, Math.round(c.brins * Math.min(1, Math.max(niv.part, c.mini || 0) / (c.plein || 1)))), id = []; for (let i = 0; i < c.points - 1; i += niv.saut) id.push(i); id.push(c.points - 1); const m = id.length;
  const P = new Uint16Array(d.b, d.base + c.pos, c.brins * c.points * 3), N = new Int8Array(d.b, d.base + c.nor, c.brins * c.points * 3), C = new Uint8Array(d.b, d.base + c.col, c.brins * 4);
  const V = n * m * 2, pos = new Float32Array(V * 3), nor = new Int8Array(V * 4), tan = new Int8Array(V * 4), col = new Uint8Array(V * 4), cl = new Float32Array(V * 2), I = new Uint32Array(n * (m - 1) * 6), e = d.echelle / 65535; let v = 0, q = 0; const S = c2 => c2;
  for (let s = 0; s < n; s++) {
    const w = C[4 * s + 3] / 255 * d.larg * (c.mini > niv.part ? 1.3 : niv.larg);
    for (let j = 0; j < m; j++) {
      const a = (s * c.points + id[j]) * 3, p0 = (s * c.points + id[Math.max(j - 1, 0)]) * 3, p1 = (s * c.points + id[Math.min(j + 1, m - 1)]) * 3; let tx = P[p1] - P[p0], ty = P[p1 + 1] - P[p0 + 1], tz = P[p1 + 2] - P[p0 + 2]; const l = Math.hypot(tx, ty, tz) || 1, t = j / (m - 1), ef = Math.min(1, 0.55 + 3 * t) * Math.pow(1 - t, 0.45), om = 0.78 + 0.26 * Math.min(1, t * 1.6);
      for (let k = 0; k < 2; k++, v++) {
        pos[3 * v] = P[a] * e + d.min[0]; pos[3 * v + 1] = P[a + 1] * e + d.min[1]; pos[3 * v + 2] = P[a + 2] * e + d.min[2]; for (let x = 0; x < 3; x++) { nor[4 * v + x] = N[a + x]; col[4 * v + x] = Math.min(255, C[4 * s + x] * om); } col[4 * v + 3] = 255;
        tan[4 * v] = tx / l * 127; tan[4 * v + 1] = ty / l * 127; tan[4 * v + 2] = tz / l * 127; cl[2 * v] = (k ? 1 : -1) * Math.max(w * ef, 1e-7); cl[2 * v + 1] = j === m - 1 ? 0 : 1;
      }
      if (j) { const o = v - 4; I.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], q); q += 6; }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('tang', new THREE.BufferAttribute(tan, 4, true)); const lin = new THREE.BufferAttribute(new Float32Array(V * 3), 3); const cc = new THREE.Color(); for (let i = 0; i < V; i++) { cc.setRGB(col[4 * i] / 255, col[4 * i + 1] / 255, col[4 * i + 2] / 255, THREE.SRGBColorSpace); lin.setXYZ(i, cc.r, cc.g, cc.b); }
  const u = new Uint8Array(V * 4); for (let i = 0; i < V; i++) { u[4 * i] = Math.round(255 * Math.sqrt(lin.getX(i))); u[4 * i + 1] = Math.round(255 * Math.sqrt(lin.getY(i))); u[4 * i + 2] = Math.round(255 * Math.sqrt(lin.getZ(i))); u[4 * i + 3] = 255; }
  g.setAttribute('color', new THREE.BufferAttribute(u, 4, true)); g.setAttribute('cl', new THREE.BufferAttribute(cl, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.userData = { tris: I.length / 3, octets: pos.byteLength + nor.byteLength * 2 + u.byteLength + cl.byteLength + I.byteLength }; return d.cache[cle] = g;
}
export function poserBrins(racine, d, niveau = 'pres', seulement = null, gerer = true) {
  let sk = null; racine.traverse(o => { if (o.isSkinnedMesh && !sk) sk = o; }); const i = sk.skeleton.bones.findIndex(b => b.name === 'head'), g = new THREE.Group(); g.name = 'Brins'; g.matrixAutoUpdate = false; g.matrix.copy(sk.skeleton.boneInverses[i]).multiply(sk.bindMatrix); sk.skeleton.bones[i].add(g);
  // un seul appel de dessin par personnage : toutes les categories sont fusionnees, et la geometrie est partagee entre personnages identiques
  g.niveau = n => { if (gerer) racine.traverse(o => { const m = o.material && o.material.name || ''; if (m.startsWith('Pileux_')) o.visible = n !== 'film'; });
    for (const m of [...g.children]) g.remove(m); g.userData = { tris: 0, octets: 0 }; const L = NIVEAUX[n]; if (!L) return g; d.fus = d.fus || {}; const cle = n + (seulement || ''); let G = d.fus[cle];
    if (!G) { const E = Object.entries(d.cats).filter(([k]) => (!seulement || seulement.includes(k)) && !(n === 'moyen' && k === 'sourcils')).map(([k, c]) => geometrie(d, { ...c, mini: k === 'sourcils' ? (n === 'moyen' ? 0 : 1) : k === 'barbe' && n !== 'moyen' ? 0.62 : 0 }, L)); G = mergeGeometries(E, false); G.userData = { tris: E.reduce((a, x) => a + x.userData.tris, 0), octets: E.reduce((a, x) => a + x.userData.octets, 0) }; d.cache = {}; d.fus[cle] = G; }
    const m = new THREE.Mesh(G, mat(0.55)); m.name = 'Brins'; m.frustumCulled = false; g.add(m); g.userData = { ...G.userData }; return g; };
  return g.niveau(niveau);
}
