// Petit plan consultable : deux niveaux, « vous êtes ici », et accès direct en touchant une salle.
const S = 5.2, K = { a: ['#CFE8DB', '#2F7D5B'], p: ['#FBE3BD', '#D98A1F'], n: ['#E3DED4', '#9A948A'] };
const N = [
  { titre: 'Rez-de-chaussée', f: [['n', -18, 18, -10.3, 18.3], ['a', -17.9, 17.9, -4.2, -1.5], ['a', -5.5, 5.5, 8, 9.5], ['a', -9.2, 9.2, -16, -12.6], ['a', -1, 1, -12.6, -3.9], ['a', 14.6, 17.9, -7, 8], ['a', 8.8, 11.4, -7, -4.2], ['a', 6, 14.4, -1.2, 7, 'passages', 'Cuisine'], ['a', 6, 17.3, 8, 17.6, 'cafe_est', 'Café'], ['a', -17.3, -6, 8, 17.6, 'cafe_ouest', 'Café'], ['a', -17.3, -6, -1.2, 7, 'cercle', 'Cercle']] },
  { titre: 'Premier étage', f: [['a', -18, 18, -10.3, 18.3, 'galerie', 'Terrasse nord', 0, 14.6], ['a', -9.2, 9.2, -16, -10.3], ['n', -15.3, -6.2, -7.6, 8, null, 'Lecture'], ['n', 6.2, 15.3, -7.6, 8, null, 'Musique'], ['a', -6, 6, -12.6, 8, 'bal', 'Salle']] }];
export function creerPlan(el, { aller, pret }) {
  const W = 52 * S, H = 46 * S, x = (X) => W / 2 + X * S, y = (Y) => 27.5 * S - Y * S;
  el.innerHTML = '<header><b>Plan du casino vers 1900</b><button type="button" class="x" aria-label="Fermer le plan">Fermer</button></header><div class="niv">' + N.map((n, i) => `<figure><figcaption>${n.titre}</figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${n.titre}">`
    + [[-4.7, 18.3, 4.7, 18.3, 4.7, 26.7, -4.7, 26.7], [18, 12.6, 25, 12.6, 25, 16, 18, 16], [-18, 12.6, -25, 12.6, -25, 16, -18, 16], [9.2, -16, 15.4, -16, 15.4, -10.4, 9.2, -10.4], [-9.2, -16, -15.4, -16, -15.4, -10.4, -9.2, -10.4]].map((q) => `<polygon points="${q.map((v, k) => (k % 2 ? y(v) : x(v)).toFixed(1)).join(' ')}" fill="${K.a[0]}" stroke="${K.a[1]}" stroke-dasharray="2 2"/>`).join('')
    + n.f.map(([k, a, b, c, d, id, t, tx, ty]) => `<g ${id ? `data-id="${id}" tabindex="0" role="button" aria-label="Aller : ${t}"` : ''}><rect x="${x(a)}" y="${y(d)}" width="${(b - a) * S}" height="${(d - c) * S}" fill="${K[k][0]}" stroke="${K[k][1]}" stroke-width="1.6"/>${t ? `<text x="${x(tx ?? (a + b) / 2)}" y="${y(ty ?? (c + d) / 2) + 4}">${t}</text>` : ''}</g>`).join('')
    + '<g class="moi"><path d="M0,-11 L7,7 L0,3 L-7,7 z"/></g></svg></figure>').join('') + '</div><p>Touchez une salle pour vous y rendre directement. Vert : place attestée. Orange : place probable. Gris : inconnu ou fermé.</p>';
  const moi = [...el.querySelectorAll('.moi')], G = [...el.querySelectorAll('[data-id]')]; let ouvert = false;
  const basculer = (v = !ouvert) => { ouvert = v; el.hidden = !v; document.getElementById('bPlan').setAttribute('aria-expanded', v); };
  el.querySelector('.x').onclick = () => basculer(false); const go = (g) => { if (!pret(g.dataset.id)) return; aller(g.dataset.id); basculer(false); };
  G.forEach((g) => { g.onclick = () => go(g); g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(g); } }; });
  return { basculer, rafraichir() { G.forEach((g) => g.classList.toggle('attente', !pret(g.dataset.id))); }, maj(X, Y, niveau, yaw) { if (!ouvert) return; moi.forEach((m, i) => { m.style.display = i === niveau ? '' : 'none'; m.setAttribute('transform', `translate(${x(Math.max(-25, Math.min(25, X))).toFixed(1)},${y(Math.max(-17, Math.min(26, Y))).toFixed(1)}) rotate(${(-yaw * 180 / Math.PI).toFixed(0)})`); }); } };
}
