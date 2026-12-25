// §5.8A2 灵气体系 · 商店货品与仓库数据（数据驱动，可自由增删改商品；引擎/界面按字段读取）
// 新增一件商品：在 SHOP_ITEMS 里追加对象，类型（effect.type）用现有三类之一即可自动接入：
//   boonWaiveMax  每层令「机缘放弃机会上限」+ value（开局写入 state.boonWaiveMax）
//   startDna      每层令开局 DNA + value
//   dnaMult       每层令局内 DNA 获取 + value（与局内升级乘区独立叠加）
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

  // 汇总已装备的永久加成，供引擎在新开对局时写入 state
  function computeBonuses(meta) {
    var bonuses = { boonWaiveMax: 0, startDna: 0, dnaMult: 0 };
    if (!meta || !meta.owned) return bonuses;
    for (var id in meta.owned) {
      if (!Object.prototype.hasOwnProperty.call(meta.owned, id)) continue;
      var item = byId[id];
      if (!item || !item.effect) continue;
      var lv = getLevel(meta, id);
      if (lv <= 0 || !isEquipped(meta, id)) continue;
      if (item.effect.type === 'boonWaiveMax') bonuses.boonWaiveMax += item.effect.value * lv;
      else if (item.effect.type === 'startDna') bonuses.startDna += item.effect.value * lv;
      else if (item.effect.type === 'dnaMult') bonuses.dnaMult += item.effect.value * lv;
    }
    return bonuses;
  }

  function summarizeBonuses(bonuses) {
    var parts = [];
    if (!bonuses) return '';
    if (bonuses.boonWaiveMax) parts.push('机缘放弃上限 +' + bonuses.boonWaiveMax);
    if (bonuses.startDna) parts.push('开局 DNA +' + bonuses.startDna);
    if (bonuses.dnaMult) parts.push('DNA 获取 +' + Math.round(bonuses.dnaMult * 100) + '%');
    return parts.join(' · ');
  }

  return {
    META_VERSION: META_VERSION,
    STORAGE_KEY: STORAGE_KEY,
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
