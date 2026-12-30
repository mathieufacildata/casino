// Scène (c) : un client au comptoir ; il commande, boit, bavarde avec le barman, paie et s'en va. Adultes seulement.
// Repère : ancre au milieu du comptoir, au sol ; +Z va du client vers le barman.
const bas = [0, -1, 0], coude = { p: [0.23, 1.135, 0.30], F: [-0.75, -0.02, 0.65], N: bas };
export default {
  id: 'comptoir', titre: 'Un client au comptoir', lieu: 'cafe', foyer: [0, 0], repos: 900, dureeMax: 170,
  certitude: 'probable', source: 'deux cafés attestés au rez-de-chaussée (plan intérieur, PLAN.md § 4) ; comptoir, boissons et propos : évocation. Pas de boisson de marque',
  conditions: { heures: [[10, 24]] },
  lieux: { arrivee: { p: [0.1, -3.6], cap: 0 }, sortie: { p: [0.1, -3.6], cap: 180 }, au_comptoir: { p: [0, -0.70], cap: 0 }, derriere: { p: [0.05, 0.64], cap: 180 },
    r_verre: [-0.03, 1.105, 0.14], r_bouteille: [-0.11, 1.105, 0.25], p_verre: [-0.03, 1.105, -0.15], p_piece: [0.09, 1.105, -0.16], torchon: [0.06, 1.105, 0.31] },
  objets: { verre: { type: 'verre', args: [0x7a2a12, 0.034, 0.115], en: 'r_verre' }, bouteille: { type: 'bouteille', args: ['AMER', 'au quinquina', 0x3a2413], en: 'r_bouteille', repli: 'r_bouteille' }, piece: { type: 'piece', en: 'p_piece', valeurs: {} }, torchon: { type: 'torchon', en: 'torchon' } },
  acteurs: { barman: { modele: 'barman', en: 'derriere', reste: true, sensible: false, clips: ['Discute', 'Rit'] }, client: { modele: 'client_comptoir', en: 'arrivee', sortie: 'sortie', clips: ['Marche', 'Discute', 'Rit'] } },
  espace: [{ de: 'client.pieds', a: 'au_comptoir', r: 0.45, jusqua: 'accoude' }],
  deroule: {
    barman: [
      { fait: 'effetObjet', objet: 'piece', cache: true },
      { fait: 'prendre', objet: 'torchon', prise: 'dessus', s: 0.6 }, { fait: 'jusqua', marque: 'accoude', etapes: [{ fait: 'porter', objet: 'torchon', en: [0.02, 1.105, 0.31], s: 0.55, arc: 0 }, { fait: 'porter', objet: 'torchon', en: [-0.07, 1.105, 0.33], s: 0.55, arc: 0 }] },
      { fait: 'poser', objet: 'torchon', sur: 'torchon', decal: [0.0, 0, 0.0], son: 'torchon' }, { fait: 'regarder', cible: 'client' }, { fait: 'dire', texte: 'Bonsoir, Monsieur. Qu’est-ce que ce sera ?' }, { fait: 'attendre', s: 1.4, puis: 'demande' },
      { fait: 'regarder', cible: 'objet:bouteille', quand: 'commande' }, { fait: 'prendre', objet: 'verre', prise: 'corps', main: 'r', s: 0.8, en: [-0.05, 1.28, 0.42] }, { fait: 'poser', objet: 'verre', sur: 'r_verre' },
      { fait: 'prendre', objet: 'bouteille', prise: 'corps', main: 'r', s: 0.9, en: [-0.1, 1.38, 0.42] }, { fait: 'regarder', cible: 'objet:verre' }, { fait: 'verser', objet: 'bouteille', dans: 'verre', quoi: 'amer', niveau: 0.62, s: 2.8 }, { fait: 'porter', objet: 'bouteille', en: [-0.1, 1.38, 0.42], s: 0.6 }, { fait: 'poser', objet: 'bouteille', sur: 'r_bouteille' },
      { fait: 'prendre', objet: 'verre', prise: 'corps', main: 'r', s: 0.6 }, { fait: 'poser', objet: 'verre', sur: 'p_verre', s: 1.0, arc: 0.02 }, { fait: 'regarder', cible: 'client' }, { fait: 'dire', texte: 'Et voilà. Il fait doux, ce soir.', puis: 'servi' },
      { fait: 'geste', main: 'l', p: [0.24, 1.135, 0.40], F: [-0.3, -0.05, 1], N: bas, s: 0.8 }, { fait: 'clip', nom: 'Discute', s: 3, quand: 'a_bu' }, { fait: 'dire', texte: 'La saison a été belle : le parc ne désemplit pas.' }, { fait: 'attendre', s: 3.2, puis: 'dit' },
      { fait: 'clip', nom: 'Rit', s: 3.0, quand: 'plaisante' }, { fait: 'clip', nom: 'Attente' }, { fait: 'relacher', main: 'l' },
      { fait: 'prendre', objet: 'piece', prise: 'dessus', main: 'r', s: 0.8, quand: 'paye', en: [-0.12, 1.12, 0.30] }, { fait: 'dire', texte: 'Merci, Monsieur. À demain !' }, { fait: 'effetObjet', objet: 'piece', cache: true }, { fait: 'attendre', s: 1.5 }, { fait: 'attendre', s: 0.5, quand: 'parti' },
    ],
    client: [
      { fait: 'aller', vers: 'au_comptoir' }, { fait: 'geste', main: 'l', ...coude, s: 0.8 }, { fait: 'regarder', cible: 'barman', puis: 'accoude' },
      { fait: 'geste', main: 'r', p: [-0.20, 1.34, 0.34], F: [0.05, 0.85, 0.5], N: [0.3, -0.45, 0.8], s: 0.5, duree: 1.1, quand: 'demande' }, { fait: 'dire', texte: 'Un amer, s’il vous plaît.', puis: 'commande' }, { fait: 'regarder', cible: 'objet:verre', delai: 1.6 },
      { fait: 'regarder', cible: 'barman', quand: 'servi' }, { fait: 'prendre', objet: 'verre', prise: 'corps', main: 'r', s: 0.8, delai: 1.2 }, { fait: 'porter', objet: 'verre', en: [-0.14, 1.36, 0.40], s: 0.7 }, { fait: 'attendre', s: 0.5 }, { fait: 'boire', objet: 'verre', gorgee: 0.22, puis: 'a_bu' }, { fait: 'poser', objet: 'verre', sur: 'p_verre' }, { fait: 'regarder', cible: 'barman' },
      { fait: 'dire', texte: 'Ma femme adore Guignol. Surtout le gendarme !', quand: 'dit', puis: 'plaisante' }, { fait: 'clip', nom: 'Rit', s: 3.2 }, { fait: 'clip', nom: 'Attente', s: 0.3 },
      { fait: 'prendre', objet: 'verre', prise: 'corps', main: 'r', s: 0.7 }, { fait: 'boire', objet: 'verre', gorgee: 0.45, dure: 1.8 }, { fait: 'poser', objet: 'verre', sur: 'p_verre' },
      { fait: 'geste', main: 'r', p: [-0.20, 0.92, 0.06], F: [0.2, -0.9, 0.2], N: [1, 0, 0], s: 0.6, duree: 0.5 }, { fait: 'effetObjet', objet: 'piece', cache: false, main: 'r' }, { fait: 'poser', objet: 'piece', sur: 'p_piece', s: 0.8, son: 'piece', puis: 'paye' },
      { fait: 'dire', texte: 'Gardez la monnaie. Bonsoir !' }, { fait: 'relacher' }, { fait: 'attendre', s: 1.2 }, { fait: 'regarder', cible: null, puis: 'parti' }, { fait: 'aller', vers: 'sortie' },
    ],
  },
};
