export type SkillSlotKey = "ex" | "normal" | "passive" | "sub";

export type SkillTargetKey =
  | "self"
  | "ally_single"
  | "ally_multi"
  | "enemy_single"
  | "enemy_multi"
  | "summon";

export type SkillEffectGroup = "attack" | "buff" | "debuff" | "support";

export type SkillEffectTag =
  | "dmg_single"
  | "dmg_area"
  | "crit_guaranteed"
  | "def_ignore"
  | "dot"
  | "extra_dmg"
  | "buff_atk"
  | "buff_crit"
  | "buff_crit_dmg"
  | "buff_atk_spd"
  | "buff_cost_regen"
  | "buff_cost_down"
  | "buff_def"
  | "buff_hp"
  | "buff_heal_stat"
  | "buff_acc_eva"
  | "buff_eff_add"
  | "buff_ex_dmg"
  | "buff_duration"
  | "buff_range_move"
  | "debuff_def"
  | "debuff_atk"
  | "debuff_crit_res"
  | "debuff_dmg_taken"
  | "debuff_acc_eva"
  | "debuff_heal"
  | "heal"
  | "hot"
  | "shield"
  | "cleanse"
  | "cc"
  | "move_ctrl"
  | "reload_ammo"
  | "dmg_reduce"
  | "summon_ts";

export interface SkillSlotInput {
  name?: string;
  desc?: string;
  parameters?: string[][];
  cost?: number[] | null;
  icon?: string;
}

export interface StudentSkillAnalyzeInput {
  id: number;
  squadType: string;
  streetAdaptation?: number;
  outdoorAdaptation?: number;
  indoorAdaptation?: number;
  streetGrade?: string;
  outdoorGrade?: string;
  indoorGrade?: string;
  hasGear?: boolean;
  weapon?: {
    name?: string;
    adaptationType?: string;
    adaptationValue?: number;
  } | null;
  skills: {
    ex?: SkillSlotInput | null;
    normal?: SkillSlotInput | null;
    gearNormal?: SkillSlotInput | null;
    passive?: SkillSlotInput | null;
    weaponPassive?: SkillSlotInput | null;
    sub?: SkillSlotInput | null;
  };
}

export interface SkillClauseAnalysis {
  targets: SkillTargetKey[];
  effects: SkillEffectTag[];
}

export interface AnalyzedSkillSlot {
  slot: SkillSlotKey;
  targets: SkillTargetKey[];
  effects: SkillEffectTag[];
  clauses: SkillClauseAnalysis[];
}

export interface Weapon3Analysis {
  terrain: "Street" | "Outdoor" | "Indoor" | null;
  terrainJa: "市街地" | "屋外" | "屋内" | "";
  delta: number;
  beforeGrade: string;
  afterGrade: string;
  transition: string;
  finalGrades: {
    Street: string;
    Outdoor: string;
    Indoor: string;
  };
}

export interface Weapon2Analysis {
  hasUpgrade: boolean;
  addedStats: string[];
  boostedStats: string[];
  allAffectedStats: string[];
  changeKind: "both" | "add_new" | "boost_existing" | "none";
  summaryText: string;
}

export interface GearNsPlusAnalysis {
  hasUpgrade: boolean;
  addedEffects: SkillEffectTag[];
}

export interface StudentCapabilities {
  studentId: number;
  slots: Record<SkillSlotKey, AnalyzedSkillSlot>;
  allTargets: SkillTargetKey[];
  allEffects: SkillEffectTag[];
  weapon3: Weapon3Analysis;
  weapon2: Weapon2Analysis;
  gearNs: GearNsPlusAnalysis;
  searchKeywords: string[];
}

export const SKILL_SLOT_OPTIONS: {
  key: SkillSlotKey;
  label: string;
  shortLabel: string;
  badgeCls: string;
}[] = [
  { key: "ex", label: "EXスキル", shortLabel: "EX", badgeCls: "bg-sky-600 text-white" },
  {
    key: "normal",
    label: "NS / NS+",
    shortLabel: "NS",
    badgeCls: "bg-emerald-600 text-white",
  },
  {
    key: "passive",
    label: "PS / PS+",
    shortLabel: "PS",
    badgeCls: "bg-amber-500 text-white",
  },
  {
    key: "sub",
    label: "SS (サブ)",
    shortLabel: "SS",
    badgeCls: "bg-purple-600 text-white",
  },
];

export const TARGET_OPTIONS: {
  key: SkillTargetKey;
  label: string;
  shortLabel: string;
  desc: string;
}[] = [
  { key: "self", label: "自分 (自身)", shortLabel: "自分", desc: "自己バフ・自己回復等" },
  { key: "ally_single", label: "味方 (単体)", shortLabel: "味方単体", desc: "味方1人へのバフ・回復" },
  {
    key: "ally_multi",
    label: "味方 (範囲・全体)",
    shortLabel: "味方全体/範囲",
    desc: "味方全体・範囲へのバフ・回復",
  },
  { key: "enemy_single", label: "敵 (単体)", shortLabel: "敵単体", desc: "敵1人への攻撃・弱体" },
  {
    key: "enemy_multi",
    label: "敵 (範囲・複数)",
    shortLabel: "敵範囲/複数",
    desc: "円形/直線/扇形範囲・複数敵",
  },
  { key: "summon", label: "召喚・T.S・遮蔽物", shortLabel: "召喚/T.S", desc: "T.S・タレット・遮蔽物" },
];

export const SKILL_EFFECT_GROUP_META: {
  key: SkillEffectGroup;
  label: string;
  headerCls: string;
}[] = [
  { key: "attack", label: "攻撃・ダメージ特性", headerCls: "text-rose-700" },
  { key: "buff", label: "バフ・ステータス強化", headerCls: "text-sky-700" },
  { key: "debuff", label: "デバフ・敵弱体", headerCls: "text-amber-700" },
  { key: "support", label: "回復・シールド・特殊行動", headerCls: "text-emerald-700" },
];

export interface SkillEffectMetaItem {
  key: SkillEffectTag;
  label: string;
  group: SkillEffectGroup;
  pillCls: string;
  aliases: string[];
}

export const SKILL_EFFECT_META: Record<SkillEffectTag, SkillEffectMetaItem> = {
  dmg_single: {
    key: "dmg_single",
    label: "単体ダメージ",
    group: "attack",
    pillCls: "bg-rose-50 text-rose-700 border-rose-200",
    aliases: ["単体ダメ", "単体ダメージ", "単体攻撃"],
  },
  dmg_area: {
    key: "dmg_area",
    label: "範囲ダメージ",
    group: "attack",
    pillCls: "bg-rose-50 text-rose-700 border-rose-200",
    aliases: ["範囲ダメ", "範囲ダメージ", "範囲攻撃", "aoe"],
  },
  crit_guaranteed: {
    key: "crit_guaranteed",
    label: "確定会心",
    group: "attack",
    pillCls: "bg-rose-100 text-rose-800 border-rose-300",
    aliases: ["確定会心", "必ず会心"],
  },
  def_ignore: {
    key: "def_ignore",
    label: "防御無視・貫通",
    group: "attack",
    pillCls: "bg-rose-100 text-rose-800 border-rose-300",
    aliases: ["防御無視", "防御貫通"],
  },
  dot: {
    key: "dot",
    label: "持続ダメ(火傷/中毒等)",
    group: "attack",
    pillCls: "bg-orange-50 text-orange-700 border-orange-200",
    aliases: ["火傷", "中毒", "悪寒", "感電", "持続ダメージ", "dot"],
  },
  extra_dmg: {
    key: "extra_dmg",
    label: "追加ダメージ・弱点把握",
    group: "attack",
    pillCls: "bg-rose-50 text-rose-700 border-rose-200",
    aliases: ["追加ダメージ", "弱点把握"],
  },
  buff_atk: {
    key: "buff_atk",
    label: "攻撃力UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["攻撃力up", "攻撃バフ", "攻撃力増加"],
  },
  buff_crit_dmg: {
    key: "buff_crit_dmg",
    label: "会心ダメUP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["会心ダメup", "会心ダメージup", "会心ダメージ増加", "会心ダメ"],
  },
  buff_crit: {
    key: "buff_crit",
    label: "会心値UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["会心値up", "会心up", "会心率", "会心値増加"],
  },
  buff_atk_spd: {
    key: "buff_atk_spd",
    label: "攻撃速度UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["攻撃速度up", "攻撃速度増加", "攻速"],
  },
  buff_cost_regen: {
    key: "buff_cost_regen",
    label: "コスト回復・獲得",
    group: "buff",
    pillCls: "bg-indigo-50 text-indigo-700 border-indigo-200",
    aliases: ["コスト回復力", "コスト回復", "コスト獲得"],
  },
  buff_cost_down: {
    key: "buff_cost_down",
    label: "コスト減少・半減",
    group: "buff",
    pillCls: "bg-indigo-50 text-indigo-700 border-indigo-200",
    aliases: ["コスト減少", "コスト半減", "コスト軽減", "コストdown"],
  },
  buff_eff_add: {
    key: "buff_eff_add",
    label: "特効加算",
    group: "buff",
    pillCls: "bg-violet-50 text-violet-700 border-violet-200",
    aliases: ["特効加算", "爆発特効", "貫通特効", "神秘特効", "振動特効"],
  },
  buff_ex_dmg: {
    key: "buff_ex_dmg",
    label: "EX/通常攻撃ダメUP",
    group: "buff",
    pillCls: "bg-violet-50 text-violet-700 border-violet-200",
    aliases: ["exダメージ", "与えるダメージ", "通常攻撃強化"],
  },
  buff_hp: {
    key: "buff_hp",
    label: "最大HP UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["hpup", "最大hp増加", "hp増加"],
  },
  buff_def: {
    key: "buff_def",
    label: "防御力UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["防御力up", "防御バフ", "防御力増加"],
  },
  buff_heal_stat: {
    key: "buff_heal_stat",
    label: "治癒力/被回復UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["治癒力up", "被回復率up"],
  },
  buff_acc_eva: {
    key: "buff_acc_eva",
    label: "命中/回避UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["命中up", "回避up", "命中値", "回避値"],
  },
  buff_duration: {
    key: "buff_duration",
    label: "バフ持続力UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["バフ効果持続力", "バフ持続"],
  },
  buff_range_move: {
    key: "buff_range_move",
    label: "射程/移動速度UP",
    group: "buff",
    pillCls: "bg-sky-50 text-sky-700 border-sky-200",
    aliases: ["射程", "移動速度"],
  },
  debuff_def: {
    key: "debuff_def",
    label: "防御力DOWN",
    group: "debuff",
    pillCls: "bg-amber-50 text-amber-800 border-amber-200",
    aliases: ["防御力down", "防御デバフ", "防御ダウン", "防御減少"],
  },
  debuff_atk: {
    key: "debuff_atk",
    label: "攻撃力DOWN",
    group: "debuff",
    pillCls: "bg-amber-50 text-amber-800 border-amber-200",
    aliases: ["攻撃力down", "攻撃デバフ", "攻撃ダウン", "攻撃減少"],
  },
  debuff_crit_res: {
    key: "debuff_crit_res",
    label: "会心/会心ダメ抵抗DOWN",
    group: "debuff",
    pillCls: "bg-amber-50 text-amber-800 border-amber-200",
    aliases: ["会心抵抗down", "会心ダメージ抵抗down", "会心抵抗減少"],
  },
  debuff_dmg_taken: {
    key: "debuff_dmg_taken",
    label: "被ダメージ増加",
    group: "debuff",
    pillCls: "bg-amber-100 text-amber-900 border-amber-300",
    aliases: ["被ダメージ増加", "被ダメ増加", "脆弱"],
  },
  debuff_acc_eva: {
    key: "debuff_acc_eva",
    label: "命中/回避/速度DOWN",
    group: "debuff",
    pillCls: "bg-amber-50 text-amber-800 border-amber-200",
    aliases: ["回避down", "命中down", "移動速度down", "攻撃速度down"],
  },
  debuff_heal: {
    key: "debuff_heal",
    label: "被回復率DOWN",
    group: "debuff",
    pillCls: "bg-amber-50 text-amber-800 border-amber-200",
    aliases: ["被回復率down", "回復阻害"],
  },
  heal: {
    key: "heal",
    label: "HP回復",
    group: "support",
    pillCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    aliases: ["回復", "hp回復", "ヒール"],
  },
  hot: {
    key: "hot",
    label: "持続回復",
    group: "support",
    pillCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    aliases: ["持続回復", "リジェネ"],
  },
  shield: {
    key: "shield",
    label: "シールド付与",
    group: "support",
    pillCls: "bg-cyan-50 text-cyan-700 border-cyan-200",
    aliases: ["シールド", "バリア"],
  },
  cleanse: {
    key: "cleanse",
    label: "弱体状態解除",
    group: "support",
    pillCls: "bg-teal-50 text-teal-700 border-teal-200",
    aliases: ["弱体解除", "デバフ解除", "浄化"],
  },
  cc: {
    key: "cc",
    label: "CC(気絶/挑発/恐怖等)",
    group: "support",
    pillCls: "bg-purple-50 text-purple-700 border-purple-200",
    aliases: ["cc", "気絶", "挑発", "恐怖", "混乱", "集中砲火"],
  },
  move_ctrl: {
    key: "move_ctrl",
    label: "移動誘導・ノックバック",
    group: "support",
    pillCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    aliases: ["誘導", "移動", "ノックバック", "引き寄せ"],
  },
  reload_ammo: {
    key: "reload_ammo",
    label: "即時リロード・装弾",
    group: "support",
    pillCls: "bg-slate-100 text-slate-700 border-slate-200",
    aliases: ["リロード", "装弾数"],
  },
  dmg_reduce: {
    key: "dmg_reduce",
    label: "被ダメ軽減・不死身",
    group: "support",
    pillCls: "bg-cyan-50 text-cyan-700 border-cyan-200",
    aliases: ["被ダメ軽減", "不死身", "軽減"],
  },
  summon_ts: {
    key: "summon_ts",
    label: "召喚・T.S・遮蔽物",
    group: "support",
    pillCls: "bg-teal-50 text-teal-700 border-teal-200",
    aliases: ["召喚", "ts", "遮蔽物設置"],
  },
};

export const SKILL_EFFECT_ORDER: SkillEffectTag[] = Object.keys(
  SKILL_EFFECT_META
) as SkillEffectTag[];

export const WEAPON_TERRAIN_TRANSITIONS = [
  "S→SS",
  "A→S",
  "B→A",
  "C→B",
  "C→A",
  "D→B",
] as const;

export const PS2_STAT_OPTIONS = [
  "攻撃力",
  "会心ダメージ",
  "会心値",
  "攻撃速度",
  "HP",
  "治癒力",
  "防御力",
  "命中値",
  "回避値",
  "バフ効果持続力",
  "弱体状態持続力",
  "CC強化力",
  "防御貫通値",
  "特効加算",
  "通常攻撃の射程",
  "安定値",
  "被回復率",
  "移動速度",
] as const;

const GRADES = ["D", "C", "B", "A", "S", "SS"] as const;
const GRADE_INDEX: Record<string, number> = {
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  SS: 5,
};

const TERRAIN_JA: Record<string, "市街地" | "屋外" | "屋内"> = {
  Street: "市街地",
  Outdoor: "屋外",
  Indoor: "屋内",
};

const NON_STAT_BRACKET_RE = /^(?:「|気絶状態|弱点把握状態|挑発状態|恐怖状態|混乱状態|集中砲火状態|火傷|中毒|悪寒|感電|通常攻撃$|EXスキル)/;

export function normalizeBracketStat(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (s === "被回復") return "被回復率";
  if (/^(?:爆発|貫通|神秘|振動)特効$/.test(s)) return s;
  return s;
}

export function extractPs2StatTerms(desc: string): string[] {
  if (!desc) return [];
  const found: string[] = [];
  const add = (val: string) => {
    if (val && !found.includes(val)) found.push(val);
  };
  for (const m of desc.matchAll(/【([^】]+)】/g)) {
    const norm = normalizeBracketStat(m[1]);
    if (!norm || NON_STAT_BRACKET_RE.test(norm)) continue;
    add(norm);
    if (/^(?:爆発|貫通|神秘|振動)特効$/.test(norm)) {
      add("特効加算");
    }
  }
  return found;
}

function detectExplicitTargets(clause: string): SkillTargetKey[] {
  const targets: SkillTargetKey[] = [];
  const add = (t: SkillTargetKey) => {
    if (!targets.includes(t)) targets.push(t);
  };

  if (/召喚|搭乗|ターレット|遮蔽物を設置/.test(clause) || (/登場/.test(clause) && /タクティカルサポート|クルセイダー|戦車|救急/.test(clause))) {
    add("summon");
  }
  if (/(?:自身|自分)(?!\s*(?:以外|を除))/.test(clause)) {
    add("self");
  }
  if (
    /味方全体|味方全員|全ての味方|自分を除く味方|範囲内の味方|周囲の味方|円形範囲内の味方|直線範囲内の味方|扇形範囲内の味方|指定した位置の味方|味方[2-9]\d*人/.test(
      clause
    ) ||
    (/味方/.test(clause) && /範囲|全体|全員/.test(clause))
  ) {
    add("ally_multi");
  } else if (/味方1人|味方単体|自身以外の味方|自身を除[きく].*味方/.test(clause)) {
    add("ally_single");
  } else if (/味方の|味方/.test(clause)) {
    // Broad "味方の..." in Passive/Sub/EX buffers without "1人" typically applies to multiple allies
    add("ally_multi");
  }

  if (
    /円形範囲内の敵|直線範囲内の敵|扇形範囲内の敵|範囲内の敵|敵全体|周囲の敵|複数の敵|敵[2-9]\d*人/.test(
      clause
    ) ||
    (/敵/.test(clause) && /範囲|全体|複数|周囲/.test(clause))
  ) {
    add("enemy_multi");
  } else if (/敵1人|敵単体|攻撃対象|対象1人|その敵|敵/.test(clause)) {
    add("enemy_single");
  }

  return targets;
}

function detectClauseEffects(clause: string): SkillEffectTag[] {
  const eff: SkillEffectTag[] = [];
  const add = (tag: SkillEffectTag) => {
    if (!eff.includes(tag)) eff.push(tag);
  };

  // Damage / Attack
  if (/ダメージを与|分のダメージ/.test(clause)) {
    if (/追加ダメージ|弱点把握/.test(clause)) {
      add("extra_dmg");
    } else if (
      /円形範囲|直線範囲|扇形範囲|範囲内|敵全体|複数の敵|周囲の敵|敵[2-9]\d*人/.test(clause)
    ) {
      add("dmg_area");
    } else {
      add("dmg_single");
    }
  }
  if (/弱点把握/.test(clause)) add("extra_dmg");
  if (/確定会心|必ず会心|会心ダメージとして適用/.test(clause)) add("crit_guaranteed");
  if (/防御力を.*無視|防御貫通/.test(clause)) add("def_ignore");
  if (/火傷|中毒|悪寒|感電|持続ダメージ/.test(clause)) add("dot");

  // Buffs (positive stat changes, excluding enemy debuff or damage-taken increase)
  const hasDebuffVerb = /減少|ダウン/.test(clause);
  const hasBuffVerb = /増加|アップ|上昇|強化|獲得|付与/.test(clause);

  if (
    /【?攻撃力】?.*?(?:増加|上昇)/.test(clause) &&
    !/被ダメージ/.test(clause)
  ) {
    add("buff_atk");
  }
  if (/【?会心ダメージ】?率?を?.*?(?:増加|上昇)/.test(clause) && !/抵抗/.test(clause)) {
    add("buff_crit_dmg");
  }
  if (/【?会心値】?.*?(?:増加|上昇)/.test(clause) && !/抵抗/.test(clause)) {
    add("buff_crit");
  }
  if (/【?攻撃速度】?.*?(?:増加|上昇)/.test(clause)) {
    add("buff_atk_spd");
  }
  if (/【?コスト回復力】?.*?(?:増加|上昇)|スキルコストを.*(?:回復|獲得)|コスト.*?(?:回復|獲得)/.test(clause)) {
    add("buff_cost_regen");
  }
  if (/スキルコスト.*?(?:減少|半分|減)|コストを.*?(?:減少|半分|\d+減)/.test(clause)) {
    add("buff_cost_down");
  }
  if (/特効/.test(clause) && hasBuffVerb) {
    add("buff_eff_add");
  }
  if (/EXスキルの?(?:与える)?ダメージ|通常攻撃.*?(?:ダメージ量|威力).*?(?:増加|強化)|与えるダメージ量?を?.*?(?:増加|強化)/.test(clause) && !/敵/.test(clause.slice(0, 6))) {
    add("buff_ex_dmg");
  }
  if (/【?最大?HP】?.*?(?:増加|上昇)/.test(clause)) add("buff_hp");
  if (/【?防御力】?.*?(?:増加|上昇)/.test(clause)) add("buff_def");
  if (
    (/【?治癒力】?.*?(?:増加|上昇)/.test(clause) ||
      /【?被回復率?】?.*?(?:増加|上昇)/.test(clause)) &&
    !hasDebuffVerb
  ) {
    add("buff_heal_stat");
  }
  if (
    (/【?命中値?】?.*?(?:増加|上昇)/.test(clause) ||
      /【?回避値?】?.*?(?:増加|上昇)/.test(clause)) &&
    !hasDebuffVerb
  ) {
    add("buff_acc_eva");
  }
  if (/バフ効果持続力/.test(clause) && hasBuffVerb) add("buff_duration");
  if ((/射程/.test(clause) || /移動速度/.test(clause)) && hasBuffVerb) {
    add("buff_range_move");
  }

  // Debuffs
  if (/【?防御力】?.*?(?:減少|ダウン)/.test(clause)) add("debuff_def");
  if (/【?攻撃力】?.*?(?:減少|ダウン)/.test(clause)) add("debuff_atk");
  if (
    /【?会心抵抗値?】?.*?(?:減少|ダウン)|【?会心ダメージ抵抗率?】?.*?(?:減少|ダウン)/.test(
      clause
    )
  ) {
    add("debuff_crit_res");
  }
  if (/被ダメージ量?を?.*?増加|受けるダメージ.*?(?:増加|上昇)/.test(clause)) {
    add("debuff_dmg_taken");
  }
  if (
    /【?(?:命中値?|回避値?|移動速度|攻撃速度)】?.*?(?:減少|ダウン)/.test(clause)
  ) {
    add("debuff_acc_eva");
  }
  if (/【?被回復率?】?.*?(?:減少|ダウン)/.test(clause)) add("debuff_heal");

  // Support / Heal / Shield / CC / Movement / Summon
  if (/持続回復/.test(clause)) {
    add("hot");
    add("heal");
  } else if (/治癒力の.*回復|HPを.*回復|分の回復/.test(clause)) {
    add("heal");
  }
  if (/シールド/.test(clause)) add("shield");
  if (/弱体状態を.*解除|弱体効果.*解除|デバフ.*解除/.test(clause)) add("cleanse");
  if (/気絶|挑発|恐怖|混乱|集中砲火/.test(clause)) add("cc");
  if (
    /指定した位置に移動|味方を.*移動|敵を.*(?:引き寄せ|ノックバック|押し出)|位置を変更/.test(
      clause
    )
  ) {
    add("move_ctrl");
  }
  if (/リロード|装弾数/.test(clause)) add("reload_ammo");
  if (/被ダメージ量?を?.*?減少|受けるダメージ.*?(?:減少|軽減)|ダメージを.*軽減|不死身|戦闘不能にならず/.test(clause)) {
    add("dmg_reduce");
  }
  if (/召喚|搭乗|ターレット|遮蔽物を設置/.test(clause) || (/登場/.test(clause) && /タクティカルサポート|クルセイダー/.test(clause))) {
    add("summon_ts");
  }

  return eff;
}

const OFFENSIVE_EFFECTS = new Set<SkillEffectTag>([
  "dmg_single",
  "dmg_area",
  "crit_guaranteed",
  "def_ignore",
  "dot",
  "extra_dmg",
  "debuff_def",
  "debuff_atk",
  "debuff_crit_res",
  "debuff_dmg_taken",
  "debuff_acc_eva",
  "debuff_heal",
  "cc",
]);

function analyzeSkillDescription(
  desc: string | undefined,
  slot: SkillSlotKey,
  squadType: string
): AnalyzedSkillSlot {
  if (!desc || !desc.trim()) {
    return { slot, targets: [], effects: [], clauses: [] };
  }

  const rawClauses = desc
    .replace(/\r\n/g, "\n")
    .split(/(?:\/|\n+|(?<=。)|さらに(?=[^、]*))/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses: SkillClauseAnalysis[] = [];
  const allTargets = new Set<SkillTargetKey>();
  const allEffects = new Set<SkillEffectTag>();
  let prevTargets: SkillTargetKey[] = [];

  for (const clause of rawClauses) {
    const effects = detectClauseEffects(clause);
    let targets = detectExplicitTargets(clause);

    if (targets.length === 0) {
      if (slot === "passive") {
        targets = ["self"];
      } else if (effects.some((e) => OFFENSIVE_EFFECTS.has(e))) {
        const prevEnemy = prevTargets.filter((t) => t.startsWith("enemy_"));
        if (prevEnemy.length > 0) {
          targets = prevEnemy;
        } else {
          targets = effects.includes("dmg_area") ? ["enemy_multi"] : ["enemy_single"];
        }
      } else if (
        prevTargets.length > 0 &&
        prevTargets.some((t) => t.startsWith("ally_") || t === "self") &&
        effects.length > 0
      ) {
        targets = prevTargets.filter((t) => t.startsWith("ally_") || t === "self");
      } else if (slot === "sub" && squadType === "SPECIAL" && /増加|回復|シールド/.test(clause) && !/自身/.test(clause)) {
        // Check if preceding clause already mentioned 味方
        const prevAlly = prevTargets.filter((t) => t.startsWith("ally_"));
        targets = prevAlly.length > 0 ? prevAlly : ["self"];
      } else if (effects.length > 0) {
        targets = ["self"];
      }
    }

    if (targets.length > 0) {
      prevTargets = targets;
      targets.forEach((t) => allTargets.add(t));
    }
    effects.forEach((e) => allEffects.add(e));

    if (targets.length > 0 || effects.length > 0) {
      clauses.push({ targets, effects });
    }
  }

  return {
    slot,
    targets: Array.from(allTargets),
    effects: Array.from(allEffects),
    clauses,
  };
}

function mergeAnalyzedSlots(
  slot: SkillSlotKey,
  base: AnalyzedSkillSlot,
  upgraded?: AnalyzedSkillSlot | null
): AnalyzedSkillSlot {
  if (!upgraded || (upgraded.effects.length === 0 && upgraded.targets.length === 0)) {
    return base;
  }
  const targets = Array.from(new Set([...base.targets, ...upgraded.targets]));
  const effects = Array.from(new Set([...base.effects, ...upgraded.effects]));
  return {
    slot,
    targets,
    effects,
    clauses: [...base.clauses, ...upgraded.clauses],
  };
}

export function analyzeStudentCapabilities(
  st: StudentSkillAnalyzeInput
): StudentCapabilities {
  const ex = analyzeSkillDescription(st.skills?.ex?.desc, "ex", st.squadType);
  const normalBase = analyzeSkillDescription(st.skills?.normal?.desc, "normal", st.squadType);
  const normalUp = analyzeSkillDescription(st.skills?.gearNormal?.desc, "normal", st.squadType);
  const normal = mergeAnalyzedSlots("normal", normalBase, normalUp);

  const passiveBase = analyzeSkillDescription(st.skills?.passive?.desc, "passive", st.squadType);
  const passiveUp = analyzeSkillDescription(st.skills?.weaponPassive?.desc, "passive", st.squadType);
  const passive = mergeAnalyzedSlots("passive", passiveBase, passiveUp);

  const sub = analyzeSkillDescription(st.skills?.sub?.desc, "sub", st.squadType);

  const slots: Record<SkillSlotKey, AnalyzedSkillSlot> = { ex, normal, passive, sub };

  const gearAddedEffects = normalUp.effects.filter(
    (e) => !normalBase.effects.includes(e)
  );

  // Weapon 3: Terrain adaptation upgrade analysis
  const wType =
    st.weapon?.adaptationType === "Street" ||
    st.weapon?.adaptationType === "Outdoor" ||
    st.weapon?.adaptationType === "Indoor"
      ? st.weapon.adaptationType
      : null;
  const wDelta = st.weapon?.adaptationValue || 0;

  const baseStreet = st.streetGrade ? GRADE_INDEX[st.streetGrade] ?? 0 : st.streetAdaptation ?? 0;
  const baseOutdoor = st.outdoorGrade ? GRADE_INDEX[st.outdoorGrade] ?? 0 : st.outdoorAdaptation ?? 0;
  const baseIndoor = st.indoorGrade ? GRADE_INDEX[st.indoorGrade] ?? 0 : st.indoorAdaptation ?? 0;

  let beforeIdx = 0;
  if (wType === "Street") beforeIdx = baseStreet;
  else if (wType === "Outdoor") beforeIdx = baseOutdoor;
  else if (wType === "Indoor") beforeIdx = baseIndoor;

  const afterIdx = wType ? Math.min(5, beforeIdx + wDelta) : beforeIdx;
  const beforeGrade = GRADES[beforeIdx] || "D";
  const afterGrade = GRADES[afterIdx] || beforeGrade;
  const transition = wType ? `${beforeGrade}→${afterGrade}` : "";

  const finalGrades = {
    Street: GRADES[Math.min(5, baseStreet + (wType === "Street" ? wDelta : 0))] || "D",
    Outdoor: GRADES[Math.min(5, baseOutdoor + (wType === "Outdoor" ? wDelta : 0))] || "D",
    Indoor: GRADES[Math.min(5, baseIndoor + (wType === "Indoor" ? wDelta : 0))] || "D",
  };

  // Weapon 2: Passive -> WeaponPassive (PS+) comparison
  const basePsTerms = extractPs2StatTerms(st.skills?.passive?.desc || "");
  const upPsTerms = extractPs2StatTerms(st.skills?.weaponPassive?.desc || "");
  const baseSet = new Set(basePsTerms);

  const addedStats = upPsTerms.filter((t) => !baseSet.has(t));
  const boostedStats = upPsTerms.filter((t) => baseSet.has(t));
  const allAffectedStats = Array.from(new Set([...addedStats, ...boostedStats]));

  let changeKind: Weapon2Analysis["changeKind"] = "none";
  if (addedStats.length > 0 && boostedStats.length > 0) changeKind = "both";
  else if (addedStats.length > 0) changeKind = "add_new";
  else if (boostedStats.length > 0) changeKind = "boost_existing";

  const summaryParts: string[] = [];
  if (addedStats.length > 0) {
    summaryParts.push(`新規:${addedStats.filter((x) => x !== "特効加算" || !addedStats.some((y) => y.endsWith("特効"))).join("・")}`);
  }
  if (boostedStats.length > 0) {
    summaryParts.push(`強化:${boostedStats.filter((x) => x !== "特効加算" || !boostedStats.some((y) => y.endsWith("特効"))).join("・")}`);
  }

  const allTargets = Array.from(
    new Set([...ex.targets, ...normal.targets, ...passive.targets, ...sub.targets])
  );
  const allEffects = Array.from(
    new Set([...ex.effects, ...normal.effects, ...passive.effects, ...sub.effects])
  );

  const searchKeywords = [
    ...allTargets.map((t) => TARGET_OPTIONS.find((o) => o.key === t)?.label || t),
    ...allEffects.flatMap((e) => [
      SKILL_EFFECT_META[e].label,
      ...SKILL_EFFECT_META[e].aliases,
    ]),
    transition,
    wType ? `${TERRAIN_JA[wType]} ${transition}` : "",
    wType ? `${TERRAIN_JA[wType]}+${wDelta}` : "",
    finalGrades.Street === "SS" ? "市街地SS" : "",
    finalGrades.Outdoor === "SS" ? "屋外SS" : "",
    finalGrades.Indoor === "SS" ? "屋内SS" : "",
    ...addedStats.map((s) => `新規:${s}`),
    ...boostedStats.map((s) => `強化:${s}`),
  ].filter(Boolean);

  return {
    studentId: st.id,
    slots,
    allTargets,
    allEffects,
    weapon3: {
      terrain: wType,
      terrainJa: wType ? TERRAIN_JA[wType] : "",
      delta: wDelta,
      beforeGrade,
      afterGrade,
      transition,
      finalGrades,
    },
    weapon2: {
      hasUpgrade: Boolean(st.skills?.weaponPassive),
      addedStats,
      boostedStats,
      allAffectedStats,
      changeKind,
      summaryText: summaryParts.join(" / "),
    },
    gearNs: {
      hasUpgrade: Boolean(st.skills?.gearNormal),
      addedEffects: gearAddedEffects,
    },
    searchKeywords,
  };
}

export interface SkillFilterCriteria {
  slots: SkillSlotKey[];
  targets: SkillTargetKey[];
  effects: SkillEffectTag[];
  mode: "and" | "or";
}

export function matchesSkillFilter(
  cap: StudentCapabilities | undefined,
  criteria: SkillFilterCriteria
): boolean {
  const { slots, targets, effects, mode } = criteria;
  if (targets.length === 0 && effects.length === 0) {
    // If only slots were toggled with no effect/target yet, do not hide students unnecessarily
    return true;
  }
  if (!cap) return false;

  const activeSlots: SkillSlotKey[] =
    slots.length > 0 ? slots : ["ex", "normal", "passive", "sub"];

  // Evaluate per slot whether target & effect criteria match cleanly within the chosen slots
  const slotClauses = activeSlots.flatMap((s) => cap.slots[s].clauses);
  const slotTargets = new Set(activeSlots.flatMap((s) => cap.slots[s].targets));
  const slotEffects = new Set(activeSlots.flatMap((s) => cap.slots[s].effects));

  // Target check
  if (targets.length > 0) {
    const hasTarget = targets.some((t) => slotTargets.has(t));
    if (!hasTarget) return false;
  }

  // Effect check
  if (effects.length > 0) {
    if (mode === "and") {
      const ok = effects.every((eff) => {
        if (!slotEffects.has(eff)) return false;
        if (targets.length === 0) return true;
        // Clause-accurate verification: ensure this effect can apply to one of the selected targets (or co-exists in the same slot)
        return slotClauses.some(
          (cl) =>
            cl.effects.includes(eff) &&
            (cl.targets.length === 0 || cl.targets.some((t) => targets.includes(t)))
        );
      });
      if (!ok) return false;
    } else {
      const ok = effects.some((eff) => {
        if (!slotEffects.has(eff)) return false;
        if (targets.length === 0) return true;
        return slotClauses.some(
          (cl) =>
            cl.effects.includes(eff) &&
            (cl.targets.length === 0 || cl.targets.some((t) => targets.includes(t)))
        );
      });
      if (!ok) return false;
    }
  }

  return true;
}
