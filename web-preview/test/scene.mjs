import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as forest from '../src/forest.js';
import * as postfx from '../src/postfx.js';

test('forest look restores morning contrast without changing light direction', () => {
  const scene = new THREE.Scene();
  const renderer = { toneMappingExposure: 0 };
  const look = forest.setupForestLook(scene, renderer);
  const hemi = scene.children.find(o => o.isHemisphereLight);
  assert.equal(renderer.toneMappingExposure, 0.86);
  assert.equal(scene.fog.density, 0.014);
  assert.equal(look.sun.intensity, 2.10);
  assert.equal(hemi.intensity, 0.35);
  assert.equal(scene.environmentIntensity, 0.42);
  assert.equal(look.sun.castShadow, true);
  assert.deepEqual(look.sunDir.toArray(), new THREE.Vector3(-0.55, 0.22, -0.8).normalize().toArray());
});

test('atmosphere stays subtle enough to preserve scene contrast', () => {
  assert.equal(forest.FOREST_ATMO_SCALE, 0.045);
});

test('bloom defaults preserve bright skills without washing the scene', () => {
  assert.deepEqual(postfx.BLOOM_DEFAULTS, { strength: 0.32, radius: 0.38, threshold: 1.05 });
});
