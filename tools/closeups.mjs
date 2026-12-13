// usage: node tools/closeups.mjs <out-dir> [name,name,...] — close looks at the fish and the gorgonians, as the dive sees them
// up close: the clownfish at the anemone (the fish held still, the camera a hand's breadth away), each reef fish group's
// nearest fish to a place on the dive, a sea fan on the wall, a sea whip by the Porites heads, a soft coral in the groove.
// One page; prints each shot's frame rate. BASE= another server (default the dev server), Q= extra query.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const want = only ? new Set(only.split(',')) : null;
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 300)); });
p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 500)));
await p.goto((process.env.BASE ?? 'http://127.0.0.1:5173/') + '?shot' + (process.env.Q ? '&' + process.env.Q : ''));
await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 180000 });
await p.waitForTimeout(5000);
const ev = (f, a) => p.evaluate(f, a);
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
const rotate = (q, v) => { const [x, y, z, w] = q, u = [x, y, z], t = [2 * (u[1] * v[2] - u[2] * v[1]), 2 * (u[2] * v[0] - u[0] * v[2]), 2 * (u[0] * v[1] - u[1] * v[0])]; return [v[0] + w * t[0] + (u[1] * t[2] - u[2] * t[1]), v[1] + w * t[1] + (u[2] * t[0] - u[0] * t[2]), v[2] + w * t[2] + (u[0] * t[1] - u[1] * t[0])]; };
const shoot = async (name, settle = 1500) => { await p.waitForTimeout(settle); const s = await ev(() => ({ fps: window.__demo.fps, cam: window.__demo.cam })); await p.screenshot({ path: `${out}/${name}.png` }); console.log(name, JSON.stringify(s)); };
// a fish seen from its side (its right, a little above and ahead), dist metres off, the lens fov
const fishShot = async (name, group, at, dist, fov = 40, from = null) => {
  if (want && !want.has(name)) return;
  await ev(() => { window.__demo.pauseFish = false; });
  if (from) { await ev(c => window.__demo.setCam(...c), from); await p.waitForTimeout(4000); }
  await ev(() => { window.__demo.pauseFish = true; });
  const f = await ev(([g, a]) => window.__demo.fishNear(g, ...a), [group, at]);
  if (!f) { console.log(name, 'no fish'); return; }
  const h = norm([f.v[0], 0, f.v[2]]), s = [-h[2], 0, h[0]];
  const eye = [f.p[0] + s[0] * dist + h[0] * dist * 0.25, f.p[1] + dist * 0.18, f.p[2] + s[2] * dist + h[2] * dist * 0.25];
  await ev(fv => window.__demo.setFov(fv), fov);
  await ev(c => window.__demo.setCam(...c), [...eye, ...f.p]);
  await shoot(name);
  await ev(() => window.__demo.setFov(55));
};
// a placed organism: the camera dist metres off it (a fan: square to its face), looking at a point up it
const lifeShot = async (name, kind, at, dist, up = 0.45, fov = 50, skip = 0) => {
  if (want && !want.has(name)) return;
  const o = await ev(([k, a, s]) => window.__demo.placedNear(k, ...a, s), [kind, at, skip]);
  if (!o) { console.log(name, 'none'); return; }
  const Y = o.orient ? rotate(o.orient, [0, 1, 0]) : [0, 1, 0], Z = o.orient ? rotate(o.orient, [0, 0, 1]) : [0, 0, 1];
  const c = o.p.map((v, i) => v + Y[i] * up * o.scale), camDir = norm([Z[0] + 0.25 * Y[0], Z[1] + 0.25 * Y[1], Z[2] + 0.25 * Y[2]]);
  // (of the fan's two faces, the one toward open water: away from the reef's interior, toward +z here)
  const sgn = camDir[2] < 0 ? -1 : 1, eye = c.map((v, i) => v + camDir[i] * dist * sgn);
  await ev(fv => window.__demo.setFov(fv), fov);
  await ev(cc => window.__demo.setCam(...cc), [...eye, ...c]);
  await shoot(name, 3500);
  console.log('  ', kind, JSON.stringify({ p: o.p.map(v => +v.toFixed(2)), scale: +o.scale.toFixed(2) }));
  await ev(() => window.__demo.setFov(55));
};

// the clownfish at the magnificent anemone, from where the dive holds over it (they come out and face the camera)
const HOLD = [-17.13, -3.7, 33.47, -16.93, -4.07, 33.76];
await fishShot('clown-a', 'clown', [-16.93, -4.0, 33.76], 0.22, 36, HOLD);
await fishShot('clown-b', 'clown', [-16.93, -4.0, 33.76], 0.32, 36, HOLD);
await fishShot('clown-juv', 'clownjuv', [-16.93, -4.0, 33.76], 0.18, 36, HOLD);
// the clownfish turned to the lens: the camera before its head and a little to one side (the eyes seen at a slant: where they
// can read milky), and straight on
const fishFront = async (name, group, at, dist, side, fov = 36, from = null) => {
  if (want && !want.has(name)) return;
  await ev(() => { window.__demo.pauseFish = false; });
  if (from) { await ev(c => window.__demo.setCam(...c), from); await p.waitForTimeout(4000); }
  await ev(() => { window.__demo.pauseFish = true; });
  const f = await ev(([g, a]) => window.__demo.fishNear(g, ...a), [group, at]);
  if (!f) { console.log(name, 'no fish'); return; }
  const h = norm([f.v[0], 0, f.v[2]]), s = [-h[2], 0, h[0]];
  const eye = [f.p[0] + h[0] * dist + s[0] * dist * side, f.p[1] + dist * 0.2, f.p[2] + h[2] * dist + s[2] * dist * side];
  await ev(fv => window.__demo.setFov(fv), fov);
  await ev(c => window.__demo.setCam(...c), [...eye, ...f.p]);
  await shoot(name, 3000);
  await ev(() => window.__demo.setFov(55));
};
// one clownfish held still, its head from six sides a hand's breadth off (the eyes from every angle: clown-orbit-0..5)
if (!want || want.has('clown-orbit')) {
  await ev(() => { window.__demo.pauseFish = false; });
  await ev(c => window.__demo.setCam(...c), HOLD); await p.waitForTimeout(4000);
  await ev(() => { window.__demo.pauseFish = true; });
  const f = await ev(([g, a]) => window.__demo.fishNear(g, ...a), ['clown', [-16.93, -4.0, 33.76]]);
  const h = norm([f.v[0], 0, f.v[2]]);
  await ev(fv => window.__demo.setFov(fv), 30);
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * 2 * Math.PI, d = [Math.cos(a) * h[0] - Math.sin(a) * h[2], 0, Math.sin(a) * h[0] + Math.cos(a) * h[2]];
    await ev(c => window.__demo.setCam(...c), [f.p[0] + d[0] * 0.2, f.p[1] + 0.05, f.p[2] + d[2] * 0.2, ...f.p]);
    await shoot(`clown-orbit-${k}`, 1500);
  }
  await ev(() => window.__demo.setFov(55));
}
await fishFront('clown-front', 'clown', [-16.93, -4.0, 33.76], 0.2, 0.15, 36, HOLD);
await fishFront('clown-slant', 'clown', [-16.93, -4.0, 33.76], 0.22, 0.6, 36, HOLD);
// the reef fish on the flat, near where the dive comes down
await fishShot('butterfly', 'butterfly', [-17, -3, 34], 0.6, 45, [-18.5, -2.6, 31.0, -17, -3.5, 34]);
await fishShot('chromis', 'chromis', [-18, -2, 36], 0.45, 45, [-19.5, -1.6, 33.0, -18, -2, 36]);
await fishShot('damsel', 'damsel', [-18, -3, 36], 0.45, 45);
await fishShot('tang', 'tang', [-14, -2.2, 30], 0.7, 45, [-15.5, -1.8, 28.0, -14, -2.2, 30]);
await fishShot('wrasse', 'wrasse', [-18, -1.8, 35], 1.0, 45);
await fishShot('parrot', 'parrot', [-18, -2, 36], 1.4, 45);
await fishShot('fusilier', 'fusilier', [-20, -1.8, 36], 0.9, 45, [-22, -1.2, 32, -20, -1.8, 36]);
await fishShot('anthias', 'anthias', [-8, -13, 58], 0.45, 45, [-8, -12.5, 61, -8, -13, 56]);
await fishShot('jack', 'jack', [92, -12, 70], 1.6, 45, [92, -12, 70, 100, -12, 73]);
await fishShot('bait', 'bait', [104, -9, 96], 0.7, 45, [104, -9, 92, 104, -9, 96]);
// gorgonians: a sea fan on the wall where the dive passes, a whip by the Porites heads, a soft coral in the groove
await lifeShot('fan-near', 'fan', [9.3, -16.3, 73.6], 0.55, 0.5, 50);
await lifeShot('fan-mid', 'fan', [9.3, -16.3, 73.6], 1.6, 0.45, 50);
await lifeShot('fan-macro', 'fan', [9.3, -16.3, 73.6], 0.22, 0.55, 40);
await lifeShot('fan-flat', 'fan', [-21, -2.8, 36], 0.5, 0.5, 50);
await lifeShot('whip', 'whip', [-21.2, -3.2, 34.5], 0.45, 0.55, 50);
await lifeShot('soft', 'soft', [-24.5, -5.5, 44], 0.9, 0.6, 50);
await lifeShot('soft-wall', 'soft', [-13.2, -12.4, 70.6], 0.8, 0.6, 50);
// the Porites heads with their tube worms, where the dive passes them; a crust on the groove's wall
await lifeShot('porites', 'porites', [-21.2, -3.2, 34.5], 1.3, 0.4, 50);
await lifeShot('plate', 'plate', [-24.2, -6.5, 50], 0.5, 0.1, 50);
await b.close();
