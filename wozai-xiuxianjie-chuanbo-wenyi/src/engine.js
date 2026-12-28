// 纯逻辑模拟引擎（无 DOM 依赖，可在浏览器与 Node 中运行）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./data.js'), require('./upgrades.js'), require('./events.js'), require('./boons.js'), require('./meta.js'));
  else root.Engine = factory(root.WorldData, root.UpgradeData, root.EventData, root.BoonData, root.MetaData);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (WorldData, UpgradeData, EventData, BoonData, MetaData) {
  'use strict';

  // ---- 数值常量（全部原创，后续平衡再调）----
  var BASE_BETA = 0.55;          // 基准传播率
  var BASE_RECOVERY = 0.11;      // 基准康复率
  var BASE_DEATH = 0.09;         // 基准死亡率系数
  var DNA_PER_CASE = 2e-6;       // 旧版每新增 1 例感染的 DNA 收入（v7 起改用下方分段曲线，仅导出兼容保留）
  var DNA_TRICKLE_BASE = 0.15;   // DNA 保底滴流：每日基础值（不依赖新增病例，前期每数日可见 +1）
  var DNA_TRICKLE_DAY = 0.005;   // DNA 保底滴流随天数增长
  var DNA_TRICKLE_CAP = 1.2;     // DNA 保底滴流上限
  var DNA_CASE_MAX = 4.5;        // 新增病例带来的 DNA 日上限（边际递减）
  var DNA_CASE_HALF = 350000;    // 半饱和新增病例数（达此值时拿到上限的一半）
  var START_DNA = 15;            // 开局 DNA
  var START_INFECTED = 10;
  var SEED_MIN = 2;              // 跨地区播散时的最少输入病例
  var SEED_MAX = 6;
  var BASE_ATTRIBUTES = { infectivity: 0.45, severity: 0.30, lethality: 0.10 };

  // M3：防疫等级、全球警觉与解药竞赛
  var PROTECTION_BETA_REDUCTION = 0.12; // 每级防疫降低本地传播率 12%
  var PROTECTION_BASE = 18;             // 一级警戒（关闭空运）基础门槛
  var PROTECTION_HEALTH_GAP = 24;       // 医疗越弱，门槛越高（0~24）
  var PROTECTION_STEP = 22;             // 每升一级防疫的门槛间隔
  var AWARENESS_PROTECTION_WEIGHT = 0.45; // 全球警觉对地区防疫压力的贡献上限（100 警觉 → 45 压力，不足以单独升到 2/3 级）
  var LOCAL_PRESSURE_MULT = 600;        // 本地感染/死亡对封锁压力的贡献
  var AWARENESS_TARGET_I = 900;         // 在感人群比例 -> 警觉目标
  var AWARENESS_TARGET_D = 4500;        // 累计死亡比例 -> 警觉目标
  var AWARENESS_APPROACH = 0.035;       // 每日向目标警觉靠拢的比例
  var CURE_START_AWARENESS = 20;        // 警觉达到该值启动联合解药研究
  var CURE_WAKE_I_RATIO = 0.003;        // 现存感染率（占全球人口）达到该值，疫情再难遮掩，联合解药被迫启动
  var CURE_WAKE_D_RATIO = 0.001;        // 或病亡率（占全球人口）达到该值，同样触发启动
  var CURE_BASE_RATE = 2.0;             // 解药基础日进度（百分点/天）
  var SAVE_VERSION = 7;                 // 存档格式版本（v2 含修士、v3 含机缘、v4 含商品扩展、v5 含天庭九重天与地府十殿、v6 含逐境界异象记录、v7 含网状技能树完整前置）
  var LEGACY_SAVE_VERSION = 1;          // 可兼容载入的最旧存档版本
  var LEGACY_SAVE_VERSIONS = [1, 2, 3, 4, 5, 6]; // 所有可兼容载入的旧版存档版本

  // §5.8A2 商品扩展：modifier 类商品可写入的修饰键白名单（与 meta.js 的 MODIFIER_KEYS 一致）
  var META_MODIFIER_KEYS = [
    'infectivity', 'severity', 'lethality', 'recoveryMult', 'deathMult',
    'landSpreadMult', 'airSpreadMult', 'seaSpreadMult', 'dnaMult', 'envFlat',
    'wealthBonus', 'cureSlow', 'waning', 'cultivationSlow'
  ];

  // §5.8C：机缘三选一（常量取自 BoonData，保持单一数据源）
  var BOON_MILESTONES = (BoonData && BoonData.MILESTONES) ? BoonData.MILESTONES.slice() : [1, 5, 10, 15, 20, 25, 30, 35];
  var BOON_OPTION_COUNT = (BoonData && BoonData.OPTION_COUNT) ? BoonData.OPTION_COUNT : 3;
  var BOON_REROLLS = (BoonData && BoonData.REROLLS_PER_OPTION) ? BoonData.REROLLS_PER_OPTION : 1;
  var BOON_STASH_MAX = (BoonData && BoonData.STASH_MAX) ? BoonData.STASH_MAX : 3;
  var BOON_WAIVE_BASE = (BoonData && BoonData.WAIVE_BASE) ? BoonData.WAIVE_BASE : 2;
  var BOON_COOLDOWN_DAYS = 15;          // 两次机缘临身的最小间隔（天）；期间达成的里程碑合并到下一次

  // §5.8A2 灵气结算（初版公式，可调）：结局 + 曾染疫地区数 + 剩余天数 + 难度 + 首胜成就
  var QI_SETTLE = {
    winBase: 50, winPerRegion: 2, winDayRate: 0.04,
    lossBase: 8, lossPerRegion: 1, lossFactor: 0.35,
    diffMult: { easy: 0.7, normal: 1.0, hard: 1.4 },
    firstWinBonus: 25
  };

  // M4：难度、随机事件、新闻与结局
  var MAX_DAYS = 1000;                  // 超出时限（天）
  var WIN_DEATH_RATIO = 0.25;           // 进入三界抉择的病亡率门槛（与累计感染率门槛二选一；旧版曾用于直接判肃清）
  var CHOICE_CUM_RATIO = 0.5;           // 进入三界抉择的累计感染率门槛（累计新增感染 / 全球人口）
  var EVENT_START_DAY = 8;              // 最早可能出现随机事件的天数
  var EVENT_CHANCE = 0.045;             // 冷却结束后每日触发概率
  var EVENT_COOLDOWN = 10;              // 两次事件的最小间隔天数
  var NEWS_CAP = 120;                   // 新闻保留条数上限
  var EVENT_LOG_CAP = 80;               // 事件记录保留条数上限
  var EXTINCT_THRESHOLD = 0.5;          // 全球活跃病例低于此值视为传播断绝

  // §5.8B：三界推进阶段（mortal 人界 → choice 抉择 → heaven 天庭 / underworld 地府）
  var PHASES = ['mortal', 'choice', 'heaven', 'underworld'];

  var DIFFICULTIES = {
    easy:   { id: 'easy',   name: '简单', startDna: 25, dnaGain: 1.25, awarenessMult: 0.85, cureMult: 0.8,  cultivationMult: 0.8 },
    normal: { id: 'normal', name: '普通', startDna: 15, dnaGain: 1.0,  awarenessMult: 1.0,  cureMult: 1.0,  cultivationMult: 1.0 },
    hard:   { id: 'hard',   name: '困难', startDna: 10, dnaGain: 0.9,  awarenessMult: 1.05, cureMult: 1.05, cultivationMult: 1.2 }
  };

  // §5.8A3：修士修行体系（境界链 index 0..10；以下数值为待平衡标定草案）
  var REALMS = [
    { id: 'none', name: '无', label: '无（凡人）' },
    { id: 'qi', name: '练气' },
    { id: 'foundation', name: '筑基' },
    { id: 'core', name: '金丹' },
    { id: 'nascent', name: '元婴' },
    { id: 'spirit', name: '化神' },
    { id: 'void', name: '炼虚' },
    { id: 'unity', name: '合体' },
    { id: 'mahayana', name: '大乘' },
    { id: 'tribulation', name: '渡劫' },
    { id: 'hedao', name: '合道' }
  ];
  var REALM_SUSCEPTIBILITY = [1.0, 0.95, 0.88, 0.78, 0.65, 0.50, 0.36, 0.24, 0.14, 0.06, 0];
  // index r：境界 r 晋入 r+1 所需的修为阈值（合道无下一境，记 0）
  var CULTIVATION_THRESHOLDS = [0, 900, 540, 3600, 300, 180, 160, 150, 140, 130, 0];
  var VEIN_COEFF = [0, 0.80, 0.95, 1.10, 1.30, 1.55]; // 灵脉等级 L1..L5
  var CULTIVATION_INITIAL_COUNTS = [0, 1200, 240, 48, 3, 0, 0, 0, 0, 0, 0];
  var OMEN_START_REALM = 4; // 元婴：首次晋入元婴及以上每个境界各触发一次天象异象
  var HEDAO_REALM = 10;    // 合道：立即终局失败
  function omenTitleFor(realm) {
    if (realm < OMEN_START_REALM || realm > HEDAO_REALM) return '';
    if (realm === HEDAO_REALM) return '有修士渡劫功成，晋入合道！';
    return '有修士突破' + REALMS[realm - 1].name + '，晋入' + REALMS[realm].name + '！';
  }
  // §5.8A3 凡人入道（无 → 练气）：每日入道期望 λ = 凡人口 × p0 × 灵脉 × 环境 × 瘟疫压制 × 难度系数
  // p0 经 balance-sim 实测标定：2.0e-8 时普通难度整局约 2250 人（远超 300–800 目标），疫情到末期才铺开、压制起步晚，故降至 5.0e-9
  var CULTIVATION_ENTRY_P0 = 5.0e-9;
  var CULTIVATION_ENTRY_MAX = 2;   // 每地区每日新增上限

  // §5.8B B1/B2：天庭九重天与地府十殿规则常量（数值经 balance-sim 标定，详见 AGENTS.md §5.8B）
  var REALM_BETA_MULT = 2.2;            // 两界传播率相对人界基准的倍率
  var REALM_GAMMA_MULT = 0.55;          // 两界康复率倍率（仙体/鬼体恢复更快）
  var REALM_ALPHA_MULT = 0.12;          // 两界致死率倍率（仙躯鬼体耐死，避免高致死升级把流行压熄导致动摇/染疫判不了）
  var REALM_NEIGHBOR_CARRY = 0.85;      // 相邻节点感染力折算系数
  var REALM_SPREAD_DIFF = { easy: 0.85, normal: 1.0, hard: 1.10 };   // 两界传播难度乘区
  var REALM_PURGE_DIFF = { easy: 0.80, normal: 1.0, hard: 1.25 };    // 两界反制条难度乘区
  var REALM_STRIKE_INTERVAL = { easy: 15, normal: 12, hard: 9 };     // 天雷/缉疫间隔
  var REALM_BASE_DAYS = 300;            // 反制条基准天数（normal）
  var REALM_GATE_OPEN = 0.10;           // 天门/殿门开启阈值
  var REALM_GATE_CLOSE = 0.03;          // 天门/殿门重封阈值
  var REALM_STRIKE_REDUCE = 0.20;       // 天雷/缉疫减疫比例
  var REALM_STRIKE_SUPPRESS = 0.70;     // 天雷/缉疫后感染力抑制
  var REALM_STRIKE_DAYS = 6;            // 抑制持续天数
  var REALM_WIN_QI_MULT = { heaven_win: 2, underworld_win: 2 };      // 两界通关最终灵气整体翻倍
  var REALM_MAX_EXTRA_DAYS = 2000;      // 入两界后总天数上限放宽量（存档校验用）
  // 天庭九重天
  var HEAVEN_IMMORTAL_SUSCEPT = { zhen: 0.60, jin: 0.28, daluo: 0.15, daluoLocked: 0 };
  var HEAVEN_DAOSWAY_RATIO = 0.40;      // 大道动摇所需全庭感染率
  var HEAVEN_DAOSWAY_LAYERS = 15;       // 九重～二重共 15 宫全部曾染疫
  var HEAVEN_PRESSURE_LOCKED = 0.85;    // 未动摇时全庭感染力倍率
  var HEAVEN_PURGE_BONUS_LOCKED = 1.20; // 未动摇时周天净世速率加成
  var HEAVEN_INCENSE_PERIOD = 45;       // 香火断绝：每 45 日
  var HEAVEN_INCENSE_SUSCEPT = 1.06;
  var HEAVEN_INCENSE_SUSCEPT_CAP = 1.5;
  var HEAVEN_INCENSE_PURGE = 0.95;
  var HEAVEN_INCENSE_PURGE_FLOOR = 0.5;
  var HEAVEN_EYE_HOT_RATIO = 0.20;      // 阵眼宫感染率阈值
  var HEAVEN_EYE_SLOW_STEP = 0.12;      // 每座阵眼宫减速
  var HEAVEN_SEED = { palace: 'jieyin', cls: 'zhen', count: START_INFECTED };
  // 地府十殿
  var GHOST_SUSCEPT = { yanwang: 0.20, panguan: 0.38, yinchai: 0.58, guizu: 0.80 };
  var UNDERWORLD_LOTUS_HOT_RATIO = 0.20;
  var UNDERWORLD_LOTUS_HOT_HALLS = 3;
  var UNDERWORLD_LOTUS_SLOW_STEP = 0.12;
  var UNDERWORLD_LOTUS_SLOW_MAX = 4;
  var UNDERWORLD_ZHENHUN_FORCE = 0.98;  // 未染疫阎王每名：全府感染力 ×0.98^n
  var UNDERWORLD_ZHENHUN_LOTUS = 0.02;  // 未染疫阎王每名：莲花池速率 ×(1+0.02n)
  var UNDERWORLD_REORDER_RATIO = 0.20;  // 轮回台失序阈值
  var UNDERWORLD_REORDER_RATE = 0.005;  // 已愈回流易感比例/日
  var UNDERWORLD_SEED = { node: 'guimen', cls: 'guizu', count: START_INFECTED };

  var ENDINGS = {
    purge: {
      id: 'purge', status: 'won', label: '胜利', title: '全球肃清',
      text: '疫病席卷诸域，天下死伤枕藉，旧日秩序尽数倾覆。'
    },
    mortal_end: {
      id: 'mortal_end', status: 'won', label: '胜利', title: '人界独尊',
      text: '人界诸域尽染，疫气已成大势。你选择留驻人界，不再上行云阶、下探幽冥，此界从此独尊。'
    },
    cure: {
      id: 'cure', status: 'lost', label: '失败', title: '解药问世',
      text: '联合丹阁炼成解药，瘟疫终被扑灭。'
    },
    collapse: {
      id: 'collapse', status: 'lost', label: '失败', title: '传播断绝',
      text: '疫种未及蔓延便已断绝，零号疫区重归平静。'
    },
    timeout: {
      id: 'timeout', status: 'lost', label: '失败', title: '时限已至',
      text: '大劫迁延千日，天下疲敝，疫种终未成势。'
    },
    hedao: {
      id: 'hedao', status: 'lost', label: '失败', title: '合道镇疫',
      text: '有修士参透大道，晋入合道。灵潮倒卷，疫氛尽散，此界再无瘟疫容身之地。'
    },
    heaven_win: {
      id: 'heaven_win', status: 'won', label: '胜利', title: '大罗染劫',
      text: '大道动摇，天门尽启，疫气漫入大罗宫。昊天染劫，九霄云阶尽归疫氛。'
    },
    heaven_purge: {
      id: 'heaven_purge', status: 'lost', label: '失败', title: '周天荡疫',
      text: '周天星斗大阵重辉，天雷涤荡诸宫，疫气尽散于云海之间。'
    },
    underworld_win: {
      id: 'underworld_win', status: 'won', label: '胜利', title: '十殿蒙疫',
      text: '十殿阎王尽染疫气，幽冥无主，轮回台黯，地府尽归疫病统治。'
    },
    underworld_awaken: {
      id: 'underworld_awaken', status: 'lost', label: '失败', title: '地藏苏醒',
      text: '莲花池金莲绽放，地藏王睁目苏醒，无量佛光涤净幽冥疫氛。'
    }
  };

  // 航线流量系数：每日播散概率 = 来源地感染率 * 系数
  var TRAFFIC = {
    land: 25,
    air: 45,
    sea: 35
  };
  // 来源地已关闭该类口岸时，输出概率打折（不归零，避免未染疫地区被永久隔绝）
  var SOURCE_CLOSED_EXPORT = 0.3;

  var CLIMATE_TRANSMISSION = {
    cold: 0.85,
    temperate: 1.0,
    humid: 1.12,
    arid: 0.9,
    hot: 0.88
  };

  // 确定性 PRNG（mulberry32），同种子 + 同操作 => 同结果
  function createRng(seed) {
    var a = (seed >>> 0) || 1;
    function next() {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      int: function (min, max) { return min + Math.floor(next() * (max - min + 1)); },
      range: function (min, max) { return min + next() * (max - min); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      getState: function () { return a >>> 0; },
      setState: function (v) { a = (v >>> 0) || 1; }
    };
  }

  function emptyModifiers() {
    return {
      infectivity: 0, severity: 0, lethality: 0,
      recoveryMult: 0, deathMult: 0,
      landSpreadMult: 0, airSpreadMult: 0, seaSpreadMult: 0,
      dnaMult: 0, envFlat: 0, wealthBonus: 0, cureSlow: 0, waning: 0,
      cultivationSlow: 0,
      climate: {}
    };
  }

  function emptyMetaModifiers() {
    var out = {};
    for (var i = 0; i < META_MODIFIER_KEYS.length; i++) out[META_MODIFIER_KEYS[i]] = 0;
    return out;
  }

  function parseSavedMetaModifiers(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) saveFail('仓库修饰数据无效');
    var out = emptyMetaModifiers();
    for (var k in raw) {
      if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
      if (META_MODIFIER_KEYS.indexOf(k) < 0) saveFail('仓库修饰项无效：' + k);
      var v = raw[k];
      if (!isFiniteNumber(v) || v < -10 || v > 10) saveFail('仓库修饰数值无效：' + k);
      out[k] = v;
    }
    return out;
  }

  function addEffects(mods, fx) {
    if (!fx) return;
    if (fx.infectivity) mods.infectivity += fx.infectivity;
    if (fx.severity) mods.severity += fx.severity;
    if (fx.lethality) mods.lethality += fx.lethality;
    if (fx.recoveryMult) mods.recoveryMult += fx.recoveryMult;
    if (fx.deathMult) mods.deathMult += fx.deathMult;
    if (fx.landSpreadMult) mods.landSpreadMult += fx.landSpreadMult;
    if (fx.airSpreadMult) mods.airSpreadMult += fx.airSpreadMult;
    if (fx.seaSpreadMult) mods.seaSpreadMult += fx.seaSpreadMult;
    if (fx.dnaMult) mods.dnaMult += fx.dnaMult;
    if (fx.envFlat) mods.envFlat += fx.envFlat;
    if (fx.wealthBonus) mods.wealthBonus += fx.wealthBonus;
    if (fx.cureSlow) mods.cureSlow += fx.cureSlow;
    if (fx.waning) mods.waning += fx.waning;
    if (fx.cultivationSlow) mods.cultivationSlow += fx.cultivationSlow;
    if (fx.climate) {
      for (var c in fx.climate) {
        if (Object.prototype.hasOwnProperty.call(fx.climate, c)) {
          mods.climate[c] = (mods.climate[c] || 0) + fx.climate[c];
        }
      }
    }
  }

  function rateFor(region, attrs, mods) {
    mods = mods || emptyModifiers();
    var climateFactor = (CLIMATE_TRANSMISSION[region.climate] || 1) + (mods.climate[region.climate] || 0) + mods.envFlat;
    if (climateFactor < 0.15) climateFactor = 0.15;
    var wealthFactor = (1.08 - 0.25 * region.wealth) + mods.wealthBonus;
    if (wealthFactor < 0.2) wealthFactor = 0.2;
    var env = climateFactor * wealthFactor;

    var protection = region.protectionLevel || 0;
    var protectionFactor = 1 - PROTECTION_BETA_REDUCTION * protection;
    if (protectionFactor < 0.25) protectionFactor = 0.25;

    var beta = BASE_BETA * attrs.infectivity * env * protectionFactor;
    var gamma = BASE_RECOVERY * (0.6 + 0.8 * region.healthcare) * Math.max(0.15, 1 + mods.recoveryMult);
    var alpha = BASE_DEATH * attrs.lethality * (1.35 - 0.7 * region.healthcare) * Math.max(0, 1 + mods.deathMult);
    return { beta: beta, gamma: gamma, alpha: alpha };
  }

  // 防疫升级门槛：依次关闭空运 / 海运 / 陆路（医疗越弱，门槛越高）
  function thresholdsFor(region) {
    var base = PROTECTION_BASE + PROTECTION_HEALTH_GAP * (1 - region.healthcare);
    return [base, base + PROTECTION_STEP, base + PROTECTION_STEP * 2];
  }

  // ---- §5.8C 机缘 / §5.8A2 灵气辅助 ----
  function boonSeedFor(seed) {
    return (((seed ^ 0x85EBCA6B) >>> 0) || 1);
  }

  function scaleEffects(fx, scale) {
    var out = {};
    for (var k in fx) {
      if (!Object.prototype.hasOwnProperty.call(fx, k)) continue;
      if (k === 'climate' && fx.climate) {
        out.climate = {};
        for (var c in fx.climate) {
          if (Object.prototype.hasOwnProperty.call(fx.climate, c)) out.climate[c] = fx.climate[c] * scale;
        }
      } else if (typeof fx[k] === 'number') {
        out[k] = fx[k] * scale;
      }
    }
    return out;
  }

  function computeQiSettlement(gameState, meta) {
    if (!gameState || gameState.status === 'playing' || !gameState.ending) {
      return { qi: 0, won: false, firstWin: false, breakdown: null };
    }
    var everCount = 0;
    for (var i = 0; i < gameState.regions.length; i++) {
      if (gameState.regions[i].infectedEver) everCount++;
    }
    var diffMult = QI_SETTLE.diffMult[gameState.difficulty] || 1;
    var qiGainMult = isFiniteNumber(gameState.qiGainMult) && gameState.qiGainMult > 0 ? gameState.qiGainMult : 0;
    var won = gameState.status === 'won';
    var base, regionPart, dayPart = 0, firstWinBonus = 0, qi;
    var realmMult = won ? (REALM_WIN_QI_MULT[gameState.ending] || 1) : 1;
    var realmDouble = realmMult > 1;
    if (won) {
      base = QI_SETTLE.winBase;
      regionPart = everCount * QI_SETTLE.winPerRegion;
      dayPart = Math.max(0, MAX_DAYS - gameState.day) * QI_SETTLE.winDayRate;
      qi = Math.round((base + regionPart + dayPart) * diffMult * (1 + qiGainMult));
      var firstWin = !(meta && meta.firstWins && meta.firstWins[gameState.difficulty]);
      if (firstWin) {
        firstWinBonus = QI_SETTLE.firstWinBonus;
        qi += firstWinBonus;
      }
      if (realmDouble) qi = Math.round(qi * realmMult);
      return {
        qi: qi, won: true, firstWin: firstWin,
        breakdown: {
          base: base, regionPart: regionPart, dayPart: dayPart,
          diffMult: diffMult, lossFactor: QI_SETTLE.lossFactor,
          firstWinBonus: firstWinBonus, qiGainMult: qiGainMult,
          realmMult: realmMult, realmDouble: realmDouble,
          everCount: everCount, day: gameState.day
        }
      };
    }
    base = QI_SETTLE.lossBase;
    regionPart = everCount * QI_SETTLE.lossPerRegion;
    qi = Math.round((base + regionPart) * QI_SETTLE.lossFactor * diffMult * (1 + qiGainMult));
    if (qi < 0) qi = 0;
    return {
      qi: qi, won: false, firstWin: false,
      breakdown: {
        base: base, regionPart: regionPart, dayPart: 0,
        diffMult: diffMult, lossFactor: QI_SETTLE.lossFactor,
        firstWinBonus: 0, qiGainMult: qiGainMult,
        realmMult: 1, realmDouble: false,
        everCount: everCount, day: gameState.day
      }
    };
  }

  // ---- §5.8A3 修士修行辅助 ----
  function cultSeedFor(seed) {
    return (((seed ^ 0x5BD1E995) >>> 0) || 1);
  }

  function veinLevelOf(region) {
    var l = 1 + Math.round((region.wealth + region.healthcare - 0.75) * 5);
    if (l < 1) l = 1;
    if (l > 5) l = 5;
    return l;
  }

  function veinCoeffOf(region) {
    return VEIN_COEFF[veinLevelOf(region)];
  }

  function environmentCoeffOf(region) {
    var x = (region.wealth + region.healthcare - 0.74) / 0.80;
    if (x < 0) x = 0;
    if (x > 1) x = 1;
    return 0.85 + 0.25 * x;
  }

  function plagueSuppressionOf(region) {
    if (!(region.I > 0) && !(region.D > 0)) return 1;
    var x = 1 - 0.9 * (region.I / region.pop) - 0.4 * (region.D / region.pop);
    if (x < 0.10) x = 0.10;
    if (x > 1) x = 1;
    return x;
  }

  // 初始修士金字塔：练气/筑基/金丹按区域权重有放回抽取，元婴固定 3 人分居 3 个不同地区
  function buildInitialCultivators(regions, seed) {
    var crng = createRng(cultSeedFor(seed));
    var weights = [];
    var totalWeight = 0;
    for (var wi = 0; wi < regions.length; wi++) {
      var reg = regions[wi];
      var wt = veinCoeffOf(reg) * (0.6 + 0.4 * (reg.wealth + reg.healthcare));
      weights.push(wt);
      totalWeight += wt;
    }
    var list = [];
    for (var realm = 1; realm <= 4; realm++) {
      var count = CULTIVATION_INITIAL_COUNTS[realm];
      var used = {};
      for (var n = 0; n < count; n++) {
        var picked = -1;
        if (realm === 4) {
          var remainWeight = 0;
          for (var a = 0; a < regions.length; a++) {
            if (!used[regions[a].id]) remainWeight += weights[a];
          }
          if (remainWeight <= 0) continue;
          var toll = crng.next() * remainWeight;
          for (var b = 0; b < regions.length; b++) {
            if (used[regions[b].id]) continue;
            toll -= weights[b];
            if (toll < 0) { picked = b; break; }
          }
          if (picked < 0) {
            for (var c = regions.length - 1; c >= 0; c--) {
              if (!used[regions[c].id]) { picked = c; break; }
            }
          }
          if (picked >= 0) used[regions[picked].id] = true;
        } else {
          var roll = crng.next() * totalWeight;
          picked = regions.length - 1;
          for (var d = 0; d < regions.length; d++) {
            roll -= weights[d];
            if (roll < 0) { picked = d; break; }
          }
        }
        if (picked < 0) continue;
        list.push({
          realm: realm,
          progress: crng.next() * CULTIVATION_THRESHOLDS[realm],
          region: regions[picked].id,
          infected: false
        });
      }
    }
    return { cultivators: list, rngState: crng.getState() };
  }

  // 由修士个体重建每地区境界人数；index 0 为凡人，按「存活人口 - 存活修士」推导
  function syncCultivatorCounts(regions, cultivators) {
    var byId = {};
    for (var i = 0; i < regions.length; i++) {
      var counts = [];
      for (var r = 0; r < REALMS.length; r++) counts.push(0);
      regions[i].cultivators = counts;
      byId[regions[i].id] = counts;
    }
    for (var c = 0; c < cultivators.length; c++) {
      var cult = cultivators[c];
      var target = byId[cult.region];
      if (target) target[cult.realm] += 1;
    }
    for (var j = 0; j < regions.length; j++) {
      var reg = regions[j];
      var livingCult = 0;
      for (var rr = 1; rr < REALMS.length; rr++) livingCult += reg.cultivators[rr];
      var alive = Math.floor(reg.pop - reg.D + 1e-6);
      if (alive < 0) alive = 0;
      reg.cultivators[0] = Math.max(0, alive - livingCult);
    }
  }

  var WORLD_POP = 0;
  for (var wp = 0; wp < WorldData.REGIONS.length; wp++) WORLD_POP += WorldData.REGIONS[wp].pop;

  var PATHOGEN_NAME_MAX = 12;

  function isFiniteNumber(v) { return typeof v === 'number' && isFinite(v); }
  function isInteger(v) { return isFiniteNumber(v) && Math.floor(v) === v; }
  function saveFail(msg) { throw new Error('存档损坏：' + msg); }

  function parseSaveInput(input) {
    var raw = input;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (e) { throw new Error('存档不是有效的 JSON'); }
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('存档格式无效');
    if (raw.v !== SAVE_VERSION && LEGACY_SAVE_VERSIONS.indexOf(raw.v) < 0) throw new Error('存档版本不受支持');
    if (!raw.state || typeof raw.state !== 'object' || Array.isArray(raw.state)) throw new Error('存档缺少游戏状态');
    return raw;
  }

  // ---- §5.8B B1/B2：天庭九重天与地府十殿状态构建与校验 ----
  var HEAVEN_CLASSES = ['zhen', 'jin', 'daluo'];
  var GHOST_CLASSES = ['yanwang', 'panguan', 'yinchai', 'guizu'];

  function realmPopTol(pop) { return Math.max(1e-2, pop * 1e-9); }

  function createHeavenState(difficulty) {
    var palaces = {};
    for (var i = 0; i < WorldData.HEAVEN_PALACES.length; i++) {
      var p = WorldData.HEAVEN_PALACES[i];
      palaces[p.id] = {
        zhen: { S: p.zhen || 0, I: 0, R: 0, D: 0 },
        jin: { S: p.jin || 0, I: 0, R: 0, D: 0 },
        daluo: { S: p.daluo || 0, I: 0, R: 0, D: 0 }
      };
    }
    var seedPalace = palaces[HEAVEN_SEED.palace];
    var seedComp = seedPalace[HEAVEN_SEED.cls];
    var cases = Math.min(seedComp.S, HEAVEN_SEED.count);
    seedComp.S -= cases;
    seedComp.I += cases;
    var gates = [];
    for (var g = 0; g < 8; g++) gates.push(false);
    return {
      day: 0,
      purge: 0,
      gates: gates,
      daosway: false,
      daluoEver: false,
      incenseCount: 0,
      strikeTimer: REALM_STRIKE_INTERVAL[difficulty] || REALM_STRIKE_INTERVAL.normal,
      thunder: { layer: 0, daysLeft: 0 },
      strikeCount: 0,
      palaces: palaces
    };
  }

  function createUnderworldState(difficulty) {
    var nodes = {};
    for (var i = 0; i < WorldData.UNDERWORLD_NODES.length; i++) {
      var n = WorldData.UNDERWORLD_NODES[i];
      nodes[n.id] = {
        yanwang: { S: n.yanwang || 0, I: 0, R: 0, D: 0 },
        panguan: { S: n.panguan || 0, I: 0, R: 0, D: 0 },
        yinchai: { S: n.yinchai || 0, I: 0, R: 0, D: 0 },
        guizu: { S: n.guizu || 0, I: 0, R: 0, D: 0 }
      };
    }
    var seedNode = nodes[UNDERWORLD_SEED.node];
    var seedComp = seedNode[UNDERWORLD_SEED.cls];
    var cases = Math.min(seedComp.S, UNDERWORLD_SEED.count);
    seedComp.S -= cases;
    seedComp.I += cases;
    var doors = [];
    for (var d = 0; d < 9; d++) doors.push(false);
    var yanwangEver = [];
    for (var y = 0; y < 10; y++) yanwangEver.push(false);
    return {
      day: 0,
      lotus: 0,
      doors: doors,
      backdoor: false,
      reorder: false,
      yanwangEver: yanwangEver,
      strikeTimer: REALM_STRIKE_INTERVAL[difficulty] || REALM_STRIKE_INTERVAL.normal,
      strike: { node: '', daysLeft: 0 },
      strikeCount: 0,
      nodes: nodes
    };
  }

  function parseRealmComp(raw, label) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) saveFail(label + '仓室无效');
    var S = raw.S, I = raw.I, R = raw.R, D = raw.D;
    if (!isFiniteNumber(S) || !isFiniteNumber(I) || !isFiniteNumber(R) || !isFiniteNumber(D)) saveFail(label + '仓室数值无效');
    if (S < 0 || I < 0 || R < 0 || D < 0) saveFail(label + '仓室数值为负');
    return { S: S, I: I, R: R, D: D };
  }

  function validateBoolArray(raw, len, label) {
    if (!Array.isArray(raw) || raw.length !== len) saveFail(label + '无效');
    var out = [];
    for (var i = 0; i < len; i++) {
      if (typeof raw[i] !== 'boolean') saveFail(label + '无效');
      out.push(raw[i]);
    }
    return out;
  }

  function realmStrikeMaxInterval() {
    return Math.max(REALM_STRIKE_INTERVAL.easy, REALM_STRIKE_INTERVAL.normal, REALM_STRIKE_INTERVAL.hard) * 2;
  }

  function validateHeavenState(raw, stateDay, status, ending) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) saveFail('天庭状态缺失');
    if (!isInteger(raw.day) || raw.day < 0 || raw.day > stateDay) saveFail('天庭天数无效');
    if (!isFiniteNumber(raw.purge) || raw.purge < 0 || raw.purge > 100) saveFail('周天净世进度无效');
    var gates = validateBoolArray(raw.gates, 8, '天门状态');
    if (typeof raw.daosway !== 'boolean') saveFail('大道动摇状态无效');
    if (typeof raw.daluoEver !== 'boolean') saveFail('大罗染疫标记无效');
    if (!raw.daosway && (gates[0] || raw.daluoEver)) saveFail('天门状态与大道动摇不一致');
    if (!isInteger(raw.incenseCount) || raw.incenseCount < 0 || raw.incenseCount > 200) saveFail('香火断绝计数无效');
    if (!isInteger(raw.strikeTimer) || raw.strikeTimer < 1 || raw.strikeTimer > realmStrikeMaxInterval()) saveFail('天雷倒计时无效');
    if (!raw.thunder || typeof raw.thunder !== 'object' || Array.isArray(raw.thunder)) saveFail('天雷状态无效');
    if (!isInteger(raw.thunder.layer) || raw.thunder.layer < 0 || raw.thunder.layer > 9) saveFail('天雷状态无效');
    if (!isInteger(raw.thunder.daysLeft) || raw.thunder.daysLeft < 0 || raw.thunder.daysLeft > REALM_STRIKE_DAYS) saveFail('天雷状态无效');
    if (!isInteger(raw.strikeCount) || raw.strikeCount < 0) saveFail('天雷计数无效');
    if (!raw.palaces || typeof raw.palaces !== 'object' || Array.isArray(raw.palaces)) saveFail('天庭宫阙数据缺失');
    var palaces = {};
    for (var i = 0; i < WorldData.HEAVEN_PALACES.length; i++) {
      var base = WorldData.HEAVEN_PALACES[i];
      var src = raw.palaces[base.id];
      if (!src || typeof src !== 'object' || Array.isArray(src)) saveFail(base.name + '数据缺失');
      var out = {};
      for (var c = 0; c < HEAVEN_CLASSES.length; c++) {
        var cls = HEAVEN_CLASSES[c];
        var comp = parseRealmComp(src[cls], base.name + '·' + cls);
        var pop = base[cls] || 0;
        if (Math.abs(comp.S + comp.I + comp.R + comp.D - pop) > realmPopTol(pop)) saveFail(base.name + '人口不守恒');
        out[cls] = comp;
      }
      var daluoPop = base.daluo || 0;
      if (daluoPop > 0) {
        var dl = out.daluo;
        if (raw.daluoEver) {
          if (dl.S !== 0 || dl.I + dl.R + dl.D !== daluoPop) saveFail('大罗染疫状态不一致');
        } else if (dl.S !== daluoPop || dl.I !== 0 || dl.R !== 0 || dl.D !== 0) {
          saveFail('大罗染疫状态不一致');
        }
      }
      palaces[base.id] = out;
    }
    if ((ending === 'heaven_win') !== raw.daluoEver) saveFail('天庭结局与大罗染疫不一致');
    if (ending === 'heaven_purge' && raw.purge < 100) saveFail('天庭结局与净世进度不一致');
    if (status !== 'playing') {
      if (ending !== 'heaven_win' && ending !== 'heaven_purge' && ending !== 'timeout') saveFail('天庭结局无效');
    } else if (ending !== null) {
      saveFail('天庭结局无效');
    }
    return {
      day: raw.day,
      purge: raw.purge,
      gates: gates,
      daosway: raw.daosway,
      daluoEver: raw.daluoEver,
      incenseCount: raw.incenseCount,
      strikeTimer: raw.strikeTimer,
      thunder: { layer: raw.thunder.layer, daysLeft: raw.thunder.daysLeft },
      strikeCount: raw.strikeCount,
      palaces: palaces
    };
  }

  function validateUnderworldState(raw, stateDay, status, ending) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) saveFail('地府状态缺失');
    if (!isInteger(raw.day) || raw.day < 0 || raw.day > stateDay) saveFail('地府天数无效');
    if (!isFiniteNumber(raw.lotus) || raw.lotus < 0 || raw.lotus > 100) saveFail('莲花池进度无效');
    var doors = validateBoolArray(raw.doors, 9, '殿门状态');
    if (typeof raw.backdoor !== 'boolean') saveFail('后门状态无效');
    if (typeof raw.reorder !== 'boolean') saveFail('轮回失序状态无效');
    var yanwangEver = validateBoolArray(raw.yanwangEver, 10, '阎王染疫标记');
    if (!isInteger(raw.strikeTimer) || raw.strikeTimer < 1 || raw.strikeTimer > realmStrikeMaxInterval()) saveFail('缉疫倒计时无效');
    if (!raw.strike || typeof raw.strike !== 'object' || Array.isArray(raw.strike)) saveFail('缉疫状态无效');
    if (typeof raw.strike.node !== 'string' || (raw.strike.node !== '' && !WorldData.UNDERWORLD_BY_ID[raw.strike.node])) saveFail('缉疫状态无效');
    if (!isInteger(raw.strike.daysLeft) || raw.strike.daysLeft < 0 || raw.strike.daysLeft > REALM_STRIKE_DAYS) saveFail('缉疫状态无效');
    if (!isInteger(raw.strikeCount) || raw.strikeCount < 0) saveFail('缉疫计数无效');
    if (!raw.nodes || typeof raw.nodes !== 'object' || Array.isArray(raw.nodes)) saveFail('地府节点数据缺失');
    var nodes = {};
    for (var i = 0; i < WorldData.UNDERWORLD_NODES.length; i++) {
      var base = WorldData.UNDERWORLD_NODES[i];
      var src = raw.nodes[base.id];
      if (!src || typeof src !== 'object' || Array.isArray(src)) saveFail(base.name + '数据缺失');
      var out = {};
      for (var c = 0; c < GHOST_CLASSES.length; c++) {
        var cls = GHOST_CLASSES[c];
        var comp = parseRealmComp(src[cls], base.name + '·' + cls);
        var pop = base[cls] || 0;
        if (Math.abs(comp.S + comp.I + comp.R + comp.D - pop) > realmPopTol(pop)) saveFail(base.name + '人口不守恒');
        out[cls] = comp;
      }
      if (base.yanwang > 0) {
        var everFlag = yanwangEver[base.hall - 1];
        var yw = out.yanwang;
        if (everFlag) {
          if (yw.S !== 0 || yw.I + yw.R + yw.D !== base.yanwang) saveFail(base.name + '阎王染疫状态不一致');
        } else if (yw.S !== base.yanwang || yw.I !== 0 || yw.R !== 0 || yw.D !== 0) {
          saveFail(base.name + '阎王染疫状态不一致');
        }
      }
      nodes[base.id] = out;
    }
    var allKings = true;
    for (var y = 0; y < yanwangEver.length; y++) {
      if (!yanwangEver[y]) { allKings = false; break; }
    }
    if (allKings !== (ending === 'underworld_win')) saveFail('地府结局与阎王染疫不一致');
    if (ending === 'underworld_awaken' && raw.lotus < 100) saveFail('地府结局与莲花池进度不一致');
    if (status !== 'playing') {
      if (ending !== 'underworld_win' && ending !== 'underworld_awaken' && ending !== 'timeout') saveFail('地府结局无效');
    } else if (ending !== null) {
      saveFail('地府结局无效');
    }
    return {
      day: raw.day,
      lotus: raw.lotus,
      doors: doors,
      backdoor: raw.backdoor,
      reorder: raw.reorder,
      yanwangEver: yanwangEver,
      strikeTimer: raw.strikeTimer,
      strike: { node: raw.strike.node, daysLeft: raw.strike.daysLeft },
      strikeCount: raw.strikeCount,
      nodes: nodes
    };
  }

  // 校验存档状态并重建为可运行的状态对象；静态地区资料一律以 WorldData 为准
  function buildStateFromSave(save) {
    var s = save.state;
    var isLegacy = save.v === LEGACY_SAVE_VERSION;
    var isV4Plus = save.v >= 4;   // v4 起含商品扩展快照
    var isV5Plus = save.v >= 5;   // v5 起含天庭/地府状态
    var isV6Plus = save.v >= 6;   // v6 起含逐境界异象记录
    var isV7Plus = save.v >= 7;   // v7 起技能树补全前置，旧档载入时自动补齐前置
    var hasBoons = save.v >= 3; // v3 起含机缘与灵气结算
    if (!s || typeof s !== 'object' || Array.isArray(s)) saveFail('状态格式无效');
    var phaseRaw = s.phase === undefined ? 'mortal' : s.phase;
    var maxDay = (phaseRaw === 'heaven' || phaseRaw === 'underworld') ? MAX_DAYS + REALM_MAX_EXTRA_DAYS : MAX_DAYS;
    if (!isInteger(s.day) || s.day < 0 || s.day > maxDay) saveFail('天数越界');
    if (!DIFFICULTIES[s.difficulty]) saveFail('难度无效');
    if (!isInteger(s.seed) || s.seed < 0 || s.seed > 0xFFFFFFFF) saveFail('种子无效');
    if (!isInteger(s.rngState) || s.rngState <= 0 || s.rngState > 0xFFFFFFFF) saveFail('随机数状态无效');
    if (!isInteger(s.eventRngState) || s.eventRngState <= 0 || s.eventRngState > 0xFFFFFFFF) saveFail('事件随机数状态无效');
    if (!isFiniteNumber(s.dna) || s.dna < 0) saveFail('DNA 数值无效');
    var dnaLastGain = s.dnaLastGain === undefined ? 0 : s.dnaLastGain;
    if (!isFiniteNumber(dnaLastGain) || dnaLastGain < 0) saveFail('DNA 日收入无效');
    var awarenessDelta = s.awarenessDelta === undefined ? 0 : s.awarenessDelta;
    if (!isFiniteNumber(awarenessDelta) || Math.abs(awarenessDelta) > 100) saveFail('警觉日变化无效');
    var awarenessNewsDay = s.awarenessNewsDay === undefined ? -999 : s.awarenessNewsDay;
    if (!isInteger(awarenessNewsDay) || awarenessNewsDay < -999 || awarenessNewsDay > maxDay) saveFail('警觉快报天数无效');
    var boonNextDay = s.boonNextDay === undefined ? -999 : s.boonNextDay;
    if (!isInteger(boonNextDay) || boonNextDay < -999 || boonNextDay > maxDay + 10000) saveFail('机缘冷却天数无效');

    if (s.status !== 'playing' && s.status !== 'won' && s.status !== 'lost') saveFail('游戏状态无效');
    var ending = s.ending === undefined ? null : s.ending;
    if (ending !== null) {
      if (!ENDINGS[ending]) saveFail('结局无效');
      if (ENDINGS[ending].status !== s.status) saveFail('结局与胜负状态不一致');
    } else if (s.status !== 'playing') saveFail('缺少结局');
    var endingDay = (s.endingDay === undefined || s.endingDay === null) ? null : s.endingDay;
    if (endingDay !== null && (!isInteger(endingDay) || endingDay < 0 || endingDay > maxDay)) saveFail('结局天数无效');

    var phase = phaseRaw;
    if (PHASES.indexOf(phase) < 0) saveFail('界域阶段无效');

    var startRegion = (s.startRegion === undefined || s.startRegion === null) ? null : s.startRegion;
    if (startRegion !== null && (typeof startRegion !== 'string' || !WorldData.byId[startRegion])) saveFail('起始地区无效');
    var pathogenName = typeof s.pathogenName === 'string' ? s.pathogenName.slice(0, PATHOGEN_NAME_MAX) : '';

    var mortalEverTotal = (s.mortalEverTotal === undefined || s.mortalEverTotal === null) ? null : s.mortalEverTotal;
    if (mortalEverTotal !== null && (!isFiniteNumber(mortalEverTotal) || mortalEverTotal < 0)) saveFail('人界累计感染数无效');
    if (!isFiniteNumber(s.totalInfectedEver) || s.totalInfectedEver < 0) saveFail('累计感染数无效');
    if (!isFiniteNumber(s.awareness) || s.awareness < 0 || s.awareness > 100) saveFail('警觉数值无效');
    if (!isFiniteNumber(s.cureProgress) || s.cureProgress < 0 || s.cureProgress > 100) saveFail('解药进度无效');
    var cureStarted = !!s.cureStarted;
    var cureStartDay = (s.cureStartDay === undefined || s.cureStartDay === null) ? null : s.cureStartDay;
    if (cureStartDay !== null && (!isInteger(cureStartDay) || cureStartDay < 0 || cureStartDay > MAX_DAYS)) saveFail('解药启动天数无效');
    if (cureStarted && cureStartDay === null) saveFail('解药启动记录缺失');
    if (!isFiniteNumber(s.cureDaily) || s.cureDaily < 0) saveFail('解药日进度无效');

    var lastEventDay = s.lastEventDay === undefined ? -999 : s.lastEventDay;
    if (!isInteger(lastEventDay)) saveFail('事件天数无效');
    var lastEventId = (s.lastEventId === undefined || s.lastEventId === null) ? null : s.lastEventId;
    if (lastEventId !== null && (typeof lastEventId !== 'string' || !EventData.byId[lastEventId])) saveFail('上次事件无效');

    // 地区：数量、id、人口守恒、动态字段范围
    if (!Array.isArray(s.regions)) saveFail('地区列表缺失');
    var savedById = {};
    for (var i = 0; i < s.regions.length; i++) {
      var sr = s.regions[i];
      if (!sr || typeof sr !== 'object' || typeof sr.id !== 'string' || !WorldData.byId[sr.id]) saveFail('存在未知地区');
      if (savedById[sr.id]) saveFail('地区重复：' + sr.id);
      savedById[sr.id] = sr;
    }
    if (Object.keys(savedById).length !== WorldData.REGIONS.length) saveFail('地区数量不符');
    var regions = WorldData.REGIONS.map(function (base) {
      var src = savedById[base.id];
      var S = src.S, I = src.I, R = src.R, D = src.D;
      if (!isFiniteNumber(S) || !isFiniteNumber(I) || !isFiniteNumber(R) || !isFiniteNumber(D)) saveFail(base.name + ' 人口数值无效');
      if (S < 0 || I < 0 || R < 0 || D < 0) saveFail(base.name + ' 人口数值为负');
      var total = S + I + R + D;
      if (Math.abs(total - base.pop) > Math.max(1e-2, base.pop * 1e-9)) saveFail(base.name + ' 人口不守恒');
      var lvl = src.protectionLevel === undefined ? 0 : src.protectionLevel;
      if (!isInteger(lvl) || lvl < 0 || lvl > 3) saveFail(base.name + ' 防疫等级无效');
      for (var f = 0; f < 3; f++) {
        var flag = ['closedLand', 'closedAir', 'closedSea'][f];
        if (src[flag] !== undefined && typeof src[flag] !== 'boolean') saveFail(base.name + ' 口岸状态无效');
      }
      if (src.infectedEver !== undefined && typeof src.infectedEver !== 'boolean') saveFail(base.name + ' 感染标记无效');
      if (src.cultivators === undefined) {
        if (!isLegacy) saveFail(base.name + ' 修士统计缺失');
      } else {
        if (!Array.isArray(src.cultivators) || src.cultivators.length !== REALMS.length) saveFail(base.name + ' 修士统计无效');
        for (var rc = 0; rc < src.cultivators.length; rc++) {
          if (!isInteger(src.cultivators[rc]) || src.cultivators[rc] < 0) saveFail(base.name + ' 修士统计无效');
        }
      }
      return {
        id: base.id,
        name: base.name,
        group: base.group,
        pop: base.pop,
        S: S, I: I, R: R, D: D,
        climate: base.climate,
        wealth: base.wealth,
        healthcare: base.healthcare,
        land: base.land.slice(),
        air: base.air.slice(),
        sea: base.sea.slice(),
        closedLand: !!src.closedLand,
        closedAir: !!src.closedAir,
        closedSea: !!src.closedSea,
        protectionLevel: lvl,
        infectedEver: !!src.infectedEver
      };
    });

    // ---- §5.8A3：修士数据校验（旧版存档缺失时按种子补齐初始金字塔） ----
    var cultivators;
    var cultivationRngState;
    if (s.cultivators === undefined) {
      if (!isLegacy) saveFail('修士数据缺失');
      var initCult = buildInitialCultivators(regions, s.seed);
      cultivators = initCult.cultivators;
      cultivationRngState = initCult.rngState;
    } else {
      if (!Array.isArray(s.cultivators)) saveFail('修士数据无效');
      if (!isInteger(s.cultivationRngState) || s.cultivationRngState <= 0 || s.cultivationRngState > 0xFFFFFFFF) {
        saveFail('修行随机数状态无效');
      }
      cultivationRngState = s.cultivationRngState;
      cultivators = [];
      for (var ci = 0; ci < s.cultivators.length; ci++) {
        var sc = s.cultivators[ci];
        if (!sc || typeof sc !== 'object' || Array.isArray(sc)) saveFail('修士个体无效');
        if (!isInteger(sc.realm) || sc.realm < 1 || sc.realm >= REALMS.length) saveFail('修士境界无效');
        if (typeof sc.region !== 'string' || !WorldData.byId[sc.region]) saveFail('修士地区无效');
        if (typeof sc.infected !== 'boolean') saveFail('修士染疫状态无效');
        if (!isFiniteNumber(sc.progress) || sc.progress < 0) saveFail('修士修为无效');
        if (sc.realm < HEDAO_REALM) {
          if (sc.progress >= CULTIVATION_THRESHOLDS[sc.realm]) saveFail('修士修为越界');
        } else if (sc.progress !== 0) {
          saveFail('合道修士修为无效');
        }
        cultivators.push({ realm: sc.realm, progress: sc.progress, region: sc.region, infected: sc.infected });
      }
    }
    var maxRealm = 0;
    var hasHedao = false;
    for (var cc = 0; cc < cultivators.length; cc++) {
      if (cultivators[cc].realm > maxRealm) maxRealm = cultivators[cc].realm;
      if (cultivators[cc].realm === HEDAO_REALM) hasHedao = true;
    }
    // 异象记录：v6 用 omens 数组逐境界记录；v1–v5 旧档仅有化神单次 omenSeen/omenDay/omenRegion
    var omens = [];
    if (s.omens !== undefined) {
      if (!Array.isArray(s.omens)) saveFail('异象记录无效');
      var omenRealmsSeen = {};
      for (var oi = 0; oi < s.omens.length; oi++) {
        var oe = s.omens[oi];
        if (!oe || typeof oe !== 'object' || Array.isArray(oe)) saveFail('异象记录无效');
        if (!isInteger(oe.realm) || oe.realm < OMEN_START_REALM || oe.realm > HEDAO_REALM) saveFail('异象境界无效');
        if (omenRealmsSeen[oe.realm]) saveFail('异象境界重复');
        if (!isInteger(oe.day) || oe.day < 0 || oe.day > s.day) saveFail('异象天数无效');
        if (typeof oe.region !== 'string' || !WorldData.byId[oe.region]) saveFail('异象地区无效');
        omenRealmsSeen[oe.realm] = true;
        omens.push({ realm: oe.realm, day: oe.day, region: oe.region });
      }
    } else if (!isV6Plus) {
      var legacyOmenSeen = s.omenSeen === undefined ? false : s.omenSeen;
      if (isLegacy && s.omenSeen === undefined) {
        legacyOmenSeen = false;
      } else if (!isLegacy && s.omenSeen === undefined) {
        saveFail('化神异象标记缺失');
      }
      if (typeof legacyOmenSeen !== 'boolean') saveFail('化神异象标记无效');
      var legacyOmenDay = (s.omenDay === undefined || s.omenDay === null) ? null : s.omenDay;
      if (legacyOmenDay !== null && (!isInteger(legacyOmenDay) || legacyOmenDay < 0 || legacyOmenDay > s.day)) saveFail('化神异象天数无效');
      var legacyOmenRegion = (s.omenRegion === undefined || s.omenRegion === null) ? null : s.omenRegion;
      if (legacyOmenRegion !== null && (typeof legacyOmenRegion !== 'string' || !WorldData.byId[legacyOmenRegion])) saveFail('化神异象地区无效');
      if (maxRealm >= OMEN_START_REALM + 1 && !legacyOmenSeen) saveFail('化神异象记录缺失');
      if (legacyOmenSeen && (legacyOmenDay === null || legacyOmenRegion === null)) saveFail('化神异象记录不完整');
      if (legacyOmenSeen) {
        // 旧档只记过化神首次；已越过的境界按已见补齐，避免读档后补放历史异象
        var floorRealm = maxRealm > OMEN_START_REALM + 1 ? maxRealm : OMEN_START_REALM + 1;
        for (var lr = OMEN_START_REALM + 1; lr <= floorRealm; lr++) {
          omens.push({ realm: lr, day: legacyOmenDay, region: legacyOmenRegion });
        }
      }
    } else {
      saveFail('异象记录缺失');
    }
    var omenHas = {};
    for (var oh = 0; oh < omens.length; oh++) omenHas[omens[oh].realm] = true;
    for (var rr = OMEN_START_REALM + 1; rr <= maxRealm; rr++) {
      if (!omenHas[rr]) saveFail('异象记录缺失');
    }
    if (omenHas[HEDAO_REALM] && ending !== 'hedao') saveFail('合道异象与结局不一致');
    if (ending === 'hedao' && !omenHas[HEDAO_REALM]) saveFail('合道异象记录缺失');
    if (hasHedao) {
      if (s.status !== 'lost' || ending !== 'hedao') saveFail('合道结局与修士状态不一致');
    } else if (ending === 'hedao') {
      saveFail('合道结局缺少合道修士');
    }
    syncCultivatorCounts(regions, cultivators);

    // ---- §5.8C 机缘状态校验（旧版存档缺失时按种子初始化并标记已过的里程碑） ----
    var boons = [];
    var boonMilestones = [];
    var boonOffer = null;
    var boonStash = [];
    var boonRngState = boonSeedFor(s.seed);
    var boonWaiveMax = BOON_WAIVE_BASE;
    var boonWaiveUsed = 0;
    var metaStartDna = 0;
    var metaDnaMult = 0;
    var qiGainMult = 0;
    var boonStashMax = BOON_STASH_MAX;
    var boonRerollBonus = 0;
    var metaModifiers = emptyMetaModifiers();
    var qiSettled = false;
    if (!hasBoons) {
      var legacyEver = 0;
      for (var be = 0; be < regions.length; be++) {
        if (regions[be].infectedEver) legacyEver++;
      }
      for (var bm = 0; bm < BOON_MILESTONES.length; bm++) {
        if (BOON_MILESTONES[bm] <= legacyEver) boonMilestones.push(BOON_MILESTONES[bm]);
      }
    } else {
      if (!BOON_OPTION_COUNT || !BoonData || !BoonData.byId) saveFail('机缘数据缺失');
      boonRngState = s.boonRngState;
      if (!isInteger(boonRngState) || boonRngState <= 0 || boonRngState > 0xFFFFFFFF) saveFail('机缘随机数状态无效');
      if (typeof s.qiSettled !== 'boolean') saveFail('灵气结算标记无效');
      qiSettled = s.qiSettled;
      if (!isFiniteNumber(s.metaStartDna) || s.metaStartDna < 0 || s.metaStartDna > 1000) saveFail('灵气开局加成无效');
      metaStartDna = s.metaStartDna;
      if (!isFiniteNumber(s.metaDnaMult) || s.metaDnaMult < 0 || s.metaDnaMult > 100) saveFail('灵气 DNA 加成无效');
      metaDnaMult = s.metaDnaMult;
      if (!isInteger(s.boonWaiveMax) || s.boonWaiveMax < BOON_WAIVE_BASE || s.boonWaiveMax > BOON_WAIVE_BASE + 100) saveFail('机缘放弃上限无效');
      boonWaiveMax = s.boonWaiveMax;
      if (!isInteger(s.boonWaiveUsed) || s.boonWaiveUsed < 0 || s.boonWaiveUsed > boonWaiveMax) saveFail('机缘放弃次数无效');
      boonWaiveUsed = s.boonWaiveUsed;

      // §5.8A2 商品扩展（v4 起）：v4/v5 新档严格校验，v3 旧档按默认值补齐
      if (isV4Plus) {
        if (!isInteger(s.boonStashMax) || s.boonStashMax < BOON_STASH_MAX || s.boonStashMax > BOON_STASH_MAX + 100) saveFail('机缘暂存上限无效');
        boonStashMax = s.boonStashMax;
        if (!isInteger(s.boonRerollBonus) || s.boonRerollBonus < 0 || s.boonRerollBonus > 100) saveFail('机缘刷新加成无效');
        boonRerollBonus = s.boonRerollBonus;
        if (!isFiniteNumber(s.qiGainMult) || s.qiGainMult < 0 || s.qiGainMult > 100) saveFail('灵气结算加成无效');
        qiGainMult = s.qiGainMult;
        metaModifiers = parseSavedMetaModifiers(s.metaModifiers);
      }
      var maxRerolls = BOON_REROLLS + boonRerollBonus;

      if (!Array.isArray(s.boons)) saveFail('机缘列表缺失');
      var boonCounts = {};
      for (var bi = 0; bi < s.boons.length; bi++) {
        var sb = s.boons[bi];
        if (!sb || typeof sb !== 'object' || Array.isArray(sb)) saveFail('机缘条目无效');
        var bdef = typeof sb.id === 'string' ? BoonData.byId[sb.id] : null;
        if (!bdef) saveFail('未知机缘：' + sb.id);
        if (!isInteger(sb.day) || sb.day < 0 || sb.day > s.day) saveFail('机缘获得天数无效');
        var sbPhase = sb.phase === undefined ? 'mortal' : sb.phase;
        if (['mortal', 'heaven', 'underworld'].indexOf(sbPhase) < 0) saveFail('机缘获得位面无效');
        boonCounts[bdef.id] = (boonCounts[bdef.id] || 0) + 1;
        boons.push({ id: bdef.id, day: sb.day, phase: sbPhase });
      }
      for (var bid in boonCounts) {
        if (!Object.prototype.hasOwnProperty.call(boonCounts, bid)) continue;
        if (boonCounts[bid] > 1 && !BoonData.isStackable(BoonData.byId[bid])) saveFail('机缘重复：' + bid);
      }
      for (var bx in boonCounts) {
        if (!Object.prototype.hasOwnProperty.call(boonCounts, bx)) continue;
        for (var by in boonCounts) {
          if (!Object.prototype.hasOwnProperty.call(boonCounts, by) || bx === by) continue;
          if (BoonData.conflicts(BoonData.byId[bx], BoonData.byId[by])) saveFail('机缘互斥冲突');
        }
      }

      if (!Array.isArray(s.boonMilestones)) saveFail('机缘里程碑缺失');
      for (var bm2 = 0; bm2 < s.boonMilestones.length; bm2++) {
        var bms = s.boonMilestones[bm2];
        if (BOON_MILESTONES.indexOf(bms) < 0) saveFail('机缘里程碑无效');
        if (boonMilestones.indexOf(bms) >= 0) saveFail('机缘里程碑重复');
        boonMilestones.push(bms);
      }
      boonMilestones.sort(function (a, b) { return a - b; });

      var parseOffer = function (raw, label) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) saveFail(label + '无效');
        if (!isInteger(raw.milestone) || BOON_MILESTONES.indexOf(raw.milestone) < 0) saveFail(label + '里程碑无效');
        if (!Array.isArray(raw.options) || raw.options.length !== BOON_OPTION_COUNT) saveFail(label + '选项无效');
        var seenOpt = {};
        var opts = [];
        for (var oi = 0; oi < raw.options.length; oi++) {
          var op = raw.options[oi];
          if (!op || typeof op !== 'object' || Array.isArray(op)) saveFail(label + '选项无效');
          if (typeof op.id !== 'string' || !BoonData.byId[op.id]) saveFail(label + '选项无效');
          if (seenOpt[op.id]) saveFail(label + '选项重复');
          seenOpt[op.id] = true;
          if (!isInteger(op.rerollsLeft) || op.rerollsLeft < 0 || op.rerollsLeft > maxRerolls) saveFail(label + '刷新次数无效');
          opts.push({ id: op.id, rerollsLeft: op.rerollsLeft });
        }
        return { milestone: raw.milestone, options: opts };
      };
      if (s.boonOffer === undefined) saveFail('机缘待选缺失');
      boonOffer = s.boonOffer === null ? null : parseOffer(s.boonOffer, '机缘待选');
      if (!Array.isArray(s.boonStash)) saveFail('机缘暂存缺失');
      if (s.boonStash.length > boonStashMax) saveFail('机缘暂存超限');
      for (var si = 0; si < s.boonStash.length; si++) {
        boonStash.push(parseOffer(s.boonStash[si], '机缘暂存'));
      }
    }

    // 升级：id 合法、等级上限、前置与互斥一致
    var rawUpgrades = s.upgrades === undefined ? {} : s.upgrades;
    if (!rawUpgrades || typeof rawUpgrades !== 'object' || Array.isArray(rawUpgrades)) saveFail('升级数据无效');
    var upgrades = {};
    for (var uid in rawUpgrades) {
      if (!Object.prototype.hasOwnProperty.call(rawUpgrades, uid)) continue;
      var u = UpgradeData.byId[uid];
      if (!u) saveFail('未知升级：' + uid);
      var ulv = rawUpgrades[uid];
      if (!isInteger(ulv) || ulv < 0 || ulv > u.costs.length) saveFail('升级等级无效：' + uid);
      if (ulv > 0) upgrades[uid] = ulv;
    }
    // v7 起每个节点都有完整前置；v1–v6 旧档按已购节点递归补齐缺失前置等级（不改变已有等级与 DNA）
    if (!isV7Plus) {
      var legacyChanged = true;
      var legacyGuard = 0;
      while (legacyChanged && legacyGuard++ < 64) {
        legacyChanged = false;
        for (var legId in upgrades) {
          if (!Object.prototype.hasOwnProperty.call(upgrades, legId)) continue;
          var legDef = UpgradeData.byId[legId];
          if (!legDef || !legDef.requires) continue;
          for (var legReqId in legDef.requires) {
            if (!Object.prototype.hasOwnProperty.call(legDef.requires, legReqId)) continue;
            if ((upgrades[legReqId] || 0) < legDef.requires[legReqId]) {
              upgrades[legReqId] = legDef.requires[legReqId];
              legacyChanged = true;
            }
          }
        }
      }
    }
    for (var ownedId in upgrades) {
      var owned = UpgradeData.byId[ownedId];
      if (owned.requires) {
        for (var reqId in owned.requires) {
          if ((upgrades[reqId] || 0) < owned.requires[reqId]) saveFail('升级前置缺失：' + ownedId);
        }
      }
      if (owned.excludes) {
        for (var ex = 0; ex < owned.excludes.length; ex++) {
          if (upgrades[owned.excludes[ex]] > 0) saveFail('互斥升级同时存在');
        }
      }
    }

    // 临时事件
    var rawTimed = s.timedEvents === undefined ? [] : s.timedEvents;
    if (!Array.isArray(rawTimed)) saveFail('临时事件数据无效');
    var timedEvents = [];
    for (var ti = 0; ti < rawTimed.length; ti++) {
      var te = rawTimed[ti];
      if (!te || typeof te !== 'object' || typeof te.eventId !== 'string' || !EventData.byId[te.eventId]) saveFail('临时事件无效');
      var tev = EventData.byId[te.eventId];
      if (!isInteger(te.daysLeft) || te.daysLeft < 1 || te.daysLeft > tev.duration) saveFail('临时事件时长无效');
      timedEvents.push({ eventId: te.eventId, daysLeft: te.daysLeft });
    }

    // 事件记录
    var rawLog = s.eventLog === undefined ? [] : s.eventLog;
    if (!Array.isArray(rawLog)) saveFail('事件记录无效');
    var eventLog = [];
    for (var li = 0; li < rawLog.length; li++) {
      var le = rawLog[li];
      if (!le || typeof le !== 'object' || !isInteger(le.day) || typeof le.id !== 'string' ||
          typeof le.name !== 'string' || typeof le.tone !== 'string' || typeof le.text !== 'string' || typeof le.desc !== 'string') {
        saveFail('事件记录条目无效');
      }
      eventLog.push({ day: le.day, id: le.id, name: le.name, tone: le.tone, text: le.text, desc: le.desc });
    }
    if (eventLog.length > EVENT_LOG_CAP) eventLog = eventLog.slice(-EVENT_LOG_CAP);

    // 新闻与去重表
    var rawNews = s.news === undefined ? [] : s.news;
    if (!Array.isArray(rawNews)) saveFail('新闻记录无效');
    var news = [];
    for (var ni = 0; ni < rawNews.length; ni++) {
      var ne = rawNews[ni];
      if (!ne || typeof ne !== 'object' || !isInteger(ne.day) || ne.day < 0 || typeof ne.kind !== 'string' || !ne.kind || typeof ne.text !== 'string') {
        saveFail('新闻条目无效');
      }
      news.push({ day: ne.day, kind: ne.kind, text: ne.text });
    }
    if (news.length > NEWS_CAP) news = news.slice(-NEWS_CAP);
    var rawSeen = s.newsSeen === undefined ? {} : s.newsSeen;
    if (!rawSeen || typeof rawSeen !== 'object' || Array.isArray(rawSeen)) saveFail('新闻去重表无效');
    var newsSeen = {};
    for (var sk in rawSeen) {
      if (!Object.prototype.hasOwnProperty.call(rawSeen, sk)) continue;
      if (typeof rawSeen[sk] !== 'boolean') saveFail('新闻去重表条目无效');
      if (rawSeen[sk]) newsSeen[sk] = true;
    }

    if (phase !== 'mortal') {
      var allEver = true;
      for (var pi = 0; pi < regions.length; pi++) {
        if (!regions[pi].infectedEver) { allEver = false; break; }
      }
      if (!allEver) saveFail('界域阶段与感染状态不一致');
    }

    // ---- §5.8B B1/B2：两界状态（v5 严格校验；v1–v4 旧档若已入两界按新结构初始化） ----
    var heavenState = null;
    var underworldState = null;
    var isRealmEnding = (ending === 'heaven_win' || ending === 'heaven_purge' || ending === 'underworld_win' || ending === 'underworld_awaken');
    if (phase === 'heaven') {
      if (isV5Plus) {
        if (s.underworld !== null) saveFail('地府状态不应存在');
        heavenState = validateHeavenState(s.heaven, s.day, s.status, ending);
      } else {
        heavenState = createHeavenState(s.difficulty);
      }
    } else if (phase === 'underworld') {
      if (isV5Plus) {
        if (s.heaven !== null) saveFail('天庭状态不应存在');
        underworldState = validateUnderworldState(s.underworld, s.day, s.status, ending);
      } else {
        underworldState = createUnderworldState(s.difficulty);
      }
    } else {
      if (isV5Plus) {
        if (s.heaven !== null) saveFail('天庭状态不应存在');
        if (s.underworld !== null) saveFail('地府状态不应存在');
      }
      if (isRealmEnding) saveFail('结局与界域阶段不一致');
    }

    var rawPlayerLog = s.log === undefined ? [] : s.log;
    if (!Array.isArray(rawPlayerLog)) saveFail('日志数据无效');

    return {
      day: s.day,
      difficulty: s.difficulty,
      phase: phase,
      heaven: heavenState,
      underworld: underworldState,
      seed: s.seed,
      rngState: s.rngState,
      eventRngState: s.eventRngState,
      cultivationRngState: cultivationRngState,
      cultivators: cultivators,
      omens: omens,
      boonRngState: boonRngState,
      boons: boons,
      boonMilestones: boonMilestones,
      boonOffer: boonOffer,
      boonNextDay: boonNextDay,
      boonStash: boonStash,
      boonStashMax: boonStashMax,
      boonRerollBonus: boonRerollBonus,
      boonWaiveMax: boonWaiveMax,
      boonWaiveUsed: boonWaiveUsed,
      metaStartDna: metaStartDna,
      metaDnaMult: metaDnaMult,
      metaModifiers: metaModifiers,
      qiGainMult: qiGainMult,
      qiSettled: qiSettled,
      pathogenName: pathogenName,
      dna: s.dna,
      dnaLastGain: dnaLastGain,
      totalInfectedEver: s.totalInfectedEver,
      // 人界累计感染（进入两界后冻结）；旧档缺该字段时按当前累计回填
      mortalEverTotal: mortalEverTotal === null ? s.totalInfectedEver : mortalEverTotal,
      awareness: s.awareness,
      awarenessDelta: awarenessDelta,
      awarenessNewsDay: awarenessNewsDay,
      cureProgress: s.cureProgress,
      cureStarted: cureStarted,
      cureStartDay: cureStartDay,
      cureDaily: s.cureDaily,
      status: s.status,
      ending: ending,
      endingDay: endingDay,
      startRegion: startRegion,
      attributes: {
        infectivity: BASE_ATTRIBUTES.infectivity,
        severity: BASE_ATTRIBUTES.severity,
        lethality: BASE_ATTRIBUTES.lethality
      },
      modifiers: emptyModifiers(),
      timedEvents: timedEvents,
      lastEventDay: lastEventDay,
      lastEventId: lastEventId,
      eventLog: eventLog,
      news: news,
      newsSeen: newsSeen,
      regions: regions,
      upgrades: upgrades,
      log: rawPlayerLog.slice()
    };
  }

  function createGame(options) {
    options = options || {};
    var seed = (options.seed === undefined ? 20261224 : options.seed) >>> 0;
    var difficulty = DIFFICULTIES[options.difficulty] ? options.difficulty : 'normal';
    var bonuses = (MetaData && MetaData.computeBonuses) ? MetaData.computeBonuses(options.meta) : {};
    if (!bonuses || typeof bonuses !== 'object') bonuses = {};
    var bonusMods = emptyMetaModifiers();
    if (bonuses.modifiers && typeof bonuses.modifiers === 'object') {
      for (var mk = 0; mk < META_MODIFIER_KEYS.length; mk++) {
        var mkey = META_MODIFIER_KEYS[mk];
        if (isFiniteNumber(bonuses.modifiers[mkey])) bonusMods[mkey] = bonuses.modifiers[mkey];
      }
    }
    var startDna = DIFFICULTIES[difficulty].startDna + (bonuses.startDna || 0);

    var regions = WorldData.REGIONS.map(function (r) {
      return {
        id: r.id,
        name: r.name,
        group: r.group,
        pop: r.pop,
        S: r.pop, I: 0, R: 0, D: 0,
        climate: r.climate,
        wealth: r.wealth,
        healthcare: r.healthcare,
        land: r.land.slice(),
        air: r.air.slice(),
        sea: r.sea.slice(),
        closedLand: false,
        closedAir: false,
        closedSea: false,
        protectionLevel: 0,
        infectedEver: false
      };
    });

    var rngSeed = (seed >>> 0) || 1;
    var eventSeed = ((seed ^ 0x9E3779B9) >>> 0) || 1;
    var cultivationSeed = cultSeedFor(seed);
    var boonSeed = boonSeedFor(seed);
    var initialCultivation = buildInitialCultivators(regions, seed);
    syncCultivatorCounts(regions, initialCultivation.cultivators);

    var state = {
      day: 0,
      difficulty: difficulty,
      phase: 'mortal',
      heaven: null,
      underworld: null,
      seed: seed,
      rngState: rngSeed,
      eventRngState: eventSeed,
      cultivationRngState: initialCultivation.rngState,
      cultivators: initialCultivation.cultivators,
      omens: [],
      boonRngState: boonSeed,
      boons: [],
      boonMilestones: [],
      boonOffer: null,
      boonNextDay: -999,
      boonStash: [],
      boonStashMax: BOON_STASH_MAX + (bonuses.boonStashMax || 0),
      boonRerollBonus: bonuses.boonRerollPlus || 0,
      boonWaiveMax: BOON_WAIVE_BASE + (bonuses.boonWaiveMax || 0),
      boonWaiveUsed: 0,
      metaStartDna: bonuses.startDna || 0,
      metaDnaMult: bonuses.dnaMult || 0,
      metaModifiers: bonusMods,
      qiGainMult: bonuses.qiGainMult || 0,
      qiSettled: false,
      pathogenName: '',
      dna: startDna,
      dnaLastGain: 0,
      totalInfectedEver: 0,
      mortalEverTotal: 0,
      awareness: 0,
      awarenessDelta: 0,
      awarenessNewsDay: -999,
      cureProgress: 0,
      cureStarted: false,
      cureStartDay: null,
      cureDaily: 0,
      status: 'playing',
      ending: null,
      endingDay: null,
      startRegion: null,
      attributes: { infectivity: BASE_ATTRIBUTES.infectivity, severity: BASE_ATTRIBUTES.severity, lethality: BASE_ATTRIBUTES.lethality },
      modifiers: emptyModifiers(),
      timedEvents: [],
      lastEventDay: -999,
      lastEventId: null,
      eventLog: [],
      news: [],
      newsSeen: {},
      regions: regions,
      upgrades: {},
      log: []
    };

    var rng = createRng(rngSeed);
    // 事件用独立随机流，避免随机事件改变原有的航线播散序列
    var eventRng = createRng(eventSeed);
    // 修行独立随机流，不扰动传播与事件序列
    var cultivationRng = createRng(cultivationSeed);
    cultivationRng.setState(state.cultivationRngState);
    // 机缘独立随机流，不扰动传播、事件与修行序列
    var boonRng = createRng(boonSeed);
    boonRng.setState(state.boonRngState);
    var regionById = {};
    for (var ri = 0; ri < regions.length; ri++) regionById[regions[ri].id] = regions[ri];

    function currentDifficulty() {
      return DIFFICULTIES[state.difficulty] || DIFFICULTIES.normal;
    }

    function setDifficulty(name) {
      if (!DIFFICULTIES[name]) return false;
      if (state.startRegion || state.day > 0) return false;
      state.difficulty = name;
      state.dna = DIFFICULTIES[name].startDna + (state.metaStartDna || 0);
      return true;
    }

    function pushNews(day, kind, text) {
      state.news.push({ day: day, kind: kind, text: text });
      if (state.news.length > NEWS_CAP) state.news.shift();
    }

    function announceOnce(key, text, kind) {
      if (state.newsSeen[key]) return;
      state.newsSeen[key] = true;
      pushNews(state.day, kind || 'milestone', text);
    }

    function enterChoice() {
      if (state.phase !== 'mortal') return;
      state.phase = 'choice';
      var gr = globalRatios();
      pushNews(state.day, 'milestone', '人界诸域尽染，累计感染 ' + (gr.cumRatio * 100).toFixed(1) + '%、病亡 ' + (gr.dRatio * 100).toFixed(1) + '%——可攻天庭，或入地府，亦可留驻人界。');
    }

    function chooseRealm(realm) {
      if (state.phase !== 'choice') return false;
      if (realm === 'heaven' || realm === 'underworld') {
        state.phase = realm;
        if (realm === 'heaven') {
          state.heaven = createHeavenState(state.difficulty);
          state.underworld = null;
          pushNews(state.day, 'milestone', '疫旗直指云阶：攻打天庭。');
          pushNews(state.day, 'milestone', '接引云台首现疫气，周天星斗大阵自行运转。');
        } else {
          state.underworld = createUnderworldState(state.difficulty);
          state.heaven = null;
          pushNews(state.day, 'milestone', '疫旗沉入幽冥：侵入地府。');
          pushNews(state.day, 'milestone', '鬼门关首现疫气，莲花池泛起微澜。');
        }
        recomputeModifiers();
        return true;
      }
      if (realm === 'mortal_end') {
        state.phase = 'mortal';
        pushNews(state.day, 'milestone', '疫旗留驻人界：就此收场。');
        recomputeModifiers();
        finish('won', 'mortal_end');
        return true;
      }
      return false;
    }

    function finish(status, ending) {
      if (state.status !== 'playing') return;
      state.status = status;
      state.ending = ending;
      state.endingDay = state.day;
      var meta = ENDINGS[ending];
      if (meta) pushNews(state.day, 'ending', meta.label + '·' + meta.title + '：' + meta.text);
    }

    function recomputeModifiers() {
      var mods = emptyModifiers();
      for (var id in state.upgrades) {
        if (!Object.prototype.hasOwnProperty.call(state.upgrades, id)) continue;
        var u = UpgradeData.byId[id];
        if (!u) continue;
        var lvl = state.upgrades[id];
        for (var l = 0; l < lvl; l++) addEffects(mods, u.effects);
      }
      for (var t = 0; t < state.timedEvents.length; t++) {
        var ev = EventData && EventData.byId[state.timedEvents[t].eventId];
        if (ev && ev.effects) addEffects(mods, ev.effects);
      }
      // §5.8A2：仓库装备的 DNA 加成（开局写入 state，不随位面折减）
      if (state.metaDnaMult) mods.dnaMult += state.metaDnaMult;
      // §5.8A2 商品扩展：modifier 类永久被动（开局快照，不随位面折减）
      addEffects(mods, state.metaModifiers);
      // §5.8C：已得机缘，进入天庭/地府后按 decay 折减
      for (var b = 0; b < state.boons.length; b++) {
        var boonRec = state.boons[b];
        var bdef = BoonData && BoonData.byId[boonRec.id];
        if (!bdef || !bdef.effects) continue;
        var scale = 1;
        if (state.phase === 'heaven' || state.phase === 'underworld') {
          if (bdef.decay && isFiniteNumber(bdef.decay[state.phase])) scale = bdef.decay[state.phase];
        }
        addEffects(mods, scale === 1 ? bdef.effects : scaleEffects(bdef.effects, scale));
      }
      // §5.8B：两界无修士修行，机缘与仓库对修行的折减一律不生效
      if (state.phase === 'heaven' || state.phase === 'underworld') mods.cultivationSlow = 0;
      state.modifiers = mods;
      state.attributes.infectivity = BASE_ATTRIBUTES.infectivity + mods.infectivity;
      state.attributes.severity = BASE_ATTRIBUTES.severity + mods.severity;
      state.attributes.lethality = BASE_ATTRIBUTES.lethality + mods.lethality;
    }

    function getRegion(id) {
      return regionById[id] || null;
    }

    function getUpgradeLevel(id) {
      return state.upgrades[id] || 0;
    }

    function isExcludedByOwned(u) {
      if (!u.excludes) return null;
      for (var i = 0; i < u.excludes.length; i++) {
        if (getUpgradeLevel(u.excludes[i]) > 0) return UpgradeData.byId[u.excludes[i]] || { id: u.excludes[i] };
      }
      return null;
    }

    function ownsExcluding(id) {
      for (var ownedId in state.upgrades) {
        if (!Object.prototype.hasOwnProperty.call(state.upgrades, ownedId) || !state.upgrades[ownedId]) continue;
        var owned = UpgradeData.byId[ownedId];
        if (owned && owned.excludes && owned.excludes.indexOf(id) >= 0) return owned;
      }
      return null;
    }

    function canBuyUpgrade(id) {
      var u = UpgradeData.byId[id];
      if (!u) return { ok: false, reason: 'unknown', message: '未知的进化' };
      var lvl = getUpgradeLevel(id);
      if (lvl >= u.costs.length) return { ok: false, reason: 'maxed', message: '已满级' };

      if (u.requires) {
        for (var reqId in u.requires) {
          if (!Object.prototype.hasOwnProperty.call(u.requires, reqId)) continue;
          if (getUpgradeLevel(reqId) < u.requires[reqId]) {
            var reqU = UpgradeData.byId[reqId];
            return {
              ok: false, reason: 'requires',
              message: '需先解锁「' + (reqU ? reqU.name : reqId) + '」Lv.' + u.requires[reqId]
            };
          }
        }
      }

      var blocked = isExcludedByOwned(u) || ownsExcluding(id);
      if (blocked) return { ok: false, reason: 'excluded', message: '与「' + blocked.name + '」互斥' };

      var cost = u.costs[lvl];
      if (state.dna + 1e-9 < cost) return { ok: false, reason: 'dna', message: 'DNA 不足', cost: cost };
      return { ok: true, reason: '', cost: cost, nextLevel: lvl + 1 };
    }

    function buyUpgrade(id) {
      var check = canBuyUpgrade(id);
      if (!check.ok) return check;
      state.dna -= check.cost;
      state.upgrades[id] = check.nextLevel;
      recomputeModifiers();
      return { ok: true, cost: check.cost, level: check.nextLevel };
    }

    function start(regionId) {
      var r = getRegion(regionId);
      if (!r) return false;
      state.startRegion = regionId;
      var initial = Math.min(r.S, START_INFECTED);
      r.I = initial;
      r.S -= initial;
      r.infectedEver = true;
      state.totalInfectedEver += initial;
      state.mortalEverTotal = state.totalInfectedEver;
      return true;
    }

    // 口岸封闭按「目的地是否封闭该类口岸」判定：防疫是拒疫于门外，不阻止已染疫地区向外输出
    function routeClosedFor(route, dest) {
      if (route.type === 'land') return !!dest.closedLand;
      if (route.type === 'air') return !!dest.closedAir;
      return !!dest.closedSea;
    }

    function hasOpenFrontier() {
      var routes = WorldData.ROUTES;
      for (var k = 0; k < routes.length; k++) {
        var route = routes[k];
        var ra = regionById[route.a], rb = regionById[route.b];
        if (!ra || !rb) continue;
        if (ra.I > 0 && rb.I === 0 && rb.S > 0 && !routeClosedFor(route, rb)) return true;
        if (rb.I > 0 && ra.I === 0 && ra.S > 0 && !routeClosedFor(route, ra)) return true;
      }
      return false;
    }

    function applyEvent(ev, info) {
      var targetName = '';
      if (ev.instant) {
        if (ev.instant.dna) state.dna = Math.max(0, state.dna + ev.instant.dna);
        if (ev.instant.awareness) state.awareness = Math.max(0, Math.min(100, state.awareness + ev.instant.awareness));
        if (ev.instant.cureProgress) state.cureProgress = Math.max(0, Math.min(100, state.cureProgress + ev.instant.cureProgress));
        if (ev.instant.seedCases) {
          var candidates = [];
          for (var i = 0; i < state.regions.length; i++) {
            var r = state.regions[i];
            if (r.I === 0 && r.S > 0 && !r.infectedEver) candidates.push(r);
          }
          if (!candidates.length) {
            for (var j = 0; j < state.regions.length; j++) {
              var r2 = state.regions[j];
              if (r2.I === 0 && r2.S > 0) candidates.push(r2);
            }
          }
          if (candidates.length) {
            var target = eventRng.pick(candidates);
            var sc = ev.instant.seedCases;
            var cases = eventRng.int(sc.min, sc.max);
            if (cases > target.S) cases = target.S;
            if (cases > 0) {
              target.I += cases;
              target.S -= cases;
              target.infectedEver = true;
              targetName = target.name;
              state.totalInfectedEver += cases;
              state.mortalEverTotal = state.totalInfectedEver;
            }
          }
        }
      }
      if (ev.effects && ev.duration) {
        state.timedEvents.push({ eventId: ev.id, daysLeft: ev.duration });
        recomputeModifiers();
      }
      var deltaNotes = [];
      if (ev.instant) {
        if (ev.instant.dna) deltaNotes.push('DNA ' + (ev.instant.dna > 0 ? '+' : '') + ev.instant.dna);
        if (ev.instant.awareness) {
          deltaNotes.push('警觉 ' + (ev.instant.awareness > 0 ? '+' : '') + ev.instant.awareness);
          state.awarenessNewsDay = state.day;
        }
        if (ev.instant.cureProgress) deltaNotes.push('解药进度 ' + (ev.instant.cureProgress > 0 ? '+' : '') + ev.instant.cureProgress + '%');
        if (ev.instant.seedCases && targetName) deltaNotes.push('播散至' + targetName);
      }
      var text = ev.news.replace('{region}', targetName || '某地');
      if (deltaNotes.length) text += '（' + deltaNotes.join('，') + '）';
      state.lastEventDay = state.day;
      state.lastEventId = ev.id;
      state.eventLog.push({ day: state.day, id: ev.id, name: ev.name, tone: ev.tone, text: text, desc: ev.desc || '' });
      if (state.eventLog.length > EVENT_LOG_CAP) state.eventLog.shift();
      pushNews(state.day, 'event', text);
    }

    // §5.8A3：修士每日修行、染疫与陨落、突破判定（独立 RNG 流）
    function advanceCultivators(diff) {
      var regions = state.regions;
      var factorById = {};
      var forceById = {};
      var alphaById = {};
      // §5.8C：修士干涉类机缘会拖慢修士修行（进入天庭/地府后折减）
      var cultSlowFactor = Math.max(0, 1 - (state.modifiers.cultivationSlow || 0));
      for (var i = 0; i < regions.length; i++) {
        var reg = regions[i];
        var rates = rateFor(reg, state.attributes, state.modifiers);
        factorById[reg.id] = veinCoeffOf(reg) * environmentCoeffOf(reg) * plagueSuppressionOf(reg) * diff.cultivationMult * cultSlowFactor;
        forceById[reg.id] = Math.max(0, rates.beta * (reg.I / reg.pop));
        alphaById[reg.id] = Math.max(0, rates.alpha);
      }
      var list = state.cultivators;
      var alive = [];
      var hedaoReached = false;
      for (var c = 0; c < list.length; c++) {
        var cult = list[c];
        var susceptibility = REALM_SUSCEPTIBILITY[cult.realm];
        if (!cult.infected && forceById[cult.region] > 0) {
          var pInfect = forceById[cult.region] * susceptibility;
          if (pInfect > 1) pInfect = 1;
          if (pInfect > 0 && cultivationRng.next() < pInfect) {
            cult.infected = true;
          }
        }
        if (cult.infected) {
          var pFall = alphaById[cult.region] * susceptibility;
          if (pFall > 1) pFall = 1;
          if (pFall > 0 && cultivationRng.next() < pFall) {
            continue; // 陨落：移出修士名录
          }
        } else {
          cult.progress += factorById[cult.region];
        }
        if (cult.realm < HEDAO_REALM) {
          var threshold = CULTIVATION_THRESHOLDS[cult.realm];
          if (cult.progress >= threshold) {
            cult.realm += 1;
            cult.progress = 0;
            if (cult.realm >= OMEN_START_REALM) {
              var omenSeenForRealm = false;
              for (var oi = 0; oi < state.omens.length; oi++) {
                if (state.omens[oi].realm === cult.realm) { omenSeenForRealm = true; break; }
              }
              if (!omenSeenForRealm) {
                state.omens.push({ realm: cult.realm, day: state.day, region: cult.region });
                var oreg = regionById[cult.region];
                pushNews(state.day, 'milestone', '天象异动——' + omenTitleFor(cult.realm) + (oreg ? '（' + oreg.name + '）' : ''));
              }
            }
            if (cult.realm === HEDAO_REALM) hedaoReached = true;
          }
        }
        alive.push(cult);
      }
      // §5.8A3 凡人入道（无 → 练气）：按当日未入道凡人口采样，修行独立 RNG 流；
      // 不受 cultivationSlow 影响、受瘟疫压制；每地区每日上限 2 人，新入道者收尾追加
      var livingCultById = {};
      for (var lc = 0; lc < alive.length; lc++) {
        var lcReg = alive[lc].region;
        livingCultById[lcReg] = (livingCultById[lcReg] || 0) + 1;
      }
      for (var er = 0; er < regions.length; er++) {
        var ereg = regions[er];
        var alivePop = Math.floor(ereg.pop - ereg.D + 1e-6);
        if (alivePop < 0) alivePop = 0;
        var mortalPop = alivePop - (livingCultById[ereg.id] || 0);
        if (mortalPop <= 0) continue;
        var entryLambda = mortalPop * CULTIVATION_ENTRY_P0 * veinCoeffOf(ereg) * environmentCoeffOf(ereg) * plagueSuppressionOf(ereg) * diff.cultivationMult;
        if (!(entryLambda > 0)) continue;
        var whole = Math.floor(entryLambda);
        var frac = entryLambda - whole;
        var entrants = whole + (cultivationRng.next() < frac ? 1 : 0);
        if (entrants > CULTIVATION_ENTRY_MAX) entrants = CULTIVATION_ENTRY_MAX;
        for (var en = 0; en < entrants; en++) {
          alive.push({ realm: 1, progress: 0, region: ereg.id, infected: false });
        }
      }
      state.cultivators = alive;
      syncCultivatorCounts(state.regions, state.cultivators);
      return { hedao: hedaoReached };
    }

    // ---- §5.8C 机缘三选一：独立 RNG 流、按稀有度权重抽取 ----
    function boonOwnedCounts() {
      var owned = {};
      for (var i = 0; i < state.boons.length; i++) {
        owned[state.boons[i].id] = (owned[state.boons[i].id] || 0) + 1;
      }
      return owned;
    }

    function boonEligiblePool(excludeIds) {
      var owned = boonOwnedCounts();
      var exclude = {};
      if (excludeIds) {
        for (var e = 0; e < excludeIds.length; e++) exclude[excludeIds[e]] = true;
      }
      var pool = [];
      for (var i = 0; i < BoonData.BOONS.length; i++) {
        var def = BoonData.BOONS[i];
        if (exclude[def.id]) continue;
        if ((owned[def.id] || 0) > 0 && !BoonData.isStackable(def)) continue;
        var conflict = false;
        for (var oid in owned) {
          if (!Object.prototype.hasOwnProperty.call(owned, oid)) continue;
          if (BoonData.conflicts(def, BoonData.byId[oid])) { conflict = true; break; }
        }
        if (conflict) continue;
        var rarity = BoonData.RARITIES[def.rarity];
        var weight = (rarity ? rarity.weight : 10) * (def.weight || 1);
        if (weight > 0) pool.push({ def: def, weight: weight });
      }
      return pool;
    }

    function drawBoonFromPool(pool) {
      var total = 0;
      for (var i = 0; i < pool.length; i++) total += pool[i].weight;
      if (!(total > 0)) return null;
      var roll = boonRng.next() * total;
      for (var j = 0; j < pool.length; j++) {
        roll -= pool[j].weight;
        if (roll < 0) return pool[j].def;
      }
      return pool[pool.length - 1].def;
    }

    function rollBoonOptions(excludeIds) {
      var picked = [];
      var used = excludeIds ? excludeIds.slice() : [];
      for (var n = 0; n < BOON_OPTION_COUNT; n++) {
        var pool = boonEligiblePool(used);
        var def = drawBoonFromPool(pool);
        if (!def) break;
        used.push(def.id);
        picked.push({ id: def.id, rerollsLeft: BOON_REROLLS + (state.boonRerollBonus || 0) });
      }
      return picked;
    }

    function rollBoonOffer(milestone) {
      return { milestone: milestone, options: rollBoonOptions() };
    }

    function resolveOfferRef(stashIndex) {
      if (stashIndex === undefined || stashIndex === null) {
        if (!state.boonOffer) return null;
        return { offer: state.boonOffer, isStash: false, index: -1 };
      }
      if (!isInteger(stashIndex) || stashIndex < 0 || stashIndex >= state.boonStash.length) return null;
      return { offer: state.boonStash[stashIndex], isStash: true, index: stashIndex };
    }

    function clearOfferRef(ref) {
      if (ref.isStash) state.boonStash.splice(ref.index, 1);
      else {
        state.boonOffer = null;
        state.boonNextDay = state.day + BOON_COOLDOWN_DAYS;
      }
    }

    // 刷新单张卡：每张卡每轮限 1 次，不消耗放弃机会，不与本次已有选项重复
    function rerollBoon(optionIndex, stashIndex) {
      var ref = resolveOfferRef(stashIndex);
      if (!ref) return { ok: false, reason: 'noOffer', message: '当前没有待选机缘' };
      var options = ref.offer.options;
      if (!isInteger(optionIndex) || optionIndex < 0 || optionIndex >= options.length) {
        return { ok: false, reason: 'option', message: '机缘选项无效' };
      }
      var opt = options[optionIndex];
      if (opt.rerollsLeft <= 0) return { ok: false, reason: 'noReroll', message: '此机缘已刷新过' };
      var excludes = [];
      for (var i = 0; i < options.length; i++) excludes.push(options[i].id);
      var def = drawBoonFromPool(boonEligiblePool(excludes));
      if (!def) return { ok: false, reason: 'empty', message: '无可替换的机缘' };
      opt.id = def.id;
      opt.rerollsLeft -= 1;
      return { ok: true, id: def.id, index: optionIndex };
    }

    // 择一机缘入体：效果写入 state.boons，即刻重算修正
    function chooseBoon(optionIndex, stashIndex) {
      var ref = resolveOfferRef(stashIndex);
      if (!ref) return { ok: false, reason: 'noOffer', message: '当前没有待选机缘' };
      var options = ref.offer.options;
      if (!isInteger(optionIndex) || optionIndex < 0 || optionIndex >= options.length) {
        return { ok: false, reason: 'option', message: '机缘选项无效' };
      }
      var def = BoonData.byId[options[optionIndex].id];
      if (!def) return { ok: false, reason: 'unknown', message: '未知机缘' };
      var owned = boonOwnedCounts();
      if ((owned[def.id] || 0) > 0 && !BoonData.isStackable(def)) {
        return { ok: false, reason: 'owned', message: '此机缘已得，不可重复' };
      }
      for (var oid in owned) {
        if (!Object.prototype.hasOwnProperty.call(owned, oid)) continue;
        if (BoonData.conflicts(def, BoonData.byId[oid])) {
          return { ok: false, reason: 'excluded', message: '与已得机缘互斥' };
        }
      }
      state.boons.push({ id: def.id, day: state.day, phase: state.phase === 'choice' ? 'mortal' : state.phase });
      if (def.effects && def.effects.waivePlus) state.boonWaiveMax += def.effects.waivePlus;
      clearOfferRef(ref);
      recomputeModifiers();
      pushNews(state.day, 'boon', '机缘入体·' + def.name + '：' + def.desc);
      return { ok: true, id: def.id, name: def.name };
    }

    // 放弃当前机缘（消耗本局放弃机会）
    function waiveBoon(stashIndex) {
      var ref = resolveOfferRef(stashIndex);
      if (!ref) return { ok: false, reason: 'noOffer', message: '当前没有待选机缘' };
      if (state.boonWaiveUsed >= state.boonWaiveMax) {
        return { ok: false, reason: 'waive', message: '放弃机会已用尽' };
      }
      state.boonWaiveUsed += 1;
      clearOfferRef(ref);
      pushNews(state.day, 'boon', '机缘擦肩而过——放弃了此次机缘。');
      return { ok: true, used: state.boonWaiveUsed, max: state.boonWaiveMax };
    }

    // 暂存当前机缘至待选队列（上限 state.boonStashMax，不阻塞后续里程碑）
    function stashBoon() {
      if (!state.boonOffer) return { ok: false, reason: 'noOffer', message: '当前没有待选机缘' };
      var stashCap = state.boonStashMax || BOON_STASH_MAX;
      if (state.boonStash.length >= stashCap) {
        return { ok: false, reason: 'stashFull', message: '暂存已满（' + stashCap + '）' };
      }
      state.boonStash.push(state.boonOffer);
      state.boonOffer = null;
      state.boonNextDay = state.day + BOON_COOLDOWN_DAYS;
      pushNews(state.day, 'boon', '机缘暂存待择（' + state.boonStash.length + '/' + stashCap + '）。');
      return { ok: true, count: state.boonStash.length };
    }

    // ---- §5.8B B1/B2：天庭九重天 / 地府十殿 每日演化 ----
    function tickRealmTimedEffects() {
      if (!state.timedEvents.length) return;
      var changed = false;
      for (var ti = state.timedEvents.length - 1; ti >= 0; ti--) {
        state.timedEvents[ti].daysLeft -= 1;
        if (state.timedEvents[ti].daysLeft <= 0) {
          state.timedEvents.splice(ti, 1);
          changed = true;
        }
      }
      if (changed) recomputeModifiers();
    }

    function heavenPalaceStats(hs) {
      var bases = WorldData.HEAVEN_PALACES;
      var byId = {};
      var layers = [];
      for (var l = 1; l <= 9; l++) layers.push({ layer: l, pop: 0, I: 0, S: 0, R: 0, D: 0, ratio: 0, palaceIds: [] });
      var tS = 0, tI = 0, tR = 0, tD = 0, tPop = 0;
      for (var i = 0; i < bases.length; i++) {
        var base = bases[i];
        var ps = hs.palaces[base.id];
        var S = 0, I = 0, R = 0, D = 0;
        for (var c = 0; c < HEAVEN_CLASSES.length; c++) {
          var comp = ps[HEAVEN_CLASSES[c]];
          S += comp.S; I += comp.I; R += comp.R; D += comp.D;
        }
        var pop = S + I + R + D;
        byId[base.id] = {
          base: base, pop: pop, S: S, I: I, R: R, D: D,
          ratio: pop > 0 ? I / pop : 0,
          ever: S < pop - 1e-9
        };
        var lay = layers[base.layer - 1];
        lay.pop += pop; lay.I += I; lay.S += S; lay.R += R; lay.D += D;
        lay.palaceIds.push(base.id);
        tS += S; tI += I; tR += R; tD += D; tPop += pop;
      }
      for (var k = 0; k < layers.length; k++) {
        layers[k].ratio = layers[k].pop > 0 ? layers[k].I / layers[k].pop : 0;
      }
      return {
        byId: byId, layers: layers,
        totalPop: tPop, totalI: tI, totalS: tS, totalR: tR, totalD: tD,
        ratio: tPop > 0 ? tI / tPop : 0
      };
    }

    function heavenNeighborMax(stats, gates) {
      var out = {};
      var bases = WorldData.HEAVEN_PALACES;
      for (var i = 0; i < bases.length; i++) out[bases[i].id] = 0;
      for (var r = 0; r < WorldData.HEAVEN_ROUTES.length; r++) {
        var route = WorldData.HEAVEN_ROUTES[r];
        if (route.type === 'bridge' && !gates[route.gate - 1]) continue;
        var ra = stats.byId[route.a].ratio;
        var rb = stats.byId[route.b].ratio;
        if (rb > out[route.a]) out[route.a] = rb;
        if (ra > out[route.b]) out[route.b] = ra;
      }
      return out;
    }

    function heavenIncense(incenseCount) {
      return {
        suscept: Math.min(HEAVEN_INCENSE_SUSCEPT_CAP, Math.pow(HEAVEN_INCENSE_SUSCEPT, incenseCount)),
        purge: Math.max(HEAVEN_INCENSE_PURGE_FLOOR, Math.pow(HEAVEN_INCENSE_PURGE, incenseCount))
      };
    }

    function heavenPurgeRate(hs, stats) {
      var eyeHot = 0;
      for (var i = 0; i < WorldData.HEAVEN_PALACES.length; i++) {
        var base = WorldData.HEAVEN_PALACES[i];
        if (!base.eye) continue;
        if (stats.byId[base.id].ratio >= HEAVEN_EYE_HOT_RATIO) eyeHot++;
      }
      var inc = heavenIncense(hs.incenseCount);
      var diff = REALM_PURGE_DIFF[state.difficulty] || 1;
      var slow = Math.max(0, 1 - HEAVEN_EYE_SLOW_STEP * eyeHot);
      var bonus = hs.daosway ? 1 : HEAVEN_PURGE_BONUS_LOCKED;
      return {
        rate: (100 / REALM_BASE_DAYS) * slow * bonus * inc.purge * diff,
        eyeHot: eyeHot, slow: slow, bonus: bonus,
        incensePurge: inc.purge, incenseSuscept: inc.suscept, diffMult: diff
      };
    }

    function tickHeaven() {
      var hs = state.heaven;
      if (!hs) return;
      state.day += 1;
      hs.day += 1;
      tickRealmTimedEffects();
      hs.incenseCount = Math.floor(hs.day / HEAVEN_INCENSE_PERIOD);
      var attrs = state.attributes;
      var mods = state.modifiers;
      var diff = currentDifficulty();
      var spreadDiff = REALM_SPREAD_DIFF[state.difficulty] || 1;
      var baseInterval = REALM_STRIKE_INTERVAL[state.difficulty] || REALM_STRIKE_INTERVAL.normal;

      var startStats = heavenPalaceStats(hs);
      var weakened = startStats.byId.leibu.ever && startStats.byId.leichi.ever;

      // 天门锁重：相邻重天云桥（gate g=2..8 由 g+1 重天整层感染率驱动）
      for (var g = 2; g <= 8; g++) {
        var lowerRatio = startStats.layers[g].ratio;
        if (hs.gates[g - 1]) {
          if (lowerRatio < REALM_GATE_CLOSE) {
            hs.gates[g - 1] = false;
            pushNews(state.day, 'milestone', '第' + (g + 1) + '重天疫气消退，通往第' + g + '重天的天门重封。');
          }
        } else if (lowerRatio >= REALM_GATE_OPEN) {
          hs.gates[g - 1] = true;
          pushNews(state.day, 'milestone', '第' + (g + 1) + '重天疫气弥漫，通往第' + g + '重天的天门开启。');
        }
      }

      // 大道动摇：九重～二重 15 宫全部曾染疫 且 全庭当前感染率 ≥ 40%
      if (!hs.daosway) {
        var all15 = true;
        for (var di = 0; di < WorldData.HEAVEN_PALACES.length; di++) {
          var dbase = WorldData.HEAVEN_PALACES[di];
          if (dbase.layer >= 2 && !startStats.byId[dbase.id].ever) { all15 = false; break; }
        }
        if (all15 && startStats.ratio >= HEAVEN_DAOSWAY_RATIO) {
          hs.daosway = true;
          hs.gates[0] = true;
          pushNews(state.day, 'milestone', '大道动摇：九重天尽染，大道镇压失效，一重天云桥开启！');
        }
      }

      // 天雷诛邪：每 12 日（easy 15 / hard 9）锁定感染率最高重天
      hs.strikeTimer -= 1;
      if (hs.strikeTimer <= 0) {
        var targetLayer = 0, bestRatio = 0;
        for (var li = 0; li < startStats.layers.length; li++) {
          var lay = startStats.layers[li];
          if (lay.I > 0 && lay.ratio > bestRatio) { bestRatio = lay.ratio; targetLayer = li + 1; }
        }
        var nextInterval = baseInterval * (weakened ? 2 : 1);
        if (targetLayer > 0) {
          var frac = weakened ? REALM_STRIKE_REDUCE / 2 : REALM_STRIKE_REDUCE;
          var layerTotalI = startStats.layers[targetLayer - 1].I;
          var cutTotal = Math.max(1, layerTotalI * frac);
          if (cutTotal > layerTotalI) cutTotal = layerTotalI;
          var layIds = startStats.layers[targetLayer - 1].palaceIds;
          for (var ti2 = 0; ti2 < layIds.length; ti2++) {
            var ps2 = hs.palaces[layIds[ti2]];
            for (var c2 = 0; c2 < HEAVEN_CLASSES.length; c2++) {
              var comp2 = ps2[HEAVEN_CLASSES[c2]];
              if (comp2.I <= 0) continue;
              var piece = cutTotal * (comp2.I / layerTotalI);
              if (piece > comp2.I) piece = comp2.I;
              comp2.I -= piece;
              comp2.R += piece;
            }
          }
          hs.thunder = { layer: targetLayer, daysLeft: REALM_STRIKE_DAYS };
          hs.strikeCount += 1;
          hs.strikeTimer = nextInterval;
          pushNews(state.day, 'milestone', '天雷诛邪：天雷锁定第' + targetLayer + '重天，疫气受挫。');
        } else {
          hs.strikeTimer = nextInterval;
        }
      }

      // 传播与 SIRD
      var neighborMax = heavenNeighborMax(startStats, hs.gates);
      var inc = heavenIncense(hs.incenseCount);
      var pressure = hs.daosway ? 1 : HEAVEN_PRESSURE_LOCKED;
      var suppressedLayer = (hs.thunder && hs.thunder.daysLeft > 0) ? hs.thunder.layer : 0;
      var betaBase = BASE_BETA * Math.max(0, attrs.infectivity) * REALM_BETA_MULT;
      var gamma = BASE_RECOVERY * REALM_GAMMA_MULT * Math.max(0.15, 1 + mods.recoveryMult);
      var alpha = BASE_DEATH * Math.max(0, attrs.lethality) * REALM_ALPHA_MULT * Math.max(0, 1 + mods.deathMult);
      var removeRate = gamma + alpha;
      var recoverShare = removeRate > 0 ? gamma / removeRate : 1;
      var layerSuscepts = {};
      for (var lsi = 0; lsi < WorldData.HEAVEN_LAYERS.length; lsi++) {
        layerSuscepts[WorldData.HEAVEN_LAYERS[lsi].layer] = WorldData.HEAVEN_LAYERS[lsi].suscept;
      }
      var totalNew = 0;
      for (var pi = 0; pi < WorldData.HEAVEN_PALACES.length; pi++) {
        var pbase = WorldData.HEAVEN_PALACES[pi];
        var pstats = startStats.byId[pbase.id];
        var prevFactor = Math.max(pstats.ratio, neighborMax[pbase.id] * REALM_NEIGHBOR_CARRY);
        if (prevFactor <= 0) continue;
        var force = betaBase * prevFactor * pressure;
        if (suppressedLayer && pbase.layer === suppressedLayer) force *= REALM_STRIKE_SUPPRESS;
        var layerSus = layerSuscepts[pbase.layer] || 1;
        var comps = hs.palaces[pbase.id];
        for (var ci = 0; ci < 2; ci++) {
          var cls = HEAVEN_CLASSES[ci];
          var comp = comps[cls];
          if (comp.S <= 0 && comp.I <= 0) continue;
          var pVal = force * layerSus * HEAVEN_IMMORTAL_SUSCEPT[cls] * inc.suscept * spreadDiff;
          if (pVal < 0) pVal = 0;
          if (pVal > 1) pVal = 1;
          var newInf = comp.S * pVal;
          if (!isFinite(newInf) || newInf < 0) newInf = 0;
          if (newInf > comp.S) newInf = comp.S;
          var removed = removeRate * comp.I;
          if (!isFinite(removed) || removed < 0) removed = 0;
          if (removed > comp.I) removed = comp.I;
          var recover = removed * recoverShare;
          comp.S -= newInf;
          comp.I += newInf - removed;
          comp.R += recover;
          comp.D += removed - recover;
          if (comp.S < 0) comp.S = 0;
          if (comp.I < 0) comp.I = 0;
          totalNew += newInf;
        }
        // 大罗（昊天）：未动摇不染；动摇后按伯努利判定
        if (pbase.daluo > 0 && hs.daosway && !hs.daluoEver) {
          var dl = comps.daluo;
          if (dl.S > 0) {
            var pDaluo = force * layerSus * HEAVEN_IMMORTAL_SUSCEPT.daluo * spreadDiff;
            if (pDaluo < 0) pDaluo = 0;
            if (pDaluo > 1) pDaluo = 1;
            if (rng.next() < pDaluo) {
              dl.S = 0; dl.I = pbase.daluo; dl.R = 0; dl.D = 0;
              hs.daluoEver = true;
              pushNews(state.day, 'milestone', '大罗宫昊天染疫！九霄震动。');
            }
          }
        }
      }
      if (totalNew > 0) state.totalInfectedEver += totalNew;
      var realmDnaGain = dnaDailyGain(totalNew, state.day, mods, diff);
      state.dna += realmDnaGain;
      state.dnaLastGain = realmDnaGain;

      // 周天净世
      var afterStats = heavenPalaceStats(hs);
      var purgeInfo = heavenPurgeRate(hs, afterStats);
      hs.purge = Math.min(100, hs.purge + purgeInfo.rate);

      if (hs.thunder.daysLeft > 0) hs.thunder.daysLeft -= 1;

      // 新闻里程碑
      for (var ni = 0; ni < WorldData.HEAVEN_PALACES.length; ni++) {
        var nb = WorldData.HEAVEN_PALACES[ni];
        if (afterStats.byId[nb.id].ever && !startStats.byId[nb.id].ever) {
          announceOnce('heavenEver_' + nb.id, nb.name + '出现疫气。');
        }
      }
      if (hs.incenseCount > 0) announceOnce('heavenIncense1', '香火断绝：入天庭已满四十五日，道心渐蒙，仙神易染。');
      if (hs.purge >= 25) announceOnce('heavenPurge25', '周天净世已行四分有一，诸宫清光渐盛。');
      if (hs.purge >= 50) announceOnce('heavenPurge50', '周天净世过半，疫气渐被涤荡。');
      if (hs.purge >= 75) announceOnce('heavenPurge75', '周天净世只余最后关头，诸宫待净。');

      // 结局判定（先胜后败）
      if (hs.daluoEver) {
        finish('won', 'heaven_win');
      } else if (hs.purge >= 100) {
        hs.purge = 100;
        finish('lost', 'heaven_purge');
      } else if (state.day >= MAX_DAYS + REALM_MAX_EXTRA_DAYS) {
        finish('lost', 'timeout');
      }
    }

    function underworldNodeStats(uw) {
      var bases = WorldData.UNDERWORLD_NODES;
      var byId = {};
      var tS = 0, tI = 0, tR = 0, tD = 0, tPop = 0;
      for (var i = 0; i < bases.length; i++) {
        var base = bases[i];
        var ps = uw.nodes[base.id];
        var S = 0, I = 0, R = 0, D = 0;
        for (var c = 0; c < GHOST_CLASSES.length; c++) {
          var comp = ps[GHOST_CLASSES[c]];
          S += comp.S; I += comp.I; R += comp.R; D += comp.D;
        }
        var pop = S + I + R + D;
        byId[base.id] = {
          base: base, pop: pop, S: S, I: I, R: R, D: D,
          ratio: pop > 0 ? I / pop : 0,
          ever: S < pop - 1e-9
        };
        tS += S; tI += I; tR += R; tD += D; tPop += pop;
      }
      var hotHalls = 0;
      var halls = [];
      for (var h = 0; h < bases.length; h++) {
        if (bases[h].kind !== 'hall') continue;
        var info = byId[bases[h].id];
        halls.push({ base: bases[h], info: info });
        if (info.ratio >= UNDERWORLD_LOTUS_HOT_RATIO) hotHalls++;
      }
      var zhenhunCount = 0;
      for (var y = 0; y < uw.yanwangEver.length; y++) {
        if (!uw.yanwangEver[y]) zhenhunCount++;
      }
      return {
        byId: byId, halls: halls, hotHalls: hotHalls, zhenhunCount: zhenhunCount,
        totalPop: tPop, totalI: tI, totalS: tS, totalR: tR, totalD: tD,
        ratio: tPop > 0 ? tI / tPop : 0
      };
    }

    function underworldNeighborMax(stats, uw) {
      var out = {};
      var bases = WorldData.UNDERWORLD_NODES;
      for (var i = 0; i < bases.length; i++) out[bases[i].id] = 0;
      for (var r = 0; r < WorldData.UNDERWORLD_ROUTES.length; r++) {
        var route = WorldData.UNDERWORLD_ROUTES[r];
        if (route.type === 'door' && !uw.doors[route.door - 1]) continue;
        if (route.type === 'backdoor' && !uw.backdoor) continue;
        var ra = stats.byId[route.a].ratio;
        var rb = stats.byId[route.b].ratio;
        if (rb > out[route.a]) out[route.a] = rb;
        if (ra > out[route.b]) out[route.b] = ra;
      }
      return out;
    }

    function underworldLotusRate(uw, stats) {
      var blocks = stats.hotHalls >= UNDERWORLD_LOTUS_HOT_HALLS
        ? Math.min(UNDERWORLD_LOTUS_SLOW_MAX, stats.hotHalls - 2) : 0;
      var slow = Math.max(0, 1 - UNDERWORLD_LOTUS_SLOW_STEP * blocks);
      var zh = 1 + UNDERWORLD_ZHENHUN_LOTUS * stats.zhenhunCount;
      var diff = REALM_PURGE_DIFF[state.difficulty] || 1;
      return {
        rate: (100 / REALM_BASE_DAYS) * slow * zh * diff,
        blocks: blocks, slow: slow, zhenhunLotus: zh, diffMult: diff, hotHalls: stats.hotHalls
      };
    }

    function tickUnderworld() {
      var uw = state.underworld;
      if (!uw) return;
      state.day += 1;
      uw.day += 1;
      tickRealmTimedEffects();
      var attrs = state.attributes;
      var mods = state.modifiers;
      var diff = currentDifficulty();
      var spreadDiff = REALM_SPREAD_DIFF[state.difficulty] || 1;
      var baseInterval = REALM_STRIKE_INTERVAL[state.difficulty] || REALM_STRIKE_INTERVAL.normal;

      var startStats = underworldNodeStats(uw);

      // 殿门链：door d 由 h_d 当前感染率驱动；后门需九殿曾染疫
      for (var d = 1; d <= 9; d++) {
        var hallInfo = startStats.byId['h' + d];
        if (uw.doors[d - 1]) {
          if (hallInfo.ratio < REALM_GATE_CLOSE) {
            uw.doors[d - 1] = false;
            pushNews(state.day, 'milestone', '第' + d + '殿疫气消退，通往下一殿的殿门重封。');
          }
        } else if (hallInfo.ratio >= REALM_GATE_OPEN) {
          uw.doors[d - 1] = true;
          pushNews(state.day, 'milestone', '第' + d + '殿疫气弥漫，通往' + (d + 1) + '殿的殿门开启。');
        }
      }
      if (!uw.backdoor && startStats.byId.h9.ever) {
        uw.backdoor = true;
        pushNews(state.day, 'milestone', '九殿曾染疫气，后门直通轮回台。');
      }

      // 轮回失序：轮回台当前感染率 ≥ 20%
      uw.reorder = startStats.byId.lunhui.ratio >= UNDERWORLD_REORDER_RATIO;
      if (uw.reorder) announceOnce('underworldReorder', '轮回失序：轮回台染疫过重，已愈者返归易感。');

      // 阴差缉疫：每 12 日（easy 15 / hard 9）锁定感染率最高节点
      var weakened = uw.yanwangEver[0] && uw.yanwangEver[9];
      uw.strikeTimer -= 1;
      if (uw.strikeTimer <= 0) {
        var targetId = '', bestRatio = 0;
        for (var ni = 0; ni < WorldData.UNDERWORLD_NODES.length; ni++) {
          var nb = WorldData.UNDERWORLD_NODES[ni];
          var ninfo = startStats.byId[nb.id];
          if (ninfo.I > 0 && ninfo.ratio > bestRatio) { bestRatio = ninfo.ratio; targetId = nb.id; }
        }
        var nextInt = baseInterval * (weakened ? 2 : 1);
        if (targetId) {
          var frac = weakened ? REALM_STRIKE_REDUCE / 2 : REALM_STRIKE_REDUCE;
          var nodeTotalI = startStats.byId[targetId].I;
          var nodeComp = uw.nodes[targetId];
          var reduced = 0;
          var yw = nodeComp.yanwang;
          if (yw.I > 0) { yw.I = 0; yw.R = 1; reduced = 1; }
          var contI = nodeComp.panguan.I + nodeComp.yinchai.I + nodeComp.guizu.I;
          var targetCut = nodeTotalI * frac;
          if (targetCut < 1) targetCut = 1;
          var cutCont = Math.min(contI, Math.max(0, targetCut - reduced));
          if (cutCont > 0 && contI > 0) {
            var share = cutCont / contI;
            for (var gi = 1; gi < GHOST_CLASSES.length; gi++) {
              var gc = nodeComp[GHOST_CLASSES[gi]];
              if (gc.I <= 0) continue;
              var piece = gc.I * share;
              gc.I -= piece;
              gc.R += piece;
            }
          }
          uw.strike = { node: targetId, daysLeft: REALM_STRIKE_DAYS };
          uw.strikeCount += 1;
          uw.strikeTimer = nextInt;
          pushNews(state.day, 'milestone', '阴差缉疫：' + WorldData.UNDERWORLD_BY_ID[targetId].name + ' 疫气受缉。');
        } else {
          uw.strikeTimer = nextInt;
        }
      }

      // 传播与 SIRD
      var neighborMax = underworldNeighborMax(startStats, uw);
      var forcePressure = Math.pow(UNDERWORLD_ZHENHUN_FORCE, startStats.zhenhunCount);
      var suppressedNode = (uw.strike && uw.strike.daysLeft > 0) ? uw.strike.node : '';
      var betaBase = BASE_BETA * Math.max(0, attrs.infectivity) * REALM_BETA_MULT;
      var gamma = BASE_RECOVERY * REALM_GAMMA_MULT * Math.max(0.15, 1 + mods.recoveryMult);
      var alpha = BASE_DEATH * Math.max(0, attrs.lethality) * REALM_ALPHA_MULT * Math.max(0, 1 + mods.deathMult);
      var removeRate = gamma + alpha;
      var recoverShare = removeRate > 0 ? gamma / removeRate : 1;
      var totalNew = 0;
      for (var pi = 0; pi < WorldData.UNDERWORLD_NODES.length; pi++) {
        var nbase = WorldData.UNDERWORLD_NODES[pi];
        var nstats = startStats.byId[nbase.id];
        var prevFactor = Math.max(nstats.ratio, neighborMax[nbase.id] * REALM_NEIGHBOR_CARRY);
        if (prevFactor <= 0) continue;
        var force = betaBase * prevFactor * forcePressure;
        if (suppressedNode && nbase.id === suppressedNode) force *= REALM_STRIKE_SUPPRESS;
        var ncomps = uw.nodes[nbase.id];
        // 阎王：每殿 1 位，伯努利感染与整数恢复/死亡
        if (nbase.yanwang > 0) {
          var ycomp = ncomps.yanwang;
          if (ycomp.S > 0) {
            var pY = force * nbase.suscept * GHOST_SUSCEPT.yanwang * spreadDiff;
            if (pY < 0) pY = 0;
            if (pY > 1) pY = 1;
            if (rng.next() < pY) {
              ycomp.S = 0; ycomp.I = nbase.yanwang;
              if (!uw.yanwangEver[nbase.hall - 1]) {
                uw.yanwangEver[nbase.hall - 1] = true;
                pushNews(state.day, 'milestone', '十殿阎王·' + nbase.king + '染疫！十殿镇魂渐弱。');
              }
              totalNew += nbase.yanwang;
            }
          } else if (ycomp.I > 0) {
            var roll = rng.next();
            if (roll < gamma) {
              ycomp.I = 0; ycomp.R = nbase.yanwang;
            } else if (roll < removeRate) {
              ycomp.I = 0; ycomp.D = nbase.yanwang;
            }
          }
        }
        // 判官 / 阴差 / 鬼卒游魂：连续 SIRD
        for (var ci = 1; ci < GHOST_CLASSES.length; ci++) {
          var cls = GHOST_CLASSES[ci];
          var comp = ncomps[cls];
          if (comp.S <= 0 && comp.I <= 0) continue;
          var pVal = force * nbase.suscept * GHOST_SUSCEPT[cls] * spreadDiff;
          if (pVal < 0) pVal = 0;
          if (pVal > 1) pVal = 1;
          var newInf = comp.S * pVal;
          if (!isFinite(newInf) || newInf < 0) newInf = 0;
          if (newInf > comp.S) newInf = comp.S;
          var removed = removeRate * comp.I;
          if (!isFinite(removed) || removed < 0) removed = 0;
          if (removed > comp.I) removed = comp.I;
          var rec = removed * recoverShare;
          comp.S -= newInf;
          comp.I += newInf - removed;
          comp.R += rec;
          comp.D += removed - rec;
          if (comp.S < 0) comp.S = 0;
          if (comp.I < 0) comp.I = 0;
          totalNew += newInf;
        }
      }
      if (totalNew > 0) state.totalInfectedEver += totalNew;
      var realmDnaGain = dnaDailyGain(totalNew, state.day, mods, diff);
      state.dna += realmDnaGain;
      state.dnaLastGain = realmDnaGain;

      // 轮回失序：全府已愈按 0.5%/日回流易感（阎王已愈不回流）
      if (uw.reorder) {
        for (var ri = 0; ri < WorldData.UNDERWORLD_NODES.length; ri++) {
          var rnode = uw.nodes[WorldData.UNDERWORLD_NODES[ri].id];
          for (var ci2 = 1; ci2 < GHOST_CLASSES.length; ci2++) {
            var rcomp = rnode[GHOST_CLASSES[ci2]];
            if (rcomp.R > 0) {
              var back = rcomp.R * UNDERWORLD_REORDER_RATE;
              rcomp.R -= back;
              rcomp.S += back;
            }
          }
        }
      }

      var afterStats = underworldNodeStats(uw);
      // 莲花池
      var lotusInfo = underworldLotusRate(uw, afterStats);
      uw.lotus = Math.min(100, uw.lotus + lotusInfo.rate);

      if (uw.strike.daysLeft > 0) uw.strike.daysLeft -= 1;

      // 新闻里程碑
      for (var ni2 = 0; ni2 < WorldData.UNDERWORLD_NODES.length; ni2++) {
        var nb2 = WorldData.UNDERWORLD_NODES[ni2];
        if (afterStats.byId[nb2.id].ever && !startStats.byId[nb2.id].ever) {
          announceOnce('underworldEver_' + nb2.id, nb2.name + '出现疫气。');
        }
      }
      if (lotusInfo.blocks > 0) announceOnce('underworldLotusSlow', '度化受阻：十殿染疫逾重，莲花池度化渐缓。');
      if (uw.lotus >= 25) announceOnce('underworldLotus25', '莲花池度化已行四分有一，金莲微绽。');
      if (uw.lotus >= 50) announceOnce('underworldLotus50', '莲花池度化过半，地藏王眉目微动。');
      if (uw.lotus >= 75) announceOnce('underworldLotus75', '莲花池金莲将放，地藏王行将苏醒。');

      // 结局判定（先胜后败）
      var allKingsEver = true;
      for (var yi = 0; yi < uw.yanwangEver.length; yi++) {
        if (!uw.yanwangEver[yi]) { allKingsEver = false; break; }
      }
      if (allKingsEver) {
        finish('won', 'underworld_win');
      } else if (uw.lotus >= 100) {
        uw.lotus = 100;
        finish('lost', 'underworld_awaken');
      } else if (state.day >= MAX_DAYS + REALM_MAX_EXTRA_DAYS) {
        finish('lost', 'timeout');
      }
    }

    function getRealmInfo() {
      if (state.phase === 'heaven' && state.heaven) {
        var hs = state.heaven;
        var hstats = heavenPalaceStats(hs);
        var inc = heavenIncense(hs.incenseCount);
        var purgeInfo = heavenPurgeRate(hs, hstats);
        var baseInt = REALM_STRIKE_INTERVAL[state.difficulty] || REALM_STRIKE_INTERVAL.normal;
        var weakened = hstats.byId.leibu.ever && hstats.byId.leichi.ever;
        var palaces = [];
        var zhenAgg = { pop: 0, S: 0, I: 0, R: 0, D: 0 };
        var jinAgg = { pop: 0, S: 0, I: 0, R: 0, D: 0 };
        for (var i = 0; i < WorldData.HEAVEN_PALACES.length; i++) {
          var base = WorldData.HEAVEN_PALACES[i];
          var info = hstats.byId[base.id];
          var ps = hs.palaces[base.id];
          palaces.push({
            id: base.id, name: base.name, layer: base.layer, x: base.x, y: base.y, glyph: base.glyph,
            eye: !!base.eye, thunder: !!base.thunder, pop: info.pop,
            S: info.S, I: info.I, R: info.R, D: info.D, ratio: info.ratio, ever: info.ever,
            zhen: { pop: base.zhen || 0, S: ps.zhen.S, I: ps.zhen.I, R: ps.zhen.R, D: ps.zhen.D },
            jin: { pop: base.jin || 0, S: ps.jin.S, I: ps.jin.I, R: ps.jin.R, D: ps.jin.D },
            daluo: { pop: base.daluo || 0, S: ps.daluo.S, I: ps.daluo.I, R: ps.daluo.R, D: ps.daluo.D }
          });
          zhenAgg.pop += base.zhen || 0; zhenAgg.S += ps.zhen.S; zhenAgg.I += ps.zhen.I; zhenAgg.R += ps.zhen.R; zhenAgg.D += ps.zhen.D;
          jinAgg.pop += base.jin || 0; jinAgg.S += ps.jin.S; jinAgg.I += ps.jin.I; jinAgg.R += ps.jin.R; jinAgg.D += ps.jin.D;
        }
        var layers = [];
        for (var l = 0; l < WorldData.HEAVEN_LAYERS.length; l++) {
          var lb = WorldData.HEAVEN_LAYERS[l];
          var ls = hstats.layers[lb.layer - 1];
          layers.push({
            layer: lb.layer, name: lb.name, short: lb.short, suscept: lb.suscept,
            pop: ls.pop, I: ls.I, ratio: ls.ratio,
            thunder: hs.thunder.layer === lb.layer && hs.thunder.daysLeft > 0
          });
        }
        return {
          realm: 'heaven',
          day: hs.day,
          purge: hs.purge,
          purgeRate: purgeInfo.rate,
          eyeHot: purgeInfo.eyeHot,
          eyeSlow: HEAVEN_EYE_SLOW_STEP * purgeInfo.eyeHot,
          pressure: hs.daosway ? 1 : HEAVEN_PRESSURE_LOCKED,
          daosway: hs.daosway,
          daluoEver: hs.daluoEver,
          gates: hs.gates.slice(),
          incenseCount: hs.incenseCount,
          incenseSuscept: inc.suscept,
          incensePurge: inc.purge,
          incenseNext: HEAVEN_INCENSE_PERIOD - (hs.day % HEAVEN_INCENSE_PERIOD),
          strikeTimer: hs.strikeTimer,
          strikeInterval: baseInt * (weakened ? 2 : 1),
          weakened: weakened,
          thunder: { layer: hs.thunder.layer, daysLeft: hs.thunder.daysLeft },
          strikeCount: hs.strikeCount,
          totalPop: hstats.totalPop, totalS: hstats.totalS, totalI: hstats.totalI, totalR: hstats.totalR, totalD: hstats.totalD,
          ratio: hstats.ratio,
          palaces: palaces,
          layers: layers,
          classes: {
            zhen: zhenAgg,
            jin: jinAgg,
            daluo: {
              pop: 1, S: hs.palaces.daluo.daluo.S, I: hs.palaces.daluo.daluo.I,
              R: hs.palaces.daluo.daluo.R, D: hs.palaces.daluo.daluo.D,
              ever: hs.daluoEver, name: '昊天'
            }
          }
        };
      }
      if (state.phase === 'underworld' && state.underworld) {
        var uw = state.underworld;
        var ustats = underworldNodeStats(uw);
        var lot = underworldLotusRate(uw, ustats);
        var baseInt2 = REALM_STRIKE_INTERVAL[state.difficulty] || REALM_STRIKE_INTERVAL.normal;
        var wk = uw.yanwangEver[0] && uw.yanwangEver[9];
        var nodes = [];
        var agg = {};
        for (var c0 = 0; c0 < GHOST_CLASSES.length; c0++) agg[GHOST_CLASSES[c0]] = { pop: 0, S: 0, I: 0, R: 0, D: 0 };
        for (var ni = 0; ni < WorldData.UNDERWORLD_NODES.length; ni++) {
          var nb = WorldData.UNDERWORLD_NODES[ni];
          var ninfo = ustats.byId[nb.id];
          var nps = uw.nodes[nb.id];
          var nEntry = {
            id: nb.id, name: nb.name, short: nb.short, kind: nb.kind, hall: nb.hall || 0, king: nb.king || '',
            x: nb.x, y: nb.y, glyph: nb.glyph, suscept: nb.suscept, azure: !!nb.azure,
            labelPos: nb.labelPos || 'right', dizang: nb.dizang || 0,
            pop: ninfo.pop, S: ninfo.S, I: ninfo.I, R: ninfo.R, D: ninfo.D, ratio: ninfo.ratio, ever: ninfo.ever
          };
          for (var ci3 = 0; ci3 < GHOST_CLASSES.length; ci3++) {
            var ck = GHOST_CLASSES[ci3];
            var cp = nps[ck];
            nEntry[ck] = { pop: nb[ck] || 0, S: cp.S, I: cp.I, R: cp.R, D: cp.D };
            agg[ck].pop += nb[ck] || 0;
            agg[ck].S += cp.S; agg[ck].I += cp.I; agg[ck].R += cp.R; agg[ck].D += cp.D;
          }
          nodes.push(nEntry);
        }
        var halls = [];
        for (var hi = 0; hi < ustats.halls.length; hi++) {
          var hb = ustats.halls[hi].base;
          var hinfo = ustats.halls[hi].info;
          halls.push({
            id: hb.id, hall: hb.hall, name: hb.name, short: hb.short, king: hb.king,
            pop: hinfo.pop, I: hinfo.I, ratio: hinfo.ratio, ever: hinfo.ever,
            yanwangEver: uw.yanwangEver[hb.hall - 1],
            hot: hinfo.ratio >= UNDERWORLD_LOTUS_HOT_RATIO
          });
        }
        return {
          realm: 'underworld',
          day: uw.day,
          lotus: uw.lotus,
          lotusRate: lot.rate,
          lotusBlocks: lot.blocks,
          lotusSlow: lot.slow,
          hotHalls: ustats.hotHalls,
          zhenhunCount: ustats.zhenhunCount,
          zhenhunForce: Math.pow(UNDERWORLD_ZHENHUN_FORCE, ustats.zhenhunCount),
          zhenhunLotus: lot.zhenhunLotus,
          doors: uw.doors.slice(),
          backdoor: uw.backdoor,
          reorder: uw.reorder,
          yanwangEver: uw.yanwangEver.slice(),
          yanwangEverCount: 10 - ustats.zhenhunCount,
          strikeTimer: uw.strikeTimer,
          strikeInterval: baseInt2 * (wk ? 2 : 1),
          weakened: wk,
          strike: { node: uw.strike.node, daysLeft: uw.strike.daysLeft },
          strikeCount: uw.strikeCount,
          totalPop: ustats.totalPop, totalS: ustats.totalS, totalI: ustats.totalI, totalR: ustats.totalR, totalD: ustats.totalD,
          ratio: ustats.ratio,
          nodes: nodes,
          halls: halls,
          classes: {
            yanwang: agg.yanwang,
            panguan: agg.panguan,
            yinchai: agg.yinchai,
            guizu: agg.guizu,
            dizang: { pop: 1, awake: state.ending === 'underworld_awaken' }
          }
        };
      }
      return null;
    }

    // 每日演化：本地 SIRD + 三属性 + 升级修正 + 跨地区播散 + DNA 收入
    // DNA 日收入 = 保底滴流（随天数缓升）+ 新增病例收入（半饱和、边际递减，后期封顶），再乘 dnaMult 与难度
    function dnaDailyGain(totalNew, day, mods, diff) {
      var trickle = Math.min(DNA_TRICKLE_CAP, DNA_TRICKLE_BASE + DNA_TRICKLE_DAY * Math.max(0, day));
      var caseGain = totalNew > 0 ? DNA_CASE_MAX * totalNew / (totalNew + DNA_CASE_HALF) : 0;
      return (trickle + caseGain) * Math.max(0, 1 + mods.dnaMult) * diff.dnaGain;
    }

    function globalRatios() {
      var si = 0, sd = 0;
      for (var i = 0; i < state.regions.length; i++) {
        si += state.regions[i].I;
        sd += state.regions[i].D;
      }
      return {
        sumI: si, sumD: sd,
        iRatio: si / WORLD_POP, dRatio: sd / WORLD_POP,
        cumRatio: state.totalInfectedEver / WORLD_POP
      };
    }

    function tick() {
      if (state.status !== 'playing') return;
      if (state.phase === 'heaven') { tickHeaven(); return; }
      if (state.phase === 'underworld') { tickUnderworld(); return; }
      if (state.phase !== 'mortal') return;
      state.day += 1;
      var diff = currentDifficulty();
      var attrs = state.attributes;
      var mods = state.modifiers;
      var totalNew = 0;

      // 临时事件效果倒计时，到期后重算修正
      if (state.timedEvents.length) {
        var timedChanged = false;
        for (var ti = state.timedEvents.length - 1; ti >= 0; ti--) {
          state.timedEvents[ti].daysLeft -= 1;
          if (state.timedEvents[ti].daysLeft <= 0) {
            state.timedEvents.splice(ti, 1);
            timedChanged = true;
          }
        }
        if (timedChanged) {
          recomputeModifiers();
          mods = state.modifiers;
        }
      }

      // 免疫逃逸：部分康复者抗体消退，重新变为易感者
      if (mods.waning > 0) {
        var wrate = Math.min(0.5, mods.waning);
        for (var wi = 0; wi < state.regions.length; wi++) {
          var wr = state.regions[wi];
          if (wr.R > 0) {
            var back = wr.R * wrate;
            wr.R -= back;
            wr.S += back;
          }
        }
      }

      for (var i = 0; i < state.regions.length; i++) {
        var r = state.regions[i];
        if (r.I <= 0) continue;

        var rates = rateFor(r, attrs, mods);

        // 新增感染：beta * S * I / N
        var newInf = rates.beta * (r.I / r.pop) * r.S;
        if (!isFinite(newInf) || newInf < 0) newInf = 0;
        if (newInf > r.S) newInf = r.S;

        // 移除：康复 + 死亡，不超过当前感染者
        var removedTotal = (rates.gamma + rates.alpha) * r.I;
        if (!isFinite(removedTotal) || removedTotal < 0) removedTotal = 0;
        if (removedTotal > r.I) removedTotal = r.I;
        var recover = removedTotal * (rates.gamma / (rates.gamma + rates.alpha));
        var dead = removedTotal - recover;

        r.S -= newInf;
        r.I += newInf - removedTotal;
        r.R += recover;
        r.D += dead;

        // 数值收尾，防止浮点误差累积出 -0 / 越界
        if (r.S < 0) r.S = 0;
        if (r.I < 0) r.I = 0;
        if (newInf > 0) r.infectedEver = true;
        totalNew += newInf;
      }

      // 跨地区基础播散：按陆/空/海运航线，从已感染地区向未感染地区输入少量病例
      var routes = WorldData.ROUTES;
      for (var k = 0; k < routes.length; k++) {
        var route = routes[k];
        var ra = regionById[route.a];
        var rb = regionById[route.b];
        if (!ra || !rb) continue;

        var from = null, to = null;
        if (ra.I > 0 && rb.I === 0 && rb.S > 0) { from = ra; to = rb; }
        else if (rb.I > 0 && ra.I === 0 && ra.S > 0) { from = rb; to = ra; }
        if (!from) continue;
        if (routeClosedFor(route, to)) continue;

        var trafficMult = 1;
        if (route.type === 'land') trafficMult = Math.max(0, 1 + mods.landSpreadMult);
        else if (route.type === 'air') trafficMult = Math.max(0, 1 + mods.airSpreadMult);
        else if (route.type === 'sea') trafficMult = Math.max(0, 1 + mods.seaSpreadMult);
        var sourceClosed = route.type === 'land' ? from.closedLand : route.type === 'air' ? from.closedAir : from.closedSea;
        if (sourceClosed) trafficMult *= SOURCE_CLOSED_EXPORT;

        var prevalence = from.I / from.pop;
        var p = prevalence * (TRAFFIC[route.type] || 0) * trafficMult;
        if (p <= 0 || !isFinite(p)) continue;
        if (p > 0.6) p = 0.6;
        if (rng.next() >= p) continue;

        var cases = rng.int(SEED_MIN, SEED_MAX);
        if (cases > to.S) cases = to.S;
        if (cases <= 0) continue;
        to.I += cases;
        to.S -= cases;
        to.infectedEver = true;
        totalNew += cases;
      }

      if (totalNew > 0) state.totalInfectedEver += totalNew;
      state.mortalEverTotal = state.totalInfectedEver;
      var dnaGain = state.startRegion ? dnaDailyGain(totalNew, state.day, mods, diff) : 0;
      state.dna += dnaGain;
      state.dnaLastGain = dnaGain;

      // ---- M3：全球警觉 / 地区防疫与口岸关闭 / 联合解药 ----
      var awarenessBefore = state.awareness;
      var sumI = 0, sumD = 0, infectedRegions = 0;
      for (var a = 0; a < state.regions.length; a++) {
        var reg = state.regions[a];
        sumI += reg.I;
        sumD += reg.D;
        if (reg.I > 0) infectedRegions++;
      }

      // 警觉：向「当前疫情公开程度」对应的目标值平滑靠拢（严重性、死亡越显眼，爬升越快；难度放大/缩小）
      var sev = Math.max(0, attrs.severity);
      var leth = Math.max(0, attrs.lethality);
      var targetAwareness = (sumI / WORLD_POP) * AWARENESS_TARGET_I * (0.45 + sev * 1.5)
                          + (sumD / WORLD_POP) * AWARENESS_TARGET_D * (0.5 + leth);
      targetAwareness = Math.min(100, targetAwareness * diff.awarenessMult);
      state.awareness += (targetAwareness - state.awareness) * AWARENESS_APPROACH;
      if (state.awareness < 0.01) state.awareness = 0;

      // 警觉快报：升降都说明原因（事件导致的瞬时变化由事件快报说明；自然涨落按整点变化或每 5 日播报一次）
      var awBeforeRounded = Math.round(awarenessBefore);
      var awAfterRounded = Math.round(state.awareness);
      if (awBeforeRounded !== awAfterRounded && state.awarenessNewsDay !== state.day &&
          (awAfterRounded < awBeforeRounded || state.day - state.awarenessNewsDay >= 5)) {
        state.awarenessNewsDay = state.day;
        var awDiff = state.awareness - awarenessBefore;
        if (awDiff < 0) {
          pushNews(state.day, 'milestone', '警觉回落至 ' + awAfterRounded + '（' + awDiff.toFixed(1) + '）：现存疫者减少，各地渐生懈怠。');
        } else {
          pushNews(state.day, 'milestone', '疫情影响扩大，全球警觉升至 ' + awAfterRounded + '（日增 +' + awDiff.toFixed(1) + '）：现存感染 ' + (sumI / WORLD_POP * 100).toFixed(2) + '%，病亡 ' + (sumD / WORLD_POP * 100).toFixed(2) + '%。');
        }
      }

      // 地区防疫等级（1 关空运、2 加关海运、3 加关陆路），只升不降
      // 警觉单独最高只能把未染疫地区推到 1 级（关闭空运），2/3 级需要本地疫情压力
      for (var p = 0; p < state.regions.length; p++) {
        var pr = state.regions[p];
        var localPressure = ((pr.I + pr.D * 2) / pr.pop) * LOCAL_PRESSURE_MULT;
        var pressure = state.awareness * AWARENESS_PROTECTION_WEIGHT + localPressure;
        var th = thresholdsFor(pr);
        var lvl = 0;
        if (pressure >= th[0]) lvl = 1;
        if (pressure >= th[1]) lvl = 2;
        if (pressure >= th[2]) lvl = 3;
        if (lvl > pr.protectionLevel) {
          pr.protectionLevel = lvl;
          if (lvl >= 1) pr.closedAir = true;
          if (lvl >= 2) pr.closedSea = true;
          if (lvl >= 3) pr.closedLand = true;
        }
      }

      // 联合解药：警觉达到门槛，或疫情规模（现存感染率 / 病亡率）已难遮掩时启动；
      // 进度受严重性、感染地区数、警觉与反制升级影响，日增速平滑可预期
      if (!state.cureStarted && infectedRegions > 0) {
        var wakeReason = '';
        if (state.awareness >= CURE_START_AWARENESS) wakeReason = '警觉 ' + Math.round(state.awareness) + ' 已达门槛';
        else if (sumI / WORLD_POP >= CURE_WAKE_I_RATIO) wakeReason = '现存感染率 ' + (sumI / WORLD_POP * 100).toFixed(2) + '% 已难遮掩';
        else if (sumD / WORLD_POP >= CURE_WAKE_D_RATIO) wakeReason = '病亡率 ' + (sumD / WORLD_POP * 100).toFixed(2) + '% 已惊动天下';
        if (wakeReason) {
          state.cureStarted = true;
          state.cureStartDay = state.day;
          state.newsSeen.cureStart = true;
          pushNews(state.day, 'milestone', '联合丹阁正式启动解药研究（' + wakeReason + '）。');
        }
      }
      if (state.cureStarted) {
        var sevFactor = 0.45 + Math.min(2, sev) * 0.75;
        var regionFactor = 0.45 + 0.55 * Math.min(1, infectedRegions / 18);
        var awarenessFactor = 0.75 + Math.min(100, state.awareness) / 220;
        var slowFactor = Math.max(0.2, 1 - mods.cureSlow);
        state.cureDaily = CURE_BASE_RATE * sevFactor * regionFactor * awarenessFactor * slowFactor * diff.cureMult;
        state.cureProgress += state.cureDaily;
        if (state.cureProgress > 100) state.cureProgress = 100;
      }

      // ---- M4：随机事件（独立随机流 + 冷却 + 权重 + 条件筛选） ----
      if (state.startRegion && state.day >= EVENT_START_DAY &&
          state.day - state.lastEventDay >= EVENT_COOLDOWN && eventRng.next() < EVENT_CHANCE) {
        var everCount0 = 0, uninfected0 = 0;
        for (var u = 0; u < state.regions.length; u++) {
          var ur = state.regions[u];
          if (ur.infectedEver) everCount0++;
          else if (ur.S > 0) uninfected0++;
        }
        var info = {
          day: state.day, awareness: state.awareness,
          cureStarted: state.cureStarted, cureProgress: state.cureProgress,
          infectedRegions: infectedRegions, everCount: everCount0,
          uninfected: uninfected0, sumI: sumI, sumD: sumD,
          openFrontier: hasOpenFrontier()
        };
        var eligible = [], totalWeight = 0;
        for (var ei = 0; ei < EventData.EVENTS.length; ei++) {
          var ev = EventData.EVENTS[ei];
          if (!ev || ev.id === state.lastEventId) continue;
          if (state.day < (ev.minDay || 0)) continue;
          if (ev.requires && !ev.requires(state, info)) continue;
          eligible.push(ev);
          totalWeight += ev.weight || 0;
        }
        if (eligible.length && totalWeight > 0) {
          var roll = eventRng.next() * totalWeight;
          var chosen = eligible[eligible.length - 1];
          for (var e2 = 0; e2 < eligible.length; e2++) {
            roll -= eligible[e2].weight || 0;
            if (roll < 0) { chosen = eligible[e2]; break; }
          }
          applyEvent(chosen, info);
        }
      }

      // §5.8A3：修士修行推进（在 SIRD 与事件之后，使用当日疫情状态）
      var cultResult = advanceCultivators(diff);
      state.awarenessDelta = state.awareness - awarenessBefore;

      // 事件后重算全局状态，供新闻与结局判定使用
      var endI = 0, endD = 0, everCount = 0;
      var firstClosed = null, firstLandClosed = null;
      for (var e3 = 0; e3 < state.regions.length; e3++) {
        var er = state.regions[e3];
        endI += er.I;
        endD += er.D;
        if (er.infectedEver) everCount++;
        if (!firstClosed && er.protectionLevel >= 1) firstClosed = er;
        if (!firstLandClosed && er.closedLand) firstLandClosed = er;
      }

      // ---- M4：新闻播报（里程碑类新闻只播报一次） ----
      if (everCount >= 2) announceOnce('firstSpread', '疫气沿航线传出零号疫区，第二个地区出现病例。');
      if (Math.round(endD) >= 1) announceOnce('firstDeath', '首例病亡出现，世人始知此疫凶险。');
      if (state.totalInfectedEver >= 1e4) announceOnce('inf10k', '累计感染破万，各地医馆人满为患。');
      if (state.totalInfectedEver >= 1e6) announceOnce('inf1m', '累计感染破百万，瘟疫已非一城一郡之事。');
      if (state.totalInfectedEver >= 1e7) announceOnce('inf10m', '累计感染破千万，天下震动。');
      if (state.totalInfectedEver >= 1e8) announceOnce('inf100m', '累计感染过亿，诸域尽染疫气。');
      if (firstClosed) announceOnce('firstClosure', '首例封关：' + firstClosed.name + ' 关闭空运口岸。');
      if (firstLandClosed) announceOnce('firstLandClose', '边境尽封：' + firstLandClosed.name + ' 关闭陆路关口。');
      if (state.cureStarted) announceOnce('cureStart', '联合解药研究正式启动。');
      if (state.cureProgress >= 25) announceOnce('cure25', '联合解药研究完成四分之一。');
      if (state.cureProgress >= 50) announceOnce('cure50', '联合解药研究过半，瘟疫开始退却。');
      if (state.cureProgress >= 75) announceOnce('cure75', '联合解药已见全功，只待最后验方。');
      if (everCount === state.regions.length) announceOnce('allInfected', '疫病已遍及天下诸域，无一地幸免。');

      // ---- M4 / §5.8A3 / §5.8B：结局与三界推进判定（合道 / 解药 / 全境历染且疫势达标→三界抉择 / 传播断绝 / 超时） ----
      var allInfected = everCount === state.regions.length;
      var cumRatio = state.totalInfectedEver / WORLD_POP;
      var deadRatio = endD / WORLD_POP;
      var mortalRuleReached = cumRatio >= CHOICE_CUM_RATIO || deadRatio >= WIN_DEATH_RATIO;
      if (cultResult.hedao) {
        finish('lost', 'hedao');
      } else if (state.cureProgress >= 100) {
        state.cureProgress = 100;
        finish('lost', 'cure');
      } else if (allInfected && mortalRuleReached) {
        enterChoice();
      } else if (allInfected) {
        announceOnce('allInfectedHold', '诸域虽已尽染，然疫势未足——当前累计感染 ' + (cumRatio * 100).toFixed(1) + '%（需 ' + (CHOICE_CUM_RATIO * 100) + '%）或病亡 ' + (deadRatio * 100).toFixed(1) + '%（需 ' + (WIN_DEATH_RATIO * 100) + '%），尚需继续经营。');
      } else if (state.totalInfectedEver > 0 && endI < EXTINCT_THRESHOLD) {
        finish('lost', 'collapse');
      } else if (state.day >= MAX_DAYS) {
        finish('lost', 'timeout');
      }

      // ---- §5.8C：机缘临身（曾染疫地区数达 1/5/10/15/20/25/30/35 里程碑时触发） ----
      // 两次机缘之间至少间隔 BOON_COOLDOWN_DAYS 天；冷却期间达成的多个里程碑合并为一次机缘；待选未决时不叠加
      if (state.status === 'playing' && state.phase === 'mortal' && !allInfected && !state.boonOffer && state.day >= (state.boonNextDay || -999)) {
        var hitMilestone = 0;
        var pendingMilestones = [];
        for (var bm = 0; bm < BOON_MILESTONES.length; bm++) {
          var ms = BOON_MILESTONES[bm];
          if (everCount >= ms && state.boonMilestones.indexOf(ms) < 0) {
            hitMilestone = ms;
            pendingMilestones.push(ms);
          }
        }
        if (hitMilestone > 0) {
          for (var bm2 = 0; bm2 < pendingMilestones.length; bm2++) state.boonMilestones.push(pendingMilestones[bm2]);
          state.boonMilestones.sort(function (a, b) { return a - b; });
          state.boonOffer = rollBoonOffer(hitMilestone);
          if (state.boonOffer.options.length > 0) {
            state.boonNextDay = state.day + BOON_COOLDOWN_DAYS;
            var mergedBoon = pendingMilestones.length > 1;
            pushNews(state.day, 'boon', mergedBoon
              ? '机缘临身：' + pendingMilestones.join('/') + ' 处疫区里程碑并作一缘，可择一机缘入体。'
              : '机缘临身：' + hitMilestone + ' 处疫区曾染疫，可择一机缘入体。');
          } else {
            state.boonOffer = null;
            state.boonNextDay = state.day + BOON_COOLDOWN_DAYS;
          }
        }
      }
    }

    function syncRngState() {
      state.rngState = rng.getState();
      state.eventRngState = eventRng.getState();
      state.cultivationRngState = cultivationRng.getState();
      state.boonRngState = boonRng.getState();
    }

    function exportSave() {
      syncRngState();
      return { v: SAVE_VERSION, savedAt: new Date().toISOString(), state: JSON.parse(JSON.stringify(state)) };
    }

    function toJSON() {
      syncRngState();
      return JSON.stringify(state);
    }

    function loadState(input) {
      var next = buildStateFromSave(parseSaveInput(input));
      for (var key in state) {
        if (Object.prototype.hasOwnProperty.call(state, key)) delete state[key];
      }
      for (var k2 in next) {
        if (Object.prototype.hasOwnProperty.call(next, k2)) state[k2] = next[k2];
      }
      regionById = {};
      for (var i = 0; i < state.regions.length; i++) regionById[state.regions[i].id] = state.regions[i];
      rng.setState(state.rngState);
      eventRng.setState(state.eventRngState);
      cultivationRng.setState(state.cultivationRngState);
      boonRng.setState(state.boonRngState);
      recomputeModifiers();
      return state;
    }

    function markQiSettled() {
      if (state.status === 'playing' || state.qiSettled) return false;
      state.qiSettled = true;
      return true;
    }

    function getRealmCounts() {
      var counts = [];
      for (var r = 0; r < REALMS.length; r++) counts.push(0);
      for (var i = 0; i < state.regions.length; i++) {
        var rc = state.regions[i].cultivators;
        if (!rc) continue;
        for (var j = 0; j < REALMS.length; j++) counts[j] += rc[j] || 0;
      }
      return counts;
    }

    function getHighestRealm() {
      var highest = 0;
      for (var i = 0; i < state.cultivators.length; i++) {
        if (state.cultivators[i].realm > highest) highest = state.cultivators[i].realm;
      }
      var counts = getRealmCounts();
      return { realm: highest, name: REALMS[highest].name, count: counts[highest] };
    }

    function setPathogenName(name) {
      var text = typeof name === 'string' ? name.trim().slice(0, PATHOGEN_NAME_MAX) : '';
      state.pathogenName = text;
      return state.pathogenName;
    }

    recomputeModifiers();

    return {
      state: state,
      rng: rng,
      getRegion: getRegion,
      start: start,
      tick: tick,
      chooseRealm: chooseRealm,
      toJSON: toJSON,
      exportSave: exportSave,
      loadState: loadState,
      setPathogenName: setPathogenName,
      getUpgradeLevel: getUpgradeLevel,
      canBuyUpgrade: canBuyUpgrade,
      buyUpgrade: buyUpgrade,
      setDifficulty: setDifficulty,
      getDifficulty: function () { return currentDifficulty(); },
      getModifiers: function () { return state.modifiers; },
      ratesAt: function (region) { return rateFor(region, state.attributes, state.modifiers); },
      thresholdsFor: thresholdsFor,
      getRealmCounts: getRealmCounts,
      getHighestRealm: getHighestRealm,
      rerollBoon: rerollBoon,
      chooseBoon: chooseBoon,
      waiveBoon: waiveBoon,
      stashBoon: stashBoon,
      computeQi: function (meta) { return computeQiSettlement(state, meta); },
      markQiSettled: markQiSettled,
      getRealmInfo: getRealmInfo
    };
  }

  var REALM_RULES = {
    betaMult: REALM_BETA_MULT,
    gammaMult: REALM_GAMMA_MULT,
    alphaMult: REALM_ALPHA_MULT,
    neighborCarry: REALM_NEIGHBOR_CARRY,
    spreadDiff: REALM_SPREAD_DIFF,
    purgeDiff: REALM_PURGE_DIFF,
    strikeInterval: REALM_STRIKE_INTERVAL,
    baseDays: REALM_BASE_DAYS,
    gateOpen: REALM_GATE_OPEN,
    gateClose: REALM_GATE_CLOSE,
    strikeReduce: REALM_STRIKE_REDUCE,
    strikeSuppress: REALM_STRIKE_SUPPRESS,
    strikeDays: REALM_STRIKE_DAYS,
    winQiMult: REALM_WIN_QI_MULT,
    maxExtraDays: REALM_MAX_EXTRA_DAYS,
    heaven: {
      layers: WorldData.HEAVEN_LAYERS,
      immortalSuscept: HEAVEN_IMMORTAL_SUSCEPT,
      daoswayRatio: HEAVEN_DAOSWAY_RATIO,
      daoswayLayers: HEAVEN_DAOSWAY_LAYERS,
      pressureLocked: HEAVEN_PRESSURE_LOCKED,
      purgeBonusLocked: HEAVEN_PURGE_BONUS_LOCKED,
      incensePeriod: HEAVEN_INCENSE_PERIOD,
      incenseSuscept: HEAVEN_INCENSE_SUSCEPT,
      incenseSusceptCap: HEAVEN_INCENSE_SUSCEPT_CAP,
      incensePurge: HEAVEN_INCENSE_PURGE,
      incensePurgeFloor: HEAVEN_INCENSE_PURGE_FLOOR,
      eyeHotRatio: HEAVEN_EYE_HOT_RATIO,
      eyeSlowStep: HEAVEN_EYE_SLOW_STEP
    },
    underworld: {
      ghostSuscept: GHOST_SUSCEPT,
      lotusHotRatio: UNDERWORLD_LOTUS_HOT_RATIO,
      lotusHotHalls: UNDERWORLD_LOTUS_HOT_HALLS,
      lotusSlowStep: UNDERWORLD_LOTUS_SLOW_STEP,
      lotusSlowMax: UNDERWORLD_LOTUS_SLOW_MAX,
      zhenhunForce: UNDERWORLD_ZHENHUN_FORCE,
      zhenhunLotus: UNDERWORLD_ZHENHUN_LOTUS,
      reorderRatio: UNDERWORLD_REORDER_RATIO,
      reorderRate: UNDERWORLD_REORDER_RATE
    }
  };

  return {
    createRng: createRng,
    createGame: createGame,
    loadGame: function (input) {
      var game = createGame({ seed: 1 });
      game.loadState(input);
      return game;
    },
    rateFor: rateFor,
    thresholdsFor: thresholdsFor,
    omenTitleFor: omenTitleFor,
    computeQiSettlement: computeQiSettlement,
    ENDINGS: ENDINGS,
    DIFFICULTIES: DIFFICULTIES,
    PHASES: PHASES,
    REALMS: REALMS,
    REALM_SUSCEPTIBILITY: REALM_SUSCEPTIBILITY,
    CULTIVATION_THRESHOLDS: CULTIVATION_THRESHOLDS,
    VEIN_COEFF: VEIN_COEFF,
    SAVE_VERSION: SAVE_VERSION,
    LEGACY_SAVE_VERSION: LEGACY_SAVE_VERSION,
    LEGACY_SAVE_VERSIONS: LEGACY_SAVE_VERSIONS,
    BOON_MILESTONES: BOON_MILESTONES,
    BOON_OPTION_COUNT: BOON_OPTION_COUNT,
    BOON_REROLLS: BOON_REROLLS,
    BOON_STASH_MAX: BOON_STASH_MAX,
    BOON_WAIVE_BASE: BOON_WAIVE_BASE,
    QI_SETTLE: QI_SETTLE,
    META_MODIFIER_KEYS: META_MODIFIER_KEYS,
    CULTIVATION_ENTRY_P0: CULTIVATION_ENTRY_P0,
    CULTIVATION_ENTRY_MAX: CULTIVATION_ENTRY_MAX,
    REALM_RULES: REALM_RULES,
    constants: {
      BASE_BETA: BASE_BETA,
      BASE_RECOVERY: BASE_RECOVERY,
      BASE_DEATH: BASE_DEATH,
      DNA_PER_CASE: DNA_PER_CASE,
      DNA_TRICKLE_BASE: DNA_TRICKLE_BASE,
      DNA_TRICKLE_DAY: DNA_TRICKLE_DAY,
      DNA_TRICKLE_CAP: DNA_TRICKLE_CAP,
      DNA_CASE_MAX: DNA_CASE_MAX,
      DNA_CASE_HALF: DNA_CASE_HALF,
      START_DNA: START_DNA,
      START_INFECTED: START_INFECTED,
      BASE_ATTRIBUTES: BASE_ATTRIBUTES,
      CLIMATE_TRANSMISSION: CLIMATE_TRANSMISSION,
      TRAFFIC: TRAFFIC,
      PROTECTION_BETA_REDUCTION: PROTECTION_BETA_REDUCTION,
      AWARENESS_PROTECTION_WEIGHT: AWARENESS_PROTECTION_WEIGHT,
      SOURCE_CLOSED_EXPORT: SOURCE_CLOSED_EXPORT,
      CURE_START_AWARENESS: CURE_START_AWARENESS,
      CURE_WAKE_I_RATIO: CURE_WAKE_I_RATIO,
      CURE_WAKE_D_RATIO: CURE_WAKE_D_RATIO,
      CURE_BASE_RATE: CURE_BASE_RATE,
      CHOICE_CUM_RATIO: CHOICE_CUM_RATIO,
      BOON_COOLDOWN_DAYS: BOON_COOLDOWN_DAYS,
      MAX_DAYS: MAX_DAYS,
      WIN_DEATH_RATIO: WIN_DEATH_RATIO,
      EVENT_START_DAY: EVENT_START_DAY,
      EVENT_CHANCE: EVENT_CHANCE,
      EVENT_COOLDOWN: EVENT_COOLDOWN,
      EXTINCT_THRESHOLD: EXTINCT_THRESHOLD,
      SAVE_VERSION: SAVE_VERSION,
      LEGACY_SAVE_VERSION: LEGACY_SAVE_VERSION,
      LEGACY_SAVE_VERSIONS: LEGACY_SAVE_VERSIONS,
      BOON_MILESTONES: BOON_MILESTONES,
      BOON_OPTION_COUNT: BOON_OPTION_COUNT,
      BOON_REROLLS: BOON_REROLLS,
      BOON_STASH_MAX: BOON_STASH_MAX,
      BOON_WAIVE_BASE: BOON_WAIVE_BASE,
      QI_SETTLE: QI_SETTLE,
      META_MODIFIER_KEYS: META_MODIFIER_KEYS,
      CULTIVATION_ENTRY_P0: CULTIVATION_ENTRY_P0,
      CULTIVATION_ENTRY_MAX: CULTIVATION_ENTRY_MAX,
      REALM_RULES: REALM_RULES,
      PATHOGEN_NAME_MAX: PATHOGEN_NAME_MAX,
      CULTIVATION_THRESHOLDS: CULTIVATION_THRESHOLDS,
      REALM_SUSCEPTIBILITY: REALM_SUSCEPTIBILITY,
      VEIN_COEFF: VEIN_COEFF,
      CULTIVATION_INITIAL_COUNTS: CULTIVATION_INITIAL_COUNTS,
      OMEN_START_REALM: OMEN_START_REALM,
      HEDAO_REALM: HEDAO_REALM
    }
  };
});
