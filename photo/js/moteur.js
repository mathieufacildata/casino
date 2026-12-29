/* Photo Belle Époque — INTERFACE DE GÉNÉRATION.
   ============================================================================================
   Un seul point d'entrée pour toute l'application :

       PBE.moteur.genererBelleEpoque(photo, scene, options)  →  Promise<Resultat>

   photo    : Blob | File (JPEG/PNG/WebP), déjà orientée ou avec EXIF
   scene    : 'plage' | 'rue' | 'jetee' | 'parc' | 'villehiver' | 'casino'   (clés de prompts.json)
   options  : { style: 'colorisee' | 'sepia' | 'autochrome', langue: 'en' | 'fr',
                surProgression: function(0..1), signal: AbortSignal }
   Resultat : { image: Blob (JPEG), largeur, hauteur, scene, style,
                moteur: 'demo-locale' | <nom du moteur>, estDemonstration: boolean,
                consigne: string, negatif: string, dureeMs }

   AUJOURD'HUI, l'implémentation active est `moteurDemonstration` : un traitement d'image LOCAL
   (virage, grain, vignettage), SANS intelligence artificielle. Il ne change ni les tenues ni le
   décor. Le résultat porte estDemonstration = true et l'interface l'affiche « Aperçu sans IA ».
   Pour brancher le vrai moteur : PBE.moteur.definirMoteur(PBE.moteur.moteurDistant) après avoir
   renseigné PBE.CONFIG.urlMoteur (voir NOTES.md, « Brancher le vrai moteur »).
   ============================================================================================ */
(function () {
  'use strict';
  var PBE = window.PBE = window.PBE || {};

  /* ---------- Consigne : assemblage à partir de prompts.json ---------- */
  function composerConsigne(scene, style, langue) {
    var P = PBE.PROMPTS, l = langue || 'en';
    var s = P.scenes[scene], r = P.rendus[style], c = P.commun;
    if (!s || !r) throw new Error('Scène ou style inconnu : ' + scene + ' / ' + style);
    var T = l === 'fr'
      ? { garder: 'À CONSERVER', tenues: 'TENUES', selon: 'Selon ce que porte la personne', devient: 'devient', epoque: 'ÉPOQUE', scene: 'SCÈNE', decor: 'Décor', personnes: 'Personnes', vehicules: 'Véhicules', mobilier: 'Mobilier urbain', enseignes: 'Enseignes', lumiere: 'Lumière', figurants: 'Figurants' }
      : { garder: 'KEEP', tenues: 'CLOTHING', selon: 'Depending on what the person is wearing', devient: 'becomes', epoque: 'ERA', scene: 'SCENE', decor: 'Setting', personnes: 'People', vehicules: 'Vehicles', mobilier: 'Street furniture', enseignes: 'Signs', lumiere: 'Light', figurants: 'Background figures' };
    var L = [];
    L.push(c.role[l]);
    L.push(r.consigne[l]);
    L.push(T.garder + ':\n- ' + c.preserver[l].join('\n- '));
    var t = c.tenues, ages = Object.keys(t.par_age).map(function (k) { return '- ' + k.replace(/_/g, ' ') + ': ' + t.par_age[k][l]; });
    var sel = t.selon_tenue_actuelle.map(function (e) { return '- ' + e.porte[l] + ' → ' + e.devient[l]; });
    L.push(T.tenues + ': ' + t.principe[l] + '\n' + ages.join('\n') + '\n' + T.selon + ':\n' + sel.join('\n') + '\n' + T.figurants + ': ' + t.figurants_locaux[l]);
    L.push(T.epoque + ': ' + r.epoque[l]);
    var d = s[l];
    L.push(T.scene + ' — ' + s.titre + '\n' + ['decor', 'personnes', 'vehicules', 'mobilier', 'enseignes', 'lumiere'].map(function (k) { return T[k] + ': ' + d[k]; }).join('\n'));
    var neg = c.negatif[l].concat(r.negatif[l], s.negatif[l]);
    return { consigne: L.join('\n\n'), negatif: neg.join('; ') };
  }

  /* ---------- Utilitaires image ---------- */
  function chargerImage(blob) {
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); ok(im); };
      im.onerror = function () { URL.revokeObjectURL(url); ko(new Error('Image illisible')); };
      im.src = url;
    });
  }
  function toile(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function versBlob(c, q) { return new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', q || 0.9); }); }
  /* Réduit la photo au plus grand côté autorisé (et applique l'orientation EXIF via le navigateur). */
  function preparerPhoto(blob, max) {
    return chargerImage(blob).then(function (im) {
      var k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      var w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k), c = toile(w, h);
      c.getContext('2d').drawImage(im, 0, 0, w, h);
      return c;
    });
  }
  function alea(graine) { var s = graine >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function flou(src, facteur) {   // flou bon marché : réduction puis agrandissement lissé
    var w = src.width, h = src.height, p = toile(Math.max(2, Math.round(w / facteur)), Math.max(2, Math.round(h / facteur)));
    var pc = p.getContext('2d'); pc.imageSmoothingQuality = 'high'; pc.drawImage(src, 0, 0, p.width, p.height);
    var g = toile(w, h), gc = g.getContext('2d'); gc.imageSmoothingQuality = 'high'; gc.drawImage(p, 0, 0, w, h);
    return gc.getImageData(0, 0, w, h).data;
  }
  function mix(a, b, t) { return a + (b - a) * t; }

  /* ---------- MOTEUR DE DÉMONSTRATION (local, sans IA) ---------- */
  function moteurDemonstration(photo, scene, options) {
    var t0 = performance.now(), style = options.style || 'colorisee', prog = options.surProgression || function () {};
    var cs = composerConsigne(scene, style, options.langue || 'en');
    return preparerPhoto(photo, PBE.CONFIG.tailleMaxPhoto).then(function (c) {
      prog(0.2);
      var w = c.width, h = c.height, ctx = c.getContext('2d'), id = ctx.getImageData(0, 0, w, h), d = id.data;
      var doux = flou(c, 2.2);          // légère « aquarellisation » : on mêle un peu de flou à la netteté
      var large = flou(c, 22);          // couleur très floue : elle déborde les contours comme un coloriage au pochoir
      var rnd = alea(1900 + w * 7 + h);
      var cx = w / 2, cy = h / 2, rmax = Math.sqrt(cx * cx + cy * cy);
      for (var y = 0, i = 0; y < h; y++) {
        var fy = y / h;
        for (var x = 0; x < w; x++, i += 4) {
          var r = mix(d[i], doux[i], 0.45), g = mix(d[i + 1], doux[i + 1], 0.45), b = mix(d[i + 2], doux[i + 2], 0.45);
          var lum = 0.299 * r + 0.587 * g + 0.114 * b;
          var dx = (x - cx) / rmax, dy = (y - cy) / rmax, vig = dx * dx + dy * dy;   // 0 au centre, 1 aux coins
          var n = (rnd() + rnd() - 1);                                               // bruit en cloche, -1..1
          var R, G, B;
          if (style === 'sepia') {
            var v = lum / 255; v = v * v * (3 - 2 * v) * 0.55 + v * 0.45;            // contraste doux
            v = mix(v, 1, vig * 0.22);                                               // pâlit vers les marges (tirage albuminé)
            v = Math.min(1, Math.max(0, v + n * 0.035));
            if (v < 0.5) { var k = v * 2; R = mix(40, 138, k); G = mix(25, 100, k); B = mix(16, 66, k); }
            else { var k2 = (v - 0.5) * 2; R = mix(138, 241, k2); G = mix(100, 226, k2); B = mix(66, 196, k2); }
          } else if (style === 'autochrome') {
            var m = lum, sat = 0.9;
            R = m + (r - m) * sat; G = m + (g - m) * sat; B = m + (b - m) * sat;
            R = R * 0.86 + 26; G = G * 0.81 + 21; B = B * 0.69 + 15;                 // sombre, chaud, lumières crème
            var q = rnd();                                                           // grain de fécule : orangé, vert, violet
            if (q < 0.33) { R *= 1.10; G *= 0.95; B *= 0.90; } else if (q < 0.66) { R *= 0.93; G *= 1.08; B *= 0.93; } else { R *= 0.97; G *= 0.93; B *= 1.12; }
            var a = 1 - vig * 0.42 + n * 0.05; R *= a; G *= a; B *= a;
          } else { /* colorisee */
            var lr = large[i], lg = large[i + 1], lb = large[i + 2], lm = 0.299 * lr + 0.587 * lg + 0.114 * lb;
            var l2 = 30 + lum * 0.90;                                                // noirs relevés (encre de phototypie)
            var s2 = 1.12;                                                           // teintes pâles
            R = l2 + (lr - lm) * s2; G = l2 + (lg - lm) * s2; B = l2 + (lb - lm) * s2;
            if (lum > 150 && fy < 0.62) {                                            // ciel : turquoise pâle virant au rose vers l'horizon
              var p = Math.min(1, (lum - 150) / 70) * (1 - fy / 0.62) * 0.85, tt = Math.min(1, fy / 0.5);
              R = mix(R, mix(168, 240, tt), p); G = mix(G, mix(210, 204, tt), p); B = mix(B, mix(210, 190, tt), p);
            }
            R = R * 1.0 + 5; G = G * 0.965 + 4; B = B * 0.885 + 2;                   // papier ivoire
            var a2 = 1 + n * 0.045 - vig * 0.06; R *= a2; G *= a2; B *= a2;
          }
          d[i] = R < 0 ? 0 : R > 255 ? 255 : R; d[i + 1] = G < 0 ? 0 : G > 255 ? 255 : G; d[i + 2] = B < 0 ? 0 : B > 255 ? 255 : B;
        }
      }
      ctx.putImageData(id, 0, 0);
      prog(0.9);
      return versBlob(c, 0.92).then(function (blob) {
        prog(1);
        return { image: blob, largeur: w, hauteur: h, scene: scene, style: style, moteur: 'demo-locale', estDemonstration: true,
                 consigne: cs.consigne, negatif: cs.negatif, dureeMs: Math.round(performance.now() - t0) };
      });
    });
  }

  /* ---------- MOTEUR DISTANT (MODÈLE À COMPLÉTER — non actif dans ce prototype) ----------
     Contrat proposé pour le service de l'équipe : POST multipart sur PBE.CONFIG.urlMoteur
       champs  : photo (fichier JPEG, plus grand côté ≤ 1600 px), scene, style, consigne, negatif, largeur, hauteur
       réponse : 200 image/jpeg (même format d'image que la photo envoyée) + en-tête X-Moteur: <nom-version>
                 4xx/5xx application/json { erreur: "…" }                                              */
  function moteurDistant(photo, scene, options) {
    if (!PBE.CONFIG.urlMoteur) return Promise.reject(new Error('Moteur IA non branché : PBE.CONFIG.urlMoteur est vide.'));
    var t0 = performance.now(), style = options.style || 'colorisee', cs = composerConsigne(scene, style, 'en');
    return preparerPhoto(photo, PBE.CONFIG.tailleMaxPhoto).then(function (c) {
      return versBlob(c, 0.9).then(function (jpeg) {
        var f = new FormData();
        f.append('photo', jpeg, 'photo.jpg'); f.append('scene', scene); f.append('style', style);
        f.append('consigne', cs.consigne); f.append('negatif', cs.negatif); f.append('largeur', c.width); f.append('hauteur', c.height);
        return fetch(PBE.CONFIG.urlMoteur, { method: 'POST', body: f, signal: options.signal }).then(function (rep) {
          if (!rep.ok) throw new Error('Le moteur a répondu ' + rep.status);
          return rep.blob().then(function (image) {
            return { image: image, largeur: c.width, hauteur: c.height, scene: scene, style: style, moteur: rep.headers.get('X-Moteur') || 'distant',
                     estDemonstration: false, consigne: cs.consigne, negatif: cs.negatif, dureeMs: Math.round(performance.now() - t0) };
          });
        });
      });
    });
  }

  var actif = moteurDemonstration;
  PBE.moteur = {
    genererBelleEpoque: function (photo, scene, options) { return actif(photo, scene, options || {}); },
    definirMoteur: function (fn) { actif = fn; },
    composerConsigne: composerConsigne,
    moteurDemonstration: moteurDemonstration,
    moteurDistant: moteurDistant,
    chargerImage: chargerImage
  };
})();
