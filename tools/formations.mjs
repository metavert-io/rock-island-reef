// usage: node tools/formations.mjs [data-dir] [--json]  — does every rock formation meet the bottom?
// The rock pieces (the mushroom-shaped coral heads with their footings, and the arches: connected pieces of the rocks mesh) and the hero
// Porites heads (as web/src/heroes.js shapes and beds them), against the bottom as drawn (tools/rock.mjs's ground):
//   a mushroom's foot: its lowest ring (the vertices within 0.3 m of its lowest), how far the highest of them stands above
//     the bottom (above zero: a gap under that side);
//   an arch's two ends: likewise at each end;
//   a Porites head: how far the highest point of its underside stands above the bottom (above zero: daylight under it);
//   the settled colonies: the bake's own count of floating ones.
// Exits 1 if any formation stands off the bottom by more than 2 cm.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadReef } from './rock.mjs';

const args = process.argv.slice(2), dir = args.find(a => !a.startsWith('--'));
const reef = loadReef(dir ? (dir.endsWith('/') ? dir : dir + '/') : undefined), M = reef.M, rocks = reef.pack('rocks');
const P = rocks.position, I = rocks.index, K = rocks.kind, n = P.length / 3;
// the pieces: connected by the mesh's triangles
const parent = Int32Array.from({ length: n }, (_, i) => i), find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
for (let t = 0; t < I.length; t += 3) { const a = find(I[t]), b = find(I[t + 1]), c = find(I[t + 2]); parent[b] = a; parent[find(c)] = a; }
const pieces = new Map(); for (let i = 0; i < n; i++) { const r = find(i); if (!pieces.has(r)) pieces.set(r, []); pieces.get(r).push(i); }
const gapOf = list => list.reduce((m, i) => Math.max(m, P[i * 3 + 1] - reef.ground(P[i * 3], P[i * 3 + 2])), -Infinity);
const out = { mushrooms: [], arches: [], porites: [] };
// (a mushroom's footing, kind 2, is a piece of its own under the mushroom's foot: counted as part of the mushroom above it)
const centre = list => [list.reduce((s, i) => s + P[i * 3], 0) / list.length, list.reduce((s, i) => s + P[i * 3 + 2], 0) / list.length];
const all = [...pieces.values()], heads = all.filter(l => K[l[0]] < 0.5);
for (const l of all.filter(l => K[l[0]] > 1.5)) { const [fx, fz] = centre(l); let best = null, bd = Infinity; for (const h of heads) { const [hx, hz] = centre(h), d = Math.hypot(hx - fx, hz - fz); if (d < bd) { bd = d; best = h; } } if (best && bd < 3) best.push(...l); }
for (const list of all) {
  const kind = K[list[0]], [cx, cz] = centre(list);
  if (kind > 1.5) continue;
  if (kind < 0.5) {
    const low = Math.min(...list.map(i => P[i * 3 + 1])), foot = list.filter(i => P[i * 3 + 1] < low + 0.3);
    out.mushrooms.push({ at: [+cx.toFixed(1), +cz.toFixed(1)], footAboveBottom: +gapOf(foot).toFixed(3) });
  } else {
    // (its two ends: either side of its middle along its longest horizontal reach)
    let ax = 0, az = 0, best = 0; for (const i of list) { const dx = P[i * 3] - cx, dz = P[i * 3 + 2] - cz, d = dx * dx + dz * dz; if (d > best) { best = d; ax = dx; az = dz; } }
    const al = Math.hypot(ax, az) || 1, side = i => ((P[i * 3] - cx) * ax + (P[i * 3 + 2] - cz) * az) / al;
    const ends = [list.filter(i => side(i) < 0), list.filter(i => side(i) >= 0)].map(half => { const low = Math.min(...half.map(i => P[i * 3 + 1])); return +gapOf(half.filter(i => P[i * 3 + 1] < low + 0.3)).toFixed(3); });
    out.arches.push({ at: [+cx.toFixed(1), +cz.toFixed(1)], endsAboveBottom: ends });
  }
}
// the hero Porites heads, shaped as the page shapes them (an icosphere, lumpy, its underside flattened), with and without the
// page's bedding (the underside carried down to 4 cm into the bottom wherever the bottom falls away under it)
{
  const PORITES = [[-15, 31, 0.75], [-19.5, 36.5, 0.95], [-11, 36, 0.6], [-24.5, 34.5, 0.85], [-27, 41, 0.7], [-8, 37.5, 0.55], [-30, 33, 0.8], [-16, 43, 0.7]];
  const lump = (dx, dy, dz, seed) => 1 + 0.12 * Math.sin(dx * 7 + seed) * Math.sin(dz * 6.3 + seed * 2) + 0.08 * Math.sin(dy * 9 + dx * 4 + seed) + 0.025 * Math.sin(dx * 23 + seed) * Math.sin(dy * 19 + seed * 0.7) * Math.sin(dz * 21 + seed * 1.3);
  const base = mergeVertices(new THREE.IcosahedronGeometry(1, 24).deleteAttribute('normal').deleteAttribute('uv')), V = base.attributes.position, pl = reef.pack('placed'), kp = M.life.kinds.indexOf('porites');
  PORITES.forEach(([, , r], q) => {
    let h = null; for (let j = 0; j < pl.kind.length; j++) if (pl.kind[j] === kp && pl.variant[j] === q) h = { x: pl.P[j * 3], y: pl.P[j * 3 + 1], z: pl.P[j * 3 + 2], r };
    if (!h) return;
    let raw = -Infinity, bedded = -Infinity;
    for (let i = 0; i < V.count; i++) {
      let x = V.getX(i), y = V.getY(i), z = V.getZ(i); if (y >= 0) continue;
      const L = lump(x, y, z, q * 3.1), wx = h.x + x * h.r * L, wz = h.z + z * h.r * L * 0.92, wy = h.y + y * 0.3 * h.r * L, g = reef.ground(wx, wz);
      raw = Math.max(raw, wy - g); bedded = Math.max(bedded, Math.min(wy, g - 0.04) - g);
    }
    out.porites.push({ at: [+h.x.toFixed(1), +h.z.toFixed(1)], undersideAboveBottom: +raw.toFixed(3), bedded: +bedded.toFixed(3) });
  });
}
out.colonies = { floating: M.life.settle?.floating ?? null, kept: M.life.settle?.kept ?? null };
const worst = Math.max(...out.mushrooms.map(m => m.footAboveBottom), ...out.arches.flatMap(a => a.endsAboveBottom), ...out.porites.map(p => p.bedded));
out.worstGap = +worst.toFixed(3);
console.log(args.includes('--json') ? JSON.stringify(out) : JSON.stringify(out, null, 1));
process.exit(worst > 0.02 ? 1 : 0);
