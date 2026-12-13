// usage: node tools/tourshots.mjs <out-dir> <t1,t2,...>  — the dive at those moments (seconds in), one page; prints fps.
// QUERY=... adds to the page's query (e.g. QUERY=envk=0.4).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, times] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 300)); });
p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 500)));
await p.goto((process.env.BASE ?? 'http://127.0.0.1:5173/') + '?shot' + (process.env.QUERY ? '&' + process.env.QUERY : ''));
await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 180000 });
await p.waitForTimeout(5000);
for (const t of times.split(',').map(Number)) {
  // (a couple of seconds before, so the light and the fish have caught up)
  await p.evaluate(T => window.__demo.tourAt(T), Math.max(0, t - 2.5));
  await p.waitForTimeout(2500);
  const s = await p.evaluate(() => ({ fps: window.__demo.fps, cam: window.__demo.cam }));
  await p.screenshot({ path: `${out}/t${String(t).padStart(3, '0')}.png` });
  console.log(t, JSON.stringify(s));
}
await b.close();
