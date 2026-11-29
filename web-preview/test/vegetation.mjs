import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  WIND_STRENGTH,
  createVegetationUniforms,
  updateVegetationUniforms,
  enhanceVegetationMaterial,
} from '../src/vegetation.js';
import { scatterForest } from '../src/forestDetail.js';

test('shared vegetation uniforms normalize sun and support a zero-wind A/B', () => {
  const uniforms = createVegetationUniforms(new THREE.Vector3(2, 0, 0));
  assert.equal(uniforms.uTime.value, 0);
  assert.equal(uniforms.uWindStrength.value, WIND_STRENGTH);
  assert.equal(uniforms.uSunDirection.value.x, 1);
  updateVegetationUniforms(uniforms, 2.5, 0);
  assert.equal(uniforms.uTime.value, 2.5);
  assert.equal(uniforms.uWindStrength.value, 0);
  updateVegetationUniforms(uniforms, 3.5, 1);
  assert.equal(uniforms.uTime.value, 3.5);
  assert.equal(uniforms.uWindStrength.value, WIND_STRENGTH);
});

test('vegetation material adds anchored instanced wind and subtle backlight', () => {
  const uniforms = createVegetationUniforms();
  const material = new THREE.MeshStandardMaterial({ color: 0x557744 });
  assert.equal(enhanceVegetationMaterial(material, uniforms, { height: 0.65, amount: 1, translucency: 0.24 }), material);
  assert.equal(enhanceVegetationMaterial(material, uniforms), material, 'enhancement is idempotent');
  assert.equal(material.side, THREE.DoubleSide);
  assert.equal(material.userData.vegetationEnhanced, true);
  assert.ok(material.emissiveIntensity > 0);
  const shader = {
    uniforms: {},
    vertexShader: '#include <begin_vertex>\n#include <defaultnormal_vertex>',
    fragmentShader: '#include <lights_fragment_end>',
  };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uTime, uniforms.uTime);
  assert.equal(shader.uniforms.uWindStrength, uniforms.uWindStrength);
  assert.match(shader.vertexShader, /smoothstep\(0\.0, 0\.650, max\(position\.y, 0\.0\)\)/);
  assert.match(shader.vertexShader, /instanceMatrix\[3\]\.xyz/);
  assert.match(shader.vertexShader, /transformed\.x \+= vegetationSway/);
  assert.match(shader.vertexShader, /vVegetationNormal/);
  assert.match(shader.fragmentShader, /vegetationBacklight/);
  assert.match(shader.fragmentShader, /reflectedLight\.indirectDiffuse \+= diffuseColor\.rgb \* vegetationBacklight \* 0\.240/);
});

test('forest detail tags rocks and wood for PBR and enhances only tufts', () => {
  const scene = new THREE.Scene();
  const vegetation = createVegetationUniforms();
  const detail = scatterForest(scene, { boxes: [], radius: 6, vegetation });
  let tufts = 0, rocks = 0, wood = 0;
  detail.group.traverse(object => {
    if (object.userData.forestMaterial === 'Rock') rocks++;
    if (object.userData.forestMaterial === 'Bark') wood++;
    if (object.material?.userData.vegetationEnhanced) tufts++;
  });
  assert.equal(tufts, 2);
  assert.equal(rocks, 3);
  assert.equal(wood, 2);
  assert.equal(detail.vegetationMaterials, 1);
});
