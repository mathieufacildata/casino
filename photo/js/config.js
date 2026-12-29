/* Photo Belle Époque — réglages du prototype.
   Tout ce qui est SIMULÉ dans ce prototype est déclaré ici ou porte le mot SIMULATION dans le code. */
window.PBE = window.PBE || {};
window.PBE.CONFIG = {
  marque: 'FacilHeritage',          // marque de travail
  sigleEditeur: 'F. H.',            // sigle d'éditeur fictif porté sur les cartes (à la manière de « LL. »)
  ville: 'ARCACHON',
  cartesOffertes: 1,                // première carte : offerte contre un e-mail
  cartesParBon: 3,                  // HYPOTHÈSE produit : un bon partenaire = 3 cartes
  attenteMinMs: 2600,               // durée minimale de l'écran d'attente (la démonstration locale est quasi instantanée)
  tailleMaxPhoto: 1600,             // plus grand côté envoyé au moteur, en pixels
  largeurExport: 1600,              // plus grand côté du JPEG exporté
  qualiteJpeg: 0.9,
  adresseSite: 'photo-belle-epoque.exemple',   // ADRESSE FICTIVE portée en petit sur les formats de partage : à remplacer par le vrai site
  /* Thème secondaire : 'soir' (Art déco néon), pour l'intérieur du casino et les soirées. Forcer par ?theme=soir (ou ?theme=jour) ;
     sinon, si themeSelonScene est vrai, la scène choisie décide à partir de l'écran d'attente. */
  themeSelonScene: true,
  themesDeScene: { casino: 'soir' },
  urlMoteur: null,                  // à renseigner quand le vrai moteur sera branché (voir js/moteur.js et NOTES.md)
  anneeCachet: { sepia: 1900, colorisee: 1905, autochrome: 1920 },  // mettre 1900 partout pour une transposition stricte
  styles: [
    { id: 'colorisee', nom: 'Colorisée', sous: 'vers 1905' },
    { id: 'sepia', nom: 'Sépia', sous: 'vers 1899' },
    { id: 'autochrome', nom: 'Autochrome', sous: '1920' }
  ],
  ordreScenes: ['plage', 'rue', 'jetee', 'parc', 'villehiver', 'casino'],

  /* Envoi d'une vraie carte postale par un imprimeur local. Le paiement et l'e-mail à l'imprimeur sont SIMULÉS. */
  poste: {
    imprimeur: { nom: null, courriel: null },   // à renseigner ; jamais affiché au visiteur
    prixTTC: 4.50,                               // VALEUR D'EXEMPLE — prix à fixer (impression + affranchissement + service)
    prixEstExemple: true,                        // tant que c'est vrai, l'interface affiche « prix à fixer »
    offerteSiCartePartenaire: true,              // HYPOTHÈSE produit : une carte offerte par un commerçant est aussi postée à ses frais
    formatFiniMm: [150, 100], fondPerduMm: 3, ppp: 300,
    pays: ['France'],                            // envoi à l'étranger : à décider
    delaiAnnonce: null                           // ex. « postée sous 2 jours ouvrés » : à convenir avec l'imprimeur ; rien n'est promis tant que c'est vide
  },

  /* SIMULATION — codes de bons partenaires. En production : codes à usage unique vérifiés côté serveur.
     Les trois commerces sont FICTIFS (ce sont ceux des réclames de démonstration). */
  CODES_SIMULES: {
    'GLACIER-1900': { partenaire: 'Glacier de la Plage', reclame: 'glacier' },
    'GRANDCAFE-1900': { partenaire: 'Grand Café', reclame: 'grandcafe' },
    'BAINS-1900': { partenaire: 'Bains de mer', reclame: 'bains' }
  }
};
