// The water, live: Daedala's ocean (wind waves on a repeating tile, baked into textures every frame) drawn on rings round the
// camera; seen from above it reflects the sky and lets the bottom show through, turquoise over sand and deep blue over the
// wall; seen from below it is Snell's window, the sky squeezed into a bright circle overhead with the water mirrored round it.
// Under it, Daedala's medium: every surface dimmed and tinted along the water a line of sight crosses (reds first), the sun's
// and the sky's light dimmed by depth, light shafts in the water; and Daedala's caustics, computed from the same waves, netting
// the sand and the coral with light.
import * as THREE from 'three/webgpu';
import { createOcean } from 'daedala/solvers/ocean';
import { createCaustics } from 'daedala/solvers/caustics';
import { createMedium } from 'daedala/solvers/medium';
import { Fn, positionLocal, positionWorld, positionView, viewportDepthTexture, perspectiveDepthToViewZ, cameraNear, cameraFar, cameraPosition, normalWorld, screenUV, viewportSharedTexture, texture, cubeTexture, vec2, vec3, vec4, float, mix, max, min, clamp, exp, pow, abs, dot, normalize, length, smoothstep, uniform, time, select, output, transformNormalToView, mx_noise_float, hash, fract, sin, Loop, uniformArray } from 'three/tsl';

export function createWater(renderer, manifest, { env }) {
  const noCaustics = new URLSearchParams(location.search).has('nocaustics');
  const TILE = 64;
  // the lagoon's sea: a light trade wind over a short fetch, a low swell from the open Pacific round the reef
  const ocean = createOcean({ wind: 5.5, heading: 0.35, fetch: 9000, swell: { height: 0.35, period: 9, heading: 0.15 }, choppiness: 0.6, components: 40, swellComponents: 6, tile: TILE, seed: 7 });
  const baked = ocean.bake(renderer, 512);
  const U = { time: ocean.tsl.uniforms.time, camUnder: uniform(0), rain: uniform(0), chop: uniform(0), level: uniform(0), cut: uniform(new THREE.Vector4(0, 0, 0, 0)), cutOn: uniform(0),
    sunDir: uniform(new THREE.Vector3(0, 1, 0)), sunColor: uniform(new THREE.Color(1, 1, 1)), skyLight: uniform(new THREE.Color(0.5, 0.6, 0.8)), night: uniform(0) };
  // clear oceanic water off an outer reef (between Jerlov I and IB): forty-odd metres
  const medium = createMedium({ type: { chl: 0.06, cdom: 0.006, particles: 0.015, mineral: 0.01 }, level: 0, sunDir: new THREE.Vector3(0, 1, 0), bodyGain: 0.42, shaftGain: 0.35, phaseG: 0.78 });
  medium.U.sunDir = U.sunDir;
  // the ripples the wave tile is too coarse for (wavelengths of 30 cm to 2 m, the short end of the wind's spectrum): they
  // make the fine bright net on a shallow bottom. Each on the tile's lattice (so they repeat with it), travelling at its own
  // speed (gravity and surface tension), steeper the shorter
  // (the caustics have a sea of their own on a smaller tile, the same wind, so their net is fine: 2 cm texels)
  const CT = 24, csea = createOcean({ wind: 5.5, heading: 0.35, fetch: 9000, choppiness: 0.6, components: 40, swellComponents: 0, tile: CT, seed: 11 });
  const RN = 28, rip = [], rr = (s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(91);
  for (let i = 0; i < RN; i++) {
    const lam = 0.3 * Math.pow(7, rr()), th = 0.35 + (rr() + rr() + rr() - 1.5) * 1.4, k0 = 2 * Math.PI / lam;
    const kx = Math.round(k0 * Math.cos(th) * CT / (2 * Math.PI)) * 2 * Math.PI / CT, kz = Math.round(k0 * Math.sin(th) * CT / (2 * Math.PI)) * 2 * Math.PI / CT, k = Math.hypot(kx, kz) || 1;
    const w = Math.sqrt(9.81 * k + 7.28e-5 * k * k * k), a = (0.025 + 0.03 * rr()) / k;
    rip.push(new THREE.Vector4(kx, kz, a, w)); rip.push(new THREE.Vector4(rr() * 6.283, 0, 0, 0));
  }
  const ripU = uniformArray(rip, 'vec4'), ripAmp = uniform(1);
  const rippleHeight = (xz, t) => {
    const h = float(0).toVar();
    Loop(RN, ({ i }) => { const w = ripU.element(i.mul(2)), ph = ripU.element(i.mul(2).add(1)).x; h.addAssign(w.z.mul(sin(w.x.mul(xz.x).add(w.y.mul(xz.y)).sub(w.w.mul(t)).add(ph)))); });
    return h.mul(ripAmp);
  };
  // caustics from the same waves and their ripples (the ocean repeats over its tile, so the caustics do too)
  const caustics = createCaustics(renderer, { height: xz => csea.tsl.height(xz, U.time).add(rippleHeight(xz, U.time)), tile: CT, res: 1024, rays: 1, depths: [1.2, 3, 6, 12, 24], dispersion: 0.003, iterations: 1 });
  caustics.U.sun = U.sunDir;

  // ---- what the water does to everything seen through it (the scene's fog node): the part of the line of sight under the
  // surface is the medium's; above it, the air's haze over the lagoon
  const haze = uniform(new THREE.Color(0.7, 0.8, 0.9)), hazeD = uniform(0.00045);
  const fogNode = Fn(() => {
    const p = positionWorld, col = output.rgb;
    const air = (() => { const L = length(p.sub(cameraPosition)); return mix(col, haze, float(1).sub(exp(L.mul(hazeD).negate())).mul(0.92)); })();
    const under = U.camUnder.greaterThan(0.5).or(p.y.lessThan(U.level));
    const wet = medium.fog(col, p, cameraPosition, U.camUnder.greaterThan(0.5));
    // (the air's haze still lies over what is seen down through the surface from far off)
    // (under water, what lies far off goes over into the background's blue itself, so the far reef and the deep floor meet the
    // open water without a seam: the fog at a hundred metres and the background's at its fixed distance differed)
    const Lw = length(p.sub(cameraPosition)), wetDeep = mix(wet, background(normalize(p.sub(cameraPosition))), smoothstep(60, 180, Lw));
    const wetFar = select(U.camUnder.greaterThan(0.5), wetDeep, mix(wet, haze, float(1).sub(exp(Lw.mul(hazeD).negate())).mul(0.92)));
    return vec4(select(under, wetFar, air), output.a);
  })();

  // ---- the light: the sun's and the sky's under water (dimmed and tinted by depth), the sun's netted by the caustics
  const causticGain = uniform(1.5);
  // (deeper, the sun's disc and the many waves soften the net: its contrast fades with depth; its brightest knots are rolled
  // off, so the net glints softly rather than speckling the sand with hot spots)
  // (the net sampled four times round each point, further apart the deeper it lies: a single sample's bright texels read as
  // little coloured squares on the sand)
  const softCaustics = p => { const r = max(U.level.sub(p.y), 0).mul(0.006).add(0.012), a = r.mul(0.4); return caustics.node(p.add(vec3(r, 0, a))).add(caustics.node(p.add(vec3(a.negate(), 0, r)))).add(caustics.node(p.add(vec3(r.negate(), 0, a.negate())))).add(caustics.node(p.add(vec3(a, 0, r.negate())))).mul(0.25); };
  const sunColorNode = p => {
    const x = softCaustics(p).sub(1).mul(causticGain.mul(exp(max(U.level.sub(p.y), 0).div(-11))).mul(mix(smoothstep(70, 12, length(p.sub(cameraPosition))), float(1), U.camUnder)));
    return U.sunColor.mul(medium.sunGain(p)).mul(max(x.div(max(x, 0).mul(0.6).add(1)).add(1), 0.05));
  };
  const skyColorNode = p => U.skyLight.mul(medium.ambientGain(p));

  // ---- the surface: rings round the camera, fine near it, out to the horizon
  const rings = 160, seg = 256, FP = [], FI = [];
  for (let r = 0; r <= rings; r++) { const rad = r === 0 ? 0 : 0.35 * (Math.pow(1.05, r) - 1) * 4; for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2; FP.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); } }
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + (s + 1) % seg; FI.push(a, b, a + seg, b, b + seg, a + seg); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(FP, 3)); geo.setIndex(FI);
  const camXZ = uniform(new THREE.Vector2());
  const wxz = positionLocal.xz.add(camXZ), D = texture(baked.displacement, wxz.div(TILE), 0);
  // (far off the waves fade into the haze's flat calm)
  const fade = smoothstep(900, 300, length(positionLocal.xz));
  const placed = vec3(wxz.x.add(D.x.mul(fade)), U.level.add(D.y.mul(fade)), wxz.y.add(D.z.mul(fade)));
  // small waves the tile is too coarse for: the wind's ripples, and rain rings
  const ripple = Fn(() => {
    const p = positionWorld, n0 = texture(baked.normal, p.xz.div(TILE)).xyz;
    const r1 = mx_noise_float(vec3(p.x.mul(3.1), time.mul(1.3), p.z.mul(2.3))), r2 = mx_noise_float(vec3(p.z.mul(2.7).add(9), time.mul(1.5), p.x.mul(3.3)));
    // (the fine ripples fade with distance: far off they would only alias into glitter)
    const amp = mix(float(0.05), float(0.16), U.chop).mul(smoothstep(30, 4, length(p.sub(cameraPosition))));
    // rain: rings spreading from where drops hit
    const rings2 = (sc, sh) => {
      const q = p.xz.div(sc).add(sh), cell = q.floor(), h1 = hash(cell.x.mul(17.3).add(cell.y.mul(31.7))), h2 = hash(cell.x.mul(7.1).add(cell.y.mul(13.9)).add(5.0));
      const lc = q.sub(cell).sub(vec2(h1.mul(0.6).add(0.2), h2.mul(0.6).add(0.2))).mul(sc), d = length(lc), ph = fract(time.mul(1.6).add(h1.mul(7.0)));
      const rr = ph.mul(sc * 0.45), w = sin(d.sub(rr).mul(90.0)).mul(smoothstep(0.03, 0.0, abs(d.sub(rr)))).mul(float(1).sub(ph));
      return lc.div(max(d, 1e-3)).mul(w);
    };
    const drops = rings2(0.4, 0).add(rings2(0.33, 0.5)).mul(U.rain.mul(0.5)).mul(smoothstep(40, 6, length(p.sub(cameraPosition))));
    // (and the waves' own normals flatten with distance: the tile has no mipmaps, so far off its detail would only shimmer;
    // the lagoon seen from afar is calm, its highlights broad)
    const far = smoothstep(15, 220, length(p.sub(cameraPosition)));
    const nb = normalize(mix(n0, vec3(0, 1, 0), far.mul(0.85)));
    return normalize(nb.add(vec3(r1.mul(amp).add(drops.x), 0, r2.mul(amp).add(drops.y))));
  });

  // from above: the sky and the sun reflected (the material), the bottom seen through, bent a little by the waves
  const top = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.04, transparent: true, depthWrite: true, side: THREE.FrontSide });
  top.positionNode = placed;
  const nTop = ripple();
  top.normalNode = transformNormalToView(nTop);
  {
    const V = normalize(cameraPosition.sub(positionWorld)), cosI = clamp(dot(V, nTop), 0, 1);
    const F = float(0.02).add(float(0.98).mul(pow(float(1).sub(cosI), 5.0)));
    const dist = length(cameraPosition.sub(positionWorld));
    // (the bottom seen through, bent by the waves near the eye; far off barely)
    const behind = viewportSharedTexture(screenUV.add(nTop.xz.mul(0.025).mul(smoothstep(60, 4, dist)))).rgb;
    // (rougher with distance: a broad soft sheen where the many small waves would each catch the sun)
    top.roughnessNode = mix(float(0.035), float(0.2), smoothstep(8, 260, dist));
    // the bottom through the water column under this point (from the depth behind): its reds and greens taken by the path, the
    // water's own turquoise scattered back up in their place: pale over shallow sand, deep blue over the deep
    const sceneZ = perspectiveDepthToViewZ(viewportDepthTexture(screenUV), cameraNear, cameraFar), path = max(positionView.z.sub(sceneZ), 0).min(60);
    const T = exp(path.negate().mul(vec3(0.3, 0.075, 0.055))), glow = U.skyLight.mul(vec3(0.1, 0.48, 0.55)).mul(float(1).sub(exp(path.negate().mul(0.22))));
    top.colorNode = vec3(0);
    top.emissiveNode = behind.mul(T).add(glow).mul(float(1).sub(F));
    top.envMapIntensity = 1.0;
  }
  // (cut away over a 3D liquid region, which draws its own water there)
  const cutAway = () => { const p = positionWorld; return U.cutOn.mul(p.x.greaterThan(U.cut.x).and(p.x.lessThan(U.cut.z)).and(p.z.greaterThan(U.cut.y)).and(p.z.lessThan(U.cut.w)).select(float(1), float(0))); };
  top.opacityNode = float(1).sub(cutAway()); top.alphaTest = 0.5;
  const topMesh = new THREE.Mesh(geo, top); topMesh.name = 'sea_top'; topMesh.frustumCulled = false; topMesh.renderOrder = 4;

  // from below: Snell's window
  const bottom = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: false });
  bottom.positionNode = placed;
  bottom.colorNode = Fn(() => {
    const n = normalize(ripple().mul(vec3(0.6, 1, 0.6))), view = normalize(positionWorld.sub(cameraPosition));
    // the sky through the window: bright (the eye has adapted to the dim water)
    const sky = dir => cubeTexture(env.texture, dir).rgb.mul(mix(mix(float(2.2), float(6.0), smoothstep(2, 14, U.level.sub(cameraPosition.y))), float(1.0), U.night));
    // outside it, the water below mirrored: the bright sand and reef seen in the surface, shimmering with the waves, where
    // the mirror looks steeply down; toward grazing (the surface seen just under it, far off) it mirrors the blue of the open
    // water instead (it was a flat grey ceiling there)
    // (toward grazing it is the open water itself as the eye sees it that way, the background's own colour: so just under
    // the surface the mirror meets the water below the horizon with no line between them)
    const below = refl => {
      const depth = max(U.level.sub(cameraPosition.y), 0.5), sand = vec3(0.62, 0.66, 0.58).mul(U.sunColor).mul(medium.down(depth.mul(2).add(2))).mul(0.42);
      const shimmer = mx_noise_float(vec3(positionWorld.x.mul(0.7), time.mul(0.5), positionWorld.z.mul(0.7))).mul(0.5).add(0.5);
      const open = background(normalize(vec3(refl.x, min(refl.y, -0.02), refl.z)));
      return mix(open, sand, shimmer.mul(0.3).add(0.5).mul(smoothstep(0.25, 0.7, refl.y.negate())));
    };
    return medium.surfaceFromBelow({ normal: n, view, sky, below });
  })();
  if (new URLSearchParams(location.search).has('nofogsurf')) bottom.fog = false;
  bottom.opacityNode = float(1).sub(cutAway()); bottom.alphaTest = 0.5;
  const bottomMesh = new THREE.Mesh(geo, bottom); bottomMesh.name = 'sea_bottom'; bottomMesh.frustumCulled = false; bottomMesh.renderOrder = 3;

  // what the eye sees under water where nothing is in the way: the water's own colour at its depth, brighter looking up toward
  // the light and toward the sun, darkening down into the deep
  const background = d => {
    // (exactly what the fog makes of anything far off along d, so the reef fades into it without a seam)
    const far = cameraPosition.add(d.mul(260)), wet = medium.fog(vec3(0), vec3(far.x, min(far.y, U.level.sub(0.01)), far.z), cameraPosition, U.camUnder.greaterThan(0.5));
    const sd = normalize(vec3(U.sunDir.x.div(1.333), max(U.sunDir.y, 0.2), U.sunDir.z.div(1.333)));
    return wet.add(medium.U.bodyLight.mul(medium.body(max(U.level.sub(cameraPosition.y), 0))).mul(pow(max(dot(d, sd), 0), 40.0).mul(1.2)));
  };
  let t = 0;
  const cpuLevel = (x, z) => ocean.heightAt(x, z, t);
  return {
    ocean, baked, medium, caustics, ripAmp, U, haze, hazeD, causticGain, meshes: [topMesh, bottomMesh], topMesh, bottomMesh,
    fogNode, sunColorNode, skyColorNode, background,
    levelAt: cpuLevel,
    // the sea's drawn surface height at xz (TSL; the baked tile's lift) and the tint its water scatters (for a 3D region's sides)
    heightNode: xz => U.level.add(texture(baked.displacement, xz.div(TILE), 0).y),
    tintNode: () => U.skyLight.mul(vec3(0.1, 0.48, 0.55)).mul(0.28),
    get time() { return t; },
    step(dt, camera, frame) {
      t += dt; U.time.value = t; baked.step(t);
      camXZ.value.set(Math.round(camera.position.x / 4) * 4, Math.round(camera.position.z / 4) * 4);
      // the eye is under water when it is below the surface right there
      U.camUnder.value = camera.position.y < cpuLevel(camera.position.x, camera.position.z) ? 1 : 0;
      medium.setCamera(camera);
      if (frame % 2 === 0 && !noCaustics) caustics.update();
    },
  };
}
