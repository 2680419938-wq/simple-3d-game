import * as THREE from 'three';

function fract(value) { return value - Math.floor(value); }

function heightSampler(texture) {
  const source = texture?.image;
  if (!source) return null;
  let data = source.data;
  let width = source.width;
  let height = source.height;
  if (!data && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width = Math.min(256, source.width || 256);
    canvas.height = height = Math.min(256, source.height || 256);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(source, 0, 0, width, height);
    data = context.getImageData(0, 0, width, height).data;
  }
  if (!data || !width || !height) return null;
  const stride = data.length === width * height ? 1 : 4;
  return (u, v) => {
    const x = fract(u) * (width - 1);
    const y = fract(v) * (height - 1);
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
    const tx = x - x0, ty = y - y0;
    const at = (xx, yy) => data[(yy * width + xx) * stride] / 255;
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(x0, y0), at(x1, y0), tx),
      THREE.MathUtils.lerp(at(x0, y1), at(x1, y1), tx), ty);
  };
}

/** Tessellate only visual ground; relief stays below 4 cm so gameplay collision remains flat. */
export function applyTerrainRelief(root, options = {}) {
  if (!root) return 0;
  let changed = 0;
  const targets = [];
  root.traverse(object => {
    if (object.isMesh && object.userData.forestMaterial === 'Ground' && !object.userData.terrainRelief) targets.push(object);
  });
  for (const object of targets) {
    object.geometry.computeBoundingBox();
    const bounds = object.geometry.boundingBox;
    const width = bounds.max.x - bounds.min.x;
    const depth = bounds.max.z - bounds.min.z;
    if (!(width > 0 && depth > 0)) continue;
    const segments = options.segments || Math.min(192, Math.max(32, Math.round(Math.max(width, depth) * 1.1)));
    const geometry = new THREE.PlaneGeometry(width, depth, segments, segments).rotateX(-Math.PI / 2);
    geometry.translate((bounds.min.x + bounds.max.x) / 2, 0, (bounds.min.z + bounds.max.z) / 2);
    const p = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const amplitude = options.amplitude ?? 0.038;
    const repeat = options.repeat || object.userData.pbrRepeat || 24;
    const sample = heightSampler(options.displacementMap);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const u = (x - bounds.min.x) / width;
      const v = (z - bounds.min.z) / depth;
      const broad = Math.sin(x * 0.41 + z * 0.17) * Math.cos(z * 0.33 - x * 0.09);
      const grain = sample ? sample(u * repeat, v * repeat) - 0.5
        : Math.sin(x * 2.13 + Math.cos(z * 1.7)) * Math.cos(z * 2.41 - x * 0.37) * 0.5;
      p.setY(i, amplitude * (grain * 0.8 + broad * 0.2));
      uv.setXY(i, u, v);
    }
    p.needsUpdate = true;
    uv.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    object.geometry.dispose();
    object.geometry = geometry;
    object.userData.terrainRelief = true;
    changed++;
  }
  return changed;
}

/** Large, non-repeating colour/roughness variation sits above the small tiled soil grains. */
export function enhanceTerrainLook(material) {
  if (material.userData.terrainLookEnhanced) return material;
  material.userData.terrainLookEnhanced = true;
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    previous?.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrainWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainWorld = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vTerrainWorld;
float terrainMacro(vec2 p) {
  float a = sin(p.x * 0.17 + sin(p.y * 0.11));
  float b = sin(p.y * 0.29 - p.x * 0.07 + sin(p.x * 0.13));
  float c = sin((p.x + p.y) * 0.061);
  return clamp(0.5 + a * 0.20 + b * 0.18 + c * 0.12, 0.0, 1.0);
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float terrainVariation = terrainMacro(vTerrainWorld.xz);
vec3 terrainDry = vec3(1.08, 1.035, 0.96);
vec3 terrainDamp = vec3(0.68, 0.72, 0.73);
diffuseColor.rgb *= mix(terrainDamp, terrainDry, terrainVariation);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (terrainMacro(vTerrainWorld.xz) - 0.5) * 0.12, 0.68, 1.0);`);
  };
  material.customProgramCacheKey = function () { return (previousKey?.call(this) || '') + '-terrain-v1'; };
  material.needsUpdate = true;
  return material;
}
