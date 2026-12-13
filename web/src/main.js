// Rock Island Reef: the page. Loads the baked reef, then runs the water, the light, the reef's life and its animals live.
import * as THREE from 'three/webgpu';
import { pmremTexture, rtt, pass, mrt, output, velocity, normalView, packNormalToRGB, unpackRGBToNormal, sample, cameraWorldMatrix, screenUV, perspectiveDepthToViewZ, cameraNear, cameraFar, getViewPosition, vec2, vec3, vec4, float, uniform, uv, smoothstep, length, mix, max, positionWorld, positionLocal, normalize } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadData } from './data.js';
import { createSky, createEnvironment, lookAt, PRESETS } from './sky.js';
import { createWater } from './water.js';
import { buildTerrain } from './terrain.js';
import { createLife } from './life.js';
import { createFish } from './fish.js';
import { createAnimals } from './animals.js';
import { createSmallThings } from './particles.js';
import { createCurrent } from './current.js';
import { createSeagrass } from './seagrass.js';
import { createHeroes, ANEMONES } from './heroes.js';
import { createNight } from './night.js';
import { createJungle } from './jungle.js';
import { createAudio } from './audio.js';
import { createNotch } from './notch.js';
import { createReefKin } from './reefkin.js';
import { createPolyps } from './polyps.js';
import { createFly, groundOf } from './fly.js';
import { createDirector } from './director.js';
import { createUI } from './ui.js';
import { loadDetail } from './detail.js';

const q = new URLSearchParams(location.search), shot = q.has('shot');
if (shot) document.body.classList.add('shot');
const fail = msg => { const e = document.getElementById('err'); e.style.display = 'flex'; e.textContent = msg; };
const bar = document.querySelector('#bar > div'), loadEl = document.getElementById('load');
const stages = { data: [0, 0.35], textures: [0.35, 0.6], build: [0.6, 0.72], compile: [0.72, 0.97], frames: [0.97, 1] };
const progress = (stage, f, label) => { const [a, b] = stages[stage]; bar.style.width = `${((a + (b - a) * Math.min(1, f)) * 100).toFixed(1)}%`; if (label) loadEl.textContent = label; };

// (?gputime: the GPU's own time for each pass, from timestamp queries, for measuring)
const renderer = new THREE.WebGPURenderer({ antialias: false, trackTimestamp: q.has('gputime') });
await renderer.init();
if (!renderer.backend.isWebGPUBackend) fail('This page needs WebGPU (Chrome, Edge or Safari 26+).');
const fixedScale = q.has('scale') ? +q.get('scale') : null;
let pixelScale = fixedScale ?? Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(pixelScale); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const sky = createSky(); scene.add(sky.dome);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 4000);
camera.position.set(-19.5, -2.3, 29.5);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-16, -4, 35); controls.enableDamping = true;
if (q.has('cam')) { const c = q.get('cam').split(',').map(Number); camera.position.set(c[0], c[1], c[2]); controls.target.set(c[3], c[4], c[5]); }
controls.update();

// the light: the sun (or moon) and the sky's fill
const sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 400 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
// (for measuring: ?noshadow draws no shadow map)
if (q.has('noshadow')) sun.castShadow = false;
const hemi = new THREE.HemisphereLight(0x88aacc, 0x223344, 1); scene.add(hemi);
// the sky's light reflected and scattered onto everything (the environment): under water it reaches the reef only through the
// water, tinted as the water leaves it (envTint, set each frame), so the eye's balance below brings it back to white rather
// than turning it pink (unfiltered, every surface it lit came out salmon: the sand most of all)
const envTint = uniform(new THREE.Color(1, 1, 1)), groundTint = new THREE.Color(), envK = q.has('envk') ? +q.get('envk') : 0.5;

progress('data', 0, 'Fetching the reef…');
const { manifest, packs } = await loadData(f => progress('data', f, `Fetching the reef… ${Math.round(f * 100)} %`));
const env = createEnvironment(renderer, sky);
scene.environmentNode = pmremTexture(env.texture).mul(envTint);
const water = createWater(renderer, manifest, { env });
scene.add(...water.meshes);
// under water the dome shows the water itself
sky.dome.material.colorNode = mix(sky.skyNode, water.background(normalize(positionLocal)), water.U.camUnder);
scene.fogNode = water.fogNode;
// lights tinted and dimmed by the water above whatever they fall on, the sun's netted by the caustics
sun.colorNode = water.sunColorNode(positionWorld);
hemi.colorNode = q.has('nohemi') ? vec3(0) : water.skyColorNode(positionWorld);

let texDone = 0; const texTotal = 6 * 3;
const onTex = () => { texDone++; progress('textures', texDone / texTotal, `Limestone and coral sand… ${texDone} of ${texTotal}`); };
const detail = loadDetail(manifest, packs);
const terrain = await buildTerrain(manifest, packs, onTex, detail);
scene.add(terrain.group);
const jungle = createJungle(manifest, packs, { sunDir: water.U.sunDir });
scene.add(jungle.group);
if (q.has('nojungle')) jungle.group.visible = false;
if (q.has('white')) terrain.group.traverse(o => { if (o.isMesh && o.material?.isNodeMaterial) { o.material.colorNode = vec3(0.8); o.material.needsUpdate = true; } });
progress('build', 0.4, 'Growing the reef…');
const current = manifest.plan.CURRENT.dir, surge = uniform(1);
const life = createLife(manifest, packs, { U: { surge }, current, detail, renderer });
scene.add(life.group);
// the polyps of the gorgonians and soft corals near the camera (Daedala's polyps op along their branches)
const polyps = createPolyps(manifest, packs, { current, surge, light: p => water.sunColorNode(p) });
if (polyps) { scene.add(polyps.mesh); if (q.has('nopolyps')) polyps.mesh.visible = false; }
// sea stars on the sand, urchins in the crevices (where the bake settled them)
const kin = createReefKin(manifest, packs, { current });
scene.add(kin.group);
if (q.has('nolife')) life.group.visible = false;
progress('build', 0.8, 'Schools of fish…');
const sdfCPU = (await import('daedala/solvers/sdf')).createSdf({ data: packs.sdf.sdf, dims: manifest.sdf.dims, origin: manifest.sdf.origin, dx: manifest.sdf.dx });
const flow = createCurrent(renderer, manifest, sdfCPU, { speed: manifest.plan.CURRENT.speed });
// the close-up life where the dive starts: hero anemones (their tentacles strands), Porites heads with Christmas-tree worms,
// feather dusters; the worms hide when anything comes near
const heroes = createHeroes(renderer, manifest, packs, { flow: p => flow.node(p), level: water.U.level, detail, current, light: p => water.sunColorNode(p), sunDir: water.U.sunDir });
scene.add(heroes.group);
const fish = createFish(renderer, manifest, packs, life, { U: { surge }, current, heroes: heroes.spots });
heroes.usePushers(fish.boids.buffers.pos, fish.clownIdx);
fish.useFlow(flow.node);
const seagrass = createSeagrass(renderer, manifest, packs, { flow: p => flow.node(p), sdf: fish.sdf, level: water.U.level });
scene.add(seagrass.mesh);
scene.add(...fish.meshes);
if (q.has('nofish')) fish.meshes.forEach(m => (m.visible = false));
// (for measuring: the schools' near bodies off)
if (q.has('nonear')) fish.meshes.forEach(m => { if (m.userData.near) m.userData.near.visible = false; });
const reefHeight = (() => { const f = manifest.inner, [NX, NZ] = f.dims, dx = f.dx, [ox, , oz] = f.origin, H = packs.inner.height; return (x, z) => { const fx = Math.min(Math.max((x - ox) / dx - 0.5, 0), NX - 1.001), fz = Math.min(Math.max((z - oz) / dx - 0.5, 0), NZ - 1.001), i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k; return (H[k * NX + i] * (1 - tx) + H[k * NX + i + 1] * tx) * (1 - tz) + (H[(k + 1) * NX + i] * (1 - tx) + H[(k + 1) * NX + i + 1] * tx) * tz; }; })();
// (the big animals' routes, cleared for their whole bodies by tools/animalroutes.mjs)
const clearedRoutes = await fetch('./data/routes.json').then(r => (r.ok ? r.json() : null)).catch(() => null);
const animals = createAnimals(manifest, fish, { U: { surge }, ground: reefHeight, current, cleared: clearedRoutes });
scene.add(animals.group);
// marine snow and the diver's breath, carried by the current
const small = createSmallThings(renderer, { flow: p => flow.node(p), level: water.U.level, sunGain: p => water.medium.sunGain(p) });
scene.add(...small.meshes);
// the waves in the island's notch, in 3D (Daedala's liquid at sea)
let notch = null;
// (off unless asked for: ?notch, and ?notch=cut to cut the drawn sea out of the notch and draw the region there in full. At
// sea, floor and sides coupled to the drawn waves, drawn over the sea: no slab, no seam; but the lagoon's swell is small,
// the region seldom stands clear of the sea, and the dive never comes within 45 m of it)
if (q.has('notch')) { try { notch = createNotch(renderer, manifest, packs, { water, cut: q.get('notch') === 'cut' }); if (notch) scene.add(...notch.meshes); } catch (e) { console.warn('notch', e); notch = null; } }
// the night: a torch, living light in the water (dinoflagellates, ostracods, comb jellies), corals fluorescing under blue
scene.add(camera);
const night = createNight(renderer, { camera, water, fish, flow: p => flow.node(p), ground: reefHeight, level: 0 });
scene.add(night.group);
{
  const F = { staghorn: [0.1, 1.0, 0.35], bushy: [0.2, 1.0, 0.3], table: [0.15, 0.9, 0.4], brain: [0.45, 1.0, 0.2], boulder: [0.1, 0.8, 0.3], dome: [0.2, 1.0, 0.5], plate: [1.0, 0.35, 0.1], soft: [1.0, 0.25, 0.15], anemone: [0.3, 1.0, 0.3], carpet: [0.3, 1.0, 0.6], clam: [0.1, 0.9, 1.0], fan: [0.6, 0.15, 0.08], whip: [1.0, 0.5, 0.1], tubes: [0.3, 0.1, 0.6] };
  const done = new Set();
  for (const { kind, material: mat } of life.materials) { if (!F[kind] || done.has(mat)) continue; done.add(mat); mat.emissiveNode = (mat.emissiveNode ?? vec3(0)).add(night.fluo(F[kind].map(v => v * 0.6))); mat.needsUpdate = true; }
  heroes.group.traverse(o => { if (o.isMesh && /tentacles|porites|columns/.test(o.name) && !done.has(o.material)) { done.add(o.material); o.material.emissiveNode = (o.material.emissiveNode ?? vec3(0)).add(night.fluo(o.name === 'anemone_columns' ? [1.0, 0.3, 0.2] : [0.3, 1.0, 0.35], 0.3)); o.material.needsUpdate = true; } });
}
// breathing: in for about two seconds, out for about three (the bubbles go with the out-breath)
let breath = 0, breathing = 'in', torchAuto = false;
// keep the eye out of the rock (a hand's breadth off it) and above the bottom
const clearance = p => { const d = fish.sdf.distanceAt(p.x, p.y, p.z); if (d < 0.5) { const n = fish.sdf.normalAt(p.x, p.y, p.z); p.x += n[0] * (0.5 - d); p.y += n[1] * (0.5 - d); p.z += n[2] * (0.5 - d); } };
progress('build', 1, 'Lighting the water…');

// ---- the time of day
let baseExposure = 1, hourTarget = null, hourRate = 0;
let hour = q.has('hour') ? +q.get('hour') : PRESETS[q.get('light') ?? 'noon'] ?? 12, look = null;
const applyTime = () => {
  look = lookAt(hour); sky.set(look);
  water.U.sunDir.value.copy(look.sun); water.medium.U.sunDir.value.copy(look.sun);
  water.U.sunColor.value.copy(look.sunColor).multiplyScalar(look.sunI);
  water.U.skyLight.value.copy(look.hemi).multiplyScalar(look.hemiI);
  water.medium.U.bodyLight.value.copy(look.hemi).multiplyScalar(look.hemiI * 0.9).add(look.sunColor.clone().multiplyScalar(look.sunI * 0.25 * Math.max(look.sun.y, 0)));
  water.medium.U.sunColor.value.copy(look.sunColor).multiplyScalar(look.sunI);
  water.haze.value.copy(look.horizon).lerp(new THREE.Color(0.85, 0.9, 0.95), 0.2);
  water.U.night.value = look.night ? 1 : 0;
  hemi.groundColor.copy(look.hemi).multiplyScalar(0.25);
  baseExposure = look.exposure;
  env.update(); env.texture.needsPMREMUpdate = true; scene.environment = env.texture;
};
applyTime();
const setHour = h => { hour = h; hourTarget = null; applyTime(); ui?.setHour(h); };
const hourTo = (h, seconds) => { hourTarget = h; hourRate = (h - hour) / Math.max(seconds, 0.1); };

// ---- the picture
const post = new THREE.RenderPipeline(renderer);
const scenePass = pass(scene, camera);
scenePass.setMRT(mrt({ output, normal: packNormalToRGB(normalView), velocity }));
const colorT = scenePass.getTextureNode('output'), depthT = scenePass.getTextureNode('depth'), velT = scenePass.getTextureNode('velocity'), normalT = scenePass.getTextureNode('normal');
// ambient occlusion in screen space (GTAO, half resolution): the shade colonies cast on each other and in every crevice
const aoPass = ao(depthT, sample(c => unpackRGBToNormal(normalT.sample(c))), camera);
aoPass.resolutionScale = 0.5; aoPass.radius.value = 0.6; aoPass.thickness.value = 1;
// (only on what faces up or sideways and is near, but not right under the lens, where a close-up's thin tentacles would get
// dark seams from it: never on the surface seen from below, nor out in the blue)
const nWorld = cameraWorldMatrix.mul(vec4(unpackRGBToNormal(normalT.sample(screenUV).rgb), 0)).xyz, viewZ = perspectiveDepthToViewZ(depthT.sample(screenUV).r, cameraNear, cameraFar).negate();
// (and not on the water's surface: its depth reconstructed to a world position, nothing within half a metre of the level)
const wpos = water.medium.cam.world.mul(vec4(getViewPosition(screenUV, depthT.sample(screenUV).r, water.medium.cam.projInv), 1)).xyz;
const aoWeight = smoothstep(-0.75, -0.4, nWorld.y).mul(smoothstep(35, 15, viewZ)).mul(smoothstep(0.4, 1.2, viewZ)).mul(smoothstep(-0.2, -0.6, wpos.y.sub(water.U.level)));
const occl = q.has('noao') ? float(1) : mix(float(1), aoPass.getTextureNode().r.mul(0.85).add(0.15), aoWeight);
const shaftsOn = uniform(1);
if (q.has('cg')) water.causticGain.value = +q.get('cg');
const shaftsFull = water.medium.shafts({ depth: depthT, light: p => water.caustics.node(p), steps: 14, maxDistance: 40 });
// (?halfshafts: marched at half resolution, a quarter of the pixels, about 3 ms less at the corner; but there, looking up into
// the light, the caustics' fine sparkle along the shafts turned to coarse blobs that the temporal AA cannot settle and the bloom
// spreads: kept at full resolution by default)
const shaftsHalf = q.has('halfshafts') ? rtt(water.medium.shafts({ depth: depthT, light: p => water.caustics.node(p), steps: 18, maxDistance: 40 }), null, null, { type: THREE.HalfFloatType, resolutionScale: 0.5 }) : null;
const shafts = shaftsHalf ? (() => { const t = vec2(0.5).div(vec2(shaftsHalf.size(0))); return shaftsHalf.sample(screenUV.add(vec2(1, 1).mul(t))).rgb.add(shaftsHalf.sample(screenUV.add(vec2(-1, 1).mul(t))).rgb).add(shaftsHalf.sample(screenUV.add(vec2(1, -1).mul(t))).rgb).add(shaftsHalf.sample(screenUV.add(vec2(-1, -1).mul(t))).rgb).mul(0.25); })() : shaftsFull;
if (q.has('noshafts')) shaftsOn.value = 0;
const lit = (q.has('noshafts') ? colorT.rgb : colorT.rgb.add(shafts.mul(shaftsOn))).mul(occl);
// the eye adapts under water: a partial white balance against the blue the water leaves (stronger deeper), as a diver's eye
// and a camera's do
const balance = uniform(new THREE.Vector3(1, 1, 1));
const smooth = traa(vec4(lit.mul(balance), 1), depthT, velT, camera);
const bloomPass = bloom(smooth, 0.22, 0.6, 0.85);
const glow = smooth.add(bloomPass);
const vignette = smoothstep(1.25, 0.35, length(uv().sub(0.5).mul(vec2(1.25, 1.0))));
post.outputNode = vec4(glow.rgb.mul(vignette.mul(0.4).add(0.6)), 1);
if (q.get('debug') === 'caustics') { const { texture3D, screenUV } = await import('three/tsl'); post.outputNode = vec4(texture3D(water.caustics.texture, vec3(screenUV.mul(vec2(0.3, 0.17)), +(q.get('slice') ?? 0.3)), 0).rgb.mul(0.3), 1); }
if (q.get('debug') === 'shafts') post.outputNode = vec4(shafts.mul(4), 1);

// ---- the ways in: the dive, directed; looking round; or flying free (W A S D, Q E, from any of them)
const ground = groundOf(manifest, packs);
const tourPath = await fetch('./data/tour.json').then(r => (r.ok ? r.json() : null)).catch(() => null);
// (the water's murk eased for the tour: clearer along the wall)
let murkFrom = 1, murkTo = 1, murkT = 0, murkSecs = 0;
const easeMurk = (m, secs) => { murkFrom = water.medium.U.murk.value; murkTo = m; murkT = 0; murkSecs = secs; if (!secs) water.medium.U.murk.value = m; };
const director = createDirector({ camera, hooks: { hour: setHour, hourTo, murkTo: easeMurk, torch: (k, st, angle) => { night.setTorch(k, st, angle); ui?.setTorch(k); } }, path: tourPath });
let mode = 'orbit';
const hint = document.getElementById('hint'), keysBar = document.getElementById('keys');
const say = text => { hint.textContent = text; };
const toOrbit = () => { mode = 'orbit'; fly.stop(); controls.enabled = true; camera.getWorldDirection(look3); controls.target.copy(camera.position).addScaledVector(look3, 8); controls.update(); document.body.classList.remove('touring'); keysBar.dataset.mode = 'orbit'; say('Drag to look around, scroll to move closer. W A S D to fly from here.'); };
const tour = () => { mode = 'tour'; fly.stop(); controls.enabled = false; document.body.classList.add('touring'); keysBar.dataset.mode = 'tour'; director.play(() => toOrbit()); };
const flyNow = () => { if (mode === 'tour') { director.stop(false); document.body.classList.remove('touring'); } mode = 'fly'; controls.enabled = false; fly.start(); keysBar.dataset.mode = 'fly'; say('Flying free: over the islands, into the lagoon, down the wall.'); };
// free flight slides along the reef: the nearer of the bottom (the fine height field) and the rock (the distance field: the
// wall, the rock pieces, the islands), the velocity into it taken away and the eye eased out to a margin, never popped
const slide = (p, v, dt) => {
  const I = manifest.inner, inside = p.x > I.origin[0] + 1 && p.z > I.origin[2] + 1 && p.x < I.origin[0] + I.dims[0] * I.dx - 1 && p.z < I.origin[2] + I.dims[1] * I.dx - 1;
  const margin = p.y < 0 ? 0.7 : 0.4;
  let d = Infinity, n = [0, 1, 0];
  if (inside) { const g = reefHeight(p.x, p.z), gx = (reefHeight(p.x + 0.25, p.z) - reefHeight(p.x - 0.25, p.z)) / 0.5, gz = (reefHeight(p.x, p.z + 0.25) - reefHeight(p.x, p.z - 0.25)) / 0.5, nl = Math.hypot(gx, 1, gz); d = (p.y - g) / nl; n = [-gx / nl, 1 / nl, -gz / nl]; }
  const ds = fish.sdf.distanceAt(p.x, p.y, p.z); if (ds < d) { d = ds; n = fish.sdf.normalAt(p.x, p.y, p.z); }
  if (d < margin) {
    const into = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; if (into < 0) { v[0] -= n[0] * into; v[1] -= n[1] * into; v[2] -= n[2] * into; }
    const k = (margin - d) * Math.min(1, dt * 6); p.x += n[0] * k; p.y += n[1] * k; p.z += n[2] * k;
  }
};
const fly = createFly(camera, renderer.domElement, { clearance, slide, ground, level: 0, onTakeOver: () => { if (!document.getElementById('start').classList.contains('gone')) return; flyNow(); } });
addEventListener('keydown', e => { if (e.code === 'Escape' && mode === 'tour') director.stop(); });
const ui = shot ? null : createUI({ visibility: water.medium.visibility, hour, onHour: setHour, onCurrent: v => { flow.set(v); surge.value = Math.max(v, 0.2); }, onMurk: v => { water.medium.U.murk.value = v; }, onTour: tour, onSwim: flyNow, onTorch: k => night.setTorch(k), onMute: m => audio.setMuted(m) });
// the sound: starts with the first click or key (browsers ask for a gesture); M mutes
const audio = createAudio();
const startAudio = () => { if (!shot && !audio.started) audio.start(); };
addEventListener('pointerdown', startAudio); addEventListener('keydown', startAudio);
addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.metaKey && !e.ctrlKey) { audio.setMuted(!audio.muted); ui?.setMuted(audio.muted); } });
animals.onBite = p => { const d = camera.position.distanceTo(p); camera.getWorldDirection(look3); const r = new THREE.Vector3().crossVectors(look3, camera.up).normalize(); audio.crunch(d, Math.max(-1, Math.min(1, r.dot(p.clone().sub(camera.position).normalize())))); };
addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.metaKey && !e.ctrlKey) { const k = (night.mode + 1) % 3; night.setTorch(k); ui?.setTorch(k); } });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
progress('compile', 0.1, 'Compiling the water and the light for your GPU…');
try { await renderer.compileAsync(scene, camera); } catch (e) { console.warn('compileAsync', e); }
progress('frames', 0, 'First frames…');

const state = (window.__demo = { ready: false, fps: 0, frame: 0, webgpu: !!renderer.backend.isWebGPUBackend });
// (for the shot tools: move the camera without reloading; and set the hour)
state.setCam = (x, y, z, tx, ty, tz) => { if (mode !== 'orbit') toOrbit(); camera.position.set(x, y, z); controls.target.set(tx, ty, tz); controls.update(); };
state.setHour = h => setHour(h);
// (what the reef's life draws now: colonies as meshes, as impostors, thinned and culled)
state.life = life.stats;
state.lifeMeshes = () => life.meshes.map(m => [m.name, m.count, m.visible]).filter(x => x[1]).concat(life.impostors.map(m => [m.name, m.geometry.instanceCount, m.visible]));
// (checking the impostor atlases: the share of each kind's atlas its frames cover)
state.lifeAtlas = async () => { const out = {}; for (const m of life.impostors) { const at = m.userData.atlas, rt = at.targets[0]; const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, at.W, at.H, 0); let c = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 127) c++; out[m.name] = +(c / (at.W * at.H)).toFixed(3); } return out; };
state.animalAt = kind => { const a = animals.animals.find(a => a.kind === kind); return a?.position ? [a.position.x, a.position.y, a.position.z, a.heading.x, a.heading.z] : null; };
state.sparks = () => night.probe();
// (where the first hero anemone's clownfish are, adults and young: for the shot tools)
state.clowns = async () => { const a = new Float32Array(await renderer.getArrayBufferAsync(fish.boids.buffers.pos.value)); return fish.clownIdx.map(i => [a[i * 4], a[i * 4 + 1], a[i * 4 + 2]].map(v => +v.toFixed(3))); };
state.jellyAt = () => night.jellies[0]?.p.toArray();
state.setTorch = k => { night.setTorch(k); ui?.setTorch(k); };
state.notchProbe = () => notch?.probe();
state.notch = () => notch ? { box: notch.box, sides: notch.sides, centre: notch.centre.toArray() } : null;
state.tourAt = T => { if (mode !== 'tour') tour(); director.seek(T); };
// (for the close-up tools: hold the fish still; the fish of a group nearest a point, with its heading; the placed organism of
// a kind nearest a point, with its size and orientation)
state.pauseFish = false;
// (the surge, for shots of what moves with it)
state.setSurge = v => { surge.value = v; };
state.setFov = f => { camera.fov = f; camera.updateProjectionMatrix(); };
state.fishNear = async (name, x, y, z) => {
  const g = name === 'anthias' ? { start: 0, end: fish.nAnthias } : name === 'clown' ? { start: fish.nAnthias, end: fish.nAnthias + fish.nClown } : fish.groups.find(g => g.name === name);
  if (!g) return null;
  const P = new Float32Array(await renderer.getArrayBufferAsync(fish.boids.buffers.pos.value)), V = new Float32Array(await renderer.getArrayBufferAsync(fish.boids.buffers.vel.value));
  let best = -1, bd = Infinity; for (let i = g.start; i < g.end; i++) { const d = Math.hypot(P[i * 4] - x, P[i * 4 + 1] - y, P[i * 4 + 2] - z); if (d < bd) { bd = d; best = i; } }
  return best < 0 ? null : { i: best, p: [P[best * 4], P[best * 4 + 1], P[best * 4 + 2]], v: [V[best * 4], V[best * 4 + 1], V[best * 4 + 2]], d: bd };
};
state.placedNear = (kind, x, y, z, skip = 0) => {
  const pl = packs.placed, k = manifest.life.kinds.indexOf(kind), list = [];
  for (let i = 0; i < pl.kind.length; i++) if (pl.kind[i] === k) list.push([Math.hypot(pl.P[i * 3] - x, pl.P[i * 3 + 1] - y, pl.P[i * 3 + 2] - z), i]);
  list.sort((a, b) => a[0] - b[0]); const i = list[skip]?.[1]; if (i === undefined) return null;
  return { p: [pl.P[i * 3], pl.P[i * 3 + 1], pl.P[i * 3 + 2]], scale: pl.scale[i], orient: pl.orient ? Array.from(pl.orient.slice(i * 4, i * 4 + 4)) : null, d: list[skip][0] };
};
let last = performance.now(), acc = 0, frames = 0, roomy = 0;
const look3 = new THREE.Vector3(), viewF = new THREE.Frustum(), viewPV = new THREE.Matrix4();
renderer.setAnimationLoop(() => {
  const now = performance.now(), dt = Math.min((now - last) / 1000, 1 / 20); last = now;
  if (mode === 'orbit') controls.update();
  director.step(now / 1000); fly.step(dt);
  if (murkSecs > 0 && murkT < murkSecs) { murkT = Math.min(murkSecs, murkT + dt); const u = murkT / murkSecs; water.medium.U.murk.value = murkFrom + (murkTo - murkFrom) * u * u * (3 - 2 * u); }
  if (hourTarget !== null) { const nh = hour + hourRate * dt; if ((hourRate > 0 && nh >= hourTarget) || (hourRate < 0 && nh <= hourTarget)) { hour = hourTarget; hourTarget = null; } else hour = nh; if (state.frame % 4 === 0 || hourTarget === null) applyTime(); }
  water.step(1 / 60, camera, state.frame);
  // (the meadows' blades and the close-up's tentacles and worms simulated only while they can be seen: in view and near enough
  // to be more than specks; out at the wall and the corner they wait as they are)
  camera.updateMatrixWorld(); viewPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); viewF.setFromProjectionMatrix(viewPV);
  const grassB = seagrass.mesh.geometry.boundingSphere, grassNear = viewF.intersectsSphere(grassB) && camera.position.distanceTo(grassB.center) - grassB.radius < 60;
  const heroesNear = camera.position.distanceTo(heroes.bound.center) - heroes.bound.radius < 45;
  flow.step(dt); if (grassNear) seagrass.step(dt); kin.step(dt, now / 1000, Math.pow(Math.max(0, Math.sin(now / 1000 * 2 * Math.PI / 8)), 2)); animals.step(dt, now / 1000, camera); animals.animals.slice(0, 16).forEach((a, k) => a.position && heroes.setDisturber(k, [a.position.x, a.position.y, a.position.z], a.length * 0.7 + 0.8)); if (heroesNear) heroes.step(dt, camera); if (!state.pauseFish) fish.step(dt, camera); fish.frame(camera);
  { const under = !!water.U.camUnder.value; breath += dt; if (under && breathing === 'in' && breath > 2.1) { breathing = 'out'; breath = 0; small.exhale(camera, mode === 'orbit' ? 0.6 : 1); audio.breath('out'); state.exhales = (state.exhales ?? 0) + 1; } else if (breathing === 'out' && breath > 2.8) { breathing = 'in'; breath = 0; audio.breath('in'); } small.step(dt, camera, under); }
  {
    const under = !!water.U.camUnder.value, dark = !!look.night;
    // (at night under water the torch comes on by itself, once)
    if (dark && under && !torchAuto) { torchAuto = true; if (night.mode === 0) { night.setTorch(1); ui?.setTorch(1); } }
    animals.animals.slice(0, 16).forEach((a, k) => a.position && night.setDisturber(k, [a.position.x, a.position.y, a.position.z], a.length * 0.6 + 0.6));
    night.step(dt, now / 1000, { night: dark, under, surge: Math.pow(Math.max(0, Math.sin(now / 1000 * 2 * Math.PI / 8)), 6), balance: balance.value });
    bloomPass.strength.value = dark && under ? 0.6 : 0.22; bloomPass.threshold.value = dark && under ? 0.55 : 0.85;
    if (fish.byName.flashlight) { fish.byName.flashlight.visible = dark; if (fish.byName.flashlight.userData.near) fish.byName.flashlight.userData.near.visible = dark; }
    fish.setNight(dark);
    const I = manifest.plan.ISLAND, rim = Math.hypot(camera.position.x - I.x, camera.position.z - I.z) - I.r * 1.15;
    audio.step(dt, { under, depth: Math.max(0, -camera.position.y), night: dark, nearSurf: 1 - Math.min(1, Math.max(0, (rim - 5) / 60)) });
  }
  life.step(camera, water.U.camUnder.value ? 70 : 400);
  if (polyps && !q.has('nopolyps')) { polyps.step(camera); state.polyps = polyps.count; }
  if (q.has('nolife')) life.group.visible = false;
  // the eye adapts: brighter under water, brighter still deeper, and a partial white balance
  { const d = water.U.camUnder.value && !look.night ? water.medium.cpu.down(Math.max(0, -camera.position.y) + 2.5) : [1, 1, 1], wb = d.map(v => Math.pow(1 / Math.max(v, 0.08), 0.8)); balance.value.set(wb[0] / wb[1], 1, wb[2] / wb[1]);
    // (the environment's light tinted by the inverse of that balance: what reaches the reef of the sky's light, which the eye
    // then sees as white; the hemisphere's light from below likewise)
    envTint.value.setRGB(Math.pow(wb[1] / wb[0], envK), 1, Math.pow(wb[1] / wb[2], envK)); hemi.groundColor.copy(look.hemi).multiplyScalar(0.25).multiply(groundTint.copy(envTint.value)); }
  const under = water.U.camUnder.value, depthNow = Math.max(0, -camera.position.y);
  renderer.toneMappingExposure = baseExposure * (under ? 1.15 + Math.min(depthNow, 30) * 0.025 : 1);
  jungle.group.visible = !q.has('nojungle') && (!under || camera.position.y > -6); if (jungle.group.visible) jungle.step(camera);
  sky.dome.position.copy(camera.position);
  // the sun's shadows cover 90 m round where the camera looks (snapped so they do not crawl)
  camera.getWorldDirection(look3); look3.multiplyScalar(20).add(camera.position); look3.set(Math.round(look3.x / 2) * 2, Math.round(look3.y / 2) * 2, Math.round(look3.z / 2) * 2);
  sun.target.position.copy(look3); sun.position.copy(look3).addScaledVector(look.sun, 150); sun.target.updateMatrixWorld();
  notch?.step(dt, camera); notch?.update(camera);
  post.render();
  if (q.has('gputime') && state.frame % 20 === 10) {
    const read = type => renderer.resolveTimestampsAsync(type).then(total => { const pool = renderer.backend.timestampQueryPool?.[type]; const f = pool?.frames?.[pool.frames.length - 1]; const passes = pool ? [...pool.timestamps].filter(([k]) => k.endsWith(`:f${f}`)).map(([k, v]) => [k.replace(/:f\d+$/, ''), +v.toFixed(3)]).sort((a, b) => b[1] - a[1]) : []; state.gpu = { ...(state.gpu ?? {}), [type]: +(total ?? 0).toFixed(3), [type + 'Passes']: passes.slice(0, 10) }; });
    read('render'); read('compute');
  }
  frames++; acc += dt;
  if (acc > 1) {
    state.fps = Math.round(frames / acc); frames = 0; acc = 0;
    if (!fixedScale && state.frame > 300) { const cap = Math.min(devicePixelRatio, 1.5); if (state.fps < 50 && pixelScale > 0.6) { pixelScale = Math.max(0.6, pixelScale - 0.15); renderer.setPixelRatio(pixelScale); } else if (state.fps >= 59 && pixelScale < cap && ++roomy > 4) { pixelScale = Math.min(cap, pixelScale + 0.1); renderer.setPixelRatio(pixelScale); roomy = 0; } }
    state.scale = pixelScale;
  }
  state.under = water.U.camUnder.value; state.cam = camera.position.toArray().map(v => +v.toFixed(4)); state.mode = mode; state.tourTime = director.active ? director.lastT : null;
  state.frame++; if (state.frame > 3) state.ready = true;
  if (state.frame === 30) { progress('frames', 1, ''); document.getElementById('watch').disabled = false; document.getElementById('explore').disabled = false; }
});
if (!shot) { document.getElementById('watch').onclick = () => { document.getElementById('start').classList.add('gone'); tour(); }; document.getElementById('explore').onclick = () => { document.getElementById('start').classList.add('gone'); flyNow(); }; }
if (q.has('tour')) setTimeout(() => { document.getElementById('start').classList.add('gone'); tour(); }, 500);
