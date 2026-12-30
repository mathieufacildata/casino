// Scène (b) : le garçon apporte et prépare l'absinthe d'un client attablé. Adultes seulement.
// Repère : ancre au centre du guéridon, au sol ; +Z s'éloigne du client, +X va vers le garçon.
const bas = [0, -1, 0];
export default {
  id: 'absinthe', titre: 'Le garçon sert une absinthe', lieu: 'cafe', foyer: [0, 0], repos: 900, dureeMax: 170,
  certitude: 'probable', source: 'cuillère percée, sucre et eau versée lentement : usage attesté en France depuis les années 1870-1880 (Absinthiana ; Encyclopedia.com) ; interdiction en mars 1915 seulement, donc licite vers 1905. Que le garçon verse l’eau lui-même, et non le client : évocation',
  conditions: { heures: [[11, 13.5], [16.5, 24]] },
  lieux: { chaise: { p: [0, -0.55], cap: 0 }, service: { p: [0.44, -0.06], cap: -90 }, depart: { p: [2.7, -1.2], cap: -90 }, sortie: { p: [2.7, -1.2], cap: 90 }, gueridon: { p: [0, 0], cap: 0 },
    p_verre: [0.09, 0.742, -0.085], p_soucoupe: [0.10, 0.742, -0.215], p_carafe: [0.05, 0.742, 0.04] },
  objets: { gueridon: { lot: 'Gueridon', en: 'gueridon' }, plateau: { type: 'plateau', tenu: { par: 'garcon', main: 'l', prise: 'dessous', en: [0.24, 1.14, 0.30] } },
    soucoupe: { lot: 'Soucoupe_1', sur: 'plateau', decal: [0.075, 0.001, -0.075] }, cuillere: { type: 'cuillere', sur: 'soucoupe', decal: [0, 0.017, 0], tour: 60 }, sucre: { type: 'sucre', sur: 'soucoupe', decal: [0.028, 0.013, 0.022], tour: 20 },
    verre: { type: 'verre_absinthe', sur: 'plateau', decal: [-0.075, 0.001, 0.055], repli: 'p_verre' }, carafe: { lot: 'Carafe', sur: 'plateau', decal: [0.06, 0.001, 0.07], repli: 'p_carafe' }, bouteille: { type: 'bouteille', sur: 'plateau', decal: [-0.055, 0.001, -0.065] } },
  acteurs: { client: { modele: 'habitue', en: 'chaise', assise: 'Assis_discute', reste: true, clips: ['Assis_discute'], sensible: false }, garcon: { modele: 'garcon_cafe', en: 'depart', clips: ['Marche', 'Discute'] } },
  espace: [{ de: 'garcon.pieds', a: 'service', r: 0.5, jusqua: 'a_table' }],
  deroule: {
    garcon: [
      { fait: 'aller', vers: 'service', puis: 'a_table' }, { fait: 'regarder', cible: 'client' }, { fait: 'dire', texte: 'L’absinthe de Monsieur.' }, { fait: 'porter', objet: 'plateau', en: [0.17, 1.06, 0.33], s: 0.7 }, { fait: 'regarder', cible: 'objet:plateau' },
      { fait: 'prendre', objet: 'soucoupe', prise: 'bord', en: [-0.10, 1.12, 0.36] }, { fait: 'poser', objet: 'soucoupe', sur: 'p_soucoupe', son: 'soucoupe' },
      { fait: 'prendre', objet: 'verre', prise: 'corps', en: [-0.10, 1.14, 0.36] }, { fait: 'poser', objet: 'verre', sur: 'p_verre' },
      { fait: 'prendre', objet: 'carafe', prise: 'corps', en: [-0.10, 1.14, 0.36] }, { fait: 'poser', objet: 'carafe', sur: 'p_carafe', son: 'carafe' }, { fait: 'regarder', cible: 'objet:verre' },
      { fait: 'prendre', objet: 'bouteille', prise: 'corps', en: [-0.12, 1.16, 0.36] }, { fait: 'verser', objet: 'bouteille', dans: 'verre', quoi: 'absinthe', niveau: 0.2, s: 2.6 }, { fait: 'porter', objet: 'bouteille', en: [-0.12, 1.16, 0.34], s: 0.7 }, { fait: 'poser', objet: 'bouteille', sur: 'objet:plateau', decal: [-0.055, 0.001, -0.065] },
      { fait: 'prendre', objet: 'cuillere', prise: 'manche', s: 0.8, en: [-0.05, 1.02, 0.42], leve: 0.5 }, { fait: 'poser', objet: 'cuillere', sur: 'objet:verre', decal: [0, 0.1555, 0], tour: 78, son: 'cuillere' },
      { fait: 'prendre', objet: 'sucre', prise: 'dessus', s: 0.7, en: [-0.05, 1.02, 0.42], leve: 0.5 }, { fait: 'poser', objet: 'sucre', sur: 'objet:cuillere', decal: [0, 0.002, -0.006], son: 'sucre', puis: 'sucre' },
      { fait: 'prendre', objet: 'carafe', prise: 'corps', en: [-0.14, 1.12, 0.36] }, { fait: 'verser', objet: 'carafe', dans: 'verre', quoi: 'eau', fin: true, haut: 0.09, niveau: 0.88, trouble: 1, sucre: 'sucre', s: 10, incline: 74, puis: 'troublee' }, { fait: 'porter', objet: 'carafe', en: [-0.12, 1.12, 0.36], s: 0.7 }, { fait: 'poser', objet: 'carafe', sur: 'p_carafe', son: 'carafe' },
      { fait: 'porter', objet: 'plateau', en: [0.24, 1.10, 0.30], s: 0.6 }, { fait: 'regarder', cible: 'client' }, { fait: 'dire', texte: 'À votre santé, Monsieur.' }, { fait: 'attendre', s: 1.6, puis: 'servi' }, { fait: 'regarder', cible: null }, { fait: 'aller', vers: 'sortie' },
    ],
    client: [
      { fait: 'geste', main: 'l', p: [0.17, 0.60, 0.26], F: [-0.25, -0.12, 1], N: bas, s: 0.1 }, { fait: 'geste', main: 'r', p: [-0.17, 0.60, 0.26], F: [0.25, -0.12, 1], N: bas, s: 0.1 },
      { fait: 'regarder', cible: 'garcon', quand: 'a_table' }, { fait: 'regarder', cible: 'objet:verre', delai: 3 }, { fait: 'regarder', cible: null, quand: 'servi' }, { fait: 'regarder', cible: 'objet:verre', delai: 0.5 },
      { fait: 'prendre', objet: 'cuillere', prise: 'manche', s: 0.9, en: [-0.10, 0.98, 0.42], leve: 0.5 }, { fait: 'poser', objet: 'cuillere', sur: 'objet:soucoupe', decal: [0, 0.017, 0], tour: 140, son: 'cuillere' },
      { fait: 'prendre', objet: 'verre', prise: 'corps', s: 0.9 }, { fait: 'boire', objet: 'verre', gorgee: 0.18 }, { fait: 'porter', objet: 'verre', en: [-0.10, 1.0, 0.40], s: 0.8 }, { fait: 'dire', texte: 'Parfait. Bien fraîche.' }, { fait: 'regarder', cible: 'visiteur' }, { fait: 'attendre', s: 1.6 }, { fait: 'regarder', cible: null }, { fait: 'boire', objet: 'verre', gorgee: 0.14 }, { fait: 'poser', objet: 'verre', sur: 'p_verre' },
      { fait: 'geste', main: 'r', p: [-0.17, 0.60, 0.26], F: [0.25, -0.12, 1], N: bas, s: 0.8 }, { fait: 'attendre', s: 2 },
    ],
  },
  repli: {},
  garde: false,
};
