// The reef's life, grown with Daedala: a few of each kind as meshes (the page sets thousands of them about the reef), and
// where each goes. Hard corals: staghorn thickets and cauliflower bushes (coral), tables (coral, tabular), brain corals
// (reaction-diffusion grooves over a dome), boulder corals. Gorgonian fans across the current and sea whips (coral). Sponges:
// barrels with ridged walls, clusters of tubes, elephant-ear sheets. Anemones with bubble-tipped tentacles and carpet
// anemones. Giant clams, open, their mantles between scalloped, fluted valves. Zonation: tables and branching corals on the
// crest and the flat, fans and sponges on the wall and the corner's plateau, clams and anemones in the sun on the flat.
import { graph } from 'daedala';
import * as P from './plan.ts';
import { buildReef } from './reef.ts';

export const KINDS = ['staghorn', 'bushy', 'table', 'brain', 'boulder', 'fan', 'whip', 'barrel', 'tubes', 'ear', 'anemone', 'carpet', 'clam', 'dome', 'plate', 'soft'] as const;
// placed too, drawn by the page itself (no baked mesh): the hero anemones and Porites heads, sea stars, urchins
export const EXTRA = ['hero_anemone', 'porites', 'linckia', 'cushion', 'diadema', 'pencil', 'collector', 'keepout'] as const;
// how each kind settles: priority (bigger first), the least share of its size it may be made, the gap it keeps (m), and how
// much it leans with the rock under it (0 upright, 1 along the surface's normal)
const SETTLE: Record<string, [number, number, number, number]> = {
  table: [9, 0.5, 0.02, 0.05], barrel: [9, 0.5, 0.02, 0.1], boulder: [8, 0.55, 0.02, 0.1], brain: [8, 0.55, 0.02, 0.2], fan: [7, 0.5, 0.04, 0.6],
  staghorn: [7, 0.5, 0.02, 0.15], clam: [7, 0.7, 0.02, 0.15], whip: [6, 0.5, 0.03, 0.6], bushy: [6, 0.55, 0.01, 0.5], ear: [5, 0.55, 0.01, 0.7],
  tubes: [5, 0.55, 0.01, 0.55], soft: [5, 0.5, 0.01, 0.6], anemone: [6, 0.7, 0.02, 0.7], carpet: [3, 0.6, 0.01, 0.8], dome: [2, 0.6, 0.005, 0.8],
  plate: [1, 0.6, 0.005, 0.9], hero_anemone: [10, 1, 0.3, 0.7], keepout: [10, 1, 0, 0], porites: [10, 1, 0.02, 0], linckia: [4, 0.8, 0.01, 1], cushion: [4, 0.8, 0.01, 1],
  diadema: [4, 0.7, 0.03, 0.3], pencil: [4, 0.8, 0.02, 0.3], collector: [4, 0.8, 0.02, 0.6],
};

// an icosphere's upper part (an even mesh: patterns lie on it without poles), radius 1
const icoCode = ({ params: { sub, cut } }: any) => {
  const t = (1 + Math.sqrt(5)) / 2;
  let V: number[][] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(v => { const l = Math.hypot(...v); return v.map(c => c / l); });
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < sub; s++) {
    const mid = new Map<string, number>(), m = (a: number, b: number) => { const k = a < b ? a + ',' + b : b + ',' + a; if (!mid.has(k)) { const p = V[a].map((c, i) => (c + V[b][i]) / 2), l = Math.hypot(...p); V.push(p.map(c => c / l)); mid.set(k, V.length - 1); } return mid.get(k)!; };
    F = F.flatMap(([a, b, c]) => { const ab = m(a, b), bc = m(b, c), ca = m(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  }
  // keep the faces above the cut (the dome)
  const keep = F.filter(f => f.some(i => V[i][1] > cut)), used = new Map<number, number>(), P2: number[] = [];
  const idx = (i: number) => { if (!used.has(i)) { used.set(i, P2.length / 3); P2.push(V[i][0], Math.max(V[i][1], cut), V[i][2]); } return used.get(i)!; };
  const polys = keep.map(f => f.map(idx));
  return { P: P2, polys };
};

// a surface of revolution: radius r(y, angle) as code; open or capped; inside wall at thickness (sponges)
const latheCode = ({ params, fbm, noise }: any) => {
  const { rows, cols, height, kind, seed } = params, P: number[] = [], polys: number[][] = [], part: number[] = [], vv: number[] = [];
  const R = (y: number, a: number) => {
    const f = y / height;
    if (kind === 'barrel') { const base = 0.18 + 0.32 * Math.pow(f, 0.7) + 0.05 * Math.sin(f * 3.1); return base * height * (1 + 0.09 * Math.abs(Math.sin(a * 9 + fbm(f * 2, seed, 0, 2) * 2)) + 0.05 * fbm(a * 2, f * 3, seed, 2)); }
    return height * (0.11 + 0.03 * f + 0.015 * Math.sin(a * 5 + seed)) * (1 + 0.18 * Math.max(0, f - 0.85) / 0.15);   // tube: slightly flared lip
  };
  const wall = kind === 'barrel' ? 0.08 : 0.25;   // wall thickness as a share of the radius
  for (const side of [0, 1]) {   // outside, then inside (facing in)
    const base = P.length / 3;
    for (let r = 0; r <= rows; r++) {
      const y = height * r / rows;
      for (let c = 0; c < cols; c++) { const a = c / cols * 2 * Math.PI, rr = R(y, a) * (side ? 1 - wall : 1); P.push(Math.cos(a) * rr, side ? Math.max(y, height * 0.12) : y, Math.sin(a) * rr); part.push(side); vv.push(y / height); }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = base + r * cols + c, b = base + r * cols + (c + 1) % cols; polys.push(side ? [a, b, b + cols, a + cols] : [a, a + cols, b + cols, b]); }
  }
  // the lip joining outside and inside at the top, and a floor inside
  const top0 = rows * cols, top1 = (rows + 1) * cols + rows * cols;
  for (let c = 0; c < cols; c++) { const a = top0 + c, b = top0 + (c + 1) % cols, ai = top1 + c, bi = top1 + (c + 1) % cols; polys.push([a, b, bi, ai]); }
  return { P, polys, attribs: { part, v: vv } };
};

// an elephant-ear sponge: a thick, wavy sheet standing up from a short stalk, as wide as tall
const earCode = ({ params: { size, seed }, fbm }: any) => {
  const N = 28, M = 22, P: number[] = [], polys: number[][] = [], part: number[] = [];
  for (const side of [0, 1]) {
    const base = P.length / 3;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const u = i / N - 0.5, v = j / M, w = Math.sqrt(Math.max(0, 1 - (2 * u) ** 2)) * (0.15 + 0.85 * Math.sin(Math.min(1, v * 1.3) * Math.PI * 0.62));
      const x = u * size * 1.1 * (0.25 + 0.75 * Math.min(1, v * 1.6)), y = v * size;
      const wave = 0.07 * size * Math.sin(u * 9 + seed) * v + 0.05 * size * fbm(u * 3, v * 3, seed, 2);
      P.push(x * Math.max(w, 0.05) / Math.max(w, 0.05), y * (0.2 + 0.8 * w) + 0.02 * size, wave + (side ? -0.012 : 0.012) * size);
      part.push(side);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i; polys.push(side ? [a, a + 1, a + N + 2, a + N + 1] : [a, a + N + 1, a + N + 2, a + 1]); }
  }
  return { P, polys, attribs: { part } };
};

// a bubble-tip anemone: a short column, the oral disc, tentacles crowded on it, each swelling to a bulb near its tip;
// (carpet: a wide ruffled disc of short tentacles)
const anemoneCode = ({ params: { kind, size, seed }, randf }: any) => {
  const P: number[] = [], polys: number[][] = [], part: number[] = [], along: number[] = [], phase: number[] = [];
  const disc = kind === 'carpet' ? size * 0.5 : size * 0.22, rows = 6, cols = 32;
  // the disc (ruffled for a carpet), a fan of rings
  const ring = (r: number, a: number) => kind === 'carpet' ? 0.045 * size * Math.sin(a * 7 + seed) * (r / disc) ** 1.5 : 0.015 * size * Math.sin(a * 4);
  const d0 = P.length / 3;
  P.push(0, kind === 'carpet' ? 0.02 * size : 0.12 * size, 0); part.push(0); along.push(0); phase.push(0);
  for (let r = 1; r <= rows; r++) for (let c = 0; c < cols; c++) { const a = c / cols * 2 * Math.PI, rr = disc * r / rows; P.push(Math.cos(a) * rr, (kind === 'carpet' ? 0.02 * size : 0.12 * size) + ring(rr, a), Math.sin(a) * rr); part.push(0); along.push(0); phase.push(0); }
  for (let c = 0; c < cols; c++) polys.push([d0, d0 + 1 + (c + 1) % cols, d0 + 1 + c]);
  for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) { const a = d0 + 1 + (r - 1) * cols + c, b = d0 + 1 + (r - 1) * cols + (c + 1) % cols; polys.push([a, b, b + cols, a + cols]); }
  // the column down to the rock
  if (kind !== 'carpet') { const c0 = P.length / 3; for (const y of [0.12, 0.0]) for (let c = 0; c < cols; c++) { const a = c / cols * 2 * Math.PI, rr = disc * (y > 0 ? 1 : 0.75); P.push(Math.cos(a) * rr, y * size, Math.sin(a) * rr); part.push(3); along.push(0); phase.push(0); } for (let c = 0; c < cols; c++) { const a = c0 + c, b = c0 + (c + 1) % cols; polys.push([a, b, b + cols, a + cols]); } }
  // tentacles
  const n = kind === 'carpet' ? 260 : 150, segs = 6, sides = 5;
  for (let k = 0; k < n; k++) {
    const a = k * 2.399963, rr = disc * Math.sqrt((k + 0.5) / n) * 0.97, cx = Math.cos(a) * rr, cz = Math.sin(a) * rr, cy = (kind === 'carpet' ? 0.02 * size : 0.12 * size) + ring(rr, a);
    const len = (kind === 'carpet' ? 0.035 : 0.09 + 0.04 * randf(k)) * size, out = kind === 'carpet' ? 0.1 : 0.55 * (rr / disc), dir = [Math.cos(a) * out, 1, Math.sin(a) * out], dl = Math.hypot(...dir), D = dir.map(v => v / dl);
    const ux = Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s1 = [D[1] * ux[2] - D[2] * ux[1], D[2] * ux[0] - D[0] * ux[2], D[0] * ux[1] - D[1] * ux[0]], l1 = Math.hypot(...s1), S1 = s1.map(v => v / l1), S2 = [D[1] * S1[2] - D[2] * S1[1], D[2] * S1[0] - D[0] * S1[2], D[0] * S1[1] - D[1] * S1[0]];
    const base = P.length / 3, ph = randf(k + 0.5) * 6.28;
    for (let j = 0; j <= segs; j++) {
      const t = j / segs, w = (kind === 'carpet' ? 0.006 : 0.008 + 0.009 * Math.exp(-(((t - 0.78) / 0.16) ** 2)) - 0.004 * t) * size * (j === segs ? 0.3 : 1);
      for (let s = 0; s < sides; s++) { const b = s / sides * 2 * Math.PI, o = [0, 1, 2].map(c => S1[c] * Math.cos(b) * w + S2[c] * Math.sin(b) * w); P.push(cx + D[0] * len * t + o[0], cy + D[1] * len * t + o[1], cz + D[2] * len * t + o[2]); part.push(kind === 'carpet' ? 2 : 1); along.push(t); phase.push(ph); }
    }
    for (let j = 0; j < segs; j++) for (let s = 0; s < sides; s++) { const a2 = base + j * sides + s, b2 = base + j * sides + (s + 1) % sides; polys.push([a2, b2, b2 + sides, a2 + sides]); }
  }
  return { P, polys, attribs: { part, along, phase } };
};

// a giant clam, open: two valves meeting at the hinge below, folded into four or five great ribs that zigzag the rim and
// fluted with scales; between them the mantle, swelling over the rim in lobes, the siphon raised near one end
const clamCode = ({ params: { L, seed }, randf }: any) => {
  const W = L * 0.62, H = L * 0.5, NX = 48, NA = 16, P: number[] = [], polys: number[][] = [], part: number[] = [], uvA: number[] = [];
  const folds = 4 + (seed % 2), amax = 1.85;
  const fx = (x: number) => Math.sqrt(Math.max(0.0, 1 - (2 * x / L) ** 2));
  for (const s of [-1, 1]) {
    const base = P.length / 3;
    for (let i = 0; i <= NX; i++) {
      const x = -L / 2 + L * i / NX, f = Math.max(fx(x), 0.02);
      for (let j = 0; j <= NA; j++) {
        const a = amax * j / NA, rib = Math.sin(folds * Math.PI * (x / L + 0.5)) * 0.11 * W * (a / amax) ** 1.5, flute = j % 3 === 2 ? 0.012 * W * f : 0;
        P.push(x, H * (1 - Math.cos(a)) * f * 0.75, s * (W / 2 * Math.sin(a) * f + rib + flute));
        part.push(0); uvA.push(i / NX, j / NA);
      }
    }
    for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) { const a = base + i * (NA + 1) + j, b = a + NA + 1; polys.push(s > 0 ? [a, b, b + 1, a + 1] : [a, a + 1, b + 1, b]); }
  }
  // the mantle: across the gap between the two rims, swelling over them in lobes
  const base = P.length / 3, NZ = 10;
  for (let i = 0; i <= NX; i++) {
    const x = -L / 2 + L * i / NX, f = Math.max(fx(x), 0.02), rib = Math.sin(folds * Math.PI * (x / L + 0.5)) * 0.11 * W, yr = H * (1 - Math.cos(amax)) * f * 0.75;
    for (let k = 0; k <= NZ; k++) {
      const z = -1 + 2 * k / NZ, edge = W / 2 * Math.sin(amax) * f + rib, swell = 0.12 * H * f * (1 - z * z) + 0.05 * H * Math.sin(x / L * 23 + seed) * (1 - z * z);
      P.push(x, yr + swell + 0.02 * H, z * (edge + 0.04 * W * f));
      part.push(2); uvA.push(i / NX, k / NZ);
    }
  }
  for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) { const a = base + i * (NZ + 1) + k, b = a + NZ + 1; polys.push([a, a + 1, b + 1, b]); }
  return { P, polys, attribs: { part, uv: { type: 'f32x2', data: uvA } } };
};

// a boulder coral: a lumpy dome of lobes
const lumpCode = ({ input, params: { seed }, fbm }: any) => {
  const g = input(1), Pin = g.P, n = g.n, P = new Float32Array(Pin);
  for (let i = 0; i < n; i++) { const x = Pin[i * 3], y = Pin[i * 3 + 1], z = Pin[i * 3 + 2], k = 1 + 0.32 * fbm(x * 1.8 + seed, y * 1.8, z * 1.8, 3) + 0.08 * fbm(x * 5, y * 5 + seed, z * 5, 2); P[i * 3] = x * k; P[i * 3 + 1] = y * k * (0.6 + 0.3 * ((seed * 7) % 3) / 2); P[i * 3 + 2] = z * k; }
  const polys: number[][] = []; const geo = g.geo; for (let p = 0; p < geo.primCount; p++) { const a = geo.primStart[p], b = geo.primStart[p + 1], q: number[] = []; for (let v = a; v < b; v++) q.push(geo.vertPoint[v]); polys.push(q); }
  // (the carved cups ride along)
  return { P, polys, attribs: geo.points.has('cup') ? { cup: Float32Array.from(geo.points.data('cup')) } : { cup: new Float32Array(n) } };
};

// where each kind grows: candidates on the bottom's grid and the wall's face, kept by zone, depth, sand and patches
const placeCode = ({ input, params, noise, randf, cellular, smooth, detail }: any) => {
  const bot = input(1).geo.fields.get('terrain'), wall = input(2), [NX, NZ] = bot.dims, dx = bot.dx, [ox, , oz] = bot.origin;
  const H = bot.layer('height'), S = bot.layer('sand'), Z = bot.layer('zone'), RB = bot.layer('rubble');
  const out: Record<string, number[]> = { P: [], kind: [], variant: [], scale: [], yaw: [], nx: [], ny: [], nz: [], tint: [], orient: [], tpl: [], priority: [], minScale: [], clearance: [], onGround: [], fixed: [] };
  // each candidate: where, which kind and variant, its size and turn, its orientation as the page will draw it (upright,
  // leaning with the rock as its kind does; a fan turned across the current), its template and how it settles
  const cur = params.current, cl = Math.hypot(cur[0], cur[2]) || 1, CU = [cur[0] / cl, 0, cur[2] / cl];
  const fromTo = (a: number[], b: number[]) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], w = 1 + d, l = Math.hypot(c[0], c[1], c[2], w) || 1; return d < -0.9999 ? [1, 0, 0, 0] : [c[0] / l, c[1] / l, c[2] / l, w / l]; };
  const qmul = (a: number[], b: number[]) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const basisQ = (X: number[], Y: number[], Z: number[]) => { const tr = X[0] + Y[1] + Z[2]; if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); return [(Y[2] - Z[1]) * s, (Z[0] - X[2]) * s, (X[1] - Y[0]) * s, 0.25 / s]; } if (X[0] > Y[1] && X[0] > Z[2]) { const s = 2 * Math.sqrt(1 + X[0] - Y[1] - Z[2]); return [0.25 * s, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; } if (Y[1] > Z[2]) { const s = 2 * Math.sqrt(1 + Y[1] - X[0] - Z[2]); return [(Y[0] + X[1]) / s, 0.25 * s, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; } const s = 2 * Math.sqrt(1 + Z[2] - X[0] - Y[1]); return [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, 0.25 * s, (X[1] - Y[0]) / s]; };
  const orientOf = (kind: string, n: number[], yaw: number) => {
    const t = SETTLE[kind]?.[3] ?? 0.3; let Y = [n[0] * t, 1 + (n[1] - 1) * t, n[2] * t]; const yl = Math.hypot(...Y) || 1; Y = Y.map(v => v / yl);
    if (kind === 'fan') { const d = CU[0] * Y[0] + CU[2] * Y[2]; let Z = [CU[0] - Y[0] * d, -Y[1] * d, CU[2] - Y[2] * d]; const zl = Math.hypot(...Z) || 1; Z = Z.map(v => v / zl); const X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]]; return basisQ(X, Y, Z); }
    return qmul(fromTo([0, 1, 0], Y), [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
  };
  const put = (kind: number, x: number, y: number, z: number, scale: number, n: number[], id: number, onGround = 1, variant = -1, fixed = 0) => {
    const name = params.kinds[kind], v = variant >= 0 ? variant : Math.floor(randf(id * 1.3) * params.variants[kind]), yaw = randf(id * 2.1) * 6.283, st = SETTLE[name] ?? [3, 0.6, 0.01, 0.3];
    out.P.push(x, y, z); out.kind.push(kind); out.variant.push(v); out.scale.push(scale); out.yaw.push(yaw); out.nx.push(n[0]); out.ny.push(n[1]); out.nz.push(n[2]); out.tint.push(randf(id * 3.7));
    out.orient.push(...orientOf(name, n, yaw)); out.tpl.push(params.tplOffset[kind] + Math.min(v, params.tplCount[kind] - 1)); out.priority.push(st[0]); out.minScale.push(st[1]); out.clearance.push(st[2]); out.onGround.push(onGround); out.fixed.push(fixed);
  };
  const K = Object.fromEntries(params.kinds.map((k: string, i: number) => [k, i]));
  const at = (x: number, z: number) => { const i = Math.min(NX - 1, Math.max(0, Math.round((x - ox) / dx - 0.5))), k = Math.min(NZ - 1, Math.max(0, Math.round((z - oz) / dx - 0.5))); return k * NX + i; };
  const nrm = (c: number) => { const i = c % NX, k = Math.floor(c / NX), hx = H[k * NX + Math.min(i + 1, NX - 1)] - H[k * NX + Math.max(i - 1, 0)], hz = H[Math.min(k + 1, NZ - 1) * NX + i] - H[Math.max(k - 1, 0) * NX + i], v = [-hx / (2 * dx), 1, -hz / (2 * dx)], l = Math.hypot(...v); return v.map(q => q / l); };
  const A = params.area;
  let id = 0;
  // the bottom: a jittered grid every 0.7 m over the showcase area
  for (let z = A.z0; z < A.z1; z += 0.6) for (let x = A.x0; x < A.x1; x += 0.6) {
    id++;
    const px = x + (randf(id) - 0.5) * 0.6, pz = z + (randf(id + 0.5) - 0.5) * 0.6, c = at(px, pz), y = H[c], zone = Z[c], sand = S[c], n = nrm(c);
    if (y > -0.9 || zone === 4) continue;
    const slope = 1 - n[1], r = randf(id * 1.77), [cd] = cellular(px * 0.08, 7, pz * 0.08), thicket = smooth(0.5, 0.15, cd), patch = noise(px * 0.05, 3, pz * 0.05);
    const rock = sand < 0.35 && slope < 0.5, flat = zone === 1, crest = zone === 2, plat = zone === 3 || zone === 5, lag = zone === 0;
    if (lag) { if (rock && r < 0.012) put(K.boulder, px, y, pz, 0.5 + randf(id + 9) * 1.2, [0, 1, 0], id); continue; }
    if (rock) {
      if ((flat || crest) && thicket > 0.45 && r < 0.42) { put(K.staghorn, px, y, pz, 0.7 + randf(id + 3) * 0.7, [0, 1, 0], id); continue; }
      if (crest && r < 0.07 && patch > 0.4) { put(K.table, px, y, pz, 0.6 + randf(id + 3) * 0.9, [0, 1, 0], id); continue; }
      if (r < 0.06) { put(K.bushy, px, y, pz, 0.6 + randf(id + 3) * 0.7, n, id); continue; }
      if (r < 0.09) { put(K.brain, px, y - 0.05, pz, 0.3 + randf(id + 3) * 0.6, [0, 1, 0], id); continue; }
      if (r < 0.11) { put(K.boulder, px, y - 0.1, pz, 0.35 + randf(id + 3) * 0.9, [0, 1, 0], id); continue; }
      if ((flat || crest) && r < 0.122 && patch < 0.55) { put(K.anemone, px, y, pz, 0.8 + randf(id + 3) * 0.5, n, id); continue; }
      if (flat && r < 0.127) { put(K.carpet, px, y, pz, 0.7 + randf(id + 3) * 0.6, n, id); continue; }
      if ((flat || crest) && r < 0.15) { put(K.clam, px, y - 0.06, pz, 0.3 + Math.pow(randf(id + 3), 3) * 1.1, [0, 1, 0], id); continue; }
      if ((flat || crest) && r < 0.17) { put(K.tubes, px, y, pz, 0.5 + randf(id + 3) * 0.6, n, id); continue; }
      // fans and whips on the spurs' flanks and the bommies' sides, facing the current; sponges in the grooves' walls
      if (crest && slope > 0.2 && r < 0.05) { put(K.fan, px, y, pz, 0.7 + randf(id + 3) * 1.0, [0, 1, 0], id); continue; }
      if (crest && slope > 0.2 && r < 0.07) { put(K.whip, px, y, pz, 0.6 + randf(id + 3) * 0.6, [0, 1, 0], id); continue; }
      if (crest && slope > 0.35 && r < 0.11) { put(K.tubes, px, y, pz, 0.4 + randf(id + 3) * 0.5, n, id); continue; }
      if (slope > 0.45 && r < 0.05) { put(K.soft, px, y, pz, 0.5 + randf(id + 3) * 0.6, n, id); continue; }
      if (plat && r < 0.2) { put(K.fan, px, y, pz, 0.9 + randf(id + 3) * 1.1, [0, 1, 0], id); continue; }
      if (plat && r < 0.24) { put(K.barrel, px, y - 0.05, pz, 0.6 + randf(id + 3) * 1.0, [0, 1, 0], id); continue; }
      if (plat && r < 0.27) { put(K.tubes, px, y, pz, 0.5 + randf(id + 3) * 0.7, n, id); continue; }
      if (plat && r < 0.29) { put(K.whip, px, y, pz, 0.8 + randf(id + 3) * 0.8, [0, 1, 0], id); continue; }
      if (plat && r < 0.31) { put(K.ear, px, y, pz, 0.6 + randf(id + 3) * 0.8, [0, 1, 0], id); continue; }
    } else if (sand < 0.35) {
      // steep reef (the grooves' walls, the bommies' sides, the steps): soft corals, sponges, fans across the current, ear
      // sponges, small bushy colonies leaning out
      if (r < 0.09) put(K.soft, px, y, pz, 0.5 + randf(id + 3) * 0.6, n, id);
      else if (r < 0.14) put(K.tubes, px, y, pz, 0.4 + randf(id + 3) * 0.5, n, id);
      else if (r < 0.18 && (crest || plat)) put(K.fan, px, y, pz, 0.6 + randf(id + 3) * 0.9, n, id);
      else if (r < 0.21) put(K.ear, px, y, pz, 0.5 + randf(id + 3) * 0.6, n, id);
      else if (r < 0.25) put(K.bushy, px, y, pz, 0.4 + randf(id + 3) * 0.4, n, id);
      else if (r < 0.3) put(K.plate, px, y, pz, 0.2 + randf(id + 3) * 0.4, n, id);
    } else if (sand > 0.6 && r < 0.004) put(K.boulder, px, y - 0.1, pz, 0.3 + randf(id + 3) * 0.5, [0, 1, 0], id);
  }
  // fillers: carpeting the flat and the crest round where the dive goes, colonies touching, a few per square metre
  for (const F of params.focus) for (let z = F[1] - F[2]; z < F[1] + F[2]; z += 0.27) for (let x = F[0] - F[2]; x < F[0] + F[2]; x += 0.27) {
    id++;
    const px = x + (randf(id) - 0.5) * 0.27, pz = z + (randf(id + 0.5) - 0.5) * 0.27, c = at(px, pz), y = H[c], zone = Z[c], n = nrm(c);
    if (Math.hypot(px - F[0], pz - F[1]) > F[2] || y > -0.9 || zone === 4 || zone === 0) continue;
    const sand = S[c], r = randf(id * 1.91), cover = smooth(0.55, 0.2, sand);
    if (r > 0.9 * cover) continue;
    const q = randf(id * 2.7);
    if (q < 0.38) put(K.dome, px, y - 0.03, pz, 0.12 + randf(id + 4) * 0.3, n, id);
    else if (q < 0.64) put(K.plate, px, y + 0.01, pz, 0.15 + randf(id + 4) * 0.35, n, id);
    else if (q < 0.7) put(K.bushy, px, y, pz, 0.35 + randf(id + 4) * 0.4, n, id);
    else if (q < 0.8) put(K.soft, px, y, pz, 0.5 + randf(id + 4) * 0.6, n, id);
    else if (q < 0.88) put(K.brain, px, y - 0.04, pz, 0.15 + randf(id + 4) * 0.3, n, id);
    else if (q < 0.93) put(K.staghorn, px, y, pz, 0.4 + randf(id + 4) * 0.5, [0, 1, 0], id);
    else if (q < 0.96) put(K.tubes, px, y, pz, 0.3 + randf(id + 4) * 0.4, n, id);
    else if (q < 0.98) put(K.clam, px, y - 0.05, pz, 0.25 + randf(id + 4) * 0.35, [0, 1, 0], id);
    else put(K.anemone, px, y, pz, 0.6 + randf(id + 4) * 0.4, n, id);
  }
  // the wall's face: fans across the current, whips, sponges, more fans on ledges; anthias' homes
  const WP = wall.P, ROWS = params.rows, cols = wall.n / ROWS, dep = wall.attr('depth');
  for (let c = 1; c < cols - 1; c += 1) for (let r = 4; r < ROWS - 8; r += 2) {
    id++;
    const i = c * ROWS + r, x = WP[i * 3], y = WP[i * 3 + 1], z = WP[i * 3 + 2];
    if (x < A.x0 || x > A.x1 || z < A.z0 || z > A.z1 || y < -55) continue;
    // the face's normal from its neighbours down and along
    const dn = [0, 1, 2].map(k => WP[(i + 1) * 3 + k] - WP[(i - 1) * 3 + k]), al = [0, 1, 2].map(k => WP[(i + ROWS) * 3 + k] - WP[(i - ROWS) * 3 + k]);
    let n = [dn[1] * al[2] - dn[2] * al[1], dn[2] * al[0] - dn[0] * al[2], dn[0] * al[1] - dn[1] * al[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    if (n[0] * (x - params.reefX) + n[2] * (z - params.reefZ) < 0) n = n.map(v => -v);   // (facing out, away from the reef)
    // (thick with life, as a tropical reef wall is: fans across the current, whips, soft corals hanging from every overhang, sponges
    // of every shape; the rest of the face crusted)
    const r2 = randf(id * 1.31), d = dep[i], ledge = n[1] > 0.45, under = n[1] < -0.1;
    if (r2 < (ledge ? 0.16 : 0.09)) put(K.fan, x, y, z, 1.2 + randf(id + 5) * 2.2, n, id, 0);
    else if (r2 < (ledge ? 0.2 : 0.13)) put(K.whip, x, y, z, 0.8 + randf(id + 5), n, id, 0);
    else if (r2 < 0.17 && d > 6) put(K.ear, x, y, z, 0.6 + randf(id + 5) * 0.9, n, id, 0);
    else if (r2 < 0.21 && ledge) put(K.barrel, x, y - 0.05, z, 0.5 + randf(id + 5) * 0.8, [0, 1, 0], id, 0);
    else if (r2 < 0.2) put(K.tubes, x, y, z, 0.4 + randf(id + 5) * 0.6, n, id, 0);
    else if (r2 < (under ? 0.5 : 0.34)) put(K.soft, x, y, z, 0.6 + randf(id + 5) * 0.9, n, id, 0);
  }
  // the rock pieces (mushroom heads, arches): corals and clams on their tops, soft corals, sponges and fans on their sides,
  // soft corals and sponges hanging in the shade under them
  const rk = input(3), RP = rk.P, RN = rk.attr('nrm'), RK = rk.attr('kind');
  for (let i = 0; i < rk.n; i++) {
    if (RK && RK[i] > 1.5) continue;   // (the mushrooms' footings, under the bottom: nothing grows there, and they take no ids)
    id++;
    const x = RP[i * 3], y = RP[i * 3 + 1], z = RP[i * 3 + 2], n = [RN[i * 3], RN[i * 3 + 1], RN[i * 3 + 2]], r = randf(id * 1.53);
    if (y > -0.9 || y < H[at(x, z)] + 0.05) continue;   // (not on the parts buried in the reef)
    if (n[1] > 0.55) {
      if (r < 0.1) put(K.dome, x, y - 0.03, z, 0.15 + randf(id + 4) * 0.35, n, id, 0);
      else if (r < 0.17) put(K.plate, x, y, z, 0.2 + randf(id + 4) * 0.4, n, id, 0);
      else if (r < 0.21) put(K.brain, x, y - 0.05, z, 0.2 + randf(id + 4) * 0.35, n, id, 0);
      else if (r < 0.24) put(K.staghorn, x, y, z, 0.4 + randf(id + 4) * 0.4, [0, 1, 0], id, 0);
      else if (r < 0.255) put(K.anemone, x, y, z, 0.7 + randf(id + 4) * 0.4, n, id, 0);
      else if (r < 0.27) put(K.clam, x, y - 0.05, z, 0.3 + randf(id + 4) * 0.4, [0, 1, 0], id, 0);
    } else if (n[1] > -0.35) {
      if (r < 0.06) put(K.soft, x, y, z, 0.5 + randf(id + 4) * 0.6, n, id, 0);
      else if (r < 0.09) put(K.tubes, x, y, z, 0.4 + randf(id + 4) * 0.5, n, id, 0);
      else if (r < 0.11) put(K.fan, x, y, z, 0.6 + randf(id + 4) * 0.8, n, id, 0);
      else if (r < 0.13) put(K.ear, x, y, z, 0.5 + randf(id + 4) * 0.6, n, id, 0);
    } else if (r < 0.12) put(K.soft, x, y, z, 0.4 + randf(id + 4) * 0.5, n, id, 0);
    else if (r < 0.16) put(K.tubes, x, y, z, 0.3 + randf(id + 4) * 0.4, n, id, 0);
  }
  // the hero spots where the dive starts, fixed (the page draws them): each on the highest rock within half a metre
  const top = (x: number, z: number) => { let bx = x, bz = z, by = -1e9; for (let a = 0; a < 12; a++) for (const r of [0, 0.25, 0.5]) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = H[at(px, pz)]; if (y > by) { by = y; bx = px; bz = pz; } } return [bx, by, bz]; };
  params.anemones.forEach(([x, z, , size]: any, i: number) => { const [px, py, pz] = top(x, z); put(K.hero_anemone, px, py, pz, size, [0, 1, 0], 900000 + i, 0, i, 1); });
  // clear water along the camera's close approach (invisible: nothing is drawn for them, nothing grows in them)
  params.clearings.forEach(([x, y, z, r]: number[], i: number) => put(K.keepout, x, y, z, r, [0, 1, 0], 920000 + i, 0, 0, 1));
  params.porites.forEach(([x, z, r]: number[], i: number) => { const [px, py, pz] = top(x, z); put(K.porites, px, py - 0.15 * r, pz, r, [0, 1, 0], 910000 + i, 0, i, 1); });
  // sea stars and urchins set where the dive passes: settled first after the fixed things (so they keep their places)
  params.featured.forEach(([x, z, kind, size]: any, i: number) => { const c = at(x, z); put(K[kind], x, H[c], z, size, nrm(c), 930000 + i); out.priority[out.priority.length - 1] = 9; });
  // sea stars: blue Linckia on sand and rubble (more round the start), a few cushion stars; urchins: long-spined Diadema in
  // crevices and at the feet of bommies and spurs (a few together), pencil urchins on rock, collector urchins on rubble
  for (let k = 0; k < 9000; k++) {
    id++;
    const nearStart = k < 2600, x = nearStart ? -34 + randf(id) * 34 : A.x0 + randf(id) * (A.x1 - A.x0), z = nearStart ? 22 + randf(id + 0.5) * 34 : A.z0 + randf(id + 0.5) * 90;
    const c = at(x, z), y = H[c], zone = Z[c], n = nrm(c), slope = 1 - n[1], r = randf(id * 2.3);
    if (y > -1.2 || zone === 4) continue;
    const sandy = S[c] > 0.5 || RB[c] > 0.3;
    // a crevice: lower than the ground a metre round it
    let ring = 0; for (let a = 0; a < 8; a++) ring += H[at(x + Math.cos(a * 0.785) * 1.2, z + Math.sin(a * 0.785) * 1.2)] / 8;
    const crevice = ring - y > 0.35 || (slope > 0.3 && slope < 0.7);
    if (sandy && slope < 0.3 && r < (nearStart ? 0.12 : 0.03)) put(K.linckia, x, y, z, 0.2 + randf(id + 3) * 0.12, n, id);
    else if (sandy && slope < 0.15 && r > 0.995) put(K.cushion, x, y, z, 0.2 + randf(id + 3) * 0.08, n, id);
    else if (crevice && r < (nearStart ? 0.16 : 0.05)) { const m = 2 + Math.floor(randf(id + 7) * 5); for (let j = 0; j < m; j++) { const jx = x + (randf(id + j) - 0.5) * 1.2, jz = z + (randf(id + j + 0.3) - 0.5) * 1.2, cj = at(jx, jz); put(K.diadema, jx, H[cj], jz, 0.8 + randf(id + j + 9) * 0.4, nrm(cj), id * 10 + j); } }
    else if (!sandy && slope < 0.5 && r > 0.985) put(K.pencil, x, y, z, 0.8 + randf(id + 3) * 0.4, n, id);
    else if (sandy && r > 0.975 && r < 0.985) put(K.collector, x, y, z, 0.8 + randf(id + 3) * 0.4, n, id);
  }
  const counts: Record<string, number> = {}; for (const k of out.kind) counts[params.kinds[k]] = (counts[params.kinds[k]] ?? 0) + 1;
  detail.counts = counts;
  return { P: out.P, attribs: { kind: { type: 'i32', data: out.kind }, variant: { type: 'i32', data: out.variant }, scale: out.scale, yaw: out.yaw, nrm: { type: 'f32x3', data: out.nx.flatMap((v: number, k: number) => [v, out.ny[k], out.nz[k]]) }, tint: out.tint, orient: { type: 'f32x4', data: out.orient }, tpl: { type: 'i32', data: out.tpl }, priority: out.priority, minScale: out.minScale, clearance: out.clearance, onGround: { type: 'i32', data: out.onGround }, fixed: { type: 'i32', data: out.fixed } } };
};

export const VARIANTS = { staghorn: 4, bushy: 3, table: 3, brain: 3, boulder: 3, fan: 5, whip: 3, barrel: 3, tubes: 3, ear: 2, anemone: 2, carpet: 2, clam: 3, dome: 3, plate: 2, soft: 3 };

export function buildLife(g: any) { return g.once('life', () => {
  const reef = buildReef(g), meshes: Record<string, any[]> = {};
  const cur = [P.CURRENT.dir[0], 0, P.CURRENT.dir[1]];
  meshes.staghorn = [3, 7, 11, 19].map((s, i) => g.sweep(`staghorn_${i}`, g.coral(`staghorn_c${i}`, { form: 'branching', size: 1, seed: s }), { divisions: 6 }));
  meshes.bushy = [2, 5, 8].map((s, i) => g.sweep(`bushy_${i}`, g.coral(`bushy_c${i}`, { form: 'bushy', size: 0.5, seed: s, density: 0.45 }), { divisions: 4 }));
  meshes.table = [2, 5, 9].map((s, i) => g.sweep(`table_${i}`, g.coral(`table_c${i}`, { form: 'tabular', size: 1, seed: s, density: 0.6 }), { divisions: 4 }));
  // (sea fans: their branches fused into a net where they come close, the net denser in some parts than others)
  const fanC = [1, 4, 6, 9, 12].map((s, i) => g.coral(`fan_c${i}`, { form: 'fan', size: 1, seed: s, current: [0, 0, 1], density: 1.2, lattice: 0.7, patchy: 0.55 }));
  const whipC = [2, 3, 5].map((s, i) => g.coral(`whip_c${i}`, { form: 'whip', size: 1.2, seed: s }));
  meshes.fan = fanC.map((c, i) => g.sweep(`fan_${i}`, c, { divisions: 4 }));
  meshes.whip = whipC.map((c, i) => g.sweep(`whip_${i}`, c, { divisions: 4 }));
  // the polyps of the gorgonians and soft corals (eight-tentacled, a few millimetres across): along the fans' branches on
  // their two faces (not on the bare trunk), all round the whips, crowded at the soft corals' twig tips; shuffled, so the page
  // can draw the first n near the camera
  const polyps: Record<string, any[]> = {};
  polyps.fan = fanC.map((c, i) => g.polyps(`fan_polyps${i}`, c, { faces: 'plane', spacing: 0.0065, size: 0.0045, maxRadius: 0.009, seed: i }));
  polyps.whip = whipC.map((c, i) => g.polyps(`whip_polyps${i}`, c, { spacing: 0.009, size: 0.004, seed: 10 + i }));
  // brain corals: maze grooves grown over a dome, carved into it
  meshes.brain = [4, 7, 10].map((s, i) => {
    const dome = g.generate(`brain_dome${i}`, { params: { sub: 5, cut: -0.15 }, code: icoCode });
    const pat = g.pattern(`brain_grooves${i}`, dome, { preset: 'maze', steps: 9000, seeds: 50, seedSize: 3, seed: s });
    const carved = g.wrangle(`brain_carved${i}`, pat, { reads: ['P', 'v'], writes: { P: 'f32x3', groove: 'f32' }, params: { s }, code: ({ n, P, v, groove, params }: any) => {
      for (let k = 0; k < n; k++) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], g2 = Math.min(1, v[k] * 3.2), lump = 1 + 0.08 * Math.sin(x * 3 + params.s) * Math.cos(z * 2.6); const f = (1 - 0.055 * g2) * lump; P[k * 3] = x * f * 0.5; P[k * 3 + 1] = Math.max(y, -0.15) * f * 0.42; P[k * 3 + 2] = z * f * 0.5; groove[k] = g2; }
    } });
    return g.normal(`brain_${i}`, carved, {});
  });
  // massive corals: relief grown on them by reaction-diffusion (corallite cups or meanders) carved into the dome, then lobed
  const carve = (name: string, mesh: any, preset: string, depth: number, s: number) => g.wrangle(name, g.pattern(name + '_rd', mesh, { preset, steps: 7000, seeds: 40, seedSize: 2, seed: s }), { reads: ['P', 'v'], writes: { P: 'f32x3', cup: 'f32' }, params: { depth }, code: ({ n, P, v, cup, params }: any) => { for (let k = 0; k < n; k++) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], r = Math.hypot(x, y, z) || 1, c = Math.min(1, v[k] * 3); const f = 1 - params.depth * c; P[k * 3] = x * f; P[k * 3 + 1] = y * f; P[k * 3 + 2] = z * f; cup[k] = c; } } });
  meshes.boulder = [3, 6, 9].map((s, i) => g.normal(`boulder_${i}`, g.generate(`boulder_g${i}`, [carve(`boulder_cups${i}`, g.generate(`boulder_dome${i}`, { params: { sub: 5, cut: -0.25 }, code: icoCode }), i === 1 ? 'maze' : 'spots', 0.025, s)], { params: { seed: s }, seed: s, code: lumpCode }), {}));
  meshes.barrel = [1, 2, 3].map((s, i) => g.normal(`barrel_${i}`, g.generate(`barrel_g${i}`, { params: { rows: 24, cols: 48, height: 1, kind: 'barrel', seed: s }, seed: s, code: latheCode }), {}));
  meshes.tubes = [1, 2, 3].map((s, i) => {
    const tubes = [0, 1, 2, 3, 4].slice(0, 3 + i).map(k => g.transform(`tube_${i}_${k}`, g.generate(`tube_g${i}_${k}`, { params: { rows: 12, cols: 20, height: 0.35 + 0.25 * ((k * 7 + s) % 5) / 4, kind: 'tube', seed: s + k }, seed: s + k, code: latheCode }), { translate: [Math.cos(k * 2.4 + s) * 0.06 * k, 0, Math.sin(k * 2.4 + s) * 0.06 * k], rotate: [(k % 2 ? 8 : -6) * (k > 0 ? 1 : 0), 0, (k % 3 - 1) * 7] }));
    return g.normal(`tubes_${i}`, g.merge(`tubes_m${i}`, tubes), {});
  });
  meshes.ear = [1, 2].map((s, i) => g.normal(`ear_${i}`, g.generate(`ear_g${i}`, { params: { size: 1, seed: s }, seed: s, code: earCode }), {}));
  meshes.anemone = [1, 2].map((s, i) => g.normal(`anemone_${i}`, g.generate(`anemone_g${i}`, { params: { kind: 'bubble', size: 1, seed: s }, seed: s, code: anemoneCode }), {}));
  meshes.carpet = [1, 2].map((s, i) => g.normal(`carpet_${i}`, g.generate(`carpet_g${i}`, { params: { kind: 'carpet', size: 1, seed: s }, seed: s, code: anemoneCode }), {}));
  meshes.clam = [0, 1, 2].map((s, i) => g.normal(`clam_${i}`, g.generate(`clam_g${i}`, { params: { L: 1, seed: s }, seed: s, code: clamCode }), {}));
  // detail textures grown by reaction-diffusion: polyps (fine spots), maze (brain coral, encrusting), pores (sponges' holes),
  // worms (encrusting crusts, zoanthids), all repeating
  const textures = {
    polyps: g.pattern('tex_polyps', { preset: 'spots', res: 256, steps: 7000, seeds: 120, seedSize: 2, seed: 31, scale: 0.35 }),
    maze: g.pattern('tex_maze', { preset: 'maze', res: 256, steps: 9000, seeds: 80, seed: 32, scale: 0.5 }),
    pores: g.pattern('tex_pores', { preset: 'holes', res: 256, steps: 7000, seeds: 80, seed: 33, scale: 0.4 }),
    worms: g.pattern('tex_worms', { preset: 'worms', res: 256, steps: 8000, seeds: 80, seed: 34, scale: 0.6 }),
  };
  // fillers: the small things in every gap (young colonies, encrusting plates, lumps), cheap to draw by the thousand
  meshes.dome = [5, 8, 11].map((s, i) => g.normal(`dome_${i}`, g.generate(`dome_g${i}`, [carve(`dome_cups${i}`, g.generate(`dome_ico${i}`, { params: { sub: 4, cut: -0.2 }, code: icoCode }), ['spots', 'maze', 'holes'][i], 0.05, s)], { params: { seed: s }, seed: s, code: lumpCode }), {}));
  // soft corals: fluffy trees of fat, translucent branches studded with polyps, in pinks, reds, oranges, purples and yellows
  const softC = [3, 7, 12].map((s, i) => g.coral(`soft_c${i}`, { form: 'bushy', size: 0.45, seed: s + 40, density: 0.3 }));
  meshes.soft = softC.map((c, i) => g.sweep(`soft_${i}`, c, { divisions: 5 }));
  polyps.soft = softC.map((c, i) => g.polyps(`soft_polyps${i}`, c, { tips: 0.35, spacing: 0.0055, size: 0.008, seed: 20 + i }));
  // (encrusting and foliose plates: a crust a couple of centimetres thick, its outline lobed at two scales, its surface rising
  // in low swellings toward a thicker middle and curling up a little at the rim)
  meshes.plate = [3, 6].map((s, i) => g.normal(`plate_${i}`, g.wrangle(`plate_w${i}`, g.generate(`plate_ico${i}`, { params: { sub: 3, cut: 0.1 }, code: icoCode }), { reads: ['P'], writes: { P: 'f32x3' }, params: { s }, code: ({ n, P, params }: any) => { for (let k = 0; k < n; k++) { const x = P[k * 3], z = P[k * 3 + 2], r = Math.hypot(x, z), a = Math.atan2(z, x); const f = 1 + 0.16 * Math.sin(a * 5 + params.s) + 0.08 * Math.sin(a * 11 + params.s * 2) + 0.04 * Math.sin(a * 23); P[k * 3] = x * f; P[k * 3 + 2] = z * f; P[k * 3 + 1] = (P[k * 3 + 1] - 0.1) * 0.3 + 0.025 * Math.sin(r * 9 + a * 3) * r + 0.03 * Math.max(0, r - 0.8); } } }), {}));
  // where they go: the showcase between the island, the wall and the corner
  const area = { x0: -90, x1: 140, z0: -10, z1: 150 };
  // (focus: x, z, radius of the patches carpeted with fillers: the flat where the dive goes in, the crest, the plateau)
  const focus = [[-18, 32, 22], [-28, 50, 14], [-2, 48, 14], [20, 50, 12], [-50, 45, 12], [88, 52, 16]];
  // the things the page draws itself, as point clouds of their bounding shapes (for settling): a hero anemone's carpet, a
  // Porites head, a blue sea star, a cushion star, urchins (a long-spined Diadema's reach, a pencil and a collector urchin)
  const proxyCode = ({ params: { shape } }: any) => {
    const P: number[] = [], dome = (r: number, h: number, y0: number) => { for (let i = 0; i <= 10; i++) for (let k = 0; k < 20; k++) { const t = i / 10 * Math.PI / 2, a = k / 20 * 2 * Math.PI; P.push(r * Math.cos(t) * Math.cos(a), y0 + h * Math.sin(t), r * Math.cos(t) * Math.sin(a)); } };
    if (shape === 'hero_anemone') dome(0.5, 0.25, 0);
    else if (shape === 'porites') dome(1, 1, -0.15);
    else if (shape === 'linckia') { for (let a = 0; a < 5; a++) for (let t = 0; t <= 10; t++) { const r = t / 10 * 0.5, w = 0.05 * (1 - 0.5 * t / 10), ang = a / 5 * 2 * Math.PI; for (const sgn of [-1, 1]) P.push(Math.cos(ang) * r - Math.sin(ang) * w * sgn, 0.03, Math.sin(ang) * r + Math.cos(ang) * w * sgn); } P.push(0, 0, 0); }
    else if (shape === 'cushion') dome(0.5, 0.35, 0);
    else if (shape === 'diadema') dome(0.3, 0.32, 0);
    else if (shape === 'pencil') dome(0.12, 0.12, 0);
    else if (shape === 'keepout') { for (let i = 0; i <= 8; i++) for (let k = 0; k < 16; k++) { const t = i / 8 * Math.PI, a = k / 16 * 2 * Math.PI; P.push(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)); } }
    else dome(0.08, 0.09, 0);
    return { P };
  };
  const proxies = Object.fromEntries(EXTRA.map(k => [k, [g.generate(`proxy_${k}`, { params: { shape: k }, code: proxyCode })]]));
  // the templates in order (every variant of every kind), and where each kind's start in that list
  const ALL = [...KINDS, ...EXTRA], tplLists = ALL.map(k => (meshes as any)[k] ?? (proxies as any)[k]);
  const tplOffset: number[] = [], tplCount: number[] = []; let off = 0; for (const l of tplLists) { tplOffset.push(off); tplCount.push(l.length); off += l.length; }
  const variants = ALL.map(k => (VARIANTS as any)[k] ?? (k === 'hero_anemone' || k === 'porites' ? 8 : 1));
  const candidates = g.generate('candidates', [reef.inner, reef.curtain, reef.rocks], { params: { kinds: ALL, variants, area, rows: 240, reefX: -20, reefZ: 0, current: cur, focus, tplOffset, tplCount, anemones: P.ANEMONES, porites: P.PORITES, clearings: P.CLEARINGS, featured: P.FEATURED }, seed: 21, code: placeCode });
  // settled: nothing passes through anything else, every foot on the rock or the sand
  const placed = g.settle('placed', [candidates, reef.inner, ...tplLists.flat()], { tol: 0.01, float: 0.03, bury: 0.2, embed: 0.03, maxTilt: 30, jitter: 5, reach: 0.4, cells: 6, countBy: 'kind', countNames: ALL });
  return { meshes, placed, candidates, textures, kinds: ALL, polyps };
}); }

export default graph('rock-island-life', g => {
  const { meshes, placed } = buildLife(g);
  g.output(placed, ...Object.values(meshes).flat());
  // nothing passes through anything else (a hair of tolerance for the bounding shapes), nothing floats or is buried
  g.assert('no_organism_passes_through_another', placed, { expect: ['detail.settle.overlaps <= 0.001 * detail.settle.kept', 'detail.settle.floating <= 0.002 * detail.settle.kept', 'detail.settle.buried <= 0.002 * detail.settle.kept'], values: ['detail.settle.kept', 'detail.settle.overlaps', 'detail.settle.worst', 'detail.settle.floating', 'detail.settle.buried', 'detail.settle.shrunk', 'detail.settle.moved', 'detail.settle.rejected'] });
  g.assert('life_everywhere', placed, { expect: ['points > 3000', 'detail.settle.counts.staghorn > 150', 'detail.settle.counts.fan > 150', 'detail.settle.counts.clam > 20', 'detail.settle.counts.anemone > 10', 'detail.settle.counts.table > 20', 'detail.settle.counts.linckia > 40', 'detail.settle.counts.diadema > 40'], values: ['points', 'detail.settle.counts'] });
  g.assert('meshes_reasonable', meshes.table[0], { expect: ['points < 120000'], values: ['points', 'prims'] });
  g.assert('fan_is_flat', meshes.fan[0], { expect: 'bbox.size.z < 0.08', values: ['bbox.size'] });
  g.assert('brain_has_grooves', meshes.brain[0], { expect: ['point.groove.max > 0.8', 'point.groove.min < 0.1'], values: ['point.groove.mean'] });
});
