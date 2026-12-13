// Sea stars and urchins, where the bake settled them.
//
// Sea stars: blue Linckia (five long round arms) on the sand and rubble, a few cushion stars; bodies from Daedala's creature
// presets, their arms lying on the bottom whatever its shape (each vertex set on the height field, read in the shader), each
// creeping slowly its own way, the tips of its arms lifting in turn.
// Urchins: long-spined black Diadema in the crevices and at the feet of the bommies, a few together; their spines sway with
// the surge and swing toward the diver as the camera comes near (as Diadema turn their spines toward a shadow); pencil urchins
// (thick blunt red-brown spines) and collector urchins (short spines, white-tipped, bits of rubble carried on top).
import * as THREE from 'three/webgpu';
import { buildCreature, swimNode } from 'daedala/solvers/creature';
import { attribute, positionLocal, positionGeometry, cameraPosition, uniform, texture, vec2, vec3, vec4, float, mix, smoothstep, clamp, normalize, length, sin, cos, hash, abs, max, mx_noise_float, mx_worley_noise_float, step } from 'three/tsl';


export function createReefKin(manifest, packs, { current }) {
  const group = new THREE.Group(); group.name = 'reefkin';
  const pl = packs.placed, K = manifest.life.kinds, I = manifest.inner, [NX, NZ] = I.dims;
  const time = uniform(0), surge = uniform(0);
  // the bottom's heights as a texture (half floats, filtered), for laying arms on it
  const hh = new Uint16Array(NX * NZ); for (let i = 0; i < NX * NZ; i++) hh[i] = THREE.DataUtils.toHalfFloat(packs.inner.height[i]);
  const hTex = new THREE.DataTexture(hh, NX, NZ, THREE.RedFormat, THREE.HalfFloatType); hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true;
  const groundAt = xz => texture(hTex, xz.sub(vec2(I.origin[0], I.origin[2])).div(vec2(NX * I.dx, NZ * I.dx))).r;
  const of = name => { const k = K.indexOf(name), out = []; for (let i = 0; i < pl.kind.length; i++) if (pl.kind[i] === k) out.push(i); return out; };

  // ---- sea stars
  const stars = [];
  for (const [kind, preset] of [['linckia', 'linckia'], ['cushion', 'cushion-star']]) {
    const list = of(kind); if (!list.length) continue;
    const c = buildCreature({ preset }), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(c.P, 3)); geo.setAttribute('spine', new THREE.BufferAttribute(c.spine, 1)); geo.setAttribute('side', new THREE.BufferAttribute(c.side, 1)); geo.setAttribute('fin', new THREE.BufferAttribute(c.fin, 1));
    geo.setIndex(new THREE.BufferAttribute(c.index, 1)); geo.computeVertexNormals();
    const im = new THREE.InstancedMesh(geo, null, list.length), phase = new Float32Array(list.length), tint = new Float32Array(list.length);
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0 });
    const g = positionGeometry, off = swimNode({ spine: attribute('spine', 'float'), side: attribute('side', 'float'), fin: attribute('fin', 'float'), position: g }, { phase: time.mul(0.5).add(attribute('phase', 'float')), speed: float(0.2), mode: 'crawl' });
    // (placed, then each vertex set on the bottom under it: the arms follow every bump; its own height kept above that)
    const placed = positionLocal, sc = attribute('scl', 'float');
    m.positionNode = vec3(placed.x, groundAt(placed.xz).add(g.y.add(off.y).mul(sc)).add(0.004), placed.z);
    const tn = attribute('tnt', 'float');
    if (kind === 'linckia') {
      // royal blue, a little darker beneath and toward the tips' pale ends, fine granules
      const gran = smoothstep(0.3, 0.05, mx_worley_noise_float(positionLocal.mul(90)));
      m.colorNode = mix(vec3(0.05, 0.2, 0.75), vec3(0.12, 0.32, 0.9), tn).mul(gran.mul(0.15).add(0.9)).mul(mix(float(1), float(1.25), smoothstep(0.85, 1.0, attribute('spine', 'float'))));
    } else {
      // orange-tan with darker knobs in a net
      const knobs = smoothstep(0.22, 0.08, mx_worley_noise_float(positionLocal.mul(40)));
      m.colorNode = mix(mix(vec3(0.75, 0.35, 0.08), vec3(0.55, 0.3, 0.12), tn), vec3(0.3, 0.12, 0.05), knobs.mul(0.6));
    }
    im.material = m;
    const S = new THREE.Vector3(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), M4 = new THREE.Matrix4(), scl = new Float32Array(list.length);
    const state = list.map((i, k) => { const s = pl.scale[i]; scl[k] = s; phase[k] = (i * 0.618) % 6.28; tint[k] = (i * 0.37) % 1; return { x: pl.P[i * 3], z: pl.P[i * 3 + 2], yaw: pl.yaw[i], s, speed: 0.008 + 0.006 * ((i * 0.13) % 1), turn: 0 }; });
    geo.setAttribute('phase', new THREE.InstancedBufferAttribute(phase, 1)); geo.setAttribute('tnt', new THREE.InstancedBufferAttribute(tint, 1)); geo.setAttribute('scl', new THREE.InstancedBufferAttribute(scl, 1));
    const update = dt => { state.forEach((st, k) => { st.turn += (Math.sin(time.value * 0.05 + k) * 0.02 - st.turn) * dt; st.yaw += st.turn * dt; st.x += Math.cos(st.yaw) * st.speed * dt; st.z += Math.sin(st.yaw) * st.speed * dt; im.setMatrixAt(k, M4.compose(P.set(st.x, 0, st.z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -st.yaw), S.set(st.s, 1, st.s))); }); im.instanceMatrix.needsUpdate = true; };
    update(0); im.frustumCulled = false; im.receiveShadow = true; im.castShadow = true; im.name = kind;
    group.add(im); stars.push(update);
  }

  // ---- urchins: one mesh for all, each vertex knowing its urchin (centre, size, kind) and, for a spine, its rest direction
  // and how far along it is
  const U = [], add = (kind, i) => U.push({ kind, p: [pl.P[i * 3], pl.P[i * 3 + 1], pl.P[i * 3 + 2]], s: pl.scale[i], seed: (i * 0.618) % 1 });
  for (const i of of('diadema')) add(0, i); for (const i of of('pencil')) add(1, i); for (const i of of('collector')) add(2, i);
  if (U.length) {
    const pos = [], cen = [], dir = [], par = [], idx = [];
    const rnd = (s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(29);
    // [test radius, spines, spine length, spine thickness at the base] per kind, at scale 1
    const KINDS = [[0.035, 90, 0.22, 0.0035], [0.045, 16, 0.075, 0.007], [0.055, 220, 0.018, 0.0025]];
    for (const u of U) {
      const [R, NS, L, W] = KINDS[u.kind], s = u.s;
      // the test: a low dome (an icosphere's points squashed), sitting on the rock
      const ico = new THREE.IcosahedronGeometry(1, 2), ip = ico.attributes.position, b = pos.length / 3;
      for (let v = 0; v < ip.count; v++) { pos.push(ip.getX(v) * R * s, Math.max(ip.getY(v), -0.3) * R * s * 0.8 + R * s * 0.55, ip.getZ(v) * R * s); cen.push(...u.p); dir.push(0, 0, 0); par.push(u.kind, 0, u.seed, 0); }
      const ii = ico.index ? ico.index.array : Array.from({ length: ip.count }, (_, k) => k); for (const k of ii) idx.push(b + k);
      // the spines: thin pyramids from the test's surface outward (upper hemisphere mostly; Diadema's longest on top)
      for (let k = 0; k < NS; k++) {
        const y = 1 - (k + 0.5) / NS * (u.kind === 2 ? 1.1 : 1.25), r = Math.sqrt(Math.max(0, 1 - y * y)), a = k * 2.39996, d = [Math.cos(a) * r, Math.max(y, -0.15), Math.sin(a) * r], dl = Math.hypot(...d), dn = d.map(v => v / dl);
        const len = L * s * (u.kind === 0 ? (0.6 + 0.4 * Math.max(0, dn[1])) : 1) * (0.8 + 0.4 * rnd()), w = W * s, base = [dn[0] * R * s, dn[1] * R * s * 0.8 + R * s * 0.55, dn[2] * R * s];
        const ref = Math.abs(dn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], t1 = [dn[1] * ref[2] - dn[2] * ref[1], dn[2] * ref[0] - dn[0] * ref[2], dn[0] * ref[1] - dn[1] * ref[0]], tl = Math.hypot(...t1), T1 = t1.map(v => v / tl), T2 = [dn[1] * T1[2] - dn[2] * T1[1], dn[2] * T1[0] - dn[0] * T1[2], dn[0] * T1[1] - dn[1] * T1[0]];
        const bb = pos.length / 3;
        for (let q = 0; q < 3; q++) { const aa = q / 3 * 2 * Math.PI; pos.push(base[0] + (T1[0] * Math.cos(aa) + T2[0] * Math.sin(aa)) * w, base[1] + (T1[1] * Math.cos(aa) + T2[1] * Math.sin(aa)) * w, base[2] + (T1[2] * Math.cos(aa) + T2[2] * Math.sin(aa)) * w); cen.push(...u.p); dir.push(...dn); par.push(u.kind, 0, u.seed, len); }
        pos.push(...base); cen.push(...u.p); dir.push(...dn); par.push(u.kind, 1, u.seed, len);   // (the tip: placed in the shader)
        idx.push(bb, bb + 1, bb + 3, bb + 1, bb + 2, bb + 3, bb + 2, bb, bb + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('cen', new THREE.Float32BufferAttribute(cen, 3)); geo.setAttribute('sdir', new THREE.Float32BufferAttribute(dir, 3)); geo.setAttribute('par', new THREE.Float32BufferAttribute(par, 4));
    geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
    const c = attribute('cen', 'vec3'), d0 = attribute('sdir', 'vec3'), pr = attribute('par', 'vec4'), kind = pr.x, isTip = pr.y, seed = pr.z, len = pr.w, g = positionGeometry;
    // the spine's direction now: swaying with the surge (each its own phase), swung toward the camera when it is near
    // (Diadema most, the others hardly), never into the rock (kept above the horizontal a little)
    const toCam = normalize(cameraPosition.sub(c)), near = smoothstep(2.6, 0.8, length(cameraPosition.sub(c))).mul(select3(kind, 0.75, 0.15, 0.05));
    const sway = vec3(sin(time.mul(0.8).add(seed.mul(30)).add(d0.x.mul(4))), 0, cos(time.mul(0.7).add(seed.mul(17)).add(d0.z.mul(4)))).mul(surge.mul(0.12).add(0.04)).mul(select3(kind, 1, 0.2, 0.3));
    const dnow = normalize(d0.add(toCam.mul(near)).add(sway)), dfix = normalize(vec3(dnow.x, max(dnow.y, -0.1), dnow.z));
    m.positionNode = c.add(mix(g, g.add(dfix.mul(len)), isTip));
    // colours: Diadema black (a blue sheen on the spines), the pencil urchin red-brown, the collector dark purple with white tips
    const al = isTip;
    m.colorNode = select3(kind, vec3(0.02, 0.02, 0.025), mix(vec3(0.35, 0.08, 0.05), vec3(0.6, 0.25, 0.12), al), mix(vec3(0.12, 0.04, 0.12), vec3(0.95, 0.92, 0.88), al));
    m.emissiveNode = select3(kind, vec3(0.0, 0.02, 0.06).mul(al), vec3(0), vec3(0));
    m.roughnessNode = select3(kind, float(0.25), float(0.6), float(0.5));
    const mesh = new THREE.Mesh(geo, m); mesh.name = 'urchins'; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }
  function select3(k, a, b, c) { const A = typeof a === 'number' ? float(a) : a, B = typeof b === 'number' ? float(b) : b, C = typeof c === 'number' ? float(c) : c; return mix(mix(A, B, step(0.5, k)), C, step(1.5, k)); }
  return {
    group, counts: { stars: stars.length, urchins: U.length },
    step(dt, t, surgeNow = 0) { time.value = t; surge.value = surgeNow; for (const u of stars) u(dt); },
  };
}
