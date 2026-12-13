// The reef: one height function for the bottom (lagoon, reef flat, crest, the corner's plateau, the deep floor), laid on a
// fine patch and a coarse apron; the wall itself as a curtain hung from the reef's lip down to the deep (a height field
// cannot overhang: the curtain has ledges, overhangs, buttresses and cracks); the rock islands as surfaces of revolution with
// the tidal notch cut round them at the waterline; and the signed-distance volume of it all that fish steer round and the
// current flows round. Checked: the depths where they belong, the notch and its overhang, the curtain seaward of the lip,
// clear water off the wall and rock inside the island.
import { graph } from 'daedala';
import * as P from './plan.ts';

// ---- the bottom's height at x, z, given where the reef's edge is: d (m from the lip, + out to sea), along (m along the
// edge), corner (along at the corner). Also how sandy, how rubbly, and which zone. Shared by the patch, the apron and the
// curtain (its lip), so they meet.
export function bottomAt(x: number, z: number, d: number, along: number, corner: number, h: any, Q: any) {
  const { noise, fbm, smooth, randf, cellular } = h, D = Q.DEPTH;
  const cw = smooth(Q.reach, Q.reach * 0.35, Math.abs(along - corner));       // 1 at the corner, 0 well away
  const e = Math.max(-d, 0);                                                    // in from the lip
  // the reef in from its lip, in terraces: the fore-reef of spurs and grooves at 4 to 5 m, a step up to a terrace at 3 m,
  // another at 2.4 m, the flat at 2 m sloping on to the lagoon. Each step a short steep rise with a ragged edge; each tread
  // tilting a little seaward. The grooves run seaward between the spurs, sand-floored, 2 m deep where they start and 5 m at
  // the lip; some carry on through the steps as channels up onto the flat.
  const rag = 7 * fbm(x * 0.025, 51, z * 0.025, 3);
  const per = 15 + 3 * fbm(along * 0.004, 53, 0, 2), wob = fbm(along * 0.02, 3, e * 0.025, 3) * 1.5 + 0.25 * fbm(along * 0.08, 5, e * 0.06, 2);
  const u = along / per + wob + 1000, k = Math.floor(u + 0.5), g = Math.abs((u % 1) - 0.5) * 2;   // g: 0 in a groove's middle, 1 on a spur's crown
  const hk = (q: number) => { const v = Math.sin(k * 12.9898 + q * 78.233) * 43758.5453; return v - Math.floor(v); };   // (per groove)
  const reach = 42 + 14 * hk(1), channel = hk(2) < 0.3;
  const reef = (e: number) => {
    const er2 = e + rag;   // (the ragged distance in)
    let y = D.crest - 1.4 + 0.6 * smooth(0, 4, e) - 0.012 * Math.max(0, 38 - e);
    const step = (at: number, w: number) => smooth(at - w, at + w, er2);
    y += 1.0 * step(38, 1.4) + 0.6 * step(62, 1.1) + 0.45 * step(90, 2.2);
    y += 0.008 * (Math.min(Math.max(er2 - 38, 0), 24) + Math.min(Math.max(er2 - 62, 0), 28));   // (the treads tilt seaward)
    // spurs and grooves
    const inGroove = smooth(0.42, 0.16, g) * smooth(reach, reach - 10, e);
    const depthG = 2 + 3 * smooth(reach - 6, 0, e);
    y += 0.7 * smooth(0.5, 1, g) * smooth(reach, reach - 15, e) * smooth(0, 3, e);
    y -= depthG * inGroove;
    // channels on through the terraces to the flat: narrower, 1.5 to 2 m down, sand
    const ch = channel ? smooth(0.34, 0.12, g) * smooth(reach - 12, reach, e) * smooth(118, 100, e) : 0;
    y -= (1.4 + 0.6 * fbm(x * 0.06, 57, z * 0.06, 2)) * ch;
    y += 0.5 * fbm(x * 0.05, 5, z * 0.05, 3) * smooth(20, 60, e);               // the flat's slow swells
    const lag = smooth(125, 175, e);                                            // the lagoon beyond: sand sloping down
    y += (D.lagoon - D.flat) * lag + 1.4 * fbm(x * 0.012, 7, z * 0.012, 3) * lag;
    // (sand only on the grooves' and channels' floors: their walls are reef)
    const floor = smooth(0.3, 0.12, g) * smooth(reach, reach - 10, e), chFloor = channel ? smooth(0.24, 0.08, g) * smooth(reach - 12, reach, e) * smooth(118, 100, e) : 0;
    return { y, groove: Math.max(floor, chFloor) };
  };
  const plain = reef(e);
  // the corner: a plateau at 14 to 16 m between the lip and a reef step 48 m in, rising a little inward, rubble and heads on it
  const PW = 48, SW = 16;
  let yc: number;
  if (e < PW) yc = D.plateau + 1.6 * smooth(0, PW, e) + 0.6 * fbm(x * 0.08, 9, z * 0.08, 3) - 0.6 * (1 - smooth(0, 3, e));
  else if (e < PW + SW) yc = D.plateau + 1.6 + (reef(0).y - D.plateau - 1.6) * smooth(PW, PW + SW, e) + 1.2 * fbm(x * 0.15, 11, z * 0.15, 2) * smooth(PW, PW + 6, e) * smooth(PW + SW, PW + SW - 6, e);
  else yc = reef(e - PW - SW).y;
  let y = plain.y + (yc - plain.y) * cw;
  let sand = Math.max(plain.groove * (1 - cw), 0);
  // sand patches on the flat and the plateau, rubble fields by the step and on the plateau
  const [c1, c2] = cellular(x * 0.035, 1, z * 0.035);
  const patch = smooth(0.42, 0.22, c1) * smooth(18, 40, e);
  sand = Math.max(sand, patch * (1 - 0.6 * cw), smooth(125, 160, e));
  y -= 0.35 * patch * (1 - cw);
  const rubble = cw * smooth(0.35, 0.7, noise(x * 0.06, 2, z * 0.06)) * (1 - smooth(PW + SW, PW + SW + 10, e));
  // bommies: coral heads and pinnacles rising from sand, a ring of sand round each; few on the fore-reef, more on the
  // terraces, patch reefs in the lagoon, tall pinnacles on the corner's plateau (one per 11 m cell at most, jittered)
  let bom = 0;
  if (e > 4) {
    const C = 11, gx = Math.floor(x / C), gz = Math.floor(z / C);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const id = (gx + dx) * 131.7 + (gz + dz) * 977.3 + 0.5, plat = cw > 0.5 && e < PW;
      const dens = plat ? 0.45 : e < 35 ? 0.1 : e < 125 ? 0.3 : 0.45;
      if (randf(id) > dens) continue;
      const bx = (gx + dx + 0.2 + 0.6 * randf(id + 0.1)) * C, bz = (gz + dz + 0.2 + 0.6 * randf(id + 0.2)) * C;
      const rb = (plat ? 1.6 : 1.3) + 2.6 * randf(id + 0.3), hb = (plat ? 2.5 : 1.2) + (plat ? 4 : 2.6) * randf(id + 0.4), r = Math.hypot(x - bx, z - bz);
      sand = Math.max(sand, smooth(rb * 2.3, rb * 1.2, r) * (1 - smooth(rb * 1.05, rb * 0.85, r)) * 0.9);
      if (r < rb) { const s = r / rb, lump = 0.25 * fbm(x * 0.5, id, z * 0.5, 2); const top = Math.min(hb * Math.pow(Math.max(0, 1 - Math.pow(s, 3.2)), 0.42) + lump * (1 - s), -1.0 - y); if (top > bom) bom = top; }   // (never nearer the surface than a metre)
    }
  }
  if (bom > 0) { y += bom; sand *= 1 - smooth(0.05, 0.4, bom); }
  // fine relief: limestone lumps on rock, ripples come from the texture on sand
  y += (0.35 * fbm(x * 0.4, 13, z * 0.4, 3) + 0.15 * fbm(x * 1.3, 17, z * 1.3, 2)) * (1 - sand) * (1 - smooth(130, 160, e));
  // the islands' feet: each stands on a shelf of its own rock and fallen blocks, a fringing reef round it
  for (const isl of Q.islands) {
    const [ix, iz, ir] = isl, r = Math.hypot(x - ix, z - iz);
    if (r > ir * 2.2 + 30) continue;
    const shelf = smooth(ir * 1.6 + 22, ir * 1.05 + 6, r), top = -1.3 - 0.4 * fbm(x * 0.1, 19, z * 0.1, 2);
    y = y + (Math.max(y, top) - y) * shelf;
    // fallen blocks round the foot
    const a = Math.atan2(z - iz, x - ix), k = Math.floor((a + Math.PI) / (2 * Math.PI) * 40), id = isl[4] * 100 + k;
    const ba = -Math.PI + (k + 0.5) / 40 * 2 * Math.PI, br = ir * 1.08 + 3 + 7 * randf(id), bx = ix + Math.cos(ba) * br, bz = iz + Math.sin(ba) * br, bs = 1.2 + 2.4 * randf(id + 0.5);
    const bd = Math.hypot(x - bx, z - bz) / bs;
    if (bd < 1 && randf(id + 0.25) < 0.7) y = Math.max(y, top + bs * 0.7 * Math.sqrt(1 - bd * bd));
    sand *= smooth(ir * 1.02, ir * 1.5, r) * 0.5 + 0.5 * smooth(ir * 1.3, ir * 1.9, r);
  }
  // past the lip: a sheer drop (the curtain hangs in front of it) to the deep floor and its talus
  const lip = y;
  if (d > 0) {
    const deep = D.deep - 0.1 * d + 3 * fbm(x * 0.02, 23, z * 0.02, 3) + 6 * smooth(40, 2, d);
    y = lip + (deep - lip) * smooth(0, 0.6, d);
    sand = smooth(10, 40, d);
  }
  const zone = d > 0 ? 4 : e > 140 ? 0 : cw > 0.5 && e < PW ? 3 : cw > 0.5 && e < PW + SW ? 5 : e < 30 ? 2 : 1;
  return { y, sand: Math.min(1, Math.max(0, sand)), rubble, zone, cw };
}

// ---- the curtain: the wall's face from the lip down to the deep, its offset out from the lip line (m) by depth and along it
export function wallOffset(along: number, y: number, lip: number, h: any) {
  const { fbm, smooth, noise, cellular } = h;
  const down = lip - y;
  let o = 1.6 * smooth(0, 1.8, down);                                     // the lip rounds over
  o += 0.1 * down;                                                        // the face leans out a little with depth
  // ledges and the overhangs under them: every 7 to 12 m a shelf steps out, the face below it set back
  const per = 9 + 3 * fbm(along * 0.01, 31, 0, 2), ph = (down + 6 * fbm(along * 0.015, 37, 0, 2) + 400) / per, fr = ph % 1;
  const ledge = 2.4 * (smooth(0.62, 0.9, fr) - smooth(0.9, 0.99, fr)) * smooth(0.35, 0.7, noise(along * 0.03, Math.floor(ph), 1));
  o += ledge;
  // buttresses every 20 to 30 m standing 3 to 7 m out from the face, from just under the lip to 30 to 60 m down, with gullies
  // set back between them; then fluting and a few deep cracks
  const bp = 24 + 6 * fbm(along * 0.003, 61, 0, 2), bu = (along + 6 * fbm(along * 0.01, 63, down * 0.015, 2)) / bp + 100, bk = Math.floor(bu), bf = Math.abs(bu - bk - 0.5);
  const bw = 0.15 + 0.1 * noise(bk * 1.7, 65, 0) ** 2, bot = 30 + 30 * Math.abs(noise(bk * 2.9, 67, 0));
  o += (3 + 4 * Math.abs(noise(bk * 2.3, 69, 0))) * smooth(bw, bw * 0.35, bf) * smooth(1.5, 7, down) * smooth(bot, bot - 18, down);
  o -= 1.3 * smooth(0.3, 0.5, bf) * smooth(3, 9, down);
  o += 2.0 * fbm(along * 0.06, 41, down * 0.02, 3) + 0.5 * fbm(along * 0.35, 43, down * 0.12, 3) + 0.18 * fbm(along * 2.2, 47, down * 0.6, 2);
  const [cd] = cellular(along * 0.08, 3, down * 0.01);
  o -= 2.4 * smooth(0.18, 0.04, cd) * smooth(4, 10, down);
  // the foot: the talus where it meets the deep floor
  o += Math.max(0, down - (lip - (-82))) * 1.8;
  return Math.max(o, 0.7 * smooth(0, 1.2, down));
}

const edgeCode = ({ params: { EDGE }, spline }: any) => {
  const pts = spline(EDGE.map(([x, z]: number[]) => [x, 0, z]), 1.0), P: number[] = [], along: number[] = [], tx: number[] = [], tz: number[] = [];
  let s = 0;
  pts.forEach((p: number[], i: number) => {
    if (i > 0) s += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    P.push(p[0], 0, p[2]); along.push(s); tx.push((b[0] - a[0]) / L); tz.push((b[2] - a[2]) / L);
  });
  return { P, attribs: { along, tx, tz }, polys: [pts.map((_: any, i: number) => i)], closed: false };
};


const bottomCode = ({ n, x, z, height, sand, rubble, zone, along: alongL, edge, input, params, noise, fbm, smooth, randf, cellular }: any) => {
  const q = input(1), corner = q.nearest(params.CORNER.x, 0, params.CORNER.z).at('along'), h = { noise, fbm, smooth, randf, cellular };
  const bottom = new Function('return ' + params.bottomSrc)(), Q = { DEPTH: params.DEPTH, reach: params.CORNER.reach, islands: params.islands };
  for (let i = 0; i < n; i++) {
    const nn = q.nearest(x[i], 0, z[i]), tx = nn.at('tx'), tz = nn.at('tz'), side = tx * (z[i] - nn.z) - tz * (x[i] - nn.x), d = side >= 0 ? nn.dist : -nn.dist, al = nn.at('along');
    const b = bottom(x[i], z[i], d, al, corner, h, Q);
    height[i] = b.y; sand[i] = b.sand; rubble[i] = b.rubble; zone[i] = b.zone; alongL[i] = al; edge[i] = d;
  }
};

const curtainCode = ({ input, params, noise, fbm, smooth, randf, cellular, detail }: any) => {
  const q = input(1), h = { noise, fbm, smooth, randf, cellular };
  const bottom = new Function('return ' + params.bottomSrc)(), offset = new Function('return ' + params.wallSrc)();
  const Q = { DEPTH: params.DEPTH, reach: params.CORNER.reach, islands: params.islands }, corner = q.nearest(params.CORNER.x, 0, params.CORNER.z).at('along');
  const E = q.geo, EP = E.P, A = E.points.data('along'), TX = E.points.data('tx'), TZ = E.points.data('tz'), B = params.INNER;
  const P: number[] = [], polys: number[][] = [], depthA: number[] = [], alongA: number[] = [], lipA: number[] = [], cavity: number[] = [];
  // columns every half metre along the edge where it lies inside the fine patch
  const cols: number[][] = [];
  for (let i = 0; i < E.pointCount; i++) for (let s = 0; s < 2; s++) {
    if (i + 1 >= E.pointCount && s) continue;
    const t = s * 0.5, j = Math.min(i + 1, E.pointCount - 1), ex = EP[i * 3] + (EP[j * 3] - EP[i * 3]) * t, ez = EP[i * 3 + 2] + (EP[j * 3 + 2] - EP[i * 3 + 2]) * t;
    if (ex < B.x0 + 1 || ex > B.x1 - 1 || ez < B.z0 + 1 || ez > B.z1 - 1) continue;
    const al = A[i] + (A[j] - A[i]) * t, tx = TX[i] + (TX[j] - TX[i]) * t, tz = TZ[i] + (TZ[j] - TZ[i]) * t, tl = Math.hypot(tx, tz) || 1;
    cols.push([ex, ez, al, -tz / tl, tx / tl]);   // seaward normal: right of the way along
  }
  const ROWS = params.rows, bottomY = params.bottomY;
  let minOff = Infinity, maxOff = 0;
  for (const [ex, ez, al, nx, nz] of cols) {
    const lip = bottom(ex - nx * 0.02, ez - nz * 0.02, -0.02, al, corner, h, Q).y;
    for (let r = 0; r < ROWS; r++) {
      const f = r / (ROWS - 1), y = lip + (bottomY - lip) * (f < 0.06 ? f * f / 0.12 : f - 0.03);   // rows closer under the lip
      const o = offset(al, y, lip, h);
      if (lip - y > 1.5) { minOff = Math.min(minOff, o); maxOff = Math.max(maxOff, o); }
      P.push(ex + nx * o, y, ez + nz * o); depthA.push(lip - y); alongA.push(al); lipA.push(lip);
      // how recessed: the face round about stands further out (cracks, gullies, the backs of overhangs)
      let round = 0; for (const [da, dy] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [3, 2], [-3, -2]]) round += offset(al + da, y + dy, lip, h) / 6;
      cavity.push(Math.min(1, Math.max(0, (round - o) / 1.2)));
    }
  }
  for (let c = 0; c + 1 < cols.length; c++) {
    if (Math.abs(cols[c + 1][2] - cols[c][2]) > 1.5) continue;   // (a gap where the edge leaves the patch and comes back)
    for (let r = 0; r + 1 < ROWS; r++) { const a = c * ROWS + r, b = (c + 1) * ROWS + r; polys.push([a, a + 1, b + 1, b]); }
  }
  detail.curtain = { columns: cols.length, rows: ROWS, minOffsetBelowLip: minOff, maxOffset: maxOff };
  return { P, polys, attribs: { depth: depthA, along: alongA, lip: lipA, cavity } };
};

// ---- rock the height field cannot fold: coral heads undercut into mushrooms on the terraces and the plateau, and arches of
// reef rock bridging the grooves (swim-throughs, 3 m and more clear under them). Each a closed surface (the sdf tells inside
// from out), with its normal at every point (where life settles: tops, sides, the shade under the caps).
const rocksCode = ({ input, params, noise, fbm, smooth, randf, cellular, detail }: any) => {
  const q = input(1), h = { noise, fbm, smooth, randf, cellular }, bottom = new Function('return ' + params.bottomSrc)();
  const Q = { DEPTH: params.DEPTH, reach: params.CORNER.reach, islands: params.islands }, corner = q.nearest(params.CORNER.x, 0, params.CORNER.z).at('along');
  const ground = (x: number, z: number) => { const nn = q.nearest(x, 0, z), tx = nn.at('tx'), tz = nn.at('tz'), side = tx * (z - nn.z) - tz * (x - nn.x), d = side >= 0 ? nn.dist : -nn.dist; return { y: bottom(x, z, d, nn.at('along'), corner, h, Q).y, tx, tz }; };
  // the bottom as it was made and is drawn (the terrain field, bilinear between its cells' centres): this node's noise is seeded
  // apart from the bottom's, so the formula above is not quite the bottom there; feet are bedded and checked against this
  const T = input(2).geo.fields.get('terrain'), TH = T.layer('height'), [TX, TZ] = T.dims, tdx = T.dx;
  const drawn = (x: number, z: number) => { const fx = Math.min(Math.max((x - T.origin[0]) / tdx - 0.5, 0), TX - 1.001), fz = Math.min(Math.max((z - T.origin[2]) / tdx - 0.5, 0), TZ - 1.001), i = Math.floor(fx), k = Math.floor(fz), u = fx - i, w = fz - k; return (TH[k * TX + i] * (1 - u) + TH[k * TX + i + 1] * u) * (1 - w) + (TH[(k + 1) * TX + i] * (1 - u) + TH[(k + 1) * TX + i + 1] * u) * w; };
  const P: number[] = [], polys: number[][] = [], kind: number[] = [];
  // a grid of rings (rows x C, the last row joined to the first round), capped at both ends with a fan
  const tube = (rings: number[][][], k: number, capA: number[], capB: number[]) => {
    const R = rings.length, C = rings[0].length, b = P.length / 3;
    for (const ring of rings) for (const p of ring) { P.push(...p); kind.push(k); }
    for (let r = 0; r + 1 < R; r++) for (let c = 0; c < C; c++) { const a = b + r * C + c, a2 = b + r * C + (c + 1) % C; polys.push([a, a2, a2 + C, a + C]); }
    const ca = P.length / 3; P.push(...capA); kind.push(k); const cb = P.length / 3; P.push(...capB); kind.push(k);
    for (let c = 0; c < C; c++) { polys.push([b + (c + 1) % C, b + c, ca]); polys.push([b + (R - 1) * C + c, b + (R - 1) * C + (c + 1) % C, cb]); }
    // (wound to face out: the side faces' normals checked against their ring's middle, all turned over if they face in)
    let out = 0; const p0 = polys.length - 2 * C - (R - 1) * C;
    for (let i = p0; i < p0 + (R - 1) * C; i++) {
      const f = polys[i], r = Math.floor((f[0] - b) / C), m = [0, 0, 0]; for (let c = 0; c < C; c++) for (let q = 0; q < 3; q++) m[q] += P[(b + r * C + c) * 3 + q] / C;
      const e1 = [0, 1, 2].map(q => P[f[1] * 3 + q] - P[f[0] * 3 + q]), e2 = [0, 1, 2].map(q => P[f[3] * 3 + q] - P[f[0] * 3 + q]), fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      out += fn[0] * (P[f[0] * 3] - m[0]) + fn[1] * (P[f[0] * 3 + 1] - m[1]) + fn[2] * (P[f[0] * 3 + 2] - m[2]);
    }
    if (out < 0) for (let i = p0; i < polys.length; i++) polys[i].reverse();
  };
  let mushrooms = 0, arches = 0, minClear = Infinity, footGap = -Infinity;
  const feet: number[][] = [], footings: { rows: number[][][], x: number, z: number }[] = [];
  // mushrooms: a stem half the cap's width, flaring to the cap two thirds of the way up, a lumpy dome on top. Where the ground
  // falls away under one (a head on a slope or at a terrace's edge), a footing below its foot carries it on down into the
  // bottom, spreading as it meets it: no gap under any side. (The footings are added after every other piece, kind 2, so the
  // pieces' own points and everything placed on them are as they were.)
  for (let [x, z, R, H, seed] of params.mushrooms) {
    const gy = ground(x, z).y, y0 = gy - 0.6, C = 40, rows: number[][][] = [];
    H = Math.min(H, -1.2 - gy);   // (its top a metre and more under the surface)
    const radiusAt = (t: number, cs: number, sn: number, th: number) => {
      let rr = R * (1 + 0.2 * fbm(cs * 1.1 + seed, sn * 1.1, t * 1.5, 3)) * (0.5 + 0.5 * smooth(0.42, 0.74, t) + 0.08 * smooth(0.3, 0, t));
      if (t > 0.78) rr *= Math.sqrt(Math.max(0, 1 - ((t - 0.78) / 0.22) ** 2));
      return rr + R * 0.1 * fbm(th * 3, t * 5, seed + 5, 2) * (t < 0.97 ? 1 : 0);
    };
    for (let r = 0; r <= 30; r++) {
      const t = r / 30, ring: number[][] = [];
      for (let c = 0; c < C; c++) { const th = c / C * 2 * Math.PI, cs = Math.cos(th), sn = Math.sin(th), rr = radiusAt(t, cs, sn, th); ring.push([x + cs * Math.max(rr, 0.05), y0 + t * (H + 0.6), z + sn * Math.max(rr, 0.05)]); }
      rows.push(ring);
    }
    // (wound so the faces look out: rows go up, the ring round anticlockwise seen from above)
    tube(rows, 0, [x, y0, z], [x, y0 + H + 0.6, z]);
    mushrooms++;
    // the lowest ground under its foot and a little wider (as drawn), and the footing down to 0.4 m under it, flaring a third
    let low = Infinity;
    for (const p of rows[0]) for (const k of [0, 0.5, 1]) { const qx = x + (p[0] - x) * 1.35 * k, qz = z + (p[2] - z) * 1.35 * k; low = Math.min(low, drawn(qx, qz), ground(qx, qz).y); }
    const foot = low - 0.4;
    if (foot >= y0 - 0.02) { feet.push([x, z, +rows[0].reduce((m, p) => Math.max(m, p[1] - drawn(p[0], p[2])), -Infinity).toFixed(3)]); continue; }
    const steps = Math.max(1, Math.ceil((y0 - foot) / 0.25)), frows: number[][][] = [];
    for (let r = steps; r >= 0; r--) { const f = r / steps; frows.push(rows[0].map(p => [x + (p[0] - x) * (1 + 0.35 * f * f), y0 - (y0 - foot) * f, z + (p[2] - z) * (1 + 0.35 * f * f)])); }
    footings.push({ rows: frows, x, z });
  }
  // arches: across a groove near the point given, its feet in the spurs either side, clear under it by 3 m or more
  for (const [x, z, seed] of params.arches) {
    const g0 = ground(x, z), T = [g0.tx, g0.tz], n = [-g0.tz, g0.tx];
    // the groove's floor: the lowest point within 8 m along the edge
    let best = Infinity, cx = x, cz = z;
    for (let s = -8; s <= 8; s += 0.25) { const y = ground(x + T[0] * s, z + T[1] * s).y; if (y < best) { best = y; cx = x + T[0] * s; cz = z + T[1] * s; } }
    // its half-width: out to where the bottom is most of the way up the spur, either side
    let top = -Infinity; const side = (sg: number) => { let w = 0.5; for (; w < 10; w += 0.25) { const y = ground(cx + T[0] * w * sg, cz + T[1] * w * sg).y; top = Math.max(top, y); if (y > best + 3.2) break; } return w; };
    const wl = side(-1), wr = side(1), depth = top - best;
    if (depth < 3.5) continue;
    const rise = depth + 0.4, a = 1.3, b = 0.8, NS = 44, C = 18, rows: number[][][] = [];
    for (let i = 0; i <= NS; i++) {
      const t = -1.25 + 2.5 * i / NS, half = t < 0 ? wl + 1.6 : wr + 1.6, along = t * half;
      const lift = rise * Math.pow(Math.max(0, 1 - Math.min(1, t * t)), 0.6) - Math.max(0, Math.abs(t) - 1) * 4;
      const c0 = [cx + T[0] * along, best + lift, cz + T[1] * along];
      // the curve's direction here (finite difference), the section's frame: the groove's way (n) and the normal in the arch's plane
      const t2 = t + 0.01, half2 = t2 < 0 ? wl + 1.6 : wr + 1.6, lift2 = rise * Math.pow(Math.max(0, 1 - Math.min(1, t2 * t2)), 0.6) - Math.max(0, Math.abs(t2) - 1) * 4;
      const d = [T[0] * (t2 * half2 - along), lift2 - lift, T[1] * (t2 * half2 - along)], dl = Math.hypot(...d) || 1, tau = d.map(v => v / dl);
      const N = [n[0], 0, n[1]], V = [tau[1] * N[2] - tau[2] * N[1], tau[2] * N[0] - tau[0] * N[2], tau[0] * N[1] - tau[1] * N[0]];
      const ring: number[][] = [];
      for (let c = 0; c < C; c++) {
        const th = c / C * 2 * Math.PI, k = 1 + 0.22 * fbm(Math.cos(th) + seed, Math.sin(th), t * 2.5, 3);
        const u = Math.cos(th) * a * k, v = Math.sin(th) * b * k * (1 + 0.25 * (1 - Math.abs(t)));
        ring.push([c0[0] + N[0] * u + V[0] * v, c0[1] + N[1] * u + V[1] * v, c0[2] + N[2] * u + V[2] * v]);
      }
      rows.push(ring);
    }
    tube(rows, 1, [cx - T[0] * (wl + 1.6) * 1.25, best - 1, cz - T[1] * (wl + 1.6) * 1.25], [cx + T[0] * (wr + 1.6) * 1.25, best - 1, cz + T[1] * (wr + 1.6) * 1.25]);
    // (its feet: both end rings within the spurs, under the ground)
    const endGap = Math.max(...[rows[0], rows[rows.length - 1]].flat().map(p => p[1] - drawn(p[0], p[2])));
    footGap = Math.max(footGap, endGap); feet.push([x, z, +endGap.toFixed(3)]);
    minClear = Math.min(minClear, rise - b * 1.5 - 0.3);
    arches++;
  }
  // the footings, after every other piece (kind 2: life does not settle on them, and the pieces' own points keep their order)
  for (const { rows: fr, x, z } of footings) {
    tube(fr, 2, [x, fr[0][0][1], z], [x, fr[fr.length - 1][0][1], z]);
    const gap = fr[0].reduce((m, p) => Math.max(m, p[1] - drawn(p[0], p[2])), -Infinity); feet.push([x, z, +gap.toFixed(3)]);
  }
  for (const f of feet) footGap = Math.max(footGap, f[2]);
  // normals by the faces round each point (for where life settles)
  const nr = new Float32Array(P.length);
  for (const f of polys) { const [a, b, c] = f, e1 = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), e2 = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]); const fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; for (const v of f) for (let k = 0; k < 3; k++) nr[v * 3 + k] += fn[k]; }
  for (let i = 0; i < nr.length; i += 3) { const l = Math.hypot(nr[i], nr[i + 1], nr[i + 2]) || 1; nr[i] /= l; nr[i + 1] /= l; nr[i + 2] /= l; }
  detail.rocks = { mushrooms, arches, minClear, footGap, feet };
  return { P, polys, attribs: { kind, nrm: { type: 'f32x3', data: Array.from(nr) } } };
};

// an island: radius by angle and height (a surface of revolution with a ragged plan), elongated its own way, its sides
// bulging and receding as they rise; the tidal notch cut deep round it at the waterline under a sharp-roofed lip; the cap
// bulging out over it; steep sides, then the top (made lumpy by islandLift). Karst: irregular grooves and pits, no stripes.
export function islandRadius(th: number, y: number, R: number, H: number, seed: number, h: any) {
  const { fbm, smooth, noise, cellular } = h, c = Math.cos(th), s = Math.sin(th);
  const ell = 1 + 0.22 * Math.sin(2 * (th - seed * 1.7)) + 0.08 * Math.sin(3 * th + seed * 2.3);
  let r = R * ell * (1 + 0.3 * fbm(c * 0.9 + seed, s * 0.9, seed * 0.37, 3) + 0.05 * Math.sin(5 * th + seed * 2.1));
  r *= 1 + 0.13 * fbm(c * 1.4 + seed * 2, s * 1.4, y * 0.07 + seed, 3);   // sides bulging and receding with height
  const foot = 1 + 0.04 * Math.max(0, -1 - y);
  // the notch: a slot 1.2 to 2 m high at the tide line, up to 4.5 m deep, its roof sharp
  const nd = Math.min(4.5, 0.12 * R + 1.2, 0.45 * R) * (0.7 + 0.6 * Math.abs(noise(th * 2.5, seed, 0.5)));
  const notch = nd * smooth(-0.9, -0.35, y) * (1 - smooth(1.05, 1.5 + 0.4 * Math.abs(noise(th * 4, seed + 1, 0)), y));
  const bulge = R * 0.08 * smooth(1.5, 4.5, y) * (1 - 0.25 * smooth(H * 0.3, H * 0.7, y)) + R * 0.05 * fbm(th * 1.5, y * 0.05, seed + 7, 2);
  // steep sides most of the way up, then a blunt crown (a superellipse)
  const ys = H * 0.6, dome = y > ys ? Math.pow(Math.max(0, 1 - Math.pow((y - ys) / (H - ys), 2.4)), 1 / 2.4) : 1;
  r = r * foot * (1 + bulge / R) * dome - notch * dome;
  // karst: grooves down the sides of irregular width and depth, pits, sharp-edged pinnacles round the waterline
  const ang = th * r;
  r += 0.55 * fbm(ang * 0.22, y * 0.045, seed + 11, 3) * smooth(2, 5, y);
  r += 0.28 * fbm(ang * 0.8, y * 0.35, seed + 13, 2) + 0.1 * fbm(ang * 2.6, y * 1.2, seed + 17, 2);
  const [cd] = cellular(ang * 0.9, y * 0.9, seed);
  r -= 0.3 * smooth(0.25, 0.05, cd) * smooth(-1.2, -0.3, y) * smooth(3.0, 1.6, y);
  return Math.max(r, 0);
}
// the top made uneven: lumps and hollows over the dome (the higher up, the more)
export function islandLift(x: number, z: number, y: number, H: number, seed: number, h: any) {
  const { fbm, smooth } = h, w = smooth(H * 0.55, H, y);
  return w * (H * 0.12 * fbm(x * 0.035 + seed, seed * 0.7, z * 0.035, 3) + H * 0.04 * fbm(x * 0.14, seed + 3, z * 0.14, 2));
}

const islandCode = ({ params, noise, fbm, smooth, randf, cellular, detail }: any) => {
  const h = { noise, fbm, smooth, randf, cellular }, radius = new Function('return ' + params.islandSrc)(), lift = new Function('return ' + params.liftSrc)();
  const P: number[] = [], polys: number[][] = [], kind: number[] = [], isl: number[] = [], shade: number[] = [];
  const list = params.list;
  let notchDepth = 0, overhang = 0;
  list.forEach(([cx, cz, R, H, seed]: number[], q: number) => {
    const near = q === 0 || R > 12, C = near ? (q === 0 ? 320 : 160) : 96, dy = q === 0 ? 0.3 : near ? 0.6 : 1.2, y0 = -7;
    const rows = Math.ceil((H - y0) / dy) + 1, base = P.length / 3;
    for (let r = 0; r < rows; r++) {
      const y = Math.min(H, y0 + r * dy);
      for (let c = 0; c < C; c++) {
        const th = c / C * 2 * Math.PI, rr = radius(th, y, R, H, seed, h);
        const px = cx + Math.cos(th) * rr, pz = cz + Math.sin(th) * rr;
        P.push(px, y + lift(px, pz, y, H, seed, h), pz);
        // how overhung this point is: rock above it standing further out (the notch under the cap, the cap's underside)
        let over = 0; for (const up of [0.6, 1.5, 3, 5]) over = Math.max(over, radius(th, y + up, R, H, seed, h) - rr - up * 0.15);
        shade.push(1 - Math.min(1, Math.max(0, over / 1.6)) * 0.85);
        kind.push(y < -0.7 ? 0 : y < 2.6 ? 1 : y < H * 0.5 ? 2 : 3); isl.push(q);
      }
    }
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c < C; c++) { const a = base + r * C + c, b = base + r * C + (c + 1) % C; polys.push([a, a + C, b + C, b]); }   // (wound to face out)
    // the bottom, closed (so the island is a solid the sdf can tell inside from out)
    const foot = P.length / 3; P.push(cx, y0, cz); kind.push(0); isl.push(q); shade.push(0.3);
    for (let c = 0; c < C; c++) { const a = base + c, b = base + (c + 1) % C; polys.push([a, b, foot]); }
    // the top: an apex
    const apex = P.length / 3; P.push(cx, H + 0.2 + lift(cx, cz, H, H, seed, h), cz); kind.push(3); isl.push(q); shade.push(1);
    for (let c = 0; c < C; c++) { const a = base + (rows - 1) * C + c, b = base + (rows - 1) * C + (c + 1) % C; polys.push([b, a, apex]); }
    if (q === 0) {
      // the notch measured: radius at its deepest against just above the water and on the cap's overhang (mean round)
      let rn = 0, rw = 0, ro = 0; for (let c = 0; c < 64; c++) { const th = c / 64 * 2 * Math.PI; rn += radius(th, 0.45, R, H, seed, h) / 64; rw += radius(th, -1.5, R, H, seed, h) / 64; ro += radius(th, 4, R, H, seed, h) / 64; }
      notchDepth = rw - rn; overhang = ro - rn;
    }
  });
  detail.islands = { count: list.length, notchDepth, overhang };
  return { P, polys, attribs: { kind, island: isl, shade } };
};

// the notch region's box: centred on the island's waterline along its angle (found from the mean radius and the notch depth:
// the bake checks the box holds both rock and sea), axis-aligned, from the shelf to above the waves
export function notchRegion() {
  const N = P.NOTCH, I0 = P.ISLAND, c = [Math.cos(N.theta), Math.sin(N.theta)];
  // (the island's radius there is not known before the bake: the box covers 0.4 to 1.15 of its planned radius along the
  // angle, which holds the waterline wherever the ragged plan puts it; the page finds it from the probe)
  const a = [I0.x + c[0] * I0.r * 0.4, I0.z + c[1] * I0.r * 0.4], b = [I0.x + c[0] * I0.r * 1.15, I0.z + c[1] * I0.r * 1.15], w = 3;
  return { min: [Math.min(a[0], b[0]) - w, -1.4, Math.min(a[1], b[1]) - w] as [number, number, number], max: [Math.max(a[0], b[0]) + w, -1.4 + N.size[1], Math.max(a[1], b[1]) + w] as [number, number, number], dx: N.dx };
}

export function buildReef(g: any) { return g.once('reef', () => {
  const islands = [[P.ISLAND.x, P.ISLAND.z, P.ISLAND.r, P.ISLAND.height, P.ISLAND.seed], ...P.ISLANDS];
  const common = { DEPTH: P.DEPTH, CORNER: P.CORNER, islands, bottomSrc: bottomAt.toString() };
  const edge = g.generate('edge', { params: { EDGE: P.EDGE }, code: edgeCode });
  const I = P.INNER, isz = [I.x1 - I.x0, I.z1 - I.z0], ic = [(I.x0 + I.x1) / 2, (I.z0 + I.z1) / 2];
  const layers = ['height', 'sand', 'rubble', 'zone', 'along', 'edge'];
  const inner = g.fieldwrangle('bottom', [g.heightfield('bottom_cells', { size: isz, center: ic, dx: I.dx, layers: { height: 0 } }), edge], { writes: layers, params: common, seed: 5, code: bottomCode });
  const O = P.OUTER;
  const outer = g.fieldwrangle('apron', [g.heightfield('apron_cells', { size: [O.size, O.size], center: O.center, dx: O.dx, layers: { height: 0 } }), edge], { writes: layers, params: common, seed: 5, code: bottomCode });
  const curtain = g.generate('wall', [edge], { params: { ...common, wallSrc: wallOffset.toString(), INNER: P.INNER, rows: 240, bottomY: -92 }, seed: 5, code: curtainCode });
  const isl = g.generate('islands', { params: { list: islands, islandSrc: islandRadius.toString(), liftSrc: islandLift.toString() }, seed: 9, code: islandCode });
  const rocks = g.generate('rocks', [edge, inner], { params: { ...common, mushrooms: P.MUSHROOMS, arches: P.ARCHES }, seed: 11, code: rocksCode });
  // the notch's own fine distance field (the rock and the shelf under it), for the waves simulated there
  const N = P.NOTCH;
  const notchBox = notchRegion();
  const notchSdf = g.sdf('notch_sdf', [inner, isl], { dx: N.dx, box: [notchBox.min, notchBox.max], sign: ['height', 'parity'] });
  // where along the notch's angle its back wall (in the slot) and its lip stand: radii from the island's centre
  const notchProbe = g.generate('notch_probe', { params: { islandSrc: islandRadius.toString(), I: [P.ISLAND.r, P.ISLAND.height, P.ISLAND.seed], theta: N.theta }, code: ({ params, noise, fbm, smooth, randf, cellular, detail }: any) => {
    const radius = new Function('return ' + params.islandSrc)(), h = { noise, fbm, smooth, randf, cellular }, [R, H, seed] = params.I;
    detail.notch = { back: radius(params.theta, 0.3, R, H, seed, h), lip: radius(params.theta, 1.9, R, H, seed, h), foot: radius(params.theta, -1.0, R, H, seed, h) };
    return { P: [] };
  } });
  const S = P.SDFBOX;
  const sdf = g.sdf('reef_sdf', [inner, curtain, isl, rocks], { dx: S.dx, box: [S.min, S.max], sign: ['height', 'normals', 'parity', 'parity'] });
  return { edge, inner, outer, curtain, islands: isl, rocks, sdf, notchSdf, notchBox, notchProbe };
}); }

export default graph('rock-island-reef', g => {
  const r = buildReef(g);
  g.output(r.inner, r.outer, r.curtain, r.islands, r.sdf);
  g.assert('bottom_depths', r.inner, { expect: ['fields.terrain.layers.height.min < -85', 'fields.terrain.layers.height.max > -1.6', 'fields.terrain.layers.sand.mean > 0.15'], values: ['fields.terrain.layers.height.min', 'fields.terrain.layers.height.max', 'fields.terrain.layers.sand.mean'] });
  // the reef flat south of the island, the crest, the corner's plateau, the lagoon, off the wall
  const probe = g.sample('depths', r.inner, { positions: [[-30, 0], [-40, 50], [95, 40], [-90, -135], [-40, 90]], layers: ['height', 'zone'] });
  g.assert('zones_where_they_belong', probe, { expect: ['point.height.max < 0'], values: ['point.height', 'point.zone'] });
  const flat = g.sample('flat_probe', r.inner, { positions: [[-30, 0]], layers: ['height'] }), crest = g.sample('crest_probe', r.inner, { positions: [[-40, 50]], layers: ['height'] });
  const plateau = g.sample('plateau_probe', r.inner, { positions: [[92, 52]], layers: ['height'] }), lagoon = g.sample('lagoon_probe', r.inner, { positions: [[-90, -140]], layers: ['height'] }), deep = g.sample('deep_probe', r.inner, { positions: [[-40, 95]], layers: ['height'] });
  g.assert('reef_flat_in_sunlight', flat, { expect: 'within(point.height.mean, -2.2, 1.2)', values: ['point.height.mean'] });
  g.assert('crest', crest, { expect: 'within(point.height.mean, -5.5, 3)', values: ['point.height.mean'] });
  // spurs and grooves across the fore-reef: 3 m and more between the spurs' crowns and the grooves' floors along a line 15 m in
  const across = g.sample('across_the_grooves', r.inner, { positions: Array.from({ length: 81 }, (_, i) => [-60 + i * 0.5, 50]), layers: ['height', 'sand'] });
  g.assert('spurs_and_grooves', across, { expect: ['point.height.max - point.height.min > 3', 'point.sand.max > 0.8'], values: ['point.height.min', 'point.height.max'] });
  g.assert('rock_pieces', r.rocks, { expect: ['detail.rocks.mushrooms >= 6', 'detail.rocks.arches >= 3', 'detail.rocks.minClear > 2.5'], values: ['detail.rocks'] });
  // every rock piece meets the bottom: the lowest ring of each (a mushroom's foot, an arch's two ends) under the ground all
  // round it, so none stands off it with a gap beneath
  g.assert('rock_pieces_meet_the_ground', r.rocks, { expect: 'detail.rocks.footGap < -0.05', values: ['detail.rocks.footGap', 'detail.rocks.feet'] });
  g.assert('plateau_at_the_corner', plateau, { expect: 'within(point.height.mean, -14.5, 2.5)', values: ['point.height.mean'] });
  g.assert('lagoon', lagoon, { expect: 'within(point.height.mean, -6, 2.5)', values: ['point.height.mean'] });
  g.assert('deep_off_the_wall', deep, { expect: 'point.height.mean < -80', values: ['point.height.mean'] });
  g.assert('curtain_hangs_seaward', r.curtain, { expect: ['detail.curtain.minOffsetBelowLip > 0.6', 'bbox.min.y < -88', 'detail.curtain.columns > 800', 'point.depth.nan == 0'], values: ['detail.curtain', 'bbox.min', 'bbox.max'] });
  g.assert('island_notch_and_overhang', r.islands, { expect: ['detail.islands.notchDepth > 2', 'detail.islands.overhang > 3.5'], values: ['detail.islands'] });
  // the volume: clear water off the wall, rock inside the island, the reef flat's bottom near zero
  const probes = g.generate('sdf_probes', [r.sdf], { params: { pts: [[-40, -30, 100], [P.ISLAND.x, 10, P.ISLAND.z], [-30, -1.0, 0], [80, -40, 130]] }, code: ({ input, params, detail }: any) => {
    const f = input(1).geo.fields.get('sdf'), [nx, ny, nz] = f.dims, d = f.layer('sdf');
    const at = (x: number, y: number, z: number) => { const i = Math.min(nx - 1, Math.max(0, Math.round((x - f.origin[0]) / f.dx - 0.5))), j = Math.min(ny - 1, Math.max(0, Math.round((y - f.origin[1]) / f.dx - 0.5))), k = Math.min(nz - 1, Math.max(0, Math.round((z - f.origin[2]) / f.dx - 0.5))); return d[i + nx * (j + ny * k)]; };
    detail.sdf = { offWall: at(...params.pts[0] as [number, number, number]), island: at(...params.pts[1] as [number, number, number]), flat: at(...params.pts[2] as [number, number, number]), corner: at(...params.pts[3] as [number, number, number]) };
    return { P: [] };
  } });
  g.assert('sdf_water_and_rock', probes, { expect: ['detail.sdf.offWall > 8', 'detail.sdf.island < -3', 'within(detail.sdf.flat, 0, 2.5)', 'detail.sdf.corner > 3'], values: ['detail.sdf'] });
});
