# Crédits du concert de la Salle Mauresque

Titres et compositeurs réels, œuvres du domaine public. Le programme, la formation et les cinq musiciens sont une **évocation** : le programme réel du concert du 5 août 1904 n'est pas connu. Les musiciens à l'écran sont des personnages de fiction ; ils ne représentent pas les interprètes des enregistrements.

| Fichier (`son/concert/`) | Œuvre | Nature du son | Licence |
|---|---|---|---|
| `brahms-danse-hongroise-5.mp3` (79 s) | Johannes Brahms, Danse hongroise n° 5 (1869), arrangement pour cordes | **Enregistrement réel** : The U.S. Army Strings, diffusé par Musopen | Domaine public (Public Domain Mark 1.0) |
| `chopin-nocturne.mp3` (272 s) | Frédéric Chopin, Nocturne op. 9 n° 2 (1832), piano | **Enregistrement réel** : Musopen, projet « Set Chopin Free » ; pianiste non précisé par la source | CC0 1.0 |
| `saint-saens-romance.mp3` (195 s) | Camille Saint-Saëns, Romance op. 36 (1874), partie de cor jouée au violoncelle | **Interprétation par ordinateur**, instruments échantillonnés | Gravure CC0, échantillons libres, rendu du projet |
| `faure-apres-un-reve.mp3` (134 s) | Gabriel Fauré, Après un rêve op. 7 n° 1 (1877), voix confiée au violon | **Interprétation par ordinateur** | idem |
| `gounod-ave-maria.mp3` (247 s) | Charles Gounod, Ave Maria, méditation sur le 1er prélude de Bach (1853), violon et piano ; tenues de second violon, alto et violoncelle ajoutées par le projet d'après l'harmonie écrite | **Interprétation par ordinateur** | idem |

## Sources
- Brahms : fichier `Hungarian_Dance_number_5_-_Allegro_in_F_sharp_minor_(string_orchestra).hq.ogg` du dépôt github.com/librosa/data (mention : « US Army Strings, Public Domain », d'après musopen.org/music/43805-…). La source est un extrait de 44 s : seule la première partie, complète jusqu'à sa cadence (39 s), est utilisée, et elle est donnée deux fois.
- Chopin : `douceur-06-chopin-nocturne-op9-n2.mp3`, github.com/dlabox/musiques, publication v1 (mention : Musopen, CC0 1.0, archive.org/details/musopen-chopin) ; empreinte SHA-256 vérifiée : d6a289cd…f634d917. Page d'origine non consultable d'ici (réseau) : la licence est celle que déclare ce dépôt.
- Gravures (projet Mutopia, github.com/MutopiaProject/MutopiaProject), toutes trois « CC0-1.0 » dans leur en-tête : Saint-Saëns op. 36 (Jay Anderson, Mutopia-2007/10/13-1055), Fauré op. 7 (Tak-Shing Chan, Mutopia-2014/02/24-368), Gounod (Yann Leprince, Mutopia-2017/01/25-2167).
- Gestes du pianiste dans le nocturne : gravure Mutopia de Renato Biolcati Rinaldi, **CC BY-SA** (4.0 dans l'en-tête, 3.0 dans le pied de page), alignée sur l'enregistrement. `chopin-nocturne.json` en est dérivé et suit la même licence (CC BY-SA 4.0). Aucun son n'en provient.

## Instruments échantillonnés
- Violon solo et altos : VSCO-2 Community Edition, Versilian Studios, CC0 1.0 (github.com/sgossner/VSCO-2-CE).
- Violoncelle : Karoryfer x bigcat cello, jeu de Kamila Borowiak, CC0 1.0 (github.com/sfzinstruments/karoryfer-bigcat.cello).
- Piano : Splendid Grand Piano, échantillons Akai placés dans le domaine public (github.com/sfzinstruments/SplendidGrandPiano).

## Autres sons du concert
Murmure, toux, applaudissements : fichiers déjà présents et crédités dans `son/v2/credits.json`.

## Fabrication
`concert/src/jouer.py` (interprétation : rubato, nuances, vibrato, archets, pédale), `enregistrements.py` (montage des deux enregistrements), `controle.py` (mesures). Violon, alto, violoncelle, archets, pupitres et partitions : modelés en code pour le projet (`fete-instruments.js`). Notes des partitions affichées : dessin figuré, sans rapport avec les œuvres.
