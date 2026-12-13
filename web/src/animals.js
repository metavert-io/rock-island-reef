// The big animals, each on its own path round the reef: grey reef sharks patrolling the wall and the corner (the fish flee
// them: their places go to the boids as predators), a whitetip resting and cruising on the plateau, a hawksbill turtle
// working along the crest, a Napoleon wrasse cruising the top of the wall, a manta gliding overhead at the corner. Bodies
// from Daedala's creature presets, moved by its swim node: a wave down a shark to its tail, the manta's wings, the turtle's
// flippers. Each path a closed spline through waypoints; speed, heading and turn from it.
import * as THREE from 'three/webgpu';
import { buildCreature, swimNode } from 'daedala/solvers/creature';
import { bump } from './detail.js';
import { attribute, positionLocal, positionGeometry, positionWorld, normalWorld, cameraPosition, uniform, vec2, vec3, vec4, float, mix, smoothstep, abs, step, max, min, pow, dot, normalize, length, mx_worley_noise_float, mx_noise_float, sin, cos, fract, floor, varying, modelWorldMatrixInverse } from 'three/tsl';
import { fishScales, finRays, fishEye, gillLines } from 'daedala/nodes/fish';
import { animalRoutes, useCleared, loop } from './routes.js';

// (the routes: web/src/routes.js, the same numbers the tools clear and check)
// a body from Daedala's creature presets at a hero's make (eyeballs in sockets, a mouth, gill cover, fins as rays): positions
// (scaled to its length), normals, where each point lies on the body (spine, side, fin, pivot in body units), and fx (edge,
// ray, girth, gill: for the fins' rays, the scales and the gill lines)
function geometryOf(preset, length) {
  const c = buildCreature({ preset, detail: 2 }), n = c.P.length / 3, geo = new THREE.BufferGeometry(); geo.userData.jaw = c.jaw;
  const fx = new Float32Array(n * 4); for (let i = 0; i < n; i++) { fx[i * 4] = c.edge[i]; fx[i * 4 + 1] = c.ray?.[i] ?? 0; fx[i * 4 + 2] = c.girth?.[i] ?? 0; fx[i * 4 + 3] = c.gill?.[i] ?? 9; }
  geo.setAttribute('position', new THREE.BufferAttribute(c.P, 3)); geo.setAttribute('spine', new THREE.BufferAttribute(c.spine, 1)); geo.setAttribute('side', new THREE.BufferAttribute(c.side, 1));
  geo.setAttribute('fin', new THREE.BufferAttribute(c.fin, 1)); geo.setAttribute('pivot', new THREE.BufferAttribute(c.pivot, 3)); geo.setAttribute('fx', new THREE.BufferAttribute(fx, 4)); geo.setIndex(new THREE.BufferAttribute(c.index, 1)); geo.computeVertexNormals();
  geo.scale(length, length, length);
  return { geo, mode: c.mode, jaw: c.jaw, kind: c.kind, gill: c.gillAt ?? [0.2, 0, 1, 0.016] };
}

// an eye on each side of the head: a dark pupil in a ring of iris (body units: centre along x, height y, radius)
// (the eyes are eyeballs now, shaded in add() with their iris colour: the body's own colour runs under them)
const eye = (g, c) => c;
const LOOKS = {
  // the giant grouper: mottled dark brown-grey with pale irregular blotches, dark spots on its fins, a paler belly
  grouper: g => { const f = attribute('fin', 'float'), w = mx_worley_noise_float(g.mul(vec3(9, 9, 6))), n = mx_noise_float(g.mul(5)).mul(0.5).add(0.5);
    let c = mix(vec3(0.08, 0.075, 0.06), vec3(0.17, 0.155, 0.12), n); c = mix(c, vec3(0.36, 0.34, 0.28), smoothstep(0.3, 0.12, w).mul(0.75));
    c = mix(c, vec3(0.3, 0.29, 0.25), smoothstep(-0.02, -0.12, g.y).mul(0.5)); c = mix(c, c.mul(0.35), step(0.5, f).mul(smoothstep(0.3, 0.1, mx_worley_noise_float(g.mul(30)))));
    return eye(g, c, 0.41, 0.045, 0.024, vec3(0.75, 0.62, 0.3)); },
  // the giant trevally: steel-silver, darker above, peppered with black specks, dusky fins
  trevally: g => { const f = attribute('fin', 'float'); let c = mix(vec3(0.82, 0.85, 0.88), vec3(0.3, 0.33, 0.36), smoothstep(-0.02, 0.12, g.y)); c = mix(c, vec3(0.05), smoothstep(0.07, 0.03, mx_worley_noise_float(g.mul(40))).mul(smoothstep(-0.05, 0.05, g.y)).mul(0.8)); c = mix(c, vec3(0.12, 0.13, 0.15), step(0.5, f).mul(0.75)); return eye(g, c, 0.42, 0.06, 0.025, vec3(0.85, 0.8, 0.55)); },
  // the bumphead: dull green-grey, its bulging forehead pale pink-green, its beak cream
  bumphead: g => { const s = attribute('spine', 'float'); let c = mix(vec3(0.07, 0.11, 0.1), vec3(0.13, 0.19, 0.16), mx_noise_float(g.mul(6)).mul(0.5).add(0.5)); c = mix(c, vec3(0.42, 0.44, 0.34), smoothstep(0.2, 0.05, s).mul(smoothstep(0.0, 0.1, g.y)).mul(0.8)); c = mix(c, vec3(0.75, 0.72, 0.6), smoothstep(0.03, 0.0, s)); return eye(g, c, 0.4, 0.07, 0.02, vec3(0.55, 0.35, 0.2)); },
  // the great barracuda: silver, eighteen dark bars slanting on its upper flank, black blotches low toward the tail, a dark
  // tail with pale tips
  barracuda: g => { const s = attribute('spine', 'float'), f = attribute('fin', 'float'); let c = mix(vec3(0.85, 0.88, 0.9), vec3(0.4, 0.45, 0.5), smoothstep(-0.01, 0.06, g.y));
    const bars = smoothstep(0.62, 0.8, sin(s.mul(110).add(g.y.mul(60))).mul(0.5).add(0.5)).mul(smoothstep(0.0, 0.04, g.y)).mul(smoothstep(0.15, 0.3, s)).mul(smoothstep(0.85, 0.7, s));
    c = mix(c, vec3(0.15, 0.18, 0.22), bars.mul(0.7)); c = mix(c, vec3(0.03), smoothstep(0.12, 0.06, mx_worley_noise_float(g.mul(vec3(12, 20, 8)))).mul(smoothstep(0.55, 0.7, s)).mul(smoothstep(0.02, -0.03, g.y)));
    c = mix(c, vec3(0.08, 0.1, 0.12), step(2.5, f).mul(step(f, 3.5)).mul(0.85)); return eye(g, c, 0.4, 0.02, 0.014, vec3(0.85, 0.75, 0.3)); },
  // the giant moray: yellowish brown, densely leopard-spotted in black
  moray: g => { let c = mix(vec3(0.55, 0.45, 0.2), vec3(0.4, 0.33, 0.15), mx_noise_float(g.mul(8)).mul(0.5).add(0.5)); c = mix(c, vec3(0.04, 0.03, 0.02), smoothstep(0.32, 0.18, mx_worley_noise_float(g.mul(vec3(110, 110, 110)))).mul(0.9)); return eye(g, c, 0.46, 0.022, 0.009, vec3(0.8, 0.75, 0.4)); },
  // the spotted eagle ray: navy-black above sprinkled with white spots, white below
  eagle: g => { const top = step(0, g.y); return mix(vec3(0.92, 0.92, 0.9), mix(vec3(0.05, 0.07, 0.12), vec3(0.9, 0.92, 0.95), smoothstep(0.16, 0.08, mx_worley_noise_float(g.mul(vec3(18, 1, 18))))), top); },
  // grey reef shark: grey back, white belly, a black trailing edge on the tail
  shark: g => { const back = vec3(0.28, 0.32, 0.36), belly = vec3(0.85, 0.85, 0.82), s = attribute('spine', 'float'), f = attribute('fin', 'float'), tail = step(2.5, f).mul(step(f, 3.5)).mul(smoothstep(0.95, 1.08, s)); return mix(mix(belly, back, smoothstep(-0.03, 0.03, g.y)), vec3(0.05), tail.mul(0.85)); },
  whitetip: g => { const back = vec3(0.36, 0.36, 0.38), belly = vec3(0.85, 0.85, 0.82), tips = step(0.5, attribute('fin', 'float')).mul(smoothstep(0.75, 1.0, abs(g.y).mul(5))); return mix(mix(belly, back, smoothstep(-0.03, 0.03, g.y)), vec3(0.95), tips); },
  // the manta: black above with pale shoulder patches, white below
  // (below: white, its five pairs of gill slits either side of the middle behind the mouth, the dark spots each manta has
  // between them and on its belly, a dusky band along the wings' trailing edges and the mouth)
  manta: g => { const side = attribute('side', 'float'), s = attribute('spine', 'float'), top = step(0, g.y), u = abs(side); const patch = smoothstep(0.55, 0.35, abs(side.sub(0.0)).add(abs(s.sub(0.32)).mul(2))).mul(smoothstep(0.08, 0.3, abs(side)));
    let slits = float(0); for (let k = 0; k < 5; k++) slits = max(slits, smoothstep(0.006, 0.002, abs(s.sub(0.24 + k * 0.026).sub(u.sub(0.12).mul(0.12)))).mul(smoothstep(0.075, 0.09, u)).mul(smoothstep(0.19, 0.17, u)));
    const spots = smoothstep(0.16, 0.08, mx_worley_noise_float(vec3(g.x.mul(26), 0, g.z.mul(26)))).mul(smoothstep(0.32, 0.2, u)).mul(smoothstep(0.24, 0.36, s)).mul(smoothstep(0.75, 0.6, s));
    const belly = mix(mix(vec3(0.86, 0.86, 0.83), vec3(0.06, 0.06, 0.07), slits.mul(0.9).max(spots.mul(0.85))), vec3(0.35, 0.35, 0.36), smoothstep(0.75, 0.98, u).mul(0.7).max(smoothstep(0.04, 0.0, s).mul(0.8)));
    return mix(belly, mix(vec3(0.04, 0.045, 0.05), vec3(0.55, 0.55, 0.52), patch.mul(0.8)), top); },
  // the hawksbill: tortoiseshell scutes (amber, brown, black streaks), its skin in yellow-edged scales
  turtle: g => { const fin = attribute('fin', 'float'), shell = step(fin, 0.5).mul(step(-0.01, g.y)); const sc = mx_worley_noise_float(g.mul(14)), streak = mx_noise_float(g.mul(vec3(30, 4, 30))).mul(0.5).add(0.5); const tortoise = mix(mix(vec3(0.45, 0.22, 0.05), vec3(0.75, 0.5, 0.15), streak), vec3(0.08, 0.04, 0.02), smoothstep(0.55, 0.8, streak).mul(0.8)).mul(smoothstep(0.0, 0.12, sc).mul(0.4).add(0.6)); const skin = mix(vec3(0.25, 0.18, 0.08), vec3(0.75, 0.62, 0.3), smoothstep(0.05, 0.2, mx_worley_noise_float(g.mul(40)))); return mix(skin, tortoise, shell); },
  // the Napoleon (humphead) wrasse: green-blue, a maze of fine yellow-green lines on its head, its lips thick
  napoleon: g => { const s = attribute('spine', 'float'), lines = smoothstep(0.7, 0.9, mx_noise_float(g.mul(vec3(60, 60, 20))).mul(0.5).add(0.5)).mul(smoothstep(0.45, 0.15, s)); return mix(mix(vec3(0.15, 0.42, 0.38), vec3(0.2, 0.35, 0.55), smoothstep(-0.05, 0.1, g.y)), vec3(0.65, 0.75, 0.3), lines); },
};

export function createAnimals(manifest, fish, { U, ground, current = [1, 0], cleared = null }) {
  const group = new THREE.Group(); group.name = 'animals';
  const sdf = fish.sdf;
  // the routes, cleared for each animal's whole body (data/routes.json, from tools/animalroutes.mjs) where they have been
  const ROUTES = useCleared(animalRoutes({ sdf, ground, current }), cleared);
  const animals = [];
  const add = (kind, preset, length, pts, speed, look, extra = {}) => {
    const { geo, mode, jaw, kind: body, gill } = geometryOf(preset, length), path = pts ? loop(pts) : null, A = { phase: uniform(0), speed: uniform(1), turn: uniform(0), gape: uniform(0) };
    // (the physical model only where it carries the scales' iridescence: it is dearer, and the sharks and the manta are big)
    const Mat = extra.sheen ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial;
    const m = new Mat({ roughness: extra.rough ?? 0.5, metalness: extra.metal ?? 0.05, side: THREE.DoubleSide });
    const fx = attribute('fx', 'vec4'), fin = attribute('fin', 'float'), spine = attribute('spine', 'float'), pivot = attribute('pivot', 'vec3');
    const g = positionGeometry, b = g.div(length), off = swimNode({ spine, side: attribute('side', 'float'), fin, pivot, position: b, edge: fx.x, ray: fx.y }, { phase: A.phase, speed: A.speed, turn: A.turn, mode, amplitude: float(extra.amp ?? 1), gape: A.gape, jaw });
    m.positionNode = positionLocal.add(off.mul(length));
    // the parts, and what the body carries: scales (bony fish), denticles (sharks), fin rays, the gill cover or a shark's
    // slits, eyes that turn toward the camera with a catchlight
    const isEye = step(8.5, fin), isFin = step(0.5, fin).mul(float(1).sub(isEye)), isBody = float(1).sub(isFin).sub(isEye);
    const bony = body === 'fish', base = look(b);
    const sc = fishScales({ spine, girth: fx.z, size: extra.scaleSize ?? 0.02 }), rays = finRays({ ray: fx.y, edge: fx.x }), gl = gillLines({ gill: fx.w, count: gill[2], gap: gill[3], width: body === 'shark' ? 0.0022 : 0.0035 });
    let c = base;
    if (bony) c = c.mul(float(1).sub(sc.rim.mul(sc.fade).mul(0.15).mul(isBody))).mul(float(1).sub(rays.line.mul(rays.fade).mul(0.3).mul(isFin)));
    c = c.mul(float(1).sub(gl.line.mul(body === 'shark' ? 0.6 : 0.45).mul(isBody)).sub(gl.shadow.mul(0.1).mul(isBody)));
    const toCam = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.sub(positionLocal);
    const e = fishEye({ position: b, centre: pivot, gaze: varying(toCam), turn: 0.4, pupil: extra.pupil ?? 0.34, iris: 0.74 });
    const iris = vec3(...(extra.iris ?? [0.7, 0.55, 0.25]));
    m.colorNode = mix(c, mix(mix(base.mul(0.3), iris, e.iris), vec3(0.003), e.pupil.max(e.ring.mul(0.85))), isEye);
    // relief: scale edges, pleated fins, a shark's denticles (a fine grain), in metres
    const denticles = mx_noise_float(g.mul(240)).mul(0.5).add(0.5).mul(body === 'shark' ? 1 : 0);
    m.normalNode = bump(sc.height.mul(sc.fade).mul(bony ? (extra.scaleSize ?? 0.02) * 0.2 : 0).mul(isBody).add(rays.line.mul(rays.fade).mul(0.003).mul(isFin).mul(bony ? 1 : 0)).mul(length).add(denticles.mul(0.0004).mul(isBody)), 1);
    m.roughnessNode = mix(float(extra.rough ?? 0.5), float(0.06), isEye);
    m.metalnessNode = mix(float(extra.metal ?? 0.05), float(0), isFin.max(isEye));
    m.emissiveNode = vec3(1.0).mul(e.catchlight).mul(isEye);
    if (bony && extra.sheen) { m.iridescenceNode = isBody.mul(extra.sheen); m.iridescenceIORNode = float(1.36); m.iridescenceThicknessNode = mix(float(280), float(520), mx_noise_float(g.mul(3)).mul(0.5).add(0.5)); }
    const mesh = new THREE.Mesh(geo, m); mesh.name = kind; mesh.castShadow = true; mesh.frustumCulled = false;
    group.add(mesh);
    const a = { kind, mesh, path, speed, base: speed, A, u: path ? (extra.startFrac ?? Math.random()) * path.n : 0, beat: extra.beat ?? 1.2, length, heading: new THREE.Vector3(1, 0, 0), bob: extra.bob ?? 0, behave: extra.behave ?? null, pitch: 0, seed: Math.random() * 100 };
    animals.push(a); return a;
  };
  const on = (name, look, extra = {}) => { const r = ROUTES[name]; return add(r.kind, r.preset, r.length, r.pts, r.speed, look, { ...extra, startFrac: r.startFrac, ...(r.behave ? { behave: r.behave } : {}) }); };
  // grey reef sharks: four on the wall's patrol, spaced round it; a whitetip
  for (let k = 0; k < 4; k++) on(`shark${k}`, LOOKS.shark, { beat: 0.9, iris: [0.32, 0.36, 0.28], pupil: 0.3, rough: 0.55 });
  on('whitetip', LOOKS.whitetip, { beat: 0.8, iris: [0.3, 0.34, 0.26], pupil: 0.3, rough: 0.55 });
  // the manta: high over the corner, gliding round in a wide loop, through the light
  on('manta', LOOKS.manta, { beat: 0.22, rough: 0.6, amp: 1.2, iris: [0.12, 0.1, 0.08] });
  // the hawksbill along the crest, low over the coral; the Napoleon wrasse cruising the top of the wall
  on('turtle', LOOKS.turtle, { beat: 0.55, rough: 0.55, amp: 1, iris: [0.2, 0.12, 0.05] });
  on('napoleon', LOOKS.napoleon, { beat: 0.9, rough: 0.45, iris: [0.85, 0.5, 0.15], scaleSize: 0.028, sheen: 0.2 });
  // ---- big fish on their own, each with a way of its own
  // a giant grouper hovering at the head of the groove the dive goes down, by a coral head; turning now and then, its mouth
  // working, backing off a little when the camera comes close
  on('grouper', LOOKS.grouper, { beat: 0.5, rough: 0.45, iris: [0.75, 0.6, 0.3], scaleSize: 0.012 });
  // a great barracuda hanging all but still in the blue off the wall, nose into the current
  on('barracuda', LOOKS.barracuda, { beat: 0.5, rough: 0.3, metal: 0.35, amp: 0.5, iris: [0.85, 0.75, 0.3], scaleSize: 0.007, sheen: 0.4 });
  // a giant trevally hunting along the wall's top, in bursts
  on('trevally', LOOKS.trevally, { beat: 1.6, rough: 0.3, metal: 0.4, iris: [0.85, 0.8, 0.55], scaleSize: 0.009, sheen: 0.45 });
  // bumphead parrotfish: a small herd grazing across the terrace near the start, dipping to bite the rock
  for (let k = 0; k < 5; k++) on(`bumphead${k}`, LOOKS.bumphead, { beat: 1.1, rough: 0.45, iris: [0.55, 0.35, 0.2], scaleSize: 0.035, sheen: 0.15 });
  // a giant moray in a crevice in the groove's wall, its head out, its mouth opening and closing as it breathes
  { const b = ROUTES.moray.behave; on('moray', LOOKS.moray, { beat: 0.4, rough: 0.3, amp: 0.15, iris: [0.8, 0.72, 0.35], behave: { ...b, dir: new THREE.Vector3(...b.dir) } }); }
  // a spotted eagle ray gliding low over the sand on the terraces
  on('eagle', LOOKS.eagle, { beat: 0.3, rough: 0.45, amp: 1.1, iris: [0.15, 0.12, 0.1] });

  const P = new THREE.Vector3(), Q = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), X = new THREE.Vector3(), Z = new THREE.Vector3(), R = new THREE.Quaternion(), CAM = new THREE.Vector3();
  const api = {
    group, animals, onBite: null,
    // move them along their paths; tell the fish where the sharks are
    step(dt, t, camera) {
      let slot = 0;
      if (camera) CAM.copy(camera.position);
      for (const a of animals) {
        const b = a.behave;
        if (b && (b.type === 'hover' || b.type === 'moray')) {
          // hovering: a slow drift round home, a new heading every so often (turned to slowly), backing off from the camera
          if (b.type === 'moray') { P.set(...b.home); Q.copy(b.dir); }
          else {
            if (!a.next || t > a.next) { a.next = t + b.every * (0.7 + 0.6 * Math.random()); a.yaw = (b.yaw ?? 0) + (b.still ? 0.25 : 1.6) * (Math.random() - 0.5); }
            a.cyaw = (a.cyaw ?? a.yaw) + ((a.yaw - (a.cyaw ?? a.yaw)) * Math.min(1, dt * 0.4));
            P.set(b.home[0] + Math.sin(t * 0.13 + a.seed) * b.drift, b.home[1] + Math.sin(t * 0.21 + a.seed) * b.drift * 0.3, b.home[2] + Math.cos(t * 0.11 + a.seed) * b.drift);
            if (b.shy && camera) { const d = P.distanceTo(CAM); if (d < b.shy) { a.back = Math.min((a.back ?? 0) + dt * 0.6, 1.5); } else a.back = Math.max((a.back ?? 0) - dt * 0.2, 0); P.addScaledVector(Q.set(P.x - CAM.x, 0, P.z - CAM.z).normalize(), a.back ?? 0); }
            Q.set(Math.cos(a.cyaw), 0, Math.sin(a.cyaw));
          }
          a.speed = 0.05;
        } else {
          const { path } = a, i = Math.floor(a.u) % path.n, segLen = path.seg[i];
          // the trevally hunts in bursts; the bumpheads stop to bite
          if (b?.type === 'burst') { const ph = (t + a.seed) % 7; a.speed = a.base * (ph < 1.2 ? 2.6 : 0.8); }
          if (b?.type === 'graze') { const ph = (t * 0.25 + a.seed) % 1; a.speed = a.base * (ph < 0.3 ? 0.15 : 1); a.pitch += ((ph < 0.3 ? -0.45 : 0) - a.pitch) * Math.min(1, dt * 2.5); if (ph > 0.12 && (a.lastPh ?? 1) <= 0.12 && api.onBite && a.position) api.onBite(a.position); a.lastPh = ph; }
          a.u = (a.u + a.speed * dt / segLen) % path.n;
          const p = path.at(a.u), q = path.at(a.u + 0.02);
          P.set(...p); Q.set(...q).sub(P).normalize();
          // (the routes are cleared beforehand for the whole body; without data/routes.json, the old way: the middle pushed out
          // of the distance field, a snap that kept only the middle clear)
          if (!cleared) { const d = sdf.distanceAt(P.x, P.y, P.z); if (d < a.length * 0.6) { const n = sdf.normalAt(P.x, P.y, P.z); P.addScaledVector(new THREE.Vector3(...n), a.length * 0.6 - d); } }
        }
        const turn = Math.atan2(a.heading.x * Q.z - a.heading.z * Q.x, a.heading.x * Q.x + a.heading.z * Q.z) / Math.max(dt, 1e-3);
        a.heading.lerp(Q, b?.type === 'moray' ? 1 : 0.2).normalize();
        X.copy(a.heading); Z.crossVectors(X, Y).normalize(); const up = new THREE.Vector3().crossVectors(Z, X);
        M.makeBasis(X, up, Z); a.mesh.quaternion.setFromRotationMatrix(M);
        if (a.pitch) a.mesh.quaternion.multiply(R.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a.pitch));
        a.mesh.position.copy(P);
        a.A.phase.value += dt * 2 * Math.PI * a.beat * (0.7 + 0.3 * a.speed); a.A.speed.value = a.speed / a.length; a.A.turn.value += (Math.max(-2, Math.min(2, turn)) - a.A.turn.value) * 0.05;
        // mouths: the moray's working as it breathes, the grouper's slowly
        if (a.kind === 'moray') a.A.gape.value = 0.035 * Math.max(0, Math.sin(t * 2.0 + a.seed)) ** 2;
        if (a.kind === 'grouper') a.A.gape.value = 0.02 * Math.max(0, Math.sin(t * 0.9 + a.seed)) ** 3;
        if (a.kind === 'shark' || a.kind === 'whitetip' || a.kind === 'trevally') { if (slot < 6) fish.boids.setPredator(slot++, [P.x, P.y, P.z], a.kind === 'trevally' ? 4 : 5, [Q.x * a.speed, Q.y * a.speed, Q.z * a.speed]); }
        a.position = P.clone();
      }
    },
  };
  return api;
}
