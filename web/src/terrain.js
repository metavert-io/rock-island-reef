// The reef's rock and sand, drawn from Daedala's bake: the bottom (a fine patch over the reef and the wall, a coarse apron out
// to the horizon), the wall's curtain hung from the lip into the deep, and the rock islands with jungle on their tops.
// White coral sand with ripples in the grooves and the lagoon; the reef's limestone grown over with turf, pink and lilac
// coralline crusts and pale rubble; the wall's face darker, its ledges catching sand; the islands pale grey limestone
// streaked black where rain runs down, the notch dark and crusted at the waterline, jungle in rounded crowns on top.
import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fn, attribute, positionWorld, normalWorld, texture, vec2, vec3, vec4, float, mix, abs, max, min, pow, smoothstep, sign, normalize, transformNormalToView, mx_noise_float, mx_fractal_noise_float, mx_worley_noise_float, uniform, clamp, varying, instanceIndex, hash, positionGeometry, dot, sin, cos } from 'three/tsl';
import { loadSet } from './textures.js';
import { laid, bump } from './detail.js';

// a texture set laid three ways (by the surface's facing): albedo, ORM and a world-space normal
export function triplanar(set, scale, p, n, sharp = 4) {
  const w = pow(abs(n), vec3(sharp)), ws = w.div(w.x.add(w.y).add(w.z));
  const uvx = p.zy.div(scale), uvy = p.xz.div(scale), uvz = p.xy.div(scale);
  const col = texture(set.color, uvx).mul(ws.x).add(texture(set.color, uvy).mul(ws.y)).add(texture(set.color, uvz).mul(ws.z));
  const orm = texture(set.orm, uvx).mul(ws.x).add(texture(set.orm, uvy).mul(ws.y)).add(texture(set.orm, uvz).mul(ws.z));
  const tn = uv => texture(set.normal, uv).xyz.mul(2).sub(1);
  const nx = tn(uvx), ny = tn(uvy), nz = tn(uvz);
  const wx = vec3(nx.z.mul(sign(n.x)), nx.y, nx.x), wy = vec3(ny.x, ny.z.mul(sign(n.y)), ny.y), wz = vec3(nz.x, nz.y, nz.z.mul(sign(n.z)));
  const nrm = normalize(wx.mul(ws.x).add(wy.mul(ws.y)).add(wz.mul(ws.z)).add(n.mul(0.6)));
  return { col: col.rgb, orm, nrm };
}
// a texture set laid from above and from the side the surface faces most (two lookups instead of three)
export function biplanar(set, scale, p, n) {
  const side = abs(n.x).greaterThan(abs(n.z)), uvs = side.select(p.zy, p.xy).div(scale), uvt = p.xz.div(scale);
  const ws = smoothstep(0.35, 0.75, abs(n.y)), tn = uv => texture(set.normal, uv).xyz.mul(2).sub(1);
  const col = mix(texture(set.color, uvs), texture(set.color, uvt), ws), orm = mix(texture(set.orm, uvs), texture(set.orm, uvt), ws);
  const a = tn(uvs), b = tn(uvt), sn = side.select(vec3(a.z.mul(sign(n.x)), a.y, a.x), vec3(a.x, a.y, a.z.mul(sign(n.z)))), tnrm = vec3(b.x, b.z.mul(sign(n.y)), b.y);
  return { col: col.rgb, orm, nrm: normalize(mix(sn, tnrm, ws).add(n.mul(0.6))) };
}
// a texture set laid from above only (sand), with its normal in world space
function fromAbove(set, scale, p, n, bend = 1) {
  const uv = p.xz.div(scale), tn = texture(set.normal, uv).xyz.mul(2).sub(1);
  return { col: texture(set.color, uv).rgb, orm: texture(set.orm, uv), nrm: normalize(n.add(vec3(tn.x, 0, tn.y).mul(bend))) };
}
const n01 = (p, s) => mx_noise_float(p.mul(s)).mul(0.5).add(0.5);

// the reef's own colours on limestone: turf, coralline crust, encrusting corals and sponges in patches (their textures grown
// by reaction-diffusion: maze, polyps, worms), bleached and dead patches, dark holes; by facing and depth
let DT = null;
function reefRock(base, p, n, ao) {
  const up = smoothstep(0.2, 0.9, n.y);
  const turf = n01(p, 0.9).mul(0.6).add(n01(p, 3.7).mul(0.4));
  let c = base.mul(vec3(0.86, 0.84, 0.78));
  // algal turf, olive to brown, thickest on tops
  c = mix(c, mix(vec3(0.18, 0.17, 0.08), vec3(0.3, 0.25, 0.12), n01(p, 6.0)), smoothstep(0.45, 0.75, turf).mul(up.mul(0.5).add(0.3)));
  // crustose coralline algae: pink to lilac crusts in patches, more on sides and undersides
  // (a dusty pink to lilac, not magenta, and broken up: crusts mottled finer, with turf and bare rock showing between)
  const cca = smoothstep(0.55, 0.78, n01(p.add(13.1), 2.6).mul(0.5).add(n01(p, 9.3).mul(0.3)).add(n01(p.add(3.3), 23.0).mul(0.2)));
  const ccaCol = mix(vec3(0.66, 0.53, 0.52), vec3(0.6, 0.54, 0.6), n01(p, 2.1)).mul(n01(p.add(8.1), 14.0).mul(0.25).add(0.85));
  c = mix(c, ccaCol, cca.mul(float(1).sub(up.mul(0.55))).mul(0.42));
  // bleached and dead coral rock, chalky white
  c = mix(c, vec3(0.78, 0.76, 0.7), smoothstep(0.78, 0.86, n01(p.add(4.4), 0.7)).mul(0.35));
  // encrusting life in patches: corals (polyp-pitted plates, meandering crusts), sponges (orange, purple, yellow), zoanthids
  if (DT) {
    const patch = n01(p.add(7.7), 1.1).mul(0.7).add(n01(p, 3.1).mul(0.3)), kind = n01(p.add(31.3), 0.45);
    const polyps = laid(DT.polyps, 0.12, p, n), maze = laid(DT.maze, 0.3, p, n), worms = laid(DT.worms, 0.25, p, n);
    const coralA = mix(vec3(0.32, 0.26, 0.1), vec3(0.18, 0.32, 0.14), n01(p, 0.9)).mul(polyps.mul(-0.5).add(1.1));
    const coralB = mix(vec3(0.38, 0.28, 0.3), vec3(0.42, 0.35, 0.18), n01(p.add(3), 0.8)).mul(maze.mul(0.5).add(0.75));
    const sponge = mix(mix(vec3(0.72, 0.32, 0.08), vec3(0.42, 0.2, 0.38), n01(p.add(9), 0.6)), vec3(0.82, 0.68, 0.12), smoothstep(0.65, 0.8, n01(p.add(19), 0.4))).mul(worms.mul(-0.35).add(1.0));
    const crust = mix(mix(coralA, coralB, smoothstep(0.45, 0.55, kind)), sponge, smoothstep(0.7, 0.78, kind));
    // (the crusts in patches, the rock and turf showing through and between: no field of one colour)
    c = mix(c, crust, smoothstep(0.4, 0.52, patch).mul(n01(p.add(6.6), 6.0).mul(0.3).add(0.62)));
  }
  // holes and crevices dark
  c = c.mul(mix(float(0.2), float(1), smoothstep(0.2, 0.8, ao)));
  return c;
}

function gridChunks(field, data, attrs, { chunk = 96, lower = null, skip = null } = {}) {
  const [NX, NZ] = field.dims, dx = field.dx, [ox, , oz] = field.origin, H = data.height, out = [];
  // normals for the whole field (central differences), so chunks meet without seams
  const N = new Float32Array(NX * NZ * 3);
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const c = k * NX + i, hx = H[k * NX + Math.min(i + 1, NX - 1)] - H[k * NX + Math.max(i - 1, 0)], hz = H[Math.min(k + 1, NZ - 1) * NX + i] - H[Math.max(k - 1, 0) * NX + i];
    const nx = -hx / (2 * dx), nz = -hz / (2 * dx), L = Math.hypot(nx, 1, nz); N[c * 3] = nx / L; N[c * 3 + 1] = 1 / L; N[c * 3 + 2] = nz / L;
  }
  for (let k0 = 0; k0 < NZ - 1; k0 += chunk) for (let i0 = 0; i0 < NX - 1; i0 += chunk) {
    const i1 = Math.min(i0 + chunk, NX - 1), k1 = Math.min(k0 + chunk, NZ - 1), cw = i1 - i0 + 1, ch = k1 - k0 + 1;
    const P = new Float32Array(cw * ch * 3), Nn = new Float32Array(cw * ch * 3), A = attrs.map(() => new Float32Array(cw * ch)), idx = [];
    for (let k = 0; k < ch; k++) for (let i = 0; i < cw; i++) {
      const c = (k0 + k) * NX + i0 + i, q = k * cw + i, x = ox + (i0 + i + 0.5) * dx, z = oz + (k0 + k + 0.5) * dx;
      P[q * 3] = x; P[q * 3 + 1] = H[c] - (lower ? lower(x, z) : 0); P[q * 3 + 2] = z;
      Nn.set(N.subarray(c * 3, c * 3 + 3), q * 3);
      attrs.forEach((a, j) => { A[j][q] = data[a][c]; });
    }
    for (let k = 0; k + 1 < ch; k++) for (let i = 0; i + 1 < cw; i++) {
      const a = k * cw + i;
      if (skip && [a, a + 1, a + cw, a + cw + 1].every(q => skip(P[q * 3], P[q * 3 + 2]))) continue;
      idx.push(a, a + cw, a + 1, a + 1, a + cw, a + cw + 1);
    }
    if (!idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
    attrs.forEach((a, j) => geo.setAttribute(a, new THREE.BufferAttribute(A[j], 1)));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    out.push(geo);
  }
  return out;
}

export async function buildTerrain(manifest, packs, onTex, detail = null) {
  DT = detail;
  const [sand, sandflat, lime, karst, cliff, layered] = await Promise.all(['sand', 'sandflat', 'limestone', 'karst', 'cliff', 'layered'].map(n => loadSet(n, onTex)));
  const group = new THREE.Group(); group.name = 'terrain';
  const I = manifest.plan.INNER;
  const inPatch = (x, z) => x > I.x0 + 0.3 && x < I.x1 - 0.3 && z > I.z0 + 0.3 && z < I.z1 - 0.3;

  // ---- the bottom
  const bottomMat = () => {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    const p = positionWorld, n = normalWorld, sandW = attribute('sand', 'float'), rub = attribute('rubble', 'float');
    const s = fromAbove(sand, 3.2, p, n, 0.8), s2 = fromAbove(sandflat, 2.0, p, n, 0.5), r = biplanar(lime, 2.2, p, n), k = fromAbove(karst, 1.6, p, n, 0.8);
    // where sand meets rock: ragged
    const edge = smoothstep(0.35, 0.65, sandW.add(n01(p, 0.8).sub(0.5).mul(0.5)).add(n01(p, 4.0).sub(0.5).mul(0.2)));
    // the sand: white to cream coral sand (the photographs' grain kept, their beige not), in drifts of tone; ripples across the
    // surge, wandering, finer where the sand is shallow; darker where detritus and drift algae settle in the troughs; bits of
    // shell and rubble scattered through it
    const grain = dot(mix(s.col, s2.col, n01(p, 0.12)), vec3(0.333)).div(0.47).mul(0.55).add(0.45);
    const tone = n01(p, 0.06).mul(0.6).add(n01(p, 0.31).mul(0.4));
    let sandCol = mix(vec3(0.78, 0.77, 0.72), vec3(0.74, 0.67, 0.52), smoothstep(0.35, 0.8, tone)).mul(grain);
    const rdir = normalize(vec2(0.8, 0.6).add(vec2(n01(p, 0.05).sub(0.5), n01(p.add(9.1), 0.05).sub(0.5)).mul(0.8)));
    const rk = 6.2832 / 0.13, rph = dot(p.xz, rdir).mul(rk).add(n01(p, 0.45).mul(5.0)), ripple = sin(rph), flat = smoothstep(0.7, 0.92, n.y);
    const rAmp = flat.mul(n01(p.add(3.3), 0.15).mul(0.6).add(0.4));
    sandCol = sandCol.mul(ripple.mul(0.09).mul(rAmp).add(1)).mul(mix(float(1), float(0.72), smoothstep(0.25, -0.6, ripple).mul(smoothstep(0.55, 0.8, n01(p.add(5.5), 0.9))).mul(rAmp)));
    // (shell and rubble bits: cells of a fine and a coarse cellular noise, each bit a colour of its own)
    const bit = smoothstep(0.16, 0.1, mx_worley_noise_float(vec3(p.xz.mul(22), 0.0))), which = n01(p.add(17.7), 20.0);
    const bitCol = mix(mix(vec3(0.92, 0.9, 0.86), vec3(0.82, 0.62, 0.62), smoothstep(0.55, 0.65, which)), vec3(0.45, 0.47, 0.5), smoothstep(0.72, 0.8, which));
    const chunk = smoothstep(0.2, 0.12, mx_worley_noise_float(vec3(p.xz.mul(5.5), 1.7))).mul(smoothstep(0.6, 0.75, n01(p.add(2.2), 0.6)));
    sandCol = mix(mix(sandCol, bitCol, bit.mul(smoothstep(0.45, 0.65, n01(p.add(8.8), 1.3)))), vec3(0.55, 0.5, 0.46).mul(grain), chunk.mul(0.85));
    const rockCol = reefRock(r.col, p, n, r.orm.r);
    const rubCol = k.col.mul(vec3(1.2, 1.15, 1.05)).mul(n01(p, 2.0).mul(0.3).add(0.85));
    const rockish = mix(rockCol, rubCol, smoothstep(0.3, 0.6, rub));
    // (out of the water, the fallen blocks and the shelf are bare grey limestone, dark and crusted at the tide line)
    const dry = smoothstep(-0.5, 0.2, p.y), tide = smoothstep(0.5, 0.0, abs(p.y.sub(0.05)));
    const bare = mix(r.col.mul(vec3(1.15, 1.13, 1.05)), vec3(0.18, 0.17, 0.15), tide.mul(0.7));
    m.colorNode = mix(mix(rockish, sandCol, edge), bare, dry);
    // (the ripples in the sand's normal: their slope across, scaled down where they fade)
    const rslope = cos(rph).mul(rAmp).mul(0.35), sandN = normalize(mix(s.nrm, s2.nrm, 0.3).sub(vec3(rdir.x, 0, rdir.y).mul(rslope)));
    m.normalNode = transformNormalToView(normalize(mix(mix(r.nrm, k.nrm, smoothstep(0.3, 0.6, rub)), sandN, edge)));
    m.roughnessNode = mix(mix(r.orm.g, float(0.9), 0.3), float(0.92), edge);
    m.aoNode = mix(r.orm.r, float(1), edge.mul(0.6));
    return m;
  };
  const bm = bottomMat();
  for (const geo of gridChunks(manifest.inner, packs.inner, ['sand', 'rubble'])) { const m = new THREE.Mesh(geo, bm); m.receiveShadow = true; m.castShadow = false; group.add(m); }
  // the apron: its cells under the fine patch left out, those straddling the patch's edge sunk half a metre beneath it
  const O = manifest.outer;
  const apron = gridChunks(O, { height: packs.outer.height, sand: packs.outer.sand, rubble: new Float32Array(packs.outer.sand.length) }, ['sand', 'rubble'], { chunk: 64, lower: (x, z) => (x > I.x0 - 6 && x < I.x1 + 6 && z > I.z0 - 6 && z < I.z1 + 6 ? 0.5 : 0), skip: inPatch });
  for (const geo of apron) { const m = new THREE.Mesh(geo, bm); m.receiveShadow = true; group.add(m); }

  // ---- the wall: its face from the lip into the deep
  {
    const w = packs.wall, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(w.position, 3)); geo.setAttribute('depth', new THREE.BufferAttribute(w.depth, 1)); geo.setAttribute('along', new THREE.BufferAttribute(w.along, 1)); geo.setAttribute('cavity', new THREE.BufferAttribute(w.cavity, 1));
    geo.setIndex(new THREE.BufferAttribute(w.index, 1)); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    const p = positionWorld, n = normalWorld, dep = attribute('depth', 'float'), al = attribute('along', 'float');
    const uv = vec2(al, dep);
    const col = texture(lime.color, uv.div(3.4)).rgb, col2 = texture(layered.color, uv.div(5.0)).rgb, orm = texture(lime.orm, uv.div(3.4));
    const tn = texture(lime.normal, uv.div(3.4)).xyz.mul(2).sub(1), tn2 = texture(layered.normal, uv.div(5.0)).xyz.mul(2).sub(1);
    // the face's frame: along it (horizontal), down it
    const T = normalize(vec3(n.z, 0, n.x.negate())), Bv = normalize(n.cross(T));
    const nrm = normalize(n.add(T.mul(tn.x.add(tn2.x.mul(0.5)).mul(0.9))).add(Bv.mul(tn.y.add(tn2.y.mul(0.5)).mul(0.9))));
    const base = mix(col, col2, smoothstep(0.4, 0.7, n01(p, 0.05)).mul(0.5)).mul(0.8);
    let c = reefRock(base, p, nrm, orm.r);
    // (the wall's face encrusted rock, not lawn: its turf's green and the crusts' colour taken most of the way to grey-brown,
    // with dull crusts of purple-grey and ochre in patches, so the fans, soft corals and sponges stand out from it)
    const lum = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(c, vec3(lum).mul(vec3(1.06, 0.97, 0.9)), 0.6);
    c = mix(c, mix(vec3(0.4, 0.32, 0.38), vec3(0.5, 0.41, 0.27), n01(p.add(5.3), 0.7)).mul(n01(p, 3.1).mul(0.3).add(0.75)), smoothstep(0.5, 0.72, n01(p.add(2.9), 0.35)).mul(0.4));
    // (overhangs and the undersides of ledges dark)
    c = c.mul(smoothstep(-0.9, 0.1, n.y).mul(0.6).add(0.4)).mul(float(1).sub(attribute('cavity', 'float').mul(0.75)));
    // deeper on the wall less turf, more crust and dark sponge-brown; ledge tops catch sand
    c = mix(c, c.mul(vec3(0.75, 0.68, 0.78)), smoothstep(10, 40, dep).mul(0.5));
    const ledgeTop = smoothstep(0.55, 0.85, n.y);
    c = mix(c, texture(sandflat.color, p.xz.div(2.0)).rgb.mul(1.05), ledgeTop.mul(smoothstep(0.4, 0.6, n01(p, 0.5))).mul(0.8));
    m.colorNode = c; m.normalNode = transformNormalToView(nrm); m.roughnessNode = orm.g.mul(0.4).add(0.55); m.aoNode = orm.r;
    const mesh = new THREE.Mesh(geo, m); mesh.name = 'wall'; mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh);
  }

  // ---- rock the height field cannot fold: coral heads undercut into mushrooms, arches bridging the grooves
  if (packs.rocks) {
    const rk = packs.rocks, raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.BufferAttribute(rk.position, 3)); raw.setIndex(new THREE.BufferAttribute(rk.index, 1));
    // (points in the same place shared, so a mushroom's footing and its foot meet with one normal: no crease at the join)
    const geo = mergeVertices(raw); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    const p = positionWorld, n = normalWorld, a = triplanar(lime, 3.0, p, n), b = triplanar(layered, 4.5, p, n);
    let c = reefRock(mix(a.col, b.col, smoothstep(0.4, 0.7, n01(p, 0.1)).mul(0.5)).mul(0.85), p, normalize(mix(a.nrm, b.nrm, 0.4)), a.orm.r);
    // (their undersides in their own shade: under a cap or an arch the light comes only from the sides)
    c = c.mul(smoothstep(-0.95, 0.15, n.y).mul(0.65).add(0.35));
    m.colorNode = c; m.normalNode = transformNormalToView(normalize(mix(a.nrm, b.nrm, 0.4))); m.roughnessNode = a.orm.g.mul(0.4).add(0.55); m.aoNode = a.orm.r;
    const mesh = new THREE.Mesh(geo, m); mesh.name = 'rocks'; mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh);
  }

  // ---- the islands
  const isl = packs.islands, igeo = new THREE.BufferGeometry();
  igeo.setAttribute('position', new THREE.BufferAttribute(isl.position, 3)); igeo.setAttribute('kind', new THREE.BufferAttribute(isl.kind, 1)); igeo.setAttribute('island', new THREE.BufferAttribute(isl.island, 1)); igeo.setAttribute('shade', new THREE.BufferAttribute(isl.shade, 1));
  igeo.setIndex(new THREE.BufferAttribute(isl.index, 1)); igeo.computeVertexNormals(); igeo.computeBoundingSphere();
  {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    const p = positionWorld, n = normalWorld, y = p.y;
    const cl = triplanar(cliff, 3.2, p, n), ka = triplanar(karst, 1.1, p, n);
    // karst: pale grey limestone with a cream cast, pitted (dark cavities, sharp rims), streaked black where rain runs off
    // the jungle (algae), stained orange-ochre in patches, dark where wet low down
    const pits = mx_worley_noise_float(p.mul(1.6)), pit = smoothstep(0.2, 0.04, pits), rimLit = smoothstep(0.22, 0.3, pits).mul(smoothstep(0.38, 0.3, pits));
    let c = mix(cl.col, ka.col, smoothstep(0.35, 0.65, n01(p, 0.12)).mul(0.6));
    c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.35).mul(vec3(1.18, 1.17, 1.12));   // (grey, a little warm)
    c = c.mul(pit.mul(-0.6).add(1)).add(rimLit.mul(0.05));
    const streak = smoothstep(0.52, 0.8, mx_noise_float(vec3(p.x.mul(0.7).add(p.z.mul(0.55)), y.mul(0.025), p.z.mul(0.7).sub(p.x.mul(0.45)))));
    c = mix(c, vec3(0.05, 0.05, 0.045), streak.mul(0.8).mul(smoothstep(2.0, 4.5, y)));
    const ochre = smoothstep(0.6, 0.8, n01(p.add(17.3), 0.08)).mul(smoothstep(1.8, 3.5, y));
    c = mix(c, vec3(0.58, 0.34, 0.12).mul(n01(p, 1.3).mul(0.4).add(0.8)), ochre.mul(0.5));
    c = mix(c, c.mul(0.55), smoothstep(3.5, 1.5, y));
    // the notch: honeycomb karst, dark and wet, a band of oysters and crust round the waterline, green slime just above
    const notch = smoothstep(-0.9, -0.3, y).mul(float(1).sub(smoothstep(1.6, 2.4, y)));
    c = mix(c, ka.col.mul(vec3(0.38, 0.36, 0.33)), notch);
    const band = smoothstep(0.35, 0.0, abs(y.sub(0.15).add(n01(p, 0.7).sub(0.5).mul(0.3))));
    c = mix(c, mix(vec3(0.42, 0.4, 0.36), vec3(0.2, 0.19, 0.17), n01(p, 9.0)), band.mul(0.85));
    c = mix(c, vec3(0.12, 0.2, 0.08), smoothstep(0.5, 0.9, y).mul(float(1).sub(smoothstep(1.4, 2.2, y))).mul(0.45));
    // under water: the reef's own crust
    c = mix(c, reefRock(ka.col, p, n, ka.orm.r), smoothstep(-0.4, -1.2, y));
    // on top and on ledges, under the jungle: dark leaf litter and moss
    c = mix(c, vec3(0.07, 0.09, 0.04), smoothstep(0.45, 0.8, n.y).mul(smoothstep(3, 6, y)).mul(0.9));
    m.colorNode = c;
    m.normalNode = transformNormalToView(normalize(mix(cl.nrm, ka.nrm, notch.add(0.35).min(1))));
    m.roughnessNode = mix(float(0.85), float(0.45), notch.mul(smoothstep(1.5, 0.0, y)));
    const shade = attribute('shade', 'float');
    m.colorNode = c.mul(shade.mul(shade));
    m.aoNode = mix(cl.orm.r, ka.orm.r, notch).mul(shade);
    const mesh = new THREE.Mesh(igeo, m); mesh.name = 'islands'; mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh);
  }

  // (the jungle itself: jungle.js, grown in the bake)
  const jungle = null;
  return { group, jungle };
}
