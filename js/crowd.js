// Foule en mouvement : petits agents à états (personnel, clients, valseurs, promeneurs) sur la grille de navigation.
// Aucune dépendance en dehors de three.js. L'IA tourne à 10 Hz, le déplacement et l'animation à chaque image.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

// --- Modèles disponibles (complétés ou remplacés par distribution.json) ---------------------
// vitesse : vitesse au sol (m/s) pour laquelle le cycle « Marche » ne glisse pas (personnages/NOTES.md).
// teintes : 'sombre' (drap sombre reteint), 'clair' (robe claire reteinte), 'rotation' (rotation de teinte des étoffes vives), 'none'.
// max : nombre d'exemplaires admis dans un même lieu (au-delà, on verrait des sosies).
export const MODELS = {
  monsieur: { url: 'models/perso/monsieur_habit.glb', vitesses: { Marche: 0.9 }, genre: 'h', teintes: 'sombre', max: 9 },
  dame: { url: 'models/perso/dame_bal.glb', vitesses: { Marche: 0.886 }, genre: 'f', teintes: 'clair', max: 9 },
  couple: { url: 'models/perso/couple-valse.glb', vitesses: {}, genre: 'couple', teintes: 'couple', max: 9 },
};
// Accessoires à montrer selon l'action (complété par distribution.json) ; tous les autres nœuds Accessoire_* sont masqués.
const ACCESSOIRES = { Boit: ['verre'], Assis_cafe: ['verre'], Debout_bar: ['verre'], Fumeur: ['cigare'], Joue_cartes: ['carte'], Assis_jeu: ['carte'], Mange: ['fourchette'], Sert: ['plateau'], Croupier: ['rateau'], Billard: ['queue'], Violoniste: ['violon', 'archet'], Attente: ['eventail'], Discute: ['eventail'] };
// Action de remplacement quand un personnage n'a pas l'action demandée.
const REPLI = { Joue_cartes: ['Assis_jeu', 'Assis_cafe'], Assis_jeu: ['Joue_cartes', 'Assis_cafe'], Assis_cafe: ['Assis_discute', 'Assis_jeu', 'Joue_cartes'], Assis_discute: ['Assis_cafe'], Debout_bar: ['Boit', 'Attente'], Boit: ['Debout_bar', 'Attente'], Fumeur: ['Discute', 'Attente'], Discute: ['Attente'], Rit: ['Discute', 'Attente'], Croupier: ['Assis_jeu', 'Attente'], Sert: ['Marche'], Billard: ['Attente'] };
const ROTATIONS = [0, 130, 195, 70], ROT_BLEU = [0, 70, -70, 150];
// Teintes de vêtements (valeurs linéaires). sombre : couleur cible du drap de l'habit ; clair : multiplicateur de la robe ivoire.
const SOMBRES = [null, [0.008, 0.013, 0.036], [0.03, 0.019, 0.012], [0.034, 0.034, 0.038], [0.008, 0.02, 0.013], [0.026, 0.01, 0.02], [0.055, 0.052, 0.048], [0.018, 0.018, 0.03]];
const CLAIRS = [[1, 1, 1], [1, 0.7, 0.74], [0.68, 0.82, 1], [0.72, 0.95, 0.82], [1, 0.88, 0.58], [0.82, 0.72, 0.96], [0.55, 0.09, 0.13], [0.1, 0.15, 0.36], [0.95, 0.6, 0.45], [0.45, 0.62, 0.5]];
const CHEVEUX = [[1, 1, 1], [2.6, 2.1, 1.3], [0.35, 0.3, 0.3], [2.1, 1.0, 0.5], [3.6, 3.4, 3.1]];
const BLANC = [0.62, 0.6, 0.54], NOIR_ROBE = [0.045, 0.045, 0.05], LIVREE = [0.07, 0.012, 0.016];

// Distribution par défaut, utilisée tant que distribution.json n'est pas livré.
export const CAST = {
  // model : 'monsieur' ou 'dame' (un invité quelconque du lieu), un métier ('garcon', 'serveuse', 'croupier', 'barman', 'portier',
  // 'violoniste' : le personnage du métier s'il est livré, sinon un invité en tenue de service), ou l'identifiant d'un personnage.
  bal: [
    { role: 'valse', n: 5 },
    { role: 'poste', model: 'barman', anchor: 'Ancre_bar_04', anim: 'Attente', tenue: 'blanc', metier: 'maître d\u2019hôtel' },
    { role: 'serveur', model: 'garcon', home: 'Ancre_bar_02', tenue: 'noir', metier: 'garçon' },
    { role: 'serveur', model: 'serveuse', home: 'Ancre_bar_03', tenue: 'noir', metier: 'serveuse' },
    { role: 'poste', model: 'pianiste', anchor: 'Ancre_orchestre_01', anim: 'Pianiste', optional: true, metier: 'pianiste' },
    { role: 'poste', model: 'vestiaire', at: [3.4, 0, -7.6, 3.6], anim: 'Attente', optional: true, luxe: true, metier: 'vestiaire' },
    { role: 'poste', model: 'violoniste', anchor: 'Ancre_orchestre_02', anim: 'Violoniste', optional: true, metier: 'violoniste' },
    { role: 'poste', model: 'violoniste', anchor: 'Ancre_orchestre_03', anim: 'Violoniste', optional: true, metier: 'violoniste' },
    // Assis le long des murs (banquettes, puis chaises du décor : ancres Ancre_chaise_NN déduites des objets Chaise_bal_*).
    { role: 'poste', model: 'dame', need: '-', anchor: 'Ancre_assis_bal_02', anim: 'Assis_discute' }, { role: 'poste', model: 'monsieur', need: '-', anchor: 'Ancre_assis_bal_04', anim: 'Assis_cafe' },
    { role: 'poste', model: 'dame', need: '-', anchor: 'Ancre_assis_bal_05', anim: 'Assis_cafe' }, { role: 'poste', model: 'dame', need: '-', anchor: 'Ancre_assis_bal_07', anim: 'Assis_discute' },
    { role: 'poste', model: 'monsieur', need: '-', anchor: 'Ancre_assis_bal_08', anim: 'Assis_discute' },
    { role: 'poste', model: 'dame', luxe: true, need: '-', anchor: 'Ancre_chaise_01', anim: 'Assis_cafe' }, { role: 'poste', model: 'monsieur', luxe: true, need: '-', anchor: 'Ancre_chaise_02', anim: 'Assis_discute' },
    { role: 'poste', model: 'dame', luxe: true, need: '-', anchor: 'Ancre_chaise_03', anim: 'Assis_discute' }, { role: 'poste', model: 'dame', luxe: true, need: '-', anchor: 'Ancre_chaise_04', anim: 'Assis_cafe' },
    // Debout au bord de la piste : deux groupes qui causent, trois spectateurs. Tous applaudissent à la fin de la valse.
    { role: 'poste', model: 'monsieur', at: [-2.3, 0, -6.4, 1.1], anim: 'Discute', applaudit: true, need: 'Applaudit' }, { role: 'poste', model: 'dame', at: [-1.5, 0, -6.0, -2.0], anim: 'Rit', applaudit: true, need: 'Applaudit' },
    { role: 'poste', model: 'dame', at: [2.5, 0, 4.9, -1.57], anim: 'Discute', applaudit: true, need: 'Applaudit' }, { role: 'poste', model: 'monsieur', at: [1.6, 0, 4.9, 1.57], anim: 'Fumeur', applaudit: true, need: 'Applaudit' },
    { role: 'poste', model: 'monsieur', at: [-1.0, 0, 4.8, 3.14], anim: 'Attente', applaudit: true, need: 'Applaudit' }, { role: 'poste', model: 'dame', at: [1.3, 0, -5.4, 0], anim: 'Attente', applaudit: true, need: 'Applaudit' },
    { role: 'client', model: 'dame', start: 'Ancre_assis_bal_01' }, { role: 'client', model: 'monsieur', start: 'Ancre_bar_01' }, { role: 'client', model: 'dame' },
  ],
  cafe: [
    { role: 'poste', model: 'barman', anchor: 'Ancre_bar_04', anim: 'Attente', tenue: 'blanc', metier: 'barman' },
    { role: 'serveur', model: 'garcon', home: 'Ancre_bar_02', tenue: 'noir', metier: 'garçon' },
    { role: 'poste', model: 'pianiste', at: [-2.2, 0, 8.2, 0.6], anim: 'Attente', optional: true, metier: 'musicien' },
    { role: 'poste', model: 'monsieur', anchor: 'Ancre_assis_jeu_01', anim: 'Joue_cartes' }, { role: 'poste', model: 'monsieur', anchor: 'Ancre_assis_jeu_03', anim: 'Joue_cartes' }, { role: 'poste', model: 'monsieur', anchor: 'Ancre_assis_jeu_04', anim: 'Joue_cartes' },
    { role: 'poste', model: 'monsieur', anchor: 'Ancre_assis_jeu_06', anim: 'Joue_cartes' },
    { role: 'client', model: 'dame', start: 'Ancre_assis_cafe_01' }, { role: 'client', model: 'monsieur', start: 'Ancre_assis_cafe_02' }, { role: 'client', model: 'dame', start: 'Ancre_assis_cafe_06' },
    { role: 'client', model: 'monsieur', start: 'Ancre_bar_01' }, { role: 'client', model: 'monsieur', start: 'Ancre_assis_cafe_04' }, { role: 'client', model: 'dame' },
  ],
  jeux: [
    { role: 'poste', model: 'croupier', anchor: 'Ancre_croupier_01', anim: 'Joue_cartes', tenue: 'noir', metier: 'croupier' },
    { role: 'poste', model: 'chevaux', anchor: 'Ancre_croupier_02', anim: 'Attente', tenue: 'noir', metier: 'employé des petits chevaux' },
    { role: 'poste', model: 'monsieur', anchor: 'Ancre_baccara_01', anim: 'Joue_cartes' }, { role: 'poste', model: 'monsieur', anchor: 'Ancre_baccara_03', anim: 'Joue_cartes' }, { role: 'poste', model: 'dame', anchor: 'Ancre_baccara_05', anim: 'Joue_cartes' },
    { role: 'poste', model: 'monsieur', anchor: 'Ancre_whist_01', anim: 'Joue_cartes' }, { role: 'poste', model: 'monsieur', anchor: 'Ancre_whist_03', anim: 'Joue_cartes' },
    { role: 'serveur', model: 'garcon', home: 'Ancre_entree', tenue: 'noir', metier: 'garçon' },
    { role: 'client', model: 'monsieur', start: 'Ancre_petits_chevaux_02' }, { role: 'client', model: 'dame', start: 'Ancre_petits_chevaux_04' }, { role: 'client', model: 'monsieur', start: 'Ancre_billard_01' }, { role: 'client', model: 'dame' },
  ],
  parc: [
    { role: 'poste', model: 'portier', at: [1.35, 3.7, -11.2, Math.PI], anim: 'Attente', tenue: 'livree', metier: 'portier' },
    { role: 'promeneur', model: 'monsieur', boucle: 0, sens: 1 }, { role: 'promeneur', model: 'dame', boucle: 0, sens: 1, cote: 0.75, suit: -1 },
    { role: 'promeneur', model: 'dame', boucle: 0, sens: -1 }, { role: 'promeneur', model: 'monsieur', boucle: 0, sens: -1 },
    { role: 'promeneur', model: 'monsieur', boucle: 1, sens: 1 }, { role: 'promeneur', model: 'dame', boucle: 1, sens: -1 },
    { role: 'poste', model: 'jardinier', at: [-21, null, 9, 1.2], anim: 'Attente', optional: true, metier: 'jardinier' },
    { role: 'promeneur', model: 'patissier', boucle: 1, sens: 1, optional: true, plateau: true, cote: -0.8, metier: 'pâtissier ambulant' },
    { role: 'promeneur', model: 'fillette', boucle: 1, sens: -1, optional: true, cote: 0.9, metier: 'fillette' }, { role: 'promeneur', model: 'garconnet', boucle: 0, sens: 1, optional: true, cote: -0.9, metier: 'garçonnet' },
    // Chemins supplémentaires du paysage livré (lacets de la dune, trottoirs de la rue) : ignorés s'ils n'existent pas.
    { role: 'promeneur', model: 'dame', boucle: 2, sens: 1, optional: true }, { role: 'promeneur', model: 'monsieur', boucle: 2, sens: -1, optional: true, cote: 0.6 },
    { role: 'promeneur', model: 'monsieur', boucle: 3, sens: 1, optional: true, cote: 0.5 }, { role: 'promeneur', model: 'dame', boucle: 4, sens: 1, optional: true, cote: 0.5 },
  ],
};
const SEAT = /assis|baccara|whist/i, SPOT = /bar_0[1-3]|petits_chevaux|billard/i;

const TINT_GLSL = `
{ vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / max(mx, 1e-4);
  float wl = smoothstep(0.42, 0.58, mn) * (1.0 - smoothstep(0.30, 0.42, sat));
  float wd = (1.0 - smoothstep(0.035, 0.07, mx)) * step(c.r, c.b * 1.2 + 0.002);
  float wh = (1.0 - smoothstep(0.14, 0.24, mx)) * smoothstep(1.5, 2.2, c.r / max(c.b, 1e-3)) * step(0.004, mx);
  c = mix(c, c * uCloth, wl); c = mix(c, uDark.rgb * (mx / 0.016), wd * uDark.a); c = mix(c, c * uHair, wh);
  float wr = step(c.g, c.b * 1.1) * smoothstep(0.2, 0.4, sat) * uRot.z; vec3 k = vec3(0.57735);
  c = mix(c, max(vec3(0.0), c * uRot.x + cross(k, c) * uRot.y + k * dot(k, c) * (1.0 - uRot.x)), wr); diffuseColor.rgb = c; }`;
function tinted(mat, look) {
  const m = mat.clone(), u = { uCloth: { value: new THREE.Vector3(...(look.cloth || [1, 1, 1])) }, uDark: { value: new THREE.Vector4(...(look.dark || [0, 0, 0]), look.dark ? 1 : 0) }, uHair: { value: new THREE.Vector3(...(look.hair || [1, 1, 1])) }, uRot: { value: new THREE.Vector3(Math.cos((look.rot || 0) * Math.PI / 180), Math.sin((look.rot || 0) * Math.PI / 180), look.rot ? 1 : 0) } };
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.fragmentShader = 'uniform vec3 uCloth; uniform vec4 uDark; uniform vec3 uHair; uniform vec3 uRot;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + TINT_GLSL); };
  m.customProgramCacheKey = () => 'perso-teinte'; m.userData.tint = u; return m;
}
function rng32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const yawOf = (q) => Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const _sph = new THREE.Sphere(), _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
// Oriente l'axe +Y d'un os (axe de l'os) vers une direction du monde, sans toucher à sa torsion.
function aim(bone, dir) {
  bone.getWorldQuaternion(_q); _a.set(0, 1, 0).applyQuaternion(_q); _q2.setFromUnitVectors(_a, _b.copy(dir).normalize()); _q.premultiply(_q2);
  bone.parent.getWorldQuaternion(_q2); bone.quaternion.copy(_q2.invert().multiply(_q)); bone.updateMatrixWorld(true);
}

export function createCrowd(opts = {}) {
  const loader = new GLTFLoader(), lib = {}, places = {}, rnd = rng32(opts.seed || 1900);
  const models = JSON.parse(JSON.stringify(MODELS)), cast = JSON.parse(JSON.stringify(CAST));
  const blobGeo = new THREE.CircleGeometry(0.42, 20); blobGeo.rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x120904, transparent: true, opacity: 0.34, depthWrite: false });
  const trayGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.012, 20), trayMat = new THREE.MeshStandardMaterial({ color: 0xc9c2b4, metalness: 0.9, roughness: 0.28 });
  const glassGeo = new THREE.CylinderGeometry(0.028, 0.022, 0.09, 10), glassMat = new THREE.MeshStandardMaterial({ color: 0xd9c98a, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.75 });
  const bottleGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.24, 10), bottleMat = new THREE.MeshStandardMaterial({ color: 0x1f3a22, roughness: 0.2, metalness: 0.2 });
  const stats = { ai: 0, visibles: 0, total: 0, animes: 0 };
  // Téléphones : textures des personnages ramenées à 512 px et cartes de relief retirées (environ six fois moins de mémoire vidéo).
  const lowMem = opts.lowMem ?? (matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory || 8) <= 4);
  function shrink(g) {
    if (!lowMem) return g; const done = new Map();
    const small = (t) => { if (!t || !t.image || t.image.width <= 512) return t; if (done.has(t)) return done.get(t); const c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(t.image, 0, 0, 512, 512); const n = new THREE.CanvasTexture(c); n.flipY = t.flipY; n.colorSpace = t.colorSpace; n.wrapS = t.wrapS; n.wrapT = t.wrapT; n.channel = t.channel; done.set(t, n); t.dispose(); return n; };
    g.scene.traverse((o) => { if (!o.isMesh) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (!m) return; if (m.normalMap) { m.normalMap.dispose(); m.normalMap = null; } m.map = small(m.map); const orm = small(m.roughnessMap); if (m.roughnessMap) m.roughnessMap = orm; if (m.metalnessMap) m.metalnessMap = orm; if (m.aoMap) m.aoMap = orm; m.needsUpdate = true; }); });
    return g;
  }
  const gltf = (url) => lib[url] || (lib[url] = new Promise((res, rej) => loader.load(url, (g) => res(shrink(g)), undefined, rej)));
  // Renvoie { scene, animations } : les clips propres au fichier, complétés par ceux du fichier d'animations du même squelette.
  const load = (key) => { const m = models[key]; return Promise.all([gltf(m.url), m.lib ? gltf(m.lib) : null]).then(([g, l]) => ({ scene: g.scene, animations: l ? l.animations.concat(g.animations.filter((c) => !l.animations.some((d) => d.name === c.name))) : g.animations })); };
  const acc = Object.assign({}, ACCESSOIRES);
  // Choisit le modèle réel d'un emplacement ('monsieur', 'dame', 'garcon' ou un identifiant précis) selon le lieu et les exemplaires déjà posés.
  const METIERS = { pianiste: [/piano|pianiste/i, null], violoniste: [/violon/i, null], garcon: [/gar[cç]on/i, 'monsieur'], serveuse: [/serveuse/i, 'dame'], croupier: [/^croupier/i, 'monsieur'], chevaux: [/petits chevaux/i, 'monsieur'],
    barman: [/barman/i, 'monsieur'], portier: [/portier|chasseur/i, 'monsieur'], vestiaire: [/vestiaire|chambre/i, null], jardinier: [/jardinier/i, null], patissier: [/p[aâ]tissier/i, null], cycliste: [/cycliste/i, null], nourrice: [/nourrice/i, null], fillette: [/fillette/i, null], garconnet: [/marin/i, null] };
  const inPlace = (k, place) => !models[k].salles || models[k].salles.includes(place.name);
  function resolve(place, slot, need) {
    const has = (k) => !need || (need === '-' ? !models[k].lib : (models[k].actions || []).includes(need));
    if (METIERS[slot]) { const [re, fb] = METIERS[slot], n = (k) => place.counts[k] || 0; const c = Object.keys(models).filter((k) => re.test(models[k].metier || '')).sort((a, b) => n(a) - n(b) || (inPlace(b, place) ? 1 : 0) - (inPlace(a, place) ? 1 : 0)); if (c.length && n(c[0]) < (models[c[0]].max || 1)) return c[0]; return fb; }
    else if (models[slot] && !['monsieur', 'dame'].includes(slot)) return slot;
    const genre = slot === 'dame' ? 'f' : 'h', n = (k) => place.counts[k] || 0;
    const c = Object.keys(models).filter((k) => models[k].genre === genre && !models[k].metier && inPlace(k, place) && n(k) < (models[k].max || 1) && has(k));
    if (!c.length) return need && need !== '-' ? null : slot; c.sort((a, b) => (models[a].lib ? 0 : 1) - (models[b].lib ? 0 : 1) || n(a) - n(b));
    return c[0];
  }
  // Tenue unique dans un même lieu : on épuise les combinaisons (teinte de vêtement × cheveux) avant d'en réutiliser une.
  function pickLook(place, modelKey, tenue) {
    const kind = models[modelKey].teintes, used = place.looks;
    if (kind === 'none' || kind === 'rotation') { const n = place.counts['look:' + modelKey] = (place.counts['look:' + modelKey] || 0) + 1, rot = kind === 'rotation' ? (/bleu/i.test(modelKey) ? ROT_BLEU : ROTATIONS)[(n - 1) % 4] : 0; const key = modelKey + ':' + (kind === 'rotation' ? rot : n); used.add(key); return { key, rot }; }
    const fixed = tenue === 'blanc' ? { dark: BLANC } : tenue === 'livree' ? { dark: LIVREE } : tenue === 'noir' ? (kind === 'clair' ? { cloth: NOIR_ROBE } : { dark: null }) : null;
    const cloths = fixed ? [0] : kind === 'clair' ? CLAIRS.map((_, i) => i) : SOMBRES.map((_, i) => i);
    const combos = []; cloths.forEach((ci) => CHEVEUX.forEach((_, hi) => combos.push([ci, hi])));
    for (let i = combos.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [combos[i], combos[j]] = [combos[j], combos[i]]; }
    const tag = (c) => `${modelKey}:${tenue || ''}:${c[0]}:${c[1]}`;
    // Les tenues de ville courantes d'abord : on évite d'accumuler les teintes vives.
    const cc = (c) => place.counts['etoffe:' + modelKey + ':' + (tenue || '') + c[0]] || 0; // on épuise d'abord les couleurs d'étoffe, puis les coiffures
    combos.sort((a, b) => cc(a) - cc(b));
    const c = combos.find((c) => !used.has(tag(c))) || combos[0]; used.add(tag(c)); place.counts['etoffe:' + modelKey + ':' + (tenue || '') + c[0]] = cc(c) + 1;
    const look = { key: tag(c), hair: CHEVEUX[c[1]] };
    if (fixed) Object.assign(look, fixed); else if (kind === 'clair') look.cloth = CLAIRS[c[0]]; else look.dark = SOMBRES[c[0]];
    return look;
  }
  function dress(inst, look, envMap) {
    const cache = new Map();
    inst.traverse((o) => {
      if (!o.isMesh) return; o.frustumCulled = false;
      const one = (m) => { if (!m) return m; if (/^Accessoire/.test(m.name)) { m.envMap = envMap; return m; } if (!cache.has(m)) { const t = tinted(m, look.forMat ? look.forMat(m) : look); t.envMap = envMap; t.envMapIntensity = 0.5; cache.set(m, t); } return cache.get(m); };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
  }

  function makeActor(place, spec) {
    const A = { spec, role: spec.role, place, x: 0, z: 0, y: place.floorY, yaw: 0, v: 0, vmax: 0, state: 'init', t: 0, path: null, wp: 0, stuck: 0, ready: false, r: 0.3, seat: null, avoid: 0, slow: 1, idle: 0, anim: null, visible: true, skip: 0, acc: 0, hidden: false };
    A.holder = new THREE.Group(); A.holder.name = 'Figurant_' + (spec.metier || spec.role); place.group.add(A.holder); A.holder.visible = false;
    const blob = new THREE.Mesh(blobGeo, blobMat); blob.position.y = 0.012; blob.renderOrder = 1; A.holder.add(blob); A.blob = blob;
    const key = spec.key || resolve(place, spec.model || 'monsieur') || 'monsieur'; A.modelKey = key; place.counts[key] = (place.counts[key] || 0) + 1;
    const vit = models[key].vitesses || {}; A.walkClip = spec.plateau && vit.Sert ? 'Sert' : 'Marche'; A.nominal = vit[A.walkClip] || vit.Marche || 0.9; A.walkAlt = 'Marche_ombrelle';
    A.look = spec.role === 'valse' && !spec.pair ? null : pickLook(place, key, spec.tenue);
    if (spec.partner) { place.counts[spec.partner] = (place.counts[spec.partner] || 0) + 1; A.look2 = pickLook(place, spec.partner); A.look.key += '+' + A.look2.key; }
    A.scale = 0.94 + rnd() * 0.12; A.pace = 0.86 + rnd() * 0.26; A.vmax = A.nominal * A.pace * A.scale;
    Promise.all([load(key), spec.partner ? load(spec.partner) : null]).then(([gl, g2]) => {
      const inst = cloneSkinned(gl.scene); A.inst = inst;
      let look = A.look;
      if (spec.role === 'valse' && !spec.pair) { const lf = pickLook(place, 'dame'), lh = pickLook(place, 'monsieur'); look = { key: lf.key + '+' + lh.key, forMat: (m) => /dame/i.test(m.name) ? lf : lh }; A.look = look; if (rnd() < 0.5) lh.dark = null; }
      dress(inst, look, place.envMap); if (place.shadows) { inst.traverse((o) => { if (o.isMesh) o.castShadow = true; }); A.blob.visible = false; A.noBlob = true; }
      inst.scale.setScalar(spec.role === 'valse' ? 0.97 + rnd() * 0.06 : A.scale); A.holder.add(inst);
      A.bones = {}; inst.traverse((o) => { if (o.isBone) A.bones[o.name] = o; if (/^Accessoire_/.test(o.name)) { (A.acc3 || (A.acc3 = {}))[o.name.replace('Accessoire_', '')] = o; o.visible = false; } });
      A.mixer = new THREE.AnimationMixer(inst); A.actions = {};
      gl.animations.forEach((c) => { A.actions[c.name] = A.mixer.clipAction(c); });
      if (spec.plateau && !(A.acc3 && A.acc3.plateau && A.actions.Sert)) addTray(A);
      A.ready = true; play(A, A.anim || 'Attente', 0); const act = A.actions[A.anim]; if (act) act.time = rnd() * act.getClip().duration;
      if (g2) { // cavalière d'un couple formé de deux personnages distincts : même ancre, même cap, même instant
        const i2 = cloneSkinned(g2.scene); dress(i2, A.look2, place.envMap); i2.scale.copy(inst.scale); i2.traverse((o) => { if (/^Accessoire_/.test(o.name)) o.visible = false; }); A.holder.add(i2);
        const m2 = new THREE.AnimationMixer(i2), c2 = g2.animations.find((c) => c.name === A.anim) || g2.animations[0], a2 = m2.clipAction(c2); a2.play(); a2.time = A.cur ? A.cur.time : 0; m2.update(0); A.mixer2 = m2; A.act2 = a2;
      }
      A.mixer.update(0);
    }).catch((e) => { console.warn('Personnage indisponible', key, e); A.failed = true; });
    return A;
  }
  function addTray(A) {
    const g = new THREE.Group(), t = new THREE.Mesh(trayGeo, trayMat); g.add(t);
    [[0.07, 0.05], [-0.06, 0.07], [-0.02, -0.08]].forEach(([x, z], i) => { const m = new THREE.Mesh(i === 2 ? bottleGeo : glassGeo, i === 2 ? bottleMat : glassMat); m.position.set(x, i === 2 ? 0.126 : 0.051, z); g.add(m); });
    A.holder.add(g); A.tray = g;
  }
  function play(A, name, fade = 0.35) {
    if (!A.ready) { A.anim = name; return; }
    if (name === 'Marche') name = A.walkClip;
    if (A.acc3 && A.acc3.ombrelle && A.actions[name + '_ombrelle']) name += '_ombrelle';
    if (!A.actions[name]) name = (REPLI[name] || []).find((n) => A.actions[n]) || 'Attente';
    if (!A.actions[name]) name = Object.keys(A.actions)[0];
    const next = A.actions[name]; if (!next) return;
    if (A.cur === next) return;
    next.reset().setEffectiveWeight(1).play(); if (name !== A.walkClip && name !== 'Valse') next.time = rnd() * next.getClip().duration * 0.5;
    if (A.cur && fade > 0) A.cur.crossFadeTo(next, fade, false); else if (A.cur) A.cur.stop();
    A.cur = next; A.anim = name;
    if (A.acc3) { const show = acc[name] || []; Object.entries(A.acc3).forEach(([k, o]) => { o.visible = show.includes(k) && !A.tray; }); }
  }
  const anchorOf = (place, name) => place.anchors[name] ? { x: place.anchors[name].x, z: place.anchors[name].z, y: name === 'Ancre_entree' ? place.floorY : place.anchors[name].y, yaw: place.yaws[name] || 0, name } : null;
  const setPos = (A, x, z, yaw) => { A.x = x; A.z = z; if (yaw != null) A.yaw = yaw; };

  // --- Déplacement ---
  function goTo(A, x, z, then) {
    const g = A.place.grid; if (!g) return false;
    const p = g.path(A.x, A.z, x, z); if (!p || !p.length) return false;
    A.path = p; A.wp = 0; A.state = 'marche'; A.then = then || null; A.stuck = 0; A.goal = { x, z }; return true;
  }
  function arrive(A) { A.path = null; A.v = 0; const f = A.then; A.then = null; A.state = 'pause'; A.t = 1; if (f) f(); }
  function moveStep(A, dt) {
    const g = A.place.grid, w = A.path[A.wp]; let dx = w.x - A.x, dz = w.z - A.z, d = Math.hypot(dx, dz);
    const last = A.wp === A.path.length - 1;
    if (d < (last ? 0.1 : 0.22)) { if (last) return arrive(A); A.wp++; return; }
    let want = Math.atan2(dx, dz) + A.avoid; const diff = wrap(want - A.yaw);
    A.yaw += THREE.MathUtils.clamp(diff, -3.6 * dt, 3.6 * dt);
    const align = Math.max(0.12, Math.cos(Math.min(Math.abs(diff), Math.PI / 2))), brake = last ? Math.min(1, 0.35 + d / 0.6) : 1;
    const target = A.vmax * A.slow * align * brake; A.v += THREE.MathUtils.clamp(target - A.v, -3 * dt, 1.4 * dt);
    const nx = A.x + Math.sin(A.yaw) * A.v * dt, nz = A.z + Math.cos(A.yaw) * A.v * dt;
    // Jamais deux personnes au même endroit : on n'avance pas vers quelqu'un qui est à moins de 0,5 m.
    for (const B of A.place.actors) { if (B === A || B.hidden || B.role === 'valse' || B.state === 'assis') continue; const d0 = (B.x - A.x) ** 2 + (B.z - A.z) ** 2, d1 = (B.x - nx) ** 2 + (B.z - nz) ** 2; if (d1 < 0.25 && d1 < d0) { A.v = 0; A.stuck += dt; return; } }
    if (g.isFree(nx, nz)) { A.x = nx; A.z = nz; } else { const k = A.v * dt / Math.max(d, 1e-3), tx = A.x + dx * k, tz = A.z + dz * k; if (g.isFree(tx, tz)) { A.x = tx; A.z = tz; } else A.v = 0; }
    if (A.v < 0.06) A.stuck += dt; else A.stuck = Math.max(0, A.stuck - dt * 2);
  }

  // --- Comportements (appelés à 10 Hz) ---
  function freeAnchors(place, re) { return place.anchorNames.filter((n) => re.test(n) && !place.taken.has(n) && place.reach[n]); }
  function takeAnchor(A, name) { if (A.seat) A.place.taken.delete(A.seat); A.seat = name; if (name) A.place.taken.set(name, A); }
  function settle(A, name, sit) { // dernière étape : du point d'approche jusqu'à l'ancre, en 0,7 s
    const a = anchorOf(A.place, name); A.state = 'pose'; A.k = 0; A.from = { x: A.x, z: A.z, yaw: A.yaw }; A.to = a; A.sit = sit;
    const jeu = /jeu|baccara|whist/i.test(name);
    play(A, sit ? (jeu ? 'Joue_cartes' : (rnd() < 0.5 ? 'Assis_cafe' : 'Assis_discute')) : (/bar/i.test(name) ? 'Debout_bar' : /billard/i.test(name) && rnd() < 0.5 ? 'Billard' : (rnd() < 0.4 ? 'Fumeur' : 'Attente')), 0.6);
    A.stay = sit ? 18 + rnd() * 30 : 9 + rnd() * 16;
  }
  function unsettle(A) { // se lève et revient au point d'approche
    const n = A.seat, r = n && A.place.reach[n]; if (!r) { takeAnchor(A, null); A.state = 'pause'; A.t = 0.5; play(A, 'Attente'); return; }
    A.state = 'leve'; A.k = 0; A.from = { x: A.x, z: A.z, yaw: A.yaw }; A.to = { x: r.x, z: r.z, yaw: A.yaw }; play(A, 'Attente', 0.6);
  }
  function chooseClient(A) {
    const P = A.place, g = P.grid, r = rnd();
    if (r < 0.34) { const s = freeAnchors(P, SEAT); if (s.length) { const n = s[Math.floor(rnd() * s.length)], ap = P.reach[n]; takeAnchor(A, n); if (goTo(A, ap.x, ap.z, () => settle(A, n, true))) return; takeAnchor(A, null); } }
    if (r < 0.58) { const s = freeAnchors(P, SPOT); if (s.length) { const n = s[Math.floor(rnd() * s.length)], ap = P.reach[n]; takeAnchor(A, n); if (goTo(A, ap.x, ap.z, () => settle(A, n, false))) return; takeAnchor(A, null); } }
    if (r < 0.78) { // causer : rejoindre quelqu'un qui est debout à l'arrêt
      const o = P.actors.find((B) => B !== A && B.role === 'client' && B.state === 'pause' && !B.partner && !B.hidden && Math.hypot(B.x - A.x, B.z - A.z) > 1.5);
      if (o) { const ang = Math.atan2(A.x - o.x, A.z - o.z), t = g.nearest(o.x + Math.sin(ang) * 0.95, o.z + Math.cos(ang) * 0.95, 0.8);
        if (t && goTo(A, t.x, t.z, () => { if (o.state !== 'pause' && o.state !== 'cause') return; const T = 8 + rnd() * 12; [A, o].forEach((X, i) => { const Y = i ? A : o; X.state = 'cause'; X.t = T; X.partner = Y; X.face = Math.atan2(Y.x - X.x, Y.z - X.z); play(X, ['Discute', 'Discute', 'Rit', 'Fumeur'][Math.floor(rnd() * 4)]); }); })) { o.partner = A; o.t = Math.max(o.t, 25); return; } }
    }
    if (r < 0.88 && P.entry && P.actors.filter((B) => B.hidden).length < 1) { if (goTo(A, P.entry.x, P.entry.z, () => { A.state = 'sorti'; A.t = 5 + rnd() * 8; })) return; }
    const p = g.random(rnd); if (p && goTo(A, p.x, p.z)) return;
    A.state = 'pause'; A.t = 2;
  }
  function think(A, dt, player) {
    const P = A.place;
    if (A.role === 'poste' || A.role === 'valse' || !A.ready) return;
    if (A.role === 'promeneur') { // s'arrête poliment devant le visiteur
      const d = Math.hypot(player.x - A.x, player.z - A.z), ahead = (player.x - A.x) * Math.sin(A.yaw) + (player.z - A.z) * Math.cos(A.yaw);
      A.slow = (d < 1.6 && ahead > 0.2) ? THREE.MathUtils.clamp((d - 0.8) / 0.8, 0, 1) : 1;
      const f = P.collider ? P.collider.floor(A.x, A.y + 1.0, A.z, 3) : null; if (f != null) A.ty = f; return;
    }
    // Évitement : on se déporte du côté opposé à l'obstacle et l'on ralentit s'il est tout près, droit devant.
    if (A.state === 'marche') {
      let av = 0, slow = 1; const fx = Math.sin(A.yaw), fz = Math.cos(A.yaw);
      const see = (ox, oz, rr, moving) => { const dx = ox - A.x, dz = oz - A.z, d = Math.hypot(dx, dz); if (d > 1.7 || d < 1e-3) return; const ah = (dx * fx + dz * fz) / d; if (ah < 0.25) return; const side = dx * fz - dz * fx; const k = (1 - d / 1.7) * ah; av += (side > 0.05 ? -1 : side < -0.05 ? 1 : -1) * k * 0.9; const gap = d - rr - A.r; if (gap < 0.35 && ah > 0.6) slow = Math.min(slow, Math.max(0, gap / 0.35) * (moving ? 1 : 0.6) + (moving ? 0 : 0.25)); };
      for (const B of P.actors) { if (B === A || B.hidden || B.role === 'valse') continue; see(B.x, B.z, B.r, B.state === 'marche'); }
      see(player.x, player.z, 0.35, false);
      A.avoid = THREE.MathUtils.clamp(av, -0.9, 0.9); A.slow = slow;
      if (A.stuck > 2.2) { A.stuck = 0; A.tries = (A.tries || 0) + 1; if (A.tries > 2 || !goToKeep(A)) { A.tries = 0; if (A.role === 'client') { takeAnchor(A, null); A.partner = null; } A.path = null; A.v = 0; A.state = 'pause'; A.t = 1 + rnd() * 2; } }
      return;
    }
    A.t -= dt;
    if (A.role === 'serveur') {
      if (A.state === 'pause' && A.t <= 0) {
        A.leg = !A.leg; const h = P.homes.get(A);
        if (A.leg) { // vers une table ou un groupe
          let tgt = null; const occ = P.actors.filter((B) => B !== A && (B.state === 'assis' || B.state === 'cause' || B.state === 'debout' || (B.role === 'poste' && /Assis|Joue/.test(B.anim || ''))));
          if (occ.length && rnd() < 0.8) { const B = occ[Math.floor(rnd() * occ.length)]; const an = rnd() * 6.28; tgt = P.grid.nearest(B.x + Math.sin(an) * 0.85, B.z + Math.cos(an) * 0.85, 1.6); if (tgt && Math.hypot(tgt.x - B.x, tgt.z - B.z) < 0.6) tgt = null; A.faceTo = B; }
          if (!tgt) { tgt = P.grid.random(rnd); A.faceTo = null; }
          if (tgt && goTo(A, tgt.x, tgt.z, () => { A.t = 2.5 + rnd() * 3; if (A.faceTo) A.face = Math.atan2(A.faceTo.x - A.x, A.faceTo.z - A.z); })) return;
        } else if (h && goTo(A, h.x, h.z, () => { A.t = 3 + rnd() * 5; A.face = h.yaw; })) return;
        A.t = 2;
      }
      return;
    }
    // client
    if (A.state === 'pause' && A.t <= 0 && !A.partner) chooseClient(A);
    else if (A.state === 'pause' && A.t <= 0 && A.partner && A.partner.then == null && A.partner.state !== 'marche') { A.partner = null; }
    else if ((A.state === 'assis' || A.state === 'debout') && A.t <= 0) unsettle(A);
    else if (A.state === 'cause' && A.t <= 0) { A.partner = null; A.face = null; A.state = 'pause'; A.t = 0.5 + rnd() * 2; }
    else if (A.state === 'sorti') {
      const seen = P.entrySeen;
      if (!A.hidden && !seen) { A.hidden = true; A.holder.visible = false; takeAnchor(A, null); }
      else if (!A.hidden && A.t < -6) { A.state = 'pause'; A.t = 0; } // la porte reste dans le champ : il renonce à sortir
      else if (A.hidden && A.t <= 0 && !seen) { // un nouvel invité arrive, sous une autre tenue
        P.looks.delete(A.look.key); const nl = pickLook(P, A.modelKey, A.spec.tenue); A.look = nl;
        A.inst.traverse((o) => { if (o.isMesh && o.material.userData?.tint) { const u = o.material.userData.tint; u.uCloth.value.set(...(nl.cloth || [1, 1, 1])); u.uDark.value.set(...(nl.dark || [0, 0, 0]), nl.dark ? 1 : 0); u.uHair.value.set(...(nl.hair || [1, 1, 1])); const r = (nl.rot || 0) * Math.PI / 180; u.uRot.value.set(Math.cos(r), Math.sin(r), nl.rot ? 1 : 0); } });
        A.scale = 0.94 + rnd() * 0.12; A.inst.scale.setScalar(A.scale); A.vmax = A.nominal * A.pace * A.scale;
        A.hidden = false; setPos(A, P.entry.x, P.entry.z, P.entry.yaw); A.state = 'pause'; A.t = 0.2; play(A, 'Attente', 0);
      }
    }
  }
  // Couples possibles avec les personnages livrés (clips « Valse » séparés pour l'homme et la dame).
  function pairsFor(P) {
    const ok = (k, g) => models[k].genre === g && models[k].lib && (models[k].actions || []).includes('Valse') && (!models[k].salles || models[k].salles.includes(P.name)) && !/gar[cç]on|serveu/i.test(models[k].metier || '');
    const H = Object.keys(models).filter((k) => ok(k, 'h')), F = Object.keys(models).filter((k) => ok(k, 'f')), out = [];
    if (H.length && F.length) for (let i = 0; i < 6; i++) out.push([H[i % H.length], F[i % F.length]]); return out;
  }
  function goToKeep(A) { const g = A.goal, f = A.then; return g ? goTo(A, g.x, g.z, f) : false; }

  // --- Mise en place d'un lieu ---
  // ctx : { group, anchors, yaws, grid, collider, floorY, envMap, entry:{x,z,yaw}, loops:[[{x,z}...]], dance:{cx,cz,rx,rz} }
  function populate(name, ctx) {
    if (places[name]) return places[name];
    const P = places[name] = Object.assign({ name, actors: [], looks: new Set(), taken: new Map(), homes: new Map(), reach: {}, counts: {}, time: 0, danceT: 0, danceK: 1, phase: 'valse', nValse: 0, anchorNames: Object.keys(ctx.anchors || {}), yaws: {}, floorY: 0, tick: 0 }, ctx);
    const g = P.grid;
    if (g) P.anchorNames.forEach((n) => { if (!SEAT.test(n) && !SPOT.test(n)) return; const a = P.anchors[n]; const p = g.nearest(a.x, a.z, SEAT.test(n) ? 0.95 : 0.6); if (p) P.reach[n] = p; });
    let nValse = 0;
    (cast[name] || []).forEach((spec) => {
      const count = spec.role === 'valse' ? (spec.n || 1) : 1;
      for (let i = 0; i < count; i++) {
        if (spec.luxe && lowMem) continue; // téléphones : on allège la salle de quelques figurants
        const s = Object.assign({}, spec); if (s.role === 'serveur') s.plateau = true;
        if (s.role === 'valse') { // les couples formés de deux personnages de la distribution d'abord, puis le couple d'origine reteint
          s.i = nValse++; const pairs = P.pairs || (P.pairs = pairsFor(P)); const pr = pairs.shift();
          if (pr && !s.model) { s.model = pr[0]; s.partner = pr[1]; s.pair = true; } else s.model = s.model || 'couple';
        }
        if (s.role !== 'valse') { s.key = resolve(P, s.model || 'monsieur', s.need); if (!s.key) { if (s.optional) continue; s.key = 'monsieur'; } if (s.anchor && !P.anchors[s.anchor]) continue; }
        const A = makeActor(P, s); P.actors.push(A);
        if (s.role === 'valse') { A.r = 0.62; A.anim = 'Valse'; A.state = 'valse'; A.blob.scale.setScalar(1.7); }
        else if (s.role === 'poste') {
          const a = s.at ? { x: s.at[0], y: s.at[1], z: s.at[2], yaw: s.at[3] } : anchorOf(P, s.anchor); if (!a) { A.holder.visible = false; A.hidden = true; continue; }
          setPos(A, a.x, a.z, a.yaw); A.y = a.y ?? (P.collider && !P.grid ? P.collider.floor(a.x, 30, a.z, 70) : null) ?? P.floorY; A.anim = s.anim || 'Attente'; A.state = 'poste';
          if (g && s.at) for (let dz = -0.4; dz <= 0.41; dz += 0.2) for (let dx = -0.4; dx <= 0.41; dx += 0.2) { const i = Math.floor((a.x + dx - g.x0) / g.cell), j = Math.floor((a.z + dz - g.z0) / g.cell); if (i >= 0 && j >= 0 && i < g.nx && j < g.nz) g.free[j * g.nx + i] = 0; } if (s.anchor) P.taken.set(s.anchor, A); if (/Assis|Joue|Pianiste/.test(A.anim)) A.blob.visible = false;
        } else if (s.role === 'serveur') {
          let h = anchorOf(P, s.home) || P.entry; const p = g && g.nearest(h.x, h.z, 1.5); const home = { x: p ? p.x : h.x, z: p ? p.z : h.z, yaw: h.yaw || 0 }; P.homes.set(A, home);
          setPos(A, home.x, home.z, home.yaw); A.state = 'pause'; A.t = 1 + rnd() * 4; A.anim = 'Attente';
        } else if (s.role === 'client') {
          const st = s.start && P.anchors[s.start] && !P.taken.has(s.start) ? s.start : null;
          if (st && (P.reach[st] || true)) { const a = anchorOf(P, st), sit = SEAT.test(st); setPos(A, a.x, a.z, a.yaw); takeAnchor(A, st); A.state = sit ? 'assis' : 'debout'; A.t = 6 + rnd() * 25; A.anim = sit ? (/jeu|baccara|whist/i.test(st) ? 'Joue_cartes' : 'Assis_cafe') : (/bar/i.test(st) ? 'Debout_bar' : 'Attente'); if (!P.reach[st]) A.role = 'poste'; }
          else { const p = g && g.random(rnd); if (p) setPos(A, p.x, p.z, rnd() * 6.28); A.state = 'pause'; A.t = rnd() * 3; A.anim = 'Attente'; }
        } else if (s.role === 'promeneur') {
          const loop = (P.loops || [])[s.boucle || 0] || (s.optional ? null : (P.loops || [])[0]); if (!loop) { A.holder.visible = false; A.hidden = true; continue; }
          A.loop = loop; A.dir = s.sens || 1; A.side = s.cote || 0; A.anim = 'Marche'; A.state = 'boucle';
          if (s.suit && P.actors[P.actors.length - 2]?.loop === loop) { const L = P.actors[P.actors.length - 2]; A.leader = L; A.li = L.li; A.vmax = L.vmax; A.pace = L.pace; }
          else A.li = Math.floor(rnd() * loop.length);
          const p = loop[A.li]; setPos(A, p.x + (rnd() - 0.5), p.z + (rnd() - 0.5), 0); A.y = A.ty = P.collider?.floor(A.x, 6, A.z, 12) ?? 0;
        }
      }
    });
    P.nValse = nValse; if (g && P.entry) g.keepRegion(P.entry.x, P.entry.z);
    return P;
  }

  function frame(A, dt, t, reduced, P) {
    if (A.hidden || !A.ready) return;
    if (A.role === 'valse') {
      // Les couples suivent la ligne de danse autour de la piste, en se rapprochant et en s'éloignant du centre chacun à son rythme ;
      // l'écart angulaire entre voisins reste constant, ils ne se heurtent donc pas. Un couple tourne au milieu.
      const D = P.dance, s = A.spec, n = Math.max(1, P.nValse - 1), tt = P.danceT, k = P.danceK;
      if (s.i === 0) { const a = tt * 0.26; A.x = D.cx + Math.cos(a) * 0.25; A.z = D.cz + Math.sin(a) * 0.4; }
      else { const a = -tt * 0.12 + (s.i - 1) / n * Math.PI * 2, f = 0.86 + 0.14 * Math.sin(tt * (0.05 + 0.013 * s.i) + s.i * 2.4); A.x = D.cx + Math.cos(a) * D.rx * f; A.z = D.cz + Math.sin(a) * D.rz * f; }
      A.spin = (A.spin ?? s.i * 1.3) - dt * k * (0.62 + 0.09 * ((s.i * 7) % 5)) * (reduced ? 0 : 1); A.yaw = A.spin;
      const ts = 0.22 + 0.78 * k; if (A.cur) A.cur.timeScale = ts; if (A.act2) A.act2.timeScale = ts;
    } else if (A.state === 'marche' && !reduced) moveStep(A, dt);
    else if (A.state === 'boucle' && !reduced) {
      const L = A.loop, w = L[A.li], ox = A.leader ? 0 : 0; let tx = w.x, tz = w.z;
      if (A.side) { const nxt = L[(A.li + A.dir + L.length) % L.length], dx = nxt.x - w.x, dz = nxt.z - w.z, l = Math.hypot(dx, dz) || 1; tx += dz / l * A.side; tz -= dx / l * A.side; }
      const dx = tx - A.x, dz = tz - A.z, d = Math.hypot(dx, dz); if (d < 0.6) A.li = (A.li + A.dir + L.length) % L.length;
      const diff = wrap(Math.atan2(dx, dz) - A.yaw); A.yaw += THREE.MathUtils.clamp(diff, -2.2 * dt, 2.2 * dt);
      const target = A.vmax * A.slow * Math.max(0.3, Math.cos(Math.min(Math.abs(diff), 1.5))); A.v += THREE.MathUtils.clamp(target - A.v, -3 * dt, 1.4 * dt);
      A.x += Math.sin(A.yaw) * A.v * dt; A.z += Math.cos(A.yaw) * A.v * dt; if (A.ty != null) A.y += (A.ty - A.y) * Math.min(1, dt * 8);
    } else if (A.state === 'pose' || A.state === 'leve') {
      A.k += dt; const k = Math.min(1, A.k / 0.7), e = k * k * (3 - 2 * k);
      A.x = A.from.x + (A.to.x - A.from.x) * e; A.z = A.from.z + (A.to.z - A.from.z) * e; A.yaw = A.from.yaw + wrap(A.to.yaw - A.from.yaw) * e;
      if (k >= 1) { if (A.state === 'pose') { A.state = A.sit ? 'assis' : 'debout'; A.t = A.stay; } else { takeAnchor(A, null); A.state = 'pause'; A.t = 0.4 + rnd(); } }
    } else if (A.face != null && (A.state === 'pause' || A.state === 'cause')) { const d = wrap(A.face - A.yaw); A.yaw += THREE.MathUtils.clamp(d, -2.5 * dt, 2.5 * dt); if (Math.abs(d) < 0.02 && A.state === 'pause') A.face = null; }
    // Animation accordée à la vitesse réelle : pas de pieds qui glissent.
    const moving = A.state === 'marche' || A.state === 'boucle';
    if (moving) { if (A.v > 0.1) { A.idle = 0; play(A, 'Marche', 0.3); if (A.anim === A.walkClip || A.anim === A.walkAlt) A.cur.timeScale = THREE.MathUtils.clamp(A.v / (A.nominal * A.scale), 0.45, 1.5); } else if ((A.idle += dt) > 0.35) play(A, 'Attente', 0.35); }
    else if ((A.anim === A.walkClip || A.anim === A.walkAlt) && A.state !== 'pose') play(A, 'Attente', 0.3);
    A.blob.visible = !A.noBlob && !(A.state === 'assis' || (A.state === 'pose' && A.sit) || (A.role === 'poste' && /Assis|Joue|Pianiste|Mange/.test(A.anim || '')));
    A.holder.position.set(A.x, A.y, A.z); A.holder.rotation.y = A.yaw;
  }

  const _cam = new THREE.Vector3();
  function update(name, dt, t, camera, player, reduced) {
    const P = places[name]; if (!P) return;
    P.tick += dt; let ai = false;
    if (!reduced) { // la soirée : 80 s de valse, 7 s d'applaudissements, 13 s de pause (durée de la boucle musicale : 99,6 s)
      P.time += dt; const u = P.time % 99.6, ph = u < 80 ? 'valse' : u < 87 ? 'applaudit' : 'pause';
      P.danceK = THREE.MathUtils.clamp(ph === 'valse' ? Math.min(u / 2.5, (80 - u) / 3) : 0, 0, 1); P.danceT += dt * P.danceK;
      if (ph !== P.phase) { P.phase = ph; for (const A of P.actors) if (A.spec.applaudit && A.ready) play(A, ph === 'applaudit' ? 'Applaudit' : A.spec.anim, 0.5); }
    } if (P.tick >= 0.1) { ai = true; }
    _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); camera.getWorldPosition(_cam);
    P.group.updateWorldMatrix(true, false); const wm = P.group.matrixWorld, oy = wm.elements[13], ox = wm.elements[12], oz = wm.elements[14];
    if (ai && P.entry) { _sph.center.set(P.entry.x + ox, P.floorY + oy + 0.9, P.entry.z + oz); _sph.radius = 1.1; P.entrySeen = _fr.intersectsSphere(_sph) && _sph.center.distanceTo(_cam) < 14; }
    let vis = 0, anim = 0;
    for (const A of P.actors) {
      if (A.failed) continue;
      if (ai && !reduced) think(A, P.tick, player);
      frame(A, dt, t, reduced, P);
      if (A.hidden || !A.ready) continue;
      _sph.center.set(A.x + ox, A.y + oy + 0.9, A.z + oz); _sph.radius = A.role === 'valse' ? 1.5 : 1.15;
      const on = _fr.intersectsSphere(_sph); A.holder.visible = on; if (!on) { A.acc += dt; continue; }
      vis++; const far = _sph.center.distanceToSquared(_cam) > 144; A.acc += dt;
      if (far && (A.skip = (A.skip + 1) % 3)) continue; // loin : animation une image sur trois
      if (!reduced || !A.posed) { const h = reduced ? 0 : Math.min(A.acc, 0.25); A.mixer.update(h); if (A.mixer2) A.mixer2.update(h); A.posed = true; anim++; } A.acc = 0;
      if (A.tray) carry(A);
    }
    if (ai) { P.tick = 0; stats.ai++; }
    stats.visibles = vis; stats.animes = anim; stats.total = P.actors.length;
  }
  // Bras gauche replié, plateau à l'horizontale dans la main.
  function carry(A) {
    const b = A.bones, s = Math.sin(A.yaw), c = Math.cos(A.yaw); if (!b.upperarm_l) return;
    A.holder.updateMatrixWorld(true);
    const dir = (x, y, z) => _c.set(x * c + z * s, y, -x * s + z * c);
    aim(b.upperarm_l, dir(0.28, -1, 0.02)); aim(b.lowerarm_l, dir(0.02, 0.42, 1)); if (b.hand_l) aim(b.hand_l, dir(-0.25, 0.1, 1));
    const h = b.hand_l || b.lowerarm_l; h.getWorldPosition(_a); A.holder.worldToLocal(_a); A.tray.position.set(_a.x, _a.y + 0.075, _a.z + 0.06);
  }

  return {
    models, cast, places, stats, populate, update,
    // Obstacles pour le visiteur : figurants visibles du lieu.
    obstacles(name) { const P = places[name]; return P ? P.actors.filter((A) => !A.hidden && A.ready) : []; },
    // Applique une distribution livrée (distribution.json). Voir COORDINATION.md § 14 pour le format accepté.
    applyDistribution(d) { return applyDistribution(d, models, cast, acc); },
    // Contrôle : plus petite distance entre deux figurants de même tenue dans un lieu (Infinity s'il n'y a aucun sosie).
    // Libère les personnages d'un lieu (et les fichiers que plus aucun lieu n'utilise) : à appeler en le quittant.
    release(name) {
      const P = places[name]; if (!P) return; delete places[name];
      P.actors.forEach((A) => { if (A.mixer) A.mixer.stopAllAction(); if (A.mixer2) A.mixer2.stopAllAction(); A.holder.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); if (o.isMesh && o.material && o.material.userData && o.material.userData.tint) o.material.dispose(); }); A.holder.removeFromParent(); });
      const used = new Set(); Object.values(places).forEach((Q) => Q.actors.forEach((A) => { const m = models[A.modelKey]; if (m) { used.add(m.url); if (m.lib) used.add(m.lib); } if (A.spec.partner) used.add(models[A.spec.partner].url); }));
      Object.keys(lib).forEach((url) => { if (used.has(url) || /animations_/.test(url)) return; const pr = lib[url]; delete lib[url]; pr.then((g) => g.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].forEach((k) => m[k] && m[k].dispose()); m.dispose(); }); })).catch(() => {}); });
    },
    ready(name) { const P = places[name]; return !!P && P.actors.every((A) => A.ready || A.failed || A.hidden); },
    twins(name) { const P = places[name]; let m = Infinity; if (P) for (const A of P.actors) for (const B of P.actors) if (A !== B && !A.hidden && !B.hidden && A.look && B.look && A.look.key === B.look.key) m = Math.min(m, Math.hypot(A.x - B.x, A.z - B.z)); return m; },
  };
}

// Lecture de distribution.json (lot personnages). Les personnages livrés entrent dans le registre des modèles ; la mise en scène
// (qui fait quoi, où) reste dans CAST, sauf si le fichier fournit une clé « mise_en_scene » : { lieu: [ { role, model, anchor... } ] }.
function applyDistribution(d, models, cast, acc) {
  if (!d || !Array.isArray(d.personnages)) return 0;
  const base = 'models/perso/'; let n = 0;
  Object.entries(d.accessoires_par_action || {}).forEach(([k, v]) => { acc[k] = v.map((x) => x.replace(/^Accessoire_/, '')); });
  d.personnages.forEach((p) => {
    if (!p.fichier || !p.id) return; const sk = (d.squelettes || {})[p.squelette] || {}, vit = {};
    Object.entries(sk.actions || {}).forEach(([k, a]) => { if (a.vitesse_m_s) vit[k] = a.vitesse_m_s; });
    const femme = /femme|^f/i.test(p.sexe || p.squelette || p.id), metier = /figurant/i.test(p.role || '') ? '' : (p.role || '');
    const sobre = /habit|redingote|smoking/i.test(p.id), vive = /bordeaux|bleu|vert|rouge|violet|rose|mauve/i.test(p.id);
    models[p.id] = { url: base + p.fichier, lib: (p.animations_dans || sk.fichier_animations) ? base + (p.animations_dans || sk.fichier_animations) : null, vitesses: vit, genre: femme ? 'f' : 'h', metier,
      salles: p.salles || null, actions: p.animations || [], echelle: p.echelle_conseillee || 1,
      teintes: p.teintes || (metier ? 'none' : !femme && sobre ? 'sombre' : femme && vive ? 'rotation' : 'none'), max: p.max || (metier ? (/violon/i.test(metier) ? 1 : 1) : !femme && sobre ? 2 : femme && vive ? 2 : 1) };
    n++;
  });
  (d.enfants_autonomes || []).forEach((p) => { if (!p.fichier || !p.id) return; models[p.id] = { url: base + p.fichier, lib: null, vitesses: { Marche: p.vitesse_marche_m_s || 0.9 }, genre: 'e', metier: p.id === 'fillette' ? 'fillette' : 'costume marin', salles: p.salles || ['parc'], actions: p.animations || [], teintes: 'none', max: 1 }; n++; });
  if (d.mise_en_scene) Object.entries(d.mise_en_scene).forEach(([lieu, list]) => { if (Array.isArray(list)) cast[lieu] = list; });
  return n;
}
