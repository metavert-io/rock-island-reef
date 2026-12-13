// usage: node tools/views.mjs <out-dir> [base-url] [only,names] [extra query]  — the same camera views every time, for
// before/after comparisons. Prints each view's frame rate and any console errors.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

export const VIEWS = {
  island: '-6,6,40,-52,8,-48',            // above water: the main island and its notch across the flat, the lagoon beyond
  lagoon: '-20,14,-20,-150,0,-160',        // above water over the lagoon, islands on the horizon
  flat: '-24,-1.3,20,-12,-2.6,38',         // under water on the reef flat in sunlight
  crest: '-38,-3,40,-38,-8,75',            // over the crest, looking out over the wall's lip into blue
  wall: '-10,-22,82,-26,-26,58',           // in the blue off the wall, looking back at its face
  corner: '72,-12,72,102,-16,66',          // the corner's plateau, the current running over it
  tornado: '86,-11,62,100,-11,76',          // the jacks milling at the corner
  bait: '96,-9,88,104,-9,96',               // the bait ball off the corner
  up: '-24,-15,84,-24,0,83.5',            // off the wall, looking up at the surface: Snell's window
  wallclose: '-18,-12,72,-26,-15,63',      // close along the wall's face at 12 m
};

const [out, base = 'http://127.0.0.1:5173/', only, extra = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const names = only ? only.split(',') : Object.keys(VIEWS);
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const name of names) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[${name}][${m.type()}]`, m.text().slice(0, 300)); });
  p.on('pageerror', e => console.log(`[${name}][pageerror]`, String(e).slice(0, 500)));
  await p.goto(`${base}?shot&cam=${VIEWS[name]}${extra ? '&' + extra : ''}`);
  await p.waitForFunction(() => window.__demo?.ready, null, { timeout: 120000 });
  await p.waitForTimeout(5000);
  const s = await p.evaluate(() => ({ fps: window.__demo.fps, frame: window.__demo.frame, scale: window.__demo.scale }));
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log(`${name}: ${s.fps} fps (scale ${s.scale})`);
  await p.close();
}
await b.close();
