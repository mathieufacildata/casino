// Astronomie simplifiée (sans dépendance) : soleil, lune, temps sidéral, heure légale de Paris.
// Précision visée : environ 1° sur le soleil, 2 à 3° sur la lune ; suffisant pour l'éclairage, pas pour des éphémérides.
export const RAD = Math.PI / 180;
// Coordonnées horizontales d'un astre (ascension droite et déclinaison en radians) ; d = jours depuis J2000.0.
// az : 0 = nord, 90° = est. dir : vecteur unitaire dans le repère de la page (x = est, y = haut, z = sud).
export function horiz(ra, dec, d, lat, lon) {
  const lst = ((18.697374558 + 24.06570982441908 * d) % 24 * 15 + lon) * RAD, ha = lst - ra, f = lat * RAD;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) + Math.PI;
  return { alt, az, dir: [Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)] };
}
export const j2000 = (date) => date / 86400000 - 10957.5;
export function ephem(date, lat, lon) {
  const d = j2000(date), e = (23.439 - 3.6e-7 * d) * RAD;
  const g = (357.529 + 0.98560028 * d) * RAD, Ls = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const sun = horiz(Math.atan2(Math.cos(e) * Math.sin(Ls), Math.cos(Ls)), Math.asin(Math.sin(e) * Math.sin(Ls)), d, lat, lon);
  const Lm = (218.316 + 13.176396 * d + 6.289 * Math.sin((134.963 + 13.064993 * d) * RAD)) * RAD, Bm = 5.128 * Math.sin((93.272 + 13.22935 * d) * RAD) * RAD;
  const moon = horiz(Math.atan2(Math.sin(Lm) * Math.cos(e) - Math.tan(Bm) * Math.sin(e), Math.cos(Lm)), Math.asin(Math.sin(Bm) * Math.cos(e) + Math.cos(Bm) * Math.sin(e) * Math.sin(Lm)), d, lat, lon);
  let el = (Lm - Ls) % (2 * Math.PI); if (el < 0) el += 2 * Math.PI; // élongation : 0 = nouvelle lune, pi = pleine lune
  return { sun, moon, phase: (1 - Math.cos(el)) / 2, elong: el, d };
}
export function moonName(el) {
  const t = el / (2 * Math.PI);
  return t < 0.03 || t > 0.97 ? 'nouvelle lune' : t < 0.22 ? 'premier croissant' : t < 0.28 ? 'premier quartier' : t < 0.47 ? 'lune gibbeuse croissante' : t < 0.53 ? 'pleine lune' : t < 0.72 ? 'lune gibbeuse décroissante' : t < 0.78 ? 'dernier quartier' : 'dernier croissant';
}
// Heure légale de Paris, quel que soit le fuseau de l'appareil.
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
export function parisParts(date) { const o = {}; fmt.formatToParts(date).forEach((p) => { if (p.type !== 'literal') o[p.type] = +p.value; }); return o; }
// Instant correspondant à une date et une heure légales de Paris (mois de 1 à 12, heure décimale).
export function parisDate(y, mo, day, hour) {
  const h = Math.floor(hour), mi = Math.round((hour - h) * 60); let t = Date.UTC(y, mo - 1, day, h, mi);
  for (let k = 0; k < 2; k++) { const p = parisParts(new Date(t)); t -= Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Date.UTC(y, mo - 1, day, h, mi); }
  return new Date(t);
}
// Quelques étoiles brillantes [ascension droite (h), déclinaison (°), magnitude] : Grande Ourse, Polaire, Cassiopée, Orion,
// Triangle d'été, Sirius, Procyon, Gémeaux, Taureau, Cocher, Lion, Bouvier, Vierge, Scorpion, Cygne, Pégase, Andromède.
export const STARS = [
  [11.062, 61.75, 1.8], [11.031, 56.38, 2.4], [11.897, 53.69, 2.4], [12.257, 57.03, 3.3], [12.900, 55.96, 1.8], [13.399, 54.93, 2.2], [13.792, 49.31, 1.9],
  [2.530, 89.26, 2.0], [14.845, 74.16, 2.1],
  [0.153, 59.15, 2.3], [0.675, 56.54, 2.2], [0.945, 60.72, 2.2], [1.430, 60.24, 2.7], [1.907, 63.67, 3.4],
  [5.919, 7.41, 0.5], [5.242, -8.20, 0.2], [5.418, 6.35, 1.6], [5.533, -0.30, 2.2], [5.604, -1.20, 1.7], [5.679, -1.94, 1.8], [5.796, -9.67, 2.1],
  [18.616, 38.78, 0.0], [20.690, 45.28, 1.3], [19.846, 8.87, 0.8],
  [6.752, -16.72, -1.5], [7.655, 5.22, 0.4], [7.577, 31.89, 1.6], [7.755, 28.03, 1.2], [4.599, 16.51, 0.9], [5.438, 28.61, 1.7], [5.278, 46.00, 0.1],
  [10.139, 11.97, 1.4], [11.818, 14.57, 2.1], [14.261, 19.18, 0.0], [13.420, -11.16, 1.0], [16.490, -26.43, 1.0],
  [20.370, 40.26, 2.2], [19.512, 27.96, 3.1], [21.736, 9.88, 2.4], [23.079, 15.21, 2.5], [0.140, 29.09, 2.1], [1.162, 35.62, 2.1], [2.065, 42.33, 2.1], [3.405, 49.86, 1.8], [22.960, -29.62, 1.2],
];
