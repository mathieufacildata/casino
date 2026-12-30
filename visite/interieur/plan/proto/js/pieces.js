// Pièces du bâtiment vers 1905. Tout est en repère du bâtiment (x = est, y = haut, z = -nord), d'après releve-plan/releve.json.
import * as THREE from 'three';
const B = (X0, X1, Y0, Y1, Z0, Z1) => new THREE.Box3(new THREE.Vector3(X0, Z0, -Y1), new THREE.Vector3(X1, Z1, -Y0)); export const boite = B;
const S = 0.014, D = 'décor : évocation', P = '../pieces/', O = '../../../objets/glb/';
export const PIECES = {
  passages: { url: P + 'passages.glb', cuisson: 'passages', pos: [0, S, 0], nom: 'Couloirs', certitude: 'attesté par le plan ; ' + D, depart: [0, -10.8, 0, S] },
  cafe_est: { url: P + 'cafe_est.glb', cuisson: 'cafe_est', pos: [0, S, 0], nom: 'Café, côté est', certitude: 'attesté ; ' + D, depart: [7.0, 9.4, -0.6, S], objets: [{ url: O + 'table_cafe_lod1.glb', ancre: 'Ancre_objet_table_cafe' }] },
  cafe_ouest: { url: P + 'cafe_ouest.glb', cuisson: 'cafe_ouest', pos: [0, S, 0], nom: 'Café, côté ouest', certitude: 'attesté ; ' + D, depart: [-7.0, 9.4, 0.6, S] },
  cercle: { url: P + 'cercle.glb', cuisson: 'cercle', pos: [0, S, 0], nom: 'Cercle', certitude: 'attesté ; jeux et décor : évocation', depart: [-6.75, -0.2, 0.5, S], objets: [{ url: O + 'petits_chevaux_lod1.glb', ancre: 'Ancre_objet_petits_chevaux' }] },
  musique: { url: P + 'musique.glb', cuisson: 'musique', pos: [0, 3.7 + S, 0], nom: 'Salon de musique', certitude: 'attesté ; piano à queue vers 1900, place supposée ; ' + D, depart: [7.3, 5.6, -0.9, 3.72], objets: [{ url: O + 'piano_1900_lod1.glb', tel: O + 'piano_1900_lod2.glb', ancre: 'Ancre_objet_piano' }] },
  lecture: { url: P + 'lecture.glb', cuisson: 'lecture', pos: [0, 3.7 + S, 0], nom: 'Salon de lecture', certitude: 'attesté ; ' + D, depart: [-7.3, 5.6, 0.9, 3.72] },
  bal: { url: '../../bal2/bal2.glb', tel: P + 'bal_tel2.glb', cuisson: 'bal2', cuissonTel: 'bal_tel', cuites: ['soir'], pos: [0, 3.7 + S, 0], nom: 'Salle mauresque', certitude: 'attestée, d’après une photo d’époque ; couleurs : hypothèse', depart: [0, 6.2, Math.PI, 3.72],
    // Raccord au plan : le mur d'entrée de bal2 est à Y 9,70, celui du bâtiment à 7,80. Mur et portes reculés de 1,90 m, le reste coupé à 7,80 (moitié nord : évocation, non montrée par la photo).
    ecarter: /^Portiere/, // rideaux des portes latérales serrés contre les montants : on passe entre la salle et les salons
    deplacer: { si: /^(Mur_nord|Porte_N)/, dz: 1.9, copie: /^Coque$/, oter: B(-8, 8, -14, 9.62, 3, 22) }, cacher: /^(Colonnes_jumelees_0[34]|Fond_porte_.*)$/, percer: [{ b: B(-7, 7, 7.8, 10.5, 3.5, 21), sauf: /^(Mur_nord|Porte_N|Copie_)/ }] },
};
export const LIEUX = [ // le premier volume qui contient les pieds gagne ; sous-lieux des passages d'abord
  ['cafe_est', B(5.55, 17.6, 8.1, 18.0, -.5, 3.2)], ['cafe_ouest', B(-17.6, -5.55, 7.5, 18.0, -.5, 3.2)], ['cercle', B(-17.6, -5.55, -1.35, 7.5, -.5, 3.2)],
  ['passages', B(5.6, 14.6, -1.2, 7.6, -.5, 3.2), 'Grande cuisine'], ['passages', B(8.8, 11.4, -7, -3.95, -.5, 3.3), 'Escalier intérieur'], ['passages', B(14.6, 17.7, -7, 8.1, -.5, 3.2), 'Promenoir couvert'], ['passages', B(-9.3, 9.3, -16, -12.3, -.5, 3.2), 'Portique sud'], ['passages', B(-17.6, 14.9, -12.5, 9.6, -.5, 3.2), 'Couloir'],
  ['musique', B(6.1, 8.95, -7.2, -1.4, 3.2, 14), 'Dégagement'], ['musique', B(8.95, 11.8, -7.2, -1.4, 3.2, 14), 'Palier'], ['musique', B(6.1, 14.7, -1.4, 7.6, 3.2, 14)],
  ['lecture', B(-14.7, -9.05, -7.2, -1.5, 3.2, 14), 'Vestiaire'], ['lecture', B(-9.05, -6.1, -7.2, -1.5, 3.2, 14), 'Couloir'], ['lecture', B(-14.7, -6.1, -1.5, 7.6, 3.2, 14)],
  ['bal', B(-6.1, 6.1, -12.8, 8.4, 3.2, 14)], ['galerie', B(-18.1, 18.1, -16.2, 18.5, 3.2, 14)]];
export function visibles(l, X, Y, sous) { // la pièce, ses voisines, et ce qu'on voit par les portes et les baies
  if (l === 'cafe_est') return ['cafe_est', 'passages', 'cafe_ouest']; if (l === 'cafe_ouest') return ['cafe_ouest', 'cercle', 'passages', 'cafe_est']; if (l === 'cercle') return ['cercle', 'cafe_ouest', 'passages'];
  if (l === 'passages') return ['passages', ...(X < 4 ? ['cercle', 'cafe_ouest'] : []), ...(X > -5 && Y > -2 ? ['cafe_est'] : []), ...(sous === 'Escalier intérieur' ? ['musique'] : [])]; if (l === 'bal') return ['bal', 'musique', 'lecture']; if (l === 'musique') return ['musique', 'bal', ...(sous ? ['passages'] : [])]; if (l === 'lecture') return ['lecture', 'bal'];
  const L = []; if (l === 'galerie') { if (Y > 7) L.push('bal'); if (Y > 14) L.push(X > 0 ? 'cafe_est' : 'cafe_ouest'); if (X > 5) L.push('musique'); if (X < -5) L.push('lecture'); return L; } if (Y < -8 || X > 14) L.push('passages'); if (Y > 14) L.push('cafe_est', 'cafe_ouest', 'bal'); if (X < -14) L.push('cercle', 'cafe_ouest', 'passages'); return [...new Set(L)]; }
export const NON_SOLIDES = /^(Lustre|Suspension|Applique|Lanterne|Bras_globe|Lampe|Portiere|Draperie|Tapis|Plafond|Coupole|Claire_voie|Corniche|Frise|Palmier)/;
export const SOUS = (p) => { for (const [n, b, s] of LIEUX) if (b.containsPoint(p)) return s || ''; return ''; };
