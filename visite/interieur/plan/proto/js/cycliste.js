// cycliste.js — le corps du cycliste sur sa bicyclette (corps_cycliste.glb, meme repere que velo_1900.glb).
//   const cycliste = creerCycliste({ parent: corps, base, erreurs });            // parent : le groupe qui porte deja le velo
//   apres la mise a jour du velo : cycliste.maj({ N, pitch, tete, cap, camera }, dt);   // N : noeuds du velo (Guidon, Pedalier, Pedale_g, Pedale_d)
// Les pieds suivent les pedales, les mains suivent les poignees (deux os a chaque fois) : rien n'est a regler si le pedalier ou le guidon tourne.
// Regard devant : seuls les bras sont dans le champ, epaules hors cadre. Regard baisse : la tete s'avance au-dessus du guidon et le buste apparait.
// Vue de derriere : cycliste.troisieme(true) — corps entier avec tete, camera laissee a l'appelant.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), UN = V(1, 1, 1), X = V(1, 0, 0), doux = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const OEIL_DEVANT = V(0, 1.52, .34), EPAULE_DEVANT = V(.30, 1.20, .24);
const repere = (d, n) => { const y = d.clone().normalize(), z = n.clone().cross(y).normalize(), x = y.clone().cross(z); return Q().setFromRotationMatrix(M4().makeBasis(x, y, z)); };
export function creerCycliste({ parent, base, erreurs = [], fichier = 'corps_cycliste.glb', tete = 'tete_cycliste.glb' }) {
  let etat = 0, os = null, R0 = null, mail = {}, loin = false, G0 = null; const L = new GLTFLoader(), b = { v: 0 }, P = {}, api = { pret: false, oeil: V(0, 1.652, -.2465), regard: 0 };
  function charger() {
    etat = 1; L.load(base + fichier, g => {
      g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; mail[o.name] = o; } if (o.name === 'Oeil') api.oeil.copy(o.position).add(V(0, .08, .02)); }); os = {}; let sk = null; g.scene.traverse(o => { if (o.isBone) os[o.name] = o; if (o.isSkinnedMesh) sk = o.skeleton; });
      R0 = {}; sk.bones.forEach((x, i) => { const m = sk.boneInverses[i].clone().invert(), p = V(), q = Q(); m.decompose(p, q, V()); R0[x.name] = { m, p, q }; });
      const B = mail.Buste; if (B) { B.material = B.material.clone(); B.material.transparent = true; B.visible = false; } if (mail.Col) mail.Col.visible = false; api.racine = g.scene; parent.add(g.scene); api.pret = true;
      L.load(base + tete, t => { const h = t.scene; h.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); h.visible = loin; api.tete = h; g.scene.add(h); }, undefined, () => {});
    }, undefined, e => erreurs.push('cycliste : ' + (e.message || e)));
  }
  const poser = (n, parentN, p, q) => { const a = P[parentN], o = P[n] || (P[n] = { p: V(), q: Q() }); o.p.copy(p); o.q.copy(q); const i = a.q.clone().invert(); os[n].position.copy(p).sub(a.p).applyQuaternion(i); os[n].quaternion.copy(i).multiply(q); };
  // deux os : a -> articulation -> c ; pole : cote vers lequel l'articulation sort. Les longueurs sont celles du repos ; si la cible est trop loin, le membre se tend sans s'allonger.
  function membre(h, m, e, parentN, a, c, pole) {
    const A = R0[h].p, Bp = R0[m].p, C = R0[e].p, l1 = A.distanceTo(Bp), l2 = Bp.distanceTo(C), d = c.clone().sub(a), D = Math.min(d.length(), (l1 + l2) * .998); d.normalize(); const k = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), s = Math.sqrt(Math.max(0, 1 - k * k)) * l1, po = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), g = a.clone().addScaledVector(d, k * l1).addScaledVector(po, s), fin = a.clone().addScaledVector(d, D);
    const u0 = Bp.clone().sub(A), v0 = C.clone().sub(Bp), n0 = u0.clone().cross(v0).normalize(), u = g.clone().sub(a), v = fin.clone().sub(g), n = u.clone().cross(v); if (n.lengthSq() < 1e-8) n.copy(po).cross(d); n.normalize();
    poser(h, parentN, a, repere(u, n).multiply(repere(u0, n0).invert()).multiply(R0[h].q)); poser(m, h, g, repere(v, n).multiply(repere(v0, n0).invert()).multiply(R0[m].q)); return fin;
  }
  api.troisieme = v => { loin = v; if (api.tete) api.tete.visible = v; };
  api.maj = ({ N, pitch = 0, tete: th = 0, cap = 0, camera = null }, dt = .016) => {
    if (!etat) charger(); if (!api.pret || !N.Guidon || !N.Pedale_g) return; const cible = loin ? 1 : doux(.42, .92, -pitch); b.v += (cible - b.v) * Math.min(1, dt * 7); const f = b.v; api.regard = f; parent.updateWorldMatrix(true, true); const inv = parent.matrixWorld.clone().invert(), loc = n => inv.clone().multiply(n.matrixWorld);
    if (!G0) { const y = N.Guidon.rotation.y; N.Guidon.rotation.y = 0; N.Guidon.updateMatrixWorld(true); G0 = loc(N.Guidon).invert(); N.Guidon.rotation.y = y; N.Guidon.updateMatrixWorld(true); } const dG = loc(N.Guidon).multiply(G0), qG = Q().setFromRotationMatrix(dG);
    P.Bassin = { p: R0.Bassin.p.clone(), q: R0.Bassin.q.clone() }; os.Bassin.position.copy(R0.Bassin.p); os.Bassin.quaternion.copy(R0.Bassin.q);
    for (const [c, s] of [['g', -1], ['d', 1]]) {
      // jambe : la plante reste sur l'axe de la pedale ; la cheville s'assouplit au fil du tour
      const pe = V().setFromMatrixPosition(loc(N['Pedale_' + c])); pe.x = s * .123; const p0 = V(s * .123, .30, s > 0 ? -.165 : .165), bas = (.30 - pe.y) / .165, avant = -pe.z / .165, dq = Q().setFromAxisAngle(X, -(.13 * bas - .05 * avant + (s > 0 ? .05 : -.05))), an = R0['Pied_' + c].p.clone().sub(p0).applyQuaternion(dq).add(pe);
      const fin = membre('Cuisse_' + c, 'Mollet_' + c, 'Pied_' + c, 'Bassin', R0['Cuisse_' + c].p.clone(), an, V(s * .10, .25, -1)); poser('Pied_' + c, 'Mollet_' + c, fin, dq.clone().multiply(R0['Pied_' + c].q));
      // bras
      const ep = V(s * EPAULE_DEVANT.x, EPAULE_DEVANT.y, EPAULE_DEVANT.z).lerp(R0['Bras_' + c].p, f), m = R0['Main_' + c].p.clone().applyMatrix4(dG), pole = V(s * .75, -.55, .45).lerp(V(s * .62, -.35, .55), f), lm = (R0['Bras_' + c].p.distanceTo(R0['AvantBras_' + c].p) + R0['AvantBras_' + c].p.distanceTo(R0['Main_' + c].p)) * .985, dm = ep.distanceTo(m); if (dm > lm) ep.lerp(m, 1 - lm / dm);      // guidon tres braque : l'epaule accompagne
      const fm = membre('Bras_' + c, 'AvantBras_' + c, 'Main_' + c, 'Bassin', ep, m, pole); poser('Main_' + c, 'AvantBras_' + c, fm, qG.clone().multiply(R0['Main_' + c].q)); api['ecart_' + c] = fm.distanceTo(m);
    }
    if (mail.Buste) { const o = loin ? 1 : doux(.80, .98, f); mail.Buste.visible = o > .01; mail.Buste.material.opacity = o; mail.Buste.material.transparent = o < .999; if (mail.Col) mail.Col.visible = o > .5; }
    if (camera && !loin && camera.aspect < .75) { const r = .17 * Math.min(1, (.75 - camera.aspect) / .25) * (1 - .6 * f); camera.position.x += Math.sin(cap) * r; camera.position.z += Math.cos(cap) * r; }      // ecran etroit : un peu de recul, les deux mains entrent dans le cadre
    if (camera && !loin && f > .001) { const av = (OEIL_DEVANT.z - api.oeil.z) * f; camera.position.x -= Math.sin(cap) * av; camera.position.z -= Math.cos(cap) * av; camera.position.y += (api.oeil.y - OEIL_DEVANT.y) * f; }
  };
  return api;
}
