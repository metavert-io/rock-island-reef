// usage: node tools/animalshots.mjs <out-dir> kind[,kind...] [dist] — a close look at each animal (beside it, a little ahead), one page
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, kinds, dist = '4'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 500)));
await p.goto((process.env.BASE ?? 'http://127.0.0.1:5173/') + '?shot' + (process.env.Q ? '&' + process.env.Q : ''));
await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 180000 });
await p.waitForTimeout(4000);
for (const k of kinds.split(',')) {
  for (let i = 0; i < 2; i++) {
    const a = await p.evaluate(k => window.__demo.animalAt(k), k);
    if (!a) { console.log(k, 'not found'); break; }
    const [x, y, z, hx, hz] = a, L = Math.hypot(hx, hz) || 1, sx = -hz / L, sz = hx / L, d = +dist;
    await p.evaluate(c => window.__demo.setCam(...c), [x + sx * d + hx / L * d * 0.5, y + d * 0.15, z + sz * d + hz / L * d * 0.5, x, y, z]);
    await p.waitForTimeout(i ? 300 : 1500);
  }
  const a = await p.evaluate(k => window.__demo.animalAt(k), k);
  await p.screenshot({ path: `${out}/${k}.png` });
  console.log(k, JSON.stringify(a?.map(v => +v.toFixed(2))));
}
await b.close();
