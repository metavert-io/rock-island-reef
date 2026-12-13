// usage: node tools/datahash.mjs [out.json] [--compare other.json] [--skip a,b]  — a hash of every file the bakes write
// (web/public/data; --skip leaves the named files out),
// for checking that a change to how the bakes run changes nothing they make. JSON files are hashed without their "baked"
// time (manifest.json says when it was baked). With --compare, prints the files that differ, are new or are gone.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const D = new URL('../web/public/data/', import.meta.url).pathname, args = process.argv.slice(2);
const out = {}, si = args.indexOf('--skip'), skip = new Set(si >= 0 ? args[si + 1].split(',') : []);
for (const f of readdirSync(D).sort()) {
  if (skip.has(f)) continue;
  let b = readFileSync(D + f);
  if (f.endsWith('.json')) { const j = JSON.parse(b); delete j.baked; b = Buffer.from(JSON.stringify(j)); }
  out[f] = createHash('sha256').update(b).digest('hex');
}
const ci = args.indexOf('--compare'), against = ci >= 0 ? args[ci + 1] : null, file = args.find(a => !a.startsWith('--') && a !== against && (si < 0 || a !== args[si + 1]));
if (file) writeFileSync(file, JSON.stringify(out, null, 1));
if (args.includes('--compare')) {
  const other = Object.fromEntries(Object.entries(JSON.parse(readFileSync(against, 'utf8'))).filter(([k]) => !skip.has(k)));
  const differ = Object.keys(out).filter(k => k in other && other[k] !== out[k]), added = Object.keys(out).filter(k => !(k in other)), gone = Object.keys(other).filter(k => !(k in out));
  console.log(JSON.stringify({ files: Object.keys(out).length, same: Object.keys(out).length - differ.length - added.length, differ, added, gone }));
  process.exit(differ.length || added.length || gone.length ? 1 : 0);
} else console.log(`${Object.keys(out).length} files hashed${file ? ' -> ' + file : ''}`);
