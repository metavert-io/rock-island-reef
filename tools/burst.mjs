// usage: node tools/burst.mjs <out-dir> <t0> <seconds> <every> — the dive from t0, a frame every so many seconds (real time),
// to see moving things (the clownfish at the close-up) as the dive shows them. Prints how many frames.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, t0, secs, every = '0.8'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 500)));
await p.goto((process.env.BASE ?? 'http://127.0.0.1:5173/') + '?shot' + (process.env.Q ? '&' + process.env.Q : ''));
await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 180000 });
await p.waitForTimeout(5000);
await p.evaluate(T => window.__demo.tourAt(T), +t0 - 6);
await p.waitForTimeout(6000);
const n = Math.round(+secs / +every);
for (let k = 0; k < n; k++) { await p.screenshot({ path: `${out}/b${String(k).padStart(2, '0')}.png` }); await p.waitForTimeout(+every * 1000); }
console.log('frames', n, 'fps', await p.evaluate(() => window.__demo.fps));
await b.close();
