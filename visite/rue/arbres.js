// arbres.js — arbres de la rue et des jardins, en instances : un jeu par essence. Modèles du lot « paysage », feuillage d'été.
import * as THREE from 'three';
import { dz } from './pente.js?v=12301921';
export function matiereFeuille(m, ete, res = 1024) {
  if (m.userData.feuille) return; m.userData.feuille = true; m.side = THREE.DoubleSide; m.alphaToCoverage = true; m.alphaTest = 0.18; m.transparent = false; m.roughness = 1; m.metalness = 0; m.envMapIntensity = 1.3; m.color.setRGB(1.05, 1.0, 0.72);
  if (ete && m.map) { m.map = ete; m.normalMap = null; m.emissiveMap = ete; m.emissive.setRGB(0.20, 0.21, 0.11); }
  m.onBeforeCompile = (sh) => { sh.fragmentShader = 'float aCouv = 1.0;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', `
      { vec2 dx = dFdx( vMapUv * ${res}.0 ), dy = dFdy( vMapUv * ${res}.0 ); float ml = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) ), a0 = diffuseColor.a, nt = clamp( ( a0 - 0.4 ) / max( fwidth( a0 ), 0.0001 ) + 0.5, 0.0, 1.0 );
        float tr = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5; diffuseColor.a = clamp( mix( nt, a0 * 1.12 + tr * 0.3 * step( 0.05, a0 ), clamp( ml - 0.3, 0.0, 1.0 ) ), 0.0, 1.0 ); if ( diffuseColor.a < 0.1 ) discard; aCouv = diffuseColor.a; }`)
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.25; material.specularF90 = 0.06;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = aCouv;'); };
  m.customProgramCacheKey = () => 'feuille-rue' + res;
}
/** liste : [{ modele, t, s, z, rot, ech }] ; scn : scène du fichier arbres.glb ; rend un groupe en repère de la rue (x = t, z = -s). */
export function planter(liste, scn, niveaux = ['_LOD1', '_LOD0', '_LOD2']) {
  const G = new THREE.Group(), par = {}, M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); G.name = 'Arbres_rue'; for (const a of liste) (par[a.modele] ??= []).push(a); scn.updateMatrixWorld(true);
  for (const [nom, li] of Object.entries(par)) { let src = null; for (const n of niveaux) if ((src = scn.getObjectByName(nom + n))) break; if (!src) { console.warn('arbre absent', nom); continue; }
    src.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, li.length); im.castShadow = im.receiveShadow = true; li.forEach((a, i) => { q.setFromAxisAngle(up, a.rot); M.compose(new THREE.Vector3(a.t, a.z + dz(a.t, a.s), -a.s), q, new THREE.Vector3(a.ech, a.ech, a.ech)).multiply(o.matrixWorld); im.setMatrixAt(i, M); }); im.computeBoundingSphere(); G.add(im); }); }
  return G;
}
