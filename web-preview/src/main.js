
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createWorld, stepVertical } from './world.js';
import { setupForestLook, loadForest, FOREST_ATMO_SCALE } from './forest.js';
import { forestGroundMaterial, groundMaps, barkMaps } from './textures.js';
import { scatterForest } from './forestDetail.js';
import { addAtmo } from './atmo.js';
import { createPostFX, BLOOM_DEFAULTS, resolveAOEnabled } from './postfx.js';
import { loadPbrMaps, applyForestMaterials } from './materials.js';
import { createVegetationUniforms, updateVegetationUniforms } from './vegetation.js';
import { createVfx } from './vfx.js';
import { createSkills } from './skills.js';
import { Progression, SKILL_META, POOL, RANGE, BALANCE, BOSS, wavePlan, cardText } from './progression.js';
import { createHud, skillIcon, cardPresentation, runSummary } from './hud.js';
import { clearDistance, approachAngle, yawToLookAt } from './camera.js';
import { createAudio, renderProbe, castSound, impactSound, panFor, attenuation, SOUNDS } from './audio.js';
import { loadEnemyVariants, Enemy, ENEMY, TYPES, TYPE_KEYS } from './enemy.js';
import { Hitstop, HITSTOP } from './feedback.js';
import { createDamageNumbers } from './damage.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e1116);
scene.fog = new THREE.Fog(0x0e1116, 22, 60);

const params = new URLSearchParams(location.search);

// ?texpreview=1：把程序化生成的地面/树皮贴图直接铺在页面上（只看贴图，不进 3D）
if (params.has('texpreview')) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:99;background:#101216;display:flex;align-items:center;justify-content:center;gap:18px';
  const g = groundMaps(), b = barkMaps();
  for (const t of [g.map, b.map]) {
    const c = t.image;
    c.style.cssText = 'width:430px;height:430px;object-fit:cover;box-shadow:0 0 0 1px #333';
    box.appendChild(c);
  }
  document.body.appendChild(box);
}
const useForest = params.get('scene') !== 'arena';   // 默认森林场景，?scene=arena 回木箱场地
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 520);   // 48 太窄，追尾镜头下侧后方来的僵尸完全看不见
camera.layers.enable(1);            // layer1 = demo 技能特效（闪电/粒子/贴花都在 VFX 层）
camera.layers.enable(2);            // layer2 = 事件特效，故意排除在光柱用的深度通道外

const pmrem = new THREE.PMREMGenerator(renderer);
const roomEnvironment = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = roomEnvironment.texture;
if (useForest) {
  new RGBELoader().load('/materials/forest_slope_1k.hdr', (hdr) => {
    const forestEnvironment = pmrem.fromEquirectangular(hdr);
    scene.environment = forestEnvironment.texture;
    roomEnvironment.dispose();
    hdr.dispose();
  }, undefined, () => console.warn('Forest HDR unavailable; keeping room environment'));
}

const vfx = createVfx(scene, camera);
if ('environmentIntensity' in scene) scene.environmentIntensity = 0.55;

const hemi = new THREE.HemisphereLight(0x9fb6d8, 0x1a1f27, 0.55);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xfff3e0, 3.2);
key.position.set(5.5, 9, 4.5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -7;
key.shadow.camera.right = 7;
key.shadow.camera.top = 7;
key.shadow.camera.bottom = -7;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 30;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.025;
scene.add(key);

const rim = new THREE.DirectionalLight(0x7ea6ff, 1.1);
rim.position.set(-6, 4, -5);
scene.add(rim);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(60, 72).rotateX(-Math.PI / 2),
  useForest && !params.has('flat')
    ? forestGroundMaterial(30)      // 森林：程序化泥地/苔藓贴图，120 m 见方铺 4 m 一格的纹理
    : new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.95, metalness: 0 })
);
ground.receiveShadow = true;
ground.userData.forestMaterial = 'Ground';
ground.userData.pbrRepeat = 30;
scene.add(ground);

const world = createWorld(scene, { arena: !useForest, noProps: params.has('noprops') });   // ?noprops=1：不放木箱/爆炸桶（拍修前对照）

const grid = new THREE.GridHelper(60, 60, 0x3d4657, 0x22262e);
grid.material.transparent = true;
grid.material.opacity = 0.5;
grid.position.y = 0.002;
scene.add(grid);

if (useForest) {
  for (const o of [hemi, key, rim, ground, grid]) scene.remove(o);
}

// ---- third person camera rig ----
const rig = {
  yaw: 0.62, // 3/4 front view so the face and the tail both read
  pitch: 0.2,
  dist: 4.0, // __camParams
  target: new THREE.Vector3(0, 1.1, 0),
};

const keys = new Set();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); startJump(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));

// 视角操作：点一下画面锁定鼠标，之后直接移动鼠标转视角（不用一直按左键）；ESC 解锁，解锁状态下左键拖拽也能转
let dragging = false;
let pointerLocked = false;
const wantLock = !params.has('nolock');
// 软锁定：站定或出手时镜头缓缓对准最近的活僵尸；?aim=<倍率> 调速度，?noaim=1 关掉
const AIM = { range: 11, rate: 2.6 * (params.has('aim') ? parseFloat(params.get('aim')) : 1), holdOff: 1.2 };
let lookIdle = 9, aimW = 0, focus = null;
const holdMoveState = () => keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD')
  || keys.has('ArrowUp') || keys.has('ArrowDown') || keys.has('ArrowLeft') || keys.has('ArrowRight');      // ?nolock=1 关掉指针锁定（自动化截图用）
function look(dx, dy) {
  lookIdle = 0;                            // 手动转视角 → 软锁定让路 1.2 s
  rig.yaw -= dx * 0.0023;
  rig.pitch = THREE.MathUtils.clamp(rig.pitch + dy * 0.0017, -0.22, 1.15);   // 允许略微仰视，避免只能俯视
}
canvas.addEventListener('pointerdown', (e) => {
  if (pointerLocked) return;
  dragging = true;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (pointerLocked) { look(e.movementX, e.movementY); return; }
  if (dragging) look(e.movementX, e.movementY);
});
canvas.addEventListener('click', () => {
  if (wantLock && !pointerLocked && canvas.requestPointerLock) canvas.requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
});
addEventListener('wheel', (e) => {
  rig.dist = THREE.MathUtils.clamp(rig.dist + e.deltaY * 0.004, 2.2, 10);
}, { passive: true });

if (location.protocol === 'file:') {
  document.getElementById('loading').innerHTML =
    '<b>需要用 HTTP 打开，不能双击 index.html</b><br><br>' +
    '在 <code>web-preview</code> 目录执行 <code>pnpm dev</code>，然后访问 ' +
    '<a style="color:#7ea6ff" href="http://localhost:5199/">http://localhost:5199/</a>';
}

const demo = params.get('demo');
const lodParam = params.get('lod');
if (demo === 'walk' || demo === 'run') keys.add('KeyW');
if (demo === 'run') keys.add('ShiftLeft');
if (demo === 'strafe') keys.add('KeyD');

const stateEl = document.getElementById('state');
if (params.has('yaw')) rig.yaw = parseFloat(params.get('yaw')); // __camParams
if (params.has('pitch')) rig.pitch = parseFloat(params.get('pitch'));
if (params.has('dist')) rig.dist = parseFloat(params.get('dist'));
if (params.has('fov')) { camera.fov = parseFloat(params.get('fov')); camera.updateProjectionMatrix(); }   // __camParams
const statsEl = document.getElementById('stats');

let mixer = null;
let model = null;
const clips = { idle: null, walk: null, run: null, jump: null, crouch: null, crouchwalk: null };
const actions = { idle: null, walk: null, run: null, jump: null, crouch: null, crouchwalk: null };
const CROUCH_SPEED = 1.3;   // 蹲走支撑脚实测 0.44m/16帧 与 0.34m/13帧 → 0.6~1.0 m/s，取 0.9
const CROUCH_RATE = 1.5;   // Crouching.fbx 99 帧 @24fps，1.5× 下蹲约 2.7 s
const JUMP_RATE = 1.15;   // 片段滞空 0.75 s / 物理滞空 0.663 s → 1.13~1.15，起跳与落地帧才对得上   // 跳跃原长 1.875 s，加快到 ~1.39 s
let jumpT = 0;            // 剩余跳跃时间，>0 时压住行走状态机
let skillDemo = params.get('skill');   // ?skill=ice|thunder 自动放一次技能，截图用
// ?boom=x,z：开局直接引爆该点的木箱/爆炸桶（截图证据用）；&boomhold=<秒> 定格在爆炸后那一刻
let boomDemo = params.has('boom') ? params.get('boom').split(',').map(Number) : null;
let boomFrozen = false;
let fxDemo = params.get('fx');     // ?fx=land|pickup 循环触发特效；配合 &fxhold=<秒> 定格在该相位
let fxNext = 0;
let fxFrozen = false;
let sprintT = 0, stepT = 0;
const picked = [];   // 本帧收集到的球，复用一个数组避免每帧分配
const WALK_SPEED = 0.66;   // 异形 walk：36.4 帧/循环 @24fps，单脚支撑位移 0.50 m → 0.66 m/s
const RUN_SPEED = 5.30;    // 真 Run 动作（Fast Run 重定向）：支撑脚实测后退 0.22 m/帧 @24fps → 5.3 m/s
const LEAN_MAX = 0.15;     // 跑时前倾 8.6°，让加速的 Walk 读起来像冲刺
let curAnim = 'idle';
let modelYaw = 0;         // 目标朝向（弧度），前倾在它之上叠加
let lean = 0;             // 当前前倾角（弧度）
const X_AXIS = new THREE.Vector3(1, 0, 0);
const tmpQ2 = new THREE.Quaternion();
const clock = new THREE.Clock();

function setAnim(name, fade = 0.25) {
  if (name === curAnim || !actions[name]) return;
  const from = actions[curAnim], to = actions[name];
  const fromCrouchWalk = curAnim === 'crouchwalk';
  to.reset();   // reset() 会清掉 paused（LoopOnce+clampWhenFinished 播完会置 paused，不清就永远停在最后一帧）
  to.setEffectiveTimeScale(1); to.setEffectiveWeight(1);
  // 从蹲走回到蹲待机时，直接跳到 Crouch 的末帧（蹲姿），否则会把「从站姿蹲下」整段重播一遍，看起来像站起来
  if (name === 'crouch' && fromCrouchWalk) to.time = Math.max(0, to.getClip().duration - 0.05);
  to.play();
  if (from) from.crossFadeTo(to, fade, false);
  curAnim = name;
}

const dbgEl = document.getElementById('dbg');
const dbg = (s) => { if (dbgEl && params.has('dbg')) dbgEl.textContent += s + '\n'; };
let forestLook = null;
let forestRoot = null;
let pbrMaps = null;
let forestDetail = null;
let vegetationUniforms = null;
let vegetationTime = 0;
let atmo = null;
let sunT = 0;
let postfx = null;
if (useForest) {
  forestLook = setupForestLook(scene, renderer);
  postfx = createPostFX(renderer, scene, camera, {
    strength: params.has('bs') ? parseFloat(params.get('bs')) : BLOOM_DEFAULTS.strength,
    radius: params.has('br') ? parseFloat(params.get('br')) : BLOOM_DEFAULTS.radius,
    threshold: params.has('bt') ? parseFloat(params.get('bt')) : BLOOM_DEFAULTS.threshold,
    ao: resolveAOEnabled(params),
  });
  postfx.setEnabled(params.get('bloom') !== '0');   // ?bloom=0 关掉辉光做对照
  window.__postfx = {
    ao: postfx.aoPass.enabled, aoWidth: postfx.aoPass.width, aoHeight: postfx.aoPass.height,
    passes: postfx.passes.filter(p => p.enabled).map(p => p.constructor.name),
  };
  atmo = addAtmo(scene, forestLook.sunDir, params.get('soft') === '0' ? null : postfx.depth,
    { scale: FOREST_ATMO_SCALE * (params.has('fogx') ? parseFloat(params.get('fogx')) : 1.0) });
  camera.layers.enable(1);                          // layer1 = 光柱/雾片（深度图里要排除它们）
  if (!params.has('flat')) {
    vegetationUniforms = createVegetationUniforms(forestLook.sunDir);
    window.__vegetation = { forest: 0, detail: 0, time: 0, strength: vegetationUniforms.uWindStrength.value };
    loadPbrMaps().then((maps) => {
      pbrMaps = maps;
      const groundCount = applyForestMaterials(ground, maps);
      const forestCount = forestRoot ? applyForestMaterials(forestRoot, maps) : 0;
      const detailCount = forestDetail ? applyForestMaterials(forestDetail.group, maps) : 0;
      window.__pbr = { loaded: true, ground: groundCount, forest: forestCount, detail: detailCount };
    }).catch((error) => console.warn('PBR maps unavailable; keeping procedural materials', error));
  }
  loadForest(scene, '/Forest_Morning.glb', (res) => {
    forestRoot = res.root;
    if (pbrMaps) {
      const forestCount = applyForestMaterials(forestRoot, pbrMaps);
      window.__pbr = { ...window.__pbr, loaded: true, forest: forestCount };
    }
    world.addBoxes(res.boxes);
    if (!params.has('flat')) {
      forestDetail = scatterForest(scene, {
        boxes: res.boxes, radius: 26, vegetation: vegetationUniforms, pbrMaps,
      });   // 岩石/蕨草/蘑菇/倒木/萤火虫
      if (pbrMaps) window.__pbr = { ...window.__pbr, loaded: true, detail: forestDetail.pbrMaterials };
    }
    window.__vegetation = {
      ...window.__vegetation,
      forest: res.vegetationMaterials || 0,
      detail: forestDetail?.vegetationMaterials || 0,
    };
    window.__forest = { trunks: res.boxes.length };
    const bb = new THREE.Box3().setFromObject(res.root);
    dbg('forest ok: trunks ' + res.boxes.length);
    if (forestDetail) { const pr = document.getElementById('probe'); if (pr) pr.textContent = 'detail ' + JSON.stringify(forestDetail.counts); }
    dbg('bbox ' + bb.min.toArray().map((v) => v.toFixed(1)).join(',') + ' -> ' + bb.max.toArray().map((v) => v.toFixed(1)).join(','));
    const widths = res.boxes.map((b) => Math.max(b.maxx - b.minx, b.maxz - b.minz)).sort((a, b) => b - a);
    dbg('trunk w max ' + widths[0].toFixed(2) + ' med ' + widths[Math.floor(widths.length / 2)].toFixed(2));
    dbg('boxes ' + res.boxes.slice(0, 3).map((b) => '[' + ((b.minx + b.maxx) / 2).toFixed(1) + ',' + ((b.minz + b.maxz) / 2).toFixed(1) + ' w' + Math.max(b.maxx - b.minx, b.maxz - b.minz).toFixed(1) + ']').join(' '));
    console.log('forest ready: trunks', res.boxes.length);
  }, (e) => { dbg('forest ERR ' + (e && e.message)); console.error('forest load failed', e); },
  { flat: params.has('flat'), vegetation: vegetationUniforms });
}

const glbParam = params.get('glb'); // ?glb=/DragonMan_Std_TPose.glb
const glbUrl = glbParam
  ? (glbParam.startsWith('/') ? glbParam : '/' + glbParam)
  : lodParam === '1' ? '/DragonMan_Game_LOD1.glb'
  : lodParam === '2' ? '/DragonMan_Game_LOD2.glb'
  : '/Alien_Walk_Jump_2k.glb';
const freezeT = params.has('freeze') ? parseFloat(params.get('freeze')) : null; // __freezeT
new GLTFLoader().load(glbUrl, (gltf) => {
  model = gltf.scene;
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  scene.add(model);

  key.target = model;
  scene.add(key.target);

  mixer = new THREE.AnimationMixer(model);
  // 34-bone package ships Idle_Lively + Walk; pick each by name, fall back to first clip
  const byName = (n) => gltf.animations.find((a) => a.name === n);
  clips.idle = byName('Idle') || byName('Idle_Lively') || gltf.animations[0] || null;
  clips.walk = byName('Walk') || null;
  clips.run = byName('Run') || null;
  const jRaw = byName('Jump');
  // 砍掉前 8 帧（0.29 s）的蓄力，起跳更快；剩 8..46 帧 = 1.58 s
  clips.jump = jRaw ? THREE.AnimationUtils.subclip(jRaw, 'Jump', 8, 46, 24) : null;
  clips.crouch = byName('Crouch') || null;
  const cwRaw = byName('CrouchB') || byName('CrouchWalk');
  // 原片 1..43 帧几乎不动（两脚位移 < 3 cm），真正的迈步在 49..73 帧；只取这一段当循环
  clips.crouchwalk = cwRaw || null;   // Crouched Walking：26 帧 1.04 s，首末帧完全一致（seam 0.001）可直循环
  clips.crouch = cwRaw ? THREE.AnimationUtils.subclip(cwRaw, 'CrouchIdle', 1, 2, 24) : clips.crouch;   // 蹲待机 = 同一动作的第 1 帧姿态（双脚并拢）
  // 攻击：源片 34 帧 30fps，导出后 27 帧；取 3..19 帧（甩臂横扫），1.10 倍速 → 0.61 s
  const atkRaw = byName('Attack');
  clips.attack = atkRaw ? THREE.AnimationUtils.subclip(atkRaw, 'Attack', 3, 19, 24) : null;
  if (clips.attack) ATK_TOTAL = clips.attack.duration / ATK_RATE;
  // 受击：源片 53 帧 24fps（原地已剥掉 0.8 m 后退漂移）；取 9..33 帧（挨打 → 弯腰最深 → 抬到一半），1.9 倍速 → 0.53 s
  const hurtRaw = byName('Hurt');
  clips.hurt = hurtRaw ? THREE.AnimationUtils.subclip(hurtRaw, 'Hurt', 9, 33, 24) : null;
  if (clips.hurt) HURT_TOTAL = clips.hurt.duration / HURT_RATE;
  if (clips.idle) { actions.idle = mixer.clipAction(clips.idle); actions.idle.play(); }
  for (const k of ['walk', 'run', 'jump', 'crouch', 'crouchwalk', 'attack', 'hurt']) {
    if (!clips[k]) continue;
    actions[k] = mixer.clipAction(clips[k]);
    actions[k].play();
    actions[k].enabled = false;
    actions[k].setEffectiveWeight(0);
  }
  if (actions.crouch) {
    actions.crouch.setLoop(THREE.LoopOnce, 1);
    actions.crouch.clampWhenFinished = true;     // 蹲到底保持姿势，起身靠交叉淡出
  }
  const hasRun = !!actions.run;
  // ?freeze=<t> 定格某一帧；?clip=run|walk|idle 指定定格哪个动作
  if (freezeT !== null) {
    const want = params.get('clip');
    const k = (want && actions[want]) ? want
      : actions.walk ? 'walk' : actions.idle ? 'idle' : actions.run ? 'run' : null;
    if (!k) { console.warn('no clip to freeze'); }
    for (const n of ['idle', 'walk', 'run', 'jump', 'attack', 'hurt']) {
      if (!actions[n]) continue;
      actions[n].stop();
      actions[n].enabled = false;
      actions[n].setEffectiveWeight(0);
    }
    const a = actions[k];
    if (a) {
    a.reset();
    a.play();
    a.paused = true;
    a.enabled = true;
    a.setEffectiveWeight(1);
    a.time = Math.min(freezeT, a.getClip().duration - 0.001);
    mixer.update(0);
    window.__frozen = k;
    }
  }

  document.getElementById('loading').remove();
  const modelName = glbUrl.split('/').pop();
  const lodName = useForest ? modelName : { '0': 'LOD0', '1': 'LOD1', '2': 'LOD2' }[lodParam] || modelName;
  const clip0 = clips.idle;
  document.getElementById('lodname').textContent = lodName;
  document.getElementById('cliplist').textContent =
    (useForest ? 'Forest_Morning · ' : '') +
    gltf.animations.map((a) => a.name + ' ' + a.duration.toFixed(2) + 's').join(' + ') +
    (hasRun ? ' · Shift = 跑' : ' · Shift = 快走');
  window.__clips = { hasRun, names: gltf.animations.map((a) => a.name) };
  if (params.has('pos')) {                      // __spawnAt  例：?pos=-4.4,3.0
    const [sx, sz] = params.get('pos').split(',').map(Number);
    model.position.set(sx, 0, sz);
    py = world.groundAt(sx, sz, 3.0);
    model.position.y = py;
  }
  if (params.has('crouch')) setTimeout(() => { crouched = true; }, Number(params.get('cd')) || 300);   // __crouchAuto
  if (params.has('jump')) setTimeout(startJump, Number(params.get('jd')) || 250);   // __jumpAuto
  window.__ready = true;
  console.log('clips:', gltf.animations.map((a) => a.name + ' ' + a.duration.toFixed(2) + 's').join(', '));
}, undefined, (err) => {
  const el = document.getElementById('loading');
  if (location.protocol === 'file:') {
    el.innerHTML = '<b>需要用 HTTP 打开，不能双击 index.html</b><br><br>' +
      '在 <code>web-preview</code> 目录执行 <code>pnpm dev</code>，然后访问 ' +
      '<a style="color:#7ea6ff" href="http://localhost:5199/">http://localhost:5199/</a><br>' +
      '（file:// 打开时浏览器会拦截 ES 模块和 .glb 的读取）';
  } else {
    el.textContent = 'load failed: ' + err.message + '（检查 public/ 下是否有 ' + glbUrl + '）';
  }
  console.error(err);
});

function startJump() {
  const a = actions.jump;
  if (!a || jumpT > 0 || !grounded || takeoffT >= 0 || crouched) return;
  takeoffT = 0.18;   // 起跳帧：片段第 0.21 s（原 F13 离地，从第 8 帧起算）÷ 1.15 倍速
  const from = actions[curAnim];
  a.reset();
  a.setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = true;
  a.enabled = true;
  a.setEffectiveTimeScale(JUMP_RATE);
  a.setEffectiveWeight(1);
  a.play();
  if (from && from !== a) from.crossFadeTo(a, 0.12, false);
  curAnim = 'jump';
  jumpT = a.getClip().duration / JUMP_RATE;
}

// ---- 战斗：玩家挥击 + 僵尸（动作是 public/models/zombie 下的 Mixamo FBX，占位体格）----
// startup = 挥爪真正伸出去那一刻（源片 F24，裁剪后 0.58 s ÷ 1.45 倍速）
const ATTACK = { startup: 0.19, active: 0.16, recovery: 0.26, reach: 1.9, dot: 0.35, dmg: 26, cd: 0.30, lunge: 2.2 };
const ATK_RATE = 1.10;
let ATK_TOTAL = ATTACK.startup + ATTACK.active + ATTACK.recovery;
const HURT_RATE = 1.9;
let HURT_TOTAL = 0.53;
const SPAWNS = [[4.4, 3.2], [-4.6, 2.8], [1.2, -5.4], [-3.4, -4.8], [5.8, -1.2], [-6.2, -0.6]];
// ?foe=x,z 截图摆位，多只写 ?foe=x,z;x,z;x,z（依次覆盖前几个刷怪点）
if (params.has('foe')) params.get('foe').split(';').forEach((s, i) => { const p = s.split(',').map(Number); if (p.length === 2 && !p.some(Number.isNaN)) SPAWNS[i % SPAWNS.length] = p; });
const enemies = [];
let enemyVariants = null, wave = 0, waveT = 0;
const waveStart = params.has('wave') ? Math.max(1, parseInt(params.get('wave'), 10) || 1) : 1;
const dieAt = params.has('die') ? Math.max(0, parseFloat(params.get('die')) || 0) : -1;   // ?die=<秒> 到点自动死亡（截图结算面板）
let ffLeft = params.has('ff') ? Math.max(0, parseFloat(params.get('ff')) || 0) : 0;     // ?ff=<秒> 开局快进：无头截图只推进 0.1 s，拍不出累计过程   // ?wave=7 直接从第 7 波起
let hp = 100, hpMax = 100, hurtT = 0, hurtAnimT = 0;   // downT 已随「归零回原点」一起移除：现在归零就是结算
let gameOver = false;
const runStats = { kills: 0, dmg: 0 };     // 一局的统计：结算面板 + 首领击杀奖励都读它
let haltT = params.has('halt') ? Math.max(0, parseFloat(params.get('halt')) || 0) : -1;   // ?halt=<秒> 冻世界，只给截图对照用
let feedT = params.has('feed') ? Math.max(0, parseFloat(params.get('feed')) || 0) : -1;   // ?feed=<秒> 到点强制结算一次普攻
let atkT = 0, atkHit = false, atkCD = 0, atkTotal = 0;   // atkTotal = 本次挥击总时长（有片段用片段长，?noatk 用旧版 0.44 s）

// ---- 成长：等级 / 4 个技能槽 / 升级抽卡 ----
const prog = new Progression();
// 起手一个技能都没有：第一次升级抽三张解锁卡，玩家自己选（需求见 README「成长与技能槽」）
let cardQueue = 0;                     // 待选的卡数（一次多杀可能连升数级）
let cardOpen = false;
let cardChoices = [];
const cardsEl = document.getElementById('cards');
const cardRowEl = document.getElementById('cardrow');
const cardTagEl = document.getElementById('cardtag');

function openCards() {
  if (gameOver || cardQueue <= 0) return;
  cardOpen = true;
  cardChoices = prog.rollCards(3);
  if (!cardsEl) return;
  cardsEl.classList.add('show');
  if (cardTagEl) cardTagEl.textContent = 'GENOME LEVEL ' + String(prog.level + 1).padStart(2, '0') + ' · 选择一项突变';
  cardRowEl.innerHTML = '';
  cardChoices.forEach((card, i) => {
    const { title, desc } = cardText(card);
    const visual = cardPresentation(card);
    const b = document.createElement('button');
    b.className = 'card card-' + card.kind;
    b.style.setProperty('--card-color', visual.color);
    b.innerHTML = '<span class="n">0' + (i + 1) + '</span><span class="card-kind">' + visual.label + '</span><span class="card-icon">' + skillIcon(card.element) + '</span><b>' + title + '</b><i>' + desc + '</i><span class="card-pick">注入基因 <em>' + (i + 1) + '</em></span>';
    b.addEventListener('click', () => chooseCard(i));
    cardRowEl.appendChild(b);
  });
}

function chooseCard(i) {
  if (!cardOpen) return;
  const card = cardChoices[i];
  if (!card) return;
  prog.apply(card);
  audio.play('click');
  cardQueue = Math.max(0, cardQueue - 1);
  cardOpen = false;
  if (cardsEl) cardsEl.classList.remove('show');
  if (cardQueue > 0) openCards();
}

function closeCards() {
  cardOpen = false;
  if (cardsEl) cardsEl.classList.remove('show');
}

/** 只加经验（经验道具走这里，不该顺带回血）。返回本次升了几级。 */
function addXp(n = 1) {
  if (n <= 0) return 0;
  const ups = prog.addKill(n);
  if (ups > 0) {
    hp = Math.min(hpMax, hp + ups * BALANCE.levelHeal * hpMax);
    audio.play('levelup'); cardQueue += ups; if (!cardOpen) openCards();
  }
  return ups;
}

/** 击杀：经验 + 少量回血（回复手段见 BALANCE.killHeal）。 */
function gainXp(kills = 1) {
  if (kills <= 0) return;
  hp = Math.min(hpMax, hp + BALANCE.killHeal * kills);
  addXp(kills);
}

/** 统一击杀出口：统计、经验，首领额外给一张必得强化卡 + 回血。 */
function onEnemyKilled(e) {
  runStats.kills++;
  gainXp(1);
  if (!e || !e.boss) return;
  hp = Math.min(hpMax, hp + hpMax * BOSS.heal);
  cardQueue += 1;
  audio.play('levelup');
  if (!cardOpen) openCards();
}

/** L 键：直接升一级并弹卡；K 键：免费解锁下一个技能（试玩用，不计击杀）。 */
function levelUpByKey() {
  audio.play('levelup');
  cardQueue += prog.grantLevel();
  hp = Math.min(hpMax, hp + BALANCE.levelHeal * hpMax);
  if (!cardOpen) openCards();
}

function unlockNextByKey() {
  const next = POOL.find((el) => !prog.has(el));
  return next ? prog.unlock(next) : false;
}

const slotElements = () => prog.slots.map((s) => (s ? s.element : null));

/** 技能栏：每个槽带按键号，空槽写「空」，冷却中写剩余秒数。 */
function skillHud() {
  return prog.slots.map((s, i) => {
    const key = '[' + (i + 1) + '] ';
    if (!s) return key + '空';
    const cd = skills.cooling(s.element);
    return key + SKILL_META[s.element].name + ' ' + (cd > 0 ? cd.toFixed(1) + 's' : '就绪');
  }).join(' · ');
}

if (params.has('skills')) {              // ?skills=snare,glacier,meteor,void 指定四槽（截图/试玩）
  for (const el of params.get('skills').split(',')) prog.unlock(el.trim());
}
if (params.has('unlock')) {              // ?unlock=1 按池顺序填满 4 槽，供无头截图看技能栏
  for (const el of POOL) prog.unlock(el);
}
if (params.has('xp')) { prog.xp = parseInt(params.get('xp'), 10) || 0; }
if (params.has('cards')) {               // ?cards=2 直接摆一张选卡界面，供无头截图
  cardQueue = Math.max(1, parseInt(params.get('cards'), 10) || 1);
  openCards();
}

// ---- 技能（demo 的 VFX 管线）：命中结算直接扣僵尸血 ----
const skills = createSkills({
  scene, camera,
  getEnemies: () => enemies,
  radiusOf: (e) => e?.stats?.radius ?? ENEMY.radius,   // 三种体型碰撞半径不同
  onHit: (e, killed, element, dmg) => {
    const sp = spatial(e.root.position.x, e.root.position.z);
    runStats.dmg += dmg || 0;
    numbers.spawn(e.root.position.x, e.root.position.y + headY(e), e.root.position.z, dmg || 0, element, { boss: e.boss });
    vfx.landing(e.root.position.x, e.root.position.y, e.root.position.z, killed ? 1.2 : 0.55);
    audio.play(impactSound(element), sp);
    stop(HITSTOP.skill);
    if (killed) { audio.play('die', sp); stop(HITSTOP.kill); onEnemyKilled(e); }
  },
  world: {   // 同一发技能也砸场景：wood 箱 / 爆炸桶
    sphere: (x, z, r, dmg) => handleWorldHits(world.damageAt(x, z, r, dmg)),
    line: (ax, az, bx, bz, r0, r1, dmg) => handleWorldHits(world.damageLine(ax, az, bx, bz, r0, r1, dmg)),
  },
});
skills.resize(window.innerWidth, window.innerHeight);
let skillFrozen = false;

// ---- 打击反馈：顿帧 + 浮动伤害数字 + 受击红晕 ----
const hitstop = new Hitstop();
const numbers = createDamageNumbers({ camera, enabled: params.get('dmg') !== '0', freeze: params.has('dmgfreeze') });   // 别叫 dmg：onHit 回调的形参就叫 dmg
const hurtEl = document.getElementById('hurt');
let hurtFlash = params.has('hurtv') ? Math.min(1, Math.max(0, parseFloat(params.get('hurtv')) || 0)) : 0;   // ?hurtv=0.8&hurtfreeze=1：拍红晕对照图
let peakStop = 0;   // 本次运行见过的最大顿帧（无头验证用）
const stop = (sec) => { hitstop.add(sec); peakStop = Math.max(peakStop, hitstop.t); };
// 数字浮在头顶：体型高的（首领 2.4 m ×1.25）要跟着抬高，不然会叠在胸口
const headY = (e) => (TYPES[e.key]?.height ?? 1.8) * 0.92 * (e.boss ? 1.25 : 1);

// ---- 音效：public/audio 下的 mp3 优先，缺文件时回落 src/audio.js 的程序化合成 ----
// 首次点击/按键才建 AudioContext（浏览器自动播放策略），同时也是下载音频的时机。
const audio = createAudio({ muted: params.get('mute') === '1' });
window.gameAudio = audio;                       // 控制台可用：gameAudio.speak('alan','alan-greeting-01')
const voiceParam = params.get('voice');         // ?voice=alan-greeting-01 首次交互后试听一句台词
let audioStarted = false;
function resumeAudio() {
  audio.resume();
  if (audioStarted) return;
  audioStarted = true;
  audio.preload(['click', 'jump', 'land', 'step', 'hit', 'hurt', 'die', 'swing', 'pickup', 'levelup', 'cast_ice', 'cast_thunder']);
  if (params.get('amb') !== '0') audio.startAmbience('amb_forest_day', { gain: 0.18, fade: 2.5 });
  if (voiceParam) audio.speak(voiceParam.split('-')[0], voiceParam);
}
addEventListener('pointerdown', resumeAudio, { once: true });
addEventListener('keydown', resumeAudio, { once: true });
if (params.has('audioprobe')) {
  // ?audioprobe=1：用 OfflineAudioContext 把每个音效离线渲一遍，把峰值/RMS 打到屏幕上做证据
  const el = document.getElementById('probe');
  if (el) {
    el.style.display = 'block';
    el.textContent = 'audioprobe: rendering…';
    (async () => {
      const rows = [];
      for (const n of Object.keys(SOUNDS)) {
        rows.push(await renderProbe((ch, len, sr) => new OfflineAudioContext(ch, len, sr), n));
      }
      el.textContent = 'audioprobe（离线渲染 19 个音效）\n' +
        rows.map((r) => r.name.padEnd(15) + String(r.dur).padStart(5) + 's  peak ' + r.peak.toFixed(3) + '  rms ' + r.rms.toFixed(4)).join('\n');
    })();
  }
}

if (params.has('audiotest')) {
  // ?audiotest=1：走真实的 createAudio().play() 路径，把「是否真的建了图 / 被节流几次」打出来
  audio.resume();
  for (const n of ['jump', 'land', 'hit', 'cast_ice', 'impact_thunder', 'pickup']) audio.play(n, { dist: 0, pan: 0 });
  audio.preload();
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:30;font:12px/1.5 ui-monospace,monospace;color:#ffe9a8;background:rgba(8,12,18,.82);padding:6px 9px;border-radius:6px;pointer-events:none';
  document.body.appendChild(d);
  setTimeout(() => {
    const s = audio.stats();
    d.textContent = 'audiotest  ready=' + s.ready + '  state=' + s.state + '  played=' + s.played + '  rejected=' + s.rejected +
      '  live=' + s.live + '  mp3=' + s.files.loaded + '/' + (s.files.loaded + s.files.failed) + '  amb=' + (s.ambience || '-');
  }, 600);
}

/** 世界坐标 → 声像/距离（听者 = 相机，右向量与 update() 里的 right 同式） */
function spatial(x, z) {
  const dx = x - camera.position.x, dz = z - camera.position.z;
  const rx = Math.cos(rig.yaw), rz = -Math.sin(rig.yaw);
  return { dist: Math.hypot(dx, dz), pan: panFor(dx * rx + dz * rz) };
}

function castSkill(element, force = false) {
  if (!model || cardOpen) return null;
  if (!force && (!grounded || crouched || hurtAnimT > 0)) return null;
  const dir = new THREE.Vector3(Math.sin(modelYaw), 0, Math.cos(modelYaw));
  const dist = params.has('reach') ? parseFloat(params.get('reach')) : (RANGE[element] ?? 12);
  skills.setBaseDamage(BALANCE.damage);
  skills.setDamageMul(element, prog.damageMul(element));
  const cd = (BALANCE.cooldown[element] ?? 2) * prog.cooldownMul(element);
  const a = skills.cast(element, model.position, dir, dist, cd);
  if (a) { audio.play(castSound(element)); dbg('cast ' + element + ' ' + dist + 'm'); }
  return a;
}

function castSlot(i, force = false) {
  const el = slotElements()[i];
  if (!el) { dbg('槽 ' + (i + 1) + ' 还是空的（升级后选技能）'); return null; }
  return castSkill(el, force);
}

/** 按权重挑体型：变异体从第 2 波才出现（第 1 波全用来教玩家挥爪）；?etype=brute 强制整波同体型（截图用）。 */
function pickType() {
  const forced = params.get('etype');
  if (forced && TYPE_KEYS.includes(forced)) return forced;
  const pool = TYPE_KEYS.filter((k) => k !== 'brute' || wave >= 2);
  const total = pool.reduce((s, k) => s + TYPES[k].weight, 0);
  let r = Math.random() * total;
  for (const k of pool) { r -= TYPES[k].weight; if (r <= 0) return k; }
  return pool[0];
}

function spawnWave() {
  if (!enemyVariants) return;
  const w = wave + 1;
  const plan = wavePlan(w);                                     // 只数 / 血量 / 伤害都来自波次表
  const n = params.has('foes') ? parseInt(params.get('foes'), 10) : plan.count;   // ?foes=1 截图只摆一只
  const hpWave = BALANCE.hpBase * plan.hpMul;                   // 第 1 波 44，第 5 波 75，第 10 波 119
  // ?etyset=walker,runner,brute 按顺序指定这一波每只的体型（截图比身高用）
  const set = (params.get('etyset') || '').split(',').filter((k) => TYPE_KEYS.includes(k));
  for (let i = 0; i < n; i++) {
    // ?foe= 指定时就按顺序用（原来固定 (w*2+i) 偏移，截图时 ?foe 的第一只根本不在场上）
    const [sx, sz] = SPAWNS[params.has('foe') ? i % SPAWNS.length : (w * 2 + i) % SPAWNS.length];
    const key = set.length ? set[i % set.length] : pickType();
    const t = TYPES[key];
    const e = new Enemy(enemyVariants[key], {
      x: sx, y: world.groundAt(sx, sz, 3), z: sz, hp: hpWave * t.hp,
      mul: { dmg: plan.dmgMul },
    });
    scene.add(e.root);
    enemies.push(e);
  }
  const isBoss = (plan.boss || params.has('boss')) && !params.has('noboss');
  if (isBoss) {
    const key = TYPE_KEYS.includes(params.get('bosstype')) ? params.get('bosstype') : 'brute';
    const t = TYPES[key];
    const [sx, sz] = SPAWNS[(w * 2 + 5) % SPAWNS.length];
    const e = new Enemy(enemyVariants[key], {
      x: sx, y: world.groundAt(sx, sz, 3), z: sz,
      hp: hpWave * t.hp * BOSS.hp, boss: true, heightMul: BOSS.scale,
      mul: { dmg: plan.dmgMul * BOSS.dmg, radius: BOSS.radius, walk: BOSS.speed, run: BOSS.speed },
    });
    scene.add(e.root);
    enemies.push(e);
    dbg('BOSS wave ' + w + ' hp ' + Math.round(e.hpMax));
  }
  wave = w;
}

loadEnemyVariants()
  .then((a) => {
    enemyVariants = a;
    if (wave === 0) wave = waveStart - 1;   // ?wave=N 开局就落在第 N 波
    spawnWave();
  })
  .catch((e) => { console.error('enemy load failed', e); dbg('enemy ERR ' + (e && e.message)); });

function startAttack() {
  if (!model || atkT > 0 || atkCD > 0 || !grounded || crouched || hurtAnimT > 0) return;
  const a = params.has('noatk') ? null : actions.attack;   // ?noatk=1 退回旧版「无片段 + 弧光」，用于前后对照
  audio.play('swing');
  if (focus) {                                  // 软锁定：出手时面朝锁定的那只，别朝着空气挥
    const dx = focus.root.position.x - model.position.x, dz = focus.root.position.z - model.position.z;
    if (Math.hypot(dx, dz) < 4) modelYaw = Math.atan2(dx, dz);
  }
  atkTotal = a ? ATK_TOTAL : 0.44;
  atkT = atkTotal;
  atkHit = false;
  atkCD = ATTACK.cd;
  if (!a) return;     // 旧版路径：只靠 update() 里的前冲 + 弧光
  a.reset();
  a.setLoop(THREE.LoopOnce, 1);
  a.clampWhenFinished = true;
  a.enabled = true;
  a.setEffectiveTimeScale(ATK_RATE);
  a.setEffectiveWeight(1);
  a.play();
  const from = actions[curAnim];
  if (from && from !== a) from.crossFadeTo(a, 0.08, false);
  curAnim = 'attack';
}

function attackHit() {
  const fx = Math.sin(modelYaw), fz = Math.cos(modelYaw);
  let hits = 0;
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.root.position.x - model.position.x;
    const dz = e.root.position.z - model.position.z;
    const d = Math.hypot(dx, dz);
    if (d > ATTACK.reach + (e.stats?.radius ?? ENEMY.radius)) continue;
    if ((dx * fx + dz * fz) / (d || 1) < ATTACK.dot) continue;   // 只打正面 ±70°
    const killed = e.hurt(ATTACK.dmg, { x: fx, z: fz });
    hits++;
    runStats.dmg += ATTACK.dmg;
    numbers.spawn(e.root.position.x, e.root.position.y + headY(e), e.root.position.z, ATTACK.dmg, 'melee', { boss: e.boss });
    vfx.landing(e.root.position.x, e.root.position.y, e.root.position.z, killed ? 1.1 : 0.6);
    if (killed) { audio.play('die', spatial(e.root.position.x, e.root.position.z)); onEnemyKilled(e); }
  }
  if (hits) {
    audio.play('hit');
    stop(HITSTOP.melee);
    skills.shake.add(0.16, 5.5, 26);
  }

  // 挥击也砸得到身前的木箱/爆炸桶（判定圆心在身前 1 m，半径 1.05）
  handleWorldHits(world.damageAt(model.position.x + fx * 1.0, model.position.z + fz * 1.0, 1.05, ATTACK.dmg));
}

// ---- 场景破坏结算：木箱吃伤害、爆炸桶炸开波及僵尸并连锁其他桶 ----
const boomQueue = [];                    // { t, x, z, r, dmg }
const BOOM = { dmg: 45, chain: 0.85, shake: 0.55, flash: 0.85 };

function handleWorldHits(list) {
  if (!list || !list.length) return;
  for (const h of list) {
    const sp = spatial(h.x, h.z);
    if (!h.broke) {
      vfx.landing(h.x, 0, h.z, 0.4);
      audio.play('hit', sp);
      continue;
    }
    const barrel = h.kind === 'barrel';
    vfx.debris(h.x, Math.max(0.35, h.top * 0.55), h.z, {
      count: barrel ? 14 : 18, color: barrel ? 0x8a4a2a : h.color,
      size: barrel ? 0.17 : 0.24, spread: barrel ? 3.4 : 2.4, radius: h.w * 0.55,
    });
    vfx.landing(h.x, 0, h.z, 0.85);
    audio.play(barrel ? 'impact_phoenix' : 'hit', sp);
    if (h.boom) boomQueue.push({ t: 0.06, x: h.x, z: h.z, r: h.boom, dmg: BOOM.dmg });
  }
}

function updateBooms(dt) {
  for (let i = boomQueue.length - 1; i >= 0; i--) {
    const b = boomQueue[i];
    b.t -= dt;
    if (b.t > 0) continue;
    boomQueue.splice(i, 1);
    const sp = spatial(b.x, b.z);
    vfx.debris(b.x, 0.5, b.z, { count: 22, color: 0xffb066, size: 0.15, spread: 4.6, up: 5.2, life: 0.9 });
    vfx.landing(b.x, 0, b.z, 1.5);
    audio.play('impact_phoenix', sp);
    stop(HITSTOP.boom);
    skills.shake.add(BOOM.shake, 2.2, 16);
    skills.flash.trigger(new THREE.Color(0xffb066), BOOM.flash, 0.02);
    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.root.position.x - b.x, dz = e.root.position.z - b.z;
      const d = Math.hypot(dx, dz);
      if (d > b.r + (e.stats?.radius ?? ENEMY.radius)) continue;
      const k = Math.max(0, 1 - d / b.r);
      const dmgTaken = b.dmg * (0.6 + 0.4 * k);
      const killed = e.hurt(dmgTaken, { x: dx / (d || 1), z: dz / (d || 1) });
      numbers.spawn(e.root.position.x, e.root.position.y + headY(e), e.root.position.z, dmgTaken, 'boom', { boss: e.boss });
      vfx.landing(e.root.position.x, e.root.position.y, e.root.position.z, killed ? 1.2 : 0.6);
      if (killed) { audio.play('die', spatial(e.root.position.x, e.root.position.z)); onEnemyKilled(e); }
    }
    handleWorldHits(world.damageAt(b.x, b.z, b.r * BOOM.chain, 80));   // 连锁：够把 24 hp 的桶打爆
  }
}

function hurtPlayer(dmg) {
  if (params.has('god')) return;                 // ?god=1 免伤（摆拍首领/截图用）
  if (hurtT > 0) return;
  hp = Math.max(0, hp - dmg);
  hurtT = 0.6;                                   // 无敌帧，避免被同一记攻击连扣
  hurtFlash = 1;
  stop(HITSTOP.hurt);
  skills.shake.add(0.22, 4.5, 22);
  audio.play('hurt');
  const ha = actions.hurt;
  if (ha && atkT <= 0) {                         // 挥击中不打断，其余状态立刻缩一下
    hurtAnimT = HURT_TOTAL;
    ha.reset();
    ha.setLoop(THREE.LoopOnce, 1);
    ha.clampWhenFinished = true;
    ha.enabled = true;
    ha.setEffectiveTimeScale(HURT_RATE);
    ha.setEffectiveWeight(1);
    ha.play();
    const from = actions[curAnim];
    if (from && from !== ha) from.crossFadeTo(ha, 0.05, false);
    curAnim = 'hurt';
  }
  vfx.landing(model.position.x, py, model.position.z, 0.9);
  if (hp <= 0) die();              // 一局结束（原来直接满血回原点，等于没有失败）
}


const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const moveDir = new THREE.Vector3();
const camPos = new THREE.Vector3();
const desiredCam = new THREE.Vector3();
const camBase = new THREE.Vector3();
let camDist = null;          // 遮挡处理后的实际相机距离（null = 还没初始化）
const _camDir = new THREE.Vector3(0, 0, 1);

/** 目标点到相机方向上的可用距离（被树干/箱体挡住就截断）。 */
function camClear(maxD) {
  _camDir.set(
    Math.sin(rig.yaw) * Math.cos(rig.pitch),
    Math.sin(rig.pitch),
    Math.cos(rig.yaw) * Math.cos(rig.pitch)
  ).normalize();
  return clearDistance(rig.target, _camDir, world.colliders, maxD);
}
const UP = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();
let camInit = false;
let speed = 0;


// ---- 玩法状态：重力、跳跃冲量、收集进度 ----
const PLAYER_R = 0.55;
const GRAV = 16.3;
const JUMP_V = 5.4;      // 顶点 0.89 m、滞空 0.66 s：够跳上 0.5 m 一级的箱子，也和 Jump 动作的落地帧对得上
let py = 0, vy = 0, grounded = true, takeoffT = -1, wasGrounded = true;
let playTime = 0;

// ---- 地面道具：随机投放，两种（回血 / 经验） ----
const PICKUP = { max: 3, interval: 4.5, rMin: 4.5, rMax: 8.8, minDist: 3.0, maxTop: 1.6 };
// __pickupTune：截图/调平衡用，同一份代码可对比新旧投放量
if (params.has('pickmax')) PICKUP.max = Math.max(0, parseInt(params.get('pickmax'), 10) || 0);
if (params.has('pickint')) PICKUP.interval = Math.max(0.2, parseFloat(params.get('pickint')) || 4.5);
let pickupT = 0, pickedHeal = 0, pickedXp = 0, pickupSeeded = false;

/** 在场地里随机找一个够得着的点投放道具（离玩家太近/台子太高就重掷）。 */
function spawnPickupAt() {
  if (!model) return false;
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = PICKUP.rMin + Math.random() * (PICKUP.rMax - PICKUP.rMin);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - model.position.x, z - model.position.z) < PICKUP.minDist) continue;
    const top = world.groundAt(x, z, 3);
    if (top > PICKUP.maxTop) continue;                     // 别丢到跳不上去的台顶
    world.spawnPickup(Math.random() < 0.5 ? 'heal' : 'xp', x, top + 0.55, z);
    return true;
  }
  return false;
}

function collectPickup(p) {
  vfx.pickup(p.x, p.y, p.z, py);
  audio.play('pickup', spatial(p.x, p.z));
  if (p.kind === 'heal') {
    hp = Math.min(hpMax, hp + BALANCE.pickupHeal);
    pickedHeal++;
    dbg('pickup heal +' + BALANCE.pickupHeal + ' → HP ' + Math.round(hp));
  } else {
    addXp(BALANCE.pickupXp);
    pickedXp++;
    dbg('pickup xp +' + BALANCE.pickupXp + ' → Lv ' + prog.level + ' ' + prog.xp + '/' + prog.need);
  }
}
let crouched = false;   // C 键切换：蹲下（这个动作只有下蹲过程，起身用 0.35 s 淡出回站立）
const hud = createHud(document, { debug: params.has('dbg') || params.has('who') });
const flashEl = document.getElementById('flash');
const overEl = document.getElementById('over');
if (overEl) overEl.addEventListener('click', () => { if (gameOver) resetGame(); });
/** 血量归零：一局结束。冻结世界、放指针、把这一局的统计填进结算面板。 */
function die() {
  if (gameOver) return;
  gameOver = true;
  hp = 0;
  closeCards();
  audio.play('die');
  if (document.pointerLockElement) document.exitPointerLock();
  const sum = runSummary({
    time: playTime, wave, kills: runStats.kills, level: prog.level, dmg: runStats.dmg,
    skills: prog.slots.filter(Boolean).map((slot) => ({
      name: SKILL_META[slot.element].name,
      detail: '伤害 ×' + prog.damageMul(slot.element).toFixed(2) + ' · 冷却 ×' + prog.cooldownMul(slot.element).toFixed(2),
    })),
  });
  const over = document.getElementById('over');
  const title = document.getElementById('over-title');
  const grade = document.getElementById('over-grade');
  const rows = document.getElementById('over-rows');
  const skills = document.getElementById('over-skills');
  if (title) title.textContent = sum.title;
  if (grade) grade.textContent = sum.grade;
  if (rows) rows.innerHTML = sum.rows.map((r) => '<div class="over-row"><span>' + r.label + '</span><b>' + r.value + '</b></div>').join('');
  if (skills) skills.innerHTML = sum.skills.length
    ? sum.skills.map((s) => '<div class="over-skill"><span>' + s.name + '</span><i>' + s.detail + '</i></div>').join('')
    : '<div class="over-skill"><span>未获得任何突变</span><i>—</i></div>';
  if (over) over.classList.add('show');
  dbg('game over: wave ' + wave + ' kills ' + runStats.kills + ' dmg ' + Math.round(runStats.dmg));
}

function resetGame() {
  gameOver = false;
  const over = document.getElementById('over');
  if (over) over.classList.remove('show');
  runStats.kills = 0; runStats.dmg = 0;
  numbers.clear();
  py = 0; vy = 0; grounded = true; takeoffT = -1;
  playTime = 0; pickupT = 0; pickedHeal = 0; pickedXp = 0;
  world.resetPickups();
  hp = hpMax; hurtT = 0; hurtAnimT = 0; atkT = 0; atkCD = 0; atkHit = false;
  wave = waveStart - 1; waveT = 0;   // ?wave=N 重开后仍从同一波起
  camDist = null;                        // 重开后相机距离重新算，别带着上一局的遮挡值
  prog.reset();
  cardQueue = 0; closeCards();
  for (const e of enemies) if (e.root.parent) e.root.parent.remove(e.root);
  enemies.length = 0;
  spawnWave();
  if (model) { model.position.set(0, 0, 0); modelYaw = 0; }
  for (let i = 0; i < 2; i++) spawnPickupAt();   // 开局先在地上放两个，不用等刷新
}
addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') resetGame();
  if (gameOver) return;                  // 结算界面：只认 R，其它操作不穿透
  if (e.code === 'KeyC' && (actions.crouch || actions.crouchwalk) && grounded) crouched = !crouched;
  if (cardOpen) {                        // 选卡时数字键选牌，其它操作一律锁住
    if (e.code === 'Digit1' || e.code === 'Numpad1') chooseCard(0);
    else if (e.code === 'Digit2' || e.code === 'Numpad2') chooseCard(1);
    else if (e.code === 'Digit3' || e.code === 'Numpad3') chooseCard(2);
    return;
  }
  if (e.code === 'KeyL') levelUpByKey();
  if (e.code === 'KeyK') unlockNextByKey();
  if (e.code === 'KeyM') { audio.setMuted(!audio.muted); dbg('mute ' + audio.muted); }
  if (e.code === 'KeyJ') startAttack();
  if (e.code === 'Digit1') castSlot(0);
  if (e.code === 'Digit2') castSlot(1);
  if (e.code === 'Digit3') castSlot(2);
  if (e.code === 'Digit4') castSlot(3);
});

function update(dt) {
  if (cardOpen || gameOver) return;       // 选卡 / 结算时整个世界暂停
  if (ffLeft > 0 && model) {              // ?ff=<秒>：先按 60 fps 把世界跑一遍，再继续这一帧
    const n = Math.round(ffLeft * 60);
    ffLeft = 0;
    for (let i = 0; i < n && !gameOver; i++) update(1 / 60);
  }

  // 软锁定：站定不动时镜头缓缓转向最近的活僵尸；一按 WASD 就交还控制权，手转视角后 1.2 s 内不抢
  lookIdle += dt;
  focus = null;
  if (model && !params.has('noaim') && !holdMoveState()) {
    let bestD = AIM.range * AIM.range;
    for (const en of enemies) {
      if (!en.alive) continue;
      const dx = en.root.position.x - model.position.x, dz = en.root.position.z - model.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD) { bestD = d2; focus = en; }
    }
  }
  const aiming = !!focus && lookIdle > AIM.holdOff;
  aimW += ((aiming ? 1 : 0) - aimW) * Math.min(1, dt * (aiming ? 2.4 : 3.6));
  if (aiming && aimW > 0.01) {
    const ty = yawToLookAt(model.position.x, model.position.z, focus.root.position.x, focus.root.position.z);
    rig.yaw = approachAngle(rig.yaw, ty, dt * AIM.rate * aimW);
  }

  // movement is camera relative; W pushes away from the camera
  forward.set(-Math.sin(rig.yaw), 0, -Math.cos(rig.yaw)).normalize();
  right.crossVectors(forward, UP).normalize();   // forward x up = 屏幕右方（UP x forward 得到左方，A/D 会反）

  let ix = 0, iz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;

  moveDir.set(0, 0, 0).addScaledVector(forward, iz).addScaledVector(right, ix);
  const moving = moveDir.lengthSq() > 0 && !!model;   // 蹲下时锁住移动（缺 Crouch Walk）
  const running = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const targetSpeed = !moving ? 0 : crouched ? CROUCH_SPEED : running ? RUN_SPEED : WALK_SPEED;
  speed += (targetSpeed - speed) * Math.min(1, dt * 9);
  // pick the clip for the current state; playback rate tracks real speed so feet stop sliding
  let want = crouched
    ? (moving && actions.crouchwalk ? 'crouchwalk' : 'crouch')
    : (!moving ? 'idle' : running ? 'run' : 'walk');
  if (!actions[want]) want = moving ? 'walk' : 'idle';
  if (!actions[want]) want = 'idle';
  if (atkT > 0) {
    // 挥击片段独占权重，locomotion 等它播完再接管（结束那一帧由 setAnim 交叉淡出）
  } else if (hurtAnimT > 0) {
    hurtAnimT = Math.max(0, hurtAnimT - dt);
    if (hurtAnimT === 0) { curAnim = 'hurt'; setAnim(want, 0.22); }
  } else if (jumpT > 0) {
    jumpT = Math.max(0, jumpT - dt);
    if (jumpT === 0) { curAnim = 'jump'; setAnim(want); }
  } else setAnim(want, curAnim === 'attack' ? 0.18 : crouched && (want === 'crouch' || want === 'crouchwalk') ? 0.12 : 0.25);
  // 落地即刻切回跑/走，不等跳跃片段的收尾 0.4 s 播完
  if (!wasGrounded && grounded && jumpT > 0.02) { jumpT = 0; curAnim = 'jump'; setAnim(want, 0.18); }
  wasGrounded = grounded;
  if (actions.walk) actions.walk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / WALK_SPEED, 0.45, 2.0));
  if (actions.run) actions.run.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / RUN_SPEED, 0.4, 1.25));
  if (actions.crouchwalk) actions.crouchwalk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / CROUCH_SPEED, 0.6, 1.6));

  if (model) {
    if (moving) {
      moveDir.normalize();
      modelYaw = Math.atan2(moveDir.x, moveDir.z); // model faces +Z
    } else if (focus && aimW > 0.05) {
      // 站定时跟着软锁定转身：挥击方向与技能都取自 modelYaw，不对齐就会朝空气挥
      modelYaw = approachAngle(modelYaw,
        Math.atan2(focus.root.position.x - model.position.x, focus.root.position.z - model.position.z),
        dt * 4 * aimW);
    }
    // run reads as a sprint: lean the whole body into the direction of travel
    const leanTarget = THREE.MathUtils.clamp((speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0, 1) * LEAN_MAX;
    lean += (leanTarget - lean) * Math.min(1, dt * 6);
    tmpQ.setFromAxisAngle(UP, modelYaw);
    tmpQ2.setFromAxisAngle(X_AXIS, lean);
    tmpQ.multiply(tmpQ2);
    model.quaternion.slerp(tmpQ, Math.min(1, dt * 10));
    model.position.addScaledVector(moveDir, speed * dt);
    world.resolve(model.position, PLAYER_R, py);

    // 起跳冲量在蓄力结束时施加
    if (takeoffT >= 0) {
      takeoffT -= dt;
      if (takeoffT < 0) { vy = JUMP_V; audio.play('jump'); }
    }
    const gh = world.groundAt(model.position.x, model.position.z, py);
    const impactVy = vy;
    const st = stepVertical({ py, vy, grounded }, dt, GRAV, gh);
    py = st.py; vy = st.vy; grounded = st.grounded;
    model.position.y = py;
    if (!wasGrounded && grounded) {
      vfx.landing(model.position.x, py, model.position.z, THREE.MathUtils.clamp(-impactVy / JUMP_V, 0.35, 1.5));
      audio.play('land', { rate: THREE.MathUtils.clamp(-impactVy / JUMP_V, 0.45, 1.4) });
    }
    // 脚步：间隔随速度变短，跑起来更密
    if (grounded && speed > 0.55 && (stepT -= dt) <= 0) {
      stepT = THREE.MathUtils.clamp(0.62 - speed * 0.055, 0.22, 0.6);
      audio.play('step');
    }
    const sprinting = grounded && speed > RUN_SPEED * 0.55;
    vfx.trailPoint(model.position.x, py, model.position.z, sprinting);
    if (sprinting && (sprintT -= dt) <= 0) { sprintT = 0.07; vfx.sprintDust(model.position.x, py, model.position.z); }

    // 挥击推进：前冲相位 + 命中窗口（startup 结束那一刻判一次）
    atkCD = Math.max(0, atkCD - dt);
    if (hurtT > 0) hurtT -= dt;
    if (params.has('hurt') && hurtT <= 0) hurtPlayer(0);   // ?hurt=1 循环播受击，截图用
    if (atkT > 0) {
      atkT = Math.max(0, atkT - dt);
      const el = atkTotal - atkT;
      // 前冲相位；贴到僵尸身上就停住，别冲进去穿模（角色与僵尸之间没有碰撞体）
      let lungeOk = el < ATTACK.startup + ATTACK.active;
      if (lungeOk) {
        for (const e of enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.root.position.x - model.position.x, e.root.position.z - model.position.z) < (e.stats?.radius ?? ENEMY.radius) + PLAYER_R + 0.05) { lungeOk = false; break; }
        }
      }
      if (lungeOk) {
        model.position.x += Math.sin(modelYaw) * ATTACK.lunge * dt;
        model.position.z += Math.cos(modelYaw) * ATTACK.lunge * dt;
        world.resolve(model.position, PLAYER_R, py);
      }
      if (!atkHit && el >= ATTACK.startup) {
        atkHit = true;
        vfx.slash(model.position.x, py, model.position.z, modelYaw);   // 弧光对齐爪子伸出的那一帧
        attackHit();
      }
    }

    if (enemies.length) {
      const pp = { x: model.position.x, y: py, z: model.position.z };
      for (const e of enemies) {
        e.update(dt, pp, world.groundAt, world.resolve);
        if (e.consumeHit()) {
          audio.play('growl', spatial(e.root.position.x, e.root.position.z));
          const dx = model.position.x - e.root.position.x;
          const dz = model.position.z - e.root.position.z;
          if (Math.hypot(dx, dz) <= (e.stats?.reach ?? ENEMY.reach) + 0.35) hurtPlayer(e.stats?.dmg ?? ENEMY.dmg);
        }
      }
      if (enemies.every((e) => !e.alive)) {
        waveT += dt;
        if (waveT > 2.2) {                 // 无限波：清场 2.2 s 后刷下一波
          waveT = 0;
          for (const e of enemies) if (e.root.parent) e.root.parent.remove(e.root);
          enemies.length = 0;
          spawnWave();
        }
      }
    }

    // 地面道具：开场先摆几个（?pickup=heal@x,z;xp@x,z 可指定，截图/调试用），之后定时随机补位
    if (!pickupSeeded && model) {
      pickupSeeded = true;
      if (params.has('pickup')) {
        for (const spec of params.get('pickup').split(';')) {
          const hit = /^(heal|xp)@(-?[\d.]+),(-?[\d.]+)$/.exec(spec.trim());
          if (hit) world.spawnPickup(hit[1], parseFloat(hit[2]), 0.55, parseFloat(hit[3]));
        }
      } else {
        for (let i = 0; i < 2; i++) spawnPickupAt();
      }
      // ?pt=<秒>：快进道具补位逻辑（无头截图只推进 ~0.4 s，正常拍不出累计过程）
      const pt = parseFloat(params.get('pt'));
      if (pt > 0) {
        for (let t = 0; t < pt; t += 1 / 30) {
          pickupT -= 1 / 30;
          if (pickupT <= 0 && world.active() < PICKUP.max) { spawnPickupAt(); pickupT = PICKUP.interval; }
        }
      }
    }
    pickupT -= dt;
    if (pickupT <= 0 && world.active() < PICKUP.max) {
      spawnPickupAt();
      pickupT = PICKUP.interval;
    }
    picked.length = 0;
    world.tick(dt, performance.now() / 1000, { x: model.position.x, y: py, z: model.position.z }, 1.15, picked);
    for (const p of picked) collectPickup(p);
    playTime += dt;
    const bossNow = enemies.find((e) => e.boss && e.alive);
    hud.update({
      hp, hpMax, level: prog.level, xp: prog.xp, need: prog.need,
      wave: Math.max(1, wave), alive: enemies.filter((e) => e.alive).length,
      boss: bossNow ? { name: (TYPES[bossNow.key]?.name || '变异体') + ' · 首领', hp: bossNow.hp, hpMax: bossNow.hpMax } : null,
      time: playTime, down: false, powerups: pickedHeal + pickedXp, slots: prog.slots,
      cooling: (element) => skills.cooling(element),
      cooldown: (element) => (BALANCE.cooldown[element] ?? 2) * prog.cooldownMul(element),
    });
    rig.target.lerp(
      new THREE.Vector3(model.position.x, model.position.y + (crouched ? 1.05 : 1.45), model.position.z),
      Math.min(1, dt * 7)
    );
  }

  // 相机距离：跑动时略拉远；撞到树干/箱体立刻缩短，脱离遮挡后再慢慢推回
  const wantDist = rig.dist + Math.min(speed, 5) * 0.32;   // 跑起来镜头略拉远
  const targetDist = Math.max(1.35, Math.min(wantDist, camClear(wantDist)));
  if (camDist === null) camDist = targetDist;
  else if (targetDist < camDist) camDist = targetDist;                                   // 挡上了：立即缩，否则会穿进树干
  else camDist += (targetDist - camDist) * Math.min(1, dt * 2.5);
  const h = Math.cos(rig.pitch) * camDist;
  desiredCam.set(
    rig.target.x + Math.sin(rig.yaw) * h,
    Math.max(0.5, rig.target.y + Math.sin(rig.pitch) * camDist),   // 仰视时别把镜头压到地下
    rig.target.z + Math.cos(rig.yaw) * h
  );
  if (!camInit) { camBase.copy(desiredCam); camInit = true; }
  else camBase.lerp(desiredCam, Math.min(1, dt * 6));
  camera.position.copy(camBase).add(skills.shakeRig.shakeOffset);   // 技能镜头抖动叠在基准位姿上
  camera.lookAt(rig.target);
  camera.rotateZ(skills.shakeRig.shakeRoll);

  if (forestLook && model) {
    forestLook.sun.position.copy(model.position).addScaledVector(forestLook.sunDir, 60);
    forestLook.sun.target.position.copy(model.position);
    forestLook.sun.target.updateMatrixWorld();
    forestLook.sun.shadow.camera.updateProjectionMatrix();
    forestLook.sky.position.copy(camera.position);
    if (vegetationUniforms) {
      if (!params.has('still')) vegetationTime += dt;
      updateVegetationUniforms(vegetationUniforms, vegetationTime, params.get('wind') === '0' ? 0 : 1);
      if (window.__vegetation) {
        window.__vegetation.time = vegetationTime;
        window.__vegetation.strength = vegetationUniforms.uWindStrength.value;
      }
    }
    if (forestDetail && !params.has('still')) forestDetail.update(dt);
    if (atmo && !params.has('still')) atmo.update(dt, model.position);   // ?still=1 冻结雾片漂移，便于逐像素对照
    if (!params.has('still')) sunT += dt;
    if (sunT > 0.1) {          // 太阳缓慢移动：方位 ±20°、仰角 8~14°，光柱与天穹跟着同步
      sunT = 0;
      const t = params.has('sun') ? parseFloat(params.get('sun')) : performance.now() / 1000;   // ?sun= 冻结太阳位置便于对照
      const az = -0.55 + Math.sin(t / 47) * 0.35;
      const el = 0.20 + Math.sin(t / 61) * 0.05;
      const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
      forestLook.setSunDir(d);
      if (vegetationUniforms) vegetationUniforms.uSunDirection.value.copy(d);
      if (atmo) atmo.setSunDir(d);
      skills.setSunDir(d);
    }
  }
  if (params.has('atk') && model && enemies.length && grounded) {   // ?atk=1 自动连挥，配合 HUD 读数验证状态机
    if (atkT <= 0 && atkCD <= 0) startAttack();
  }
  if (feedT >= 0 && model && enemies.length && playTime >= feedT) {  // ?feed=<秒>：到点强制结算一次普攻（拍伤害数字用）
    feedT = -1;
    attackHit();
  }
  if (fxDemo && model) {
    const fire = () => {
      const p = model.position;
      if (fxDemo === 'land') vfx.landing(p.x, py, p.z, 1.35);
      else vfx.pickup(p.x + 0.4, py + 1.05, p.z - 1.2, py);
    };
    if (params.has('fxhold')) {          // 定格：先推进到指定相位，之后不再推进
      fire();
      for (let i = 0, n = Math.round(parseFloat(params.get('fxhold')) * 60); i < n; i++) vfx.update(1 / 60);
      fxDemo = null; fxFrozen = true;
    } else if ((fxNext -= dt) <= 0) { fxNext = 0.9; fire(); }
  }
  vfx.update(fxFrozen ? 0 : dt);

  if (skillDemo && model) {                 // ?skill=ice|thunder 自动放一次；&skillhold=<秒> 定格在该相位
    castSkill(skillDemo, true);
    const hold = params.has('skillhold') ? parseFloat(params.get('skillhold')) : null;
    if (hold !== null) { for (let i = 0, n = Math.round(hold * 60); i < n; i++) skills.update(1 / 60); skillFrozen = true; }
    skillDemo = null;
  }
  if (boomDemo && model) {
    handleWorldHits(world.damageAt(boomDemo[0], boomDemo[1], 1.1, 999));
    const hold = params.has('boomhold') ? parseFloat(params.get('boomhold')) : null;
    if (hold !== null) {
      for (let i = 0, n = Math.round(hold * 60); i < n; i++) { updateBooms(1 / 60); vfx.update(1 / 60); }
      boomFrozen = true;
    }
    boomDemo = null;
  }
  skills.update(skillFrozen ? 0 : dt);
  if (!skillFrozen && !boomFrozen) updateBooms(dt);
  key.position.set(model ? model.position.x + 5.5 : 5.5, 9, model ? model.position.z + 4.5 : 4.5);
  ground.position.set(model ? model.position.x : 0, 0, model ? model.position.z : 0);
  grid.position.x = ground.position.x;
  grid.position.z = ground.position.z;

  if (params.has('dbg') && dbgEl) {
    const f = (n) => {
      const a = actions[n];
      return a ? n + ':t' + a.time.toFixed(2) + '/w' + a.getEffectiveWeight().toFixed(2) + (a.paused ? '/P' : '') : n + ':--';
    };
    dbgEl.textContent = [f('crouch'), f('crouchwalk'), f('walk'), 'cur=' + curAnim, 'crouched=' + crouched].join('  ');
  }
  if (hurtFlash > 0) {                    // 受击红晕：0.35 s 衰减，比屏幕闪光更接近「被咬了一口」
    if (!params.has('hurtfreeze')) hurtFlash = Math.max(0, hurtFlash - dt * 2.6);
    if (hurtEl) hurtEl.style.opacity = (hurtFlash * 0.7).toFixed(3);
  }
  if (params.has('dmgdump')) {             // ?dmgdump=1：把数字池状态写进 #probe（无头 dump DOM 读它）
    const pr = document.getElementById('probe');
    if (pr) pr.textContent = 'dmg live ' + numbers.count() + ' · hitstop ' + hitstop.t.toFixed(3) + ' · t ' + playTime.toFixed(2) + ' · foes ' + enemies.length + ' · feed ' + feedT.toFixed(2) + ' · model ' + (model ? 1 : 0) + ' · dmg ' + Math.round(runStats.dmg) + ' · e0 ' + (enemies[0] && model ? (Math.hypot(enemies[0].root.position.x - model.position.x, enemies[0].root.position.z - model.position.z)).toFixed(2) + '/' + Math.round(enemies[0].hp) : '-') + ' · yaw ' + modelYaw.toFixed(2) + ' · peak ' + peakStop.toFixed(3);
  }
  if (flashEl) {                          // demo 的 ScreenFlash 靠合成 pass 读，这里用一层 DOM 叠色代替
    const f = skills.flash;
    flashEl.style.opacity = f.strength.toFixed(3);
    if (f.strength > 0.001) {
      flashEl.style.backgroundColor = 'rgb(' + Math.round(f.color.r * 255) + ',' + Math.round(f.color.g * 255) + ',' + Math.round(f.color.b * 255) + ')';
    }
  }
  // ?die=<秒>：到点直接结束这一局（拍结算面板用；放在最后，波次与统计都已推进过）
  if (dieAt >= 0 && !gameOver && playTime >= dieAt) die();
  if (mixer && !window.__frozen) mixer.update(dt);

  if (model && stateEl) {
    stateEl.textContent =
      `pos ${model.position.x.toFixed(1)}, ${model.position.z.toFixed(1)} · y ${py.toFixed(2)} · speed ${speed.toFixed(1)} m/s · clip ${(jumpT > 0 ? 'jump' : want).toUpperCase()}${grounded ? '' : ' · 空中'}` +
      (params.has('atk') ? ` · cur ${curAnim} · atkT ${atkT.toFixed(2)} · hit ${atkHit ? 1 : 0}` : '') +
      ((params.has('atk') || params.has('skill')) ? ` · 僵尸 ${enemies.filter((e) => e.alive).length} 活` : '') +
    (aimW > 0.15 ? ' · 锁定' : '') +
    (audio.muted ? ' · 静音(M)' : '') +
    (params.has('who') ? ' · P=' + glbUrl.split('/').pop() + ' · ' + enemies.map((e) => {
      const p = e.root.position.clone().setY(e.root.position.y + 1).project(camera);
      return e.key + '@' + e.root.position.x.toFixed(1) + ',' + e.root.position.z.toFixed(1) + ' sx' + ((p.x * 0.5 + 0.5) * 100).toFixed(0);
    }).join(' ') : '') +
      ` · ${skillHud()}`;
  }
}

let acc = 0, frames = 0;
function tick() {
  const raw = Math.min(clock.getDelta(), 0.05);
  const step = hitstop.consume(raw);      // 顿帧只缩世界时间；数字/相机/输入照走真实时间
  // ?halt=<世界秒>：到这个时间就冻住世界（只继续画），无头拍对照图时两侧背景才逐像素一致
  if (haltT >= 0 && playTime >= haltT) update(0); else update(step.world);
  numbers.update(step.ui);
  if (postfx) { postfx.renderDepth(); postfx.render(); }
  else renderer.render(scene, camera);
  frames++; acc += raw;
  if (acc > 0.5) {
    const ri = postfx ? postfx.info : renderer.info.render;   // composer 会重置 info，用 postfx 存下的场景 pass 数值
    statsEl.textContent = `${(frames / acc).toFixed(0)} fps · ${ri.triangles.toLocaleString()} tri · ${ri.calls} draw`;
    frames = 0; acc = 0;
  }
  requestAnimationFrame(tick);
}
tick();

addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (postfx) postfx.resize();
  skills.resize(window.innerWidth, window.innerHeight);
});