import { readFileSync } from 'node:fs';
import { Hitstop, HITSTOP, STOP_SCALE, DMG_LIMIT, DMG_LIFE, DMG_KIND, dmgStyle, dmgMotion } from '../src/feedback.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' — ' + extra : '')); }
};

// ---- 顿帧计时 ----
ok('hitstop 常量齐全且量级合理', Object.keys(HITSTOP).length === 6 && Object.values(HITSTOP).every((v) => v > 0.02 && v < 0.2));
ok('爆炸冻得比击杀久、击杀比普攻久', HITSTOP.boom > HITSTOP.kill && HITSTOP.kill > HITSTOP.melee && HITSTOP.melee > HITSTOP.skill);
ok('顿帧期间世界时间缩到 10%', STOP_SCALE === 0.1);

const h = new Hitstop();
ok('初始不冻结、世界时间原样通过', !h.active && h.consume(0.016).world === 0.016 && h.consume(0.016).frozen === false);
h.add(0.055);
ok('add 后进入冻结', h.active && Math.abs(h.t - 0.055) < 1e-9);
h.add(0.03);
ok('重复 add 取最大值而不是累加', Math.abs(h.t - 0.055) < 1e-9, 't=' + h.t);
const s1 = h.consume(0.016);
ok('冻结帧的世界 dt 是真实 dt 的 1/10', Math.abs(s1.world - 0.0016) < 1e-9 && Math.abs(s1.ui - 0.016) < 1e-9 && s1.frozen);
let frames = 1;
while (h.active && frames < 100) { h.consume(0.016); frames++; }
ok('55 ms 顿帧在 60 fps 下约 4 帧内走完', frames >= 3 && frames <= 5, 'frames=' + frames);

const k = new Hitstop();
k.add(HITSTOP.kill);
let kf = 0;
while (k.active && kf < 100) { k.consume(0.016); kf++; }
ok('90 ms 击杀顿帧约 6 帧', kf >= 5 && kf <= 7, 'frames=' + kf);

const big = new Hitstop();
big.add(0.05);
const s2 = big.consume(0.2);
ok('一帧超过剩余量时直接解冻', !big.active && s2.frozen && Math.abs(s2.world - 0.02) < 1e-9, 'world=' + s2.world);

const r = new Hitstop();
r.add(0.09); r.reset();
ok('reset 立刻解冻', !r.active && r.consume(0.02).frozen === false);

// ---- 伤害数字样式 ----
ok('十四种伤害来源都有颜色', Object.keys(DMG_KIND).length === 14 && Object.values(DMG_KIND).every((c) => /^#[0-9a-f]{6}$/i.test(c)));
ok('未知元素回落到白色普攻', dmgStyle('nope', 10).color === DMG_KIND.melee);
ok('冰与雷颜色不同', dmgStyle('ice', 10).color !== dmgStyle('thunder', 10).color);
ok('三位数伤害字号更大', dmgStyle('melee', 120).size > dmgStyle('melee', 12).size);
ok('首领受击字号更大、加粗', dmgStyle('melee', 10, true).size > dmgStyle('melee', 10).size && dmgStyle('melee', 10, true).weight === 700);
ok('普通伤害不加粗', dmgStyle('melee', 10).weight === 600);
ok('字号落在 18–30 px 之间', [10, 120, 999].every((d) => { const s = dmgStyle('ice', d, true).size; return s >= 18 && s <= 31; }));

// ---- 数字运动曲线 ----
ok('寿命 0.75 s、同屏上限 40', DMG_LIFE === 0.75 && DMG_LIMIT === 40);
const m0 = dmgMotion(0), m3 = dmgMotion(0.3), mEnd = dmgMotion(DMG_LIFE);
ok('起步放大 1.35 后归 1', Math.abs(m0.scale - 1.35) < 1e-9 && Math.abs(m3.scale - 1) < 1e-9);
ok('上浮全程单调递增', [0, 0.1, 0.3, 0.5, 0.7].every((t, i, arr) => i === 0 || dmgMotion(t).rise > dmgMotion(arr[i - 1]).rise));
ok('上浮总量接近 0.95 m', Math.abs(mEnd.rise - 0.95) < 1e-9);
ok('前 55% 不透明、末尾透明', dmgMotion(0.2).alpha === 1 && mEnd.alpha < 0.01, 'end=' + mEnd.alpha);
ok('寿命到点标记 done', mEnd.done && !dmgMotion(0.5).done);

// ---- 接线（源码断言，防止逻辑写好了却没接上） ----
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
ok('普攻/技能/击杀/爆炸/受伤五处都加了顿帧',
  main.includes('stop(HITSTOP.melee)') && main.includes('stop(HITSTOP.skill)') &&
  main.includes('stop(HITSTOP.kill)') && main.includes('stop(HITSTOP.boom)') && main.includes('stop(HITSTOP.hurt)'));
ok('主循环用 hitstop.consume 拆出世界时间', main.includes('const step = hitstop.consume(raw)') && main.includes('update(step.world)') && main.includes('numbers.update(step.ui)'));
ok('普攻/技能/爆炸三处都生成伤害数字', (main.match(/numbers\.spawn\(/g) || []).length === 3);
ok('受击红晕有 DOM 层和衰减', main.includes("getElementById('hurt')") && main.includes('hurtFlash = Math.max(0, hurtFlash - dt * 2.6)'));
ok('?dmg=0 可关闭数字', main.includes("params.get('dmg') !== '0'"));

const enemy = readFileSync(new URL('../src/enemy.js', import.meta.url), 'utf8');
ok('死亡记录落点与原始缩放', enemy.includes('this.dieY = this.root.position.y') && enemy.includes('this.baseScale = (assets.scale ?? CM) * norm'));
ok('死亡后下沉 34 cm 并缩到 93%', enemy.includes('this.dieY - 0.34 * k') && enemy.includes('this.baseScale * (1 - 0.07 * k)'));

console.log(fail === 0 ? 'ALL ' + pass + ' PASS' : pass + ' PASS, ' + fail + ' FAIL');
if (fail > 0) process.exitCode = 1;