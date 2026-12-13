// usage: node tools/overlaps.mjs [out.json]  — the reef's placed life as the page draws it (each colony's template, scale and
// orientation), checked with Daedala's settle measure: pairs of organisms whose bounding spheres overlap, the worst first,
// and feet floating or buried. Reads the bake in web/public/data.
import { readFileSync, writeFileSync } from 'node:fs';
import { fitShape, measure, fromTo, axisAngle, qmul } from 'daedala/solvers/settle';
const D = new URL('../web/public/data/', import.meta.url).pathname, M = JSON.parse(readFileSync(D + 'manifest.json'));
const TYPES = { Float32Array, Int32Array, Uint32Array, Uint8Array };
const pack = name => { const f = M.files[name], b = readFileSync(D + f.file); return Object.fromEntries(Object.entries(f.arrays).map(([k, a]) => [k, new TYPES[a.type](b.buffer.slice(b.byteOffset + a.offset, b.byteOffset + a.offset + a.length * TYPES[a.type].BYTES_PER_ELEMENT))])); };
const pl = pack('placed'), kinds = M.life.kinds, inner = pack('inner'), I = M.inner;
const ground = (x, z) => { const fx = Math.min(Math.max((x - I.origin[0]) / I.dx - 0.5, 0), I.dims[0] - 1.001), fz = Math.min(Math.max((z - I.origin[2]) / I.dx - 0.5, 0), I.dims[1] - 1.001), i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k, H = inner.height, N = I.dims[0]; return (H[k * N + i] * (1 - tx) + H[k * N + i + 1] * tx) * (1 - tz) + (H[(k + 1) * N + i] * (1 - tx) + H[(k + 1) * N + i + 1] * tx) * tz; };
// templates: every variant of every kind
const shapes = [], shapeOf = {};
for (const [kind, list] of Object.entries(M.life.meshes)) list.forEach((info, v) => { shapeOf[`${kind}_${v}`] = shapes.length; shapes.push(fitShape(pack(info.file).position, { cells: 6 })); });
const tiltOf = { staghorn: 0.15, bushy: 0.5, table: 0.05, brain: 0.2, boulder: 0.1, fan: 0.6, whip: 0.6, barrel: 0.1, tubes: 0.55, ear: 0.7, anemone: 0.7, carpet: 0.8, clam: 0.15, dome: 0.8, plate: 0.9, soft: 0.6 };
const cur = M.plan.CURRENT.dir, cl = Math.hypot(...cur), C = [cur[0] / cl, 0, cur[1] / cl];
const things = [];
for (let i = 0; i < pl.kind.length; i++) {
  const kind = kinds[pl.kind[i]]; if (!M.life.meshes[kind]) continue;
  const n = [pl.nrm[i * 3], pl.nrm[i * 3 + 1], pl.nrm[i * 3 + 2]], t = tiltOf[kind] ?? 0.3;
  let Y = [n[0] * t, 1 + (n[1] - 1) * t, n[2] * t]; const yl = Math.hypot(...Y); Y = Y.map(v => v / yl);
  let q;
  if (pl.orient) q = [pl.orient[i * 4], pl.orient[i * 4 + 1], pl.orient[i * 4 + 2], pl.orient[i * 4 + 3]];
  else if (kind === 'fan') { const d = C[0] * Y[0] + C[2] * Y[2]; let Z = [C[0] - Y[0] * d, -Y[1] * d, C[2] - Y[2] * d]; const zl = Math.hypot(...Z) || 1; Z = Z.map(v => v / zl); const X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]]; q = basisToQ(X, Y, Z); }
  else q = qmul(fromTo([0, 1, 0], Y), axisAngle([0, 1, 0], pl.yaw[i]));
    // (on the bottom: those the bake marked, or, before it marked them, those within 0.4 m of the height field)
  const onG = pl.onGround ? pl.onGround[i] > 0.5 : Math.abs(pl.P[i * 3 + 1] - ground(pl.P[i * 3], pl.P[i * 3 + 2])) < 0.4;
  things.push({ p: [pl.P[i * 3], pl.P[i * 3 + 1], pl.P[i * 3 + 2]], q, s: pl.scale[i], shape: shapeOf[`${kind}_${pl.variant[i]}`], kind, onGround: onG });
}
function basisToQ(X, Y, Z) { const m00 = X[0], m11 = Y[1], m22 = Z[2], tr = m00 + m11 + m22; let x, y, z, w; if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); w = 0.25 / s; x = (Y[2] - Z[1]) * s; y = (Z[0] - X[2]) * s; z = (X[1] - Y[0]) * s; } else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); w = (Y[2] - Z[1]) / s; x = 0.25 * s; y = (Y[0] + X[1]) / s; z = (Z[0] + X[2]) / s; } else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); w = (Z[0] - X[2]) / s; x = (Y[0] + X[1]) / s; y = 0.25 * s; z = (Z[1] + Y[2]) / s; } else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); w = (X[1] - Y[0]) / s; x = (Z[0] + X[2]) / s; y = (Z[1] + Y[2]) / s; z = 0.25 * s; } return [x, y, z, w]; }
const t0 = performance.now(), m = measure(things, shapes, { ground, tol: 0.01, float: 0.03, bury: 0.2, limit: Infinity });
// (and the worst where the dive starts: the flat and the crest round the anemones)
const near = ([a]) => { const p = things[a].p; return p[0] > -36 && p[0] < -4 && p[2] > 24 && p[2] < 56 && p[1] > -9; };
const worst = m.pairs.slice(0, 20).map(([a, b, d]) => ({ depth: +d.toFixed(3), a: { kind: things[a].kind, p: things[a].p.map(v => +v.toFixed(2)), s: +things[a].s.toFixed(2) }, b: { kind: things[b].kind, p: things[b].p.map(v => +v.toFixed(2)), s: +things[b].s.toFixed(2) } }));
const fmt = ([a, b, d]) => ({ depth: +d.toFixed(3), a: { kind: things[a].kind, p: things[a].p.map(v => +v.toFixed(2)), s: +things[a].s.toFixed(2) }, b: { kind: things[b].kind, p: things[b].p.map(v => +v.toFixed(2)), s: +things[b].s.toFixed(2) } });
const worstNear = m.pairs.filter(near).slice(0, 12).map(fmt);
const res = { worstNear, organisms: things.length, overlaps: m.overlaps, share: +(m.overlaps / things.length).toFixed(3), worst: m.worst, floating: m.floating, buried: m.buried, worstPairs: worst, ms: Math.round(performance.now() - t0) };
console.log(JSON.stringify({ organisms: res.organisms, overlaps: res.overlaps, worst: res.worst, floating: res.floating, buried: res.buried, ms: res.ms }), '\nnear the dive:', JSON.stringify(worstNear.slice(0, 6)));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(res, null, 1));
