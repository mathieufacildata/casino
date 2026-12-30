// Humains réalistes (lot /home/claude/humains, invités du bal : /home/claude/humains-bal) : chargement par niveaux de détail, matériaux,
// jupe vivante (nuanceur de sommets), squelette posé par cinématique inverse, valse en position fermée, transfert des anciennes animations.
// Repère d'un personnage : mètres, origine entre les pieds, regard vers +Z, gauche = +X.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloner } from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { chargerDetails, habiller } from './peau.js?v=12301921';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QT = (x = 0, y = 0, z = 0, w = 1) => new THREE.Quaternion(x, y, z, w);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), PI = Math.PI, clamp = THREE.MathUtils.clamp, lisse = THREE.MathUtils.smoothstep;
const wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI));
const base = (y, x, q = QT()) => { // rotation dont l'axe Y local pointe vers y et l'axe X local au plus près de x
  const b = y.clone().normalize(), a = x.clone().addScaledVector(b, -x.dot(b)).normalize(), c = a.clone().cross(b); return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, c)); };

// ---- jupe : déformation dans le nuanceur --------------------------------------------------------------------------------
const GLSL_JUPE = /* glsl */`
uniform float jOs; uniform vec3 jBas; uniform vec2 jTraine; uniform float jTorsion; uniform float jAmpleur; uniform float jRayon; uniform vec3 jJambes[ 12 ]; uniform vec4 jAssis; uniform vec2 jSiege;
float jPoids() { vec4 e = step( abs( skinIndex - vec4( jOs ) ), vec4( 0.5 ) ); return dot( e, skinWeight ); }
vec2 jAxe( int i, float y ) { vec3 a = jJambes[ i ], b = jJambes[ i + 1 ], c = jJambes[ i + 2 ]; return y > b.y ? mix( b.xz, a.xz, clamp( ( y - b.y ) / max( a.y - b.y, 0.05 ), 0.0, 1.0 ) ) : mix( c.xz, b.xz, clamp( ( y - c.y ) / max( b.y - c.y, 0.05 ), 0.0, 1.0 ) ); }
vec3 jDef( vec3 p ) {
  vec2 q = p.xz - jBas.xz; float d = jBas.y - p.y;
  if ( jAssis.x > 0.5 ) { // assise : la jupe est un tube coudé à la hanche puis au genou, posé sur le siège
    float L = jAssis.y, s1 = 0.0, ra = 0.10, rb = 0.075, A1 = 1.5708 * ra, s2 = max( s1 + A1, L - 0.02 ), A2 = 1.5708 * rb, y = 0.0, z = 0.0, f = 0.0;
    if ( d <= s1 ) { y = - d; }
    else if ( d < s1 + A1 ) { f = ( d - s1 ) / ra; y = - s1 - ra * sin( f ); z = ra * ( 1.0 - cos( f ) ); }
    else { y = - s1 - ra; z = ra; f = 1.5708; float t = min( d, s2 ) - s1 - A1; z += t; if ( d > s2 ) { float g = min( ( d - s2 ) / rb, 1.5708 ); z += rb * sin( g ); y -= rb * ( 1.0 - cos( g ) ); f -= g; y -= max( d - s2 - A2, 0.0 ); } }
    float av = q.y > 0.0 ? 0.62 : 0.8, k = sin( f ); float e = q.y * mix( 1.0, av, k ); float sous = smoothstep( s2, s2 + 0.35, d );
    if ( q.y < 0.0 ) e *= mix( 1.0, 0.45, sous );
    if ( q.y > 0.0 && jRayon > 0.1 ) e += 0.030 * k;
    vec3 r = vec3( jBas.x + q.x * ( 1.0 + 0.10 * k ), jBas.y + jAssis.w + y + e * sin( f ), jBas.z + z + e * cos( f ) );
    if ( r.z < jSiege.y ) r.y = max( r.y, jSiege.x + 0.012 * smoothstep( 0.0, 0.1, d ) );
    r.y = max( r.y, 0.016 + 0.004 * sin( q.x * 40.0 ) ); return r;
  }
  float h = clamp( d / jBas.y, 0.0, 1.0 ), e = h * h, r = length( q ), a = jTorsion * e * ( 0.55 + 1.1 * r ), c = cos( a ), s = sin( a );
  q = vec2( c * q.x + s * q.y, - s * q.x + c * q.y ) * ( 1.0 + jAmpleur * e ) + jTraine * e * ( 0.5 + 1.2 * r );
  for ( int i = 0; i < 6; i += 3 ) { vec2 m = jAxe( i, p.y ) - jBas.xz; float l = max( length( q ), 1e-3 ); vec2 u = q / l; float g = dot( m, u ); float t = length( m - u * g ); q += u * max( g + jRayon - l, 0.0 ) * smoothstep( 0.26, 0.03 + ( jRayon - 0.085 ), t ); }
  for ( int i = 6; i < 12; i += 3 ) { if ( jJambes[ i ].y < 0.0 ) continue; vec2 m = jAxe( i, p.y ) - jBas.xz; float l = max( length( m ), 1e-3 ); vec2 n = - m / l; vec2 w = q - m; float g = dot( w, n ), t = abs( w.x * n.y - w.y * n.x ); q += n * max( 0.115 - g, 0.0 ) * smoothstep( 0.30, 0.09, t ) * smoothstep( 0.05, 0.3, h ); }
  return vec3( jBas.x + q.x, max( p.y, 0.016 ), jBas.z + q.y );
}`;
export function jupeUniformes() { return { jBas: { value: V(0, 0.83, 0) }, jTraine: { value: new THREE.Vector2() }, jTorsion: { value: 0 }, jAmpleur: { value: 0 }, jRayon: { value: 0.085 }, jJambes: { value: Array.from({ length: 12 }, (_, i) => V(0, i > 5 ? -1 : 0, 0)) }, jAssis: { value: new THREE.Vector4() }, jSiege: { value: new THREE.Vector2(0.45, 0.2) } }; }
function greffeJupe(m, U, os) {
  const av = m.onBeforeCompile, cle = m.customProgramCacheKey ? m.customProgramCacheKey() : ''; const u = Object.assign({ jOs: { value: os } }, U);
  m.onBeforeCompile = (sh, r) => { if (av) av(sh, r); Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <skinning_pars_vertex>', '#include <skinning_pars_vertex>\n' + GLSL_JUPE)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
 float jW = jPoids(); vec3 jP = vec3( 0.0 );
 if ( jW > 0.0 ) { vec4 jv = bindMatrix * vec4( position, 1.0 ); jP = ( bindMatrixInverse * ( boneMatX * jv * skinWeight.x + boneMatY * jv * skinWeight.y + boneMatZ * jv * skinWeight.z + boneMatW * jv * skinWeight.w ) ).xyz;
  vec3 jn = normalize( objectNormal ), j1 = normalize( cross( jn, abs( jn.y ) < 0.9 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) ), j2 = cross( jn, j1 ); vec3 j0 = jDef( jP ); const float jE = 0.006;
  vec3 jm = cross( jDef( jP + j1 * jE ) - j0, jDef( jP + j2 * jE ) - j0 ); float jl = length( jm ); if ( jl > 1e-9 ) objectNormal = normalize( mix( jn, jm / jl, jW ) ); jP = mix( jP, j0, jW ); }`)
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n if ( jW > 0.0 ) transformed = jP;');
  };
  m.customProgramCacheKey = () => cle + '|jupe'; return m;
}
// Niveaux b et c : la rugosité voyage dans l'alpha de la couleur de sommet.
function greffeRugosite(m) { m.roughness = 1; m.metalness = 0; m.side = THREE.DoubleSide; m.transparent = false; m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.8;\n#ifdef USE_COLOR_ALPHA\n roughnessFactor = clamp( vColor.a, 0.25, 1.0 ); diffuseColor.a = 1.0;\n#endif'); }; m.customProgramCacheKey = () => 'rug-sommet'; return m; }

// ---- squelette posé en repère du personnage -----------------------------------------------------------------------------
export class Squelette {
  constructor(racine) {
    this.os = []; this.i = {}; const lire = (b, p) => { const k = this.os.length; this.os.push({ b, p, P: V(), Q: QT(), P0: V(), Q0: QT(), t0: b.position.clone(), q0: b.quaternion.clone() }); this.i[b.name] = k; b.children.forEach((c) => c.isBone && lire(c, k)); };
    let r = null; racine.traverse((o) => { if (o.isBone && !r) r = o; }); lire(r, -1); this.fk();
  }
  repos() { for (const o of this.os) { o.b.position.copy(o.t0); o.b.quaternion.copy(o.q0); } this.fk(); }
  figer() { for (const o of this.os) { o.P0.copy(o.P); o.Q0.copy(o.Q); } } // la pose courante devient la pose de référence (repos)
  g(n) { return this.os[this.i[n]]; }
  fk1(o) { const p = o.p < 0 ? null : this.os[o.p]; if (!p) { o.P.copy(o.b.position); o.Q.copy(o.b.quaternion); } else { o.P.copy(o.b.position).applyQuaternion(p.Q).add(p.P); o.Q.copy(p.Q).multiply(o.b.quaternion); } }
  fk(depuis = 0) { for (let k = depuis; k < this.os.length; k++) this.fk1(this.os[k]); }
  desc(n) { const k0 = this.i[n]; let k = k0; do { this.fk1(this.os[k]); k++; } while (k < this.os.length && this.descend(k, k0)); }
  descend(k, a) { while (k > a) k = this.os[k].p; return k === a; }
  setQ(n, q) { const o = this.g(n), p = this.os[o.p]; o.b.quaternion.copy(p.Q).invert().multiply(q).normalize(); this.desc(n); }
  setP(n, v) { const o = this.g(n), p = this.os[o.p]; o.b.position.copy(v).sub(p.P).applyQuaternion(_i.copy(p.Q).invert()); this.desc(n); }
  tourner(n, axe, deg) { this.setQ(n, QT().setFromAxisAngle(axe, deg * PI / 180).multiply(this.g(n).Q)); }
  // Prépare les repères d'articulation, à appeler en pose de repos.
  mesurer() {
    this.fk(); this.figer(); const inv = (n, v) => v.clone().applyQuaternion(this.g(n).Q0.clone().invert()), P = (n) => this.g(n).P0; this.ax = {}; this.L = {};
    for (const s of ['l', 'r']) {
      this.ax['thigh_' + s] = inv('thigh_' + s, X); this.ax['calf_' + s] = inv('calf_' + s, X);
      const n = P('lowerarm_' + s).clone().sub(P('upperarm_' + s)).cross(P('hand_' + s).clone().sub(P('lowerarm_' + s))).normalize(); this.ax['upperarm_' + s] = inv('upperarm_' + s, n); this.ax['lowerarm_' + s] = inv('lowerarm_' + s, n);
      const F = P('middle_01_' + s).clone().sub(P('hand_' + s)).normalize(); let N = P('index_01_' + s).clone().sub(P('pinky_01_' + s)).cross(F).normalize(); if (N.y > 0) N.negate(); this.ax['F_' + s] = inv('hand_' + s, F); this.ax['N_' + s] = inv('hand_' + s, N);
      this.L['paume_' + s] = P('middle_01_' + s).distanceTo(P('hand_' + s)) * 0.86;
      for (const [a, b] of [['thigh_', 'calf_'], ['calf_', 'foot_'], ['upperarm_', 'lowerarm_'], ['lowerarm_', 'hand_']]) this.L[a + s] = P(a + s).distanceTo(P(b + s));
      this.L['relH_' + s] = this.g('hand_' + s).q0.clone();
    }
  }
  // Deux os vers une cible ; pole : direction vers laquelle pointe le coude ou le genou.
  ik(a, b, c, cible, pole) {
    const A = this.g(a), l1 = this.L[a], l2 = this.L[b], d = cible.clone().sub(A.P), D = clamp(d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9985); d.normalize();
    const ca = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), h = Math.sqrt(1 - ca * ca) * l1, m = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const G = A.P.clone().addScaledVector(d, ca * l1).addScaledVector(m, h), E = A.P.clone().addScaledVector(d, D), u = G.clone().sub(A.P), v = E.clone().sub(G), n = /arm/.test(a) ? u.clone().cross(v) : m.clone().cross(d); if (n.lengthSq() < 1e-10) n.copy(X); n.normalize();
    this.setQ(a, this.oriente(a, u, n)); this.setQ(b, this.oriente(b, v, n)); return E;
  }
  oriente(n, y, h) { const l = this.ax[n], R = base(Y, l); return base(y, h).multiply(R.invert()); } // axe de l'os vers y, axe d'articulation vers h
  // Main : doigts vers F, paume vers N ; la torsion est partagée avec l'avant-bras.
  main(s, F, N, part = 0.55) {
    const h = 'hand_' + s, a = 'lowerarm_' + s, f = F.clone().normalize(), n = N.clone().addScaledVector(f, -N.dot(f)).normalize(), R = new THREE.Matrix4(), fl = this.ax['F_' + s], nl = this.ax['N_' + s];
    const Q1 = QT().setFromRotationMatrix(R.makeBasis(f, n, f.clone().cross(n))), Q2 = QT().setFromRotationMatrix(R.makeBasis(fl, nl, fl.clone().cross(nl))), Q = Q1.multiply(Q2.invert());
    const rel = this.g(a).Q.clone().invert().multiply(Q).multiply(this.L['relH_' + s].clone().invert()), t = wrap(2 * Math.atan2(rel.y, rel.w));
    this.setQ(a, this.g(a).Q.clone().multiply(QT().setFromAxisAngle(Y, t * part))); this.setQ(h, Q); return t;
  }
  // Bras complet : paume posée au point p, normale N, doigts F, coude vers pole.
  bras(s, p, F, N, pole) { const f = F.clone().normalize(), w = p.clone().addScaledVector(f, -this.L['paume_' + s]); const E = this.ik('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, w, pole); this.main(s, F, N); return E.distanceTo(w); }
  // Doigts repliés d'angles donnés (degrés, par phalange) autour de leur charnière, et rapprochés du majeur (serre : 0 à 1).
  plier(s, ref, a, pouce, serre = 0.7) {
    const D = ['index', 'middle', 'ring', 'pinky']; for (const d of [...D, 'thumb']) for (let j = 1; j < 4; j++) { const n = `${d}_0${j}_${s}`, o = this.g(n); if (!o || !ref[n]) continue; const q = o.q0.clone().invert().multiply(ref[n]); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const x = V(q.x, q.y, q.z); o.b.quaternion.copy(o.q0); if (x.lengthSq() > 1e-6) o.b.quaternion.multiply(QT().setFromAxisAngle(x.normalize(), (d === 'thumb' ? pouce : a[j - 1] * (1 + 0.06 * D.indexOf(d))) * PI / 180)); }
    this.desc('hand_' + s); const dir = (d) => this.g(`${d}_02_${s}`).P.clone().sub(this.g(`${d}_01_${s}`).P).normalize(), m = dir('middle'), h = this.g('hand_' + s).Q, ecart = V().crossVectors(this.ax['F_' + s], this.ax['N_' + s]).applyQuaternion(h).normalize();
    for (const d of ['index', 'ring', 'pinky']) { const u = dir(d), v = u.clone().addScaledVector(ecart, (m.dot(ecart) - u.dot(ecart)) * serre).normalize(), n = `${d}_01_${s}`; this.setQ(n, QT().setFromUnitVectors(u, v).multiply(this.g(n).Q)); } }
  doigts(s, ref, k, pouce = k) { for (const d of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (let j = 1; j < 4; j++) { const n = `${d}_0${j}_${s}`, o = this.g(n); if (!o || !ref[n]) continue; const q = o.q0.clone().invert().multiply(ref[n]); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const a = 2 * Math.acos(clamp(q.w, -1, 1)), si = Math.sqrt(Math.max(1 - q.w * q.w, 1e-12)); o.b.quaternion.copy(o.q0).multiply(QT().setFromAxisAngle(V(q.x / si, q.y / si, q.z / si), a * (d === 'thumb' ? pouce : k * (1 + 0.25 * (['index', 'middle', 'ring', 'pinky'].indexOf(d) - 1.5) * 0.4)))); } this.desc('hand_' + s); }
}
const _i = QT();

// ---- transfert des anciennes animations : rotations du monde, écart au repos (les deux squelettes ont la même pose de repos) -------------------
export function transferer(clip, src, sq) { // src : { sq, racine } de l'ancien squelette ; sq : Squelette du nouveau, tous deux mesurés
  const mx = new THREE.AnimationMixer(src.racine), ac = mx.clipAction(clip); ac.play(); const fps = 15, n = Math.max(2, Math.round(clip.duration * fps)), noms = src.sq.os.map((o) => o.b.name).filter((x) => sq.i[x] != null && !/^(jupe|pans)/.test(x)), T = new Float32Array(n + 1), R = {}, H = new Float32Array((n + 1) * 3);
  noms.forEach((x) => { R[x] = new Float32Array((n + 1) * 4); }); const e = sq.g('pelvis').P0.y / src.sq.g('pelvis').P0.y, q = QT();
  for (let k = 0; k <= n; k++) {
    T[k] = clip.duration * k / n; mx.setTime(Math.min(T[k], clip.duration - 1e-4)); if (k === n) mx.setTime(0); src.sq.fk(); sq.repos();
    for (const x of noms) { const a = src.sq.g(x), b = sq.g(x); if (x === 'pelvis') { H.set(b.b.position.copy(a.P.clone().sub(a.P0).multiplyScalar(e).add(b.P0).sub(sq.os[b.p].P).applyQuaternion(_i.copy(sq.os[b.p].Q).invert())).toArray(), k * 3); }
      q.copy(a.Q).multiply(_i.copy(a.Q0).invert()).multiply(b.Q0); if (x === 'Root') q.copy(b.Q0); sq.setQ0 = null; const o = b; if (o.p < 0) { o.b.quaternion.copy(q); } else o.b.quaternion.copy(sq.os[o.p].Q).invert().multiply(q).normalize(); sq.fk1(o); R[x].set(o.b.quaternion.toArray(), k * 4); }
  }
  ac.stop(); mx.uncacheRoot(src.racine); src.sq.repos(); sq.repos();
  const pistes = noms.filter((x) => x !== 'Root').map((x) => { const a = R[x]; for (let k = 4; k < a.length; k += 4) if (a[k] * a[k - 4] + a[k + 1] * a[k - 3] + a[k + 2] * a[k - 2] + a[k + 3] * a[k - 1] < 0) for (let j = 0; j < 4; j++) a[k + j] *= -1; return new THREE.QuaternionKeyframeTrack(x + '.quaternion', T, a); });
  pistes.push(new THREE.VectorKeyframeTrack('pelvis.position', T, H)); return new THREE.AnimationClip(clip.name, clip.duration, pistes);
}

// ---- usine --------------------------------------------------------------------------------------------------------------------
export function creerHumains({ base: dossier = 'models/humains/', niveau = 'haut', greffe = null } = {}) {
  const L = new GLTFLoader(), fichiers = {}, communes = {}; L.setMeshoptDecoder(MeshoptDecoder);
  // Textures communes à plusieurs personnages (habit, dentelle…) : une seule en mémoire vidéo.
  const unir = (g) => { g.scene.traverse((o) => { if (o.isMesh) ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach((k) => { const t = o.material[k]; if (t && /^commun_/.test(t.name)) { const c = t.name + k; if (!communes[c]) communes[c] = t; else if (communes[c] !== t) { t.dispose(); o.material[k] = communes[c]; } } }); }); return g; };
  const charge = (u) => fichiers[u] || (fichiers[u] = L.loadAsync(dossier + u).then(unir)); let details = null, src = null;
  const animations = () => src || (src = Promise.all(['anim_h.glb', 'anim_f.glb'].map((f) => charge(f))).then(([h, f]) => { const S = {}; [['h', h], ['f', f]].forEach(([k, g]) => { const sq = new Squelette(g.scene); sq.fk(); sq.figer(); S[k] = { racine: g.scene, sq, clips: Object.fromEntries(g.animations.map((c) => [c.name, c])) }; }); return S; }));
  const prete = (o, U, sq, H) => { // matériaux d'un sous-arbre, après clonage
    o.traverse((m) => { if (!m.isMesh) return; m.frustumCulled = false; m.material = m.material.clone(); m.material.name = m.material.name.replace(/\.\d+$/, ''); if (/^Peau/.test(m.material.name)) m.material.name = 'Peau'; m.material.userData = Object.assign({}, m.material.userData); const u = m.material.userData; if (u.tissu === 'drap') { u.force = 0.28; u.echelle *= 1.8; } if (u.tissu === 'coton') { u.force = 0.3; u.echelle *= 4; } });
    habiller(o, { doux: niveau === 'haut' || niveau === 'film' });
    o.traverse((m) => { if (!m.isMesh) return; m.frustumCulled = false; const t = m.material, n = t.name; H.mats.push(t);
      if (n === 'Etoffe' || n === 'Loin') greffeRugosite(t);
      if (n === 'Poil_Atlas') { t.alphaTest = 0.4; }
      if (n === 'Cornee') return;
      const j = m.skeleton.bones.findIndex((b) => b.name === 'jupe'); let a = false; if (j >= 0 && (/Jupe|Tablier|Pans/.test(n) || n === 'Etoffe' || n === 'Loin')) { greffeJupe(t, U, j); a = true; }
      if (greffe) greffe(t); void a; });
  };
  async function creer(nom, genre) {
    details = details || chargerDetails(dossier + 'tissus/', 8, ['satin', 'soie', 'chevreau', 'drap', 'coton', 'cuir', 'pores']); const [g] = await Promise.all([charge(nom + '.glb'), details]);
    const H = { nom, genre, mats: [], groupe: new THREE.Group(), jupe: jupeUniformes(), niveau: '', a: null, etatA: 0 }; const o = cloner(g.scene); H.groupe.add(o); H.racine = o; H.groupe.name = 'Humain_' + nom;
    H.sq = new Squelette(o); H.sq.repos(); H.sq.mesurer(); H.ref = {}; g.animations[0].tracks.forEach((t) => { if (/\.quaternion$/.test(t.name)) H.ref[t.name.slice(0, -11)] = QT().fromArray(t.values, 0); }); H.attente = g.animations[0];
    prete(o, H.jupe, H.sq, H); H.b = []; H.c = []; o.traverse((m) => { if (m.isMesh) (/_c_(peau|tissu)/.test(m.name) ? H.c : H.b).push(m); }); H.clips = { Attente: H.attente };
    H.dos = (x, y, dz = -1) => { let z = null; for (const m of H.b) { if (!/tissu/.test(m.name)) continue; const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i) - x) < 0.035 && Math.abs(P.getY(i) - y) < 0.035) { const v = P.getZ(i); if (z === null || v * dz > z * dz) z = v; } } return z ?? 0.12 * dz; };
    H.chargerA = () => { if (H.etatA) return H.promA; H.etatA = 1; return H.promA = charge(nom + '_a.glb').then((ga) => { const oa = cloner(ga.scene), os = {}; o.traverse((b) => { if (b.isBone) os[b.name] = b; }); const L = []; oa.traverse((m) => { if (m.isSkinnedMesh) L.push(m); }); H.a = [];
      const G = new THREE.Group(); G.name = 'pres'; o.add(G); L.forEach((m) => { G.add(m); m.bind(new THREE.Skeleton(m.skeleton.bones.map((b) => os[b.name]), m.skeleton.boneInverses), m.bindMatrix); }); prete(G, H.jupe, H.sq, H); G.traverse((m) => { if (m.isMesh) { m.visible = false; H.a.push(m); } }); H.etatA = 2; }).catch((e) => { console.warn('niveau pres indisponible', nom, e); H.etatA = 3; }); };
    H.montrer = (n) => { if (n === 'a' && H.etatA !== 2) n = 'b'; if (H.niveau === n) return; H.niveau = n; H.b.forEach((m) => { m.visible = n === 'b'; }); H.c.forEach((m) => { m.visible = n === 'c'; }); (H.a || []).forEach((m) => { m.visible = n === 'a'; }); };
    H.clip = async (n) => { if (H.clips[n]) return H.clips[n]; const S = (await animations())[genre], c = S.clips[n]; if (!c) return null; return H.clips[n] = transferer(c, S, H.sq); };
    H.jambes = (dec = 0, autre = null, M = null) => { // capsules des jambes pour la jupe : les siennes, puis celles du partenaire
      const J = H.jupe.jJambes.value; ['l', 'r'].forEach((s, i) => { ['thigh_', 'calf_', 'foot_'].forEach((n, k) => J[i * 3 + k].copy(H.sq.g(n + s).P)); }); void dec;
      if (autre) ['l', 'r'].forEach((s, i) => { ['thigh_', 'calf_', 'foot_'].forEach((n, k) => J[6 + i * 3 + k].copy(autre.sq.g(n + s).P).applyMatrix4(M)); }); H.jupe.jBas.value.copy(H.sq.g('pelvis').P); };
    H.liberer = () => { H.mats.forEach((m) => m.dispose()); H.groupe.traverse((m) => { if (m.isSkinnedMesh) m.skeleton.dispose(); }); H.groupe.removeFromParent(); };
    H.montrer('b'); return H;
  }
  // Libère les fichiers d'un lieu quitté.
  function vider() { Object.keys(fichiers).forEach((u) => { const p = fichiers[u]; delete fichiers[u]; p.then((g) => g.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach((k) => o.material[k] && o.material[k].dispose()); o.material.dispose(); })).catch(() => {}); }); src = null; }
  return { creer, vider, animations, fichiers };
}

// Basques de l'habit : pendues à la taille, chacune sur deux segments ; repoussées par la cuisse qui recule, le bas en retard. assise : couchées sur le siège.
export function basques(H, elan = 0, bal = 0, cote = 0, assise = false) {
  const S = H.sq; for (const s of ['l', 'r']) { const a = S.g(`pans_${s}1`), b = S.g(`pans_${s}2`); if (!a) return; a.b.quaternion.copy(a.q0); b.b.quaternion.copy(b.q0); S.desc(`pans_${s}1`); const g = s === 'l' ? 1 : -1;
    if (assise) { S.tourner(`pans_${s}1`, X, 68); S.tourner(`pans_${s}2`, X, -40); continue; }
    const h = S.g('thigh_' + s).P, k = S.g('calf_' + s).P, r = Math.atan2(h.z - k.z, h.y - k.y) * 180 / PI, d = Math.max(1.5, r * 0.85) + 4 * elan + 0.5 * bal; S.tourner(`pans_${s}1`, X, d); S.tourner(`pans_${s}1`, Z, cote * 0.5 + g * 0.8); S.tourner(`pans_${s}2`, X, -0.45 * d + 3 * elan + bal * g); S.tourner(`pans_${s}2`, Z, cote * 0.6); }
}

// ---- valse en position fermée ----------------------------------------------------------------------------------------------------------
// Repère du couple : le cavalier est en -Z et regarde +Z, la dame en +Z et regarde -Z ; chacun est décalé vers sa gauche.
// chemin(t) -> { x, z, yaw } : position du couple, fonction du seul temps de danse. Les pieds sont posés aux points que le chemin donne d'avance :
// ils restent donc fixes au sol entre deux pas, quels que soient la vitesse et le trajet. temps : durée d'un temps de la mesure (s).
export function creerCouple(m, f, { temps = 0.66, graine = 0, ecartMin = 0, lat = 0.085, dosX = 0.095, avance = 0 } = {}) {
  const G = new THREE.Group(); G.add(m.groupe, f.groupe);
  const avant = (H, n, dx, dy) => H.dos(dx, H.sq.g(n).P0.y + dy, 1), vM = Math.max(avant(m, 'spine_01', 0, 0.03), avant(m, 'spine_03', 0, 0.02)), vF = avant(f, 'spine_03', 0.075, 0.06), ecart = Math.max(ecartMin, 0.5 * (vM + vF) + 0.004), LAT = lat; // ecartMin : demi-distance imposée entre les axes des bustes
  m.groupe.position.set(LAT, 0, -ecart); f.groupe.position.set(-LAT, 0, ecart); f.groupe.rotation.y = PI;
  const Mf = new THREE.Matrix4(), Mm = new THREE.Matrix4(), Mmf = new THREE.Matrix4(); const C = { G, m, f, ecart, vM, vF, lat: LAT, tors: 0, vt: 0, tr: new THREE.Vector2(), vtr: new THREE.Vector2(), tp: null, glisse: 0 };
  const D = [{ H: m, w: 0.095, pied: 0, x: LAT, z: -ecart, r: 0 }, { H: f, w: 0.075, pied: 1, x: -LAT, z: ecart, r: PI }];
  for (const d of D) { const S = d.H.sq; d.inf = {}; for (const s of ['l', 'r']) { const b = S.g('ball_' + s).P0, a = S.g('foot_' + s).P0; d.inf[s] = { b: b.clone(), a: a.clone().sub(b), Qf: S.g('foot_' + s).Q0.clone(), Qb: S.g('ball_' + s).Q0.clone() }; } }
  const dosY = f.sq.g('spine_03').P0.y + 0.085, dosZ = f.dos(dosX, dosY, -1); C.dosZ = dosZ;
  const racine = (d, c, dt = 0) => { void dt; const s = Math.sin(c.yaw), k = Math.cos(c.yaw); return { x: c.x + d.x * k + d.z * s, z: c.z - d.x * s + d.z * k, yaw: c.yaw + d.r }; };
  // Pied s du danseur d au temps de danse t.
  function pied(d, s, t, chemin, K) {
    const par = (s === 'l' ? 0 : 1) ^ d.pied, u = t / temps, j0 = Math.floor((u - par) / 2) * 2 + par, sg = s === 'l' ? 1 : -1; // le pas j (pair : gauche du cavalier, droit de la dame) se pose au temps j
    const pose = (j) => { const r = racine(d, chemin((j + 0.62) * temps)), q = d.inf[s].b, lx = sg * d.w, lz = q.z - 0.055, a = Math.sin(r.yaw), b = Math.cos(r.yaw); return { x: r.x + lx * b + lz * a, z: r.z - lx * a + lz * b }; };
    const p = pose(j0), n = pose(j0 + 2), v = u - j0, k = clamp((v - 1.12) / 0.88, 0, 1), e = k * k * (3 - 2 * k), r = racine(d, chemin(t)); C.appui = k <= 0;
    const vise = r.yaw + sg * 0.12, posee = (j) => racine(d, chemin((j + 0.62) * temps)).yaw + sg * 0.12; let y = posee(j0) + wrap(posee(j0 + 2) - posee(j0)) * e; y = vise + clamp(wrap(y - vise), -0.42, 0.42); // le pied pivote sur la plante
    return { x: p.x + (n.x - p.x) * e, z: p.z + (n.z - p.z) * e, y: 0.032 * Math.sin(PI * k) * K, yaw: y, pas: 0.30 * Math.sin(PI * Math.min(1, k * 1.15)) * K + 0.5 * lisse(v, 0.75, 1.12) * (1 - e) * 0.55, r, plante: k <= 0 };
  }
  C.pied = (i, s, t, chemin) => pied(D[i], s, t, chemin, 1);
  C.maj = (t, chemin, dt, K = 1) => {
    const c = chemin(t), u = t / temps, mes = u / 3 * 2 * PI, bal = Math.sin(mes); G.position.set(c.x, 0, c.z); G.rotation.y = c.yaw;
    for (const d of D) {
      const S = d.H.sq, fem = d.H.genre === 'f', r = racine(d, c); S.repos();
      const pel = S.g('pelvis').P0.clone(); pel.y += -0.016 - 0.011 * Math.cos(mes) ; pel.z += fem ? 0.012 : 0.0; pel.x += (fem ? -1 : 1) * 0.010 * bal; S.setP('pelvis', pel);
      if (fem) { S.tourner('spine_01', X, -3); S.tourner('spine_02', X, -5); S.tourner('spine_03', X, -4); S.tourner('spine_03', Z, 2 + 2.2 * bal); S.tourner('spine_03', Y, 5); S.tourner('neck_01', Y, 14 + 4 * Math.sin(u * 0.31 + graine)); S.tourner('head', Y, 16 + 7 * Math.sin(u * 0.23 + graine)); S.tourner('head', X, -1); S.tourner('head', Z, 4 + 2 * bal); }
      else { S.tourner('spine_01', X, -1); S.tourner('spine_03', X, -3); S.tourner('spine_03', Z, -2.2 * bal); S.tourner('spine_03', Y, -3); S.tourner('neck_01', X, 4); S.tourner('neck_01', Y, 5 + 5 * Math.sin(u * 0.27 + graine)); S.tourner('head', Y, 6 + 8 * Math.sin(u * 0.19 + 2 * graine)); S.tourner('head', X, 5); }
      for (const s of ['l', 'r']) { // jambes
        const q = pied(d, s, t, chemin, K), I = d.inf[s], a = -r.yaw, dx = q.x - r.x, dz = q.z - r.z, ca = Math.cos(a), sa = Math.sin(a), B = V(dx * ca + dz * sa, I.b.y + q.y, -dx * sa + dz * ca), rel = wrap(q.yaw - r.yaw), Ry = QT().setFromAxisAngle(Y, rel), hanche = S.g('thigh_' + s).P, L = (S.L['thigh_' + s] + S.L['calf_' + s]) * 0.996; let ph = q.pas, A;
        for (let k = 0; k < 14; k++) { A = I.a.clone().applyAxisAngle(X, ph).applyQuaternion(Ry).add(B); if (A.distanceTo(hanche) <= L || ph > 1.0) break; ph += 0.07; } // le talon se lève juste ce qu'il faut
        S.ik('thigh_' + s, 'calf_' + s, 'foot_' + s, A, V(Math.sin(rel * 0.6) + (s === 'l' ? 0.10 : -0.10), 0, Math.cos(rel * 0.6)));
        S.setQ('foot_' + s, Ry.clone().multiply(QT().setFromAxisAngle(X, ph)).multiply(I.Qf)); S.setQ('ball_' + s, Ry.clone().multiply(QT().setFromAxisAngle(X, Math.min(ph, 0.12) + (q.plante ? 0 : 0.1))).multiply(I.Qb));
      }
    }
    m.groupe.updateMatrix(); f.groupe.updateMatrix(); Mm.copy(m.groupe.matrix); Mf.copy(f.groupe.matrix); const versM = Mm.clone().invert(), versF = Mf.clone().invert(), Rm = QT().setFromRotationMatrix(versM), Rf = QT().setFromRotationMatrix(versF), dm = (x, y, z) => V(x, y, z).applyQuaternion(Rm), df = (x, y, z) => V(x, y, z).applyQuaternion(Rf); // du couple vers chacun
    // Épaules
    m.sq.tourner('clavicle_l', Z, 5); m.sq.tourner('clavicle_r', Z, -4); if (avance) m.sq.tourner('clavicle_r', Y, avance); // l'épaule va chercher le dos f.sq.tourner('clavicle_r', Z, -4); f.sq.tourner('clavicle_l', Z, 6);
    // Main dans la main, à hauteur d'épaule de la dame
    const eF = f.sq.g('upperarm_r').P.clone().applyMatrix4(Mf), eM = m.sq.g('upperarm_l').P.clone().applyMatrix4(Mm), hy = eF.y * 0.5 + eM.y * 0.5 - 0.055 + 0.012 * bal, bras = f.sq.L.upperarm_r + f.sq.L.lowerarm_r, H = V(eF.x + bras * 0.93, hy, (eF.z + eM.z) * 0.5 - 0.02);
    const Nm = V(-0.18, 0.84, 0.42).normalize(), Fm = V(0.66, 0.05, 0.62), Nf = Nm.clone().negate(), Ff = V(0.80, 0.18, -0.42); // sa main repose, paume en bas, dans la sienne, paume en haut
    const pM = H.clone().addScaledVector(Nm, -0.016), pF = H.clone().addScaledVector(Nm, 0.017).add(V(-0.004, 0.012, 0));
    C.errA = m.sq.bras('l', pM.clone().applyMatrix4(versM), Fm.applyQuaternion(Rm), Nm.clone().applyQuaternion(Rm), dm(0.35, -1, -0.35)); C.errB = f.sq.bras('r', pF.clone().applyMatrix4(versF), Ff.applyQuaternion(Rf), Nf.applyQuaternion(Rf), df(0.2, -1, 0.35));
    m.sq.plier('l', m.ref, [38, 42, 25], 22, 0.8); f.sq.plier('r', f.ref, [42, 48, 28], 8, 0.9);
    // Main droite du cavalier dans le dos de la dame, sous l'omoplate gauche
    const sp = f.sq.g('spine_03'), local = V(dosX, dosY, dosZ - 0.016).sub(sp.P0).applyQuaternion(sp.Q0.clone().invert()), pD = local.applyQuaternion(sp.Q).add(sp.P).applyMatrix4(Mf);
    C.errC = m.sq.bras('r', pD.applyMatrix4(versM), dm(0.93, 0.10, 0.30), dm(0.30, -0.03, -0.95), dm(-1, -0.2, 0)); m.sq.plier('r', m.ref, [4, 6, 4], 4, 0.75);
    // Main gauche de la dame sur le haut du bras du cavalier
    const a = m.sq.g('upperarm_r').P.clone().applyMatrix4(Mm), b = m.sq.g('lowerarm_r').P.clone().applyMatrix4(Mm), ub = b.clone().sub(a).normalize(), o = V(-0.62, 0.78, 0.10); o.addScaledVector(ub, -o.dot(ub)).normalize(); const pB = a.clone().addScaledVector(ub, 0.06).addScaledVector(o, 0.070);
    const fB = V(0.05, 0.10, -1); C.errD = f.sq.bras('l', pB.applyMatrix4(versF), fB.applyQuaternion(Rf), o.clone().negate().applyQuaternion(Rf), df(-1, -0.62, 0.3)); f.sq.plier('l', f.ref, [14, 20, 14], 6, 0.8);
    // Jupe : ressort de torsion et de traîne, jambes de la dame et du cavalier
    if (C.tp === null || dt <= 0) { C.tp = c; } const vy = dt > 0 ? wrap(c.yaw - C.tp.yaw) / dt : 0, vx = dt > 0 ? (c.x - C.tp.x) / dt : 0, vz = dt > 0 ? (c.z - C.tp.z) / dt : 0; C.tp = c; const h = Math.min(dt, 0.05), s = Math.sin(r_(c.yaw + PI)), k = Math.cos(r_(c.yaw + PI));
    const cible = clamp(-vy * 0.20, -0.42, 0.42), tx = -(vx * k - vz * s) * 0.16, tz = -(vx * s + vz * k) * 0.16; C.vt += ((cible - C.tors) * 22 - C.vt * 5.5) * h; C.tors += C.vt * h; C.vtr.x += ((tx - C.tr.x) * 20 - C.vtr.x * 5) * h; C.vtr.y += ((tz - C.tr.y) * 20 - C.vtr.y * 5) * h; C.tr.addScaledVector(C.vtr, h);
    const U = f.jupe; U.jTorsion.value = C.tors; U.jTraine.value.copy(C.tr); U.jAmpleur.value = 0.10 * Math.min(1, Math.abs(vy) / 1.6); f.jambes(0, m, Mmf.multiplyMatrices(versF, Mm));
    basques(m, Math.min(1, Math.abs(vy) / 1.6), 2.5 * Math.sin(mes * 0.5 + 0.6), clamp(-vy * 3, -5, 5));
  };
  const r_ = (a) => a; return C;
}
