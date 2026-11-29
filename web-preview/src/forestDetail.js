
// 森林补细节：岩石、蕨草、蘑菇、倒木与树桩、萤火虫。
// 全部用 InstancedMesh / Points，几十上百个物体只占 8 个 draw call；随机数固定种子，截图可复现。
import * as THREE from 'three';
import { enhanceVegetationMaterial } from './vegetation.js';
import { applyForestMaterials } from './materials.js';

function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 一簇草叶：6 片薄三角面，向内收拢、向上收尖 */
function tuftGeometry(rand) {
  const pos = [];
  const blades = 7;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rand() * 0.5;
    const lean = 0.16 + rand() * 0.2;
    const h = 0.34 + rand() * 0.3;
    const w = 0.035 + rand() * 0.02;
    const dx = Math.cos(a), dz = Math.sin(a);
    const bx = dx * 0.05, bz = dz * 0.05;
    const tx = dx * lean, tz = dz * lean;
    pos.push(bx - dz * w, 0, bz + dx * w);
    pos.push(bx + dz * w, 0, bz - dx * w);
    pos.push(tx, h, tz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** 晃动过的多面体：一个石头 */
function rockGeometry(rand, detail = 0) {
  const g = new THREE.IcosahedronGeometry(0.5, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = v.x.toFixed(3) + ',' + v.y.toFixed(3) + ',' + v.z.toFixed(3);
    let k = seen.get(key);
    if (k === undefined) { k = 0.74 + rand() * 0.52; seen.set(key, k); }
    v.multiplyScalar(k);
    v.y *= 0.78;                       // 压扁一点，像半埋的石头
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function scatterForest(scene, opts = {}) {
  const boxes = opts.boxes || [];
  const radius = opts.radius || 26;
  const rand = mulberry(0x5eed11);
  const group = new THREE.Group();
  group.name = 'forest-detail';
  scene.add(group);

  const blocked = (x, z, pad) => {
    for (const b of boxes) {
      if (x > b.minx - pad && x < b.maxx + pad && z > b.minz - pad && z < b.maxz + pad) return true;
    }
    return false;
  };
  const spot = (minR, maxR, pad) => {
    for (let k = 0; k < 24; k++) {
      const a = rand() * Math.PI * 2;
      const r = minR + Math.sqrt(rand()) * (maxR - minR);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!blocked(x, z, pad)) return { x, z };
    }
    return null;
  };

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const eul = new THREE.Euler();
  const sv = new THREE.Vector3();
  const pv = new THREE.Vector3();
  const col = new THREE.Color();

  // ---- 岩石 ----
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b6d66, roughness: 0.92, metalness: 0, vertexColors: false });
  const rockGeos = [rockGeometry(rand, 0), rockGeometry(rand, 0), rockGeometry(rand, 1)];
  const rockTotal = 44;
  for (const geo of rockGeos) {
    const n = Math.ceil(rockTotal / rockGeos.length);
    const im = new THREE.InstancedMesh(geo, rockMat, n);
    im.userData.forestMaterial = 'Rock';
    im.userData.pbrRepeat = 1;
    im.castShadow = true; im.receiveShadow = true;
    for (let i = 0; i < n; i++) {
      const s = spot(3.4, radius, 0.5) || { x: 0, z: -30 };
      const sc = 0.5 + rand() * 1.15;
      eul.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
      q.setFromEuler(eul);
      sv.set(sc * (0.85 + rand() * 0.4), sc * (0.6 + rand() * 0.5), sc * (0.85 + rand() * 0.4));
      m4.compose(pv.set(s.x, -0.06 * sc, s.z), q, sv);
      im.setMatrixAt(i, m4);
      const t = 0.45 + rand() * 0.3;
      im.setColorAt(i, col.setRGB(t * 0.5, t * 0.53, t * 0.44));
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im);
  }

  // ---- 草丛 / 蕨叶 ----
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0x5d7040, roughness: 0.78, metalness: 0, side: THREE.DoubleSide,
  });
  if (opts.vegetation) enhanceVegetationMaterial(tuftMat, opts.vegetation, { height: 0.65, amount: 1, translucency: 0.24 });
  const tuftSets = [tuftGeometry(rand), tuftGeometry(rand)];
  for (const geo of tuftSets) {
    const n = 110;
    const im = new THREE.InstancedMesh(geo, tuftMat, n);
    for (let i = 0; i < n; i++) {
      const s = spot(2.2, radius, 0.15) || { x: 0, z: -30 };
      eul.set(0, rand() * Math.PI * 2, 0);
      q.setFromEuler(eul);
      const sc = 0.75 + rand() * 0.9;
      m4.compose(pv.set(s.x, 0, s.z), q, sv.set(sc, sc * (0.8 + rand() * 0.6), sc));
      im.setMatrixAt(i, m4);
      const t = 0.55 + rand() * 0.45;
      im.setColorAt(i, col.setRGB(0.32 * t, 0.42 * t, 0.21 * t));
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im);
  }

  // ---- 蘑菇（伞 + 柄，两张实例网格共用一套位置） ----
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.6, metalness: 0,
    emissive: new THREE.Color(0x33224a), emissiveIntensity: 0.9,
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.8, metalness: 0 });
  const capGeo = new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const stemGeo = new THREE.CylinderGeometry(0.028, 0.038, 0.14, 7);
  const shrooms = 34;
  const caps = new THREE.InstancedMesh(capGeo, capMat, shrooms);
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, shrooms);
  for (let i = 0; i < shrooms; i++) {
    const s = spot(2.6, radius, 0.2) || { x: 0, z: -30 };
    const sc = 0.7 + rand() * 0.9;
    const yaw = rand() * Math.PI * 2;
    q.setFromEuler(eul.set(0, yaw, 0));
    m4.compose(pv.set(s.x, 0.14 * sc, s.z), q, sv.set(sc, sc, sc));
    stems.setMatrixAt(i, m4);
    m4.compose(pv.set(s.x, 0.14 * sc, s.z), q, sv.set(sc * 1.1, sc * 0.9, sc * 1.1));
    caps.setMatrixAt(i, m4);
    caps.setColorAt(i, col.setHSL(0.72 + rand() * 0.1, 0.45, 0.62));
  }
  caps.instanceMatrix.needsUpdate = true;
  stems.instanceMatrix.needsUpdate = true;
  if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
  caps.castShadow = true;
  group.add(caps, stems);

  // ---- 倒木与树桩 ----
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3f33, roughness: 0.95, metalness: 0 });
  const logGeo = new THREE.CylinderGeometry(0.27, 0.32, 2.6 + rand(), 10, 1);
  const logs = new THREE.InstancedMesh(logGeo, woodMat, 7);
  logs.userData.forestMaterial = 'Bark';
  logs.userData.pbrRepeat = 1;
  for (let i = 0; i < 7; i++) {
    const s = spot(5.5, radius - 2, 0.9) || { x: 0, z: -30 };
    q.setFromEuler(eul.set(Math.PI / 2, rand() * Math.PI, 0.12 * (rand() - 0.5)));
    m4.compose(pv.set(s.x, 0.24, s.z), q, sv.set(1, 1 + rand() * 0.4, 1));
    logs.setMatrixAt(i, m4);
    logs.setColorAt(i, col.setRGB(0.5 + rand() * 0.2, 0.42 + rand() * 0.15, 0.32 + rand() * 0.12));
  }
  logs.instanceMatrix.needsUpdate = true;
  if (logs.instanceColor) logs.instanceColor.needsUpdate = true;
  logs.castShadow = true; logs.receiveShadow = true;
  group.add(logs);

  const stumpGeo = new THREE.CylinderGeometry(0.42, 0.52, 0.46, 11, 1);
  const stumps = new THREE.InstancedMesh(stumpGeo, woodMat, 5);
  stumps.userData.forestMaterial = 'Bark';
  stumps.userData.pbrRepeat = 1;
  for (let i = 0; i < 5; i++) {
    const s = spot(4.5, radius - 3, 0.9) || { x: 0, z: -30 };
    q.setFromEuler(eul.set(0, rand() * Math.PI * 2, 0));
    m4.compose(pv.set(s.x, 0.2, s.z), q, sv.setScalar(0.8 + rand() * 0.6));
    stumps.setMatrixAt(i, m4);
  }
  stumps.instanceMatrix.needsUpdate = true;
  stumps.castShadow = true; stumps.receiveShadow = true;
  group.add(stumps);

  // ---- 萤火虫 ----
  const FLIES = 150;
  const flyPos = new Float32Array(FLIES * 3);
  const flyPhase = new Float32Array(FLIES * 2);
  for (let i = 0; i < FLIES; i++) {
    const a = rand() * Math.PI * 2;
    const r = 2 + Math.sqrt(rand()) * 17;
    flyPos[i * 3] = Math.cos(a) * r;
    flyPos[i * 3 + 1] = 0.5 + rand() * 2.4;
    flyPos[i * 3 + 2] = Math.sin(a) * r;
    flyPhase[i * 2] = rand() * Math.PI * 2;
    flyPhase[i * 2 + 1] = 0.4 + rand() * 0.9;
  }
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  const flyMat = new THREE.PointsMaterial({
    color: 0xffe9a8, size: 0.075, sizeAttenuation: true, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
  });
  const flies = new THREE.Points(flyGeo, flyMat);
  flies.frustumCulled = false;
  group.add(flies);

  const pbrMaterials = opts.pbrMaps ? applyForestMaterials(group, opts.pbrMaps) : 0;
  let t = 0;
  return {
    group,
    vegetationMaterials: opts.vegetation ? 1 : 0,
    pbrMaterials,
    counts: { rocks: rockTotal, tufts: 220, shrooms, logs: 7, stumps: 5, flies: FLIES },
    update(dt) {
      t += dt;
      const p = flyGeo.attributes.position;
      for (let i = 0; i < FLIES; i++) {
        const ph = flyPhase[i * 2], sp = flyPhase[i * 2 + 1];
        p.array[i * 3] += Math.sin(t * sp + ph) * dt * 0.12;
        p.array[i * 3 + 1] += Math.cos(t * sp * 0.7 + ph) * dt * 0.16;
        p.array[i * 3 + 2] += Math.cos(t * sp + ph * 1.3) * dt * 0.12;
      }
      p.needsUpdate = true;
      // 呼吸式明灭
      flyMat.opacity = 0.62 + 0.28 * Math.sin(t * 1.7);
    },
  };
}
