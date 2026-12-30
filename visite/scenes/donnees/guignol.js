// Scène (d) : la séance de Guignol dans le parc. Public et décor d'après la carte H. Guillier « Théâtre Guignol (Parc du casino) » : surtout des gens DEBOUT, dames en grand chapeau,
// messieurs, enfants, deux petits chiens clairs. Castelet et marionnettes : évocation. Texte : saynète originale écrite pour ce projet, prêtée à aucune personne réelle.
const sol = [0, -1, 0];
export default {
  id: 'guignol', titre: 'La séance de Guignol', lieu: 'parc', foyer: [0, 2.5], repos: 60, dureeMax: 400, garde: false,
  certitude: 'séance et public attestés (carte H. Guillier) ; place probable ; castelet, marionnettes et texte : évocation', source: 'carte « Théâtre Guignol (Parc du casino) » ; casino/histoire.md [32] ; heure de 18 h : probable (attestée pour 1864)',
  conditions: { heures: [[17.75, 20]], mois: [4, 5, 6, 7, 8, 9, 10], pluie: false, ventMax: 45 },
  lieux: { visiteur: { p: [0.6, 5.2], cap: 180 }, place_libre: { p: [0.35, 2.75], cap: 180 }, rideau: [0, 1.95, 0] },
  objets: { castelet: { type: 'castelet', en: 'castelet' } },
  acteurs: { montreur: { regie: true, en: 'castelet' },
    badaud: { passants: [0, 4], des: 'ouverture' },
    public: { places: [
      // devant : quelques enfants assis par terre (probable), les autres debout (attesté)
      ['loin_garcon_marin', 'enfant_01', { assis: 'enfant_assis', taille: 0.92 }], ['loin_fillette', 'enfant_04', { assis: 'enfant_assis', taille: 0.9, teinte: '#ffe6df' }], ['loin_garcon_marin', 'enfant_07', { taille: 0.95, teinte: '#f3ead6' }], ['loin_fillette_11', 'enfant_10', { taille: 1.04 }], ['loin_garcon_marin', 'enfant_13', { assis: 'enfant_assis', taille: 0.86, teinte: '#dfe6ee' }], ['loin_fillette_5', 'enfant_16', { taille: 0.88, teinte: '#e9f0e2' }],
      ['loin_bonne_enfants', 'public_02', {}], ['loin_dame_jeune', 'public_03', { tourne: 6 }], ['loin_monsieur_canotier', 'public_05', {}], ['loin_dame_mure', 'public_06', {}], ['loin_dame_jeune', 'public_08', { taille: 0.97, teinte: '#efe2ea' }], ['loin_curiste', 'public_09', { taille: 1.03, teinte: '#8f8a86' }], ['loin_vieille_dame_noir', 'public_11', { chapeau: ['capeline', 0x2a2724, 0x4a4550] }], ['loin_curiste', 'public_12', {}], ['loin_bonne_enfants', 'public_14', { taille: 1.03, teinte: '#eee6d6' }], ['loin_dame_mure', 'public_15', { teinte: '#dfe8ee' }], ['loin_monsieur_canotier', 'public_17', { taille: 1.02, teinte: '#e4dccb' }], ['loin_dame_jeune', 'public_18', { taille: 1.02, teinte: '#e6ecdf' }]] } },
  formation: { qui: 'badaud', des: 'ouverture', fixe: true, centre: [0, 0.4], rayon: [5.6, 6.8], arc: 120, ecart: 0.85, eviter: ['visiteur'] },
  place: { lieu: 'place_libre', oeil: 1.05, texte: 'S’asseoir par terre avec les enfants' },
  espace: [],
  postures: { enfant_assis: { bassin: [0, 0.095, 0], rot: [-4, 0, 0], dos: [10, 0, 0], tete: [-10, 0, 0], pg: { p: [0.10, 0.0, 0.27], r: [0, -35, -50] }, pd: { p: [-0.10, 0.0, 0.25], r: [0, 35, 50] }, gg: [1, 0.55, 0.1], gd: [-1, 0.55, 0.1], mg: { p: [0.17, 0.20, 0.25], F: [-0.4, -0.3, 0.8], N: sol, c: 'plat' }, md: { p: [-0.17, 0.20, 0.25], F: [0.4, -0.3, 0.8], N: sol, c: 'plat' } } },
  textes: { huitre: [
    { avant: 1.2, son: 'trois_coups', s: 1.8 }, { rideau: 1, s: 1.0 },
    { place: { guignol: { x: -0.1, h: 1, cap: 0.1 } }, gestes: { guignol: 'salut' }, qui: 'guignol', texte: 'Bonjour, les enfants ! Vous êtes venus à pied, ou en pinasse ?', s: 3.4, public: 'rire', ps: 1.6 },
    { objets: { bourriche: true }, place: { guignol: { x: -0.22, cap: 0.5 } }, qui: 'guignol', texte: 'Voici ma bourriche d’huîtres. Si quelqu’un y touche, vous criez bien fort !', s: 3.8 },
    { public: 'bras', ps: 1.8, enfants: '— Ouiii !', s: 1.6 }, { place: { guignol: { h: 0 } }, s: 0.7 },
    { place: { gnafron: { x: 0.42, h: 1, cap: -0.7, pench: 0.1 } }, gestes: { gnafron: 'cherche' }, s: 1.0 }, { qui: 'gnafron', texte: 'Oh, la jolie boîte… Elle s’ennuie, toute seule.', place: { gnafron: { x: 0.24, cap: -0.35 } }, s: 3.0, public: 'cri', ps: 2.4, enfants: '— Guignol ! Guignol !' },
    { objets: { bourriche: 'gnafron' }, place: { gnafron: { x: 0.44, cap: -0.2 } }, s: 0.9 },
    { place: { guignol: { x: -0.38, h: 1, cap: 0 }, gnafron: { h: 0.0 } }, gestes: { guignol: 'sursaut' }, qui: 'guignol', texte: 'Vous m’avez appelé ? Il n’y a personne…', s: 2.6 },
    { place: { gnafron: { x: 0.36, h: 0.85, cap: -0.6 }, guignol: { cap: -0.5 } }, gestes: { guignol: 'cherche' }, public: 'cri', ps: 2.4, enfants: '— Derrière toi ! Derrière toi !', s: 2.2 },
    { place: { gnafron: { h: 0 }, guignol: { cap: 0.8, x: -0.1 } }, s: 0.6 }, { qui: 'guignol', texte: 'Derrière moi ? Je ne vois que le kiosque !', place: { guignol: { cap: 0.1 } }, gestes: { guignol: 'non' }, s: 2.6, public: 'rire', ps: 1.8 },
    { place: { gnafron: { x: 0.34, h: 1, cap: -0.8 }, guignol: { x: -0.18, cap: 0.9 } }, gestes: { guignol: 'sursaut', gnafron: 'sursaut' }, qui: 'guignol', texte: 'Gnafron ! Ma bourriche !', s: 2.0 },
    { qui: 'gnafron', texte: 'Je la tenais au frais, mon ami. Au frais !', gestes: { gnafron: 'oui' }, s: 2.6, public: 'rire', ps: 2.0 },
    { objets: { bourriche: true }, place: { gendarme: { x: 0.04, h: 1, cap: 0 }, guignol: { x: -0.47, cap: 0.7 }, gnafron: { x: 0.48, cap: -0.7 } }, gestes: { gendarme: 'sursaut' }, public: 'peur', ps: 2.0, qui: 'gendarme', texte: 'Au nom de la loi ! Qui fait tout ce bruit ?', s: 3.0 },
    { qui: 'gnafron', texte: 'C’est l’huître, monsieur le gendarme. Elle ronfle.', s: 2.6, public: 'rire', ps: 1.8 },
    { qui: 'gendarme', texte: 'Alors, je l’arrête !', gestes: { gendarme: 'fouille' }, s: 2.0 },
    { objets: { huitre: true }, gestes: { gendarme: 'tire', guignol: 'rire', gnafron: 'rire' }, qui: 'gendarme', texte: 'Aïe ! Elle m’a pris par le nez !', public: 'rire', ps: 2.8, s: 2.8 },
    { objets: { baton: true }, qui: 'guignol', texte: 'Ne bougez pas, je vais vous l’ouvrir !', place: { guignol: { x: -0.30 } }, gestes: { guignol: 'frappe', gendarme: 'encaisse' }, son: 'baton', public: 'bras', ps: 2.0, s: 2.4 },
    { objets: { huitre: false }, place: { gendarme: { x: 0.62, h: 0.9, cap: 1.2 } }, qui: 'gendarme', texte: 'Je reviendrai… avec du citron !', s: 2.4 }, { place: { gendarme: { h: 0 } }, public: 'rire', ps: 1.1, s: 1.5 },
    { objets: { baton: false }, place: { guignol: { x: -0.24, cap: 0.05 }, gnafron: { x: 0.26, cap: -0.05 } }, qui: 'guignol', texte: 'Merci, les enfants. Demain, on invite le citron !', gestes: { guignol: 'salut', gnafron: 'salut' }, s: 3.0, public: 'applaudir', ps: 3.4 },
    { rideau: 0, s: 1.4 }, { place: { guignol: { h: 0 }, gnafron: { h: 0 } }, objets: { bourriche: false }, s: 1.6 } ] },
  deroule: { badaud: [{ fait: 'formation' }, { fait: 'regarder', cible: 'rideau' }, { fait: 'public', jusqua: 'fin_seance' }, { fait: 'attendre', s: 1.5 }], montreur: [{ fait: 'attendre', s: 0.1, puis: 'ouverture' }, { fait: 'spectacle', objet: 'castelet', texte: 'huitre', puis: 'fin_seance' }, { fait: 'repos', objet: 'castelet', s: 1 }], public: [{ fait: 'installer', regarde: 'rideau' }, { fait: 'public', jusqua: 'fin_seance' }] },
  repli: {},
};

