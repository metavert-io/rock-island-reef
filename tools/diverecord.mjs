// usage: node tools/diverecord.mjs <out.json> [seconds]  — play the dive in the page as a viewer would (from the start, real
// time) and record the camera every frame (the page's own time and position), then the acceleration from the frames:
// the largest, the 99th percentile, and every spike over 3 m/s² (where in the dive). Jerks a viewer would feel show here.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [out, secs = '156'] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('http://127.0.0.1:5173/?shot');
await p.waitForFunction(() => window.__demo?.ready && window.__demo.frame > 30, null, { timeout: 180000 });
// a hook recording every frame's time and camera
await p.evaluate(() => { const rec = window.__rec = []; const tick = () => { const d = window.__demo; rec.push([d.tourTime ?? 0, ...d.cam]); requestAnimationFrame(tick); }; tick(); window.__demo.tourAt(0); });
await p.waitForTimeout(+secs * 1000);
const rec = await p.evaluate(() => window.__rec);
await b.close();
// (frames with the tour's own clock; accelerations by the frames' times)
const r = rec.filter((x, i) => i === 0 || x[0] > rec[i - 1][0]);
const acc = []; for (let i = 1; i + 1 < r.length; i++) { const h1 = r[i][0] - r[i - 1][0], h2 = r[i + 1][0] - r[i][0]; if (h1 <= 0 || h2 <= 0) continue; const a = [1, 2, 3].map(c => 2 * ((r[i + 1][c] - r[i][c]) / h2 - (r[i][c] - r[i - 1][c]) / h1) / (h1 + h2)); acc.push([r[i][0], Math.hypot(...a)]); }
const s = acc.map(x => x[1]).sort((a, b) => a - b), spikes = acc.filter(x => x[1] > 3).map(x => +x[0].toFixed(2));
const res = { frames: r.length, fps: +(r.length / (r[r.length - 1][0] - r[0][0])).toFixed(1), max: +Math.max(...s).toFixed(2), p99: +s[Math.floor(s.length * 0.99)].toFixed(2), median: +s[Math.floor(s.length / 2)].toFixed(3), spikes: spikes.slice(0, 40), errors: errs.slice(0, 3) };
console.log(JSON.stringify(res));
writeFileSync(out, JSON.stringify({ ...res, acc }));
