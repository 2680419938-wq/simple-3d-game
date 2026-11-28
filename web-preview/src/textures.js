
// 程序化材质贴图：森林的地面与树皮。全部用 canvas 现场生成，不引入任何图片素材。
import * as THREE from 'three';

const TMP = 512;

// 可平铺的值噪声：格点按 cells 取模，所以 0 与 TMP 处的值相同，贴图无缝。
function valueNoise(size, cells, seed) {
  const rnd = mulberry(seed);
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(size * size);
  const s = cells / size;
  const lerp = (a, b, t) => a + (b - a) * t;
  for (let y = 0; y < size; y++) {
    const fy = y * s, y0 = Math.floor(fy), ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = x * s, x0 = Math.floor(fx), tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      const a = g[(y0 % cells) * cells + (x0 % cells)], b = g[(y0 % cells) * cells + x1];
      const c = g[y1 * cells + (x0 % cells)], d = g[y1 * cells + x1];
      out[y * size + x] = lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
    }
  }
  return out;
}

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

function fbm(size, octaves, baseCells, seed) {
  const acc = new Float32Array(size * size);
  let amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise(size, baseCells * (1 << o), seed + o * 7919);
    for (let i = 0; i < acc.length; i++) acc[i] += n[i] * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < acc.length; i++) acc[i] /= total;
  return acc;
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function toTexture(c, srgb) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** 由高度场生成法线贴图（Sobel 差分，边界环绕以保持可平铺） */
function normalFromHeight(h, size, strength) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const y0 = ((y - 1 + size) % size) * size, y1 = ((y + 1) % size) * size, yc = y * size;
    for (let x = 0; x < size; x++) {
      const x0 = (x - 1 + size) % size, x1 = (x + 1) % size;
      const dx = (h[yc + x0] - h[yc + x1]) * strength;
      const dy = (h[y0 + x] - h[y1 + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (yc + x) * 4;
      img.data[i] = Math.round((dx / len * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((dy / len * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, false);
}

const mix = (a, b, t) => a + (b - a) * t;

/** 林地地面：湿土 + 苔藓斑块 + 碎石粒 + 落叶碎屑 */
export function groundMaps(size = TMP) {
  const patch = fbm(size, 4, 3, 1013);        // 大块苔藓/泥土分布
  const grain = fbm(size, 3, 24, 7717);       // 细颗粒
  const pebble = fbm(size, 2, 96, 3301);      // 小石子
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const p = patch[i], g = grain[i], s = pebble[i];
    let m = Math.min(1, Math.max(0, (p - 0.40) * 3.2));      // 苔藓权重（斑块更分明）
    m *= 0.5 + 0.5 * g;
    const soil = [0.235, 0.185, 0.135], moss = [0.30, 0.375, 0.175], litter = [0.36, 0.26, 0.14];
    let r = mix(soil[0], moss[0], m), gg = mix(soil[1], moss[1], m), b = mix(soil[2], moss[2], m);
    const leaf = Math.min(1, Math.max(0, (patch[i] * 0.6 + grain[i] * 0.4 - 0.58) * 3.4));   // 落叶碎屑
    r = mix(r, litter[0], leaf * 0.7); gg = mix(gg, litter[1], leaf * 0.7); b = mix(b, litter[2], leaf * 0.7);
    const shade = 0.66 + 0.62 * g;
    r *= shade; gg *= shade; b *= shade;
    if (s > 0.72) {                                          // 浅色碎石
      const k = Math.min(1, (s - 0.72) * 5) * 0.55;
      r = mix(r, 0.52, k); gg = mix(gg, 0.50, k); b = mix(b, 0.44, k);
    }
    if (s < 0.18) {                                          // 小坑（更暗）
      const k = Math.min(1, (0.18 - s) * 5) * 0.5;
      r *= 1 - k; gg *= 1 - k; b *= 1 - k;
    }
    const o = i * 4;
    img.data[o] = Math.min(255, Math.round(Math.pow(r, 1 / 2.2) * 255));
    img.data[o + 1] = Math.min(255, Math.round(Math.pow(gg, 1 / 2.2) * 255));
    img.data[o + 2] = Math.min(255, Math.round(Math.pow(b, 1 / 2.2) * 255));
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = grain[i] * 0.35 + pebble[i] * 0.65;
  return { map: toTexture(c, true), normalMap: normalFromHeight(height, size, 2.6) };
}

/** 树皮：竖向裂纹 + 苔藓痕 */
export function barkMaps(w = 256, h = 512) {
  const v = fbm(512, 4, 6, 4241);        // 竖向拉伸用同一张噪声按行拉伸采样
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sy = Math.floor((y / h) * 512);
      // 竖向纹理按行做低频横向抖动，避免出现「灯芯绒」那样整齐的直条纹
      const wob = (v[((sy >> 2) * 512) + (Math.floor((x / w) * 64) % 512)] - 0.5) * 0.06;
      const sx = Math.floor((((x / w + wob) % 1 + 1) % 1) * 512);
      const n = v[sy * 512 + sx] * 0.55 + v[((sy * 3) % 512) * 512 + ((sx * 7) % 512)] * 0.45;
      const crack = Math.sin((x / w) * Math.PI * 2 * 9 + n * 6) * 0.5 + 0.5;
      const ridge = Math.sin((x / w) * Math.PI * 2 * 3 + n * 2.5) * 0.5 + 0.5;
      let k = 0.30 + 0.95 * n;                     // 明暗跨度拉大，树皮才有竖向体积感
      k *= 0.55 + 0.65 * crack;                    // 深沟
      k *= 0.85 + 0.30 * ridge;                    // 宽棱
      const r = 0.42 * k, g = 0.36 * k, b = 0.30 * k;    // 偏灰的湿树皮
      const moss = Math.max(0, (n - 0.58) * 2.4) * 0.6;
      const o = (y * w + x) * 4;
      img.data[o] = Math.round(Math.min(1, mix(r, 0.17, moss)) * 255);
      img.data[o + 1] = Math.round(Math.min(1, mix(g, 0.26, moss)) * 255);
      img.data[o + 2] = Math.round(Math.min(1, mix(b, 0.13, moss)) * 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { map: toTexture(c, true) };
}

/** 森林地面材质（贴图平铺 4 m 一格）；tiles 是整块地面的边长 / 4 m */
export function forestGroundMaterial(tiles = 30) {
  const { map, normalMap } = groundMaps();
  map.repeat.set(tiles, tiles);
  normalMap.repeat.set(tiles, tiles);
  return new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.95, metalness: 0,
  });
}

/** 树皮材质：沿树干方向拉伸（树皮纹理只做颜色，法线靠几何本身） */
export function forestBarkMaterial() {
  const { map } = barkMaps();
  map.repeat.set(2, 2);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
}
