// 场景可破坏物（木箱 / 爆炸桶）：碰撞体摘除、伤害结算、线段只结算一次。
// world.js 只依赖 three 的几何/网格，不需要渲染器，node 里直接跑。
import { createWorld } from '../src/world.js';

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fails++; };
const scene = { add() {} };
const w = createWorld(scene, { arena: true });
const crates = () => w.props.filter((p) => p.kind === 'crate');
const barrels = () => w.props.filter((p) => p.kind === 'barrel');

ok(w.props.length === 9, 'arena has 9 destructible props (got ' + w.props.length + ')');
ok(crates().length === 5 && barrels().length === 4, 'split 5 crates / 4 barrels');
ok(crates()[0].hp === 60 && crates()[0].hpMax === 60, 'crate starts at 60 hp');
ok(barrels()[0].hp === 24 && barrels()[0].boom > 3, 'barrel 24 hp, boom radius ' + barrels()[0].boom);

// 木箱顶面可以站（和普通平台一样参与 groundAt / resolve）
const c = crates()[0];
const cx = (c.minx + c.maxx) / 2, cz = (c.minz + c.maxz) / 2;
ok(w.groundAt(cx, cz, 0) === 0, 'crate top is not ground while standing at y=0');
ok(Math.abs(w.groundAt(cx, cz, c.top) - c.top) < 1e-6, 'crate top is ground when above it');

// 伤害：没打碎之前仍在场上
const h1 = w.damageAt(cx, cz, 0.9, 30);
ok(h1.length === 1 && h1[0].broke === false && h1[0].kind === 'crate', 'half damage hits the crate but does not break it');
ok(w.props.length === 9, 'damaged crate still on the field');
ok(w.props.find((p) => p.kind === 'crate' && p.hp === 30), 'crate hp dropped to 30');

// 打碎：从 props / colliders 摘掉，碰撞与顶面一起消失
const h2 = w.damageAt(cx, cz, 0.9, 30);
ok(h2.length === 1 && h2[0].broke === true, 'second hit breaks the crate');
ok(w.props.length === 8, 'broken crate removed from props (8 left)');
ok(w.groundAt(cx, cz, c.top) === 0, 'broken crate no longer provides a standable top');
{
  const p = { x: cx, y: 0, z: cz };
  w.resolve(p, 0.55, 0);
  ok(Math.abs(p.x - cx) < 1e-6 && Math.abs(p.z - cz) < 1e-6, 'broken crate no longer pushes the player out');
}

// 爆炸桶：打爆时回报 boom 半径，由 main.js 负责结算范围伤害
const b = barrels()[0];
const bx = (b.minx + b.maxx) / 2, bz = (b.minz + b.maxz) / 2;
const hb = w.damageAt(bx, bz, 0.8, 5);
ok(hb.length === 1 && hb[0].broke === false && hb[0].boom === 0, 'barrel takes partial damage without exploding');
const hb2 = w.damageAt(bx, bz, 0.8, 30);
ok(hb2.length === 1 && hb2[0].broke === true && hb2[0].boom > 3, 'barrel reports boom radius ' + (hb2[0].boom || 0));

// 不可破坏的平台不受影响
ok(w.damageAt(4.2, 4.2, 2.0, 500).length === 0, 'indestructible platform ignores damage');

// 线段判定：沿一条穿过木箱的线只结算一次；离得远则打不到
{
  const w2 = createWorld(scene, { arena: true });
  const t = w2.props.find((p) => p.kind === 'crate');
  const tx = (t.minx + t.maxx) / 2, tz = (t.minz + t.maxz) / 2;
  const hits = w2.damageLine(tx - 3, tz, tx + 3, tz, 0.3, 0.3, 25);
  ok(hits.length === 1, 'line hits the crate exactly once (got ' + hits.length + ')');
  ok(w2.props.find((p) => p.kind === 'crate' && Math.abs((p.minx + p.maxx) / 2 - tx) < 1e-6).hp === 35, 'line applies damage once (60-25)');
  ok(w2.damageLine(tx - 3, tz - 4, tx + 3, tz - 4, 0.3, 0.3, 25).length === 0, 'line 4m away hits nothing');
  ok(w2.damageLine(tx - 3, tz + 0.9, tx + 3, tz + 0.9, 0.05, 0.05, 25).length === 0, 'thin line 0.9 m to the side misses the crate');
  ok(w2.damageLine(tx - 3, tz + 0.9, tx + 3, tz + 0.9, 0.5, 0.5, 25).length === 1, 'widening the line to 0.5 m catches it');
}

// 森林（arena: false）没有这套道具
ok(createWorld(scene, { arena: false }).props.length === 0, 'forest has no destructible props');

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASS');
process.exit(fails ? 1 : 0);
