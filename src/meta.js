// §5.8A2 灵气体系 · 商店货品与仓库数据（数据驱动，可自由增删改商品；引擎/界面按字段读取）
// 新增一件商品：在 SHOP_ITEMS 里追加对象，类型（effect.type）用以下七类之一即可自动接入：
//   boonWaiveMax  每层令「机缘放弃机会上限」+ value（开局写入 state.boonWaiveMax）
//   boonStashMax  每层令「机缘暂存队列上限」+ value（开局写入 state.boonStashMax = STASH_MAX + Σ）
//   boonRerollPlus 每层令「三选一每张卡刷新次数」+ value（开局写入 state.boonRerollBonus）
//   startDna      每层令开局 DNA + value
//   dnaMult       每层令局内 DNA 获取 + value（开局写入 state.metaDnaMult）
//   qiGainMult    每层令终局对局结算灵气 ×(1 + value)（首通 +25 不乘）
//   modifier      除 type 外直接携带修饰键（白名单见 MODIFIER_KEYS），每层按倍率累加进 state.metaModifiers
// 其它字段：
//   category  'passive'（永久被动，可装备/卸下）| 'consumable'（消耗道具，预留）| 'unlock'（解锁）| 'cosmetic'（外观）| 'boon'（机缘扩容）
//   rarity    'fan' | 'ling' | 'xian'
//   art       图案键（图案定义在 src/main.js 的 BOON_ART）
//   prices    逐层价格数组（灵气），长度即最大层数；空数组/缺省表示不可购买
//   stackable 是否可叠层（默认 true；false 时只有一层）
// 持久化记录（localStorage 键 pandemic-web-meta）：
//   { v: 1, qi, owned: { itemId: level }, equipped: { itemId: bool }, firstWins: { easy|normal|hard: bool }, wins, runs }
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MetaData = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var META_VERSION = 1;
  var STORAGE_KEY = 'pandemic-web-meta';

  var ITEM_CATEGORIES = {
    passive: '永久被动',
    consumable: '消耗道具',
    unlock: '解锁',
    cosmetic: '外观',
    boon: '机缘扩容'
  };

  // 与引擎 emptyModifiers / addEffects 对齐的修饰键白名单（modifier 类商品只允许携带这些键）
  var MODIFIER_KEYS = [
    'infectivity', 'severity', 'lethality', 'recoveryMult', 'deathMult',
    'landSpreadMult', 'airSpreadMult', 'seaSpreadMult', 'dnaMult', 'envFlat',
    'wealthBonus', 'cureSlow', 'waning', 'cultivationSlow'
  ];

  var SHOP_ITEMS = [
    {
      id: 'boon_waive', name: '机缘·放弃机会上限 +1', category: 'boon', rarity: 'xian', art: 'scroll',
      desc: '每局可放弃机缘的次数上限 +1。开局时生效，可叠层。',
      prices: [40, 70, 110], effect: { type: 'boonWaiveMax', value: 1 }, tags: ['机缘']
    },
    {
      id: 'start_dna', name: '开局灵蕴', category: 'passive', rarity: 'ling', art: 'dew',
      desc: '每次开局额外获得 5 点 DNA，于零号疫区落定前即已生效。',
      prices: [50, 90], effect: { type: 'startDna', value: 5 }, tags: ['资源']
    },
    {
      id: 'dna_gain', name: '聚灵纹阵', category: 'passive', rarity: 'ling', art: 'array',
      desc: '局内 DNA 获取 +8%，与局内三系升级的 DNA 加成相乘叠加。',
      prices: [60, 110], effect: { type: 'dnaMult', value: 0.08 }, tags: ['资源']
    },
    {
      id: 'qi_harvest', name: '聚灵玉壶', category: 'passive', rarity: 'ling', art: 'gourd',
      desc: '以玉壶收纳天地残灵，终局对局结算灵气 +8%（首通奖励不另乘）。',
      prices: [60, 100, 150], effect: { type: 'qiGainMult', value: 0.08 }, tags: ['资源']
    },
    {
      id: 'plague_core', name: '疫核初凝', category: 'passive', rarity: 'ling', art: 'orb',
      desc: '疫核在丹田初凝，瘟疫传染之性随之微增。局内传染性 +3%。',
      prices: [70, 130], effect: { type: 'modifier', infectivity: 0.03 }, tags: ['传染']
    },
    {
      id: 'gold_rot', name: '金玉蚀', category: 'passive', rarity: 'fan', art: 'star',
      desc: '金玉流光反助疫气浸染，富庶地区传播修正 +0.02。',
      prices: [45, 80], effect: { type: 'modifier', wealthBonus: 0.02 }, tags: ['传播']
    },
    {
      id: 'bone_rot', name: '蚀骨毒瘴', category: 'passive', rarity: 'fan', art: 'mist',
      desc: '毒瘴蚀骨入髓，局内致死性 +2%。',
      prices: [50, 90], effect: { type: 'modifier', lethality: 0.02 }, tags: ['致死']
    },
    {
      id: 'mud_dan', name: '蒙蔽丹心', category: 'passive', rarity: 'ling', art: 'moon',
      desc: '丹心蒙尘，联合丹阁炼制解药的进度 −5%。',
      prices: [65, 120], effect: { type: 'modifier', cureSlow: 0.05 }, tags: ['反制']
    },
    {
      id: 'still_vein', name: '静滞灵脉', category: 'passive', rarity: 'ling', art: 'river',
      desc: '灵脉滞涩，修士修行速度 −6%。',
      prices: [60, 110], effect: { type: 'modifier', cultivationSlow: 0.06 }, tags: ['反制']
    },
    {
      id: 'boon_stash', name: '机缘·暂存上限 +1', category: 'boon', rarity: 'ling', art: 'scroll',
      desc: '每局机缘暂存队列上限 +1（基础 3）。',
      prices: [50, 90], effect: { type: 'boonStashMax', value: 1 }, tags: ['机缘']
    },
    {
      id: 'boon_reroll', name: '机缘·再择之机', category: 'boon', rarity: 'xian', art: 'scroll',
      desc: '每次三选一，每张卡可额外多刷新 1 次。',
      prices: [120], effect: { type: 'boonRerollPlus', value: 1 }, tags: ['机缘']
    },
    {
      id: 'wither_spring', name: '枯荣逆流', category: 'passive', rarity: 'xian', art: 'tide',
      desc: '枯荣倒转，已愈者每日缓慢回流易感（免疫逃逸 +0.4%/日）。',
      prices: [140], effect: { type: 'modifier', waning: 0.004 }, tags: ['免疫逃逸']
    }
  ];

  var byId = {};
  for (var i = 0; i < SHOP_ITEMS.length; i++) byId[SHOP_ITEMS[i].id] = SHOP_ITEMS[i];

  function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }

  function defaultMeta() {
    return { v: META_VERSION, qi: 0, owned: {}, equipped: {}, firstWins: {}, wins: 0, runs: 0 };
  }

  // 读入任意来源的对象并清洗为合法记录；字段缺失/非法按默认值兜底
  function sanitize(raw) {
    var m = defaultMeta();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return m;
    if (typeof raw.qi === 'number' && isFinite(raw.qi) && raw.qi >= 0) m.qi = Math.floor(raw.qi);
    if (isInt(raw.wins) && raw.wins >= 0) m.wins = raw.wins;
    if (isInt(raw.runs) && raw.runs >= 0) m.runs = raw.runs;
    if (raw.owned && typeof raw.owned === 'object' && !Array.isArray(raw.owned)) {
      for (var id in byId) {
        if (!Object.prototype.hasOwnProperty.call(byId, id)) continue;
        var maxLv = byId[id].prices.length;
        var lv = raw.owned[id];
        if (isInt(lv) && lv > 0) m.owned[id] = Math.min(lv, maxLv);
      }
    }
    if (raw.equipped && typeof raw.equipped === 'object' && !Array.isArray(raw.equipped)) {
      for (var eid in m.owned) {
        if (typeof raw.equipped[eid] === 'boolean') m.equipped[eid] = raw.equipped[eid];
        else m.equipped[eid] = true;
      }
    } else {
      for (var oid in m.owned) m.equipped[oid] = true;
    }
    if (raw.firstWins && typeof raw.firstWins === 'object' && !Array.isArray(raw.firstWins)) {
      var diffs = ['easy', 'normal', 'hard'];
      for (var d = 0; d < diffs.length; d++) {
        if (raw.firstWins[diffs[d]] === true) m.firstWins[diffs[d]] = true;
      }
    }
    return m;
  }

  function getItem(id) { return byId[id] || null; }

  function getLevel(meta, id) {
    if (!meta || !meta.owned) return 0;
    var lv = meta.owned[id];
    return isInt(lv) && lv > 0 ? lv : 0;
  }

  function maxLevel(id) {
    var item = byId[id];
    return item ? item.prices.length : 0;
  }

  function nextPrice(meta, id) {
    var item = byId[id];
    if (!item) return null;
    var lv = getLevel(meta, id);
    if (lv >= item.prices.length) return null;
    return item.prices[lv];
  }

  function isEquipped(meta, id) {
    if (getLevel(meta, id) <= 0) return false;
    if (!meta.equipped) return true;
    return meta.equipped[id] !== false;
  }

  function canBuy(meta, id) {
    var item = byId[id];
    if (!item) return { ok: false, reason: 'unknown', message: '未知商品' };
    var lv = getLevel(meta, id);
    if (lv >= item.prices.length) return { ok: false, reason: 'maxed', message: '已兑换至上限' };
    var price = item.prices[lv];
    if (meta.qi < price) return { ok: false, reason: 'qi', message: '灵气不足', price: price };
    return { ok: true, reason: '', price: price, nextLevel: lv + 1 };
  }

  function buy(meta, id) {
    var check = canBuy(meta, id);
    if (!check.ok) return check;
    meta.qi -= check.price;
    meta.owned[id] = check.nextLevel;
    meta.equipped[id] = true;
    return { ok: true, price: check.price, level: check.nextLevel };
  }

  function setEquipped(meta, id, on) {
    if (getLevel(meta, id) <= 0) return false;
    meta.equipped[id] = !!on;
    return true;
  }

  function emptyBonusModifiers() {
    var out = {};
    for (var i = 0; i < MODIFIER_KEYS.length; i++) out[MODIFIER_KEYS[i]] = 0;
    return out;
  }

  // 汇总已装备的永久加成，供引擎在新开对局时写入 state
  function computeBonuses(meta) {
    var bonuses = {
      boonWaiveMax: 0, startDna: 0, dnaMult: 0,
      qiGainMult: 0, boonStashMax: 0, boonRerollPlus: 0,
      modifiers: emptyBonusModifiers()
    };
    if (!meta || !meta.owned) return bonuses;
    for (var id in meta.owned) {
      if (!Object.prototype.hasOwnProperty.call(meta.owned, id)) continue;
      var item = byId[id];
      if (!item || !item.effect) continue;
      var lv = getLevel(meta, id);
      if (lv <= 0 || !isEquipped(meta, id)) continue;
      var fx = item.effect;
      if (fx.type === 'boonWaiveMax') bonuses.boonWaiveMax += fx.value * lv;
      else if (fx.type === 'startDna') bonuses.startDna += fx.value * lv;
      else if (fx.type === 'dnaMult') bonuses.dnaMult += fx.value * lv;
      else if (fx.type === 'qiGainMult') bonuses.qiGainMult += fx.value * lv;
      else if (fx.type === 'boonStashMax') bonuses.boonStashMax += fx.value * lv;
      else if (fx.type === 'boonRerollPlus') bonuses.boonRerollPlus += fx.value * lv;
      else if (fx.type === 'modifier') {
        for (var k = 0; k < MODIFIER_KEYS.length; k++) {
          var key = MODIFIER_KEYS[k];
          if (typeof fx[key] === 'number' && isFinite(fx[key])) bonuses.modifiers[key] += fx[key] * lv;
        }
      }
    }
    return bonuses;
  }

  function summarizeBonuses(bonuses) {
    var parts = [];
    if (!bonuses) return '';
    if (bonuses.boonWaiveMax) parts.push('机缘放弃上限 +' + bonuses.boonWaiveMax);
    if (bonuses.boonStashMax) parts.push('机缘暂存上限 +' + bonuses.boonStashMax);
    if (bonuses.boonRerollPlus) parts.push('机缘每卡刷新 +' + bonuses.boonRerollPlus);
    if (bonuses.startDna) parts.push('开局 DNA +' + bonuses.startDna);
    if (bonuses.dnaMult) parts.push('DNA 获取 +' + Math.round(bonuses.dnaMult * 100) + '%');
    if (bonuses.qiGainMult) parts.push('结算灵气 +' + Math.round(bonuses.qiGainMult * 100) + '%');
    var mods = bonuses.modifiers;
    if (mods) {
      function pc(v) { return (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'; }
      function fx2(v) { return (v >= 0 ? '+' : '') + Math.round(v * 1000) / 1000; }
      if (mods.infectivity) parts.push('传染性 ' + pc(mods.infectivity));
      if (mods.severity) parts.push('严重性 ' + pc(mods.severity));
      if (mods.lethality) parts.push('致死性 ' + pc(mods.lethality));
      if (mods.recoveryMult) parts.push('康复率 ' + pc(mods.recoveryMult));
      if (mods.deathMult) parts.push('死亡率 ' + pc(mods.deathMult));
      if (mods.landSpreadMult) parts.push('陆路传播 ' + pc(mods.landSpreadMult));
      if (mods.airSpreadMult) parts.push('空运传播 ' + pc(mods.airSpreadMult));
      if (mods.seaSpreadMult) parts.push('海运传播 ' + pc(mods.seaSpreadMult));
      if (mods.dnaMult) parts.push('DNA 获取 ' + pc(mods.dnaMult));
      if (mods.envFlat) parts.push('环境传播 ' + fx2(mods.envFlat));
      if (mods.wealthBonus) parts.push('富庶地区传播 ' + fx2(mods.wealthBonus));
      if (mods.cureSlow) parts.push('解药推进 ' + (mods.cureSlow > 0 ? '-' : '+') + Math.round(Math.abs(mods.cureSlow) * 100) + '%');
      if (mods.waning) parts.push('免疫逃逸 ' + fx2(mods.waning) + '/日');
      if (mods.cultivationSlow) parts.push('修士修行速度 ' + (mods.cultivationSlow > 0 ? '-' : '+') + Math.round(Math.abs(mods.cultivationSlow) * 100) + '%');
    }
    return parts.join(' · ');
  }

  return {
    META_VERSION: META_VERSION,
    STORAGE_KEY: STORAGE_KEY,
    MODIFIER_KEYS: MODIFIER_KEYS,
    ITEM_CATEGORIES: ITEM_CATEGORIES,
    SHOP_ITEMS: SHOP_ITEMS,
    byId: byId,
    defaultMeta: defaultMeta,
    sanitize: sanitize,
    getItem: getItem,
    getLevel: getLevel,
    maxLevel: maxLevel,
    nextPrice: nextPrice,
    isEquipped: isEquipped,
    canBuy: canBuy,
    buy: buy,
    setEquipped: setEquipped,
    computeBonuses: computeBonuses,
    summarizeBonuses: summarizeBonuses
  };
});
