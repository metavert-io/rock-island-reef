// Fish, live on Daedala's boids: clouds of anthias hanging off the wall facing into the current, and clownfish nestled in
// their anemones. Each fish drawn straight from the solver's buffers on the GPU (no copies back): turned along its swimming
// direction, banking as it turns, its body flexing in a wave that runs to the tail with each beat.
import * as THREE from 'three/webgpu';
import { createBoids } from 'daedala/solvers/boids';
import { createSdf } from 'daedala/solvers/sdf';
import { buildCreature, swimNode } from 'daedala/solvers/creature';
import { attribute, instanceIndex, positionGeometry, normalGeometry, cameraPosition, uniformArray, vec2, vec3, vec4, float, length, uniform, normalize, cross, mix, sin, cos, clamp, smoothstep, hash, abs, select, transformNormalToView, int, uint, max, min, pow, step, fract, dot, exp, varying, mx_noise_float, screenCoordinate } from 'three/tsl';
import { fishScales, finRays, fishEye, gillLines, softEdge } from 'daedala/nodes/fish';
import { bump } from './detail.js';

// a body from Daedala's creature presets at a make (0 a school's, 1 near, 2 a hero's): positions, normals, and where each point
// lies on the body, packed in three vec4s (a mesh may have only eight vertex buffers): fa (spine, side, fin, edge), fb (pivot,
// ray), fc (girth, gill, around)
function bodyGeometry(preset, shape = {}, detail = 0) {
  const c = buildCreature({ preset, ...shape, detail }), n = c.P.length / 3, geo = new THREE.BufferGeometry();
  const fa = new Float32Array(n * 4), fb = new Float32Array(n * 4), fc = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    fa[i * 4] = c.spine[i]; fa[i * 4 + 1] = c.side[i]; fa[i * 4 + 2] = c.fin[i]; fa[i * 4 + 3] = c.edge[i];
    fb[i * 4] = c.pivot[i * 3]; fb[i * 4 + 1] = c.pivot[i * 3 + 1]; fb[i * 4 + 2] = c.pivot[i * 3 + 2]; fb[i * 4 + 3] = c.ray[i];
    fc[i * 4] = c.girth[i]; fc[i * 4 + 1] = c.gill[i]; fc[i * 4 + 2] = c.around[i];
  }
  geo.setAttribute('position', new THREE.BufferAttribute(c.P, 3));
  for (const [k, a] of Object.entries({ fa, fb, fc })) geo.setAttribute(k, new THREE.BufferAttribute(a, 4));
  geo.setIndex(new THREE.BufferAttribute(c.index, 1)); geo.computeVertexNormals();
  geo.userData = { mode: c.mode, eye: c.eye, gill: c.gillAt, rays: c.rays, detail };
  // (near: the same points, split into the solid part and the fins, to draw the fins translucent)
  if (detail >= 1) {
    const solid = [], fins = [], isFin = i => c.fin[i] > 0.5 && c.fin[i] < 8.5;
    for (let t = 0; t < c.index.length; t += 3) (isFin(c.index[t]) ? fins : solid).push(c.index[t], c.index[t + 1], c.index[t + 2]);
    geo.userData.parts = Object.fromEntries([['solid', solid], ['fins', fins]].map(([k, list]) => { const g = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(list), 1)); g.userData = geo.userData; return [k, g]; }));
  }
  return geo;
}

export function createFish(renderer, manifest, packs, life, { U, current, heroes = [] }) {
  const sd = manifest.sdf, sdf = createSdf({ data: packs.sdf.sdf, dims: sd.dims, origin: sd.origin, dx: sd.dx });
  const cur = new THREE.Vector3(current[0], 0, current[1]).normalize(), flowU = uniform(new THREE.Vector3().copy(cur).multiplyScalar(0.25));
  // (the water's flow: the plain current until useFlow() hands it the simulated one, before the first frame compiles)
  let flowFn = () => flowU;
  const rnd = (s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(7);
  const species = [], positions = [];
  // anthias: clouds off the wall's face, each round a home a few metres out
  // (each home put three metres out from the wall's face at its depth: walked out from the reef's edge until the rock is that far)
  const homes = [[-28, -9, 55], [-8, -13, 55], [14, -8, 55], [72, -18, 70]].map(([x, y, z]) => { while (sdf.distanceAt(x, y, z) < 3 && z < 120) z += 0.25; return [x, y, z]; });
  const anthias = { maxSpeed: 0.9, minSpeed: 0.05, cruise: 0.22, speedRate: 1.2, maxForce: 2.2, radius: 0.9, separation: 0.22, align: 0.6, cohere: 0.35, goalWeight: 0.9, goalRadius: 3.2, avoid: 0.7, avoidWeight: 5, lookahead: 1.2, drift: 0.35, wander: 0.55, beat: 7, idleBeat: 3, ceiling: -2.5, fleeRadius: 4, flee: 3 };
  for (const [hx, hy, hz] of homes) {
    const n = 650;
    species.push({ ...anthias, count: n, goal: [hx, hy, hz] });
    for (let i = 0; i < n; i++) positions.push(hx + (rnd() - 0.5) * 5, hy + (rnd() - 0.5) * 4, hz + (rnd() - 0.5) * 3 + 1.5);
  }
  const nAnthias = positions.length / 3;
  // clownfish: in each hero anemone a pair (the bigger the female) nestling in the tentacles, darting out a little and back;
  // their juveniles (below, a group of their own) tucked in deeper. In the other anemones nearest the dive, a pair or three.
  const pl = packs.placed, kinds = manifest.life.kinds, aKind = kinds.indexOf('anemone'), homesA = [];
  for (let i = 0; i < pl.kind.length; i++) if (pl.kind[i] === aKind) homesA.push([pl.P[i * 3], pl.P[i * 3 + 1] + 0.14 * pl.scale[i], pl.P[i * 3 + 2], pl.scale[i]]);
  homesA.sort((a, b) => Math.hypot(a[0] + 20, a[2] - 25) - Math.hypot(b[0] + 20, b[2] - 25));
  const clown = { maxSpeed: 0.45, minSpeed: 0.02, cruise: 0.1, speedRate: 1.5, maxForce: 2.2, radius: 0.5, separation: 0.09, align: 0.2, cohere: 0.2, avoid: 0.02, avoidWeight: 1, lookahead: 0.2, drift: 0, wander: 0.6, beat: 9, idleBeat: 4.5 };
  const heroSpecies = []; let clownT = 0;
  for (const a of heroes) {
    const top = a.y + 0.14 * a.size;
    heroSpecies.push({ k: species.length, spot: a, top });
    species.push({ ...clown, count: 2, goal: [a.x, top - 0.015, a.z], goalWeight: 1.6, goalRadius: 0.14 * a.size, floor: top - 0.07, ceiling: top + 0.45 });
    for (let k = 0; k < 2; k++) positions.push(a.x + (rnd() - 0.5) * 0.2, top + 0.08, a.z + (rnd() - 0.5) * 0.2);
  }
  for (const [ax, ay, az, sc] of homesA.slice(0, 10)) {
    const n = 2 + Math.floor(rnd() * 2);
    species.push({ ...clown, count: n, maxSpeed: 0.35, goal: [ax, ay + 0.05, az], goalWeight: 1.4, goalRadius: 0.1 * sc, wander: 0.35, floor: ay - 0.02, ceiling: ay + 0.35 });
    for (let k = 0; k < n; k++) positions.push(ax + (rnd() - 0.5) * 0.2, ay + 0.1, az + (rnd() - 0.5) * 0.2);
  }
  // reef fish on the flat: blue-green chromis hovering over the staghorn thickets, damsels round the heads, wrasses cruising
  // the bottom, butterflyfish in pairs, parrotfish grazing the rock
  const groups = [];
  const startGroup = (name) => { const g = { name, start: positions.length / 3 }; groups.push(g); return g; };
  const near = (k, n, x0, z0, rad) => { const out = []; for (let i = 0; i < pl.kind.length && out.length < n * 8; i++) if (pl.kind[i] === k && Math.hypot(pl.P[i * 3] - x0, pl.P[i * 3 + 2] - z0) < rad) out.push([pl.P[i * 3], pl.P[i * 3 + 1], pl.P[i * 3 + 2]]); out.sort(() => rnd() - 0.5); return out.slice(0, n); };
  const stag = kinds.indexOf('staghorn'), dome = kinds.indexOf('dome'), brain = kinds.indexOf('brain');
  let g = startGroup('clownjuv');
  for (const a of heroes) { const top = a.y + 0.12 * a.size, n = 1 + Math.floor(rnd() * 2); species.push({ ...clown, count: n, maxSpeed: 0.25, wander: 0.4, goal: [a.x, top + 0.02, a.z], goalWeight: 1.8, goalRadius: 0.08 * a.size, floor: top - 0.05, ceiling: top + 0.2 }); for (let k = 0; k < n; k++) positions.push(a.x + (rnd() - 0.5) * 0.1, top + 0.03, a.z + (rnd() - 0.5) * 0.1); }
  g.end = positions.length / 3;
  const reefFish = { minSpeed: 0.02, speedRate: 1.2, avoid: 0.25, avoidWeight: 4, lookahead: 0.6, ceiling: -0.6 };
  g = startGroup('chromis');
  // (clouds of chromis right where the dive passes over the flat, as well as over thickets round about)
  for (const [x, z] of [[-19, 28], [-15, 33], [-18, 39], [-22, 45], [-27, 53], [-11, 40], [-24, 34]]) { const y = -1.6 - rnd() * 0.6, n = 70; species.push({ ...reefFish, count: n, maxSpeed: 0.6, cruise: 0.14, maxForce: 2, radius: 0.6, separation: 0.14, align: 1.1, cohere: 0.45, goal: [x, y, z], goalWeight: 0.8, goalRadius: 1.8, drift: 0.3, wander: 0.7, beat: 9, idleBeat: 4 }); for (let k = 0; k < n; k++) positions.push(x + (rnd() - 0.5) * 1.5, y + rnd() * 0.5, z + (rnd() - 0.5) * 1.5); }
  for (const [x, y, z] of near(stag, 10, -18, 38, 30)) { const n = 40; species.push({ ...reefFish, count: n, maxSpeed: 0.6, cruise: 0.12, maxForce: 2, radius: 0.5, separation: 0.1, align: 0.5, cohere: 0.4, goal: [x, y + 0.6, z], goalWeight: 1.2, goalRadius: 0.5, drift: 0.3, wander: 0.4, beat: 9, idleBeat: 4 }); for (let k = 0; k < n; k++) positions.push(x + (rnd() - 0.5), y + 0.6 + rnd() * 0.4, z + (rnd() - 0.5)); }
  g.end = positions.length / 3;
  g = startGroup('damsel');
  for (const [x, y, z] of near(dome, 14, -18, 36, 30)) { const n = 6 + Math.floor(rnd() * 6); species.push({ ...reefFish, count: n, maxSpeed: 0.7, cruise: 0.15, maxForce: 2.2, radius: 0.6, separation: 0.15, align: 0.2, cohere: 0.3, goal: [x, y + 0.35, z], goalWeight: 1, goalRadius: 0.6, drift: 0.2, wander: 0.6, beat: 9, idleBeat: 4 }); for (let k = 0; k < n; k++) positions.push(x + (rnd() - 0.5), y + 0.4, z + (rnd() - 0.5)); }
  g.end = positions.length / 3;
  g = startGroup('butterfly');
  for (const [x, y, z] of near(brain, 10, -15, 40, 32)) { species.push({ ...reefFish, count: 2, maxSpeed: 0.5, cruise: 0.18, maxForce: 1.5, radius: 1.2, separation: 0.2, align: 0.8, cohere: 0.9, goal: [x, y + 0.4, z], goalWeight: 0.5, goalRadius: 2.5, drift: 0.1, wander: 0.5, beat: 6, idleBeat: 3 }); for (let k = 0; k < 2; k++) positions.push(x + (rnd() - 0.5) * 0.5, y + 0.5, z + (rnd() - 0.5) * 0.5); }
  g.end = positions.length / 3;
  g = startGroup('wrasse');
  for (let k = 0; k < 16; k++) { const x = -30 + rnd() * 30, z = 22 + rnd() * 30; species.push({ ...reefFish, count: 1, maxSpeed: 1.4, cruise: 0.55, maxForce: 2.5, radius: 1, separation: 0.3, align: 0, cohere: 0, goal: [x, -1.8, z], goalWeight: 0.35, goalRadius: 7, drift: 0.1, wander: 1.4, beat: 5, idleBeat: 2, floor: -4.5, ceiling: -0.8 }); positions.push(x, -1.6, z); }
  g.end = positions.length / 3;
  // a school of fusiliers streaming over the flat and along the crest (their goal moves on a loop, step() moves it)
  g = startGroup('fusilier');
  { const n = 260; species.push({ ...reefFish, count: n, maxSpeed: 2.2, minSpeed: 0.5, cruise: 1.1, maxForce: 3, radius: 1.6, separation: 0.32, align: 1.6, cohere: 0.6, goal: [-20, -1.6, 34], goalWeight: 1.4, goalRadius: 1, drift: 0.2, wander: 0.2, beat: 6, idleBeat: 3, avoid: 0.6, ceiling: -0.7 }); for (let k = 0; k < n; k++) positions.push(-24 + (rnd() - 0.5) * 3, -1.8 + (rnd() - 0.5), 30 + (rnd() - 0.5) * 3); }
  g.end = positions.length / 3; const fusilierSpecies = species.length - 1;
  // yellow tangs grazing in small groups
  g = startGroup('tang');
  for (const [x, z] of [[-14, 30], [-23, 41], [-9, 46], [-30, 48]]) { const n = 8; species.push({ ...reefFish, count: n, maxSpeed: 0.7, cruise: 0.25, maxForce: 1.8, radius: 1.2, separation: 0.25, align: 0.5, cohere: 0.5, goal: [x, -2.2, z], goalWeight: 0.6, goalRadius: 2.5, avoid: 0.2, drift: 0.1, wander: 0.6, beat: 5, idleBeat: 2.5 }); for (let k = 0; k < n; k++) positions.push(x + (rnd() - 0.5), -1.9, z + (rnd() - 0.5)); }
  g.end = positions.length / 3;
  // the corner: a tornado of jacks milling over the plateau's rim, a bait ball off the wall that the sharks cut through
  const C = manifest.plan.CORNER;
  g = startGroup('jack');
  // (one column off the plateau's edge in the blue, 18 m tall and 3 to 5 m across: wider at the top, its top carried
  // downstream by the current, ragged, a few fish always drifting out of it and back)
  { const n = 760, cx = 100, cy = -13, cz = 73, H = 9; species.push({ minSpeed: 0.4, speedRate: 1, avoid: 1.2, avoidWeight: 4, lookahead: 1, count: n, maxSpeed: 2.4, cruise: 1.2, maxForce: 3, radius: 1.5, separation: 0.5, align: 1.1, cohere: 0.12, vortex: [cx, cy, cz], vortexRadius: 1.6, vortexSpeed: 1.35, vortexHeight: H, vortexWeight: 2.2, vortexTaper: 0.7, vortexLean: [3.2, 0, -0.3], vortexFill: 0.6, vortexSpread: 0.35, vortexLoose: 0.1, goal: [cx + 1, cy, cz], goalWeight: 0.25, goalRadius: 7, drift: 0.4, wander: 0.5, beat: 2.2, idleBeat: 1.2, fleeRadius: 5, flee: 2.5, ceiling: -2.5 }); for (let k = 0; k < n; k++) { const a = rnd() * 6.28, r = 1.4 + rnd() * 1.2, y = cy + (rnd() * 2 - 1) * H; positions.push(cx + Math.cos(a) * r + (y - cy + H) / (2 * H) * 2, y, cz + Math.sin(a) * r); } }
  g.end = positions.length / 3;
  g = startGroup('bait');
  { const n = 1400, bx = 104, by = -9, bz = 96; species.push({ minSpeed: 0.2, speedRate: 1.5, avoid: 1, avoidWeight: 4, lookahead: 0.8, count: n, maxSpeed: 1.8, cruise: 0.6, maxForce: 4, radius: 0.7, separation: 0.14, separate: 2, align: 0.9, cohere: 1.2, vortex: [bx, by, bz], vortexRadius: 1.2, vortexSpeed: 0.6, vortexHeight: 1.4, vortexWeight: 0.8, goal: [bx, by, bz], goalWeight: 1.6, goalRadius: 1.2, drift: 0.3, wander: 0.2, beat: 10, idleBeat: 4, fleeRadius: 6, flee: 5 }); for (let k = 0; k < n; k++) { const u = rnd() * 2 - 1, a = rnd() * 6.28, r = 2 * Math.cbrt(rnd()); positions.push(bx + r * Math.sqrt(1 - u * u) * Math.cos(a), by + r * u, bz + r * Math.sqrt(1 - u * u) * Math.sin(a)); } }
  g.end = positions.length / 3;
  g = startGroup('parrot');
  for (let k = 0; k < 6; k++) { const x = -26 + rnd() * 22, z = 26 + rnd() * 22; species.push({ ...reefFish, count: 1, maxSpeed: 0.8, cruise: 0.3, maxForce: 1.2, radius: 1.5, separation: 0.6, align: 0, cohere: 0, goal: [x, -2.2, z], goalWeight: 0.5, goalRadius: 3, avoid: 0.18, drift: 0.05, wander: 0.6, beat: 2.5, idleBeat: 1.2, floor: -5, ceiling: -0.9 }); positions.push(x, -1.6, z); }
  g.end = positions.length / 3;
  // flashlight fish: small dark schools tucked against the wall's face in its crevices (out at night, a light organ under
  // each eye that blinks)
  g = startGroup('flashlight');
  for (let [x, y, z] of [[-36, -14, 58], [-4, -18, 56], [28, -12, 58], [60, -16, 62], [-20, -11, 57]]) {
    while (sdf.distanceAt(x, y, z) < 1.4 && z < 120) z += 0.25;
    const n = 36; species.push({ maxSpeed: 0.6, minSpeed: 0.05, cruise: 0.2, speedRate: 1.2, maxForce: 2, radius: 0.7, separation: 0.14, align: 0.7, cohere: 0.5, goal: [x, y, z], goalWeight: 1, goalRadius: 1.2, avoid: 0.4, avoidWeight: 5, lookahead: 0.6, drift: 0.3, wander: 0.5, beat: 8, idleBeat: 3 });
    for (let k = 0; k < n; k++) positions.push(x + (rnd() - 0.5) * 2, y + (rnd() - 0.5), z + (rnd() - 0.5));
  }
  g.end = positions.length / 3;
  const total = positions.length / 3;
  const boids = createBoids(renderer, { species, positions: Float32Array.from(positions), sdf: sdf.tsl, flow: (p, t) => flowFn(p, t), predators: 6, seed: 3 });
  const { pos, vel, aux } = boids.buffers;

  // ---- drawing. Each fish straight from the solver's buffers (no copies back): turned along its swimming, banking into
  // turns, its body moved by the swim node (its phase from the boid's beat, its speed and turn; its fins fluttering, the
  // pectorals rowing). Bodies from Daedala's creature presets in three makes: a school's for the many far off, a near one's
  // for those within a few metres of the camera (the boids' near lists: the rest of a school stays cheap), a hero's for the
  // clownfish. Shading from daedala/nodes/fish: rows of overlapping scales with a rim on each and, near, an iridescent sheen;
  // fin rays with translucent membranes between them (near); eyes (near: an eyeball, its iris and pupil turned toward the
  // camera, a catchlight; far: painted); the gill cover's edge; countershading.
  const fishTime = uniform(0), dayU = uniform(1), frameU = uniform(0);
  let faceAside = null;
  // (levels of detail: which fish of each school are near the camera, each frame)
  const LOD = { anthias: [0, nAnthias, 24, 2.2], chromis: [24, 2.2], damsel: [12, 2.2], butterfly: [12, 3.5], wrasse: [6, 3.5], fusilier: [24, 3.5], tang: [12, 3.5], jack: [24, 6], bait: [16, 2], parrot: [6, 5], flashlight: [8, 2] };
  const lodGroups = Object.entries(LOD).map(([name, v]) => { const gr = name === 'anthias' ? { start: v[0], end: v[1] } : groups.find(q => q.name === name); const [max, radius] = name === 'anthias' ? v.slice(2) : v; return gr && gr.end > gr.start ? { name, start: gr.start, end: gr.end, max: Math.min(max, gr.end - gr.start), radius } : null; }).filter(Boolean);
  const nearList = boids.near(lodGroups);
  // (and which of each school's other fish the camera sees, nearer than the water lets a fish that size show: its plain body
  // is drawn for those only, by an indirect draw whose count the GPU writes; the rest, out of view or lost in the blue, cost
  // nothing)
  const viewRanges = [{ name: 'anthias', start: 0, end: nAnthias }, ...groups.filter(g => g.end > g.start).map(g => ({ name: g.name, start: g.start, end: g.end }))];
  const viewList = boids.view(viewRanges, { skip: nearList.flags });
  const drawPart = ({ geo, count, offset = 0, size, look, flash = 0, face = null, waddle = 0, glow = null, lit = 1, rough = 0.36, list = null, skip = null, view = null, scale = 0.025, sheen = 0.25, metal = 0.12, membrane = 0.55, margins = 0, iris = vec3(0.7, 0.55, 0.22) }, part = 'all') => {
    const ud = geo.userData, near = ud.detail >= 1, fins = part === 'fins';
    // (the iridescent sheen only on a hero's body: the physical model is dearer)
    const hero = ud.detail >= 2, m = hero && !fins ? new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide }) : new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
    // (which fish: a near list's slot, or the school's own, skipping those drawn near)
    let id, valid = null;
    if (list) { const j = list.ids.element(int(instanceIndex).add(list.offset)); id = max(j, int(0)); valid = j.greaterThanEqual(int(0)); }
    else if (view) id = view.ids.element(int(instanceIndex).add(view.offset));
    else { id = int(instanceIndex).add(offset); if (skip) valid = skip.element(id).equal(uint(0)); }
    const P = pos.element(id), V = vel.element(id), A = aux.element(id);
    let fwd = normalize(V.xyz.add(vec3(1e-4, 0, 0)));
    // (a clownfish turns to face the camera when it comes near its anemone, and waddles as it swims)
    // (face(P): how far toward the camera, 0..1; a second share, turnAside(P), turns that facing off the camera's line by up to
    // 55 degrees, each fish to its own side, so a fish holding before the lens shows it three quarters of its flank)
    if (face) {
      const toC = normalize(cameraPosition.sub(P.xyz).mul(vec3(1, 0.4, 1))), aside = faceAside ? faceAside(P).mul(select(hash(id.add(77)).greaterThan(0.5), float(0.95), float(-0.95))) : float(0);
      const ca = cos(aside), sa = sin(aside), turned = normalize(vec3(toC.x.mul(ca).sub(toC.z.mul(sa)), toC.y, toC.x.mul(sa).add(toC.z.mul(ca))));
      fwd = normalize(mix(fwd, turned, face(P)));
    }
    if (waddle) { const r0 = normalize(cross(fwd, vec3(0, 1, 0)).add(vec3(0, 0, 1e-4))); fwd = normalize(fwd.add(r0.mul(sin(V.w).mul(waddle)))); }
    const right0 = normalize(cross(fwd, vec3(0, 1, 0)).add(vec3(0, 0, 1e-4))), up0 = cross(right0, fwd);
    const bank = clamp(A.x.mul(-0.35), -0.6, 0.6), right = right0.mul(cos(bank)).add(up0.mul(sin(bank))), up = cross(right, fwd);
    const fa = attribute('fa', 'vec4'), fb = attribute('fb', 'vec4'), fc = attribute('fc', 'vec4'), g = positionGeometry;
    const s = fa.x, fin = fa.z, edge = fa.w, ray = fb.w, girth = fc.x, gill = fc.y, around = fc.z;
    const sz = float(size).mul(hash(id.add(13)).mul(0.35).add(0.82));
    const off = swimNode({ spine: s, side: fa.y, fin, pivot: fb.xyz, position: g, edge, ray }, { phase: V.w, speed: A.y.div(sz), turn: A.x, mode: ud.mode, amplitude: float(1.5) });
    const local = g.add(off);
    let wp = P.xyz.add(fwd.mul(local.x.mul(sz))).add(up.mul(local.y.mul(sz))).add(right.mul(local.z.mul(sz)));
    if (valid) wp = select(valid, wp, vec3(0, -1e4, 0));
    m.positionNode = wp;
    const n = normalGeometry, nView = transformNormalToView(normalize(fwd.mul(n.x).add(up.mul(n.y)).add(right.mul(n.z))));
    // the parts: body, fins, eyeballs
    const isEye = step(8.5, fin), isFin = step(0.5, fin).mul(float(1).sub(isEye)), isBody = float(1).sub(isFin).sub(isEye);
    const base = look({ g, s, id, fin, edge, ray, girth, gill, around, isFin, isBody });
    // (scales, the gill cover's line and fin rays only on near and hero bodies: far off they would be under a pixel, and the
    // many far fish of a school are where the cost is)
    const zero = { height: float(0), rim: float(0), fade: float(0), line: float(0), shadow: float(0) };
    const sc = near ? fishScales({ spine: s, girth, size: scale }) : zero, gl = near ? gillLines({ gill, count: ud.gill[2], gap: ud.gill[3] }) : zero, rays = near ? finRays({ ray, edge }) : zero;
    // (countershaded: a darker back, a paler belly; each scale's rim a little darker; the gill cover's edge a dark line)
    const counter = mix(float(0.84), float(1.16), smoothstep(0.15, 0.85, around));
    let body = base.mul(counter).mul(float(1).sub(sc.rim.mul(sc.fade).mul(0.11))).mul(float(1).sub(gl.line.mul(0.5)).sub(gl.shadow.mul(0.1)));
    const finC = base.mul(mix(float(1.0), float(0.7), rays.line.mul(rays.fade)));
    let eyeC = vec3(0.01), glint = float(0);
    if (near) {
      // (the camera's direction in the fish's own frame: the eyes turn toward it)
      const toCam = normalize(cameraPosition.sub(wp)), gaze = vec3(dot(toCam, fwd), dot(toCam, up), dot(toCam, right));
      // (the catchlight: the light from above reflected toward the lens, one small spot over the iris from any angle; it was a
      // fixed spot that, with the fish turned to the lens, spread over the eye seen at a slant)
      const toLight = vec3(fwd.y, up.y, right.y);
      const e = fishEye({ position: g, centre: fb.xyz, gaze: varying(gaze), turn: 0.5, light: varying(toLight, 'vFishLight'), glint: 0.01 });
      eyeC = mix(mix(base.mul(0.35).add(0.01), iris, e.iris), vec3(0.003), e.pupil.max(e.ring.mul(0.85)));
      glint = e.catchlight;
    } else {
      const [ex, ey, , er] = ud.eye, d = length(vec2(g.x.sub(ex), g.y.sub(ey))).div(er), onSide = smoothstep(0.004, 0.012, abs(g.z));
      body = mix(body, mix(iris, vec3(0.004), smoothstep(0.62, 0.5, d)), smoothstep(1.0, 0.86, d).mul(onSide));
    }
    m.colorNode = body.mul(isBody).add(finC.mul(isFin)).add(eyeC.mul(isEye));
    // relief: the scales' rear edges, the fins pleated along their rays (in metres: body units times the fish's size)
    const relief = sc.height.mul(sc.fade).mul(scale * 0.2).mul(isBody).add(rays.line.mul(rays.fade).mul(0.004).mul(isFin)).mul(sz);
    m.normalNode = bump(relief, 1, nView);
    // (the eyeball not mirror-glossy: seen at a slant, as when the fish turns to the lens, a glassy eye mirrored the bright
    // water above and read milky white)
    m.roughnessNode = isBody.mul(rough).add(isFin.mul(0.5)).add(isEye.mul(0.3));
    if (m.isMeshPhysicalNodeMaterial) m.specularIntensityNode = mix(float(1), float(0.25), isEye);
    m.metalnessNode = isBody.mul(metal);
    // fins lit through a little; a catchlight in each eye; the flash of a silvery flank turning
    m.emissiveNode = base.mul(0.05).add(base.mul(isFin).mul(0.16)).mul(dayU).mul(lit).add(vec3(0.75, 0.82, 0.88).mul(float(flash)).mul(smoothstep(0.5, 1.6, abs(A.x))).mul(isBody)).add(vec3(0.8).mul(glint).mul(isEye).mul(dayU));
    if (glow) m.emissiveNode = m.emissiveNode.add(glow(g, s, id));
    if (hero && !fins) {
      // (an iridescent sheen on the scales)
      m.iridescenceNode = isBody.mul(sheen).mul(sc.fade.mul(0.6).add(0.4));
      m.iridescenceIORNode = float(1.36);
      m.iridescenceThicknessNode = mix(float(260), float(520), mx_noise_float(vec3(s.mul(9), girth.mul(14), 0)).mul(0.5).add(0.5));
    }
    if (fins) {
      // (the fins of a near fish drawn on their own, after the solid things and blended over them: the membranes translucent
      // between the rays, the rays and the margins nearly solid)
      m.transparent = true; m.depthWrite = false;
      m.opacityNode = mix(float(1), float(membrane), float(1).sub(rays.line.mul(rays.fade).mul(0.8))).mul(smoothstep(0.98, 0.88, edge).mul(0.25).add(0.75)).max(smoothstep(0.62, 0.8, edge).mul(margins));
    }
    const mesh = new THREE.Mesh(part === 'all' ? geo : ud.parts[part], m); mesh.count = count; mesh.frustumCulled = false; mesh.name = fins ? 'fish-fins' : 'fish';
    if (view) { geo.setIndirect(viewList.args, view.argOffset); view.set({ indexCount: geo.index.count, far: Math.min(90, Math.max(30, size * 600)), margin: size }); mesh.userData.view = view; }
    if (fins) mesh.renderOrder = 2;
    return mesh;
  };
  // a near or hero fish as two meshes (solid body and eyes; translucent fins), a far one as one; the second hangs off the first
  const draw = (o) => { if (o.geo.userData.detail < 1) return drawPart(o); const solid = drawPart(o, 'solid'), fins = drawPart(o, 'fins'); solid.add(fins); return solid; };
  // a school drawn at both makes: the near ones from its near list, the rest plain
  const school = (name, preset, opts) => {
    const k = lodGroups.findIndex(q => q.name === name), gr = k >= 0 ? lodGroups[k] : null;
    const far = draw({ ...opts, geo: bodyGeometry(preset, opts.shape, 0), view: viewList.lists[viewRanges.findIndex(r => r.name === name)] });
    if (!gr) return [far];
    const nearM = draw({ ...opts, geo: bodyGeometry(preset, opts.shape, 1), count: gr.max, list: nearList.lists[k] });
    return [far, nearM];
  };
  // anthias: orange to pink-magenta (males purple-headed with a red patch), a violet stripe from the eye down; belly paler
  const anthiasMeshes = school('anthias', 'anthias', { count: nAnthias, offset: 0, size: 0.085, scale: 0.03, iris: vec3(0.85, 0.5, 0.12), look: ({ g, s, id, isFin, edge }) => {
    const male = step(0.88, hash(id.add(3)));
    const body = mix(vec3(1.0, 0.38, 0.12), vec3(0.95, 0.25, 0.45), hash(id).mul(0.5)), mcol = vec3(0.6, 0.12, 0.55);
    let c = mix(body, mcol, male.mul(smoothstep(0.5, 0.2, s)));
    c = mix(c.mul(1.1), vec3(1.0, 0.75, 0.55), smoothstep(-0.02, -0.1, g.y).mul(0.6));
    // (the stripe from the eye to the pectoral's base)
    c = mix(c, vec3(0.55, 0.15, 0.75), smoothstep(0.012, 0.004, abs(g.y.add(s.sub(0.1).mul(0.5)).sub(0.0))).mul(smoothstep(0.28, 0.2, s)).mul(smoothstep(0.06, 0.1, s)).mul(float(1).sub(isFin)).mul(0.8));
    return mix(c, mix(vec3(1.0, 0.7, 0.1), vec3(0.95, 0.3, 0.5), male), isFin.mul(smoothstep(0.5, 1.0, edge)).mul(0.6));
  } });
  // clownfish: orange, three white bands edged in black (behind the eye, curving forward at top and bottom; a saddle at
  // mid-body bulging forward; round the tail's stalk), the bands' edges soft and a little irregular, laid over the body's own
  // outline (along it and round it); rounded orange fins with black margins; an orange-gold iris. No glow of their own: they
  // are only as bright as the light on them.
  const nClown = (groups.length ? groups[0].start : total) - nAnthias;
  const faceArr = uniformArray(Array.from({ length: species.length }, () => 0), 'float'), faceOf = P => faceArr.element(int(P.w));
  const asideArr = uniformArray(Array.from({ length: species.length }, () => 0), 'float'); faceAside = P => asideArr.element(int(P.w));
  const ORANGE = vec3(0.85, 0.27, 0.015), WHITE = vec3(0.88, 0.9, 0.92), BLACK = vec3(0.012, 0.01, 0.009);
  const clownLook = ({ s, around, isFin, fin, edge, girth }) => {
    const a = around.mul(2).sub(1), wob = mx_noise_float(vec3(s.mul(38), around.mul(9), 3)).mul(0.005);
    // (signed distance from each band, negative inside)
    const d0 = abs(s.sub(float(0.235).sub(a.mul(a).mul(0.04)).add(a.mul(0.01)))).sub(0.042);
    const d1 = abs(s.sub(float(0.505).sub(exp(a.sub(0.05).div(0.42).pow(2).negate()).mul(0.055)))).sub(float(0.035).add(exp(a.sub(0.05).div(0.42).pow(2).negate()).mul(0.012)));
    const d2 = abs(s.sub(0.79)).sub(0.026);
    const d = min(min(d0, d1), d2).add(wob);
    const white = softEdge(d.negate(), 0.003), black = softEdge(float(0.011).sub(d), 0.0025).sub(white).max(0);
    const bodyC = mix(mix(ORANGE, WHITE, white), BLACK, black);
    // (fins: orange, black toward the margin (a thin one on the pectorals); the white bands run up onto the fins' roots)
    const pect = step(1.5, fin).mul(step(fin, 2.5)), margin = mix(smoothstep(0.6, 0.74, edge), smoothstep(0.84, 0.93, edge).mul(0.7), pect);
    const finC = mix(mix(ORANGE.mul(1.05), WHITE, white.mul(smoothstep(0.35, 0.1, edge))), BLACK, margin);
    return mix(bodyC, finC, isFin);
  };
  const CLOWN = { size: 0.11, scale: 0.022, sheen: 0.18, metal: 0.04, membrane: 0.5, margins: 1, iris: vec3(0.85, 0.42, 0.04), face: faceOf, waddle: 0.18, lit: 0, look: clownLook };
  const clownMesh = draw({ ...CLOWN, geo: bodyGeometry('clownfish', {}, 2), count: nClown, offset: nAnthias });
  // the flat's fish, each its own shape and colours: [preset, size, look, flash, options]
  const plain = f => ({ g, s, id }) => f(g, s, id);
  const fishOf = {
    flashlight: ['chromis', 0.12, plain(() => vec3(0.04, 0.045, 0.06)), 0, { glow: (g, s, id) => {
      // the light organ: a bean under each eye, blinking (each fish at its own rate)
      const organ = smoothstep(0.05, 0.02, length(vec2(s.sub(0.1).mul(1.0), g.y.add(0.04)))).mul(smoothstep(0.005, 0.015, abs(g.z)));
      const blink = step(0.28, fract(fishTime.mul(hash(id.add(31)).mul(0.6).add(0.35)).add(hash(id.add(17)))));
      return vec3(0.35, 1.0, 0.85).mul(organ).mul(blink).mul(16);
    }, iris: vec3(0.2, 0.25, 0.3) }],
    clownjuv: ['clownfish', 0.06, clownLook, 0, (({ size, ...rest }) => ({ ...rest, detail: 2 }))(CLOWN)],
    // (blue-green chromis: apple-green to blue above, paler below, a dusky edge to the tail's lobes)
    // (darker and deeper blue-green than before, less metal and a rougher skin: in the bright shallows, a metre or two under
    // the surface, a light aqua flank lit by the sun, the sky and the eye's brightening went over to white)
    chromis: ['chromis', 0.085, ({ g, s, id, isFin, edge }) => mix(mix(vec3(0.06, 0.34, 0.27), vec3(0.01, 0.15, 0.3), smoothstep(-0.04, 0.1, g.y)).mul(hash(id).mul(0.15).add(0.95)), vec3(0.04, 0.16, 0.22), smoothstep(0.82, 0.9, s).mul(abs(g.y).mul(8).clamp(0, 1)).max(isFin.mul(smoothstep(0.85, 1.0, edge)).mul(0.6))), 0, { scale: 0.032, sheen: 0.25, metal: 0.04, rough: 0.62, iris: vec3(0.3, 0.5, 0.55) }],
    damsel: ['chromis', 0.085, plain((g, s, id) => { const blue = vec3(0.05, 0.25, 0.85), yel = vec3(1.0, 0.8, 0.05), k = step(0.5, hash(id.add(9))); return mix(mix(blue, yel, smoothstep(0.55, 0.7, s)), mix(vec3(0.1, 0.1, 0.12), vec3(0.95, 0.95, 0.9), smoothstep(0.45, 0.55, s)), k); }), 0, { scale: 0.032, sheen: 0.4 }],
    // butterflyfish: yellow, a black bar through the eye and another near the tail, white between them; a dark rim to the fins
    butterfly: ['butterflyfish', 0.15, ({ g, s, isFin, edge }) => { const band = smoothstep(0.03, 0.015, abs(s.sub(0.2))).add(smoothstep(0.04, 0.02, abs(s.sub(0.62)))); const c = mix(mix(vec3(1.0, 0.82, 0.08), vec3(0.95, 0.95, 0.9), smoothstep(0.25, 0.32, s).mul(smoothstep(0.6, 0.52, s))), vec3(0.02, 0.02, 0.03), clamp(band, 0, 1)); return mix(c, mix(vec3(1.0, 0.8, 0.1), vec3(0.05), smoothstep(0.86, 0.95, edge)), isFin); }, 0, { scale: 0.024, iris: vec3(0.2, 0.15, 0.1) }],
    wrasse: ['parrotfish', 0.22, plain((g, s) => { const bands = smoothstep(0.85, 0.95, sin(s.mul(30.0).add(g.y.mul(20.0))).mul(0.5).add(0.5)); return mix(mix(vec3(0.1, 0.6, 0.35), vec3(0.55, 0.2, 0.6), bands.mul(smoothstep(0.1, 0.25, s))), vec3(1.0, 0.85, 0.15), smoothstep(0.78, 0.85, s)); }), 0, { scale: 0.032, sheen: 0.3 }],
    fusilier: ['anthias', 0.22, plain((g, s) => mix(mix(vec3(0.1, 0.35, 0.95), vec3(0.85, 0.92, 1.0), smoothstep(0.02, -0.06, g.y)), vec3(1.0, 0.85, 0.05), smoothstep(0.0, 0.06, g.y).mul(smoothstep(0.35, 0.6, s)).max(smoothstep(0.8, 0.86, s)))), 0, { scale: 0.02, sheen: 0.45, metal: 0.25, iris: vec3(0.8, 0.8, 0.7) }],
    tang: ['butterflyfish', 0.17, plain((g, s, id) => mix(vec3(1.0, 0.86, 0.02), vec3(0.95, 0.95, 0.9), smoothstep(0.86, 0.9, s).mul(0.0)).mul(hash(id).mul(0.15).add(0.9))), 0, { scale: 0.012, sheen: 0.12 }],
    jack: ['jack', 0.62, ({ g, s, isFin, fin, edge }) => { const c = mix(mix(vec3(0.92, 0.95, 0.98), vec3(0.32, 0.4, 0.48), smoothstep(0.0, 0.1, g.y)), vec3(0.85, 0.75, 0.2), smoothstep(0.9, 1.0, s).mul(0.5)); return mix(c, mix(vec3(0.3, 0.34, 0.38), vec3(0.08), smoothstep(0.7, 0.95, edge).mul(step(0.5, fin).mul(step(fin, 1.5)))), isFin.mul(0.7)); }, 0.9, { scale: 0.014, sheen: 0.6, metal: 0.5, iris: vec3(0.85, 0.85, 0.75) }],
    bait: ['barracuda', 0.13, plain((g) => mix(vec3(0.95, 0.97, 1.0), vec3(0.25, 0.45, 0.55), smoothstep(0.0, 0.05, g.y))), 0.6, { scale: 0.02, sheen: 0.6, metal: 0.5, iris: vec3(0.8, 0.8, 0.8) }],
    parrot: ['parrotfish', 0.5, plain((g, s) => mix(vec3(0.08, 0.55, 0.5), vec3(0.15, 0.4, 0.75), smoothstep(-0.05, 0.08, g.y)).add(vec3(0.6, 0.3, 0.4).mul(smoothstep(0.1, 0.0, s)))), 0, { scale: 0.045, sheen: 0.3, iris: vec3(0.9, 0.5, 0.3) }],
  };
  const byName = {};
  const flatMeshes = groups.filter(gr => gr.end > gr.start).flatMap(gr => {
    const [preset, size, look, flash, opts = {}] = fishOf[gr.name], o = { size, look, flash, ...opts, count: gr.end - gr.start, offset: gr.start };
    if (opts.detail === 2) { const mm = draw({ ...o, size, geo: bodyGeometry(preset, {}, 2) }); byName[gr.name] = mm; return [mm]; }
    const ms = school(gr.name, preset, o); byName[gr.name] = ms[0]; ms[0].userData.near = ms[1]; return ms;
  });

  let t = 0, countsPending = false; const LOOK = new THREE.Vector3();
  const farMeshes = [...anthiasMeshes, ...flatMeshes].filter(m => m.userData.view);
  return {
    boids, sdf, meshes: [...anthiasMeshes, clownMesh, ...flatMeshes], byName, groups, count: total, flow: flowU, nAnthias, nClown, nearList,
    // (the hero anemones' clownfish, adults and young: their indices in the boids' buffers, for the tentacles to part round)
    clownIdx: [...Array.from({ length: heroSpecies.length * 2 }, (_, k) => nAnthias + k), ...(() => { const g = groups.find(g => g.name === 'clownjuv'); return g ? Array.from({ length: g.end - g.start }, (_, k) => g.start + k) : []; })()],
    // at night the day's fish dull (no light of their own) and the fusiliers shelter in the reef
    setNight(n) { dayU.value = n ? 0.15 : 1; if (byName.fusilier) { byName.fusilier.visible = !n; if (byName.fusilier.userData.near) byName.fusilier.userData.near.visible = !n; } },
    setCurrent(speed) { flowU.value.copy(cur).multiplyScalar(speed); },
    // (every frame, even with the fish held still: the membranes' stochastic threshold moves on)
    frame(camera) {
      frameU.value = (frameU.value + 1) % 4096;
      if (camera) { nearList.update(camera.position); viewList.update(camera); }
      // (how many each school's view list holds, now and then: for measuring what a frame draws)
      if (frameU.value % 60 === 0 && !countsPending) { countsPending = true; viewList.counts().then(c => { for (const m of farMeshes) m.userData.viewCount = c[viewList.lists.indexOf(m.userData.view)]; countsPending = false; }); }
    },
    useFlow(fn) { flowFn = fn; },
    step(dt, camera) {
      // clownfish at home: nestled among the tentacles (their goal just under the tentacles' tips), weaving; with the camera
      // within 2 m they come out between it and the anemone and turn half toward it (their bands in view, an eye on you);
      // within 1.2 m they dart out at it now and then (a
      // second's rush to a quarter metre from the lens) and back in
      if (camera) { clownT += dt; for (const h of heroSpecies) {
        const a = h.spot, dx = camera.position.x - a.x, dy = camera.position.y - h.top, dz = camera.position.z - a.z, d = Math.hypot(dx, dy, dz), on = d < 2.2;
        const k = on ? Math.min(0.2, 0.2 / Math.max(d, 0.3)) : 0, w = on ? Math.min(1, (2.2 - d) / 0.8) : 0;
        const cyc = (clownT + h.k * 1.7) % 3.4, dart = d < 1.2 && cyc < 0.8, back = 0.24 / Math.max(d, 0.3);
        // (when the camera looks down at the anemone from close by, they hold in its view: on its line of sight a third of a
        // metre out, over the tentacles' tips and within the disc, and dart along it toward the lens)
        camera.getWorldDirection(LOOK); const toA = Math.hypot(a.x - camera.position.x, h.top - camera.position.y, a.z - camera.position.z) || 1;
        const looking = d < 1.2 && (LOOK.x * (a.x - camera.position.x) + LOOK.y * (h.top - camera.position.y) + LOOK.z * (a.z - camera.position.z)) / toA > 0.75;
        let goal = dart ? [camera.position.x - dx * back, camera.position.y - dy * back, camera.position.z - dz * back] : on ? [a.x + dx * k, h.top + 0.04 + Math.max(-0.05, dy * k * 0.5), a.z + dz * k] : [a.x, h.top - 0.015, a.z];
        if (looking) {
          const r = dart ? 0.25 : 0.35 + 0.05 * Math.sin(clownT * 0.7 + h.k), q = [camera.position.x + LOOK.x * r, camera.position.y + LOOK.y * r, camera.position.z + LOOK.z * r];
          const ox = q[0] - a.x, oz = q[2] - a.z, rr = Math.hypot(ox, oz), lim = 0.3 * a.size; if (rr > lim) { q[0] = a.x + ox / rr * lim; q[2] = a.z + oz / rr * lim; }
          q[1] = Math.max(q[1], h.top + 0.035); goal = q;
        }
        boids.setSpecies(h.k, { goal, goalRadius: dart ? 0.02 : looking ? 0.03 : on ? 0.05 : 0.14 * a.size, goalRamp: looking ? 0.12 : 2, goalWeight: dart ? 3 : 1.6, maxSpeed: dart ? 0.9 : 0.45, wander: dart ? 0.05 : on ? 0.2 : 0.7, ceiling: dart ? 99 : h.top + 0.45 });
        h.on = on; faceArr.array[h.k] += ((looking && !dart ? 0.85 : w * 0.5) - faceArr.array[h.k]) * Math.min(1, dt * 3); asideArr.array[h.k] += ((looking && !dart ? 1 : 0) - asideArr.array[h.k]) * Math.min(1, dt * 2);
      } }
      // the fusiliers' goal runs a loop over the flat and along the crest, so the school streams by
      t += dt; fishTime.value = t; const a = t * 0.06; boids.setSpecies(fusilierSpecies, { goal: [-22 + Math.cos(a) * 12, -1.8 + Math.sin(a * 2.3) * 0.5, 40 + Math.sin(a) * 14] });
      boids.step(Math.min(dt, 1 / 30));
    },
  };
}
