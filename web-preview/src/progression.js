// 割草 roguelite 的等级 / 技能槽 / 升级抽卡。纯数据层，不 import three，方便 node 直接测。
export const SLOTS = 4;

/** 技能池：demo 的全部十个。起手一个都没有，靠升级卡抽。 */
export const SKILL_META = {
  ice:         { name: '冰枪',   desc: '沿朝向一条冰线，穿过的全部命中' },
  thunder:     { name: '雷枪',   desc: '直线落雷，落点连锁电弧' },
  beam:        { name: '光柱',   desc: '持续光束，按 tick 反复伤害' },
  phoenix:     { name: '凤凰',   desc: '身前爆开，范围最大' },
  void:        { name: '虚空',   desc: '暗影光带横扫一条走廊' },
  singularity: { name: '奇点',   desc: '定点塌缩，持续吸附并反复伤害' },
  worldtree:   { name: '世界树', desc: '藤蔓从地面炸开，大范围多段' },
  snare:       { name: '电笼',   desc: '落点张起雷笼，笼内持续电击' },
  glacier:     { name: '冰川冠', desc: '地面拔起一圈冰晶墙，命中冻结' },
  meteor:      { name: '陨石',   desc: '抛射火球，落地爆炸（伤害最高）' },
};
export const POOL = Object.keys(SKILL_META);

/** 各技能的舒适施法距离（米）：瞬发近战型短，抛射/定点型中等，光柱射得远。 */
export const RANGE = {
  ice: 11, thunder: 12, beam: 13, phoenix: 6,
  void: 9, singularity: 8, worldtree: 6, snare: 7, glacier: 7, meteor: 10,
};

/**
 * 战斗平衡表：一处改完全局生效。
 * 伤害与冷却都按「单次施法」设计——冷却越长的技能单发越重，
 * 十技能的 DPS 落点控制在 26–40，避免某个技能一枝独秀。
 */
export const BALANCE = {
  damage: {
    ice: 60,          // 单段直线
    thunder: 58,      // 单段直线
    beam: 9,          // ×10 tick ≈ 90
    phoenix: 90,      // 单次范围
    void: 70,         // 单次直线
    singularity: 14,  // ×6 tick ≈ 84
    worldtree: 85,    // 单次大范围
    snare: 14,        // ×6 tick ≈ 84
    glacier: 95,      // 单次范围（最高 DPS）
    meteor: 120,      // 单次范围（最高单发）
  },
  cooldown: {
    ice: 1.6, thunder: 1.8, beam: 2.6, phoenix: 3.0, void: 2.4,
    singularity: 3.2, worldtree: 3.0, snare: 2.8, glacier: 2.4, meteor: 3.6,
  },
  hpBase: 44,        // 第 1 波僵尸血量（低于冰枪 60 → 起手一击必杀）
  killHeal: 2,       // 每次击杀回血
  levelHeal: 0.2,    // 每级回血（占最大生命比例）
  pickupHeal: 8,     // 地面回血道具的恢复量
  pickupXp: 2,       // 地面经验道具给的经验（1 击杀 = 1）
};


/**
 * 波次表：前 10 波手调。原来只有一条 hpBase × 1.13^(w-1) 的指数曲线，
 * 第 8 波就 104 血、第 15 波 264 血，而技能伤害涨得慢，后期变成纯消耗。
 * 10 波之后每波 +6% 血量、+0.03 伤害、每 5 波一个首领。
 */
export const WAVES = [
  { count: 2, hp: 1.00, dmg: 1.00 },
  { count: 3, hp: 1.15, dmg: 1.04 },
  { count: 3, hp: 1.32, dmg: 1.08 },
  { count: 4, hp: 1.50, dmg: 1.12 },
  { count: 4, hp: 1.70, dmg: 1.20, boss: true },
  { count: 5, hp: 1.90, dmg: 1.24 },
  { count: 5, hp: 2.10, dmg: 1.30 },
  { count: 6, hp: 2.30, dmg: 1.36 },
  { count: 6, hp: 2.50, dmg: 1.42 },
  { count: 7, hp: 2.70, dmg: 1.50, boss: true },
];

/** 首领：血量 × 体型系数（brute 2.3）× 4.5，拆招靠走位而不是站桩硬扛。 */
export const BOSS = { hp: 4.5, scale: 1.25, speed: 0.8, dmg: 1.6, radius: 1.35, heal: 0.25 };

/** 第 wave 波（1 起）的配置；越界时按 10 波之后的小步增长外推。 */
export function wavePlan(wave) {
  const w = Math.max(1, Math.floor(Number.isFinite(wave) ? wave : 1));
  if (w <= WAVES.length) {
    const e = WAVES[w - 1];
    return { wave: w, count: e.count, hpMul: e.hp, dmgMul: e.dmg, boss: Boolean(e.boss) };
  }
  const over = w - WAVES.length;
  return {
    wave: w,
    count: WAVES[WAVES.length - 1].count,
    hpMul: Math.min(9, 2.70 * Math.pow(1.06, over)),
    dmgMul: Math.min(2.2, 1.50 + 0.03 * over),
    boss: w % 5 === 0,
  };
}

export const CARD = {
  damage: 0.25,          // 单技能：每张 +25%
  cooldown: 0.85,        // 单技能：每张 ×0.85
  damageAll: 0.12,
  cooldownAll: 0.90,
  minCooldown: 0.55,     // 冷却乘子的下限：最狠也只到 0.55，防止后期无 CD 连发
};

/** 升到下一级需要的击杀数：8、10、12 … */
export function needFor(level) {
  return 6 + level * 2;
}

export function cardText(card) {
  const m = SKILL_META[card.element];
  if (card.kind === 'unlock') return { title: '解锁 ' + m.name, desc: '占一个空槽　' + m.desc };
  if (card.kind === 'damage') {
    return card.element === 'all'
      ? { title: '全能强化', desc: '所有技能伤害 +' + Math.round(CARD.damageAll * 100) + '%' }
      : { title: m.name + ' · 强化', desc: '该技能伤害 +' + Math.round(CARD.damage * 100) + '%' };
  }
  return card.element === 'all'
    ? { title: '急速冷却', desc: '所有技能冷却 −' + Math.round((1 - CARD.cooldownAll) * 100) + '%' }
    : { title: m.name + ' · 急速', desc: '该技能冷却 −' + Math.round((1 - CARD.cooldown) * 100) + '%' };
}

export class Progression {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.level = 1;
    this.xp = 0;
    this.slots = new Array(SLOTS).fill(null);
    this.dmg = {};     // element -> 伤害乘子
    this.cd = {};      // element -> 冷却乘子
    this.dmgAll = 1;
    this.cdAll = 1;
  }

  reset() {
    this.level = 1;
    this.xp = 0;
    this.slots.fill(null);
    this.dmg = {};
    this.cd = {};
    this.dmgAll = 1;
    this.cdAll = 1;
  }

  get need() { return needFor(this.level); }
  get owned() { return this.slots.filter(Boolean); }
  get freeSlot() { return this.slots.indexOf(null); }
  has(element) { return this.slots.some((s) => s && s.element === element); }

  unlock(element) {
    const i = this.freeSlot;
    if (i < 0 || this.has(element) || !SKILL_META[element]) return false;
    this.slots[i] = { element };
    return true;
  }

  /** 手动升一级（按键/调试用），不消耗经验。 */
  grantLevel() { this.xp = 0; this.level++; return 1; }

  /** 返回本次连升了几级（一次多杀可能连升）。 */
  addKill(n = 1) {
    this.xp += n;
    let ups = 0;
    while (this.xp >= this.need) { this.xp -= this.need; this.level++; ups++; }
    return ups;
  }

  damageMul(element) { return (this.dmg[element] ?? 1) * this.dmgAll; }
  cooldownMul(element) { return Math.max(CARD.minCooldown, (this.cd[element] ?? 1) * this.cdAll); }

  _shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list;
  }

  /**
   * 抽 n 张互不相同的卡。
   * 有空槽 → 只出「解锁」，从没拥有的技能里随机取 n 个（所以第一次升级是十选三）。
   * 槽满   → 只出强化（伤害/冷却），且至少一张伤害，免得出三张废卡。
   */
  rollCards(n = 3) {
    if (this.freeSlot >= 0) {
      const avail = POOL.filter((el) => !this.has(el));
      return this._shuffle(avail.slice()).slice(0, n).map((el) => ({ kind: 'unlock', element: el }));
    }
    const pool = [];
    for (const s of this.slots) {
      pool.push({ kind: 'damage', element: s.element }, { kind: 'cooldown', element: s.element });
    }
    pool.push({ kind: 'damage', element: 'all' }, { kind: 'cooldown', element: 'all' });
    const picked = this._shuffle(pool).slice(0, n);
    if (picked.length && !picked.some((c) => c.kind === 'damage')) {
      const d = this._shuffle(pool.filter((c) => c.kind === 'damage'))[0];
      if (d) picked[picked.length - 1] = d;
    }
    return picked;
  }

  apply(card) {
    if (!card) return false;
    if (card.kind === 'unlock') return this.unlock(card.element);
    if (card.kind === 'damage') {
      if (card.element === 'all') this.dmgAll *= 1 + CARD.damageAll;
      else this.dmg[card.element] = (this.dmg[card.element] ?? 1) * (1 + CARD.damage);
      return true;
    }
    if (card.kind === 'cooldown') {
      if (card.element === 'all') this.cdAll *= CARD.cooldownAll;
      else this.cd[card.element] = (this.cd[card.element] ?? 1) * CARD.cooldown;
      return true;
    }
    return false;
  }
}
