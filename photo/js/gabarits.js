/* Photo Belle Époque — GABARITS DE CARTE POSTALE (SVG).
   Trois styles de recto (colorisée vers 1905, sépia vers 1899, autochrome 1920), deux orientations,
   bord blanc ou dentelé, et un verso divisé (message, adresse, timbre, partenaire).
   Le même SVG sert à l'affichage (inséré dans la page) et à l'export (polices et photo embarquées,
   puis dessin sur un canvas → JPEG). Toutes les cotes sont en unités de la carte : 1600 × 1029 (14 × 9 cm). */
(function () {
  'use strict';
  var PBE = window.PBE = window.PBE || {};
  var compteur = 0;
  var MOIS_CACHET = ['JANV', 'FÉVR', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var TABLE = '#241812';   // fond visible autour d'une carte à bord dentelé

  function esc(s) { return String(s == null ? '' : s).replace(/'/g, '\u2019').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function dims(orientation, format) {
    var g = format === 'poste' ? 1500 : 1600, p = format === 'poste' ? 1000 : 1029;   // 'poste' : 150 × 100 mm, 1 unité = 0,1 mm
    return orientation === 'portrait' ? { W: p, H: g } : { W: g, H: p };
  }
  function n(v) { return Math.round(v * 10) / 10; }

  function cssPolices(embarquer) {
    if (!embarquer) return '';
    var P = PBE.POLICES_EMBARQUEES || {}, css = '';
    Object.keys(P).forEach(function (fam) {
      css += "@font-face{font-family:'" + fam + "';src:url(data:font/" + (P[fam].format === 'opentype' ? 'otf' : 'ttf') + ';base64,' + P[fam].b64 + ") format('" + P[fam].format + "');}";
    });
    return '<style>' + css + '</style>';
  }

  /* Cachet de la poste : double couronne, ville en haut, département en bas, levée / jour mois / année au centre. */
  function cachet(id, cx, cy, r, date, annee, rot, encre, opacite) {
    var jour = date.getDate(), mois = MOIS_CACHET[date.getMonth()], an = String(annee).slice(-2);
    var levee = (1 + (date.getHours() % 6)) + 'E';
    var rh = r * 0.70, rb = r * 0.905;
    return '<g transform="rotate(' + rot + ' ' + n(cx) + ' ' + n(cy) + ')" opacity="' + opacite + '" filter="url(#' + id + 'encre)" fill="none" stroke="' + encre + '">' +
      '<path id="' + id + 'ch" stroke="none" d="M' + n(cx - rh) + ',' + n(cy) + ' A' + n(rh) + ',' + n(rh) + ' 0 0 1 ' + n(cx + rh) + ',' + n(cy) + '"/>' +
      '<path id="' + id + 'cb" stroke="none" d="M' + n(cx - rb) + ',' + n(cy) + ' A' + n(rb) + ',' + n(rb) + ' 0 0 0 ' + n(cx + rb) + ',' + n(cy) + '"/>' +
      '<circle cx="' + n(cx) + '" cy="' + n(cy) + '" r="' + n(r) + '" stroke-width="' + n(r * 0.035) + '"/>' +
      '<circle cx="' + n(cx) + '" cy="' + n(cy) + '" r="' + n(r * 0.60) + '" stroke-width="' + n(r * 0.026) + '"/>' +
      '<g fill="' + encre + '" stroke="none" font-family="\'PBE Titre\',sans-serif" text-anchor="middle">' +
      '<text font-size="' + n(r * 0.225) + '" letter-spacing="' + n(r * 0.03) + '"><textPath href="#' + id + 'ch" startOffset="50%">ARCACHON</textPath></text>' +
      '<text font-size="' + n(r * 0.19) + '" letter-spacing="' + n(r * 0.04) + '"><textPath href="#' + id + 'cb" startOffset="50%">GIRONDE</textPath></text>' +
      '<text x="' + n(cx) + '" y="' + n(cy - r * 0.24) + '" font-size="' + n(r * 0.20) + '">' + levee + '</text>' +
      '<text x="' + n(cx) + '" y="' + n(cy + r * 0.07) + '" font-size="' + n(r * 0.25) + '">' + jour + ' ' + mois + '</text>' +
      '<text x="' + n(cx) + '" y="' + n(cy + r * 0.36) + '" font-size="' + n(r * 0.25) + '">' + an + '</text>' +
      '</g></g>';
  }

  /* Tracé d'un bord dentelé (festons tournés vers l'intérieur). */
  function traceDentele(W, H, pas, creux) {
    var nx = Math.round(W / pas), ny = Math.round(H / pas), sx = W / nx, sy = H / ny, p = 'M0,0', i;
    for (i = 0; i < nx; i++) p += ' Q' + n((i + 0.5) * sx) + ',' + creux + ' ' + n((i + 1) * sx) + ',0';
    for (i = 0; i < ny; i++) p += ' Q' + n(W - creux) + ',' + n((i + 0.5) * sy) + ' ' + W + ',' + n((i + 1) * sy);
    for (i = nx - 1; i >= 0; i--) p += ' Q' + n((i + 0.5) * sx) + ',' + n(H - creux) + ' ' + n(i * sx) + ',' + H;
    for (i = ny - 1; i >= 0; i--) p += ' Q' + creux + ',' + n((i + 0.5) * sy) + ' 0,' + n(i * sy);
    return p + ' Z';
  }

  function defsCommunes(id, W, H, sombre) {
    return '<filter id="' + id + 'grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="t"/>' +
      '<feColorMatrix in="t" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.12  0 0 0 ' + (sombre ? '0.22' : '0.30') + ' -0.06"/></filter>' +
      '<filter id="' + id + 'encre" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="3" result="t"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="t" scale="2.2" result="d"/><feComponentTransfer in="t" result="m"><feFuncA type="discrete" tableValues="0.35 1 1 1 0.7 1 1 1"/></feComponentTransfer>' +
      '<feComposite in="d" in2="m" operator="in"/></filter>' +
      '<radialGradient id="' + id + 'jauni" cx="50%" cy="50%" r="72%"><stop offset="0.62" stop-color="#8a5a20" stop-opacity="0"/><stop offset="1" stop-color="#8a5a20" stop-opacity="' + (sombre ? '0' : '0.16') + '"/></radialGradient>';
  }

  function placerPhoto(id, photo, cadrage, R, rx) {
    var k = Math.max(R.w / photo.w, R.h / photo.h), dw = photo.w * k, dh = photo.h * k;
    var cx = cadrage && cadrage.x != null ? cadrage.x : 0.5, cy = cadrage && cadrage.y != null ? cadrage.y : 0.5;
    var x = R.x - (dw - R.w) * cx, y = R.y - (dh - R.h) * cy;
    return { defs: '<clipPath id="' + id + 'cp"><rect x="' + R.x + '" y="' + R.y + '" width="' + R.w + '" height="' + R.h + '" rx="' + (rx || 0) + '"/></clipPath>',
      image: '<image href="' + photo.href + '" x="' + n(x) + '" y="' + n(y) + '" width="' + n(dw) + '" height="' + n(dh) + '" preserveAspectRatio="none" clip-path="url(#' + id + 'cp)"/>' };
  }
  function tailleTexte(texte, base, largeur, facteur) { return Math.min(base, Math.floor(largeur / (texte.length * facteur))); }

  /* Rectangle de la photo selon le style : utile à l'application pour le curseur avant/après. */
  function cadrePhoto(style, orientation, format) {
    var D = dims(orientation, format), W = D.W, H = D.H;
    if (style === 'sepia') return { x: 66, y: 66, w: W - 132, h: H - 66 - 160 };
    if (style === 'autochrome') return { x: 46, y: 46, w: W - 92, h: H - 46 - 116 };
    return { x: 26, y: 26, w: W - 52, h: H - 26 - 98 };
  }

  /* ---------- RECTO ----------
     d = { style, orientation, bord: 'blanc'|'dentele', photo: { href, w, h }, cadrage: { x, y } (0..1),
           legende, numero, date: Date, estDemonstration, embarquer: bool } */
  function recto(d) {
    var id = 'pbe' + (++compteur) + '_', D = dims(d.orientation, d.format), W = D.W, H = D.H, C = PBE.CONFIG;
    var style = d.style || 'colorisee', R = cadrePhoto(style, d.orientation, d.format), date = d.date || new Date();
    var annee = C.anneeCachet[style], sombre = style === 'autochrome';
    var ph = placerPhoto(id, d.photo, d.cadrage, R, sombre ? 12 : 0);
    var filigrane = d.estDemonstration ? 'Aperçu sans IA · démonstration' : 'Image créée par IA · ' + C.marque;
    var legende = d.legende, corps = '', defs = defsCommunes(id, W, H, sombre) + ph.defs, papier;
    var wm = function (y) {
      return '<text x="' + (R.x + R.w - 18) + '" y="' + y + '" text-anchor="end" font-family="\'PBE Texte\',serif" font-size="' + (W > H ? 21 : 22) + '" fill="#fff" fill-opacity="0.9" stroke="#000" stroke-opacity="0.5" stroke-width="3.5" paint-order="stroke" letter-spacing="0.5">' + esc(filigrane) + '</text>';
    };

    if (style === 'sepia') {
      papier = '#EDE1C6';
      var l1 = C.ville + '. — ' + legende, f1 = tailleTexte(l1, 42, W - 160, 0.56);
      corps = '<rect width="' + W + '" height="' + H + '" fill="' + papier + '"/>' + ph.image +
        '<rect x="' + R.x + '" y="' + R.y + '" width="' + R.w + '" height="' + R.h + '" fill="none" stroke="#3b2a1c" stroke-opacity="0.55" stroke-width="2"/>' +
        '<rect x="' + (R.x - 12) + '" y="' + (R.y - 12) + '" width="' + (R.w + 24) + '" height="' + (R.h + 24) + '" fill="none" stroke="#3b2a1c" stroke-opacity="0.28" stroke-width="1.2"/>' +
        wm(R.y + R.h - 18) +
        '<text x="' + W / 2 + '" y="' + (R.y + R.h + 74) + '" text-anchor="middle" font-family="\'PBE Texte\',serif" font-size="' + f1 + '" fill="#3A2A1E" letter-spacing="1.2">' + esc(l1) + '</text>' +
        '<text x="' + W / 2 + '" y="' + (R.y + R.h + 116) + '" text-anchor="middle" font-family="\'PBE Texte\',serif" font-size="21" fill="#5b4632" letter-spacing="3.5">N° ' + d.numero + ' · PHOT. ' + esc(C.sigleEditeur) + ', ARCACHON</text>' +
        (d.format === 'poste' ? '' : cachet(id, R.x + R.w - 118, R.y + 112, 96, date, annee, -13, '#2a2018', 0.72));
    } else if (sombre) {
      papier = '#16110E';
      var jour = date.getDate() + (date.getDate() === 1 ? 'er' : '') + ' ' + MOIS[date.getMonth()] + ' ' + annee;
      var l2 = 'Arcachon — ' + legende, f2 = tailleTexte(l2, 50, W - 120, 0.40);
      defs += '<radialGradient id="' + id + 'vig" cx="50%" cy="50%" r="75%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.38"/></radialGradient>';
      corps = '<rect width="' + W + '" height="' + H + '" fill="' + papier + '"/>' +
        '<rect x="14" y="14" width="' + (W - 28) + '" height="' + (H - 28) + '" fill="none" stroke="#4a3b2c" stroke-width="1.5"/>' + ph.image +
        '<rect x="' + R.x + '" y="' + R.y + '" width="' + R.w + '" height="' + R.h + '" rx="12" fill="url(#' + id + 'vig)"/>' +
        wm(R.y + R.h - 18) +
        '<text x="' + (R.x + 6) + '" y="' + (R.y + R.h + 62) + '" font-family="\'PBE Plume\',cursive" font-size="' + f2 + '" fill="#EFE6D2">' + esc(l2) + '</text>' +
        '<text x="' + (R.x + R.w - 4) + '" y="' + (R.y + R.h + 96) + '" text-anchor="end" font-family="\'PBE Texte\',serif" font-size="19" fill="#B8A98C" letter-spacing="3.2">AUTOCHROME · ' + esc(jour.toUpperCase()) + ' · PL. N° ' + d.numero + '</text>';
    } else {
      papier = '#F3ECDB';
      var l3 = C.ville + '. — ' + legende + '. — ' + C.sigleEditeur, f3 = tailleTexte(d.numero + '   ' + l3, 41, W - 90, 0.53);
      defs += '<linearGradient id="' + id + 'fondu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + papier + '" stop-opacity="0"/><stop offset="1" stop-color="' + papier + '" stop-opacity="1"/></linearGradient>';
      corps = '<rect width="' + W + '" height="' + H + '" fill="' + papier + '"/>' + ph.image +
        '<rect x="' + R.x + '" y="' + (R.y + R.h - 44) + '" width="' + R.w + '" height="45" fill="url(#' + id + 'fondu)"/>' +
        wm(R.y + R.h - 58) +
        '<text x="' + (R.x + 14) + '" y="' + (H - 34) + '" font-family="\'PBE Legende\',serif" font-size="' + f3 + '" fill="#232B36"><tspan>' + d.numero + '</tspan><tspan dx="' + n(f3 * 0.7) + '">' + esc(l3) + '</tspan></text>' +
        (d.format === 'poste' ? '' : cachet(id, R.x + R.w - 132, R.y + 124, 98, date, annee, -14, '#1b1b22', 0.74));
    }
    var effets = '<rect width="' + W + '" height="' + H + '" filter="url(#' + id + 'grain)" style="mix-blend-mode:multiply" opacity="0.9"/>' +
      (d.fondPerdu ? '' : '<rect width="' + W + '" height="' + H + '" fill="url(#' + id + 'jauni)"/>');
    return envelopper(id, W, H, defs, corps + effets, d.bord === 'dentele' && !sombre && !d.fondPerdu, d.embarquer, 'Carte postale, recto : ' + C.ville + ' — ' + legende, d.fondPerdu, papier);
  }

  function envelopper(id, W, H, defs, contenu, dentele, embarquer, titre, fondPerdu, papier) {
    var dedans = contenu;
    if (fondPerdu) {   // fichier d'impression : le fond déborde de « fondPerdu » unités de chaque côté du format fini
      dedans = '<rect width="' + (W + 2 * fondPerdu) + '" height="' + (H + 2 * fondPerdu) + '" fill="' + papier + '"/><g transform="translate(' + fondPerdu + ' ' + fondPerdu + ')">' + contenu + '</g>';
      W += 2 * fondPerdu; H += 2 * fondPerdu;
    }
    if (dentele) {
      var tr = traceDentele(W, H, 22, 7), e = 0.945, tx = n(W * (1 - e) / 2), ty = n(H * (1 - e) / 2);
      defs += '<clipPath id="' + id + 'dent"><path d="' + tr + '"/></clipPath><filter id="' + id + 'ombre" x="-5%" y="-5%" width="110%" height="112%"><feGaussianBlur stdDeviation="9"/></filter>';
      dedans = '<rect width="' + W + '" height="' + H + '" fill="' + TABLE + '"/>' +
        '<g transform="translate(' + tx + ' ' + ty + ') scale(' + e + ')"><path d="' + tr + '" transform="translate(6 12)" fill="#000" opacity="0.55" filter="url(#' + id + 'ombre)"/>' +
        '<g clip-path="url(#' + id + 'dent)">' + contenu + '</g></g>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(titre) + '">' +
      cssPolices(embarquer) + '<defs>' + defs + '</defs>' + dedans + '</svg>';
  }

  function couperLignes(texte, max, lignesMax) {
    var mots = String(texte || '').replace(/\s+/g, ' ').trim().split(' '), L = [], c = '';
    mots.forEach(function (m) { if ((c + ' ' + m).trim().length > max && c) { L.push(c); c = m; } else c = (c + ' ' + m).trim(); });
    if (c) L.push(c);
    if (L.length > lignesMax) { L = L.slice(0, lignesMax); L[lignesMax - 1] = L[lignesMax - 1].replace(/.{0,3}$/, '…'); }
    return L;
  }

  /* Timbre FICTIF à notre marque (aucun timbre réel n'est reproduit) : arc outrepassé et étoile. */
  function timbre(x, y) {
    var w = 150, h = 182, c = '#8E2B22';
    return '<g transform="translate(' + x + ' ' + y + ')"><rect x="-7" y="-7" width="' + (w + 14) + '" height="' + (h + 14) + '" fill="#F4EEDD"/>' +
      '<rect x="-7" y="-7" width="' + (w + 14) + '" height="' + (h + 14) + '" fill="none" stroke="#EFE6D0" stroke-width="9" stroke-dasharray="0.1 12.8" stroke-linecap="round" opacity="0"/>' +
      '<rect width="' + w + '" height="' + h + '" fill="' + c + '"/><rect x="7" y="7" width="' + (w - 14) + '" height="' + (h - 14) + '" fill="none" stroke="#F1E3C0" stroke-width="1.6"/>' +
      '<path d="M48,128 L48,92 C36,80 34,58 46,44 C56,32 66,30 75,22 C84,30 94,32 104,44 C116,58 114,80 102,92 L102,128 Z" fill="none" stroke="#F1E3C0" stroke-width="3"/>' +
      '<path d="M75,52 l5.3,10.8 11.9,1.7 -8.6,8.4 2,11.8 -10.6,-5.6 -10.6,5.6 2,-11.8 -8.6,-8.4 11.9,-1.7z" fill="#F1E3C0"/>' +
      '<text x="75" y="152" text-anchor="middle" font-family="\'PBE Titre\',sans-serif" font-size="15" letter-spacing="2.4" fill="#F1E3C0">ARCACHON</text>' +
      '<text x="75" y="171" text-anchor="middle" font-family="\'PBE Titre\',sans-serif" font-size="12" letter-spacing="1.5" fill="#F1E3C0">SOUVENIR · 10 c</text>' +
      '<g fill="#F4EEDD">' + (function () { var s = '', i; for (i = 0; i <= 13; i++) { s += '<circle cx="' + n(-7 + i * (w + 14) / 13) + '" cy="-7" r="4.4"/><circle cx="' + n(-7 + i * (w + 14) / 13) + '" cy="' + (h + 7) + '" r="4.4"/>'; } for (i = 1; i < 15; i++) { s += '<circle cx="-7" cy="' + n(-7 + i * (h + 14) / 15) + '" r="4.4"/><circle cx="' + (w + 7) + '" cy="' + n(-7 + i * (h + 14) / 15) + '" r="4.4"/>'; } return s; })() + '</g></g>';
  }

  /* ---------- VERSO (toujours en largeur, dos divisé comme après 1904) ----------
     d = { style, numero, legende, date, message, signature, partenaire, estDemonstration, embarquer } */
  function verso(d) {
    var id = 'pbe' + (++compteur) + '_', W = 1600, H = 1029, C = PBE.CONFIG, date = d.date || new Date();
    var annee = C.anneeCachet[d.style || 'colorisee'], encre = '#3d3226', bistre = '#6b5a45';
    var papier = '#F1E9D6', defs = defsCommunes(id, W, H, false), s = '';
    var jourAuj = date.getDate() + (date.getDate() === 1 ? 'er' : '') + ' ' + MOIS[date.getMonth()] + ' ' + date.getFullYear();
    var mention = d.estDemonstration
      ? 'Aperçu de démonstration : effet photographique appliqué sans IA, d\'après une photographie du ' + jourAuj + '.'
      : 'Image créée avec une intelligence artificielle d\'après une photographie du ' + jourAuj + '.';
    s += '<rect width="' + W + '" height="' + H + '" fill="' + papier + '"/>';
    s += '<text x="' + W / 2 + '" y="112" text-anchor="middle" font-family="\'PBE Titre\',sans-serif" font-size="66" letter-spacing="17" fill="' + encre + '">CARTE POSTALE</text>';
    s += '<g stroke="' + encre + '" stroke-width="1.6" fill="none"><path d="M560,140 H1040"/><path d="M700,150 H900"/></g><path d="M800,136 l9,9 -9,9 -9,-9z" fill="' + encre + '"/>';
    s += '<text x="420" y="212" text-anchor="middle" font-family="\'PBE Titre\',sans-serif" font-size="24" letter-spacing="7" fill="' + bistre + '">CORRESPONDANCE</text>';
    s += '<text x="1150" y="212" text-anchor="middle" font-family="\'PBE Titre\',sans-serif" font-size="24" letter-spacing="7" fill="' + bistre + '">ADRESSE</text>';
    s += '<path d="M800,190 V905" stroke="' + encre + '" stroke-width="1.6"/>';
    s += '<text transform="translate(782 548) rotate(-90)" text-anchor="middle" font-family="\'PBE Texte\',serif" font-size="17" letter-spacing="2" fill="' + bistre + '">Éditions ' + esc(C.marque) + ', Arcachon. — Série « Belle Époque ». — N° ' + d.numero + '</text>';
    // Correspondance
    var lignes = couperLignes(d.message || 'Un souvenir d\'Arcachon, où nous voici revenus au temps des ombrelles et des calèches.', 31, 5);
    lignes.forEach(function (l, i) { s += '<text x="92" y="' + (318 + i * 70) + '" font-family="\'PBE Plume\',cursive" font-size="50" fill="#2b3350">' + esc(l) + '</text>'; });
    if (d.signature) s += '<text x="720" y="' + (318 + Math.min(lignes.length, 5) * 70 + 4) + '" text-anchor="end" font-family="\'PBE Plume\',cursive" font-size="50" fill="#2b3350">' + esc(d.signature) + '</text>';
    // Adresse
    s += '<text x="872" y="560" font-family="\'PBE Plume\',cursive" font-size="50" fill="' + bistre + '">M</text>';
    [560, 650, 740, 830].forEach(function (y, i) { s += '<path d="M' + (i === 0 ? 930 : 872) + ',' + (y + 8) + ' H1508" stroke="' + bistre + '" stroke-width="1.6" stroke-dasharray="1.5 7" stroke-linecap="round"/>'; });
    // Timbre fictif et cachet
    s += timbre(1352, 216) + cachet(id, 1300, 352, 104, date, annee, -11, '#1b1b22', 0.78);
    s += '<g stroke="#1b1b22" stroke-width="3" fill="none" opacity="0.6" filter="url(#' + id + 'encre)">' + [0, 1, 2, 3].map(function (i) { return '<path d="M1396,' + (300 + i * 24) + ' q18,-12 36,0 t36,0 t36,0 t36,0"/>'; }).join('') + '</g>';
    // Partenaire
    var part = d.partenaire || null;
    s += '<g transform="translate(84 772)"><rect width="640" height="146" fill="none" stroke="' + encre + '" stroke-width="1.6"/><rect x="8" y="8" width="624" height="130" fill="none" stroke="' + encre + '" stroke-width="0.8"/>' +
      '<path d="M320,0 l10,10 -10,10 -10,-10z" fill="' + papier + '" stroke="' + encre + '" stroke-width="1.4" transform="translate(0 -10)"/>' +
      '<text x="320" y="56" text-anchor="middle" font-family="\'PBE Titre\',sans-serif" font-size="22" letter-spacing="7" fill="' + bistre + '">' + (part ? 'OFFERT PAR' : 'EMPLACEMENT PARTENAIRE') + '</text>' +
      '<text x="320" y="108" text-anchor="middle" font-family="\'PBE Legende\',serif" font-size="' + (part ? tailleTexte(part, 46, 580, 0.56) : 30) + '" fill="' + (part ? '#7A241D' : bistre) + '">' + esc(part || '« Offert par… » : votre maison ici') + '</text></g>';
    s += '<text x="' + W / 2 + '" y="972" text-anchor="middle" font-family="\'PBE Texte\',serif" font-size="21" letter-spacing="0.6" fill="' + bistre + '">' + esc(mention) + '</text>';
    s += '<rect width="' + W + '" height="' + H + '" filter="url(#' + id + 'grain)" style="mix-blend-mode:multiply" opacity="0.8"/><rect width="' + W + '" height="' + H + '" fill="url(#' + id + 'jauni)"/>';
    return envelopper(id, W, H, defs, s, false, d.embarquer, 'Carte postale, verso');
  }

  /* ---------- VERSO À POSTER (15 × 10 cm) ----------
     Moitié gauche : message, partenaire, mention IA. Moitié droite laissée LIBRE : cadre du timbre et lignes d'adresse
     vides (l'imprimeur y porte l'adresse et affranchit). Aucun faux timbre ni faux cachet : la carte part vraiment.
     La bande basse du côté adresse reste vierge (indexation postale).
     d = { numero, legende, date, message, signature, partenaire, estDemonstration, embarquer, fondPerdu } */
  function versoPoste(d) {
    var id = 'pbe' + (++compteur) + '_', W = 1500, H = 1000, C = PBE.CONFIG, date = d.date || new Date();
    var encre = '#3d3226', bistre = '#6b5a45', papier = '#FBF7EC', s = '';
    var jourAuj = date.getDate() + (date.getDate() === 1 ? 'er' : '') + ' ' + MOIS[date.getMonth()] + ' ' + date.getFullYear();
    var mention = d.estDemonstration ? ['Aperçu de démonstration : effet photographique appliqué sans IA,', 'd\'après une photographie du ' + jourAuj + '.']
      : ['Image créée avec une intelligence artificielle', 'd\'après une photographie du ' + jourAuj + '.'];
    s += '<rect width="' + W + '" height="' + H + '" fill="' + papier + '"/>';
    s += '<text x="400" y="118" text-anchor="middle" font-family="\'PBE Titre\',sans-serif" font-size="50" letter-spacing="13" fill="' + encre + '">CARTE POSTALE</text>';
    s += '<g stroke="' + encre + '" stroke-width="1.6" fill="none"><path d="M200,142 H600"/></g><path d="M400,133 l9,9 -9,9 -9,-9z" fill="' + encre + '"/>';
    s += '<path d="M770,80 V800" stroke="' + encre + '" stroke-width="1.6"/>';
    s += '<text transform="translate(752 440) rotate(-90)" text-anchor="middle" font-family="\'PBE Texte\',serif" font-size="16" letter-spacing="2" fill="' + bistre + '">Éditions ' + esc(C.marque) + ', Arcachon. — Série « Belle Époque ». — N° ' + d.numero + '. — ' + esc(d.legende) + '</text>';
    var lignes = couperLignes(d.message || '', 30, 6);
    lignes.forEach(function (l, i) { s += '<text x="80" y="' + (250 + i * 68) + '" font-family="\'PBE Plume\',cursive" font-size="49" fill="#2b3350">' + esc(l) + '</text>'; });
    if (d.signature) s += '<text x="700" y="' + (250 + Math.max(1, lignes.length) * 68 + 4) + '" text-anchor="end" font-family="\'PBE Plume\',cursive" font-size="49" fill="#2b3350">' + esc(d.signature) + '</text>';
    if (d.partenaire) s += '<g transform="translate(80 742)"><rect width="620" height="112" fill="none" stroke="' + encre + '" stroke-width="1.5"/><rect x="7" y="7" width="606" height="98" fill="none" stroke="' + encre + '" stroke-width="0.8"/>' +
      '<text x="310" y="42" text-anchor="middle" font-family="\'PBE Titre\',sans-serif" font-size="19" letter-spacing="6" fill="' + bistre + '">OFFERT PAR</text>' +
      '<text x="310" y="87" text-anchor="middle" font-family="\'PBE Legende\',serif" font-size="' + tailleTexte(d.partenaire, 40, 560, 0.56) + '" fill="#7A241D">' + esc(d.partenaire) + '</text></g>';
    mention.forEach(function (l, i) { s += '<text x="80" y="' + (906 + i * 26) + '" font-family="\'PBE Texte\',serif" font-size="18" letter-spacing="0.4" fill="' + bistre + '">' + esc(l) + '</text>'; });
    // Côté droit : timbre et adresse laissés libres
    s += '<rect x="1220" y="80" width="200" height="240" fill="none" stroke="' + bistre + '" stroke-width="1.4" stroke-dasharray="7 7"/>';
    [540, 620, 700, 780].forEach(function (y) { s += '<path d="M840,' + y + ' H1420" stroke="' + bistre + '" stroke-width="1.5" stroke-dasharray="1.5 7" stroke-linecap="round"/>'; });
    return envelopper(id, W, H, '', s, false, d.embarquer, 'Carte postale à poster, verso', d.fondPerdu, papier);
  }

  /* ---------- EXPORT : SVG → canvas → JPEG ---------- */
  function blobVersDataURL(blob) {
    return new Promise(function (ok, ko) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.onerror = ko; f.readAsDataURL(blob); });
  }
  /* Inscrit la résolution (points par pouce) dans l'en-tête JFIF du JPEG, pour que l'imprimeur lise le bon format. */
  function avecResolution(blob, ppp) {
    return blob.arrayBuffer().then(function (buf) {
      var o = new Uint8Array(buf);
      if (o[2] === 0xFF && o[3] === 0xE0 && o[6] === 0x4A && o[7] === 0x46) { o[13] = 1; o[14] = ppp >> 8; o[15] = ppp & 255; o[16] = ppp >> 8; o[17] = ppp & 255; }
      return new Blob([o], { type: 'image/jpeg' });
    });
  }
  /* options : { pivoter: true (quart de tour, pour livrer un recto en hauteur dans une page en largeur), ppp: 300 } */
  function svgVersJpeg(svg, grandCote, qualite, options) {
    options = options || {};
    return new Promise(function (ok, ko) {
      var m = /viewBox="0 0 (\d+) (\d+)"/.exec(svg), W = +m[1], H = +m[2], k = (grandCote || 1600) / Math.max(W, H);
      var url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })), im = new Image();
      im.onload = function () {
        var w = Math.round(W * k), h = Math.round(H * k), c = document.createElement('canvas');
        c.width = options.pivoter ? h : w; c.height = options.pivoter ? w : h;
        var x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
        var dessiner = function () { x.save(); if (options.pivoter) { x.translate(0, w); x.rotate(-Math.PI / 2); } x.drawImage(im, 0, 0, w, h); x.restore(); };
        dessiner();   // deux passes : la première laisse au navigateur le temps d'activer les polices embarquées dans le SVG
        setTimeout(function () {
          dessiner(); URL.revokeObjectURL(url);
          c.toBlob(function (b) {
            if (!b) return ko(new Error('Export impossible'));
            (options.ppp ? avecResolution(b, options.ppp) : Promise.resolve(b)).then(function (b2) { ok({ blob: b2, largeur: c.width, hauteur: c.height }); });
          }, 'image/jpeg', qualite || 0.9);
        }, 60);
      };
      im.onerror = function () { URL.revokeObjectURL(url); ko(new Error('Gabarit SVG illisible')); };
      im.src = url;
    });
  }

  PBE.gabarits = { recto: recto, verso: verso, versoPoste: versoPoste, POLICES_CSS: cssPolices, cadrePhoto: cadrePhoto, dims: dims, svgVersJpeg: svgVersJpeg, blobVersDataURL: blobVersDataURL, MOIS: MOIS };
})();
