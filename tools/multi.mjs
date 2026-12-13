// usage: node tools/multi.mjs <out-dir> "<name>=<x,y,z,tx,ty,tz>[@hour]" ... — one page, several camera views (moved in place,
// no reloads); prints each view's frame rate and any console errors. Query extras: MULTI_QUERY env (e.g. "nofish").
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out, ...views] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.MULTI_BASE ?? 'http://127.0.0.1:5173/';
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${m.type()}]`, m.text().slice(0, 300)); });
p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 500)));
const first = views[0].split('=')[1].split('@')[0];
await p.goto(`${base}?shot&cam=${first}${process.env.MULTI_QUERY ? '&' + process.env.MULTI_QUERY : ''}`);
await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 180000 });
await p.waitForTimeout(6000);
for (const v of views) {
  const [name, rest] = v.split('='), [cam, hour] = rest.split('@'), c = cam.split(',').map(Number);
  await p.evaluate(([c, hour]) => { window.__demo.setCam(...c); if (hour) window.__demo.setHour(+hour); }, [c, hour]);
  await p.waitForTimeout(+(process.env.MULTI_WAIT ?? 4500));
  const s = await p.evaluate(() => ({ fps: window.__demo.fps, scale: window.__demo.scale }));
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log(name, JSON.stringify(s));
}
await b.close();
