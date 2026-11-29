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

test('GTAO defaults use subtle world-space occlusion', () => {
  assert.deepEqual(postfx.GTAO_DEFAULTS, { radius: 0.25, distanceExponent: 1, thickness: 1, scale: 1 });
});

test('AO is enabled by default and ao=0 is the explicit opt-out', () => {
  assert.equal(postfx.resolveAOEnabled(new URLSearchParams()), true);
  assert.equal(postfx.resolveAOEnabled(new URLSearchParams('ao=1')), true);
  assert.equal(postfx.resolveAOEnabled(new URLSearchParams('ao=0')), false);
});

test('AO g-buffer excludes transparent effects and swaying vegetation only during its render', () => {
  assert.equal(typeof postfx.withAOOccluders, 'function');
  const scene = new THREE.Scene();
  const opaque = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const transparent = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3 }));
  const vegetation = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
  vegetation.material.userData.aoOccluder = false;
  const alreadyHidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  alreadyHidden.visible = false;
  scene.add(opaque, transparent, vegetation, alreadyHidden);
  const result = postfx.withAOOccluders(scene, () => {
    assert.equal(opaque.visible, true);
    assert.equal(transparent.visible, false);
    assert.equal(vegetation.visible, false);
    assert.equal(alreadyHidden.visible, false);
    return 7;
  });
  assert.equal(result, 7);
  assert.equal(opaque.visible, true);
  assert.equal(transparent.visible, true);
  assert.equal(vegetation.visible, true);
  assert.equal(alreadyHidden.visible, false);
});

test('postfx places half-resolution GTAO before bloom and exposes its switch', () => {
  const previousWindow = globalThis.window;
  globalThis.window = { innerWidth: 1280, innerHeight: 720 };
  try {
    let width = 1280, height = 720;
    const renderer = { getDrawingBufferSize: v => v.set(width, height), getPixelRatio: () => 1 };
    const fx = postfx.createPostFX(renderer, new THREE.Scene(), new THREE.PerspectiveCamera());
    assert.deepEqual(fx.passes.map(p => p.constructor.name), ['RenderPass', 'GTAOPass', 'UnrealBloomPass', 'OutputPass']);
    assert.equal(fx.aoPass.width, 640);
    assert.equal(fx.aoPass.height, 360);
    assert.equal(fx.aoPass.gtaoMaterial.uniforms.radius.value, 0.25);
    assert.equal(fx.aoPass.gtaoMaterial.uniforms.distanceExponent.value, 1);
    assert.equal(fx.aoPass.gtaoMaterial.uniforms.thickness.value, 1);
    assert.equal(fx.aoPass.gtaoMaterial.uniforms.scale.value, 1);
    assert.equal(fx.aoPass.gtaoMaterial.defines.SAMPLES, 8);
    assert.equal(fx.aoPass.enabled, true);
    fx.setAOEnabled(false);
    assert.equal(fx.aoPass.enabled, false);
    fx.setEnabled(false);
    assert.equal(fx.bloom.enabled, false);
    assert.equal(fx.aoPass.enabled, false);
    width = 800; height = 600;
    globalThis.window.innerWidth = width;
    globalThis.window.innerHeight = height;
    fx.resize();
    assert.equal(fx.aoPass.width, 400);
    assert.equal(fx.aoPass.height, 300);
    const off = postfx.createPostFX(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), { ao: false });
    assert.equal(off.aoPass.enabled, false);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
