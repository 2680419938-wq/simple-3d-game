import { readFileSync } from 'node:fs';
import { POOL } from '../src/progression.js';
import { buildHudState, formatTime, skillIcon, cardPresentation, createHud } from '../src/hud.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' — ' + extra : '')); }
};

ok('time is formatted as mission clock', formatTime(0) === '00:00' && formatTime(65.9) === '01:05' && formatTime(-4) === '00:00');
const state = buildHudState({
  hp: 25, hpMax: 100, level: 3, xp: 2, need: 8,
  wave: 4, alive: 7, time: 65.9, down: false,
  slots: [{ element: 'ice' }, null, { element: 'meteor' }, null],
  cooling: (el) => el === 'ice' ? 0.8 : 0,
  cooldown: (el) => el === 'ice' ? 1.6 : 3.6,
});
ok('health and experience become normalized bar ratios', state.hpRatio === 0.25 && state.xpRatio === 0.25);
ok('mission state keeps wave, enemy count and clock separate', state.wave === 4 && state.alive === 7 && state.time === '01:05');
ok('occupied skill exposes name and cooldown progress', state.slots[0].name === '冰枪' && !state.slots[0].locked && state.slots[0].remaining === 0.8 && state.slots[0].cooldownRatio === 0.5);
ok('empty skill slot is locked', state.slots[1].locked && state.slots[1].name === '未解锁');
ok('ready skill has no cooldown overlay', state.slots[2].ready && state.slots[2].cooldownRatio === 0);
const clamped = buildHudState({ hp: 120, hpMax: 100, xp: -2, need: 8, slots: [] });
ok('bar ratios are clamped', clamped.hpRatio === 1 && clamped.xpRatio === 0);
const zero = buildHudState({ hp: 0, hpMax: 0, xp: 0, need: 0, slots: [] });
ok('zero maxima never produce NaN', zero.hpRatio === 0 && zero.xpRatio === 0);
const down = buildHudState({ hp: 0, hpMax: 100, down: true, slots: [] });
ok('knockdown is exposed as a distinct HUD state', down.down && down.hpRatio === 0);
ok('every skill has an inline SVG icon', POOL.every((el) => skillIcon(el).includes('<svg')));
ok('unknown and global cards have a safe icon', skillIcon('all').includes('<svg') && skillIcon('missing').includes('<svg'));
ok('unlock card is labelled as a new mutation', cardPresentation({ kind: 'unlock', element: 'ice' }).label === '能力解锁');
ok('global damage card is labelled as a global mutation', cardPresentation({ kind: 'damage', element: 'all' }).label === '全域强化');
ok('cooldown card is labelled as an adaptation', cardPresentation({ kind: 'cooldown', element: 'ice' }).label === '冷却适应');
// 首领血条：只在有首领时出现，点名与血量都要能读出来
const noBoss = buildHudState({ hp: 100, hpMax: 100, slots: [] });
const bossed = buildHudState({ hp: 100, hpMax: 100, slots: [], boss: { name: '变异体 · 首领', hp: 180, hpMax: 456 } });
ok('HUD hides the boss bar in a normal wave', noBoss.boss === null);
ok('HUD exposes boss name and hp ratio', bossed.boss.name === '变异体 · 首领' && bossed.boss.hp === 180 && bossed.boss.hpMax === 456 && Math.abs(bossed.boss.hpRatio - 180 / 456) < 1e-6);
ok('boss ratio is clamped', buildHudState({ slots: [], boss: { name: 'x', hp: 900, hpMax: 100 } }).boss.hpRatio === 1);
ok('DOM HUD renderer is available', typeof createHud === 'function');

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const id of ['mission', 'vitals', 'skillbar', 'reticle', 'cardtitle', 'cardrow', 'c', 'flash', 'boss', 'boss-name', 'boss-fill', 'over', 'over-grade', 'over-rows', 'over-skills']) {
  ok('index contains #' + id, new RegExp('id=["\']' + id + '["\']').test(html));
}
ok('document title names the alien game', html.includes('<title>XENO'));
ok('boss bar only shows while a boss is alive', html.includes('.boss-active #boss{display:block}'));
ok('game over panel starts hidden and offers a restart', /#over\{display:none/.test(html.replace(/\s+/g, '')) && html.includes('重新投放'));
console.log(pass + ' PASS, ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
