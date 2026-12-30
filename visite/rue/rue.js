// rue.js — visionneuse de la portion « rue du Casino vers 1900 ». three.js r160 (MIT), WebGL.
// Paramètres : ?q=film|haut|bas  ?cam=carte05|trottoir_est|cafe|pharmacie  ?casino=chemin/vers/casino.glb  ?hud=0
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { creerGens } from './gens.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const P = new URLSearchParams(location.search); for (const [k, v] of Object.entries(window.RUE || {})) if (!P.has(k)) P.set(k, v);      // visite.html fixe ses réglages ici
const VISITE = P.get('visite') === '1';
const Q = { film: { ombre: 4096, ao: true, pr: 1, aniso: 16, lod: '' }, haut: { ombre: 2048, ao: false, pr: 1, aniso: 8, lod: '' }, bas: { ombre: 1024, ao: false, pr: 0.75, aniso: 2, lod: '_lod1' } }[P.get('q') || 'film'];
if (P.get('hud') === '0') document.getElementById('cred').style.display = 'none';
const TEL = P.get('q') === 'bas';      // téléphone : textures allégées (allege.py)
if (TEL) THREE.DefaultLoadingManager.setURLModifier((u) => u.replace(/(^|\/)tex\/([^/]*(?:col|nrm|orm|atlas|sol)\.jpg)$/, '$1tex_tel/$2'));
const renderer = new THREE.WebGLRenderer({ antialias: !Q.ao, preserveDrawingBuffer: P.has('fixe'), powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * Q.pr * (+P.get('ss') || 1)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 2000);
if (P.get('q') === 'bas') renderer.shadowMap.autoUpdate = false;
const B = (p) => new THREE.Vector3(p[0], p[2], -p[1]);          // repère de la portion (Z haut) -> three (Y haut)

const [ciel, sc, hdr] = await Promise.all([
  fetch('tex/ciel.json').then((r) => r.json()), fetch('scene.json').then((r) => r.json()),
  new RGBELoader().loadAsync('tex/ciel_web.hdr')]);
hdr.mapping = THREE.EquirectangularReflectionMapping;
scene.background = hdr; scene.environment = hdr;
if ('backgroundIntensity' in scene) scene.backgroundIntensity = 0.75;
const soleil = new THREE.DirectionalLight(new THREE.Color().setRGB(...ciel.couleur_soleil), ciel.force_soleil);
const sd = B(ciel.soleil_dir).normalize();
scene.add(soleil, soleil.target);
soleil.castShadow = true; soleil.shadow.mapSize.set(Q.ombre, Q.ombre); soleil.shadow.bias = -0.00012; soleil.shadow.normalBias = 0.03;
const cibleOmbre = (centre, demi) => {             // cadre d'ombre autour du promeneur
  soleil.target.position.copy(centre); soleil.position.copy(centre).addScaledVector(sd, 120);
  const c = soleil.shadow.camera; c.left = -demi; c.right = demi; c.top = demi; c.bottom = -demi; c.near = 60; c.far = 190; c.updateProjectionMatrix();
};

// Patine (UV1) : multiplie la couleur. Lumière indirecte calculée (UV1) : remplace l'éclairage diffus uniforme du ciel.
const patine = await new THREE.TextureLoader().loadAsync('tex/patine_atlas.jpg');
patine.colorSpace = THREE.SRGBColorSpace; patine.flipY = false; patine.anisotropy = 8;
const relief = await new THREE.TextureLoader().loadAsync('tex/relief_sol.jpg'); relief.flipY = false; relief.anisotropy = 8;
const INT = /^(interieur|bois_sombre|bocal|boite|marbre_int|laiton)/;
const patch = (m) => {
  const dedans = INT.test(m.name) ? 0.62 : m.name === 'rideau' ? 0.75 : 1.22;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tPatine = { value: patine }; sh.uniforms.tRelief = { value: relief }; sh.uniforms.gi = { value: ciel.gi_echelle * dedans };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tPatine, tRelief; uniform float gi;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_AOMAP\n diffuseColor.rgb *= texture2D( tPatine, vAoMapUv ).rgb;\n' + (m.name === 'chaussee' ? ' { vec2 e0 = texture2D( tRelief, vAoMapUv ).xy * 2.0 - 1.0; diffuseColor.rgb *= clamp( 1.0 + 2.9 * dot( e0, vec2( 0.3, -0.8 ) ), 0.42, 1.65 ); }\n' : '') + '#endif')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (m.name === 'chaussee' ? `\n { vec2 e = ( texture2D( tRelief, vAoMapUv ).xy * 2.0 - 1.0 ) * 1.9; normal = normalize( normal + ( viewMatrix * vec4( e.y, 0.0, - e.x, 0.0 ) ).xyz ); }` : ''))
      .replace('#include <aomap_fragment>', `#ifdef USE_AOMAP
        vec3 giT = texture2D( aoMap, vAoMapUv ).rgb; giT = giT * giT * gi;
        vec3 nW = inverseTransformDirection( normal, viewMatrix );
        reflectedLight.indirectDiffuse = material.diffuseColor * giT * ( 1.0 + 0.35 * nW.y * ( 1.0 - abs( nW.y ) * 0.4 ) );
        reflectedLight.indirectSpecular *= clamp( dot( giT, vec3( 0.45 ) ) * 1.3, 0.0, 1.0 );
      #endif`);
  };
  m.customProgramCacheKey = () => (m.name === 'chaussee' ? 'patineR' : 'patine');
};
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`rue_casino${Q.lod}.min.gltf`);
const aniso = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy());
gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  const m = o.material;
  o.castShadow = !m.transparent; o.receiveShadow = true;
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) if (m[k]) m[k].anisotropy = aniso;
  if (m.aoMap && !m.userData.fait) { patch(m); m.userData.fait = true; }
  if (m.name === 'Vitrage' || m.name === 'Lanterne') { m.depthWrite = false; m.envMapIntensity = 1.0; m.roughness = 0.02; m.metalness = 0.0; o.renderOrder = 2; o.castShadow = false; }
  m.shadowSide = THREE.DoubleSide;      // sinon la lumière fuit derrière les murs dos au soleil
});
scene.add(gltf.scene);
if (P.get('casino')) {
  try { const c = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(P.get('casino')); c.scene.position.copy(B(sc.casino.pos)); scene.add(c.scene);
    c.scene.traverse((o) => { if (!o.isMesh) return; const m = o.material; // façade nord à l'ombre : on lui rend la chaleur du sol ensoleillé ; bandes et coupoles gardent leur couleur
      if (/Bandes|Frise|Decor|Zellige/.test(m.name)) { m.color.multiply(new THREE.Color(0.86, 0.66, 0.55)); m.envMapIntensity = 1.0; } else if (/Coupole/.test(m.name)) { m.color.multiply(new THREE.Color(1.0, 0.72, 0.5)); m.envMapIntensity = 1.0; m.metalness = 0; } else if (/Enduit|Pierre|Bois|Decoupe|Fonte|Terrasse|Caisson/.test(m.name)) { m.color.multiply(new THREE.Color(0.84, 0.69, 0.54)); m.envMapIntensity = 0.95; } }); } catch (e) { console.warn('casino absent', e.message); }
}

// Talus, haies, pins : lot « paysage » (lecture seule) ; ?fond=chemin/vers/paysage/
if (P.get('fond')) {
  const F = P.get('fond'), L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), pos = B(sc.casino.pos);
  const [ter, arb, pl] = await Promise.all([L.loadAsync(F + 'paysage.glb'), L.loadAsync(F + 'arbres.glb'), fetch(F + 'placement.json').then((r) => r.json())]);
  for (const n of ['Reverberes', 'Nappes_aiguilles', 'Pavillon_mi_pente'])      // pavillon : refait d'après LL 62 (bas_de_rue.py)
    { const o = ter.scene.getObjectByName(n); if (o) o.removeFromParent(); }
  const g = new THREE.Group(); g.position.copy(pos); scene.add(g); g.add(ter.scene);
  for (const n of ['Haies']) { const o = arb.scene.getObjectByName(n); if (o) g.add(o); }
  const ete = await new THREE.TextureLoader().loadAsync(F + 'feuillage_ete.png').catch(() => null); if (ete) { ete.flipY = false; ete.colorSpace = THREE.SRGBColorSpace; ete.wrapS = ete.wrapT = THREE.RepeatWrapping; ete.anisotropy = 8; }      // la rue est en été
  const par = {};
  for (const i of pl.instances) if (i.pos[2] < 12 && i.pos[2] > -90 && Math.abs(i.pos[0]) < 95 && !(i.pos[2] > -26 && Math.abs(i.pos[0]) < 20) && !/Herbe|Fleurs|Pomme|Fougere|Bruyere|Rosier/.test(i.modele)) (par[i.modele] ??= []).push(i);
  // feuillage : couverture vraie au loin (correctif du lot paysage, web/paysage2.js) ; sans lui les houppiers deviennent des boules pleines
  const fait = new Set();
  const net = (m) => { if (fait.has(m)) return; fait.add(m); m.side = THREE.DoubleSide; m.alphaToCoverage = true; m.alphaTest = 0.18; m.transparent = false; m.color.multiply(new THREE.Color(1.05, 1.0, 0.72)); if (ete && m.map) { m.map = ete; m.normalMap = null; m.emissiveMap = ete; m.emissive.setRGB(0.30, 0.31, 0.16); }      // feuilles traversées par la lumière
    m.roughness = 1; m.metalness = 0; m.envMapIntensity = 1.3;
    m.onBeforeCompile = (sh) => { sh.fragmentShader = 'float aCouv = 1.0;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', `
      { vec2 dx = dFdx( vMapUv * 2048.0 ), dy = dFdy( vMapUv * 2048.0 ); float ml = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) );
        float a0 = diffuseColor.a, nt = clamp( ( a0 - 0.4 ) / max( fwidth( a0 ), 0.0001 ) + 0.5, 0.0, 1.0 );
        float tr = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
        diffuseColor.a = clamp( mix( nt, a0 * 1.12 + tr * 0.3 * step( 0.05, a0 ), clamp( ml - 0.3, 0.0, 1.0 ) ), 0.0, 1.0 ); if ( diffuseColor.a < 0.1 ) discard; aCouv = diffuseColor.a; }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.25; material.specularF90 = 0.06;')      // feuilles mates : pas de reflet rasant à contre-jour
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = aCouv;'); };
    m.customProgramCacheKey = () => 'feuille'; };
  arb.scene.traverse((o) => { if (o.isMesh && /Agave/.test(o.material.name)) o.material.color.set(0.2, 0.28, 0.2); if (o.isMesh && /Feuillage/.test(o.material.name)) net(o.material); if (o.isMesh && o.material.name === 'Haie') o.material.color.set(0.62, 0.60, 0.46); });
  ter.scene.traverse((o) => { if (o.isMesh && o.material.name === 'Pelouse') o.material.color.set(0.55, 0.45, 0.33); if (o.isMesh && o.material.name === 'Sol_sable') o.material.color.set(0.9, 0.86, 0.78); });
  arb.scene.updateMatrixWorld(true);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [nom, li] of Object.entries(par)) {
    const src = (/^(Pin|Chene|Feuillu)/.test(nom) ? arb.scene.getObjectByName(nom + '_LOD1') : arb.scene.getObjectByName(nom + '_LOD2')) || arb.scene.getObjectByName(nom + '_LOD1') || arb.scene.getObjectByName(nom + '_LOD0') || arb.scene.getObjectByName(nom); if (!src) continue;
    src.updateWorldMatrix(true, true);
    src.traverse((o) => { if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, li.length); im.frustumCulled = false;
      li.forEach((i, j) => { q.setFromAxisAngle(up, i.rot); M.compose(new THREE.Vector3(...i.pos), q, new THREE.Vector3(i.ech, i.ech, i.ech)).multiply(o.matrixWorld); im.setMatrixAt(j, M); });
      g.add(im); });
  }
  { // talus entièrement planté et grands arbres qui encadrent la rue (LL 62, PP 17) ; chaque plante est posée sur le terrain par lancer de rayon
    let gr = 77; const al = () => (gr = gr * 16807 % 2147483647) / 2147483647, sol3 = ter.scene.getObjectByName('Terrain'), ray = new THREE.Raycaster(); g.updateMatrixWorld(true); const plus = {};
    const poser = (nom, x, s, e) => { if (Math.abs(x) < 5.6 && s < -193 && s > -205) return; ray.set(new THREE.Vector3(x, 90, -s), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObject(sol3, true)[0]; if (h) (plus[nom] ??= []).push([x, h.point.y - 0.15, -s, al() * 6.28, e * (0.8 + 0.45 * al())]); };
    for (let s = -181; s > -236; s -= 2.6) for (let x = -25; x <= 25; x += 2.7) poser(['Arbuste_01', 'Arbuste_03', 'Arbousier_02', 'Arbuste_02', 'Arbuste_03'][Math.floor(al() * 5)], x + al() * 1.6 - 0.8, s + al() * 1.6 - 0.8, s < -226 ? 0.62 : 1.0);
    for (let s = -183; s > -240; s -= 5.5) for (const c of [-1, 1]) for (const x of [15, 22, 30, 39]) poser(['Chene_01', 'Feuillu_01', 'Pin_02', 'Chene_02', 'Feuillu_01'][Math.floor(al() * 5)], c * (x + al() * 4 - 2 + (s < -225 ? 14 : 0)), s + al() * 4 - 2, c < 0 ? 1.35 : 1.05);
    for (const [nom, li] of Object.entries(plus)) { const src = arb.scene.getObjectByName(nom + '_LOD1') || arb.scene.getObjectByName(nom + '_LOD2') || arb.scene.getObjectByName(nom + '_LOD0'); if (!src) continue; src.updateWorldMatrix(true, true); src.traverse((o) => { if (!o.isMesh) return; const im = new THREE.InstancedMesh(o.geometry, o.material, li.length); im.frustumCulled = false; li.forEach((i, j) => { q.setFromAxisAngle(up, i[3]); M.compose(new THREE.Vector3(i[0], i[1], i[2]), q, new THREE.Vector3(i[4], i[4], i[4])).multiply(o.matrixWorld); im.setMatrixAt(j, M); }); scene.add(im); }); } }
  for (const a of sc.arbres || []) { const src = arb.scene.getObjectByName(a.modele + '_LOD0') || arb.scene.getObjectByName(a.modele + '_LOD1') || arb.scene.getObjectByName(a.modele + '_LOD2'); if (!src) continue; const o = src.clone(true), h = new THREE.Group(); o.traverse((m) => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } }); h.position.set(a.t, a.z, -a.s); h.rotation.y = a.rot; h.scale.setScalar(a.ech); h.add(o); scene.add(h); }
}
scene.fog = new THREE.FogExp2(new THREE.Color(0.62, 0.68, 0.74), 0.00085);      // air marin : léger voile sur les lointains
// reflets de la rue dans les vitres : une capture cubique au milieu de la chaussée
{
  const vit = []; gltf.scene.traverse((o) => { if (o.isMesh && o.material.name === 'Vitrage') vit.push(o); });
  vit.forEach((o) => (o.visible = false));
  const crt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cc = new THREE.CubeCamera(0.2, 600, crt); cc.position.set(0, 2.2, -20);
  cibleOmbre(new THREE.Vector3(0, 3, -20), 40); cc.update(renderer, scene);
  vit.forEach((o) => { o.visible = true; o.material.envMap = crt.texture; o.material.needsUpdate = true; });
}
let composer = null;
if (Q.ao) {
  const rt = new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { samples: 4, type: THREE.HalfFloatType });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio());
  ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 0.6, scale: 1.0, samples: 24 });
  ao.blendIntensity = 0.6; composer.addPass(ao); const sortie = new OutputPass(); sortie.material.fragmentShader = sortie.material.fragmentShader.replace(/}\s*$/, ' gl_FragColor.a = 1.0;\n}'); composer.addPass(sortie);
}
const setCam = (nom) => {
  const c = sc.cameras[nom]; if (!c) return;
  camera.position.copy(B(c.pos)); camera.lookAt(B(c.vise));
  camera.fov = 2 * Math.atan((c.capteur_mm / camera.aspect) / 2 / c.focale_mm) * 180 / Math.PI; const w_ = innerWidth, h_ = innerHeight; if (c.centre) camera.setViewOffset(w_, h_, (0.5 - c.centre[0]) * w_, (0.5 - c.centre[1]) * h_, w_, h_); else camera.clearViewOffset();      // objectif décentré, comme une chambre photographique : verticales droites
  camera.updateProjectionMatrix();
  cibleOmbre(new THREE.Vector3(0, 3, camera.position.z + 26), 40);
};
renderer.info.autoReset = false;
const rendre = () => { renderer.info.reset(); composer ? composer.render() : renderer.render(scene, camera); };
setCam(P.get('cam') || 'carte05');
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); composer && composer.setSize(innerWidth, innerHeight); rendre(); });
// ---- les gens : ?gens=0 pour une rue vide, ?t=secondes pour choisir le moment
let gens = null;
if (P.get('gens') !== '0' && !VISITE) { gens = await creerGens({ scene, profil: P.get('q') || 'film', libreJson: await fetch('libre.json').then((r) => r.json()), debut: +(P.get('t') || 40), moment: P.get('moment'), cameras: sc.cameras }); const ch = gens.charger(camera.position); if (P.has('fixe')) await ch; }
// ---- visite à pied (visite.html) : foule du haut de la rue d'abord, moment du bas de la rue quand on en approche
if (VISITE) {
  const { brancherVisite } = await import('./visite.js'), $ = (i) => document.getElementById(i), lib = await fetch('libre.json').then((r) => r.json()), tel = P.get('q') === 'bas', Fo = { haut: null, bas: null }, en = {};
  const naitre = (k) => { if (en[k]) return; en[k] = true; creerGens({ scene, profil: P.get('q'), libreJson: lib, debut: 40, moment: k === 'bas' ? 'pp17' : null, cameras: sc.cameras }).then((g) => { Fo[k] = g; g.charger(camera.position).catch((e) => console.error('gens', k, e)); }).catch((e) => console.error('gens', k, e)); };
  const ombre = (c) => { cibleOmbre(c, tel ? 32 : 40); renderer.shadowMap.needsUpdate = true; };
  const V = await brancherVisite({ scene, camera, renderer, composer, foules: () => [Fo.haut, Fo.bas], ombre, tel, pad: $('pad'), knob: $('knob'), depart: P.get('depart'), lieu: (l) => { if ($('lieu')) { $('lieu').textContent = l.nom; $('note').textContent = l.note; } },
    reveiller: (s) => { if (s > -75) naitre('haut'); if (s < -78) naitre('bas'); if (Fo.haut) Fo.haut.dormir(s < -112); if (Fo.bas) Fo.bas.dormir(s > -72); } });
  document.querySelectorAll('[data-va]').forEach((b) => { b.onclick = () => V.aller(b.dataset.va); });
  let t0 = performance.now(), n = 0; const tour = (t) => { const dt = Math.min(0.1, Math.max(0, (t - t0) / 1000)); t0 = t; V.maj(dt); for (const g of [Fo.haut, Fo.bas]) if (g && !g.dort) g.maj(dt, camera); rendre(); if (++n === 3) { window.__pret = true; $('attente')?.classList.add('fini'); } if (!document.hidden) V.regler(dt); requestAnimationFrame(tour); };
  window.__visite = { V, Fo, scene, camera, renderer }; requestAnimationFrame(tour);
}
// promenade simple : flèches / ZQSD, souris glissée
const etat = { yaw: 0, pitch: 0, touches: new Set() };
{ const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); etat.yaw = e.y; etat.pitch = e.x; }
addEventListener('keydown', (e) => etat.touches.add(e.code)); addEventListener('keyup', (e) => etat.touches.delete(e.code));
let glisse = null;
renderer.domElement.addEventListener('pointerdown', (e) => { glisse = [e.clientX, e.clientY]; });
addEventListener('pointerup', () => { glisse = null; });
addEventListener('pointermove', (e) => { if (!glisse) return; etat.yaw += (e.clientX - glisse[0]) * 0.003; etat.pitch = Math.max(-1.2, Math.min(1.2, etat.pitch + (e.clientY - glisse[1]) * 0.003)); glisse = [e.clientX, e.clientY]; });
let t0 = performance.now(), images = 0;
const boucle = (t) => {
  const dt = Math.min(0.1, (t - t0) / 1000); t0 = t;
  const k = etat.touches, v = 1.3 * (k.has('ShiftLeft') ? 2 : 1) * dt;
  const av = (k.has('KeyW') || k.has('KeyZ') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  const la = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') || k.has('KeyQ') ? 1 : 0);
  if (k.has('ArrowLeft')) etat.yaw += 1.5 * dt; if (k.has('ArrowRight')) etat.yaw -= 1.5 * dt;
  if (av || la || glisse || k.size) {
    camera.quaternion.setFromEuler(new THREE.Euler(etat.pitch, etat.yaw, 0, 'YXZ'));
    const f = new THREE.Vector3(-Math.sin(etat.yaw), 0, -Math.cos(etat.yaw)), r = new THREE.Vector3(Math.cos(etat.yaw), 0, -Math.sin(etat.yaw));
    camera.position.addScaledVector(f, av * v).addScaledVector(r, la * v);
    cibleOmbre(new THREE.Vector3(0, 3, camera.position.z + 26), 40);
  }
  if (gens) { gens.ballet.visiteur = { t: camera.position.x, s: -camera.position.z }; gens.maj(dt, camera); } rendre(); images++;
  if (images === 3) window.__pret = true;
  requestAnimationFrame(boucle);
};
window.__rue = { gens, THREE, scene, camera, renderer, setCam, rendre, sc, modele: gltf.scene, info: () => renderer.info.render };
if (P.has('fixe')) { window.__image = async (n, avance = 0) => { setCam(n); if (gens) { for (let k = 0; k < 12; k++) gens.maj(1 / 30, camera, true); for (let k = 0; k < avance * 15; k++) gens.maj(1 / 15, camera, true); await gens.attendreA(); gens.maj(1 / 30, camera, true); } rendre(); return renderer.domElement.toDataURL('image/png'); }; window.__pret = true; } else if (!VISITE) requestAnimationFrame(boucle);
