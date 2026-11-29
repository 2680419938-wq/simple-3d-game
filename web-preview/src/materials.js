import * as THREE from 'three';

export const PBR_ASSETS = {
  ground: 'Ground037',
  bark: 'Bark014',
  rock: 'Rock035',
};

function textureDefaults(texture, srgb) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return texture;
}

export async function loadPbrMaps(manager = THREE.DefaultLoadingManager) {
  const loader = new THREE.TextureLoader(manager);
  async function loadSet(asset) {
    const load = kind => new Promise((resolve, reject) => {
      let texture;
      texture = loader.load(`/materials/${asset}_${kind}.jpg`, resolve, undefined, error => {
        texture?.dispose();
        reject(error);
      });
    });
    const results = await Promise.allSettled([
      load('Color'), load('NormalGL'), load('Roughness'),
    ]);
    if (results.some(result => result.status === 'rejected')) {
      for (const result of results) {
        if (result.status === 'fulfilled') result.value.dispose();
      }
      console.warn(`[PBR] ${asset} unavailable; keeping its procedural material.`);
      return null;
    }
    const [map, normalMap, roughnessMap] = results.map(result => result.value);
    textureDefaults(map, true);
    textureDefaults(normalMap, false);
    textureDefaults(roughnessMap, false);
    return { map, normalMap, roughnessMap };
  }
  const [ground, bark, rock] = await Promise.all(Object.values(PBR_ASSETS).map(loadSet));
  return { ground, bark, rock };
}

function repeatedMaps(set, repeat) {
  const maps = {};
  for (const key of ['map', 'normalMap', 'roughnessMap']) {
    const texture = set[key].clone();
    texture.repeat.set(repeat, repeat);
    texture.needsUpdate = true;
    maps[key] = texture;
  }
  return maps;
}

export function applyForestMaterials(root, maps) {
  if (!root || !maps) return 0;
  const cache = new Map();
  let changed = 0;
  root.traverse((object) => {
    if (!object.isMesh) return;
    const kind = object.userData.forestMaterial;
    const setName = kind === 'Ground' ? 'ground' : kind === 'Bark' ? 'bark' : kind === 'Rock' ? 'rock' : null;
    if (!setName || !maps[setName]) return;
    const repeat = object.userData.pbrRepeat || 1;
    const cacheKey = `${setName}:${repeat}`;
    if (!cache.has(cacheKey)) cache.set(cacheKey, repeatedMaps(maps[setName], repeat));
    const textures = cache.get(cacheKey);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      if (!material || !material.isMeshStandardMaterial) continue;
      Object.assign(material, textures);
      material.color.setHex(0xffffff);
      material.roughness = 1;
      material.metalness = 0;
      material.normalScale.set(setName === 'bark' ? 0.8 : 0.75, setName === 'bark' ? 0.8 : 0.75);
      const roughnessFloor = { ground: 0.68, bark: 0.72, rock: 0.65 }[setName];
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, ${roughnessFloor.toFixed(2)});`,
        );
      };
      material.customProgramCacheKey = () => `forest-pbr-${setName}-${roughnessFloor}`;
      material.needsUpdate = true;
      changed++;
    }
  });
  return changed;
}
