import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { scatterForest } from '../src/forestDetail.js';

test('wasteland scatter uses curved multi-segment dry tufts instead of sparse triangles', () => {
  const result = scatterForest(new THREE.Scene(), { radius: 8 });
  const tufts = result.group.children.filter(o => o.userData.detailKind === 'dry-tuft');
  assert.equal(tufts.length, 2);
  assert.equal(result.counts.tufts, 360);
  for (const mesh of tufts) {
    assert.ok(mesh.geometry.attributes.position.count >= 14 * 6 * 3, 'curved blades have multiple segments');
    assert.equal(mesh.material.side, THREE.DoubleSide);
    assert.ok(mesh.material.color.r < 1 && mesh.material.color.b < mesh.material.color.r, 'base tint prevents dry grass lighting to white');
    const color = new THREE.Color();
    mesh.getColorAt(0, color);
    assert.ok(color.r >= color.g * 0.9, 'dry grass is straw/olive rather than saturated lawn green');
    assert.ok(color.r > color.b * 1.15);
  }
});

test('wasteland scatter adds small grounded pebbles and earth clods', () => {
  const result = scatterForest(new THREE.Scene(), { radius: 8 });
  assert.equal(result.counts.pebbles, 180);
  assert.equal(result.counts.clods, 90);
  const pebbles = result.group.children.find(o => o.userData.detailKind === 'pebbles');
  const clods = result.group.children.find(o => o.userData.detailKind === 'clods');
  assert.equal(pebbles.count, 180);
  assert.equal(clods.count, 90);
  for (const mesh of [pebbles, clods]) {
    assert.equal(mesh.userData.forestMaterial, 'Rock');
    assert.ok(mesh.receiveShadow);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      assert.ok(matrix.elements.every(Number.isFinite));
      assert.ok(Math.abs(matrix.elements[13]) < 0.08, 'small debris remains grounded');
    }
  }
});
