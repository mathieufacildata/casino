// Scène (e) : des enfants poussent un cerceau de bois avec une baguette. Il roule vraiment (rotation = distance / rayon), penche dans les virages, ralentit, tombe parfois ; un camarade le ramasse et l'on repart.
// Repère : ancre au centre de la ronde ; la ronde est une ellipse de demi-axes ancre.rx, ancre.rz.
const sol = [0, -1, 0];
export default {
  id: 'cerceau', titre: 'Les enfants au cerceau', lieu: 'parc', foyer: [0, 0], repos: 5, dureeMax: 1e9,
  certitude: 'évocation', source: 'enfants jouant au milieu de la rue, cerceau ou rond au sol : carte PP 17 (sources/34) ; dans le parc du casino : évocation',
  conditions: { heures: [[9.5, 19]], pluie: false },
  lieux: {}, espace: [],
  objets: { cerceau: { type: 'cerceau', en: [0, 0, 0] }, baguette: { type: 'baguette', en: [0, 0, 0] } },
  acteurs: { meneur: { modele: 'gamin_cerceau', en: [0, 0, 0], reste: true, sensible: false }, ami: { modele: 'ami_cerceau', teinte: '#ffffff', echelle: 0.93, en: [0.9, 0, 0.6], reste: true, sensible: false } },
  postures: {
    ramasse: { bassin: [0, 0.42, -0.10], rot: [34, 0, 0], dos: [34, 0, 0], tete: [-22, 0, 0], pg: { p: [0.10, 0, 0.10] }, pd: { p: [-0.10, 0.03, -0.12], r: [26, 0, 0] }, gg: [0.3, 0.3, 1], gd: [-0.25, 0.2, 1] },
    penche: { bassin: [0, 0.60, -0.06], rot: [16, 0, 0], dos: [16, 0, 0], tete: [-14, 0, 0], pg: { p: [0.09, 0, 0.08] }, pd: { p: [-0.09, 0, -0.08], r: [6, 0, 0] } },
  },
  deroule: { meneur: [{ fait: 'jouerCerceau', objet: 'cerceau', baguette: 'baguette', ami: 'ami' }], ami: [{ fait: 'accompagner', de: 'meneur', objet: 'cerceau' }] },
};
void sol;
