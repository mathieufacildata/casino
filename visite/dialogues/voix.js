// voix.js — fait entendre une réplique SI son fichier existe ; sinon la bulle suffit, sans aucun bruit de remplacement (demande du client, 30/12 : « il faut vraiment les entendre parler »).
// voix/index.json : { mention, phrases: { "<phrase, voir cleDe()>": "guignol_01.mp3" } }, écrit par son/v3/src/poser_voix.py. La clé est la phrase affichée : un texte modifié ne peut donc pas être lu par une ancienne voix.
export const cleDe = (t) => String(t || '').toLowerCase().normalize('NFC').replace(/[’]/g, "'").replace(/[«»\u00a0\u202f—–-]/g, ' ').replace(/[.,;:!?…]+/g, ' ').replace(/\s+/g, ' ').trim();
export function creerVoix(monde) {
  const { etat } = monde, base = new URL('./voix/', import.meta.url); let table = null, element = null, contexte = null, noeuds = null, jeton = 0; const V = { lues: 0, manquantes: new Set(), derniere: '', get prete() { return !!table; }, get nombre() { return table ? Object.keys(table).length : 0; } };
  fetch(new URL('index.json', base)).then((r) => (r.ok ? r.json() : { phrases: {} })).then((j) => { table = j.phrases || {}; }).catch(() => { table = {}; });
  V.fichier = (t) => (table && table[cleDe(t)]) || null;
  const muet = () => !etat.son || !etat.son.marche; // le bouton « Son » de la visite commande aussi les voix
  // Un seul lecteur, placé dans l'espace par le contexte audio de la visite quand il existe (chrome et téléphone gardent alors l'autorisation donnée au premier geste).
  function brancher() { const c = etat.son && etat.son.moteur && etat.son.moteur.context; if (!c || noeuds && contexte === c) return; try { element = new Audio(); element.preload = 'auto'; const s = c.createMediaElementSource(element), p = c.createPanner(), g = c.createGain(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 2.2; p.rolloffFactor = 0.8; g.gain.value = 1.5; s.connect(p); p.connect(g); g.connect(c.destination); contexte = c; noeuds = { p, g }; } catch (e) { console.warn('voix', e); element = null; noeuds = null; } }
  function placer(q) { if (!noeuds || !q) return; const p = noeuds.p, x = q.x, y = (q.y || 0) + 1.5, z = q.z; if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }
  function jouer(f, ou) { return new Promise((fin) => { brancher(); if (!element) { element = new Audio(); } placer(ou); element.onended = element.onerror = () => fin(true); element.src = new URL(f, base).href; const p = element.play(); if (p && p.catch) p.catch(() => fin(false)); V.lues++; V.derniere = f; }); }
  /** voix({ texte, avant, ou }) : « avant » = la question du visiteur, dite d'abord si elle existe. Rend { arreter() } ou null. */
  V.dire = ({ texte, avant = null, ou = null }) => { if (!table || muet()) return null; const L = [avant, texte].filter(Boolean).map((t) => [t, V.fichier(t)]); for (const [t, f] of L) if (!f) V.manquantes.add(t); const F = L.filter((q) => q[1]); if (!F.length) return null; /* une phrase sans fichier ne coupe pas celle qu'on entend */ V.taire(); const n = ++jeton; (async () => { for (const [, f] of F) { if (n !== jeton) return; await jouer(f, ou); } })(); return { arreter() { if (n === jeton) V.taire(); } }; };
  V.taire = () => { jeton++; if (element && !element.paused) { try { element.pause(); } catch { /* rien */ } } };
  V.suivre = (q) => placer(q);
  /** Guignol, Gnafron et le gendarme : la voix part avec le sous-titre (effet « parole » de la scène). */
  let suivie = null; V.maj = () => { const S = etat.vie && etat.vie.SG; if (S && S !== suivie) { suivie = S; S.surEffet((e) => { if (e.effet === 'parole' && e.texte && etat.lieu === 'parc' && e.pos && Math.hypot(e.pos.x - monde.walker.pos.x, e.pos.z - monde.walker.pos.z) < 22 && !(V.occupe && V.occupe())) V.dire({ texte: e.texte, ou: { x: e.pos.x, y: e.pos.y - 1.5, z: e.pos.z } }); }); } };
  return V;
}
