// Charge le bâtiment modélisé sous Blender (models/casino.glb) et le substitue à la maquette procédurale.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function loadCasinoGLB(casino, url, renderer, onState) {
  const loader = new GLTFLoader();
  onState && onState('load', 0);
  loader.load(url, (gltf) => {
    const root = gltf.scene, byName = {}, mats = {};
    root.traverse((o) => {
      if (o.name) byName[o.name] = o;
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m && m.name) mats[m.name] = m; });
      }
    });
    // Grilles au pied des perrons : modélisées fermées. Le casino est ouvert au public, on les retire pour que le promeneur
    // puisse monter (écart signalé au lot bâtiment : à modéliser ouvertes, rabattues contre les piles).
    root.traverse((o) => {
      if (!o.isMesh || !o.material || o.material.name !== 'Fer' || !o.geometry.index) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index, keep = [];
      const gate = (i) => pos.getY(i) < 1.7 && Math.abs(Math.abs(pos.getX(i)) - 15.4) < 0.2;
      for (let t = 0; t < idx.count; t += 3) { const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2); if (!(gate(a) && gate(b) && gate(c))) keep.push(a, b, c); }
      if (keep.length !== idx.count) o.geometry.setIndex(keep);
    });
    const find = (n) => byName[n] || root.getObjectByName(n);
    const domesGlass = [find('Coupole_N'), find('Coupole_S')].filter(Boolean);
    const domesZinc = [find('Coupole_N_zinc'), find('Coupole_S_zinc')].filter(Boolean);
    const warm = new THREE.Color(1.0, 0.72, 0.42);
    if (mats.Vitrage) { mats.Vitrage.emissive = warm.clone(); mats.Vitrage.emissiveIntensity = 0; }
    ['Coupole_N', 'Coupole_S'].forEach((n) => { if (mats[n]) { mats[n].emissive = new THREE.Color(1.0, 0.8, 0.6); mats[n].emissiveIntensity = 0; } });
    const lanternBase = mats.Lanterne ? mats.Lanterne.emissive.clone() : null;
    // Lumières chaudes sous le porche et la marquise, allumées la nuit seulement.
    const lamps = new THREE.Group();
    [[0, 6.2, -13.5, 60], [-9, 5.6, -9, 26], [9, 5.6, -9, 26], [0, 5.6, 12, 30]].forEach(([x, y, z, p]) => {
      const l = new THREE.PointLight(0xffb868, p, 34, 2); l.position.set(x, y, z); lamps.add(l);
    });
    lamps.visible = false;
    // Lumière d'ambiance réfléchie (ciel, sol) appliquée au seul bâtiment, dosée selon l'heure.
    const pm = new THREE.PMREMGenerator(renderer), envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    const all = Object.values(mats); all.forEach((m) => { m.envMap = envTex; m.envMapIntensity = 0.6; });
    let kind = 'verre', night = false, day = 1;
    const apply = () => {
      domesGlass.forEach((d) => { d.visible = kind === 'verre'; });
      domesZinc.forEach((d) => { d.visible = kind === 'zinc'; });
      if (mats.Vitrage) mats.Vitrage.emissiveIntensity = night ? 1.4 : 0;
      ['Coupole_N', 'Coupole_S'].forEach((n) => { if (mats[n]) mats[n].emissiveIntensity = night ? 0.55 : 0; });
      if (mats.Lanterne && lanternBase) { mats.Lanterne.emissive.copy(lanternBase); mats.Lanterne.emissiveIntensity = night ? 9 : 0.2; }
      lamps.visible = night;
      all.forEach((m) => { m.envMapIntensity = 0.05 + 1.25 * day; });
    };
    casino.group.clear(); casino.group.add(root, lamps);
    casino.setNight = (on) => { night = !!on; apply(); };
    casino.setDomes = (k) => { kind = k; apply(); };
    casino.setDay = (d) => { day = d; apply(); };
    casino.isGLB = true;
    apply();
    onState && onState('ready', 1, { kind });
  }, (ev) => { if (ev.total) onState && onState('load', ev.loaded / ev.total); }, (err) => { onState && onState('error', 0, err); });
}
