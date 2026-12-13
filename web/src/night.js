// The reef at night, under water: dark enough that the living light carries it.
//
// - A dive torch on the camera: white (the colours come back close up; the water takes the reds again on the way back),
//   or blue, under which the corals and anemones fluoresce green, orange and red.
// - Dinoflagellates: tens of thousands of specks in the water round the eye, each flaring blue-green when the water round it is
//   stirred: by the camera moving through it, by fish swimming (every fish's speed splatted into a grid round the eye, a
//   speck flares when its cell's water moves fast enough), by the sharks and the big fish, by the surge over the bottom.
//   Each flash fades in a third of a second and the speck rests a few seconds before it can flash again.
// - Ostracods: here and there a string of blue dots rising off the reef, the mucus of a tiny crustacean's courtship, glowing
//   and fading.
// - Comb jellies drifting with the current, their eight comb rows rippling with travelling light.
// (Flashlight fish blink in the wall's crevices: fish.js draws them, with their light organs.)
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, float, int, uint, vec2, vec3, vec4, uniform, uniformArray, instancedArray, instanceIndex, attribute, positionGeometry, positionWorld, normalWorld, cameraPosition, uv, mix, smoothstep, clamp, max, min, abs, sin, cos, fract, floor, normalize, length, dot, hash, select, atomicMax, atomicStore, atomicLoad, exp, pow, mx_noise_float } from 'three/tsl';
import { buildCreature } from 'daedala/solvers/creature';

export function createNight(renderer, { camera, water, fish, flow, ground, level = 0 }) {
  const group = new THREE.Group(); group.name = 'night';
  const U = { on: uniform(0), torch: uniform(0), blue: uniform(0), pos: uniform(new THREE.Vector3()), dir: uniform(new THREE.Vector3(0, 0, -1)), cosA: uniform(Math.cos(0.42)), time: uniform(0), dt: uniform(1 / 60), cam: uniform(new THREE.Vector3()), camPrev: uniform(new THREE.Vector3()), camSpeed: uniform(0), surge: uniform(0) };

  // ---- the torch: a spot on the camera
  const torch = new THREE.SpotLight(0xffffff, 0, 30, 0.42, 0.55, 1.6);
  torch.castShadow = false; torch.position.set(0, 0, 0); torch.target.position.set(0, 0, -1);
  camera.add(torch, torch.target);
  const white = new THREE.Color(1.0, 0.94, 0.85), blueC = new THREE.Color(0.18, 0.32, 1.0);
  const tint = new THREE.Color();
  const torchColour = uniform(new THREE.Color(0, 0, 0));
  // how strongly the blue torch reaches a point (for the fluorescence): in its cone, falling off with distance and the water
  const blueAt = (p = positionWorld) => {
    const d = p.sub(U.pos), L = length(d), c = dot(d.div(max(L, 1e-3)), U.dir);
    return U.blue.mul(smoothstep(U.cosA, U.cosA.add(0.12), c)).mul(float(14).div(L.mul(L).add(1.5))).mul(water.medium.beam(L).z);
  };
  // fluorescence: a colour, glowing where the blue torch falls (patchy: not every colony glows alike)
  const fluo = (col, patch = 1) => vec3(...col).mul(blueAt()).mul(mix(float(1), smoothstep(0.35, 0.7, mx_noise_float(positionWorld.mul(1.7)).mul(0.5).add(0.5)), patch));

  // ---- dinoflagellates
  const N = 64000, BOX = 16, G = 16, CELL = BOX / G;
  const P0 = new Float32Array(N * 4); for (let i = 0; i < N; i++) { P0[i * 4] = Math.random() * BOX; P0[i * 4 + 1] = Math.random() * BOX; P0[i * 4 + 2] = Math.random() * BOX; P0[i * 4 + 3] = Math.random(); }
  // (each speck's place in a box that wraps round the eye: x, y, z in 0..BOX, w its own threshold; its glow and rest)
  const sp = instancedArray(P0, 'vec4'), glow = instancedArray(N, 'vec4');
  const grid = instancedArray(G * G * G, 'uint').toAtomic(), origin = uniform(new THREE.Vector3());
  const NB = fish.count, bpos = fish.boids.buffers.pos, bvel = fish.boids.buffers.vel;
  const ND = 16, dist = uniformArray(Array.from({ length: ND }, () => new THREE.Vector4(0, -1e4, 0, 0)), 'vec4');
  const clearGrid = Fn(() => { atomicStore(grid.element(instanceIndex), uint(0)); })().compute(G * G * G);
  // every fish near the eye marks its cell with its speed (cm/s)
  const splat = Fn(() => {
    const p = bpos.element(instanceIndex).xyz, c = floor(p.sub(origin).div(CELL));
    If(c.x.greaterThanEqual(0).and(c.y.greaterThanEqual(0)).and(c.z.greaterThanEqual(0)).and(c.x.lessThan(G)).and(c.y.lessThan(G)).and(c.z.lessThan(G)), () => {
      const k = int(c.x).add(int(c.y).mul(G)).add(int(c.z).mul(G * G));
      atomicMax(grid.element(k), uint(length(bvel.element(instanceIndex).xyz).mul(100)));
    });
  })().compute(NB);
  const wrap = v => v.sub(floor(v.div(BOX)).mul(BOX));
  const sdfT = fish.sdf.tsl;
  const sparkPass = Fn(() => {
    const s = sp.element(instanceIndex), gl = glow.element(instanceIndex);
    // drifting with the water, kept in a box round the eye (a speck left behind comes back in ahead)
    const base = U.cam.sub(vec3(BOX / 2)), world = base.add(wrap(s.xyz.add(flow(s.xyz).mul(U.dt)).sub(base))).toVar();
    // the stir here: the camera passing (within 0.9 m of its path this frame, by its speed), fish (their cell's fastest),
    // the big animals, the surge over the bottom
    // (the diver's hands and fins stir the water round the eye and a little ahead and below it as it moves)
    const a = U.cam.sub(vec3(0, 0.35, 0)), b = U.cam.add(U.dir.mul(1.6)).sub(vec3(0, 0.5, 0)), ab = b.sub(a), t = clamp(dot(world.sub(a), ab).div(max(dot(ab, ab), 1e-6)), 0, 1), dc = length(world.sub(a.add(ab.mul(t))));
    const stir = smoothstep(1.1, 0.25, dc).mul(U.camSpeed.mul(1.3)).toVar();
    const c = floor(world.sub(origin).div(CELL));
    If(c.x.greaterThanEqual(0).and(c.y.greaterThanEqual(0)).and(c.z.greaterThanEqual(0)).and(c.x.lessThan(G)).and(c.y.lessThan(G)).and(c.z.lessThan(G)), () => {
      const n = uint(0).toVar(); n.assign(atomicLoad(grid.element(int(c.x).add(int(c.y).mul(G)).add(int(c.z).mul(G * G)))));
      stir.assign(max(stir, float(n).div(100).mul(0.9)));
    });
    Loop(ND, ({ i }) => { const d = dist.element(i); If(length(d.xyz.sub(world)).lessThan(d.w), () => { stir.assign(max(stir, float(1.2))); }); });
    // (the surge: specks within half a metre of the bottom flare now and then at its peaks)
    const nearBottom = smoothstep(0.7, 0.15, sdfT.distance(world));
    const lucky = select(hash(instanceIndex.add(int(U.time.mul(4)).mul(7919))).greaterThan(0.99), float(1), float(0));
    stir.assign(max(stir, nearBottom.mul(U.surge).mul(lucky)));
    const rest = gl.y.sub(U.dt);
    const fire = stir.greaterThan(s.w.mul(0.25).add(0.18)).and(rest.lessThanEqual(0)).and(world.y.lessThan(level - 0.2));
    const g = select(fire, float(1), gl.x.mul(exp(U.dt.negate().div(0.32))));
    gl.assign(vec4(g, select(fire, hash(instanceIndex.add(7)).mul(2.5).add(1.5), max(rest, 0)), 0, 0));
    s.assign(vec4(world, s.w));
  })().compute(N);
  {
    const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const s = sp.element(instanceIndex), g = glow.element(instanceIndex).x;
    m.positionNode = s.xyz;
    m.scaleNode = float(0.03).mul(g.mul(0.7).add(0.5)).mul(select(g.greaterThan(0.02), float(1), float(0)));
    const d = length(uv().sub(0.5)), dot_ = smoothstep(0.5, 0.0, d);
    m.colorNode = vec3(0.12, 0.7, 1.0).mul(g.mul(g)).mul(14).mul(U.on);
    m.opacityNode = dot_.mul(dot_);
    const sprites = new THREE.Sprite(m); sprites.count = N; sprites.frustumCulled = false; sprites.name = 'dinoflagellates'; sprites.renderOrder = 8;
    group.add(sprites);
  }

  // ---- ostracods: strings of rising blue dots
  const NO = 36, DOTS = 12, ost = uniformArray(Array.from({ length: NO }, () => new THREE.Vector4(0, -1e4, 0, -100)), 'vec4');
  {
    const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const o = ost.element(int(instanceIndex).div(DOTS)), k = float(int(instanceIndex).mod(DOTS)), age = U.time.sub(o.w).sub(k.mul(0.09));
    const sway = vec3(sin(k.mul(0.7).add(o.x)).mul(0.03), k.mul(0.045), cos(k.mul(0.6).add(o.z)).mul(0.03));
    m.positionNode = o.xyz.add(sway);
    const b = select(age.greaterThan(0), exp(age.negate().div(1.1)), float(0));
    m.scaleNode = float(0.022).mul(select(b.greaterThan(0.01), float(1), float(0)));
    m.colorNode = vec3(0.1, 0.45, 1.0).mul(b).mul(3.5).mul(U.on);
    const d = length(uv().sub(0.5)); m.opacityNode = smoothstep(0.5, 0.0, d).pow(2);
    const sprites = new THREE.Sprite(m); sprites.count = NO * DOTS; sprites.frustumCulled = false; sprites.name = 'ostracods'; sprites.renderOrder = 8;
    group.add(sprites);
  }

  // ---- comb jellies
  const NJ = 26, jel = [];
  {
    const c = buildCreature({ preset: 'comb-jelly' }), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(c.P, 3)); geo.setAttribute('spine', new THREE.BufferAttribute(c.spine, 1)); geo.setAttribute('side', new THREE.BufferAttribute(c.side, 1)); geo.setAttribute('fin', new THREE.BufferAttribute(c.fin, 1));
    geo.setIndex(new THREE.BufferAttribute(c.index, 1)); geo.computeVertexNormals();
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.35, metalness: 0, side: THREE.DoubleSide });
    const s = attribute('spine', 'float'), sd = attribute('side', 'float'), row = smoothstep(7.5, 8, attribute('fin', 'float'));
    // the combs: light running down each row (a rainbow under the torch, a blue-green glow in the dark)
    const wave = fract(s.mul(3).sub(U.time.mul(1.4)).add(sd.mul(8).floor().mul(0.37)));
    const hue = wave.mul(6.283), rainbow = vec3(sin(hue).mul(0.5).add(0.5), sin(hue.add(2.1)).mul(0.5).add(0.5), sin(hue.add(4.2)).mul(0.5).add(0.5));
    const pulse = smoothstep(0.0, 0.15, wave).mul(smoothstep(0.5, 0.15, wave));
    const lit = blueAt().add(U.torch.mul(0.6));
    m.colorNode = vec3(0.22, 0.28, 0.3);
    m.emissiveNode = mix(vec3(0.1, 0.9, 0.8).mul(pulse).mul(1.6), rainbow.mul(pulse.add(0.3)).mul(0.9), clamp(lit, 0, 1)).mul(row).mul(U.on).add(vec3(0.02, 0.05, 0.06).mul(U.on));
    m.opacityNode = mix(float(0.12), float(0.8), row);
    const im = new THREE.InstancedMesh(geo, m, NJ); im.frustumCulled = false; im.name = 'comb_jellies'; im.renderOrder = 7;
    group.add(im);
    for (let i = 0; i < NJ; i++) jel.push({ p: new THREE.Vector3(), s: 0.08 + Math.random() * 0.12, spin: Math.random() * 6, rate: (Math.random() - 0.5) * 0.3, bob: Math.random() * 6 });
    jel.im = im;
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), F = new THREE.Vector3(), E = new THREE.Euler();
  let mode = 0, placed = false, strength = 1; let spread = null;
  const respawnOst = (o, now) => { const a = Math.random() * 6.28, r = 2 + Math.random() * 9, x = camera.position.x + Math.cos(a) * r, z = camera.position.z + Math.sin(a) * r, g = ground(x, z); o.set(x, Math.min(g + 0.3 + Math.random() * 2.5, level - 0.5), z, now + Math.random() * 0.3); };
  return {
    group, U, fluo, blueAt, torch, jellies: jel,
    // (for checks: how many specks glow now, and where the first glowing one is)
    async probe() { const g = new Float32Array(await renderer.getArrayBufferAsync(glow.value)), p = new Float32Array(await renderer.getArrayBufferAsync(sp.value)); let n = 0, at = null; for (let i = 0; i < N; i++) if (g[i * 4] > 0.05) { n++; at ??= [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]]; } return { glowing: n, at, first: [p[0], p[1], p[2]], cam: U.cam.value.toArray(), speed: U.camSpeed.value }; },
    get mode() { return mode; },
    // 0 off, 1 white, 2 blue
    setTorch(k, s = 1, angle = null) { mode = k; strength = s; spread = angle; },
    setDisturber(k, at, radius) { dist.array[k].set(at[0], at[1], at[2], radius); },
    step(dt, t, { night, under, surge = 0, balance = null }) {
      const on = night && under;
      U.on.value = on ? 1 : 0; group.visible = on;
      // the torch: on only under water (the light would be lost in the air), its colour by mode. White reads white: the eye's
      // balance against the water's blue (balance, the gains on red, green, blue) would turn a plain white torch pink close up,
      // so its light is given the inverse
      const tm = under ? mode : 0;
      if (tm === 1 && balance) { tint.setRGB(white.r / Math.max(balance.x, 1e-3), white.g / Math.max(balance.y, 1e-3), white.b / Math.max(balance.z, 1e-3)); tint.multiplyScalar(1 / Math.max(tint.r, tint.g, tint.b)); }
      torch.color.copy(tm === 1 ? (balance ? tint : white) : tm === 2 ? blueC : white); torch.intensity = tm ? (night ? 11 : 14) * strength : 0; torch.decay = night ? 1.6 : 1.0; torch.angle = spread ?? (strength < 0.5 ? 0.75 : 0.42);
      U.torch.value = tm === 1 ? 1 : 0; U.blue.value = tm === 2 ? 1 : 0;
      camera.getWorldDirection(F); U.dir.value.copy(F); U.pos.value.copy(camera.position);
      U.time.value = t; U.dt.value = Math.min(dt, 1 / 20); U.surge.value = surge;
      if (!on) { U.camPrev.value.copy(camera.position); return; }
      U.camPrev.value.copy(U.cam.value.lengthSq() ? U.cam.value : camera.position); U.cam.value.copy(camera.position);
      U.camSpeed.value = Math.min(U.cam.value.distanceTo(U.camPrev.value) / Math.max(dt, 1e-3), 6);
      origin.value.copy(camera.position).subScalar(BOX / 2);
      renderer.compute([clearGrid, splat, sparkPass]);
      // ostracods: each string lives a few seconds, then another starts somewhere near
      for (const o of ost.array) if (t - o.w > 3.2 + Math.random() * 4) respawnOst(o, t + Math.random() * 2);
      // comb jellies: spread round the eye at first, then drifting with the current, bobbing, turning slowly; any left far
      // behind comes back ahead
      for (const j of jel) {
        if (!placed || j.p.distanceTo(camera.position) > 26) { const a = Math.random() * 6.28, r = 3 + Math.random() * 14; j.p.set(camera.position.x + Math.cos(a) * r, 0, camera.position.z + Math.sin(a) * r); const g = ground(j.p.x, j.p.z); j.p.y = Math.min(level - 1, g + 1 + Math.random() * Math.max(1, Math.min(10, level - 1.5 - g))); }
        j.p.x += 0.12 * dt; j.p.y += Math.sin(t * 0.4 + j.bob) * 0.03 * dt; j.spin += j.rate * dt;
        Q.setFromEuler(E.set(Math.sin(t * 0.3 + j.bob) * 0.25, j.spin, Math.cos(t * 0.27 + j.bob) * 0.2)); S.setScalar(j.s);
        jel.im.setMatrixAt(jel.indexOf(j), M.compose(j.p, Q, S));
      }
      placed = true; jel.im.instanceMatrix.needsUpdate = true;
    },
  };
}
