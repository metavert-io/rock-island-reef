// The sky over the lagoon, through a whole day: a deep tropical blue overhead and a pale horizon at noon, cumulus over the
// islands, the sun's path from the east over the south (seven degrees north of the equator in December) to the west; rose
// and gold at the ends of the day, stars and a moon at night. Drawn on a dome round the camera; the same sky rendered into
// a cube is what the water and the wet rock reflect and what Snell's window shows from below.
import * as THREE from 'three/webgpu';
import { Fn, positionLocal, normalize, vec2, vec3, float, mix, max, dot, pow, smoothstep, uniform, time, mx_fractal_noise_float, mx_worley_noise_float, exp, hash, floor, fract, length, clamp } from 'three/tsl';

const c = (r, g, b) => new THREE.Color(r, g, b);
// keys through the day (hour): the sky's colours, the clouds, the light
export const KEYS = [
  { h: 0, label: 'Night', zenith: c(0.004, 0.007, 0.016), horizon: c(0.016, 0.022, 0.04), glow: c(0.1, 0.12, 0.2), sunColor: c(0.55, 0.65, 0.95), sunI: 0.08, hemi: c(0.05, 0.07, 0.12), hemiI: 0.35, cloudLit: c(0.05, 0.06, 0.09), cloudDark: c(0.01, 0.012, 0.02), exposure: 1.6, stars: 1 },
  { h: 5.0, label: 'Night', zenith: c(0.006, 0.009, 0.02), horizon: c(0.03, 0.035, 0.06), glow: c(0.2, 0.15, 0.2), sunColor: c(0.55, 0.65, 0.95), sunI: 0.08, hemi: c(0.06, 0.08, 0.13), hemiI: 0.35, cloudLit: c(0.06, 0.06, 0.1), cloudDark: c(0.015, 0.015, 0.025), exposure: 1.6, stars: 1 },
  { h: 6.25, label: 'Dawn', zenith: c(0.12, 0.17, 0.32), horizon: c(0.95, 0.6, 0.5), glow: c(1.0, 0.55, 0.35), sunColor: c(1.0, 0.62, 0.42), sunI: 0.9, hemi: c(0.5, 0.52, 0.66), hemiI: 0.7, cloudLit: c(1.0, 0.62, 0.55), cloudDark: c(0.32, 0.3, 0.42), exposure: 1.05, stars: 0.05 },
  { h: 8.5, label: 'Morning', zenith: c(0.12, 0.32, 0.68), horizon: c(0.72, 0.84, 0.94), glow: c(1.0, 0.92, 0.8), sunColor: c(1.0, 0.92, 0.82), sunI: 2.0, hemi: c(0.55, 0.68, 0.88), hemiI: 0.75, cloudLit: c(1.0, 0.98, 0.95), cloudDark: c(0.55, 0.62, 0.74), exposure: 0.85, stars: 0 },
  { h: 12, label: 'Noon', zenith: c(0.08, 0.28, 0.66), horizon: c(0.7, 0.84, 0.95), glow: c(1.0, 0.97, 0.9), sunColor: c(1.0, 0.97, 0.92), sunI: 2.6, hemi: c(0.55, 0.7, 0.92), hemiI: 0.8, cloudLit: c(1.0, 1.0, 1.0), cloudDark: c(0.6, 0.67, 0.78), exposure: 0.78, stars: 0 },
  { h: 17.2, label: 'Golden hour', zenith: c(0.1, 0.2, 0.42), horizon: c(0.98, 0.72, 0.45), glow: c(1.0, 0.6, 0.25), sunColor: c(1.0, 0.66, 0.36), sunI: 1.7, hemi: c(0.6, 0.6, 0.7), hemiI: 0.65, cloudLit: c(1.0, 0.7, 0.42), cloudDark: c(0.36, 0.32, 0.42), exposure: 0.92, stars: 0 },
  { h: 18.4, label: 'Dusk', zenith: c(0.05, 0.08, 0.2), horizon: c(0.75, 0.35, 0.32), glow: c(0.95, 0.35, 0.2), sunColor: c(0.9, 0.4, 0.3), sunI: 0.35, hemi: c(0.3, 0.3, 0.45), hemiI: 0.5, cloudLit: c(0.85, 0.38, 0.35), cloudDark: c(0.12, 0.1, 0.18), exposure: 1.25, stars: 0.2 },
  { h: 19.6, label: 'Night', zenith: c(0.006, 0.009, 0.02), horizon: c(0.03, 0.035, 0.06), glow: c(0.2, 0.15, 0.2), sunColor: c(0.55, 0.65, 0.95), sunI: 0.08, hemi: c(0.06, 0.08, 0.13), hemiI: 0.35, cloudLit: c(0.06, 0.06, 0.1), cloudDark: c(0.015, 0.015, 0.025), exposure: 1.6, stars: 1 },
  { h: 24, label: 'Night', zenith: c(0.004, 0.007, 0.016), horizon: c(0.016, 0.022, 0.04), glow: c(0.1, 0.12, 0.2), sunColor: c(0.55, 0.65, 0.95), sunI: 0.08, hemi: c(0.05, 0.07, 0.12), hemiI: 0.35, cloudLit: c(0.05, 0.06, 0.09), cloudDark: c(0.01, 0.012, 0.02), exposure: 1.6, stars: 1 },
];
export const PRESETS = { dawn: 6.4, noon: 12, golden: 17.2, dusk: 18.45, night: 22 };

// the sun's direction at an hour (toward the sun); at night the moon's, high in the south-east
export function sunDirection(h, out = new THREE.Vector3()) {
  if (h < 5.4 || h > 19.2) { const m = ((h + 24 - 21) % 24) / 9; const a = 0.6 + m * 1.8; return out.set(Math.cos(a), Math.sin(a) * 0.8 + 0.15, Math.sin(a) * 0.45).normalize(); }
  const a = (h - 6) / 12 * Math.PI;
  return out.set(Math.cos(a), Math.sin(a) * 0.86, Math.sin(a) * 0.5 + 0.05).normalize();
}
// the day's look at an hour: the keys either side, mixed
export function lookAt(h) {
  h = ((h % 24) + 24) % 24;
  let i = 0; while (i + 1 < KEYS.length && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[Math.min(i + 1, KEYS.length - 1)], t = b.h > a.h ? (h - a.h) / (b.h - a.h) : 0, s = t * t * (3 - 2 * t);
  const o = { label: (t < 0.5 ? a : b).label };
  for (const k of Object.keys(a)) { if (k === 'h' || k === 'label') continue; o[k] = a[k] instanceof THREE.Color ? a[k].clone().lerp(b[k], s) : a[k] + (b[k] - a[k]) * s; }
  o.sun = sunDirection(h); o.night = h < 5.4 || h > 19.2;
  return o;
}

export function createSky() {
  const U = { sun: uniform(new THREE.Vector3(0, 1, 0)), zenith: uniform(c(0.1, 0.3, 0.66)), horizon: uniform(c(0.7, 0.84, 0.95)), glow: uniform(c(1, 1, 1)), cloudLit: uniform(c(1, 1, 1)), cloudDark: uniform(c(0.6, 0.67, 0.78)),
    cover: uniform(0.5), stars: uniform(0), night: uniform(0), haze: uniform(c(0.7, 0.8, 0.9)), rain: uniform(0) };
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  const skyNode = Fn(() => {
    const d = normalize(positionLocal), up = max(d.y, 0), sunD = max(dot(d, U.sun), 0);
    let sky = mix(U.horizon, U.zenith, pow(up, 0.5));
    // the glow round the sun (Mie), its disc; at night a moon instead (smaller, white-blue)
    const disc = pow(sunD, mix(float(2200), float(9000), U.night)).mul(mix(float(60), float(6), U.night));
    sky = sky.add(U.glow.mul(pow(sunD, 8.0).mul(0.45).add(pow(sunD, 64.0).mul(0.6)).mul(mix(float(1), float(0.15), U.night)))).add(U.glow.mul(disc));
    // stars, above the haze
    const sp = d.mul(380), cell = floor(sp), r = hash(cell.x.add(cell.y.mul(157)).add(cell.z.mul(113))), f = fract(sp).sub(0.5);
    const star = smoothstep(0.12, 0.0, length(f)).mul(smoothstep(0.985, 1.0, r)).mul(smoothstep(0.02, 0.25, d.y)).mul(U.stars).mul(r.mul(4));
    sky = sky.add(vec3(star.mul(0.9), star.mul(0.95), star));
    // cumulus: puffy fair-weather cloud on a plane, built from Worley cells, drifting with the trade wind
    const uv = d.xz.div(max(d.y.add(0.08), 0.02)), drift = time.mul(vec2(0.004, 0.0012));
    const big = mx_fractal_noise_float(vec3(uv.mul(0.32).add(drift), 1.0), 4, 2.0, 0.5).mul(0.5).add(0.5);
    const puff = float(1).sub(mx_worley_noise_float(vec3(uv.mul(1.6).add(drift.mul(3)), 2.0))).mul(0.7).add(mx_fractal_noise_float(vec3(uv.mul(4.2).add(drift.mul(4)), 3.0), 3, 2.0, 0.5).mul(0.25));
    const dens = smoothstep(U.cover, U.cover.add(0.16), big.mul(0.7).add(puff.mul(0.42))).mul(smoothstep(0.0, 0.08, d.y));
    const shade = smoothstep(0.35, 0.95, puff);   // lit tops, grey bases
    const cloud = mix(U.cloudDark, U.cloudLit, shade.mul(0.7).add(pow(sunD, 4.0).mul(0.3)));
    sky = mix(sky, cloud, dens.mul(0.95));
    // rain darkens it all
    sky = mix(sky, sky.mul(0.45).add(vec3(0.05, 0.055, 0.06)), U.rain.mul(0.7));
    // below the horizon (only ever seen in reflections): the haze, darkening down
    const below = mix(U.haze.mul(0.35), U.haze, smoothstep(-0.25, 0.0, d.y));
    return mix(below, sky, smoothstep(-0.02, 0.06, d.y));
  })();
  m.colorNode = skyNode;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24), m);
  dome.renderOrder = -10; dome.frustumCulled = false; dome.name = 'sky';
  const set = look => {
    U.sun.value.copy(look.sun); U.zenith.value.copy(look.zenith); U.horizon.value.copy(look.horizon); U.glow.value.copy(look.glow);
    U.cloudLit.value.copy(look.cloudLit); U.cloudDark.value.copy(look.cloudDark); U.stars.value = look.stars; U.night.value = look.night ? 1 : 0; U.haze.value.copy(look.horizon);
  };
  return { dome, U, set, skyNode };
}

// the environment the water and the rock reflect: the sky alone, rendered into a cube (redone when the light changes)
export function createEnvironment(renderer, sky) {
  // (its own material: the sky alone, whatever the page's dome shows under water)
  const em = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); em.colorNode = sky.skyNode;
  const envScene = new THREE.Scene(), dome = new THREE.Mesh(sky.dome.geometry, em); envScene.add(dome);
  const rt = new THREE.CubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.1, 4000, rt); envScene.add(cam);
  return { texture: rt.texture, update() { cam.update(renderer, envScene); } };
}
