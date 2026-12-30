// appliquer.js — les matières communes posées sur le décor de la visite, par nom de matière. Deux appels dans monde.js : parc(L.mats) et piece(groupe, renderer, cuit).
import { greffer, vitrer, habiller, environnement } from './matieres.js?v=12301542';

// Mobilier du parc (matières de parc.glb, partagées : tout le parc en profite). Le sol, les arbres et le feuillage ne sont pas touchés.
const PARC = {
  Bois_banc: ['bois_peint', { fil: 'x', garde: false, teinte: '#3c5a47' }], Bois_peint: ['bois_peint', { garde: false }], Bois_kiosque: ['bois_peint', { garde: false }], Peint: ['bois_peint', { garde: false, relief: 0.8, echelle: 1.3 }],
  Fonte: ['fonte', { teinte: '#1f2a24' }], Fer: ['fonte', { teinte: '#23302a' }], Zinc: ['zinc', { garde: false, echelle: 1.8, mat: 0.16 }], Pierre: ['pierre', { garde: true }], Bordure_pierre: ['pierre', { garde: true }], Bordurette: ['pierre', { garde: true }], Affiche: ['toile', { relief: 0.4 }],
};
export function parc(mats) {
  let n = 0; for (const [k, [m, o]] of Object.entries(PARC)) { const q = mats[k]; if (!q || q.userData.matiere) continue; if (o.garde === false) q.map = null; greffer(q, m, o); n++; }
  if (mats.Lanterne) { mats.Lanterne.color.set('#cfe0da'); vitrer(mats.Lanterne, { corps: 0.16, bord: 0.6 }); n++; } return n;
}

// Salles : noms de matières communs à toutes les pièces du lot « plan ».
const SALLE = [
  [/^(Lambris|Plafond_bois)$/, { m: 'bois_cire', garde: true, mat: 0.06 }], [/^Acajou$/, { m: 'bois_cire', garde: true }], [/^(Hetre|Ebene)$/, { m: 'bois_cire' }], [/^Menuiserie$/, { m: 'bois_peint', echelle: 1.4, relief: 0.5 }],
  [/^Etain$/, { m: 'zinc', teinte: '#b3b5b0', fil: 'x' }], [/^Laiton$/, { m: 'laiton' , teinte: '#c4964a' }], [/^Cuivre$/, { m: 'laiton', teinte: '#b8653c' }], [/^Dorure$/, { m: 'dorure', garde: false, teinte: '#c69a45' }],
  [/^Cristal$/, { m: 'verre', corps: 0.10, bord: 0.8, env: 1.6 }], [/^Verre_(bouteille|siphon|ambre)$/, { m: 'verre', corps: 0.72, bord: 0.28, env: 1.6 }], [/^(Ivoire|Faience|Jeton_.*)$/, { m: 'email' }],
  [/^Velours/, { m: 'velours' }], [/^Drap_/, { m: 'drap' }], [/^Cannage$/, { m: 'osier', echelle: 0.35, relief: 0.6 }], [/^Marbre$/, { m: 'marbre', garde: true }], [/^Fonte$/, { m: 'fonte', teinte: '#1c1f1d' }],
  [/^Pierre$/, { m: 'pierre' }], [/^Tomettes$/, { m: 'pierre', garde: true, relief: 0.55, brillance: 0.62 }], [/^(Enduit|Enduit_clair|Semis|Frise_cafe|Chevron)$/, { m: 'enduit' }], [/^(Papier|Carte)$/, { m: 'toile', relief: 0.25 }],
];
/** Une salle. cuit : la lumière est calculée, on garde alors les reflets de la cuisson. */
export async function piece(g, renderer, cuit) { return habiller(g, SALLE, cuit ? {} : { env: await environnement(renderer, 'cafe'), force: 0.42 }); }
