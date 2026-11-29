// 后处理：Bloom（只让高亮区域发光）+ 供光柱用的场景深度图（软粒子式遮挡）。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const BLOOM_DEFAULTS = { strength: 0.32, radius: 0.38, threshold: 1.05 };
export const GTAO_DEFAULTS = { radius: 0.25, distanceExponent: 1, thickness: 1, scale: 1 };

export function resolveAOEnabled(params) {
  return params.get('ao') !== '0';
}

/** Hide non-occluders only for GTAO; the beauty and soft-particle depth passes stay unchanged. */
export function withAOOccluders(scene, render) {
  const hidden = [];
  scene.traverse(object => {
    if (!object.isMesh || !object.visible) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const occludes = object.userData.aoOccluder !== false && materials.every(material =>
      material && !material.transparent && material.userData?.aoOccluder !== false
    );
    if (!occludes) {
      object.visible = false;
      hidden.push(object);
    }
  });
  try { return render(); }
  finally { for (const object of hidden) object.visible = true; }
}

export function createPostFX(renderer, scene, camera, opts = {}) {
  const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(buf.x, buf.y, {
    type: THREE.HalfFloatType, samples: 4, depthBuffer: true,
  });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  // 场景 pass 之后立刻取一次 renderer.info，供 HUD 读（后面 bloom/output pass 会重置它）
  const info = { triangles: 0, calls: 0 };
  const baseRender = renderPass.render.bind(renderPass);
  renderPass.render = (r, wb, rb, dt, mask) => {
    baseRender(r, wb, rb, dt, mask);
    info.triangles = r.info.render.triangles;
    info.calls = r.info.render.calls;
  };
  const aoScale = opts.aoScale ?? 0.5;
  const aoPass = new GTAOPass(
    scene, camera,
    Math.max(1, Math.floor(buf.x * aoScale)), Math.max(1, Math.floor(buf.y * aoScale)),
    undefined, { ...GTAO_DEFAULTS, samples: 8 },
  );
  aoPass.enabled = opts.ao ?? true;
  // 光柱与技能透明特效不进入 AO 法线/深度通道，避免把雾片当成实体遮挡。
  const baseAORender = aoPass.render.bind(aoPass);
  aoPass.render = (r, wb, rb, dt, mask) => {
    const previousMask = camera.layers.mask;
    camera.layers.set(0);
    try { withAOOccluders(scene, () => baseAORender(r, wb, rb, dt, mask)); }
    finally { camera.layers.mask = previousMask; }
  };
  composer.addPass(aoPass);
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(buf.x, buf.y),
    opts.strength ?? BLOOM_DEFAULTS.strength,
    opts.radius ?? BLOOM_DEFAULTS.radius,
    opts.threshold ?? BLOOM_DEFAULTS.threshold
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // 光柱的软遮挡：把场景深度渲到一张半分辨率 RT（只写深度，不写颜色）
  const depthScale = opts.depthScale ?? 0.5;
  const depthTexture = new THREE.DepthTexture(1, 1);
  const depthRT = new THREE.WebGLRenderTarget(1, 1, { depthTexture, depthBuffer: true });
  const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  const depth = { texture: depthTexture, res: new THREE.Vector2(1, 1), near: camera.near, far: camera.far };

  function syncSize() {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(1, Math.floor(s.x * depthScale));
    const h = Math.max(1, Math.floor(s.y * depthScale));
    if (depthRT.width !== w || depthRT.height !== h) depthRT.setSize(w, h);
    depth.res.set(s.x, s.y);          // gl_FragCoord 空间（与 composer 主渲染目标一致）
    depth.near = camera.near;
    depth.far = camera.far;
  }

  function renderDepth() {
    syncSize();
    const prevMask = camera.layers.mask;
    camera.layers.set(0);             // 跳过 layer1 的光柱/雾片自身
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(depthRT);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    camera.layers.mask = prevMask;
  }

  function syncAOSize() {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(1, Math.floor(s.x * aoScale));
    const h = Math.max(1, Math.floor(s.y * aoScale));
    if (aoPass.width !== w || aoPass.height !== h) aoPass.setSize(w, h);
  }

  function resize() {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
    syncAOSize();
    syncSize();
  }

  resize();

  return {
    depth,
    bloom,
    aoPass,
    passes: composer.passes,
    info,
    setEnabled(on) { bloom.enabled = on; },
    setAOEnabled(on) { aoPass.enabled = on; },
    renderDepth,
    render() { composer.render(); },
    resize,
  };
}