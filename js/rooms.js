// Salles intérieures modélisées sous Blender, chargées à la demande. Les personnages sont gérés par js/crowd.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCollider, buildNavGrid } from './walk.js';

export const ROOMS = {
  bal: { url: 'models/salle-de-bal.glb', label: 'Salle de bal · évocation · personnages 3D', lights: [[0, 5.5, -5], [0, 5.5, 0], [0, 5.5, 5], [-7, 3, 0], [7, 3, 0]], power: 20,
    // spawn : arrivée du visiteur [x, z, cap] (cap 0 = regard au nord, PI = au sud) ; dance : piste réservée aux valseurs.
    spawn: [0, -8.1, Math.PI], dance: { cx: 0.1, cz: 0.2, rx: 2.1, rz: 3.3 } },
  cafe: { url: 'models/cafe.glb', label: 'Café-bar · évocation · personnages 3D', lights: [[0, 2.6, -6], [0, 2.6, -1.5], [0, 2.6, 3]], power: 14,
    spawn: [-2.2, -1.6, -0.5] },
  jeux: { url: 'models/jeux.glb', label: 'Salle de jeux · évocation d\u2019après des images d\u2019époque', lights: [[0, 2.6, -5], [0, 2.6, 0], [0, 2.6, 5]], power: 13,
    spawn: [1.6, -6.8, Math.PI] },
};
// Objets ignorés par les collisions : luminaires suspendus, tentures, tapis, décor haut.
const NO_COLLIDE = /^(Lustre|Suspension|Applique|Lanterne|Bras_globe|Lampe|Portiere|Draperie|Tapis|Plafond|Coupole|Claire_voie|Corniche|Frise|Palmier)/, POSTS = /^Palmier/;

export function createRooms(holder, renderer) {
  const loader = new GLTFLoader(), cache = {};
  let envTex = null, current = null;
  const env = () => { if (!envTex) { const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); } return envTex; };

  function build(name, gltf) {
    const def = ROOMS[name], g = new THREE.Group(), root = gltf.scene, anchors = {}, yaws = {};
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (o.name && o.name.startsWith('Ancre')) { anchors[o.name] = o.getWorldPosition(new THREE.Vector3()); const q = o.getWorldQuaternion(new THREE.Quaternion()); yaws[o.name] = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)); }
      if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!m) return; m.envMap = env(); m.envMapIntensity = 0.55;
        if (m.name === 'Flamme_gaz') m.emissiveIntensity = 6;
        if (m.name === 'Verre_depoli' || m.name === 'Abat_jour' || m.name === 'Verre_lanterne') m.emissiveIntensity = 2.2;
      });
    });
    // Places assises supplémentaires déduites des chaises du décor (une sur neuf), tournées vers l'axe de la salle.
    const chairs = []; root.traverse((o) => { if (/^Chaise_bal_\d+$/.test(o.name)) chairs.push(o.getWorldPosition(new THREE.Vector3())); });
    const picked = []; chairs.filter((c) => Math.abs(c.x) > 2 && Math.abs(c.x) < 6 && c.y < 0.2).sort((a, b) => (a.z * 7.3 + a.x * 3.1) % 5 - (b.z * 7.3 + b.x * 3.1) % 5).forEach((c) => { if (picked.length < 6 && picked.every((q) => q.distanceTo(c) > 2.6) && Object.entries(anchors).every(([n, q]) => !/assis|valse/.test(n) || q.distanceTo(c) > 1.2)) picked.push(c); });
    picked.forEach((c, i) => { const n = 'Ancre_chaise_0' + (i + 1); anchors[n] = c.clone(); anchors[n].y = 0; yaws[n] = c.x > 0 ? -Math.PI / 2 : Math.PI / 2; });
    g.add(root, new THREE.AmbientLight(0xffd9ad, 0.5), new THREE.HemisphereLight(0xffe6c4, 0x4a2c16, 0.4));
    def.lights.forEach(([x, y, z]) => { const l = new THREE.PointLight(0xffb868, def.power, 30, 1.8); l.position.set(x, y, z); g.add(l); });
    const box = new THREE.Box3().setFromObject(root), centre = box.getCenter(new THREE.Vector3());
    // Collisions et grille de navigation (repère de la salle, parquet à y = 0).
    const collider = buildCollider([root], root, { skip: NO_COLLIDE, posts: POSTS });
    const grid = buildNavGrid(collider, { floorY: 0, cell: 0.2, radius: 0.24 });
    if (def.dance) { const D = def.dance, rx = D.rx + 0.8, rz = D.rz + 0.8; for (let j = 0; j < grid.nz; j++) for (let i = 0; i < grid.nx; i++) { const x = grid.x0 + (i + 0.5) * grid.cell, z = grid.z0 + (j + 0.5) * grid.cell; if (((x - D.cx) / rx) ** 2 + ((z - D.cz) / rz) ** 2 < 1) grid.free[j * grid.nx + i] = 0; } }
    grid.keepRegion(def.spawn[0], def.spawn[1]);
    const entry = { x: def.spawn[0], z: def.spawn[1], yaw: def.spawn[2] + Math.PI };
    return { g, root, anchors, yaws, box, centre, def, collider, grid, entry, envMap: env(), name };

  }

  return {
    get current() { return current; },
    enter(name, onReady, onProgress) {
      const show = (room) => { holder.clear(); holder.add(room.g); current = room; onReady && onReady(room); };
      if (cache[name]) return show(cache[name]);
      loader.load(ROOMS[name].url, (gltf) => { cache[name] = build(name, gltf); show(cache[name]); }, (e) => { if (e.total && onProgress) onProgress(e.loaded / e.total); }, () => onReady && onReady(null));
    },
  };
}
