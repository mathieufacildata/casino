// Une seule géométrie de collision faite de plusieurs morceaux (bâtiment, parc, pièces chargées) : même interface que buildCollider (walk.js).
export function assembler() {
  const L = new Map(), pres = (p, r = 1) => [...L.values()].filter((c) => p.x > c.box.min.x - r && p.x < c.box.max.x + r && p.z > c.box.min.z - r && p.z < c.box.max.z + r && p.y > c.box.min.y - 8 && p.y < c.box.max.y + 3);
  const o = {
    ajouter(n, c) { L.set(n, c); }, retirer(n) { L.delete(n); }, morceaux: L,
    floor(x, y, z, d) { let m = null; for (const c of pres({ x, y, z }, 0.1)) { const f = c.floor(x, y, z, d); if (f != null && (m == null || f > m)) m = f; } return m; },
    pushOut(p, r, a, b) { let t = false; for (const c of pres(p)) if (c.pushOut(p, r, a, b)) t = true; return t; },
    pushLegs(p, r, a, b, s) { let t = false; for (const c of pres(p)) if (c.pushLegs.call({ floor: o.floor }, p, r, a, b, s)) t = true; return t; },
    free(p, r, a, b) { return pres(p).every((c) => c.free(p, r, a, b)); },
    blocked(ax, ay, az, bx, by, bz) { return pres({ x: ax, y: ay, z: az }).some((c) => c.blocked(ax, ay, az, bx, by, bz)); },
    hitsBox(b) { return [...L.values()].some((c) => c.hitsBox(b)); },
  };
  return o;
}
