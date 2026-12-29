/* Photo Belle Époque — PARTAGE NUMÉRIQUE (tout se fabrique dans le navigateur, sans serveur).
   1. Story 9:16 (1080 × 1920) et publication 4:5 (1080 × 1350) : la carte posée sur un fond Belle Époque,
      avec le nom du lieu, la mention de transparence et l'adresse du site. Sortie : JPEG.
   2. Animation avant / après en boucle (3,8 s) : la photo d'aujourd'hui est balayée vers la vue d'époque.
      Sortie : vidéo MP4 ou WebM par MediaRecorder quand le navigateur sait l'enregistrer, sinon GIF (encodeur ci-dessous).
   3. « La carte s'anime » (vidéo par IA) : emplacement réservé, rien n'est produit. */
(function () {
  'use strict';
  var PBE = window.PBE, C = PBE.CONFIG, G = PBE.gabarits;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var courant = null;   // { blob, nom, type, largeur, hauteur, url }
  function app() { return PBE.app; }
  function esc(s) { return String(s).replace(/'/g, '\u2019').replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function mention() { var r = app().session.resultats[app().session.style]; return r.estDemonstration ? 'Aperçu sans IA · démonstration' : 'Image créée par IA'; }
  function racineNom() { return 'arcachon-' + app().annee() + '-' + app().scene().titre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  var FRISE = '<g fill="none" stroke="#DDBD76" stroke-width="1.3" stroke-linecap="round"><path d="M100,14 C90,5 78,4 68,11 C59,17 50,20 38,15 C28,11 18,10 4,14"/><path d="M68,11 C66,19 58,22 53,17 C50,13 55,9 58,13"/><path d="M120,14 C130,5 142,4 152,11 C161,17 170,20 182,15 C192,11 202,10 216,14"/><path d="M152,11 C154,19 162,22 167,17 C170,13 165,9 162,13"/><path d="M110,4 C114,9 118,12 122,14 C118,16 114,19 110,24 C106,19 102,16 98,14 C102,12 106,9 110,4Z"/></g><circle cx="110" cy="14" r="2.6" fill="#DDBD76"/>';

  /* ---------- 1. Formats story et publication ---------- */
  function festons(y, W, r, couleur) {          // feston de store : demi-cercles mordant vers le haut
    var d = 'M0,' + (y + r) + ' H' + W + ' V' + y; for (var x = W; x > 0; x -= 2 * r) d += ' A' + r + ',' + r + ' 0 0 0 ' + (x - 2 * r) + ',' + y; return '<path d="' + d + ' Z" fill="' + couleur + '"/>';
  }
  function vagues(y, W, H, pas, creux, couleur, op) {
    var d = 'M0,' + y + ' q' + pas / 2 + ',' + (-creux) + ' ' + pas + ',0'; for (var x = pas; x < W; x += pas) d += ' t' + pas + ',0'; return '<path d="' + d + ' V' + H + ' H0Z" fill="' + couleur + '"' + (op ? ' opacity="' + op + '"' : '') + '/>';
  }
  function formatImage(genre) {
    var story = genre === 'story', W = 1080, H = story ? 1920 : 1350, sc = app().scene(), an = app().annee();
    var K = { sable: '#FFF6E8', corail: '#FF7A62', menthe: '#A8E6CF', bassin: '#125F7A', marine: '#0E3A4B', soleil: '#FFD166' };
    var M = story ? { ray: 880, plaque: [60, 130, 640, 300], t: [118, 262, 378], zone: [520, 730, 900], vag: 1590, pil: [[60, 1716], [60, 1800]], bulle: 1470 }
                  : { ray: 520, plaque: [50, 56, 500, 232], t: [90, 160, 250], zone: [318, 560, 880], vag: 1140, pil: [[50, 1262], [560, 1262]], bulle: 0 };
    return app().exporter('recto').then(function (j) { return G.blobVersDataURL(j.blob).then(function (href) { return { href: href, w: j.largeur, h: j.hauteur }; }); }).then(function (carte) {
      var k = Math.min(M.zone[2] / carte.w, M.zone[1] / carte.h), cw = carte.w * k, ch = carte.h * k, marge = 24, leg = story ? 104 : 84;
      var fw = cw + 2 * marge, fh = ch + marge + leg, fx = (W - fw) / 2, fy = M.zone[0] + (M.zone[1] + leg - fh) / 2;
      var rayures = ''; for (var x = 0; x < W; x += 216) rayures += '<rect x="' + x + '" y="0" width="108" height="' + M.ray + '" fill="' + K.corail + '"/>';
      var pilule = function (x, y, texte, pol) {
        var l = texte.length * (story ? 16.2 : 14.6) + 56, h = story ? 58 : 52;
        return '<rect x="' + x + '" y="' + (y - h + 16) + '" width="' + l + '" height="' + h + '" rx="' + h / 2 + '" fill="' + K.sable + '"/><text x="' + (x + 28) + '" y="' + (y - (story ? 3 : 2)) + '" font-family="' + pol + '" font-size="' + (story ? 27 : 24) + '" fill="' + K.marine + '">' + esc(texte) + '</text>';
      };
      var cx0 = fx + fw - 40, cy0 = fy + 14, r = story ? 92 : 74;        // cachet postal, à cheval sur le coin du tirage
      var cachet = '<g transform="rotate(14 ' + cx0 + ' ' + cy0 + ')"><circle cx="' + cx0 + '" cy="' + cy0 + '" r="' + r + '" fill="' + K.sable + '" stroke="' + K.bassin + '" stroke-width="5"/><circle cx="' + cx0 + '" cy="' + cy0 + '" r="' + (r - 14) + '" fill="none" stroke="' + K.bassin + '" stroke-width="3"/>' +
        '<text x="' + cx0 + '" y="' + (cy0 - r * 0.16) + '" text-anchor="middle" font-family="\'PBE Sans\',sans-serif" font-size="' + r * 0.25 + '" letter-spacing="2" fill="' + K.bassin + '">ARCACHON</text>' +
        '<text x="' + cx0 + '" y="' + (cy0 + r * 0.38) + '" text-anchor="middle" font-family="\'PBE Riviera Italique\',serif" font-size="' + r * 0.52 + '" fill="' + K.bassin + '">' + an + '</text></g>';
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '">' + G.POLICES_CSS(true) +
        '<defs><filter id="o" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur stdDeviation="18"/></filter></defs>' +
        '<rect width="' + W + '" height="' + H + '" fill="' + K.sable + '"/>' + rayures + festons(M.ray - 36, W, 36, K.sable) +
        '<circle cx="' + (W - 150) + '" cy="' + (M.plaque[1] + 110) + '" r="' + (story ? 84 : 66) + '" fill="' + K.soleil + '"/>' +
        '<rect x="' + M.plaque[0] + '" y="' + M.plaque[1] + '" width="' + M.plaque[2] + '" height="' + M.plaque[3] + '" rx="44" fill="' + K.sable + '"/>' +
        '<text x="' + (M.plaque[0] + 40) + '" y="' + M.t[1] + '" font-family="\'PBE Riviera\',serif" font-size="' + M.t[0] + '" letter-spacing="-2" fill="' + K.marine + '">Coucou</text>' +
        '<text x="' + (M.plaque[0] + 40) + '" y="' + M.t[2] + '" font-family="\'PBE Riviera Italique\',serif" font-size="' + M.t[0] + '" letter-spacing="-2" fill="' + K.bassin + '">de ' + an + ' !</text>' +
        vagues(M.vag, W, H, 140, 56, K.menthe) + vagues(M.vag + (story ? 90 : 64), W, H, 140, 56, K.bassin, 0.92) +
        '<g transform="rotate(-2.5 ' + W / 2 + ' ' + (fy + fh / 2) + ')"><rect x="' + (fx + 6) + '" y="' + (fy + 26) + '" width="' + fw + '" height="' + fh + '" rx="14" fill="' + K.marine + '" opacity="0.45" filter="url(#o)"/>' +
        '<rect x="' + fx + '" y="' + fy + '" width="' + fw + '" height="' + fh + '" rx="12" fill="#fff"/><image href="' + carte.href + '" x="' + (fx + marge) + '" y="' + (fy + marge) + '" width="' + cw + '" height="' + ch + '"/>' +
        '<text x="' + W / 2 + '" y="' + (fy + marge + ch + leg * 0.66) + '" text-anchor="middle" font-family="\'PBE Riviera Italique\',serif" font-size="' + (story ? 50 : 42) + '" fill="' + K.bassin + '">' + esc(sc.titre + ', Arcachon') + '</text>' + cachet + '</g>' +
        (M.bulle ? '<g transform="rotate(4 820 ' + M.bulle + ')"><path d="M640,' + (M.bulle - 44) + ' h330 a36,36 0 0 1 36,36 v52 h-366 a36,36 0 0 1 -36,-36 v-16 a36,36 0 0 1 36,-36z" fill="' + K.soleil + '"/><text x="805" y="' + (M.bulle + 14) + '" text-anchor="middle" font-family="\'PBE Sans\',sans-serif" font-size="32" fill="' + K.marine + '">Fais la tienne</text></g>' : '') +
        pilule(M.pil[0][0], M.pil[0][1], mention(), "'PBE Sans',sans-serif") + pilule(M.pil[1][0], M.pil[1][1], C.adresseSite, "'PBE Sans',sans-serif") + '</svg>';
      return G.svgVersJpeg(svg, H, 0.9).then(function (j) { return { blob: j.blob, largeur: j.largeur, hauteur: j.hauteur, type: 'image/jpeg', nom: racineNom() + (story ? '-story' : '-publication') + '.jpg' }; });
    });
  }

  /* ---------- 2. Animation avant / après ---------- */
  var DUREE = 3.8, LARG = 720, HAUT = 900;
  function chargerUrl(url) { return new Promise(function (ok, ko) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = ko; i.src = url; }); }
  /* Renvoie une fonction dessiner(ctx, t) pour t de 0 à DUREE secondes. */
  function preparerAnimation() {
    var S = app().session, r = S.resultats[S.style], sc = app().scene(), R = G.cadrePhoto(S.style, app().orientation());
    return Promise.all([chargerUrl(S.photo.url), chargerUrl(r.url), document.fonts.load("italic 800 40px Fraunces"), document.fonts.load("800 40px Fraunces"), document.fonts.load("700 20px Poppins")]).then(function (im) {
      var ratio = R.w / R.h, bw = Math.min(600, 640 * ratio), bh = bw / ratio; if (bh > 640) { bh = 640; bw = bh * ratio; }
      var bx = (LARG - bw) / 2, by = 112 + (640 - bh) / 2;
      function cadrer(img) { var k = Math.max(bw / img.naturalWidth, bh / img.naturalHeight), dw = img.naturalWidth * k, dh = img.naturalHeight * k; return [bx - (dw - bw) * S.cadrage.x, by - (dh - bh) * S.cadrage.y, dw, dh]; }
      var a = cadrer(im[0]), b = cadrer(im[1]), m = mention().toUpperCase(), an = String(app().annee());
      var bulle = function (ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
      return function (ctx, t) {
        ctx.fillStyle = '#FFF6E8'; ctx.fillRect(0, 0, LARG, HAUT);
        var dec = (t / DUREE) * 104;                                        // les rayures glissent d'une période par boucle
        ctx.fillStyle = '#FFD9CF'; for (var x0 = -104 + dec; x0 < LARG; x0 += 104) ctx.fillRect(x0, 0, 52, 430);
        ctx.fillStyle = '#FFF6E8'; for (var fx = 0; fx < LARG + 40; fx += 40) { ctx.beginPath(); ctx.arc(fx + 20, 430, 20, Math.PI, 0); ctx.fill(); }
        ctx.fillStyle = '#FFD166'; ctx.beginPath(); ctx.arc(LARG - 76, 66 - 6 * Math.sin(t / DUREE * 2 * Math.PI), 36, 0, 2 * Math.PI); ctx.fill();
        ctx.textAlign = 'left'; ctx.font = '700 17px Poppins'; var lieu = 'ARCACHON · ' + sc.titre.toUpperCase(), lw0 = ctx.measureText(lieu).width + 32;
        ctx.fillStyle = '#FFF6E8'; bulle(ctx, 36, 42, lw0, 40, 20); ctx.fill(); ctx.fillStyle = '#0E3A4B'; ctx.fillText(lieu, 52, 68);
        // p : part de l'image d'époque déjà révélée (0 → 1), avec un retour rapide pour boucler sans saut
        var p = t < 0.7 ? 0 : t < 2.3 ? (t - 0.7) / 1.6 : t < 3.4 ? 1 : 1 - (t - 3.4) / 0.4; p = p * p * (3 - 2 * p);
        ctx.fillStyle = 'rgba(14,58,75,.18)'; bulle(ctx, bx - 10, by - 2, bw + 28, bh + 30, 10); ctx.fill();
        ctx.fillStyle = '#fff'; bulle(ctx, bx - 14, by - 14, bw + 28, bh + 28, 8); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();
        ctx.drawImage(im[0], a[0], a[1], a[2], a[3]);
        ctx.beginPath(); ctx.rect(bx, by, bw * p, bh); ctx.clip(); ctx.drawImage(im[1], b[0], b[1], b[2], b[3]); ctx.restore();
        if (p > 0.002 && p < 0.998) { var x = bx + bw * p; ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, by, 4, bh); ctx.beginPath(); ctx.arc(x, by + bh / 2, 15, 0, 2 * Math.PI); ctx.fillStyle = '#FFD166'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); }
        var etiquette = p < 0.5 ? 'Aujourd\u2019hui' : an; ctx.font = '700 16px Poppins'; ctx.textAlign = 'left';
        var lw = ctx.measureText(etiquette).width + 26; ctx.fillStyle = p < 0.5 ? '#FFF6E8' : '#FFD166'; bulle(ctx, bx + 12, by + 12, lw, 32, 16); ctx.fill(); ctx.fillStyle = '#0E3A4B'; ctx.fillText(etiquette, bx + 25, by + 34);
        // vagues, titre et mentions
        var vague = function (y, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, y); for (var q = 0; q < LARG; q += 90) ctx.quadraticCurveTo(q + 45, y - 34, q + 90, y); ctx.lineTo(LARG, HAUT); ctx.lineTo(0, HAUT); ctx.closePath(); ctx.fill(); };
        vague(842, '#A8E6CF'); vague(876, '#125F7A');
        ctx.textAlign = 'center'; ctx.fillStyle = '#0E3A4B'; ctx.font = '800 40px Fraunces'; var t1 = 'Coucou ', t2 = 'de ' + an + ' !';
        var w1 = ctx.measureText(t1).width; ctx.font = 'italic 800 40px Fraunces'; var w2 = ctx.measureText(t2).width, xg = (LARG - w1 - w2) / 2;
        ctx.textAlign = 'left'; ctx.font = '800 40px Fraunces'; ctx.fillStyle = '#0E3A4B'; ctx.fillText(t1, xg, 806); ctx.font = 'italic 800 40px Fraunces'; ctx.fillStyle = '#125F7A'; ctx.fillText(t2, xg + w1, 806);
        ctx.font = '700 13.5px Poppins'; var pied = m.charAt(0) + m.slice(1).toLowerCase() + '  ·  ' + C.adresseSite, wp = ctx.measureText(pied).width + 30;
        ctx.fillStyle = '#FFF6E8'; bulle(ctx, (LARG - wp) / 2, 858, wp, 30, 15); ctx.fill(); ctx.fillStyle = '#0E3A4B'; ctx.textAlign = 'center'; ctx.fillText(pied, LARG / 2, 878);
      };
    });
  }
  function typeVideo() {
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
    var T = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < T.length; i++) if (MediaRecorder.isTypeSupported(T[i])) return T[i];
    return null;
  }
  function animationVideo(dessiner, type) {
    return new Promise(function (ok, ko) {
      var c = document.createElement('canvas'); c.width = LARG; c.height = HAUT; var ctx = c.getContext('2d'); dessiner(ctx, 0);
      var flux = c.captureStream(30), enr = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 3500000 }), morceaux = [], t0 = null, fini = false;
      enr.ondataavailable = function (e) { if (e.data && e.data.size) morceaux.push(e.data); };
      enr.onerror = function (e) { ko(e.error || new Error('Enregistrement vidéo impossible')); };
      enr.onstop = function () { flux.getTracks().forEach(function (p) { p.stop(); }); var court = type.split(';')[0]; ok({ blob: new Blob(morceaux, { type: court }), largeur: LARG, hauteur: HAUT, type: court, nom: racineNom() + '-avant-apres.' + (court === 'video/mp4' ? 'mp4' : 'webm') }); };
      function image(maintenant) {
        if (t0 === null) t0 = maintenant; var t = (maintenant - t0) / 1000;
        dessiner(ctx, Math.min(t, DUREE));
        if (t >= DUREE + 0.12) { if (!fini) { fini = true; enr.stop(); } return; }
        requestAnimationFrame(image);
      }
      enr.start(); requestAnimationFrame(image);
    });
  }

  /* Encodeur GIF89a (palette adaptative par coupe médiane, compression LZW), pour les navigateurs sans enregistrement vidéo. */
  function animationGif(dessiner) {
    var w = 360, h = 450, ips = 10, n = Math.round(DUREE * ips), c = document.createElement('canvas'); c.width = w; c.height = h;
    var ctx = c.getContext('2d', { willReadFrequently: true }); ctx.scale(w / LARG, h / HAUT);
    var images = [], i, k;
    for (i = 0; i < n; i++) { dessiner(ctx, i / ips); images.push(ctx.getImageData(0, 0, w, h).data); }
    // Palette : coupe médiane sur un échantillon de quatre images
    var ech = [];
    [0, Math.floor(n * 0.4), Math.floor(n * 0.6), Math.floor(n * 0.8)].forEach(function (f) { var d = images[f]; for (k = 0; k < d.length; k += 4 * 7) ech.push([d[k], d[k + 1], d[k + 2]]); });
    var boites = [ech];
    while (boites.length < 255) {
      var gi = -1, ge = 0, gc = 0;
      boites.forEach(function (b, bi) { if (b.length < 2) return; for (var ch = 0; ch < 3; ch++) { var mn = 255, mx = 0; for (var q = 0; q < b.length; q++) { var v = b[q][ch]; if (v < mn) mn = v; if (v > mx) mx = v; } var et = (mx - mn) * Math.sqrt(b.length); if (et > ge) { ge = et; gi = bi; gc = ch; } } });
      if (gi < 0) break;
      var bt = boites[gi]; bt.sort(function (x, y) { return x[gc] - y[gc]; }); var mi = bt.length >> 1; boites.splice(gi, 1, bt.slice(0, mi), bt.slice(mi));
    }
    var pal = new Uint8Array(256 * 3);
    boites.forEach(function (b, bi) { var r = 0, g = 0, bl = 0; b.forEach(function (px) { r += px[0]; g += px[1]; bl += px[2]; }); pal[bi * 3] = r / b.length; pal[bi * 3 + 1] = g / b.length; pal[bi * 3 + 2] = bl / b.length; });
    var np = boites.length, cache = new Int16Array(32768).fill(-1);
    function indice(r, g, b) {
      var cle = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3), v = cache[cle]; if (v >= 0) return v;
      var m = 1e9, mi2 = 0; for (var q = 0; q < np; q++) { var dr = r - pal[q * 3], dg = g - pal[q * 3 + 1], db = b - pal[q * 3 + 2], dd = dr * dr * 2 + dg * dg * 4 + db * db; if (dd < m) { m = dd; mi2 = q; } }
      cache[cle] = mi2; return mi2;
    }
    var o = []; function oct() { for (var z = 0; z < arguments.length; z++) o.push(arguments[z] & 255); } function mot(v) { o.push(v & 255, (v >> 8) & 255); }
    'GIF89a'.split('').forEach(function (ch) { o.push(ch.charCodeAt(0)); }); mot(w); mot(h); oct(0xF7, 0, 0); for (i = 0; i < 768; i++) o.push(pal[i]);
    oct(0x21, 0xFF, 11); 'NETSCAPE2.0'.split('').forEach(function (ch) { o.push(ch.charCodeAt(0)); }); oct(3, 1); mot(0); oct(0);
    images.forEach(function (d) {
      oct(0x21, 0xF9, 4, 0); mot(Math.round(100 / ips)); oct(0, 0); oct(0x2C); mot(0); mot(0); mot(w); mot(h); oct(0); oct(8);
      var px = new Uint8Array(w * h); for (var q = 0, j = 0; q < px.length; q++, j += 4) px[q] = indice(d[j], d[j + 1], d[j + 2]);
      // LZW
      var RAZ = 256, FIN = 257, suiv = 258, taille = 9, table = new Map(), tampon = 0, bits = 0, bloc = [];
      function emettre(code) { tampon |= code << bits; bits += taille; while (bits >= 8) { bloc.push(tampon & 255); tampon >>>= 8; bits -= 8; if (bloc.length === 255) { o.push(255); for (var z = 0; z < 255; z++) o.push(bloc[z]); bloc = []; } } }
      emettre(RAZ); var pre = px[0];
      for (q = 1; q < px.length; q++) {
        var s = px[q], cle = (pre << 8) | s, t = table.get(cle);
        if (t !== undefined) { pre = t; continue; }
        emettre(pre);
        if (suiv === 4096) { emettre(RAZ); table.clear(); suiv = 258; taille = 9; }
        else { if (suiv >= (1 << taille)) taille++; table.set(cle, suiv++); }
        pre = s;
      }
      emettre(pre); emettre(FIN); if (bits > 0) bloc.push(tampon & 255); if (bloc.length) { o.push(bloc.length); for (var z2 = 0; z2 < bloc.length; z2++) o.push(bloc[z2]); } oct(0);
    });
    oct(0x3B);
    return { blob: new Blob([new Uint8Array(o)], { type: 'image/gif' }), largeur: w, hauteur: h, type: 'image/gif', nom: racineNom() + '-avant-apres.gif' };
  }
  /* forcer : 'gif' ou 'video' (pour les essais) ; sinon vidéo si le navigateur sait l'enregistrer, GIF à défaut. */
  function animation(forcer) {
    return preparerAnimation().then(function (dessiner) {
      var type = forcer === 'gif' ? null : typeVideo();
      if (!type) return animationGif(dessiner);
      return animationVideo(dessiner, type).then(function (v) { return v.blob.size > 2000 ? v : animationGif(dessiner); }).catch(function () { return animationGif(dessiner); });
    });
  }

  /* ---------- Interface ---------- */
  function reinitialiser() { if (courant) URL.revokeObjectURL(courant.url); courant = null; var a = $('#partage-apercu'); if (a) a.hidden = true; $$('.tuile.actif').forEach(function (t) { t.classList.remove('actif'); }); }
  function montrer(res, genre) {
    reinitialiser(); courant = res; res.url = URL.createObjectURL(res.blob);
    var m = $('#partage-media');
    m.innerHTML = res.type.indexOf('video/') === 0 ? '<video src="' + res.url + '" autoplay loop muted playsinline></video>' : '<img src="' + res.url + '" alt="Aperçu du format à partager">';
    var ko = Math.round(res.blob.size / 1024), quoi = res.type === 'image/jpeg' ? 'Image JPEG' : res.type === 'image/gif' ? 'GIF animé' : 'Vidéo ' + (res.type === 'video/mp4' ? 'MP4' : 'WebM');
    $('#partage-info').textContent = quoi + ', ' + res.largeur + ' × ' + res.hauteur + ' px, ' + (ko > 1024 ? (ko / 1024).toFixed(1).replace('.', ',') + ' Mo' : ko + ' ko') + (res.type === 'video/webm' ? '. Ce format n\'est pas accepté partout : pour un iPhone, prends plutôt le GIF.' : res.type === 'image/gif' ? '. Les réseaux le convertissent parfois en image fixe.' : '.');
    var t = $('.tuile[data-partage="' + genre + '"]'); if (t) t.classList.add('actif');
    var a = $('#partage-apercu'); a.hidden = false; a.focus({ preventScroll: true }); a.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function lancer(genre, forcer) {
    var t = $('.tuile[data-partage="' + genre + '"]'); if (t) t.setAttribute('aria-busy', 'true');
    return (genre === 'animation' ? animation(forcer) : formatImage(genre)).then(function (res) { montrer(res, genre); return res; })
      .catch(function (e) { console.error(e); app().annoncer('Ce format n\'a pas pu être préparé sur cet appareil.'); })
      .then(function (res) { if (t) t.removeAttribute('aria-busy'); return res; });
  }
  function enregistrer() { if (!courant) return; var a = document.createElement('a'); a.href = courant.url; a.download = courant.nom; document.body.appendChild(a); a.click(); a.remove(); }
  $$('.tuile[data-partage]').forEach(function (t) { t.addEventListener('click', function () { var g = t.dataset.partage; if (app().exigerDeblocage('partage:' + g)) lancer(g); }); });
  $('#partage-enregistrer').addEventListener('click', enregistrer);
  $('#partage-envoyer').addEventListener('click', function () {
    if (!courant) return;
    var f = new File([courant.blob], courant.nom, { type: courant.type }), d = { files: [f], title: 'Arcachon en ' + app().annee(), text: 'Arcachon comme en ' + app().annee() + ' — ' + app().scene().titre + '.' };
    if (navigator.canShare && navigator.canShare(d)) navigator.share(d).catch(function () { /* partage annulé */ });
    else { enregistrer(); app().annoncer('Le partage direct n\'existe pas ici : le fichier est enregistré, il reste à l\'envoyer.'); }
  });

  PBE.partage = { lancer: lancer, reinitialiser: reinitialiser, typeVideo: typeVideo, etat: function () { return courant; } };
})();
