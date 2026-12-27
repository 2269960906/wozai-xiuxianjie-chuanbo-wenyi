// 三系进化树数据（原创古代修仙设定）
// 效果键：
//  infectivity / severity / lethality  三属性直接加成
//  recoveryMult / deathMult            康复率、死亡率系数的加法修正（1 + 修正）
//  landSpreadMult / airSpreadMult / seaSpreadMult  对应航线播散概率修正
//  dnaMult                              DNA 收入修正
//  climate: { cold/hot/arid/humid }     对应气候的传播系数加成
//  envFlat                             传播环境系数直接加成
//  wealthBonus                         削弱富庶地区卫生折减
//  cureSlow                            延缓联合解药研究进度（加法修正）
//  waning                              每日康复者重新易感的比例（免疫逃逸，加法修正）
//
// 网状前置约定（v7）：每系一个根节点（传播·瘴气吐纳 / 症状·邪热蒸腾 / 能力·移经换脉），
// 其余节点都必须有 requires；基础节点升到指定等级后才向支状后继解锁；excludes 保留互斥取舍。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.UpgradeData = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var BRANCHES = [
    { id: 'spread',  name: '传播', tagline: '让疫毒走得更远' },
    { id: 'symptom', name: '症状', tagline: '让病势更加凶险' },
    { id: 'ability', name: '能力', tagline: '让疫种适应万物' }
  ];

  var UPGRADES = [
    // ===== 传播（根：瘴气吐纳） =====
    {
      id: 'zhangqi', name: '瘴气吐纳', branch: 'spread', tier: 1,
      costs: [10, 22, 40],
      effects: { airSpreadMult: 0.3, infectivity: 0.02 },
      desc: '疫毒随呼吸弥散，空运航线更易把疫气带入新的地方。'
    },
    {
      id: 'wuyuan', name: '污泉渗脉', branch: 'spread', tier: 2,
      costs: [10, 24],
      effects: { seaSpreadMult: 0.35, climate: { humid: 0.12 } },
      requires: { zhangqi: 1 },
      desc: '疫秽渗入江河海流，潮湿之地更易蔓延，海运风险上升。'
    },
    {
      id: 'yidao', name: '驿道传疫', branch: 'spread', tier: 2,
      costs: [9, 20],
      effects: { landSpreadMult: 0.3 },
      requires: { zhangqi: 1 },
      desc: '沿古道驿站悄然接力，陆路边境更难阻挡。'
    },
    {
      id: 'guchong', name: '蛊虫携疫', branch: 'spread', tier: 2,
      costs: [14, 30],
      effects: { infectivity: 0.05, climate: { hot: 0.15 } },
      requires: { zhangqi: 1 },
      desc: '训养疫蛊寄宿虫豸，炎热之地也如鱼得水。'
    },
    {
      id: 'hansui', name: '寒髓养瘟', branch: 'spread', tier: 3,
      costs: [12, 26],
      effects: { climate: { cold: 0.3 } },
      requires: { wuyuan: 1 },
      desc: '以寒髓温养疫种，霜天雪地不再阻滞传播。'
    },
    {
      id: 'lihuo', name: '离火淬毒', branch: 'spread', tier: 3,
      costs: [12, 26],
      effects: { climate: { hot: 0.3 } },
      requires: { guchong: 1 },
      desc: '离火淬炼使疫毒耐暑，酷热边地亦可立足。'
    },
    {
      id: 'hanba', name: '旱魃行瘟', branch: 'spread', tier: 3,
      costs: [12, 26],
      effects: { climate: { arid: 0.3 } },
      requires: { yidao: 2 },
      desc: '借旱魃之气而行，赤地千里照样扩散。'
    },
    {
      id: 'shizhang', name: '尸瘴弥漫', branch: 'spread', tier: 3,
      costs: [18, 38],
      effects: { envFlat: 0.12, infectivity: 0.03 },
      requires: { zhangqi: 2, wuyuan: 1 },
      desc: '未葬尸身化作瘴气，不论水土如何都更易传人。'
    },
    {
      id: 'yiling', name: '疫灵蛊种', branch: 'spread', tier: 4,
      costs: [55],
      effects: { infectivity: 0.12, dnaMult: 0.15 },
      requires: { guchong: 2, yidao: 1, lihuo: 1 },
      desc: '蛊虫与疫毒合一，化为能自行寻脉的疫灵。'
    },

    // ===== 症状（根：邪热蒸腾） =====
    {
      id: 'xiere', name: '邪热蒸腾', branch: 'symptom', tier: 1,
      costs: [8, 18],
      effects: { lethality: 0.03, severity: 0.08 },
      desc: '高热不退，病势显眼，宿主更易衰弱。'
    },
    {
      id: 'xuanluo', name: '玄络瘀毒', branch: 'symptom', tier: 2,
      costs: [12, 26],
      effects: { lethality: 0.05, deathMult: 0.15 },
      requires: { xiere: 1 },
      desc: '疫毒瘀阻玄络，病者日渐枯槁。'
    },
    {
      id: 'shigu', name: '蚀骨销魂', branch: 'symptom', tier: 3,
      costs: [22, 45],
      effects: { lethality: 0.07, severity: 0.1 },
      requires: { xuanluo: 1 },
      desc: '蚀骨蚀髓，令轻症转沉。'
    },
    {
      id: 'xuesha', name: '血煞攻心', branch: 'symptom', tier: 3,
      costs: [35, 70],
      effects: { lethality: 0.1, severity: 0.1 },
      requires: { xuanluo: 2 },
      desc: '疫化血煞直攻心脉，凶险非常。'
    },
    {
      id: 'wuxiang', name: '无相潜毒', branch: 'symptom', tier: 2,
      costs: [14, 32],
      effects: { infectivity: 0.08, severity: -0.12 },
      requires: { xiere: 2 },
      excludes: ['lieyi'],
      desc: '潜行无相，病者外表如常，便于隐匿扩散，但不易引起重视。'
    },
    {
      id: 'lieyi', name: '烈疫燎原', branch: 'symptom', tier: 2,
      costs: [16, 36],
      effects: { severity: 0.2, infectivity: 0.04, lethality: 0.04 },
      requires: { xiere: 2 },
      excludes: ['wuxiang'],
      desc: '病势凶猛如野火，声势浩大，却也更易被察觉。'
    },
    {
      id: 'mengyan', name: '梦魇蚀神', branch: 'symptom', tier: 3,
      costs: [20, 44],
      effects: { severity: 0.12, recoveryMult: -0.1 },
      requires: { yifen: 1 },
      desc: '夜夜梦魇，神魂受损，病者久染难愈。'
    },
    {
      id: 'yuanpo', name: '怨魄缠身', branch: 'symptom', tier: 4,
      costs: [48],
      effects: { lethality: 0.12, deathMult: 0.2 },
      requires: { mengyan: 1 },
      desc: '怨魄附于疫毒，缠身不去，药石难医。'
    },
    {
      id: 'wensha', name: '瘟煞化形', branch: 'symptom', tier: 5,
      costs: [90],
      effects: { lethality: 0.15, severity: 0.15, deathMult: 0.2 },
      requires: { xuesha: 2, yuanpo: 1 },
      desc: '瘟疫凝结成煞，化为真正的天灾。'
    },
    {
      id: 'yifen', name: '疫氛外溢', branch: 'symptom', tier: 2,
      costs: [12, 26],
      effects: { severity: 0.06, infectivity: 0.02 },
      requires: { xiere: 1 },
      desc: '病者散发疫氛，旁人避之不及，却也给疫毒更多可乘之机。'
    },

    // ===== 能力（根：移经换脉） =====
    {
      id: 'yijing', name: '移经换脉', branch: 'ability', tier: 1,
      costs: [12, 28],
      effects: { infectivity: 0.05, dnaMult: 0.1 },
      desc: '疫毒自行改换经脉，更易适应新的宿主。'
    },
    {
      id: 'shiyuan', name: '噬元秘术', branch: 'ability', tier: 2,
      costs: [18, 38],
      effects: { dnaMult: 0.25 },
      requires: { yijing: 1 },
      desc: '吞噬宿主元气反哺疫种，获得更多进化资粮。'
    },
    {
      id: 'xuanbing', name: '玄冰蛰伏', branch: 'ability', tier: 2,
      costs: [16, 34],
      effects: { recoveryMult: -0.1 },
      requires: { yijing: 1 },
      desc: '沉入玄冰般的蛰伏状态，宿主更长时间不会自愈。'
    },
    {
      id: 'yinyang', name: '阴阳倒悬', branch: 'ability', tier: 2,
      costs: [30],
      effects: { infectivity: 0.1, climate: { cold: 0.15, hot: 0.15 } },
      requires: { yijing: 1 },
      desc: '颠倒寒热阴阳，无论酷寒炎暑皆可存续。'
    },
    {
      id: 'fulu', name: '符箓避世', branch: 'ability', tier: 3,
      costs: [15, 32],
      effects: { recoveryMult: -0.06, severity: -0.05, cureSlow: 0.08 },
      requires: { xuanbing: 1 },
      desc: '以符箓遮掩疫气，病势隐晦，不易被察觉，联军也更难找到研究头绪，但恢复也更慢。'
    },
    {
      id: 'danlu', name: '丹炉淬毒', branch: 'ability', tier: 3,
      costs: [22, 46],
      effects: { lethality: 0.06, deathMult: 0.15 },
      requires: { shiyuan: 1 },
      excludes: ['fenhun'],
      desc: '借丹炉之火反复淬炼，药性更烈、更难化解。'
    },
    {
      id: 'fenhun', name: '分魂化影', branch: 'ability', tier: 3,
      costs: [60],
      effects: { infectivity: 0.18, lethality: -0.04 },
      requires: { yinyang: 1 },
      excludes: ['danlu'],
      desc: '疫种分魂化影，传播力大涨，凶烈之性反而收敛。'
    },
    {
      id: 'huoxin', name: '惑心迷障', branch: 'ability', tier: 4,
      costs: [42],
      effects: { landSpreadMult: 0.25, airSpreadMult: 0.25, seaSpreadMult: 0.25, cureSlow: 0.12 },
      requires: { fulu: 1 },
      desc: '疫气惑人心智，三路传播皆如入无人之境，联军的研究也屡受干扰。'
    },
    {
      id: 'taichu', name: '太初疫源', branch: 'ability', tier: 3,
      costs: [100],
      effects: { infectivity: 0.15, lethality: 0.08, dnaMult: 0.2, recoveryMult: -0.1, cureSlow: 0.2, waning: 0.006 },
      requires: { yijing: 2, shiyuan: 2 },
      desc: '溯源太初，疫种返本归元，成为一切瘟疫的源头：康复者免疫渐消、药石难寻其解。'
    }
  ];

  var byId = {};
  for (var i = 0; i < UPGRADES.length; i++) byId[UPGRADES[i].id] = UPGRADES[i];

  return { BRANCHES: BRANCHES, UPGRADES: UPGRADES, byId: byId };
});
