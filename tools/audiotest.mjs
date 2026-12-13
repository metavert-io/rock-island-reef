// usage: node tools/audiotest.mjs  — start the page, click "Swim on your own", check the sound started without errors and
// that breathing under water reaches the regulator (the page counts the breaths)
import { chromium } from 'playwright';
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5173/');
await p.waitForFunction(() => window.__demo?.frame > 30, null, { timeout: 180000 });
await p.click('#explore'); await p.waitForTimeout(6000);
console.log(JSON.stringify(await p.evaluate(() => ({ exhales: window.__demo.exhales, under: window.__demo.under }))), 'errors', errs.slice(0, 3));
await b.close();
