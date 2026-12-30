// jupe.js — la jupe bouge PARCE QUE les jambes la poussent (three 0.160). Os `jupe_<colonne>_<rang>` ecrits par scripts/jupes.py.
//   const j = creerJupe(racine);              // null si le personnage n'a pas de robe
//   a chaque image, APRES mixer.update(dt) :  j.maj(dt);      j.releve = 0..1 : la main droite souleve un peu l'etoffe
// Chaque point de la jupe suit le bassin avec retard et amorti ; les jambes (sections de cuisse, mollet, cheville) le repoussent ; l'ourlet passe au-dessus du soulier.
// Assise : quand les deux cuisses se levent, l'etoffe suit les cuisses et tombe des genoux. Cout : quelques dizaines de microsecondes par dame.
import * as THREE from 'three';
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, UN = new THREE.Vector3(1, 1, 1);
const RAIDEUR = [0, 26, 19, 14.5, 12.5], AMORTI = .68, NH = 13;
export function creerJupe(racine) {
  const os = {}; let sk = null; racine.traverse(o => { if (o.isBone) os[o.name] = o; if (o.isSkinnedMesh && !sk && o.skeleton.bones.some(b => b.name === 'jupe_0_1')) sk = o; }); if (!sk) return null;
  const B = sk.skeleton, repos = {}; B.bones.forEach((b, i) => { repos[b.name] = B.boneInverses[i].clone().invert(); });
  let NA = 0, NR = 0; for (const n in repos) { const m = n.match(/^jupe_(\d+)_(\d+)$/); if (m) { NA = Math.max(NA, +m[1] + 1); NR = Math.max(NR, +m[2]); } }
  return new Jupe(os, repos, NA, NR);
}
class Jupe {
  constructor(os, repos, NA, NR) {
    this.os = os; this.ray = [.086, .072, .092, .052]; for (let o = os.Root; o; o = o.parent) if (o.userData && o.userData.jupe_rayons) { this.ray = Array.from(o.userData.jupe_rayons); break; } this.NA = NA; this.NR = NR; this.releve = 0; this.rel = 0; const v = n => new THREE.Vector3().setFromMatrixPosition(repos[n]); this.cadre = os.Root.parent; this.M = {}; this.I = {}; this.noms = ['Root', 'pelvis', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'];
    // repos exprime dans le repere du squelette : la matrice de liaison peut porter la meme transformation que l'armature, on la retire avec Root
    for (const n of this.noms) { this.M[n] = new THREE.Matrix4(); this.I[n] = repos[n].clone().invert(); }
    this.rep0 = repos; this.cal = null; this.P0 = v('pelvis'); this.k = v('head').y / 1.50; this.sol = 0; this.R = []; this.Q = []; this.b = [];
    for (let i = 0; i < NA; i++) for (let j = 1; j <= NR; j++) { const n = `jupe_${i}_${j}`; this.R.push(v(n)); this.Q.push(new THREE.Quaternion().setFromRotationMatrix(repos[n])); this.b.push(os[n]); }
    const n = this.R.length; this.X = Array.from({ length: n }, () => new THREE.Vector3()); this.V = Array.from({ length: n }, () => new THREE.Vector3()); this.A = Array.from({ length: n }, () => new THREE.Vector3());
    this.Y = [this.P0.y + .02 * this.k]; for (let j = 0; j < NR; j++) this.Y.push(this.R[j].y); this.gen = v('calf_l').y; this.y0 = this.Y[NR]; this.neuf = true; this.Cp = new THREE.Vector3(); this.rho = Array.from({ length: NH }, () => new Float64Array(NA)); this.cs = []; for (let i = 0; i < NA; i++) { const r = this.R[i * NR + NR - 1], a = Math.atan2(r.z - this.P0.z, r.x); this.cs.push(a); }
    this.t = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), m: new THREE.Matrix4(), m2: new THREE.Matrix4(), iv: new THREE.Matrix4() }; this.pt = {}; this.lagX = 0; this.lagZ = 0; this.yawH = null;
    this.boutLoc = {}; for (const s of 'lr') { const p = v('ball_' + s), a = v('foot_' + s); const d = p.clone().sub(a).setY(0).normalize(); this.boutLoc[s] = { pointe: p.clone().addScaledVector(d, .070 * this.k).setY(.020 * this.k), cou: a.clone().addScaledVector(d, .045 * this.k).setY(a.y + .012 * this.k), talon: a.clone().addScaledVector(d, -.050 * this.k).setY(.022 * this.k), milieu: a.clone().addScaledVector(d, .055 * this.k).setY(.045 * this.k) }; }
  }
  // etalonnage : au repos l'etoffe est deja bien posee ; ce que la contrainte des jambes y pousserait a tort est retire partout (sinon bosse anguleuse a mi-cuisse)
  etalonner() { this.etal = true; this.maj(.016); this.etal = false; }
  pose(n) { return this.t.m.multiplyMatrices(this.M[n], this.I[n]); }
  maj(dt) {
    if (!this.cal && !this.etal) this.etalonner(); const { os, M, NA, NR, k, t, R, X, V, A } = this; this.rel += (this.releve - this.rel) * (1 - Math.exp(-dt * 5)); this.cadre.updateWorldMatrix(true, false); const W = this.cadre.matrixWorld;
    const loc = (n, p) => { const b = os[n]; b.updateMatrix(); if (p) M[n].multiplyMatrices(M[p], b.matrix); else M[n].copy(b.matrix); }; loc('Root'); loc('pelvis', 'Root'); for (const s of 'lr') { loc('thigh_' + s, 'pelvis'); loc('calf_' + s, 'thigh_' + s); loc('foot_' + s, 'calf_' + s); loc('ball_' + s, 'foot_' + s); } if (this.etal) for (const n of this.noms) M[n].copy(this.rep0[n]);
    // bassin : translation et lacet
    const Pp = t.a.setFromMatrixPosition(M.pelvis).clone(), e = this.pose('pelvis').elements, yaw = Math.atan2(e[8], e[10]), dx = Pp.x - this.P0.x, dy = Pp.y - this.P0.y, dz = Pp.z - this.P0.z;
    // jambes : points caracteristiques
    const g = this.pt, ga = 1; let flex = 9; for (const s of 'lr') { const h = new THREE.Vector3().setFromMatrixPosition(M['thigh_' + s]), n = new THREE.Vector3().setFromMatrixPosition(M['calf_' + s]), c = new THREE.Vector3().setFromMatrixPosition(M['foot_' + s]), L = this.boutLoc[s], P = {}; const mf = this.pose('foot_' + s).clone(), mb = this.pose('ball_' + s).clone(); P.pointe = L.pointe.clone().applyMatrix4(mb); for (const q of ['cou', 'talon', 'milieu']) P[q] = L[q].clone().applyMatrix4(mf); g[s] = { h, n, c, ...P }; const u = n.clone().sub(h).normalize(); flex = Math.min(flex, Math.acos(Math.max(-1, Math.min(1, -u.y)))); }
    const assis = ss(.80, 1.25, flex); this.assis = assis;
    // sections horizontales des jambes a NH hauteurs -> enveloppe tendue, en rayon autour de l'axe
    const yh = this.y0 + .0, yt = Math.min(this.Y[0] + dy, g.l.h.y), ox = (g.l.h.x + g.r.h.x) / 2 * .5 + (g.l.c.x + g.r.c.x) * .25, oz = (g.l.h.z + g.r.h.z) / 2 * .5 + (g.l.c.z + g.r.c.z) * .25, marge = .021 * k, Hh = this.Hh || (this.Hh = new Float64Array(NH)), cd = this.cd || (this.cd = new Float64Array(NA)), sd = this.sd || (this.sd = new Float64Array(NA));
    for (let i = 0; i < NA; i++) { cd[i] = Math.cos(this.cs[i] - yaw); sd[i] = Math.sin(this.cs[i] - yaw); }
    if (assis < .6) for (let m = 0; m < NH; m++) {
      const y = yh + .03 * k + (yt - .05 * k - yh) * (m / (NH - 1)), C = []; Hh[m] = y;
      for (const s of 'lr') { const q = g[s], seg = (a, b, ra, rb, gal) => { const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y); if (y < lo - .02 * k || y > hi + .02 * k) return; const u = Math.min(1, Math.max(0, (a.y - y) / ((a.y - b.y) || 1e-6))); C.push([a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u, (ra + (rb - ra) * u + gal * Math.sin(Math.PI * Math.min(1, u * 1.5))) * k]); };
        { const r = this.ray; seg(q.h, q.n, r[0], r[1], 0); seg(q.n, q.c, r[1], r[3], Math.max(0, r[2] - r[1] * .75 - r[3] * .25)); } if (y < q.cou.y + .02 * k) C.push([q.cou.x, q.cou.z, .040 * k]); if (Math.abs(y - q.talon.y) < .068 * k) C.push([q.talon.x, q.talon.z, .040 * k]); }
      const rho = this.rho[m]; for (let i = 0; i < NA; i++) { let r = 9; for (let j = 0; j < NA; j++) { const co = cd[i] * cd[j] + sd[i] * sd[j]; if (co < .25) continue; let h = -9; for (const c of C) h = Math.max(h, (c[0] - ox) * cd[j] + (c[1] - oz) * sd[j] + c[2]); r = Math.min(r, h / co); } rho[i] = C.length ? Math.max(0, r) + marge : 0; }
    }
    if (this.etal) { this.cal = Hh.length ? this.rho.map((rho, m) => Float64Array.from(rho, (v, i) => { let j = 0; const y = Hh[m]; while (j < NR - 1 && y < this.Y[j + 1]) j++; const b = R[i * NR + j], a = j ? R[i * NR + j - 1] : b, f = j ? Math.min(1, Math.max(0, (a.y - y) / ((a.y - b.y) || 1e-6))) : 1, ra = Math.hypot(a.x - ox, a.z - oz), rb = Math.hypot(b.x - ox, b.z - oz); return Math.min(.010 * k, Math.max(0, v - (ra + (rb - ra) * f))); })) : null; return; }
    if (assis < .6) for (let m = 0; m < NH; m++) for (let i = 0; i < NA; i++) this.rho[m][i] = Math.max(0, this.rho[m][i] - this.cal[m][i]);
    // cibles au repos, dans le repere du squelette
    const Tc = this.Tc || (this.Tc = R.map(() => new THREE.Vector3())); const cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let i = 0; i < NA; i++) for (let j = 0; j < NR; j++) {
      const n = i * NR + j, r = R[n], f = (r.y - this.y0) / (this.Y[0] - this.y0), x = r.x - this.P0.x, z = r.z - this.P0.z, T = Tc[n]; T.set(this.P0.x + dx + x * cy + z * sy, r.y + dy * f, this.P0.z + dz - x * sy + z * cy);
      if (assis > 0) { const w = Math.min(1, Math.max(0, .5 + r.x / (.20 * k))), seg = r.y > this.gen - .03 * k ? 'thigh_' : 'calf_'; t.b.copy(r).applyMatrix4(this.pose(seg + 'l')).multiplyScalar(w).addScaledVector(t.c.copy(r).applyMatrix4(this.pose(seg + 'r')), 1 - w); if (Math.abs(r.y - this.gen) < .08 * k) { const o2 = seg === 'thigh_' ? 'calf_' : 'thigh_'; t.a.copy(r).applyMatrix4(this.pose(o2 + 'l')).multiplyScalar(w).addScaledVector(t.c.copy(r).applyMatrix4(this.pose(o2 + 'r')), 1 - w); t.b.lerp(t.a, .5); }
        for (let p = 0; p < 2; p++) for (const s of 'lr') for (const [a, b, ra] of [[g[s].h, g[s].n, .098], [g[s].n, g[s].c, .094]]) { t.c.copy(b).sub(a); const u = Math.min(1, Math.max(0, t.a.copy(t.b).sub(a).dot(t.c) / t.c.lengthSq())); t.c.multiplyScalar(u).add(a); t.a.copy(t.b).sub(t.c); const l = t.a.length() || 1e-6, m = ra * k * (a === g[s].h ? .75 + .45 * u : 1.2 - .35 * u) + .02 * k; if (l < m) t.b.addScaledVector(t.a, m / l - 1); }
        for (const s of 'lr') { t.c.copy(g[s].n).sub(g[s].h).normalize(); const dep = t.a.copy(t.b).sub(g[s].n).dot(t.c) - .045 * k; if (dep > 0) t.b.addScaledVector(t.c, -dep).setY(t.b.y - dep * t.c.y * -1 - dep * .95); }      // au-dela du genou l'ourlet retombe
        t.b.y = Math.max(t.b.y, this.y0 * (this.y0 > .15 * k ? .5 : 1)); T.lerp(t.b, assis); }
      if (this.rel > .01) { const a = this.cs[i], d = Math.cos(a - (Math.PI - .85)), p = Math.max(0, d) ** 3 * this.rel; T.y += p * .115 * k * (1 - f) ** 1.2; T.x += p * .020 * k; T.z -= p * .02 * k; }
    }
    // dynamique en coordonnees du monde : l'inertie vient des vrais deplacements et rotations
    t.iv.copy(W).invert(); const Cw = t.c.setFromMatrixPosition(W), saut = this.neuf || Cw.distanceTo(this.Cp) > .8 || dt > .5; const vx = saut || dt <= 0 ? 0 : (Cw.x - this.Cp.x) / dt, vz = saut || dt <= 0 ? 0 : (Cw.z - this.Cp.z) / dt; this.Cp.copy(Cw); this.neuf = false; const np = Math.min(4, Math.max(1, Math.ceil(dt / .02))), h = Math.min(dt, .1) / np;
    for (let n = 0; n < X.length; n++) { const j = n % NR + 1, w = RAIDEUR[j], T = t.b.copy(Tc[n]).applyMatrix4(W); if (saut) { X[n].copy(T); V[n].set(0, 0, 0); } else { const lg = 2 * AMORTI / w * .90; T.x += vx * lg; T.z += vz * lg; for (let s = 0; s < np; s++) { const v = V[n], x = X[n]; v.x += (w * w * (T.x - x.x) - 2 * AMORTI * w * v.x) * h; v.y += (w * w * 1.6 * (T.y - x.y) - 2 * w * v.y) * h; v.z += (w * w * (T.z - x.z) - 2 * AMORTI * w * v.z) * h; x.addScaledVector(v, h); } } A[n].copy(X[n]).applyMatrix4(t.iv); }
    for (let n = 0; n < X.length; n++) if (!Number.isFinite(X[n].x + X[n].y + X[n].z + V[n].x + V[n].y + V[n].z)) { this.neuf = true; X.forEach((x, q) => { x.copy(R[q]).applyMatrix4(W); V[q].set(0, 0, 0); A[q].copy(R[q]); }); break; }      // valeur invalide recue : on repart du repos au lieu de la garder pour toujours
    // jambes du partenaire (valse) : elles repoussent l'etoffe par l'exterieur, avant que les siennes ne la tiennent. autres : [[hanche, genou, cheville], ...] dans le repere du squelette
    if (this.autres) for (const [h, n, c] of this.autres) for (const p of A) { const y = p.y, bas = y < n.y, a = bas ? n : h, b = bas ? c : n, u = Math.min(1, Math.max(0, (a.y - y) / ((a.y - b.y) || 1e-6))), lx = a.x + (b.x - a.x) * u, lz = a.z + (b.z - a.z) * u, ex = p.x - lx, ez = p.z - lz, l = Math.hypot(ex, ez) || 1e-6, R_ = (.105 - .03 * u * (bas ? 1 : .6)) * k; if (l < R_ && y < h.y - .1) { p.x += ex / l * (R_ - l); p.z += ez / l * (R_ - l); } }
    // les jambes poussent
    const lv = this.lv || (this.lv = new Float64Array(NA));
    if (assis < .6) for (let i = 0; i < NA; i++) {
      for (let pas = 0; pas < 3; pas++) for (let m = NH - 1; m >= 0; m--) {
        const y = Hh[m]; let j = 0; while (j < NR - 1 && y < this.Y[j + 1] + dy * .5) j++; const n1 = i * NR + j, pb = A[n1], rl = Math.hypot(pb.x - ox, pb.z - oz) || 1e-6, ux = (pb.x - ox) / rl, uz = (pb.z - oz) / rl, an = ((this.cs[0] - yaw - Math.atan2(uz, ux)) / (2 * Math.PI) * NA % NA + NA) % NA, i0 = Math.floor(an) % NA, fa = an - Math.floor(an), rho = this.rho[m][i0] * (1 - fa) + this.rho[m][(i0 + 1) % NA] * fa, ya = j ? A[n1 - 1].y : this.Y[0] + dy;  const f = Math.min(1, Math.max(0, (ya - y) / ((ya - pb.y) || 1e-6))), wa = j ? 1 - f : 0, wb = f, rb = rl, ra = j ? (A[n1 - 1].x - ox) * ux + (A[n1 - 1].z - oz) * uz : rb, ex = rho - (j ? wa * ra + wb * rb : rb); if (ex <= 0) continue;
        const q = j ? ex / (wa * wa + wb * wb) : ex / Math.max(wb, .30); if (wa > 0) { A[n1 - 1].x += ux * q * wa; A[n1 - 1].z += uz * q * wa; } pb.x += ux * q * (j ? wb : 1); pb.z += uz * q * (j ? wb : 1);
      }
      { const p = A[i * NR + NR - 1], h3 = A[i * NR + NR - 2], q3 = A[i * NR + NR - 3], r1 = Math.hypot(p.x - ox, p.z - oz) || 1e-6, r3 = Math.hypot(h3.x - ox, h3.z - oz), r2 = Math.hypot(q3.x - ox, q3.z - oz), mini = r3 + Math.max(0, r3 - r2) * .55; if (r1 < mini) { const f = mini / r1; p.x = ox + (p.x - ox) * f; p.z = oz + (p.z - oz) * f; } }      // la trompette reste ouverte vers le bas : jamais de cassure verticale
      // l'ourlet se souleve sur le cou-de-pied ; la pointe du soulier depasse
      const n = i * NR + NR - 1, p = A[n]; let y = p.y; for (const s of 'lr') { const q = g[s], ax = q.cou.x - ox, az = q.cou.z - oz, bx = q.pointe.x - ox, bz = q.pointe.z - oz, a = ax * cd[i] + az * sd[i], b = bx * cd[i] + bz * sd[i], rh = (p.x - ox) * cd[i] + (p.z - oz) * sd[i]; if (b <= a) continue; const u = Math.min(1, Math.max(0, (rh - a) / (b - a))), lx = ax + (bx - ax) * u, lz = az + (bz - az) * u, lat = Math.abs(lx * -sd[i] + lz * cd[i]), pr = ss(.075 * k + rh * .42, .045 * k + rh * .16, lat) * ss(.05 * k, -.005 * k, rh - b), top = q.cou.y + .035 * k + (q.pointe.y + .022 * k - q.cou.y - .035 * k) * u + .010 * k; y = Math.max(y, p.y + (top - p.y) * pr); }
      lv[i] = Math.max(0, y - p.y);
    }
    // la poussee d'une cuisse se repartit sur les colonnes voisines : galbe rond, jamais d'arete
    if (assis < .6) { const rr = this.rr || (this.rr = new Float64Array(NA)); for (let j = 0; j < NR - 1; j++) for (let p = 0; p < 2; p++) { for (let i = 0; i < NA; i++) { const a = A[i * NR + j]; rr[i] = Math.hypot(a.x - ox, a.z - oz); } for (let i = 0; i < NA; i++) { const v = (rr[(i + 1) % NA] + rr[(i + NA - 1) % NA]) / 2 * .985; if (v > rr[i]) { const a = A[i * NR + j], f = 1 + (v / rr[i] - 1) * .6; a.x = ox + (a.x - ox) * f; a.z = oz + (a.z - oz) * f; } } } }
    if (assis < .6) for (let i = 0; i < NA; i++) { const m = (lv[(i + 1) % NA] + lv[(i + NA - 1) % NA]) / 2, l = Math.max(lv[i], m * .75), n = i * NR + NR - 1; A[n].y = Math.max(A[n].y + l, this.y0 * .8); A[n - 1].y += l * .35; }
    for (let n = 0; n < X.length; n++) { t.b.copy(A[n]).applyMatrix4(W); if (dt > 0 && !saut) { t.a.copy(t.b).sub(X[n]); if (t.a.lengthSq() > 1e-10) { const l = t.a.length(); t.a.divideScalar(l); const vn = V[n].dot(t.a), mn = Math.min(l / Math.max(dt, .008), 1.0) * .22; if (vn < mn) V[n].addScaledVector(t.a, mn - vn); } } X[n].copy(t.b); }
    // ecriture des os, enfants de Root
    t.m2.copy(M.Root).invert(); const qr = t.q.setFromRotationMatrix(M.Root).invert(), qy = new THREE.Quaternion().setFromAxisAngle(t.a.set(0, 1, 0), yaw); for (let n = 0; n < X.length; n++) { const b = this.b[n]; b.position.copy(A[n]).applyMatrix4(t.m2); b.quaternion.copy(qr).multiply(qy).multiply(this.Q[n]); }
  }
}
