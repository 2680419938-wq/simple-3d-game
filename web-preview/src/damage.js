import * as THREE from 'three';
import { DMG_LIMIT, dmgMotion, dmgStyle } from './feedback.js';

// DOM 浮动伤害数字：投影到屏幕像素，不复用 three 的 Sprite（省 draw call，字形也不被 bloom 糊掉）
export function createDamageNumbers({ camera, enabled = true, freeze = false } = {}) {   // freeze：截图用，锁住数字动画相位
  let layer = document.getElementById('dmg');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'dmg';
    document.body.appendChild(layer);
  }
  const items = [];
  for (let i = 0; i < DMG_LIMIT; i++) {
    const el = document.createElement('div');
    el.className = 'dmg';
    el.style.opacity = '0';
    layer.appendChild(el);
    items.push({ el, age: 0, live: false, x: 0, y: 0, z: 0, seed: i });
  }
  const v = new THREE.Vector3();
  let next = 0;

  function spawn(x, y, z, dmg, kind = 'melee', opts = {}) {
    if (!enabled) return null;
    let slot = items.find((it) => !it.live);
    if (!slot) { slot = items[next % items.length]; next++; }   // 满了淘汰最老的槽
    const st = dmgStyle(kind, dmg, Boolean(opts.boss));
    slot.live = true;
    slot.age = 0;
    slot.x = x + (opts.dx || 0);
    slot.y = y;
    slot.z = z + (opts.dz || 0);
    slot.el.textContent = opts.text || String(Math.round(Math.abs(dmg)));
    slot.el.style.color = st.color;
    slot.el.style.fontSize = st.size + 'px';
    slot.el.style.fontWeight = String(st.weight);
    slot.el.style.opacity = '1';
    return slot;
  }

  function update(dt) {
    const w = layer.clientWidth || window.innerWidth;
    const h = layer.clientHeight || window.innerHeight;
    for (const it of items) {
      if (!it.live) continue;
      if (!freeze) it.age += dt;
      const m = dmgMotion(it.age);
      if (m.done) { it.live = false; it.el.style.opacity = '0'; continue; }
      v.set(it.x, it.y + m.rise, it.z).project(camera);
      if (v.z > 1 || v.z < -1) { it.el.style.opacity = '0'; continue; }   // 相机背后就别画了
      const px = (v.x * 0.5 + 0.5) * w;
      const py = (-v.y * 0.5 + 0.5) * h;
      it.el.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + m.scale.toFixed(3) + ')';
      it.el.style.opacity = String(m.alpha);
    }
  }

  function clear() {
    for (const it of items) { it.live = false; it.el.style.opacity = '0'; }
  }

  return { spawn, update, clear, layer, count: () => items.filter((it) => it.live).length };
}
