// cafe-textes.js — tout ce qui se dit au café, assis. JavaScript pur : relu ici, et repris tel quel pour la liste des voix (A-DIRE.json).
// La voix est retrouvée par le texte exact (voix.js) : changer une virgule est permis, changer un mot demande une nouvelle voix.
// Attesté (dossier existant) : deux cafés au rez-de-chaussée (plan) ; banquet, concert et bal du 5 août 1904 ; rituel de l'absinthe, interdite en mars 1915 ; prix de Paris, 1893. Le reste est inventé.
const ABS = 'Usage attesté : cuillère percée, sucre, eau versée lentement. Absinthe interdite en France en mars 1915.';
const MARINE = 'Attesté : la fête du 5 août 1904, pour le « Cassini », la « Baliste » et la « Bombarde ». Les serviettes sont inventées.';
export const APPEL = 'Installez-vous, j’arrive.';
export const COMPLET = 'Toutes les tables sont prises. Revenez dans un instant.';

// Étape 1 : il salue. [ce que vous dites, sa réponse, note, clé d'indice]
export const ACCUEIL = {
  firmin: { texte: 'Vous avez pris la bonne table. Elle voit tout le monde, et tout le monde la voit.', choix: [
    ['Je suis venu{|e} regarder les gens.', 'Alors commandez quelque chose de long. Un café se boit en deux phrases.', ''],
    ['Il y a un autre café, en face ?', 'Deux cafés sous le même toit, un de chaque côté. Quand l’un se tait, l’autre raconte.', 'Les deux cafés figurent sur le plan du casino.', 'deux_cafes']] },
  garcon: { texte: 'Bonne place. Ici, on entend la salle sans avoir l’air d’écouter.', choix: [
    ['Et qu’entend-on ?', 'Des nouvelles, des soupirs, et beaucoup de cuillères. Les cuillères sont les plus sincères.', ''],
    ['Il y a un autre café, en face ?', 'Deux cafés sous le même toit, un de chaque côté. Quand l’un se tait, l’autre raconte.', 'Les deux cafés figurent sur le plan du casino.', 'deux_cafes']] },
  enfant: { texte: 'Installez-vous bien. Ici, les petits clients sont servis comme les grands, mais plus vite.', choix: [
    ['Il est lourd, votre plateau ?', 'Le matin, non. À minuit, il pèse un âne mort.', ''],
    ['Vous avez déjà tout renversé ?', 'Une fois. Sur un colonel. Depuis, je tourne à gauche.', '']] },
};
// Étape 2 : la commande. Les confirmations reprennent mot pour mot celles de parole.js.
export const COMMANDE = { texte: 'Que puis-je vous servir ?', note: 'Rien à payer : la maison invite. À Paris, en 1893, un café coûtait 10 à 20 centimes, une liqueur 15 à 25.', noteEnfant: 'Rien à payer : la maison invite.', adulte: ['cafe', 'chocolat', 'absinthe', 'limonade'], enfant: ['chocolat', 'limonade', 'sirop'] };
export const NOMS = { cafe: 'Un café', chocolat: 'Un chocolat chaud', absinthe: 'Une absinthe', limonade: 'Une limonade', sirop: 'Une grenadine' };
export const OUI = { chocolat: 'Un chocolat chaud ! Il est épais, soufflez dessus. Je vous l’apporte.', cafe: 'Un café ! Noir, court et bavard, comme moi. Je vous l’apporte.', limonade: 'Une limonade ! Attention, elle pique le nez. Je vous l’apporte.', sirop: 'Une grenadine ! La couleur est comprise dans le goût. Je vous l’apporte.', absinthe: 'Une absinthe. Alors on prend son temps : c’est la règle. Je vous l’apporte.' };
// Pendant qu'il va au comptoir : le voisin.
export const VOISIN = {
  habitue: { texte: 'Vous avez choisi vite. Moi, j’ai mis vingt ans à trouver ma table.', choix: [
    ['Vous venez tous les jours ?', 'Sauf quand j’y suis déjà. On apprend tout, ici, à condition de boire lentement.', ''],
    ['Que regarde-t-on, de votre table ?', 'Ceux qui vont au cercle. Ils partent droits. Ils reviennent en biais.', '', 'retour_cercle']] },
  autre: { texte: 'Vous attendez quelqu’un, ou seulement votre verre ?', choix: [
    ['Seulement mon verre.', 'Alors vous êtes raisonnable. Les autres attendent une réponse.', ''],
    ['J’essaie de comprendre cette maison.', 'Demandez au garçon ce qu’il a vu le soir de la Marine. Les garçons sont de bons témoins : personne ne les regarde.', '', 'garcon_temoin']] },
};
// Étape 3 : il pose.
export const POSE = { chocolat: 'Voilà. Laissez-le refroidir un peu.', cafe: 'Votre café. Le sucre est offert avec le sourire.', limonade: 'Bien fraîche. Santé !', sirop: 'Voilà le sirop. Pas trop vite.', absinthe: 'La cuillère, le sucre, l’eau fraîche : tout est là. Je vous la prépare ?' };
export const RITUEL = { choix: ['Préparez-la, je regarde.', 'Je verse l’eau moi-même.'], garcon: 'La cuillère percée sur le verre, le sucre dessus. Et l’eau, goutte à goutte. On ne presse pas une absinthe.', soi: 'À vous la carafe. Goutte à goutte : si l’on est pressé, on prend un café.', fin: 'Le sucre a fondu, elle s’est troublée. Elle est prête. Doucement, elle est forte.', note: ABS };
// Étape 4 : après la première gorgée, une question au garçon.
export const QUESTION = { texte: 'Une question, avant que je reparte ? Les garçons entendent tout, et répètent un peu.',
  marine: ['Vous serviez, le soir de la Marine ?', 'L’an dernier, le cinq août. Banquet, concert, bal, pour trois navires. J’ai plié des serviettes jusqu’à les voir en rêve.', MARINE, 'fete_marine'],
  cercle: ['Que se passe-t-il au cercle ?', 'On y joue aux petits chevaux. Octave, le croupier, sait qui a perdu. Il ne le dit qu’à ceux qui savent se taire.', 'Un cercle de jeux figure sur le plan. Octave est inventé.', 'octave_sait'],
  hiver: ['Qui vient ici, l’hiver ?', 'Des gens qui prennent l’air des pins. On ne dit pas « malade ». On apporte du lait chaud, et l’on parle du temps.', '', 'air_des_pins'],
  guignol: ['Guignol joue bientôt ?', 'Dès qu’il voit des enfants. Dans le parc, derrière le casino. Mettez-vous devant : on voit bouger le rideau avant tout le monde.', '', 'guignol_rideau'] };
export const DEPART = 'Je vous laisse savourer. Un signe, et je reviens.';
// Étape 5 : le voisin relance, entre deux gorgées.
export const RELANCE = { texte: 'On oublie toujours quelque chose sur ces tables. Un gant, un programme, une adresse.', choix: [
  ['Et que deviennent ces objets ?', 'Le garçon les monte au vestiaire, à l’étage. La préposée garde tout. Même les raisons.', '', 'objets_vestiaire'],
  ['On vient les réclamer ?', 'Les parapluies, jamais. Les lettres, toujours trop tard.', '', 'lettres_oubliees']] };
export const FIN = 'Prenez votre temps. Les chaises ne comptent pas les heures.';
export const LIBELLES = { lever: 'Se lever', rester: 'Rester un peu', encore: 'Autre chose à boire' };
