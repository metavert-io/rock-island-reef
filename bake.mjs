// Bake Rock Island Reef for the page: cook the scenes with Daedala and write web/public/data/*.bin and manifest.json.
//   npm run bake (daedala bake: this script, logged as one run with everything it cooks), or node bake.mjs
// Each file it writes is recorded with the graph nodes that made it (recordOutput): `daedala outputs` lists them, and
// `daedala outputs --verify` says whether each is still as written.
import { mkdirSync, writeFileSync } from 'node:fs';
import { graph, cook, triangulate, closeGpu, recordOutput } from 'daedala';
import * as P from './scenes/plan.ts';
import { buildReef } from './scenes/reef.ts';
import { buildLife, KINDS } from './scenes/life.ts';
import { buildJungle, TREE_KINDS, TREE_VARIANTS } from './scenes/jungle.ts';

const OUT = new URL('./web/public/data/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const t0 = performance.now();
let life = null, jungle = null;
const G = graph('reef-bake', g => { const r = buildReef(g); life = buildLife(g); jungle = buildJungle(g); g.output(jungle.place, jungle.vines, jungle.vineCurves, ...Object.values(jungle.wood).flat(), ...Object.values(jungle.leaves).flat(), ...jungle.extra.figroots, r.inner, r.outer, r.curtain, r.islands, r.rocks, r.sdf, r.notchSdf, r.notchProbe, r.edge, life.placed, ...Object.values(life.meshes).flat(), ...Object.values(life.polyps).flat(), ...Object.values(life.textures)); });
const { values } = await cook(G, { cacheDir: new URL('./.daedala/cache/', import.meta.url).pathname, log: m => process.env.VERBOSE && console.log(m) });
const files = {};
// (from: the nodes a pack came from; by default the node of the same name)
const write = (name, arrays, from = values.has(name) ? [name] : []) => {
  let off = 0; const parts = [], index = {};
  for (const [k, a] of Object.entries(arrays)) { const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } const buf = Buffer.from(a.buffer, a.byteOffset, a.byteLength); index[k] = { offset: off, length: a.length, type: a.constructor.name }; parts.push(buf); off += buf.byteLength; }
  writeFileSync(OUT + name + '.bin', Buffer.concat(parts)); files[name] = { file: name + '.bin', bytes: off, arrays: index };
  recordOutput(OUT + name + '.bin', { graph: G, nodes: from });
};
// a mesh as shared points with chosen point attributes, triangulated
function mesh(geo, attrs = []) {
  const { tri } = triangulate(geo), idx = Uint32Array.from(tri, v => geo.vertPoint[v]), out = { position: Float32Array.from(geo.P), index: idx };
  for (const a of attrs) out[a] = Float32Array.from(geo.points.data(a));
  return out;
}
const field = (name, node, fname, layers) => { const f = values.get(node).fields.get(fname); write(name, Object.fromEntries(layers.map(l => [l, f.layer(l)])), [node]); return { dims: f.dims, dx: f.dx, origin: f.origin }; };
const inner = field('inner', 'bottom', 'terrain', ['height', 'sand', 'rubble', 'zone', 'along', 'edge']);
const outer = field('outer', 'apron', 'terrain', ['height', 'sand']);
const sdf = field('sdf', 'reef_sdf', 'sdf', ['sdf']);
const notch = field('notch_sdf', 'notch_sdf', 'sdf', ['sdf']);
write('wall', mesh(values.get('wall'), ['depth', 'along', 'cavity']));
write('islands', mesh(values.get('islands'), ['kind', 'island', 'shade']));
write('rocks', mesh(values.get('rocks'), ['kind']));
// the reef's life: each variant's mesh (positions, normals, its float attributes), and where every one of them goes
const lifeIndex = {};
for (const [kind, nodes] of Object.entries(life.meshes)) {
  lifeIndex[kind] = nodes.map(n => {
    const geo = values.get(n.name), attrs = geo.points.names().filter(a => a !== 'P' && a !== 'N' && geo.points.get(a).type === 'f32');
    const m = mesh(geo, attrs); if (geo.points.has('N')) m.normal = Float32Array.from(geo.points.data('N'));
    write('m_' + n.name, m, [n.name]);
    return { file: 'm_' + n.name, attrs: attrs.map(a => [a, geo.points.get(a).size]), points: geo.pointCount, triangles: m.index.length / 3 };
  });
}
// the polyps of each fan, whip and soft coral variant: where each stands on its branch (P), which way (N), its size and where
// along its branch, shuffled
const polypIndex = {};
for (const [kind, nodes] of Object.entries(life.polyps)) polypIndex[kind] = nodes.map(n => {
  const geo = values.get(n.name), N = geo.points.data('N');
  write('p_' + n.name, { P: Float32Array.from(geo.P), N: Float32Array.from(N), size: Float32Array.from(geo.points.data('size')), along: Float32Array.from(geo.points.data('along')) }, [n.name]);
  return { file: 'p_' + n.name, count: geo.pointCount };
});
// the jungle: each tree kind's variants (wood swept, its leaves as card points or strap meshes), where the trees stand, the vines
const jungleIndex = { kinds: TREE_KINDS, variants: TREE_VARIANTS, wood: {}, leaves: {}, roots: [] };
const pick = (geo, names) => names.filter(a => geo.points.has(a));
for (const [kind, nodes] of Object.entries(jungle.wood)) jungleIndex.wood[kind] = nodes.map(n => { const geo = values.get(n.name), m = mesh(geo, pick(geo, ['curveu', 'curvev', 'arc', 'height', 'pscale'])); if (geo.points.has('N')) m.normal = Float32Array.from(geo.points.data('N')); write('j_' + n.name, m, [n.name]); return 'j_' + n.name; });
for (const [kind, nodes] of Object.entries(jungle.leaves)) jungleIndex.leaves[kind] = nodes.map(n => {
  const geo = values.get(n.name);
  if (geo.primCount === 0) { write('j_' + n.name, { P: Float32Array.from(geo.P), dir: Float32Array.from(geo.points.data('dir')), size: Float32Array.from(geo.points.data('size')), roll: Float32Array.from(geo.points.data('roll')), reach: Float32Array.from(geo.points.data('reach')), height: Float32Array.from(geo.points.data('height')) }, [n.name]); return { file: 'j_' + n.name, cards: true }; }
  write('j_' + n.name, mesh(geo, ['along', 'side', 'leaf']), [n.name]); return { file: 'j_' + n.name, cards: false };
});
jungleIndex.roots = jungle.extra.figroots.map(n => { const geo = values.get(n.name); write('j_' + n.name, mesh(geo, pick(geo, ['curveu'])), [n.name]); return 'j_' + n.name; });
{ const t = values.get('trees'); write('trees', { P: Float32Array.from(t.P), kind: Float32Array.from(t.points.data('kind')), variant: Float32Array.from(t.points.data('variant')), scale: Float32Array.from(t.points.data('scale')), yaw: Float32Array.from(t.points.data('yaw')), island: Float32Array.from(t.points.data('island')) }); }
{ const v = values.get('vines'), vc = values.get('vine_curves'); write('vines', mesh(v, [])); write('vine_leaves', { P: Float32Array.from(vc.detail.leafP), dir: Float32Array.from(vc.detail.leafDir) }, ['vine_curves']); }
const pl = values.get('placed');
// the detail textures (v, 0..1, as bytes)
// (packed into one RGBA texture: a shader may only sample sixteen textures)
const texInfo = { channels: Object.keys(life.textures), file: 't_detail', size: 256 }, rgba = new Uint8Array(256 * 256 * 4);
Object.values(life.textures).forEach((node, c) => { const v = values.get(node.name).fields.get('pattern').layer('v'); let mx = 0; for (const x of v) mx = Math.max(mx, x); for (let i = 0; i < v.length; i++) rgba[i * 4 + c] = Math.round(255 * Math.min(1, v[i] / Math.max(mx, 1e-6))); });
write('t_detail', { rgba }, Object.values(life.textures).map(n => n.name));
write('placed', { P: Float32Array.from(pl.P), kind: Float32Array.from(pl.points.data('kind')), variant: Float32Array.from(pl.points.data('variant')), scale: Float32Array.from(pl.points.data('scale')), yaw: Float32Array.from(pl.points.data('yaw')), nrm: Float32Array.from(pl.points.data('nrm')), tint: Float32Array.from(pl.points.data('tint')), orient: Float32Array.from(pl.points.data('orient')), onGround: Float32Array.from(pl.points.data('onGround')), tpl: Float32Array.from(pl.points.data('tpl')) });
const edge = values.get('edge');   // (the 'placed' pack above comes from the node of its name)
write('edge', { P: Float32Array.from(edge.P), along: Float32Array.from(edge.points.data('along')) });

const manifest = {
  baked: new Date().toISOString(), files, inner, outer, sdf, notch: { ...notch, ...values.get('notch_probe').detail.notch },
  life: { kinds: life.kinds, meshes: lifeIndex, polyps: polypIndex, counts: pl.detail.settle.counts, settle: { ...pl.detail.settle, counts: undefined }, textures: texInfo },
  jungle: { ...jungleIndex, counts: values.get('trees').detail.trees.counts },
  detail: { curtain: values.get('wall').detail.curtain, islands: values.get('islands').detail.islands, rocks: values.get('rocks').detail.rocks, sdf: values.get('reef_sdf').detail.sdf },
  plan: { INNER: P.INNER, OUTER: P.OUTER, EDGE: P.EDGE, CORNER: P.CORNER, DEPTH: P.DEPTH, ISLAND: P.ISLAND, ISLANDS: P.ISLANDS, CURRENT: P.CURRENT, NOTCH: P.NOTCH, MUSHROOMS: P.MUSHROOMS, ARCHES: P.ARCHES, FLOW: P.FLOW, SDFBOX: P.SDFBOX, SKIFF: P.SKIFF },
};
writeFileSync(OUT + 'manifest.json', JSON.stringify(manifest, null, 1));
recordOutput(OUT + 'manifest.json', G);
console.log(`baked in ${((performance.now() - t0) / 1000).toFixed(1)} s:`, Object.entries(files).map(([k, f]) => `${k} ${(f.bytes / 1e6).toFixed(2)} MB`).join(', '));
await closeGpu();
