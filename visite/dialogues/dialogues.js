// dialogues.js — on s'approche, on entend une phrase ; on s'arrête, on parle. Module sans dépendance (ni three.js), textes dans dialogues.json et habitants.json.
//   brancher(monde)              -> branche tout sur la visite (parc, cafés, rue) ; rend { maj(dt), … }
//   creerDialogues({ … })        -> le moteur seul, pour une page d'essai ou un autre décor
// Une « personne » : { id, modele, x, y, z, haut?, texteSeul?, figer(), tenir(dt, cible, parle), relacher() } ; id absent = passant anonyme (une phrase, pas de conversation).
// Voix plus tard : option voix({ id, partie, texte }) -> { arreter() } ; partie = passant.0, ouverture, choix.0, fin, echo.<clé>. Le texte reste toujours affiché.
const PRES = 4.2, LOIN = 5.6, CLE = 'arcachon1905.dialogues.v1', PI = Math.PI;
const tourner = (yaw, vise, pas) => { const e = Math.atan2(Math.sin(vise - yaw), Math.cos(vise - yaw)); return yaw + Math.max(-pas, Math.min(pas, e)); };

export function creerMemoire(cle = CLE) { // navigation privée, stockage plein ou interdit : on garde tout en mémoire vive
  let m = { entendu: {}, parle: {}, cles: {}, echos: {} }; try { const l = JSON.parse(localStorage.getItem(cle)); if (l && typeof l === 'object') for (const k in m) if (l[k] && typeof l[k] === 'object') m[k] = l[k]; } catch { /* rien */ }
  const ecrire = () => { try { localStorage.setItem(cle, JSON.stringify(m)); } catch { /* rien */ } };
  return { get m() { return m; }, ecrire, oublier() { m = { entendu: {}, parle: {}, cles: {}, echos: {} }; try { localStorage.removeItem(cle); } catch { /* rien */ } } };
}

const CSS = `.dlg-b{position:absolute;left:0;top:0;max-width:min(260px,70vw);background:#fbf7eef2;color:#2a211c;border-radius:14px;padding:7px 12px;font:500 16px/1.32 system-ui,sans-serif;opacity:0;transition:opacity .25s;pointer-events:none;will-change:transform;z-index:4}.dlg-b::after{content:"";position:absolute;left:50%;bottom:-7px;margin-left:-7px;border:7px solid transparent;border-top-color:#fbf7eef2;border-bottom:0}
.dlg-p{position:absolute;left:50%;bottom:112px;transform:translateX(-50%);min-height:50px;max-width:62vw;padding:0 20px;border:0;border-radius:25px;background:#7a2a1e;color:#fff;font:600 18px system-ui,sans-serif;box-shadow:0 2px 10px #0006;z-index:5}.dlg-p kbd,.dlg-c kbd{font:600 13px system-ui;border:1px solid currentColor;border-radius:4px;padding:0 5px;margin-right:8px;opacity:.75}
.dlg-c{position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(620px,calc(100% - 20px));max-height:64%;overflow:auto;background:#fbf7ee;color:#2a211c;border-radius:16px;padding:12px 16px 14px;font:18px/1.42 system-ui,sans-serif;box-shadow:0 4px 24px #0007;z-index:6}
.dlg-c header{display:flex;gap:10px;align-items:flex-start;justify-content:space-between}.dlg-c header b{font-size:18px}.dlg-c header small{display:block;font-size:14px;color:#6b5a4a}.dlg-c .t{margin:6px 0 8px}.dlg-c .n{margin:-2px 0 10px;font-size:15px;color:#7a2a1e}.dlg-c .n:empty{display:none}
.dlg-c button{display:block;width:100%;min-height:48px;margin-top:8px;padding:8px 14px;text-align:left;border:1px solid #b9ab93;border-radius:12px;background:#fff;color:inherit;font:500 17px/1.3 system-ui,sans-serif;touch-action:manipulation}.dlg-c header button{width:48px;margin:-4px -6px 0 0;padding:0;text-align:center;border:0;background:none;font-size:24px;flex:none}.dlg-c button:focus-visible,.dlg-p:focus-visible{outline:3px solid #7a2a1e;outline-offset:2px}
.dlg-b[hidden],.dlg-p[hidden],.dlg-c[hidden]{display:none}@media (pointer:coarse){.dlg-p kbd,.dlg-c kbd{display:none}}@media (prefers-reduced-motion:reduce){.dlg-b{transition:none}}`;

/** personnes() est relu 5 fois par seconde ; visiteur() rend { x, y, z, regard:[x,z] } ; camera : une PerspectiveCamera de three. */
export function creerDialogues({ habitants, dialogues, hote, personnes, visiteur, camera, libre = () => true, voix = null, surEvenement = null, memoire = creerMemoire() }) {
  const H = Object.fromEntries(habitants.habitants.map((h) => [h.id, h])), D = dialogues.dialogues, AN = dialogues.anonymes || {}, el = (t, c, p = hote) => { const e = document.createElement(t); e.className = c; p.append(e); return e; };
  if (!document.getElementById('dlg-css') && !document.querySelector('link[href$="css/style.css"]')) { const s = document.createElement('style'); s.id = 'dlg-css'; s.textContent = CSS; document.head.append(s); }
  const bulle = el('div', 'dlg-b'), bouton = el('button', 'dlg-p'), carte = el('section', 'dlg-c'); bulle.setAttribute('aria-hidden', 'true'); bouton.type = 'button'; bouton.hidden = carte.hidden = true; carte.setAttribute('role', 'dialog'); carte.setAttribute('aria-label', 'Conversation');
  const API = {}; const E = { cible: null, conv: null, dit: null, liste: [], age: 9, horloge: 0 }, repos = new Map(), dernier = new Map(); let son = null, vu = null, va = 0;
  const evt = (type, o = {}) => { if (surEvenement) try { surEvenement({ type, ...o }); } catch (e) { console.error('dialogues', e); } };
  const parler = (id, partie, texte) => { try { son && son.arreter && son.arreter(); son = voix ? voix({ id, partie, texte }) || null : null; } catch { son = null; } evt('parole', { id, partie, texte }); };
  const cle = (p) => p.cle || p.id || p.modele;
  // --- la phrase entendue en passant
  function entendre(p) {
    const L = p.id ? D[p.id].passant : AN[p.modele]; if (!L || !L.length) return; const k = cle(p); if (E.horloge < (repos.get(k) || 0)) return; const m = memoire.m.entendu, n = p.id ? (m[p.id] || 0) : Math.floor(Math.random() * L.length), i = p.id ? n % L.length : n === dernier.get(p.modele) ? (n + 1) % L.length : n;
    if (p.id) { m[p.id] = n + 1; memoire.ecrire(); } dernier.set(p.modele, i); repos.set(k, E.horloge + (p.id ? 35 : 60)); bulle.textContent = L[i]; bulle.style.opacity = 1; E.dit = { p, fin: E.horloge + 1.8 + L[i].length * 0.055 }; parler(p.id || p.modele, 'passant.' + i, L[i]);
  }
  function placer(p) { // au-dessus de la tête, jamais hors de l'écran
    const a = camera.matrixWorldInverse.elements, b = camera.projectionMatrix.elements, x = p.x, y = p.y + (p.haut || 1.95), z = p.z, X = a[0] * x + a[4] * y + a[8] * z + a[12], Y = a[1] * x + a[5] * y + a[9] * z + a[13], Z = a[2] * x + a[6] * y + a[10] * z + a[14]; if (Z > -0.2) return false;
    const w = hote.clientWidth, h = hote.clientHeight, sx = (b[0] * X + b[8] * Z) / -Z * 0.5 + 0.5, sy = 0.5 - (b[5] * Y + b[9] * Z) / -Z * 0.5; if (sx < -0.1 || sx > 1.1) return false; const lw = bulle.offsetWidth, lh = bulle.offsetHeight; bulle.style.transform = `translate(${Math.max(8, Math.min(w - lw - 8, sx * w - lw / 2)).toFixed(1)}px,${Math.max(72, Math.min(h * 0.62, sy * h - lh - 12)).toFixed(1)}px)`; return true;
  }
  // --- la conversation
  const ferme = () => { carte.hidden = true; carte.replaceChildren(); };
  function finir(raison = 'fin') { const c = E.conv; if (!c) return; E.conv = null; ferme(); if (API.surFin) API.surFin(); try { c.p.relacher && c.p.relacher(); } catch (e) { console.error('dialogues', e); } try { son && son.arreter && son.arreter(); } catch { /* rien */ } son = null; repos.set(cle(c.p), E.horloge + 25); evt('fin', { id: c.id, raison }); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); }
  function peindre(texte, note, choix) {
    const c = E.conv, h = H[c.id], tete = document.createElement('header'), qui = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'), x = document.createElement('button'), t = document.createElement('p'), n = document.createElement('p');
    b.textContent = h.prenom.charAt(0).toUpperCase() + h.prenom.slice(1) + (h.surnom && h.surnom !== h.prenom ? `, dit${h.genre === 'f' ? 'e' : ''} « ${h.surnom} »` : ''); s.textContent = `${h.metier.charAt(0).toUpperCase() + h.metier.slice(1)}. Aujourd’hui : ${h.veut}.`; x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Reprendre ma promenade'); x.onclick = () => finir('visiteur'); qui.append(b, s); tete.append(qui, x); t.className = 't'; t.setAttribute('role', 'status'); t.textContent = `« ${texte} »`; n.className = 'n'; n.textContent = note || '';
    c.choix = choix; carte.replaceChildren(tete, t, n, ...choix.map(([libelle, f], i) => { const q = document.createElement('button'), k = document.createElement('kbd'); q.type = 'button'; k.textContent = choix.length > 1 ? i + 1 : 'E'; q.append(k, libelle); q.onclick = f; return q; })); carte.hidden = false; carte.scrollTop = 0; c.vu = [texte, note, choix]; if (API.surCarte) API.surCarte(carte, c);
  }
  function commencer(p = E.cible) {
    if (!p || !p.id || p.texteSeul || E.conv || !D[p.id]) return false; const d = D[p.id], M = memoire.m, fait = (M.echos[p.id] ||= {}), echo = d.echos.find((e) => M.cles[e.si] && !fait[e.si]); E.conv = { id: p.id, p, etape: 0 }; E.dit = null; bulle.style.opacity = 0; bouton.hidden = true; try { p.figer && p.figer(); } catch (e) { console.error('dialogues', e); }
    evt('debut', { id: p.id }); if (echo) { fait[echo.si] = 1; memoire.ecrire(); } const o = echo ? echo.texte : d.ouverture; parler(p.id, echo ? 'echo.' + echo.si : 'ouverture', o); peindre(o, '', d.choix.map((q, i) => [q.vous, () => repondre(i)])); return true;
  }
  function repondre(i) { const c = E.conv; if (!c || c.etape) return; const d = D[c.id], q = d.choix[i]; if (!q) return; c.etape = 1; (memoire.m.parle[c.id] ||= {})[i] = 1; if (q.cle) memoire.m.cles[q.cle] = 1; memoire.ecrire(); evt('choix', { id: c.id, choix: i, cle: q.cle }); parler(c.id, 'choix.' + i, q.reponse); peindre(q.reponse, q.consequence, [['Écouter encore', saluer]]); }
  function saluer() { const c = E.conv; if (!c || c.etape !== 1) return; c.etape = 2; parler(c.id, 'fin', D[c.id].fin); peindre(D[c.id].fin, '', [['Bonne route !', () => finir('salut')]]); }
  bouton.onclick = () => commencer();
  const touche = (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '')) return; const c = E.conv; if (e.code === 'KeyE') { if (!c) { if (!bouton.hidden) commencer(); } else if (c.choix.length === 1) c.choix[0][1](); } else if (c && c.choix.length > 1 && /^(Digit|Numpad)[12]$/.test(e.code)) c.choix[+e.code.slice(-1) - 1][1](); else if (c && e.code === 'Escape') finir('visiteur'); }; addEventListener('keydown', touche);

  function maj(dt) {
    E.horloge += dt; const v = visiteur(), dist = (p) => Math.hypot(p.x - v.x, p.z - v.z); va += ((vu ? Math.hypot(v.x - vu.x, v.z - vu.z) / Math.max(dt, 1e-3) : 0) - va) * Math.min(1, dt * 5); vu = { x: v.x, z: v.z };
    if (E.conv) { const c = E.conv; if (c.p.perdu && c.p.perdu() || dist(c.p) > LOIN || !libre()) return finir('eloigne'); if (c.p.tenir) c.p.tenir(dt, v, c.etape < 2); return; }
    if ((E.age += dt) > 0.2) { E.age = 0; E.liste = libre() ? personnes() : [];
      let m = null, s = 9; for (const p of E.liste) { const d = dist(p); if (d > PRES || Math.abs(p.y - v.y) > 2) continue; const f = v.regard ? ((p.x - v.x) * v.regard[0] + (p.z - v.z) * v.regard[1]) / (d || 1) : 1; if (f < 0.25) continue; const q = d + (1 - f) * 2 + (p.id ? 0 : 1.2) + (p.id && !D[p.id] ? 9 : 0) - (E.cible && cle(p) === cle(E.cible) ? 0.4 : 0); if (q < s) { s = q; m = p; } }
      E.cible = m; if (m && !E.dit && va < 3.2) entendre(m); const peut = !!(m && m.id && !m.texteSeul && va < 3.2); if (peut) { const n = H[m.id].prenom, t = 'Parler à ' + n; if (bouton.dataset.t !== t) { bouton.dataset.t = t; const k = document.createElement('kbd'); k.textContent = 'E'; bouton.replaceChildren(k, t.replace('à le ', 'au ')); } } bouton.hidden = !peut; }
    if (E.dit) { const q = E.liste.find((p) => cle(p) === cle(E.dit.p)) || E.dit.p; if (E.horloge > E.dit.fin || dist(q) > PRES + 2.5 || !placer(q)) { bulle.style.opacity = 0; E.dit = null; } }
  }
  return Object.assign(API, { dire(t) { const c = E.conv; if (!c) return; parler(c.id, 'libre', t); peindre(t, '', c.vu[2]); }, redire() { if (E.conv) peindre(...E.conv.vu); }, maj, etat: E, _tous: () => personnes(), commencer, repondre, saluer, finir, memoire, H, D, detruire() { finir('fermeture'); removeEventListener('keydown', touche); bulle.remove(); bouton.remove(); carte.remove(); } });
}

// ---- adaptateurs : ils lisent la visite et retiennent les gens, sans modifier aucun fichier des autres équipes ------------------------------------
/** Rue (ballet.js, figurants.js). Le meneur s'arrête, ses compagnons avec lui ; la voiture se range au pas. */
// Le ballet a deux impasses : un passant face à la voiture arrêtée, chacun attendant l'autre ; deux passants serrés, l'un à un pas de son but. Au bout de 15 s, celui qui gêne passe à l'étape suivante.
function desserrer(B) { const V = B.V, t = B.T.t; if (V.v > 0.03) V._arret = t; const barre = t - (V._arret ??= t) > 15; for (const a of B.A) { const e = a.g.etapes && a.g.etapes[a.k]; if (!e || !e.va || !a.C || !a.visible || a.v > 0.05) { a._arret = t; continue; } if (t - (a._arret ??= t) < 15) continue; if (a.C.l - a.u < 1.2 || barre && Math.abs(a.t - V.voie) < 1.3 && Math.abs(a.s - V.s) < 7) { a.C = { ...a.C, l: a.u }; a._arret = t; } } }
export function gensDeLaRue(rue, ids, pose = { x: 0, y: -21.7, z: -262.4 }) {
  if (rue.foules && rue.foules.haut && !rue.foules.haut.dort && rue.foules.haut.ballet) desserrer(rue.foules.haut.ballet);
  const L = []; for (const [cote, F] of Object.entries(rue.foules || {})) { if (!F || F.dort) continue; const n = {}, B = F.ballet, par = Object.fromEntries((B ? B.A : []).map((a) => [a.g.nom, a]));
    for (const f of F.acteurs) { const a = f.a, nom = a.g.nom, k = (n[nom] = (n[nom] ?? -1) + 1), base = `rue.${cote} ${nom}`, id = ids[k ? base + ' ' + k : base]; if (!a.visible) continue; const w = f.tient.matrixWorld.elements, conduit = !!a.voiture && !!(B && cote === 'haut'), p = { cle: base + k, id, modele: a.g.modele || nom, x: w[12], y: w[13], z: w[14], haut: a.g.enfant ? 1.42 : a.g.assis || a.voiture ? 1.5 : 1.95 }; if (!a.voiture) { p.x = a.t + pose.x; p.y = a.z + pose.y; p.z = pose.z - a.s; }
      if (id) Object.assign(p, conduit ? arretVoiture(B, p) : a.voiture ? {} : arret(a.g.suit ? par[a.g.suit] : a, a, B, pose, p)); L.push(p); } }
  return L;
}
function arretVoiture(B, p) { let s; return { figer() { s = B.V.s; }, tenir() { B.V.v = 0; B.V.s = s; }, relacher() {}, perdu: () => !B.V.visible, p }; }
function arret(m, a, B, pose, p) { // m : celui qu'on arrête (le meneur du groupe) ; a : celui à qui l'on parle
  if (!m || m.g.assis) return { tenir(dt, v, parle) { void v; void parle; } }; let g0, etat; const fixe = !m.g.va && !(m.g.etapes && m.g.etapes.length);
  return { perdu: () => !a.visible,
    figer() { g0 = m.g; etat = { k: m.k, C: m.C, u: m.u, reste: m.reste, face: m.face, geste: m.geste, seul: m.seul, bloque: 0 }; if (fixe) return; m.v = 0; m.g = { ...g0, va: undefined, etapes: g0.etapes && g0.etapes.length ? [{ ici: 1e9, geste: 'Attente', vers: [m.t, m.s - 1] }] : [] }; if (m.g.etapes.length) { m.k = 0; m.reste = 1e9; } },
    tenir(dt, v, parle) { p.x = a.t + pose.x; p.z = pose.z - a.s; const vise = Math.atan2(v.x - (m.t + pose.x), v.z - (pose.z - m.s)); if (g0 && !g0.pose) { m.face = vise; if (fixe || g0.va) m.yaw = tourner(m.yaw, vise, 2 * dt); } if (!fixe) m.v = 0; if (!a.g.enfant && !a.g.pose) a.geste = parle && !a.g.ombrelle ? 'Discute' : 'Attente'; },
    relacher() { if (!g0) return; if (!fixe) { m.g = g0; Object.assign(m, etat); m.v = 0; const e = g0.etapes && g0.etapes[m.k];
      if (e && e.rdv && !m.seul) { const q = B.R[e.rdv]; if (!q || q.fini || !q.la.has(m)) { m.seul = true; m.reste = 0; } } // le rendez-vous est passé pendant qu'on causait : il reprend sa route
      if (e && e.hote) for (const n of e.hote) { const q = B.R[n]; if (q && q.fini && !B.A.some((x) => x !== m && x.g.etapes && x.g.etapes[x.k] && x.g.etapes[x.k].rdv === n)) delete B.R[n]; } } a.geste = 'Attente'; g0 = null; } };
}
/** Parc et cafés (vie.js, vie-cafes.js). Un acteur pris dans une scène n'est jamais arrêté : on l'entend, c'est tout. */
export function gensDuParc(vie, ids, camera) {
  const L = [], mod = (A) => String(A.id || '').replace(/^loin_/, '');
  (vie.gens || []).forEach((q, i) => { const A = q.A; if (!A || q.failed) return; const id = ids['parc.' + i], p = { cle: 'parc.' + i, id, modele: mod(A) || (q.genre === 'f' ? 'dame_jeune' : 'monsieur_canotier'), x: A.x, y: A.y, z: A.z };
    if (id) { const duo = q.duo ? vie.gens.find((r) => r !== q && r.duo && r.B === q.B && !r.failed && Math.hypot(r.A.x - A.x, r.A.z - A.z) < 1.6) : null, tous = duo ? [q, duo] : [q]; let faits = []; Object.assign(p, { perdu: () => !!q.failed, figer() { faits = tous.slice(); for (const r of faits) r.arret = 1e9; }, tenir(dt, v) { for (const r of faits) if (!r.failed) { r.arret = 1e9; if (r.A.v < 0.06) r.A.yaw = tourner(r.A.yaw, Math.atan2(v.x - r.A.x, v.z - r.A.z), 2 * dt); r.A.regarder && r.A.regarder(() => camera.position); } p.x = A.x; p.z = A.z; }, relacher() { for (const r of faits) { r.arret = r.failed ? r.arret : 0.4; if (r.failed) r.arret = 0; else r.A.regarder && r.A.regarder(null); } } }); } L.push(p); });
  const scene = (S, nom, texteSeul) => { if (S) for (const A of S.liste) if (!A.rendu && !A.passant && !A.regie && (nom !== 'parc.guignol')) L.push({ cle: nom + A.role, id: nom === 'cafe' ? ids['cafe.' + (/client/.test(A.role) ? (S.def.id.startsWith('absinthe') ? 'habitue' : 'client') : A.role)] : ids[`${nom} ${A.role}`], modele: mod(A), x: A.x, y: A.y, z: A.z, haut: A.enfant ? 1.4 : 1.95, texteSeul }); };
  for (const S of (vie.SC && vie.SC.actives) || []) scene(S, 'parc.chute', true);
  const C = vie.cafes; if (C) { (C.gens || []).forEach((A, i) => { if (A.holder && !A.holder.visible) return; L.push({ cle: 'cafe.' + i, id: ids['cafe.' + i], modele: mod(A), x: A.x, y: A.y, z: A.z, haut: 1.5 }); }); for (const M of [C.SE, C.SO]) for (const S of (M && M.actives) || []) scene(S, 'cafe', false); }
  return L;
}

/** Les deux lignes de monde.js : voir INTEGRATION.md. */
export async function brancher(monde, options = {}) { const { brancherMicro } = await import('./micro.js?v=12302011');
  const base = new URL('./', import.meta.url), lire = async (f) => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(f + ' : ' + r.status); return r.json(); }, [habitants, dialogues] = await Promise.all([lire('habitants.json'), lire('dialogues.json')]), ids = {}; for (const h of habitants.habitants) for (const p of h.presences) ids[p] = h.id;
  const { etat, walker, camera } = monde, hote = document.getElementById('stage') || document.body, cache = () => ['plan', 'aide'].some((i) => { const e = document.getElementById(i); return e && !e.hidden && e.getClientRects().length; });
  const Dia = creerDialogues({ habitants, dialogues, hote, camera, libre: () => !cache(), visiteur: () => { const p = walker.pos, y = walker.state.yaw; return { x: p.x, y: p.y, z: p.z, regard: [-Math.sin(y), -Math.cos(y)] }; },
    personnes: () => { const bas = walker.pos.y < -12, L = []; try { if (bas && etat.rue) L.push(...gensDeLaRue(etat.rue, ids)); else if (!bas && etat.vie) L.push(...gensDuParc(etat.vie, ids, camera)); } catch (e) { if (!etat.erreurs.includes('dialogues : ' + e.message)) etat.erreurs.push('dialogues : ' + e.message); } return L; }, ...options }); Dia.micro = brancherMicro(Dia); return Dia;
}
