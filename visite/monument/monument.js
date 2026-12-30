// Monument des remerciements (lot « documentation »). La pierre est celle de l'équipe objets (etat.stele) ; ce module y grave le texte, ajoute une lueur et ouvre le panneau des sources.
// Dans monde.js, deux lignes : voir LIRE.md. Le menu appelle ouvrirSources(monde) directement : il marche même sans ces lignes.
const PORTEE = 3; // mètres, du centre de la pierre
let donnees = null, panneau = null;
const lire = () => donnees || (donnees = fetch(new URL('./sources.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error('sources.json : ' + r.status); return r.json(); }).catch((e) => { donnees = null; throw e; }));
const el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; };
const CSS = `#bMerci{position:absolute;left:50%;bottom:176px;transform:translateX(-50%);z-index:5;min-height:52px;max-width:86vw;padding:0 22px;border:0;border-radius:26px;background:#fbf7ee;color:#2a211c;font:600 18px system-ui,sans-serif;box-shadow:0 2px 10px #0007;touch-action:manipulation}#bMerci[hidden]{display:none}
#merci{position:absolute;inset:0;z-index:8;background:#17110ce6;display:flex;justify-content:center}#merci[hidden]{display:none}#merci>div{width:min(680px,100%);height:100%;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;box-sizing:border-box;background:#fbf7ee;color:#2a211c;font:17px/1.45 system-ui,sans-serif;padding:0 16px max(30px,env(safe-area-inset-bottom))}
#merci header{position:sticky;top:0;z-index:1;display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 -16px;padding:max(10px,env(safe-area-inset-top)) 16px 10px;background:#fbf7ee;border-bottom:1px solid #d9ccb4}#merci h2{margin:0;font:700 21px/1.2 Georgia,'Times New Roman',serif;color:#5d1f16}#merci header button{flex:none;min-height:48px;padding:0 16px;border:1px solid #b9ab93;border-radius:10px;background:#fff;color:inherit;font:600 16px system-ui,sans-serif}
#merci p{margin:12px 0 0}#merci details{margin-top:12px;border-radius:12px;background:#efe5d2}#merci summary{min-height:54px;box-sizing:border-box;padding:14px;cursor:pointer;font-weight:700}#merci summary small{font-weight:500;color:#6b5a4a}#merci ul{list-style:none;margin:0;padding:0 14px 8px}#merci li{padding:10px 0 12px;border-top:1px solid #d3c5a9;overflow-wrap:anywhere}#merci a{display:inline-block;padding:8px 0;color:#7a2a1e;font-weight:600;text-underline-offset:3px}#merci li b{display:inline-block;padding:8px 0}#merci li span{display:block}#merci li span+span{margin-top:3px;font-size:15px;color:#5d5047}
#merci :focus-visible,#bMerci:focus-visible{outline:3px solid #7a2a1e;outline-offset:2px}`;
function style() { if (document.getElementById('merciCss') || document.querySelector('link[href$="css/style.css"]')) return; const s = el('style', '', CSS); s.id = 'merciCss'; document.head.append(s); }

/** Ouvre le panneau des remerciements. Utilisable du menu comme de la pierre. */
export async function ouvrirSources(monde) {
  style(); if (!panneau) panneau = creer(monde); const retour = document.activeElement; if (document.pointerLockElement) document.exitPointerLock();
  monde.walker.enable(false); panneau.boite.hidden = false; panneau.retour = retour; panneau.fermeture.focus();
  if (!panneau.plein) try { remplir(await lire()); panneau.plein = true; } catch (e) { panneau.corps.replaceChildren(el('p', '', 'La liste des sources n’a pas pu être lue. Ferme ce panneau et essaie encore.')); monde.etat.erreurs.push('monument : ' + e.message); }
}
function creer(monde) {
  const boite = el('section'), cadre = el('div'), tete = el('header'), titre = el('h2', '', 'Remerciements et sources'), x = el('button', '', 'Fermer'), corps = el('div'); boite.id = 'merci'; boite.hidden = true; titre.id = 'merciT'; x.type = 'button'; cadre.setAttribute('role', 'dialog'); cadre.setAttribute('aria-modal', 'true'); cadre.setAttribute('aria-labelledby', 'merciT'); corps.append(el('p', '', 'La liste arrive…')); tete.append(titre, x); cadre.append(tete, corps); boite.append(cadre); document.getElementById('stage').append(boite);
  const fermer = () => { boite.hidden = true; monde.walker.enable(true); const r = panneau.retour; if (r && r.isConnected && r.offsetParent) r.focus(); else x.blur(); }; x.onclick = fermer; boite.onclick = (e) => { if (e.target === boite) fermer(); };
  // clavier : tant que le panneau est ouvert, les touches de la visite (marcher, plan, vélo) ne répondent pas ; Tab reste dans le panneau
  addEventListener('keydown', (e) => { if (boite.hidden) return; e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); return fermer(); } if (e.key !== 'Tab') return; const L = [...cadre.querySelectorAll('button,summary,a')].filter((o) => o.getClientRects().length), a = L[0], z = L[L.length - 1], ici = document.activeElement; if (!cadre.contains(ici) || (e.shiftKey ? ici === a : ici === z)) { e.preventDefault(); (e.shiftKey ? z : a).focus(); } }, true);
  return { boite, corps, fermeture: x, plein: false, retour: null };
}
function remplir(D) {
  const F = document.createDocumentFragment(); for (const t of D.avis) F.append(el('p', '', t));
  for (const r of D.rubriques) { const d = el('details'), s = el('summary', '', r.titre + ' '), u = el('ul'); s.append(el('small', '', `(${r.sources.length})`)); d.append(s, u);
    for (const q of r.sources) { const l = el('li'); if (q.adresse) { const a = el('a', '', q.nom); a.href = q.adresse; a.target = '_blank'; a.rel = 'noopener noreferrer'; l.append(a); } else l.append(el('b', '', q.nom)); l.append(el('span', '', q.apport), el('span', '', q.licence)); u.append(l); } F.append(d); }
  panneau.corps.replaceChildren(F);
}

/** Branche la pierre : texte gravé, lueur, bouton à moins de 3 m. Rend { maj(dt), ouvrir() }. */
export function brancherMonument(monde) {
  const { THREE, etat, walker } = monde; style(); let stele = null, lueur = null, t = 0;
  const b = el('button', '', 'Lire les remerciements'); b.id = 'bMerci'; b.type = 'button'; b.hidden = true; b.onclick = () => ouvrirSources(monde); document.getElementById('stage').append(b);
  const calme = matchMedia('(prefers-reduced-motion:reduce)').matches, P = new THREE.Vector3();
  function installer() {
    stele = etat.stele; lire().then((D) => stele.userData.graver && stele.userData.graver(D.pierre)).catch((e) => etat.erreurs.push('monument : ' + e.message));
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,236,190,1)'); g.addColorStop(0.18, 'rgba(255,214,140,.55)'); g.addColorStop(1, 'rgba(255,190,100,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    lueur = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7, fog: false })); lueur.name = 'Lueur_monument'; const h = new THREE.Box3().setFromObject(stele); stele.getWorldPosition(P); lueur.position.set(0, h.max.y - P.y + 0.12, 0); lueur.scale.setScalar(0.3); stele.add(lueur);
  }
  return { ouvrir: () => ouvrirSources(monde), get stele() { return stele; }, maj(dt) {
    if (!stele) { if (etat.stele) installer(); return; }
    const p = walker.pos, d = Math.hypot(p.x - P.x, p.z - P.z), pres = d < PORTEE && Math.abs(p.y - P.y) < 1.5 && (!panneau || panneau.boite.hidden); if (b.hidden === pres) b.hidden = !pres;
    lueur.visible = d < 60; if (lueur.visible && !calme) { t += dt; lueur.material.opacity = 0.6 + 0.15 * Math.sin(t * 1.3); }
  } };
}
