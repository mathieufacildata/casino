// qualite.js — personnages a niveaux et reglage automatique de la fluidite (three 0.160).
//   const usine = new Usine('./modeles/', { peau, brins });            // charge a la demande, partage geometries et materiaux
//   const p = await usine.creer('medecin', 1.73); scene.add(p.racine);
//   const q = new Qualite(renderer, camera, { cible: 30 }); q.ajouter(p);
//   a chaque image : q.maj(dt);                                          // choisit les niveaux, anime, regle la resolution
// Ordre des economies (COORDINATION § 27) : resolution interne, puis ombres et brins, puis distances de niveau. Remontee lente.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloner } from 'three/addons/utils/SkeletonUtils.js';
export const ORDRE = ['loin', 'moyen', 'pres', 'film'];
const FICHIER = { loin: '_lod2', moyen: '_moyen', pres: '', film: '' };
export class Usine {
  constructor(base, { peau, brins, jupe = null, plat = false }) { this.jupe = jupe; this.base = base; this.peau = peau; this.br = brins; this.L = new GLTFLoader(); this.plat = plat; this.c = {}; }
  gltf(nom, niv) { const k = nom + FICHIER[niv]; return this.c[k] || (this.c[k] = this.L.loadAsync(this.base + (this.plat ? '' : nom + '/') + k + '.glb').then(g => { this.peau.habiller(g.scene, { doux: false }); return g; })); }
  poils(nom) { const k = nom + '_b'; return this.c[k] || (this.c[k] = this.br.chargerBrins(this.base + (this.plat ? '' : nom + '/') + nom + '_brins.bin')); }
  async creer(nom, taille = 1.7) { const g = await this.gltf(nom, 'loin'), p = new Personnage(this, nom, taille, cloner(g.scene), g.animations); return p; }
}
class Personnage {
  constructor(u, nom, taille, racine, clips) {
    this.u = u; this.nom = nom; this.taille = taille; this.racine = racine; this.niv = 'loin'; this.voulu = 'loin'; this.pret = { loin: [] }; this.t = Math.random() * 6; this.cadence = 0; this.reste = 0;
    racine.traverse(o => { if (o.isSkinnedMesh) { this.pret.loin.push(o); o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } }); this.os = {}; racine.traverse(o => { if (o.isBone) this.os[o.name] = o; });
    this.mixer = new THREE.AnimationMixer(racine); this.actions = {}; for (const c of clips) this.actions[c.name] = this.mixer.clipAction(c); this.vitesses = {}; racine.traverse(o => { if (o.userData.vitesses) this.vitesses = o.userData.vitesses; }); const a0 = this.actions.Attente_naturelle || Object.values(this.actions)[0]; if (a0) { a0.play(); a0.time = this.t % a0.getClip().duration; this.action = a0; this.mixer.update(0); }
    this.jupe = u.jupe ? u.jupe.creerJupe(racine) : null;      this.sphere = new THREE.Sphere();
  }
  // jouer('Marche', { allure: 1.0 }) : allure en m/s voulue ; la cadence s'y accorde, le pied ne glisse pas. Renvoie la vitesse a donner au personnage.
  jouer(nom, { fondu = .4, allure = null } = {}) { const a = this.actions[nom]; if (!a) return 0; const v = this.vitesses[nom] || 0; if (a !== this.action) { a.reset(); a.time = Math.random() * a.getClip().duration; a.play(); if (this.action) a.crossFadeFrom(this.action, fondu, false); this.action = a; } a.timeScale = allure && v ? allure / v : 1; return v * a.timeScale; }
  async charger(n) {      // maillages du niveau, branches sur le MEME squelette que le niveau lointain
    if (this.pret[n]) return; if (this.enCours) return; this.enCours = true;
    try {
      const corps = n === 'film' ? 'pres' : n, avecBrins = n !== 'loin'; const [g, b] = await Promise.all([this.u.gltf(this.nom, corps), avecBrins ? this.u.poils(this.nom).catch(() => null) : null]);
      let L = this.pret['corps_' + corps];
      if (!L) { L = this.pret['corps_' + corps] = []; const sq = new Map(); g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (!o.isSkinnedMesh) return; let s = sq.get(o.skeleton); if (!s) { s = new THREE.Skeleton(o.skeleton.bones.map(x => this.os[x.name]), o.skeleton.boneInverses); sq.set(o.skeleton, s); } const m = new THREE.SkinnedMesh(o.geometry, o.material); m.name = o.name; m.bind(s, o.bindMatrix); m.renderOrder = o.renderOrder; m.receiveShadow = o.receiveShadow; m.castShadow = false; m.frustumCulled = false; m.visible = false; this.pret.loin[0].parent.add(m); L.push(m); }); }
      const E = [...L]; if (b) { const h = this.u.br.poserBrins(this.racine, b, n, null, false); h.visible = false; E.push(h); } this.pret[n] = E;
    } catch (e) { console.warn('niveau', n, this.nom, e); this.pret[n] = null; this.absent = n; } finally { this.enCours = false; }
  }
  montrer(n) {
    if (n === this.niv || !this.pret[n]) return; for (const m of this.pret[this.niv]) m.visible = false; for (const m of this.pret[n]) { m.visible = !(n === 'film' && m.material && (m.material.name || '').startsWith('Pileux_')); if (m.isSkinnedMesh) m.castShadow = !!this.ombrePleine && n !== 'loin'; }
    // le maillage lointain reste le seul a porter l'ombre : invisible a l'image, un appel au lieu d'une trentaine
    const l = this.pret.loin[0]; l.visible = true; l.castShadow = !(this.ombrePleine && n !== 'loin'); if (n === 'loin') { l.material = l.userData.mat || l.material; } else { l.userData.mat = l.userData.mat || l.material; l.material = OMBRE; } this.niv = n; this.visage = n === 'loin' || n === 'moyen' ? null : this.u.peau.animerVisage(this.racine);
  }
  animer(dt, cam) { this.reste += dt; if (this.sauter > 0) { this.sauter--; return; } this.sauter = this.cadence; this.mixer.update(this.reste); if (this.jupe) this.jupe.maj(this.reste); if (this.visage) this.visage.maj(this.reste, cam.position); this.reste = 0; }
}
const OMBRE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
// etages : du plus beau au plus leger. dpr = resolution interne max ; cap = nombre max par niveau ; ech = multiplie les seuils de taille ; ombre = une mise a jour toutes les N images (0 : figee)
// le personnage le plus proche garde « pres » jusqu'a l'avant-dernier etage : on degrade d'abord les autres, puis la resolution, lui en tout dernier.
export const ETAGES = [
  { dpr: 2.0, film: 1, pres: 3, moyen: 8, ech: 0.8, ombre: 1 }, { dpr: 1.6, film: 1, pres: 2, moyen: 6, ech: 1.0, ombre: 1 }, { dpr: 1.5, film: 0, pres: 2, moyen: 5, ech: 1.0, ombre: 2 }, { dpr: 1.3, film: 0, pres: 1, moyen: 4, ech: 1.0, ombre: 2 },
  { dpr: 1.2, film: 0, pres: 1, moyen: 2, ech: 1.2, ombre: 3 }, { dpr: 1.1, film: 0, pres: 1, moyen: 1, ech: 1.4, ombre: 4 }, { dpr: 0.9, film: 0, pres: 1, moyen: 1, ech: 1.4, ombre: 0 }, { dpr: 0.75, film: 0, pres: 1, moyen: 1, ech: 1.6, ombre: 0 }, { dpr: 0.75, film: 0, pres: 0, moyen: 1, ech: 1.6, ombre: 0 }];
const SEUIL = { film: 300, pres: 88, moyen: 29 };      // hauteur de la tete en points CSS : baisser la resolution interne ne change donc pas les niveaux
export class Qualite {
  constructor(renderer, camera, { cible = 30, etage, auto = true } = {}) { const tel = matchMedia('(pointer: coarse)').matches; this.R = renderer; this.cam = camera; this.cible = cible; this.auto = auto; this.P = []; this.etage = etage ?? (tel ? 3 : 1); this.F = []; this.t = 0; this.stable = 0; this.attente = {}; this.dernier = -9; this.k = 0; this.v = new THREE.Vector3(); this.fr = new THREE.Frustum(); this.M = new THREE.Matrix4(); this.compte = {}; this.surTaille = null; this.appliquer(); }
  ajouter(p) { this.P.push(p); } retirer(p) { this.P = this.P.filter(x => x !== p); }
  appliquer() { const e = ETAGES[this.etage], r = Math.min(devicePixelRatio || 1, e.dpr) * ((devicePixelRatio || 1) < 1 ? 1 : 1); if (Math.abs(this.R.getPixelRatio() - r) > .01) { this.R.setPixelRatio(r); this.surTaille && this.surTaille(); } }
  maj(dt) {
    const e = ETAGES[this.etage], ms = dt * 1000; this.t += dt; this.k++; if (!document.hidden && dt > 0) this.F.push([this.t, Math.min(ms, 1000)]); while (this.F.length && this.F[0][0] < this.t - 10) this.F.shift();
    this.R.shadowMap.autoUpdate = false; this.R.shadowMap.needsUpdate = this.k < 3 || (e.ombre > 0 && this.k % e.ombre === 0); if (this.auto) this.regler();
    // taille a l'ecran
    const H = this.R.domElement.clientHeight || innerHeight, f = 1 / Math.tan(this.cam.fov * Math.PI / 360); this.M.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.M);
    for (const p of this.P) { p.racine.getWorldPosition(this.v); p.sphere.center.set(this.v.x, this.v.y + p.taille * .5, this.v.z); p.sphere.radius = p.taille * .75; p.vu = this.fr.intersectsSphere(p.sphere); this.v.y += p.taille * .93; p.px = .135 * p.taille * f * H / 2 / Math.max(.2, this.v.distanceTo(this.cam.position)) * (p.vu ? 1 : .25); }
    const L = [...this.P].sort((a, b) => b.px * (b.niv === 'loin' ? 1 : 1.12) - a.px * (a.niv === 'loin' ? 1 : 1.12)), n = { film: 0, pres: 0, moyen: 0, loin: 0 };
    for (const p of L) { let c = 'loin'; for (const x of ['film', 'pres', 'moyen']) { const hy = ORDRE.indexOf(p.niv) >= ORDRE.indexOf(x) ? .85 : 1.12; if (p.absent !== x && n[x] < (this.forcer ? 99 : e[x]) && p.px > SEUIL[x] * (p === L[0] ? Math.min(e.ech, .8) : e.ech) * hy) { c = x; break; } } if (this.forcer) c = this.forcer; n[c]++; if (c !== p.voulu) { p.voulu = c; p.depuis = this.t; } p.cadence = !p.vu ? 7 : c === 'loin' ? (this.etage > 2 ? 2 : 1) : c === 'moyen' && this.etage > 3 ? 1 : 0; }
    let ch = 0; for (const p of L) if (p.voulu !== p.niv && ch < 1 && this.t - p.depuis > (ORDRE.indexOf(p.voulu) > ORDRE.indexOf(p.niv) ? .35 : .8)) { if (p.pret[p.voulu]) { p.montrer(p.voulu); ch++; } else if (!p.enCours) { p.charger(p.voulu); ch++; } }
    this.compte = { film: 0, pres: 0, moyen: 0, loin: 0 }; for (const p of this.P) { this.compte[p.niv]++; p.animer(dt, this.cam); }
  }
  moyenne(s = 10) { const L = this.F.filter(x => x[0] > this.t - s); return L.length ? 1000 / (L.reduce((a, x) => a + x[1], 0) / L.length) : 0; }
  regler() {
    if (this.t - this.dernier < 2.5 || this.P.some(p => p.enCours)) return; let L = this.F.filter(x => x[0] > this.t - 2); if (L.length < 6) L = this.F.slice(-6); if (L.length < 3) return; L = L.map(x => x[1]).sort((a, b) => a - b);      // sous 3 images/s, on juge sur les dernieres images
    const med = 1000 / L[L.length >> 1], bas = 1000 / L[Math.floor(L.length * .9)];
    if (med < this.cible * .9 || bas < this.cible * .75) { if (this.etage < ETAGES.length - 1) { this.attente[this.etage] = Math.min(180, (this.attente[this.etage] || 12) * 2); this.etage += med < this.cible * .6 ? 2 : 1; this.etage = Math.min(this.etage, ETAGES.length - 1); this.changer(); } }
    else if (med > this.cible * 1.5 && bas > this.cible * 1.15 && this.etage > 0 && this.t - this.dernier > (this.attente[this.etage - 1] || 8)) { this.etage--; this.changer(); }
  }
  changer() { this.dernier = this.t; this.F.length = 0; this.appliquer(); }
}
