// Fine detail grown by reaction-diffusion in the bake (Daedala's pattern op): polyps, a maze, pores, worms; repeating textures
// laid on the reef's surfaces by their facing, and a bump that turns any height into a surface normal (screen-space
// derivatives, after Mikkelsen), so corals show their polyps, sponges their pores, the rock its crusts.
import * as THREE from 'three/webgpu';
import { Fn, texture, positionView, normalView, positionWorld, normalWorld, vec2, abs, select } from 'three/tsl';

export function loadDetail(manifest, packs) {
  const info = manifest.life.textures, t = new THREE.DataTexture(packs[info.file].rgba, info.size, info.size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  // each pattern a channel of the one texture
  return Object.fromEntries(info.channels.map((name, c) => [name, { tex: t, c }]));
}
// the texture laid by the surface's facing (from above, or from the side it faces most), tile metres across
export const laid = (tex, tile, p = positionWorld, n = normalWorld) => {
  const uv = select(abs(n.y).greaterThan(0.6), p.xz, select(abs(n.x).greaterThan(abs(n.z)), p.zy, p.xy)).div(tile);
  const v = texture(tex.tex, uv);
  return [v.r, v.g, v.b, v.a][tex.c];
};
// a view-space normal bumped by a height (metres)
export const bump = (h, scale = 1, n = normalView) => Fn(() => {
  const dpdx = positionView.dFdx(), dpdy = positionView.dFdy();
  const r1 = dpdy.cross(n), r2 = n.cross(dpdx), det = dpdx.dot(r1);
  const dh = vec2(h.dFdx(), h.dFdy()).mul(scale);
  return det.abs().mul(n).sub(det.sign().mul(dh.x.mul(r1).add(dh.y.mul(r2)))).normalize();
})();
