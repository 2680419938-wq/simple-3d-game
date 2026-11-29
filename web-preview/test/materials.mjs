import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const materials = await import('../src/materials.js').catch(() => ({}));

function fakeMaps() {
  const set = () => ({ map: new THREE.Texture(), normalMap: new THREE.Texture(), roughnessMap: new THREE.Texture() });
  const ground = set();
  ground.displacementMap = new THREE.Texture();
  return { ground, bark: set(), rock: set() };
}

test('PBR loader requests ten local maps including ground displacement', async () => {
  assert.equal(typeof materials.loadPbrMaps, 'function');
  const original = THREE.TextureLoader.prototype.load;
  const urls = [];
  THREE.TextureLoader.prototype.load = function (url, onLoad) {
    urls.push(url);
    const texture = new THREE.Texture();
    texture.name = url;
    queueMicrotask(() => onLoad?.(texture));
    return texture;
  };
  try {
    const maps = await materials.loadPbrMaps({});
    assert.equal(urls.length, 10);
    assert.ok(urls.includes('/materials/Ground048_Color.jpg'));
  assert.ok(urls.includes('/materials/Ground048_Displacement.jpg'));
    assert.ok(urls.includes('/materials/Bark014_NormalGL.jpg'));
    assert.ok(urls.includes('/materials/Rock035_Roughness.jpg'));
    for (const set of Object.values(maps)) {
      assert.equal(set.map.colorSpace, THREE.SRGBColorSpace);
      assert.equal(set.normalMap.colorSpace, THREE.NoColorSpace);
      assert.equal(set.roughnessMap.colorSpace, THREE.NoColorSpace);
      assert.equal(set.map.wrapS, THREE.RepeatWrapping);
      assert.equal(set.normalMap.wrapT, THREE.RepeatWrapping);
    }
  } finally {
    THREE.TextureLoader.prototype.load = original;
  }
});

test('one damaged PBR set falls back independently and disposes its textures', async () => {
  const original = THREE.TextureLoader.prototype.load;
  const loaded = [];
  THREE.TextureLoader.prototype.load = function (url, onLoad, onProgress, onError) {
    const texture = new THREE.Texture();
    texture.name = url;
    texture.disposedForTest = false;
    texture.dispose = () => { texture.disposedForTest = true; };
    loaded.push(texture);
    queueMicrotask(() => {
      if (url === '/materials/Ground048_NormalGL.jpg') onError?.(new Error('missing map'));
      else onLoad?.(texture);
    });
    return texture;
  };
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = message => warnings.push(String(message));
  try {
    const maps = await materials.loadPbrMaps({});
    assert.equal(maps.ground, null);
    assert.ok(maps.bark);
    assert.ok(maps.rock);
    for (const texture of loaded.filter(t => t.name.includes('Ground048'))) {
      assert.equal(texture.disposedForTest, true, texture.name);
    }
    assert.equal(warnings.length, 1);
  } finally {
    console.warn = originalWarn;
    THREE.TextureLoader.prototype.load = original;
  }
});

test('forest PBR application preserves non-PBR leaves and sets physical maps', () => {
  assert.equal(typeof materials.applyForestMaterials, 'function');
  const root = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry().rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.95 }));
  ground.userData.forestMaterial = 'Ground';
  ground.userData.pbrRepeat = 24;
  const bark = new THREE.Mesh(new THREE.CylinderGeometry(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }));
  bark.userData.forestMaterial = 'Bark';
  bark.userData.pbrRepeat = 2;
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ color: 0x336622 }));
  leaf.userData.forestMaterial = 'Leaf';
  root.add(ground, bark, leaf);
  const maps = fakeMaps();
  materials.applyForestMaterials(root, maps);
  assert.equal(ground.material.map.image, maps.ground.map.image);
  assert.notEqual(ground.material.map, maps.ground.map);
  assert.equal(ground.material.normalMap.image, maps.ground.normalMap.image);
  assert.equal(ground.material.roughnessMap.image, maps.ground.roughnessMap.image);
  assert.equal(ground.material.roughness, 1);
  assert.deepEqual(ground.material.map.repeat.toArray(), [24, 24]);
  assert.ok(ground.geometry.attributes.position.count > 1000, 'ground is tessellated for real relief');
  assert.equal(ground.material.displacementMap, null, 'CPU relief avoids double displacement');
  assert.equal(bark.material.map.image, maps.bark.map.image);
  assert.equal(bark.material.side, THREE.DoubleSide);
  assert.deepEqual(bark.material.map.repeat.toArray(), [2, 2]);
  assert.equal(leaf.material.map, null);
  assert.equal(leaf.material.color.getHex(), 0x336622);
  const shader = { vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}', fragmentShader: '#include <common>\nvoid main() {\n#include <map_fragment>\n#include <roughnessmap_fragment>\n}', uniforms: {} };
  ground.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /roughnessFactor = max\(roughnessFactor, 0\.68\);/);
});

test('ground relief and macro variation survive a Ground048 loading failure', () => {
  const root = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0x554b40 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material);
  ground.userData.forestMaterial = 'Ground';
  root.add(ground);
  const changed = materials.applyForestMaterials(root, { ground: null, bark: null, rock: null });
  assert.equal(changed, 0, 'fallback must not be reported as a PBR material');
  assert.equal(ground.userData.terrainRelief, true);
  assert.ok(ground.geometry.attributes.position.count > 4);
  assert.equal(material.color.getHex(), 0x554b40, 'procedural fallback tint is preserved');
  assert.equal(material.userData.terrainLookEnhanced, true);
});

test('PBR application clears stale GPU displacement on ground bark and rock', () => {
  const root = new THREE.Group();
  for (const kind of ['Ground', 'Bark', 'Rock']) {
    const material = new THREE.MeshStandardMaterial();
    material.displacementMap = new THREE.Texture();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material);
    mesh.userData.forestMaterial = kind;
    root.add(mesh);
  }
  materials.applyForestMaterials(root, fakeMaps());
  for (const mesh of root.children) assert.equal(mesh.material.displacementMap, null, mesh.userData.forestMaterial);
});
