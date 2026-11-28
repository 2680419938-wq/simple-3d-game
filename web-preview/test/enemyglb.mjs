// 烘好的三份敌人 GLB（AnimLib/zombiegirl_build.py 产物）：骨架/动作/贴图/尺寸/体型差异自检。
// node 里 GLTFLoader 没有 DOM 与 ImageBitmap，先把纹理解析掉再喂给它。
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { stripRootDrift, ENEMY, Enemy, TYPES, TYPE_KEYS } from '../src/enemy.js';

// walker 是标定基准（数值是当初逐帧量过的），另两种只卡范围
// 尺度是「源模型自带的」，变异体原模型只有 1.18 m 高，进游戏靠 height 归一化，所以这里卡原生值
const EXPECT = {
  walker: { prims: 7, tris: 7448, hips: 1.08, head: 1.82, walk: 0.31, run: 2.77 },
  runner: { tris: 8144, hipsMin: 0.9, headMin: 1.6, walk: 0.31, run: 2.77 },
  brute:  { tris: 24564, hipsMin: 0.55, headMin: 1.0, walk: 0.31, run: 2.77 },
};

function stripTextures(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binStart), binType = buf.readUInt32LE(binStart + 4);
  const bin = buf.subarray(binStart + 8, binStart + 8 + binLen);
  const anims = (json.animations || []).map((a) => a.name);
  delete json.images; delete json.textures; delete json.samplers;
  delete json.extensionsUsed; delete json.extensionsRequired;
  for (const m of json.materials || []) {
    delete m.extensions;
    for (const k of Object.keys(m)) {
      if (k.endsWith('Texture')) delete m[k];
      if (k === 'pbrMetallicRoughness') for (const kk of Object.keys(m[k])) if (kk.endsWith('Texture')) delete m[k][kk];
    }
  }
  let js = Buffer.from(JSON.stringify(json), 'utf8');
  while (js.length % 4) js = Buffer.concat([js, Buffer.from(' ')]);
  const out = Buffer.alloc(12 + 8 + js.length + 8 + bin.length);
  out.write('glTF', 0, 'ascii'); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(js.length, 12); out.writeUInt32LE(0x4e4f534a, 16); js.copy(out, 20);
  const off = 20 + js.length;
  out.writeUInt32LE(bin.length, off); out.writeUInt32LE(binType, off + 4); bin.copy(out, off + 8);
  return { out, animNames: anims };
}

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const show = (spec) => String(spec);

const hipsTrack = (clip) => clip.tracks.find((t) => /mixamorig:?Hips\.position$/.test(t.name));
const seam = (clip) => {
  const v = hipsTrack(clip).values, n = v.length;
  return Math.max(Math.abs(v[n - 3] - v[0]), Math.abs(v[n - 2] - v[1]), Math.abs(v[n - 1] - v[2]));
};

const stats = {}, scales = {};
for (const key of TYPE_KEYS) {
  const exp = EXPECT[key];
  const file = new URL('../public/models/enemy/' + key + '.glb', import.meta.url);
  const raw = readFileSync(file);
  ok(raw.length > 1e6, key + ': glb has payload, ' + raw.length + ' B');
  stats[key] = { bytes: raw.length };

  const { out, animNames } = stripTextures(raw);
  const tmp = join(tmpdir(), 'enemy_' + key + '_notex.glb');
  writeFileSync(tmp, out);
  const ab = readFileSync(tmp);
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(ab.buffer.slice(ab.byteOffset, ab.byteOffset + ab.byteLength), '', res, rej));
  unlinkSync(tmp);

  const scene = gltf.scene;
  ok(Math.abs(scene.scale.x - 1) < 1e-3, key + ': root scale baked to 1, got ' + scene.scale.x);

  const want = ['idle', 'walk', 'run', 'attack', 'death'];
  ok(want.every((n) => animNames.includes(n)), key + ': carries 5 clips, got ' + animNames.join(','));
  ok(gltf.animations.every((c) => c.tracks.length >= 150), key + ': clips drive the whole skeleton, min tracks ' + Math.min(...gltf.animations.map((c) => c.tracks.length)));

  let skin = 0, tris = 0;
  scene.traverse((o) => { if (o.isSkinnedMesh) { skin++; tris += o.geometry.index.count / 3; } });
  ok(skin > 0, key + ': has skinned mesh');
  ok(tris > 3000, key + ': real mesh, ' + Math.round(tris) + ' tris');
  stats[key].tris = Math.round(tris);
  if (exp.prims) ok(skin === exp.prims, key + ': ' + exp.prims + ' primitives, got ' + skin);
  if (exp.tris) ok(Math.abs(tris - exp.tris) < 100, key + ': tris ~' + exp.tris + ', got ' + Math.round(tris));

  const bone = (n) => scene.getObjectByName(n);
  const v = new THREE.Vector3();
  const wy = (o) => (o ? o.getWorldPosition(v).y : NaN);
  scene.updateMatrixWorld(true);
  const restHips = wy(bone('mixamorigHips')), restHead = wy(bone('mixamorigHead'));
  if (exp.hips) ok(Math.abs(restHips - exp.hips) < 0.08, key + ': rest hips ~' + show(exp.hips) + ' m, got ' + restHips.toFixed(3));
  if (exp.head) ok(Math.abs(restHead - exp.head) < 0.08, key + ': rest head ~' + show(exp.head) + ' m, got ' + restHead.toFixed(3));
  if (exp.hipsMin) ok(restHips > exp.hipsMin, key + ': rest hips > ' + exp.hipsMin + ' m, got ' + restHips.toFixed(3));
  if (exp.headMin) ok(restHead > exp.headMin, key + ': rest head > ' + exp.headMin + ' m, got ' + restHead.toFixed(3));

  const mixer = new THREE.AnimationMixer(scene);
  for (const c of gltf.animations) {
    mixer.stopAllAction();
    const a = mixer.clipAction(c); a.reset(); a.play();
    for (let i = 0; i < 30; i++) mixer.update(1 / 30);
    const hips = wy(bone('mixamorigHips')), head = wy(bone('mixamorigHead'));
    ok(head > restHead * 0.7 && hips > restHips * 0.45 && hips < restHips * 1.45,
      key + ': ' + c.name + ' stays upright (hips ' + hips.toFixed(2) + ', head ' + head.toFixed(2) + ')');
  }
  ok(gltf.animations.find((c) => c.name === 'attack').duration > 2.4, key + ': attack clip long enough to read');

  // 根位移剥离：GLB 里漂移落在轨道 y 上（FBX 是 z），三个分量都要算，
  // 否则设计地速会算成 0，播放速率 = 移动速度 / 0 → 片段几十万倍速，看起来是原地抽搐。
  for (const gait of ['walk', 'run']) {
    const c = gltf.animations.find((x) => x.name === gait);
    const track = hipsTrack(c);
    const save = Float32Array.from(track.values);
    ok(seam(c) > 0.5, key + ': ' + gait + ' clip actually drifts before strip, seam ' + seam(c).toFixed(1) + ' cm');
    const sp = stripRootDrift(c, 0.01);
    ok(seam(c) < 0.01, key + ': ' + gait + ' seam stripped, ' + seam(c).toFixed(4) + ' cm');
    ok(Math.abs(sp - exp[gait]) < 0.08, key + ': ' + gait + ' design speed ~' + show(exp[gait]) + ' m/s, got ' + sp.toFixed(3));
    const rate = (ENEMY[gait === 'walk' ? 'walkSpeed' : 'runSpeed'] * TYPES[key][gait]) / sp;
    ok(rate > 0.25 && rate < 4, key + ': ' + gait + ' timeScale sane, got ' + rate.toFixed(2));
    track.values.set(save);
  }

  // 剥完再整周期播一遍：髋部不能有任何单帧瞬移
  const walkC = gltf.animations.find((c) => c.name === 'walk');
  const wsave = Float32Array.from(hipsTrack(walkC).values);
  stripRootDrift(walkC, 0.01);
  const m2 = new THREE.AnimationMixer(scene);
  m2.stopAllAction();
  const a2 = m2.clipAction(walkC); a2.reset(); a2.play();
  const hp = new THREE.Vector3(), prevHp = new THREE.Vector3();
  let maxSite = 0;
  for (let i = 0; i <= Math.ceil(walkC.duration * 60); i++) {
    m2.update(1 / 60);
    scene.updateMatrixWorld(true);
    bone('mixamorigHips').getWorldPosition(hp);
    if (i) maxSite = Math.max(maxSite, hp.distanceTo(prevHp));
    prevHp.copy(hp);
  }
  ok(maxSite < 0.05, key + ': no hip teleport across walk loop after strip, max per-frame ' + (maxSite * 100).toFixed(1) + ' cm');
  hipsTrack(walkC).values.set(wsave);

  // 三个源模型自带单位不同（女僵尸 1.82 m、变异体只有 1.18 m），Enemy 必须按量出来的
  // 原模型高度归一到 TYPES.height，否则变异体进游戏比普通僵尸还矮。
  const e = new Enemy({ proto: scene, clips: gltf.animations, clipSpeed: { walk: 1, run: 1 }, scale: 1, height: restHead, type: TYPES[key], key },
    { x: 0, y: 0, z: 0 });
  e.root.updateMatrixWorld(true);
  const shownHead = e.root.scale.x * restHead;   // 归一化后的头顶高度
  ok(Math.abs(shownHead - TYPES[key].height) < 0.02,
    key + ': on-screen head ' + TYPES[key].height + ' m, got ' + shownHead.toFixed(2) + ' (native ' + restHead.toFixed(2) + ', scale ' + e.root.scale.x.toFixed(2) + ')');
  scales[key] = e.root.scale.x;
}

// 三种体型必须是三个不同角色：曾经 Mutant Punch.fbx 的网格其实就是 Zombiegirl，
// 导出后与 walker.glb 逐字节相同（MD5 一致），只有血量差没有外观差。
const tris = TYPE_KEYS.map((k) => stats[k].tris);
ok(new Set(tris).size === tris.length, '3 body types have 3 distinct meshes, tris ' + tris.join(' / '));
ok(new Set(TYPE_KEYS.map((k) => stats[k].bytes)).size === TYPE_KEYS.length, '3 body types have 3 distinct glb payloads');
ok(TYPES.brute.hp > TYPES.runner.hp && TYPES.runner.walk > TYPES.brute.walk, 'brute tankier, runner faster');
// 变异体源模型只有 1.18 m，靠缩放到 2.40 m 才比普通僵尸高大：缩放系数必然最大
ok(scales.brute > scales.walker && scales.walker > 0.9, 'brute is scaled up to read bigger, scale ' + TYPE_KEYS.map((k) => k + '=' + scales[k].toFixed(2)).join(' '));
console.log(TYPE_KEYS.map((k) => k + '=' + stats[k].tris + 'tri/' + Math.round(stats[k].bytes / 1024) + 'KB').join(' '));
const heads = TYPE_KEYS.map((k) => k + '=' + TYPES[k].height + 'm');
ok(TYPES.brute.height > TYPES.walker.height + 0.4 && TYPES.walker.height > TYPES.runner.height, 'body heights read tall-first ' + heads.join(' '));
console.log(fail === 0 ? 'enemyglb: ' + pass + ' PASS' : 'enemyglb: ' + pass + ' PASS, ' + fail + ' FAIL');
