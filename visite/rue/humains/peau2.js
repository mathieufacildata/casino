// peau.js — materiaux cote page pour les personnages de /home/claude/humains (three 0.160).
// await chargerDetails('/chemin/tissus/') une fois, puis habiller(racine) pour chaque personnage charge.
//  - Peau : MeshPhysicalMaterial, lumiere enveloppante rougie (diffusion approchee), pores repetes
//  - Tissu_* : detail de tissage repete (material.userData.tissu / echelle / force, ecrits par fabrique.py)
//  - Cornee additive ; cils, sourcils, dentelle en fondu ; cheveux et barbes en alpha decoupe + alphaToCoverage
import * as THREE from 'three';
const details = {};
export const NOMS = ['toile', 'lin', 'drap', 'soie', 'satin', 'velours', 'feutre', 'coton', 'cuir', 'chevreau', 'tricot', 'paille', 'imprime', 'raye', 'pores'];
export async function chargerDetails(base, aniso = 8) {
  const L = new THREE.TextureLoader();
  await Promise.all(NOMS.map(async n => { try {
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
const MATIERES = { soie: { r: .34, env: 1.25, f: .5, an: .55, sh: .25, sr: .35 }, satin: { r: .27, env: 1.45, f: .4, an: .7, sh: .2, sr: .3 }, velours: { r: 1, env: .35, f: .8, sh: 1, sr: .35 }, drap: { r: .97, env: .45, f: 1.35, sh: .45, sr: .55 }, tricot: { r: 1, env: .4, f: 1.5, sh: .4, sr: .6 }, feutre: { r: 1, env: .4, f: 1.2, sh: .5, sr: .5 }, lin: { r: .84, env: .7, f: 1.9, sh: 0 }, coton: { r: .82, env: .75, f: 1.2, sh: 0 }, toile: { r: .9, env: .6, f: 1.8, sh: 0 }, paille: { r: .55, env: .9, f: 1.6, sh: 0 }, cuir: { r: .36, env: 1.1, f: 1, sh: 0 }, chevreau: { r: .5, env: .9, f: 1, sh: .1, sr: .4 } };
function matiere(m) {
  const q = MATIERES[m.userData.tissu]; if (!q) return m; let p = m; if ((q.sh || q.an) && !m.isMeshPhysicalMaterial) { p = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(p, m); p.name = m.name; p.userData = m.userData; }
  p.roughness = q.r; p.envMapIntensity = q.env; if (p.isMeshPhysicalMaterial) { p.sheen = q.sh; p.sheenRoughness = q.sr || .5; if (q.sh) p.sheenColor.copy(m.color).lerp(new THREE.Color(1, .97, .92), .45); p.anisotropy = q.an || 0; p.anisotropyRotation = Math.PI / 2; } return p;
}
export function habiller(racine, opts = {}) {
  const doublures = [];
  racine.traverse(m => {
    if (!m.isMesh) return;
    const src = m.material, n = src.name || '';
    if (n === 'Peau') {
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
      src.transparent = true; src.alphaTest = 0.12; src.depthWrite = true; src.side = THREE.DoubleSide; m.renderOrder = 1;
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
    for (const m of peaux) m.morphTargetInfluences[m.morphTargetDictionary.clignement] = Math.min(1, c + Math.max(0, -ly) * 0.8);
    for (const m of peaux) if ('sourire' in m.morphTargetDictionary) m.morphTargetInfluences[m.morphTargetDictionary.sourire] = so * (m.userData.enfant ? .35 : 1);
  } };
}
