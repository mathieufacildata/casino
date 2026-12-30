// GÉNÉRÉ par prep_rendu.py à partir de casino/js/rendu.js : ne pas modifier à la main.
// Lot « rendu » : lumière cuite (cartes de lumière, lumière aux sommets, sondes pour les personnages), reflets de la salle,
// tons, post-traitement et niveaux de qualité. Les fichiers cuits viennent de /home/claude/rendu/cuisson.py (voir rendu/NOTES.md).
// Si les fichiers cuits manquent, tout retombe sur l'ancien éclairage (rooms.js) : la page marche sans eux.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Niveaux de qualité. ?qualite=bas|moyen|haut|film force le niveau ; sinon choix automatique (téléphone : bas ou moyen).
export const QUALITES = {
  bas:   { nom: 'Bas',   pixel: 1.25, post: false, bloom: 0,    msaa: 0, gtao: false, miroirNet: false, poussiere: 0,   relief: false, anis: 2 },
  moyen: { nom: 'Moyen', pixel: 1.5,  post: true,  bloom: 0.5,  msaa: 2, gtao: false, miroirNet: true,  poussiere: 120, relief: true, anis: 4 },
  haut:  { nom: 'Haut',  pixel: 2,    post: true,  bloom: 1,    msaa: 4, gtao: false, miroirNet: true,  poussiere: 350, relief: true, anis: 8 },
  film:  { nom: 'Film',  pixel: 2,    post: true,  bloom: 1,    msaa: 4, gtao: true,  miroirNet: true,  poussiere: 600, relief: true, anis: 16 },
};
export function choisirQualite(qs) {
  const q = (qs && qs.get('qualite')) || ''; if (QUALITES[q]) return q;
  const tactile = matchMedia('(pointer:coarse)').matches, mem = navigator.deviceMemory || 8;
  if (tactile) return mem <= 4 ? 'bas' : 'moyen';
  return 'haut';
}

// Réglages d'image par ambiance. bal : gains appliqués à la lumière cuite (balance des blancs partielle : le gaz reste chaud sans tout noyer d'orange).
const REGLAGES = {
  soir: { exposition: 1.08, balance: 0.38, gain: 1.0, reflets: 1.0, flamme: 9, tulipe: 2.2, bloom: 0.2, seuil: 1.0 },
  jour: { exposition: 1.0, balance: 0.5, gain: 1.0, reflets: 1.0, flamme: 0, tulipe: 0.2, bloom: 0.25, seuil: 0.95 },
};

// Un seul point invalide (NaN, infini) serait étalé en grand rectangle noir par le halo : on le remplace par ses voisins avant le halo.
const SAIN = { uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
bool mauvais( vec4 c ) { uvec4 b = floatBitsToUint( c ) & uvec4( 0x7f800000u ); return any( equal( b, uvec4( 0x7f800000u ) ) ); }
void main() { ivec2 p = ivec2( gl_FragCoord.xy ), t = textureSize( tDiffuse, 0 ) - 1; vec4 c = texelFetch( tDiffuse, clamp( p, ivec2( 0 ), t ), 0 );
  if ( mauvais( c ) ) { vec4 s = vec4( 0.0 ); float n = 0.0; for ( int y = -2; y <= 2; y ++ ) for ( int x = -2; x <= 2; x ++ ) { vec4 v = texelFetch( tDiffuse, clamp( p + ivec2( x, y ), ivec2( 0 ), t ), 0 ); if ( ! mauvais( v ) ) { s += v; n += 1.0; } } c = n > 0.0 ? s / n : vec4( 0.0, 0.0, 0.0, 1.0 ); }
  gl_FragColor = clamp( c, vec4( 0.0 ), vec4( 400.0 ) ); }` };
const VIGNETTE = { uniforms: { tDiffuse: { value: null }, uForce: { value: 0.22 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float uForce; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - 0.5; float v = smoothstep(0.25, 0.95, dot(d, d) * 2.0); gl_FragColor = vec4(c.rgb * (1.0 - uForce * v), c.a); }' };

// Morceaux de GLSL communs.
const GLSL_BOITE = /* glsl */`
uniform vec3 uSigne; uniform float uHaut; uniform float uOrigineH; float rHaut( vec3 pm ) { return 1.0 + uHaut * smoothstep( 2.8, 6.5, pm.y - uOrigineH ); }
uniform vec3 uBoiteMin; uniform vec3 uBoiteMax; uniform vec3 uEnvPos; uniform vec3 uOrigine;
vec3 rBoite( vec3 dir, vec3 pm ) { // correction de parallaxe : le reflet est cherché là où le rayon touche la boîte de la salle
  vec3 p = ( pm - uOrigine ) * uSigne; dir *= uSigne;
  if ( any( lessThan( p, uBoiteMin - 0.05 ) ) || any( greaterThan( p, uBoiteMax + 0.05 ) ) ) return dir;
  vec3 a = ( uBoiteMax - p ) / dir, b = ( uBoiteMin - p ) / dir, m = max( a, b );
  float t = min( min( m.x, m.y ), m.z );
  return normalize( p + dir * t - uEnvPos );
}`;
const ENV_PARS = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', 'reflectVec = rBoite( inverseTransformDirection( reflectVec, viewMatrix ), vRMonde );');
const LIGHTS_MAPS = THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += lightMapIrradiance;', 'irradiance += lightMapIrradiance * uBalance * uVacille * rHaut( vRMonde );');

export function createRendu(renderer, qs, opt = {}) { // opt.base : dossier des cuissons ; opt.mat : dossier des matières ; opt.tour : vrai si la pièce est tournée d'un demi-tour
  const SIG = { value: opt.tour ? new THREE.Vector3(-1, 1, -1) : new THREE.Vector3(1, 1, 1) };
  let niveau = choisirQualite(qs); const Q = () => QUALITES[niveau];
  const gl2 = renderer.capabilities.isWebGL2;
  const charge = new THREE.TextureLoader(), cuissons = {};
  // Uniformes partagés par tous les matériaux d'une salle (une salle affichée à la fois).
  const U = { uSigne: SIG, uBoiteMin: { value: new THREE.Vector3() }, uBoiteMax: { value: new THREE.Vector3() }, uEnvPos: { value: new THREE.Vector3() }, uOrigine: { value: new THREE.Vector3() },
    uBalance: { value: new THREE.Vector3(1, 1, 1) }, uVl: { value: 1 }, uSpecRef: { value: 1 }, uVacille: { value: 1 },
    uSondes: { value: null }, uSMin: { value: new THREE.Vector3() }, uSMax: { value: new THREE.Vector3() }, uSN: { value: new THREE.Vector3(1, 1, 1) }, uSGain: { value: 1 }, uCube: { value: null }, uCubeGain: { value: 1 }, uNbL: { value: 0 }, uLustres: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uCire: { value: 1 }, uHaut: { value: 0 }, uOrigineH: { value: 0 } };
  let courante = null, courante0 = {}, temps = 0;

  // ---- chargement des fichiers cuits d'une salle --------------------------------------------------------------
  function chargerCuisson(salle, amb = 'soir') {
    const cle = salle + '-' + amb; if (cuissons[cle]) return cuissons[cle];
    const base = (opt.base || 'models/rendu/') + cle;
    const tex = (url, srgb) => new Promise((ok) => charge.load(url, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, () => ok(null)));
    return cuissons[cle] = fetch(base + '.bin').then((r) => { if (!r.ok) throw new Error('pas de cuisson'); return r.arrayBuffer(); }).then(async (buf) => {
      const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x55444e52) throw new Error('fichier cuit illisible');
      const n = dv.getUint32(8, true), E = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, n))), d0 = 12 + n;
      const B = { E, buf, d0, salle, amb, reglages: REGLAGES[amb] || REGLAGES.soir };
      const [lm, env] = await Promise.all([E.lm ? tex((opt.base || 'models/rendu/') + E.lm.fichier, true) : null, E.env ? tex((opt.base || 'models/rendu/') + E.env.fichier, true) : null]);
      if (lm) { lm.channel = 1; lm.generateMipmaps = false; lm.minFilter = THREE.LinearFilter; lm.magFilter = THREE.LinearFilter; B.lm = lm; }
      if (env) {
        env.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer); B.pmrem = pm.fromEquirectangular(env).texture; pm.dispose();
        if (Q().miroirNet) { const rt = new THREE.WebGLCubeRenderTarget(Math.min(1024, env.image.height), { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); rt.fromEquirectangularTexture(renderer, env); B.cube = rt.texture; }
        env.dispose();
      }
      if (E.sondes && gl2) {
        const S = E.sondes, src = new Float32Array(buf, d0 + S.o, S.nx * 6 * S.ny * S.nz * 3), dst = new Uint16Array(S.nx * 6 * S.ny * S.nz * 4);
        for (let i = 0, j = 0; i < src.length; i += 3, j += 4) { dst[j] = THREE.DataUtils.toHalfFloat(src[i]); dst[j + 1] = THREE.DataUtils.toHalfFloat(src[i + 1]); dst[j + 2] = THREE.DataUtils.toHalfFloat(src[i + 2]); dst[j + 3] = 15360; }
        const t = new THREE.Data3DTexture(dst, S.nx * 6, S.ny, S.nz); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; B.sondes = t;
      }
      // Balance des blancs partielle, mesurée sur la lumière cuite elle-même.
      const m = (E.lm && E.lm.moyenne) || (E.vl && E.vl.moyenne) || [1, 1, 1], lum = 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2], k = B.reglages.balance;
      B.balance = new THREE.Vector3(Math.pow(lum / m[0], k), Math.pow(lum / m[1], k), Math.pow(lum / m[2], k)); const g = 0.2126 * B.balance.x * m[0] + 0.7152 * B.balance.y * m[1] + 0.0722 * B.balance.z * m[2]; B.balance.multiplyScalar(lum / g);
      B.moyenne = lum;
      return B;
    }).catch(() => null);
  }

  // ---- matériaux de la salle -------------------------------------------------------------------------------------
  function greffer(m, mode) { const plis = /^Velours$/.test(m.name) && mode === 'vl'; const sol = (mode === 'lm' && /^(Parquet|Tomettes)$/.test(m.name)) || (mode === 'perso' && !/^Passementerie/.test(m.name)); // mode : 'lm' (carte de lumière), 'vl' (lumière aux sommets), 'perso' (sondes), 'env' (reflets seuls)
    const avant = m.onBeforeCompile, cleAvant = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = (sh, r) => {
      if (avant) avant(sh, r);
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRMonde;' + (mode === 'vl' ? '\nattribute vec4 aCuit; varying vec3 vCuit; uniform float uVl;' : ''))
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 rw = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\nrw = instanceMatrix * rw;\n#endif\nvRMonde = ( modelMatrix * rw ).xyz; }' + (mode === 'vl' ? '\nvCuit = aCuit.rgb * aCuit.rgb * uVl;' : ''));
      let f = sh.fragmentShader;
      f = f.replace('#include <common>', '#include <common>\nvarying vec3 vRMonde; uniform vec3 uBalance; uniform float uSpecRef; uniform float uVacille;\n' + GLSL_BOITE
        + (mode === 'vl' ? '\nvarying vec3 vCuit;' : '')
        + (mode === 'perso' || (mode === 'vl' && courante0.sondes) ? '\nprecision highp sampler3D; uniform sampler3D uSondes; uniform vec3 uSMin; uniform vec3 uSMax; uniform vec3 uSN; uniform float uSGain;\nvec3 rSonde( vec3 pm, vec3 n ) { n *= uSigne; vec3 t = clamp( ( ( pm - uOrigine ) * uSigne - uSMin ) / ( uSMax - uSMin ), 0.0, 1.0 ); float u = clamp( t.x, 0.5 / uSN.x, 1.0 - 0.5 / uSN.x ) / 6.0; t.y = clamp( t.y, 0.5 / uSN.y, 1.0 - 0.5 / uSN.y ); t.z = clamp( t.z, 0.5 / uSN.z, 1.0 - 0.5 / uSN.z ); vec3 n2 = n * n;\n return n2.x * texture( uSondes, vec3( u + ( n.x > 0.0 ? 0.0 : 1.0 ) / 6.0, t.y, t.z ) ).rgb + n2.y * texture( uSondes, vec3( u + ( n.y > 0.0 ? 2.0 : 3.0 ) / 6.0, t.y, t.z ) ).rgb + n2.z * texture( uSondes, vec3( u + ( n.z > 0.0 ? 4.0 : 5.0 ) / 6.0, t.y, t.z ) ).rgb; }' : ''));
      f = f.replace('#include <envmap_physical_pars_fragment>', ENV_PARS).replace('#include <lights_fragment_maps>', LIGHTS_MAPS + '\n' + (
        mode === 'lm' ? '#ifdef USE_LIGHTMAP\n vec3 rL = lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI * uBalance * uVacille;\n#else\n vec3 rL = vec3( uSpecRef );\n#endif'
        : mode === 'vl' ? 'vec3 rL = vCuit;' + (courante0.sondes ? '\n{ float rh = vRMonde.y - uOrigine.y; if ( rh < 2.6 ) rL = max( rL, rSonde( vRMonde, inverseTransformDirection( geometryNormal, viewMatrix ) ) * uSGain * 0.4 * ( 1.0 - smoothstep( 1.9, 2.6, rh ) ) ); }' : '') + (plis ? ' rL *= pow( clamp( dot( rL, vec3( 0.2126, 0.7152, 0.0722 ) ) / uSpecRef, 0.05, 1.6 ), 0.45 );' : '') + ' rL *= uBalance * uVacille * rHaut( vRMonde ); irradiance += rL * PI;'
        : mode === 'perso' ? `vec3 rNm = inverseTransformDirection( geometryNormal, viewMatrix ); vec3 rMoy = vec3( 0.0 );
 rMoy += rSonde( vRMonde, vec3( 1.0, 0.0, 0.0 ) ) + rSonde( vRMonde, vec3( -1.0, 0.0, 0.0 ) ) + rSonde( vRMonde, vec3( 0.0, 0.0, 1.0 ) ) + rSonde( vRMonde, vec3( 0.0, 0.0, -1.0 ) ); rMoy *= 0.25;
 vec3 rL = max( rMoy + 1.7 * ( rSonde( vRMonde, rNm ) - rMoy ), rMoy * 0.18 ) * uBalance * uSGain * uVacille; float rPied = mix( 0.5, 1.0, smoothstep( 0.0, 1.0, vRMonde.y - uOrigineH ) ); rL *= rPied;
 float rFr = pow( 1.0 - max( dot( geometryNormal, geometryViewDir ), 0.0 ), 3.0 ); irradiance += rL * PI * ( 1.0 + 0.9 * rFr * max( rNm.y + 0.6, 0.0 ) ); rL = 0.5 * rL + 0.5 * rMoy * uBalance * uSGain * rPied;`
        : 'vec3 rL = vec3( uSpecRef );')
        + (mode === 'env' ? '' : '\n#if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP )\n iblIrradiance = vec3( 0.0 );\n#endif')
        + '\n#if defined( RE_IndirectSpecular )\n { float rOcc = clamp( dot( rL, vec3( 0.2126, 0.7152, 0.0722 ) ) / uSpecRef, 0.06, 1.6 ); radiance *= rOcc * uBalance;\n#ifdef USE_CLEARCOAT\n clearcoatRadiance *= rOcc * uBalance;\n#endif\n }\n#endif');
      if (mode === 'lm') f = f.replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n#ifdef USE_LIGHTMAP\n irradiance *= 0.0;\n#endif');
      if (sol) f = f.replace('#include <common>', '#include <common>\nuniform vec4 uLustres[ 10 ]; uniform int uNbL; uniform float uCire;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 rV = normalize( cameraPosition - vRMonde ), rN = inverseTransformDirection( normal, viewMatrix ); float a2 = pow( clamp( material.roughness, 0.16, 1.0 ), 4.0 ); vec3 som = vec3( 0.0 );
  for ( int i = 0; i < 10; i ++ ) { if ( i >= uNbL ) break; vec3 L = uLustres[ i ].xyz * uSigne + uOrigine - vRMonde; float d2 = dot( L, L ); L /= sqrt( d2 );
    vec3 H = normalize( L + rV ); float nh = max( dot( rN, H ), 0.0 ), nl = max( dot( rN, L ), 0.0 ); float al = a2 + 0.012; float q = nh * nh * ( al - 1.0 ) + 1.0; float F = 0.04 + 0.96 * pow( 1.0 - max( dot( H, rV ), 0.0 ), 5.0 );
    som += uLustres[ i ].w * nl / d2 * F * al / ( PI * q * q ); }
  reflectedLight.directSpecular += som * vec3( 1.0, 0.72, 0.42 ) * uCire * uVacille` + (mode === 'perso' ? ' * 0.5' : '') + `; }`);
      if (mode !== 'perso') f = f.replace('#include <lights_fragment_begin>', SANS_DIRECT);
      sh.fragmentShader = f;
    };
    m.customProgramCacheKey = () => cleAvant + '|rendu-' + mode + (sol ? '-sol' : '') + (plis ? '-plis' : '');
    m.needsUpdate = true; return m;
  }
  // la lumière cuite est complète : le soleil et le ciel du parc ne doivent pas s'y ajouter
  const SANS_DIRECT = THREE.ShaderChunk.lights_fragment_begin.replace(/defined\( RE_Direct \)/g, 'defined( RIEN )') + '\n irradiance *= 0.0;\n';
  const miroirMat = () => new THREE.ShaderMaterial({ name: 'Miroir', uniforms: { uCube: U.uCube, uCubeGain: U.uCubeGain, uBoiteMin: U.uBoiteMin, uBoiteMax: U.uBoiteMax, uEnvPos: U.uEnvPos, uOrigine: U.uOrigine, uSigne: U.uSigne, uHaut: U.uHaut, uOrigineH: U.uOrigineH, uBalance: U.uBalance },
    vertexShader: 'varying vec3 vRMonde; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vRMonde = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: '#include <common>\nvarying vec3 vRMonde; varying vec3 vN; uniform samplerCube uCube; uniform float uCubeGain; uniform vec3 uBalance;\n' + GLSL_BOITE + '\nvoid main(){ vec3 I = normalize( vRMonde - cameraPosition ); vec3 R = rBoite( reflect( I, normalize( vN ) ), vRMonde ); vec3 c = textureCube( uCube, R ).rgb; gl_FragColor = vec4( c * uCubeGain * uBalance * vec3( 0.86, 0.88, 0.86 ), 1.0 );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });

  // Applique la cuisson B au décor chargé (racine glTF + son parser). Renvoie false si rien n'a pu être branché.
  function habiller(root, parser, B) {
    if (!B) return false; courante0 = B;
    const E = B.E, R = B.reglages, variantes = new Map(); let nLm = 0, nVl = 0, manque = 0;
    const variante = (m, mode) => { const k = m.uuid + mode; if (!variantes.has(k)) {
      let v;
      if (/^Miroir/.test(m.name) && B.cube) v = miroirMat();
      else { v = m.clone(); v.envMap = B.pmrem || m.envMap; v.envMapIntensity = (E.env ? E.env.echelle : 1) * R.reflets;
        if (mode === 'lm') { v.lightMap = B.lm; v.lightMapIntensity = E.lm.echelle * Math.PI * R.gain; if (v.name !== 'Parquet') v.vertexColors = false; }
        else if (mode === 'vl') v.vertexColors = false;
        if (v.name === 'Flamme_gaz') v.emissiveIntensity = R.flamme;
        if (v.name === 'Verre_depoli' || v.name === 'Abat_jour' || v.name === 'Verre_lanterne') v.emissiveIntensity = R.tulipe;
        matieres(v); greffer(v, mode); }
      variantes.set(k, v); } return variantes.get(k); };
    const traiter = (mesh, info, ip) => {
      const p = info && info.prims[ip], g0 = mesh.geometry; let mode = 'env'; const sorte = p && (p.m || info.mode);
      if (sorte === 'lm' && B.lm) {
        const g = g0.index ? g0.toNonIndexed() : g0.clone();
        if (g.attributes.position.count === p.n) { g.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(B.buf, B.d0 + p.o, p.n * 2), 2, true)); mesh.geometry = g; mode = 'lm'; nLm++; } else manque++;
      } else if (sorte === 'vl') {
        if (g0.attributes.position.count === p.n) { const g = new THREE.BufferGeometry(); Object.keys(g0.attributes).forEach((k) => g.setAttribute(k, g0.attributes[k])); g.setIndex(g0.index); g.boundingBox = g0.boundingBox; g.boundingSphere = g0.boundingSphere;
          g.setAttribute('aCuit', new THREE.BufferAttribute(new Uint8Array(B.buf, B.d0 + p.o, p.n * 4), 4, true)); mesh.geometry = g; mode = 'vl'; nVl++; } else manque++;
      } else manque++;
      if (mode === 'vl' && B.sondes && /^Passementerie/.test((Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).name)) mode = 'perso';
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => variante(m, mode)) : variante(mesh.material, mode);
    };
    // Repérage par NOM : pour les objets instanciés, GLTFLoader partage une seule fiche d'association (toutes les copies y portent l'indice de la dernière).
    const parNom = {}; Object.keys(E.noeuds).forEach((k) => { parNom[THREE.PropertyBinding.sanitizeNodeName(k)] = E.noeuds[k]; });
    const liste = []; root.traverse((o) => { const info = parNom[o.name]; if (info && !(o.parent && parNom[o.parent.name])) liste.push([o, info]); });
    liste.forEach(([o, info]) => { const ms = o.isMesh ? [o] : o.children.filter((c) => c.isMesh && !parNom[c.name]); ms.forEach((c, ip) => traiter(c, info, ip)); });
    B.lustres = []; root.traverse((o) => { if (/^(Lustre|Suspension)/.test(o.name) && B.lustres.length < 10 && !/^(Lustre|Suspension)/.test(o.parent.name || '')) { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()); if (/^Lustre_salon/.test(o.name)) return; B.lustres.push(new THREE.Vector4(c.x, Math.min(c.y, b.min.y + 1.2), c.z, /grand/.test(o.name) ? 42 : b.min.y > 2.9 ? 18 : 5)); } });
    B.stats = { nLm, nVl, manque, materiaux: variantes.size };
    return nLm + nVl > 0;
  }
  // Cartes photographiques CC0 (Poly Haven, ambientCG ; sources et licences : rendu/NOTES.md), chargées une fois, partagées.
  const cartes = {}, carte = (f, srgb) => cartes[f] || (cartes[f] = (() => { const t = charge.load((opt.mat || 'models/rendu/mat/') + f + '.jpg'); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Q().anis; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; })());
  const relief = (m, f, k) => { if (Q().relief) { m.normalMap = carte(f); m.normalScale = new THREE.Vector2(k, -k); } }; // -k : UV glTF (v vers le bas)
  const orm = (m, f) => { m.roughnessMap = carte(f); m.roughness = 1; };
  function photo(m) {
    const n = m.name;
    if (n === 'Parquet') { m.map = carte('parquet_col', true); m.color.setRGB(1.0, 0.76, 0.54); orm(m, 'parquet_orm'); m.metalnessMap = null; m.metalness = 0; relief(m, 'parquet_nrm', 0.25); [m.map, m.roughnessMap, m.normalMap].forEach((t) => t && t.repeat.set(0.62, 0.62)); }
    else if (/^(Acajou|Lambris|Plafond_bois|Hetre|Menuiserie)$/.test(n)) { m.map = carte('acajou_col', true); if (n === 'Acajou') m.color.setRGB(2.6, 3.0, 4.2); else if (n === 'Lambris' || n === 'Plafond_bois') m.color.setRGB(1.8, 2.6, 4.5); else m.color.setRGB(1.3, 1.7, 2.5); orm(m, 'acajou_orm'); relief(m, 'acajou_nrm', 0.7); }
    else if (/^Velours/.test(n)) { m.map = carte('velours_col', true); m.color.setRGB(0.27, 0.012, 0.02); relief(m, 'velours_nrm', 0.8); }
    else if (/^Tenture|^Tapis/.test(n)) { relief(m, 'velours_nrm', 0.6); if (n === 'Tenture') m.color.multiplyScalar(0.8); }
    else if (/^Drap_/.test(n)) relief(m, 'velours_nrm', 0.5);
    else if (/^(Dorure|Laiton|Cuivre)$/.test(n)) { relief(m, 'metal_nrm', 1); }
    else if (/^(Stuc|Enduit|Arabesque|Plafond_peint|Fut_chevron|Kufique|Frise_cafe)/.test(n)) relief(m, 'stuc_nrm', 0.5);
  }
  // Matières : rugosité, reflets, velours, vernis (ce que le .glb ne porte pas ou porte trop uniformément).
  function matieres(m) {
    const n = m.name; photo(m);
    if (m.map) m.map.anisotropy = Q().anis;
    if (n === 'Parquet') m.roughness = 1;
    else if (/^Velours|^Tenture|^Tapis/.test(n)) { m.roughness = 1; if ('sheen' in m) { m.sheen = 1; m.sheenRoughness = 0.5; m.sheenColor = (m.sheenColor || new THREE.Color()).copy(m.color).multiplyScalar(0.55).addScalar(0.1); } m.envMapIntensity *= 0.35; }
    else if (/^Stuc|^Papier|^Arabesque|^Plafond|^Kufique|^Fut/.test(n)) { m.roughness = Math.max(m.roughness, 0.85); m.envMapIntensity *= 0.5; }
    else if (/^Dorure|^Laiton/.test(n)) { m.roughness = Math.min(m.roughness, 0.32); m.metalness = 1; m.envMapIntensity *= 1.9; if (n === 'Laiton') m.color.setRGB(0.62, 0.38, 0.12); }
    else if (/^Acajou|^Ebene|^Lambris|^Piano/.test(n)) { if ('clearcoat' in m) { m.clearcoat = Math.max(m.clearcoat || 0, 0.5); m.clearcoatRoughness = 0.15; } m.roughness = 0.9; }
    else if (/^Cristal/.test(n)) { m.metalness = 1; m.roughness = 0.03; m.envMapIntensity *= 1.6; }
  }

  // Active une salle cuite : règle les uniformes communs. origine : position de la salle dans la scène.
  function activer(B, origine) {
    courante = B; if (!B) return;
    const E = B.E; U.uBoiteMin.value.fromArray(E.boite.min); U.uBoiteMax.value.fromArray(E.boite.max); U.uOrigine.value.copy(origine);
    if (E.env) U.uEnvPos.value.fromArray(E.env.position);
    U.uBalance.value.copy(B.balance); U.uVl.value = (E.vl ? E.vl.echelle : 1) * B.reglages.gain; U.uSpecRef.value = B.moyenne * 1.15;
    U.uHaut.value = E.boite.max[1] > 5 ? 0.12 : 0; U.uOrigineH.value = origine.y; U.uNbL.value = B.lustres ? B.lustres.length : 0; (B.lustres || []).forEach((v, i) => U.uLustres.value[i].copy(v));
    U.uCube.value = B.cube || null; U.uCubeGain.value = E.env ? E.env.echelle : 1;
    if (B.sondes) { const S = E.sondes; U.uSondes.value = B.sondes; U.uSMin.value.fromArray(S.min); U.uSMax.value.fromArray(S.max); U.uSN.value.set(S.nx, S.ny, S.nz); U.uSGain.value = B.reglages.gain; }
  }
  // Personnages : éclairage par les sondes cuites de la salle (cube d'ambiance), reflets de la salle.
  function personnage(m) {
    if (!courante || !courante.sondes || m.userData.rendu) return m;
    m.userData.rendu = true; m.envMap = courante.pmrem || m.envMap; m.envMapIntensity = (courante.E.env ? courante.E.env.echelle : 1) * 0.6; return greffer(m, 'perso');
  }
  // Ombre de contact douce : disque à dégradé radial (remplace le disque gris uni).
  let ombre = null;
  function ombreContact() {
    if (ombre) return ombre;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.34, 'rgba(0,0,0,0.95)'); g.addColorStop(0.44, 'rgba(0,0,0,0.74)'); g.addColorStop(0.58, 'rgba(0,0,0,0.42)'); g.addColorStop(0.78, 'rgba(0,0,0,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); return ombre = new THREE.MeshBasicMaterial({ map: t, color: 0x0a0503, transparent: true, opacity: 0.74, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }

  // ---- poussière en suspension --------------------------------------------------------------------------------------
  function poussiere(B) {
    const n = Q().poussiere; if (!n || !B) return null;
    const E = B.E, a = E.boite.min, b = E.boite.max, pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[3 * i] = a[0] + Math.random() * (b[0] - a[0]); pos[3 * i + 1] = 0.3 + Math.random() * Math.min(5, b[1] - 0.3); pos[3 * i + 2] = a[2] + Math.random() * (b[2] - a[2]); ph[i] = Math.random() * 6.283; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uPx: { value: 1 } },
      vertexShader: 'attribute float aPhase; uniform float uT; uniform float uPx; varying float vA; void main(){ vec3 p = position; p.x += 0.25 * sin( uT * 0.11 + aPhase ); p.y += 0.18 * sin( uT * 0.07 + aPhase * 1.7 ); p.z += 0.25 * cos( uT * 0.09 + aPhase * 2.3 ); vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * mv; float d = -mv.z; gl_PointSize = uPx * clamp( 9.0 / d, 0.8, 5.0 ); vA = smoothstep( 0.4, 1.5, d ) * ( 1.0 - smoothstep( 6.0, 14.0, d ) ) * ( 0.5 + 0.5 * sin( uT * 0.6 + aPhase * 5.0 ) ); }',
      fragmentShader: 'varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep( 0.5, 0.0, length( d ) ); gl_FragColor = vec4( vec3( 1.0, 0.78, 0.5 ) * a * vA * 0.22, 1.0 ); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'Poussiere'; pts.userData.maj = (t) => { m.uniforms.uT.value = t; m.uniforms.uPx.value = renderer.getPixelRatio(); }; return pts;
  }

  // ---- post-traitement --------------------------------------------------------------------------------------------
  let composer = null, passes = null, gtaoPret = null, tailleC = [0, 0];
  function monter(scene, camera) {
    const q = Q(), sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(sz.x, sz.y, { type: THREE.HalfFloatType, samples: q.msaa });
    composer = new EffectComposer(renderer, rt); composer.setPixelRatio(1); composer.setSize(sz.x, sz.y);
    const rp = new RenderPass(scene, camera), bloom = new UnrealBloomPass(new THREE.Vector2(sz.x * q.bloom, sz.y * q.bloom), 0.4, 0.5, 0.92), vig = new ShaderPass(VIGNETTE), out = new OutputPass();
    composer.addPass(rp); composer.addPass(new ShaderPass(SAIN)); composer.addPass(bloom); composer.addPass(out); composer.addPass(vig);
    passes = { rp, bloom, vig, out, gtao: null }; tailleC = [sz.x, sz.y];
    if (q.gtao && !gtaoPret) gtaoPret = import('three/addons/postprocessing/GTAOPass.js').then((M) => { if (!composer) return; const g = new M.GTAOPass(scene, camera, sz.x, sz.y); g.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1.2, scale: 1.1, samples: 12 }); g.blendIntensity = 0.9; composer.insertPass(g, 1); passes.gtao = g; }).catch(() => {});
  }
  // Dessine l'image. interieur = vrai : salle cuite (post-traitement selon le niveau) ; sinon rendu direct, comme avant.
  function dessiner(scene, camera, interieur, dt = 0.016) {
    temps += dt;
    if (courante && interieur) { // flammes qui vacillent : très léger battement de la lumière cuite et des reflets
      const v = 1 + 0.018 * Math.sin(temps * 9.1) * Math.sin(temps * 2.3) + 0.012 * Math.sin(temps * 23.0); U.uVacille.value = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : v;
    }
    const post = interieur && courante && Q().post;
    if (!post) { renderer.render(scene, camera); return; }
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (!composer) monter(scene, camera); else if (sz.x !== tailleC[0] || sz.y !== tailleC[1]) { composer.setSize(sz.x, sz.y); tailleC = [sz.x, sz.y]; }
    const R = courante.reglages; passes.bloom.strength = R.bloom; passes.bloom.threshold = R.seuil; passes.rp.scene = scene; passes.rp.camera = camera; if (passes.gtao) { passes.gtao.scene = scene; passes.gtao.camera = camera; }
    composer.render(dt);
  }

  return {
    get niveau() { return niveau; }, get qualite() { return Q(); }, get courante() { return courante; }, U, REGLAGES,
    setNiveau(n) { if (QUALITES[n]) { niveau = n; if (composer) { composer.dispose(); composer = null; gtaoPret = null; } renderer.setPixelRatio(Math.min(devicePixelRatio, Q().pixel)); } },
    chargerCuisson, habiller, activer, personnage, ombreContact, poussiere, dessiner,
    exposition() { return courante ? courante.reglages.exposition : 0.9; },
    passesDebug: () => passes,
    maj(t) { if (courante && courante.poussiere) courante.poussiere.userData.maj(t); },
  };
}
