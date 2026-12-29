import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { buildCasino, buildEnvironment, buildInterior } from './model.js';
import { loadCasinoGLB } from './casino-glb.js';
import { createRooms, ROOMS } from './rooms.js';

// Géoréférencement (WGS84) relevé sur l'orthophoto IGN : centre de l'emprise et points d'observation.
const SITE = { lat: 44.65883, lon: -1.17285, bearing: 0 };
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
interior.position.set(0, -400, 0); interior.visible = false; scene.add(interior);
const rooms = createRooms(interior, renderer);
// --- Ciel, soleil et lune calculés pour le lieu, la date et l'heure ---------------------
const sky = new Sky(); sky.scale.setScalar(3000); env.add(sky);
Object.assign(sky.material.uniforms.turbidity, { value: 5 }); sky.material.uniforms.mieCoefficient.value = 0.004; sky.material.uniforms.mieDirectionalG.value = 0.82;
const starGeo = new THREE.BufferGeometry(), sp = [];
for (let i = 0; i < 700; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < 0.03) v.y = Math.abs(v.y) + 0.03; v.normalize().multiplyScalar(2500); sp.push(v.x, v.y, v.z); }
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false })); env.add(stars);
const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(28, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false })); env.add(moonDisc);
const hemi = new THREE.HemisphereLight(0xdde9ff, 0x8a7a55, 0.95), sun = new THREE.DirectionalLight(0xffe2b8, 3), moonL = new THREE.DirectionalLight(0x9fb4ff, 0);
[sun, moonL].forEach(l => { l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 320 }); l.shadow.bias = -0.0006; });
outside.add(hemi, sun, moonL);
const RAD = Math.PI / 180, ss = THREE.MathUtils.smoothstep;
function horiz(ra, dec, d, lat, lon) {
  const lst = ((18.697374558 + 24.06570982441908 * d) % 24 * 15 + lon) * RAD, ha = lst - ra, f = lat * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) + Math.PI;
  return { alt, az, dir: new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)) };
}
function ephem(date, lat, lon) {
  const d = date / 86400000 - 10957.5, e = (23.439 - 3.6e-7 * d) * RAD;
  const g = (357.529 + 0.98560028 * d) * RAD, Ls = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const s = horiz(Math.atan2(Math.cos(e) * Math.sin(Ls), Math.cos(Ls)), Math.asin(Math.sin(e) * Math.sin(Ls)), d, lat, lon);
  const Lm = (218.316 + 13.176396 * d + 6.289 * Math.sin((134.963 + 13.064993 * d) * RAD)) * RAD, Bm = 5.128 * Math.sin((93.272 + 13.22935 * d) * RAD) * RAD;
  const m = horiz(Math.atan2(Math.sin(Lm) * Math.cos(e) - Math.tan(Bm) * Math.sin(e), Math.cos(Lm)), Math.asin(Math.sin(Bm) * Math.cos(e) + Math.cos(Bm) * Math.sin(e) * Math.sin(Lm)), d, lat, lon);
  return { sun: s, moon: m, phase: (1 - Math.cos(Lm - Ls)) / 2 };
}
const cLow = new THREE.Color(0xff8a3c), cHigh = new THREE.Color(0xfff1dc), cNight = new THREE.Color(0x1c2744), cDay = new THREE.Color(0xdde9ff);
function applyTime(date) {
  const E = ephem(date, SITE.lat, SITE.lon), h = E.sun.alt / RAD, day = ss(h, -7, 6), mUp = E.moon.alt > 0 ? ss(E.moon.alt / RAD, 0, 8) : 0;
  sky.material.uniforms.sunPosition.value.copy(E.sun.dir); sky.material.uniforms.rayleigh.value = 1.1 + 2.4 * (1 - ss(h, 0, 30));
  sun.position.copy(E.sun.dir).multiplyScalar(140); sun.intensity = 3.4 * ss(h, -1.5, 14); sun.color.copy(cLow).lerp(cHigh, ss(h, 1, 24));
  moonL.position.copy(E.moon.dir).multiplyScalar(140); moonL.intensity = (1 - day) * mUp * (0.15 + 0.75 * E.phase);
  sun.castShadow = sun.intensity > 0.05; moonL.castShadow = !sun.castShadow && moonL.intensity > 0.05;
  moonDisc.position.copy(E.moon.dir).multiplyScalar(2400); moonDisc.visible = E.moon.alt > 0; moonDisc.material.color.setScalar(0.25 + 0.75 * (1 - day));
  hemi.intensity = 0.1 + 0.95 * day; hemi.color.copy(cNight).lerp(cDay, day);
  stars.material.opacity = (1 - day) * 0.9;
  renderer.toneMappingExposure = state.mode === 'inside' ? 0.9 : 0.42 + 0.14 * day;
  casino.setNight(h < -1); state.night = h < -1; state.day = day; if (casino.setDay) casino.setDay(day);
  const pct = Math.round(E.phase * 100);
  $('tLabel').textContent = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' · ' + date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    + (h > -1 ? ` · soleil à ${Math.round(h)}° au-dessus de l'horizon` : E.moon.alt > 0 ? ` · nuit, lune éclairée à ${pct} %` : ' · nuit sans lune');
}
function setClock(live) {
  state.live = live;
  if (live) { const n = new Date(); state.date = n; $('hour').value = n.getHours() + n.getMinutes() / 60; $('month').value = n.getMonth() + n.getDate() / 31; }
  else { const y = new Date().getFullYear(), mo = +$('month').value, hr = +$('hour').value; state.date = new Date(y, Math.floor(mo), 1 + Math.floor((mo % 1) * 28), Math.floor(hr), Math.round((hr % 1) * 60)); }
  $('bNow').setAttribute('aria-pressed', live); applyTime(state.date);
}
const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true; orbit.maxPolarAngle = Math.PI / 2 - 0.03; orbit.minDistance = 20; orbit.maxDistance = 190;
const state = { mode: 'orbit', night: false, domes: 'verre', anchor: 'ascenseur', offset: 0, yaw: 0, pitch: 0.12, sensor: false };

function home() { camera.position.set(-40, 12, -58); orbit.target.set(0, 8, -3); camera.fov = 50; camera.updateProjectionMatrix(); }

function setMode(mode) {
  state.mode = mode; stage.dataset.mode = mode;
  const ar = mode === 'ar', walk = mode === 'walk', inside = mode === 'inside';
  orbit.enabled = mode === 'orbit' || inside;
  outside.visible = !inside; interior.visible = inside; env.visible = !ar;
  scene.background = inside ? new THREE.Color(0x1a120c) : null;
  video.hidden = !ar; $('arBar').hidden = !(ar || walk); $('tools').hidden = ar || walk || inside; $('back').hidden = mode === 'orbit'; if ($('bRoom')) $('bRoom').hidden = !inside;
  $('badge').textContent = ar ? 'Réalité augmentée' : walk ? 'Vue piéton, comme sur place' : inside ? 'Salle de bal · évocation' : '';
  if (mode === 'orbit') { orbit.minDistance = 20; orbit.maxDistance = 190; orbit.maxPolarAngle = Math.PI / 2 - 0.03; home(); }
  if (inside) { camera.fov = 70; camera.updateProjectionMatrix(); camera.position.set(0, -398.3, 11); orbit.target.set(0, -396.2, 0); orbit.minDistance = 0.6; orbit.maxDistance = 12.5; orbit.maxPolarAngle = Math.PI * 0.72; enterRoom(state.room || 'bal'); }
  if (ar || walk) { camera.fov = 62; camera.updateProjectionMatrix(); place(); }
  if (!ar) stopCam();
  if (ar) setClock(true); else applyTime(state.date);
  resize();
}
function enterRoom(name) {
  state.room = name; $('badge').textContent = 'Chargement de la salle…'; if ($('bRoom')) $('bRoom').hidden = false;
  rooms.enter(name, (room) => {
    if (!room) { $('badge').textContent = 'Salle indisponible'; return; }
    $('badge').textContent = ROOMS[name].label;
    if ($('bRoom')) $('bRoom').querySelector('span').textContent = { bal: 'Aller au café-bar', cafe: 'Aller à la salle de jeux', jeux: 'Retour à la salle de bal' }[name];
    const e = room.anchors.Ancre_entree || room.centre, c = room.centre, oy = interior.position.y;
    camera.position.set(e.x, oy + 1.6, e.z);
    const dir = new THREE.Vector3(c.x - e.x, 0, c.z - e.z).normalize();
    orbit.target.set(e.x + dir.x * 2.5, oy + 1.55, e.z + dir.z * 2.5); orbit.update(); window.__roomReady = name;
  });
}
function place() { const a = ANCHORS[state.anchor]; camera.position.set(a.x, 1.6, a.z); if (!state.sensor) { state.yaw = Math.atan2(a.x, a.z); } }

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
canvas.addEventListener('pointerdown', (e) => { if (state.mode === 'ar' || state.mode === 'walk') dragging = [e.clientX, e.clientY]; });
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
    camera.position.set(x, 1.6, z); say(`Position GPS utilisée (précision ± ${Math.round(p.coords.accuracy)} m).`);
  }, () => say('GPS refusé ou indisponible ici : position du QR code conservée.'), { enableHighAccuracy: true, timeout: 8000 });
}

// --- Interface -------------------------------------------------------------------
$('bAR').onclick = startAR;
$('bWalk').onclick = () => { say(''); setMode('walk'); };
$('bIn').onclick = () => { say(''); setMode('inside'); };
$('back').onclick = () => { say(''); setMode('orbit'); };
$('bNow').onclick = () => setClock(true);
$('hour').oninput = $('month').oninput = () => setClock(false);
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
state.date = new Date(); $('hour').value = 18.5; $('month').value = 5.6; setMode('orbit'); setClock(false);
let spin = true; canvas.addEventListener('pointerdown', () => spin = false, { once: true });
renderer.setAnimationLoop(() => {
  if (state.mode === 'orbit' || state.mode === 'inside') { orbit.autoRotate = spin && state.mode === 'orbit' && !matchMedia('(prefers-reduced-motion:reduce)').matches; orbit.autoRotateSpeed = 0.5; orbit.update(); }
  else if (state.sensor) camera.quaternion.slerp(qT, 0.3);
  else camera.quaternion.setFromEuler(eul.set(state.pitch, state.yaw + THREE.MathUtils.degToRad(state.offset), 0, 'YXZ'));
  if (state.mode === 'inside') rooms.update(performance.now() / 1000, camera, matchMedia('(prefers-reduced-motion:reduce)').matches);
  renderer.render(scene, camera);
});
loadCasinoGLB(casino, 'models/casino.glb', renderer, (st, f) => {
  if (st === 'ready') { casino.setDomes(state.domes); casino.setNight(state.night); casino.setDay(state.day ?? 1); window.__casinoReady = true; }
  if (st === 'error') { window.__casinoReady = 'error'; }
});
if ($('bRoom')) $('bRoom').onclick = () => enterRoom({ bal: 'cafe', cafe: 'jeux', jeux: 'bal' }[state.room] || 'bal');
window.__casino = { setMode, enterRoom, setTime(h, mo) { $('hour').value = h; if (mo != null) $('month').value = mo; setClock(false); }, state, camera, orbit };
