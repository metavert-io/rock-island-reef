// Small things in the water, on Daedala's particles: marine snow drifting with the current all round the eye (specks that
// catch the light), and the diver's own breath: a burst of bubbles at each exhale, rising past, swelling as they go,
// wobbling, merging and popping at the surface (the pops are counted: the sound and the surface's rings can use them).
import * as THREE from 'three/webgpu';
import { createParticles } from 'daedala/solvers/particles';
import { instanceIndex, vec3, vec4, float, uniform, uv, length, smoothstep, mix, hash, max, pow, select } from 'three/tsl';

export function createSmallThings(renderer, { flow, level, sunGain }) {
  // ---- marine snow: kept round the eye (a box 30 m across), each speck living half a minute
  const SN = 9000, snow = createParticles(renderer, { count: SN, mode: 'tracer', flowNode: p => flow(p), sink: 0.006, jitter: 0.01, batch: 4096 });
  const sm = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const sp = snow.buffers.pos;
  sm.positionNode = sp.element(instanceIndex).xyz;
  sm.scaleNode = float(0.008).mul(hash(instanceIndex).mul(1.2).add(0.4));
  const d = length(uv().sub(0.5)), speck = smoothstep(0.5, 0.15, d);
  sm.colorNode = vec3(0.9, 0.92, 0.88).mul(sunGain(sm.positionNode)).add(vec3(0.05));
  sm.opacityNode = speck.mul(0.55);
  const snowMesh = new THREE.Sprite(sm); snowMesh.count = SN; snowMesh.frustumCulled = false; snowMesh.name = 'snow'; snowMesh.renderOrder = 6;

  // ---- bubbles: the diver's breath
  const BN = 3000, bub = createParticles(renderer, { count: BN, mode: 'bubble', flowNode: p => flow(p), level: () => level, merge: true, mergeCell: 0.03 });
  const bm = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const bp = bub.buffers.pos, bs = bub.buffers.size, pos = bp.element(instanceIndex).xyz;
  // (its radius at its depth: Boyle)
  const r = bs.element(instanceIndex).mul(float(101325).div(float(101325).add(max(level.sub(pos.y), 0).mul(1025 * 9.81))).pow(1 / 3));
  bm.positionNode = pos; bm.scaleNode = r.mul(2);
  // a bubble: a bright rim and a highlight, clear in the middle (the light it bends round its edge)
  const rim = smoothstep(0.32, 0.47, d).mul(smoothstep(0.5, 0.46, d)), hl = smoothstep(0.12, 0.0, length(uv().sub(vec3(0.36, 0.66, 0).xy)));
  bm.colorNode = vec3(0.85, 0.95, 1.0).mul(sunGain(pos).mul(0.7).add(0.35));
  bm.opacityNode = rim.mul(0.85).add(hl).add(smoothstep(0.5, 0.0, d).mul(0.08));
  const bubbleMesh = new THREE.Sprite(bm); bubbleMesh.count = BN; bubbleMesh.frustumCulled = false; bubbleMesh.name = 'bubbles'; bubbleMesh.renderOrder = 7;

  let acc = 0, t = 0;
  const C = new THREE.Vector3(), F = new THREE.Vector3();
  return {
    meshes: [snowMesh, bubbleMesh], snow, bubbles: bub,
    // a breath out: a burst from just below the mouth, a little to the side
    exhale(camera, strength = 1) {
      camera.getWorldDirection(F);
      C.copy(camera.position).addScaledVector(F, 0.15); C.y -= 0.12;
      bub.emit({ at: [C.x, C.y, C.z], spread: [0.05, 0.03, 0.05], velocity: [0, 0.2, 0], velocitySpread: [0.05, 0.05, 0.05], life: [40, 60], size: [0.0008, 0.005], n: Math.round(70 * strength) });
      bub.emit({ at: [C.x, C.y, C.z], spread: [0.04, 0.02, 0.04], velocity: [0, 0.2, 0], life: [40, 60], size: [0.006, 0.011], n: Math.round(6 * strength) });
    },
    step(dt, camera, under) {
      t += dt;
      snowMesh.visible = bubbleMesh.visible = under || camera.position.y < 1;
      if (under) {
        // keep the snow round the eye: a steady trickle of new specks in the box about it
        acc += dt * SN / 30;
        const n = Math.floor(acc); acc -= n;
        if (n > 0) snow.emit({ at: [camera.position.x, camera.position.y, camera.position.z], spread: [15, 8, 15], life: [25, 35], n });
        snow.step(dt);
      }
      bub.step(dt);
    },
  };
}
