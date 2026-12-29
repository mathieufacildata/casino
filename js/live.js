// « Jumeau numérique » : météo réelle d'Arcachon (Open-Meteo), voile nuageux, brume, pluie, étoiles vraies, réverbères à gaz.
// Open-Meteo : appel sans clé depuis le navigateur ; gratuit pour un usage NON COMMERCIAL seulement (moins de 10 000 appels par jour),
// données sous licence CC BY 4.0 (mention « Météo : Open-Meteo » à afficher). Un site commercial doit prendre une formule payante.
import * as THREE from 'three';
import { horiz, STARS, RAD } from './astro.js';

export const SITE = { lat: 44.6589, lon: -1.1728 };
const CLAIR = { source: 'défaut', clouds: 0.1, vis: 30000, rain: 0, wind: 8, temp: null, code: 0 };
const TESTS = {
  clair: { clouds: 0.05, vis: 40000, rain: 0, wind: 6, temp: 18, code: 0 }, voile: { clouds: 0.45, vis: 20000, rain: 0, wind: 10, temp: 16, code: 2 },
  couvert: { clouds: 1, vis: 12000, rain: 0, wind: 14, temp: 12, code: 3 }, brume: { clouds: 0.7, vis: 2500, rain: 0, wind: 5, temp: 9, code: 45 },
  brouillard: { clouds: 1, vis: 180, rain: 0, wind: 3, temp: 7, code: 45 }, pluie: { clouds: 1, vis: 6000, rain: 1.2, wind: 22, temp: 11, code: 61 },
  vent: { clouds: 0.3, vis: 25000, rain: 0, wind: 55, temp: 14, code: 1 },
};
export function weatherLabel(w) {
  const c = w.code;
  if (c === 45 || c === 48 || w.vis < 1000) return 'brouillard'; if (w.vis < 5000 && w.rain <= 0) return 'brume';
  if (c >= 95) return 'orage'; if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'neige';
  if (c >= 51 && c <= 57) return 'bruine'; if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82) || w.rain > 0.05) return w.rain > 2.5 ? 'forte pluie' : 'pluie';
  return w.clouds > 0.85 ? 'ciel couvert' : w.clouds > 0.5 ? 'ciel nuageux' : w.clouds > 0.2 ? 'ciel voilé' : 'ciel clair';
}
// Météo courante. `test` : nom d'un préréglage (clair, voile, couvert, brume, brouillard, pluie, vent) ou objet JSON ; sans réseau : temps clair.
export async function fetchWeather(test) {
  if (test) { let t = TESTS[test]; if (!t) { try { t = JSON.parse(test); } catch { t = null; } } return Object.assign({}, CLAIR, t || {}, { source: 'essai' }); }
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${SITE.lat}&longitude=${SITE.lon}&current=temperature_2m,cloud_cover,visibility,precipitation,rain,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,is_day&timezone=Europe%2FParis`, { signal: ctl.signal });
    clearTimeout(to); if (!r.ok) return Object.assign({}, CLAIR);
    const c = (await r.json()).current || {}, num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    return { source: 'Open-Meteo', clouds: num(c.cloud_cover, 10) / 100, vis: num(c.visibility, 30000), rain: num(c.precipitation, num(c.rain, 0)), wind: num(c.wind_speed_10m, 8), gusts: num(c.wind_gusts_10m, 0), windDir: num(c.wind_direction_10m, 270), temp: num(c.temperature_2m, null), code: num(c.weather_code, 0), time: c.time };
  } catch { return Object.assign({}, CLAIR); }
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,214,150,1)'); gr.addColorStop(0.25, 'rgba(255,170,90,0.45)'); gr.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Crée les objets d'atmosphère dans `env` (groupe du décor extérieur) et renvoie de quoi les piloter.
export function createAtmosphere(scene, env) {
  // Étoiles : catalogue de constellations + semis de fond, placés selon l'heure sidérale du lieu.
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cat = STARS.map(([h, d, m]) => [h * 15 * RAD, d * RAD, m]);
  for (let i = 0; i < 520; i++) cat.push([rnd() * 2 * Math.PI, Math.asin(rnd() * 2 - 1), 3.2 + rnd() * 2.3]);
  const sp = new Float32Array(cat.length * 3), sc = new Float32Array(cat.length * 3);
  cat.forEach(([, , m], i) => { const b = THREE.MathUtils.clamp(1.15 - m * 0.19, 0.12, 1.4); sc.set([b, b, b * (0.9 + rnd() * 0.2)], i * 3); });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false })); stars.frustumCulled = false; env.add(stars);
  function placeStars(d) { cat.forEach(([ra, dec], i) => { const v = horiz(ra, dec, d, SITE.lat, SITE.lon).dir; sp[i * 3] = v[0] * 2500; sp[i * 3 + 1] = v[1] * 2500; sp[i * 3 + 2] = v[2] * 2500; }); sg.attributes.position.needsUpdate = true; }
  // Voile : nuages et brume vus comme un dôme gris plus ou moins opaque, devant le ciel, la lune et les étoiles.
  const veil = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 12), new THREE.MeshBasicMaterial({ color: 0x9aa3ab, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false })); veil.renderOrder = 1; env.add(veil);
  const fog = new THREE.FogExp2(0x9aa3ab, 0.0001);
  // Pluie : traits fins dans un volume qui suit le visiteur.
  const N = 1400, rp = new Float32Array(N * 6), rv = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (rnd() - 0.5) * 36, y = rnd() * 16, z = (rnd() - 0.5) * 36; rp.set([x, y, z, x, y - 0.45, z], i * 6); rv[i] = 9 + rnd() * 4; }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc9d4de, transparent: true, opacity: 0.35, fog: false, depthWrite: false })); rain.frustumCulled = false; rain.visible = false; env.add(rain);
  // Réverbères à gaz : un halo par lanterne, et quatre vraies lumières promenées sur les lanternes les plus proches du visiteur.
  const lamps = new THREE.Group(); lamps.name = 'Reverberes_gaz'; lamps.visible = false; env.add(lamps);
  const glow = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.9 });
  const pool = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffa85a, 0, 22, 1.7); lamps.add(l); return l; }); let spots = [], sprites = [];
  function setLamps(list) { sprites.forEach((s) => lamps.remove(s)); spots = list.map((p) => new THREE.Vector3(...p)); sprites = spots.map((p) => { const s = new THREE.Sprite(glow); s.position.copy(p); s.scale.setScalar(1.5); lamps.add(s); return s; }); }
  const wet = new Map(); let state = { w: CLAIR, day: 1, lit: false, haze: 0 }, tAssign = 0;
  const cDay = new THREE.Color(0xaab3bb), cDusk = new THREE.Color(0x6d6a72), cNight = new THREE.Color(0x05070c), col = new THREE.Color();
  return {
    stars, veil, rain, lamps, setLamps, get state() { return state; },
    // À appeler quand l'heure ou la météo change. sunAlt en degrés, day de 0 (nuit) à 1 (jour), d = jours depuis J2000.
    apply(w, sunAlt, day, d, lights, wetRoots) {
      placeStars(d);
      const clouds = THREE.MathUtils.clamp(w.clouds, 0, 1), haze = THREE.MathUtils.clamp(1 - Math.log10(Math.max(w.vis, 60) / 60) / Math.log10(20000 / 60), 0, 1); // 0 au-delà de 20 km, 1 sous 60 m
      const cover = Math.max(clouds * 0.9, haze, w.rain > 0.05 ? 0.92 : 0);
      col.copy(cNight).lerp(cDusk, THREE.MathUtils.smoothstep(sunAlt, -9, -1)).lerp(cDay, THREE.MathUtils.smoothstep(sunAlt, -1, 9));
      veil.material.color.copy(col); veil.material.opacity = cover; fog.color.copy(col);
      fog.density = THREE.MathUtils.clamp(2.6 / Math.max(w.vis, 60), 0.00008, 0.03); // brume : la visibilité annoncée correspond à peu près à 7 % de contraste restant
      stars.material.opacity = (1 - day) * 0.95 * (1 - cover);
      if (lights) { lights.sun.intensity *= 1 - 0.88 * cover; lights.moon.intensity *= 1 - 0.8 * cover; lights.hemi.intensity *= 1 + 0.55 * cover * day; lights.sun.castShadow = lights.sun.castShadow && cover < 0.75; }
      rain.visible = w.rain > 0.05; rain.material.opacity = 0.18 + Math.min(0.4, w.rain * 0.12) * (0.4 + 0.6 * day);
      // Sols mouillés : plus sombres et plus brillants.
      (wetRoots || []).forEach((root) => root && root.traverse((o) => { const m = o.isMesh && o.material; if (!m || !m.isMeshStandardMaterial || !/Sol|Terrain|Chaussee|Trottoir|Terrasse|Pierre|Pelouse|Nappe|Bordure/i.test((m.name || '') + (o.name || ''))) return; if (!wet.has(m)) wet.set(m, { r: m.roughness, c: m.color.clone() }); }));
      const k = w.rain > 0.05 ? 1 : 0; wet.forEach((o, m) => { m.roughness = o.r * (1 - 0.6 * k); m.color.copy(o.c).multiplyScalar(1 - 0.28 * k); });
      const lit = sunAlt < -1.5; lamps.visible = lit; glow.opacity = 0.75 + 0.25 * haze; sprites.forEach((s) => s.scale.setScalar(1.4 + 5.5 * haze)); // halo plus large dans la brume
      state = { w, day, lit, haze, cover, wind: THREE.MathUtils.clamp(w.wind / 40, 0.05, 1.6) };
      return { fog, cover, haze };
    },
    // À chaque image : pluie qui tombe, flammes qui vacillent, lumières réelles sur les lanternes proches.
    frame(dt, t, cam) {
      if (rain.visible) { rain.position.set(cam.x, cam.y - 6, cam.z); const lean = state.wind * 0.25; for (let i = 0; i < N; i++) { let y = rp[i * 6 + 1] - rv[i] * dt; if (y < 0) y += 16; rp[i * 6 + 1] = y; rp[i * 6 + 4] = y - 0.45; rp[i * 6 + 3] = rp[i * 6] + lean * 0.45; } rg.attributes.position.needsUpdate = true; }
      if (!lamps.visible || !spots.length) return;
      if ((tAssign -= dt) <= 0) { tAssign = 0.6; const near = spots.map((p, i) => [p.distanceToSquared(cam), i]).sort((a, b) => a[0] - b[0]); pool.forEach((l, k) => { const n = near[k]; if (n && n[0] < 70 * 70) { l.position.copy(spots[n[1]]); l.userData.on = true; } else l.userData.on = false; }); }
      pool.forEach((l, k) => { l.intensity = l.userData.on ? 26 * (1 + 0.05 * Math.sin(t * 9.1 + k * 2.3) + 0.04 * Math.sin(t * 23.7 + k)) : 0; });
    },
  };
}
