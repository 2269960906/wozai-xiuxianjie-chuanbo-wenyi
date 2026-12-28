// §5.8C 机缘池（数据驱动，可自由增删改条目；引擎按字段读取，无需改代码）
// 新增一条机缘：在 BOONS 里追加对象即可：
//   id       唯一标识（小写/下划线）
//   name     卡名
//   desc     卡面文字介绍
//   rarity   'fan' | 'ling' | 'xian'（三档稀有度与抽取权重见 RARITIES）
//   tier     品阶数字（1/2/3，与 rarity 对应）
//   category 'dna' | 'spread' | 'symptom' | 'ability' | 'cultivator' | 'rule'
//   art      卡面图案键（图案定义在 src/main.js 的 BOON_ART；缺省用类别图案）
//   effects  效果数值（键与引擎 modifiers 对齐）：
//            dnaMult / infectivity / severity / lethality / recoveryMult / deathMult /
//            landSpreadMult / airSpreadMult / seaSpreadMult / envFlat / wealthBonus /
//            cureSlow / waning / cultivationSlow / waivePlus（仅 waivePlus 为即时效果）
//   decay    { heaven, underworld } 进入对应位面后的效果倍率（1 = 不折减）
//   role     可选：卡面定位标签（专精 / 代价 / 险招 / 潜行 / 风险），用于区分纯加成与带取舍的机缘
//   tags     ['stack'] 可重复获得并叠加；缺省或 'unique' 为全局限一次
//   excludes 可选：互斥机缘 id 列表（二者不可同时持有，也不在同一轮同时出现）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BoonData = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var RARITIES = {
    fan:  { id: 'fan',  name: '凡品', tier: 1, weight: 60 },
    ling: { id: 'ling', name: '灵品', tier: 2, weight: 30 },
    xian: { id: 'xian', name: '仙品', tier: 3, weight: 10 }
  };

  var CATEGORIES = {
    dna:        { id: 'dna',        name: '资源 · 进化点', color: '#7D6020', art: 'orb' },
    spread:     { id: 'spread',     name: '传播',       color: '#5E7F5A', art: 'wind' },
    symptom:    { id: 'symptom',    name: '症状',       color: '#C43628', art: 'flame' },
    ability:    { id: 'ability',    name: '能力',       color: '#3D6B78', art: 'seal' },
    cultivator: { id: 'cultivator', name: '修士干涉',   color: '#7B5240', art: 'talisman' },
    rule:       { id: 'rule',       name: '全局规则',   color: '#4C463C', art: 'scroll' }
  };

  // 规则常量（初版可调）
  var MILESTONES = [1, 5, 10, 15, 20, 25, 30, 35];
  var OPTION_COUNT = 3;
  var REROLLS_PER_OPTION = 1;
  var STASH_MAX = 3;
  var WAIVE_BASE = 2;

  var BOONS = [
    // ---- 凡品 ----
    {
      id: 'lingxi', name: '灵息微澜', rarity: 'fan', tier: 1, category: 'dna', art: 'dew',
      desc: '天地灵气如露入喉，疫气所掠之处皆可榨取残灵。',
      effects: { dnaMult: 0.10 }, decay: { heaven: 1, underworld: 1 }, tags: ['stack']
    },
    {
      id: 'qingfeng', name: '清风送疫', rarity: 'fan', tier: 1, category: 'spread', art: 'wind',
      desc: '一缕阴风随飞舟穿云而过，空运播散更为顺畅。',
      effects: { airSpreadMult: 0.15 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    {
      id: 'rumai', name: '入脉微热', rarity: 'fan', tier: 1, category: 'symptom', art: 'spark',
      desc: '疫气初入经脉，患者体表微热，症状略显。',
      effects: { severity: 0.03 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    {
      id: 'shixue', name: '嗜血微芒', rarity: 'fan', tier: 1, category: 'symptom', art: 'blade',
      desc: '疫毒渐生锋芒，隐隐侵蚀气血。',
      effects: { lethality: 0.02 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    {
      id: 'huanhun', name: '缓魂散', rarity: 'fan', tier: 1, category: 'ability', art: 'moon',
      desc: '魂火摇曳，病体自愈之势为之迟滞。',
      effects: { recoveryMult: -0.06 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    {
      id: 'duanmai', name: '断脉符', rarity: 'fan', tier: 1, category: 'cultivator', art: 'talisman',
      desc: '灵符贴于灵脉之上，修士吐纳为之一滞。',
      effects: { cultivationSlow: 0.08 }, decay: { heaven: 0.3, underworld: 0.3 }, tags: ['stack']
    },
    {
      id: 'wangsheng', name: '忘生咒', rarity: 'fan', tier: 1, category: 'ability', art: 'seal',
      desc: '低诵古咒，丹阁验方之人神思恍惚，解药进展略缓。',
      effects: { cureSlow: 0.06 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    // ---- 灵品 ----
    {
      id: 'juling', name: '聚灵吞煞', rarity: 'ling', tier: 2, category: 'dna', art: 'orb',
      desc: '化作聚灵之阵，疫势每进一步，皆吞纳灵气化为己用。',
      effects: { dnaMult: 0.22 }, decay: { heaven: 1, underworld: 1 }, tags: ['stack']
    },
    {
      id: 'yinfeng', name: '阴风过境', rarity: 'ling', tier: 2, category: 'spread', art: 'cloud',
      desc: '阴风席卷海天，舟船与飞舟皆成疫媒。',
      effects: { airSpreadMult: 0.20, seaSpreadMult: 0.20 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    {
      id: 'tuxi', name: '瘴息弥漫', rarity: 'ling', tier: 2, category: 'spread', art: 'mist',
      desc: '瘴气不择寒暖燥湿，诸方环境皆利疫气滋长。',
      effects: { envFlat: 0.12 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    {
      id: 'chixin', name: '蚀心瘴', rarity: 'ling', tier: 2, category: 'symptom', art: 'flame',
      desc: '瘴毒噬心，病情骤重，世人闻之变色。',
      effects: { severity: 0.08 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    {
      id: 'guyi', name: '蛊疫缠身', rarity: 'ling', tier: 2, category: 'ability', art: 'gourd',
      desc: '蛊虫寄于病躯，耗其生机，病亡更易。',
      effects: { deathMult: 0.12 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    {
      id: 'duoling', name: '夺灵阵', rarity: 'ling', tier: 2, category: 'cultivator', art: 'array',
      desc: '阵法覆盖一域，修士苦修所得灵气被悄然而夺。',
      effects: { cultivationSlow: 0.15 }, decay: { heaven: 0.3, underworld: 0.3 }, tags: ['stack']
    },
    {
      id: 'youquan', name: '幽冥引', rarity: 'ling', tier: 2, category: 'spread', art: 'river',
      desc: '循黄泉暗流引疫入海，舟客染疴而不自知。',
      effects: { seaSpreadMult: 0.25, lethality: 0.05 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['unique']
    },
    // ---- 仙品 ----
    {
      id: 'taixu', name: '太虚疫潮', rarity: 'xian', tier: 3, category: 'spread', art: 'tide',
      desc: '疫潮如太虚倒卷，传染性与陆海空诸路播散齐增。',
      effects: { infectivity: 0.15, landSpreadMult: 0.15, airSpreadMult: 0.15, seaSpreadMult: 0.15 },
      decay: { heaven: 0.5, underworld: 0.5 }, tags: ['unique'], excludes: ['youquan']
    },
    {
      id: 'wanling', name: '万灵归寂', rarity: 'xian', tier: 3, category: 'dna', art: 'star',
      desc: '万象寂灭为薪，疫气所获进化点大增。',
      effects: { dnaMult: 0.35 }, decay: { heaven: 1, underworld: 1 }, tags: ['stack']
    },
    {
      id: 'juedao', name: '绝道天谴', rarity: 'xian', tier: 3, category: 'cultivator', art: 'thunder',
      desc: '引天雷封绝道途，修士修行大滞，丹阁解药亦受牵连。',
      effects: { cultivationSlow: 0.25, cureSlow: 0.12 }, decay: { heaven: 0.3, underworld: 0.3 }, tags: ['unique']
    },
    {
      id: 'tianji', name: '天机借筹', rarity: 'xian', tier: 3, category: 'rule', art: 'scroll',
      desc: '窃取一线天机，本局可放弃机缘的机会凭空多出一次。',
      effects: { waivePlus: 1 }, decay: { heaven: 1, underworld: 1 }, tags: ['stack']
    },
    {
      id: 'wuxiang', name: '无相疫身', rarity: 'xian', tier: 3, category: 'rule', art: 'lotus',
      desc: '疫体无相，康复者抗体渐消而重归易感；病势亦更显。',
      effects: { waning: 0.008, severity: 0.05 }, decay: { heaven: 0.6, underworld: 0.6 }, tags: ['unique']
    },
    {
      id: 'chanxin', name: '蚀灵心咒', rarity: 'ling', tier: 2, category: 'symptom', art: 'eye',
      desc: '心魔随疫而生，患者心绪狂乱，病情与致命之势俱增。',
      effects: { severity: 0.05, lethality: 0.04 }, decay: { heaven: 0.5, underworld: 0.5 }, tags: ['stack']
    },
    // ---- 带取舍的机缘（代价 / 风险 / 专精）----
    {
      id: 'duanhang', name: '断航绝渡', rarity: 'ling', tier: 2, category: 'spread', art: 'cloud',
      role: '险招',
      desc: '焚毁沿江渡口、斩断飞舟航线，疫气改由陆路官道潜行——陆路播散大增，海空两路受阻，但舟车断绝亦令丹阁采办迟缓。',
      effects: { landSpreadMult: 0.45, seaSpreadMult: -0.20, airSpreadMult: -0.20, cureSlow: 0.10 },
      decay: { heaven: 0.5, underworld: 0.5 }, tags: ['unique'], excludes: ['yinfeng', 'youquan', 'taixu']
    },
    {
      id: 'fenxue', name: '焚血燃疫', rarity: 'ling', tier: 2, category: 'symptom', art: 'flame',
      role: '代价',
      desc: '以病者精血为薪，疫毒炽烈倍增；然高热恶疾遮掩不住，世人警觉更早，丹阁验方亦随之加速。',
      effects: { infectivity: 0.16, lethality: 0.07, severity: 0.10, cureSlow: -0.08 },
      decay: { heaven: 0.5, underworld: 0.5 }, tags: ['unique']
    },
    {
      id: 'mengdu', name: '梦蛊潜行', rarity: 'ling', tier: 2, category: 'ability', art: 'eye',
      role: '潜行',
      desc: '蛊虫栖于梦寐，染者浑然不觉，疫气悄然蔓延；病势因此不显，但解药亦更难察觉其踪。',
      effects: { infectivity: 0.10, severity: -0.04, lethality: -0.02, cureSlow: 0.06 },
      decay: { heaven: 0.5, underworld: 0.5 }, tags: ['unique']
    },
    {
      id: 'xianji', name: '先机夺运', rarity: 'xian', tier: 3, category: 'rule', art: 'star',
      role: '风险',
      desc: '强夺天地先机，疫气所获进化点大增；然气运反噬，修士吐纳更速，丹阁验方亦得助力。',
      effects: { dnaMult: 0.28, cultivationSlow: -0.18, cureSlow: -0.10 },
      decay: { heaven: 0.6, underworld: 0.6 }, tags: ['unique']
    }
  ];

  var byId = {};
  for (var i = 0; i < BOONS.length; i++) byId[BOONS[i].id] = BOONS[i];

  function isStackable(def) {
    return !!(def && def.tags && def.tags.indexOf('stack') >= 0);
  }

  function conflicts(a, b) {
    if (!a || !b) return false;
    if (a.excludes && a.excludes.indexOf(b.id) >= 0) return true;
    if (b.excludes && b.excludes.indexOf(a.id) >= 0) return true;
    return false;
  }

  return {
    RARITIES: RARITIES,
    CATEGORIES: CATEGORIES,
    BOONS: BOONS,
    byId: byId,
    MILESTONES: MILESTONES,
    OPTION_COUNT: OPTION_COUNT,
    REROLLS_PER_OPTION: REROLLS_PER_OPTION,
    STASH_MAX: STASH_MAX,
    WAIVE_BASE: WAIVE_BASE,
    isStackable: isStackable,
    conflicts: conflicts
  };
});
