// The polyps of the gorgonians and soft corals, drawn only near the camera. Daedala's polyps op baked each fan's, whip's and
// soft coral's polyps along its branches (a fan's on its two faces, a whip's all round, a soft coral's crowded at its twigs'
// tips), shuffled. Each frame the colonies nearest the camera (up to SLOTS of them, within a few metres) each get a share of
// a budget of polyps, more the nearer they are: the first n of their list, an even thinning. Each polyp is drawn as eight
// tentacles round its mouth, standing out from the branch; open, they spread in a star (wider and longer the stronger the
// current); near the diver they fold in toward the mouth and shrink into the branch, a ripple of closing as the camera
// passes, and open again behind it. They sway with their colony (the same sway as its branches), and the sun's light comes
// through them a little.
import * as THREE from 'three/webgpu';
import { Fn, Loop, If, attribute, instanceIndex, instancedArray, uniform, uniformArray, vec3, vec4, float, int, mix, smoothstep, sin, cos, normalize, cross, length, hash, select, max, min, clamp, time, cameraPosition, positionWorld, abs, dot, varying, transformNormalToView } from 'three/tsl';

const SLOTS = 20, BUDGET = 22000;
// per kind: how far off its polyps are drawn (m), the sway of its branches (as life.js draws them), the polyps' colours
const KIND = {
  fan: { reach: 2.0, sway: [0.12, 0.9], cols: [[0.92, 0.9, 0.82], [1.0, 0.92, 0.55], [0.95, 0.75, 0.55]] },
  whip: { reach: 1.8, sway: [0.18, 0.9], cols: [[0.95, 0.93, 0.85], [1.0, 0.85, 0.45]] },
  soft: { reach: 1.6, sway: [0.08, 1.1], cols: [[0.97, 0.95, 0.92], [1.0, 0.8, 0.85], [0.95, 0.9, 0.7]] },
};

export function createPolyps(manifest, packs, { current, surge, light = null }) {
  const L = manifest.life, kinds = L.kinds, pl = packs.placed, info = L.polyps ?? {};
  const cur = new THREE.Vector3(current[0], 0, current[1]).normalize();
  // every variant's polyps in one pair of buffers: (x, y, z, size) and (nx, ny, nz, along)
  const offsets = {}, counts = {}; let total = 0;
  for (const [kind, list] of Object.entries(info)) { offsets[kind] = []; counts[kind] = []; for (const v of list) { offsets[kind].push(total); counts[kind].push(v.count); total += v.count; } }
  if (!total) return null;
  const A = new Float32Array(total * 4), B = new Float32Array(total * 4);
  for (const [kind, list] of Object.entries(info)) list.forEach((v, k) => { const d = packs[v.file], o = offsets[kind][k]; for (let i = 0; i < v.count; i++) { A.set([d.P[i * 3], d.P[i * 3 + 1], d.P[i * 3 + 2], d.size[i]], (o + i) * 4); B.set([d.N[i * 3], d.N[i * 3 + 1], d.N[i * 3 + 2], d.along[i]], (o + i) * 4); } });
  const bufA = instancedArray(A, 'vec4'), bufB = instancedArray(B, 'vec4');
  // the colonies that have polyps: where, how big, turned how, which kind and variant
  const colonies = [];
  const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), V = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3();
  for (let i = 0; i < pl.kind.length; i++) {
    const kind = kinds[pl.kind[i]]; if (!info[kind]) continue;
    const v = Math.min(pl.variant[i], info[kind].length - 1), s = pl.scale[i];
    Q.set(pl.orient[i * 4], pl.orient[i * 4 + 1], pl.orient[i * 4 + 2], pl.orient[i * 4 + 3]);
    const m = new THREE.Matrix4().compose(V.set(pl.P[i * 3], pl.P[i * 3 + 1], pl.P[i * 3 + 2]), Q, S.setScalar(s));
    Y.set(0, 1, 0).applyQuaternion(Q);
    colonies.push({ kind, v, s, m, tint: pl.tint[i], centre: new THREE.Vector3(pl.P[i * 3], pl.P[i * 3 + 1], pl.P[i * 3 + 2]).addScaledVector(Y, s * 0.5), r: s * 0.6 });
  }
  // the slots: (first instance, count, first polyp in the buffers, tint + kind) and each one's matrix as four columns
  const slotA = uniformArray(Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4');
  const slotM = uniformArray(Array.from({ length: SLOTS * 4 }, () => new THREE.Vector4()), 'vec4');
  const swayU = uniformArray(Array.from({ length: SLOTS }, () => new THREE.Vector4()), 'vec4');

  // a polyp: eight tentacles, each a tapering blade from the mouth's rim to its tip, in two segments (so it can curl)
  const SEG = 2, tent = [], idx = [];
  for (let k = 0; k < 8; k++) { const b = tent.length / 3; for (let j = 0; j <= SEG; j++) for (const w of [-1, 1]) tent.push(k, j / SEG, w); for (let j = 0; j < SEG; j++) { const a = b + j * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tent.length), 3));
  geo.setAttribute('tent', new THREE.BufferAttribute(Float32Array.from(tent), 3));
  geo.setIndex(idx);
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.6, metalness: 0 });
  const i = int(instanceIndex), fi = float(instanceIndex);
  // (which colony this instance belongs to: the slot whose run holds it; the runs follow one another, so it is the last slot
  // starting at or before it, if that run reaches it)
  let sl = int(0);
  for (let q = 1; q < SLOTS; q++) { const a = slotA.element(q); sl = select(fi.greaterThanEqual(a.x).and(a.y.greaterThan(0)), int(q), sl); }
  const SA = slotA.element(sl), found = fi.lessThan(SA.x.add(SA.y)).and(fi.greaterThanEqual(SA.x)), j = int(SA.z).add(i).sub(int(SA.x));
  const pa = bufA.element(j), pb = bufB.element(j), sw = swayU.element(sl);
  // (the colony's sway, as its branches sway: the tip moves with the surge along the current, more the higher up)
  const hh = max(pa.y, 0), sway = vec3(cur.x, 0, cur.z).mul(sin(time.mul(sw.y).add(SA.w.fract().mul(6.283))).mul(0.7).add(0.3).mul(surge)).mul(hh.mul(hh).mul(sw.x));
  // (added after the colony's own transform, unscaled, as three adds a material's position change to an instance)
  const lp = pa.xyz;
  const c0 = slotM.element(sl.mul(4)), c1 = slotM.element(sl.mul(4).add(1)), c2 = slotM.element(sl.mul(4).add(2)), c3 = slotM.element(sl.mul(4).add(3));
  const wp = c0.xyz.mul(lp.x).add(c1.xyz.mul(lp.y)).add(c2.xyz.mul(lp.z)).add(c3.xyz).add(sway);
  const scl = length(c0.xyz), axis = normalize(c0.xyz.mul(pb.x).add(c1.xyz.mul(pb.y)).add(c2.xyz.mul(pb.z)));
  // how open: fully in a current, half in still water; folded in when the camera comes within a hand's breadth or two (each at
  // its own distance, so they close in a ripple as it passes), shrinking into the branch when all but touched
  const h1 = hash(j.add(7)), dist = length(wp.sub(cameraPosition)), cu = clamp(surge, 0, 1.5);
  const open = smoothstep(0.1, 0.45, dist.sub(h1.mul(0.15))).mul(mix(float(0.55), float(1), smoothstep(0.2, 0.9, cu)));
  // the polyp's own frame and size (bigger on bigger colonies, not in proportion)
  const size = pa.w.mul(scl.pow(0.35)).mul(sw.z).mul(1.4), e1 = normalize(cross(axis, select(abs(axis.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0)))), e2 = cross(axis, e1);
  const t = attribute('tent', 'vec3'), k = t.x, u = t.y, w = t.z;
  const phi = k.mul(0.785398).add(h1.mul(6.283)), dr = e1.mul(cos(phi)).add(e2.mul(sin(phi)));
  // (open: spread out to about sixty degrees from the axis, the tips curling back a little; closed: drawn up together, short)
  const th = mix(float(0.12), float(1.05), open).add(sin(time.mul(1.3).add(h1.mul(20))).mul(0.06).mul(open));
  const dir = normalize(dr.mul(sin(th)).add(axis.mul(cos(th)))), len = size.mul(0.5).mul(mix(float(0.12), float(1), open)), perp = normalize(cross(dir, axis).add(e1.mul(1e-4)));
  const base = wp.add(axis.mul(size.mul(0.12).mul(open).sub(size.mul(0.05))));
  const curl = axis.mul(u.mul(u).mul(len).mul(-0.25).mul(open)).add(dr.mul(u.mul(u).mul(len).mul(0.1)));
  const pos = base.add(dir.mul(len.mul(u))).add(curl).add(perp.mul(w.mul(size.mul(0.16)).mul(float(1).sub(u.mul(0.8)))));
  m.positionNode = select(found, pos, vec3(0, -1e4, 0));
  m.normalNode = transformNormalToView(normalize(cross(perp, dir)));
  // colour: pale, translucent tentacles (white, cream or the colony's tint), a darker mouth's rim at their bases
  const kindCol = SA.w.floor(), tint = SA.w.fract();
  const pickCol = (list) => { let c = vec3(...list[0]); for (let q = 1; q < list.length; q++) c = select(tint.greaterThanEqual(q / list.length), vec3(...list[q]), c); return c; };
  const col = select(kindCol.lessThan(0.5), pickCol(KIND.fan.cols), select(kindCol.lessThan(1.5), pickCol(KIND.whip.cols), pickCol(KIND.soft.cols)));
  const c = col.mul(mix(float(0.55), float(1.0), smoothstep(0.0, 0.35, u)));
  m.colorNode = c;
  if (light) m.emissiveNode = c.mul(light(positionWorld)).mul(0.12).mul(smoothstep(0.2, 1.0, u));
  const mesh = new THREE.Mesh(geo, m); mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'polyps'; mesh.visible = false;

  const kindIdx = { fan: 0, whip: 1, soft: 2 }, last = new THREE.Vector3(1e9, 0, 0);
  let n = 0, shown = 0;
  return {
    mesh, colonies,
    get count() { return shown; },
    step(camera) {
      // (only when the camera has moved a little: which colonies are near, and how many polyps each gets)
      if (camera.position.distanceTo(last) < 0.08 && n++ % 30) return;
      last.copy(camera.position);
      const near = [];
      for (const c of colonies) { const d = Math.max(0, camera.position.distanceTo(c.centre) - c.r), reach = KIND[c.kind].reach; if (d < reach) near.push([d, c]); }
      near.sort((a, b) => a[0] - b[0]);
      const pick = near.slice(0, SLOTS), want = pick.map(([d, c]) => Math.ceil(counts[c.kind][c.v] * Math.min(1, Math.max(0.08, (KIND[c.kind].reach - d) / (KIND[c.kind].reach - 0.4)) ** 1.5)));
      const sum = want.reduce((a, b) => a + b, 0), k = sum > BUDGET ? BUDGET / sum : 1;
      let start = 0;
      for (let q = 0; q < SLOTS; q++) {
        if (q < pick.length) {
          const c = pick[q][1], cnt = Math.floor(want[q] * k), e = c.m.elements;
          slotA.array[q].set(start, cnt, offsets[c.kind][c.v], kindIdx[c.kind] + Math.min(c.tint, 0.999));
          for (let col = 0; col < 4; col++) slotM.array[q * 4 + col].set(e[col * 4], e[col * 4 + 1], e[col * 4 + 2], 0);
          swayU.array[q].set(KIND[c.kind].sway[0], KIND[c.kind].sway[1], 1, 0);
          start += cnt;
        } else slotA.array[q].set(0, 0, 0, 0);
      }
      shown = start; mesh.count = Math.max(1, start); mesh.visible = start > 0;
    },
  };
}
