// jumeaux.js — le jumeau d'un commerce d'aujourd'hui : le commerçant répond avec les vraies informations du magasin (jumeaux.json), jamais avec une invention.
// Sans serveur : la question est comprise ici (mots, fautes, sons), la réponse est une fiche rédigée et sourcée. Ce qui n'est pas dans la fiche : « je ne sais pas », et l'on dit où demander.
import { nu, proche } from './parole.js?v=01020014';
const VIDES = new Set('je tu il elle on nous vous le la les l un une des de du d a au aux et ou en y ce c cette ces se me te que qu est es suis sont ai as avez j m t s n moi toi pour avec dans sur pas ne si plus bien tres fait faire peut peux pouvez puis veux voudrais quoi qui avoir etre votre vos mon ma mes chez comme'.split(' '));
// mots qui ne disent pas de QUOI l'on parle : ils appuient une fiche, ils ne suffisent jamais à la choisir
const VAGUES = new Set('vendez vendre vente choix gamme maison origine origines boisson special local locaux annee recommandez conseillez conseil ici'.split(' '));
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const h = (x) => `${Math.floor(x)} h${x % 1 ? ' ' + String(Math.round((x % 1) * 60)).padStart(2, '0') : ''}`;
/** L'heure d'Arcachon, où que soit le visiteur. */
export function maintenant(d = new Date()) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((q) => [q.type, q.value])); return { j: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), h: +p.hour + +p.minute / 60, date: p.day + '/' + p.month }; }
const FERIES = new Set(['01/01', '01/05', '08/05', '14/07', '15/08', '01/11', '11/11', '25/12']);
/** { ouvert, texte } ou null si les horaires sont inconnus. */
export function etat(F, m = maintenant()) { if (!F || !F.horaires) return null; const H = F.horaires[m.j] || [], c = H.find(([a, b]) => m.h >= a && m.h < b), ferie = FERIES.has(m.date); if (ferie) return { ouvert: null, texte: 'Jour férié : horaires à vérifier' }; if (c) return { ouvert: true, texte: `Ouvert, ferme à ${h(c[1])}` }; const s = H.find(([a]) => a > m.h); if (s) return { ouvert: false, texte: `Fermé, ouvre à ${h(s[0])}` }; for (let k = 1; k < 8; k++) { const q = (F.horaires[(m.j + k) % 7] || [])[0]; if (q) return { ouvert: false, texte: `Fermé, ouvre ${k === 1 ? 'demain' : JOURS[(m.j + k) % 7]} à ${h(q[0])}` }; } return { ouvert: false, texte: 'Fermé' }; }
/** Les horaires, dits simplement : les jours qui se suivent et se ressemblent sont regroupés. */
export function horaires(F) { const O = [1, 2, 3, 4, 5, 6, 0], t = (j) => (F.horaires[j] || []).map(([a, b]) => `de ${h(a)} à ${h(b)}`).join(' et ') || 'fermé', G = []; for (const j of O) { const x = t(j), g = G[G.length - 1]; if (g && g.x === x) g.b = j; else G.push({ a: j, b: j, x }); } return G.map((g) => `${g.a === g.b ? 'le ' + JOURS[g.a] : 'du ' + JOURS[g.a] + ' au ' + JOURS[g.b]}, ${g.x}`).join(' ; ').replace(/^./, (c) => c.toUpperCase()) + '.'; }
const COMMUN = {
  ouvert: ['ouvert', 'ouverts', 'ouverte', 'ferme', 'fermes', 'ouvrez', 'fermez', 'maintenant'], horaires: ['horaire', 'horaires', 'heures', 'heure', 'ouverture', 'fermeture', 'dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'quand'],
  adresse: ['adresse', 'situe', 'trouver', 'numero', 'venir', 'acces', 'aller', 'parking'], contact: ['telephone', 'appeler', 'mail', 'email', 'joindre', 'contacter', 'contact', 'site', 'internet', 'reserver'], prix: ['prix', 'combien', 'coute', 'cher', 'tarif', 'tarifs', 'euros'],
};
const C = (texte, i) => ({ texte, intention: 'jumeau', valeurs: { i } });
export function creerJumeaux(donnees) {
  const M = donnees.magasins, parPersonne = new Map(), tours = new Map(); for (const k in M) (M[k].personnes || []).forEach((p) => parPersonne.set(p, k));
  const de = (id) => { const k = parPersonne.get(id); return k ? { cle: k, ...M[k] } : null; };
  const statut = (F) => { const e = etat(F); return e ? e.texte : ''; };
  /** Les questions proposées : d'abord le rayon de la personne, puis ce que tout le monde demande. */
  function sujets(id) { const F = de(id); if (!F) return []; const n = tours.get(id) || new Set(), L = F.fiches.map((f, i) => [f, i]), miens = L.filter(([f]) => f.qui === id), autres = L.filter(([f]) => f.qui !== id && f.titre), T = [...miens, ...autres].filter(([f, i]) => f.titre && !n.has(i)); return [...T.slice(0, 3).map(([f, i]) => C(f.titre, i)), ...(n.has('ouvert') ? [] : [C('Êtes-vous ouvert maintenant ?', 'ouvert')]), ...T.slice(3).map(([f, i]) => C(f.titre, i))]; }
  function rendre(id, F, i, extra = []) { const n = tours.get(id) || new Set(); tours.set(id, n); n.add(i); const suite = (t, note = '') => { const S = [...extra, ...sujets(id)].filter((q, k, L) => q.valeurs.i !== i && L.findIndex((x) => x.valeurs.i === q.valeurs.i) === k).slice(0, 3); return { texte: t, note, oui: true, choix: S, suite: true }; };
    if (typeof i === 'number') { const f = F.fiches[i]; const S = (f.suite || []).map((t) => F.fiches.findIndex((g) => g.id === t)).filter((k) => k >= 0 && F.fiches[k].titre && !n.has(k)).map((k) => C(F.fiches[k].titre, k)); extra = [...S, ...extra]; return suite(f.r, f.note || ''); }
    if (i === 'ouvert') return F.horaires ? suite(`${{ true: 'Oui, entrez !', false: 'Pas en ce moment.', null: 'Aujourd’hui, c’est à vérifier.' }[String(etat(F).ouvert)]} ${etat(F).texte}. ${horaires(F)}`, F.sourceHoraires || '') : suite('Mes horaires ne sont pas encore notés ici. Un coup d’œil à la porte du magasin vous renseignera.');
    if (i === 'horaires') return F.horaires ? suite(horaires(F), `En ce moment : ${statut(F).toLowerCase()}. ${F.sourceHoraires || ''}`) : rendre(id, F, 'ouvert');
    if (i === 'adresse') return suite(`Au ${F.num}, ${F.rue}.${F.repere ? ' ' + F.repere : ''}`); if (i === 'contact') return suite(F.contact || 'Je n’ai pas encore de numéro à vous donner. Le plus simple : pousser la porte.');
    if (i === 'prix') return suite(F.prix || 'Les prix changent, je ne voudrais pas vous dire une bêtise : ils sont affichés au magasin.'); return null; }
  /** Rend une réponse de parole.js, ou null pour laisser parler le personnage. */
  function repondre(id, demande) { const F = de(id); if (!F) return null; if (typeof demande !== 'string') return demande.intention === 'jumeau' ? rendre(id, F, demande.valeurs.i) : null;
    const W = nu(demande).split(' ').filter((w) => w && !VIDES.has(w)), T = ' ' + nu(demande) + ' '; if (!W.length) return null; const N = []; let jour = JOURS.findIndex((x) => W.some((w) => proche(w, x) > 0.8)); if (jour < 0 && /\bapres demain\b/.test(T)) jour = (maintenant().j + 2) % 7; else if (jour < 0 && /\bdemain\b/.test(T)) jour = (maintenant().j + 1) % 7; if (jour >= 0 && F.horaires) { const H = F.horaires[jour]; return { ...rendre(id, F, 'horaires'), texte: H.length ? `Le ${JOURS[jour]}, oui : ${H.map(([a, b]) => `de ${h(a)} à ${h(b)}`).join(' et ')}.` : `Non, le ${JOURS[jour]}, le magasin est fermé.` }; }
    F.fiches.forEach((f, i) => { let s = 0, v = 0;
      for (const m of f.mots) if (m.includes(' ') && T.includes(' ' + nu(m) + ' ')) s += 1.6;
      for (const w of W) { let b = 0, vague = false; for (const m of f.mots) { if (m.includes(' ')) continue; const q = proche(w, nu(m)); if (q <= 0.68) continue; const g = VAGUES.has(nu(m)), x = q * (g ? 0.4 : f.fort && f.fort.includes(m) ? 1.6 : 1); if (x > b) { b = x; vague = g; } } if (vague) v += b; else s += b; } if (s) s += v; else if (v && f.qui === id && !W.some((w) => !VAGUES.has(w))) s = 0.7 + v / 9; if (s) N.push([s + (f.qui === id ? 0.05 : 0), i]); });
    for (const k in COMMUN) { let s = 0; for (const m of COMMUN[k]) for (const w of W) { const b = proche(w, m); if (b > 0.68) s += b * 1.05; } if (s) N.push([s, k]); } N.sort((a, b) => b[0] - a[0]);
    if (N.length && N[0][0] >= 0.68) return rendre(id, F, N[0][1], N.slice(1, 3).filter((q) => q[0] > 0.6 && typeof q[1] === 'number' && F.fiches[q[1]].titre).map(([, i]) => C(F.fiches[i].titre, i)));
    if (/\b(bonjour|bonsoir|salut|merci|revoir|appelez|appelle|metier)\b/.test(T)) return null; return { texte: 'Là, je ne sais pas, et je préfère vous le dire. Le magasin d’aujourd’hui vous répondra mieux que moi.', note: F.contact || '', oui: null, choix: sujets(id).slice(0, 3), suite: true }; }
  return { de, sujets, repondre, statut, etat, magasins: M, donnees, a: (id) => parPersonne.has(id) };
}
