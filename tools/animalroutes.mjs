// usage: node tools/animalroutes.mjs [--check] [--json]  — the big animals' routes kept clear of the rock for their whole bodies.
// For each animal on a route (web/src/routes.js): its body's points (Daedala's creature, as the page builds it, scaled to its
// length: the extremes, the fin and wing tips, and a spread of the rest), posed along the route as the page poses it (along the
// path's direction, level, a grazer pitched down to bite as well), measured against the rock and the bottom as drawn
// (tools/rock.mjs: the wall's face, the rock pieces, the islands, the bottom).
//   Check: every pose every 25 cm round each loop, and the hovering animals at every point of their drift round home, turned
//   every way they turn: the body points inside rock (want none), the least clearance, and where.
//   Clear (without --check): the loop sampled every half metre; each sample pushed out along the way out of the rock until
//   every body point stands clearanceOf(length) away (a share of the length), the line relaxed between pushes so it bends
//   smoothly round; the hovering animals' homes moved out likewise; written to web/public/data/routes.json for the page.
// Prints the check before and after. The moray lives in a crevice in the rock: left as it is, not counted. --only a,b clears
// just those animals again and keeps the others' routes.
import { writeFileSync, readFileSync } from 'node:fs';
import { loadReef } from './rock.mjs';
import { animalRoutes, useCleared, loop, clearanceOf } from '../web/src/routes.js';
import { createSdf } from 'daedala/solvers/sdf';
import { buildCreature } from 'daedala/solvers/creature';
import { recordOutput } from 'daedala';

const args = process.argv.slice(2), CHECK_ONLY = args.includes('--check'), ONLY = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
const D = new URL('../web/public/data/', import.meta.url).pathname;
const reef = loadReef(D), M = reef.M, sp = reef.pack('sdf');
const sdf = createSdf({ data: sp.sdf, dims: M.sdf.dims, origin: M.sdf.origin, dx: M.sdf.dx });
const planned = () => animalRoutes({ sdf, ground: reef.ground, current: M.plan.CURRENT.dir });

// body points: the creature's own vertices (x along it, y up, z across), scaled to its length; the extremes and a spread
const bodies = {};
const bodyOf = (preset, length) => (bodies[`${preset}|${length}`] ??= (() => {
  const P = buildCreature({ preset, detail: 2 }).P, n = P.length / 3, pick = new Set();
  for (let c = 0; c < 3; c++) { let lo = 0, hi = 0; for (let i = 0; i < n; i++) { if (P[i * 3 + c] < P[lo * 3 + c]) lo = i; if (P[i * 3 + c] > P[hi * 3 + c]) hi = i; } pick.add(lo); pick.add(hi); }
  const stride = Math.max(1, Math.floor(n / 90)); for (let i = 0; i < n; i += stride) pick.add(i);
  const pts = [...pick].map(i => [P[i * 3] * length, P[i * 3 + 1] * length, P[i * 3 + 2] * length]);
  // (a few for clearing: the extremes, and the points farthest out along the body every tenth of its length)
  const ex = [...pick].slice(0, 6).map(i => [P[i * 3] * length, P[i * 3 + 1] * length, P[i * 3 + 2] * length]);
  let reach = 0; for (const p of pts) reach = Math.max(reach, Math.hypot(...p));
  return { pts, few: [...ex, ...pts.filter((_, k) => k % 6 === 0)], reach };
})());
// a pose: the body's frame from a heading (level; pitched about its own z for a grazer's bite)
const pose = (p, h, pitch = 0) => {
  const hl = Math.hypot(h[0], h[1], h[2]) || 1, X = h.map(v => v / hl), Zr = [X[1] * 0 - X[2] * 1, X[2] * 0 - X[0] * 0, X[0] * 1 - X[1] * 0], zl = Math.hypot(...Zr) || 1, Z = Zr.map(v => v / zl);
  const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]], c = Math.cos(pitch), s = Math.sin(pitch);
  return b => { const bx = b[0] * c - b[1] * s, by = b[0] * s + b[1] * c; return [p[0] + X[0] * bx + Y[0] * by + Z[0] * b[2], p[1] + X[1] * bx + Y[1] * by + Z[1] * b[2], p[2] + X[2] * bx + Y[2] * by + Z[2] * b[2]]; };
};
// the poses an animal takes: along its route every step, or round its home
const posesOf = (r, step = 0.25) => {
  const out = [];
  if (r.pts) {
    const path = loop(r.pts), pitches = r.behave?.type === 'graze' ? [0, -0.45] : [0];
    for (let i = 0; i < path.n; i++) { const k = Math.max(2, Math.ceil(path.seg[i] / step)); for (let j = 0; j < k; j++) { const u = i + j / k, p = path.at(u), q = path.at(u + 0.02); for (const pt of pitches) out.push([p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], pt, u]); } }
  } else if (r.behave && r.behave.type !== 'moray') {
    const h = r.behave.home, d = r.behave.drift ?? 0.25;
    for (let a = 0; a < 12; a++) for (const [ox, oy, oz] of [[0, 0, 0], [d, 0, 0], [-d, 0, 0], [0, d * 0.3, 0], [0, -d * 0.3, 0], [0, 0, d], [0, 0, -d]]) { const yaw = a / 12 * 2 * Math.PI; out.push([[h[0] + ox, h[1] + oy, h[2] + oz], [Math.cos(yaw), 0, Math.sin(yaw)], 0, a]); }
  }
  return out;
};

// (the simple alternative, as a baseline for the cleared routes: the route's point, its middle pushed out of the distance
// field when nearer than 0.6 of its length, the heading still the route's)
const oldPush = (p, L) => { const d = sdf.distanceAt(...p); if (d >= L * 0.6) return p; const n = sdf.normalAt(...p); return p.map((v, c) => v + n[c] * (L * 0.6 - d)); };
function check(R, label, { pushed = false } = {}) {
  const report = {};
  // (the rock near everything the animals reach)
  const pts = []; for (const r of Object.values(R)) for (const [p] of posesOf(r, 1)) pts.push(p);
  const rk = reef.rock(pts, 6, 2);
  let inside = 0, poses = 0;
  for (const [name, r] of Object.entries(R)) {
    if (r.inRock) continue;
    const body = bodyOf(r.preset, r.length), want = clearanceOf(r.length);
    let bad = 0, least = Infinity, where = null, tooNear = 0;
    for (let [p, h, pitch] of posesOf(r)) {
      poses++;
      if (pushed && r.pts) p = oldPush(p, r.length);
      const c = rk.at(...p, body.reach + want + 0.5); if (c.d > body.reach + want + 0.2) { least = Math.min(least, c.d - body.reach); continue; }
      const P = pose(p, h, pitch); let near = false;
      for (const b of body.pts) { const q = P(b), s = rk.at(...q); if (s.d < 0) bad++; if (s.d < want) near = true; if (s.d < least) { least = s.d; where = [...q.map(v => +v.toFixed(2)), s.what]; } }
      if (near) tooNear++;
    }
    inside += bad;
    report[name] = { bodyPointsInside: bad, least: +least.toFixed(3), want: +want.toFixed(2), posesNearer: tooNear, where };
  }
  return { label, bodyPointsInside: inside, poses, animals: report };
}

function clear(R) {
  const out = {};
  for (const [name, r] of Object.entries(R)) {
    if (r.inRock) continue;
    const body = bodyOf(r.preset, r.length), want = clearanceOf(r.length);
    if (!r.pts) {
      // a hovering animal: its home moved out until every pose round it is clear
      const home = r.behave.home.slice(), probe = () => posesOf({ ...r, behave: { ...r.behave, home } });
      const rk = reef.rock(probe().map(x => x[0]), body.reach + want + 3, want + 0.6);
      for (let it = 0; it < 60; it++) {
        const push = [0, 0, 0]; let worst = 0;
        for (const [p, h, pitch] of probe()) { const P = pose(p, h, pitch); for (const b of body.few) { const s = rk.at(...P(b)); if (want - s.d > worst) { worst = want - s.d; push[0] = s.n[0]; push[1] = s.n[1]; push[2] = s.n[2]; } } }
        if (worst <= 0) break;
        for (let c = 0; c < 3; c++) home[c] += push[c] * Math.min(worst, 0.2);
      }
      out[name] = { home: home.map(v => +v.toFixed(3)) };
      continue;
    }
    // the loop every half metre
    const path = loop(r.pts), S = [];
    for (let i = 0; i < path.n; i++) { const k = Math.max(2, Math.ceil(path.seg[i] / 0.5)); for (let j = 0; j < k; j++) S.push(path.at(i + j / k)); }
    const n = S.length, rk = reef.rock(S, body.reach + want + 3, want + 0.6);
    const head = i => { const a = S[(i - 1 + n) % n], b = S[(i + 1) % n]; return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
    // pushed out and relaxed in turns, the relaxing easing off as it goes; then pushed only, a few times, so it ends clear
    const pitches = r.behave?.type === 'graze' ? [0, -0.45] : [0];
    for (let it = 0; it < 170; it++) {
      let moved = 0;
      const relax = it < 150 ? 0.25 * (1 - it / 170) : 0;
      for (let i = 0; i < n; i++) {
        const c = rk.at(...S[i], body.reach + want + 0.6); if (c.d > body.reach + want + 0.3) continue;
        const push = [0, 0, 0];
        for (const pitch of pitches) {
          const P = pose(S[i], head(i), pitch);
          for (const b of body.few) { const s = rk.at(...P(b)); if (s.d < want) for (let q = 0; q < 3; q++) push[q] = Math.abs(s.n[q] * (want - s.d)) > Math.abs(push[q]) ? s.n[q] * (want - s.d) : push[q]; }
        }
        const pl = Math.hypot(...push); if (pl < 1e-4) continue;
        const k = Math.min(1, 0.4 / pl) * 0.8; for (let q = 0; q < 3; q++) S[i][q] += push[q] * k; moved++;
      }
      // relaxed: each sample a little toward its neighbours' middle (smooth, no kinks where it was pushed)
      if (relax > 0) for (let pass = 0; pass < 2; pass++) { const T = S.map((p, i) => { const a = S[(i - 1 + n) % n], b = S[(i + 1) % n]; return p.map((v, q) => v + relax * (a[q] + b[q] - 2 * v)); }); for (let i = 0; i < n; i++) S[i] = T[i]; }
      if (!moved && it > 10) break;
    }
    // back to waypoints evenly spaced along it, every half metre (the page's Catmull-Rom loop through them moves at an even
    // speed only if its points are even: uneven ones made it surge and check), eased a little, then pushed clear once more
    const cum = [0]; for (let i = 1; i <= n; i++) { const a = S[i - 1], b = S[i % n]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
    const L = cum[n], m = Math.max(12, Math.round(L / 0.5)), W = [];
    for (let k = 0, i = 0; k < m; k++) { const t = k / m * L; while (cum[i + 1] < t) i++; const f = (t - cum[i]) / Math.max(cum[i + 1] - cum[i], 1e-9), a = S[i], b = S[(i + 1) % n]; W.push(a.map((v, c) => v + (b[c] - v) * f)); }
    for (let pass = 0; pass < 3; pass++) { const T = W.map((p, i) => { const a = W[(i - 1 + m) % m], b = W[(i + 1) % m]; return p.map((v, q) => v + 0.2 * (a[q] + b[q] - 2 * v)); }); for (let i = 0; i < m; i++) W[i] = T[i]; }
    const headW = i => { const a = W[(i - 1 + m) % m], b = W[(i + 1) % m]; return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
    for (let it = 0; it < 80; it++) {
      let moved = 0;
      for (let i = 0; i < m; i++) {
        const c = rk.at(...W[i], body.reach + want + 0.6); if (c.d > body.reach + want + 0.3) continue;
        const push = [0, 0, 0];
        for (const pitch of pitches) { const P = pose(W[i], headW(i), pitch); for (const b of body.few) { const s2 = rk.at(...P(b)); if (s2.d < want * 0.9) for (let q = 0; q < 3; q++) push[q] = Math.abs(s2.n[q] * (want * 0.9 - s2.d)) > Math.abs(push[q]) ? s2.n[q] * (want * 0.9 - s2.d) : push[q]; } }
        const pl = Math.hypot(...push); if (pl < 1e-4) continue;
        const k = Math.min(1, 0.05 / pl); for (let q = 0; q < 3; q++) W[i][q] += push[q] * k; moved++;
      }
      // (a touch of easing between pushes, so a pushed point does not stand out as a kink)
      { const T = W.map((p, i) => { const a = W[(i - 1 + m) % m], b = W[(i + 1) % m]; return p.map((v, q) => v + 0.12 * (a[q] + b[q] - 2 * v)); }); for (let i = 0; i < m; i++) W[i] = T[i]; }
      if (!moved) break;
    }
    out[name] = { pts: W.map(p => p.map(v => +v.toFixed(3))) };
  }
  return out;
}

const before = check(planned(), 'baseline (planned routes, the middle pushed out of the distance field)', { pushed: true });
let after = null;
if (!CHECK_ONLY) {
  // (--only a,b: those cleared again, the rest kept from routes.json)
  let kept = {}; if (ONLY) { try { kept = JSON.parse(readFileSync(D + 'routes.json', 'utf8')).routes ?? {}; } catch {} }
  const subset = R => (ONLY ? Object.fromEntries(Object.entries(R).filter(([k]) => ONLY.has(k))) : R);
  const routes = { ...kept, ...clear(subset(planned())) };
  // (cleared twice over: once more from the cleared routes, which the relaxing may have drawn back in places)
  const again = clear(subset(useCleared(planned(), { routes })));
  for (const [k, v] of Object.entries(again)) routes[k] = v;
  after = check(useCleared(planned(), { routes }), 'cleared');
  writeFileSync(D + 'routes.json', JSON.stringify({ made: 'tools/animalroutes.mjs', clearance: 'clearanceOf(length) = 0.3 length + 0.25 m, every body point', routes, check: { bodyPointsInside: after.bodyPointsInside, animals: Object.fromEntries(Object.entries(after.animals).map(([k, v]) => [k, { least: v.least, want: v.want }])) } }));
  recordOutput(D + 'routes.json', [], { note: 'the big animals\' routes cleared for their whole bodies: tools/animalroutes.mjs, not a graph' });
} else {
  let cleared = null; try { cleared = JSON.parse((await import('node:fs')).readFileSync(D + 'routes.json', 'utf8')); } catch {}
  if (cleared) after = check(useCleared(planned(), cleared), 'cleared (routes.json)');
}
const brief = c => c && ({ label: c.label, bodyPointsInside: c.bodyPointsInside, poses: c.poses, animals: Object.fromEntries(Object.entries(c.animals).map(([k, v]) => [k, `${v.bodyPointsInside} inside, least ${v.least} m (want ${v.want}), ${v.posesNearer} poses nearer${v.where ? ' at ' + v.where.join(',') : ''}`])) });
console.log(args.includes('--json') ? JSON.stringify({ before, after }) : JSON.stringify({ before: brief(before), after: brief(after) }, null, 1));
process.exit(after && after.bodyPointsInside > 0 ? 1 : 0);
