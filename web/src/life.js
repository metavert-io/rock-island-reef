// The reef's life, drawn: every coral, fan, sponge, anemone and clam the bake placed, as instances of the few meshes Daedala
// grew of each kind. Each kind coloured its own way (staghorn brown with violet tips, gorgonians red, orange and yellow, tube
// sponges lavender, the clams' mantles blue, green, purple and gold), fans, whips and tentacles swaying in the surge.
//
// What a frame draws (the reef asks for 215 M triangles if every colony is drawn whole):
// - near the camera (within about 12 m) each colony as its mesh, only those in view;
// - beyond, as an impostor (Daedala's nodes/impostor): one quad each, baked at load from the variant's own shape from every
//   direction (whole-sphere: the diver sees them from above, the side and below), turned as the bake settled it (a
//   quaternion: tilted to the rock, fans across the current), coloured per colony as its mesh is (the bake keeps where its
//   colours blend, base to tip, ridge to valley, and the page paints that with the colony's palette);
// - the two handed over by a dither in a band of a few metres, so no colony pops;
// - small things thinned with distance, nothing past the water's visibility;
// - the lists made again only when the camera has moved or turned a little, sent to the GPU as the instances in use.
import * as THREE from 'three/webgpu';
import { laid, bump } from './detail.js';
import { bakeImpostors, impostorNodes, ditherKeep, quatRotate } from 'daedala/nodes/impostor';
import { attribute, positionLocal, positionGeometry, positionWorld, normalWorld, cameraPosition, vec2, vec3, vec4, float, int, mix, smoothstep, sin, cos, pow, abs, clamp, uniform, uniformArray, time, hash, max, min, normalize, dot, length, step, mx_noise_float, mx_worley_noise_float, mx_fractal_noise_float, transformNormalToView, fract, floor, select, varying } from 'three/tsl';

const PAL = {
  // [base, tip] pairs to choose from per instance (linear colour)
  staghorn: [[[0.3, 0.2, 0.1], [0.55, 0.38, 0.85]], [[0.36, 0.27, 0.13], [0.8, 0.72, 0.6]], [[0.22, 0.2, 0.12], [0.3, 0.6, 0.9]], [[0.4, 0.3, 0.17], [0.95, 0.7, 0.45]]],
  bushy: [[[0.62, 0.22, 0.32], [0.9, 0.5, 0.6]], [[0.35, 0.24, 0.12], [0.6, 0.45, 0.3]], [[0.35, 0.45, 0.18], [0.6, 0.7, 0.35]], [[0.6, 0.35, 0.12], [0.9, 0.65, 0.3]]],
  table: [[[0.35, 0.3, 0.18], [0.7, 0.68, 0.55]], [[0.28, 0.32, 0.2], [0.55, 0.75, 0.55]], [[0.4, 0.28, 0.32], [0.8, 0.6, 0.75]]],
  fan: [[[0.55, 0.05, 0.04], [0.85, 0.12, 0.08]], [[0.8, 0.32, 0.04], [1.0, 0.55, 0.12]], [[0.85, 0.65, 0.05], [1.0, 0.85, 0.25]], [[0.45, 0.08, 0.35], [0.75, 0.2, 0.55]], [[0.9, 0.45, 0.35], [1.0, 0.75, 0.6]]],
  whip: [[[0.75, 0.15, 0.05], [0.95, 0.35, 0.1]], [[0.85, 0.7, 0.1], [1.0, 0.9, 0.3]], [[0.25, 0.1, 0.06], [0.6, 0.35, 0.2]]],
};
// (single colours per instance)
const COL = {
  soft: [[0.95, 0.25, 0.35], [0.95, 0.45, 0.1], [0.75, 0.15, 0.55], [0.95, 0.75, 0.15], [0.85, 0.1, 0.12], [0.55, 0.2, 0.75]],
  ridge: [[0.42, 0.38, 0.18], [0.3, 0.45, 0.22], [0.5, 0.36, 0.22], [0.55, 0.5, 0.25]], valley: [[0.12, 0.3, 0.14], [0.35, 0.18, 0.08], [0.15, 0.22, 0.25], [0.3, 0.12, 0.2]],
  boulder: [[0.3, 0.24, 0.1], [0.26, 0.17, 0.22], [0.34, 0.3, 0.18], [0.2, 0.24, 0.12]],
  dome: [[0.25, 0.38, 0.1], [0.45, 0.16, 0.32], [0.6, 0.42, 0.1], [0.55, 0.22, 0.08], [0.7, 0.55, 0.12], [0.35, 0.24, 0.12], [0.62, 0.3, 0.38], [0.15, 0.42, 0.3], [0.4, 0.3, 0.1]],
  plate: [[0.42, 0.25, 0.1], [0.5, 0.2, 0.48], [0.8, 0.65, 0.1], [0.3, 0.45, 0.2], [0.7, 0.35, 0.12], [0.85, 0.45, 0.55]],
  barrel: [[0.6, 0.16, 0.1], [0.65, 0.32, 0.3], [0.5, 0.22, 0.15], [0.55, 0.15, 0.35]],
  tubes: [[0.5, 0.15, 0.7], [0.85, 0.7, 0.1], [0.8, 0.25, 0.55], [0.55, 0.3, 0.8], [0.9, 0.5, 0.1]],
  ear: [[0.9, 0.45, 0.08], [0.95, 0.75, 0.12], [0.8, 0.3, 0.05]],
  anemone: [[0.45, 0.42, 0.22], [0.55, 0.3, 0.25], [0.35, 0.45, 0.3]], anemoneTip: [[0.85, 0.35, 0.45], [0.35, 0.75, 0.55], [0.95, 0.85, 0.4]],
  carpet: [[0.2, 0.5, 0.35], [0.45, 0.3, 0.55], [0.25, 0.35, 0.6]], carpetTip: [[0.5, 0.85, 0.6], [0.85, 0.55, 0.9], [0.5, 0.75, 1.0]],
  mantleA: [[0.05, 0.25, 0.85], [0.1, 0.55, 0.45], [0.45, 0.15, 0.7], [0.75, 0.55, 0.08], [0.15, 0.45, 0.9]], mantleB: [[0.2, 0.9, 0.95], [0.75, 0.95, 0.35], [0.2, 0.5, 1.0], [0.25, 0.75, 0.4], [0.9, 0.95, 0.4]],
};
const SPONGE_INSIDE = { barrel: 0.25, tubes: 0.12, ear: 0.9 };

function geometryFor(pack, info) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pack.position, 3));
  if (pack.normal) geo.setAttribute('normal', new THREE.BufferAttribute(pack.normal, 3));
  for (const [a, size] of info.attrs) if (pack[a]) geo.setAttribute(a, new THREE.BufferAttribute(pack[a], size));
  geo.setIndex(new THREE.BufferAttribute(pack.index, 1));
  if (!pack.normal) geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// per kind: where the mesh hands over to its impostor (m; the band is HAND wide), the impostor's frame size (texels), how far
// its impostors are drawn (a share of the water's visibility) and where small ones thin out [from, to] (m)
const HAND = 3;
const DRAW = {
  staghorn: { at: 12, F: 48, reach: 0.75, thin: [30, 55] }, bushy: { at: 12, F: 48, reach: 0.6, thin: [28, 50] }, table: { at: 14, F: 64, reach: 1 },
  fan: { at: 13, F: 64, reach: 1 }, whip: { at: 12, F: 48, reach: 1, thin: [30, 60] }, soft: { at: 12, F: 48, reach: 0.6, thin: [26, 45] },
  brain: { at: 10, F: 48, reach: 0.6, thin: [22, 42] }, boulder: { at: 13, F: 48, reach: 1 }, dome: { at: 9, F: 32, reach: 0.4, thin: [16, 28] },
  plate: { at: 9, F: 32, reach: 0.4, thin: [14, 28] }, barrel: { at: 13, F: 48, reach: 1 }, tubes: { at: 12, F: 48, reach: 0.6, thin: [26, 45] },
  ear: { at: 12, F: 48, reach: 0.7, thin: [28, 50] }, anemone: { at: 11, F: 48, reach: 0.6, thin: [25, 42] }, carpet: { at: 11, F: 48, reach: 0.6 },
  clam: { at: 10, F: 32, reach: 0.6, thin: [20, 40] },
};
// the kinds whose colonies cast shadows (big, solid ones; their impostors cast them too)
const SHADOWS = new Set(['table', 'boulder', 'barrel']);

export function createLife(manifest, packs, { U, current, detail, renderer, frames = 8 }) {
  const L = manifest.life, kinds = L.kinds, group = new THREE.Group(); group.name = 'life';
  const pl = packs.placed, N = pl.kind.length, cur = new THREE.Vector3(current[0], 0, current[1]).normalize();
  const surge = U.surge ?? uniform(1);
  const n01 = (p, s) => mx_noise_float(p.mul(s)).mul(0.5).add(0.5);
  // per instance: its tint (palette and mottling) and its hand-off fade (0 the mesh alone .. 1 its impostor alone), packed
  const tfA = attribute('tf', 'vec2'), tintA = tfA.x, fadeA = tfA.y;
  const pick = (list, t) => { const n = list.length; let c = vec3(...list[0]); for (let i = 1; i < n; i++) c = select(t.greaterThanEqual(i / n), vec3(...list[i]), c); return c; };
  // sway: the instance's tip moves with the surge along the current, more the higher up the geometry
  const sway = (amp, freq = 0.9) => { const h = max(positionGeometry.y, 0), ph = tintA.mul(6.283); return vec3(cur.x, 0, cur.z).mul(sin(time.mul(freq).add(ph)).mul(0.7).add(0.3).mul(surge)).mul(h.mul(h).mul(amp)); };

  const mat = {};
  const D = detail;
  const std = (o = {}) => new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.7, ...o });
  // per colony: its palette by tint, and a slow mottling across it (colonies are never one flat colour)
  const mottle = (k = 1.5) => n01(positionWorld, k).mul(0.6).add(n01(positionWorld, k * 5.3).mul(0.35)).add(n01(positionWorld, k * 17.0).mul(0.2)).add(0.45);
  // relief that still reads a few metres off: a coarse layer of the same patterns under the fine one
  const midH = () => laid(D.maze, 0.6).mul(0.6).add(laid(D.polyps, 0.35).mul(0.4));
  // polyps: a fine pitting in the coral's skin (corallites a few millimetres across)
  const polypH = (tile = 0.045) => laid(D.polyps, tile);
  // swept corals: the branch's colour from base to tip (curveu: 0 at its start, 1 at its tip), a palette per instance
  const branched = (kind, rough = 0.75, swayAmp = 0, polyps = 0.0012) => {
    const m = std({ roughness: rough }), pal = PAL[kind], cu = attribute('curveu', 'float'), t = tintA;
    const base = pick(pal.map(p => p[0]), t), tip = pick(pal.map(p => p[1]), t), h = polypH();
    m.colorNode = mix(base, tip, smoothstep(0.55, 1.0, cu)).mul(mottle()).mul(h.mul(-0.35).add(1.05));
    m.normalNode = bump(h.mul(polyps).add(midH().mul(polyps * 3)), 1);
    if (kind === 'fan' || kind === 'whip') {
      m.side = THREE.DoubleSide; m.emissiveNode = tip.mul(0.04);
      // a gorgonian's skin: a fine grain of sclerites, and in rows along each branch (staggered round it) the calyces its
      // polyps rise from, little pale mounds with a dark mouth (the polyps themselves are drawn over them near the camera)
      const arc = attribute('arc', 'float'), cv = attribute('curvev', 'float');
      const au = arc.div(0.0065), row = floor(au), av = cv.mul(4).add(fract(row.mul(0.5))), d = length(vec2(fract(au).sub(0.5), fract(av).sub(0.5).mul(1.3)));
      const fade = smoothstep(0.5, 0.2, au.fwidth()), calyx = smoothstep(0.42, 0.2, d).mul(fade), mouth = smoothstep(0.12, 0.05, d).mul(fade);
      const grain = laid(D.pores, 0.006);
      m.colorNode = m.colorNode.mul(calyx.mul(0.35).add(1)).add(vec3(0.05).mul(calyx)).mul(float(1).sub(mouth.mul(0.5))).mul(grain.mul(0.12).add(0.94));
      m.normalNode = bump(h.mul(polyps).add(midH().mul(polyps * 3)).add(calyx.mul(0.0012)).sub(mouth.mul(0.0006)).add(grain.mul(0.00012)), 1);
    }
    if (swayAmp) m.positionNode = positionLocal.add(sway(swayAmp));
    return m;
  };
  mat.staghorn = branched('staghorn'); mat.bushy = branched('bushy', 0.8); mat.table = branched('table', 0.75, 0, 0.0016);
  mat.fan = branched('fan', 0.6, 0.12, 0.0006); mat.whip = branched('whip', 0.6, 0.18, 0.0006);
  // soft corals: translucent, light passing through their fat branches (glowing a little where the sun is behind), white
  // sclerites speckling them, polyps fluffing their tips; swaying
  {
    const m = std({ roughness: 0.6 }), cu = attribute('curveu', 'float'), t = tintA;
    const c = pick(COL.soft, t);
    const specks = smoothstep(0.75, 0.9, laid(D.polyps, 0.03));
    m.colorNode = mix(c.mul(0.75), c.mul(1.1).add(0.05), smoothstep(0.4, 1.0, cu)).mul(specks.mul(0.4).add(0.85)).add(vec3(0.3).mul(specks).mul(0.3));
    m.emissiveNode = c.mul(0.06).add(c.mul(0.12).mul(smoothstep(0.6, 1.0, cu)));
    m.normalNode = bump(laid(D.polyps, 0.05), 0.002);
    m.positionNode = positionLocal.add(sway(0.08, 1.1));
    mat.soft = m;
  }
  // brain coral: ridges and valleys in two tones, ridges with a pale edge, the valleys' fine septa
  {
    const m = std({ roughness: 0.8 }), gr = attribute('groove', 'float');
    const ridge = pick(COL.ridge, tintA), valley = pick(COL.valley, tintA);
    const septa = laid(D.worms, 0.03);
    m.colorNode = mix(ridge.mul(1.15), valley, smoothstep(0.3, 0.8, gr)).mul(mottle(3)).mul(septa.mul(-0.25).add(1.05));
    m.normalNode = bump(septa, 0.0015);
    mat.brain = m;
  }
  // boulder (Porites) and the small domes: bumpy, yellow-brown, purple, green or cream, polyps pitting them
  // (two textures by colony: polyp-pitted like Porites and Goniastrea, or meandering like a small brain; the polyps big
  // enough to see at arm's length, mottled darker in the hollows)
  const massive = cols => {
    const m = std({ roughness: 0.92 }), c = pick(cols, tintA), meander = step(0.6, hash(tintA.mul(91.3))), cup = attribute('cup', 'float');
    const h = mix(laid(D.polyps, 0.11), laid(D.maze, 0.22), meander);
    m.colorNode = c.mul(mottle(2.5)).mul(h.mul(-0.55).add(1.15)).mul(n01(positionWorld, 0.7).mul(0.5).add(0.7)).mul(cup.mul(-0.55).add(1.05));
    m.specularIntensityNode = float(0.25);
    m.normalNode = bump(h.mul(0.006).add(midH().mul(0.012)), 1);
    return m;
  };
  mat.boulder = massive(COL.boulder);
  mat.dome = massive(COL.dome);
  // plates: encrusting and foliose corals, their surface ridged and pitted, rims paler
  {
    const m = std({ roughness: 0.85, side: THREE.DoubleSide }), c = pick(COL.plate, tintA), h = laid(D.maze, 0.08);
    // (rims paler, where the colony grows; between its ridges the polyps' pits; a slow mottle)
    const up = attribute('normal', 'vec3').y, rim = smoothstep(0.75, 0.2, up), pits = laid(D.polyps, 0.03);
    m.colorNode = c.mul(mottle(2)).mul(h.mul(0.3).add(0.85)).mul(pits.mul(-0.25).add(1.05)).add(vec3(0.12).mul(rim));
    m.normalNode = bump(h.mul(0.003).add(pits.mul(0.0012)), 1);
    mat.plate = m;
  }
  // sponges: rough, pitted with pores and the larger ostia, colour patchy; barrel (brick red to pink-brown, its inside
  // dark), tubes (lavender, blue, pink), ear (orange to yellow)
  const sponge = (cols, inside = 0.25, poreTile = 0.06) => {
    const m = std({ roughness: 0.95, side: THREE.DoubleSide }), part = attribute('part', 'float');
    const c = pick(cols, tintA), pores = laid(D.pores, poreTile), ostia = laid(D.polyps, poreTile * 4);
    // (and a reticulate surface: fine ridges in a net over it)
    const net = smoothstep(0.55, 0.85, laid(D.maze, poreTile * 3));
    const rough = pores.mul(0.6).add(ostia.mul(0.4)).add(net.mul(0.35));
    const outside = c.mul(mottle(4)).mul(pores.mul(-0.45).add(1.05)).mul(smoothstep(0.75, 0.95, ostia).mul(-0.6).add(1));
    m.colorNode = mix(outside, c.mul(inside), clamp(part, 0, 1));
    m.normalNode = bump(rough, 0.004);
    return m;
  };
  mat.barrel = sponge(COL.barrel, SPONGE_INSIDE.barrel, 0.08);
  mat.tubes = sponge(COL.tubes, SPONGE_INSIDE.tubes, 0.04);
  mat.ear = sponge(COL.ear, SPONGE_INSIDE.ear, 0.05);
  // anemones: the disc and column darker, tentacles swaying with the surge, bulbs at their tips
  const anemone = (cols, tips) => {
    const m = std({ roughness: 0.55, side: THREE.DoubleSide }), part = attribute('part', 'float'), al = attribute('along', 'float'), ph = attribute('phase', 'float');
    const c = pick(cols, tintA), tip = pick(tips, tintA);
    m.colorNode = mix(c.mul(0.55), mix(c, tip, smoothstep(0.55, 0.85, al)), clamp(part, 0, 1));
    m.emissiveNode = tip.mul(smoothstep(0.6, 0.9, al)).mul(0.08);
    const wave = sin(time.mul(1.4).add(ph)).mul(0.5).add(sin(time.mul(0.7).add(ph.mul(0.5))).mul(0.5));
    m.positionNode = positionLocal.add(vec3(cur.x, 0.0, cur.z).mul(wave.mul(0.025).add(0.01).mul(surge)).add(vec3(cos(ph), 0, sin(ph)).mul(wave.mul(0.012))).mul(al.mul(al)).mul(select(part.greaterThan(0.5), float(1), float(0))));
    return m;
  };
  mat.anemone = anemone(COL.anemone, COL.anemoneTip);
  mat.carpet = anemone(COL.carpet, COL.carpetTip);
  // giant clams: the shell grey-white streaked with brown; the mantle vivid and iridescent, spotted and lined
  {
    const m = std({ roughness: 0.5, side: THREE.DoubleSide }), part = attribute('part', 'float'), uvA = attribute('uv', 'vec2');
    const shell = mix(vec3(0.62, 0.6, 0.55), vec3(0.4, 0.32, 0.22), smoothstep(0.4, 0.8, n01(positionWorld, 9.0))).mul(smoothstep(0.0, 1.0, uvA.y).mul(0.3).add(0.7));
    const mA = pick(COL.mantleA, tintA);
    const mB = pick(COL.mantleB, tintA);
    const spots = smoothstep(0.18, 0.08, mx_worley_noise_float(vec3(uvA.x.mul(28.0), uvA.y.mul(8.0), tintA.mul(13))));
    const lines = smoothstep(0.65, 0.95, sin(uvA.x.mul(70.0).add(mx_noise_float(vec3(uvA.mul(6.0), tintA)).mul(4))).mul(0.5).add(0.5));
    const rim = smoothstep(0.75, 1.0, abs(uvA.y.sub(0.5)).mul(2));
    const siphon = smoothstep(0.09, 0.05, length(vec2(uvA.x.sub(0.82).mul(3.0), uvA.y.sub(0.5))));
    const V = normalize(cameraPosition.sub(positionWorld)), irid = pow(float(1).sub(abs(dot(V, normalWorld))), 2.0);
    let mantle = mix(mA, mB, spots.max(lines.mul(0.6)));
    mantle = mix(mantle, mB.mul(1.2), rim.mul(0.5));
    mantle = mix(mantle, vec3(0.03, 0.03, 0.05), siphon);
    const isM = smoothstep(1.5, 1.9, part);
    m.colorNode = mix(shell, mantle, isM);
    // the mantle's iridocytes: a sheen that shifts toward cyan and violet at grazing angles, and glows a little
    m.emissiveNode = mix(vec3(0.1, 0.8, 1.0), vec3(0.6, 0.3, 1.0), irid).mul(irid.mul(0.25).add(0.04)).mul(isM).mul(float(1).sub(siphon));
    m.roughnessNode = mix(float(0.75), float(0.3), isM);
    mat.clam = m;
  }

  // the near meshes keep their share of the hand-off's pixels (the impostors draw the others)
  for (const m of Object.values(mat)) m.maskNode = ditherKeep(fadeA);

  // ---- what each kind's impostor shows. Its bake keeps three masks from the mesh's own attributes (where its colours blend:
  // base to tip, ridge to valley, outside to inside), and the impostor paints them with the colony's palette and mottling as
  // its mesh's material does (the fine textures, a pixel or less out there, by their mean)
  const mottleAt = (k, p) => n01(p, k).mul(0.6).add(n01(p, k * 5.3).mul(0.35)).add(n01(p, k * 17.0).mul(0.2)).add(0.45);
  const A = n => attribute(n, 'float');
  const branchedImp = kind => ({
    mask: () => vec3(smoothstep(0.55, 1.0, A('curveu')), 0, 0),
    paint: (k, t, p) => { const pal = PAL[kind], tip = pick(pal.map(q => q[1]), t); return { color: mix(pick(pal.map(q => q[0]), t), tip, k.r).mul(mottleAt(1.5, p)).mul(0.875), emissive: kind === 'fan' || kind === 'whip' ? tip.mul(0.04) : null }; },
  });
  const massiveImp = cols => ({ mask: () => vec3(A('cup'), 0, 0), paint: (k, t, p) => ({ color: pick(cols, t).mul(mottleAt(2.5, p)).mul(0.875).mul(n01(p, 0.7).mul(0.5).add(0.7)).mul(k.r.mul(-0.55).add(1.05)) }) });
  const spongeImp = kind => ({ mask: () => vec3(clamp(A('part'), 0, 1), 0, 0), paint: (k, t, p) => { const c = pick(COL[kind], t); return { color: mix(c.mul(mottleAt(4, p)).mul(0.79), c.mul(SPONGE_INSIDE[kind]), k.r) }; } });
  const anemoneImp = kind => ({
    mask: () => vec3(clamp(A('part'), 0, 1), smoothstep(0.55, 0.85, A('along')), smoothstep(0.6, 0.9, A('along'))),
    paint: (k, t) => { const c = pick(COL[kind], t), tip = pick(COL[kind + 'Tip'], t); return { color: mix(c.mul(0.55), mix(c, tip, k.g), k.r), emissive: tip.mul(k.b).mul(0.08) }; },
  });
  const IMP = {
    staghorn: branchedImp('staghorn'), bushy: branchedImp('bushy'), table: branchedImp('table'), fan: branchedImp('fan'), whip: branchedImp('whip'),
    soft: {
      mask: () => vec3(smoothstep(0.4, 1.0, A('curveu')), smoothstep(0.6, 1.0, A('curveu')), 0),
      paint: (k, t) => { const c = pick(COL.soft, t); return { color: mix(c.mul(0.75), c.mul(1.1).add(0.05), k.r).mul(0.93).add(0.02), emissive: c.mul(0.06).add(c.mul(0.12).mul(k.g)) }; },
    },
    brain: { mask: () => vec3(smoothstep(0.3, 0.8, A('groove')), 0, 0), paint: (k, t, p) => ({ color: mix(pick(COL.ridge, t).mul(1.15), pick(COL.valley, t), k.r).mul(mottleAt(3, p)).mul(0.925) }) },
    boulder: massiveImp(COL.boulder), dome: massiveImp(COL.dome),
    plate: { mask: () => vec3(smoothstep(0.75, 0.2, attribute('normal', 'vec3').y), 0, 0), paint: (k, t, p) => ({ color: pick(COL.plate, t).mul(mottleAt(2, p)).mul(0.93).add(k.r.mul(0.12)) }) },
    barrel: spongeImp('barrel'), tubes: spongeImp('tubes'), ear: spongeImp('ear'),
    anemone: anemoneImp('anemone'), carpet: anemoneImp('carpet'),
    clam: {
      mask: () => {
        const uvA = attribute('uv', 'vec2');
        const spots = smoothstep(0.18, 0.08, mx_worley_noise_float(vec3(uvA.x.mul(28.0), uvA.y.mul(8.0), 6.5)));
        const lines = smoothstep(0.65, 0.95, sin(uvA.x.mul(70.0).add(mx_noise_float(vec3(uvA.mul(6.0), 0.5)).mul(4))).mul(0.5).add(0.5));
        const siphon = smoothstep(0.09, 0.05, length(vec2(uvA.x.sub(0.82).mul(3.0), uvA.y.sub(0.5))));
        return vec3(smoothstep(1.5, 1.9, A('part')), spots.max(lines.mul(0.6)), siphon);
      },
      paint: (k, t, p) => {
        const shell = mix(vec3(0.62, 0.6, 0.55), vec3(0.4, 0.32, 0.22), smoothstep(0.4, 0.8, n01(p, 9.0))).mul(0.85);
        const mantle = mix(mix(pick(COL.mantleA, t), pick(COL.mantleB, t), k.g), vec3(0.03, 0.03, 0.05), k.b);
        return { color: mix(shell, mantle, k.r), emissive: vec3(0.1, 0.8, 1.0).mul(0.05).mul(k.r).mul(float(1).sub(k.b)) };
      },
    },
  };

  // ---- the colonies: each variant's mesh, and where every one of them stands as the bake settled it
  const kindList = Object.keys(L.meshes).filter(k => mat[k]), kIndex = new Map(kindList.map((k, j) => [k, j]));
  const base = {};
  for (const kind of kindList) base[kind] = L.meshes[kind].map(info => geometryFor(packs[info.file], info));
  const items = []; for (let i = 0; i < N; i++) if (kIndex.has(kinds[pl.kind[i]])) items.push(i);
  const n = items.length, K8 = new Uint8Array(n), V8 = new Uint8Array(n), C = new Float32Array(n * 4), MX = new Float32Array(n * 16), QS = new Float32Array(n * 4), PS = new Float32Array(n * 4), TH = new Float32Array(n * 2);
  const counts = kindList.map(k => base[k].map(() => 0));
  {
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), c = new THREE.Vector3();
    items.forEach((i, j) => {
      const kind = kinds[pl.kind[i]], ki = kIndex.get(kind), v = Math.min(pl.variant[i], base[kind].length - 1), s = pl.scale[i];
      Q.set(pl.orient[i * 4], pl.orient[i * 4 + 1], pl.orient[i * 4 + 2], pl.orient[i * 4 + 3]);
      P.set(pl.P[i * 3], pl.P[i * 3 + 1], pl.P[i * 3 + 2]);
      M4.compose(P, Q, S.setScalar(s)); MX.set(M4.elements, j * 16);
      const bs = base[kind][v].boundingSphere; c.copy(bs.center).multiplyScalar(s).applyQuaternion(Q).add(P);
      C.set([c.x, c.y, c.z, bs.radius * s], j * 4); QS.set([Q.x, Q.y, Q.z, Q.w], j * 4); PS.set([P.x, P.y, P.z, s], j * 4);
      K8[j] = ki; V8[j] = v; TH[j * 2] = pl.tint[i]; TH[j * 2 + 1] = ((i * 2654435761) % 4294967296) / 4294967296;
      counts[ki][v]++;
    });
  }
  // the near meshes: one per variant, filled with the colonies near and in view.
  // - Only the attributes its material reads: with at most eight vertex buffers (the instances' matrices this frame and last,
  //   for the motion vectors, among them) three keeps the matrices in a vertex buffer sent when they change; past eight it
  //   puts them in a uniform buffer it sends whole on every render call (0.9 MB a frame for a reef this size).
  // - Each colony keeps its instance slot while it stays near (a freed slot is not given to another colony in the same
  //   update), so last frame's matrix at a slot is the same colony's and the motion vectors (for the temporal AA) stay right.
  // - As many slots as are needed, grown by doubling.
  const USES = { staghorn: ['curveu'], bushy: ['curveu'], table: ['curveu'], fan: ['curveu', 'curvev', 'arc'], whip: ['curveu', 'curvev', 'arc'], soft: ['curveu'], brain: ['groove'], boulder: ['cup'], dome: ['cup'], plate: [], barrel: ['part'], tubes: ['part'], ear: ['part'], anemone: ['part', 'along', 'phase'], carpet: ['part', 'along', 'phase'], clam: ['part', 'uv'] };
  const meshes = [], near = kindList.map(() => []), slotOf = new Int32Array(n).fill(-1), mark = new Uint32Array(n);
  const makeNear = (ki, v, cap, old = null) => {
    const kind = kindList[ki], bg = base[kind][v], geo = old ? old.geometry : new THREE.BufferGeometry();
    if (!old) { for (const name of ['position', 'normal', ...USES[kind]]) if (bg.attributes[name]) geo.setAttribute(name, bg.attributes[name]); geo.setIndex(bg.index); geo.boundingSphere = bg.boundingSphere; }
    const tf = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
    if (old) tf.array.set(old.geometry.attributes.tf.array);
    geo.setAttribute('tf', tf);
    const im = new THREE.InstancedMesh(geo, mat[kind], cap);
    if (old) { im.instanceMatrix.array.set(old.instanceMatrix.array); im.count = old.count; } else im.count = 0;
    im.frustumCulled = false; im.visible = im.count > 0;
    im.name = `${kind}_${v}`; im.receiveShadow = true; im.castShadow = SHADOWS.has(kind);
    im.userData = { ki, v, slots: old ? (() => { const a = new Int32Array(cap).fill(-1); a.set(old.userData.slots); return a; })() : new Int32Array(cap).fill(-1), free: old ? old.userData.free : [], lo: 0, hi: im.count };
    return im;
  };
  kindList.forEach((kind, ki) => base[kind].forEach((bg, v) => { const im = makeNear(ki, v, Math.min(64, Math.max(1, counts[ki][v]))); group.add(im); meshes.push(im); near[ki].push(im); }));
  const grow = im => { const u = im.userData, bigger = makeNear(u.ki, u.v, im.instanceMatrix.count * 2, im); group.remove(im); im.dispose(); group.add(bigger); meshes[meshes.indexOf(im)] = bigger; near[u.ki][u.v] = bigger; return bigger; };
  const ZERO = new Float32Array(16);

  // ---- the impostors: each kind's variants baked into one atlas from every direction (from their masks), one draw per kind
  const imps = [];
  {
    const bakeScene = [];
    const slotsOf = kindList.map(kind => {
      const cfg = DRAW[kind] ?? { F: 48 }, roughness = mat[kind].roughness ?? 0.8;
      const capture = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness, side: THREE.DoubleSide });
      capture.colorNode = IMP[kind].mask();
      const list = base[kind].map(bg => {
        const g = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(bg.attributes)) g.setAttribute(name, a); g.setIndex(bg.index);
        const mesh = new THREE.Mesh(g, capture), bs = bg.boundingSphere;
        return { object: mesh, center: [bs.center.x, bs.center.y, bs.center.z], radius: bs.radius * 1.02 };
      });
      bakeScene.push(capture);
      return { kind, cfg, list };
    });
    for (const [ki, { kind, cfg, list }] of slotsOf.entries()) {
      const atlas = bakeImpostors(renderer, list, { frames, size: cfg.F, hemi: false, columns: list.length });
      imps[ki] = impostorSet(kind, atlas, counts[ki].reduce((a, b) => a + b, 0));
      group.add(imps[ki].mesh);
    }
    for (const m of bakeScene) m.dispose();
  }

  function impostorSet(kind, atlas, cap) {
    const quad = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index; geo.setAttribute('position', quad.getAttribute('position'));
    const iA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), iR = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    geo.setAttribute('iA', iA); geo.setAttribute('iB', iB); geo.setAttribute('iR', iR); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const S = uniformArray(atlas.slots.map(q => new THREE.Vector4(q.center[0], q.center[1], q.center[2], q.radius)), 'vec4');
    const a = attribute('iA', 'vec4'), b = attribute('iB', 'vec4'), q = attribute('iR', 'vec4'), sl = S.element(int(b.x));
    const I = impostorNodes({ atlas, center: a.xyz.add(quatRotate(q, sl.xyz.mul(a.w))), radius: sl.w.mul(a.w), slot: b.x, rotation: q, parallax: 6 });
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, side: THREE.DoubleSide });
    const tint = varying(b.z, 'vLifeTint'), fade = varying(b.y, 'vLifeFade'), k = I.albedo;
    const { color, emissive } = IMP[kind].paint(k, tint, I.hit);
    m.positionNode = I.position;
    m.colorNode = color; if (emissive) m.emissiveNode = emissive;
    m.normalNode = transformNormalToView(I.normal); m.roughnessNode = I.roughness;
    m.maskNode = I.alpha.greaterThan(0.45).and(ditherKeep(fade, true));
    // (?handoff: the impostors tinted magenta, to see where the meshes hand over to them)
    if (typeof location !== 'undefined' && /[?&]handoff/.test(location.search)) { m.colorNode = mix(color, vec3(1, 0, 1), 0.65); m.emissiveNode = vec3(0.25, 0, 0.25); }
    const mesh = new THREE.Mesh(geo, m); mesh.userData.atlas = atlas; mesh.frustumCulled = false; mesh.name = `${kind}_imp`; mesh.castShadow = SHADOWS.has(kind); mesh.receiveShadow = true; mesh.visible = false;
    return { mesh, material: m, geo, A: iA.array, B: iB.array, R: iR.array, attrs: [iA, iB, iR], cap, n: 0, atlas };
  }

  // ---- each frame: which colonies are drawn, and how
  const frustum = new THREE.Frustum(), PV = new THREE.Matrix4(), sphere = new THREE.Sphere(), lastP = new THREE.Vector3(1e9, 0, 0), lastQ = new THREE.Quaternion();
  let lastFar = -1, sinceLast = 0, frameNo = 0;
  const stats = { near: 0, impostors: 0, thinned: 0, culled: 0 };
  function update(camera, far) {
    PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(PV);
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const stamp = ++frameNo, entering = [];
    for (const list of near) for (const im of list) { im.userData.lo = Infinity; im.userData.hi = -1; }
    for (const s of imps) s.n = 0;
    stats.near = stats.impostors = stats.thinned = stats.culled = 0;
    for (let j = 0; j < n; j++) {
      const kind = kindList[K8[j]], cfg = DRAW[kind];
      const dx = C[j * 4] - cx, dy = C[j * 4 + 1] - cy, dz = C[j * 4 + 2] - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = C[j * 4 + 3];
      if (d - r > far * cfg.reach) continue;
      // small things thinned with distance (an even share of them, the same ones each time)
      if (cfg.thin && d > cfg.thin[0] && TH[j * 2 + 1] < (d - cfg.thin[0]) / (cfg.thin[1] - cfg.thin[0])) { stats.thinned++; continue; }
      // in view (with a margin for the lists' lag as the camera turns, and for the shadows of those that cast them)
      sphere.center.set(C[j * 4], C[j * 4 + 1], C[j * 4 + 2]); sphere.radius = r + d * 0.06 + (SHADOWS.has(kind) ? 2 : 0.3);
      if (!frustum.intersectsSphere(sphere)) { stats.culled++; continue; }
      const f = Math.min(1, Math.max(0, (d - (cfg.at - HAND / 2)) / HAND)), tint = TH[j * 2];
      if (f < 1) {
        mark[j] = stamp; stats.near++;
        const k = slotOf[j];
        if (k >= 0) { const im = near[K8[j]][V8[j]], tf = im.geometry.attributes.tf.array; tf[k * 2 + 1] = f; }
        else entering.push(j, f);
      }
      if (f > 0) {
        const s = imps[K8[j]], k = s.n++;
        s.A.set(PS.subarray(j * 4, j * 4 + 4), k * 4); s.R.set(QS.subarray(j * 4, j * 4 + 4), k * 4);
        s.B[k * 4] = V8[j]; s.B[k * 4 + 1] = f; s.B[k * 4 + 2] = tint; s.B[k * 4 + 3] = 0;
        stats.impostors++;
      }
    }
    // the near meshes' slots: those who left free theirs (zeroed: nothing drawn), then those who came take a free one (not
    // one freed just now) or a new one
    const freed = [];
    for (const list of near) for (const im of list) {
      const u = im.userData;
      for (let k = 0; k < im.count; k++) { const j = u.slots[k]; if (j >= 0 && mark[j] !== stamp) { u.slots[k] = -1; slotOf[j] = -1; im.instanceMatrix.array.set(ZERO, k * 16); freed.push(im, k); u.lo = Math.min(u.lo, k); u.hi = Math.max(u.hi, k); } }
    }
    for (let e = 0; e < entering.length; e += 2) {
      const j = entering[e], f = entering[e + 1];
      let im = near[K8[j]][V8[j]], u = im.userData, k = u.free.length ? u.free.pop() : im.count;
      if (k >= im.instanceMatrix.count) { im = grow(im); u = im.userData; }
      if (k === im.count) im.count++;
      u.slots[k] = j; slotOf[j] = k;
      im.instanceMatrix.array.set(MX.subarray(j * 16, j * 16 + 16), k * 16);
      const tf = im.geometry.attributes.tf.array; tf[k * 2] = TH[j * 2]; tf[k * 2 + 1] = f;
      u.lo = Math.min(u.lo, k); u.hi = Math.max(u.hi, k);
    }
    for (let e = 0; e < freed.length; e += 2) { const im = near[freed[e].userData.ki][freed[e].userData.v]; im.userData.free.push(freed[e + 1]); }
    // (trailing free slots given back, so the draw covers only what is in use)
    for (const list of near) for (const im of list) {
      const u = im.userData; let c = im.count;
      while (c > 0 && u.slots[c - 1] < 0) c--;
      if (c !== im.count) { im.count = c; u.free = u.free.filter(k => k < c); }
    }
    // sent once, the instances that changed only (their fades all, a few floats)
    for (const list of near) for (const im of list) {
      im.visible = im.count > 0; const u = im.userData;
      if (u.hi >= u.lo) { const a = im.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(u.lo * 16, (u.hi - u.lo + 1) * 16); a.needsUpdate = true; }
      if (im.count) { const a = im.geometry.attributes.tf; a.clearUpdateRanges(); a.addUpdateRange(0, im.count * 2); a.needsUpdate = true; }
    }
    for (const s of imps) {
      s.geo.instanceCount = s.n; s.mesh.visible = s.n > 0; if (!s.n) continue;
      for (const a of s.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, s.n * 4); a.needsUpdate = true; }
    }
  }
  return {
    group, meshes, impostors: imps.map(s => s.mesh), stats,
    // every material a colony is drawn with, by kind (for the night's fluorescence)
    materials: [...kindList.map(k => ({ kind: k, material: mat[k] })), ...imps.map((s, ki) => ({ kind: kindList[ki], material: s.material }))],
    // the lists made again when the camera has moved a fifth of a metre or turned two degrees (or the visibility changed)
    step(camera, far, force = false) {
      sinceLast++;
      if (!force && far === lastFar && sinceLast < 120 && camera.position.distanceToSquared(lastP) < 0.04 && camera.quaternion.angleTo(lastQ) < 0.035) return;
      lastP.copy(camera.position); lastQ.copy(camera.quaternion); lastFar = far; sinceLast = 0;
      camera.updateMatrixWorld();
      update(camera, far);
    },
  };
}
