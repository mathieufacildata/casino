import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { buildCasino, buildEnvironment, buildInterior } from './model.js';
import { loadCasinoGLB } from './casino-glb.js';
import { createRooms, ROOMS } from './rooms.js';
import { buildCollider, createWalker, WALK } from './walk.js';
import { createCrowd } from './crowd.js';
import { loadLandscape } from './landscape.js';
import { ephem as ephemRaw, parisParts, parisDate, moonName, RAD } from './astro.js';
import { createAtmosphere, fetchWeather, weatherLabel } from './live.js';

// Géoréférencement (WGS84) relevé sur l'orthophoto IGN : centre de l'emprise et points d'observation.
const SITE = { lat: 44.6589, lon: -1.1728, bearing: 0 };
const ANCHORS = {
  ascenseur: { label: "Sortie de l'ascenseur (QR code)", x: 0, z: -43 },
  maquette: { label: 'Devant la maquette', x: -6, z: -33 },
  est: { label: "Bord est de l'esplanade", x: 31, z: -4 },
  parc: { label: 'Allée du parc, côté sud', x: 2, z: 52 },
};

const $ = (id) => document.getElementById(id);
const stage = $('stage'), canvas = $('gl'), video = $('cam'), note = $('note');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.5;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.3, 4000);
const casino = buildCasino(), env = buildEnvironment(), interior = buildInterior();
const outside = new THREE.Group(); outside.add(casino.group, env); scene.add(outside);
interior.clear(); // l'ancienne salle procédurale n'est plus jamais montrée
interior.position.set(0, -400, 0); interior.visible = false; scene.add(interior);
const rooms = createRooms(interior, renderer);
// Ambiance sonore (lot son, facultatif) : coupée tant qu'on n'a pas touché « Son ». Rien n'est téléchargé avant.
let ambience = null, sonWanted = false;
import('../son/audio.js').then((m) => {
  ambience = m.createAmbience({ onCaption: (t) => { const c = $('caption'); if (c) { c.firstElementChild.textContent = t || ''; c.hidden = !t; } } });
  ambience.setNight(!!state.night); ambience.setPlace(state.place || 'parc'); $('bSon').hidden = $('bRecit').hidden = false;
}).catch(() => {});
function setSound(on) { sonWanted = on; $('bSon').setAttribute('aria-pressed', on); $('bSon').querySelector('span').textContent = on ? 'Son' : 'Son coupé'; applySound(); }
// Sur place en réalité augmentée, le vrai parc fournit le vent et les oiseaux : on ne garde le son que si le récit est demandé.
function applySound() { if (!ambience) return; const recit = $('bRecit').getAttribute('aria-pressed') === 'true'; ambience.setEnabled(sonWanted && (state.mode !== 'ar' || recit)); }
const walker = createWalker(camera, canvas, { pad: $('pad'), knob: $('knob') });
const crowd = createCrowd({ seed: 1900 });
// Distribution des personnages pilotée par données (facultative) et paysage (facultatif).
const landscape = { root: null, loops: null, api: null };
// Paysage (models/paysage/) et tuiles du quartier (models/quartier/tuiles.json : { "tuiles": [ { "fichier": "x.glb" } ] }), s'ils sont livrés.
const landscapeReady = loadLandscape('models/paysage/').then((L) => {
  if (!L) return;
  landscape.api = L; landscape.root = L.root; landscape.loops = L.loops; env.add(L.root); atmo.setLamps(L.lamps); if (L.observatoire) { $('bObs').hidden = false; $('bObs2').hidden = false; }
  env.children.forEach((o, i) => { if (i === 0 || (o.isInstancedMesh && (i === 2 || i === 3))) o.visible = false; }); // sol, troncs et houppiers d'origine
  L.setNight(!!state.night); L.update(camera.position); extFor = null; if (state.date) applyTime(state.date);
}).catch((e) => console.warn('Paysage indisponible', e));
const quartier = fetch('models/quartier/tuiles.json').then((r) => r.ok ? r.json() : null).then(async (d) => {
  if (!d || !Array.isArray(d.tuiles)) return; const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); const loader = new GLTFLoader(), g = new THREE.Group(); g.name = 'Quartier'; env.add(g); landscape.quartier = g;
  d.tuiles.forEach((t) => loader.load('models/quartier/' + t.fichier, (gl) => { if (t.pos) gl.scene.position.set(...t.pos); gl.scene.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = true; } }); g.add(gl.scene); extFor = null; }));
}).catch(() => {});
const parcFolk = new THREE.Group(); parcFolk.name = 'Promeneurs'; parcFolk.visible = false;
const distribution = fetch('models/perso/distribution.json').then((r) => r.ok ? r.json() : null).then((d) => { if (d) crowd.applyDistribution(d); }).catch(() => {});
// --- Ciel, soleil et lune calculés pour le lieu, la date et l'heure ---------------------
const sky = new Sky(); sky.scale.setScalar(3000); env.add(sky);
Object.assign(sky.material.uniforms.turbidity, { value: 5 }); sky.material.uniforms.mieCoefficient.value = 0.004; sky.material.uniforms.mieDirectionalG.value = 0.82;
const atmo = createAtmosphere(scene, env);
atmo.setLamps([[-5, 3, -43], [5, 3, -43], [-22, 3, -30], [22, 3, -30], [-8, 3, 30], [9, 3, 40], [2, 3, 55]]); // provisoires : remplacés par les ancres Lumiere_* du paysage
const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(28, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false })); env.add(moonDisc);
const hemi = new THREE.HemisphereLight(0xdde9ff, 0x8a7a55, 0.95), sun = new THREE.DirectionalLight(0xffe2b8, 3), moonL = new THREE.DirectionalLight(0x9fb4ff, 0);
[sun, moonL].forEach(l => { l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 320 }); l.shadow.bias = -0.0006; });
outside.add(hemi, sun, moonL, parcFolk);
const ss = THREE.MathUtils.smoothstep, V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function ephem(date, lat, lon) { const E = ephemRaw(date, lat, lon); E.sun.dir = V3(E.sun.dir); E.moon.dir = V3(E.moon.dir); return E; }
// Paramètres d'URL pour les essais et la démonstration : ?meteo=brouillard|pluie|couvert|brume|voile|clair|vent (ou un objet JSON),
// ?heure=17.5 (heure légale de Paris, décimale), ?date=2026-06-21.
const QS = new URLSearchParams(location.search);
let weather = { source: 'défaut', clouds: 0.1, vis: 30000, rain: 0, wind: 8, temp: null, code: 0 };
function refreshWeather() { return fetchWeather(state.meteo || QS.get('meteo')).then((w) => { weather = w; if (state.date) applyTime(state.date); }); }
const cLow = new THREE.Color(0xff8a3c), cHigh = new THREE.Color(0xfff1dc), cNight = new THREE.Color(0x1c2744), cDay = new THREE.Color(0xdde9ff);
function applyTime(date) {
  const E = ephem(date, SITE.lat, SITE.lon), h = E.sun.alt / RAD, day = ss(h, -7, 6), mUp = E.moon.alt > 0 ? ss(E.moon.alt / RAD, 0, 8) : 0;
  sky.material.uniforms.sunPosition.value.copy(E.sun.dir); sky.material.uniforms.rayleigh.value = 1.1 + 2.4 * (1 - ss(h, 0, 30));
  sun.position.copy(E.sun.dir).multiplyScalar(140); sun.intensity = 3.4 * ss(h, -1.5, 14); sun.color.copy(cLow).lerp(cHigh, ss(h, 1, 24));
  moonL.position.copy(E.moon.dir).multiplyScalar(140); moonL.intensity = (1 - day) * mUp * (0.15 + 0.75 * E.phase);
  sun.castShadow = sun.intensity > 0.05; moonL.castShadow = !sun.castShadow && moonL.intensity > 0.05;
  moonDisc.position.copy(E.moon.dir).multiplyScalar(2400); moonDisc.visible = E.moon.alt > 0; moonDisc.material.color.setScalar(0.25 + 0.75 * (1 - day));
  hemi.intensity = 0.1 + 0.95 * day; hemi.color.copy(cNight).lerp(cDay, day);
  // Météo : voile nuageux, brume, pluie, sols mouillés, réverbères.
  const A = atmo.apply(weather, h, day, E.d, { sun, moon: moonL, hemi }, [casino.group, landscape.root]);
  state.fog = A.fog; scene.fog = state.mode === 'inside' ? null : A.fog; sky.material.uniforms.turbidity.value = 5 + 14 * A.cover;
  if (landscape.api?.wind) landscape.api.wind.uWind.value = atmo.state.wind;
  renderer.toneMappingExposure = state.mode === 'inside' ? 0.9 : 0.42 + 0.14 * day;
  casino.setNight(h < 1); state.night = h < -1; // fenêtres éclairées dès le coucher du soleil landscape.api?.setNight(state.night); ambience?.setNight(state.night); state.day = day; if (casino.setDay) casino.setDay(day);
  // Cartouche : « Arcachon, en direct · 21 h 12 · brume, 9 °C · lune gibbeuse ».
  const p = parisParts(date), hm = `${p.hour} h ${String(p.minute).padStart(2, '0')}`, jour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }).format(date);
  const meteo = weatherLabel(weather) + (weather.temp != null ? `, ${Math.round(weather.temp)} °C` : ''), astre = h > -1 ? (h < 6 ? (p.hour < 12 ? 'soleil levant' : 'soleil couchant') : `soleil à ${Math.round(h)}°`) : moonName(E.elong) + (E.moon.alt > 0 ? '' : ' (couchée)');
  state.live3 = { heure: hm, meteo, astre, sunAlt: h, sunAz: E.sun.az / RAD, moonAlt: E.moon.alt / RAD, phase: E.phase, source: weather.source };
  $('tLabel').textContent = (state.live ? 'Arcachon, en direct' : `Démonstration · ${jour}`) + ` · ${hm} · ${meteo} · ${astre}`;
  $('tLabel').title = weather.source === 'Open-Meteo' ? 'Météo : Open-Meteo (CC BY 4.0)' : weather.source === 'essai' ? 'Météo d\u2019essai' : 'Météo indisponible : temps clair par défaut';
}
// live = vrai : heure réelle d'Arcachon. live = faux : mode démonstration, piloté par les deux curseurs (heure légale de Paris).
function setClock(live) {
  state.live = live; stage.dataset.demo = live ? '0' : '1';
  if (live) { const n = new Date(), p = parisParts(n); state.date = n; $('hour').value = p.hour + p.minute / 60; $('month').value = p.month - 1 + p.day / 31; }
  else { const t = parisParts(new Date()), D = state.demoDay || (state.demoDay = { y: t.year, mo: t.month, d: t.day }); state.date = parisDate(D.y, D.mo, D.d, +$('hour').value); }
  $('bNow').setAttribute('aria-pressed', live); $('bDemo').setAttribute('aria-pressed', !live); applyTime(state.date);
}
const reducedMQ = matchMedia('(prefers-reduced-motion:reduce)');
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true; orbit.maxPolarAngle = Math.PI / 2 - 0.03; orbit.minDistance = 20; orbit.maxDistance = 190;
const state = { mode: 'orbit', night: false, domes: 'verre', anchor: 'ascenseur', offset: 0, yaw: 0, pitch: 0.12, sensor: false, free: true, place: 'parc' };

// Accueil : vue à hauteur d'homme, à l'heure et sous le temps réels d'Arcachon.
const HOME = { x: -15, z: -41, tx: 2, ty: 9.5, tz: -8 };
function homeCam(t) {
  const still = reducedMQ.matches, gy = landscape.api ? landscape.api.height(HOME.x, HOME.z) : 0;
  camera.position.set(HOME.x + (still ? 0 : Math.sin(t * 0.07) * 2.5), gy + 1.65, HOME.z + (still ? 0 : Math.cos(t * 0.07) * 0.6)); camera.lookAt(HOME.tx, HOME.ty, HOME.tz);
}
function home() { camera.position.set(-40, 12, -58); orbit.target.set(0, 8, -3); camera.fov = 50; camera.updateProjectionMatrix(); }

function setMode(mode, viaDoor) {
  state.mode = mode; stage.dataset.mode = mode;
  const ar = mode === 'ar', walk = mode === 'walk', inside = mode === 'inside', home = mode === 'home';
  orbit.enabled = mode === 'orbit' || (inside && !state.free);
  if (home) camera.fov = stage.clientWidth < stage.clientHeight ? 68 : 52;
  walker.enable((walk || inside) && state.free); stage.dataset.free = ((walk || inside) && state.free) ? '1' : '0';
  camera.near = inside ? 0.1 : walk ? 0.15 : 0.3; camera.far = inside ? 400 : 4000;
  outside.visible = !inside; interior.visible = inside; env.visible = !ar;
  scene.background = inside ? new THREE.Color(0x1a120c) : null;
  video.hidden = !ar; $('arBar').hidden = !(ar || walk); $('tools').hidden = ar || walk || inside || home; $('homeBar').hidden = !home; $('back').hidden = home; if ($('bRoom')) $('bRoom').hidden = !inside;
  $('badge').textContent = ar ? 'Réalité augmentée' : walk ? 'Promenade dans le parc · vers 1900' : inside ? 'Salle de bal · évocation' : '';
  if (mode === 'orbit') { orbit.minDistance = 20; orbit.maxDistance = 190; orbit.maxPolarAngle = Math.PI / 2 - 0.03; home(); }
  if (inside) { camera.fov = 70; camera.updateProjectionMatrix(); camera.position.set(0, -398.3, 11); orbit.target.set(0, -396.2, 0); orbit.minDistance = 0.6; orbit.maxDistance = 12.5; orbit.maxPolarAngle = Math.PI * 0.72; if (!viaDoor) enterRoom(state.room || 'bal'); }
  if (ar || walk) { camera.fov = 62; camera.updateProjectionMatrix(); if (!viaDoor) place(); }
  if (walk || ar || home || mode === 'orbit') setPlaceName('parc');
  applySound();
  parcFolk.visible = walk && state.free;
  if (!inside) ['bal', 'cafe', 'jeux'].forEach((n) => crowd.release(n));
  if ((walk || inside) && state.free) hint();
  scene.fog = inside || ar ? null : (state.fog || null);
  if (!ar) stopCam();
  if (ar) setClock(true); else applyTime(state.date);
  resize();
}
// Entre dans une salle. spawn (facultatif) : [x, z, cap] dans le repère de la salle.
function enterRoom(name, spawn) {
  veil(true, ROOMS[name].label.split(' · ')[0], 0.05);
  ['bal', 'cafe', 'jeux'].forEach((n) => { if (n !== name) crowd.release(n); }); // on ne garde en mémoire que les personnages de la salle visitée
  state.room = name; $('badge').textContent = 'Chargement de la salle…'; if ($('bRoom')) $('bRoom').hidden = false; window.__roomReady = null; portalArmed = false;
  rooms.enter(name, (room) => {
    if (!room) { $('badge').textContent = 'Salle indisponible'; veil(false); return; }
    $('badge').textContent = ROOMS[name].label;
    if ($('bRoom')) $('bRoom').querySelector('span').textContent = { bal: 'Aller au café-bar', cafe: 'Aller à la salle de jeux', jeux: 'Retour à la salle de bal' }[name];
    const oy = interior.position.y, sp = spawn || room.def.spawn;
    distribution.then(() => {
      crowd.populate(name, { group: room.g, anchors: room.anchors, yaws: room.yaws, grid: room.grid, collider: room.collider, floorY: 0, envMap: room.envMap, entry: room.entry, dance: room.def.dance });
      walker.setPlace(room.collider, interior.position, () => crowd.obstacles(name)); walker.pos.y = 0; walker.teleport(sp[0], sp[1], sp[2], 0); walker.state.pitch = 0;
      if (!state.free) { const e = room.anchors.Ancre_entree || room.centre, c = room.centre; camera.position.set(e.x, oy + 1.6, e.z); const dir = new THREE.Vector3(c.x - e.x, 0, c.z - e.z).normalize(); orbit.target.set(e.x + dir.x * 2.5, oy + 1.55, e.z + dir.z * 2.5); orbit.update(); }
      setPlaceName(name); window.__roomReady = name; veilWait = { name, t: performance.now() };
    });
  }, (k) => veil(true, null, 0.05 + 0.75 * k));
}
// --- Extérieur : collisions (bâtiment, sol, troncs) et promeneurs -------------------------
let extCollider = null, extFor = null;
function loops() { // allées par défaut, remplacées par les ancres Ancre_promenade_NN du paysage quand il est livré
  if (landscape.loops) return landscape.loops;
  const A = [], rect = [[-25, -29], [25, -29], [25, 23], [-25, 23]];
  rect.forEach((p, i) => { const q = rect[(i + 1) % 4], n = Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4); for (let k = 0; k < n; k++) A.push({ x: p[0] + (q[0] - p[0]) * k / n, z: p[1] + (q[1] - p[1]) * k / n }); });
  const B = []; for (let z = 25; z <= 57; z += 4) B.push({ x: 2.2, z }); for (let z = 57; z >= 25; z -= 4) B.push({ x: -1.2, z });
  return [A, B];
}
function ensureOutside() {
  const key = (casino.isGLB ? 'glb' : 'proc') + (landscape.root ? '+paysage' : '') + (landscape.quartier ? '+q' + landscape.quartier.children.length : '');
  if (extCollider && extFor === key) return;
  const roots = [casino.group]; if (landscape.api) roots.push(...landscape.api.colliders); else roots.push(...env.children.filter((o, i) => i === 0 || (o.isInstancedMesh && i === 2)));
  if (landscape.quartier) roots.push(landscape.quartier);
  extCollider = buildCollider(roots, outside, { skip: /^(Coupole|Figurant|Nappes|Lumiere|Arbres)/ }); extFor = key;
  Promise.all([distribution, landscapeReady]).then(() => { const P = crowd.populate('parc', { group: parcFolk, anchors: {}, yaws: {}, grid: null, collider: extCollider, floorY: 0, envMap: null, loops: loops(), shadows: true }); P.collider = extCollider; });
}
function enterPark(x, z, yaw, y) {
  ensureOutside(); walker.setPlace(extCollider, null, () => crowd.obstacles('parc'));
  if (y == null) { // point de départ dégagé : on s'écarte d'un banc ou d'un réverbère s'il y en a un à cet endroit
    const probe = new THREE.Vector3(); for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, 3]]) { const f = extCollider.floor(x + dx, 30, z + dz, 70) ?? 0; probe.set(x + dx, f, z + dz); if (!extCollider.pushOut(probe, WALK.radius + 0.15, 0.55, 1.5)) { x += dx; z += dz; break; } }
    y = (extCollider.floor(x, 30, z, 70) ?? 0) + 0.3;
  }
  walker.pos.y = y; walker.teleport(x, z, yaw, y); walker.state.pitch = 0.05;
}
// --- Portes : passer d'un lieu à l'autre en marchant -----------------------------------------
const DOORS = [-2.7, 0, 2.7]; let portalArmed = false;
const PORTALS = {
  parc: DOORS.map((xd) => ({ test: (p) => Math.abs(p.x - xd) < 0.85 && p.z > -11.0 && p.z < -9.3 && Math.abs(p.y - 3.7) < 0.7, go: () => { setMode('inside', true); enterRoom('bal', [xd, -8.1, Math.PI]); } })),
  bal: DOORS.map((xd) => ({ test: (p) => Math.abs(p.x - xd) < 0.85 && p.z < -8.9, go: () => { setMode('walk', true); enterPark(xd, -11.9, 0, 3.7); } })),
  jeux: [{ test: (p) => Math.abs(p.x - 1.6) < 0.85 && p.z < -7.3, go: () => enterRoom('cafe') }],
  cafe: [{ test: (p) => p.x < -2.6 && Math.abs(p.z + 1.6) < 0.75, go: () => enterRoom('jeux') }],
};
function checkPortals() {
  const list = PORTALS[state.place]; if (!list) return; const p = walker.pos, hit = list.find((d) => d.test(p));
  if (!hit) { portalArmed = true; return; } if (!portalArmed) return; portalArmed = false; hit.go();
}
function setPlaceName(name) { if (state.place !== name) portalArmed = false; state.place = name; ambience?.setPlace(name); try { window.__casino?.setPlace?.(name); } catch (e) { console.warn(e); } }
// Voile de chargement : on ne montre une salle que lorsque le décor ET les personnages sont prêts.
let veilWait = null;
function veil(on, title, k) { const v = $('veil'); if (title) v.querySelector('b').textContent = title; if (k != null) v.querySelector('i').style.width = Math.round(k * 100) + '%'; v.classList.toggle('on', on); }
let hinted = 0;
function hint() { if (hinted++ > 1) return; const touch = matchMedia('(pointer:coarse)').matches; say(touch ? 'Manette à gauche pour marcher, glissez le doigt à droite pour regarder.' : 'Touches ZQSD (ou WASD, ou flèches) pour marcher, glissez la souris pour regarder. Maj pour presser le pas.'); setTimeout(() => { if (/pour marcher/.test(note.textContent)) say(''); }, 6000); }
function place() {
  const a = ANCHORS[state.anchor]; camera.position.set(a.x, 1.6, a.z); if (!state.sensor) { state.yaw = Math.atan2(a.x, a.z); }
  if (state.mode === 'walk' && state.free) enterPark(a.x, a.z, Math.atan2(a.x, a.z));
}

// --- Orientation du téléphone (boussole + gyroscope) -------------------------------
const zee = new THREE.Vector3(0, 0, 1), eul = new THREE.Euler(), qa = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), qT = new THREE.Quaternion();
let gotAbs = false;
function onOrient(e) {
  if (e.alpha == null) return;
  const abs = e.webkitCompassHeading != null || e.absolute || e.type === 'deviceorientationabsolute';
  if (gotAbs && !abs) return; if (abs) gotAbs = true;
  const alpha = e.webkitCompassHeading != null ? 360 - e.webkitCompassHeading : e.alpha;
  const R = THREE.MathUtils.degToRad, o = R(screen.orientation?.angle ?? 0);
  eul.set(R(e.beta), R(alpha + state.offset + SITE.bearing), -R(e.gamma), 'YXZ');
  qT.setFromEuler(eul).multiply(q1).multiply(qa.setFromAxisAngle(zee, -o)); state.sensor = true;
}
let dragging = null;
canvas.addEventListener('pointerdown', (e) => { if (state.mode === 'ar' || (state.mode === 'walk' && !state.free)) dragging = [e.clientX, e.clientY]; });
addEventListener('pointerup', () => dragging = null);
addEventListener('pointermove', (e) => {
  if (!dragging || state.sensor) return;
  state.yaw += (e.clientX - dragging[0]) * 0.005; state.pitch = THREE.MathUtils.clamp(state.pitch + (e.clientY - dragging[1]) * 0.004, -0.6, 1.2); dragging = [e.clientX, e.clientY];
});

// --- Caméra ----------------------------------------------------------------------
let stream = null;
function stopCam() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }
const say = (t) => { note.textContent = t; note.hidden = !t; };
async function startAR() {
  say('');
  const motionP = (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) ? DeviceOrientationEvent.requestPermission().catch(() => 'denied') : Promise.resolve('granted');
  try {
    const perms = await Promise.race([window.claude?.use?.('permissions') ?? null, new Promise(r => setTimeout(() => r(null), 1200))]);
    await perms?.request?.(['camera', 'motion']);
  } catch { }
  await motionP;
  addEventListener('deviceorientationabsolute', onOrient); addEventListener('deviceorientation', onOrient);
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
    video.srcObject = stream; await video.play(); setMode('ar');
    setTimeout(() => { if (!state.sensor && state.mode === 'ar') say("Boussole indisponible : faites glisser l'image pour orienter le casino."); }, 1800);
  } catch (err) {
    setMode('walk');
    say("Caméra indisponible ici. Ouvrez cette page dans le navigateur du téléphone (Chrome ou Safari), pas dans l'appli Claude. En attendant, voici la vue piéton : faites glisser pour regarder autour de vous.");
  }
}
// GPS : uniquement quand la page est hébergée hors de Claude (site public derrière le QR code).
function tryGPS() {
  if (!navigator.geolocation) return say('GPS indisponible sur cette page.');
  navigator.geolocation.getCurrentPosition((p) => {
    const x = (p.coords.longitude - SITE.lon) * 111320 * Math.cos(SITE.lat * Math.PI / 180), z = -(p.coords.latitude - SITE.lat) * 110574;
    if (Math.hypot(x, z) > 300) return say('Vous êtes à plus de 300 m du parc Mauresque : position du QR code conservée.');
    if (state.mode === 'walk' && state.free) enterPark(x, z, walker.state.yaw); else camera.position.set(x, 1.6, z); say(`Position GPS utilisée (précision ± ${Math.round(p.coords.accuracy)} m).`);
  }, () => say('GPS refusé ou indisponible ici : position du QR code conservée.'), { enableHighAccuracy: true, timeout: 8000 });
}

// --- Interface -------------------------------------------------------------------
$('bAR').onclick = startAR;
$('bWalk').onclick = () => { say(''); setMode('walk'); };
$('bIn').onclick = () => { say(''); setMode('inside'); };
$('back').onclick = () => { say(''); setMode('home'); };
$('bSon').onclick = () => setSound(!sonWanted);
$('bRecit').onclick = () => { const on = $('bRecit').getAttribute('aria-pressed') !== 'true'; $('bRecit').setAttribute('aria-pressed', on); if (on && !sonWanted) setSound(true); else applySound(); ambience?.setNarration(on); if (!on) $('caption').hidden = true; };
$('bPark').onclick = () => { say(''); setMode('walk'); };
// Observatoire Sainte-Cécile : on y monte par un fondu (ou à pied si la géométrie livrée le permet).
function goObservatory() { const o = landscape.api?.observatoire; if (!o) return; say(''); stage.classList.add('fade'); setTimeout(() => { setMode('walk', true); enterPark(o.x, o.z, Math.PI / 2, o.y + 0.2); walker.state.pitch = 0; stage.classList.remove('fade'); }, 450); }
$('bObs').onclick = $('bObs2').onclick = goObservatory;
$('bOrbit').onclick = () => { say(''); setMode('orbit'); };
$('bIn2').onclick = () => { say(''); setMode('inside'); };
$('bAR2').onclick = startAR;
$('bNow').onclick = () => { state.meteo = null; state.demoDay = null; $('meteo').value = ''; setClock(true); refreshWeather(); };
$('bDemo').onclick = () => { if (state.live) setClock(false); else $('bNow').onclick(); };
$('meteo').onchange = () => { state.meteo = $('meteo').value || null; refreshWeather(); };
$('hour').oninput = () => setClock(false);
$('month').oninput = () => { const mo = +$('month').value; state.demoDay = { y: parisParts(new Date()).year, mo: Math.floor(mo) + 1, d: 1 + Math.floor((mo % 1) * 28) }; setClock(false); };
setInterval(() => { if (state.live) setClock(true); }, 60000);
$('bDome').onclick = () => { state.domes = state.domes === 'verre' ? 'zinc' : 'verre'; casino.setDomes(state.domes); $('bDome').querySelector('span').textContent = state.domes === 'verre' ? 'Coupoles en zinc (1920)' : 'Coupoles de verre (1900)'; };
$('bGPS').onclick = tryGPS;
const sel = $('anchor'); Object.entries(ANCHORS).forEach(([k, a]) => sel.add(new Option(a.label, k)));
sel.onchange = () => { state.anchor = sel.value; place(); };
$('offset').oninput = (e) => { state.offset = +e.target.value; $('offV').textContent = (state.offset > 0 ? '+' : '') + state.offset + '°'; };

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false);
  camera.aspect = w / h; if (state.mode === 'orbit') camera.fov = w < h ? 62 : 45; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); new ResizeObserver(resize).observe(stage);
state.date = new Date(); setMode('home');
if (QS.get('heure') || QS.get('date')) { // essai : date et heure légales imposées
  const d = (QS.get('date') || '').split('-').map(Number), p = parisParts(new Date()); $('hour').value = QS.get('heure') ?? (p.hour + p.minute / 60); if (d.length === 3) state.demoDay = { y: d[0], mo: d[1], d: d[2] }; setClock(false);
} else setClock(true);
refreshWeather(); setInterval(refreshWeather, 600000);
let spin = true; canvas.addEventListener('pointerdown', () => spin = false, { once: true });
const perf = { ms: 0, fps: 0, frames: 0 }, playerXZ = { x: 0, z: 0 };
let last = performance.now();
function tick(now = performance.now(), forcedDt, noRender) {
  const real = (now - last) / 1000, dt = forcedDt ?? Math.min(0.1, Math.max(0, real)); last = now;
  const free = state.free && (state.mode === 'walk' || state.mode === 'inside');
  if (state.mode === 'orbit' || (state.mode === 'inside' && !state.free)) { orbit.autoRotate = spin && state.mode === 'orbit' && !reducedMQ.matches; orbit.autoRotateSpeed = 0.5; orbit.update(); }
  else if (state.mode === 'home') homeCam(now / 1000);
  else if (state.sensor) camera.quaternion.slerp(qT, 0.3);
  else if (!free) camera.quaternion.setFromEuler(eul.set(state.pitch, state.yaw + THREE.MathUtils.degToRad(state.offset), 0, 'YXZ'));
  if (free) {
    const ready = state.mode === 'walk' ? state.place === 'parc' : (window.__roomReady === state.room && state.place === state.room);
    walker.state.external = state.sensor && state.mode === 'walk'; if (ready) walker.update(dt);
    if (state.place === 'parc') { const p = walker.pos, d = Math.hypot(p.x, p.z), R = landscape.api ? 260 : 150; if (d > R) { p.x *= R / d; p.z *= R / d; walker.apply(0); } }
    if (ready) checkPortals();
    // Cartouche d'orientation sur la plate-forme de l'observatoire.
    const ob = landscape.api?.observatoire, on = !!ob && state.place === 'parc' && Math.hypot(walker.pos.x - ob.x, walker.pos.z - ob.z) < 8 && Math.abs(walker.pos.y - ob.y) < 3;
    if (on !== !$('compass').hidden) $('compass').hidden = !on;
    if (on && perf.frames % 6 === 0) { const b = ((-walker.state.yaw / RAD) % 360 + 360) % 360, cas = (Math.atan2(-walker.pos.x, walker.pos.z) / RAD + 360) % 360, marks = [[0, 'nord'], [20, 'le Bassin'], [90, 'est'], [cas, 'le casino'], [180, 'sud'], [215, 'dune du Pilat'], [270, 'ouest'], [300, 'Cap Ferret']]; let best = null, bd = 30; marks.forEach(([a, n]) => { const d = Math.abs(((a - b + 540) % 360) - 180); if (d < bd) { bd = d; best = n; } }); $('compass').textContent = 'Vous regardez vers ' + (best || ['le nord', 'le nord-est', 'l\u2019est', 'le sud-est', 'le sud', 'le sud-ouest', 'l\u2019ouest', 'le nord-ouest'][Math.round(b / 45) % 8]); }
  }
  if (state.mode === 'inside' || state.mode === 'walk') { playerXZ.x = free ? walker.pos.x : 1e6; playerXZ.z = free ? walker.pos.z : 1e6; crowd.update(state.place, dt, now / 1000, camera, playerXZ, reducedMQ.matches); }
  if (landscape.api && state.mode !== 'inside') { landscape.api.update(camera.position); if (landscape.api.wind) landscape.api.wind.uTime.value = now / 1000; }
  if (state.mode !== 'inside' && state.mode !== 'ar') atmo.frame(dt, now / 1000, camera.position);
  if (veilWait && (crowd.ready(veilWait.name) || now - veilWait.t > 25000)) { veil(true, null, 1); veilWait = null; setTimeout(() => veil(false), 150); } else if (veilWait) veil(true, null, 0.85);
  if (noRender) return;
  renderer.render(scene, camera);
  if (forcedDt == null && real > 0) { perf.ms += (real * 1000 - perf.ms) * (perf.frames < 5 ? 0.5 : 0.08); perf.fps = 1000 / Math.max(perf.ms, 0.01); perf.frames++; }
}
renderer.setAnimationLoop((t) => tick(performance.now()));
loadCasinoGLB(casino, 'models/casino.glb', renderer, (st, f) => {
  if (st === 'ready') { casino.setDomes(state.domes); casino.setNight(state.night); casino.setDay(state.day ?? 1); window.__casinoReady = true; }
  if (st === 'error') { window.__casinoReady = 'error'; }
});
if ($('bRoom')) $('bRoom').onclick = () => enterRoom({ bal: 'cafe', cafe: 'jeux', jeux: 'bal' }[state.room] || 'bal');
window.__casino = { setMode, enterRoom, enterPark, setTime(h, mo) { $('hour').value = h; if (mo != null) { $('month').value = mo; $('month').oninput(); } else setClock(false); }, state, camera, orbit, walker, crowd, rooms, perf, tick, renderer, scene,
  // Point d'accroche du module son : appelé à chaque changement de lieu ('parc' | 'bal' | 'cafe' | 'jeux'). Le module peut remplacer cette fonction.
  setPlace(name) { dispatchEvent(new CustomEvent('casino:place', { detail: name })); },
  get collider() { return walker.collider; },
  // Banc d'essai : avance la simulation de `s` secondes à pas fixe, sans attendre l'horloge. keys : touches tenues (codes physiques).
  advance(s, keys = [], fps = 30) { keys.forEach((k) => dispatchEvent(new KeyboardEvent('keydown', { code: k }))); const n = Math.round(s * fps); for (let i = 0; i < n; i++) tick(performance.now(), 1 / fps, true); keys.forEach((k) => dispatchEvent(new KeyboardEvent('keyup', { code: k }))); tick(performance.now(), 0); return walker.pos.toArray(); } };
