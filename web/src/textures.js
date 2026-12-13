// The photo-scanned materials (CC0, ambientCG; tools/textures.mjs fetches them): colour, normal and AO/roughness/height.
import * as THREE from 'three/webgpu';

const loader = new THREE.TextureLoader(), cache = new Map();
export async function loadSet(name, onLoaded = () => {}) {
  if (cache.has(name)) return cache.get(name);
  const ld = async (file, srgb) => { const t = await loader.loadAsync(`./textures/${file}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; onLoaded(); return t; };
  const p = Promise.all([ld(`${name}_color.jpg`, true), ld(`${name}_normal.jpg`, false), ld(`${name}_orm.jpg`, false)]).then(([color, normal, orm]) => ({ color, normal, orm }));
  cache.set(name, p);
  return p;
}
