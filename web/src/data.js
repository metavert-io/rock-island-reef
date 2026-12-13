// The baked data: manifest.json and one .bin per pack, sliced into typed arrays by the manifest's index. Reports the bytes
// loaded so far (for the start screen's bar).
const TYPES = { Float32Array, Int32Array, Uint32Array, Uint8Array };   // (arrays sit at 4-byte offsets)

export async function loadData(onProgress = () => {}, base = './data/') {
  const manifest = await (await fetch(base + 'manifest.json')).json();
  const total = Object.values(manifest.files).reduce((t, f) => t + f.bytes, 0);
  let done = 0;
  const packs = {};
  await Promise.all(Object.entries(manifest.files).map(async ([name, f]) => {
    const res = await fetch(base + f.file), reader = res.body.getReader(), chunks = [];
    for (;;) { const { done: end, value } = await reader.read(); if (end) break; chunks.push(value); done += value.length; onProgress(done / total); }
    const buf = new Uint8Array(f.bytes); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
    packs[name] = Object.fromEntries(Object.entries(f.arrays).map(([k, a]) => [k, new TYPES[a.type](buf.buffer, a.offset, a.length)]));
  }));
  return { manifest, packs };
}
