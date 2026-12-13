// usage: node tools/tourpath.mjs [plot.svg]  — the dive's camera path, made by Daedala's path module from
// web/src/tour-keys.js and written to web/public/data/tour.json for the page. What it keeps clear of: the bottom (the fine
// height field's cells, with their normals), the wall's face, the rock pieces and the islands (their vertices and normals),
// and every settled organism near the dive (its template's fitted spheres, as the bake placed it). Wanted: 1.5 m from rock
// and 0.8 m past an organism (a fan by the lens, the video light on it, blew out); down the groove ("tight" keys) 0.7 m and 0.12 m; past the tube worms ("near") 0.82 m and
// 0.35 m; in the anemone's close-up ("close" keys)
// 0.25 m of everything but the anemone itself. Prints the report (clearance before and after, the eye's and the gaze's
// accelerations) and, if asked, plots them.
import { readFileSync, writeFileSync } from 'node:fs';
import { makePath, playPath, motion, clearanceFromSamples } from 'daedala/solvers/path';
import { recordOutput } from 'daedala';
import { fitShape, rotate } from 'daedala/solvers/settle';
import { KEYS } from '../web/src/tour-keys.js';
const D = new URL('../web/public/data/', import.meta.url).pathname, M = JSON.parse(readFileSync(D + 'manifest.json'));
const TYPES = { Float32Array, Int32Array, Uint32Array, Uint8Array };
const pack = name => { const f = M.files[name], b = readFileSync(D + f.file); return Object.fromEntries(Object.entries(f.arrays).map(([k, a]) => [k, new TYPES[a.type](b.buffer.slice(b.byteOffset + a.offset, b.byteOffset + a.offset + a.length * TYPES[a.type].BYTES_PER_ELEMENT))])); };
// only what lies within 10 m of the keys' polyline matters
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t, p[2] - a[2] - dz * t); };
const near = (p, r = 10) => KEYS.some((k, i) => i + 1 < KEYS.length && segDist(p, k[1], KEYS[i + 1][1]) < r);
const surface = [], balls = [];
// the bottom: cell centres and normals (from the height field's slope)
{ const inner = pack('inner'), I = M.inner, [NX, NZ] = I.dims, H = inner.height, h = (i, k) => H[Math.min(NZ - 1, Math.max(0, k)) * NX + Math.min(NX - 1, Math.max(0, i))];
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { const x = I.origin[0] + (i + 0.5) * I.dx, z = I.origin[2] + (k + 0.5) * I.dx, y = H[k * NX + i]; if (!near([x, y, z])) continue; const gx = (h(i + 1, k) - h(i - 1, k)) / (2 * I.dx), gz = (h(i, k + 1) - h(i, k - 1)) / (2 * I.dx), l = Math.hypot(gx, 1, gz); surface.push(x, y, z, -gx / l, 1 / l, -gz / l, 0); } }
// the wall's face, the rock pieces, the islands: vertices with normals from their triangles
for (const name of ['wall', 'rocks', 'islands']) {
  const pk = pack(name), P = pk.position, I = pk.index, N = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; for (const v of [a, b, c]) { N[v] += n[0]; N[v + 1] += n[1]; N[v + 2] += n[2]; } }
  for (let v = 0; v < P.length; v += 3) { const p = [P[v], P[v + 1], P[v + 2]]; if (!near(p)) continue; const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; surface.push(...p, N[v] / l, N[v + 1] / l, N[v + 2] / l, 0); }
}
// the organisms: their templates' fitted spheres, placed and turned as settled (hero anemones tagged 2, the close-up's)
{ const pl = pack('placed'), kinds = M.life.kinds, shapes = {};
  for (let i = 0; i < pl.kind.length; i++) {
    const kind = kinds[pl.kind[i]], p = [pl.P[i * 3], pl.P[i * 3 + 1], pl.P[i * 3 + 2]], s = pl.scale[i];
    if (kind === 'keepout' || !near(p, 6)) continue;
    const q = [pl.orient[i * 4], pl.orient[i * 4 + 1], pl.orient[i * 4 + 2], pl.orient[i * 4 + 3]];
    let sh;
    if (M.life.meshes[kind]) { const k = `${kind}_${pl.variant[i]}`; sh = shapes[k] ??= fitShape(pack(M.life.meshes[kind][pl.variant[i]].file).position, { cells: 6 }); }
    else { const r = { hero_anemone: [0.5, 0.25], porites: [1, 0.85], linckia: [0.5, 0.05], cushion: [0.5, 0.35], diadema: [0.3, 0.3], pencil: [0.12, 0.12], collector: [0.08, 0.09] }[kind] ?? [0.3, 0.3]; sh = { spheres: [[0, r[1] * 0.4, 0, Math.max(r[0], r[1] * 0.6)]] }; }
    for (const [sx, sy, sz, sr] of sh.spheres) { if (sr * s < 0.03) continue; const v = rotate(q, [sx * s, sy * s, sz * s]); balls.push(p[0] + v[0], p[1] + v[1], p[2] + v[2], sr * s, kind === 'hero_anemone' ? 2 : 1); }
  }
}
// what is wanted, eased between stretches (u: position along the keys)
const sm = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const share = (tag, u) => { let w = 0; KEYS.forEach((k, j) => { if (k[3] !== tag) return; w = Math.max(w, sm(1.6, 0.4, Math.abs(u - j))); if (KEYS[j + 1]?.[3] === tag && u > j && u < j + 1) w = 1; }); return w; };
// (past the tube worms, "near": 0.82 m from rock but still 0.35 m from any organism, so the camera never brushes one)
const want = (u, tag) => { const c = Math.max(share(1, u), share(5, u)), g = share(2, u), n = share(3, u); if (tag === 2 && c > 0.5) return -1e3; const v = tag ? Math.min(0.8 + (0.12 - 0.8) * g, 0.8 + (0.35 - 0.8) * n) : 1.5 + (0.7 - 1.5) * Math.max(g, n * 0.85); return v + (0.25 - v) * c; };
// (the first hold: the way in to it may be smoothed (tag 5), the hold itself never, or its point is drawn away)
const holdAt = KEYS.findIndex((k, j) => j > 0 && k[1].every((v, c) => Math.abs(v - KEYS[j - 1][1][c]) < 1e-6) && j > 2) - 1;
const t0 = performance.now();
const clearance = clearanceFromSamples({ surface: Float32Array.from(surface), balls: Float32Array.from(balls), want, reach: 3 });
if (process.env.KEYS_ONLY) { KEYS.forEach((k, j) => { const [sl, dir] = clearance.slack(k[1], j); console.log(j, k[0], k[1].join(','), 'slack', sl.toFixed(2), 'out', dir.map(v => v.toFixed(2)).join(','), 'want terrain', want(j, 0).toFixed(2), 'want org', want(j, 1).toFixed(2)); }); process.exit(0); }
const path = makePath({ keys: KEYS, clearance, relax: u => Math.max(share(2, u), share(3, u), share(4, u), 0), keep: u => share(1, u), spacing: 0.8, iterations: 600, passes: 160, hz: 30, gaze: 2.4 });
writeFileSync(D + 'tour.json', JSON.stringify({ hz: path.hz, end: path.end, samples: path.samples }));
// (recorded with the project's outputs: made by Daedala's path module, not a graph)
recordOutput(D + 'tour.json', [], { note: 'the dive\'s camera path: tools/tourpath.mjs (daedala/solvers/path), not a graph' });
const mo = motion(playPath(path), path.end, 60), pct = (a, q) => { const s = a.map(x => x[1]).sort((x, y) => x - y); return +s[Math.floor(s.length * q)].toFixed(3); };
// where it is still too near (by time), and where the eye's acceleration passes 3 m/s²
const play = playPath(path), runs = []; let run = null;
for (let T = 0; T <= path.end; T += 0.1) { const e = play(T).eye, u = (() => { let j = 0; while (j + 1 < KEYS.length && KEYS[j + 1][0] <= T) j++; return j + (j + 1 < KEYS.length ? (T - KEYS[j][0]) / (KEYS[j + 1][0] - KEYS[j][0]) : 0); })(), [sl] = clearance.slack(e, u); if (sl < -0.1) { if (!run) run = [T, T, sl]; else { run[1] = T; run[2] = Math.min(run[2], sl); } } else if (run) { runs.push(run.map(x => +x.toFixed(2))); run = null; } }
if (run) runs.push(run.map(x => +x.toFixed(2)));
const spikes = mo.accel.filter(x => x[1] > 3).map(x => +x[0].toFixed(1)).filter((t, i, a) => i === 0 || t - a[i - 1] > 0.4);
// (each hold: how far the eye stands from its key's place: a hold smoothed away shows here)
const holds = KEYS.map((k, j) => (j > 0 && k[1].every((v, c) => Math.abs(v - KEYS[j - 1][1][c]) < 1e-6) ? [k[0], +Math.hypot(...play((KEYS[j - 1][0] + k[0]) / 2).eye.map((v, c) => v - k[1][c])).toFixed(3)] : null)).filter(Boolean);
const report = { tooNear: runs, spikes, holds, ...path.report, accel: { max: +Math.max(...mo.accel.map(x => x[1])).toFixed(3), p99: pct(mo.accel, 0.99), median: pct(mo.accel, 0.5) }, gaze: { max: +Math.max(...mo.gaze.map(x => x[1])).toFixed(3), p99: pct(mo.gaze, 0.99) }, obstacles: { surface: surface.length / 7, balls: balls.length / 5 }, seconds: Math.round((performance.now() - t0) / 1000) };
console.log(JSON.stringify(report));
if (process.argv[2]) {
  const W = 1600, Hh = 220, x = (t, end) => 40 + (W - 60) * t / end, y = (v, top) => top + Hh - Math.min(v, 6) / 6 * (Hh - 20);
  const line = (d, end, top, col) => `<polyline fill="none" stroke="${col}" stroke-width="1" points="${d.filter((_, i) => i % 2 === 0).map(([t, v]) => `${x(t, end).toFixed(1)},${y(v, top).toFixed(1)}`).join(' ')}"/>`;
  const panel = (title, top, m, end) => `<text x="40" y="${top + 14}" fill="#ddd" font-size="13" font-family="Helvetica, Arial">${title}</text><line x1="40" x2="${W - 20}" y1="${top + Hh}" y2="${top + Hh}" stroke="#555"/>${line(m.gaze.map(([t, v]) => [t, v / 2]), end, top, '#f6c962')}${line(m.accel, end, top, '#4fd1c5')}`;
  writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Hh + 40}"><rect width="100%" height="100%" fill="#111"/>${panel(`the dive (daedala/solvers/path): eye acceleration (teal, m/s², clipped at 6) and gaze angular acceleration / 2 (gold), ${path.end} s`, 10, mo, path.end)}</svg>`);
}
