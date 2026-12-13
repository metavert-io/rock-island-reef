// The rock islands' jungle, grown: broadleaf canopy trees (a trunk, limbs by space colonisation into a spreading crown with
// gaps, leaf clusters at the twigs), strangler figs (a wider crown and aerial roots hanging down the limestone), pandanus on
// the cliff edges (a leaning trunk forking, prop roots, rosettes of long arching strap leaves), coconut palms where they fit
// (a curved ringed trunk, a crown of pinnate fronds), bare snags; vines hanging from the islands' rims down their sides.
// Each tree a few variants (wood swept from Daedala's colonize and treeskeleton, leaves as card points or strap meshes), and
// where every tree stands on every island. Checked: every kind grows, crowns have leaves, the figs have roots, the vines hang.
import { graph } from 'daedala';
import * as P from './plan.ts';
import { islandRadius, islandLift } from './reef.ts';

// ---- a broadleaf tree's start: its trunk (leaning and bending a little), and the points its crown grows toward
const trunkCode = ({ params: { h, lean, seed } }: any) => {
  const P: number[] = [], parent: number[] = [], age: number[] = [], n = Math.max(3, Math.round(h / 0.35));
  for (let i = 0; i <= n; i++) { const t = i / n; P.push(lean[0] * t * t * h + 0.15 * Math.sin(t * 5 + seed), t * h, lean[1] * t * t * h + 0.15 * Math.cos(t * 4 + seed)); parent.push(i - 1); age.push(0); }
  return { P, attribs: { parent: { type: 'i32', data: parent }, age: { type: 'i32', data: age } } };
};
const crownCode = ({ params: { h, lean, R, Hc, count, holes, shell, flat }, randf }: any) => {
  const P: number[] = [], c = [lean[0] * h, h + Hc * 0.35, lean[1] * h];
  // a few gaps in the crown (sky shows through), the points thicker toward its outside (where the leaves are)
  const gaps = Array.from({ length: holes }, (_, k) => { const a = randf(k * 3.1) * 6.283, r = R * (0.3 + 0.6 * randf(k * 3.1 + 1)); return [c[0] + Math.cos(a) * r, c[1] + (randf(k * 3.1 + 2) - 0.3) * Hc, c[2] + Math.sin(a) * r, R * (0.25 + 0.2 * randf(k * 3.1 + 2.5))]; });
  for (let i = 0; P.length / 3 < count && i < count * 20; i++) {
    const u = randf(i * 1.7) * 2 - 1, a = randf(i * 1.7 + 0.3) * 6.283, rr = Math.pow(randf(i * 1.7 + 0.6), shell);
    const x = Math.sqrt(1 - u * u) * Math.cos(a) * rr, z = Math.sqrt(1 - u * u) * Math.sin(a) * rr, y = u * rr;
    const p = [c[0] + x * R, c[1] + y * Hc * (y > 0 ? flat : 1), c[2] + z * R];
    if (gaps.some(gp => Math.hypot(p[0] - gp[0], p[1] - gp[1], p[2] - gp[2]) < gp[3])) continue;
    P.push(...p);
  }
  return { P };
};
// leaf clusters at the twigs: where, which way the twig points, how big, how it is turned, how far out from the trunk
const leavesCode = ({ input, params: { size, density }, randf, detail }: any) => {
  const G = input(1), Pg = G.P, pa = G.attr('parent'), ps = G.attr('pscale'), nc = G.attr('nchild'), n = G.n;
  const P: number[] = [], dir: number[] = [], sz: number[] = [], roll: number[] = [], reach: number[] = [], height: number[] = [];
  for (let i = 1; i < n; i++) {
    const p = Math.round(pa[i]); if (p < 0) continue;
    const tip = nc[i] === 0, twig = ps[i] < 0.03;
    if (!(tip || (twig && randf(i * 1.3) < density))) continue;
    const d = [Pg[i * 3] - Pg[p * 3], Pg[i * 3 + 1] - Pg[p * 3 + 1], Pg[i * 3 + 2] - Pg[p * 3 + 2]], l = Math.hypot(...d) || 1;
    for (let k = 0; k < (tip ? 2 : 1); k++) {
      P.push(Pg[i * 3] + (randf(i + k * 0.3) - 0.5) * 0.3, Pg[i * 3 + 1] + (randf(i + k * 0.3 + 0.1) - 0.5) * 0.2, Pg[i * 3 + 2] + (randf(i + k * 0.3 + 0.2) - 0.5) * 0.3);
      dir.push(d[0] / l, d[1] / l, d[2] / l); sz.push(size * (0.75 + 0.5 * randf(i * 2.3 + k))); roll.push((randf(i * 3.1 + k) - 0.5) * 1.6);
      reach.push(Math.hypot(Pg[i * 3] - Pg[0], Pg[i * 3 + 2] - Pg[2])); height.push(Pg[i * 3 + 1]);
    }
  }
  detail.leaves = { clusters: P.length / 3 };
  return { P, attribs: { dir: { type: 'f32x3', data: dir }, size: sz, roll, reach, height } };
};
// a fig's aerial roots: from limbs low in the crown, straight down (a little wavering) far past the foot, over the cliff
const rootsCode = ({ input, params: { count, drop }, randf, detail }: any) => {
  const G = input(1), Pg = G.P, ps = G.attr('pscale'), n = G.n, P: number[] = [], polys: number[][] = [], rad: number[] = [];
  const cands: number[] = []; for (let i = 0; i < n; i++) if (ps[i] > 0.03 && ps[i] < 0.12 && Pg[i * 3 + 1] > 2) cands.push(i);
  for (let k = 0; k < Math.min(count, cands.length); k++) {
    const i = cands[Math.floor(randf(k * 7.7) * cands.length)], x0 = Pg[i * 3], y0 = Pg[i * 3 + 1], z0 = Pg[i * 3 + 2], L = y0 + drop * (0.5 + randf(k * 7.7 + 1)), m = Math.ceil(L / 0.5), ids: number[] = [];
    for (let j = 0; j <= m; j++) { const t = j / m; ids.push(P.length / 3); P.push(x0 + 0.12 * Math.sin(t * 9 + k), y0 - t * L, z0 + 0.12 * Math.cos(t * 7 + k)); rad.push(0.02 + 0.025 * (1 - t) + 0.01 * randf(k)); }
    polys.push(ids);
  }
  detail.roots = { count: polys.length };
  return { P, polys, closed: false, attribs: { radius: rad } };
};

// ---- pandanus: a leaning trunk forking into two or three, prop roots splayed round its foot; and its leaves: at every branch
// tip a spiral rosette of long strap leaves arching out and down, folded along the middle
const pandanusCode = ({ params: { h, forks, seed }, randf, detail }: any) => {
  const P: number[] = [], polys: number[][] = [], rad: number[] = [], line = (pts: number[][], r0: number, r1: number) => { const ids: number[] = []; pts.forEach((p, j) => { ids.push(P.length / 3); P.push(...p); rad.push(r0 + (r1 - r0) * j / (pts.length - 1)); }); polys.push(ids); };
  const lean = [0.25 * Math.cos(seed), 0.25 * Math.sin(seed)], fy = h * 0.6, fork = [lean[0] * fy, fy, lean[1] * fy];
  line(Array.from({ length: 8 }, (_, j) => { const t = j / 7; return [lean[0] * fy * t + 0.05 * Math.sin(t * 6), fy * t, lean[1] * fy * t]; }), 0.12, 0.09);
  const tips: number[][] = [];
  for (let k = 0; k < forks; k++) {
    const a = seed + k * 6.283 / forks + 0.4 * randf(k), L = h * 0.45 * (0.8 + 0.4 * randf(k + 0.5)), out = 0.45 + 0.25 * randf(k + 0.7);
    const pts = Array.from({ length: 6 }, (_, j) => { const t = j / 5; return [fork[0] + Math.cos(a) * out * L * t, fork[1] + L * t * (1 - 0.25 * t), fork[2] + Math.sin(a) * out * L * t]; });
    line(pts, 0.085, 0.06); tips.push(pts[5]);
  }
  // prop roots: from the trunk a metre up, splaying to the ground round it
  for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + randf(k + 9), y0 = 0.6 + 0.8 * randf(k + 3), r = 0.5 + 0.5 * randf(k + 4); line(Array.from({ length: 6 }, (_, j) => { const t = j / 5; return [lean[0] * y0 + Math.cos(a) * r * Math.sin(t * Math.PI / 2), y0 * (1 - t) - 0.3 * t, lean[1] * y0 + Math.sin(a) * r * Math.sin(t * Math.PI / 2)]; }), 0.035, 0.03); }
  detail.pandanus = { tips: tips.length }; detail.tips = tips;
  return { P, polys, closed: false, attribs: { radius: rad } };
};
const strapLeaves = (tips: number[][], { count, length, width, droop }: any, randf: any, LP: number[], polys: number[][], along: number[], side: number[], leafId: number[]) => {
  tips.forEach((tp, q) => {
    for (let k = 0; k < count; k++) {
      const a = k * 2.39996 + q, el = 0.95 - 0.9 * (k / count) + 0.15 * (randf(k + q * 50) - 0.5), L = length * (0.6 + 0.5 * Math.min(1, k / (count * 0.4))) * (0.85 + 0.3 * randf(k * 1.3 + q));
      const dx = Math.cos(a), dz = Math.sin(a), b = LP.length / 3, S = 9;
      for (let j = 0; j <= S; j++) {
        const t = j / S, s = L * t, ang = el - droop * t * t * (1.2 - el * 0.4), hx = Math.cos(ang), hy = Math.sin(ang);
        // (accumulate the arc: integrate the direction along the leaf)
        const cx = tp[0] + dx * L * (t * Math.cos(el) * 0.6 + 0.4 * t * hx), cy = tp[1] + L * (t * Math.sin(el) * 0.6 + 0.4 * t * hy) - droop * 0.35 * L * t * t, cz = tp[2] + dz * L * (t * Math.cos(el) * 0.6 + 0.4 * t * hx);
        const w = width * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)) * (1 - 0.6 * t), keel = 0.25 * w;
        for (const e of [-1, 0, 1]) { LP.push(cx - dz * w * e, cy + (e === 0 ? keel : 0), cz + dx * w * e); along.push(t); side.push(e); leafId.push(q * count + k); }
      }
      for (let j = 0; j < S; j++) for (let e = 0; e < 2; e++) { const i0 = b + j * 3 + e; polys.push([i0, i0 + 1, i0 + 4, i0 + 3]); }
    }
  });
};
const pandanusLeavesCode = ({ input, params, randf, detail }: any) => {
  const tips = input(1).geo.detail.tips, LP: number[] = [], polys: number[][] = [], along: number[] = [], side: number[] = [], leafId: number[] = [];
  strapLeaves(tips, params, randf, LP, polys, along, side, leafId);
  detail.leaves = { straps: tips.length * params.count };
  return { P: LP, polys, attribs: { along, side, leaf: leafId } };
};
// ---- the coconut palm: a curved trunk swelling at its foot, and a crown of pinnate fronds (a rachis arching out and down,
// leaflets either side hanging from it)
const palmCode = ({ params: { h, bend, seed }, randf, detail }: any) => {
  const P: number[] = [], polys: number[][] = [], rad: number[] = [], ids: number[] = [], a = seed;
  for (let j = 0; j <= 16; j++) { const t = j / 16; ids.push(P.length / 3); P.push(Math.cos(a) * bend * h * t * t, h * t, Math.sin(a) * bend * h * t * t); rad.push(0.2 - 0.07 * t + 0.08 * Math.exp(-t * 18)); }
  polys.push(ids);
  detail.top = [Math.cos(a) * bend * h, h, Math.sin(a) * bend * h];
  return { P, polys, closed: false, attribs: { radius: rad } };
};
const frondsCode = ({ input, params: { count, length }, randf, detail }: any) => {
  const top = input(1).geo.detail.top, LP: number[] = [], polys: number[][] = [], along: number[] = [], side: number[] = [], leafId: number[] = [];
  for (let k = 0; k < count; k++) {
    const a = k * 2.39996, el = 0.75 - 0.95 * (k / count) + 0.2 * (randf(k) - 0.5), L = length * (0.75 + 0.35 * randf(k + 0.5)), dx = Math.cos(a), dz = Math.sin(a);
    const R = (t: number) => [top[0] + dx * L * t * Math.cos(el), top[1] + L * t * Math.sin(el) - 0.55 * L * t * t, top[2] + dz * L * t * Math.cos(el)];
    const NL = 38;
    for (let j = 2; j < NL; j++) {
      const t = j / NL, c = R(t), c2 = R(t + 0.01), td = [c2[0] - c[0], c2[1] - c[1], c2[2] - c[2]], tl = Math.hypot(...td) || 1;
      const ll = L * 0.2 * Math.sin(Math.PI * Math.min(1, 0.15 + t)) * (1 - 0.4 * t);
      for (const sg of [-1, 1]) {
        // a leaflet: from the rachis out sideways and down, angled forward
        const sx = -dz * sg, sz = dx * sg, b = LP.length / 3, w = 0.022;
        const tip = [c[0] + (sx * 0.8 + td[0] / tl * 0.35) * ll, c[1] - 0.45 * ll, c[2] + (sz * 0.8 + td[2] / tl * 0.35) * ll];
        LP.push(c[0] - td[0] / tl * w, c[1], c[2] - td[2] / tl * w, c[0] + td[0] / tl * w, c[1], c[2] + td[2] / tl * w, tip[0], tip[1], tip[2]);
        along.push(t, t, t); side.push(-1, 1, 0); leafId.push(k, k, k);
        polys.push([b, b + 1, b + 2]);
      }
    }
  }
  detail.leaves = { fronds: count };
  return { P: LP, polys, attribs: { along, side, leaf: leafId } };
};

// ---- where the trees stand: on every island's dome, thinner on the far ones; pandanus, figs and palms along its rim. And
// vines down the islands' sides from the rims.
const placeCode = ({ params: { list, islandSrc, liftSrc, kinds, variants }, noise, fbm, smooth, randf, cellular, detail }: any) => {
  const h = { noise, fbm, smooth, randf, cellular }, radius = new Function('return ' + islandSrc)(), lift = new Function('return ' + liftSrc)();
  const P: number[] = [], kind: number[] = [], variant: number[] = [], scale: number[] = [], yaw: number[] = [], isl: number[] = [];
  const K = Object.fromEntries(kinds.map((k: string, i: number) => [k, i]));
  let id = 0;
  list.forEach(([cx, cz, R, H, seed]: number[], q: number) => {
    const far = Math.hypot(cx + 20, cz - 30), spacing = q === 0 ? 4.2 : far < 220 ? 5 : far < 400 ? 7 : 10, placed: number[][] = [];
    const tries = Math.round(R * R * 6 / (spacing * spacing) * 4);
    for (let k = 0; k < tries; k++) {
      id++;
      const th = randf(id * 1.3) * 6.283, y = H * (0.58 + 0.42 * Math.sqrt(randf(id * 1.3 + 0.5)));
      const r = radius(th, y, R, H, seed, h) - 0.4, x = cx + Math.cos(th) * r, z = cz + Math.sin(th) * r;
      if (r < 0.5 || placed.some(p => Math.hypot(p[0] - x, p[1] - z) < spacing * (0.7 + 0.5 * randf(id + 0.2)))) continue;
      placed.push([x, z]);
      const rim = y < H * 0.7, u = randf(id * 2.9);
      const k2 = rim ? (u < 0.4 ? 'pandanus' : u < 0.6 ? 'fig' : u < 0.72 ? 'palm' : u < 0.76 ? 'snag' : 'broadleaf') : (u < 0.1 ? 'fig' : u < 0.14 ? 'snag' : u < 0.2 ? 'palm' : u < 0.26 ? 'pandanus' : 'broadleaf');
      P.push(x, y + lift(x, z, y, H, seed, h) - 0.3, z); kind.push(K[k2]); variant.push(Math.floor(randf(id * 4.1) * variants[K[k2]])); scale.push((0.8 + 0.4 * randf(id * 5.3)) * (q === 0 ? 1 : R > 12 ? 1.2 : 1)); yaw.push(randf(id * 6.7) * 6.283); isl.push(q);
    }
  });
  const counts: Record<string, number> = {}; for (const k of kind) counts[kinds[k]] = (counts[kinds[k]] ?? 0) + 1;
  detail.trees = { count: kind.length, counts };
  return { P, attribs: { kind: { type: 'i32', data: kind }, variant: { type: 'i32', data: variant }, scale, yaw, island: { type: 'i32', data: isl } } };
};
const vinesCode = ({ params: { list, islandSrc }, noise, fbm, smooth, randf, cellular, detail }: any) => {
  const h = { noise, fbm, smooth, randf, cellular }, radius = new Function('return ' + islandSrc)();
  const P: number[] = [], polys: number[][] = [], rad: number[] = [], leafP: number[] = [], leafDir: number[] = [];
  list.forEach(([cx, cz, R, H, seed]: number[], q: number) => {
    const far = Math.hypot(cx + 20, cz - 30); if (far > 260) return;
    const n = Math.round(R * (q === 0 ? 5 : 2.2));
    for (let k = 0; k < n; k++) {
      const th0 = randf(q * 100 + k * 1.1) * 6.283, top = H * (0.6 + 0.06 * randf(k + q)), bottom = 1.5 + (top - 1.5) * 0.6 * randf(k * 3 + q), ids: number[] = [];
      for (let y = top; y > bottom; y -= 0.4) {
        const th = th0 + 0.02 * Math.sin(y * 0.7 + k), r = radius(th, y, R, H, seed, h) + 0.12 + 0.08 * Math.sin(y * 1.3 + k);
        ids.push(P.length / 3); P.push(cx + Math.cos(th) * r, y, cz + Math.sin(th) * r); rad.push(0.018 + 0.012 * randf(k));
        if (randf(y * 3.3 + k) < 0.55) { leafP.push(cx + Math.cos(th) * (r + 0.05), y, cz + Math.sin(th) * (r + 0.05)); leafDir.push(Math.cos(th), 0.2, Math.sin(th)); }
      }
      if (ids.length > 2) polys.push(ids);
    }
  });
  detail.vines = { count: polys.length, leaves: leafP.length / 3 }; detail.leafP = leafP; detail.leafDir = leafDir;
  return { P, polys, closed: false, attribs: { radius: rad } };
};

export const TREE_KINDS = ['broadleaf', 'fig', 'snag', 'pandanus', 'palm'];
export const TREE_VARIANTS = [4, 2, 2, 3, 2];

export function buildJungle(g: any) { return g.once('jungle', () => {
  const islands = [[P.ISLAND.x, P.ISLAND.z, P.ISLAND.r, P.ISLAND.height, P.ISLAND.seed], ...P.ISLANDS];
  const wood: Record<string, any[]> = {}, leaves: Record<string, any[]> = {}, extra: Record<string, any[]> = {};
  const sides = [0, 3, 0.04, 5, 0.12, 8, 0.25, 10];
  // broadleaf canopy trees, figs and snags: grown by space colonisation
  const grow = (name: string, o: any) => {
    const trunk = g.generate(`${name}_trunk`, { params: { h: o.h, lean: o.lean, seed: o.seed }, code: trunkCode });
    const crown = g.generate(`${name}_crown`, { params: { h: o.h, lean: o.lean, R: o.R, Hc: o.Hc, count: o.count, holes: o.holes, shell: o.shell ?? 0.45, flat: o.flat ?? 0.6 }, seed: o.seed, code: crownCode });
    const grown = g.colonize(`${name}_grown`, [trunk, crown], { step: o.step ?? 0.32, influence: o.influence ?? 2.4, reach: o.reachD ?? 0.7, iterations: 90, tropism: o.tropism ?? 0.03, maxKids: 2, forkGap: 2, forkAngle: 35, wander: 0.4, seed: o.seed });
    const curves = g.treeskeleton(`${name}_curves`, grown, { baseRadius: o.base, minBranchRadius: 0.02, tipRadius: 0.012, sag: o.sag ?? 0.2, sagRadius: 0.05, segmentPerRadius: 4, minSegment: 0.25, maxSegment: 0.6 });
    const graphN = g.treeskeleton(`${name}_graph`, grown, { output: 'graph', baseRadius: o.base, tipRadius: 0.012, sag: o.sag ?? 0.2, sagRadius: 0.05 });
    return { bark: g.sweep(`${name}_bark`, curves, { sides, caps: false }), graph: graphN };
  };
  wood.broadleaf = []; leaves.broadleaf = [];
  [[7, 5.5, 3.6, 3], [9, 6.5, 4.2, 7], [5.5, 4.2, 3, 11], [8, 4.8, 4.6, 15]].forEach(([h, R, Hc, seed], i) => {
    const t = grow(`broad${i}`, { h, R, Hc, seed, lean: [0.06 * Math.cos(seed), 0.06 * Math.sin(seed)], count: 900, holes: 4, base: 0.22 + 0.02 * h });
    wood.broadleaf.push(t.bark); leaves.broadleaf.push(g.generate(`broad${i}_leaves`, [t.graph], { params: { size: 1.1, density: 0.5 }, seed: seed, code: leavesCode }));
  });
  wood.fig = []; leaves.fig = []; extra.figroots = [];
  [[8, 7.5, 4, 21], [6.5, 6, 3.4, 25]].forEach(([h, R, Hc, seed], i) => {
    const t = grow(`fig${i}`, { h, R, Hc, seed, lean: [0.1 * Math.cos(seed), 0.1 * Math.sin(seed)], count: 1100, holes: 3, base: 0.45, flat: 0.45 });
    wood.fig.push(t.bark); leaves.fig.push(g.generate(`fig${i}_leaves`, [t.graph], { params: { size: 1.2, density: 0.6 }, seed: seed, code: leavesCode }));
    extra.figroots.push(g.sweep(`fig${i}_roots`, g.generate(`fig${i}_rootc`, [t.graph], { params: { count: 26, drop: 9 }, seed, code: rootsCode }), { divisions: 4, caps: false }));
  });
  wood.snag = [[6, 2.2, 2, 31], [8, 2.6, 2.4, 33]].map(([h, R, Hc, seed], i) => grow(`snag${i}`, { h, R, Hc, seed, lean: [0.12, 0.05], count: 90, holes: 0, base: 0.2, step: 0.3, sag: 0.12, tropism: 0.08 }).bark);
  // pandanus and palms
  wood.pandanus = []; leaves.pandanus = [];
  [[4.5, 3, 41], [3.6, 2, 43], [5.2, 3, 47]].forEach(([h, forks, seed], i) => {
    const c = g.generate(`pandanus${i}_c`, { params: { h, forks, seed }, seed, code: pandanusCode });
    wood.pandanus.push(g.sweep(`pandanus${i}_bark`, c, { sides: [0, 4, 0.05, 6, 0.09, 8], caps: false }));
    leaves.pandanus.push(g.generate(`pandanus${i}_leaves`, [c], { params: { count: 34, length: 1.5, width: 0.055, droop: 1.3 }, seed, code: pandanusLeavesCode }));
  });
  wood.palm = []; leaves.palm = [];
  [[10, 0.22, 51], [8, 0.32, 53]].forEach(([h, bend, seed], i) => {
    const c = g.generate(`palm${i}_c`, { params: { h, bend, seed }, seed, code: palmCode });
    wood.palm.push(g.sweep(`palm${i}_bark`, c, { divisions: 10, caps: true }));
    leaves.palm.push(g.generate(`palm${i}_fronds`, [c], { params: { count: 16, length: 4 }, seed, code: frondsCode }));
  });
  const place = g.generate('trees', { params: { list: islands, islandSrc: islandRadius.toString(), liftSrc: islandLift.toString(), kinds: TREE_KINDS, variants: TREE_VARIANTS }, seed: 61, code: placeCode });
  const vineCurves = g.generate('vine_curves', { params: { list: islands, islandSrc: islandRadius.toString() }, seed: 63, code: vinesCode });
  const vines = g.sweep('vines', vineCurves, { divisions: 3, caps: false });
  return { wood, leaves, extra, place, vines, vineCurves };
}); }

export default graph('rock-island-jungle', g => {
  const j = buildJungle(g);
  g.output(j.place, j.vines, ...Object.values(j.wood).flat(), ...Object.values(j.leaves).flat(), ...j.extra.figroots);
  g.assert('trees_on_the_islands', j.place, { expect: ['points > 400', 'detail.trees.counts.broadleaf > 150', 'detail.trees.counts.pandanus > 30', 'detail.trees.counts.fig > 20', 'detail.trees.counts.palm > 10', 'detail.trees.counts.snag > 5'], values: ['detail.trees'] });
  g.assert('broadleaf_crowns_have_leaves', j.leaves.broadleaf[0], { expect: ['detail.leaves.clusters > 200', 'bbox.size.x > 6'], values: ['detail.leaves', 'bbox.size'] });
  g.assert('figs_have_aerial_roots', j.extra.figroots[0], { expect: ['points > 100', 'bbox.size.y > 8'], values: ['points', 'bbox.size'] });
  g.assert('pandanus_rosettes', j.leaves.pandanus[0], { expect: ['detail.leaves.straps >= 60', 'bbox.size.x > 2'], values: ['detail.leaves', 'bbox.size'] });
  g.assert('vines_hang_down_the_sides', j.vineCurves, { expect: ['detail.vines.count > 80', 'bbox.size.y > 10'], values: ['detail.vines', 'bbox.size'] });
});
