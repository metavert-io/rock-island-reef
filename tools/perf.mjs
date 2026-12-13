// usage: node tools/perf.mjs "<cam>" variant[,variant...]  — frame rate at a fixed resolution (scale=1) with parts switched off
// (variant: base, or query flags joined by +, e.g. nolife+nofish). Each variant a fresh page; three readings a second apart.
import { chromium } from 'playwright';
const [cam, variants] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const v of variants.split(',')) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const flags = v === 'base' ? '' : '&' + v.split('+').join('&');
  await p.goto(`http://127.0.0.1:5173/?shot&scale=1&cam=${cam}${flags}`);
  await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 180000 });
  await p.waitForTimeout(6000);
  const r = []; for (let k = 0; k < 3; k++) { await p.waitForTimeout(1100); r.push(await p.evaluate(() => window.__demo.fps)); }
  console.log(v.padEnd(28), r.join(' '), 'mean', (r.reduce((a, b) => a + b) / r.length).toFixed(1));
  await p.close();
}
await b.close();
