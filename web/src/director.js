// The dive, directed: the camera on a path made beforehand (tools/tourpath.mjs from tour-keys.js: a smooth curve kept clear
// of the reef, even in speed, its gaze eased by a spring), played from data/tour.json; the light changing through the
// morning; the lens narrowing for the close-up; a caption for each part. Played by the clock (each frame at its time, whatever the frame rate), interpolated
// between the path's samples by Catmull-Rom, so it never jerks. Ends by handing the camera back. The camera is not pushed
// out of rock while it plays: the path is already clear.
import { KEYS, CAPTIONS, LIGHT, TORCH, LENS, MURK } from './tour-keys.js';

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);

export function createDirector({ camera, hooks, path }) {
  // (the path: { hz, end, samples: [t, x, y, z, gaze x, y, z, distance to what it looks at] })
  const S = path?.samples ?? null, HZ = path?.hz ?? 30, END = path?.end ?? KEYS[KEYS.length - 1][0];
  const sample = T => {
    const f = Math.min(Math.max(T, 0), END) * HZ, i = Math.floor(f), t = f - i, g = j => S[Math.max(0, Math.min(S.length - 1, j))];
    const v = [1, 2, 3, 4, 5, 6, 7].map(c => cr(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], t));
    const gl = Math.hypot(v[3], v[4], v[5]) || 1;
    return { eye: [v[0], v[1], v[2]], look: [v[0] + v[3] / gl * v[6], v[1] + v[4] / gl * v[6], v[2] + v[5] / gl * v[6]] };
  };
  // (the lens at T: eased from key to key)
  const lensAt = T => { let i = 0; while (i + 1 < LENS.length && LENS[i + 1][0] <= T) i++; if (i + 1 >= LENS.length) return LENS[i][1]; const [a, f0] = LENS[i], [b, f1] = LENS[i + 1], u = Math.min(Math.max((T - a) / (b - a), 0), 1); return f0 + (f1 - f0) * u * u * (3 - 2 * u); };
  const capEl = document.getElementById('caption');
  let t0 = 0, active = false, fired = new Set(), onEnd = null, lastT = 0;
  return {
    get active() { return active; },
    get time() { return active ? performance.now() / 1000 - t0 : 0; },
    // (the time the camera was last placed for)
    get lastT() { return lastT; },
    sample,
    play(done) { t0 = performance.now() / 1000; active = true; fired = new Set(); onEnd = done; },
    // (jump to a moment: for the shot tools)
    seek(T) { t0 = performance.now() / 1000 - T; fired = new Set(); },
    stop(handBack = true) { if (!active) return; active = false; capEl.classList.remove('on'); hooks.torch?.(0, 1); hooks.murkTo?.(1, 0); camera.fov = LENS[0][1]; camera.updateProjectionMatrix(); if (handBack) onEnd?.(); },
    step(now) {
      if (!active || !S) return;
      const T = now - t0; lastT = T;
      for (const [t, h, secs] of LIGHT) if (T >= t && !fired.has(t)) { fired.add(t); if (secs) hooks.hourTo(h, secs); else hooks.hour(h); }
      for (const [t, m, secs] of MURK) if (T >= t && !fired.has(`murk${t}`)) { fired.add(`murk${t}`); hooks.murkTo?.(m, secs); }
      for (const [t, mode, strength, angle] of TORCH) if (T >= t && !fired.has(`torch${t}`)) { fired.add(`torch${t}`); hooks.torch?.(mode, strength, angle); }
      const { eye, look } = sample(T);
      camera.position.set(...eye); camera.lookAt(...look);
      const fov = lensAt(T); if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
      const cap = CAPTIONS.find(([a, b]) => T >= a && T < b);
      if (cap) { if (capEl.dataset.k !== String(cap[0])) { capEl.dataset.k = cap[0]; capEl.innerHTML = `<div class="t">${cap[2]}</div><div class="s">${cap[3]}</div>`; } capEl.classList.add('on'); } else capEl.classList.remove('on');
      if (T > END) this.stop();
    },
  };
}
