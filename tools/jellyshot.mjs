// usage: node tools/jellyshot.mjs <out-dir>  — at night, a close look at a comb jelly in the dark and under the white torch
import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 500)));
await p.goto('http://127.0.0.1:5173/?shot&hour=22&cam=-19.5,-2.6,29.5,-16,-4,35');
await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 180000 });
await p.waitForTimeout(4000);
for (const [k, torch] of [[0, 0], [1, 1]]) {
  await p.evaluate(t => window.__demo.setTorch(t), torch);
  const j = await p.evaluate(() => window.__demo.jellyAt());
  await p.evaluate(j => window.__demo.setCam(j[0] + 0.5, j[1] + 0.1, j[2] + 0.5, j[0], j[1], j[2]), j);
  await p.waitForTimeout(2500);
  const j2 = await p.evaluate(() => window.__demo.jellyAt());
  await p.evaluate(j => window.__demo.setCam(j[0] + 0.45, j[1] + 0.1, j[2] + 0.45, j[0], j[1], j[2]), j2);
  await p.waitForTimeout(400);
  await p.screenshot({ path: process.argv[2] + `/jelly${k}.png` });
  console.log(JSON.stringify(j2));
}
await b.close();
