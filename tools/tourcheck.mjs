// usage: node tools/tourcheck.mjs [--json] [--min 0.3]  — the dive's camera against the rock and the sand, everywhere.
// Plays web/public/data/tour.json as the page does (Catmull-Rom between its samples) at 240 Hz, the whole dive, and measures at
// each moment how far the eye is
//   above the bottom as the page draws it (the fine patch's cells, bilinear between their centres; the apron outside it),
//   from the rock: the wall's face, the rock pieces and the islands as the page draws them (their triangles; negative behind
//     a face, by its normal), and, for comparison, the baked distance field (2 m cells: coarse, and wrong in places near the
//     lip, so not used to judge);
//   from the near plane's corners to the same (the lens is 5 cm deep: a corner in the rock shows the inside of it).
// Above the water only the islands count. Prints the least clearances, where and when, and every stretch below the minimum
// (default 0.3 m); exits 1 if there is any. (The organisms are kept clear by tools/tourpath.mjs itself, from their spheres.)
import { readFileSync } from 'node:fs';
const D = new URL('../web/public/data/', import.meta.url).pathname, M = JSON.parse(readFileSync(D + 'manifest.json'));
const TYPES = { Float32Array, Int32Array, Uint32Array, Uint8Array };
const pack = name => { const f = M.files[name], b = readFileSync(D + f.file); return Object.fromEntries(Object.entries(f.arrays).map(([k, a]) => [k, new TYPES[a.type](b.buffer.slice(b.byteOffset + a.offset, b.byteOffset + a.offset + a.length * TYPES[a.type].BYTES_PER_ELEMENT))])); };
const args = process.argv.slice(2), MIN = args.includes('--min') ? +args[args.indexOf('--min') + 1] : 0.3;
const tour = JSON.parse(readFileSync(D + 'tour.json')), S = tour.samples, HZ = tour.hz, END = tour.end;

// the bottom as drawn: bilinear between cell centres (fine patch), else the apron
const field = (F, H) => { const [NX, NZ] = F.dims, dx = F.dx, [ox, , oz] = F.origin; return { inside: (x, z) => x > ox + dx && z > oz + dx && x < ox + (NX - 1) * dx && z < oz + (NZ - 1) * dx, at: (x, z) => { const fx = Math.min(Math.max((x - ox) / dx - 0.5, 0), NX - 1.001), fz = Math.min(Math.max((z - oz) / dx - 0.5, 0), NZ - 1.001), i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k; return (H[k * NX + i] * (1 - tx) + H[k * NX + i + 1] * tx) * (1 - tz) + (H[(k + 1) * NX + i] * (1 - tx) + H[(k + 1) * NX + i + 1] * tx) * tz; } }; };
const inner = field(M.inner, pack('inner').height), outer = field(M.outer, pack('outer').height);
const ground = (x, z) => (inner.inside(x, z) ? inner.at(x, z) : outer.at(x, z));
// the rock: the baked distance field (trilinear between cell centres)
const sd = M.sdf, SDF = pack('sdf').sdf, [SX, SY, SZ] = sd.dims;
const rock = (x, y, z) => {
  const fx = (x - sd.origin[0]) / sd.dx - 0.5, fy = (y - sd.origin[1]) / sd.dx - 0.5, fz = (z - sd.origin[2]) / sd.dx - 0.5;
  if (fx < 0 || fy < 0 || fz < 0 || fx > SX - 1 || fy > SY - 1 || fz > SZ - 1) return Infinity;
  const i = Math.min(Math.floor(fx), SX - 2), j = Math.min(Math.floor(fy), SY - 2), k = Math.min(Math.floor(fz), SZ - 2), u = fx - i, v = fy - j, w = fz - k, a = (ii, jj, kk) => SDF[ii + SX * (jj + SY * kk)];
  const l = (jj, kk) => a(i, jj, kk) * (1 - u) + a(i + 1, jj, kk) * u;
  return (l(j, k) * (1 - v) + l(j + 1, k) * v) * (1 - w) + (l(j, k + 1) * (1 - v) + l(j + 1, k + 1) * v) * w;
};
// the rock as drawn: the triangles of the wall, the rock pieces and the islands within reach of the dive, in a grid of 1 m cells
const REACH = 2.5, CELL = 1, key = (i, j, k) => ((i + 1024) * 2048 + (j + 1024)) * 2048 + (k + 1024);
const crPre = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
const near = new Set();
for (let f = 0; f < S.length; f++) { const [, x, y, z] = S[f]; const r = Math.ceil((REACH + 1) / CELL); const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), ck = Math.floor(z / CELL); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) near.add(key(ci + a, cj + b, ck + c)); }
const tris = [], grid = new Map();
for (const name of ['wall', 'rocks', 'islands']) {
  const pk = pack(name), P = pk.position, I = pk.index;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const lo = [0, 1, 2].map(q => Math.floor(Math.min(P[a + q], P[b + q], P[c + q]) / CELL)), hi = [0, 1, 2].map(q => Math.floor(Math.max(P[a + q], P[b + q], P[c + q]) / CELL));
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 4096) throw new Error(`a ${name} triangle spans too many cells`);
    let keep = false; for (let i = lo[0]; i <= hi[0] && !keep; i++) for (let j = lo[1]; j <= hi[1] && !keep; j++) for (let k = lo[2]; k <= hi[2]; k++) if (near.has(key(i, j, k))) { keep = true; break; }
    if (!keep) continue;
    const id = tris.length; tris.push([P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2], name]);
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const kk = key(i, j, k); let l = grid.get(kk); if (!l) grid.set(kk, l = []); l.push(id); }
  }
}
// closest point on a triangle (Ericson), and the signed distance by the face's normal (the faces look out of the rock; behind
// counts only where the nearest point is inside a face, not on its edge: the wall is a sheet, open at its top)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function closest(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot3(ab, ap), d2 = dot3(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot3(ab, bp), d4 = dot3(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
  const cp = sub(p, c), d5 = dot3(ab, cp), d6 = dot3(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den, q = [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]; q.face = true; return q;
}
const meshRock = (x, y, z) => {
  const p = [x, y, z], ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), ck = Math.floor(z / CELL), r = Math.ceil(REACH / CELL), seen = new Set();
  let best = Infinity, sign = 1, what = null;
  for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const id of grid.get(key(ci + a, cj + b, ck + c)) ?? []) {
    if (seen.has(id)) continue; seen.add(id);
    const T = tris[id], A = [T[0], T[1], T[2]], B = [T[3], T[4], T[5]], C = [T[6], T[7], T[8]], q = closest(p, A, B, C), d = Math.hypot(...sub(p, q));
    if (d < best - 1e-6) { const n = (() => { const e1 = sub(B, A), e2 = sub(C, A); return [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; })(); best = d; sign = q.face && dot3(sub(p, q), n) < 0 ? -1 : 1; what = T[9]; }
  }
  return best > REACH ? [Infinity, null] : [sign * best, what];
};
// the page's camera: the path's eye and gaze, Catmull-Rom between samples (as web/src/director.js)
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
const sample = T => { const f = Math.min(Math.max(T, 0), END) * HZ, i = Math.floor(f), t = f - i, g = j => S[Math.max(0, Math.min(S.length - 1, j))]; const v = [1, 2, 3, 4, 5, 6, 7].map(c => cr(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], t)); const gl = Math.hypot(v[3], v[4], v[5]) || 1; return { eye: [v[0], v[1], v[2]], dir: [v[3] / gl, v[4] / gl, v[5] / gl] }; };
// the near plane's corners (5 cm out, the widest lens of the dive: 55 degrees, 16:9)
const NEAR = 0.05, HALF = Math.tan(55 / 2 * Math.PI / 180) * NEAR, corners = ({ eye, dir }) => {
  const up0 = Math.abs(dir[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0], r = [dir[1] * up0[2] - dir[2] * up0[1], dir[2] * up0[0] - dir[0] * up0[2], dir[0] * up0[1] - dir[1] * up0[0]], rl = Math.hypot(...r) || 1, R = r.map(v => v / rl);
  const U = [R[1] * dir[2] - R[2] * dir[1], R[2] * dir[0] - R[0] * dir[2], R[0] * dir[1] - R[1] * dir[0]];
  const out = []; for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push([0, 1, 2].map(c => eye[c] + dir[c] * NEAR + R[c] * sx * HALF * 16 / 9 + U[c] * sy * HALF)); return out;
};
const worst = { bottom: [Infinity], rock: [Infinity], lens: [Infinity], field: [Infinity] }, runs = [];
let run = null;
for (let T = 0; T <= END; T += 1 / 240) {
  const s = sample(T), [x, y, z] = s.eye, under = y < 0.3;
  const b = under ? y - ground(x, z) : Infinity, [r, what] = meshRock(x, y, z), lens = Math.min(...corners(s).map(c => Math.min(c[1] < 0.3 ? c[1] - ground(c[0], c[2]) : Infinity, meshRock(...c)[0])));
  const fr = rock(x, y, z); if (fr < worst.field[0]) worst.field = [fr, T, x, y, z];
  if (b < worst.bottom[0]) worst.bottom = [b, T, x, y, z];
  if (r < worst.rock[0]) worst.rock = [r, T, x, y, z, what];
  if (lens < worst.lens[0]) worst.lens = [lens, T, x, y, z];
  const c = Math.min(b, r);
  if (c < MIN) { if (!run) run = { from: T, to: T, least: c }; run.to = T; run.least = Math.min(run.least, c); } else if (run) { runs.push(run); run = null; }
}
if (run) runs.push(run);
const fmt = a => (a[0] === Infinity ? null : { clearance: +a[0].toFixed(3), t: +a[1].toFixed(2), at: a.slice(2, 5).map(v => +v.toFixed(2)), ...(a[5] ? { what: a[5] } : {}) });
const report = { minimum: MIN, end: END, bottom: fmt(worst.bottom), rock: fmt(worst.rock), lensCorners: fmt(worst.lens), distanceField: fmt(worst.field), below: runs.map(r => ({ from: +r.from.toFixed(2), to: +r.to.toFixed(2), least: +r.least.toFixed(3) })) };
console.log(args.includes('--json') ? JSON.stringify(report) : JSON.stringify(report, null, 1));
process.exit(runs.length || worst.lens[0] < 0 ? 1 : 0);
