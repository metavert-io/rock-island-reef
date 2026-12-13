// The waves in the main island's notch, in 3D: a box of Daedala's liquid set into the sea at the waterline on the side
// facing the dive's start, standing in the water (its floor at sea too, not a wall), the cliff its back. Its sea sides and its
// floor are coupled to the sea as the page draws it (the waves' baked height, their orbital motion from the same ocean), so
// the swell runs in under the overhang, slaps the back of the notch, runs up it and drains, throwing spray and foam. The
// page's sea stays drawn everywhere but inside the notch itself (under the overhang); the region's surface shows over it only
// where its water stands clear of the sea (the slap, the run-up, splashes), and in full inside the notch, so no box or seam
// shows (Daedala's liquid at sea, `over` mode). Runs only when the camera is near and not deep, in step with the sea's clock.
import * as THREE from 'three/webgpu';
import { createSdf } from 'daedala/solvers/sdf';
import { createLiquid } from 'daedala/solvers/liquid';
import { coupleOcean } from 'daedala/solvers/liquid-ocean';
import { createWhitewater } from 'daedala/solvers/liquid-whitewater';
import { createLiquidSurface, whitewaterMesh } from 'daedala/solvers/liquid-surface';

export function createNotch(renderer, manifest, packs, { water, cut: CUT = false }) {
  const f = manifest.notch; if (!f) return null;
  const sdf = createSdf({ data: packs.notch_sdf.sdf, dims: f.dims, origin: f.origin, dx: f.dx });
  const N = manifest.plan.NOTCH, I0 = manifest.plan.ISLAND, n = [Math.cos(N.theta), Math.sin(N.theta)], t = [-n[1], n[0]];
  const c0 = [I0.x + n[0] * I0.r * 1.02, I0.z + n[1] * I0.r * 1.02];
  // the notch's back wall (in the slot) and the lip over it, along the angle, found in the fine distance field
  // (its back wall and lip as radii from the island's centre, measured in the bake; as distances along from c0 here)
  const r0 = I0.r * 1.02, back = f.back - r0, lip = f.lip - r0, front = Math.max(back, lip, f.foot - r0) + 2.4, rear = back - 0.3;
  // the box: that span along the angle, 3 m across it, axis-aligned round it
  const pts = []; for (const a of [rear, front]) for (const b of [-1.5, 1.5]) pts.push([c0[0] + n[0] * a + t[0] * b, c0[1] + n[1] * a + t[1] * b]);
  const dx = 0.15, x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), z0 = Math.min(...pts.map(p => p[1])), z1 = Math.max(...pts.map(p => p[1]));
  const y0 = -1.3, y1 = 1.4, NX = Math.round((x1 - x0) / dx), NY = Math.round((y1 - y0) / dx), NZ = Math.round((z1 - z0) / dx), origin = [x0, y0, z0];
  // which sides are open sea (water at their middle, a little under the surface)
  const mid = { x0: [x0 + 0.05, z0 + (z1 - z0) / 2], x1: [x1 - 0.05, z0 + (z1 - z0) / 2], z0: [x0 + (x1 - x0) / 2, z0 + 0.05], z1: [x0 + (x1 - x0) / 2, z1 - 0.05] };
  // (a side is at sea if any of it is open water: sampled along it a little under the surface)
  const seaSides = Object.entries(mid).filter(([k]) => { for (let u = 0.05; u < 1; u += 0.1) { const x = k[0] === 'x' ? (k === 'x0' ? x0 + 0.05 : x1 - 0.05) : x0 + (x1 - x0) * u, z = k[0] === 'z' ? (k === 'z0' ? z0 + 0.05 : z1 - 0.05) : z0 + (z1 - z0) * u; if (sdf.distanceAt(x, -0.4, z) > 0.4) return true; } return false; }).map(([k]) => k);
  // (its floor at sea as well: a box standing in the water with a wall for a floor runs its level well off the sea's)
  const sides = { y0: 'flow', y1: 'open' }; for (const k of ['x0', 'x1', 'z0', 'z1']) sides[k] = seaSides.includes(k) ? 'flow' : 'wall';
  const liquid = createLiquid(renderer, { nx: NX, ny: NY, nz: NZ, dx, origin, particles: 170000, pressure: 'multigrid', cycles: 2, sdf, sides, minSubsteps: 1, maxSubsteps: 4 });
  // the sea it is coupled to: the waves as the page draws them (their height from the baked tile the surface is drawn from),
  // moving as the ocean's waves do
  const drawnSea = { tsl: { height: xz => water.heightNode(xz).sub(water.U.level), velocity: (p, tt) => water.ocean.tsl.velocity(p, tt) } };
  const sea = coupleOcean(renderer, liquid, drawnSea, { level: 0, sides: [...seaSides, 'y0'], time: water.time });
  sea.fillToSea();
  const white = createWhitewater(renderer, liquid, { count: 50000, trappedAir: 8, crest: 9 });
  // the notch itself: the part of the box under the overhang (from the back wall out to the lip), axis-aligned round it. The
  // page's sea is cut away there only, and the region drawn there in full; its mouth faces out along the notch's angle
  const slot = []; for (const a of [rear, lip]) for (const b of [-1.5, 1.5]) slot.push([c0[0] + n[0] * a + t[0] * b, c0[1] + n[1] * a + t[1] * b]);
  const own = { min: [Math.min(...slot.map(p => p[0])), -3, Math.min(...slot.map(p => p[1]))], max: [Math.max(...slot.map(p => p[0])), 3, Math.max(...slot.map(p => p[1]))] };
  // (the region's water as clear as the lagoon's, in its tint and gloss: where it lies on the sea it looks like the sea, the
  // bottom seen through it)
  const surface = createLiquidSurface(renderer, liquid, { foam: white.pool, absorption: [0.45, 0.09, 0.06], color: [0.02, 0.07, 0.08], refraction: 0.04, roughness: 0.04, scale: 0.75, radius: dx * 1.3, smooth: dx * 4, sink: 'auto',
    fadeBoxes: [{ liquid, width: sea.band, sides: seaSides }],
    over: { margin: 0.06, under: 0.06, own: CUT ? [own] : [] },
    host: { height: xz => water.heightNode(xz), color: () => water.tintNode() } });
  const ww = whitewaterMesh(white.pool, { radius: dx * 0.18 });
  surface.mesh.renderOrder = 5; ww.mesh.renderOrder = 6;
  const meshes = [surface.mesh, ww.mesh];
  // the sea's own surface is cut away in the notch only, if at all: this notch is not a slot walled at its ends but a long
  // undercut open along the island, so a cut there leaves its edges in open water, where the region's surface (lit and
  // reflecting on its own terms) never quite matches the drawn sea. Without it the drawn sea runs on under the overhang and
  // the region shows only where its water stands clear of it: the slap on the back wall, the run-up, the splashes.
  if (CUT) water.U.cut.value.set(own.min[0], own.min[2], own.max[0], own.max[2]);
  // (every pass compiled now, while the page loads, not in the middle of the dive)
  liquid.step(1e-4, 1); white.step(1e-4);
  let active = false;
  const centre = new THREE.Vector3(c0[0] + n[0] * (rear + front) / 2, 0, c0[1] + n[1] * (rear + front) / 2);
  return {
    // (for checks: how many particles, the water's top over the box's middle against the sea's level there)
    async probe() { const st = await liquid.stats(), r = await liquid.readback(); let top = -9, n = 0, ys = []; for (let i = 0; i < r.pos.length / 4; i++) { if (r.pos[i * 4 + 3] < 0.5) continue; n++; const x = r.pos[i * 4], z = r.pos[i * 4 + 2]; if (Math.abs(x - (x0 + x1) / 2) < 0.6 && Math.abs(z - (z0 + z1) / 2) < 0.6) ys.push(r.pos[i * 4 + 1]); } ys.sort((a, b) => a - b); return { alive: st.alive, volume: st.volume, substeps: st.substeps, topMiddle: ys[Math.floor(ys.length * 0.98)], sea: water.levelAt((x0 + x1) / 2, (z0 + z1) / 2) }; },
    meshes, liquid, box: { origin, dims: [NX, NY, NZ], dx }, sides: seaSides, own, centre,
    step(dt, camera) {
      const near = camera.position.distanceTo(centre) < 45 && camera.position.y > -6;
      if (near !== active) {
        active = near; for (const m of meshes) m.visible = near; water.U.cutOn.value = near && CUT ? 1 : 0;
        // (back in step with the sea's clock)
        if (near) sea.U.t0.value = water.time - liquid.U.time.value;
      }
      if (!active) return;
      // (by the page's own time, its sea's clock held to the page's, so the waves it is fed and the ones drawn are the same)
      const h = Math.min(dt, 1 / 30); sea.U.t0.value = water.time - liquid.U.time.value; liquid.step(h, 'auto'); white.step(h);
    },
    // before the picture is drawn
    update(camera) { if (active) surface.update(camera); },
  };
}
