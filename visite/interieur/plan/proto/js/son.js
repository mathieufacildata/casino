// Le son de la visite : parc, rue, cafés, cercle, salles, pas du visiteur, bicyclette, phonographe. Moteur : son/v2/audio3d.js (lot « son »).
// Branché par deux lignes de monde.js : import('./son.js?v=12301746').then((m) => { etat.son = m.brancherSon(window.__monde); }) et, à chaque image, etat.son.maj(dt).
// Rien n'est chargé avant le premier geste. Chaque source est attachée à une chose de la visite (arbre, promeneur, table, comptoir, voiture…).
import { Vector3, Box3 } from 'three';
import { createSoundscape } from '../../../../son/v2/audio3d.js?v=12301746';
import { creerPhonographe } from './phonographe.js?v=12301746';
const V = (x, y, z) => new Vector3(x, y, z), borne = (x, a, b) => Math.min(b, Math.max(a, x)), ETAGE = 3.714, REZ = 0.014, RUE = { y: -21.7, z: -262.4 };

// ---- lieux (réverbération) et ce que laissent passer portes, baies, planchers
const LIEUX = {
  galerie: { rt: 0.45, wet: 0.08, amorti: 5000, dehors: true }, cafe_est: { rt: 0.75, wet: 0.24, amorti: 3000, fond: ['brouhaha_cafe', 0.5] }, cafe_ouest: { rt: 0.75, wet: 0.24, amorti: 2800, fond: ['brouhaha_cafe', 0.36] },
  cercle: { rt: 0.45, wet: 0.16, amorti: 2200, fond: ['brouhaha_jeux', 0.5] }, passages: { rt: 1.1, wet: 0.3, amorti: 3200 }, musique: { rt: 0.8, wet: 0.26, amorti: 3000 }, lecture: { rt: 0.5, wet: 0.14, amorti: 2000 }, bal: { rt: 1.9, wet: 0.42, amorti: 3800, fond: ['brouhaha_bal', 0.4] },
};
const OUVERT = [['cafe_est', 'passages'], ['cafe_ouest', 'passages'], ['cafe_ouest', 'cercle'], ['cercle', 'passages'], ['musique', 'passages']].map((p) => p.sort().join());
const FUITE = { bal: [1000, 0.55], cafe_est: [1700, 0.45], cafe_ouest: [1700, 0.45], musique: [700, 0.25] };          // d'une pièce vers le plein air, et retour
export function cloison(de, vers) {
  const dehors = (l) => l === 'dehors' || l === 'parc' || l === 'rue' || l === 'galerie';
  if (dehors(de) || dehors(vers)) { const f = FUITE[dehors(de) ? vers : de] || [450, 0.16]; return { cut: f[0], gain: f[1] }; }
  if (OUVERT.includes([de, vers].sort().join())) return { cut: 1900, gain: 0.5 };
  const paire = [de, vers].sort().join(); if (paire === 'bal,musique' || paire === 'bal,lecture') return { cut: 520, gain: 0.07 };          // portes fermées par des tentures : on devine la fête, sans plus
  return de === 'bal' || vers === 'bal' ? { cut: 420, gain: 0.3 } : { cut: 420, gain: 0.14 };          // l'orchestre traverse un peu le plancher
}
const TYPES = {
  pins: { genre: 'boucle', son: 'pins', vent: true, ref: 6, max: 75, gain: 1.25, prio: 1.2, salle: 0 }, feuillus: { genre: 'boucle', son: 'feuillus', vent: true, ref: 5, max: 60, gain: 1.25, prio: 1.2, salle: 0 },
  oiseau: { genre: 'aleatoire', sons: ['oiseau'], tous: [5, 16], jour: true, farouche: 7, ref: 5, max: 65, gain: 1.0, prio: 1.1, salle: 0.3 },
  caleche: { genre: 'boucle', son: 'fiacre', roulant: true, hasard: ['cheval', 60], ref: 5, max: 45, gain: 0.5, prio: 2.4, salle: 0.3 },
  charrette: { genre: 'boucle', son: 'charrette', roulant: true, hasard: ['cheval', 60], ref: 5, max: 45, gain: 0.34, prio: 2.4, salle: 0.3 },
  causeurs: { genre: 'boucle', son: 'murmure', ref: 1.5, max: 12, gain: 0.5, prio: 1.2, salle: 0.6 },          // aucune phrase reconnaissable : les vraies répliques passeront par playAt, près du personnage qui parle
  rumeur: { genre: 'boucle', son: 'rumeur_rue', ref: 16, max: 95, gain: 0.8, prio: 1.4, salle: 0.5 },
  comptoir: { genre: 'aleatoire', sons: ['verre', 'trinquer', 'verre_servi', 'verre', 'couverts', 'verre', 'tasse', 'bouchon'], tous: [1.2, 4.2], ref: 1.6, max: 20, gain: 0.48, prio: 1.3 },
  table: { genre: 'aleatoire', sons: ['trinquer', 'tasse', 'verre', 'couverts', 'chaise'], tous: [3, 9], ref: 1.4, max: 16, gain: 0.5, prio: 1.1 },
  cuisine: { genre: 'aleatoire', sons: ['couverts', 'tasse', 'couverts', 'verre'], tous: [1.2, 5], ref: 1.8, max: 16, gain: 0.55, prio: 1.1 },
  pages: { genre: 'aleatoire', sons: ['page', 'page', 'toux', 'craquement'], tous: [5, 14], ref: 1.3, max: 11, gain: 0.45, prio: 1.1 },
  horloge: { genre: 'boucle', son: 'horloge', ref: 1.2, max: 10, gain: 0.8, prio: 0.8 },
  enfants: { genre: 'aleatoire', sons: ['public_rire', 'rire', 'public_bras'], tous: [14, 34], ref: 3, max: 50, gain: 0.35, prio: 1.2, voix: true },
};
const SCENES = { sonnette: ['sonnette', 0.5, 1.18], velo_tombe: ['velo_tombe', 0.8], trois_coups: ['trois_coups', 0.9], rideau: ['rideau', 0.4], baton: ['baton', 0.8], public_rire: ['public_rire', 0.75], public_bras: ['public_bras', 0.75], public_cri: ['public_cri', 0.8], public_peur: ['public_peur', 0.7], public_applaudir: ['public_applaudir', 0.8],
  sabots: null, balai: ['balai', 0.35], charrette: ['charrette_bras', 0.4], panier: ['craquement', 0.25], viande: null, verse: ['verre_servi', 0.5], goutte: ['goutte', 0.35], gorgee: null, verre_pose: ['verre', 0.35, 0.92], soucoupe: ['tasse', 0.3], carafe: ['verre', 0.4, 0.78], cuillere: ['couverts', 0.3, 1.15], sucre: ['jeton_poser', 0.25, 1.35], piece: ['pieces', 0.4], torchon: ['froufrou', 0.3] };
const ICO = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const HP = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>', MARCHE = ICO(HP + '<path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'), COUPE = ICO(HP + '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'), PAVILLON = ICO('<path d="M3 21h11v-5H3zM8 16v-3.5c0-1.5 1-2.5 2.5-2.5"/><path d="M10 11.200c4-.7 6.5-3.200 7.5-8.200 1.800 2.800 3.5 6.800 3.5 10-3.5-1.800-7-2-11 .2z" fill="currentColor"/>'), CLOCHE = ICO('<path d="M5 15a7 7 0 0 1 14 0zM3.5 15h17M12 8V5.5M9.5 18.5h5"/>');

export function brancherSon(monde, opt = {}) {
  const { camera, walker, etat, pieces } = monde, QS = new URLSearchParams(location.search), tel = opt.tel ?? (matchMedia('(pointer:coarse)').matches || /bas/.test(QS.get('qualite') || '')), soir = QS.get('moment') === 'soir', alea = opt.random || Math.random;
  const S = (opt.enrober || ((m) => m))(createSoundscape({ camera, maxVoices: +QS.get('voies') || (tel ? 10 : 16), hrtf: !tel, economie: true, limiteur: true, frequence: tel ? 24000 : 0, places: LIEUX, types: TYPES, cloison, ...opt.moteur }));
  S.setNight(soir); const st = walker.state, mobiles = [], R = (o, t, a) => S.addSource(o, t, a).source, deh = { place: 'dehors' };

  // ================================================================ boutons
  const memo = (v) => { try { if (v === undefined) return localStorage.getItem('casino-son'); localStorage.setItem('casino-son', v); } catch (e) { return null; } return v; };
  const stage = document.getElementById('stage'), css = document.createElement('style'), boite = document.createElement('div'), bs = {}; let marche = false, voulu = memo() !== '0';
  css.textContent = '#sonB{position:absolute;right:12px;top:226px;display:flex;gap:8px}#sonB button,#bSonnette{min-width:48px;min-height:48px;padding:0 11px;border-radius:12px;border:1px solid #fff4df66;background:#1a120cd0;color:#fff4df;font:600 14px system-ui,sans-serif;display:flex;align-items:center;gap:8px;justify-content:center;cursor:pointer}#sonB button[aria-pressed=true]{background:#fff4df;color:#2a211c}#bSonnette{position:absolute;left:132px;top:236px}#bSonnette[hidden]{display:none}#sonB button:focus-visible,#bSonnette:focus-visible{outline:3px solid #f0b35a;outline-offset:2px}';
  const bouton = (id, html, titre, f, ou) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.innerHTML = html; b.title = titre; b.setAttribute('aria-label', titre); b.onclick = f; ou.append(b); return b; };
  if (stage) { document.head.append(css); boite.id = 'sonB'; stage.append(boite); bs.son = bouton('bSon', COUPE, 'Son', () => allumer(!marche), boite); bs.phono = bouton('bPhono', PAVILLON + '<span>Phonographe</span>', 'Phonographe : musique de l’époque', () => { if (!marche) allumer(true); phono.basculer(); peindre(); }, boite); bs.clo = bouton('bSonnette', CLOCHE, 'Sonnette', () => sonner(), stage); bs.clo.hidden = true;
    const bas = document.getElementById('bas'); if (bas) { const c = document.createElement('div'); c.innerHTML = `Sons : « Oculus Audio Pack 01 », Oculus VR, CC BY 4.0, modifiés ; Kenney, OwlishMedia. <a style="color:inherit" target="_blank" rel="noopener" href="${new URL('../../../../son/v2/credits.html', import.meta.url).href}">Tous les crédits des sons</a>`; bas.append(c); } }
  function peindre() { if (!bs.son) return; bs.son.innerHTML = marche ? MARCHE : COUPE; bs.son.setAttribute('aria-pressed', marche); bs.son.setAttribute('aria-label', marche ? 'Couper le son' : 'Mettre le son'); bs.phono.setAttribute('aria-pressed', marche && phono.actif); }
  function allumer(on, garder = true) { marche = on; voulu = on; if (garder) memo(on ? '1' : '0'); S.setEnabled(on); if (!on) { phono.arreter(); cafe.arreter(); } else reveil(); peindre(); }
  const reveil = () => { const c = S.context; if (marche && c && c.state !== 'running' && !opt.moteur) c.resume().catch(() => {}); };
  // Premier geste : « Entrer dans le parc ». Si la page a été touchée avant l'arrivée de ce module, le geste suivant suffit.
  const aide = document.getElementById('aide'), geste = (e) => { if (e && e.target && e.target.closest && e.target.closest('#sonB')) return; if (marche) return reveil(); if (voulu && (!aide || aide.hidden || (e && e.target.closest && e.target.closest('#aide button')))) allumer(true, false); };
  for (const n of ['click', 'touchend', 'keydown']) addEventListener(n, geste, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { const c = S.context; if (!c || opt.moteur) return; if (document.hidden) c.suspend().catch(() => {}); else reveil(); });

  // ================================================================ sols
  let masque = null; const chemins = []; let tapis = {};
  function lireMasque() { const P = etat.parc.placement; if (!P) return; for (const c of Object.values(P.chemins || {})) for (let i = 1; i < c.points.length; i++) chemins.push([c.points[i - 1][0], c.points[i - 1][2], c.points[i][0], c.points[i][2]]);
    const im = new Image(); im.onload = () => { const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const k = c.getContext('2d', { willReadFrequently: true }); k.drawImage(im, 0, 0, n, n); masque = { d: k.getImageData(0, 0, n, n).data, n, E: P.sol.emprise }; }; im.src = new URL(`../../../../casino/models/paysage/tel/${P.sol.masque.replace(/\.\w+$/, '')}.webp`, import.meta.url).href; }
  const surChemin = (x, z) => chemins.some(([a, b, c, d]) => { const u = c - a, v = d - b, t = borne(((x - a) * u + (z - b) * v) / (u * u + v * v || 1), 0, 1); return Math.hypot(x - a - u * t, z - b - v * t) < 1.9; });
  function solDehors(p) { // la même répartition que l'image du sol : allée, litière d'aiguilles, pelouse, sable
    if (p.y < -18 && p.z < -82) return Math.abs(p.x) < 3.05 ? 'terre' : 'trottoir';
    if (Math.abs(p.x) < 26 && p.z > -28 && p.z < 17 && p.y > 0.12) return 'pierre';
    const h = etat.parc && etat.parc.height ? etat.parc.height(p.x, p.z) : 0; if (p.y > h + 0.5) return 'bois';          // kiosque, pavillon de la halte, observatoire : planchers
    if (!masque) return 'gravillons'; const { d, n, E } = masque, u = (p.x - E.x0) / E.taille, v = (-p.z - E.y0) / E.taille;
    if (u < 0.01 || v < 0.01 || u > 0.99 || v > 0.99) return surChemin(p.x, p.z) ? 'gravillons' : 'aiguilles';
    const i = ((n - 1 - Math.floor(v * n)) * n + Math.floor(u * n)) * 4; return d[i] > 125 ? 'gravillons' : d[i + 2] > 125 ? 'herbe' : d[i + 1] > 125 ? 'aiguilles' : 'sable';
  }
  const DEDANS = { cafe_est: 'carrelage', cafe_ouest: 'carrelage', passages: 'carrelage', cercle: 'parquet', musique: 'parquet', lecture: 'parquet', bal: 'parquet' };
  function sol(p) { const l = etat.lieu; if (l === 'galerie') return 'pierre'; if (!DEDANS[l]) return solDehors(p);
    if (!tapis[l] && pieces[l]) { tapis[l] = []; pieces[l].root.traverse((o) => { if (/^Tapis/.test(o.name) && !/baccara/.test(o.name)) tapis[l].push(new Box3().setFromObject(o)); }); } if ((tapis[l] || []).some((b) => p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z)) return 'tapis';
    if (l === 'bal' && p.y > 4.2) return 'bois'; if (l === 'passages' && p.y > 0.12 && p.y < 3.6) return 'bois'; if (l === 'passages' && p.z > 12.3) return 'pierre'; return DEDANS[l]; }

  // ================================================================ parc
  const cellules = { pins: [], feuillus: [] }, porteurs = []; let parcFait = false;
  function semerParc() {
    parcFait = true; const L = etat.parc, C = {}; lireMasque();
    for (const s of L.jeux || []) { const t = /^Pin_\d/.test(s.nom) ? 'pins' : /^(Chene|Feuillu|Arbousier|Tamaris|Olivier)/.test(s.nom) ? 'feuillus' : null; if (!t) continue; for (let i = 0; i < s.n; i++) { const x = s.c[i * 4], y = s.c[i * 4 + 1], z = s.c[i * 4 + 2]; if (y < -400) continue; const k = t + Math.floor(x / 13) + ':' + Math.floor(z / 13), q = C[k] ??= { t, x: 0, y: 0, z: 0, n: 0 }; q.x += x; q.y += y; q.z += z; q.n++; } }
    for (const q of Object.values(C)) if (q.n >= (q.t === 'pins' ? 2 : 1)) cellules[q.t].push(V(q.x / q.n, q.y / q.n + (q.t === 'pins' ? 9 : 5), q.z / q.n));
    for (const [t, n] of [['pins', tel ? 2 : 3], ['feuillus', tel ? 1 : 2]]) for (let i = 0; i < n; i++) { const o = { position: V(0, -999, 0), t, i }; porteurs.push(o); R(o, t, deh); }
    // oiseaux : perchés dans de vrais arbres du parc, répartis ; ils se taisent quand on passe dessous
    const A = [...cellules.feuillus, ...cellules.pins].filter((p) => Math.hypot((p.x - 20) / 110, (p.z - 25) / 100) < 1), pris = []; for (let i = 0; i < 400 && pris.length < 22 && A.length; i++) { const p = A[Math.floor(alea() * A.length)]; if (pris.every((q) => q.distanceTo(p) > 15)) pris.push(p); }
    for (const p of pris) R(p, 'oiseau', { ...deh, def: { tous: [6, 19] } }); if (soir) for (const p of pris.slice(0, 8)) R(V(p.x, 0.2, p.z), 'grillons', deh);
    const g = L.ancres && L.ancres.Ancre_guignol_castelet; if (g) { const p = V(g.pos[0] - 1.5, 1.2, g.pos[2] + 3); const la = () => (etat.vie && etat.vie.enScene ? 1 : 0); temoin(R(p, 'enfants', deh), 1, la); temoin(R(V(p.x - 1.5, 1.5, p.z + 1.5), 'causeurs', deh), 0.8, la); }
  }
  const viser = (o, dt, pris) => { const L = cellules[o.t], p = walker.pos; if ((o.age = (o.age ?? 9) + dt) > 0.7 || !o.but) { o.age = 0; let m = null, md = 80; for (const c of L) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d >= md) continue; if (pris.some((q) => { const a = Math.atan2(c.x - p.x, c.z - p.z) - Math.atan2(q.x - p.x, q.z - p.z); return Math.cos(a) > 0.35; })) continue; m = c; md = d; } o.but = m; }
    if (o.but) { pris.push(o.but); if (o.position.distanceTo(o.but) > 60) o.position.copy(o.but); else o.position.lerp(o.but, 1 - Math.exp(-dt * 0.9)); } };          // le vent glisse d'un arbre à l'autre, sans saut
  const large = R(V(-60, -20, -640), 'mer', { ...deh, gain: 0.15 }); R(V(-210, 8, -430), 'cloche', { ...deh, gain: 0.9 });

  // ================================================================ personnages
  const suivre = (lire, type, o) => { const m = { position: V(0, -999, 0), lire }; lire(m.position); mobiles.push(m); const s = R(m, type, o); m.s = s; return m; };
  // RÈGLE (client, 30/12) : aucun attelage, pas, ni voix sans sa source visible ou plausible. Un attelage = un objet 3D affiché ; une rumeur = des gens présents.
  const temoins = [], affiche = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; }, tenus = new Map();
  const attelage = (o, type = 'caleche') => { if (tenus.has(o)) return tenus.get(o); const m = suivre((v) => { if (affiche(o)) { o.getWorldPosition(v); v.y += 0.5; } else v.y = -999; }, type, deh); tenus.set(o, m); return m; };
  const presents = (x, z, d) => { const F = etat.rue && etat.rue.foules; let n = 0; if (F) for (const f of [F.haut, F.bas]) if (f && !f.dort && f.acteurs) for (const A of f.acteurs) if (A.a.visible && !A.a.voiture && Math.hypot(A.a.t - x, RUE.z - A.a.s - z) < d) n++; return n; };
  const temoin = (s, base, f) => { let v = 0, t = 0; s.opts.gain = 0; temoins.push({ s, base, f: () => { if (performance.now() - t > 1000) { t = performance.now(); v = f(); } return v; } }); };
  const vus = new Set(), duos = []; let sceneFaite = false; const PAS = { ref: 1.1, max: 9, gain: 0.34, prio: 0.9 }, COUPLES = [['parc_if_sara', 'parc_im_nicola'], ['parc_pf_dora', 'parc_bm_george'], ['parc_pf_dora', 'parc_im_nicola'], ['parc_if_sara', 'parc_bm_george']];
  function accueillir() {
    const vie = etat.vie; if (vie && vie.caleche && vie.caleche.Vo) attelage(vie.caleche.Vo.g); if (vie) { if (!sceneFaite) { sceneFaite = true; for (const q of [vie.SC, vie.SG]) q && q.surEffet((e) => { const n = e.effet === 'son' && SCENES[e.id]; if (!n || !marche || !e.pos || e.pos.distanceTo(walker.pos) > 55) return; const p = e.pos.clone(), l = monde.lieuDe ? monde.lieuDe(p) : 'parc', dedans = !!DEDANS[l]; if (/^public/.test(e.id)) { p.x -= 1.5; p.z += 2.5; } if (!dedans) p.y += 0.9; S.playAt(p, n[0], { gain: n[1], rate: n[2] || 1, ref: dedans ? 1.4 : 2.5, prio: 2.6, place: dedans ? l : 'dehors' }); }); }
      vie.gens.forEach((p, i) => { if (vus.has(p)) return; vus.add(p); const lire = (v) => v.set(p.A.x, p.A.y, p.A.z); suivre(lire, 'pas', { ...deh, surface: solDehors, def: PAS }); const q = vie.gens[i - 1]; if (p.duo && q && q.duo && !duos.includes(q)) { duos.push(p, q); suivre((v) => v.set((p.A.x + q.A.x) / 2, p.A.y + 1.5, (p.A.z + q.A.z) / 2), 'causeurs', { ...deh, voix: COUPLES[(duos.length / 2 - 1) % 4] }); } }); }
    const F = etat.rue && etat.rue.foules; if (F) for (const k of ['haut', 'bas']) { const f = F[k]; if (!f || !f.acteurs) continue; f.acteurs.forEach((A) => { if (vus.has(A) || A.a.voiture) return; vus.add(A); const lire = (v) => { if (!f.dort && A.a.visible) v.set(A.a.t, RUE.y + 0.1, RUE.z - A.a.s); }; suivre(lire, 'pas', { ...deh, surface: solDehors, def: PAS }); });
      if (!f.sonne && f.acteurs.length > 3) { f.sonne = true; const COU = [['rue_ef_dora', 'rue_em_alex'], ['rue_bf_emma', 'rue_bm_daniel']]; for (let i = 0; i < 2; i++) { let cible = null, age = 9; suivre((v, dt = 0) => { if ((age += dt) > 1.5) { age = 0; const L = f.acteurs.filter((A) => A.a.visible && !A.a.voiture && /Discute|Rit|Assis/.test(A.a.geste || '')).map((A) => [Math.hypot(A.a.t - walker.pos.x, RUE.z - A.a.s - walker.pos.z), A]).sort((a, b) => a[0] - b[0]); const c = (L[i * 2] || [])[1]; if (c) cible = c; } if (cible && !f.dort) v.set(cible.a.t, RUE.y + 1.5, RUE.z - cible.a.s); else v.y = -999; }, 'causeurs', { ...deh, voix: COU[i] }); }
        } if (k === 'haut' && f.voiture && f.voiture.pret) attelage(f.voiture.g, 'charrette'); }
  }

  // ================================================================ rue et salles : sources fixes
  let rueFaite = false; const meubler = () => { rueFaite = true; temoin(R(V(0, RUE.y + 1.6, RUE.z + 0), 'rumeur', deh), 1, () => Math.min(1, presents(0, RUE.z + 0, 45) / 8)); temoin(R(V(0, RUE.y + 1.6, RUE.z + 118), 'rumeur', deh), 0.7, () => Math.min(1, presents(0, RUE.z + 118, 45) / 8)); temoin(R(V(0, RUE.y + 1.6, RUE.z + 62), 'rumeur', deh), 0.6, () => Math.min(1, presents(0, RUE.z + 62, 45) / 8)); const T = V(-4.6, RUE.y + 1, RUE.z - 9.6); temoin(R(T, 'table', { ...deh, def: { tous: [3, 8] } }), 1, () => (presents(T.x, T.z, 3) ? 1 : 0));
    { const m = R(V(-7.5, RUE.y + 1.4, RUE.z + 59), 'piano', { ...deh, gain: 0.4, def: { max: 26 } }); m.base = 0.4; musiciens.push(m); }          // le magasin de pianos, attesté : on y essaie un instrument
    for (const [x, z] of [[9, -196], [-9, -236], [8, -292]]) R(V(x, RUE.y + 9, z), 'oiseau', { ...deh, def: { tous: [9, 24] } }); };
  const SALLES = {
    cafe_est: [['comptoir', 11.4, 1.15, -10.15], ['table', 7.14, 0.8, -13.9], ['table', 12.6, 0.8, -15.7], ['causeurs', 11.5, 1.2, -13.3, ['cafe_pf_dora', 'cafe_pm_alex']], ['causeurs', 7.5, 1.2, -11.7, ['cafe_if_sara', 'cafe_em_alex']], ['causeurs', 15.6, 1.2, -16.1, ['cafe_pm_alex', 'cafe_if_sara']]],
    cafe_ouest: [['billard', -11.5, 0.9, -10.35], ['cartes', -11.5, 0.8, -13.9], ['table', -7.17, 0.8, -13.5], ['causeurs', -10.15, 1.2, -15.7, ['cafe_em_alex', 'cafe_pf_dora']], ['causeurs', -11.5, 1.2, -13.9, ['cafe_pm_alex', 'cafe_em_alex']]],
    cercle: [['jetons', -9, 0.8, -2.35], ['cartes', -9, 0.8, -2.0], ['petits_chevaux', -12.55, 1, -5.25], ['cartes', -9, 0.8, -5.45], ['causeurs', -9, 1.3, -5.6, ['bm_daniel', 'em_alex']]],
    passages: [['cuisine', 10.9, 1, -1.5]],
    musique: [['piano', 12.2, ETAGE + 1.1, -2.9], ['public', 9.2, ETAGE + 1, -2.3]],
    lecture: [['pages', -11, ETAGE + 0.9, -3.35], ['horloge', -14.2, ETAGE + 1.3, -3], ['pages', -10.7, ETAGE + 0.8, -0.5]],
    bal: [['orchestre', -1.8, ETAGE + 1.8, 7], ['public', 4.4, ETAGE + 1, 1.6], ['public', -4.4, ETAGE + 1, -1.4], ['causeurs', 4.3, ETAGE + 1.3, -1.7, ['ef_dora', 'em_alex']], ['causeurs', -4.3, ETAGE + 1.3, 1.7, ['if_sara', 'pm_alex']], ['causeurs', -2.6, ETAGE + 1.5, -6.4, ['pf_dora', 'im_nicola']]],
  }, musiciens = []; let salon = null, orchestre = null; // lu par fete.js : la valse se danse sur la mesure entendue
  for (const [l, L] of Object.entries(SALLES)) for (const [t, x, y, z, voix] of L) { const poignee = S.addSource(V(x, y, z), t, { place: l, voix, ...(t === 'causeurs' && l.startsWith('cafe') ? { gain: 0.9 } : {}), ...(t === 'orchestre' ? { gain: 0.8 } : {}), ...(l === 'musique' && t === 'piano' ? { pistes: ['piano_brahms', 'valse'], gain: 0.8 } : {}) }); const s = poignee.source; if (t === 'orchestre') orchestre = poignee; if (t === 'orchestre' || t === 'piano') { s.base = 0.8; musiciens.push(s); } if (l === 'musique' && t === 'piano') salon = poignee; }

  // ================================================================ phonographes : celui du visiteur, et celui du café (posé sur le comptoir)
  const phono = creerPhonographe(S, { gain: 0.17, depart: true }), cafe = creerPhonographe(S, { gain: 0.3, position: V(13.1, 1.45, -10.0), ordre: ['polka', 'piano_brahms', 'valse'], pause: 14, hrtf: !tel });

  // ================================================================ pas et bicyclette du visiteur
  let bob = st.bob, yp = walker.pos.y, acc = 2, pied = 1; const NIV = { gravillons: 0.5, terre: 0.55, aiguilles: 0.42, sable: 0.38, herbe: 0.4, pierre: 0.42, trottoir: 0.42, carrelage: 0.4, parquet: 0.45, bois: 0.5, tapis: 0.3 }, NOM = { gravillons: 'pas_gravillons', terre: 'pas_gravier', aiguilles: 'pas_sablon', sable: 'pas_sable', herbe: 'pas_herbe', pierre: 'pas_pierre', trottoir: 'pas_pave', carrelage: 'pas_carrelage', parquet: 'pas_parquet', bois: 'pas_bois', tapis: 'pas_tapis' };
  function marcher() {
    const db = borne(st.bob - bob, 0, 3), dy = Math.abs(walker.pos.y - yp), v = st.speedNow || 0; bob = st.bob; yp = walker.pos.y; if (v < 0.15) { acc = 2; return; }          // le premier pas vient vite
    acc += Math.max(db, dy < 1 ? dy / 0.34 * Math.PI : 0); const seuil = v > 2.9 ? 2 * Math.PI : Math.PI; if (acc < seuil) return; acc = Math.min(acc - seuil, 0.5); pied = -pied; const n = sol(walker.pos); api.dernierSol = n; api.pas++;
    S.deSoi(NOM[n] || NOM.gravillons, { gain: 0.5 * NIV[n] * borne(0.55 + v * 0.18, 0.5, 1.15) * (0.85 + 0.3 * alea()), rate: (1 + 0.025 * pied) * (0.96 + 0.08 * alea()), salle: DEDANS[etat.lieu] ? 0.55 : 0.25 }); }
  const pneu = { gravier: S.boucleDeSoi('velo_gravier'), terre: S.boucleDeSoi('velo_terre'), dur: S.boucleDeSoi('velo_dur') }, chaine = S.boucleDeSoi('velo_chaine'); let vMoy = 0, calme = 1, grince = 5, dernierCoup = -9;
  function rouler(dt, a) { const v = a ? st.speedNow || 0 : 0, k = borne(v / 5.2, 0, 1.4), n = v > 0.2 ? sol(walker.pos) : '', t = n === 'gravillons' ? 'gravier' : /pierre|trottoir|bois/.test(n) ? 'dur' : 'terre'; if (n) api.dernierSol = n;
    vMoy += (v - vMoy) * Math.min(1, dt * 1.5); calme += ((v > 1 && Math.abs(v - vMoy) < 0.4 ? 0.6 : 1) - calme) * Math.min(1, dt * 0.7);          // à allure régulière, l'oreille s'habitue : le roulement s'efface
    for (const q in pneu) pneu[q].regler(q === t ? 0.16 * calme * k ** 0.8 : 0, 0.72 + 0.32 * k); chaine.regler(v > 0.2 ? 0.27 * calme * Math.min(1, 0.3 + k) : 0, Math.max(0.15, k));
    if (v > 1 && (grince -= dt * k) < 0) { grince = 3 + 9 * alea(); S.deSoi('velo_grincement', { gain: 0.04 + 0.03 * alea(), rate: 0.9 + 0.2 * alea(), salle: 0.1 }); } }
  const sonner = () => { if (!marche) allumer(true); const t = performance.now(); if (t - dernierCoup > 350) { dernierCoup = t; S.deSoi('sonnette', { gain: 0.32, salle: 0.3 }); } };
  addEventListener('keydown', (e) => { if (e.code === 'KeyB' && etat.depl && etat.depl.aVelo) sonner(); });

  // ================================================================ à chaque image
  let tL = 9, tV = 0, tU = 9, h = 0; const posMer = () => { const p = walker.pos, l = etat.lieu; if (p.y < -12) return 0.35 + 1.2 * borne((-p.z - 200) / 130, 0, 1); if (p.y > 9 && l === 'parc') return 2.4; return l === 'galerie' ? (p.z < 0 ? 1.7 : 0.6) : p.z < -30 ? 0.7 : 0.18; };
  // Pour l'équipe des salons : ce qui se joue au salon de musique. violon = vrai pendant la valse (piano et cordes), faux pendant la pièce pour piano seul ou la pause.
  const salonJoue = () => { const q = salon && salon.position(); return { joue: !!(marche && q && q.piste), violon: !!(marche && q && q.piste === 'valse'), piste: q ? q.piste : null, t: q ? q.t : 0 }; };
  /* attelage(objet, 'caleche' | 'charrette') : le son suit l'objet, se tait quand il est masqué ou à l'arrêt */
  const api = { attelage, salonJoue, moteur: S, get orchestre() { return orchestre; }, pas: 0, dernierSol: '', allumer, phono, cafe, sonner, sol, solDehors, get marche() { return marche; }, maj(dt) {
    const a = !!(etat.depl && etat.depl.aVelo); if ((tU += dt) > 0.5 && bs.clo) { tU = 0; bs.clo.hidden = !a; const v = document.getElementById('vieB'), b = v && !v.hidden ? v.offsetTop + v.offsetHeight + 8 : 0; boite.style.top = Math.max(b, 122) + 'px'; }
    if (!marche) { bob = st.bob; yp = walker.pos.y; return; }
    if (etat.parc && !parcFait) semerParc(); if (!rueFaite && etat.rue) meubler(); if ((tL += dt) > 1) { tL = 0; accueillir(); }
    S.setPlace(walker.pos.y < -12 ? 'rue' : LIEUX[etat.lieu] ? etat.lieu : 'parc'); h += dt; if ((tV += dt) > 0.4) { tV = 0; S.setWeather({ vent: 0.42 + 0.2 * Math.sin(h * 0.21) + 0.14 * Math.sin(h * 0.53 + 1), pluie: 0 }); large.opts.gain = posMer(); }
    for (const m of mobiles) m.lire(m.position, dt); if (parcFait) { const P = { pins: [], feuillus: [] }; for (const o of porteurs) viser(o, dt, P[o.t]); }
    for (const w of temoins) w.s.opts.gain += (w.base * w.f() - w.s.opts.gain) * Math.min(1, dt * 1.5);
    if (a) { rouler(dt, true); bob = st.bob; yp = walker.pos.y; } else { rouler(dt, false); marcher(); }
    const chez = etat.lieu.startsWith('cafe') ? 'cafe_est' : etat.lieu, e = chez === 'cafe_est' && etat.lieu === 'cafe_est' ? null : cloison('cafe_est', walker.pos.y < -12 ? 'rue' : etat.lieu === 'cafe_ouest' ? 'passages' : etat.lieu);
    // Une seule musique à la fois : le phonographe du visiteur, sinon la salle où l'on est, sinon la plus proche.
    const maitre = phono.actif ? 'phono' : walker.pos.y < -12 ? 'magasin' : etat.lieu === 'musique' ? 'musique' : /^(cafe|passages|cercle)/.test(etat.lieu) || (!DEDANS[etat.lieu] && walker.pos.y < 3 && walker.pos.distanceTo(cafe.position) < 14) ? 'cafe' : 'bal';
    for (const s of musiciens) { const g = (s.place === 'dehors' ? 'magasin' : s.place) === maitre ? s.base : 0.0001; s.opts.gain += (g - s.opts.gain) * Math.min(1, dt * 2.5); }
    phono.maj(dt); cafe.maj(dt, { proche: maitre === 'cafe' && walker.pos.y > -12 && walker.pos.y < 3 && walker.pos.distanceTo(cafe.position) < 26, ecran: e });
    S.update(dt);
  } };
  peindre(); if (!marche && aide && aide.hidden && voulu && navigator.userActivation && navigator.userActivation.hasBeenActive) allumer(true, false);
  return api;
}
