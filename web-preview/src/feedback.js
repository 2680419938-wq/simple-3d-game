// 打击反馈的纯逻辑：顿帧计时、伤害数字的样式/运动曲线。不 import three，测试可直接跑。

export const HITSTOP = { melee: 0.055, skill: 0.045, kill: 0.09, boom: 0.12, hurt: 0.07, boss: 0.07 };
export const STOP_SCALE = 0.1;      // 顿帧期间世界时间缩到 10%（相机/数字用真实 dt，不然会跟着一起卡住）
export const DMG_LIMIT = 40;        // 同屏数字上限，超了淘汰最老的
export const DMG_LIFE = 0.75;       // 单条数字存活秒数

export class Hitstop {
  constructor() { this.t = 0; }
  get active() { return this.t > 1e-4; }
  add(sec) { this.t = Math.max(this.t, Math.max(0, sec)); }   // 取最大值而不是累加：连续命中不该把世界冻死
  reset() { this.t = 0; }
  consume(rawDt) {
    const raw = Math.max(0, rawDt);
    if (this.t <= 0) return { world: raw, ui: raw, frozen: false };
    this.t = Math.max(0, this.t - Math.min(this.t, raw));
    return { world: raw * STOP_SCALE, ui: raw, frozen: true };
  }
}

export const DMG_KIND = {
  melee: '#ffffff', boom: '#ff8a4d', hurt: '#ff4d4d', heal: '#6fdc8c',
  ice: '#9fe8ff', thunder: '#ffe066', beam: '#fff2c0', phoenix: '#ffa04d',
  void: '#c07bff', singularity: '#d58bff', worldtree: '#9dffb0', snare: '#b98cff',
  glacier: '#a9e6ff', meteor: '#ff7a3c',
};

export function dmgStyle(kind, dmg, boss = false) {
  const color = DMG_KIND[kind] || DMG_KIND.melee;
  const big = Math.abs(Number(dmg) || 0) >= 100;
  const size = 18 * (big ? 1.25 : 1) * (boss ? 1.3 : 1);
  return { color, size: Math.round(size), weight: big || boss ? 700 : 600 };
}

export function dmgMotion(age) {
  const t = Math.max(0, Math.min(1, age / DMG_LIFE));
  return {
    rise: 0.95 * (1 - Math.pow(1 - t, 2.2)),
    scale: t < 0.18 ? 1.35 - 0.35 * (t / 0.18) : 1,
    alpha: t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45),
    done: age >= DMG_LIFE,
  };
}
