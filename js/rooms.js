// Salles intérieures modélisées sous Blender, chargées à la demande, avec personnages détourés.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const ROOMS = {
  bal: { url: 'models/salle-de-bal.glb', label: 'Salle de bal · évocation · personnages créés par IA', lights: [[0, 5.5, -5], [0, 5.5, 0], [0, 5.5, 5], [-7, 3, 0], [7, 3, 0]], power: 20,
    people: [
      { img: 'img/perso/valse1.png', anchor: 'Ancre_valse_03', h: 1.86, waltz: 1.1, phase: 0 },
      { img: 'img/perso/valse2.png', anchor: 'Ancre_valse_05', h: 1.84, waltz: 0.9, phase: 2.1 },
      { img: 'img/perso/valse1.png', anchor: 'Ancre_valse_04', h: 1.86, waltz: 0.8, phase: 4.0, flip: true },
      { img: 'img/perso/invites.png', anchor: 'Ancre_valse_02', h: 1.84, dx: 2.2, dz: -0.4 },
    ] },
  cafe: { url: 'models/cafe.glb', label: 'Café-bar · évocation · personnages créés par IA', lights: [[0, 2.6, -6], [0, 2.6, -1.5], [0, 2.6, 3]], power: 14,
    people: [
      { img: 'img/perso/invites.png', anchor: 'Ancre_bar_02', h: 1.84, dz: 1.0 },
    ] },
};

export function createRooms(holder, renderer) {
  const loader = new GLTFLoader(), tex = new THREE.TextureLoader(), cache = {}, movers = [];
  let envTex = null, current = null;
  const env = () => { if (!envTex) { const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); } return envTex; };

  function build(name, gltf) {
    const def = ROOMS[name], g = new THREE.Group(), root = gltf.scene, anchors = {};
    root.traverse((o) => {
      if (o.name && o.name.startsWith('Ancre')) anchors[o.name] = o.getWorldPosition(new THREE.Vector3());
      if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!m) return; m.envMap = env(); m.envMapIntensity = 0.55;
        if (m.name === 'Flamme_gaz') m.emissiveIntensity = 6;
        if (m.name === 'Verre_depoli' || m.name === 'Abat_jour' || m.name === 'Verre_lanterne') m.emissiveIntensity = 2.2;
      });
    });
    g.add(root, new THREE.AmbientLight(0xffd9ad, 0.5), new THREE.HemisphereLight(0xffe6c4, 0x4a2c16, 0.4));
    def.lights.forEach(([x, y, z]) => { const l = new THREE.PointLight(0xffb868, def.power, 30, 1.8); l.position.set(x, y, z); g.add(l); });
    const box = new THREE.Box3().setFromObject(root), centre = box.getCenter(new THREE.Vector3());
    const people = [];
    def.people.forEach((p) => {
      const a = anchors[p.anchor]; if (!a) return;
      const t = tex.load(p.img, (tx) => { const r = tx.image.width / tx.image.height; mesh.scale.set(p.h * r * (p.flip ? -1 : 1), p.h, 1); });
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xe6c9a6, toneMapped: true });
      const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
      const mesh = new THREE.Mesh(geo, mat); mesh.position.set(a.x + (p.dx || 0), a.y, a.z + (p.dz || 0)); mesh.renderOrder = 2;
      const sh = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: 0x1a0c04, transparent: true, opacity: 0.38, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.position.set(mesh.position.x, a.y + 0.012, mesh.position.z);
      g.add(sh, mesh); people.push({ mesh, sh, p, base: mesh.position.clone() });
    });
    return { g, anchors, box, centre, people, def };
  }

  return {
    get current() { return current; },
    enter(name, onReady, onProgress) {
      const show = (room) => {
        holder.clear(); holder.add(room.g); current = room; movers.length = 0; movers.push(...room.people);
        onReady && onReady(room);
      };
      if (cache[name]) return show(cache[name]);
      loader.load(ROOMS[name].url, (gltf) => { cache[name] = build(name, gltf); show(cache[name]); }, (e) => { if (e.total && onProgress) onProgress(e.loaded / e.total); }, () => onReady && onReady(null));
    },
    // Fait tourner les valseurs et oriente chaque silhouette vers la caméra.
    update(t, camera, reduced) {
      const cp = camera.getWorldPosition(new THREE.Vector3());
      movers.forEach(({ mesh, sh, p, base }) => {
        if (p.waltz && !reduced) {
          const a = t * 0.35 * p.waltz + p.phase, r = 0.9;
          mesh.position.set(base.x + Math.cos(a) * r, base.y + Math.abs(Math.sin(t * 2.4 + p.phase)) * 0.02, base.z + Math.sin(a) * r);
          sh.position.x = mesh.position.x; sh.position.z = mesh.position.z;
        }
        const wp = mesh.getWorldPosition(new THREE.Vector3());
        mesh.rotation.y = Math.atan2(cp.x - wp.x, cp.z - wp.z);
      });
    },
  };
}
