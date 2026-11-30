// 数值平衡的护栏测试：只断言「带」，不断言具体数字，改数值时不会一改就红。
import { BALANCE, POOL, CARD, needFor, wavePlan } from '../src/progression.js';
import { ABILITY_PROFILES as P } from '../src/fx/gameplay/abilityProfiles.js';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' — ' + extra : '')); }
};

// 血量走波次表（WAVES + wavePlan），不再是单条指数：前 10 波手调，之后 +6%/波
const waveHp = (w) => BALANCE.hpBase * wavePlan(w).hpMul;
// 一次施法的总伤害：tick 类按 floor(duration/interval)+1 段算（与 skills.js 的 Combat 计数一致）
const perCast = (el) => {
  const p = P[el];
  const ticks = p.mode.startsWith('tick-') ? Math.floor(p.duration / p.interval) + 1 : 1;
  return { total: BALANCE.damage[el] * ticks, dps: BALANCE.damage[el] * ticks / BALANCE.cooldown[el], ticks };
};

ok('balance covers exactly the ten skills', POOL.every((el) => BALANCE.damage[el] > 0 && BALANCE.cooldown[el] > 0) && Object.keys(BALANCE.damage).length === POOL.length);

// 起手：第 1 波必须能一发秒（否则新手期手感是「冰枪挠痒」）
const w1 = waveHp(1);
const minImpact = Math.min(...POOL.filter((el) => !P[el].mode.startsWith('tick-')).map((el) => BALANCE.damage[el]));
ok('wave 1 dies to one cast of any impact skill', w1 <= minImpact, 'hp=' + w1.toFixed(1) + ' minImpact=' + minImpact);
ok('wave 1 also dies within one cast of every tick skill', POOL.filter((el) => P[el].mode.startsWith('tick-')).every((el) => perCast(el).total > w1));

// 后期：第 5 波不能被最轻的冰枪一发秒，血量必须真的在涨
ok('wave 5 survives a single ice cast', waveHp(5) > BALANCE.damage.ice, 'hp=' + waveHp(5).toFixed(1) + ' ice=' + BALANCE.damage.ice);
ok('wave hp grows monotonically', [1, 2, 3, 5, 9, 15].every((w, i, a) => i === 0 || waveHp(w) > waveHp(a[i - 1])));

// 技能之间不能一枝独秀：单发伤害与持续 DPS 都落在带内
const castTotals = POOL.map((el) => perCast(el).total);
const dps = POOL.map((el) => perCast(el).dps);
ok('per-cast damage stays in 55–130', Math.min(...castTotals) >= 55 && Math.max(...castTotals) <= 130, 'min=' + Math.min(...castTotals) + ' max=' + Math.max(...castTotals));
ok('skill DPS stays in 26–42', Math.min(...dps) >= 26 && Math.max(...dps) <= 42, 'min=' + Math.min(...dps).toFixed(1) + ' max=' + Math.max(...dps).toFixed(1));
ok('no skill is more than 1.6x the weakest DPS', Math.max(...dps) / Math.min(...dps) <= 1.6, (Math.max(...dps) / Math.min(...dps)).toFixed(2) + 'x');
ok('meteor hits hardest per cast', Math.max(...castTotals) === perCast('meteor').total);

// 冷却：不能被升级卡压成连发
const cds = POOL.map((el) => BALANCE.cooldown[el]);
ok('cooldowns stay in 1.3–4 s', Math.min(...cds) >= 1.3 && Math.max(...cds) <= 4, 'min=' + Math.min(...cds) + ' max=' + Math.max(...cds));
const worst = Math.min(...cds) * CARD.minCooldown;
ok('fully upgraded cooldown never drops below 0.7 s', worst >= 0.7, 'worst=' + worst.toFixed(2) + 's');

// 回复：只够续命，不能变成无敌
ok('kill heal is small but real', BALANCE.killHeal > 0 && BALANCE.killHeal <= 4, 'killHeal=' + BALANCE.killHeal);
ok('level heal under a third of max hp', BALANCE.levelHeal > 0 && BALANCE.levelHeal <= 0.3, 'levelHeal=' + BALANCE.levelHeal);
ok('heal pickup is worth more than a kill but under a quarter of max hp', BALANCE.pickupHeal > BALANCE.killHeal * 3 && BALANCE.pickupHeal <= 25, 'pickupHeal=' + BALANCE.pickupHeal);
ok('xp pickup is worth 1–3 kills and never a full level', BALANCE.pickupXp >= 1 && BALANCE.pickupXp <= 3 && BALANCE.pickupXp < needFor(1), 'pickupXp=' + BALANCE.pickupXp);

// 地面道具投放量：一片地上最多几个、多久补一个。用户反馈「地上道具太多、太影响平衡」后收窄
const pickMax = parseFloat((readFileSync(new URL('../src/main.js', import.meta.url), 'utf8').match(/const PICKUP = \{ max: ([\d.]+), interval: ([\d.]+)/) || [])[1]);
const pickInt = parseFloat((readFileSync(new URL('../src/main.js', import.meta.url), 'utf8').match(/const PICKUP = \{ max: ([\d.]+), interval: ([\d.]+)/) || [])[2]);
ok('ground keeps at most 4 pickup at a time', pickMax > 0 && pickMax <= 4, 'max=' + pickMax);
ok('pickup refill is at least 3.5 s apart', pickInt >= 3.5, 'interval=' + pickInt + 's');
const perMin = pickInt > 0 ? (60 / pickInt).toFixed(1) : 'inf';
ok('pickup supply under 20 per minute', 60 / pickInt <= 20, perMin + '/min');

// 玩家侧常数（main.js / enemy.js 里，不是可 import 的纯数据，只能读源码断言）
const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const enemySrc = readFileSync(new URL('../src/enemy.js', import.meta.url), 'utf8');
const atkDmg = parseFloat((mainSrc.match(/const ATTACK = \{[^}]*dmg: ([\d.]+)/) || [])[1]);
// 只取 ENEMY 基线块：TYPES 表里也有 dmg 字段（体型倍率），全文第一个 dmg 不是它
const enemyBase = enemySrc.slice(enemySrc.indexOf('export const ENEMY'), enemySrc.indexOf('const SKIN'));
const foeDmg = parseFloat((enemyBase.match(/\bdmg: ([\d.]+)/) || [])[1]);
const foeCd = parseFloat((enemyBase.match(/attackCD: ([\d.]+)/) || [])[1]);
ok('player melee damage is 20–35', atkDmg >= 20 && atkDmg <= 35, 'dmg=' + atkDmg);
ok('zombie hit is 7–12 with 1.2–2 s cadence', foeDmg >= 7 && foeDmg <= 12 && foeCd >= 1.2 && foeCd <= 2, 'dmg=' + foeDmg + ' cd=' + foeCd);

// 三种体型共用 ENEMY 基线，倍率不能让任何一种一拳打死满血玩家
const typesSrc = enemySrc.slice(enemySrc.indexOf('export const TYPES'), enemySrc.indexOf('export const TYPE_KEYS'));
const typeHits = [...typesSrc.matchAll(/dmg: ([\d.]+), radius: ([\d.]+)/g)].map((m) => foeDmg * parseFloat(m[1]));
ok('every body type hits for 5–18', typeHits.length === 3 && typeHits.every((d) => d >= 5 && d <= 18), 'hits=' + typeHits.map((d) => d.toFixed(1)).join('/'));

// 存活时间：三只僵尸贴脸时玩家能站住 3 秒以上（不然没法施法）
const dps3 = 3 * foeDmg / foeCd;
ok('three zombies need over 3 s to kill a full-hp player', 100 / dps3 > 3, 'dps=' + dps3.toFixed(1) + ' ttk=' + (100 / dps3).toFixed(1) + 's');

console.log('');
console.log('技能       单发   DPS   冷却  tick');
for (const el of POOL) {
  const c = perCast(el);
  console.log(el.padEnd(11) + String(c.total).padStart(5) + String(c.dps.toFixed(1)).padStart(7) + String(BALANCE.cooldown[el]).padStart(6) + String(c.ticks).padStart(5));
}
console.log('僵尸血量: ' + [1, 2, 3, 5, 9, 15].map((w) => 'w' + w + '=' + waveHp(w).toFixed(0)).join(' '));
console.log('升级所需击杀: ' + [1, 2, 3].map((l) => 'lv' + l + '=' + needFor(l)).join(' '));
console.log('');
console.log(fail === 0 ? 'ALL ' + pass + ' PASS' : fail + ' FAILED / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);
