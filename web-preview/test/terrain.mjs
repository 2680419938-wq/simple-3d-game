import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const terrain = await import('../src/terrain.js').catch(() => ({}));

test('terrain relief tessellates a flat ground and keeps collision-scale height bounded', () => {
  assert.equal(typeof terrain.applyTerrainRelief, 'function');
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150).rotateX(-Math.PI / 2));
  ground.userData.forestMaterial = 'Ground';
  const root = new THREE.Group();
  root.add(ground);
  const count = terrain.applyTerrainRelief(root, { segments: 32, amplitude: 0.04 });
  const p = ground.geometry.attributes.position;
  assert.equal(count, 1);
  assert.equal(p.count, 33 * 33);
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < p.count; i++) {
    min = Math.min(min, p.getY(i));
    max = Math.max(max, p.getY(i));
  }
  assert.ok(max > 0.005 && min < -0.005, 'geometry has actual positive and negative relief');
  assert.ok(max <= 0.04 && min >= -0.04, 'small relief does not invalidate flat-ground collision');
  assert.equal(ground.geometry.attributes.uv.count, p.count);
  assert.ok(ground.geometry.index.count > 0);
});

test('terrain relief samples repeated height data and is idempotent', () => {
  const image = { data: new Uint8Array([0, 64, 128, 255]), width: 2, height: 2 };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
  ground.userData.forestMaterial = 'Ground';
  const root = new THREE.Group();
  root.add(ground);
  const displacementMap = { image };
  assert.equal(terrain.applyTerrainRelief(root, { segments: 4, amplitude: 0.04, repeat: 2, displacementMap }), 1);
  const geometry = ground.geometry;
  assert.equal(terrain.applyTerrainRelief(root, { displacementMap }), 0);
  assert.equal(ground.geometry, geometry);
  assert.ok(geometry.attributes.position.array.some(Number.isFinite));
});

test('terrain look adds low-frequency world-space variation without green tint', () => {
  assert.equal(typeof terrain.enhanceTerrainLook, 'function');
  const material = new THREE.MeshStandardMaterial();
  let previousCalled = false;
  material.onBeforeCompile = () => { previousCalled = true; };
  terrain.enhanceTerrainLook(material);
  terrain.enhanceTerrainLook(material);
  const shader = {
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <map_fragment>\n#include <roughnessmap_fragment>\n}',
    uniforms: {},
  };
  material.onBeforeCompile(shader);
  assert.ok(previousCalled, 'existing PBR shader customization is preserved');
  assert.match(shader.vertexShader, /vTerrainWorld/);
  assert.match(shader.fragmentShader, /terrainMacro/);
  assert.match(shader.fragmentShader, /diffuseColor\.rgb \*=/);
  assert.equal((shader.vertexShader.match(/varying vec3 vTerrainWorld;/g) || []).length, 1);
  assert.equal((shader.fragmentShader.match(/float terrainMacro\(vec2 p\)/g) || []).length, 1);
});
