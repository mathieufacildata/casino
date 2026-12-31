// Parc du casino vers 1900 (lot « paysage », V3) : terrain, mobilier, kiosque, arbres et sous-bois de models/paysage/.
//  - parc.glb (géométrie seule, meshopt), textures WebP en deux jeux (normal, tel), placement.json (7 128 plantes et objets instanciés) ;
//  - trois niveaux de détail, tri par le champ de vision, ombres portées dessinées à part avec les modèles légers ;
//  - lumière et ciel réglés d'après l'heure, la météo et le soleil réels fournis par la page : voir regler() et ciel-parc.js.
// Certitude : kiosque (forme), becs de gaz, bancs, grands pins, bordures ATTESTÉS (Trutat 1899) ; place de chaque arbre, allées, massifs, position du kiosque : ÉVOCATION.
// Matières photographiques : Poly Haven et ambientCG, CC0 1.0. Décodeur meshopt : MIT. Si placement.json manque, la fonction renvoie null (décor d'origine).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { choisirQualite } from './rendu.js?v=12311407';
import { creerCiel } from './ciel-parc.js?v=12311407';
import { creerFeuilles, GLSL_CEL, GLSL_FONDU, GLSL_BRUIT } from './feuilles3d.js?v=12311407';

const NIVEAU = choisirQualite(new URLSearchParams(location.search));
const REG = {
  bas: { jeu: 'tel', feuilles: { budget: 12000, rayon: 3, fin: false }, lod: [7, 26], petits: [3.5, 17], sol: 18, ombre: 1024, portee: 34, bloqueurs: 4, taps: 6, relief: false, ciel: 512, cadence: 4, aniso: 2 },
  moyen: { jeu: 'tel', feuilles: { budget: 40000, rayon: 5, fin: false }, lod: [12, 42], petits: [6, 30], sol: 22, ombre: 1536, portee: 42, bloqueurs: 5, taps: 10, relief: false, ciel: 768, cadence: 3, aniso: 4 },
  haut: { jeu: 'normal', feuilles: { budget: 130000, rayon: 8, fin: true }, lod: [16, 56], petits: [9, 42], sol: 28, ombre: 2048, portee: 52, bloqueurs: 8, taps: 22, relief: true, ciel: 1024, cadence: 2, aniso: 8 },
  film: { jeu: 'normal', feuilles: { budget: 600000, rayon: 12, fin: true }, lod: [28, 90], petits: [16, 60], sol: 34, ombre: 4096, portee: 60, bloqueurs: 12, taps: 24, relief: true, ciel: 1024, cadence: 1, aniso: 16 },
}[NIVEAU];
// --- Ombres à pénombre vraie : le bord s'élargit avec la distance entre la branche et le sol (diamètre apparent du soleil, adouci). C'est ce qui
// supprime les rayures dures de l'allée. Remplace le filtre de three.js pour les matériaux compilés ensuite.
const PROF = 420, PEN = (PROF * 0.016 / (2 * REG.portee)).toFixed(5);
if (!THREE.ShaderChunk.shadowmap_pars_fragment.includes('ombreDouce')) THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(', `float ombreDouce(sampler2D m, vec2 taille, vec3 c) {
    float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), bl = 0.0, nb = 0.0, px = 1.0 / taille.x, rq = max(${PEN} * 0.055, 2.5 * px);
    for (int i = 0; i < ${REG.bloqueurs}; i++) { float r = sqrt((float(i) + 0.5) / ${REG.bloqueurs}.0), t = float(i) * 2.399963 + a; float z = unpackRGBAToDepth(texture2D(m, c.xy + rq * r * vec2(cos(t), sin(t)))); if (z < c.z) { bl += z; nb += 1.0; } }
    if (nb < 0.5) return 1.0; float w = clamp((c.z - bl / nb) * ${PEN}, 1.3 * px, ${PEN} * 0.09), s = 0.0;
    for (int i = 0; i < ${REG.taps}; i++) { float r = sqrt((float(i) + 0.5) / ${REG.taps}.0), t = float(i) * 2.399963 + a; s += texture2DCompare(m, c.xy + w * r * vec2(cos(t), sin(t)), c.z); }
    return s / ${REG.taps}.0;
  }
  float getShadow(`).replace('#if defined( SHADOWMAP_TYPE_PCF )', '#if defined( SHADOWMAP_TYPE_PCF_SOFT )\n shadow = ombreDouce(shadowMap, shadowMapSize, shadowCoord.xyz);\n #elif defined( SHADOWMAP_TYPE_PCF )');
// Tons : AgX un peu plus contrasté (même courbe que la vue de référence). N'agit que dehors : les salles gardent leurs propres tons.
if (!THREE.ShaderChunk.tonemapping_pars_fragment.includes('l_ = dot')) THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('color = agxDefaultContrastApprox( color );', 'color = agxDefaultContrastApprox( color );\n { color = pow(max(color, 0.0), vec3(1.2)); float l_ = dot(color, vec3(0.2126, 0.7152, 0.0722)); color = l_ + 1.2 * (color - l_); }');

const SAISON = (m) => ([12, 1, 2, 3].includes(m) ? 'hiver' : m <= 5 ? 'printemps' : m <= 9 ? 'ete' : 'automne'), ss = THREE.MathUtils.smoothstep;
const V3 = THREE.Vector3;

export async function loadLandscape(base = 'models/paysage/', renderer = null) {
  let P; try { const r = await fetch(base + 'placement.json'); if (!r.ok) return null; P = await r.json(); } catch { return null; }
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), get = (f) => new Promise((res) => loader.load(base + f, res, undefined, () => res(null)));
  const [G, L, O, CL] = await Promise.all([get('parc.glb'), get('lointains.glb'), get('observatoire.glb'), get('casino_loin.glb')]); if (!G) return null;
  const root = new THREE.Group(); root.name = 'Paysage'; root.add(G.scene); [L, O].forEach((x) => x && root.add(x.scene));
  // Normales du terrain en flottants : elles arrivent en octets compressés, et computeVertexNormals() (module Ville d'Hiver) réécrit dans ce même tableau, qui
  // déborde ; le sol se croyait alors à l'ombre par grands polygones bruns, et quelques normales nulles donnaient des pixels invalides.
  G.scene.traverse((o) => { if (!o.isMesh || !(o.name === 'Terrain' || (o.parent && o.parent.name === 'Terrain'))) return; const N = o.geometry.attributes.normal; if (!N || N.array instanceof Float32Array) return; const F = new Float32Array(N.count * 3); for (let i = 0; i < N.count; i++) { F[i * 3] = N.getX(i); F[i * 3 + 1] = N.getY(i); F[i * 3 + 2] = N.getZ(i); } o.geometry.setAttribute('normal', new THREE.BufferAttribute(F, 3)); });
  const mats = {}; root.traverse((o) => { if (o.isMesh) { const k = o.material.name; if (mats[k]) o.material = mats[k]; else mats[k] = o.material; } });

  // ---------------------------------------------------------------- textures
  const tl = new THREE.TextureLoader(), jeu = base + REG.jeu + '/', T = (f, srgb, rep = true) => { const t = tl.load(jeu + f + '.webp'); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = REG.aniso; return t; };
  const cartes = { Ecorce_pin: ['ecorce_pin_col', 'ecorce_pin_nrm', 1.8], Ecorce_chene: ['ecorce_chene_col', REG.relief && 'ecorce_chene_nrm', 1.2], Haie: ['haie_col', REG.relief && 'haie_nrm', 1], Racine: ['ecorce_pin_col', REG.relief && 'ecorce_pin_nrm', 1.2], Litiere: ['litiere'], Pomme_pin: ['pomme_pin_col'],
    Chaussee: ['sable_col', 'sable_nrm', 1.2], Trottoir: ['sable_col'], Bordure_pierre: ['dallage'], Bordurette: ['dallage'], Pierre: ['dallage'], Bandes: ['bandes'], Tuile: ['tuile_col'], Zinc: ['zinc'], Bois_peint: ['bois_peint'], Bois_banc: ['bois_peint'], Bois_kiosque: ['bois_peint'], Treillage: ['treillage_col'], Claustra: ['claustra'], Canopee: ['canopee_col'], Bois_plancher: ['bois_peint'], Decor: ['decor'] };
  const memo = {}, C = (f, srgb) => memo[f + srgb] || (memo[f + srgb] = T(f, srgb));
  Object.entries(cartes).forEach(([n, [c, r, k]]) => { const m = mats[n]; if (!m) return; m.map = C(c, true); if (r) { m.normalMap = C(r, false); m.normalScale = new THREE.Vector2(k, k); } });

  // ---------------------------------------------------------------- feuillages : vent, lumière traversante, bords nets de près et tramés de loin
  const uni = { uTime: { value: 0 }, uWind: { value: 0.2 }, uSunDirV: { value: new V3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0, 0, 0) }, uR3d: { value: 0 } };
  const alphaNet = (sh, res) => { sh.fragmentShader = 'float aCouv = 1.0;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', `
        { vec2 dx = dFdx(vMapUv * ${res}.0), dy = dFdy(vMapUv * ${res}.0); float ml = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))), a0 = diffuseColor.a, net = clamp((a0 - 0.4) / max(fwidth(a0), 0.0001) + 0.5, 0.0, 1.0);
          float tr = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
          diffuseColor.a = clamp(mix(net, a0 * 1.12 + tr * 0.3 * step(0.05, a0), clamp(ml - 0.3, 0.0, 1.0)), 0.0, 1.0); if (diffuseColor.a < 0.1) discard; aCouv = diffuseColor.a; }`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = aCouv;'); };
  const feuille = (m, res, trans, brillant, rameaux = false) => { m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = 'attribute vec4 _wind;\nuniform float uTime;\nuniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float wph = _wind.w * 6.283;
        #ifdef USE_INSTANCING
          wph += (instanceMatrix[3].x + instanceMatrix[3].z) * 0.37;
        #endif
        float wsway = _wind.x * (sin(uTime * 0.9 + wph) * 0.5 + sin(uTime * 1.7 + wph * 1.3) * 0.25) * uWind * 0.35, wflex = _wind.y * sin(uTime * 2.3 + wph * 2.0) * uWind * 0.12, wflut = _wind.z * sin(uTime * 7.0 + wph * 5.0 + position.y * 3.0) * uWind * 0.03;
        transformed += vec3(wsway + wflex + wflut, wflut * 0.5, (wsway + wflex) * 0.6 + wflut);`);
    if (!res) return; alphaNet(sh, res);
    if (rameaux) sh.fragmentShader = `uniform float uR3d;\n${GLSL_CEL}\n${GLSL_BRUIT}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n if (uR3d > 0.0 && aRameau(vMapUv)) { ${GLSL_FONDU} if (ign3d >= loin3d) discard; }`);
    sh.fragmentShader = 'uniform vec3 uSunDirV;\nuniform vec3 uSunCol;\n' + sh.fragmentShader.replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        { float ao_ = dot(vColor.rgb, vec3(0.333)), omb_ = clamp(dot(reflectedLight.directDiffuse, vec3(1.0)) * 4.0, 0.0, 1.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * ${trans.toFixed(2)} * pow(max(dot(-normal, uSunDirV), 0.0), 1.5) * mix(0.35, 1.0, omb_);
          reflectedLight.directSpecular *= ${brillant.toFixed(2)}; reflectedLight.indirectDiffuse *= mix(0.5, 1.0, smoothstep(0.4, 0.85, ao_)); reflectedLight.indirectSpecular *= ${(brillant * 0.6).toFixed(2)}; }`);
  }; m.customProgramCacheKey = () => 'parc-g' + res + trans + brillant + rameaux; };
  const decoupe = (m, seuil) => { m.transparent = false; m.alphaToCoverage = true; m.alphaTest = seuil; m.side = m.shadowSide = THREE.DoubleSide; };
  if (mats.Feuillage) { const m = mats.Feuillage; decoupe(m, 0.6); m.color.set(0xffecca); m.roughness = 0.85; if (REG.relief) { m.normalMap = C('feuillage_nrm', false); m.normalScale = new THREE.Vector2(0.8, 0.8); } feuille(m, REG.jeu === 'tel' ? 1024 : 2048, 0.35, 0.06, true); }
  if (mats.Plantes) { const m = mats.Plantes; decoupe(m, 0.45); m.roughness = 1; feuille(m, REG.jeu === 'tel' ? 512 : 1024, 0.5, 0.0); }       // aucun reflet : c'est lui qui donnait l'air de plastique
  ['Ecorce_pin', 'Ecorce_chene', 'Agave', 'Haie'].forEach((n) => mats[n] && feuille(mats[n], 0, 0, 0));
  if (mats.Pomme_pin) { mats.Pomme_pin.color.setRGB(0.75, 0.62, 0.5); mats.Pomme_pin.roughness = 1; }
  if (mats.Litiere) { const m = mats.Litiere; decoupe(m, 0.4); m.onBeforeCompile = (sh) => alphaNet(sh, 1024); m.customProgramCacheKey = () => 'parc-litiere'; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; }
  ['Treillage', 'Claustra', 'Decor'].forEach((n) => { if (mats[n]) { mats[n].alphaTest = 0.45; mats[n].transparent = false; mats[n].side = n === 'Decor' ? THREE.FrontSide : THREE.DoubleSide; } });

  // Bois et enduits peints : salissure au pied, coulures et légères inégalités, pour qu'ils ne paraissent pas neufs.
  { const uB = { tBr: { value: T('sol_bruit', false) } }; ['Peint', 'Bois_kiosque', 'Decor'].forEach((n) => { const m = mats[n]; if (!m) return; m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uB); sh.vertexShader = 'varying vec3 vWq;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vWq = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vWq = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`); sh.fragmentShader = 'varying vec3 vWq; uniform sampler2D tBr;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 h = vec2(vWq.x + vWq.z * 0.7, vWq.y); float a = texture2D(tBr, h * vec2(0.9, 0.12)).r, b = texture2D(tBr, h * 0.37 + 0.3).r, c = texture2D(tBr, h * 2.3).r; diffuseColor.rgb *= 0.72 + 0.3 * a + 0.22 * b + 0.12 * c; }`); }; m.customProgramCacheKey = () => 'parc-peint'; }); }

  // ---------------------------------------------------------------- sol : quatre matières photographiées, réparties par un masque
  { const E = P.sol.emprise, K = P.sol.couches, ord = ['sable', 'aiguilles', 'pelouse', 'allee'], sT = (f, s, r) => { const t = T(f, s, r); t.flipY = true; return t; }, nom = (f) => f.replace(/\.\w+$/, ''), R = REG.relief;
    const U = { tMask: { value: sT('sol_masque', false, false) }, tMacro: { value: sT('sol_macro', false, false) }, tBruit: { value: sT('sol_bruit', false) }, uExt: { value: new V3(E.x0, E.y0, E.taille) }, uMet: { value: new THREE.Vector4(...ord.map((k) => K[k].metres)) } }; if (R) U.tMacroN = { value: sT('sol_macro_nrm', false, false) };
    ord.forEach((k, i) => { U['tC' + i] = { value: sT(nom(K[k].col), true) }; if (R) U['tN' + i] = { value: sT(nom(K[k].nrm), false) }; });
    ['Sol_sable', 'Pelouse'].forEach((n) => { const m = mats[n]; if (!m) return; m.map = m.normalMap = null; m.vertexColors = false; m.color.set(0xffffff); m.roughness = 0.95; m.metalness = 0; m.userData.sol = true;
      m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = `varying vec3 vWp; uniform sampler2D tMask, tMacro, tBruit, tC0, tC1, tC2, tC3${R ? ', tMacroN, tN0, tN1, tN2, tN3' : ''}; uniform vec3 uExt; uniform vec4 uMet; vec3 solNrm;
          vec4 couche(sampler2D t, vec2 p, float met, float nz) { vec2 a = p / met, q = a * 0.31; q = vec2(q.x * 0.4536 - q.y * 0.8912, q.x * 0.8912 + q.y * 0.4536) + vec2(0.37, 0.71); return mix(texture2D(t, a), texture2D(t, q), clamp((nz - 0.35) / 0.4, 0.0, 1.0) * 0.4); }
          ` + sh.fragmentShader.replace('#include <map_fragment>', `
          vec2 sp = vec2(vWp.x, -vWp.z), mu = (sp - uExt.xy) / uExt.z, bd = min(mu, 1.0 - mu); float dans = smoothstep(0.0, 0.03, min(bd.x, bd.y)), nz = texture2D(tBruit, sp / ${P.sol.bruit.metres.toFixed(1)}).r;
          vec3 mk = mix(vec3(0.0, 0.8, 0.0), texture2D(tMask, mu).rgb, dans); mk.g = max(mk.g, max(smoothstep(150.0, 175.0, vWp.z), smoothstep(100.0, 125.0, abs(vWp.x))) * (1.0 - mk.r) * 0.85); // sous-bois : litière
          vec3 c0 = couche(tC0, sp, uMet.x, nz).rgb, c1 = couche(tC1, sp, uMet.y, nz).rgb, c2 = couche(tC2, sp, uMet.z, nz).rgb, c3 = couche(tC3, sp, uMet.w, nz).rgb;
          c0 *= vec3(0.80, 0.74, 0.66); c2 *= vec3(1.08, 1.0, 0.72); float wl = smoothstep(0.36, 0.64, mk.g + (nz - 0.5) * 0.25), wp = smoothstep(0.42, 0.58, mk.b + (dot(c2, vec3(0.2126, 0.7152, 0.0722)) - 0.5) * 0.12), wa = smoothstep(0.44, 0.56, mk.r + (nz - 0.5) * 0.03);
          vec3 sc = mix(mix(mix(c0, c1, wl), c2, wp), c3, wa) * mix(vec3(1.0), texture2D(tMacro, mu).rgb * 2.0, dans); diffuseColor.rgb *= mix(vec3(dot(sc, vec3(0.2126, 0.7152, 0.0722))), sc, 0.92) * 0.96;
          ${R ? `vec3 nd = mix(mix(mix(texture2D(tN0, sp / uMet.x).xyz, texture2D(tN1, sp / uMet.y).xyz, wl), texture2D(tN2, sp / uMet.z).xyz, wp), texture2D(tN3, sp / uMet.w).xyz, wa) * 2.0 - 1.0, nm = mix(vec3(0.0, 0.0, 1.0), texture2D(tMacroN, mu).xyz * 2.0 - 1.0, dans); solNrm = vec3(nd.xy * 0.8 + nm.xy * 0.9, nd.z + nm.z);` : ''}`)
            .replace('#include <normal_fragment_maps>', R ? '{ if (!(dot(normal, normal) > 0.5)) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 gw = normalize((vec4(normal, 0.0) * viewMatrix).xyz), nb = normalize(vec3(solNrm.x + gw.x, solNrm.y - gw.z, solNrm.z + gw.y - 1.0)); if (!(dot(nb, nb) > 0.5)) nb = vec3(0.0, 0.0, 1.0); normal = normalize((viewMatrix * vec4(nb.x, nb.z, -nb.y, 0.0)).xyz); }' : ''); };
      m.customProgramCacheKey = () => 'parc-sol' + R; }); }

  // ---------------------------------------------------------------- objets en place
  const lib = {}; G.scene.traverse((o) => { if (/_LOD[012]$/.test(o.name)) { const a = []; o.traverse((c) => { if (c.isMesh) a.push(c); }); lib[o.name] = a; } });
  // Branches nues des tamaris et rosiers : teinte d'atelier trop orangée, ramenée au brun gris.
  Object.entries(lib).forEach(([n, a]) => { if (/^(Tamaris|Rosier|Arbuste)/.test(n)) a.forEach((c) => { const q = c.geometry.attributes.color; if (!q || c.userData.gris) return; c.userData.gris = true; const k = /Ecorce/.test(c.material.name) ? [0.5, 0.52, 0.55] : /^Arbuste/.test(n) ? [1, 1, 1] : [0.5, 0.62, 0.8]; for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) * k[0], q.getY(i) * k[1], q.getZ(i) * k[2]); }); });
  if (mats.Mur_maison) mats.Mur_maison.color.setRGB(0.52, 0.47, 0.39); if (mats.Tuile) mats.Tuile.color.setRGB(0.5, 0.42, 0.36);
  ['Bibliotheque', 'Bibliotheque_v2', 'Bibliotheque_v3', 'Bibliotheque_v4'].forEach((n) => { const b = G.scene.getObjectByName(n); if (b) b.removeFromParent(); });
  // Éléments à deux états : portail (fermé sur la carte Marcellini), toile du kiosque (Guignol), jour de fête (LL 59).
  const etats = {}; ['Portail_ouvert', 'Portail_ferme', 'Kiosque_toile', 'Fete_LL59'].forEach((n) => { etats[n] = root.getObjectByName(n); if (etats[n] && n !== 'Portail_ouvert') etats[n].visible = false; });
  const enPlace = []; root.updateMatrixWorld(true); root.traverse((o) => { if (!o.isMesh) return; const n = o.name + '/' + (o.parent ? o.parent.name : ''); o.receiveShadow = true; o.castShadow = !/Terrain|Bassin|Rive|Ile|Foret|Plaine|Toits/.test(n); if (!/Bassin|Rive|Ile|Foret|Plaine|Toits/.test(n)) enPlace.push(o); });
  let observatoire = null; const anc = root.getObjectByName('Ancre_observatoire_plateforme'); if (anc) observatoire = anc.getWorldPosition(new V3());

  // ---------------------------------------------------------------- végétation et petits objets : jeux d'instances
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new V3(0, 1, 0), p0 = new V3(), s0 = new V3(), arbres = new THREE.Group(); arbres.name = 'Arbres'; root.add(arbres);
  const BAS = /^(Litiere|Feuilles_mortes|Brindilles|Pomme_pin|Racines)/, PETIT = /^(Fougere|Herbe|Bruyere|Ajonc|Rosier|Fleurs|Agave)/, jeux = [], parModele = P.noms.map(() => []); if (REG.jeu === 'tel') P.instances = P.instances.filter((i) => !(i[6] & 2)); P.instances.forEach((i) => parModele[i[0]].push(i));
  const instances = (src, n, nom, ombre) => src.map((c) => { const im = new THREE.InstancedMesh(c.geometry, c.material, n); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.frustumCulled = false; im.name = nom; im.castShadow = !!ombre; im.receiveShadow = !ombre; if (ombre) { im.userData.n = 0; im.onBeforeShadow = () => { im.count = im.userData.n; }; im.onAfterShadow = () => { im.count = 0; }; } arbres.add(im); return im; });
  P.noms.forEach((nom, k) => { const list = parModele[k], inf = P.modeles[nom] || {}, lods = [0, 1, 2].map((l) => lib[`${nom}_LOD${l}`] || null); if (!lods[0] || !list.length) return;
    const bas = BAS.test(nom), petit = PETIT.test(nom), n = list.length, m = new Float32Array(n * 16), c = new Float32Array(n * 4), R = Math.max(inf.rayon || 1, 0.5), H = inf.hauteur || 2;
    list.forEach((i, j) => { M4.compose(p0.set(i[1], i[2], i[3]), Q.setFromAxisAngle(Y, i[4]), s0.setScalar(i[5])).toArray(m, j * 16); c[j * 4] = i[1]; c[j * 4 + 1] = i[2]; c[j * 4 + 2] = i[3]; c[j * 4 + 3] = i[5]; });
    const fin = nom === 'Chaise_paillee_01' ? 55 : /^(Cloture|Barriere)/.test(nom) ? 95 : bas ? (/^Racines/.test(nom) ? 45 : /^Brindilles|^Pomme/.test(nom) ? REG.sol * 0.6 : REG.sol) : petit ? REG.petits[1] : 1e9, D = /^Cloture/.test(nom) ? [13, 1e9] : bas ? [1e9, 1e9] : petit ? [REG.petits[0], 1e9] : /^(Arbuste|Arbousier)/.test(nom) ? [REG.lod[0] * 0.6, REG.lod[1] * 0.5] : REG.lod;
    const ombre = bas ? null : petit ? (/Fougere|Bruyere|Ajonc|Rosier|Agave/.test(nom) ? lods[1] || lods[0] : null) : lods[1] || lods[0];
    jeux.push({ nom, n, m, c, carte: !petit && !bas && !/^(Feuillu|Tamaris|Oranger)/.test(nom) ? (lods[0].find((q) => q.material.name === 'Feuillage') || {}).geometry : null, so: Uint8Array.from(list, (i) => i[6] & 1), R, H, D, fin, petit, lods: lods.map((s, l) => s && instances(s, n, nom + '_i' + l)), ombre: ombre && instances(ombre, n, nom + '_o', true) }); });
  const feuilles = creerFeuilles(arbres, jeux, uni, REG.feuilles);
  const der = { p: new V3(1e9, 0, 0), d: new V3() }, dir = new V3(), centreOmbre = new V3(1e9, 0, 0);
  // Remplit les instances visibles : champ de vision élargi de quelques degrés, puis niveau de détail selon la distance.
  function trier(cam) {
    cam.getWorldDirection(dir); if (cam.position.distanceToSquared(der.p) < 0.2 && dir.dot(der.d) > 0.9986) return; der.p.copy(cam.position); der.d.copy(dir);
    const th = Math.tan(cam.fov * Math.PI / 360), demi = Math.atan(Math.hypot(th, th * cam.aspect)) + 0.07, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, k = 1.13 * 50 / Math.max(30, cam.fov) + 0.1;
    /* d'en bas (rue, plage), la crête de la dune et les premiers rangs cachent le reste du parc */
    const enBas = cy < -14 && cz < -105;
    for (const s of jeux) { const nb = [0, 0, 0], { c, m, R, H, D } = s, menu = /^(Arbuste|Reverbere|Banc|Chaise|Cloture|Barriere|Oranger|Rosier)/.test(s.nom), fin = enBas && menu ? 60 : s.fin;
      for (let i = 0; i < s.n; i++) { const e = c[i * 4 + 3], r = Math.hypot(R, H / 2) * e, dx = c[i * 4] - cx, dy = c[i * 4 + 1] + H * e / 2 - cy, dz = c[i * 4 + 2] - cz, d = Math.hypot(dx, dy, dz), dh = Math.hypot(dx, dz); if (dh > fin * k || enBas && c[i * 4 + 2] > -8) continue;
        if (d > r) { const a = Math.acos(Math.min(1, Math.max(-1, (dx * dir.x + dy * dir.y + dz * dir.z) / d))); if (a > demi + Math.asin(r / d)) continue; }
        let l = dh < Math.max(D[0] * k * e, s.carte ? REG.feuilles.rayon + 1 + Math.min(R, 6) * e : 0) ? 0 : dh < D[1] * k * e ? 1 : 2; while (l > 0 && !s.lods[l]) l--; const I = s.lods[l]; for (const im of I) im.instanceMatrix.array.set(m.subarray(i * 16, i * 16 + 16), nb[l] * 16); nb[l]++; }
      s.lods.forEach((I, l) => I && I.forEach((im) => { im.count = nb[l]; im.visible = nb[l] > 0; if (nb[l]) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, nb[l] * 16); im.instanceMatrix.needsUpdate = true; } })); }
    feuilles.maj(cam, dir, demi);
  }
  // Porteurs d'ombre : tout ce qui peut projeter dans le carré éclairé, y compris derrière le visiteur.
  function trierOmbres(S) { const R0 = REG.portee, C = centreOmbre, sx = S.x / Math.max(S.y, 0.12), sz = S.z / Math.max(S.y, 0.12);
    for (const s of jeux) { if (!s.ombre) continue; let n = 0; const lim = s.petit ? 14 : 1e9; for (let i = 0; i < s.n; i++) { if (s.so[i]) continue; const e = s.c[i * 4 + 3], h = s.H * e, dx = s.c[i * 4] - C.x, dz = s.c[i * 4 + 2] - C.z; if (s.petit) { if (Math.hypot(dx, dz) > lim) continue; }
        else { let ok = false; for (let q = 0; q <= 3 && !ok; q++) { const t = h * q / 3; ok = Math.hypot(dx - sx * t, dz - sz * t) < R0 * 1.05 + s.R * e; } if (!ok) continue; }
        for (const im of s.ombre) im.instanceMatrix.array.set(s.m.subarray(i * 16, i * 16 + 16), n * 16); n++; }
      s.ombre.forEach((im) => { im.userData.n = n; im.visible = n > 0; im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16); im.instanceMatrix.needsUpdate = true; }); } }

  // Le casino de loin : dentelles simplifiées. L'original reste en place (collisions, robot) mais sort de l'image par son calque.
  let bati = null; const loin = new THREE.Group(); loin.name = 'Casino_loin'; root.add(loin);
  function casinoLoin(groupe, cam) { if (!CL || !groupe) return; if (!bati) { const parMat = {}; groupe.traverse((o) => { if (o.isMesh && o.material.name && /^(Decoupe|Fonte|Enduit|Bois|Pierre)$/.test(o.material.name) && o.parent && (o.parent.name === 'Casino' || o.name.startsWith('Casino'))) (parMat[o.material.name] = parMat[o.material.name] || []).push(o); }); if (!Object.keys(parMat).length) return; bati = [];
      CL.scene.traverse((o) => { if (!o.isMesh) return; const v = parMat[o.material.name]; if (!v || v.length !== 1) return; const m = new THREE.Mesh(o.geometry, v[0].material); m.castShadow = m.receiveShadow = true; v[0].updateWorldMatrix(true, false); m.matrixAutoUpdate = false; m.matrix.copy(v[0].matrixWorld); loin.add(m); bati.push(v[0]); }); }
    const d = Math.hypot(Math.max(0, Math.abs(cam.position.x) - 15), Math.max(0, Math.abs(cam.position.z) - 10)), l = d > (loin.visible ? 40 : 44) && NIVEAU !== 'film'; loin.visible = l; bati.forEach((o) => { if (l) o.layers.disable(0); else o.layers.enable(0); }); }

  // ---------------------------------------------------------------- collisions : terrain, mobilier, kiosque, haies ; pied des arbres d'après leur vrai tronc ; gros arbustes
  const TRONC = /^(Pin_0|Chene|Feuillu|Arbousier|Olivier|Tamaris)/;
  function troncs(niveau, haut) { // triangles d'écorce situés à moins de `haut` mètres du sol, en place
    const out = []; let tot = 0; for (const s of jeux) { if (!TRONC.test(s.nom)) continue; const g = (lib[`${s.nom}_LOD${niveau}`] || lib[s.nom + '_LOD0']).find((c) => /Ecorce/.test(c.material.name)).geometry, po = g.attributes.position, ix = g.index, V = new Float32Array(po.count * 3); for (let i = 0; i < po.count; i++) { p0.fromBufferAttribute(po, i); V.set([p0.x, p0.y, p0.z], i * 3); }
      const e0 = Math.min(...Array.from({ length: s.n }, (_, i) => s.c[i * 4 + 3])), T3 = []; for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); if (Math.min(V[a * 3 + 1], V[b * 3 + 1], V[c * 3 + 1]) * e0 < haut) T3.push(a, b, c); }
      for (let i = 0; i < s.n; i++) { if (Math.abs(s.c[i * 4]) > 135 || Math.abs(s.c[i * 4 + 2]) > 170) continue; M4.fromArray(s.m, i * 16); const A = new Float32Array(T3.length * 3); for (let q = 0; q < T3.length; q++) { p0.fromArray(V, T3[q] * 3).applyMatrix4(M4); p0.toArray(A, q * 3); } out.push(A); tot += A.length; } }
    const A = new Float32Array(tot); let k = 0; out.forEach((x) => { A.set(x, k); k += x.length; }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(A, 3)); const me = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); me.name = 'Troncs'; return me; }
  function fixes() { // copies non dessinées des objets instanciés solides
    const out = []; for (const s of jeux) { if (!/^(Reverbere|Banc|Oranger_caisse|Cloture|Chaise|Barriere)/.test(s.nom)) continue; lib[s.nom + '_LOD0'].forEach((c) => { if (/Feuillage/.test(c.material.name)) return; const im = new THREE.InstancedMesh(c.geometry, c.material, s.n); im.instanceMatrix.array.set(s.m); im.name = s.nom; out.push(im); }); } return out; }
  function buissons() { const L2 = []; for (const s of jeux) if (/^(Arbuste|Ajonc|Agave|Rosier)/.test(s.nom)) for (let i = 0; i < s.n; i++) { const e = s.c[i * 4 + 3], r = s.R * e; if (r > 0.62) L2.push([s.c[i * 4], s.c[i * 4 + 1], s.c[i * 4 + 2], Math.min(0.55 * r, 1.0)]); }
    const g = new THREE.CylinderGeometry(1, 1, 1.9, 9); g.translate(0, 0.75, 0); const im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), L2.length); L2.forEach((b, i) => im.setMatrixAt(i, M4.makeScale(b[3], 1, b[3]).setPosition(b[0], b[1], b[2]))); im.name = 'Buissons'; return im; }
  const vu = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; }, tous = enPlace.filter((o) => !/^(Feuillage|Litiere)$/.test(o.material.name)); let coll = null, version = 0;
  const colliders = () => [...tous.filter(vu), ...(coll || (coll = [troncs(0, 2.5), ...fixes(), buissons()]))];
  // Pour le robot testeur : même décor, mais avec les troncs du modèle détaillé (juge indépendant des collisions ci-dessus).
  const oracle = () => [...tous.filter(vu), troncs(0, 2.1), ...fixes()];

  // ---------------------------------------------------------------- lumière, ciel, saisons
  const ciel = renderer ? creerCiel(renderer, REG.ciel) : null; if (ciel) root.add(ciel.dome);
  let lum = null, saison = null, image = 0, nuit = false; const S = new V3(0, 1, 0), porte = new V3(0, 1, 0), cSol = new THREE.Color();
  const TS = [[-1, [1, 0.42, 0.16]], [3, [1, 0.58, 0.30]], [8.5, [1, 0.73, 0.46]], [20, [1, 0.87, 0.70]], [60, [1, 0.95, 0.88]]];
  const teinteSoleil = (h, c) => { let i = 0; while (i < TS.length - 2 && h > TS[i + 1][0]) i++; const t = Math.min(1, Math.max(0, (h - TS[i][0]) / (TS[i + 1][0] - TS[i][0]))); return c.setRGB(...TS[i][1].map((v, j) => v + (TS[i + 1][1][j] - v) * t), THREE.LinearSRGBColorSpace); };
  function setMonth(mo) { const n = SAISON(mo); if (n === saison) return; saison = n; if (mats.Feuillage) { const v = mats.Feuillage.map; mats.Feuillage.map = T('feuillage_' + n, true); if (v) v.dispose(); if (n !== 'hiver') mats.Feuillage.normalMap = null; mats.Feuillage.needsUpdate = true; } if (mats.Plantes) { const v = mats.Plantes.map; mats.Plantes.map = T(n === 'hiver' || n === 'automne' ? 'plantes_hiver' : 'plantes_ete', true); if (v) v.dispose(); mats.Plantes.needsUpdate = true; } }
  // Appelée par la page à chaque changement d'heure ou de temps. c : { sun, moonL, hemi, dirSoleil, dirLune, h (hauteur du soleil, °), phase, lune (0 à 1), couvert, brume, mois, fog }. Renvoie l'exposition.
  function regler(c) {
    const { sun, moonL, hemi, h } = c, couv = THREE.MathUtils.clamp(c.couvert, 0, 1), voile = 1 - 0.96 * ss(couv, 0.4, 0.95); lum = c; S.copy(c.dirSoleil); setMonth(c.mois);
    teinteSoleil(h, sun.color); sun.intensity = 13.5 * ss(h, -1.2, 9) * voile * (1 - 0.7 * c.brume); moonL.intensity = 0.55 * (1 - ss(h, -8, -2)) * c.lune * (0.15 + 0.85 * c.phase) * (1 - 0.85 * couv); moonL.color.set(0x9fb8ff); hemi.intensity = 0.0;
    sun.castShadow = sun.intensity > 0.05; moonL.castShadow = !sun.castShadow && moonL.intensity > 0.02; porte.copy(sun.castShadow || !moonL.castShadow ? S : c.dirLune);
    // Sol provisoire de la page (plan à -4 mm) : inutile sous le parc.
    if (sun.parent) sun.parent.children.forEach((o) => { if (o.name === 'Sol' && o.isMesh) o.visible = false; });
    [sun, moonL].forEach((l) => { if (l.userData.parc) return; l.userData.parc = true; l.shadow.mapSize.set(REG.ombre, REG.ombre); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } const q = l.shadow.camera; Object.assign(q, { left: -REG.portee, right: REG.portee, top: REG.portee, bottom: -REG.portee, near: 10, far: 10 + PROF }); q.updateProjectionMatrix(); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.05; l.shadow.autoUpdate = false; l.parent.add(l.target); });
    uni.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity * 0.13); if (ciel) { ciel.peindre({ S, h, couv, brume: c.brume, soleil: cSol.copy(sun.color).multiplyScalar(sun.intensity) }); if (c.fog) c.fog.color.copy(ciel.couleurBrume(h, couv)); }
    if (mats.Eau_bassin && ciel) { mats.Eau_bassin.roughness = 0.12; }
    if (c.fog) c.fog.density = Math.max(c.fog.density, 0.0005); centreOmbre.set(1e9, 0, 0);
    // Bâtiment : même lumière du ciel que le parc (au lieu d'une ambiance de studio) ; vitres et lanternes dosées pour l'exposition d'ici.
    if (c.casino) { const vus = new Set(); c.casino.traverse((o) => { const m = o.isMesh && o.material; if (!m || vus.has(m) || !m.isMeshStandardMaterial) return; vus.add(m); if (m.envMap) { m.envMap = null; m.needsUpdate = true; } m.envMapIntensity = 1; if (/^(Vitrage|Lanterne|Coupole_[NS])$/.test(m.name)) m.emissiveIntensity *= m.name === 'Lanterne' ? 0.35 : 0.42; }); }
    return 1.2 + 0.35 * couv * ss(h, -4, 4) + 1.5 * (1 - ss(h, -9, 1));
  }
  function update(cam) {
    trier(cam); image++; if (!lum) return; casinoLoin(lum.casino, cam); const l = lum.sun.castShadow ? lum.sun : lum.moonL; uni.uSunDirV.value.copy(S).transformDirection(cam.matrixWorldInverse);
    cam.getWorldDirection(dir).setY(0).normalize(); const pas = 2 * REG.portee / REG.ombre * 32; p0.copy(cam.position).addScaledVector(dir, REG.portee * 0.6); p0.set(Math.round(p0.x / pas) * pas, Math.max(-25, Math.min(6, cam.position.y - 1.6)), Math.round(p0.z / pas) * pas);
    if (!l.castShadow) return; const bouge = p0.distanceToSquared(centreOmbre) > 0.01;
    if (bouge) { centreOmbre.copy(p0); trierOmbres(porte); l.target.position.copy(p0); l.position.copy(p0).addScaledVector(porte, 200); l.target.updateMatrixWorld(); }
    if (bouge || image % REG.cadence === 0) l.shadow.needsUpdate = true;
  }
  const boucles = Object.values(P.chemins || {}).map((c) => { const pts = c.points.map(([x, , z]) => ({ x, z })); return c.boucle ? pts : pts.concat(pts.slice(1, -1).reverse()); }), Tr = P.terrain; setMonth(new Date().getMonth() + 1);
  return {
    root, mats, loops: boucles, names: Object.keys(P.chemins || {}), update, wind: uni, observatoire, lamps: P.lumieres, skip: /^$/, placement: P, niveau: NIVEAU, regler, oracle, trier, jeux, depart: P.depart, ciel, feuilles,
    get colliders() { return colliders(); }, get env() { return ciel ? ciel.env : null; }, tons: THREE.AgXToneMapping,
    height(x, z) { const fx = Math.min(Math.max((x - Tr.x0) / Tr.pas, 0), Tr.nx - 1.001), fz = Math.min(Math.max((z - Tr.z0) / Tr.pas, 0), Tr.nz - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; return (Tr.h[j][i] * (1 - u) + Tr.h[j][i + 1] * u) * (1 - v) + (Tr.h[j + 1][i] * (1 - u) + Tr.h[j + 1][i + 1] * u) * v; },
    ancres: P.ancres || {}, get version() { return version; },
    // etat('portail', ouvert) ; etat('toile', kiosque fermé par sa toile) ; etat('fete', stand et mâts) : la page refait ses collisions (version).
    etat(quoi, on) { const v = (n, b) => { if (etats[n]) etats[n].visible = b; }; if (quoi === 'portail') { v('Portail_ouvert', on); v('Portail_ferme', !on); } else v(quoi === 'toile' ? 'Kiosque_toile' : 'Fete_LL59', on); version++; },
    setNight(on) { nuit = !!on; const m = mats.Lanterne; if (m) { m.emissive = new THREE.Color(1.0, 0.6, 0.28); m.emissiveIntensity = nuit ? 3.2 : 0; } },
    triangles() { let n = 0; jeux.forEach((s) => s.lods.forEach((I) => I && I.forEach((im) => { n += im.count * im.geometry.index.count / 3; }))); return Math.round(n); },
  };
}
