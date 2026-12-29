/* Photo Belle Époque — application (navigation, écrans, état).
   SIMULATIONS de ce fichier, à remplacer en production :
     - envoi de l'e-mail (aucun appel réseau : voir envoyerCarteParCourriel) ;
     - vérification des bons partenaires (liste en clair dans js/config.js : voir validerBon) ;
     - compteur de cartes gardé dans le navigateur (localStorage), donc contournable. */
(function () {
  'use strict';
  var PBE = window.PBE, C = PBE.CONFIG, P = PBE.PROMPTS, G = PBE.gabarits;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var CLE = 'pbe-etat-v1';

  /* ---------- État durable (sur l'appareil) et état de session ---------- */
  var etat = { cartesOffertes: C.cartesOffertes, cartesBons: 0, partenaire: null, reclame: null, courrielDonne: false, offresPartenaires: false, bonsUtilises: [], album: {} };
  try { var lu = JSON.parse(localStorage.getItem(CLE) || 'null'); if (lu) Object.keys(lu).forEach(function (k) { etat[k] = lu[k]; }); } catch (e) { /* stockage indisponible : on continue sans mémoire */ }
  function garder() { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* quota ou navigation privée */ } }
  var S = { photo: null, scene: null, sceneProposee: null, origineProposition: null, style: 'colorisee', bord: 'blanc', face: 'recto', cadrage: { x: 0.5, y: 0.5 },
            resultats: {}, offertPar: null, date: new Date(), apresCourriel: null, enAttenteDeBon: false };

  function cartesRestantes() { return etat.cartesOffertes + etat.cartesBons; }
  function orientation() { return S.photo && S.photo.h > S.photo.w * 1.05 ? 'portrait' : 'paysage'; }
  function scene(id) { return P.scenes[id || S.scene]; }
  function annee(style) { return P.rendus[style || S.style].annee; }

  /* ---------- Navigation ---------- */
  var THEME_FORCE = new URLSearchParams(location.search).get('theme');   // ?theme=soir force le thème du soir, ?theme=jour l'interdit
  var ECRANS = ['accueil', 'photo', 'scene', 'attente', 'resultat', 'email', 'poste', 'deblocage', 'album'];
  function aller(e) { if (location.hash === '#' + e) afficher(e); else location.hash = e; }
  function afficher(e) {
    if (ECRANS.indexOf(e) < 0) e = 'accueil';
    if ((e === 'scene' && !S.photo) || (e === 'attente' && !S.enCours)) e = S.photo ? 'scene' : 'photo';
    if ((e === 'resultat' || e === 'email' || e === 'poste') && !S.resultats[S.style]) e = 'accueil';
    $$('.ecran').forEach(function (s) { s.hidden = s.dataset.ecran !== e; });
    $('#btn-retour').hidden = e === 'accueil' || e === 'attente';
    document.body.dataset.ecran = e;
    var th = THEME_FORCE || (C.themeSelonScene && ['attente', 'resultat', 'email', 'poste'].indexOf(e) >= 0 ? C.themesDeScene[S.scene] : '') || '';
    if (th === 'soir') document.body.dataset.theme = th; else delete document.body.dataset.theme;
    if (e === 'accueil') majAccueil();
    if (e === 'scene') majScene();
    if (e === 'resultat') majResultat();
    if (e === 'album') majAlbum();
    if (e === 'poste') PBE.poste.ouvrir();
    if (e === 'email') { $('#form-email').hidden = false; $('#email-ok').hidden = true; }
    if (e === 'deblocage') { $('#form-code').hidden = false; $('#code-ok').hidden = true; $('#ou-trouver').hidden = false; }
    majJetons();
    $('#annonce').classList.remove('visible');
    window.scrollTo(0, 0);
    var t = $('.ecran:not([hidden]) h1'); if (t && S.dejaNavigue) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); }
    S.dejaNavigue = true;
  }
  window.addEventListener('hashchange', function () { afficher(location.hash.slice(1)); });
  $('#btn-retour').addEventListener('click', function () {
    var e = document.body.dataset.ecran;
    if (e === 'poste' && PBE.poste.reculer()) return;
    aller({ photo: 'accueil', scene: 'photo', resultat: 'scene', email: 'resultat', poste: 'resultat', deblocage: S.photo ? 'scene' : 'accueil', album: 'accueil' }[e] || 'accueil');
  });

  var minuteur;
  function annoncer(texte) {
    var a = $('#annonce'); a.textContent = texte; a.classList.add('visible');
    clearTimeout(minuteur); minuteur = setTimeout(function () { a.classList.remove('visible'); }, 4200);
  }
  function majJetons() {
    var n = Object.keys(etat.album).length;
    $('#album-compte').textContent = n + '/' + C.ordreScenes.length;
    $('#btn-album').setAttribute('aria-label', 'Mon album : ' + n + ' lieu' + (n > 1 ? 'x' : '') + ' sur ' + C.ordreScenes.length);
  }
  function phraseCredit() {
    var n = cartesRestantes();
    if (etat.cartesOffertes > 0 && !etat.courrielDonne && !etat.cartesBons) return 'Première carte offerte';
    if (n === 0) return 'Un bon partenaire t\'ouvre trois nouvelles cartes';
    return n === 1 ? 'Il te reste une carte' : 'Il te reste ' + n + ' cartes';
  }

  /* ---------- Comparateurs avant / après ---------- */
  $$('.comparateur').forEach(function (c) {
    var r = $('input', c); r.addEventListener('input', function () { c.style.setProperty('--pos', r.value + '%'); });
  });

  /* ---------- Accueil ---------- */
  function majAccueil() {
    $('#accueil-credit').textContent = phraseCredit();
    $('#accueil-pastille').hidden = !(etat.cartesOffertes > 0 && !etat.courrielDonne && !etat.cartesBons);
    var ul = $('#accueil-lieux'); if (ul.children.length) return;
    C.ordreScenes.forEach(function (id) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="medaillon"><img src="img/scenes/' + id + '.jpg" alt="" loading="lazy" width="360" height="360"></span><span>' + scene(id).titre + '</span>';
      ul.appendChild(li);
    });
  }
  $$('[data-action="commencer"]').forEach(function (b) { b.addEventListener('click', function () { /* on garde la photo en cours s'il y en a une */ }); });

  /* ---------- Photo ---------- */
  function recevoirFichier(f) {
    if (!f) return;
    if (!/^image\//.test(f.type)) { annoncer('Ce fichier n\'est pas une image.'); return; }
    PBE.moteur.chargerImage(f).then(function (im) {
      if (S.photo) URL.revokeObjectURL(S.photo.url);
      Object.keys(S.resultats).forEach(function (k) { URL.revokeObjectURL(S.resultats[k].url); });
      S.photo = { blob: f, url: URL.createObjectURL(f), w: im.naturalWidth, h: im.naturalHeight };
      S.resultats = {}; S.cadrage = { x: 0.5, y: 0.5 }; S.face = 'recto'; S.cartePayee = false; S.date = new Date(); $('#message').value = '';
      var a = $('#photo-apercu'); a.src = S.photo.url; a.hidden = false; $('#photo-vide').hidden = true; $('#zone-photo').classList.add('pleine');
      $('#btn-photo-suite').disabled = false;
      $('label[for="champ-capture"]').lastChild.textContent = 'Reprendre une photo';
      annoncer('Photo reçue !');
    }).catch(function () { annoncer('Image illisible. Essaie avec une autre.'); });
  }
  $('#champ-capture').addEventListener('change', function (e) { recevoirFichier(e.target.files[0]); e.target.value = ''; });
  $('#champ-galerie').addEventListener('change', function (e) { recevoirFichier(e.target.files[0]); e.target.value = ''; });
  $('#btn-photo-suite').addEventListener('click', function () { aller('scene'); });

  /* ---------- Scène ---------- */
  var COCHE = '<span class="coche-scene"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg></span>'.replace(/\.500/g, '.5');
  function majScene() {
    var liste = $('#liste-scenes');
    if (!liste.children.length) {
      C.ordreScenes.forEach(function (id) {
        var l = document.createElement('label'); l.className = 'scene'; l.dataset.scene = id;
        l.innerHTML = '<input type="radio" name="scene" value="' + id + '"><span class="vignette"><img src="img/scenes/' + id + '.jpg" alt="" width="360" height="360">' + COCHE + '<span class="nom">' + scene(id).titre + '</span></span>';
        liste.appendChild(l);
      });
      liste.addEventListener('change', function (e) { S.scene = e.target.value; majBoutonTransformer(); });
    }
    $$('.propose', liste).forEach(function (x) { x.remove(); });
    if (S.sceneProposee) {
      var l2 = $('[data-scene="' + S.sceneProposee + '"]', liste);
      if (l2) { var b = document.createElement('span'); b.className = 'propose'; b.textContent = 'Proposé'; $('.vignette', l2).appendChild(b); }
      if (!S.scene) S.scene = S.sceneProposee;
      var s = $('#scene-suggestion'); s.hidden = false;
      s.innerHTML = (S.origineProposition === 'qr' ? 'D\'après le QR code que tu viens de lire : ' : 'D\'après ta position : ') + '<strong>' + scene(S.sceneProposee).titre + '</strong>. Tu peux en choisir un autre.';
    }
    $$('input[name="scene"]', liste).forEach(function (i) { i.checked = i.value === S.scene; });
    majBoutonTransformer();
  }
  function majBoutonTransformer() {
    var b = $('#btn-transformer'); b.disabled = !S.scene;
    var gratuit = S.cartePayee || cartesRestantes() > 0;
    b.textContent = gratuit ? 'Transformer ma photo' : 'J\'ai un bon partenaire';
    $('#scene-credit').textContent = S.cartePayee ? 'Même photo : aucune carte décomptée' : phraseCredit();
  }
  $('#btn-localiser').addEventListener('click', function () {
    var et = $('#scene-etat');
    if (!navigator.geolocation) { et.textContent = 'La position n\'est pas disponible sur ce téléphone : choisis le lieu.'; return; }
    et.textContent = 'On cherche où tu es…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      var mieux = null, dmin = 1e9;
      C.ordreScenes.forEach(function (id) {
        var r = scene(id).reperage; if (r.lat == null) return;
        var dy = (pos.coords.latitude - r.lat) * 111320, dx = (pos.coords.longitude - r.lon) * 111320 * Math.cos(r.lat * Math.PI / 180), d = Math.sqrt(dx * dx + dy * dy);
        if (d < Math.max(r.rayon_m, pos.coords.accuracy || 0) && d < dmin) { dmin = d; mieux = id; }
      });
      if (mieux) { S.sceneProposee = mieux; S.origineProposition = 'position'; S.scene = mieux; et.textContent = ''; majScene(); }
      else et.textContent = 'Aucun de nos lieux tout près : choisis celui qui ressemble le plus à ta photo.';
    }, function () { et.textContent = 'Position non communiquée : choisis le lieu.'; }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  });
  $('#btn-transformer').addEventListener('click', function () {
    if (!S.scene) return;
    if (!S.cartePayee && cartesRestantes() <= 0) { S.enAttenteDeBon = true; aller('deblocage'); return; }
    transformer();
  });

  /* ---------- Attente et génération ---------- */
  var REPLIQUES = ['On prépare la plaque de verre…', 'On attelle la calèche…', 'On allume les becs de gaz…', 'On ajuste canotiers et ombrelles…', 'On colorie au pochoir…'];
  function generer(style, surProgression) {
    return PBE.moteur.genererBelleEpoque(S.photo.blob, S.scene, { style: style, langue: 'en', surProgression: surProgression }).then(function (r) {
      r.url = URL.createObjectURL(r.image);
      S.resultats[style] = r;
      return r;
    });
  }
  function transformer() {
    S.enCours = true;
    Object.keys(S.resultats).forEach(function (k) { URL.revokeObjectURL(S.resultats[k].url); }); S.resultats = {};
    $('#attente-photo').src = S.photo.url;
    $('#plaque').style.aspectRatio = orientation() === 'portrait' ? '9 / 13' : '13 / 9';
    $('#plaque').style.width = orientation() === 'portrait' ? '' : 'min(320px,82vw)';
    aller('attente');
    var jauge = $('#jauge'), barre = $('span', jauge), i = 0, t0 = Date.now();
    $('#attente-replique').textContent = REPLIQUES[0];
    var tic = setInterval(function () {
      var p = Math.min(0.96, (Date.now() - t0) / C.attenteMinMs); barre.style.width = Math.round(p * 100) + '%'; jauge.setAttribute('aria-valuenow', Math.round(p * 100));
      var j = Math.min(REPLIQUES.length - 1, Math.floor(p * REPLIQUES.length)); if (j !== i) { i = j; $('#attente-replique').textContent = REPLIQUES[i]; }
    }, 120);
    var delai = new Promise(function (ok) { setTimeout(ok, C.attenteMinMs); });
    Promise.all([generer(S.style), delai]).then(function (res) {
      clearInterval(tic); barre.style.width = '100%'; S.enCours = false;
      if (!S.cartePayee) {            // une carte par photo ; changer de style ou de lieu avec la même photo ne décompte rien
        if (etat.cartesOffertes > 0) { etat.cartesOffertes--; S.offertPar = null; }
        else { etat.cartesBons--; S.offertPar = etat.partenaire; }
        S.cartePayee = true;
      }
      return ajouterAlbum(res[0]);
    }).then(function () { garder(); aller('resultat'); })
      .catch(function (err) { clearInterval(tic); S.enCours = false; console.error(err); aller('scene'); annoncer('Oups, la transformation a échoué. Ta carte n\'a pas été décomptée.'); });
  }
  function ajouterAlbum(r) {
    return PBE.moteur.chargerImage(r.image).then(function (im) {
      var w = 240, h = 300, c = document.createElement('canvas'); c.width = w; c.height = h;
      var k = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
      c.getContext('2d').drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
      etat.album[S.scene] = { vignette: c.toDataURL('image/jpeg', 0.72), date: S.date.toISOString(), style: S.style, demonstration: r.estDemonstration };
    });
  }

  /* ---------- Résultat ---------- */
  function donneesCarte(embarquer, href) {
    var r = S.resultats[S.style], sc = scene();
    return { style: S.style, orientation: orientation(), bord: S.bord, photo: { href: href || r.url, w: r.largeur, h: r.hauteur }, cadrage: S.cadrage,
             legende: sc.legende, numero: sc.numero_editeur, date: S.date, estDemonstration: r.estDemonstration, embarquer: !!embarquer,
             message: $('#message').value, signature: $('#signature').value, partenaire: S.offertPar };
  }
  function dessinerCarte() {
    var v = $('#carte-vue'), d = donneesCarte(false);
    v.classList.toggle('portrait', d.orientation === 'portrait' && S.face === 'recto');
    v.innerHTML = S.face === 'recto' ? G.recto(d) : G.verso(d);
  }
  function majComparateur() {
    var r = S.resultats[S.style], R = G.cadrePhoto(S.style, orientation()), c = $('#cmp-resultat');
    c.style.setProperty('--ratio', (R.w / R.h).toFixed(4));
    c.style.setProperty('--cx', (S.cadrage.x * 100) + '%'); c.style.setProperty('--cy', (S.cadrage.y * 100) + '%');
    $('#cmp-apres').src = r.url; $('#cmp-avant').src = S.photo.url; $('#cmp-annee').textContent = annee();
    // axe du recadrage : celui où la photo dépasse du cadre
    var ap = S.photo.w / S.photo.h, ac = R.w / R.h, champ = $('#champ-cadrage');
    S.axe = ap > ac ? 'x' : 'y';
    champ.hidden = Math.abs(ap - ac) / ac < 0.06;
    $('#cadrage').value = Math.round(S.cadrage[S.axe] * 100);
    $('label', champ).textContent = S.axe === 'y' ? 'Cadrage : du haut vers le bas' : 'Cadrage : de gauche à droite';
  }
  function majResultat() {
    var r = S.resultats[S.style]; if (!r) return;
    $('#res-surtitre').textContent = 'Arcachon · ' + scene().titre;
    $('#bandeau-demo').hidden = !r.estDemonstration;
    var box = $('#puces-styles');
    if (!box.children.length) {
      var teintes = { colorisee: 'linear-gradient(90deg,#A9D3D3,#F0C9C0,#C9B77E)', sepia: 'linear-gradient(90deg,#3a2416,#8A6240,#F1E2C4)', autochrome: 'linear-gradient(90deg,#3b4a34,#9a5a3a,#c9b48a)' };
      C.styles.forEach(function (st) {
        var l = document.createElement('label'); l.className = 'puce';
        l.innerHTML = '<input type="radio" name="style" value="' + st.id + '"><span><i style="background:' + teintes[st.id] + '"></i>' + st.nom + '<small>' + st.sous + '</small></span>';
        box.appendChild(l);
      });
      box.addEventListener('change', function (e) { changerStyle(e.target.value); });
    }
    $$('input[name="style"]', box).forEach(function (i) { i.checked = i.value === S.style; });
    var dent = $('#btn-bord'); dent.disabled = S.style === 'autochrome'; dent.setAttribute('aria-pressed', String(S.bord === 'dentele' && S.style !== 'autochrome'));
    $('#btn-retourner').setAttribute('aria-pressed', String(S.face === 'verso')); $('#btn-retourner span').textContent = S.face === 'verso' ? 'Voir le recto' : 'Voir le verso';
    majComparateur(); dessinerCarte(); if (PBE.partage) PBE.partage.reinitialiser();
    var libre = etat.courrielDonne || !!S.offertPar;
    $('#res-verrou').hidden = libre;
    var o = $('#res-offert'); o.hidden = !S.offertPar; if (S.offertPar) o.innerHTML = 'Cette carte t\'est offerte par <strong>' + S.offertPar + '</strong>';
  }
  function changerStyle(style) {
    S.style = style;
    if (S.resultats[style]) { majResultat(); return; }
    var v = $('#carte-vue'); v.classList.add('occupe');
    generer(style).then(function () { v.classList.remove('occupe'); majResultat(); })
      .catch(function () { v.classList.remove('occupe'); annoncer('Ce style n\'a pas pu être préparé.'); });
  }
  $('#btn-retourner').addEventListener('click', function () { S.face = S.face === 'recto' ? 'verso' : 'recto'; majResultat(); });
  $('#btn-bord').addEventListener('click', function () { S.bord = S.bord === 'dentele' ? 'blanc' : 'dentele'; S.face = 'recto'; majResultat(); });
  $('#cadrage').addEventListener('input', function (e) { S.cadrage[S.axe] = e.target.value / 100; majComparateur(); if (S.face === 'recto') dessinerCarte(); });
  ['message', 'signature'].forEach(function (id) { $('#' + id).addEventListener('input', function () { if (S.face !== 'verso') { S.face = 'verso'; majResultat(); } else dessinerCarte(); }); });
  $('#btn-autre').addEventListener('click', function () { aller('photo'); });

  /* Export : le SVG de la carte, photo et polices embarquées, est dessiné sur un canvas puis encodé en JPEG. */
  function exporter(face) {
    var r = S.resultats[S.style];
    return G.blobVersDataURL(r.image).then(function (href) {
      var d = donneesCarte(true, href), svg = face === 'verso' ? G.verso(d) : G.recto(d);
      return G.svgVersJpeg(svg, C.largeurExport, C.qualiteJpeg);
    });
  }
  function nomFichier(face) {
    var t = scene().titre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return 'arcachon-' + annee() + '-' + t + (face === 'verso' ? '-verso' : '') + '.jpg';
  }
  function exigerDeblocage(suite) {
    if (etat.courrielDonne || S.offertPar) return true;
    S.apresCourriel = suite; aller('email'); return false;
  }
  function telecharger() {
    var b = $('#btn-telecharger'); b.disabled = true;
    return Promise.all([exporter('recto'), exporter('verso')]).then(function (j) {
      ['recto', 'verso'].forEach(function (face, i) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(j[i].blob); a.download = nomFichier(face);
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      });
      S.dernierExport = { largeur: j[0].largeur, hauteur: j[0].hauteur, octets: j[0].blob.size };
      annoncer('C\'est dans la boîte : recto et verso (JPEG, ' + j[0].largeur + ' × ' + j[0].hauteur + ' px).');
    }).catch(function (e) { console.error(e); annoncer('L\'enregistrement a échoué. Réessaie.'); }).then(function () { b.disabled = false; });
  }
  $('#btn-telecharger').addEventListener('click', function () { if (exigerDeblocage('telecharger')) telecharger(); });
  $('#btn-courriel').addEventListener('click', function () { S.apresCourriel = null; aller('email'); });
  $('#btn-poste').addEventListener('click', function () { aller('poste'); });

  /* ---------- E-mail (SIMULATION) ---------- */
  function erreur(champ, idMsg, texte) {
    var m = $('#' + idMsg); m.hidden = !texte; m.textContent = texte || '';
    if (texte) champ.setAttribute('aria-invalid', 'true'); else champ.removeAttribute('aria-invalid');
    return !texte;
  }
  /* SIMULATION : en production, POST vers le service d'envoi avec { adresse, consentementCarte: true, consentementOffres,
     horodatage, versionDuTexteDeConsentement } et les deux JPEG ; l'adresse ne doit pas rester dans le navigateur. */
  function envoyerCarteParCourriel(adresse, offres) {
    return new Promise(function (ok) { setTimeout(function () { ok({ simule: true, adresse: adresse, offres: offres }); }, 500); });
  }
  $('#form-email').addEventListener('submit', function (e) {
    e.preventDefault();
    var ch = $('#email'), cc = $('#c-carte'), v = ch.value.trim();
    var ok1 = erreur(ch, 'email-erreur', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Il nous faut une adresse e-mail valide, par exemple prenom@exemple.fr.');
    var ok2 = erreur(cc, 'c-carte-erreur', cc.checked ? '' : 'Coche cette case pour qu\'on puisse t\'envoyer la carte.');
    if (!ok1) { ch.focus(); return; } if (!ok2) { cc.focus(); return; }
    var b = $('button[type=submit]', e.target); b.disabled = true;
    envoyerCarteParCourriel(v, $('#c-offres').checked).then(function (rep) {
      b.disabled = false;
      etat.courrielDonne = true; etat.offresPartenaires = rep.offres; garder();   // on ne garde QUE les deux indicateurs, jamais l'adresse
      $('#form-email').hidden = true; var c = $('#email-ok'); c.hidden = false;
      $('#email-ok-texte').textContent = 'Recto et verso filent vers ' + v.replace(/^(.).*(@.*)$/, '$1•••$2') + '. Ta carte est aussi débloquée ici : tu peux la télécharger et la partager.';
      ch.value = ''; c.focus();
    });
  });
  $('#email').addEventListener('input', function (e) { erreur(e.target, 'email-erreur', ''); });
  $('#c-carte').addEventListener('change', function (e) { if (e.target.checked) erreur(e.target, 'c-carte-erreur', ''); });
  $('#code').addEventListener('input', function (e) { erreur(e.target, 'code-erreur', ''); });
  $('#btn-email-retour').addEventListener('click', function () {
    var suite = S.apresCourriel; S.apresCourriel = null; aller('resultat');
    if (suite === 'telecharger') telecharger(); else if (suite && suite.indexOf('partage:') === 0) PBE.partage.lancer(suite.slice(8));
  });

  /* ---------- Bon partenaire (SIMULATION) ---------- */
  /* SIMULATION : en production, le code est vérifié et consommé côté serveur (usage unique, date limite, commerce émetteur). */
  function validerBon(code) {
    return new Promise(function (ok, ko) {
      setTimeout(function () {
        var bon = C.CODES_SIMULES[code];
        if (!bon) return ko(new Error('Ce code ne correspond à aucun bon. Vérifie les lettres et le tiret.'));
        if (etat.bonsUtilises.indexOf(code) >= 0) return ko(new Error('Ce bon a déjà été utilisé sur cet appareil.'));
        ok(bon);
      }, 350);
    });
  }
  $('#form-code').addEventListener('submit', function (e) {
    e.preventDefault();
    var ch = $('#code'), code = ch.value.trim().toUpperCase().replace(/\s+/g, '');
    if (!code) { erreur(ch, 'code-erreur', 'Saisis le code inscrit sur ton bon.'); ch.focus(); return; }
    validerBon(code).then(function (bon) {
      erreur(ch, 'code-erreur', '');
      etat.bonsUtilises.push(code); etat.cartesBons += C.cartesParBon; etat.partenaire = bon.partenaire; etat.reclame = bon.reclame; garder();
      $('#form-code').hidden = true; $('#ou-trouver').hidden = true; var c = $('#code-ok'); c.hidden = false;
      $('#code-reclame').src = 'img/reclames/reclame-' + bon.reclame + '.jpg'; $('#code-reclame').alt = 'Réclame : ' + bon.partenaire;
      $('#code-ok-titre').textContent = 'Merci, ' + bon.partenaire + ' !';
      $('#code-ok-texte').textContent = C.cartesParBon + ' nouvelles cartes pour toi. Le nom de la maison figurera au verso.';
      ch.value = ''; majJetons(); c.focus();
    }).catch(function (err) { erreur(ch, 'code-erreur', err.message); ch.focus(); });
  });
  $('#btn-code-suite').addEventListener('click', function () {
    if (S.enAttenteDeBon && S.photo && S.scene) { S.enAttenteDeBon = false; transformer(); } else aller(S.photo ? 'scene' : 'photo');
  });

  /* ---------- Album ---------- */
  function majAlbum() {
    var n = Object.keys(etat.album).length, total = C.ordreScenes.length, ul = $('#album-grille');
    $('#album-resume').textContent = n === 0 ? 'Six lieux d\'Arcachon t\'attendent. Chaque carte créée y prend place.' : n === total ? 'Les six lieux sont réunis : ton album est complet. Chapeau !' : n + ' lieu' + (n > 1 ? 'x' : '') + ' sur ' + total + '. Encore ' + (total - n) + ' à découvrir.';
    $('#album-jauge').style.width = Math.round(n / total * 100) + '%';
    ul.innerHTML = '';
    C.ordreScenes.forEach(function (id) {
      var a = etat.album[id], li = document.createElement('li'), d = a ? new Date(a.date) : null;
      li.className = a ? 'acquis' : 'a-venir';
      li.innerHTML = '<span class="medaillon"><img src="' + (a ? a.vignette : 'img/scenes/' + id + '.jpg') + '" alt="">' +
        (a ? '<span class="tampon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg></span>'.replace(/\.500/g, '.5') : '') + '</span>' +
        '<h3>' + scene(id).titre + '</h3><p>' + (a ? 'Le ' + d.getDate() + ' ' + G.MOIS[d.getMonth()] + ', en ' + P.rendus[a.style].annee : 'À découvrir') + '</p>';
      ul.appendChild(li);
    });
  }

  /* ---------- Démarrage ---------- */
  var lieu = new URLSearchParams(location.search).get('lieu');       // ex. index.html?lieu=parc sur le QR code posé dans le parc
  if (lieu && P.scenes[lieu]) { S.sceneProposee = lieu; S.origineProposition = 'qr'; }
  PBE.app = { etat: etat, session: S, aller: aller, annoncer: annoncer, donneesCarte: donneesCarte, exporter: exporter, exigerDeblocage: exigerDeblocage, scene: scene, annee: annee, orientation: orientation, erreur: erreur, reinitialiser: function () { localStorage.removeItem(CLE); location.hash = ''; location.reload(); } };
  afficher(location.hash.slice(1) || 'accueil');
})();
