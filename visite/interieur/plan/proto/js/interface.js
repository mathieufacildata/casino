// interface.js : range les boutons des autres modules (barre basse, coin haut gauche), choisit le thème, montre l'attente. Aucune logique de visite ici.
// Les modules gardent leurs identifiants et leurs libellés ; ils posent leurs éléments dans #stage, ce fichier les déplace dès qu'ils arrivent.
const stage = document.getElementById('stage'), $ = (i) => document.getElementById(i), QS = new URLSearchParams(location.search);
export const AFFICHE = '<div class="affiche" aria-hidden="true"><i class="astre"></i><i class="casino"></i><i class="mer"></i><i class="v1"></i><i class="voiles"></i><i class="v2"></i><i class="sol"></i><i class="v3"></i><i class="pin g"></i><i class="pin d"></i><i class="cab g"></i><i class="cab d"></i><i class="store"></i></div>';
export const JAUGE = '<div class="jauge" role="progressbar" aria-label="Chargement de la visite" aria-valuemin="0" aria-valuemax="100"></div>';

if (stage) {
  // ---- barre basse et coin haut gauche
  const barre = $('barre'), coin = $('coin'), VERS = { bVelo: barre, bVue: barre, bSonV: barre, bSonnette: barre, bPlan: barre, radar: coin, feteI: coin };
  const ranger = () => { for (const id in VERS) { const e = $(id); if (e && VERS[id] && e.parentNode !== VERS[id]) VERS[id].append(e); } };
  // libellé des pastilles : le texte écrit par chaque module est enveloppé, une seule fois par changement
  const etiqueter = () => { for (const b of barre.children) { if (b.querySelector('.lib')) continue; const t = b.textContent.trim() || b.title, s = document.createElement('span'); s.className = 'lib'; s.textContent = t; [...b.childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); }); b.append(s); } };
  const ICONES = [[/^À vélo/, 'velo'], [/^À pied/, 'pied'], [/^Me voir/, 'soi'], [/^Par mes yeux/, 'oeil'], [/^Activer le son/, 'muet'], [/^Son activé/, 'son'], [/^(Danser|Quitter la danse)/, 'danse'], [/^(S’asseoir|Se lever)/, 'chaise'], [/^Programme/, 'programme']];
  const icones = () => { for (const b of document.querySelectorAll('#barre>button,#feteB button')) { const t = b.textContent.trim(), i = ICONES.find(([r]) => r.test(t)); if (i && b.dataset.i !== i[1]) b.dataset.i = i[1]; } for (const e of document.querySelectorAll('#menu .l em')) e.toggleAttribute('data-non', /^(Arrêté|Coupé)/.test(e.textContent)); };
  // typographie française : pas de « : », « ; » ou guillemet seul en début de ligne
  const insecables = () => { for (const r of document.querySelectorAll('#ou,.dlg-c,#feteI')) { const w = document.createTreeWalker(r, 4); while (w.nextNode()) { const n = w.currentNode, t = n.data.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'); if (t !== n.data) n.data = t; } } };
  // crédits ajoutés après le repli : ils rejoignent la carte des crédits
  const credits = () => { const q = $('credB'), c = q && q.nextElementSibling; if (c) for (const e of [...$('bas').children]) if (e !== c && e !== q && e.id !== 'ips') c.append(e); };
  const tout = () => { ranger(); etiqueter(); icones(); credits(); suivre(); }, ecrits = new MutationObserver(insecables), suivis = new Set(), suivre = () => { for (const e of document.querySelectorAll('#ou,.dlg-c,#feteI')) if (!suivis.has(e)) { suivis.add(e); ecrits.observe(e, { childList: true, subtree: true, characterData: true }); } insecables(); }; tout();
  new MutationObserver(tout).observe(stage, { childList: true }); new MutationObserver(tout).observe(barre, { childList: true, subtree: true, characterData: true });
  if ($('bas')) new MutationObserver(credits).observe($('bas'), { childList: true });

  // ---- lieu et thème : le soir partout, et toujours dans la Salle Mauresque ; ?theme=soir ou ?theme=jour l'impose
  const force = QS.get('theme'), soir = QS.get('moment') === 'soir';
  const lieu = () => { const M = window.__monde, l = (M && M.etat && M.etat.lieu) || 'parc', d = /^(parc|galerie)$/.test(l) ? 'dehors' : 'dedans', t = force === 'soir' || force === 'jour' ? force : soir || l === 'bal' ? 'soir' : 'jour'; if (stage.dataset.lieu !== d) stage.dataset.lieu = d; if (stage.dataset.theme !== t) stage.dataset.theme = t; icones(); };

  // ---- attente : jalons réels (parc, bâtiment, prêt), et entre deux jalons le nombre de fichiers déjà reçus
  let p = 0, A = null, n0 = 0, jalon = -1; const J = [[0, 45, 'On déroule les stores des cabines…'], [45, 80, 'Les allées du parc se dessinent…'], [80, 97, 'Le casino ouvre ses portes…'], [100, 100, 'Tout est prêt.']];
  function avancer() {
    const M = window.__monde, E = (M && M.etat) || {}, k = stage.dataset.pret ? 3 : E.parc ? 2 : M ? 1 : 0, n = performance.getEntriesByType('resource').length; if (k !== jalon) { jalon = k; n0 = n; }
    const [a, b, t] = J[k]; p = Math.max(p, a + (b - a) * (1 - Math.exp(-(n - n0) / 25))); const r = Math.round(p); stage.style.setProperty('--p', r); document.querySelectorAll('.jauge').forEach((j) => j.setAttribute('aria-valuenow', r));
    const rate = /impossible/i.test($('etatc') ? $('etatc').textContent : ''), voir = (!stage.dataset.pret || rate) && $('aide') && $('aide').hidden;
    if (voir && !A) { A = document.createElement('section'); A.id = 'attente'; A.innerHTML = `${AFFICHE}<div class="bloc"><h2>Arcachon se prépare</h2>${JAUGE.replace('"jauge"', '"jauge voile"')}<p role="status"></p></div>`; stage.append(A); }
    if (A) { A.hidden = !voir; A.classList.toggle('rate', rate); const q = A.querySelector('p'), m = rate ? 'Le chargement n’a pas abouti. Vérifie ta connexion, puis recharge la page.' : `${t} ${r} %`; if (q.textContent !== m) q.textContent = m; }
    return k < 3 || rate;
  }
  performance.setResourceTimingBufferSize && performance.setResourceTimingBufferSize(2000);
  lieu(); setInterval(lieu, 300); const h = setInterval(() => { if (!avancer()) clearInterval(h); }, 300); avancer();
  if ($('aide')) new MutationObserver(avancer).observe($('aide'), { attributes: true, attributeFilter: ['hidden'] });
}
