// The rock islands' jungle, from the bake (scenes/jungle.ts): broadleaf canopy trees with crowns of leaf clusters and sky
// through their gaps, strangler figs with aerial roots hanging down the limestone, pandanus on the rims with rosettes of
// strap leaves, coconut palms, bare snags, vines hanging from the rims. Each tree kind and variant one instanced mesh per
// island (its wood, its leaves), placed where the bake grew it; all of it moving in the wind (Daedala's layered tree wind:
// the tree leans and sways with the gusts, its limbs bob, its leaves flutter). The leaves are cards cut from a texture drawn
// here: clusters of glossy ovate leaves, a fig's rounder ones, a vine's hearts.
import * as THREE from 'three/webgpu';
import { attribute, positionGeometry, positionLocal, positionWorld, normalWorld, cameraPosition, uniform, vec2, vec3, vec4, float, mix, smoothstep, max, min, abs, dot, normalize, texture, uv, sin, fract, floor, hash, mx_noise_float, transformNormalToView } from 'three/tsl';
import { treeWind } from 'daedala/nodes/trees';

// ---- the leaf texture: four cells (broadleaf cluster, fig cluster, vine leaves, a spare), drawn once on a canvas
function leafAtlas() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const rnd = (s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(5);
  const leaf = (x, y, ang, len, wid, col, rib, round = 0) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    const grad = g.createLinearGradient(-wid, 0, wid, 0); grad.addColorStop(0, col[0]); grad.addColorStop(0.5, col[1]); grad.addColorStop(1, col[0]);
    g.fillStyle = grad; g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(wid * (1.1 + round), -len * 0.25, wid * (0.9 + round), -len * 0.75, 0, -len); g.bezierCurveTo(-wid * (0.9 + round), -len * 0.75, -wid * (1.1 + round), -len * 0.25, 0, 0); g.fill();
    g.strokeStyle = rib; g.lineWidth = Math.max(1, wid * 0.07); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.96); g.stroke();
    g.lineWidth = Math.max(0.6, wid * 0.03);
    for (let k = 1; k < 7; k++) { const t = k / 7; g.beginPath(); g.moveTo(0, -len * t); g.lineTo(wid * 0.75 * Math.sin(Math.PI * t), -len * (t + 0.08)); g.moveTo(0, -len * t); g.lineTo(-wid * 0.75 * Math.sin(Math.PI * t), -len * (t + 0.08)); g.stroke(); }
    g.restore();
  };
  // a cluster: leaves radiating from a twig at the cell's foot, overlapping, each its own green
  const cluster = (cx, cy, n, len, wid, greens, round) => {
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy + 230); g.quadraticCurveTo(cx + 10, cy + 60, cx, cy - 40); g.stroke();
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), ang = -1.35 + 2.7 * t + (rnd() - 0.5) * 0.35, l = len * (0.75 + 0.35 * rnd()), base = cy + 160 - 170 * Math.abs(t - 0.5) * 0.4 - rnd() * 120;
      const gc = greens[Math.floor(rnd() * greens.length)];
      leaf(cx + (rnd() - 0.5) * 30, base, ang, l, wid * (0.85 + 0.3 * rnd()), gc, 'rgba(170,200,120,0.28)', round);
    }
  };
  const G1 = [['#1d3d10', '#3d6a1e'], ['#244a14', '#4f7f25'], ['#18350d', '#2f5a17'], ['#2f5516', '#5d8a2a'], ['#3a5a12', '#71922e']];
  const G2 = [['#173210', '#2c5418'], ['#1b3a12', '#36621e'], ['#22441a', '#41702a']];
  g.clearRect(0, 0, S, S);
  cluster(256, 270, 13, 190, 46, G1, 0);
  cluster(768, 270, 11, 160, 60, G2, 0.35);
  // vine leaves: hearts along a stem
  g.strokeStyle = '#2a3a14'; g.lineWidth = 4; g.beginPath(); g.moveTo(256, 1000); g.lineTo(256, 540); g.stroke();
  for (let k = 0; k < 9; k++) leaf(256 + (k % 2 ? 18 : -18), 960 - k * 48, (k % 2 ? 1 : -1) * (0.9 + rnd() * 0.4), 95, 55, G1[k % 5], 'rgba(190,210,140,0.5)', 0.5);
  cluster(768, 782, 9, 150, 40, [['#2a4a10', '#58801f'], ['#3f6215', '#7a9a32']], 0.1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function createJungle(manifest, packs, { sunDir }) {
  const J = manifest.jungle, group = new THREE.Group(); group.name = 'jungle';
  if (!J) return { group, step() {} };
  const atlas = leafAtlas(), wind = uniform(new THREE.Vector3(4.5, 0, 1.2)), gust = uniform(0.7);
  const T = packs.trees, n = T.kind.length, islands = [manifest.plan.ISLAND, ...manifest.plan.ISLANDS.map(([x, z, r, height]) => ({ x, z, r, height }))];
  // (per tree: its kind and variant and island; one instanced mesh per kind, variant and island)
  const byKey = new Map();
  for (let i = 0; i < n; i++) { const key = `${T.kind[i]}_${T.variant[i]}_${T.island[i]}`; if (!byKey.has(key)) byKey.set(key, []); byKey.get(key).push(i); }
  const geoOf = (file, extra = []) => {
    const p = packs[file], geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p.position, 3)); geo.setIndex(new THREE.BufferAttribute(p.index, 1));
    for (const a of extra) if (p[a]) geo.setAttribute(a, new THREE.BufferAttribute(p[a], 1));
    if (p.normal) geo.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3)); else geo.computeVertexNormals();
    geo.computeBoundingBox(); return geo;
  };
  // leaf cards from cluster points: two crossed cards each, leaning out from the twig toward the light
  const cardsOf = (file, cell) => {
    const p = packs[file], m = p.size.length, P = new Float32Array(m * 8 * 3), N = new Float32Array(m * 8 * 3), UV = new Float32Array(m * 8 * 2), H = new Float32Array(m * 8), R = new Float32Array(m * 8), idx = [];
    const c = [0, 0, 0]; for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) c[k] += p.P[i * 3 + k] / m;
    const up = new THREE.Vector3(0, 1, 0), u = new THREE.Vector3(), w = new THREE.Vector3(), nn = new THREE.Vector3(), cn = new THREE.Vector3(), q = new THREE.Quaternion();
    const [u0, v0] = [(cell % 2) * 0.5, 0.5 - Math.floor(cell / 2) * 0.5];
    for (let i = 0; i < m; i++) {
      const s = p.size[i], o = new THREE.Vector3(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]);
      cn.set(o.x - c[0], (o.y - c[1]) * 1.4 + 1.2, o.z - c[2]).normalize();   // (the crown's roundness, for its shading)
      for (let k = 0; k < 2; k++) {
        u.set(p.dir[i * 3], p.dir[i * 3 + 1], p.dir[i * 3 + 2]).addScaledVector(up, 0.6).normalize();
        w.crossVectors(u, up); if (w.lengthSq() < 1e-4) w.set(1, 0, 0); w.normalize().applyQuaternion(q.setFromAxisAngle(u, p.roll[i] + k * 1.3));
        nn.crossVectors(w, u).normalize(); const sk = s * (k ? 0.8 : 1);
        const base = o.clone().addScaledVector(u, -0.12 * sk), b = (i * 2 + k) * 4;
        const corners = [base.clone().addScaledVector(w, -sk / 2), base.clone().addScaledVector(w, sk / 2), base.clone().addScaledVector(u, sk).addScaledVector(w, sk / 2), base.clone().addScaledVector(u, sk).addScaledVector(w, -sk / 2)];
        const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
        corners.forEach((cp, j) => { P.set([cp.x, cp.y, cp.z], (b + j) * 3); const mixed = nn.clone().lerp(cn, 0.65).normalize(); N.set([mixed.x, mixed.y, mixed.z], (b + j) * 3); UV.set([u0 + uvs[j][0] * 0.5, v0 + uvs[j][1] * 0.5], (b + j) * 2); H[b + j] = cp.y; R[b + j] = Math.hypot(cp.x, cp.z); });
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    geo.setAttribute('height', new THREE.BufferAttribute(H, 1)); geo.setAttribute('reach', new THREE.BufferAttribute(R, 1)); geo.setIndex(idx); geo.computeBoundingBox();
    return geo;
  };
  // the wind on a tree, from its own geometry: how high, how far out, a per-limb phase from where it is
  const windOn = (flutter, Hn) => {
    const g = positionGeometry, h = g.y.max(0), reach = vec2(g.x, g.z).length();
    return treeWind({ position: g, height: h, H: float(Hn), reach, seed: attribute('seed', 'float'), branch: floor(g.x.mul(0.8)).add(floor(g.z.mul(0.8)).mul(7)).add(floor(g.y.mul(0.5)).mul(3)), wind, gust, flutter: float(flutter) });
  };
  // ---- materials
  const n01 = (p, s) => mx_noise_float(p.mul(s)).mul(0.5).add(0.5);
  const barkMat = (kind, Hn) => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 });
    m.positionNode = positionLocal.add(windOn(0, Hn));
    const p = positionGeometry, grown = kind === 'broadleaf' || kind === 'fig' || kind === 'snag';
    const cv = kind === 'roots' ? float(0.5) : attribute('curvev', 'float'), arc = grown ? attribute('arc', 'float') : attribute('curveu', 'float');
    const fiss = kind === 'roots' ? float(0) : smoothstep(0.55, 0.85, sin(cv.mul(6.283 * 7).add(n01(p, 3).mul(4))).mul(0.5).add(0.5));
    const lichen = smoothstep(0.6, 0.75, n01(p.add(9.1), 1.7));
    const base = { broadleaf: vec3(0.26, 0.22, 0.17), fig: vec3(0.5, 0.48, 0.42), snag: vec3(0.36, 0.34, 0.31), pandanus: vec3(0.33, 0.26, 0.18), palm: vec3(0.42, 0.38, 0.32), roots: vec3(0.3, 0.27, 0.22) }[kind];
    let c = base.mul(n01(p, 6).mul(0.3).add(0.85)).mul(float(1).sub(fiss.mul(0.35)));
    if (kind === 'palm' || kind === 'pandanus') c = c.mul(smoothstep(0.3, 0.6, fract(arc.mul(kind === 'palm' ? 45 : 30))).mul(0.25).add(0.78));
    c = mix(c, vec3(0.62, 0.64, 0.56), lichen.mul(kind === 'snag' ? 0.1 : 0.35));
    m.colorNode = c;
    return m;
  };
  const sun = sunDir;
  const leafMat = (bright = 1) => {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.5, metalness: 0 });
    m.positionNode = positionLocal.add(windOn(1, 9));
    const tx = texture(atlas, uv()), tone = attribute('tone', 'float');
    // each tree its own green (olive to deep, a few yellowing), leaves glossy (catching the sun), lit through from behind
    const tint = mix(mix(vec3(0.85, 1.0, 0.75), vec3(1.1, 1.05, 0.7), smoothstep(0.7, 1.0, tone)), vec3(0.75, 0.9, 0.85), smoothstep(0.3, 0.0, tone));
    m.colorNode = tx.rgb.mul(tint).mul(1.15 * bright);
    m.opacityNode = tx.a;
    const back = max(dot(normalWorld, sun).negate(), 0).mul(max(sun.y, 0));
    m.emissiveNode = tx.rgb.mul(tint).mul(back.mul(0.35).add(0.03));
    return m;
  };
  const strapMat = (kind) => {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.45, metalness: 0 });
    m.positionNode = positionLocal.add(windOn(1, kind === 'palm' ? 10 : 5));
    const along = attribute('along', 'float'), side = attribute('side', 'float'), leaf = attribute('leaf', 'float'), tone = attribute('tone', 'float');
    const g0 = kind === 'palm' ? vec3(0.32, 0.42, 0.12) : vec3(0.16, 0.3, 0.1), g1 = kind === 'palm' ? vec3(0.55, 0.55, 0.2) : vec3(0.3, 0.45, 0.15);
    let c = mix(g0, g1, hash(leaf.add(tone.mul(17))).mul(0.6).add(along.mul(0.3)));
    c = mix(c, c.mul(1.5).add(0.05), smoothstep(0.25, 0.0, abs(side)).mul(0.5));                 // the paler midrib
    c = mix(c, vec3(0.45, 0.36, 0.18), smoothstep(0.82, 1.0, along).mul(0.5));                  // browning tips
    m.colorNode = c;
    const back = max(dot(normalWorld, sun).negate(), 0).mul(max(sun.y, 0));
    m.emissiveNode = c.mul(back.mul(0.3).add(0.02));
    return m;
  };
  const vineMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, metalness: 0 }); vineMat.colorNode = vec3(0.16, 0.18, 0.08).mul(n01(positionWorld, 2).mul(0.4).add(0.8));

  // ---- the trees, island by island
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const heights = { broadleaf: 9, fig: 9, snag: 8, pandanus: 5, palm: 10 };
  const mats = {}, geos = {}, meshes = [];
  for (const [key, list] of byKey) {
    const [ki, vi, qi] = key.split('_').map(Number), kind = J.kinds[ki];
    const parts = [['wood', J.wood[kind][vi]]];
    const lf = J.leaves[kind]?.[vi]; if (lf) parts.push(['leaves', lf]);
    if (kind === 'fig') parts.push(['roots', J.roots[vi]]);
    for (const [part, ref] of parts) {
      const gk = `${kind}_${vi}_${part}`;
      if (!geos[gk]) geos[gk] = part === 'leaves' ? (ref.cards ? cardsOf(ref.file, kind === 'fig' ? 1 : (vi % 2 ? 3 : 0)) : geoOf(ref.file, ['along', 'side', 'leaf'])) : geoOf(ref, part === 'roots' ? ['curveu'] : ['curvev', 'arc', 'curveu']);
      const mk = part === 'leaves' ? (ref.cards ? 'cards' : `strap_${kind}`) : `bark_${part === 'roots' ? 'roots' : kind}`;
      mats[mk] ??= part === 'leaves' ? (ref.cards ? leafMat() : strapMat(kind)) : barkMat(part === 'roots' ? 'roots' : kind, heights[kind]);
      // (a fresh geometry object over the shared buffers per mesh, so each island's instances carry their own seeds)
      const base = geos[gk], geo = new THREE.BufferGeometry(); for (const [nm, a] of Object.entries(base.attributes)) geo.setAttribute(nm, a); geo.setIndex(base.index);
      const im = new THREE.InstancedMesh(geo, mats[mk], list.length), seed = new Float32Array(list.length), tone = new Float32Array(list.length);
      list.forEach((i, k) => {
        Q.setFromAxisAngle(Y, T.yaw[i]); S.setScalar(T.scale[i]); V.set(T.P[i * 3], T.P[i * 3 + 1], T.P[i * 3 + 2]);
        im.setMatrixAt(k, M.compose(V, Q, S)); seed[k] = (i * 0.618) % 1; tone[k] = (i * 0.7548) % 1;
      });
      geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 1)); geo.setAttribute('tone', new THREE.InstancedBufferAttribute(tone, 1));
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = part !== 'leaves' && qi === 0; im.receiveShadow = true; im.name = `jungle_${gk}_${qi}`;
      im.userData.part = part; im.userData.island = qi;
      group.add(im); meshes.push(im);
    }
  }
  // ---- the green spilling down the islands' sides: shrubs, creepers and young trees clinging to every ledge, from the dome
  // down to just above the notch's lip; bare rock only in patches, in fresh falls (bare strips down the face) and the lip
  {
    const isl = packs.islands, ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.BufferAttribute(isl.position, 3)); ig.setIndex(new THREE.BufferAttribute(isl.index, 1)); ig.computeVertexNormals();
    const Pp = isl.position, Nn = ig.attributes.normal.array, I = isl.island, list = [manifest.plan.ISLAND, ...manifest.plan.ISLANDS.map(([x, z, r, height]) => ({ x, z, r, height }))];
    const hsh = k => { const v = Math.sin(k * 12.9898) * 43758.5453; return v - Math.floor(v); };
    const n3 = (x, y, z) => Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) * Math.cos(y * 0.13 + z * 0.09) + 0.5 * Math.sin(x * 0.31 - y * 0.23 + z * 0.27);
    const byIsland = new Map();
    for (let i = 0; i < I.length; i++) {
      const q = I[i], L = list[q], x = Pp[i * 3], y = Pp[i * 3 + 1], z = Pp[i * 3 + 2], nx = Nn[i * 3], ny = Nn[i * 3 + 1], nz = Nn[i * 3 + 2];
      const lip = 2.1 + 0.03 * L.height;
      if (y < lip || ny < -0.3) continue;
      // the area each point of this island's mesh stands for, and how many cards per square metre
      const near = q === 0 || L.r > 12, area = q === 0 ? 0.47 * 0.3 : (2 * Math.PI * L.r / (near ? 160 : 96)) * (near ? 0.6 : 1.2);
      const dens = (ny > 0.5 ? 1.1 : 2.2) * (q === 0 ? 1 : 0.8);
      // bare: patches, fresh falls (narrow strips down the face), and the first metre over the lip
      const ang = Math.atan2(z - L.z, x - L.x), fall = hsh(Math.floor(ang * 9 + q * 7)) < 0.12 && hsh(Math.floor(ang * 40)) < 0.6 && ny < 0.5;
      const bare = n3(x, y, z) > 0.95 || fall || y < lip + 0.6 * hsh(i);
      if (bare || hsh(i * 1.37) > dens * area) continue;
      if (!byIsland.has(q)) byIsland.set(q, { P: [], dir: [], nrm: [] });
      const b = byIsland.get(q), out = 0.25 + 0.35 * hsh(i * 2.1);
      b.P.push(x + nx * 0.15, y, z + nz * 0.15); b.dir.push(nx * out, 0.6 + 0.4 * hsh(i * 3.3), nz * out); b.nrm.push(nx, ny, nz);
    }
    const up = new THREE.Vector3(0, 1, 0), u = new THREE.Vector3(), w = new THREE.Vector3(), nn = new THREE.Vector3(), sn = new THREE.Vector3(), qq = new THREE.Quaternion();
    const sideMat = leafMat(0.8); sideMat.positionNode = positionLocal.add(vec3(sin(positionWorld.x.mul(0.7).add(positionWorld.y)).mul(0.03), 0, 0).mul(attribute('uv', 'vec2').y));
    for (const [q, b] of byIsland) {
      const m = b.P.length / 3, P = new Float32Array(m * 8 * 3), N = new Float32Array(m * 8 * 3), UV = new Float32Array(m * 8 * 2), TO = new Float32Array(m * 8), SE = new Float32Array(m * 8), idx = [];
      for (let i = 0; i < m; i++) {
        const o = new THREE.Vector3(b.P[i * 3], b.P[i * 3 + 1], b.P[i * 3 + 2]), size = 1.6 + 1.8 * hsh(i * 7.1 + q), cell = [0, 1, 3, 0][Math.floor(hsh(i * 5.3 + q) * 4)], [u0, v0] = [(cell % 2) * 0.5, 0.5 - Math.floor(cell / 2) * 0.5];
        sn.set(b.nrm[i * 3], b.nrm[i * 3 + 1], b.nrm[i * 3 + 2]);
        for (let k = 0; k < 2; k++) {
          u.set(b.dir[i * 3], b.dir[i * 3 + 1], b.dir[i * 3 + 2]).normalize();
          w.crossVectors(u, sn); if (w.lengthSq() < 1e-4) w.crossVectors(u, up); w.normalize().applyQuaternion(qq.setFromAxisAngle(u, (hsh(i * 9.7 + k) - 0.5) * 1.4 + k * 1.4));
          nn.crossVectors(w, u).normalize(); if (nn.dot(sn) < 0) nn.negate(); nn.lerp(sn.clone().add(up).normalize(), 0.6).normalize();
          const sk = size * (k ? 0.75 : 1), base = o.clone().addScaledVector(u, -0.2 * sk), bb = (i * 2 + k) * 4;
          const corners = [base.clone().addScaledVector(w, -sk / 2), base.clone().addScaledVector(w, sk / 2), base.clone().addScaledVector(u, sk).addScaledVector(w, sk / 2), base.clone().addScaledVector(u, sk).addScaledVector(w, -sk / 2)];
          [[0, 0], [1, 0], [1, 1], [0, 1]].forEach((t, j) => { P.set([corners[j].x, corners[j].y, corners[j].z], (bb + j) * 3); N.set([nn.x, nn.y, nn.z], (bb + j) * 3); UV.set([u0 + t[0] * 0.5, v0 + t[1] * 0.5], (bb + j) * 2); TO[bb + j] = hsh(i * 3.7 + q); SE[bb + j] = 0; });
          idx.push(bb, bb + 1, bb + 2, bb, bb + 2, bb + 3);
        }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); geo.setAttribute('tone', new THREE.BufferAttribute(TO, 1)); geo.setAttribute('seed', new THREE.BufferAttribute(SE, 1)); geo.setIndex(idx); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, sideMat); mesh.name = `island_green_${q}`; mesh.receiveShadow = true; mesh.userData.part = 'leaves'; mesh.userData.island = q;
      group.add(mesh); meshes.push(mesh);
    }
  }
  // ---- vines down the islands' sides, their leaves
  {
    const geo = geoOf('vines'); const mesh = new THREE.Mesh(geo, vineMat); mesh.name = 'vines'; mesh.receiveShadow = true; group.add(mesh); meshes.push(mesh);
    const vl = packs.vine_leaves, m = vl.dir.length / 3, sizes = new Float32Array(m).map((_, i) => 0.3 + 0.25 * ((i * 0.618) % 1)), roll = new Float32Array(m).map((_, i) => ((i * 0.7548) % 1 - 0.5) * 2);
    packs.__vinecards = { P: vl.P, dir: vl.dir, size: sizes, roll, reach: new Float32Array(m), height: new Float32Array(m) };
    const cg = cardsOf('__vinecards', 2); cg.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(cg.attributes.position.count), 1)); cg.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(cg.attributes.position.count).fill(0.5), 1));
    const lm = leafMat(); lm.positionNode = positionLocal;
    const cm = new THREE.Mesh(cg, lm); cm.name = 'vine_leaves'; group.add(cm); meshes.push(cm);
  }
  const C = new THREE.Vector3();
  return {
    group, meshes, wind, count: n,
    // far islands keep their leaves but lose their wood; nothing is drawn from under water deeper than a few metres
    step(camera) {
      for (const m of meshes) {
        if (m.userData.island === undefined) continue;
        const I = islands[m.userData.island], d = Math.hypot(camera.position.x - I.x, camera.position.z - I.z);
        m.visible = m.userData.part === 'leaves' || d < 320;
      }
    },
  };
}
