// accueil.js : l'affiche d'entrée et « Qui veux-tu être ? ». Une carte par personnage jouable, dessiné dans son arche ; deux par deux sur téléphone, quatre de front ailleurs.
// Un seul <button> dans #aide, « Entrer » : c'est lui que son.js écoute pour lancer le son. Les cartes sont des boutons radio. Remplace le contenu de #aide.
import { AFFICHE, JAUGE } from './interface.js?v=12302051';
import { portrait } from './dessins.js?v=12302051';
import { PORTRAITS } from './portraits.js?v=12302051';
import { PERSONNAGES, visiteur, choisirVisiteur, souvenir } from './personnage.js?v=12302051';
const boite = document.getElementById('aide'), TOUS = Object.keys(PERSONNAGES).filter((k) => !PERSONNAGES[k].menu), F = TOUS.filter((k) => PERSONNAGES[k].genre === 'f'), H = TOUS.filter((k) => PERSONNAGES[k].genre !== 'f');
const IDS = []; for (let i = 0; i < Math.max(F.length, H.length); i++) { if (F[i]) IDS.push(F[i]); if (H[i]) IDS.push(H[i]); } // une femme, un homme, une femme, un homme
if (boite) {
  const tactile = matchMedia('(pointer:coarse)').matches, calme = matchMedia('(prefers-reduced-motion:reduce)').matches, aideT = tactile ? 'Pouce gauche pour marcher, pouce droit pour regarder.' : 'Flèches ou ZQSD pour marcher, souris pour regarder, C pour changer de vue. Barre espace : sauter.';
  let id = IDS.includes(visiteur.id) ? visiteur.id : IDS[0], ouvert = true; boite.className = 'acc'; boite.setAttribute('role', 'dialog'); boite.setAttribute('aria-label', 'Choix du personnage');
  const attendu = IDS.length < 4 ? `<div class="carteP bientot"><i class="arche">${PORTRAITS.parqueuse}</i><span><b>Jeanne</b><small>Parqueuse, bientôt</small></span></div>` : '';
  boite.innerHTML = `${AFFICHE}<div class="entete"><p class="sur">Le Casino Mauresque et la ville</p><h1>Arcachon, <em>vers 1905</em></h1><p class="qui">Qui veux-tu être ?</p></div><div class="scene"><div class="choix" role="radiogroup" aria-label="Personnage">${IDS.map((k) => `<label class="carteP"><input type="radio" name="perso" value="${k}"${k === id ? ' checked' : ''}><i class="arche">${PORTRAITS[k] || portrait({ genre: PERSONNAGES[k].genre })}</i><span><b>${PERSONNAGES[k].prenom}</b><small>${PERSONNAGES[k].nom}</small></span></label>`).join('')}${attendu}</div></div><div class="pied"><p class="fiche" aria-live="polite"></p><button type="button">Entrer</button>${JAUGE}<small>${aideT} Reconstitution avec l’aide de l’IA.</small></div>`;
  const fiche = boite.querySelector('.fiche'), dire = () => { fiche.textContent = PERSONNAGES[id].phrase; }; dire();
  // le clavier reste à l'accueil tant qu'il est ouvert : on ne marche pas derrière
  const garde = (e) => { if (ouvert && !boite.hidden) e.stopPropagation(); }; addEventListener('keydown', garde, true);
  // Dessins dans le style de l'application (client, 30/12) : les modèles 3D ne servent que dans la visite.
  const choisir = (k) => { id = k; dire(); }; boite.querySelectorAll('input').forEach((x) => x.addEventListener('change', () => choisir(x.value)));
  function fermer(choix = true) { if (!ouvert) return; ouvert = false; removeEventListener('keydown', garde, true); if (choix) { if (!souvenir.lire('vue')) souvenir.ecrire('vue', '3'); choisirVisiteur(id); const T = window.__monde && window.__monde.etat.tierce; if (T && souvenir.lire('vue') === '3' && !T.actif) T.basculer(true); } boite.hidden = true; }
  boite.querySelector('button').onclick = () => fermer();
}
