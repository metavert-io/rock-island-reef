// usage: node tools/textures.mjs  — fetch the CC0 photo-scanned materials from ambientCG and pack them for the page:
//   web/public/textures/<name>_color.jpg   base colour (sRGB)            (grate: _color.png with opacity in alpha)
//   web/public/textures/<name>_normal.jpg  OpenGL normal map
//   web/public/textures/<name>_orm.jpg     R ambient occlusion, G roughness, B height (displacement)
// The zips go to assets-src/ambientcg/<ID>/ (each in its own folder). Both folders are git-ignored: this script makes them.
// Needs ImageMagick (magick) and unzip. Every asset is CC0 (public domain): see CREDITS.md.
import { existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = ROOT + 'assets-src/ambientcg/', OUT = ROOT + 'web/public/textures/';
export const MATERIALS = {
  // the reef: white coral sand with ripples, smooth sand, the reef's limestone (encrusted, tinted in the page), pitted karst
  sand: ['Ground093A', 2048], sandflat: ['Ground093C', 1024], limestone: ['Rock062', 2048], karst: ['Ground054', 1024],
  // the islands above water: weathered limestone, layered rock (the reef's rock pieces)
  cliff: ['Rock063', 2048], layered: ['Rock051', 1024],
};
mkdirSync(OUT, { recursive: true });
const magick = (...args) => execFileSync('magick', args, { stdio: ['ignore', 'ignore', 'inherit'] });

for (const [name, [id, size]] of Object.entries(MATERIALS)) {
  const dir = SRC + id + '/', zip = dir + id + '_2K-JPG.zip';
  mkdirSync(dir, { recursive: true });
  if (!readdirSync(dir).some(f => f.endsWith('_Color.jpg')) && !existsSync(zip)) {
    const r = await fetch(`https://ambientcg.com/get?file=${id}_2K-JPG.zip`);
    if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
    writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  }
  if (!readdirSync(dir).some(f => f.endsWith('_Color.jpg'))) execFileSync('unzip', ['-o', '-q', zip, '-d', dir]);
  const f = kind => { const hit = readdirSync(dir).find(x => x.endsWith(`_${kind}.jpg`)); return hit ? dir + hit : null; };
  const color = f('Color'), normal = f('NormalGL'), rough = f('Roughness'), ao = f('AmbientOcclusion'), height = f('Displacement'), opacity = f('Opacity');
  const R = `${size}x${size}!`;
  if (opacity) magick(color, opacity, '-resize', R, '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', OUT + `${name}_color.png`);
  else magick(color, '-resize', R, '-quality', '88', OUT + `${name}_color.jpg`);
  magick(normal, '-resize', R, '-quality', '92', OUT + `${name}_normal.jpg`);
  // ORM: missing maps become flat (AO white, height mid grey)
  const ch = (file, fill) => file ? [file, '-resize', R, '-colorspace', 'gray'] : ['-size', `${size}x${size}`, `xc:${fill}`];
  magick(...ch(ao, 'white'), ...ch(rough, 'gray50'), ...ch(height, 'gray50'), '-combine', '-quality', '92', OUT + `${name}_orm.jpg`);
  console.log(`${name}: ${id} ${size}px${opacity ? ' (with opacity)' : ''}${ao ? '' : ' (no AO)'}`);
}

writeFileSync(ROOT + 'CREDITS.md', `# Credits

Photo-scanned materials from [ambientCG](https://ambientcg.com), all CC0 1.0 (public domain). Fetched and packed by
\`node tools/textures.mjs\`.

| In the page | ambientCG asset |
|---|---|
${Object.entries(MATERIALS).map(([n, [id]]) => `| ${n} | [${id}](https://ambientcg.com/view?id=${id}) |`).join('\n')}

Everything else is made here: the reef, the islands, the jungle, the creatures and their colours are grown by Daedala in
the bake (\`node bake.mjs\`) or drawn by the page's shaders; the leaf texture is painted on a canvas in the page; the sound
is synthesised live with Web Audio. No recordings, no other images, no models from elsewhere.
`);
