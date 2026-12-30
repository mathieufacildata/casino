// humains_v2.js — remplace humains.js SANS changer l'interface : memes creerHumains(), creer(nom, genre), H.sq, H.clip, H.montrer('a'|'b'|'c'), H.chargerA, H.jambes, H.liberer.
// Les personnages refaits (liste.json du dossier `neufs`) prennent la nouvelle filiere : vraies jambes, jupe poussee par les jambes, cheveux et barbes en brins,
// clignement, regard et sourire ; les autres noms passent par l'ancien humains.js. a = pres, b = moyen, c = loin.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloner } from 'three/addons/utils/SkeletonUtils.js';
import * as V1 from './humains.js?v=12301643';
import * as peau from './peau2.js?v=12301643';
import * as brins from './brins.js?v=12301643';
import { creerJupe } from './jupe.js?v=12301643';
export * from './humains.js?v=12301643';
const QT = () => new THREE.Quaternion();
// vitesse nominale des anciens clips (m/s a la taille de reference) : le nouveau pas est mis a cette vitesse, donc les reglages des appelants restent justes
const NOMINAL = { f: { Marche: .886, h: .87 }, h: { Marche: .9, Marche_naturelle: 1.514, h: .93 } };
export function creerHumains(o = {}) {
  const U = V1.creerHumains(o), neufs = o.neufs || new URL('../modeles/neufs/', import.meta.url).href, L = new GLTFLoader(), F = {}, greffe = o.greffe || null; let details = null, liste = null;
  const lire = f => F[f] || (F[f] = L.loadAsync(neufs + f).then(g => { peau.habiller(g.scene, { doux: false }); return g; })), poils = n => F[n + '#'] || (F[n + '#'] = brins.chargerBrins(neufs + n + '_brins.bin').catch(() => null));
  const VARIANTES = { fillette: ['fillette_8', 'fillette_5', 'fillette_11'] }, tour = {};      // un meme nom de passant, plusieurs enfants differents
  async function creer(nom, genre) { liste = liste || fetch(neufs + 'liste.json').then(r => r.ok ? r.json() : []).catch(() => []); const ici = await liste, va = (VARIANTES[nom] || []).filter(n => ici.includes(n)); if (va.length) { tour[nom] = (tour[nom] ?? -1) + 1; nom = va[tour[nom] % va.length]; } return ici.includes(nom) ? creerNeuf(nom, genre) : U.creer(nom, genre); }
  async function creerNeuf(nom, genre) {
    details = details || peau.chargerDetails(neufs + 'tissus/'); const [gc, gb, pb] = await Promise.all([lire(nom + '_lod2.glb'), lire(nom + '_moyen.glb'), poils(nom), details]);
    const o = cloner(gc.scene), os = {}, H = { nom, genre, neuf: true, mats: [], groupe: new THREE.Group(), jupe: V1.jupeUniformes(), niveau: '', a: null, b: [], c: [], etatA: 0, clips: {}, ref: {}, racine: o }; H.groupe.name = 'Humain_' + nom; H.groupe.add(o);
    let racineOs = null, souche = null; o.traverse(x => { if (x.isBone) { os[x.name] = x; racineOs = racineOs || x; } if (x.isSkinnedMesh) { H.c.push(x); souche = souche || x.parent; } });
    // les os de jupe ne sont pas presentes aux appelants : ils n'ont ni a les remettre au repos, ni a les parcourir
    const jo = racineOs.children.filter(b => /^jupe_/.test(b.name)); jo.forEach(b => racineOs.remove(b)); H.sq = new V1.Squelette(o); jo.forEach(b => racineOs.add(b)); H.sq.repos(); H.sq.mesurer();
    o.updateMatrixWorld(true); const J = creerJupe(o); let der = 0; H.vraieJupe = J;
    const brancher = g => { const M = [], sq = new Map(); g.scene.updateMatrixWorld(true); g.scene.traverse(x => { if (!x.isSkinnedMesh) return; let s = sq.get(x.skeleton); if (!s) { s = new THREE.Skeleton(x.skeleton.bones.map(b => os[b.name]), x.skeleton.boneInverses); sq.set(x.skeleton, s); } const m = new THREE.SkinnedMesh(x.geometry, x.material); m.name = x.name; m.bind(s, x.bindMatrix); m.renderOrder = x.renderOrder; m.frustumCulled = false; m.visible = false; souche.add(m); M.push(m); if (x.morphTargetInfluences) { m.morphTargetInfluences = x.morphTargetInfluences.slice(); m.morphTargetDictionary = x.morphTargetDictionary; } }); return M; };
    const coiffer = (d, n) => { if (!d) return []; const g = brins.poserBrins(o, d, n, null, false), M = [...g.children]; M.forEach(m => { m.visible = false; m.castShadow = false; }); return M; };
    // un materiau par personne quand l'appelant y greffe la lumiere du lieu ; clone() oublie les nuanceurs, on les recopie
    const finir = M => { M.forEach(m => { m.frustumCulled = false; if (greffe) { const s = m.material, n = s.clone(); n.onBeforeCompile = s.onBeforeCompile; n.customProgramCacheKey = s.customProgramCacheKey; n.userData = s.userData; m.material = n; if (m.name !== 'Brins') greffe(n); } H.mats.push(m.material); }); return M; };
    H.b = finir(brancher(gb)); const poil = { a: [], b: finir(coiffer(pb, 'moyen')), c: [] }; finir(H.c);
    const at = gc.animations.find(c => c.name === 'Attente_naturelle') || gc.animations[0]; H.attente = H.clips.Attente = at; at.tracks.forEach(t => { if (/\.quaternion$/.test(t.name)) H.ref[t.name.slice(0, -11)] = QT().fromArray(t.values, 0); }); let vit = {}; gc.scene.traverse(x => { if (x.userData.vitesses) vit = x.userData.vitesses; }); H.vitesses = vit;
    const pas = (src, cible, nom2) => { const c = src.clone(); c.name = nom2; const k = cible ? vit[src.name] / cible : 1; c.duration *= k; c.tracks.forEach(t => { t.times = t.times.map(x => x * k); }); return c; };
    H.clip = async n => { if (H.clips[n]) return H.clips[n]; const N = NOMINAL[genre === 'f' ? 'f' : 'h'], mien = gc.animations.find(c => c.name === (n === 'Marche_naturelle' ? 'Marche' : n)); if (mien && (vit[mien.name] || n === mien.name)) return H.clips[n] = pas(mien, N[n] ? N[n] * H.sq.g('pelvis').P0.y / N.h : 0, n); const S = (await U.animations())[genre === 'f' ? 'f' : 'h'], c = S.clips[n]; return c ? H.clips[n] = V1.transferer(c, S, H.sq) : null; };
    H.dos = (x, y, dz = -1) => { let z = null; for (const m of H.b) { if (!m.isSkinnedMesh) continue; const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i) - x) < .035 && Math.abs(P.getY(i) - y) < .035) { const v = P.getZ(i); if (z === null || v * dz > z * dz) z = v; } } return z ?? .12 * dz; };
    H.chargerA = () => { if (H.etatA) return H.promA; H.etatA = 1; return H.promA = Promise.all([lire(nom + '.glb'), poils(nom)]).then(([g, d]) => { H.a = finir(brancher(g)); poil.a = finir(coiffer(d, 'pres')); H.visage = peau.animerVisage(o); let t0 = 0; const p = H.a.find(m => m.isSkinnedMesh); p.onBeforeRender = (r, s, cam) => { const t = performance.now(); if (t - t0 < 8) return; H.visage.maj(Math.min((t - t0) / 1000, .1), cam.getWorldPosition(_v)); t0 = t; }; H.etatA = 2; }).catch(e => { console.warn('niveau pres indisponible', nom, e); H.etatA = 3; }); };
    H.montrer = n => { if (n === 'a' && H.etatA !== 2) n = 'b'; if (H.niveau === n) return; H.niveau = n; for (const k of 'abc') [...(H[k] || []), ...poil[k]].forEach(m => { m.visible = k === n; }); };
    H.jambes = (dt = 0, autre = null, M = null) => { if (!J) return; J.autres = autre ? ['l', 'r'].map(s => ['thigh_', 'calf_', 'foot_'].map(n => autre.sq.g(n + s).P.clone().applyMatrix4(M))) : null; const t = performance.now(), d = typeof dt === 'number' && dt > 0 ? dt : Math.min((t - der) / 1000, .12); if (t - der > 600) J.neuf = true; der = t; J.maj(Math.max(d, .001)); };
    H.liberer = () => { H.groupe.traverse(m => { if (m.isSkinnedMesh) m.skeleton.dispose(); }); H.groupe.removeFromParent(); }; if (J) J.maj(.016); H.montrer('b'); return H;
  }
  return { ...U, creer, vider() { U.vider(); Object.keys(F).forEach(k => { const p = F[k]; delete F[k]; Promise.resolve(p).then(g => g && g.scene && g.scene.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.map && m.material.map.dispose(); m.material.dispose(); } })).catch(() => {}); }); } };
}
const _v = new THREE.Vector3();
