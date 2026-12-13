// The big animals' ways round the reef, as plain numbers (no three.js): the same in the page (web/src/animals.js) and in the
// tools that clear and check them (tools/animalroutes.mjs). Each route a closed Catmull-Rom loop through waypoints, moved
// along at a speed; the hovering animals a home they drift round.
//
// The waypoints planned here are rough (a few metres out from the wall at depth, a metre over the sand). Before the page
// uses them, tools/animalroutes.mjs clears them for the whole body of each animal, not only its middle: the loop sampled
// densely, each sample pushed out until every point of the body posed there (head, tail, fin and wing tips) stands a
// body-length-scaled distance from the rock and the bottom as they are drawn, the line relaxed between pushes so it stays
// smooth; written to data/routes.json. The page then follows those, and never pushes an animal out of rock as it goes (that
// pushing was a snap, and kept only the middle clear).

const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
// a closed path through points: position at u in [0, n), each segment's length, the whole length
export function loop(pts) {
  const n = pts.length, at = u => { const i = Math.floor(u), t = u - i, k = j => pts[((j % n) + n) % n]; return [0, 1, 2].map(c => cr(k(i - 1)[c], k(i)[c], k(i + 1)[c], k(i + 2)[c], t)); };
  let L = 0; const seg = []; for (let i = 0; i < n; i++) { let l = 0, a = at(i); for (let s = 1; s <= 20; s++) { const b = at(i + s / 20); l += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); a = b; } seg.push(l); L += l; }
  return { at, n, seg, L };
}

// how far each animal keeps its whole body from the rock and the bottom: a share of its length, and a little more
export const clearanceOf = length => 0.3 * length + 0.25;

// The routes as planned. sdf: { distanceAt(x, y, z) } (the baked distance field), ground(x, z): the bottom's height,
// current: [x, z]. Returns name -> { kind, preset, length, pts (or null: it hovers), speed, startFrac? (where on its loop it
// starts, 0..1), behave? }
export function animalRoutes({ sdf, ground, current = [1, 0] }) {
  // waypoints: off the wall's face at depth, round the corner, over the plateau
  const wall = (x, y, z, out = 4) => { let zz = z; while (sdf.distanceAt(x, y, zz) < out && zz < 160) zz += 0.5; return [x, y, zz]; };
  const corner = (x, y, z, out = 4) => { let xx = x; while (sdf.distanceAt(xx, y, z) < out && xx < 200) xx += 0.5; return [xx, y, z]; };
  const over = (x, z, h) => [x, ground(x, z) + h, z];
  const R = {};
  // grey reef sharks: four on the wall's patrol, spaced round it; a whitetip on the plateau
  const patrol = [wall(-40, -18, 60), wall(-10, -20, 58), wall(20, -16, 58), wall(52, -19, 62), corner(90, -17, 82), corner(108, -19, 100), [96, -14, 70], wall(40, -15, 64), wall(0, -22, 60)];
  for (let k = 0; k < 4; k++) R[`shark${k}`] = { kind: 'shark', preset: 'grey-reef-shark', length: 1.6 + k * 0.12, pts: patrol, speed: 1.1 + k * 0.08, startFrac: k * 2.2 / patrol.length };
  R.whitetip = { kind: 'whitetip', preset: 'whitetip', length: 1.4, pts: [corner(86, -14.5, 60, 2), corner(100, -15, 44, 2.5), [88, -13.5, 40], [80, -14, 52]], speed: 0.7 };
  // the manta: high over the corner, gliding round in a wide loop, through the light
  R.manta = { kind: 'manta', preset: 'manta', length: 3.2, pts: [[70, -6, 86], [95, -5, 96], [116, -7, 84], [110, -8, 62], [88, -6, 58], [72, -7, 70]], speed: 1.3 };
  // the hawksbill along the crest, low over the coral; the Napoleon wrasse cruising the top of the wall
  R.turtle = { kind: 'turtle', preset: 'hawksbill', length: 0.85, pts: [[-36, -2.6, 46], [-24, -2.4, 51], [-10, -2.8, 50], [-2, -2.6, 44], [-14, -2.2, 40], [-28, -2.4, 40]], speed: 0.35 };
  R.napoleon = { kind: 'napoleon', preset: 'napoleon', length: 1.5, pts: [[-44, -6, 68], [-20, -7, 70], [6, -6, 68], [20, -8, 70], [-4, -9, 72], [-30, -8, 71]], speed: 0.45 };
  // a giant grouper hovering at the head of the groove the dive goes down, by a coral head
  R.grouper = { kind: 'grouper', preset: 'giant-grouper', length: 2.0, pts: null, speed: 0, behave: { type: 'hover', home: over(-27.2, 39.5, 1.1), yaw: -0.6, drift: 0.25, every: 14, shy: 3 } };
  // a great barracuda hanging all but still in the blue off the wall, nose into the current
  const cl = Math.hypot(current[0], current[1]) || 1;
  R.barracuda = { kind: 'barracuda', preset: 'great-barracuda', length: 1.6, pts: null, speed: 0, behave: { type: 'hover', home: [-6, -8, 79], yaw: Math.atan2(-current[1] / cl, -current[0] / cl), drift: 0.5, every: 25, still: true } };
  // a giant trevally hunting along the wall's top, in bursts
  R.trevally = { kind: 'trevally', preset: 'giant-trevally', length: 1.25, pts: [wall(-50, -8, 60, 3), wall(-20, -10, 60, 3), wall(10, -7, 60, 3), wall(45, -11, 62, 3), wall(60, -9, 64, 6), wall(25, -12, 64, 6), wall(-10, -9, 63, 6), wall(-40, -11, 63, 5)], speed: 1.4, behave: { type: 'burst' } };
  // bumphead parrotfish: a small herd grazing across the terrace near the start, dipping to bite the rock
  const herd = [over(-42, 12, 0.9), over(-30, 4, 0.9), over(-12, 8, 0.9), over(-4, 20, 0.9), over(-16, 25, 0.9), over(-34, 22, 0.9)];
  for (let k = 0; k < 5; k++) R[`bumphead${k}`] = { kind: 'bumphead', preset: 'bumphead', length: 1.0 + 0.12 * (k % 3), pts: herd.map(([x, y, z]) => [x + (k % 2 ? 1.4 : -1.2) + k * 0.3, y + 0.15 * k, z + (k - 2) * 1.1]), speed: 0.32, startFrac: k * 0.01, behave: { type: 'graze' } };
  // a giant moray in a crevice in the groove's wall, its head out (it lives in the rock: not cleared)
  { let x = -24.5; const y = ground(-24.5, 44.5) + 1.2, z = 44.5; while (ground(x, z) < y && x < -18) x += 0.05;
    const gx = (ground(x + 0.3, z) - ground(x - 0.3, z)) / 0.6, gz = (ground(x, z + 0.3) - ground(x, z - 0.3)) / 0.6, nl = Math.hypot(-gx, 0.25, -gz), n = [-gx / nl, 0.25 / nl, -gz / nl], L = 1.8;
    R.moray = { kind: 'moray', preset: 'moray', length: L, pts: null, speed: 0, inRock: true, behave: { type: 'moray', home: [x - n[0] * 0.12 * L, y, z - n[2] * 0.12 * L], dir: n } }; }
  // a spotted eagle ray gliding low over the sand on the terraces
  R.eagle = { kind: 'eagle', preset: 'eagle-ray', length: 1.4, pts: [over(-46, 10, 1.0), over(-30, 1, 1.1), over(-10, 5, 1.0), over(2, 16, 1.1), over(-12, 24, 1.0), over(-32, 21, 1.0)], speed: 0.9 };
  return R;
}

// the cleared routes (data/routes.json, from tools/animalroutes.mjs) in place of the planned ones, where there are any
export function useCleared(R, cleared) {
  if (!cleared?.routes) return R;
  for (const [name, r] of Object.entries(R)) { const c = cleared.routes[name]; if (c?.pts && r.pts) r.pts = c.pts; if (c?.home && r.behave) r.behave = { ...r.behave, home: c.home }; }
  return R;
}
