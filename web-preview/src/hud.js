import { SKILL_META, SLOTS } from './progression.js';

const COLORS = {
  ice: '#82e9ff', thunder: '#c6a0ff', beam: '#ff9e64', phoenix: '#ff6b45',
  void: '#a989ff', singularity: '#e685ff', worldtree: '#9cff78', snare: '#6de2b5',
  glacier: '#b4f4ff', meteor: '#ffbc63', all: '#d6ff72', unknown: '#9aaba4',
};

// Small, dependency-free SVG glyphs keep every mutation recognizable without image assets.
const GLYPHS = {
  ice: '<path d="M24 5v38M7.5 14.5l33 19M7.5 33.5l33-19M18 9l6 6 6-6M18 39l6-6 6 6M8 21l8-2-2-8M40 27l-8 2 2 8M8 27l8 2-2 8M40 21l-8-2 2-8"/>',
  thunder: '<path d="M27 4 11 27h11l-3 17 18-25H26l1-15Z"/><path d="m8 10 5 3M38 9l-5 4M39 35l-6-2"/>',
  beam: '<path d="M5 24h30M28 17l8 7-8 7M10 17l-5 7 5 7"/><circle cx="20" cy="24" r="5"/>',
  phoenix: '<path d="M24 41c-9-4-13-11-9-19 2 4 5 5 7 4-5-9 1-17 8-22-2 9 8 12 6 22 4-1 6-4 6-7 5 12-4 20-18 22Z"/><path d="M24 34c-4-3-3-8 1-12 0 5 5 6 3 11"/>',
  void: '<circle cx="24" cy="24" r="16"/><circle cx="24" cy="24" r="7"/><path d="M24 3v7M24 38v7M3 24h7M38 24h7M9 9l5 5M34 34l5 5M39 9l-5 5M14 34l-5 5"/>',
  singularity: '<circle cx="24" cy="24" r="6"/><ellipse cx="24" cy="24" rx="20" ry="9" transform="rotate(-28 24 24)"/><path d="m36 8 3 5-6 1M10 38l2-6 5 3"/>',
  worldtree: '<path d="M24 42V20M24 29l-9-8M24 25l9-9M15 21l-7-1 3-7 8 1M33 16l-1-8 8 2 1 8M24 20l-6-8 6-8 6 8M16 42h16"/>',
  snare: '<path d="m24 5 16 9v20l-16 9-16-9V14l16-9Z"/><path d="m24 12 10 6v12l-10 6-10-6V18l10-6ZM8 14l16 10 16-10M8 34l16-10 16 10M24 5v19M24 24v19"/>',
  glacier: '<path d="m8 39 8-28 8 13 7-19 9 34H8Z"/><path d="m16 11 3 22M31 5l-2 27M8 39h32"/>',
  meteor: '<circle cx="29" cy="29" r="10"/><path d="m23 5-8 14M34 4 24 17M9 17l10 3M7 29l9-1M39 12l-6 8"/><path d="m26 27 4-2 3 4-2 5-5-1-2-4Z"/>',
  all: '<path d="M14 5c0 14 20 24 20 38M34 5c0 14-20 24-20 38M15 10h18M14 18h20M14 30h20M15 38h18"/>',
};

export function skillIcon(element) {
  const glyph = GLYPHS[element] || GLYPHS.all;
  return '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + glyph + '</svg>';
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
}

const ratio = (value, max) => max > 0 && Number.isFinite(value) ? Math.min(1, Math.max(0, value / max)) : 0;

export function buildHudState(input) {
  const {
    hp = 0, hpMax = 100, level = 1, xp = 0, need = 1, wave = 1,
    alive = 0, time = 0, down = false, powerups = 0, slots = [], boss = null,
    cooling = () => 0, cooldown = () => 1,
  } = input;
  return {
    hp: Math.max(0, Math.round(hp)), hpMax: Math.max(0, Math.round(hpMax)),
    hpRatio: ratio(hp, hpMax), level: Math.max(1, Math.floor(level)),
    xp: Math.max(0, Math.floor(xp)), need: Math.max(0, Math.floor(need)), xpRatio: ratio(xp, need),
    wave: Math.max(1, Math.floor(wave)), alive: Math.max(0, Math.floor(alive)),
    time: formatTime(time), down: Boolean(down), powerups: Math.max(0, Math.floor(powerups)),
    boss: boss ? {
      name: boss.name || '首领异变体',
      hp: Math.max(0, Math.round(boss.hp || 0)),
      hpMax: Math.max(1, Math.round(boss.hpMax || 1)),
      hpRatio: ratio(boss.hp, boss.hpMax),
    } : null,
    slots: Array.from({ length: SLOTS }, (_, index) => {
      const element = slots[index]?.element;
      const meta = element ? SKILL_META[element] : null;
      const remaining = element ? Math.max(0, Number(cooling(element)) || 0) : 0;
      const duration = element ? Math.max(0.001, Number(cooldown(element)) || 0.001) : 1;
      return {
        index, key: index + 1, element: element || null,
        name: meta?.name || '未解锁', locked: !element,
        color: COLORS[element] || COLORS.unknown,
        remaining, cooldownRatio: ratio(remaining, duration), ready: Boolean(element) && remaining <= 0.05,
      };
    }),
  };
}

export function cardPresentation(card) {
  const labels = { unlock: '能力解锁', damage: '伤害突变', cooldown: '冷却适应' };
  return {
    label: card.element === 'all' && card.kind === 'damage' ? '全域强化' : (labels[card.kind] || '基因突变'),
    name: SKILL_META[card.element]?.name || '生物质',
    color: COLORS[card.element] || COLORS.all,
  };
}


/** 一局结束的结算内容（纯函数，node 可直接测）。 */
export function runSummary(input = {}) {
  const { time = 0, wave = 1, kills = 0, level = 1, dmg = 0, skills = [] } = input;
  const w = Math.max(1, Math.floor(Number.isFinite(wave) ? wave : 1));
  return {
    title: '信号丢失',
    grade: w >= 12 ? 'S' : w >= 8 ? 'A' : w >= 5 ? 'B' : w >= 2 ? 'C' : 'D',
    rows: [
      { label: '存活时间', value: formatTime(time) },
      { label: '到达波次', value: '第 ' + w + ' 波' },
      { label: '清除感染体', value: String(Math.max(0, Math.floor(kills || 0))) },
      { label: '进化等级', value: 'Lv ' + Math.max(1, Math.floor(level || 1)) },
      { label: '累计伤害', value: String(Math.round(Math.max(0, dmg || 0))) },
    ],
    skills: skills.map((s) => ({ name: s.name || '未解锁', detail: s.detail || '未强化' })),
  };
}

const setText = (element, value) => {
  const text = String(value);
  if (element.textContent !== text) element.textContent = text;
};

export function createHud(doc, { debug = false } = {}) {
  const byId = (id) => {
    const element = doc.getElementById(id);
    if (!element) throw new Error('HUD element missing: #' + id);
    return element;
  };
  const ui = {
    vitals: byId('vitals'), wave: byId('wave-value'), alive: byId('enemy-value'),
    time: byId('time-value'), threat: byId('threat-value'), status: byId('status-line'),
    hp: byId('hp-value'), hpMax: byId('hp-max'), hpFill: byId('hp-fill'),
    level: byId('level-value'), xp: byId('xp-value'), xpFill: byId('xp-fill'),
    biomass: byId('biomass-value'), skillSlots: [...doc.querySelectorAll('.skill-slot')],
    boss: byId('boss'), bossName: byId('boss-name'), bossHp: byId('boss-hp'), bossFill: byId('boss-fill'),
  };
  doc.body.classList.toggle('debug-mode', debug);

  function update(input) {
    const state = buildHudState(input);
    setText(ui.wave, String(state.wave).padStart(2, '0'));
    setText(ui.alive, String(state.alive).padStart(2, '0'));
    setText(ui.time, state.time);
    setText(ui.threat, state.down ? '信号中断' : state.alive > 20 ? '极高' : state.alive > 8 ? '高' : '可控');
    setText(ui.status, state.down ? '组织重构中 // 保持隐蔽' : state.alive ? '清除感染体 · 保持移动' : '区域暂时安全');
    setText(ui.hp, state.hp);
    setText(ui.hpMax, state.hpMax);
    setText(ui.level, String(state.level).padStart(2, '0'));
    setText(ui.xp, state.xp + ' / ' + state.need);
    setText(ui.biomass, state.powerups);
    ui.hpFill.style.transform = 'scaleX(' + state.hpRatio + ')';
    ui.xpFill.style.transform = 'scaleX(' + state.xpRatio + ')';
    ui.vitals.classList.toggle('critical', state.hpRatio < 0.3);
    doc.body.classList.toggle('player-down', state.down);

    doc.body.classList.toggle('boss-active', Boolean(state.boss));
    if (state.boss) {
      setText(ui.bossName, state.boss.name);
      setText(ui.bossHp, state.boss.hp + ' / ' + state.boss.hpMax);
      ui.bossFill.style.transform = 'scaleX(' + state.boss.hpRatio + ')';
    }

    ui.skillSlots.forEach((element, index) => {
      const slot = state.slots[index];
      element.classList.toggle('locked', slot.locked);
      element.classList.toggle('ready', slot.ready);
      element.classList.toggle('cooling', !slot.locked && !slot.ready);
      element.style.setProperty('--skill-color', slot.color);
      element.style.setProperty('--cooldown-angle', (slot.cooldownRatio * 360) + 'deg');
      element.setAttribute('aria-label', slot.key + ' ' + slot.name + (slot.locked ? '，未解锁' : slot.ready ? '，就绪' : '，冷却 ' + slot.remaining.toFixed(1) + ' 秒'));
      if (element.dataset.element !== (slot.element || 'locked')) {
        element.dataset.element = slot.element || 'locked';
        element.querySelector('.skill-icon').innerHTML = skillIcon(slot.element || 'locked');
      }
      setText(element.querySelector('.skill-name'), slot.name);
      setText(element.querySelector('.skill-cd'), !slot.locked && slot.remaining > 0.05 ? slot.remaining.toFixed(1) : '');
      setText(element.querySelector('.skill-state'), slot.locked ? 'LOCKED' : slot.ready ? 'READY' : 'CHARGING');
    });
  }

  return { update };
}
