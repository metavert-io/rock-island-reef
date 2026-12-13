// usage: node tools/swimtest.mjs [base]  — start the page, press "Swim on your own", hold W then E, report the camera's moves
import { chromium } from 'playwright';
const base = process.argv[2] ?? 'http://127.0.0.1:5173/';
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(base + '?cam=-17,-1.4,30,-14,-3.2,40');
await p.waitForFunction(() => window.__demo?.frame > 30, null, { timeout: 120000 });
await p.click('#explore'); await p.waitForTimeout(300); console.log('mode', await p.evaluate(() => window.__demo.mode));
const cam = () => p.evaluate(() => window.__demo.cam);
await p.waitForTimeout(500); const a = await cam();
await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.keyboard.up('KeyW'); const b2 = await cam();
await p.keyboard.down('KeyE'); await p.waitForTimeout(1000); await p.keyboard.up('KeyE'); const c = await cam();
console.log('start', a, 'after W', b2, 'after E', c, 'errors', errs.slice(0, 3));
await b.close();
// taking over from the dive: start it, press W a few seconds in; and flying above the water, faster there
{
  const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(base + '?tour');
  await p.waitForFunction(() => window.__demo?.frame > 30, null, { timeout: 120000 });
  await p.waitForTimeout(3000); const m0 = await p.evaluate(() => window.__demo.mode), a = await p.evaluate(() => window.__demo.cam);
  await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.keyboard.up('KeyW');
  const m1 = await p.evaluate(() => window.__demo.mode), c = await p.evaluate(() => window.__demo.cam);
  console.log('tour takeover', m0, '->', m1, 'above water', a, '->', c);
  await b.close();
}
