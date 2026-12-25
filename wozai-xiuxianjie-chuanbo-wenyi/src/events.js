// 随机事件数据（原创古代修仙设定）
// tone 从玩家（疫种）视角：boon 助长瘟疫 / bane 遏制瘟疫
// effects 为临时修正键（与 upgrades.js 同口径），duration 为持续天数
// instant 为立即结算：dna / awareness / cureProgress / seedCases
// news 可用 {region} 占位，由引擎替换为具体地区名
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EventData = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EVENTS = [
    {
      id: 'shanglu', name: '商路云集', tone: 'boon', weight: 5, minDay: 8,
      effects: { airSpreadMult: 0.35, seaSpreadMult: 0.35 }, duration: 14,
      desc: '海陆商路骤忙，空运与海运传播概率上升。',
      news: '四海商路云集，舟车往来如织，疫气也随之远行。'
    },
    {
      id: 'zousi', name: '边境走私', tone: 'boon', weight: 6, minDay: 12,
      requires: function (s, info) { return info.infectedRegions >= 1 && info.uninfected > 0 && info.openFrontier; },
      instant: { seedCases: { min: 4, max: 12 } },
      desc: '商队绕过关卡，在未设防的地区播下新的疫种。',
      news: '商队私下穿越封锁线，把疫气带入了{region}。'
    },
    {
      id: 'yaoyan', name: '谣言四起', tone: 'boon', weight: 5, minDay: 10,
      requires: function (s, info) { return info.awareness >= 8; },
      instant: { awareness: -8 },
      desc: '流言遮人耳目，全球警觉下降 8 点。',
      news: '市井谣言四起，各地对疫情的警觉稍有松懈。'
    },
    {
      id: 'zhangqi', name: '瘴气弥漫', tone: 'boon', weight: 5, minDay: 10,
      effects: { infectivity: 0.08 }, duration: 12,
      desc: '疫毒借瘴气活跃，12 天内传染性上升。',
      news: '山川瘴气弥漫，疫氛借势越发活跃。'
    },
    {
      id: 'zhenji', name: '义诊周', tone: 'bane', weight: 6, minDay: 15,
      requires: function (s, info) { return info.infectedRegions >= 2; },
      effects: { recoveryMult: 0.12 }, duration: 18,
      desc: '名医义诊广施汤药，18 天内康复率上升。',
      news: '各地名医设棚义诊、广施汤药，康复者日渐增多。'
    },
    {
      id: 'yuanhang', name: '远航船队', tone: 'boon', weight: 4, minDay: 15,
      effects: { seaSpreadMult: 0.5 }, duration: 14,
      desc: '船队频繁往来，14 天内海运传播概率上升。',
      news: '远航船队扬帆诸岛，海上疫路随之大开。'
    },
    {
      id: 'wuyi', name: '巫医觐见', tone: 'boon', weight: 5, minDay: 20,
      instant: { dna: 25 },
      desc: '巫医献上秘法，立即获得 25 点 DNA。',
      news: '云游巫医觐见献上秘传疫法，为疫种增添资粮。'
    },
    {
      id: 'kangyao', name: '抗药菌种', tone: 'boon', weight: 5, minDay: 25,
      requires: function (s, info) { return info.infectedRegions >= 3; },
      effects: { deathMult: 0.15, lethality: 0.03 }, duration: 18,
      desc: '疫毒变异产生抗药性，18 天内死亡率与致死性上升。',
      news: '染疫者体内疫毒变异，旧方渐渐失效。'
    },
    {
      id: 'ruixue', name: '瑞雪普降', tone: 'bane', weight: 4, minDay: 25,
      effects: { infectivity: -0.06 }, duration: 10,
      desc: '瑞雪压疫，10 天内传染性下降。',
      news: '一场瑞雪覆盖诸域，疫气一时受抑。'
    },
    {
      id: 'xingxiang', name: '星象示警', tone: 'bane', weight: 4, minDay: 20,
      requires: function (s, info) { return info.awareness >= 15; },
      instant: { awareness: 9 },
      desc: '星象示警、人心震动，全球警觉上升 9 点。',
      news: '司天监夜观星象，示警天下大疫将至。'
    },
    {
      id: 'gufang', name: '古方流传', tone: 'bane', weight: 4, minDay: 30,
      requires: function (s, info) { return info.infectedRegions >= 3; },
      effects: { recoveryMult: 0.08 }, duration: 15,
      desc: '前朝古方重见天日，15 天内康复率上升。',
      news: '前朝古方重见天日，病者多了一线生机。'
    },
    {
      id: 'huabian', name: '疫民哗变', tone: 'bane', weight: 4, minDay: 30,
      requires: function (s, info) { return info.infectedRegions >= 3; },
      instant: { awareness: 8 },
      desc: '疫区人心浮动，全球警觉上升 8 点。',
      news: '疫区人心惶惶，各地官府加紧戒备。'
    },
    {
      id: 'yimiao', name: '疫苗曙光', tone: 'bane', weight: 4, minDay: 45,
      requires: function (s, info) { return info.cureStarted && info.cureProgress < 95; },
      instant: { cureProgress: 6 },
      desc: '研究取得突破，解药进度立即推进 6%。',
      news: '联合丹阁传出捷报，解药方剂初现曙光。'
    },
    {
      id: 'danfang', name: '丹阁焚毁', tone: 'boon', weight: 4, minDay: 50,
      requires: function (s, info) { return info.cureStarted && info.cureProgress > 5 && info.cureProgress < 95; },
      instant: { cureProgress: -7 },
      desc: '研究遭受重创，解药进度倒退 7%。',
      news: '联合丹阁意外失火，多年积累的药方付之一炬。'
    },
    {
      id: 'jisi', name: '祭瘟大典', tone: 'boon', weight: 4, minDay: 50,
      requires: function (s, info) { return info.cureStarted; },
      effects: { cureSlow: 0.15 }, duration: 14,
      desc: '民间祭瘟、联军人心浮动，14 天内解药研究放缓。',
      news: '民间举行祭瘟大典，联军人心浮动，研究进度放缓。'
    }
  ];

  var byId = {};
  for (var i = 0; i < EVENTS.length; i++) byId[EVENTS[i].id] = EVENTS[i];

  return { EVENTS: EVENTS, byId: byId };
});
