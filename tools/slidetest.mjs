// usage: node tools/slidetest.mjs  — free flight into the reef: down onto the bottom (Q), then along it into a coral head and
// a bommie (W with a little Q), recording the camera every frame. A good slide stops the eye a margin off the rock and lets
// it glide along: the report gives the least height over the bottom, the largest step between frames against the speed
// (a pop is a step far larger than the motion), and errors.
import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('http://127.0.0.1:5173/?cam=-19.5,-2.6,29.5,-16,-4.6,35');
await p.waitForFunction(() => window.__demo?.frame > 30, null, { timeout: 180000 });
await p.click('#explore'); await p.waitForTimeout(500);
await p.evaluate(() => { const rec = window.__rec = []; const tick = () => { rec.push([performance.now(), ...window.__demo.cam]); requestAnimationFrame(tick); }; tick(); });
await p.keyboard.down('KeyQ'); await p.waitForTimeout(3000); await p.keyboard.down('KeyW'); await p.waitForTimeout(4000); await p.keyboard.up('KeyQ'); await p.waitForTimeout(2000); await p.keyboard.up('KeyW');
const rec = await p.evaluate(() => window.__rec); await b.close();
const r = rec.filter((x, i) => i === 0 || x[1] !== rec[i - 1][1] || x[2] !== rec[i - 1][2] || x[3] !== rec[i - 1][3]);
let worst = 0, at = null;
for (let i = 2; i < r.length; i++) { const d1 = Math.hypot(r[i - 1][1] - r[i - 2][1], r[i - 1][2] - r[i - 2][2], r[i - 1][3] - r[i - 2][3]), d2 = Math.hypot(r[i][1] - r[i - 1][1], r[i][2] - r[i - 1][2], r[i][3] - r[i - 1][3]), j = Math.abs(d2 - d1); if (j > worst) { worst = j; at = r[i].slice(1); } }
console.log(JSON.stringify({ frames: r.length, minY: Math.min(...r.map(x => x[2])).toFixed(2), worstStepChange: worst.toFixed(3), at, end: r[r.length - 1].slice(1), errors: errs.slice(0, 3) }));
