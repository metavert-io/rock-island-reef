// usage: node tools/svg2png.mjs in.svg out.png  — render an SVG (a plot) to PNG in headless Chromium
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const [inp, out] = process.argv.slice(2), svg = readFileSync(inp, 'utf8');
const w = +(/width="(\d+)"/.exec(svg)?.[1] ?? 1600), h = +(/height="(\d+)"/.exec(svg)?.[1] ?? 600);
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: w, height: h } });
await p.setContent(`<body style="margin:0;background:#111">${svg}</body>`); await p.screenshot({ path: out }); await b.close();
