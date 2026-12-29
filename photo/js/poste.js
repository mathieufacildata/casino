/* Photo Belle Époque — ENVOI D'UNE VRAIE CARTE POSTALE (10 × 15 cm) par un imprimeur local.
   RÉEL dans ce fichier : le parcours, les contrôles de forme, l'aperçu, le bon de commande et les fichiers d'impression
   (recto verso, 3 mm de fond perdu, 300 points par pouce).
   SIMULÉ, à remplacer en production : le paiement (payer) et l'e-mail à l'imprimeur (transmettreAImprimeur).
   L'adresse du destinataire ne vit que dans la mémoire de la page : elle n'est jamais écrite dans le navigateur
   et elle est effacée dès que la commande est partie. */
(function () {
  'use strict';
  var PBE = window.PBE, C = PBE.CONFIG, G = PBE.gabarits;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var PAS = ['message', 'adresse', 'apercu', 'recap', 'confirmation'];
  var E = { pas: 'message', destinataire: null, commande: null, pieces: null };
  var CHAPO = { message: 'Imprimée sur carton, timbrée, glissée dans une boîte aux lettres : ta carte arrive chez qui tu veux.',
                adresse: 'On l\'envoie à qui ?', apercu: 'La voilà, telle qu\'elle sera imprimée.', recap: 'Un dernier regard avant l\'envoi.', confirmation: '' };
  function app() { return PBE.app; }
  function euros(v) { return v.toFixed(2).replace('.', ',') + ' €'; }
  function echapper(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function offerte() { return !!(C.poste.offerteSiCartePartenaire && app().session.offertPar); }

  function montrer(pas) {
    E.pas = pas;
    $$('[data-ecran="poste"] .pas').forEach(function (p) { p.hidden = p.dataset.pas !== pas; });
    var i = PAS.indexOf(pas);
    $$('#fil-poste li').forEach(function (li, k) { li.classList.toggle('fait', k < i); if (k === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    $('#fil-poste').hidden = pas === 'confirmation';
    $('#poste-chapo').textContent = CHAPO[pas]; $('#poste-chapo').hidden = !CHAPO[pas];
    $('#t-poste').innerHTML = pas === 'confirmation' ? 'C\'est parti !' : 'Une vraie <em>carte postale</em>';
    $('#btn-retour').hidden = pas === 'confirmation';
    if (pas === 'apercu') dessinerApercu();
    if (pas === 'recap') remplirRecap();
    window.scrollTo(0, 0);
  }
  function ouvrir() {
    if (E.pas === 'confirmation' || !E.pas) E.pas = 'message';
    $('#poste-message').value = $('#message').value; $('#poste-signature').value = $('#signature').value;
    montrer(E.pas);
  }
  function reculer() {            // bouton « retour » du bandeau : renvoie true si le pas précédent a été affiché
    var i = PAS.indexOf(E.pas); if (i <= 0 || E.pas === 'confirmation') return false;
    montrer(PAS[i - 1]); return true;
  }

  /* Données de la carte à poster : mêmes réglages que la carte d'écran, au format 10 × 15 cm. */
  function donnees(embarquer, href, fondPerdu) {
    var d = app().donneesCarte(embarquer, href);
    d.format = 'poste'; d.bord = 'blanc'; d.fondPerdu = fondPerdu ? C.poste.fondPerduMm * 10 : 0;
    d.message = $('#poste-message').value; d.signature = $('#poste-signature').value;
    return d;
  }
  function dessinerApercu() {
    var d = donnees(false), r = $('#poste-recto');
    r.classList.toggle('portrait', d.orientation === 'portrait');
    r.innerHTML = G.recto(d); $('#poste-verso').innerHTML = G.versoPoste(d);
  }

  /* ---------- Pas 1 : message ---------- */
  $('[data-ecran="poste"] form[data-pas="message"]').addEventListener('submit', function (e) {
    e.preventDefault();
    var m = $('#poste-message'), v = m.value.trim();
    if (!app().erreur(m, 'poste-message-erreur', v.length >= 2 ? '' : 'Écris quelques mots : une carte sans petit mot, ça arrive bien seule.')) { m.focus(); return; }
    $('#message').value = m.value; $('#signature').value = $('#poste-signature').value;    // le message reste celui de la carte
    montrer('adresse');
  });

  /* ---------- Pas 2 : adresse (contrôle de forme) ---------- */
  var REGLES = [
    ['d-nom', function (v) { return /^[\p{L}][\p{L} .'’-]{2,}$/u.test(v) && /\s/.test(v) ? '' : 'Il faut le prénom et le nom, par exemple Madeleine Durand.'; }],
    ['d-rue', function (v) { return v.length >= 5 && /\p{L}{2,}/u.test(v) ? '' : 'Il faut le numéro et le nom de la rue, par exemple 12 rue des Pins.'; }],
    ['d-cp', function (v) { return /^(0[1-9]|[1-8]\d|9[0-8])\d{3}$/.test(v) ? '' : 'Le code postal compte cinq chiffres, par exemple 33120.'; }],
    ['d-ville', function (v) { return /^[\p{L}][\p{L} '’-]{1,}$/u.test(v) ? '' : 'Il faut le nom de la ville, sans chiffres.'; }]
  ];
  REGLES.forEach(function (r) { $('#' + r[0]).addEventListener('input', function (e) { app().erreur(e.target, r[0] + '-erreur', ''); }); });
  $('#poste-message').addEventListener('input', function (e) { app().erreur(e.target, 'poste-message-erreur', ''); });
  $('[data-ecran="poste"] form[data-pas="adresse"]').addEventListener('submit', function (e) {
    e.preventDefault();
    var premier = null;
    REGLES.forEach(function (r) {
      var ch = $('#' + r[0]); ch.value = ch.value.replace(/\s+/g, ' ').trim();
      if (!app().erreur(ch, r[0] + '-erreur', r[1](ch.value)) && !premier) premier = ch;
    });
    if (premier) { premier.focus(); return; }
    E.destinataire = { nom: $('#d-nom').value, rue: $('#d-rue').value, complement: $('#d-compl').value.replace(/\s+/g, ' ').trim(), codePostal: $('#d-cp').value, ville: $('#d-ville').value.toUpperCase(), pays: C.poste.pays[0] };
    montrer('apercu');
  });
  $('#poste-vers-recap').addEventListener('click', function () { montrer('recap'); });
  $('#poste-modifier').addEventListener('click', function () { montrer('adresse'); });

  /* ---------- Pas 4 : récapitulatif ---------- */
  function lignesAdresse(d) { return [d.nom, d.rue, d.complement, d.codePostal + ' ' + d.ville, d.pays === 'France' ? '' : d.pays.toUpperCase()].filter(Boolean); }
  function remplirRecap() {
    var S = app().session, sc = app().scene();
    $('#recap-adresse').innerHTML = lignesAdresse(E.destinataire).map(echapper).join('<br>');
    $('#recap-carte').textContent = sc.titre + ', ' + PBE.PROMPTS.rendus[S.style].nom.toLowerCase();
    var prix = euros(C.poste.prixTTC), ex = C.poste.prixEstExemple ? '<span class="etiquette-prix">Exemple · prix à fixer</span>' : '';
    if (offerte()) {
      $('#recap-prix').innerHTML = '<s>' + prix + '</s>Offerte' + ex + '<small>Carte et envoi offerts par ' + echapper(S.offertPar) + '.</small>';
      $('#poste-commander').textContent = 'Envoyer ma carte';
      $('#recap-simulation').textContent = 'Prototype : aucune carte n\'est réellement imprimée ni postée.';
    } else {
      $('#recap-prix').innerHTML = prix + ex + '<small>Impression et timbre compris' + (C.poste.delaiAnnonce ? ', ' + echapper(C.poste.delaiAnnonce) : '') + '.</small>';
      $('#poste-commander').textContent = 'Payer et envoyer';
      $('#recap-simulation').textContent = 'Prototype : le paiement est simulé, aucune somme n\'est prélevée et aucune carte n\'est imprimée.';
    }
  }

  /* ---------- Fabrication : ce que reçoit l'imprimeur ---------- */
  function numeroCommande(date) {
    var j = date.getFullYear() + String(date.getMonth() + 101).slice(1) + String(date.getDate() + 100).slice(1);
    var a = '', L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for (var i = 0; i < 4; i++) a += L[Math.floor(Math.random() * L.length)];
    return 'PBE-' + j + '-' + a;
  }
  /* Fichiers d'impression : format fini 150 × 100 mm + 3 mm de fond perdu = 156 × 106 mm, soit 1843 × 1252 px à 300 ppp.
     Un recto en hauteur est livré tourné d'un quart de tour, pour que les deux faces soient en largeur. */
  function fichiersImpression() {
    var r = app().session.resultats[app().session.style], P = C.poste;
    var px = Math.round((P.formatFiniMm[0] + 2 * P.fondPerduMm) / 25.4 * P.ppp);
    return G.blobVersDataURL(r.image).then(function (href) {
      var d = donnees(true, href, true), portrait = d.orientation === 'portrait';
      return Promise.all([G.svgVersJpeg(G.recto(d), px, 0.93, { pivoter: portrait, ppp: P.ppp }), G.svgVersJpeg(G.versoPoste(d), px, 0.93, { ppp: P.ppp })]);
    });
  }
  /* Bon de commande : une page HTML autonome, lisible dans un e-mail et imprimable. */
  function bonDeCommande(cmd) {
    var P = C.poste, d = cmd.date, MOIS = G.MOIS;
    var quand = d.getDate() + (d.getDate() === 1 ? 'er' : '') + ' ' + MOIS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + String(d.getHours() + 100).slice(1) + ' h ' + String(d.getMinutes() + 100).slice(1);
    var fini = P.formatFiniMm[0] + ' × ' + P.formatFiniMm[1] + ' mm', brut = (P.formatFiniMm[0] + 2 * P.fondPerduMm) + ' × ' + (P.formatFiniMm[1] + 2 * P.fondPerduMm) + ' mm';
    var L = function (a, b) { return '<tr><th>' + a + '</th><td>' + b + '</td></tr>'; };
    return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Bon de commande ' + cmd.numero + '</title><style>' +
      'body{font:15px/1.5 Georgia,"Times New Roman",serif;color:#2A1C14;max-width:720px;margin:28px auto;padding:0 24px}h1{font-size:25px;margin:0 0 2px}h2{font-size:13px;letter-spacing:.18em;text-transform:uppercase;color:#6F521A;margin:26px 0 8px;border-bottom:1px solid #B08A3C;padding-bottom:5px;font-weight:normal}' +
      '.tete{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #2A1C14;padding-bottom:12px}.num{font:bold 19px/1.2 "Courier New",monospace;text-align:right}.num small{display:block;font:13px Georgia,serif;font-weight:normal}' +
      'table{border-collapse:collapse;width:100%}th{text-align:left;font-weight:normal;color:#5A4638;width:210px;vertical-align:top;padding:5px 12px 5px 0}td{padding:5px 0;vertical-align:top}' +
      '.adresse{border:2px solid #2A1C14;padding:14px 18px;font:bold 19px/1.45 "Courier New",monospace;display:inline-block;min-width:330px;letter-spacing:.02em}ol{margin:0;padding-left:20px}li{margin:3px 0}' +
      '.note{margin-top:24px;padding:10px 14px;border:1px dashed #6b5846;font-size:13.5px;color:#5A4638}.sim{background:#F4ECDB;border:1px solid #8E2B22;color:#6B1F1A;padding:8px 12px;font-size:13.5px;margin-bottom:18px}</style></head><body>' +
      (cmd.simulation ? '<p class="sim"><strong>EXEMPLE DE PROTOTYPE.</strong> Ce bon n\'a été envoyé à personne ; le paiement est simulé ; l\'adresse est fictive.</p>' : '') +
      '<div class="tete"><div><h1>Bon de commande</h1>Carte postale « Photo Belle Époque » · ' + echapper(C.marque) + '</div><div class="num">' + cmd.numero + '<small>' + quand + '</small></div></div>' +
      '<h2>Prestataire</h2><table>' + L('Imprimeur', echapper(P.imprimeur.nom || 'Imprimeur partenaire (à désigner)')) + L('Adresse d\'envoi du bon', echapper(P.imprimeur.courriel || 'à renseigner')) + '</table>' +
      '<h2>Travail à réaliser</h2><table>' + L('Quantité', '<strong>' + cmd.quantite + ' carte postale</strong>') + L('Format fini', fini + ' (10 × 15 cm), recto verso') + L('Fichiers joints', echapper(cmd.fichiers[0].nom) + ' — ' + cmd.fichiers[0].largeur + ' × ' + cmd.fichiers[0].hauteur + ' px<br>' + echapper(cmd.fichiers[1].nom) + ' — ' + cmd.fichiers[1].largeur + ' × ' + cmd.fichiers[1].hauteur + ' px') +
      L('Format des fichiers', brut + ' à ' + P.ppp + ' ppp, soit ' + P.fondPerduMm + ' mm de fond perdu sur chaque bord ; format fini centré ; sans traits de coupe ; JPEG RVB') +
      L('Support', 'carton pour carte postale, verso inscriptible <em>(grammage et finition : à convenir)</em>') + L('Sujet', echapper(cmd.sujet)) + '</table>' +
      '<h2>Destinataire de la carte</h2><div class="adresse">' + lignesAdresse(cmd.destinataire).map(echapper).join('<br>') + '</div>' +
      '<h2>À faire</h2><ol><li>Imprimer le recto et le verso, couper au format fini.</li><li>Porter l\'adresse ci-dessus dans la zone libre, à droite du verso (lignes pointillées).</li><li>Affranchir dans le cadre en haut à droite <em>(tarif : à convenir)</em> et poster.</li><li>Détruire ce bon et l\'adresse une fois la carte postée.</li></ol>' +
      '<h2>Règlement</h2><table>' + L('Montant', cmd.offertePar ? 'Carte offerte par ' + echapper(cmd.offertePar) + ' — rien à percevoir du visiteur' : euros(cmd.prixTTC) + ' TTC, réglé en ligne par le visiteur' + (P.prixEstExemple ? ' <em>(prix d\'exemple, à fixer)</em>' : '')) + '</table>' +
      '<p class="note">Données personnelles : l\'adresse du destinataire est transmise pour ce seul envoi. Elle n\'est gardée que le temps de poster la carte, puis effacée, chez ' + echapper(C.marque) + ' comme chez l\'imprimeur. L\'image est créée par intelligence artificielle ; la mention figure sur les deux faces et doit rester visible.</p>' +
      '</body></html>';
  }
  /* SIMULATION : en production, appel au prestataire de paiement ; la commande ne part qu'après son accord. */
  function payer(montant) { return new Promise(function (ok) { setTimeout(function () { ok({ simule: true, montant: montant }); }, 500); }); }
  /* SIMULATION : en production, le serveur envoie à C.poste.imprimeur.courriel le bon de commande et les deux fichiers,
     garde la commande SANS l'adresse (numéro, date, montant, état) et efface l'adresse dès la carte postée. */
  function transmettreAImprimeur(cmd, pieces) { return new Promise(function (ok) { setTimeout(function () { ok({ simule: true, destinataireCourriel: C.poste.imprimeur.courriel }); }, 300); }); }

  $('#poste-commander').addEventListener('click', function () {
    var b = $('#poste-commander'), S = app().session, sc = app().scene(), date = new Date(); b.disabled = true;
    var gratuit = offerte();
    (gratuit ? Promise.resolve({ simule: true, montant: 0 }) : payer(C.poste.prixTTC)).then(function () { return fichiersImpression(); }).then(function (f) {
      var cmd = { numero: numeroCommande(date), date: date, quantite: 1, destinataire: E.destinataire, prixTTC: gratuit ? 0 : C.poste.prixTTC, offertePar: gratuit ? S.offertPar : null, simulation: true,
        sujet: 'Arcachon — ' + sc.legende + ' (' + PBE.PROMPTS.rendus[S.style].nom.toLowerCase() + ')' + (S.resultats[S.style].estDemonstration ? ' — aperçu sans IA' : ''),
        fichiers: [{ nom: 'impression-recto.jpg', largeur: f[0].largeur, hauteur: f[0].hauteur }, { nom: 'impression-verso.jpg', largeur: f[1].largeur, hauteur: f[1].hauteur }] };
      var pieces = { bon: bonDeCommande(cmd), recto: f[0].blob, verso: f[1].blob };
      return transmettreAImprimeur(cmd, pieces).then(function () {
        var prenom = E.destinataire.nom.split(' ')[0], ville = E.destinataire.ville;
        E.pieces = pieces;                       // gardées en mémoire de page pour la démonstration seulement
        E.commande = { numero: cmd.numero, fichiers: cmd.fichiers, offertePar: cmd.offertePar };   // sans l'adresse
        E.destinataire = null;                   // l'adresse n'est gardée que le temps de l'envoi
        ['d-nom', 'd-rue', 'd-compl', 'd-cp', 'd-ville'].forEach(function (id) { $('#' + id).value = ''; });
        $('#conf-numero').textContent = cmd.numero;
        $('#conf-texte').textContent = 'Ta carte pour ' + prenom + ', à ' + ville + ', est transmise à notre imprimeur. L\'adresse est effacée de cet appareil.';
        b.disabled = false; montrer('confirmation'); $('[data-ecran="poste"] .pas.confirmation').focus();
      });
    }).catch(function (err) { console.error(err); b.disabled = false; app().annoncer('La commande n\'a pas pu partir. Réessaie.'); });
  });
  $('#poste-pieces').addEventListener('click', function () {
    if (!E.pieces) return;
    [['bon-de-commande-' + E.commande.numero + '.html', new Blob([E.pieces.bon], { type: 'text/html;charset=utf-8' })], ['impression-recto.jpg', E.pieces.recto], ['impression-verso.jpg', E.pieces.verso]].forEach(function (p) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(p[1]); a.download = p[0]; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });
  });
  $('#poste-fin').addEventListener('click', function () { E.pas = 'message'; E.pieces = null; app().aller('resultat'); });

  PBE.poste = { ouvrir: ouvrir, reculer: reculer, bonDeCommande: bonDeCommande, etat: E };
})();
