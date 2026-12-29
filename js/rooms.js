// Salles intérieures modélisées sous Blender, chargées à la demande, avec personnages détourés.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const ROOMS = {
  bal: { url: 'models/salle-de-bal.glb', label: 'Salle de bal · évocation · personnages créés par IA', lights: [[0, 5.5, -5], [0, 5.5, 0], [0, 5.5, 5], [-7, 3, 0], [7, 3, 0]], power: 20,
    people: [
      { img: 'img/perso/invites.png', anchor: 'Ancre_valse_02', h: 1.84, dx: 2.6, dz: -1.2 },
    ],
    actors: [
      { url: 'models/perso/couple-valse.glb', anim: 'Valse', anchor: 'Ancre_valse_03', waltz: 1.0, phase: 0 },
      { url: 'models/perso/couple-valse.glb', anim: 'Valse', anchor: 'Ancre_valse_05', waltz: 0.85, phase: 2.1 },
      { url: 'models/perso/couple-valse.glb', anim: 'Valse', anchor: 'Ancre_valse_04', waltz: 0.9, phase: 4.0 },
      { url: 'models/perso/couple-valse.glb', anim: 'Valse', anchor: 'Ancre_valse_06', waltz: 0.75, phase: 5.2 },
      { url: 'models/perso/couple-valse.glb', anim: 'Valse', anchor: 'Ancre_valse_01', waltz: 0.95, phase: 1.1 },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Fumeur', anchor: 'Ancre_bar_01', ry: 1.57 },
      { url: 'models/perso/dame_bal.glb', anim: 'Attente', anchor: 'Ancre_bar_03', ry: 1.57 },
    ] },
  cafe: { url: 'models/cafe.glb', label: 'Café-bar · évocation · personnages créés par IA', lights: [[0, 2.6, -6], [0, 2.6, -1.5], [0, 2.6, 3]], power: 14,
    people: [
      { img: 'img/perso/invites.png', anchor: 'Ancre_bar_02', h: 1.84, dz: 1.6, dx: 1.2 },
    ],
    actors: [
      { url: 'models/perso/monsieur_habit.glb', anim: 'Debout_bar', anchor: 'Ancre_bar_01', ry: 3.14 },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Assis_jeu', anchor: 'Ancre_assis_jeu_01', ry: 3.14 },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Assis_jeu', anchor: 'Ancre_assis_jeu_03', ry: 0 },
      { url: 'models/perso/dame_bal.glb', anim: 'Assis_cafe', anchor: 'Ancre_assis_cafe_01', ry: -1.57 },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Assis_cafe', anchor: 'Ancre_assis_cafe_02', ry: -1.57 },
    ] },
  jeux: { url: 'models/jeux.glb', label: 'Salle de jeux · évocation d\u2019après des images d\u2019époque', lights: [[0, 2.6, -5], [0, 2.6, 0], [0, 2.6, 5]], power: 13,
    people: [],
    actors: [
      { url: 'models/perso/monsieur_habit.glb', anim: 'Assis_jeu', anchor: 'Ancre_baccara_01', face: 'Ancre_croupier_01' },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Assis_jeu', anchor: 'Ancre_baccara_03', face: 'Ancre_croupier_01' },
      { url: 'models/perso/dame_bal.glb', anim: 'Assis_cafe', anchor: 'Ancre_baccara_05', face: 'Ancre_croupier_01' },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Attente', anchor: 'Ancre_croupier_02', face: 'Ancre_petits_chevaux_03' },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Fumeur', anchor: 'Ancre_petits_chevaux_02', face: 'Ancre_croupier_02' },
      { url: 'models/perso/dame_bal.glb', anim: 'Attente', anchor: 'Ancre_petits_chevaux_04', face: 'Ancre_croupier_02' },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Assis_jeu', anchor: 'Ancre_whist_01', face: 'Ancre_whist_03' },
      { url: 'models/perso/monsieur_habit.glb', anim: 'Assis_jeu', anchor: 'Ancre_whist_03', face: 'Ancre_whist_01' },
    ] },
};

export function createRooms(holder, renderer) {
  const loader = new GLTFLoader(), tex = new THREE.TextureLoader(), cache = {}, movers = [], models = {}, mixers = [];
  const loadModel = (url) => models[url] || (models[url] = new Promise((res, rej) => loader.load(url, res, undefined, rej)));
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
    const actors = [];
    (def.actors || []).forEach((p) => {
      const a = anchors[p.anchor]; if (!a) return;
      loadModel(p.url).then((gl) => {
        const inst = cloneSkinned(gl.scene), holderG = new THREE.Group();
        inst.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m) { m.envMap = env(); m.envMapIntensity = 0.5; } }); } });
        holderG.add(inst); holderG.position.copy(a); if (p.ry != null) holderG.rotation.y = p.ry; if (p.face && anchors[p.face]) { const f = anchors[p.face]; holderG.rotation.y = Math.atan2(f.x - a.x, f.z - a.z); } g.add(holderG);
        const mixer = new THREE.AnimationMixer(inst), clip = gl.animations.find((c) => c.name === p.anim) || gl.animations[0];
        if (clip) { const act = mixer.clipAction(clip); act.play(); act.time = (p.phase || Math.random() * 3) % clip.duration; }
        actors.push({ holderG, mixer, p, base: a.clone() });
      }).catch(() => {});
    });
    return { g, anchors, box, centre, people, actors, def };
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
      const dt = Math.min(0.05, Math.max(0, t - (this._t ?? t))); this._t = t;
      if (current) current.actors.forEach(({ holderG, mixer, p, base }) => {
        if (!reduced) mixer.update(dt);
        if (p.waltz && !reduced) { const a = t * 0.22 * p.waltz + p.phase, r = 1.0; holderG.position.set(base.x + Math.cos(a) * r, base.y, base.z + Math.sin(a) * r); holderG.rotation.y = -t * 0.8 * p.waltz + p.phase; }
      });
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
