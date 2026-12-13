// usage: node tools/nightmove.mjs <out.png> <x,y,z> <dx,dy,dz> <seconds> [torch 0|1|2] [lookAhead]  — at night, glide the camera from
// a point along a direction (m/s) for some seconds, looking ahead, then screenshot (the water's living light stirred by it)
import { chromium } from 'playwright';
const [out, from, vel, secs = '3', torch = '1'] = process.argv.slice(2);
const p0 = from.split(',').map(Number), v = vel.split(',').map(Number);
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 500)));
p.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:5173/?shot&hour=22&cam=${p0.join(',')},${p0[0] + v[0]},${p0[1] + v[1] - 0.3},${p0[2] + v[2]}`);
await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 180000 });
await p.evaluate(k => window.__demo.setTorch(k), +torch);
await p.waitForTimeout(5000);
const t0 = Date.now();
while (Date.now() - t0 < +secs * 1000) {
  const t = (Date.now() - t0) / 1000, c = p0.map((x, i) => x + v[i] * t);
  await p.evaluate(c => window.__demo.setCam(c[0], c[1], c[2], c[3], c[4], c[5]), [...c, c[0] + v[0] * 3, c[1] + v[1] * 3 - 0.6, c[2] + v[2] * 3]);
  await p.waitForTimeout(30);
}
console.log(JSON.stringify(await p.evaluate(() => window.__demo.sparks())));
await p.screenshot({ path: out });
console.log(JSON.stringify(await p.evaluate(() => ({ fps: window.__demo.fps }))));
await b.close();
