// The reef's close-up life, where the dive starts: hero anemones and the tube worms that hide.
//
// Anemones: magnificent anemones (a vivid magenta, red or purple column under a dense carpet of tentacles) and bubble-tips.
// Each has a body of its own: an oral disc folded in waves round its rim, so the column's colour shows where the rim folds
// under; a mouth, a pale slit on a low cone at its centre; the column below to its foot. Hundreds of tentacles stand over the
// disc in a sunflower spiral, longer toward the rim, where they lean out and droop over it; each a tapering finger, a little
// swollen short of its rounded tip (a bubble-tip's a bulb), curved its own way. Every tentacle is a strand on Daedala's
// strands solver, nearly as buoyant as the water and held to its shape only loosely, so they lean and sway together with
// the surge, bunch where it pushes them and part round the clownfish weaving through them. Translucent: a little light
// comes through where the sun's falls on them (none in the shade or at night), a soft sheen on the tissue. An anemone closes
// only when the camera all but touches it: its tentacles draw in toward the mouth, the disc folds down, then it opens again.
//
// Tube worms: Christmas-tree worms, two spiral plumes each in red, orange, yellow, blue or white, set in clusters into
// massive Porites heads; feather dusters, a fan of banded radioles on a leathery tube, in crevices and on rubble. Each one
// snaps back into its tube when the camera (or a shark, or a big fish) comes within a metre or so, a quick retraction that
// ripples through a cluster as you sweep past, and comes out again slowly a few seconds later, unfurling. Their state lives
// on the GPU (a compute pass a frame over every worm), their plumes sway with the water.
import * as THREE from 'three/webgpu';
import { createStrands, strandTubes } from 'daedala/solvers/strands';
import { Fn, If, Loop, float, int, vec2, vec3, vec4, uniform, uniformArray, instancedArray, instanceIndex, attribute, positionGeometry, normalGeometry, positionWorld, normalWorld, cameraPosition, mix, smoothstep, clamp, max, min, abs, sin, cos, normalize, length, cross, dot, hash, select, transformNormalToView, mx_noise_float, pow, exp } from 'three/tsl';
import { laid, bump } from './detail.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// the hero spots: x, z, kind (magnificent or bubble-tip), size (m across the tentacle carpet), colours
export const ANEMONES = [
  [-17, 34, 'magnifica', 0.85, 0], [-13, 39, 'bubble', 0.6, 1], [-21.5, 40, 'magnifica', 0.95, 2], [-28.5, 36, 'bubble', 0.55, 3],
  [-10, 33, 'magnifica', 0.7, 4], [-33, 44, 'bubble', 0.65, 5], [-6, 41, 'bubble', 0.5, 6], [-24, 31, 'magnifica', 0.75, 7],
];
// massive Porites heads with Christmas-tree worms set into them: x, z, radius (m)
export const PORITES = [[-15, 31, 0.75], [-19.5, 36.5, 0.95], [-11, 36, 0.6], [-24.5, 34.5, 0.85], [-27, 41, 0.7], [-8, 37.5, 0.55], [-30, 33, 0.8], [-16, 43, 0.7]];

// anemone colours: column, tentacle base, tentacle tip
const LOOKS = [
  { col: [0.6, 0.04, 0.5], base: [0.36, 0.52, 0.07], tip: [0.82, 0.92, 0.36] },     // magnificent: magenta column, yellow-green carpet, pale lime tips
  { col: [0.4, 0.12, 0.1], base: [0.22, 0.55, 0.22], tip: [1.0, 0.3, 0.45] },       // bubble-tip: green, pink tips
  { col: [0.8, 0.05, 0.08], base: [0.85, 0.8, 0.45], tip: [1.0, 0.98, 0.85] },      // magnificent: red column, cream carpet, white tips
  { col: [0.55, 0.15, 0.2], base: [0.9, 0.28, 0.38], tip: [1.0, 0.55, 0.62] },      // rose bubble-tip
  { col: [0.38, 0.06, 0.6], base: [0.45, 0.62, 0.2], tip: [0.75, 1.0, 0.45] },      // magnificent: purple column, green carpet, green tips
  { col: [0.3, 0.2, 0.12], base: [0.28, 0.65, 0.25], tip: [0.55, 1.0, 0.5] },       // bubble-tip: all green
  { col: [0.5, 0.18, 0.15], base: [0.95, 0.42, 0.5], tip: [1.0, 0.75, 0.78] },      // rose
  { col: [0.65, 0.03, 0.32], base: [0.78, 0.72, 0.3], tip: [0.95, 0.4, 0.75] },     // magnificent: magenta column, purple tips
];


export function createHeroes(renderer, manifest, packs, { flow, sdf, level, surge, detail, current, disturbers, light = null, sunDir = null }) {
  // (where the bake settled them: kind hero_anemone and porites in the placed life, their variant the index here)
  const PL = packs.placed, KN = manifest.life.kinds, baked = (name, i) => { const k = KN.indexOf(name); for (let j = 0; j < PL.kind.length; j++) if (PL.kind[j] === k && PL.variant[j] === i) return [PL.P[j * 3], PL.P[j * 3 + 1], PL.P[j * 3 + 2]]; return null; };
  const f = manifest.inner, [NX, NZ] = f.dims, dx = f.dx, [ox, , oz] = f.origin, H = packs.inner.height;
  const hAt = (x, z) => { const fx = (x - ox) / dx - 0.5, fz = (z - oz) / dx - 0.5, i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k, a = (ii, kk) => H[Math.min(NZ - 1, Math.max(0, kk)) * NX + Math.min(NX - 1, Math.max(0, ii))]; return (a(i, k) * (1 - tx) + a(i + 1, k) * tx) * (1 - tz) + (a(i, k + 1) * (1 - tx) + a(i + 1, k + 1) * tx) * tz; };
  // (each on the highest rock within half a metre: anemones sit on top of things)
  const top = (x, z) => { let bx = x, bz = z, by = -1e9; for (let a = 0; a < 12; a++) for (const r of [0, 0.25, 0.5]) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = hAt(px, pz); if (y > by) { by = y; bx = px; bz = pz; } } return [bx, by, bz]; };
  const rnd = (s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(91);
  const group = new THREE.Group(); group.name = 'heroes';
  const cur = new THREE.Vector3(current[0], 0, current[1]).normalize(), time = uniform(0);

  // ---- the anemones: each an oral disc folded in waves round its rim (the column's colour showing where the rim folds
  // under), a mouth at its centre on a low cone, a column below; hundreds of tentacles over the disc, longer toward the rim
  const spots = ANEMONES.map(([x, z, kind, size, look], i) => { const [px, py, pz] = baked('hero_anemone', i) ?? top(x, z); return { x: px, y: py, z: pz, kind, size, look }; });
  const shapes = spots.map((a, i) => {
    const R = a.size / 2, f = 5 + (i % 3), ph = i * 1.7, top0 = a.y + 0.12 * a.size, slit = i * 0.9;
    const rimR = th => R * (1 + 0.07 * Math.sin(3 * th + ph) + 0.04 * Math.sin(7 * th + 2 * ph));
    const fold = th => Math.sin(f * th + ph) * 0.6 + Math.sin((f + 2) * th + 2.3 * ph) * 0.4;
    // (the disc dips a little from the mouth, then its folds rise and fall more and more toward the rim)
    const discY = (u, th) => top0 + a.size * (0.055 * fold(th) * Math.pow(u, 2.2) - 0.02 * u * u + 0.014 * Math.exp(-((u / 0.07) ** 2)));
    const discP = (u, th) => { const r = u * rimR(th); return [a.x + Math.cos(th) * r, discY(u, th), a.z + Math.sin(th) * r]; };
    return { R, rimR, fold, discY, discP, top: top0, slit };
  });
  const PER = 800, roots = [], dirs = [], lengths = [];
  spots.forEach((a, ai) => {
    const sh = shapes[ai];
    for (let i = 0; i < PER; i++) {
      // over the disc in a sunflower spiral (all but the mouth), tilting out more toward the rim, where they droop over it
      const t = Math.sqrt((i + 0.5) / PER), u = 0.1 + 0.88 * t, th = i * 2.39996 + (rnd() - 0.5) * 0.05;
      const [rx, ry, rz] = sh.discP(u, th), out = 0.12 + 1.05 * Math.pow(u, 1.6) + (rnd() - 0.5) * 0.3, wx = (rnd() - 0.5) * 0.35, wz = (rnd() - 0.5) * 0.35;
      roots.push(rx, ry + 0.002, rz);
      dirs.push(Math.cos(th) * out + wx, 1 - 0.3 * Math.pow(u, 3), Math.sin(th) * out + wz);
      // longer toward the rim, each its own length
      lengths.push((a.kind === 'bubble' ? 0.06 : 0.072) * (0.8 + 0.4 * a.size) * (0.55 + 0.7 * u) * (0.75 + 0.5 * rnd()));
    }
  });
  // (the clownfish part the tentacles as they weave through: up to 32 of them, their places read from the fish's own buffer,
  // handed over by usePushers before the first step)
  let pushAt = () => vec4(0, -1e4, 0, 0);
  // (nearly as buoyant as the water, held to their shape only loosely: they lean and sway together with the surge, bunch
  // where it pushes them and part round a fish)
  const tent = createStrands(renderer, { roots: Float32Array.from(roots), dirs: Float32Array.from(dirs), lengths: Float32Array.from(lengths), nodes: 6, buoyancy: 0.6, drag: 3.2, restore: 0.9, stiffness: 0.3, friction: 0.6, radius: 0.006,
    level: () => level, flow: p => flow(p), surge: { amplitude: [0.24, 0.03, 0.09], period: 7, wavelength: 50 }, pushers: { count: 32, at: j => pushAt(j) } });
  // how open each anemone is (1 open, 0 closed) and where its mouth is
  const openU = uniformArray(spots.map(() => new THREE.Vector4(1, 0, 0, 0)), 'vec4'), mouthU = uniformArray(spots.map((a, i) => new THREE.Vector4(a.x, shapes[i].discY(0, 0), a.z, a.size)), 'vec4');
  const pick = (id, fn) => { let v = vec3(...fn(LOOKS[spots[0].look])); for (let i = 1; i < spots.length; i++) v = select(id.equal(i), vec3(...fn(LOOKS[spots[i].look])), v); return v; };
  // (light through the thin tissue: a little glow where the sun's light falls on it, none in the shade or at night)
  const litThrough = (c, k) => (light ? c.mul(light(positionWorld)).mul(k) : vec3(0));
  // (drawn as round tubes: tapering fingers, a little swollen just short of their rounded tips; a bubble-tip's a bulb)
  const ribs = strandTubes(tent, { sides: 6, rings: 8, cap: 2, width: t => {
    const id = int(instanceIndex).div(PER), bubble = select(id.equal(1).or(id.equal(3)).or(id.equal(5)).or(id.equal(6)), float(1), float(0));
    return float(0.0062).mul(float(1).sub(t.mul(0.32))).add(float(0.0014).add(bubble.mul(0.0045)).mul(exp(t.sub(0.88).div(0.09).pow(2).negate())));
  } });
  {
    const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.7, metalness: 0, sheen: 0.35, sheenRoughness: 0.6 });
    const id = int(instanceIndex).div(PER), o = openU.element(id).x, mouth = mouthU.element(id);
    // closed: drawn in toward the mouth and down over it
    // (each finger curved a little, its own way: a gentle bend growing toward the tip, swinging slowly)
    const hh = hash(instanceIndex.add(11)).mul(6.283), bend = vec3(cos(hh), 0, sin(hh)).mul(ribs.along.pow(1.6).mul(0.012).mul(sin(time.mul(0.6).add(hh)).mul(0.35).add(1)));
    const k = mix(float(0.22), float(1), o), p = ribs.positionNode.add(bend), rel = p.sub(mouth.xyz);
    m.positionNode = mouth.xyz.add(vec3(rel.x.mul(k), rel.y.mul(mix(float(0.35), float(1), o)), rel.z.mul(k)));
    m.normalNode = transformNormalToView(ribs.normalNode);
    const base = pick(id, l => l.base), tip = pick(id, l => l.tip), t = ribs.along, j = hash(instanceIndex).mul(0.24).add(0.88);
    // (from the root to the tip: olive-brown down among the others, the carpet's yellow-green along the finger, paler and
    // lime toward the swollen tip; each finger its own shade)
    const root = base.mul(vec3(0.75, 0.6, 0.55)), end = smoothstep(0.7, 1.0, t).max(ribs.tip.mul(2).min(1));
    // (TSL's a.mix(b, c) is mix(b, c, a): the factor first; spelled out here)
    const along = mix(mix(root, base, smoothstep(0.0, 0.45, t)), tip, end.mul(0.75));
    m.colorNode = along.mul(j);
    m.sheenColorNode = tip.mul(0.25);
    // (translucent: sunlight carried through the tissue, a little from any side, more where the sun is behind the finger as
    // seen (light passing through it toward the eye), most at the thin tips; nothing in the shade or at night)
    if (light && sunDir) {
      const V = normalize(positionWorld.sub(cameraPosition)), sd = normalize(vec3(sunDir.x.div(1.333), max(sunDir.y, 0.2), sunDir.z.div(1.333)));
      const through = dot(V, sd).max(0).pow(3).mul(0.9).add(0.12), thin = mix(float(0.35), float(1), smoothstep(0.3, 1.0, t));
      m.emissiveNode = along.mul(light(positionWorld)).mul(through).mul(thin).mul(0.22);
    }
    const mesh = new THREE.Mesh(ribs.geometry, m); mesh.count = tent.count; mesh.frustumCulled = false; mesh.name = 'anemone_tentacles'; mesh.castShadow = false;
    group.add(mesh);
  }
  // the bodies: the folded oral disc with its mouth, the rim curling under to the column, the column down to its foot
  {
    const NS = 96, NR = 24, NC = 12, P = [], C = [], A = [], I = [];
    spots.forEach((a, ai) => {
      const sh = shapes[ai], L = LOOKS[a.look], b0 = P.length / 3;
      for (let r = 0; r <= NR + NC; r++) for (let q = 0; q < NS; q++) {
        const th = q / NS * Math.PI * 2;
        let x, y, z, c;
        if (r <= NR) {
          const u = r / NR;[x, y, z] = sh.discP(u, th);
          // the disc: the carpet's colour, dark among the roots, streaked; the mouth a pale slit on its cone
          const streak = 1 + 0.12 * Math.sin(th * 46 + u * 9), d = u * sh.R, across = Math.abs(Math.sin(th - sh.slit)) * d;
          const lip = Math.exp(-((u / 0.07) ** 2)), slitDark = Math.max(0, 1 - across / 0.004) * (d < 0.03 ? 1 : 0);
          c = L.base.map((v, k) => v * 0.5 * streak);
          c = c.map((v, k) => v + (L.tip[k] * 0.8 - v) * lip * 0.8);
          c = c.map((v, k) => v * (1 - 0.85 * slitDark) + [0.25, 0.04, 0.06][k] * 0.85 * slitDark);
          // (toward the rim the column's colour shows through where the disc folds over)
          const rimShow = Math.max(0, (u - 0.9) / 0.1) * (0.5 + 0.5 * sh.fold(th));
          c = c.map((v, k) => v + (L.col[k] - v) * rimShow * 0.7);
        } else {
          // the rim curling under, then the column down to its foot, narrower, striped with its verrucae
          const v = (r - NR) / NC, rr = sh.rimR(th) * (1 + 0.06 * Math.sin(Math.min(v * 4, 1) * Math.PI / 2) - 0.3 * (v > 0.25 ? Math.min(1, (v - 0.25) / 0.75) ** 1.5 : 0));
          const y1 = sh.discY(1, th), y0 = a.y - 0.04, fall = v < 0.25 ? 0.025 * a.size * Math.sin(v / 0.25 * Math.PI / 2) : 0.025 * a.size + (y1 - 0.025 * a.size - y0) * Math.pow((v - 0.25) / 0.75, 0.9);
          x = a.x + Math.cos(th) * rr; y = y1 - fall; z = a.z + Math.sin(th) * rr;
          const stripe = 0.88 + 0.12 * Math.sin(th * 30), foot = 0.6 + 0.4 * Math.min(1, (y - y0) / (0.1 * a.size));
          c = L.col.map(v2 => v2 * stripe * foot);
        }
        P.push(x, y, z); C.push(...c); A.push(ai);
      }
      for (let r = 0; r < NR + NC; r++) for (let q = 0; q < NS; q++) { const i0 = b0 + r * NS + q, i1 = b0 + r * NS + (q + 1) % NS; I.push(i0, i0 + NS, i1, i1, i0 + NS, i1 + NS); }
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('col', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('aid', new THREE.Float32BufferAttribute(A, 1)); geo.setIndex(I); geo.computeVertexNormals();
    const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.45, metalness: 0, sheen: 0.4, sheenRoughness: 0.6, side: THREE.DoubleSide });
    const id = int(attribute('aid', 'float')), o = openU.element(id).x, mouth = mouthU.element(id), rel = positionGeometry.sub(mouth.xyz), k = mix(float(0.6), float(1), o);
    // (closing: the disc drawn in and down round the mouth, the column shrinking with it)
    m.positionNode = mouth.xyz.add(vec3(rel.x.mul(k), select(rel.y.greaterThan(0), rel.y.mul(mix(float(0.4), float(1), o)), rel.y), rel.z.mul(k)));
    m.colorNode = attribute('col', 'vec3');
    m.sheenColorNode = attribute('col', 'vec3').mul(0.5);
    m.emissiveNode = litThrough(attribute('col', 'vec3'), 0.03);
    const mesh = new THREE.Mesh(geo, m); mesh.name = 'anemone_bodies'; mesh.receiveShadow = true; mesh.castShadow = true;
    group.add(mesh);
  }

  // ---- Porites heads: lumpy domes of tiny polyps, cream to yellow-brown, with Christmas-tree worms set into them
  const heads = PORITES.map(([x, z, r], i) => { const b = baked('porites', i); if (b) return { x: b[0], y: b[1], z: b[2], r }; const [px, py, pz] = top(x, z); return { x: px, y: py - 0.15 * r, z: pz, r }; });
  // (lobed: broad swellings and the small knobs a Porites head grows in, smooth between them)
  const lump = (dx, dy, dz, seed) => 1 + 0.12 * Math.sin(dx * 7 + seed) * Math.sin(dz * 6.3 + seed * 2) + 0.08 * Math.sin(dy * 9 + dx * 4 + seed) + 0.025 * Math.sin(dx * 23 + seed) * Math.sin(dy * 19 + seed * 0.7) * Math.sin(dz * 21 + seed * 1.3);
  {
    // (an even sphere of shared points, so its normals are smooth: three's icosahedron gives each face its own)
    const base = mergeVertices(new THREE.IcosahedronGeometry(1, 24).deleteAttribute('normal').deleteAttribute('uv')), P = base.attributes.position;
    const geo = new THREE.BufferGeometry(), out = [];
    const all = [];
    heads.forEach((h, q) => {
      const arr = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) {
        let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const L = lump(x, y, z, q * 3.1), below = y < 0; y = below ? y * 0.3 : y * 0.85;
        let wx = h.x + x * h.r * L, wz = h.z + z * h.r * L * 0.92, wy = h.y + y * h.r * L;
        // (bedded: where the bottom falls away under it, as at a groove's lip, its side carried on down the slope to the sand,
        // spreading as it goes and lumpy as the rest, a mound grown over the edge with no gap beneath; where the bottom stands
        // higher the underside is buried anyway)
        if (below) {
          const g = hAt(wx, wz) - 0.04;
          if (wy > g) {
            const drop = wy - g, out = 1 + (drop * 0.3) / Math.max(h.r * Math.hypot(x, z), 0.05), lumps = 1 + 0.06 * Math.sin(wx * 5.1 + q) * Math.sin(wz * 4.3 - q) * Math.min(1, drop * 2);
            wx = h.x + (wx - h.x) * out * lumps; wz = h.z + (wz - h.z) * out * lumps; wy = Math.min(wy, hAt(wx, wz) - 0.04);
          }
        }
        arr[i * 3] = wx; arr[i * 3 + 1] = wy; arr[i * 3 + 2] = wz;
      }
      all.push(arr);
    });
    const n = P.count, idx = base.index ? base.index.array : null;
    const pos = new Float32Array(n * 3 * heads.length); all.forEach((a, q) => pos.set(a, q * n * 3));
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (idx) { const I = new Uint32Array(idx.length * heads.length); for (let q = 0; q < heads.length; q++) for (let i = 0; i < idx.length; i++) I[q * idx.length + i] = idx[i] + q * n; geo.setIndex(new THREE.BufferAttribute(I, 1)); }
    geo.computeVertexNormals();
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.7, metalness: 0 });
    const p = positionWorld, nn = normalWorld, polyps = detail ? laid(detail.polyps, 0.06, p, nn) : float(0.5);
    const tone = mx_noise_float(p.mul(1.3)).mul(0.5).add(0.5);
    m.colorNode = mix(vec3(0.62, 0.5, 0.26), vec3(0.78, 0.7, 0.45), tone).mul(polyps.mul(-0.35).add(1.05));
    // (its surface pitted with the polyps' cups, a millimetre or two deep, and a finer grain)
    m.normalNode = bump(polyps.mul(0.0025).add((detail ? laid(detail.pores, 0.015, p, nn) : float(0.5)).mul(0.0006)), 1);
    const mesh = new THREE.Mesh(geo, m); mesh.name = 'porites'; mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh);
  }

  // ---- the worms: where each one is, which way it faces, what it is, its colours
  const W = [], wDir = [], wKind = [], wCol = [], wSize = [];
  const WORM_COLS = [[0.95, 0.12, 0.08], [1.0, 0.5, 0.05], [1.0, 0.85, 0.1], [0.15, 0.35, 1.0], [0.95, 0.95, 0.95], [0.6, 0.15, 0.85]];
  heads.forEach((h, q) => {
    // a cluster in each head, in patches, more on its upper sides
    const n = Math.round(30 + 45 * h.r);
    for (let i = 0; i < n; i++) {
      const u = 0.25 + 0.75 * rnd(), a = rnd() * 6.283, dx = Math.cos(a) * Math.sqrt(1 - u * u), dz = Math.sin(a) * Math.sqrt(1 - u * u), dy = u;
      const L = lump(dx, dy, dz, q * 3.1), x = h.x + dx * h.r * L, y = h.y + dy * 0.85 * h.r * L, z = h.z + dz * h.r * L * 0.92;
      W.push(x, y, z); wDir.push(dx * 0.6, dy + 0.5, dz * 0.6); wKind.push(0); wCol.push(...WORM_COLS[Math.floor(rnd() * WORM_COLS.length)]); wSize.push(1.3 + 0.7 * rnd());
    }
  });
  // feather dusters: in the grooves' walls and crevices round the start, on rubble; a few in small groups
  let fd = 0;
  for (let tries = 0; fd < 110 && tries < 20000; tries++) {
    const x = -34 + rnd() * 30, z = 28 + rnd() * 22, y = hAt(x, z), yx = hAt(x + 0.5, z) - y, yz = hAt(x, z + 0.5) - y, slope = Math.hypot(yx, yz) / 0.5;
    if (slope < 0.5 || y > -1.5 || rnd() > 0.3) continue;
    const nx = -yx / 0.5, nz = -yz / 0.5, nl = Math.hypot(nx, 1, nz), k = 1 + Math.floor(rnd() * 3);
    for (let j = 0; j < k; j++) { const jx = x + (rnd() - 0.5) * 0.3, jz = z + (rnd() - 0.5) * 0.3; W.push(jx, hAt(jx, jz), jz); wDir.push(nx / nl * 0.8, 1, nz / nl * 0.8); wKind.push(1); const c = rnd(); wCol.push(...(c < 0.4 ? [0.55, 0.25, 0.1] : c < 0.7 ? [0.85, 0.75, 0.6] : [0.45, 0.15, 0.4])); wSize.push(0.8 + 0.5 * rnd()); fd++; }
  }
  const NW = W.length / 3;
  // the hide state on the GPU: x how far out (1 out, 0 in), y seconds since last startled
  const state = instancedArray(Float32Array.from({ length: NW * 4 }, (_, i) => (i % 4 === 0 ? 1 : i % 4 === 1 ? 99 : 0)), 'vec4');
  const wpos = instancedArray(Float32Array.from({ length: NW * 4 }, (_, i) => (i % 4 < 3 ? W[Math.floor(i / 4) * 3 + (i % 4)] : wKind[Math.floor(i / 4)])), 'vec4').toReadOnly();
  const ND = 16, dist = uniformArray(Array.from({ length: ND }, () => new THREE.Vector4(0, -1e4, 0, 0)), 'vec4');
  const U = { dt: uniform(1 / 60), cam: uniform(new THREE.Vector3()), camSpeed: uniform(0) };
  const hide = Fn(() => {
    const s = state.element(instanceIndex), w = wpos.element(instanceIndex), p = w.xyz;
    // each worm's own reach (1 to 1.6 m, further when the camera comes fast): sweeping past, they go in one after another
    const reach = hash(instanceIndex.add(3)).mul(0.6).add(1.0), d = length(U.cam.sub(p));
    const near = select(d.lessThan(reach.add(U.camSpeed.mul(0.15))), float(1), float(0)).toVar();
    Loop(ND, ({ i }) => { const q = dist.element(i); If(length(q.xyz.sub(p)).lessThan(q.w), () => { near.assign(1); }); });
    const since = select(near.greaterThan(0.5), float(0), s.y.add(U.dt));
    // in fast (a tenth of a second), out slowly (two seconds, unfurling) after waiting 2.5 to 5 s
    const wait = hash(instanceIndex.add(5)).mul(2.5).add(2.5);
    const o = select(since.lessThan(wait), max(s.x.sub(U.dt.mul(9)), 0), min(s.x.add(U.dt.mul(0.45)), 1));
    s.assign(vec4(o, min(since, 99), 0, 0));
  })().compute(NW);

  // the worms drawn: a Christmas-tree worm's two spiral plumes over a little operculum; a feather duster's crown on its tube.
  // Both from one template (one instanced mesh each), placed and turned by instance, pulled in by their hide state.
  // (packed four to an attribute: a mesh may have only eight vertex buffers)
  const instAttr = (geo) => {
    geo.setAttribute('wps', new THREE.InstancedBufferAttribute(Float32Array.from({ length: NW * 4 }, (_, i) => (i % 4 < 3 ? W[Math.floor(i / 4) * 3 + (i % 4)] : wSize[Math.floor(i / 4)])), 4));
    geo.setAttribute('wdk', new THREE.InstancedBufferAttribute(Float32Array.from({ length: NW * 4 }, (_, i) => (i % 4 < 3 ? wDir[Math.floor(i / 4) * 3 + (i % 4)] : wKind[Math.floor(i / 4)])), 4));
    geo.setAttribute('wcol', new THREE.InstancedBufferAttribute(Float32Array.from(wCol), 3));
  };
  const place = (m, kindMask, local, sway) => {
    const wp = attribute('wps', 'vec4').xyz, wd = normalize(attribute('wdk', 'vec4').xyz), sz = attribute('wps', 'vec4').w, out = state.element(instanceIndex).x;
    const ref = select(abs(wd.y).greaterThan(0.95), vec3(1, 0, 0), vec3(0, 1, 0)), X = normalize(cross(ref, wd)), Z = cross(X, wd);
    const g = local(out), h = g.y;
    // the plume swaying: the surge and the current bend it, more toward its top
    const sw = vec3(cur.x, 0, cur.z).mul(sin(time.mul(0.78).add(wp.x.mul(0.13))).mul(0.5).add(0.6)).mul(h.mul(h)).mul(sway);
    const pos = wp.add(X.mul(g.x.mul(sz))).add(wd.mul(g.y.mul(sz))).add(Z.mul(g.z.mul(sz))).add(sw.mul(sz).mul(out));
    m.positionNode = pos;
    const n = normalGeometry; m.normalNode = transformNormalToView(normalize(X.mul(n.x).add(wd.mul(n.y)).add(Z.mul(n.z))));
    return { out, h };
  };
  // Christmas-tree worm: two cones of radioles wound in a spiral (a ribbon round a cone, 5 turns), each 4 cm tall
  {
    const pts = [], idx = [], along = [], side = [];
    for (const cx of [-0.011, 0.011]) {
      const T = 64, b = pts.length / 3;
      for (let i = 0; i <= T; i++) { const t = i / T, a = t * 5 * 2 * Math.PI * (cx < 0 ? 1 : -1), r = 0.013 * (1 - t * 0.85) + 0.001, y = 0.004 + t * 0.04; for (const e of [0, 1]) { const rr = r * (e ? 1.0 : 0.25); pts.push(cx + Math.cos(a) * rr, y + (e ? -0.004 : 0.002), Math.sin(a) * rr); along.push(t); side.push(e); } }
      for (let i = 0; i < T; i++) { const a = b + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1)); geo.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); geo.setIndex(idx); geo.computeVertexNormals();
    const xIdx = []; for (let i = 0; i < NW; i++) if (wKind[i] === 0) xIdx.push(i);
    instAttr(geo);
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.5, metalness: 0 });
    // pulled in: shrunk down into the hole, the spiral wound tighter as it goes
    const { out } = place(m, 0, o => { const g = positionGeometry, k = smoothstep(0.0, 1.0, o); return vec3(g.x.mul(k.mul(0.7).add(0.3)), g.y.mul(k), g.z.mul(k.mul(0.7).add(0.3))); }, 0.6);
    const col = attribute('wcol', 'vec3'), t = attribute('along', 'float'), e = attribute('side', 'float');
    // the radioles' fringe: banded along the spiral, paler at the outer edge
    m.colorNode = mix(col, col.mul(0.7).add(0.25), e.mul(0.3)).mul(sin(t.mul(160)).mul(0.15).add(0.92));
    m.emissiveNode = col.mul(0.16);
    const mesh = new THREE.Mesh(geo, m); mesh.count = NW; mesh.frustumCulled = false; mesh.name = 'xmas_worms';
    // (one draw for all worms: a feather duster's instance is put out of sight here, and the other way round)
    m.positionNode = select(attribute('wdk', 'vec4').w.lessThan(0.5), m.positionNode, vec3(0, -1e4, 0));
    group.add(mesh);
  }
  // feather duster: a leathery tube 9 cm tall and a crown of 28 radioles, banded, in a funnel 9 cm across
  {
    const pts = [], idx = [], part = [], along = [];
    const C = 10, R = 0.006;
    for (let r = 0; r <= 6; r++) for (let c = 0; c < C; c++) { const a = c / C * 6.283, y = r / 6 * 0.09; pts.push(Math.cos(a) * R * (1 + 0.15 * Math.sin(r * 3)), y, Math.sin(a) * R); part.push(0); along.push(r / 6); }
    for (let r = 0; r < 6; r++) for (let c = 0; c < C; c++) { const a = r * C + c, b = r * C + (c + 1) % C; idx.push(a, b, b + C, a, b + C, a + C); }
    const K = 28;
    for (let k = 0; k < K; k++) {
      const a = k / K * 6.283, b = pts.length / 3;
      for (let i = 0; i <= 6; i++) { const t = i / 6, rr = 0.004 + t * 0.045, y = 0.088 + t * 0.032 - t * t * 0.01, w = 0.0035 * (1 - t * 0.5); const px = Math.cos(a) * rr, pz = Math.sin(a) * rr, sx = -Math.sin(a) * w, sz = Math.cos(a) * w; pts.push(px - sx, y, pz - sz, px + sx, y, pz + sz); part.push(1, 1); along.push(t, t); }
      for (let i = 0; i < 6; i++) { const q = b + i * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); geo.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); geo.setAttribute('along', new THREE.Float32BufferAttribute(along, 1)); geo.setIndex(idx); geo.computeVertexNormals();
    instAttr(geo);
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.6, metalness: 0 });
    const isCrown = attribute('part', 'float');
    // pulled in: the crown folds up and sinks into the tube's mouth (the tube stays)
    place(m, 1, o => { const g = positionGeometry, k = smoothstep(0.0, 1.0, o), crown = isCrown; const top = vec3(0, 0.088, 0), rel = g.sub(top); return mix(g, top.add(vec3(rel.x.mul(k.mul(0.85).add(0.15)), rel.y.mul(k).sub(float(1).sub(k).mul(0.03)), rel.z.mul(k.mul(0.85).add(0.15)))), crown); }, 0.4);
    m.positionNode = select(attribute('wdk', 'vec4').w.greaterThan(0.5), m.positionNode, vec3(0, -1e4, 0));
    const col = attribute('wcol', 'vec3'), t = attribute('along', 'float');
    m.colorNode = select(isCrown.greaterThan(0.5), mix(col, vec3(0.95, 0.92, 0.85), smoothstep(0.4, 0.6, sin(t.mul(40)).mul(0.5).add(0.5)).mul(0.6)), vec3(0.32, 0.26, 0.18).mul(sin(t.mul(30)).mul(0.1).add(0.9)));
    const mesh = new THREE.Mesh(geo, m); mesh.count = NW; mesh.frustumCulled = false; mesh.name = 'feather_dusters';
    group.add(mesh);
  }

  // (drawn from GPU buffers, so three cannot bound them itself: one sphere round all of the close-up's life lets it skip them
  // when they are out of view, at the wall and the corner)
  const bound = new THREE.Sphere().setFromPoints([...spots.map(a => new THREE.Vector3(a.x, a.y, a.z)), ...Array.from({ length: NW }, (_, i) => new THREE.Vector3(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]))]);
  bound.radius += 1.5;
  group.traverse(o => { if (o.isMesh && !o.frustumCulled) { o.geometry.boundingSphere = bound.clone(); o.frustumCulled = true; } });

  const last = new THREE.Vector3(), V = new THREE.Vector3();
  return {
    group, spots, heads, bound, count: { tentacles: tent.count, worms: NW, featherDusters: fd },
    openU,
    usePushers(pos, idx) { const ids = uniformArray(Array.from({ length: 32 }, (_, k) => (k < idx.length ? idx[k] : -1)), 'int'); pushAt = j => { const i = ids.element(j); return vec4(pos.element(i.max(0)).xyz, select(i.greaterThanEqual(0), float(0.045), float(0))); }; },
    setDisturber(k, at, radius) { dist.array[k].set(at[0], at[1], at[2], radius); },
    step(dt, camera) {
      tent.step(Math.min(dt, 1 / 30));
      // the anemones: close fast when the camera all but touches the carpet (within 5 cm of the tentacles, the space from
      // the oral disc up to their tips), open again slowly. A diver hovering over one, as in the close-up, leaves it open: a
      // host anemone keeps its fish covered.
      spots.forEach((a, i) => {
        const c = camera.position, h = Math.hypot(c.x - a.x, c.z - a.z), tips = a.y + 0.12 * a.size + 0.1;
        const d = Math.hypot(Math.max(0, h - a.size * 0.5), Math.max(0, c.y - tips)), o = openU.array[i];
        o.x = d < 0.05 ? Math.max(0.0, o.x - dt * 2.5) : Math.min(1, o.x + dt * 0.18);
      });
      time.value += dt;
      V.copy(camera.position).sub(last); U.camSpeed.value = Math.min(V.length() / Math.max(dt, 1e-3), 6); last.copy(camera.position);
      U.cam.value.copy(camera.position); U.dt.value = Math.min(dt, 1 / 20);
      renderer.compute(hide);
    },
  };
}
