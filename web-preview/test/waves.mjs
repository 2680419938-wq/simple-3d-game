// 一局闭环：波次表 + 首领 + 结算面板（纯逻辑，node 可直接跑）
import { WAVES, BOSS, wavePlan, BALANCE } from '../src/progression.js';
import { runSummary } from '../src/hud.js';
import { TYPES } from '../src/enemy.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' — ' + extra : '')); }
};

const plans = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((w) => wavePlan(w));

ok('wave table covers 10 hand-tuned waves', WAVES.length === 10);
ok('wave 1 spawns a small group', plans[0].count >= 2 && plans[0].count <= 3, 'count=' + plans[0].count);
ok('hp multiplier rises monotonically through the table', plans.every((p, i) => i === 0 || p.hpMul > plans[i - 1].hpMul), plans.map((p) => p.hpMul).join(','));
ok('damage multiplier never decreases', plans.every((p, i) => i === 0 || p.dmgMul >= plans[i - 1].dmgMul), plans.map((p) => p.dmgMul).join(','));
ok('enemy count never drops between waves', plans.every((p, i) => i === 0 || p.count >= plans[i - 1].count), plans.map((p) => p.count).join(','));
ok('wave 10 is still survivable per hit', BALANCE.hpBase * plans[9].hpMul < 44 * 2.8, 'hp=' + (BALANCE.hpBase * plans[9].hpMul).toFixed(0));

// 首领：第 5 波起每 5 波一次，且只出现在 5 的倍数上
ok('boss waves are 5 and 10', plans[4].boss && plans[9].boss && plans.filter((p) => p.boss).length === 2);
ok('boss appears every 5 waves past the table', [15, 20, 25, 30].every((w) => wavePlan(w).boss) && ![11, 12, 13, 14, 16].some((w) => wavePlan(w).boss));

// 表外外推
const p11 = wavePlan(11), p20 = wavePlan(20), p40 = wavePlan(40);
ok('past the table hp keeps climbing', p11.hpMul > plans[9].hpMul && p20.hpMul > p11.hpMul && p40.hpMul > p20.hpMul, [p11.hpMul, p20.hpMul, p40.hpMul].map((v) => v.toFixed(2)).join(','));
ok('past the table hp is capped', p40.hpMul <= 9 && wavePlan(80).hpMul <= 9, 'hp40=' + p40.hpMul.toFixed(2));
ok('past the table damage is capped', wavePlan(80).dmgMul <= 2.2, 'dmg80=' + wavePlan(80).dmgMul.toFixed(2));
ok('past the table count is held at the last row', p11.count === WAVES[9].count && p40.count === WAVES[9].count);
ok('wavePlan clamps garbage input', wavePlan(0).wave === 1 && wavePlan(-3).wave === 1 && wavePlan(NaN).wave === 1 && wavePlan(3.7).wave === 3);

// 首领系数：打得久、打得疼、体型更大，但必须能被打中（半径放大不超过体型放大太多）
ok('boss is much tankier than a normal brute', BOSS.hp >= 3 && BOSS.hp <= 6, 'hp×' + BOSS.hp);
ok('boss hits harder but is slower', BOSS.dmg > 1 && BOSS.speed < 1 && BOSS.speed >= 0.6);
ok('boss reach grows with its body', BOSS.radius > 1 && BOSS.radius <= BOSS.scale * 1.2, 'radius×' + BOSS.radius + ' scale×' + BOSS.scale);
ok('boss kill heals a fraction, not a full refill', BOSS.heal > 0.1 && BOSS.heal <= 0.4, 'heal=' + BOSS.heal, );
const bossHp = BALANCE.hpBase * plans[4].hpMul * TYPES.brute.hp * BOSS.hp;
ok('wave-5 boss is a real fight, not a one-shot', bossHp > BALANCE.damage.meteor * 2, 'bossHp=' + bossHp.toFixed(0) + ' meteor=' + BALANCE.damage.meteor);

// 结算面板
const s = runSummary({ time: 187.4, wave: 9, kills: 41, level: 7, dmg: 5321.6, skills: [{ name: '冰枪', detail: '伤害 ×1.50 · 冷却 ×0.85' }] });
ok('summary keeps five stat rows', s.rows.length === 5 && s.rows.every((r) => r.label && r.value !== undefined));
ok('summary formats survival time', s.rows[0].value === '03:07', s.rows[0].value);
ok('summary shows the wave reached', /第 9 波/.test(s.rows[1].value), s.rows[1].value);
ok('summary rounds damage', s.rows[4].value === '5322', s.rows[4].value);
ok('summary carries skill upgrades', s.skills.length === 1 && s.skills[0].name === '冰枪');
ok('grade scales with wave', runSummary({ wave: 1 }).grade === 'D' && runSummary({ wave: 2 }).grade === 'C' && runSummary({ wave: 5 }).grade === 'B' && runSummary({ wave: 8 }).grade === 'A' && runSummary({ wave: 12 }).grade === 'S');
ok('summary survives empty input', runSummary().rows.length === 5 && runSummary().skills.length === 0 && runSummary().title === '信号丢失');
ok('summary clamps negative stats', runSummary({ kills: -5, dmg: -9 }).rows[2].value === '0' && runSummary({ kills: -5, dmg: -9 }).rows[4].value === '0');

console.log(fail === 0 ? 'ALL ' + pass + ' PASS' : fail + ' FAILED / ' + pass + ' passed');
process.exit(fail === 0 ? 0 : 1);
