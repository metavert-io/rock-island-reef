// Free flying, in every mode: W/S forward and back, A/D sideways, Q down and E up, Shift faster, the mouse to look (drag, or
// click to take the pointer and Esc to give it back). Pressing a key during the dive or while looking round takes over from
// there. Under water it is a diver's glide (a little momentum, a couple of metres a second); above, the speed grows with the
// height, to sweep over the islands and the lagoon and dive straight in. Never into the rock, the islands or the ground.
const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

// the ground under the open air: the far terrain's heights and the islands' tops (the highest of their surface in each 2 m cell)
export function groundOf(manifest, packs) {
  const o = manifest.outer, H = packs.outer.height, [NX, NZ] = o.dims, odx = o.dx, [ox, , oz] = o.origin;
  const P = packs.islands.position, C = 2, x0 = -260, z0 = -260, G = 260, top = new Float32Array(G * G).fill(-1e9);
  for (let i = 0; i < P.length; i += 3) { const gx = Math.floor((P[i] - x0) / C), gz = Math.floor((P[i + 2] - z0) / C); if (gx >= 0 && gz >= 0 && gx < G && gz < G) { const c = gz * G + gx; if (P[i + 1] > top[c]) top[c] = P[i + 1]; } }
  const outer = (x, z) => {
    const fx = Math.min(Math.max((x - ox) / odx, 0), NX - 1.001), fz = Math.min(Math.max((z - oz) / odx, 0), NZ - 1.001), i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k, a = j => H[j];
    return (a(k * NX + i) * (1 - tx) + a(k * NX + i + 1) * tx) * (1 - tz) + (a((k + 1) * NX + i) * (1 - tx) + a((k + 1) * NX + i + 1) * tx) * tz;
  };
  return (x, z) => {
    let g = outer(x, z);
    // (the islands: the highest top in the cells round about, so the eye keeps off their sides too)
    const gx = Math.floor((x - x0) / C), gz = Math.floor((z - z0) / C);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const a = gx + dx, b = gz + dz; if (a >= 0 && b >= 0 && a < G && b < G) g = Math.max(g, top[b * G + a]); }
    return g;
  };
}

export function createFly(camera, dom, { clearance, slide = null, ground, level = 0, onTakeOver = () => {} }) {
  const keys = new Set(), vel = [0, 0, 0];
  let yaw = 0, pitch = 0, active = false, dragging = false, lx = 0, ly = 0;
  const fromCamera = () => { const d = camera.getWorldDirection(camera.position.clone().set(0, 0, 0)); yaw = Math.atan2(d.x, -d.z); pitch = Math.asin(Math.max(-1, Math.min(1, d.y))); };
  const look = (dx, dy) => { yaw += dx * 0.0025; pitch = Math.max(-1.5, Math.min(1.5, pitch - dy * 0.0025)); };
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '') && e.target.type !== 'range';
  addEventListener('keydown', e => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (MOVE.includes(e.code)) { e.preventDefault(); if (!active) onTakeOver(); }
    keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  dom.addEventListener('click', () => { if (active && document.pointerLockElement !== dom) dom.requestPointerLock?.()?.catch?.(() => {}); });
  addEventListener('mousemove', e => { if (!active) return; if (document.pointerLockElement === dom) look(e.movementX, e.movementY); else if (dragging) { look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; } });
  dom.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
  addEventListener('pointerup', () => { dragging = false; });
  const F = [0, 0, 0];
  return {
    get active() { return active; },
    get speed() { return Math.hypot(...vel); },
    start() { if (!active) { active = true; fromCamera(); vel.fill(0); } },
    stop() { active = false; keys.clear(); if (document.pointerLockElement === dom) document.exitPointerLock?.(); },
    step(dt) {
      if (!active) return;
      const p = camera.position, h = p.y - level;
      // a diver's pace under water; above, faster the higher (a bird's sweep over the lagoon)
      const base = h < 0 ? 2.2 : 2.2 + Math.min(h, 200) * 0.45, fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4 : 1, sp = base * fast;
      const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], r = [Math.cos(yaw), 0, Math.sin(yaw)];
      const want = [0, 0, 0], add = (v, k) => { for (let c = 0; c < 3; c++) want[c] += v[c] * k; };
      if (keys.has('KeyW') || keys.has('ArrowUp')) add(f, sp); if (keys.has('KeyS') || keys.has('ArrowDown')) add(f, -sp);
      if (keys.has('KeyD') || keys.has('ArrowRight')) add(r, sp); if (keys.has('KeyA') || keys.has('ArrowLeft')) add(r, -sp);
      if (keys.has('KeyE') || keys.has('Space')) want[1] += sp; if (keys.has('KeyQ')) want[1] -= sp;
      // (momentum: water holds the diver back more than air does)
      const k = 1 - Math.exp(-dt * (h < 0 ? 3 : 4.5));
      for (let c = 0; c < 3; c++) vel[c] += (want[c] - vel[c]) * k;
      // (sliding along the reef: what would carry the eye into it is taken off the velocity before it moves)
      if (slide) slide(p, vel, dt);
      p.x += vel[0] * dt; p.y += vel[1] * dt; p.z += vel[2] * dt;
      p.y = Math.min(p.y, 420);
      // out of the rock under water (gently, by slide; clearance only as a last resort); over the ground and the islands' tops
      if (slide) slide(p, vel, dt); else clearance(p);
      if (p.y > level - 0.5) { const g = ground(p.x, p.z); if (p.y < g + 2.5 && g > level - 0.5) p.y = g + 2.5; }
      F[0] = p.x + f[0]; F[1] = p.y + f[1]; F[2] = p.z + f[2];
      camera.lookAt(F[0], F[1], F[2]);
    },
  };
}
