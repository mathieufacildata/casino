// Déplacements : allure plus vive, bicyclette, radar rond, grand plan où l'on touche l'endroit où l'on veut aller. Ajouté à la visite par une ligne de monde.js.
// Fond : plan de la Ville d'Hiver, 1896 (Wikimedia Commons, « Parc de Casino.png », domaine public), calé par paysage/src/plan1904.py : pixels -> mètres de la page.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const Q = [0.4718345, -0.1899883, -317.26625, -108.83696], Z = { x0: -330, x1: 330, z0: -345, z1: 215 }, E = 1.7;
const REPERES = [[0, 0, 'C', '#a3341f'], [17.5, 28, 'G', '#1f7a55'], [-201.5, -51.8, 'O', '#2c5f9e'], [0, -165, 'R', '#8a5a1c']]; // Casino, Guignol, Observatoire, Rue
const VITESSES = { pied: [2.1, 4], velo: [5.2, 7] };
export function brancherDeplacements(monde, WALK) {
  const { scene, camera, walker, collisions, etat, aller } = monde, stage = document.getElementById('stage'), $ = (i) => document.getElementById(i);
  const css = document.createElement('style'); css.textContent = `#radar{position:absolute;left:12px;top:116px;width:112px;height:112px;border-radius:50%;border:3px solid #fff4df;padding:0;overflow:hidden;background:#cdb98f;box-shadow:0 2px 8px #0008;cursor:pointer}#radar canvas{width:100%;height:100%;display:block}
#bVelo{position:absolute;left:12px;top:238px;min-height:44px;min-width:112px;border-radius:12px;border:0;background:#1f4d3a;color:#fff;font:600 15px system-ui}#carte{position:absolute;inset:0;background:#17110cf2;z-index:5;display:flex;flex-direction:column;color:#fff4df}#carte[hidden]{display:none}#carte header{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px}#carte header button{min-height:46px;padding:0 18px;border:0;border-radius:12px;background:#fff4df;color:#2a211c;font:600 16px system-ui}#vue{flex:1;overflow:auto;-webkit-overflow-scrolling:touch}#vue canvas{display:block}#msgC{padding:8px 12px 14px;font-size:14px;min-height:46px}`;
  document.head.append(css);
  const radar = document.createElement('button'); radar.id = 'radar'; radar.type = 'button'; radar.setAttribute('aria-label', 'Ouvrir le plan de la ville'); const rc = document.createElement('canvas'); rc.width = rc.height = 224; radar.append(rc);
  const bV = document.createElement('button'); bV.id = 'bVelo'; bV.type = 'button'; bV.textContent = 'À vélo';
  const carte = document.createElement('section'); carte.id = 'carte'; carte.hidden = true; carte.innerHTML = '<header><b>Touche l’endroit où tu veux aller</b><button type="button">Fermer</button></header><div id="vue"></div><div id="msgC" role="status"></div>';
  stage.append(radar, bV, carte); const vue = carte.querySelector('#vue'), msg = carte.querySelector('#msgC'), AIDE = 'Plan de 1896, domaine public. C : casino, G : Guignol, O : observatoire, R : rue. En couleur : ce qu’on peut visiter. Plus clair : pas encore construit.';
  // ---- fond de plan
  const W = (Z.x1 - Z.x0) * E, H = (Z.z1 - Z.z0) * E, fond = document.createElement('canvas'); fond.width = W; fond.height = H; const f = fond.getContext('2d'), X = (x) => (x - Z.x0) * E, Y = (z) => (z - Z.z0) * E;
  function peindre(img) {
    f.setTransform(1, 0, 0, 1, 0, 0); f.fillStyle = '#cbb994'; f.fillRect(0, 0, W, H);
    if (img) { const c = Math.cos(Q[1]) * Q[0] * E, s = Math.sin(Q[1]) * Q[0] * E; f.setTransform(c, s, -s, c, X(Q[2]), Y(Q[3])); f.drawImage(img, 0, 0); f.setTransform(1, 0, 0, 1, 0, 0); }
    const parc = new Path2D(); parc.ellipse(X(20), Y(35), 125 * E, 105 * E, 0, 0, 7); parc.moveTo(X(-180), Y(-52)); parc.arc(X(-201.5), Y(-51.8), 21 * E, 0, 7); const clair = new Path2D(); clair.rect(0, 0, W, H); clair.addPath(parc); clair.rect(X(-16), Y(-330), 32 * E, 262 * E); f.fillStyle = 'rgba(247,240,224,.55)'; f.fill(clair, 'evenodd');
    f.fillStyle = '#e9d3a4'; f.fillRect(X(-5), Y(-330), 10 * E, 248 * E); f.fillStyle = '#b4705a'; f.fillRect(X(-15), Y(-330), 9 * E, 240 * E); f.fillRect(X(6), Y(-330), 9 * E, 240 * E); f.fillStyle = '#e9d3a4'; for (const z of [-262, -150]) f.fillRect(X(-16), Y(z) - 5 * E, 32 * E, 10 * E);
    f.fillStyle = '#2a211c'; f.font = `600 ${8 * E}px system-ui`; f.textAlign = 'center'; f.save(); f.translate(X(24), Y(-210)); f.rotate(Math.PI / 2); f.fillText('Rue du Casino', 0, 0); f.restore(); f.fillText('vers la plage', X(0), Y(-334)); f.fillText('Guignol', X(38), Y(30)); f.fillText('Observatoire', X(-201), Y(-66)); f.beginPath(); f.arc(X(-201.5), Y(-51.8), 12 * E, 0, 7); f.lineWidth = 5; f.strokeStyle = '#1f7a55'; f.stroke();
  }
  peindre(null); const im = new Image(); im.onload = () => peindre(im); im.src = new URL('../img/plan-1896.webp', import.meta.url).href;
  // ---- grand plan
  const g = document.createElement('canvas'); g.width = W; g.height = H; vue.append(g); const gx = g.getContext('2d'); let ouvert = false, tailleCss = 1;
  const fleche = (c, x, y, a, r) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.7, r * 0.8); c.lineTo(0, r * 0.4); c.lineTo(-r * 0.7, r * 0.8); c.closePath(); c.fillStyle = '#c2281d'; c.fill(); c.lineWidth = r * 0.16; c.strokeStyle = '#fff'; c.stroke(); c.restore(); };
  const dessinerCarte = () => { gx.drawImage(fond, 0, 0); fleche(gx, X(walker.pos.x), Y(walker.pos.z), -walker.state.yaw, 17); };
  function ouvrir(v = !ouvert) { ouvert = v; if (v && document.pointerLockElement) document.exitPointerLock(); carte.hidden = !v; walker.enable(!v); if (!v) return; msg.textContent = AIDE; tailleCss = Math.max(vue.clientWidth, 860) / W; g.style.width = W * tailleCss + 'px'; g.style.height = H * tailleCss + 'px'; dessinerCarte(); vue.scrollLeft = X(walker.pos.x) * tailleCss - vue.clientWidth / 2; vue.scrollTop = Y(walker.pos.z) * tailleCss - vue.clientHeight / 2; }
  radar.onclick = () => ouvrir(true); carte.querySelector('header button').onclick = () => ouvrir(false);
  // ---- arrivée : on cherche autour du point touché une place libre, au sol, jamais dans un mur ni sur un toit
  const p = new THREE.Vector3();
  function sol(x, z) { const rue = z < -88 && Math.abs(x) < 16; if (rue) return -21.7; const L = etat.parc; return L ? L.height(x, z) : 0; }
  function libre(x, z) { const h = sol(x, z), y = collisions.floor(x, h + 1.4, z, 6); if (y == null) return null; p.set(x, y, z); return collisions.free(p, WALK.radius + 0.05, 0.25 + WALK.radius + 0.1, 1.5) ? y : null; }
  function allerA(x, z) {
    if (Math.abs(x) < 17 && z > -18 && z < 15) { aller('passages'); return true; }
    const ob = etat.parc && etat.parc.observatoire; if (ob && (Math.hypot(x - ob.x, z - ob.z) < 32 || Math.hypot(x + 201.5, z + 51.8) < 32)) { walker.pos.y = ob.y + 0.2; walker.teleport(ob.x, ob.z, -0.5, ob.y + 0.2); if (aVelo) monter(false); walker.state.pitch = -0.1; return true; }
    const enRue = z < -84; if (enRue && (Math.abs(x) > 18 || z < -326)) return false; if (!enRue && Math.hypot((x - 20) / 135, (z - 35) / 115) > 1 && !(Math.abs(x) < 25 && z < 0)) return false;
    if (enRue && !(etat.rue && etat.rue.pret)) { walker.pos.y = -21.6; walker.teleport(Math.max(-3, Math.min(3, x)), z, walker.state.yaw, -21.6); return true; }
    for (let r = 0; r < 14; r += 0.8) for (let k = 0; k < (r ? 12 : 1); k++) { const a = k * Math.PI / 6 + r, u = x + r * Math.cos(a), v = z + r * Math.sin(a), y = libre(u, v); if (y != null) { walker.pos.y = y + 0.02; walker.teleport(u, v, walker.state.yaw, y + 0.02); walker.state.pitch = 0; return true; } }
    return false;
  }
  g.onclick = (e) => { const r = g.getBoundingClientRect(), x = (e.clientX - r.left) / tailleCss / E + Z.x0, z = (e.clientY - r.top) / tailleCss / E + Z.z0; if (allerA(x, z)) ouvrir(false); else msg.textContent = 'Ce quartier n’est pas encore construit. Choisis un endroit en couleur : le parc, le casino ou la rue du Casino.'; };
  // ---- bicyclette : on roule dehors, on met pied à terre en entrant ou sur la terrasse
  const velo = new THREE.Group(), corps = new THREE.Group(); velo.add(corps); velo.visible = false; scene.add(velo); let cap = null, tinte = 0, levier = null, elan = 0, hauteur = null, roulis = 0, aVelo = false, roue = null, braque = 0, yawAvant = null;
  { const noir = new THREE.MeshStandardMaterial({ color: 0x14130f, roughness: 0.35, metalness: 0.4 }), nickel = new THREE.MeshStandardMaterial({ color: 0xb9b4a6, roughness: 0.3, metalness: 0.9 }), cuir = new THREE.MeshStandardMaterial({ color: 0x4a2a18, roughness: 0.8 }), gomme = new THREE.MeshStandardMaterial({ color: 0x8c8578, roughness: 0.9 });
    const tube = (pts, r, m) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), 24, r, 8), m); corps.add(o); return o; };
    tube([[-0.29, 1.03, 0.1], [-0.27, 1.05, -0.02], [-0.14, 1.07, -0.12], [0, 1.05, -0.15], [0.14, 1.07, -0.12], [0.27, 1.05, -0.02], [0.29, 1.03, 0.1]], 0.0115, nickel); tube([[-0.292, 1.028, 0.02], [-0.29, 1.026, 0.13]], 0.017, cuir); tube([[0.292, 1.028, 0.02], [0.29, 1.026, 0.13]], 0.017, cuir);
    tube([[0, 1.06, -0.15], [0, 0.78, -0.23]], 0.016, noir); for (const s of [-1, 1]) tube([[0.03 * s, 0.78, -0.23], [0.05 * s, 0.55, -0.3], [0.05 * s, 0.35, -0.42]], 0.011, noir);
    roue = new THREE.Group(); roue.position.set(0, 0.35, -0.42); const t = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.018, 8, 40), gomme); t.rotation.y = Math.PI / 2; roue.add(t); for (let i = 0; i < 16; i++) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.64, 4), nickel); o.rotation.x = i * Math.PI / 16; roue.add(o); } corps.add(roue); corps.position.z = -0.62; corps.position.y = 0.27; }
  new GLTFLoader().load(new URL('../../../../objets/glb/velo_1900_guidon.glb', import.meta.url).href, (G) => { corps.clear(); corps.position.set(0, 0.4, -0.4); corps.add(G.scene); roue = G.scene.getObjectByName('Roue_avant'); corps.add(timbre()); }, undefined, () => {}); // modèle fidèle dès qu'il est livré
  const note = document.createElement('div'); note.style.cssText = 'position:absolute;left:50%;top:40%;transform:translateX(-50%);background:#1a120cd9;color:#fff4df;border-radius:12px;padding:10px 16px;opacity:0;transition:opacity .3s;pointer-events:none;text-align:center'; stage.append(note); let finNote = 0; const dire = (t) => { note.textContent = t; note.style.opacity = 1; finNote = performance.now() + 2600; };
  function monter(v) { if (v && etat.lieu !== 'parc') return dire('Le vélo reste dehors.'); aVelo = v; velo.visible = v; bV.textContent = v ? 'À pied' : 'À vélo'; [WALK.speed, WALK.run] = VITESSES[v ? 'velo' : 'pied']; elan = 0; hauteur = null; roulis = 0; cap = null; braque = 0; if (v) WALK.speed = WALK.run = 0; WALK.eye = v ? 1.68 : 1.6; } bV.onclick = () => monter(!aVelo); monter(false);
  const touches = new Set(), T = /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|ShiftLeft|ShiftRight)$/; addEventListener('keydown', (e) => { if (T.test(e.code)) touches.add(e.code); }); addEventListener('keyup', (e) => touches.delete(e.code)); addEventListener('blur', () => touches.clear());
  // sonnette nickelée à gauche du guidon (le son vient de son.js : bouton « Sonnette » ou touche B)
  function timbre() { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.16, metalness: 1 }), d = new THREE.Mesh(new THREE.SphereGeometry(0.027, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), m); d.scale.y = 0.72; d.position.y = 0.022; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0275, 0.024, 0.008, 28), m), v = new THREE.Mesh(new THREE.SphereGeometry(0.005, 10, 8), m), c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 12), m); b.position.y = 0.018; v.position.y = 0.042; c.position.y = 0.004; levier = new THREE.Group(); const l = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.003, 0.009), m); l.position.set(0.036, 0.014, 0.006); levier.add(l); g.add(d, b, v, c, levier); g.position.set(-0.105, 0.982, -0.425); g.rotation.x = 0.25; return g; }
  const coup = () => { if (aVelo) tinte = 0.5; }; addEventListener('keydown', (e) => { if (e.code === 'KeyB') coup(); if (e.code === 'KeyV' && !e.repeat) monter(!aVelo); if (e.code === 'KeyM' && !e.repeat) ouvrir(); }); stage.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#bSonnette')) coup(); });
  // Ordinateur : un clic dans l'image et la souris tourne la tête, comme dans un jeu à la première personne. Échap rend la souris.
  const toile = document.getElementById('gl'), souris = matchMedia('(pointer:fine)').matches && !!toile.requestPointerLock;
  if (souris) { const tenue = () => document.pointerLockElement === toile; let x0 = 0, y0 = 0; toile.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; }); toile.addEventListener('click', (e) => { if (!tenue() && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) { const q = toile.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } });
    document.addEventListener('mousemove', (e) => { if (!tenue() || !walker.state.enabled) return; const S = walker.state, b = (v) => Math.max(-120, Math.min(120, v)); S.yaw -= b(e.movementX) * 0.0022; S.pitch = Math.max(-1.35, Math.min(1.35, S.pitch - b(e.movementY) * 0.0022)); });
    document.addEventListener('pointerlockchange', () => dire(tenue() ? 'La souris tourne la tête. Échap pour la libérer. M : plan, V : vélo, B : sonnette.' : 'Clique dans l’image pour regarder avec la souris.')); }
  // crédits repliés : l'image d'abord
  setTimeout(() => { const b = $('bas'); if (!b || $('credB')) return; const c = document.createElement('div'), q = document.createElement('button'); [...b.childNodes].forEach((x) => { if (x.id !== 'ips' && x.id !== 'charge') c.append(x); }); c.hidden = true; q.id = 'credB'; q.type = 'button'; q.textContent = 'Version d’essai, avec l’IA. Crédits'; q.style.cssText = 'border:0;background:none;color:#fff4df;font:11px system-ui;text-decoration:underline;padding:8px 0;min-height:32px;cursor:pointer'; q.onclick = () => { c.hidden = !c.hidden; }; b.append(q, c); }, 9000);
  const r = rc.getContext('2d'); let n = 0;
  const api = { ouvrir, allerA, monter, get aVelo() { return aVelo; }, maj(dt) {
    if (finNote && performance.now() > finNote) { note.style.opacity = 0; finNote = 0; }
    if (aVelo && etat.lieu !== 'parc') { monter(false); dire('Tu laisses ton vélo dehors.'); }
    if (aVelo) { const S = walker.state, st = walker.stick;
      // Le regard (S.yaw) est libre ; le vélo suit son propre cap. Manette ou touches : avancer, freiner, tourner. Doigt ou souris : tourner la tête.
      if (cap == null) { cap = S.yaw; elan = 0; }
      const k = (c) => (touches.has(c) ? 1 : 0), av = THREE.MathUtils.clamp(st.y + k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'), -1, 1), co = THREE.MathUtils.clamp(st.x + k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'), -1, 1);
      S.yaw -= (k('ArrowLeft') - k('ArrowRight')) * 1.6 * dt; // le marcheur vient de tourner la tête avec ces flèches : ici elles braquent
      const vmax = touches.has('ShiftLeft') || touches.has('ShiftRight') ? VITESSES.velo[1] : VITESSES.velo[0];
      if (av > 0.1) elan = Math.min(vmax * Math.max(0.35, av), elan + 2.3 * dt) || 0; else if (av < -0.25) elan = elan > 0.1 ? Math.max(0, elan - 5 * dt) : -0.7; else elan = elan > 0 ? Math.max(0, elan - 0.9 * dt) : 0;
      braque += (-co * 0.55 / (1 + Math.abs(elan) * 0.22) - braque) * Math.min(1, dt * 7); const dcap = braque * elan / 1.15 * dt * 0.95; cap += dcap; S.yaw += dcap;
      let tete = S.yaw - cap; tete -= 2 * Math.PI * Math.round(tete / (2 * Math.PI)); if (Math.abs(tete) > 2.1) { tete = Math.sign(tete) * 2.1; S.yaw = cap + tete; }
      if (Math.abs(elan) > 0.02) { const y = S.yaw, x0 = walker.pos.x, z0 = walker.pos.z, w = WALK.speed; S.yaw = cap; WALK.speed = Math.abs(elan); walker.step(dt, Math.sign(elan), 0, false); WALK.speed = w; S.yaw = y; const d = Math.hypot(walker.pos.x - x0, walker.pos.z - z0) / Math.max(dt, 1e-4); if (d < Math.abs(elan) * 0.5) elan *= Math.max(0, 1 - 8 * dt); S.speedNow = d; } else S.speedNow = 0;
      S.bob = 0; S.bobAmp = 0; if (hauteur == null || Math.abs(hauteur - walker.pos.y) > 0.8) hauteur = walker.pos.y; hauteur += (walker.pos.y - hauteur) * Math.min(1, dt * 7);
      roulis += (braque * Math.min(1, Math.abs(elan) / 3) * 0.22 - roulis) * Math.min(1, dt * 5); camera.position.set(walker.pos.x, hauteur + WALK.eye, walker.pos.z); camera.rotation.set(S.pitch, S.yaw, roulis * Math.cos(tete), 'YXZ');
      velo.position.set(walker.pos.x, hauteur, walker.pos.z); velo.rotation.set(0, cap, roulis, 'YXZ'); corps.rotation.y = braque; if (roue) roue.rotation.x -= elan * dt / 0.35;
      if (tinte > 0) { tinte = Math.max(0, tinte - dt); if (levier) levier.rotation.y = Math.sin(tinte * 60) * 0.5 * tinte; } } else cap = null;
    if (n++ % 6 === 0 && !ouvert) { const k = 2 / E; r.setTransform(1, 0, 0, 1, 0, 0); r.fillStyle = '#cbb994'; r.fillRect(0, 0, 224, 224); r.translate(112, 112); r.rotate(walker.state.yaw); r.scale(k, k); r.drawImage(fond, -X(walker.pos.x), -Y(walker.pos.z)); r.setTransform(1, 0, 0, 1, 0, 0); const a0 = -Math.PI / 2, ouv = 0.62, gr = r.createRadialGradient(112, 112, 6, 112, 112, 100); gr.addColorStop(0, 'rgba(255,255,255,.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); r.fillStyle = gr; r.beginPath(); r.moveTo(112, 112); r.arc(112, 112, 100, a0 - ouv, a0 + ouv); r.fill();
      const cy = Math.cos(walker.state.yaw), sy = Math.sin(walker.state.yaw), e2 = E * 2 / E, place = (x, z, bord) => { const dx = (x - walker.pos.x) * e2, dz = (z - walker.pos.z) * e2; let u = dx * cy - dz * sy, v = dx * sy + dz * cy; const d = Math.hypot(u, v); if (d > 92) { if (!bord) return null; u *= 92 / d; v *= 92 / d; } return [112 + u, 112 + v]; };
      for (const g of (etat.vie && etat.vie.gens) || []) { const q = place(g.x, g.z); if (q) { r.fillStyle = '#fff'; r.beginPath(); r.arc(q[0], q[1], 3.5, 0, 7); r.fill(); } }
      for (const [x, z, l, c] of REPERES) { const q = place(x, z, true); r.fillStyle = c; r.beginPath(); r.arc(q[0], q[1], 12, 0, 7); r.fill(); r.fillStyle = '#fff'; r.font = '700 15px system-ui'; r.textAlign = 'center'; r.textBaseline = 'middle'; r.fillText(l, q[0], q[1] + 1); }
      const nd = [112 + sy * 98, 112 - cy * 98]; r.fillStyle = '#17110c'; r.beginPath(); r.arc(nd[0], nd[1], 11, 0, 7); r.fill(); r.fillStyle = '#ffd9a0'; r.font = '700 15px system-ui'; r.textAlign = 'center'; r.textBaseline = 'middle'; r.fillText('N', nd[0], nd[1] + 1);
      fleche(r, 112, 112, 0, 15); } // la carte tourne : ce qui est devant est en haut
  } };
  return api;
}
