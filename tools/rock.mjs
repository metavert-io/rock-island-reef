// The reef's rock and bottom as the page draws them, for the checking tools (not the 2 m distance field, which is too coarse
// for them):
//   ground(x, z): the bottom as drawn (the fine patch's cells, bilinear between their centres; the apron outside it);
//   rock(points, reach, query) -> at(x, y, z) -> { d, n, what }: the signed distance to the nearest of the bottom, the wall's
//     face, the rock pieces and the islands (their triangles near the given points only: within reach of them; looked for
//     within query of a point, further reads as clear), negative inside
//     (under the bottom, behind a face where the nearest point is inside that face), with the way out (n) and what it is.
import { readFileSync } from 'node:fs';

export function loadReef(dir = new URL('../web/public/data/', import.meta.url).pathname) {
  const M = JSON.parse(readFileSync(dir + 'manifest.json'));
  const TYPES = { Float32Array, Int32Array, Uint32Array, Uint8Array };
  const pack = name => { const f = M.files[name], b = readFileSync(dir + f.file); return Object.fromEntries(Object.entries(f.arrays).map(([k, a]) => [k, new TYPES[a.type](b.buffer.slice(b.byteOffset + a.offset, b.byteOffset + a.offset + a.length * TYPES[a.type].BYTES_PER_ELEMENT))])); };
  const field = (F, H) => { const [NX, NZ] = F.dims, dx = F.dx, [ox, , oz] = F.origin; return { inside: (x, z) => x > ox + dx && z > oz + dx && x < ox + (NX - 1) * dx && z < oz + (NZ - 1) * dx, at: (x, z) => { const fx = Math.min(Math.max((x - ox) / dx - 0.5, 0), NX - 1.001), fz = Math.min(Math.max((z - oz) / dx - 0.5, 0), NZ - 1.001), i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k; return (H[k * NX + i] * (1 - tx) + H[k * NX + i + 1] * tx) * (1 - tz) + (H[(k + 1) * NX + i] * (1 - tx) + H[(k + 1) * NX + i + 1] * tx) * tz; } }; };
  const inner = field(M.inner, pack('inner').height), outer = field(M.outer, pack('outer').height);
  const ground = (x, z) => (inner.inside(x, z) ? inner.at(x, z) : outer.at(x, z));
  return { M, pack, ground, rock: (points, reach = 2.5, query = reach) => rockNear({ pack, ground }, points, reach, query) };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// the point of a triangle nearest p (Ericson), marked .face when it lies inside the face (not on an edge or corner)
function closest(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot3(ab, ap), d2 = dot3(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot3(ab, bp), d4 = dot3(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
  const cp = sub(p, c), d5 = dot3(ab, cp), d6 = dot3(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den, q = [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]; q.face = true; return q;
}

function rockNear({ pack, ground }, points, REACH, QUERY = REACH) {
  const CELL = 1, key = (i, j, k) => ((i + 1024) * 2048 + (j + 1024)) * 2048 + (k + 1024);
  const near = new Set(), r0 = Math.ceil((REACH + 1) / CELL);
  for (const [x, y, z] of points) { const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), ck = Math.floor(z / CELL); for (let a = -r0; a <= r0; a++) for (let b = -r0; b <= r0; b++) for (let c = -r0; c <= r0; c++) near.add(key(ci + a, cj + b, ck + c)); }
  const tris = [], grid = new Map();
  for (const name of ['wall', 'rocks', 'islands']) {
    const pk = pack(name), P = pk.position, I = pk.index;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const lo = [0, 1, 2].map(q => Math.floor(Math.min(P[a + q], P[b + q], P[c + q]) / CELL)), hi = [0, 1, 2].map(q => Math.floor(Math.max(P[a + q], P[b + q], P[c + q]) / CELL));
      let keep = false; for (let i = lo[0]; i <= hi[0] && !keep; i++) for (let j = lo[1]; j <= hi[1] && !keep; j++) for (let k = lo[2]; k <= hi[2]; k++) if (near.has(key(i, j, k))) { keep = true; break; }
      if (!keep) continue;
      const A = [P[a], P[a + 1], P[a + 2]], B = [P[b], P[b + 1], P[b + 2]], C = [P[c], P[c + 1], P[c + 2]], e1 = sub(B, A), e2 = sub(C, A), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], nl = Math.hypot(...n) || 1;
      const id = tris.length; tris.push({ A, B, C, n: n.map(v => v / nl), what: name });
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const kk = key(i, j, k); let l = grid.get(kk); if (!l) grid.set(kk, l = []); l.push(id); }
    }
  }
  const at = (x, y, z, query = QUERY) => {
    // the bottom: height above it (along its normal, from the slope)
    const g = ground(x, z), gx = (ground(x + 0.25, z) - ground(x - 0.25, z)) / 0.5, gz = (ground(x, z + 0.25) - ground(x, z - 0.25)) / 0.5, gl = Math.hypot(gx, 1, gz);
    let best = { d: (y - g) / gl, n: [-gx / gl, 1 / gl, -gz / gl], what: 'bottom' };
    const p = [x, y, z], ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), ck = Math.floor(z / CELL), r = Math.ceil(query / CELL), seen = new Set();
    let dm = Infinity, tri = null, q = null;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const id of grid.get(key(ci + a, cj + b, ck + c)) ?? []) {
      if (seen.has(id)) continue; seen.add(id);
      const T = tris[id], qq = closest(p, T.A, T.B, T.C), d = Math.hypot(...sub(p, qq));
      if (d < dm) { dm = d; tri = T; q = qq; }
    }
    if (tri && dm <= query) {
      const behind = q.face && dot3(sub(p, q), tri.n) < 0, d = behind ? -dm : dm, n = behind ? tri.n : dm > 1e-6 ? sub(p, q).map(v => v / dm) : tri.n;
      if (d < best.d) best = { d, n, what: tri.what };
    }
    return best;
  };
  return { at, triangles: tris.length };
}
