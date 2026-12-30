// peau.js — materiaux cote page pour les personnages de /home/claude/humains (three 0.160).
// await chargerDetails('/chemin/tissus/') une fois, puis habiller(racine) pour chaque personnage charge.
//  - Peau : MeshPhysicalMaterial, lumiere enveloppante rougie (diffusion approchee), pores repetes
//  - Tissu_* : detail de tissage repete (material.userData.tissu / echelle / force, ecrits par fabrique.py)
//  - Cornee additive ; cils, sourcils, dentelle en fondu ; cheveux et barbes en alpha decoupe + alphaToCoverage
import * as THREE from 'three';
const details = {};
export const NOMS = ['toile', 'lin', 'drap', 'soie', 'satin', 'velours', 'feutre', 'coton', 'cuir', 'chevreau', 'tricot', 'paille', 'imprime', 'raye', 'pores', 'batiste'];
export async function chargerDetails(base, aniso = 8, noms = NOMS) {
  const L = new THREE.TextureLoader();
  await Promise.all(noms.map(async n => { try {
    const [c, m] = await Promise.all([L.loadAsync(base + n + '_c.jpg'), L.loadAsync(base + n + '_n.jpg')]);
    for (const t of [c, m]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; }
    c.colorSpace = THREE.SRGBColorSpace; details[n] = { c, m };
  } catch (e) { console.warn('tuile de tissu absente :', n); }
  }));
}
const enveloppe = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'vec3 irradiance = dotNL * directLight.color;',
  `vec3 irradiance = dotNL * directLight.color;
   #ifdef PEAU
     vec3 wrapP = vec3( 0.36, 0.16, 0.09 );
     vec3 nlP = clamp( ( dot( geometryNormal, directLight.direction ) + wrapP ) / ( 1.0 + wrapP ), 0.0, 1.0 );
     irradiance = mix( nlP * nlP, vec3( dotNL ), 0.4 ) * directLight.color;
   #endif`);
if (enveloppe === THREE.ShaderChunk.lights_physical_pars_fragment) console.error('peau.js : point d\'injection introuvable');
function detailler(mat, nom, echelle, force, peau) {
  const d = details[nom];
  mat.onBeforeCompile = sh => {
    if (peau) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', enveloppe).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = min( reflectedLight.directSpecular * 1.0, vec3( 0.30 ) );');
    if (!d) return;
    Object.assign(sh.uniforms, { dC: { value: d.c }, dN: { value: d.m }, dE: { value: echelle }, dF: { value: force } });
    sh.vertexShader = 'varying vec2 vDet;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vDet = uv;');
    sh.fragmentShader = 'varying vec2 vDet; uniform sampler2D dC, dN; uniform float dE, dF;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= texture2D( dC, vDet * dE ).rgb;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vDet ), s1 = dFdy( vDet );
          vec3 a1 = cross( q1, normal ), a0 = cross( normal, q0 ); vec3 T = a1 * s0.x + a0 * s1.x, B = a1 * s0.y + a0 * s1.y;
          float det = max( dot( T, T ), dot( B, B ) ); float sc = det == 0.0 ? 0.0 : inversesqrt( det );
          vec3 nD = texture2D( dN, vDet * dE ).xyz * 2.0 - 1.0; nD.xy *= dF;
          normal = normalize( T * sc * nD.x + B * sc * nD.y + normal * nD.z ); }`);
  };
  mat.customProgramCacheKey = () => (peau ? 'peau' : 'tissu') + (d ? 'D' : '') + (mat.anisotropy ? 'A' : '');
}
// poils : la normale vient du volume (tete, joue), pas de la carte : on ne l'inverse jamais au dos ; lumiere un peu traversante
function poilShader(mat) {
  mat.onBeforeCompile = sh => {
    const a = THREE.ShaderChunk.normal_fragment_begin, b = a.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0');
    if (a === b) console.error('peau.js : normale des poils, point d\'injection introuvable');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', b).replace('#include <lights_physical_pars_fragment>',
      THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'float nlW = clamp( ( dot( geometryNormal, directLight.direction ) + 0.35 ) / 1.35, 0.0, 1.0 ); vec3 irradiance = nlW * directLight.color;')).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular = min( reflectedLight.directSpecular * 0.30, vec3( 0.035 ) );');
  };
  mat.customProgramCacheKey = () => 'poil';
}
// ombre portee de la paupiere superieure : couleur de sommet assombrie vers le haut de chaque globe
function ombrePaupiere(m) {
  const P = m.geometry.attributes.position, n = P.count, c = new Float32Array(n * 3), R = { a: [1e9, -1e9], b: [1e9, -1e9] };
  for (let i = 0; i < n; i++) { const r = P.getX(i) > 0 ? R.a : R.b, y = P.getY(i); r[0] = Math.min(r[0], y); r[1] = Math.max(r[1], y); }
  for (let i = 0; i < n; i++) { const r = P.getX(i) > 0 ? R.a : R.b, t = (P.getY(i) - (r[0] + r[1]) / 2) / ((r[1] - r[0]) / 2), k = THREE.MathUtils.smoothstep(t, 0.14, 0.55), v = 1 - 0.45 * k; c[3 * i] = c[3 * i + 1] = c[3 * i + 2] = v; }
  m.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
}
// matieres (COORDINATION § 31) : la soie brille et file dans le sens de la trame, le lin est mat et grenu, la laine absorbe la lumiere et s'eclaire au bord
const MATIERES = { soie: { r: .46, env: .95, f: .7, an: .45, sh: .35, sr: .4 }, satin: { r: .43, env: .95, f: .6, an: .55, sh: .35, sr: .4 }, velours: { r: 1, env: .35, f: .8, sh: 1, sr: .35 }, drap: { r: .97, env: .45, f: 1.35, sh: .45, sr: .55 }, tricot: { r: 1, env: .4, f: 1.5, sh: .4, sr: .6 }, feutre: { r: 1, env: .4, f: 1.2, sh: .5, sr: .5 }, batiste: { r: .80, env: .7, f: 1, sh: .15, sr: .6 }, lin: { r: .84, env: .7, f: 1.9, sh: 0 }, coton: { r: .82, env: .75, f: 1.2, sh: 0 }, toile: { r: .9, env: .6, f: 1.8, sh: 0 }, paille: { r: .55, env: .9, f: 1.6, sh: 0 }, cuir: { r: .36, env: 1.1, f: 1, sh: 0 }, chevreau: { r: .5, env: .9, f: 1, sh: .1, sr: .4 } };
function matiere(m) {
  const q = MATIERES[m.userData.tissu]; if (!q) return m; let p = m; if ((q.sh || q.an) && !m.isMeshPhysicalMaterial) { p = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(p, m); p.name = m.name; p.userData = m.userData; }
  p.roughness = q.r; p.envMapIntensity = q.env; if (p.isMeshPhysicalMaterial) { p.sheen = q.sh; p.sheenRoughness = q.sr || .5; if (q.sh) p.sheenColor.copy(m.color).lerp(new THREE.Color(1, .97, .92), .45); p.anisotropy = q.an || 0; p.anisotropyRotation = Math.PI / 2; } return p;
}
// ---------- tetes MHR : peau a deux reflets, diffusion par couleur, oreilles et narines translucides ; oeil refracte ; poils en geometrie
const RD = 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', RDd = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
function peauM(src) {
  const p = new THREE.MeshPhysicalMaterial({ name: 'PeauM', map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap || src.metalnessMap, metalness: 0, roughness: 1, vertexColors: src.vertexColors, specularIntensity: .7, envMapIntensity: .8 }); p.normalScale.copy(src.normalScale);
  p.onBeforeCompile = sh => {
    const P = THREE.ShaderChunk.lights_physical_pars_fragment; if (!P.includes(RD) || !P.includes(RDd)) console.error('peau.js : lumiere directe introuvable');
    sh.fragmentShader = 'vec3 nDoux; float epais; float creux;\n' + sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', P.replace(RD, `
        { PhysicalMaterial m2 = material; m2.roughness = max( .16, material.roughness * .62 ); irradiance *= creux;
          reflectedLight.directSpecular += irradiance * ( .78 * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) + .22 * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, m2 ) ); }`).replace(RDd, `
        vec3 w = vec3( .34, .13, .07 ), d3 = vec3( dot( normalize( mix( geometryNormal, nDoux, .75 ) ), directLight.direction ), dot( normalize( mix( geometryNormal, nDoux, .4 ) ), directLight.direction ), dot( normalize( mix( geometryNormal, nDoux, .2 ) ), directLight.direction ) );
        vec3 nl = clamp( ( d3 + w ) / ( ( 1. + w ) * ( 1. + w ) ) * ( 1. + w * .55 ), 0., 1. );
        reflectedLight.directDiffuse += nl * directLight.color * BRDF_Lambert( material.diffuseColor );
        float tb = clamp( ( .25 - dot( nDoux, directLight.direction ) ) / 1.25, 0., 1. ); reflectedLight.directDiffuse += directLight.color * tb * tb * exp( - epais * vec3( 1.5, 5.2, 8.5 ) ) * vec3( .42, .176, .126 ) * RECIPROCAL_PI * 2.;`))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n nDoux = nonPerturbedNormal; { vec4 tO = texture2D( roughnessMap, vRoughnessMapUv ); epais = tO.b * 5.; creux = tO.r * tO.r; }');
  }; p.customProgramCacheKey = () => 'peauM'; return p;
}
function oeilM(src) {
  const p = new THREE.MeshPhysicalMaterial({ name: 'OeilM', map: src.map, roughness: .42, metalness: 0, vertexColors: src.vertexColors, clearcoat: 1, clearcoatRoughness: .04, specularIntensity: .25, envMapIntensity: .7 });
  p.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 uvO = vMapUv; vec3 vN = normalize( vNormal ), vV = normalize( vViewPosition ); { vec2 c = ( uvO - .5 ) * 2.; float r = length( c ) / .385;
        if ( r < 1.05 && uvO.y < .97 ) { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( uvO ), s1 = dFdy( uvO ); vec3 a1 = cross( q1, vN ), a0 = cross( vN, q0 ); vec3 T = normalize( a1 * s0.x + a0 * s1.x ), B = normalize( a1 * s0.y + a0 * s1.y ); float si = sign( dot( cross( q0, q1 ), vN ) ); T *= si; B *= si;
          vec3 R = refract( - vV, vN, 1. / 1.35 ); float h = .17 * ( 1. - r * r * .86 ); vec3 d = R * h / max( .25, - dot( R, vN ) ); uvO += .5 * vec2( dot( d, T ), dot( d, B ) ) * smoothstep( 1.05, .85, r ); } }
      diffuseColor *= texture2D( map, uvO );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 rf = reflect( - vV, vN ), dl = normalize( vec3( -.38, .50, .78 ) ), rt = normalize( cross( vec3( 0., 1., 0. ), dl ) ), up = cross( dl, rt ); float x = abs( dot( rf, rt ) ), y = abs( dot( rf, up ) ); totalEmissiveRadiance += vec3( 1., .97, .93 ) * smoothstep( .15, .10, x ) * smoothstep( .21, .15, y ) * step( 0., dot( rf, dl ) ) * vColor.r * .75; }`); };
  p.customProgramCacheKey = () => 'oeilM'; return p;
}
// chevelure en volume : reflets etires en travers des meches (deux lobes decales), le fil suit la longueur (v)
function mechesM(src) {
  const p = new THREE.MeshStandardMaterial({ name: 'Volume_Meches', map: src.map, normalMap: src.normalMap, roughness: .55, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .55 }); p.normalScale.copy(src.normalScale);
  p.onBeforeCompile = sh => { const P = THREE.ShaderChunk.lights_physical_pars_fragment;
    sh.fragmentShader = 'vec3 filT; float filB;\n' + sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', P.replace(RD, `{ vec3 hv = normalize( directLight.direction + geometryViewDir ); float a = dot( normalize( filT + geometryNormal * ( -.10 + filB ) ), hv ), b = dot( normalize( filT + geometryNormal * ( .12 + filB ) ), hv ); float sa = sqrt( max( 0., 1. - a * a ) ), sb = sqrt( max( 0., 1. - b * b ) ), wn = clamp( dotNL * 1.4 + .12, 0., 1. ); reflectedLight.directSpecular += directLight.color * wn * ( pow( sa, 120. ) * .055 + pow( sb, 26. ) * material.diffuseColor * .55 ); }`).replace(RDd, `reflectedLight.directDiffuse += clamp( ( dot( geometryNormal, directLight.direction ) + .28 ) / 1.28, 0., 1. ) * directLight.color * BRDF_Lambert( material.diffuseColor );`))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vNormalMapUv ), s1 = dFdy( vNormalMapUv ); vec3 a1 = cross( q1, normal ), a0 = cross( normal, q0 ); vec3 bt = a1 * s0.y + a0 * s1.y; filT = normalize( bt + 1e-6 ); filB = ( texture2D( normalMap, vNormalMapUv ).x - .5 ) * .5; }`); };
  p.customProgramCacheKey = () => 'mechesM'; return p;
}
// une copie de matiere (salle de bal, lieux eclaires a part) garde ses nuanceurs : sans cela la peau et les etoffes redeviennent du plastique
const fidele = m => { m.clone = function () { const n = Object.getPrototypeOf(this).clone.call(this); n.onBeforeCompile = this.onBeforeCompile; n.customProgramCacheKey = this.customProgramCacheKey; if (this.defines) n.defines = { ...n.defines, ...this.defines }; return fidele(n); }; return m; };
export function rendreFidele(racine) { racine.traverse(o => { if (o.isMesh) fidele(o.material); }); }
// objet tenu a la main (os « accessoire », enfant de la main) : il pend d'aplomb, avec un leger balancement qui suit le pas
export function tenirObjets(racine) {
  let b = null, inv = null; racine.traverse(o => { if (o.isSkinnedMesh && !inv) { const i = o.skeleton.bones.findIndex(q => q.name === 'accessoire'); if (i >= 0) { b = o.skeleton.bones[i]; inv = o.skeleton.boneInverses[i]; } } }); if (!b || b.userData.tenu) return; b.userData.tenu = true;
  const p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), h = new THREE.Vector3(), q = new THREE.Quaternion(), qR = new THREE.Quaternion(), qr = new THREE.Quaternion(), e = new THREE.Euler(), bassin = racine.getObjectByName('pelvis'); inv.clone().invert().decompose(p, qr, s); s.set(1, 1, 1); let bal = 0;
  b.updateMatrixWorld = function () { this.matrixWorldNeedsUpdate = false; p.copy(this.position).applyMatrix4(this.parent.matrixWorld); racine.getWorldQuaternion(qR); if (bassin) { h.setFromMatrixPosition(bassin.matrixWorld).sub(p).applyQuaternion(q.copy(qR).invert()); bal += (THREE.MathUtils.clamp(h.z * .55, -.22, .22) - bal) * .25; } racine.getWorldScale(s); this.matrixWorld.compose(p, q.copy(qR).multiply(_qt.setFromEuler(e.set(bal, 0, .05))).multiply(qr), s); };
}
const _qt = new THREE.Quaternion();
export function habiller(racine, opts = {}) {
  tenirObjets(racine);
  const doublures = [];
  racine.traverse(m => {
    if (!m.isMesh) return;
    const src = m.material, n = src.name || '';
    if (n.startsWith('PeauM')) { m.material = peauM(src); }
    else if (n.startsWith('Volume_Meches')) { m.material = mechesM(src); }
    else if (n === 'OeilM') { m.material = oeilM(src); m.castShadow = false; }
    else if (n === 'Poil3D') { src.side = THREE.DoubleSide; src.roughness = .62; src.envMapIntensity = .4; src.metalness = 0; m.castShadow = false; }
    else if (n === 'Peau') {
      const p = new THREE.MeshPhysicalMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalness: 0, roughness: 1.0,
        vertexColors: src.vertexColors, sheen: 0.18, sheenRoughness: 0.5, sheenColor: new THREE.Color(1.0, 0.66, 0.55), specularIntensity: 0.55 });
      p.name = 'Peau'; if (src.normalScale) p.normalScale.copy(src.normalScale); p.defines.PEAU = '';
      detailler(p, 'pores', opts.pores || 26, 0.45, true); m.material = p;
    } else if (n === 'Cornee') {
      m.material = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.03, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 0.55 });
      m.material.name = 'Cornee'; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 4;
    } else if (n === 'Oeil') {
      src.roughness = 0.35; src.envMapIntensity = 0.3; src.color.setScalar(0.95); ombrePaupiere(m); src.vertexColors = true; src.needsUpdate = true;
    } else if (n === 'Poil_Cils' || n === 'Poil_Sourcils' || n === 'Poil_Lisiere') {
      src.transparent = true; src.alphaTest = 0.02; src.depthWrite = false; src.side = THREE.DoubleSide; src.roughness = 0.7; m.castShadow = false; m.renderOrder = 1; poilShader(src);
    } else if (n.startsWith('Pileux_')) {      // barbe, moustache : volume plein, bord fondu ; jamais de seuil visible
      src.transparent = true; src.alphaTest = 0; src.depthWrite = true; src.side = THREE.DoubleSide; src.roughness = 0.62; src.envMapIntensity = 0.5; m.castShadow = false; m.receiveShadow = false; m.renderOrder = n.endsWith('Moustache') ? 3 : 2; poilShader(src); if (src.map) src.map.anisotropy = 8;
    } else if (n.startsWith('Dentelle')) {
      src.transparent = false; src.alphaTest = 0.4; src.alphaToCoverage = true; src.depthWrite = true; src.side = THREE.DoubleSide;
    } else if (n.startsWith('Poil_')) {
      src.transparent = false; src.alphaTest = n === 'Poil_Barbe' ? 0.16 : 0.30; src.alphaToCoverage = true; src.side = THREE.DoubleSide; src.roughness = 0.7; src.envMapIntensity = 0.35; src.depthWrite = true;
      if (src.map) src.map.anisotropy = 8;
      poilShader(src); m.receiveShadow = false;      // pas d'ombre dure entre les meches
      if (opts.doux !== false) {      // seconde passe fondue : supprime l'escalier de l'alpha decoupe au bord des meches
        src.alphaTest = 0.5; const d = src.clone(); d.name = 'Fondu'; d.transparent = true; d.alphaToCoverage = false; d.alphaTest = 0.03; d.depthWrite = false; poilShader(d); doublures.push([m, d]);
      }
    } else if (src.userData.tissu) {
      const t = matiere(src), q = MATIERES[src.userData.tissu]; m.material = t; t.side = THREE.DoubleSide; t.shadowSide = THREE.DoubleSide; detailler(t, src.userData.tissu, src.userData.echelle, src.userData.force * (q ? q.f : 1), false);
    }
  });
  for (const [m, mat] of doublures) {
    const f = new THREE.SkinnedMesh(m.geometry, mat); f.name = m.name + '_fondu'; f.bind(m.skeleton, m.bindMatrix); f.position.copy(m.position); f.quaternion.copy(m.quaternion); f.scale.copy(m.scale);
    f.renderOrder = 1; f.castShadow = false; f.receiveShadow = m.receiveShadow; f.frustumCulled = m.frustumCulled; m.parent.add(f);
  }
}

// adapterClip(clip, racine, hancheClip) : applique un clip des fichiers animations_*.glb existants a un nouveau personnage.
// Memes noms d'os ; on retire les pistes de position (sauf Root/pelvis) pour garder les proportions de chacun, et on met la hauteur de bassin a l'echelle.
export function adapterClip(clip, racine, hancheClip) {
  const bassin = racine.getObjectByName('pelvis'), h = bassin.position.length(), pistes = [];
  for (const t of clip.tracks) {
    const [os, prop] = [t.name.slice(0, t.name.lastIndexOf('.')), t.name.slice(t.name.lastIndexOf('.') + 1)];
    if (prop === 'quaternion') { pistes.push(t); continue; }
    if (prop === 'position' && (os === 'pelvis' || os === 'Root')) { const c = t.clone(), q = h / hancheClip; for (let i = 0; i < c.values.length; i++) c.values[i] *= q; pistes.push(c); }
  }
  return new THREE.AnimationClip(clip.name, clip.duration, pistes);
}

// animerVisage(racine) -> { maj(dt, cible) } : clignements et petits mouvements du regard. A appeler APRES mixer.update(dt).
// cible (THREE.Vector3 monde, facultatif) : le personnage la regarde si elle est devant lui, a moins de 5 m.
export function animerVisage(racine, graine = Math.random()) {
  const peaux = [], yeux = [], q0 = [], tete = racine.getObjectByName('head'); racine.traverse(o => { if (o.morphTargetDictionary && 'clignement' in o.morphTargetDictionary) peaux.push(o); });
  { const b = racine.getObjectByName('head'); if (b) { racine.updateMatrixWorld(true); const v0 = new THREE.Vector3(); b.getWorldPosition(v0); racine.worldToLocal(v0); if (v0.y < 1.28) peaux.forEach(m => { m.userData.enfant = true; }); } }
  const suivent = []; racine.traverse(o => { if (o.morphTargetDictionary && 'sourire' in o.morphTargetDictionary && !('clignement' in o.morphTargetDictionary)) suivent.push(o); });      // barbe et moustache suivent la bouche
  for (const n of ['oeil_l', 'oeil_r']) { const b = racine.getObjectByName(n); if (b) { yeux.push(b); q0.push(b.quaternion.clone()); } }
  let so = 0, sc = .3, tso = 1; let t = 0, tc = 1 + 4 * graine, ts = graine, lx = 0, ly = 0, cx = 0, cy = 0, sx = 0, sy = 0; const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  return { maj(dt, cible) {
    t += dt; let c = 0; const d = t - tc;
    if (d > 0) { c = d < 0.07 ? d / 0.07 : d < 0.11 ? 1 : 1 - (d - 0.11) / 0.13; if (d > 0.24) { c = 0; tc = t + (Math.random() < 0.15 ? 0.12 : 2.2 + 3.8 * Math.random()); } }
    c = THREE.MathUtils.smoothstep(c, 0, 1);
    if (t > ts) { ts = t + 0.6 + 2.6 * Math.random(); sx = (Math.random() - 0.5) * 0.30; sy = (Math.random() - 0.5) * 0.10; }
    if (t > tso) { tso = t + 3 + 5 * Math.random(); sc = Math.random() < .55 ? .15 + .25 * Math.random() : .55 + .45 * Math.random(); } so += (sc - so) * (1 - Math.exp(-dt * 1.6));      // le visage n'est jamais fige : un sourire vient et repart
    let gx = sx, gy = sy;
    if (cible && yeux.length) { v.copy(cible); yeux[0].parent.worldToLocal(v); v.sub(yeux[0].position); const r = v.length(), u = v.clone().applyQuaternion(q0[0].clone().invert()); if (r < 5 && u.y > 0.8 * r) { gx = THREE.MathUtils.clamp(-Math.atan2(u.x, u.y), -0.45, 0.45) + sx * 0.25; gy = THREE.MathUtils.clamp(Math.atan2(u.z, u.y), -0.3, 0.3) + sy * 0.25; } }
    const k = 1 - Math.exp(-dt * 28); lx += (gx - lx) * k; ly += (gy - ly) * k;
    yeux.forEach((b, i) => { e.set(ly, 0, lx); b.quaternion.copy(q0[i]).multiply(q.setFromEuler(e)); });
    for (const m of peaux) { const D = m.morphTargetDictionary, I = m.morphTargetInfluences, f = (n, v) => { if (n in D) I[D[n]] = THREE.MathUtils.clamp(v, 0, 1); }, der = (a, b) => .5 * Math.sin(t * a + b) + .5 * Math.sin(t * a * 1.7 + b * 2.3);
      if ('regard_bas' in D) { I[D.clignement] = c; f('regard_bas', -ly * 2.2 * (1 - c)); f('regard_haut', ly * 2.2 * (1 - c)); f('sourcils', .10 + .14 * der(.31, 1) + Math.max(0, ly) * .8 + .25 * Math.max(0, so - .6)); f('plisse', .06 + .10 * der(.19, 2)); f('pince', Math.max(0, .22 * der(.17, 5)) * (1 - so)); f('bouche', Math.max(0, .05 + .06 * Math.sin(t * 1.55)) + .10 * Math.max(0, so - .5)); }
      else I[D.clignement] = Math.min(1, c + Math.max(0, -ly) * 0.8); }
    for (const m of peaux) if ('sourire' in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary.sourire] = so * (m.userData.enfant ? .35 : 1);
    if (suivent.length && peaux[0]) for (const m of suivent) for (const n in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary[n]] = peaux[0].morphTargetInfluences[peaux[0].morphTargetDictionary[n]] || 0;
  } };
}
