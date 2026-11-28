// 关卡逻辑的确定性测试：碰撞、踩台面、拾取。运行：node test/world.mjs
import { createWorld } from '../src/world.js';

const w = createWorld({ add() {} });
const R = 0.55;
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fails++; };
const near = (a, b, tol = 0.06) => Math.abs(a - b) <= tol;

// 1) 从原点沿 -z 撞向 (0,-5.2) 的矮墙：6.0 x 0.9 x 0.9，近侧沿 z=-4.75
{
  const p = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 300; i++) { p.z -= 5.3 / 60; w.resolve(p, R, 0); }
  ok(near(p.z, -4.75 + R), 'walk-into 0.9m wall stops at z=' + p.z.toFixed(2) + ' (expect ' + (-4.75 + R).toFixed(2) + ')');
}
// 2) 沿 +x 走到边界墙（内沿 x=9.7）
{
  const p = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 800; i++) { p.x += 5.3 / 60; w.resolve(p, R, 0); }
  ok(near(p.x, 9.7 - R, 0.08), 'boundary wall stops at x=' + p.x.toFixed(2) + ' (expect ' + (9.7 - R).toFixed(2) + ')');
}
// 3) 台面高度：站在地面时不会被吸上 0.5m 箱顶；跳起来能站
{
  const atGround = w.groundAt(4.2, 4.2, 0);
  const atTop = w.groundAt(4.2, 4.2, 0.5);
  ok(atGround === 0, 'ground level ignores 0.5m crate top (got ' + atGround + ')');
  ok(near(atTop, 0.5, 1e-6), 'standing at 0.5m keeps crate top (got ' + atTop + ')');
}
// 4) 1.6m 高台：从上方落下能站住，从地面不算
{
  ok(w.groundAt(-4.4, 3.0, 0) === 0, '1.6m platform not walkable from ground');
  ok(near(w.groundAt(-4.4, 3.0, 1.6), 1.6, 1e-6), '1.6m platform holds when above it');
}
// 5) 空中不再被箱侧推挤（y 高于顶面时允许通过）
{
  const p = { x: 4.2, y: 0, z: 4.2 };
  w.resolve(p, R, 0.7);
  ok(near(p.x, 4.2, 1e-6) && near(p.z, 4.2, 1e-6), 'no side push when above crate top');
}
// 6) 道具：随机投放的两种类型、拾取去重、复用池
{
  ok(w.active() === 0 && w.orbs.length === 0, 'no pickups before spawning');
  const h = w.spawnPickup('heal', 2, 0.55, 3);
  const x = w.spawnPickup('xp', -3, 0.55, -2);
  ok(w.active() === 2 && h.kind === 'heal' && x.kind === 'xp', 'spawn both kinds');

  const out = [];
  const got = w.tick(0.016, 0, { x: h.x, y: h.base - 1.0, z: h.z }, 1.15, out);
  ok(got === 1 && h.taken === true && out[0].kind === 'heal', 'pickup reports its kind (got ' + got + ')');
  ok(w.tick(0.016, 0, { x: h.x, y: h.base - 1.0, z: h.z }, 1.15) === 0, 'same pickup not counted twice');
  ok(w.tick(0.016, 0, { x: x.x + 4, y: 0, z: x.z }, 1.15) === 0, 'far pickup not taken');
  ok(w.active() === 1, 'active drops to 1');

  const again = w.spawnPickup('xp', 5, 0.55, 5);
  ok(again === h && w.orbs.length === 2, 'taken pickup is recycled, not reallocated');
  ok(again.mesh.visible === true && again.kind === 'xp', 'recycled pickup is visible again as xp');

  ok(w.resetPickups() === 2 && w.active() === 0, 'resetPickups clears the ground');
  ok(w.spawnPickup('nope', 0, 0.55, 0).kind === 'xp', 'unknown kind falls back to xp');
}
console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASS');
process.exit(fails ? 1 : 0);
