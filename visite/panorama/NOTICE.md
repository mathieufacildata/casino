# Brancher le panorama (observatoire refait, ville et bassin vus d'en haut)
Dossier à publier : `visite-essai/panorama/` (copie de `panorama/web/` par `deposer.sh`). Cinq retouches, essayées telles quelles par le banc (`essai/patch.mjs`).

Dans `interieur/plan/proto/js/monde.js` :
1. Après l'import de la Ville d'Hiver (`let ville = null;`) :
   `import { creerPanorama } from '../../../../panorama/panorama-module.js'; let pano = null;`
2. Dans `lancer()`, APRÈS le bloc `ville` et juste avant `if (QS.get('rue') !== '0') { rue = creerRue(` :
   `if (QS.get('pano') !== '0') try { pano = etat.pano = creerPanorama({ scene, renderer, camera, q: /haut|film/.test(principal.niveau) ? 'haut' : 'bas', base: '../../../panorama/', parc: L, ville }); pano.collisions.forEach((m, i) => collisions.ajouter('observatoire' + i, buildCollider([m], null))); } catch (e) { pano = etat.pano = null; etat.erreurs.push('panorama : ' + e.message); }`
3. Dans `image()`, après `if (ville) ville.maj(dt, camera, walker.pos);` : `if (pano) pano.maj(dt, camera, walker, { front, rue });`

Dans `deplacements.js`, `allerA` :
4. `walker.teleport(ob.x, ob.z, -0.5, ob.y + 0.2)` devient `walker.teleport(ob.x, ob.z, ob.cap ?? -0.5, ob.y + 0.2)`.
5. Au même endroit, `ob` est maintenant la place sur la plate-forme, à 2 m de l'axe : les tests à 32 m restent bons.

`?pano=0` coupe tout. Soir : `pano.nuit(1)`.
Le module retire l'ancienne tour et masque les lointains provisoires du parc. Il n'écrit dans aucun fichier des autres équipes.
Crédits à afficher : « Voies, bâti daté et relief : BD TOPO et RGE ALTI, © IGN, Licence Ouverte 2.0 » ; « Centre-ville : © les contributeurs OpenStreetMap, ODbL » ; « Plan : Marcel Ormières, 1896 ».

Ce que le module change en mémoire chez les autres, sans toucher à leurs fichiers :
- parc : 31 pins sont réduits dans l'axe tour-casino, avant les collisions, sinon le casino est caché (bloc « Échappée », à supprimer pour revenir en arrière) ;
- rue : tant que le visiteur est en haut (caméra au-dessus de y = -8), les objets « Nord », « Quartier_est », « Quartier_ouest » et les matières Eau et Rive sont cachés, puis rendus en bas ;
- plan de coupe de la caméra : porté à 14 km en haut, rendu en bas.
