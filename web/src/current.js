// The current, live: Daedala's fluid solver in water mode over the wall and the corner (3 m cells), the reef as its solid
// (every cell the signed-distance volume puts inside the rock). The water comes in along the wall from the west, squeezes
// past the corner and runs fastest over the plateau, eddies behind the heads; its velocity anywhere (velocityNode) is what
// carries the fish, the snow, the bubbles and bends the seagrass. The strength slider rescales it at once.
import { createSmoke } from 'daedala/solvers/smoke';
import { vec3, select, float } from 'three/tsl';

export function createCurrent(renderer, manifest, sdf, { speed = 0.55 } = {}) {
  const F = manifest.plan.FLOW, dir = manifest.plan.CURRENT.dir, L = Math.hypot(dir[0], dir[1]), d = [dir[0] / L, dir[1] / L];
  const nx = Math.round((F.max[0] - F.min[0]) / F.dx), ny = Math.round((F.max[1] - F.min[1]) / F.dx), nz = Math.round((F.max[2] - F.min[2]) / F.dx), N = nx * ny * nz;
  const solid = new Float32Array(N);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = F.min[0] + (i + 0.5) * F.dx, y = F.min[1] + (j + 0.5) * F.dx, z = F.min[2] + (k + 0.5) * F.dx;
    if (sdf.distanceAt(x, y, z) < 0) solid[i + nx * (j + ny * k)] = 1;
  }
  const cur = [d[0] * speed, d[1] * speed];
  const u = new Float32Array((nx + 1) * ny * nz).fill(cur[0]), w = new Float32Array(nx * ny * (nz + 1)).fill(cur[1]);
  const sim = createSmoke(renderer, { nx, ny, nz, dx: F.dx, origin: F.min, solid, current: cur, buoyancy: 0, weight: 0, openTop: false, wallDrag: 0.15, u, w, iterations: 24, turbulence: 0.004, turbulenceScale: 6 });
  // settle it into the reef's shape before the first frame
  for (let k = 0; k < 40; k++) sim.step(1 / 4);
  let base = 1, frame = 0;
  // inside the box, the simulated water; outside it, the plain current
  const inBox = p => p.x.greaterThan(F.min[0]).and(p.x.lessThan(F.max[0])).and(p.z.greaterThan(F.min[2])).and(p.z.lessThan(F.max[2])).and(p.y.greaterThan(F.min[1]));
  return {
    sim, dims: [nx, ny, nz], solidCells: solid.reduce((a, b) => a + b, 0),
    node: p => select(inBox(p), sim.velocityNode(p), vec3(cur[0] * base, 0, cur[1] * base)),
    set(strength) { base = strength; sim.setCurrent([cur[0] * Math.max(strength, 0.02), cur[1] * Math.max(strength, 0.02)]); },
    step(dt) { if (++frame % 2 === 0) sim.step(Math.min(dt * 2, 1 / 15)); },
  };
}
