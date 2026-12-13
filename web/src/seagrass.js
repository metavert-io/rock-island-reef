// Seagrass meadows in the sand: thousands of blades on Daedala's strands, each springing back upright, leaning into the
// current (the live flow), swaying with the surge from the waves overhead, kept out of the rock; drawn as ribbons from the
// strand buffer, green darkening at the base, the tips yellowing and fringed with epiphytes.
import * as THREE from 'three/webgpu';
import { createStrands, strandRibbons } from 'daedala/solvers/strands';
import { float, vec3, mix, smoothstep, hash, instanceIndex, transformNormalToView, positionWorld, mx_noise_float } from 'three/tsl';

export function createSeagrass(renderer, manifest, packs, { flow, sdf, level, count = 36000 }) {
  const f = manifest.inner, [NX, NZ] = f.dims, dx = f.dx, [ox, , oz] = f.origin, H = packs.inner.height, S = packs.inner.sand, Z = packs.inner.zone;
  const roots = [], dirs = [], lengths = [];
  const rnd = (s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(17);
  const meadow = (x, z) => Math.sin(x * 0.13 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.11 - Math.sin(x * 0.05) * 1.6);
  let tries = 0;
  while (roots.length / 3 < count && tries++ < count * 80) {
    // meadows in the lagoon's sand round the island and in the flat's sand patches near the dive
    const x = -110 + rnd() * 120, z = -110 + rnd() * 160, i = Math.floor((x - ox) / dx), k = Math.floor((z - oz) / dx);
    if (i < 0 || k < 0 || i >= NX || k >= NZ) continue;
    const c = k * NX + i, y = H[c];
    if (S[c] < 0.75 || y > -1.6 || y < -9 || Z[c] === 4 || meadow(x, z) < 0.15) continue;
    // a clump: four shoots from one rhizome, fanning out a little
    const L = 0.22 + rnd() * 0.3;
    for (let j = 0; j < 4; j++) { const a = rnd() * 6.28; roots.push(x + Math.cos(a) * 0.04, y + 0.01, z + Math.sin(a) * 0.04); dirs.push(Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25); lengths.push(L * (0.75 + rnd() * 0.4)); }
  }
  const strands = createStrands(renderer, { roots: Float32Array.from(roots), dirs: Float32Array.from(dirs), lengths: Float32Array.from(lengths), nodes: 5, buoyancy: 1.2, drag: 6, restore: 1.6, stiffness: 0.45, friction: 0.5, radius: 0.02,
    level: () => level, flow: p => flow(p), sdf: sdf.tsl, surge: { amplitude: [0.16, 0, 0.05], period: 8, wavelength: 50 } });
  const rib = strandRibbons(strands, { ribbons: 2, width: t => float(0.0055).mul(float(1).sub(t.mul(0.35))) });
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.6, metalness: 0 });
  m.positionNode = rib.positionNode;
  m.normalNode = transformNormalToView(rib.normalNode);
  const tone = hash(instanceIndex).mul(0.35).add(0.8), epi = smoothstep(0.6, 0.85, mx_noise_float(positionWorld.mul(40.0)).mul(0.5).add(0.5)).mul(rib.along);
  m.colorNode = mix(mix(vec3(0.05, 0.12, 0.03), vec3(0.18, 0.38, 0.08), smoothstep(0.0, 0.5, rib.along)), vec3(0.45, 0.42, 0.15), smoothstep(0.75, 1.0, rib.along)).mul(tone).mul(epi.mul(-0.4).add(1));
  m.emissiveNode = vec3(0.02, 0.05, 0.01).mul(rib.along);
  const mesh = new THREE.Mesh(rib.geometry, m); mesh.count = strands.count; mesh.name = 'seagrass';
  // (drawn from the strands' buffers: bounded by a sphere round the meadows so it is skipped when they are out of view)
  { const pts = []; for (let i = 0; i < roots.length; i += 12) pts.push(new THREE.Vector3(roots[i], roots[i + 1], roots[i + 2])); rib.geometry.boundingSphere = new THREE.Sphere().setFromPoints(pts); rib.geometry.boundingSphere.radius += 0.8; }
  return { mesh, strands, count: strands.count, step(dt) { strands.step(Math.min(dt, 1 / 30)); } };
}
