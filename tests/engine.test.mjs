import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Data = require('../src/data.js');
const Engine = require('../src/engine.js');
const BoonData = require('../src/boons.js');
const MetaData = require('../src/meta.js');

// 把前 count 个地区标记为曾染疫并填入少量病例（保持人口守恒），用于构造机缘里程碑
function infectUpTo(state, count) {
  let n = 0;
  for (const r of state.regions) {
    if (n >= count) break;
    if (!r.infectedEver) {
      const c = Math.min(100, r.S);
      r.S -= c;
      r.I += c;
      r.infectedEver = true;
    }
    n++;
  }
  if (state.totalInfectedEver < 1000) state.totalInfectedEver = 1000;
}

// 测试用：清除机缘冷却，使下一次里程碑立即可触发
function readyBoon(state) { state.boonNextDay = -999; }

function totals(state) {
  let S = 0, I = 0, R = 0, D = 0, pop = 0;
  for (const r of state.regions) {
    S += r.S; I += r.I; R += r.R; D += r.D; pop += r.pop;
  }
  return { S, I, R, D, pop, ever: state.totalInfectedEver, dna: state.dna };
}

test('地区数据：37 个地区 / 6 个大陆组，分仓初始守恒', () => {
  assert.equal(Data.REGIONS.length, 37);
  assert.equal(Data.GROUPS.length, 6);
  const game = Engine.createGame({ seed: 1 });
  for (const r of game.state.regions) {
    assert.equal(r.S + r.I + r.R + r.D, r.pop, r.id);
  }
});

test('未开始传播时只推进天数，不产生感染与新增 DNA', () => {
  const game = Engine.createGame({ seed: 1 });
  const initialDna = game.state.dna;
  assert.equal(initialDna, Engine.constants.START_DNA);
  for (let i = 0; i < 30; i++) game.tick();
  assert.equal(game.state.day, 30);
  const t = totals(game.state);
  assert.equal(t.I, 0);
  assert.equal(t.D, 0);
  assert.equal(t.dna, initialDna);
});

test('M1：长程模拟无 NaN、人口守恒、感染后产生死亡与 DNA', () => {
  const game = Engine.createGame({ seed: 20261224 });
  assert.equal(game.start('qinglan'), true);
  let ticks = 0;
  // 默认局会在解药完成后结束；逐日检查直至结局或 500 天
  while (game.state.status === 'playing' && ticks < 500) {
    game.tick();
    ticks++;
    for (const r of game.state.regions) {
      for (const k of ['S', 'I', 'R', 'D']) {
        assert.ok(Number.isFinite(r[k]), `${r.id}.${k} 不是有限数（第 ${ticks} 天）`);
        assert.ok(r[k] >= 0, `${r.id}.${k} 为负（第 ${ticks} 天）`);
      }
      const sum = r.S + r.I + r.R + r.D;
      assert.ok(Math.abs(sum - r.pop) < 1e-4, `${r.id} 人口漂移 ${sum - r.pop}（第 ${ticks} 天）`);
    }
  }
  assert.ok(ticks >= 200, '默认局应能模拟足够长的时间');

  const t = totals(game.state);
  assert.ok(Number.isFinite(t.I) && t.I > 0, '感染未发生');
  assert.ok(t.R > 0, '没有康复者');
  assert.ok(t.D > 0, '没有死亡者');
  assert.ok(t.ever > 1000, '累计感染过低');
  assert.ok(t.dna > 0, '没有 DNA 收入');
  assert.ok(Math.abs(t.S + t.I + t.R + t.D - t.pop) < 1, '全球人口不守恒');
});

test('M1：同种子同操作 500 天结果逐位一致', () => {
  function run() {
    const game = Engine.createGame({ seed: 123456 });
    game.start('chisha');
    for (let i = 0; i < 500; i++) game.tick();
    return game.toJSON();
  }
  assert.equal(run(), run());
});

test('M1：不同起点产生不同结果', () => {
  function run(id) {
    const game = Engine.createGame({ seed: 42 });
    game.start(id);
    for (let i = 0; i < 200; i++) game.tick();
    return game.toJSON();
  }
  assert.notEqual(run('qinglan'), run('beishuang'));
});

test('M1+：跨地区基础播散——沿航线扩散到其他地区且人口守恒', () => {
  const game = Engine.createGame({ seed: 20261224 });
  game.start('qinglan');
  for (let i = 0; i < 500; i++) game.tick();

  const infectedRegions = game.state.regions.filter(r => r.infectedEver && r.id !== 'qinglan');
  assert.ok(infectedRegions.length > 0, '没有沿航线播散到其他地区');

  for (const r of game.state.regions) {
    const sum = r.S + r.I + r.R + r.D;
    assert.ok(Math.abs(sum - r.pop) < 1e-4, `${r.id} 人口漂移 ${sum - r.pop}`);
  }
});

test('M1+：关闭全部航线后疫情不跨地区传播', () => {
  const game = Engine.createGame({ seed: 20261224 });
  game.start('qinglan');
  for (const r of game.state.regions) {
    r.closedLand = true; r.closedAir = true; r.closedSea = true;
  }
  for (let i = 0; i < 500; i++) game.tick();
  const infectedRegions = game.state.regions.filter(r => r.infectedEver);
  assert.equal(infectedRegions.length, 1);
  assert.equal(infectedRegions[0].id, 'qinglan');
});

test('M2：进化树数据完整——28 项、三系、前置与互斥引用合法', () => {
  const Upgrades = require('../src/upgrades.js');
  assert.equal(Upgrades.UPGRADES.length, 28);
  const ids = new Set();
  for (const u of Upgrades.UPGRADES) {
    assert.match(u.id, /^[a-z0-9_]+$/, `非法 id ${u.id}`);
    assert.ok(!ids.has(u.id), `重复 id ${u.id}`);
    ids.add(u.id);
    assert.ok(u.name && u.desc && u.branch && u.tier >= 1, `${u.id} 字段缺失`);
    assert.ok(Array.isArray(u.costs) && u.costs.length >= 1, `${u.id} 缺少等级费用`);
    assert.ok(u.effects && Object.keys(u.effects).length > 0, `${u.id} 缺少效果`);
  }
  const rootsByBranch = {};
  for (const u of Upgrades.UPGRADES) {
    if (!u.requires) {
      rootsByBranch[u.branch] = (rootsByBranch[u.branch] || []).concat(u.id);
    } else {
      assert.ok(Object.keys(u.requires).length >= 1, `${u.id} requires 不能为空对象`);
    }
  }
  assert.deepEqual(rootsByBranch, { spread: ['zhangqi'], symptom: ['xiere'], ability: ['yijing'] }, '三系各恰有一个根节点');
  for (const u of Upgrades.UPGRADES) {
    let cur = u;
    let steps = 0;
    while (cur.requires) {
      cur = Upgrades.byId[Object.keys(cur.requires)[0]];
      assert.ok(cur, `${u.id} 前置缺失`);
      assert.equal(cur.branch, u.branch, `${u.id} 前置不可跨系`);
      assert.ok(steps++ < 40, `${u.id} 前置成环`);
    }
    assert.ok(!u.requires || !u.requires[u.id], `${u.id} 不可依赖自身`);
    if (u.requires) {
      for (const reqId of Object.keys(u.requires)) {
        assert.ok(Upgrades.byId[reqId], `${u.id} 前置 ${reqId} 不存在`);
        assert.ok(Upgrades.byId[reqId].costs.length >= u.requires[reqId], `${u.id} 前置等级超限`);
      }
    }
    if (u.excludes) {
      for (const exId of u.excludes) {
        assert.ok(Upgrades.byId[exId], `${u.id} 互斥 ${exId} 不存在`);
        assert.ok(Upgrades.byId[exId].excludes.includes(u.id), `${u.id} 与 ${exId} 互斥关系不对称`);
      }
    }
  }
});

test('M2：购买扣 DNA、写入 upgrades、立即生效', () => {
  const game = Engine.createGame({ seed: 1 });
  const dnaBefore = game.state.dna;
  const sevBefore = game.state.attributes.severity;
  const lethBefore = game.state.attributes.lethality;

  const res = game.buyUpgrade('xiere'); // 邪热蒸腾：Lv1 费用 8
  assert.equal(res.ok, true);
  assert.equal(game.state.upgrades.xiere, 1);
  assert.ok(Math.abs(game.state.dna - (dnaBefore - 8)) < 1e-9);
  assert.ok(game.state.attributes.severity > sevBefore);
  assert.ok(game.state.attributes.lethality > lethBefore);

  const again = game.buyUpgrade('xiere'); // Lv2 费用 18，开局剩余 7 DNA 不够
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'dna');
  assert.equal(game.state.upgrades.xiere, 1);

  // 升级写入存档
  const saved = JSON.parse(game.toJSON());
  assert.equal(saved.upgrades.xiere, 1);
});

test('M2：前置条件与满级限制', () => {
  const game = Engine.createGame({ seed: 1 });
  game.state.dna = 10000;

  const locked = game.canBuyUpgrade('shigu'); // 需要 玄络瘀毒 Lv.1
  assert.equal(locked.ok, false);
  assert.equal(locked.reason, 'requires');
  const lockedXuan = game.canBuyUpgrade('xuanluo'); // 玄络瘀毒 需要 邪热蒸腾 Lv.1
  assert.equal(lockedXuan.ok, false);
  assert.equal(lockedXuan.reason, 'requires');

  assert.equal(game.buyUpgrade('xiere').ok, true);
  assert.equal(game.buyUpgrade('xuanluo').ok, true);
  assert.equal(game.buyUpgrade('shigu').ok, true);
  assert.equal(game.getUpgradeLevel('shigu'), 1);

  assert.equal(game.buyUpgrade('xuanluo').ok, true);
  assert.equal(game.buyUpgrade('xuanluo').ok, false);
  assert.equal(game.canBuyUpgrade('xuanluo').reason, 'maxed');
});

test('M2：互斥取舍不能同时拥有', () => {
  const game = Engine.createGame({ seed: 1 });
  game.state.dna = 10000;
  assert.equal(game.buyUpgrade('xiere').ok, true);
  assert.equal(game.buyUpgrade('xiere').ok, true); // 无相潜毒 需要 邪热蒸腾 Lv.2
  assert.equal(game.buyUpgrade('wuxiang').ok, true);
  const blocked = game.buyUpgrade('lieyi');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'excluded');
  assert.equal(game.getUpgradeLevel('lieyi'), 0);

  const g2 = Engine.createGame({ seed: 1 });
  g2.state.dna = 10000;
  assert.equal(g2.buyUpgrade('xiere').ok, true);
  assert.equal(g2.buyUpgrade('xiere').ok, true);
  assert.equal(g2.buyUpgrade('lieyi').ok, true);
  assert.equal(g2.buyUpgrade('wuxiang').reason, 'excluded');
});

test('M2：升级修正真实进入传播率、航线流量与 DNA 收入', () => {
  const game = Engine.createGame({ seed: 1 });
  game.state.dna = 10000;
  const cold = game.getRegion('beishuang');
  const betaBefore = game.ratesAt(cold).beta;
  assert.equal(game.buyUpgrade('zhangqi').ok, true);
  assert.equal(game.buyUpgrade('wuyuan').ok, true);
  assert.equal(game.buyUpgrade('hansui').ok, true); // 寒髓养瘟：寒冷传播 +30%
  assert.ok(game.ratesAt(cold).beta > betaBefore, '寒冷传播未生效');
  assert.ok(Math.abs(game.state.modifiers.climate.cold - 0.3) < 1e-9);

  assert.ok(Math.abs(game.state.modifiers.airSpreadMult - 0.3) < 1e-9);

  assert.equal(game.buyUpgrade('yijing').ok, true);
  assert.equal(game.buyUpgrade('shiyuan').ok, true);
  assert.ok(Math.abs(game.state.modifiers.dnaMult - 0.35) < 1e-9); // 移经换脉 0.1 + 噬元秘术 0.25

  // 同一模拟在买升级后 DNA 收入更高
  function dnaAfter20Days(withUpgrade) {
    const g = Engine.createGame({ seed: 7 });
    g.start('qinglan');
    if (withUpgrade) {
      g.state.dna = 1000;
      g.buyUpgrade('yijing');
      g.buyUpgrade('shiyuan');
      g.buyUpgrade('shiyuan');
    }
    const startDna = g.state.dna;
    for (let i = 0; i < 20; i++) g.tick();
    return g.state.dna - startDna;
  }
  assert.ok(dnaAfter20Days(true) > dnaAfter20Days(false));
});

test('M1：三属性对传播率生效（传染性越高 R0 越高）', () => {
  const game = Engine.createGame({ seed: 1 });
  const region = game.getRegion('qinglan');
  const base = game.ratesAt(region);
  const r0Base = base.beta / (base.gamma + base.alpha);

  game.state.attributes.infectivity = 0.9;
  const boosted = game.ratesAt(region);
  const r0Boost = boosted.beta / (boosted.gamma + boosted.alpha);
  assert.ok(r0Boost > r0Base);

  game.state.attributes.infectivity = 0.45;
  game.state.attributes.lethality = 0.6;
  const lethal = game.ratesAt(region);
  assert.ok(lethal.alpha > base.alpha);
});

test('M3：防疫等级按阈值解锁，依次关闭空运 / 海运 / 陆路', () => {
  const game = Engine.createGame({ seed: 20261224 });
  game.start('qinglan');
  for (let i = 0; i < 320; i++) game.tick();

  let maxLevel = 0;
  for (const r of game.state.regions) {
    if (r.protectionLevel >= 1) assert.equal(r.closedAir, true, `${r.id} Lv1 应关闭空运`);
    if (r.protectionLevel >= 2) assert.equal(r.closedSea, true, `${r.id} Lv2 应关闭海运`);
    if (r.protectionLevel >= 3) assert.equal(r.closedLand, true, `${r.id} Lv3 应关闭陆路`);
    if (r.protectionLevel < 2) assert.equal(r.closedSea, false, `${r.id} 未达 Lv2 不应关闭海运`);
    if (r.protectionLevel < 3) assert.equal(r.closedLand, false, `${r.id} 未达 Lv3 不应关闭陆路`);
    if (r.protectionLevel > maxLevel) maxLevel = r.protectionLevel;
  }
  assert.equal(maxLevel, 3, '应至少有一个地区达到 3 级防疫');
  assert.ok(game.state.regions.some(r => r.protectionLevel >= 1 && r.protectionLevel < 3), '应存在处于 1~2 级防疫的地区');
});

test('M3：防疫等级降低本地传播率', () => {
  const game = Engine.createGame({ seed: 1 });
  const region = game.getRegion('qinglan');
  const base = game.ratesAt(region).beta;
  region.protectionLevel = 3;
  const reduced = game.ratesAt(region).beta;
  assert.ok(reduced < base);
  const expected = base * (1 - Engine.constants.PROTECTION_BETA_REDUCTION * 3);
  assert.ok(Math.abs(reduced - expected) < 1e-12);
});

test('M3：警觉随疫情上升，严重性更高时警觉更高', () => {
  function awarenessAfter(days, upgrades) {
    const g = Engine.createGame({ seed: 20261224 });
    g.start('qinglan');
    if (upgrades) {
      g.state.dna = 100000;
      const Upgrades = require('../src/upgrades.js');
      for (const id of upgrades) {
        const reqs = Upgrades.byId[id].requires || {};
        for (const reqId of Object.keys(reqs)) {
          while ((g.state.upgrades[reqId] || 0) < reqs[reqId]) {
            assert.equal(g.buyUpgrade(reqId).ok, true, `前置 ${reqId} 购买失败`);
          }
        }
        assert.equal(g.buyUpgrade(id).ok, true, `${id} 购买失败`);
      }
    }
    for (let i = 0; i < days; i++) g.tick();
    return g.state.awareness;
  }
  const base = awarenessAfter(200, null);
  assert.ok(base > 0, '有疫情时警觉应上升');
  const severe = awarenessAfter(200, ['lieyi']);
  assert.ok(severe > base, '高严重性应带来更高警觉');
});

test('M3：解药要等警觉达标才启动，推进到 100% 触发解药结局', () => {
  const game = Engine.createGame({ seed: 20261224 });
  game.start('qinglan');

  let sawNotStarted = false;
  let startedDay = null;
  for (let i = 0; i < 1000 && game.state.status === 'playing'; i++) {
    const wasStarted = game.state.cureStarted;
    game.tick();
    if (!wasStarted && game.state.cureStarted) {
      startedDay = game.state.day;
      const sumI = game.state.regions.reduce((a, r) => a + r.I, 0);
      const sumD = game.state.regions.reduce((a, r) => a + r.D, 0);
      const worldPop = game.state.regions.reduce((a, r) => a + r.pop, 0);
      const byAwareness = game.state.awareness >= Engine.constants.CURE_START_AWARENESS;
      const byCases = sumI / worldPop >= Engine.constants.CURE_WAKE_I_RATIO;
      const byDeaths = sumD / worldPop >= Engine.constants.CURE_WAKE_D_RATIO;
      assert.ok(byAwareness || byCases || byDeaths, '解药应以警觉达标或疫情规模唤醒启动');
      assert.ok(game.state.day > 1, '解药不应在开局立刻启动');
      assert.ok(game.state.news.some(n => n.kind === 'milestone' && n.text.includes('联合丹阁正式启动解药研究')), '启动应播报原因');
      assert.ok(game.state.cureDaily > 0, '启动后应有正的日增速');
    }
    if (!game.state.cureStarted) {
      sawNotStarted = true;
      assert.equal(game.state.cureProgress, 0, '解药未启动时进度应为 0');
    }
  }
  assert.ok(sawNotStarted, '早期警觉不足时解药不应启动');
  assert.ok(startedDay !== null, '疫情扩散后解药应当启动');
  assert.equal(game.state.cureStarted, true);
  assert.ok(game.state.cureStartDay >= 1);
  assert.equal(game.state.cureProgress, 100);
  assert.equal(game.state.status, 'lost');
  assert.equal(game.state.ending, 'cure');
});

test('M3：反制升级 cureSlow 延缓解药研究', () => {
  function progressAfter20Days(withFulu) {
    const g = Engine.createGame({ seed: 7 });
    g.start('qinglan');
    g.state.dna = 10000;
    if (withFulu) {
      assert.equal(g.buyUpgrade('yijing').ok, true);
      assert.equal(g.buyUpgrade('xuanbing').ok, true);
      assert.equal(g.buyUpgrade('fulu').ok, true); // 符箓避世：解药研究延缓 8%
      assert.equal(g.buyUpgrade('fulu').ok, true);
      assert.ok(g.state.modifiers.cureSlow > 0);
    }
    g.state.awareness = 60; // 直接推过启动门槛，比较后续日进度
    for (let i = 0; i < 20; i++) g.tick();
    assert.equal(g.state.cureStarted, true);
    return g.state.cureProgress;
  }
  const normal = progressAfter20Days(false);
  const slowed = progressAfter20Days(true);
  assert.ok(normal > 0);
  assert.ok(slowed < normal, 'cureSlow 应降低解药日进度');
});

test('M4：随机事件数据 10–16 个，权重、语气与结构合法', () => {
  const Events = require('../src/events.js');
  assert.ok(Events.EVENTS.length >= 10 && Events.EVENTS.length <= 16, `事件数量 ${Events.EVENTS.length}`);
  const ids = new Set();
  const tones = new Set(['boon', 'bane']);
  for (const ev of Events.EVENTS) {
    assert.match(ev.id, /^[a-z0-9_]+$/, `非法 id ${ev.id}`);
    assert.ok(!ids.has(ev.id), `重复 id ${ev.id}`);
    ids.add(ev.id);
    assert.ok(ev.name && ev.desc && typeof ev.news === 'string' && ev.news.length > 0, `${ev.id} 文案缺失`);
    assert.ok(ev.weight > 0, `${ev.id} 权重必须为正`);
    assert.ok(tones.has(ev.tone), `${ev.id} 语气非法`);
    assert.ok(ev.instant || (ev.effects && ev.duration > 0), `${ev.id} 缺少即时或延时效果`);
    if (ev.instant && ev.instant.seedCases) {
      assert.ok(ev.instant.seedCases.min > 0 && ev.instant.seedCases.max >= ev.instant.seedCases.min);
    }
    if (ev.requires) assert.equal(typeof ev.requires, 'function');
    assert.equal(Events.byId[ev.id], ev);
  }
  assert.ok(Events.EVENTS.some(e => e.tone === 'boon') && Events.EVENTS.some(e => e.tone === 'bane'), '应同时包含助长与遏制事件');
});

test('M4：随机事件按种子确定性触发，遵守冷却、条件与持续时长', () => {
  const Events = require('../src/events.js');
  function run(seed) {
    const g = Engine.createGame({ seed });
    g.start('qinglan');
    const seen = [];
    for (let i = 0; i < 400; i++) {
      const before = g.state.eventLog.length;
      g.tick();
      if (g.state.eventLog.length > before) {
        const entry = g.state.eventLog[g.state.eventLog.length - 1];
        seen.push(entry.day + ':' + entry.id);
        const ev = Events.byId[entry.id];
        assert.ok(ev, `未登记的事件 ${entry.id}`);
        assert.ok(entry.day >= Engine.constants.EVENT_START_DAY, '事件不应早于起始日');
        assert.ok(entry.text && entry.desc, '事件记录缺少文案');
        if (ev.effects) {
          assert.ok(g.state.timedEvents.some(t => t.eventId === ev.id), `延时事件 ${ev.id} 未进入生效列表`);
        }
      }
      for (const t of g.state.timedEvents) {
        const ev = Events.byId[t.eventId];
        assert.ok(t.daysLeft > 0 && t.daysLeft <= ev.duration, `临时事件 ${t.eventId} 时长越界`);
      }
    }
    return { g, seen };
  }
  const a = run(20261224);
  const b = run(20261224);
  assert.ok(a.g.state.eventLog.length > 0, '400 天内应触发随机事件');
  assert.deepEqual(a.seen, b.seen, '同种子事件序列应一致');
  const log = a.g.state.eventLog;
  for (let i = 1; i < log.length; i++) {
    assert.ok(log[i].day - log[i - 1].day >= Engine.constants.EVENT_COOLDOWN, '相邻事件间隔小于冷却');
    assert.notEqual(log[i].id, log[i - 1].id, '同一事件不应连续触发');
  }
});

test('M4：新闻播报覆盖感染、病亡、封关、解药等里程碑', () => {
  const game = Engine.createGame({ seed: 20261224 });
  game.start('qinglan');
  for (let i = 0; i < 700 && game.state.status === 'playing'; i++) game.tick();
  const state = game.state;
  assert.ok(state.news.length > 0);
  assert.ok(state.news.length <= 120);
  for (const item of state.news) {
    assert.ok(item.day >= 1 && item.kind && item.text, '新闻条目结构不完整');
  }
  for (const key of ['firstSpread', 'firstDeath', 'inf10k', 'inf1m', 'firstClosure', 'firstLandClose', 'cureStart', 'cure25']) {
    assert.equal(state.newsSeen[key], true, `缺少里程碑新闻 ${key}`);
  }
  const kinds = new Set(state.news.map(n => n.kind));
  assert.ok(kinds.has('milestone') && kinds.has('event') && kinds.has('ending'), '新闻应覆盖里程碑、事件与结局');
});

test('M4：三档难度的初始 DNA、警觉与解药节奏不同', () => {
  const easy = Engine.createGame({ seed: 7, difficulty: 'easy' });
  const normal = Engine.createGame({ seed: 7, difficulty: 'normal' });
  const hard = Engine.createGame({ seed: 7, difficulty: 'hard' });
  assert.equal(easy.state.dna, 25);
  assert.equal(normal.state.dna, 15);
  assert.equal(hard.state.dna, 10);
  assert.equal(Engine.constants.START_DNA, 15);

  // 开局后不能再改难度
  assert.equal(normal.setDifficulty('hard'), true);
  assert.equal(normal.state.difficulty, 'hard');
  assert.equal(normal.state.dna, 10);
  normal.start('qinglan');
  assert.equal(normal.setDifficulty('easy'), false);

  // 同种子下困难警觉更高
  const gEasy = Engine.createGame({ seed: 20261224, difficulty: 'easy' });
  const gHard = Engine.createGame({ seed: 20261224, difficulty: 'hard' });
  gEasy.start('qinglan');
  gHard.start('qinglan');
  for (let i = 0; i < 220; i++) { gEasy.tick(); gHard.tick(); }
  assert.ok(gHard.state.awareness > gEasy.state.awareness, '困难难度警觉应高于简单');

  // 同种子默认局：简单撑得更久，困难解药更快
  function endDay(diff) {
    const g = Engine.createGame({ seed: 20261224, difficulty: diff });
    g.start('qinglan');
    let guard = 0;
    while (g.state.status === 'playing' && guard++ < 1400) g.tick();
    return g.state;
  }
  const endEasy = endDay('easy');
  const endHard = endDay('hard');
  assert.equal(endEasy.ending, 'cure');
  assert.equal(endHard.ending, 'cure');
  assert.ok(endEasy.day > endHard.day, '简单难度应比困难难度坚持更久');
});

test('M4：结局·传播断绝——疫情未成势便消退（且未开局不触发）', () => {
  const idle = Engine.createGame({ seed: 1 });
  for (let i = 0; i < 30; i++) idle.tick();
  assert.equal(idle.state.status, 'playing', '未开始传播不应判负');
  assert.equal(idle.state.ending, null);

  const game = Engine.createGame({ seed: 1 });
  game.start('qinglan');
  game.state.modifiers.recoveryMult = 1000; // 极端康复条件，令传播迅速断绝
  for (let i = 0; i < 6 && game.state.status === 'playing'; i++) game.tick();
  assert.equal(game.state.status, 'lost');
  assert.equal(game.state.ending, 'collapse');
  assert.equal(Engine.ENDINGS.collapse.status, 'lost');
  assert.ok(game.state.news.some(n => n.kind === 'ending'));
});

test('§5.8B：彻底统治——全部地区染病且未达肃清阈值即进入三界抉择', () => {
  const game = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  game.start('qinglan');
  game.state.dna = 1e9;
  const build = ['wuxiang', 'fulu', 'huoxin', 'yijing', 'shiyuan', 'zhangqi', 'wuyuan', 'yidao', 'guchong', 'hansui', 'lihuo', 'hanba', 'shizhang', 'yiling', 'xuanbing', 'yinyang', 'taichu', 'mengyan', 'yifen', 'xiere'];
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of build) {
      if (game.canBuyUpgrade(id).ok) { game.buyUpgrade(id); changed = true; }
    }
  }
  let guard = 0;
  while (game.state.status === 'playing' && game.state.phase === 'mortal' && guard++ < 1200) game.tick();
  const state = game.state;
  assert.equal(state.status, 'playing');
  assert.equal(state.phase, 'choice');
  assert.ok(state.regions.every(r => r.infectedEver), '彻底统治时全部地区应曾感染');
  const dead = state.regions.reduce((s, r) => s + r.D, 0);
  let worldPop = 0;
  for (const r of Data.REGIONS) worldPop += r.pop;
  assert.ok(dead / worldPop < Engine.constants.WIN_DEATH_RATIO, '未达肃清死亡阈值才进入抉择');
  assert.ok(state.news.some(n => n.text.includes('可攻天庭，或入地府')));

  // 抉择阶段不再推进天数，且必须先择界
  const frozenDay = state.day;
  const frozenRng = state.rngState;
  game.tick();
  assert.equal(state.day, frozenDay);
  assert.equal(state.rngState, frozenRng);
  assert.equal(game.chooseRealm('limbo'), false);
  assert.equal(state.phase, 'choice');
  assert.equal(game.chooseRealm('heaven'), true);
  assert.equal(state.phase, 'heaven');
  assert.equal(game.chooseRealm('underworld'), false);
  const heavenDay = state.day;
  game.tick();
  assert.equal(state.day, heavenDay + 1, '选定天庭后应开始推进九重天日程');
  assert.equal(state.heaven.day, 1, '天庭日数同步推进');
  assert.equal(Object.keys(state.heaven.palaces).length, 16, '天庭应初始化 16 宫');
  assert.ok(game.getRealmInfo().totalPop === 97001, '天庭总人口 97001');
  assert.ok(game.state.news.some(n => n.text.includes('攻打天庭')));
});

test('§5.8B：「留驻人界」结束选项——直接终局胜利 mortal_end，按人界正常灵气结算', () => {
  assert.equal(Engine.ENDINGS.mortal_end.id, 'mortal_end');
  assert.equal(Engine.ENDINGS.mortal_end.status, 'won');
  assert.equal(Engine.ENDINGS.mortal_end.label, '胜利');
  assert.equal(Engine.ENDINGS.mortal_end.title, '人界独尊');

  const game = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  game.start('qinglan');
  assert.equal(game.chooseRealm('mortal_end'), false, '非抉择阶段不可留驻');
  for (const r of game.state.regions) {
    if (!r.infectedEver) {
      const c = Math.min(100, r.S);
      r.S -= c; r.I += c; r.infectedEver = true;
    }
  }
  game.state.totalInfectedEver = 1e4;
  game.state.day = 30;
  game.state.phase = 'choice';
  const choice = Engine.loadGame(JSON.stringify(game.exportSave()));
  assert.equal(choice.state.phase, 'choice');

  assert.equal(choice.chooseRealm('mortal_end'), true);
  assert.equal(choice.state.phase, 'mortal');
  assert.equal(choice.state.status, 'won');
  assert.equal(choice.state.ending, 'mortal_end');
  assert.equal(choice.state.endingDay, 30);
  assert.ok(choice.state.news.some(n => n.kind === 'ending' && n.text.includes('人界独尊')));
  assert.equal(choice.chooseRealm('heaven'), false, '终局后不可再进两界');
  assert.equal(choice.chooseRealm('mortal_end'), false);

  const after = Engine.loadGame(JSON.stringify(choice.exportSave()));
  assert.equal(after.state.status, 'won');
  assert.equal(after.state.ending, 'mortal_end');
  after.tick();
  assert.equal(after.state.day, 30, '终局后不再推进');

  const res = Engine.computeQiSettlement(choice.state, null);
  assert.equal(res.won, true);
  const expected = Math.round((Engine.QI_SETTLE.winBase + 37 * Engine.QI_SETTLE.winPerRegion +
    Math.max(0, Engine.constants.MAX_DAYS - 30) * Engine.QI_SETTLE.winDayRate) * 1.0) + Engine.QI_SETTLE.firstWinBonus;
  assert.equal(res.qi, expected, '按人界正常公式结算、不翻倍');
});

test('§5.8B：旧版「全球肃清」存档仍可兼容载入', () => {
  const game = Engine.createGame({ seed: 11 });
  game.start('qinglan');
  for (const r of game.state.regions) {
    r.infectedEver = true;
    r.D = r.pop * 0.3;
    r.S = r.pop * 0.4;
    r.I = r.pop * 0.1;
    r.R = r.pop * 0.2;
  }
  game.state.totalInfectedEver = 1e8;
  game.state.status = 'won';
  game.state.ending = 'purge';
  game.state.endingDay = 123;
  const raw = game.exportSave();
  delete raw.state.phase; // 模拟旧版无 phase 字段的存档
  const loaded = Engine.loadGame(raw);
  assert.equal(loaded.state.status, 'won');
  assert.equal(loaded.state.ending, 'purge');
  assert.equal(loaded.state.phase, 'mortal');
});

test('§5.8B：全地区历染且死亡占比达旧阈值，仍进入三界抉择而非直接肃清', () => {
  const game = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  game.start('qinglan');
  const state = game.state;
  let worldPop = 0;
  for (const r of state.regions) {
    worldPop += r.pop;
    r.infectedEver = true;
    r.D = r.pop * 0.3;
    r.R = r.pop * 0.29;
    r.I = r.pop * 0.01;
    r.S = r.pop * 0.4;
  }
  state.totalInfectedEver = worldPop;
  state.awareness = 0;
  state.cureProgress = 0;
  state.cureStarted = false;
  game.tick();
  const dead = state.regions.reduce((s, r) => s + r.D, 0);
  assert.ok(dead / worldPop >= Engine.constants.WIN_DEATH_RATIO, '死亡占比应达到旧肃清阈值');
  assert.equal(state.status, 'playing');
  assert.equal(state.ending, null);
  assert.equal(state.phase, 'choice');
});

test('§5.8B：旧档 v1–v6 载入自动补齐网状前置（不扣 DNA），再导出为 v7；v7 仍严格拒绝缺前置', () => {
  const g = Engine.createGame({ seed: 77, difficulty: 'normal' });
  g.start('qinglan');
  const base = JSON.parse(JSON.stringify(g.exportSave()));

  const v6 = JSON.parse(JSON.stringify(base));
  v6.v = 6;
  v6.state.upgrades = { shigu: 1 };
  v6.state.dna = 123;
  const loaded = Engine.loadGame(v6);
  assert.equal(loaded.state.upgrades.shigu, 1);
  assert.equal(loaded.state.upgrades.xuanluo, 1, '应补齐 蚀骨销魂 的前置 玄络瘀毒');
  assert.equal(loaded.state.upgrades.xiere, 1, '应递归补齐 邪热蒸腾');
  assert.equal(loaded.state.upgrades.wuyuan || 0, 0, '不应凭空添加无关升级');
  assert.equal(loaded.state.dna, 123, '迁移不应扣除 DNA');
  const out = JSON.parse(JSON.stringify(loaded.exportSave()));
  assert.equal(out.v, 7);
  assert.deepEqual(out.state.upgrades, { xiere: 1, xuanluo: 1, shigu: 1 });

  const strict = JSON.parse(JSON.stringify(base));
  strict.v = 7;
  strict.state.upgrades = { shigu: 1 };
  assert.throws(() => Engine.loadGame(strict), /存档/, 'v7 缺前置应拒绝');
});

test('M4：结局·超出时限——千日未决判负', () => {
  const game = Engine.createGame({ seed: 7, difficulty: 'easy' });
  game.start('qinglan');
  const state = game.state;
  const r = game.getRegion('qinglan');
  // 构造迁延局：仅一地有低度活跃疫情，警觉不足以启动解药，亦不满足肃清或断绝
  const keep = 1000;
  r.I = keep;
  r.S = r.pop - keep;
  r.R = 0;
  r.D = 0;
  r.infectedEver = true;
  for (const other of state.regions) {
    if (other.id === 'qinglan') continue;
    other.S = other.pop;
    other.I = 0;
    other.R = 0;
    other.D = 0;
    other.infectedEver = false;
  }
  state.totalInfectedEver = keep;
  state.awareness = 0;
  state.cureStarted = false;
  state.cureStartDay = null;
  state.cureProgress = 0;
  state.day = Engine.constants.MAX_DAYS - 1;
  game.tick();
  assert.equal(state.day, Engine.constants.MAX_DAYS);
  assert.equal(state.status, 'lost');
  assert.equal(state.ending, 'timeout');
  assert.equal(Engine.ENDINGS.timeout.status, 'lost');
  assert.ok(state.news.some(n => n.kind === 'ending' && n.text.includes('时限已至')));
});

test('M4：太初疫源的免疫逃逸让康复者回流易感，人口仍守恒', () => {
  function setup(withTaichu) {
    const g = Engine.createGame({ seed: 3 });
    g.start('qinglan');
    g.state.dna = 1e9;
    g.state.upgrades.yijing = 2;
    g.state.upgrades.shiyuan = 2;
    if (withTaichu) assert.equal(g.buyUpgrade('taichu').ok, true);
    g.state.totalInfectedEver = 0;
    for (const r of g.state.regions) { r.S = 0; r.I = 0; r.R = 0; r.D = 0; r.infectedEver = false; r.closedAir = true; r.closedSea = true; r.closedLand = true; }
    const r = g.getRegion('qinglan');
    r.S = 0; r.I = 0; r.R = r.pop; r.D = 0;
    return g;
  }
  const withT = setup(true);
  assert.ok(withT.state.modifiers.waning > 0);
  withT.tick();
  const rt = withT.getRegion('qinglan');
  assert.ok(rt.R < rt.pop, '太初疫源下康复者应部分回流易感');
  assert.ok(rt.S > 0, '太初疫源下易感人群应增加');
  assert.ok(Math.abs(rt.S + rt.I + rt.R + rt.D - rt.pop) < 1e-4, '免疫逃逸后人口应守恒');

  const plain = setup(false);
  assert.equal(plain.state.modifiers.waning, 0);
  plain.tick();
  const rp = plain.getRegion('qinglan');
  assert.equal(rp.S, 0, '无太初疫源时康复者应保持免疫');
  assert.ok(rp.R <= rp.pop);
  assert.ok(rt.S > rp.S, '太初疫源应让易感人群更多');
});

test('M5：疫种改名——去空白、截断超长、空名清空', () => {
  const game = Engine.createGame({ seed: 1 });
  assert.equal(game.state.pathogenName, '');
  assert.equal(game.setPathogenName('  玄冥疫君  '), '玄冥疫君');
  assert.equal(game.state.pathogenName, '玄冥疫君');
  assert.equal(game.setPathogenName('一二三四五六七八九十甲乙丙丁'), '一二三四五六七八九十甲乙');
  assert.equal(game.state.pathogenName.length, Engine.constants.PATHOGEN_NAME_MAX);
  assert.equal(game.setPathogenName(null), '');
  assert.equal(game.state.pathogenName, '');
});

test('M5：存档往返——导出后再载入，后续模拟逐位一致且引用有效', () => {
  const game = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  game.start('qinglan');
  game.setPathogenName('玄冥疫君');
  game.state.dna = 500;
  assert.equal(game.buyUpgrade('xiere').ok, true);
  assert.equal(game.buyUpgrade('xiere').ok, true);
  assert.equal(game.buyUpgrade('wuxiang').ok, true);
  assert.equal(game.buyUpgrade('yijing').ok, true);
  assert.equal(game.buyUpgrade('xuanbing').ok, true);
  assert.equal(game.buyUpgrade('fulu').ok, true);
  for (let i = 0; i < 90; i++) game.tick();
  const stateRef = game.state;

  const save = game.exportSave();
  assert.equal(save.v, Engine.SAVE_VERSION);
  assert.equal(typeof save.savedAt, 'string');
  assert.ok(save.state && typeof save.state === 'object');

  // 经过一次 JSON 字符串往返，模拟真实导入
  const loaded = Engine.loadGame(JSON.stringify(save));
  assert.equal(loaded.state.day, 90);
  assert.equal(loaded.state.pathogenName, '玄冥疫君');
  assert.equal(loaded.state.difficulty, 'normal');
  assert.equal(loaded.state.startRegion, 'qinglan');
  assert.equal(loaded.state.dna, game.state.dna);
  assert.deepEqual(loaded.state.upgrades, { xiere: 2, wuxiang: 1, yijing: 1, xuanbing: 1, fulu: 1 });
  assert.ok(loaded.state.modifiers.cureSlow > 0, '升级修正应在读档后重建');
  assert.ok(loaded.getRegion('qinglan'), '读档后 regionById 应重建');
  assert.equal(loaded.getRegion('qinglan').I, game.getRegion('qinglan').I);

  // 同一存档用实例方法原地读入：state 引用保持不变
  const other = Engine.createGame({ seed: 1 });
  const otherRef = other.state;
  other.loadState(save);
  assert.equal(other.state, otherRef, 'loadState 应原地替换 state 内容');
  other.setPathogenName('玄冥疫君');
  assert.equal(other.state.pathogenName, '玄冥疫君');

  for (let i = 0; i < 120; i++) {
    game.tick();
    loaded.tick();
    other.tick();
  }
  assert.equal(loaded.toJSON(), game.toJSON(), '读档后继续模拟应与原局逐位一致');
  assert.equal(other.toJSON(), game.toJSON(), '原地读档后继续模拟应与原局逐位一致');
  assert.equal(game.state, stateRef);
});

test('M5：存档往返——随机事件状态同步，事件序列保持确定', () => {
  const game = Engine.createGame({ seed: 424242, difficulty: 'easy' });
  game.start('qinglan');
  for (let i = 0; i < 60; i++) game.tick();
  const save = JSON.parse(JSON.stringify(game.exportSave()));
  const loaded = Engine.loadGame(save);
  for (let i = 0; i < 200 && game.state.status === 'playing'; i++) {
    game.tick();
    loaded.tick();
    assert.equal(loaded.state.eventLog.length, game.state.eventLog.length);
    if (game.state.eventLog.length) {
      const a = game.state.eventLog[game.state.eventLog.length - 1];
      const b = loaded.state.eventLog[loaded.state.eventLog.length - 1];
      assert.equal(b.day, a.day);
      assert.equal(b.id, a.id);
    }
  }
  assert.equal(loaded.state.eventRngState, game.state.eventRngState);
  assert.equal(loaded.toJSON(), game.toJSON());
});

test('M5：存档往返——进行中与各结局状态均可恢复', () => {
  function roundTrip(game) {
    const save = JSON.stringify(game.exportSave());
    const loaded = Engine.loadGame(save);
    assert.equal(loaded.state.status, game.state.status);
    assert.equal(loaded.state.ending, game.state.ending);
    assert.equal(loaded.state.phase, game.state.phase);
    assert.equal(loaded.state.day, game.state.day);
    assert.equal(loaded.state.endingDay, game.state.endingDay);
    assert.equal(loaded.state.cureProgress, game.state.cureProgress);
    assert.deepEqual(loaded.state.upgrades, game.state.upgrades);
    assert.ok(loaded.state.news.some(n => n.kind === 'ending') === game.state.news.some(n => n.kind === 'ending'));
    for (const r of loaded.state.regions) {
      assert.ok(Math.abs(r.S + r.I + r.R + r.D - r.pop) < 1e-3);
    }
    return loaded;
  }

  // 进行中
  const playing = Engine.createGame({ seed: 5, difficulty: 'normal' });
  playing.start('liuli');
  playing.state.dna = 300;
  playing.buyUpgrade('yijing');
  playing.buyUpgrade('shiyuan');
  for (let i = 0; i < 80; i++) playing.tick();
  assert.equal(playing.state.status, 'playing');
  const rtPlaying = roundTrip(playing);
  rtPlaying.tick();
  playing.tick();
  assert.equal(rtPlaying.toJSON(), playing.toJSON());

  // 解药结局（不操作自然输）
  const cureGame = Engine.createGame({ seed: 20261224, difficulty: 'easy' });
  cureGame.start('qinglan');
  let guard = 0;
  while (cureGame.state.status === 'playing' && guard++ < 1200) cureGame.tick();
  assert.equal(cureGame.state.ending, 'cure');
  const rtCure = roundTrip(cureGame);
  rtCure.tick();
  assert.equal(rtCure.state.day, cureGame.state.day, '已结束局面读档后不应继续推进');

  // 传播断绝
  const collapse = Engine.createGame({ seed: 1 });
  collapse.start('qinglan');
  collapse.state.modifiers.recoveryMult = 1000;
  for (let i = 0; i < 6 && collapse.state.status === 'playing'; i++) collapse.tick();
  assert.equal(collapse.state.ending, 'collapse');
  roundTrip(collapse);

  // 彻底统治抉择（三界推进）
  const choice = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  choice.start('qinglan');
  choice.state.dna = 1e9;
  const build = ['wuxiang', 'fulu', 'huoxin', 'yijing', 'shiyuan', 'zhangqi', 'wuyuan', 'yidao', 'guchong', 'hansui', 'lihuo', 'hanba', 'shizhang', 'yiling', 'xuanbing', 'yinyang', 'taichu', 'mengyan', 'yifen', 'xiere'];
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of build) {
      if (choice.canBuyUpgrade(id).ok) { choice.buyUpgrade(id); changed = true; }
    }
  }
  guard = 0;
  while (choice.state.status === 'playing' && choice.state.phase === 'mortal' && guard++ < 1200) choice.tick();
  assert.equal(choice.state.phase, 'choice');
  const rtChoice = roundTrip(choice);
  assert.equal(rtChoice.state.phase, 'choice');
  assert.equal(rtChoice.state.day, choice.state.day);
  rtChoice.tick();
  assert.equal(rtChoice.state.day, choice.state.day, '抉择阶段读档后不应推进');
  // 选定天庭后往返
  assert.equal(choice.chooseRealm('heaven'), true);
  const rtHeaven = roundTrip(choice);
  assert.equal(rtHeaven.state.phase, 'heaven');
  assert.equal(rtHeaven.chooseRealm('underworld'), false);
  // 地府往返
  const underworld = Engine.loadGame(JSON.stringify(choice.exportSave()));
  underworld.state.phase = 'choice';
  assert.equal(underworld.chooseRealm('underworld'), true);
  const rtUnder = roundTrip(underworld);
  assert.equal(rtUnder.state.phase, 'underworld');

  // 超出时限
  const timeout = Engine.createGame({ seed: 7, difficulty: 'easy' });
  timeout.start('qinglan');
  const ts = timeout.state;
  const tr = timeout.getRegion('qinglan');
  tr.I = 1000; tr.S = tr.pop - 1000; tr.infectedEver = true;
  for (const other of ts.regions) {
    if (other.id === 'qinglan') continue;
    other.S = other.pop; other.I = 0; other.R = 0; other.D = 0; other.infectedEver = false;
  }
  ts.totalInfectedEver = 1000;
  ts.day = Engine.constants.MAX_DAYS - 1;
  timeout.tick();
  assert.equal(timeout.state.ending, 'timeout');
  roundTrip(timeout);
});

test('M5：损坏或非法的存档被拒绝，且不破坏当前对局', () => {
  const base = Engine.createGame({ seed: 11, difficulty: 'normal' });
  base.start('qinglan');
  for (let i = 0; i < 30; i++) base.tick();
  base.state.dna = 100;
  base.buyUpgrade('zhangqi');
  base.buyUpgrade('yidao');
  for (let i = 0; i < 10; i++) base.tick();
  const good = JSON.parse(JSON.stringify(base.exportSave()));
  const target = Engine.createGame({ seed: 1 });
  target.start('liuli');
  target.state.dna = 77;
  const before = target.toJSON();
  const targetRef = target.state;

  function clone() { return JSON.parse(JSON.stringify(good)); }
  function expectReject(mutator, label) {
    const bad = mutator(clone());
    assert.throws(() => target.loadState(bad), /存档/, `应拒绝：${label}`);
    assert.equal(target.toJSON(), before, `拒绝后状态不应改变：${label}`);
    assert.equal(target.state, targetRef);
  }
  assert.throws(() => target.loadState('{not json'), /存档不是有效的 JSON/);
  assert.throws(() => target.loadState(null), /存档格式无效/);
  assert.throws(() => target.loadState([]), /存档格式无效/);
  expectReject(s => { s.v = 99; return s; }, '版本不支持');
  expectReject(s => { delete s.state; return s; }, '缺少状态');
  expectReject(s => { s.state.difficulty = 'nightmare'; return s; }, '难度非法');
  expectReject(s => { s.state.day = Engine.constants.MAX_DAYS + 1; return s; }, '天数越界');
  expectReject(s => { s.state.day = -1; return s; }, '天数为负');
  expectReject(s => { s.state.dna = -5; return s; }, 'DNA 为负');
  expectReject(s => { s.state.dna = NaN; return s; }, 'DNA 非有限数');
  expectReject(s => { s.state.rngState = 0; return s; }, '随机状态为 0');
  expectReject(s => { s.state.eventRngState = 1.5; return s; }, '事件随机状态非整数');
  expectReject(s => { s.state.awareness = 120; return s; }, '警觉越界');
  expectReject(s => { s.state.cureProgress = 101; return s; }, '解药进度越界');
  expectReject(s => { s.state.cureStarted = true; s.state.cureStartDay = null; return s; }, '解药启动记录缺失');
  expectReject(s => { s.state.status = 'won'; s.state.ending = 'cure'; return s; }, '结局与胜负不一致');
  expectReject(s => { s.state.status = 'won'; s.state.ending = null; return s; }, '缺少结局');
  expectReject(s => { s.state.ending = 'banana'; return s; }, '结局非法');
  expectReject(s => { s.state.startRegion = 'atlantis'; return s; }, '起始地区未知');
  expectReject(s => { s.state.lastEventId = 'nope'; return s; }, '上次事件未知');
  expectReject(s => { s.state.regions.pop(); return s; }, '地区数量不符');
  expectReject(s => { s.state.regions[0].id = 'atlantis'; return s; }, '未知地区');
  expectReject(s => { s.state.regions[1].id = s.state.regions[0].id; return s; }, '地区重复');
  expectReject(s => { s.state.regions[0].S = -1; return s; }, '人口为负');
  expectReject(s => { s.state.regions[0].S = 1; return s; }, '人口不守恒');
  expectReject(s => { s.state.regions[0].I = Infinity; return s; }, '人口非有限数');
  expectReject(s => { s.state.regions[0].protectionLevel = 4; return s; }, '防疫等级越界');
  expectReject(s => { s.state.regions[0].protectionLevel = 1.5; return s; }, '防疫等级非整数');
  expectReject(s => { s.state.regions[0].closedAir = 'yes'; return s; }, '口岸状态非布尔');
  expectReject(s => { s.state.upgrades.unknown = 1; return s; }, '未知升级');
  expectReject(s => { s.state.upgrades.yidao = 99; return s; }, '升级等级越界');
  expectReject(s => { s.state.upgrades.yidao = -1; return s; }, '升级等级为负');
  expectReject(s => { s.state.upgrades.yidao = 1.5; return s; }, '升级等级非整数');
  expectReject(s => { s.state.upgrades.shigu = 1; return s; }, '升级前置缺失');
  expectReject(s => { s.state.upgrades.wuxiang = 1; s.state.upgrades.lieyi = 1; return s; }, '互斥升级并存');
  expectReject(s => { s.state.timedEvents = [{ eventId: 'nope', daysLeft: 1 }]; return s; }, '临时事件未知');
  expectReject(s => { s.state.timedEvents = [{ eventId: 'shanglu', daysLeft: 999 }]; return s; }, '临时事件时长越界');
  expectReject(s => { s.state.news = [{ day: 1, kind: '', text: 'x' }]; return s; }, '新闻条目无效');
  expectReject(s => { s.state.newsSeen = { firstSpread: 'yes' }; return s; }, '新闻去重表条目无效');
  expectReject(s => { s.state.eventLog = [{ day: 1 }]; return s; }, '事件记录条目无效');
  expectReject(s => { s.state.phase = 'limbo'; return s; }, '界域阶段非法');
  expectReject(s => { s.state.phase = 'choice'; return s; }, '未全境染疫却处于抉择阶段');
  expectReject(s => { s.state.phase = 'underworld'; return s; }, '未全境染疫却已入地府');
  expectReject(s => { s.state.cultivators = 'bad'; return s; }, '修士数据非数组');
  expectReject(s => { delete s.state.cultivationRngState; return s; }, '修行随机状态缺失');
  expectReject(s => { s.state.cultivationRngState = 0; return s; }, '修行随机状态为 0');
  expectReject(s => { s.state.cultivators[0].realm = 0; return s; }, '修士境界越界（凡人）');
  expectReject(s => { s.state.cultivators[0].realm = 11; return s; }, '修士境界越界（超合道）');
  expectReject(s => { s.state.cultivators[0].progress = -1; return s; }, '修士修为为负');
  expectReject(s => { s.state.cultivators[0].progress = Engine.CULTIVATION_THRESHOLDS[1]; return s; }, '修士修为达到阈值未突破');
  expectReject(s => { s.state.cultivators[0].region = 'atlantis'; return s; }, '修士地区未知');
  expectReject(s => { s.state.cultivators[0].infected = 'yes'; return s; }, '修士染疫非布尔');
  expectReject(s => { s.state.regions[0].cultivators = []; return s; }, '地区修士统计长度不符');
  expectReject(s => { s.state.regions[0].cultivators[3] = -1; return s; }, '地区修士统计为负');
  expectReject(s => { delete s.state.regions[0].cultivators; return s; }, '地区修士统计缺失');
  expectReject(s => { delete s.state.omens; return s; }, '异象记录缺失');
  expectReject(s => { s.state.omens = 'bad'; return s; }, '异象记录非数组');
  expectReject(s => { s.state.omens = [null]; return s; }, '异象条目无效');
  expectReject(s => { s.state.omens = [{ realm: 3, day: 0, region: 'qinglan' }]; return s; }, '异象境界越界（低于元婴）');
  expectReject(s => { s.state.omens = [{ realm: 11, day: 0, region: 'qinglan' }]; return s; }, '异象境界越界（超合道）');
  expectReject(s => { s.state.omens = [{ realm: 4.5, day: 0, region: 'qinglan' }]; return s; }, '异象境界非整数');
  expectReject(s => { s.state.omens = [{ realm: 4, day: 0, region: 'qinglan' }, { realm: 4, day: 1, region: 'qinglan' }]; return s; }, '异象境界重复');
  expectReject(s => { s.state.omens = [{ realm: 4, day: s.state.day + 1, region: 'qinglan' }]; return s; }, '异象天数越界');
  expectReject(s => { s.state.omens = [{ realm: 4, day: -1, region: 'qinglan' }]; return s; }, '异象天数为负');
  expectReject(s => { s.state.omens = [{ realm: 4, day: 0, region: 'atlantis' }]; return s; }, '异象地区未知');
  expectReject(s => {
    s.state.omens = [];
    s.state.cultivators[0].realm = 5; s.state.cultivators[0].progress = 0;
    return s;
  }, '化神异象记录缺失');
  expectReject(s => {
    s.state.omens = [{ realm: 5, day: 0, region: 'qinglan' }];
    s.state.cultivators[0].realm = 6; s.state.cultivators[0].progress = 0;
    return s;
  }, '炼虚异象记录缺失');
  expectReject(s => { s.state.status = 'lost'; s.state.ending = 'hedao'; return s; }, '合道结局缺少合道修士');
  expectReject(s => {
    s.state.omens = [{ realm: 10, day: 0, region: 'qinglan' }];
    s.state.cultivators[0].realm = 10; s.state.cultivators[0].progress = 0;
    return s;
  }, '合道修士与结局不一致');
  expectReject(s => {
    s.state.status = 'lost'; s.state.ending = 'hedao';
    s.state.omens = [5, 6, 7, 8, 9].map(realm => ({ realm, day: 0, region: 'qinglan' }));
    s.state.cultivators[0].realm = 10; s.state.cultivators[0].progress = 0;
    return s;
  }, '合道异象记录缺失');

  // 损坏读档失败后，原对局仍可正常继续
  const dayBefore = target.state.day;
  target.tick();
  assert.equal(target.state.day, dayBefore + 1);
  for (const r of target.state.regions) {
    assert.ok(Math.abs(r.S + r.I + r.R + r.D - r.pop) < 1e-3);
  }
});

test('§5.8A3：初始修士金字塔、区域统计与独立确定性', () => {
  const game = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  const counts = game.getRealmCounts();
  assert.deepEqual(counts, [493998509, 1200, 240, 48, 3, 0, 0, 0, 0, 0, 0]);
  assert.equal(counts.reduce((a, b) => a + b, 0), 494000000);
  assert.equal(game.state.cultivators.length, 1491);

  // 元婴固定 3 人分居 3 个不同地区
  const nascent = game.state.cultivators.filter(c => c.realm === 4);
  assert.equal(nascent.length, 3);
  assert.equal(new Set(nascent.map(c => c.region)).size, 3);

  // 初始修为在 [0, 阈值) 内
  for (const c of game.state.cultivators) {
    assert.ok(c.realm >= 1 && c.realm <= 4);
    assert.ok(c.progress >= 0 && c.progress < Engine.CULTIVATION_THRESHOLDS[c.realm]);
    assert.equal(c.infected, false);
  }

  // 地区统计同步：11 行人数、凡人 = 存活人口 - 存活修士
  let mortalSum = 0;
  for (const r of game.state.regions) {
    assert.ok(Array.isArray(r.cultivators) && r.cultivators.length === 11);
    assert.ok(r.cultivators.every(n => Number.isInteger(n) && n >= 0));
    mortalSum += r.cultivators[0];
  }
  assert.equal(mortalSum, 493998509);
  assert.deepEqual(game.getHighestRealm(), { realm: 4, name: '元婴', count: 3 });

  // 同种子逐位一致，不同种子不同
  const same = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  assert.deepEqual(same.state.cultivators, game.state.cultivators);
  assert.equal(same.state.cultivationRngState, game.state.cultivationRngState);
  const other = Engine.createGame({ seed: 20261225, difficulty: 'normal' });
  assert.notDeepEqual(other.state.cultivators, game.state.cultivators);

  // 修行初始化不消耗传播/事件随机流
  assert.equal(game.state.rngState, (20261224 >>> 0) || 1);
  assert.equal(game.state.eventRngState, ((20261224 ^ 0x9E3779B9) >>> 0) || 1);
  assert.notEqual(game.state.cultivationRngState, game.state.rngState);
});

test('§5.8A3：每日修为公式、难度系数与瘟疫压制', () => {
  function veinAndEnv(region) {
    const L = Math.min(5, Math.max(1, 1 + Math.round((region.wealth + region.healthcare - 0.75) * 5)));
    const vein = Engine.VEIN_COEFF[L];
    const x = Math.min(1, Math.max(0, (region.wealth + region.healthcare - 0.74) / 0.80));
    return vein * (0.85 + 0.25 * x);
  }

  const normal = Engine.createGame({ seed: 1, difficulty: 'normal' });
  const easy = Engine.createGame({ seed: 1, difficulty: 'easy' });
  const hard = Engine.createGame({ seed: 1, difficulty: 'hard' });
  const idx = normal.state.cultivators.findIndex(c => c.realm <= 3 && c.progress < Engine.CULTIVATION_THRESHOLDS[c.realm] - 20);
  assert.ok(idx >= 0);
  const regionId = normal.state.cultivators[idx].region;
  const expected = veinAndEnv(normal.getRegion(regionId));
  const p0 = normal.state.cultivators[idx].progress;
  const e0 = easy.state.cultivators[idx].progress;
  const h0 = hard.state.cultivators[idx].progress;

  normal.tick();
  easy.tick();
  hard.tick();

  const dNormal = normal.state.cultivators[idx].progress - p0;
  const dEasy = easy.state.cultivators[idx].progress - e0;
  const dHard = hard.state.cultivators[idx].progress - h0;
  assert.ok(Math.abs(dNormal - expected) < 1e-9, `普通难度日修为应为基础系数 ${expected}`);
  assert.ok(Math.abs(dEasy - expected * 0.8) < 1e-9, '简单难度修行系数应为 0.8');
  assert.ok(Math.abs(dHard - expected * 1.2) < 1e-9, '困难难度修行系数应为 1.2');

  // 死亡占比 50% 的地区：瘟疫压制 = 1 - 0.4*0.5 = 0.8（I=0 无传染风险）
  const suppressed = Engine.createGame({ seed: 1, difficulty: 'normal' });
  const idx2 = suppressed.state.cultivators.findIndex(c => c.realm <= 3 && c.progress < Engine.CULTIVATION_THRESHOLDS[c.realm] - 20);
  const rid2 = suppressed.state.cultivators[idx2].region;
  const reg = suppressed.getRegion(rid2);
  reg.D = reg.pop * 0.5;
  reg.S = reg.pop - reg.D;
  reg.I = 0;
  reg.R = 0;
  const before = suppressed.state.cultivators[idx2].progress;
  suppressed.tick();
  const delta = suppressed.state.cultivators[idx2].progress - before;
  assert.ok(Math.abs(delta - veinAndEnv(suppressed.getRegion(rid2)) * 0.8) < 1e-9);
});

test('§5.8A3：修士染疫停滞与境界抗性影响染疫、陨落概率', () => {
  function controlledGame() {
    const g = Engine.createGame({ seed: 1, difficulty: 'normal' });
    for (const r of g.state.regions) {
      r.S = r.pop; r.I = 0; r.R = 0; r.D = 0;
      r.infectedEver = false;
      r.closedLand = true; r.closedAir = true; r.closedSea = true;
    }
    const reg = g.getRegion('qinglan');
    reg.S = reg.pop * 0.5;
    reg.I = reg.pop * 0.5;
    reg.infectedEver = true;
    return g;
  }

  // 染疫概率：练气 0.95 vs 元婴 0.65（令区域感染力 = 1）
  const g = controlledGame();
  const region = g.getRegion('qinglan');
  const baseBeta = g.ratesAt(region).beta;
  g.state.attributes.infectivity = 0.45 / (baseBeta * 0.5);
  const list = [];
  for (let i = 0; i < 300; i++) {
    list.push({ realm: 1, progress: 0, region: 'qinglan', infected: false });
    list.push({ realm: 4, progress: 0, region: 'qinglan', infected: false });
  }
  g.state.cultivators = list;
  const originals = new Set(list);
  g.tick();
  for (const c of g.state.cultivators) {
    if (!originals.has(c)) {
      assert.equal(c.realm, 1, '新入道者应为练气');
      assert.equal(c.progress, 0);
      assert.equal(c.infected, false);
      continue;
    }
  }
  const qiInfected = g.state.cultivators.filter(c => originals.has(c) && c.realm === 1 && c.infected).length;
  const nascentInfected = g.state.cultivators.filter(c => originals.has(c) && c.realm === 4 && c.infected).length;
  assert.ok(qiInfected > nascentInfected + 40, `高境界应更难染疫：练气 ${qiInfected} / 元婴 ${nascentInfected}`);
  for (const c of g.state.cultivators) {
    if (!originals.has(c)) continue;
    if (c.infected) assert.equal(c.progress, 0, '染疫者修行应停滞');
    else assert.ok(c.progress > 0, '未染疫者应有修为增长');
  }

  // 陨落概率：染疫者按区域病死率 × 境界抗性判定，余者修为停滞
  const g2 = controlledGame();
  const region2 = g2.getRegion('qinglan');
  const targetAlpha = 0.5 / Engine.REALM_SUSCEPTIBILITY[1];
  g2.state.attributes.lethality = targetAlpha / (0.09 * (1.35 - 0.7 * region2.healthcare));
  const infectedList = [];
  for (let i = 0; i < 400; i++) {
    infectedList.push({ realm: 1, progress: 123, region: 'qinglan', infected: true });
    infectedList.push({ realm: 4, progress: 123, region: 'qinglan', infected: true });
  }
  g2.state.cultivators = infectedList;
  const orig2 = new Set(infectedList);
  g2.tick();
  const survivors2 = g2.state.cultivators.filter(c => orig2.has(c));
  const qiSurvive = survivors2.filter(c => c.realm === 1).length;
  const nascentSurvive = survivors2.filter(c => c.realm === 4).length;
  assert.ok(nascentSurvive > qiSurvive + 15, `高境界应更少陨落：练气存活 ${qiSurvive} / 元婴存活 ${nascentSurvive}`);
  for (const c of survivors2) {
    assert.equal(c.infected, true);
    assert.equal(c.progress, 123, '染疫未陨落者修行不应增长');
  }
  for (const c of g2.state.cultivators) {
    if (orig2.has(c)) continue;
    assert.equal(c.realm, 1);
    assert.equal(c.progress, 0);
    assert.equal(c.infected, false);
  }
});

test('§5.8A3：元婴及以上逐境界首次异象、同刻多条、存档续写与合道结局优先级', () => {
  const game = Engine.createGame({ seed: 1, difficulty: 'normal' });
  assert.deepEqual(game.state.omens, []);
  for (const c of game.state.cultivators) c.progress = 0;
  const cores = game.state.cultivators.filter(c => c.realm === 3);
  assert.ok(cores.length >= 2);
  const omenNews = () => game.state.news.filter(n => n.text.includes('天象异动'));

  // 首次晋入元婴（金丹→元婴）：触发异象
  cores[0].progress = Engine.CULTIVATION_THRESHOLDS[3] - 0.5;
  game.tick();
  assert.equal(cores[0].realm, 4);
  assert.equal(game.state.omens.length, 1);
  assert.equal(game.state.omens[0].realm, 4);
  assert.equal(game.state.omens[0].day, 1);
  assert.equal(game.state.omens[0].region, cores[0].region);
  assert.equal(Engine.omenTitleFor(4), '有修士突破金丹，晋入元婴！');
  assert.equal(omenNews().length, 1);
  assert.ok(omenNews()[0].text.includes('有修士突破金丹，晋入元婴'));
  assert.ok(omenNews()[0].text.includes(game.getRegion(cores[0].region).name));

  // 再次有人晋入元婴：不重复触发，也不改写首次记录
  for (const c of game.state.cultivators) if (c !== cores[1]) c.progress = 0;
  cores[1].progress = Engine.CULTIVATION_THRESHOLDS[3] - 0.5;
  game.tick();
  assert.equal(cores[1].realm, 4);
  assert.equal(game.state.omens.length, 1);
  assert.equal(omenNews().length, 1);

  // 逐境界：元婴→化神→炼虚→合体→大乘→渡劫，每个境界仅首次触发
  const runner = game.state.cultivators.find(c => c.realm === 4);
  const chain = [
    { from: 4, to: 5, title: '有修士突破元婴，晋入化神！' },
    { from: 5, to: 6, title: '有修士突破化神，晋入炼虚！' },
    { from: 6, to: 7, title: '有修士突破炼虚，晋入合体！' },
    { from: 7, to: 8, title: '有修士突破合体，晋入大乘！' },
    { from: 8, to: 9, title: '有修士突破大乘，晋入渡劫！' }
  ];
  for (const step of chain) {
    for (const c of game.state.cultivators) if (c !== runner) c.progress = 0;
    runner.progress = Engine.CULTIVATION_THRESHOLDS[step.from] - 0.5;
    const newsBefore = omenNews().length;
    game.tick();
    assert.equal(runner.realm, step.to);
    assert.equal(Engine.omenTitleFor(step.to), step.title);
    assert.equal(game.state.omens.length, step.to - 3);
    const last = game.state.omens[game.state.omens.length - 1];
    assert.equal(last.realm, step.to);
    assert.equal(last.day, game.state.day);
    assert.equal(last.region, runner.region);
    assert.equal(omenNews().length, newsBefore + 1);
    assert.ok(omenNews()[omenNews().length - 1].text.includes(step.title));
  }
  assert.equal(omenNews().length, 6);

  // 存档往返：异象记录、修士个体、修行 RNG 均逐位一致
  const loaded = Engine.loadGame(JSON.stringify(game.exportSave()));
  assert.equal(loaded.exportSave().v, Engine.SAVE_VERSION);
  assert.deepEqual(loaded.state.omens, game.state.omens);
  assert.deepEqual(loaded.state.cultivators, game.state.cultivators);
  assert.equal(loaded.state.cultivationRngState, game.state.cultivationRngState);
  for (let i = 0; i < 10; i++) { game.tick(); loaded.tick(); }
  assert.equal(loaded.toJSON(), game.toJSON());

  // 同一天两位修士分别晋入元婴与化神：两条异象同日各记一次
  const multi = Engine.createGame({ seed: 1, difficulty: 'normal' });
  for (const c of multi.state.cultivators) c.progress = 0;
  const mA = multi.state.cultivators.find(c => c.realm === 4);
  const mB = multi.state.cultivators.find(c => c.realm === 3);
  mA.progress = Engine.CULTIVATION_THRESHOLDS[4] - 0.5;
  mB.progress = Engine.CULTIVATION_THRESHOLDS[3] - 0.5;
  multi.tick();
  assert.equal(mA.realm, 5);
  assert.equal(mB.realm, 4);
  assert.equal(multi.state.omens.length, 2);
  assert.deepEqual(multi.state.omens.map(o => o.realm).sort((x, y) => x - y), [4, 5]);
  assert.ok(multi.state.omens.every(o => o.day === 1));
  assert.equal(multi.state.news.filter(n => n.text.includes('天象异动')).length, 2);
  const multiLoaded = Engine.loadGame(JSON.stringify(multi.exportSave()));
  assert.deepEqual(multiLoaded.state.omens, multi.state.omens);

  // 合道优先级高于解药：同一日解药到 100% 与有人晋入合道同时发生，应判合道失败
  const g = Engine.createGame({ seed: 1, difficulty: 'normal' });
  for (const c of g.state.cultivators) c.progress = 0;
  const target = g.state.cultivators[0];
  target.realm = 9;
  target.progress = Engine.CULTIVATION_THRESHOLDS[9] - 0.5;
  g.state.omens = [5, 6, 7, 8, 9].map(realm => ({ realm, day: 0, region: target.region }));
  g.state.cureStarted = true;
  g.state.cureStartDay = 0;
  g.state.cureProgress = 99.99;
  g.state.awareness = 100;
  g.tick();
  assert.equal(target.realm, 10);
  assert.equal(Engine.omenTitleFor(10), '有修士渡劫功成，晋入合道！');
  assert.equal(g.state.omens.length, 6);
  assert.equal(g.state.omens[g.state.omens.length - 1].realm, 10);
  assert.equal(g.state.omens[g.state.omens.length - 1].region, target.region);
  assert.ok(g.state.news.some(n => n.text.includes('有修士渡劫功成，晋入合道')));
  assert.equal(g.state.cureProgress, 100, '同日本应达成解药');
  assert.equal(g.state.status, 'lost');
  assert.equal(g.state.ending, 'hedao', '合道结局应优先于解药');
  assert.equal(g.state.endingDay, 1);
  assert.ok(g.state.news.some(n => n.kind === 'ending' && n.text.includes('合道镇疫')));
  assert.equal(Engine.ENDINGS.hedao.status, 'lost');
  assert.equal(Engine.ENDINGS.hedao.label, '失败');
  assert.equal(Engine.ENDINGS.hedao.title, '合道镇疫');
  assert.ok(Engine.ENDINGS.hedao.text.includes('晋入合道'));

  const hedaoLoaded = Engine.loadGame(JSON.stringify(g.exportSave()));
  assert.equal(hedaoLoaded.state.ending, 'hedao');
  assert.deepEqual(hedaoLoaded.state.omens, g.state.omens);
  assert.equal(hedaoLoaded.state.cultivators.filter(c => c.realm === 10).length, 1);
  hedaoLoaded.tick();
  assert.equal(hedaoLoaded.state.day, 1, '合道终局后不再推进');
});

test('§5.8A3：v2–v5 旧档单次化神异象转换为逐境界异象记录', () => {
  // 造一份 v5 旧档：无 omens，只有 omenSeen/omenDay/omenRegion（化神首次）
  const base = Engine.createGame({ seed: 3, difficulty: 'normal' });
  for (const c of base.state.cultivators) c.progress = 0;
  const high = base.state.cultivators[0];
  high.realm = 6;
  high.progress = 0;
  base.tick();
  const v5 = JSON.parse(JSON.stringify(base.exportSave()));
  v5.v = 5;
  delete v5.state.omens;
  v5.state.omenSeen = true;
  v5.state.omenDay = 1;
  v5.state.omenRegion = high.region;
  const loaded = Engine.loadGame(v5);
  assert.deepEqual(loaded.state.omens, [
    { realm: 5, day: 1, region: high.region },
    { realm: 6, day: 1, region: high.region }
  ]);
  assert.equal(loaded.exportSave().v, Engine.SAVE_VERSION);
  loaded.tick();
  assert.equal(loaded.state.day, 2);

  // 仅有化神旧记录（无更高境界修士）时只补化神一条
  const onlySpirit = Engine.createGame({ seed: 3, difficulty: 'normal' });
  for (const c of onlySpirit.state.cultivators) c.progress = 0;
  const asc = onlySpirit.state.cultivators.find(c => c.realm === 4);
  asc.progress = Engine.CULTIVATION_THRESHOLDS[4] - 0.5;
  onlySpirit.tick();
  const v5b = JSON.parse(JSON.stringify(onlySpirit.exportSave()));
  v5b.v = 5;
  delete v5b.state.omens;
  v5b.state.omenSeen = true;
  v5b.state.omenDay = 1;
  v5b.state.omenRegion = asc.region;
  const loadedB = Engine.loadGame(v5b);
  assert.deepEqual(loadedB.state.omens, [{ realm: 5, day: 1, region: asc.region }]);

  // v5 旧档缺化神异象标记仍拒绝
  const bad = JSON.parse(JSON.stringify(v5));
  delete bad.state.omenSeen;
  assert.throws(() => Engine.loadGame(bad), /存档/);
});

test('§5.8A3：v1 旧版存档载入时补齐初始修行状态', () => {
  const game = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  game.start('qinglan');
  for (let i = 0; i < 40; i++) game.tick();
  const raw = JSON.parse(JSON.stringify(game.exportSave()));
  raw.v = 1;
  delete raw.state.cultivationRngState;
  delete raw.state.cultivators;
  delete raw.state.omens;
  delete raw.state.omenSeen;
  delete raw.state.omenDay;
  delete raw.state.omenRegion;
  for (const r of raw.state.regions) delete r.cultivators;
  const loaded = Engine.loadGame(raw);
  assert.equal(loaded.state.day, 40);
  assert.equal(loaded.state.startRegion, 'qinglan');
  assert.equal(loaded.state.cultivators.length, 1491);
  const counts = loaded.getRealmCounts();
  assert.deepEqual(counts.slice(1), [1200, 240, 48, 3, 0, 0, 0, 0, 0, 0]);
  let alivePop = 0;
  for (const r of loaded.state.regions) {
    assert.ok(Array.isArray(r.cultivators) && r.cultivators.length === 11);
    alivePop += Math.floor(r.pop - r.D + 1e-6);
  }
  assert.equal(counts[0], alivePop - 1491);
  assert.deepEqual(loaded.state.omens, []);
  assert.equal(loaded.getHighestRealm().name, '元婴');
  assert.equal(loaded.exportSave().v, Engine.SAVE_VERSION);
  loaded.tick();
  assert.equal(loaded.state.day, 41);
});

test('§5.8C：机缘里程碑三选一、单卡刷新去重、暂存上限与放弃上限', () => {
  const game = Engine.createGame({ seed: 7, difficulty: 'normal' });
  game.start('qinglan');
  assert.equal(game.state.boonOffer, null);
  assert.equal(game.state.boonWaiveMax, Engine.BOON_WAIVE_BASE);
  assert.equal(Engine.BOON_OPTION_COUNT, 3);
  game.tick();
  const offer = game.state.boonOffer;
  assert.ok(offer, '首个疫区应触发机缘');
  assert.equal(offer.milestone, 1);
  assert.equal(offer.options.length, 3);
  assert.equal(new Set(offer.options.map(o => o.id)).size, 3);
  for (const o of offer.options) {
    assert.ok(BoonData.byId[o.id]);
    assert.equal(o.rerollsLeft, 1);
  }
  assert.deepEqual(game.state.boonMilestones, [1]);
  assert.ok(game.state.news.some(n => n.kind === 'boon'));

  // 待选未决时继续 tick 不叠加新机缘（界面层负责暂停）
  const dayBefore = game.state.day;
  game.tick();
  assert.equal(game.state.day, dayBefore + 1);
  assert.equal(game.state.boonOffer, offer);

  // 单卡刷新：不消耗放弃次数、不与本次已有选项重复、每卡仅一次
  const before = offer.options.map(o => o.id);
  const rr = game.rerollBoon(0);
  assert.equal(rr.ok, true);
  assert.equal(rr.id, game.state.boonOffer.options[0].id);
  assert.equal(before.includes(rr.id), false);
  assert.equal(new Set(game.state.boonOffer.options.map(o => o.id)).size, 3);
  assert.equal(game.state.boonOffer.options[0].rerollsLeft, 0);
  assert.equal(game.state.boonOffer.options[1].rerollsLeft, 1);
  assert.equal(game.state.boonOffer.options[2].rerollsLeft, 1);
  const again = game.rerollBoon(0);
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'noReroll');
  assert.equal(game.rerollBoon(9).ok, false);
  assert.equal(game.state.boonWaiveUsed, 0);
  assert.equal(game.rerollBoon(1).ok, true);

  // 暂存上限 3
  const st = game.stashBoon();
  assert.equal(st.ok, true);
  assert.equal(game.state.boonStash.length, 1);
  assert.equal(game.state.boonOffer, null);
  assert.equal(game.stashBoon().ok, false);

  readyBoon(game.state);
  infectUpTo(game.state, 5);
  game.tick();
  assert.equal(game.state.boonOffer.milestone, 5);
  assert.equal(game.stashBoon().ok, true);
  readyBoon(game.state);
  infectUpTo(game.state, 10);
  game.tick();
  assert.equal(game.state.boonOffer.milestone, 10);
  assert.equal(game.stashBoon().ok, true);
  readyBoon(game.state);
  infectUpTo(game.state, 15);
  game.tick();
  assert.equal(game.state.boonOffer.milestone, 15);
  const full = game.stashBoon();
  assert.equal(full.ok, false);
  assert.equal(full.reason, 'stashFull');
  assert.equal(game.state.boonStash.length, 3);

  // 从暂存队列补择其一：写入 boons、移出队列、相位记为 mortal
  const stashDef = BoonData.byId[game.state.boonStash[0].options[0].id];
  const ch = game.chooseBoon(0, 0);
  assert.equal(ch.ok, true);
  assert.equal(game.state.boons.length, 1);
  assert.equal(game.state.boons[0].id, stashDef.id);
  assert.equal(game.state.boons[0].phase, 'mortal');
  assert.equal(game.state.boonStash.length, 2);
  assert.equal(game.chooseBoon(0, 9).ok, false);
  // 暂存中的待选同样可单卡刷新一次
  assert.equal(game.rerollBoon(0, 0).ok, true);
  assert.equal(game.rerollBoon(0, 0).reason, 'noReroll');

  // 放弃：默认每局 2 次，用尽后待选仍在，必须择一
  assert.equal(game.waiveBoon().ok, true);
  assert.equal(game.state.boonWaiveUsed, 1);
  assert.equal(game.state.boonOffer, null);
  readyBoon(game.state);
  infectUpTo(game.state, 20);
  game.tick();
  assert.equal(game.state.boonOffer.milestone, 20);
  assert.equal(game.waiveBoon().ok, true);
  assert.equal(game.state.boonWaiveUsed, 2);
  readyBoon(game.state);
  infectUpTo(game.state, 25);
  game.tick();
  assert.equal(game.state.boonOffer.milestone, 25);
  const w3 = game.waiveBoon();
  assert.equal(w3.ok, false);
  assert.equal(w3.reason, 'waive');
  assert.ok(game.state.boonOffer, '放弃机会用尽后待选仍在');
  assert.equal(game.chooseBoon(2).ok, true);
  assert.equal(game.state.boons.length, 2);

  // 天机借筹：选择时立刻提升本局放弃上限
  const beforeMax = game.state.boonWaiveMax;
  game.state.boonOffer = {
    milestone: 25,
    options: [{ id: 'tianji', rerollsLeft: 1 }, { id: 'lingxi', rerollsLeft: 1 }, { id: 'qingfeng', rerollsLeft: 1 }]
  };
  assert.equal(game.chooseBoon(0).ok, true);
  assert.equal(game.state.boonWaiveMax, beforeMax + 1);
  assert.equal(game.state.boonOffer, null);

  // 唯一机缘不可重复持有，互斥机缘不可共存
  game.state.boons.push({ id: 'taixu', day: game.state.day, phase: 'mortal' });
  game.state.boonOffer = {
    milestone: 25,
    options: [{ id: 'taixu', rerollsLeft: 1 }, { id: 'youquan', rerollsLeft: 1 }, { id: 'lingxi', rerollsLeft: 1 }]
  };
  assert.equal(game.chooseBoon(0).reason, 'owned');
  assert.equal(game.chooseBoon(1).reason, 'excluded');
  const lingxiBefore = game.state.boons.filter(b => b.id === 'lingxi').length;
  assert.equal(game.chooseBoon(2).ok, true);
  assert.equal(game.state.boons.filter(b => b.id === 'lingxi').length, lingxiBefore + 1, '可叠加机缘可重复获得');
});

test('§5.8C：机缘效果生效、位面折减与修士干涉', () => {
  const base = Engine.createGame({ seed: 42, difficulty: 'normal' });
  const raw = base.exportSave();
  const slowed = JSON.parse(JSON.stringify(raw));
  slowed.state.boons = [{ id: 'duanmai', day: 0, phase: 'mortal' }];
  const g0 = Engine.loadGame(raw);
  const g1 = Engine.loadGame(slowed);
  const init0 = g0.state.cultivators[0].progress;
  const init1 = g1.state.cultivators[0].progress;
  g0.tick();
  g1.tick();
  const d0 = g0.state.cultivators[0].progress - init0;
  const d1 = g1.state.cultivators[0].progress - init1;
  assert.ok(d0 > 0);
  assert.ok(Math.abs(d1 / d0 - 0.92) < 1e-9, `修士修行应减缓 8%：${d1 / d0}`);
  assert.ok(Math.abs(g1.state.modifiers.cultivationSlow - 0.08) < 1e-9);

  const full = Engine.createGame({ seed: 42, difficulty: 'normal' });
  const sraw = full.exportSave();
  for (const r of sraw.state.regions) r.infectedEver = true;
  sraw.state.phase = 'choice';
  sraw.state.boons = [
    { id: 'lingxi', day: 0, phase: 'mortal' },
    { id: 'qingfeng', day: 0, phase: 'mortal' },
    { id: 'duanmai', day: 0, phase: 'mortal' },
    { id: 'wangsheng', day: 0, phase: 'mortal' }
  ];
  const g = Engine.loadGame(sraw);
  assert.ok(Math.abs(g.state.modifiers.dnaMult - 0.10) < 1e-9);
  assert.ok(Math.abs(g.state.modifiers.airSpreadMult - 0.15) < 1e-9);
  assert.ok(Math.abs(g.state.modifiers.cultivationSlow - 0.08) < 1e-9);
  assert.ok(Math.abs(g.state.modifiers.cureSlow - 0.06) < 1e-9);
  assert.equal(g.state.attributes.infectivity, Engine.constants.BASE_ATTRIBUTES.infectivity);

  assert.equal(g.chooseRealm('heaven'), true);
  assert.ok(Math.abs(g.state.modifiers.dnaMult - 0.10) < 1e-9, '资源类不折减');
  assert.ok(Math.abs(g.state.modifiers.airSpreadMult - 0.075) < 1e-9, '传播类天庭折减 50%');
  assert.ok(Math.abs(g.state.modifiers.cultivationSlow - 0) < 1e-9, '两界无修士修行，修行折减清零');
  assert.ok(Math.abs(g.state.modifiers.cureSlow - 0.03) < 1e-9);

  const g2 = Engine.loadGame(sraw);
  assert.equal(g2.chooseRealm('underworld'), true);
  assert.ok(Math.abs(g2.state.modifiers.dnaMult - 0.10) < 1e-9);
  assert.ok(Math.abs(g2.state.modifiers.airSpreadMult - 0.075) < 1e-9);
  assert.ok(Math.abs(g2.state.modifiers.cultivationSlow - 0) < 1e-9, '地府修行折减清零');

  // 属性叠加型机缘：进入位面后 attributes 同步更新（taixu: infectivity +0.15 -> 天庭 +0.075）
  const traw = JSON.parse(JSON.stringify(sraw));
  traw.state.boons = [{ id: 'taixu', day: 0, phase: 'mortal' }];
  const g3 = Engine.loadGame(traw);
  assert.ok(Math.abs(g3.state.attributes.infectivity - (Engine.constants.BASE_ATTRIBUTES.infectivity + 0.15)) < 1e-9);
  g3.chooseRealm('heaven');
  assert.ok(Math.abs(g3.state.attributes.infectivity - (Engine.constants.BASE_ATTRIBUTES.infectivity + 0.075)) < 1e-9);
  assert.ok(Math.abs(g3.state.modifiers.airSpreadMult - 0.075) < 1e-9);
  assert.ok(Math.abs(g3.state.modifiers.seaSpreadMult - 0.075) < 1e-9);
  assert.ok(Math.abs(g3.state.modifiers.landSpreadMult - 0.075) < 1e-9);
});

test('§5.8C：机缘独立随机流、同种子同操作可复现', () => {
  function scenario() {
    const game = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
    game.start('qinglan');
    game.tick();
    assert.ok(game.state.boonOffer);
    game.rerollBoon(0);
    game.chooseBoon(1);
    for (let i = 0; i < 20; i++) game.tick();
    return game;
  }
  const a = scenario();
  const b = scenario();
  assert.equal(a.toJSON(), b.toJSON());

  // 只刷新/暂存不改变传播、事件与修行随机流
  const base = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  base.start('qinglan');
  base.tick();
  const other = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  other.start('qinglan');
  other.tick();
  other.rerollBoon(0);
  other.rerollBoon(1);
  other.stashBoon();
  const baseSaved = base.exportSave();
  const otherSaved = other.exportSave();
  assert.equal(otherSaved.state.rngState, baseSaved.state.rngState);
  assert.equal(otherSaved.state.eventRngState, baseSaved.state.eventRngState);
  assert.equal(otherSaved.state.cultivationRngState, baseSaved.state.cultivationRngState);
  assert.notEqual(otherSaved.state.boonRngState, baseSaved.state.boonRngState);
  assert.deepEqual(
    otherSaved.state.regions.map(r => [r.S, r.I, r.R, r.D]),
    baseSaved.state.regions.map(r => [r.S, r.I, r.R, r.D])
  );
});

test('§5.8C：八档里程碑各触发一次，全境染疫后不再触发', () => {
  assert.deepEqual(Engine.BOON_MILESTONES, [1, 5, 10, 15, 20, 25, 30, 35]);
  const game = Engine.createGame({ seed: 3, difficulty: 'normal' });
  game.state.totalInfectedEver = 1000;
  const msSeen = [];
  for (const ms of Engine.BOON_MILESTONES) {
    readyBoon(game.state);
    infectUpTo(game.state, ms);
    game.tick();
    assert.ok(game.state.boonOffer, `里程碑 ${ms} 应触发`);
    assert.equal(game.state.boonOffer.milestone, ms);
    msSeen.push(game.state.boonOffer.milestone);
    const res = game.chooseBoon(0);
    assert.equal(res.ok, true);
    assert.equal(game.state.boonOffer, null);
  }
  assert.deepEqual(msSeen, Engine.BOON_MILESTONES);
  assert.equal(game.state.boons.length, 8);
  assert.equal(game.state.status, 'playing');
  // 36 个地区：已无新里程碑
  infectUpTo(game.state, 36);
  game.tick();
  assert.equal(game.state.boonOffer, null);
  // 37 个地区：累计感染率达复合门槛后进入三界抉择，不再触发机缘
  const worldPop = game.state.regions.reduce((a, r) => a + r.pop, 0);
  game.state.totalInfectedEver = Math.ceil(worldPop * Engine.constants.CHOICE_CUM_RATIO);
  readyBoon(game.state);
  infectUpTo(game.state, 37);
  game.tick();
  assert.equal(game.state.phase, 'choice');
  assert.equal(game.state.boonOffer, null);
});

test('§5.8C：机缘状态随存档往返、坏档被拒绝、v2 旧档兼容', () => {
  const game = Engine.createGame({ seed: 99, difficulty: 'normal' });
  game.state.totalInfectedEver = 1000;
  infectUpTo(game.state, 1);
  game.tick();
  assert.equal(game.stashBoon().ok, true);
  readyBoon(game.state);
  infectUpTo(game.state, 5);
  game.tick();
  assert.ok(game.state.boonOffer);
  assert.equal(game.rerollBoon(0).ok, true);
  assert.equal(game.rerollBoon(2).ok, true);
  assert.equal(game.chooseBoon(1).ok, true);
  readyBoon(game.state);
  infectUpTo(game.state, 10);
  game.tick();
  assert.ok(game.state.boonOffer);

  const good = JSON.parse(JSON.stringify(game.exportSave()));
  const loaded = Engine.loadGame(good);
  assert.equal(loaded.toJSON(), game.toJSON());
  assert.equal(loaded.state.boons.length, 1);
  assert.equal(loaded.state.boonStash.length, 1);
  assert.ok(loaded.state.boonOffer);
  for (let i = 0; i < 5; i++) { game.tick(); loaded.tick(); }
  assert.equal(loaded.toJSON(), game.toJSON());

  const target = Engine.createGame({ seed: 5 });
  target.start('liuli');
  const before = target.toJSON();
  const targetRef = target.state;
  function reject(mutator, label) {
    const bad = mutator(JSON.parse(JSON.stringify(good)));
    assert.throws(() => target.loadState(bad), /存档/, `应拒绝：${label}`);
    assert.equal(target.toJSON(), before, `拒绝后不应改变：${label}`);
    assert.equal(target.state, targetRef);
  }
  reject(s => { delete s.state.boonRngState; return s; }, '机缘随机状态缺失');
  reject(s => { s.state.boonRngState = 0; return s; }, '机缘随机状态为 0');
  reject(s => { s.state.qiSettled = 'no'; return s; }, '灵气结算标记非布尔');
  reject(s => { s.state.metaStartDna = -1; return s; }, '灵气开局加成为负');
  reject(s => { s.state.metaDnaMult = NaN; return s; }, '灵气 DNA 加成非法');
  reject(s => { s.state.boonWaiveMax = 1; return s; }, '放弃上限低于基础');
  reject(s => { s.state.boonWaiveUsed = s.state.boonWaiveMax + 1; return s; }, '放弃次数超限');
  reject(s => { s.state.boons = 'bad'; return s; }, '机缘列表非数组');
  reject(s => { s.state.boons.push({ id: 'nope', day: 0, phase: 'mortal' }); return s; }, '未知机缘');
  reject(s => { s.state.boons[0].day = s.state.day + 1; return s; }, '机缘天数越界');
  reject(s => { s.state.boons[0].phase = 'limbo'; return s; }, '机缘位面非法');
  reject(s => { s.state.boons = [{ id: 'taixu', day: 0, phase: 'mortal' }, { id: 'taixu', day: 0, phase: 'mortal' }]; return s; }, '唯一机缘重复');
  reject(s => { s.state.boons = [{ id: 'taixu', day: 0, phase: 'mortal' }, { id: 'youquan', day: 0, phase: 'mortal' }]; return s; }, '互斥机缘并存');
  reject(s => { s.state.boonMilestones = [2]; return s; }, '里程碑非法');
  reject(s => { s.state.boonMilestones = [1, 1]; return s; }, '里程碑重复');
  reject(s => { delete s.state.boonMilestones; return s; }, '里程碑缺失');
  reject(s => { delete s.state.boonOffer; return s; }, '待选机缘字段缺失');
  reject(s => { s.state.boonOffer.milestone = 2; return s; }, '待选里程碑非法');
  reject(s => { s.state.boonOffer.options.pop(); return s; }, '待选选项数量不符');
  reject(s => { s.state.boonOffer.options[1].id = s.state.boonOffer.options[0].id; return s; }, '待选选项重复');
  reject(s => { s.state.boonOffer.options[0].id = 'nope'; return s; }, '待选未知机缘');
  reject(s => { s.state.boonOffer.options[0].rerollsLeft = 2; return s; }, '刷新次数越界');
  reject(s => { s.state.boonStash = 'bad'; return s; }, '暂存非数组');
  reject(s => {
    s.state.boonStash.push(
      JSON.parse(JSON.stringify(s.state.boonOffer)),
      JSON.parse(JSON.stringify(s.state.boonOffer)),
      JSON.parse(JSON.stringify(s.state.boonOffer))
    );
    return s;
  }, '暂存超限');

  // v2 旧档：缺机缘字段时按种子初始化，并标记已经过的里程碑，不补触发历史机缘
  const v2 = JSON.parse(JSON.stringify(good));
  v2.v = 2;
  delete v2.state.boonRngState;
  delete v2.state.boons;
  delete v2.state.boonMilestones;
  delete v2.state.boonOffer;
  delete v2.state.boonStash;
  delete v2.state.boonWaiveMax;
  delete v2.state.boonWaiveUsed;
  delete v2.state.boonNextDay;
  delete v2.state.dnaLastGain;
  delete v2.state.awarenessDelta;
  delete v2.state.awarenessNewsDay;
  delete v2.state.metaStartDna;
  delete v2.state.metaDnaMult;
  delete v2.state.qiSettled;
  const old = Engine.loadGame(v2);
  assert.equal(old.state.boons.length, 0);
  assert.equal(old.state.boonStash.length, 0);
  assert.equal(old.state.boonOffer, null);
  assert.deepEqual(old.state.boonMilestones, [1, 5, 10]);
  assert.equal(old.state.boonWaiveMax, Engine.BOON_WAIVE_BASE);
  assert.equal(old.state.boonWaiveUsed, 0);
  assert.equal(old.state.metaDnaMult, 0);
  assert.equal(old.exportSave().v, Engine.SAVE_VERSION);
  old.tick();
  assert.equal(old.state.boonOffer, null, '旧档不应补触发已过的里程碑');

  // 可叠加机缘允许同 id 多条
  const stack = JSON.parse(JSON.stringify(good));
  stack.state.boons = [{ id: 'lingxi', day: 0, phase: 'mortal' }, { id: 'lingxi', day: 0, phase: 'mortal' }];
  stack.state.boonOffer = null;
  const gs = Engine.loadGame(stack);
  assert.ok(Math.abs(gs.state.modifiers.dnaMult - 0.20) < 1e-9);
});

test('§5.8A2：灵气商店、仓库装备、旧数据清洗与开局加成', () => {
  assert.equal(MetaData.STORAGE_KEY, 'pandemic-web-meta');
  const empty = MetaData.sanitize(null);
  assert.deepEqual(empty, { v: 1, qi: 0, owned: {}, equipped: {}, firstWins: {}, wins: 0, runs: 0 });
  const itemIds = MetaData.SHOP_ITEMS.map(i => i.id);
  assert.equal(new Set(itemIds).size, itemIds.length);
  assert.ok(itemIds.includes('boon_waive'));
  const waiveItem = MetaData.getItem('boon_waive');
  assert.equal(waiveItem.name, '机缘·放弃机会上限 +1');
  assert.deepEqual(waiveItem.effect, { type: 'boonWaiveMax', value: 1 });
  assert.equal(waiveItem.prices.length, 3);

  const dirty = MetaData.sanitize({
    v: 99, qi: -5,
    owned: { boon_waive: 99, start_dna: 1, unknown: 3, dna_gain: 0 },
    equipped: { boon_waive: false },
    firstWins: { normal: true, easy: 'yes', hard: false },
    wins: -2, runs: 3
  });
  assert.equal(dirty.qi, 0);
  assert.equal(dirty.owned.boon_waive, 3);
  assert.equal(dirty.owned.start_dna, 1);
  assert.equal(dirty.owned.dna_gain, undefined);
  assert.equal(dirty.owned.unknown, undefined);
  assert.equal(dirty.equipped.boon_waive, false);
  assert.equal(dirty.equipped.start_dna, true);
  assert.deepEqual(dirty.firstWins, { normal: true });
  assert.equal(dirty.wins, 0);
  assert.equal(dirty.runs, 3);

  const meta = MetaData.sanitize({ qi: 120 });
  assert.equal(MetaData.canBuy(meta, 'boon_waive').ok, true);
  const b1 = MetaData.buy(meta, 'boon_waive');
  assert.equal(b1.ok, true);
  assert.equal(b1.price, 40);
  assert.equal(meta.qi, 80);
  assert.equal(meta.owned.boon_waive, 1);
  assert.equal(meta.equipped.boon_waive, true);
  const b2 = MetaData.buy(meta, 'boon_waive');
  assert.equal(b2.price, 70);
  assert.equal(meta.qi, 10);
  const b3 = MetaData.buy(meta, 'boon_waive');
  assert.equal(b3.ok, false);
  assert.equal(b3.reason, 'qi');
  meta.qi = 1000;
  const b4 = MetaData.buy(meta, 'boon_waive');
  assert.equal(b4.price, 110);
  assert.equal(MetaData.buy(meta, 'boon_waive').reason, 'maxed');
  const fullBonuses = MetaData.computeBonuses(meta);
  assert.equal(fullBonuses.boonWaiveMax, 3);
  assert.equal(fullBonuses.startDna, 0);
  assert.equal(fullBonuses.dnaMult, 0);
  assert.equal(fullBonuses.qiGainMult, 0);
  assert.equal(fullBonuses.boonStashMax, 0);
  assert.equal(fullBonuses.boonRerollPlus, 0);
  for (const k of MetaData.MODIFIER_KEYS) assert.equal(fullBonuses.modifiers[k], 0, k);
  assert.equal(MetaData.setEquipped(meta, 'boon_waive', false), true);
  const noneEquipped = MetaData.computeBonuses(meta);
  assert.equal(noneEquipped.boonWaiveMax, 0);
  assert.equal(MetaData.setEquipped(meta, 'none', true), false);
  MetaData.setEquipped(meta, 'boon_waive', true);

  const rich = MetaData.sanitize({ qi: 1000 });
  MetaData.buy(rich, 'start_dna');
  MetaData.buy(rich, 'start_dna');
  MetaData.buy(rich, 'dna_gain');
  const bonuses = MetaData.computeBonuses(rich);
  assert.equal(bonuses.boonWaiveMax, 0);
  assert.equal(bonuses.startDna, 10);
  assert.equal(bonuses.dnaMult, 0.08);
  assert.equal(bonuses.qiGainMult, 0);
  assert.equal(bonuses.boonStashMax, 0);
  assert.equal(bonuses.boonRerollPlus, 0);
  for (const k of MetaData.MODIFIER_KEYS) assert.equal(bonuses.modifiers[k], 0, k);
  assert.equal(MetaData.summarizeBonuses(bonuses), '开局 DNA +10 · DNA 获取 +8%');

  const game = Engine.createGame({ seed: 1, difficulty: 'normal', meta: rich });
  assert.equal(game.state.metaStartDna, 10);
  assert.equal(game.state.metaDnaMult, 0.08);
  assert.equal(game.state.dna, Engine.DIFFICULTIES.normal.startDna + 10);
  assert.equal(game.state.boonWaiveMax, Engine.BOON_WAIVE_BASE);
  assert.ok(Math.abs(game.state.modifiers.dnaMult - 0.08) < 1e-9);
  assert.equal(game.setDifficulty('hard'), true);
  assert.equal(game.state.dna, Engine.DIFFICULTIES.hard.startDna + 10);

  MetaData.setEquipped(rich, 'start_dna', false);
  MetaData.setEquipped(rich, 'dna_gain', false);
  const plain = Engine.createGame({ seed: 1, difficulty: 'normal', meta: rich });
  assert.equal(plain.state.metaStartDna, 0);
  assert.equal(plain.state.dna, Engine.DIFFICULTIES.normal.startDna);
  assert.equal(plain.state.modifiers.dnaMult, 0);

  // 放弃上限货品叠加后写入开局 state，本局放弃次数实际扩容
  const waiveMeta = MetaData.sanitize({ qi: 1000 });
  MetaData.buy(waiveMeta, 'boon_waive');
  MetaData.buy(waiveMeta, 'boon_waive');
  const wg = Engine.createGame({ seed: 1, difficulty: 'normal', meta: waiveMeta });
  assert.equal(wg.state.boonWaiveMax, Engine.BOON_WAIVE_BASE + 2);
  wg.state.totalInfectedEver = 1000;
  infectUpTo(wg.state, 1); readyBoon(wg.state); wg.tick();
  assert.equal(wg.waiveBoon().ok, true);
  infectUpTo(wg.state, 5); readyBoon(wg.state); wg.tick();
  assert.equal(wg.waiveBoon().ok, true);
  infectUpTo(wg.state, 10); readyBoon(wg.state); wg.tick();
  assert.equal(wg.waiveBoon().ok, true);
  assert.equal(wg.state.boonWaiveUsed, 3);
  infectUpTo(wg.state, 15); readyBoon(wg.state); wg.tick();
  assert.equal(wg.waiveBoon().ok, true);
  assert.equal(wg.state.boonWaiveUsed, 4);
  infectUpTo(wg.state, 20); readyBoon(wg.state); wg.tick();
  assert.equal(wg.waiveBoon().ok, false);
});

test('§5.8A2：灵气结算公式、首胜成就、幂等标记与存档往返', () => {
  const game = Engine.createGame({ seed: 1, difficulty: 'normal' });
  assert.equal(game.computeQi({}).qi, 0);
  assert.equal(game.markQiSettled(), false, '进行中的对局不可结算');
  const raw = game.exportSave();
  for (const r of raw.state.regions) r.infectedEver = true;
  raw.state.status = 'won';
  raw.state.ending = 'purge';
  raw.state.endingDay = 300;
  raw.state.day = 300;
  raw.state.qiSettled = false;
  const won = Engine.loadGame(raw);
  const first = won.computeQi({ firstWins: {} });
  assert.equal(first.won, true);
  assert.equal(first.firstWin, true);
  assert.equal(first.qi, 50 + 37 * 2 + Math.round((1000 - 300) * 0.04) + 25);
  assert.equal(first.qi, 177);
  assert.equal(first.breakdown.everCount, 37);
  assert.equal(first.breakdown.firstWinBonus, 25);
  const repeat = won.computeQi({ firstWins: { normal: true } });
  assert.equal(repeat.firstWin, false);
  assert.equal(repeat.qi, 152);
  assert.equal(won.markQiSettled(), true);
  assert.equal(won.markQiSettled(), false);
  const saved = Engine.loadGame(won.exportSave());
  assert.equal(saved.state.qiSettled, true);

  const easyRaw = JSON.parse(JSON.stringify(raw));
  easyRaw.state.difficulty = 'easy';
  const easy = Engine.loadGame(easyRaw);
  assert.equal(easy.computeQi({}).qi, Math.round(152 * 0.7) + 25);
  assert.equal(easy.computeQi({}).qi, 131);
  const hardRaw = JSON.parse(JSON.stringify(raw));
  hardRaw.state.difficulty = 'hard';
  const hard = Engine.loadGame(hardRaw);
  assert.equal(hard.computeQi({}).qi, Math.round(152 * 1.4) + 25);

  const lossRaw = JSON.parse(JSON.stringify(raw));
  lossRaw.state.status = 'lost';
  lossRaw.state.ending = 'cure';
  lossRaw.state.day = 200;
  lossRaw.state.endingDay = 200;
  const loss = Engine.loadGame(lossRaw);
  assert.equal(loss.computeQi({}).qi, Math.round((8 + 37) * 0.35));
  const partial = JSON.parse(JSON.stringify(lossRaw));
  partial.state.regions.forEach((r, i) => { if (i >= 20) r.infectedEver = false; });
  const pl = Engine.loadGame(partial);
  assert.equal(pl.computeQi({}).qi, Math.round((8 + 20) * 0.35));
  const sc = Engine.computeQiSettlement(pl.state, null);
  assert.equal(sc.qi, Math.round(28 * 0.35));
  assert.equal(sc.won, false);
  assert.equal(sc.firstWin, false);
});

test('§5.8C / §5.8A2：机缘池与商店数据结构完整（可扩展数据表）', () => {
  assert.ok(BoonData.BOONS.length >= 18);
  const ids = new Set();
  const cats = Object.keys(BoonData.CATEGORIES);
  const rarityKeys = Object.keys(BoonData.RARITIES);
  const modKeys = ['infectivity', 'severity', 'lethality', 'recoveryMult', 'deathMult', 'landSpreadMult',
    'airSpreadMult', 'seaSpreadMult', 'dnaMult', 'envFlat', 'wealthBonus', 'cureSlow', 'waning', 'cultivationSlow', 'waivePlus'];
  for (const b of BoonData.BOONS) {
    assert.equal(typeof b.id, 'string');
    assert.equal(ids.has(b.id), false, `id 重复：${b.id}`);
    ids.add(b.id);
    assert.ok(rarityKeys.includes(b.rarity), b.id);
    assert.ok(cats.includes(b.category), b.id);
    assert.equal(b.tier, BoonData.RARITIES[b.rarity].tier, b.id);
    assert.ok(b.name && b.desc && b.art, b.id);
    assert.ok(b.effects && Object.keys(b.effects).length > 0, b.id);
    for (const k of Object.keys(b.effects)) assert.ok(modKeys.includes(k), `${b.id} 未知效果 ${k}`);
    assert.ok(b.decay && typeof b.decay.heaven === 'number' && typeof b.decay.underworld === 'number', b.id);
    assert.ok(b.decay.heaven > 0 && b.decay.heaven <= 1 && b.decay.underworld > 0 && b.decay.underworld <= 1, b.id);
    if (b.excludes) for (const ex of b.excludes) assert.ok(BoonData.byId[ex], `${b.id} 互斥引用未知 ${ex}`);
    assert.ok(Array.isArray(b.tags) && b.tags.length > 0, b.id);
  }
  for (const r of rarityKeys) assert.ok(BoonData.RARITIES[r].weight > 0);
  for (const c of cats) assert.ok(BoonData.CATEGORIES[c].name && BoonData.CATEGORIES[c].color);
  assert.ok(BoonData.BOONS.some(b => b.rarity === 'fan'));
  assert.ok(BoonData.BOONS.some(b => b.rarity === 'ling'));
  assert.ok(BoonData.BOONS.some(b => b.rarity === 'xian'));

  const shopIds = new Set();
  for (const item of MetaData.SHOP_ITEMS) {
    assert.equal(shopIds.has(item.id), false);
    shopIds.add(item.id);
    assert.ok(item.name && item.desc && item.art);
    assert.ok(Array.isArray(item.prices) && item.prices.length >= 1);
    assert.ok(['passive', 'consumable', 'unlock', 'cosmetic', 'boon'].includes(item.category), item.id);
    assert.ok(['boonWaiveMax', 'boonStashMax', 'boonRerollPlus', 'startDna', 'dnaMult', 'qiGainMult', 'modifier'].includes(item.effect.type), item.id);
    if (item.effect.type === 'modifier') {
      const modKeys = Object.keys(item.effect).filter(k => k !== 'type');
      assert.ok(modKeys.length >= 1, item.id);
      for (const k of modKeys) {
        assert.ok(MetaData.MODIFIER_KEYS.includes(k), `${item.id} 未知修饰键 ${k}`);
        assert.ok(item.effect[k] > 0, item.id);
      }
    } else {
      assert.ok(item.effect.value > 0, item.id);
    }
  }
});

test('§5.8A3：凡人入道（无 → 练气）——确定性、结构约束、人数同步、瘟疫压制与不受修行减速影响', async () => {
  assert.equal(Engine.CULTIVATION_ENTRY_P0, 5.0e-9);
  assert.equal(Engine.CULTIVATION_ENTRY_MAX, 2);

  // 确定性：同种子同操作结果逐位一致
  const a = Engine.createGame({ seed: 20261227, difficulty: 'normal' });
  const b = Engine.createGame({ seed: 20261227, difficulty: 'normal' });
  a.start('qinglan'); b.start('qinglan');
  for (let i = 0; i < 6; i++) { a.tick(); b.tick(); }
  assert.deepEqual(a.state.cultivators, b.state.cultivators);
  assert.equal(a.state.cultivationRngState, b.state.cultivationRngState);

  // 结构：新入道者为练气、修为 0、未染疫；每地区每日 ≤ 2；地区人数统计同步
  const g = Engine.createGame({ seed: 1, difficulty: 'normal' });
  g.start('qinglan');
  const known = new Set(g.state.cultivators);
  assert.equal(g.state.cultivators.length, 1491);
  g.tick();
  const entrants = g.state.cultivators.filter(c => !known.has(c));
  assert.ok(entrants.length > 0, '低阶人口应有入道补充');
  const byRegion = {};
  for (const c of entrants) {
    assert.equal(c.realm, 1);
    assert.equal(c.progress, 0);
    assert.equal(c.infected, false);
    assert.ok(g.getRegion(c.region), '入道者应归属有效地区');
    byRegion[c.region] = (byRegion[c.region] || 0) + 1;
    assert.ok(byRegion[c.region] <= 2, '每地区每日最多新增 2 人：' + c.region);
  }
  const rc = g.getRealmCounts();
  let realmTotal = 0;
  for (let realm = 1; realm < rc.length; realm++) realmTotal += rc[realm];
  assert.equal(realmTotal, g.state.cultivators.length, '境界人数合计应与名录一致');
  assert.equal(rc[1], g.state.cultivators.filter(c => c.realm === 1).length);
  for (const r of g.state.regions) {
    let listed = 0;
    for (let realm = 1; realm < r.cultivators.length; realm++) listed += r.cultivators[realm];
    const alive = Math.max(0, Math.floor(r.pop - r.D + 1e-6));
    assert.equal(r.cultivators[0], Math.max(0, alive - listed), r.id + ' 凡人统计应守恒');
  }

  // 不受 cultivationSlow 影响（机缘/商店修士干涉类），但修行速度确实被拖慢
  function cleanDay(meta) {
    const game = Engine.createGame({ seed: 7, difficulty: 'normal', meta });
    game.start('qinglan');
    for (const r of game.state.regions) { r.S = r.pop; r.I = 0; r.R = 0; r.D = 0; r.infectedEver = false; }
    game.state.totalInfectedEver = 0;
    const initRealm = game.state.cultivators.map(c => c.realm);
    const initProgress = game.state.cultivators.map(c => c.progress);
    const before = new Set(game.state.cultivators);
    game.tick();
    const newOnes = game.state.cultivators.filter(c => !before.has(c));
    const deltas = [];
    game.state.cultivators.forEach((c, i) => {
      if (before.has(c) && c.realm === initRealm[i]) deltas.push(c.progress - initProgress[i]);
    });
    return { game, newOnes, deltas };
  }
  const plainDay = cleanDay(null);
  const slowMeta = MetaData.sanitize({ qi: 1000 });
  MetaData.buy(slowMeta, 'still_vein');
  MetaData.buy(slowMeta, 'still_vein');
  const slowDay = cleanDay(slowMeta);
  assert.ok(Math.abs(slowDay.game.state.modifiers.cultivationSlow - 0.12) < 1e-9);
  assert.ok(plainDay.newOnes.length > 0, '洁净世界当日应有凡人入道');
  assert.deepEqual(slowDay.newOnes, plainDay.newOnes, '修行减速不影响凡人入道');
  assert.ok(plainDay.deltas[0] > 0);
  assert.ok(Math.abs(slowDay.deltas[0] / plainDay.deltas[0] - 0.88) < 1e-9,
    `修行减速应生效：${slowDay.deltas[0]}/${plainDay.deltas[0]}`);

  // 受瘟疫压制：全界重度染疫时入道总人数显著低于洁净世界
  function worldEntries(seed, infected) {
    const game = Engine.createGame({ seed, difficulty: 'normal' });
    game.start('qinglan');
    for (const r of game.state.regions) { r.S = r.pop; r.I = 0; r.R = 0; r.D = 0; r.infectedEver = false; }
    game.state.totalInfectedEver = 0;
    if (infected) {
      for (const r of game.state.regions) {
        r.S = 0; r.I = r.pop;
        r.infectedEver = true;
        r.closedAir = true; r.closedSea = true; r.closedLand = true;
      }
      game.state.totalInfectedEver = 1e8;
    }
    const before = new Set(game.state.cultivators);
    game.tick();
    return game.state.cultivators.filter(c => !before.has(c)).length;
  }
  let cleanTotal = 0, plagueTotal = 0;
  for (let i = 0; i < 25; i++) {
    cleanTotal += worldEntries(300 + i, false);
    plagueTotal += worldEntries(300 + i, true);
  }
  assert.ok(cleanTotal > 15, '洁净世界应持续有凡人入道：' + cleanTotal);
  assert.ok(plagueTotal < cleanTotal * 0.6, `瘟疫压制应显著减少入道：洁净 ${cleanTotal} vs 瘟疫 ${plagueTotal}`);

  // 整局数量级：普通难度单局新增应在 300–800 目标量级（balance-sim bot 同策略）
  const { playGame } = await import('../tools/balance-sim.mjs');
  const sim = playGame({ seed: 1000, difficulty: 'normal', start: 'qinglan' });
  assert.ok(sim.entrants >= 250 && sim.entrants <= 900, '普通难度整局凡人入道应在 300–800 量级：' + sim.entrants);
});

test('§5.8A2 商品扩展：12 件货品、新 effect.type、开局快照、机缘扩容、结算加成与存档 v7', () => {
  assert.equal(Engine.SAVE_VERSION, 7);
  assert.equal(MetaData.SHOP_ITEMS.length, 12);
  assert.deepEqual(MetaData.MODIFIER_KEYS, Engine.META_MODIFIER_KEYS);
  const ids = MetaData.SHOP_ITEMS.map(i => i.id);
  for (const id of ['qi_harvest', 'plague_core', 'gold_rot', 'bone_rot', 'mud_dan', 'still_vein', 'boon_stash', 'boon_reroll', 'wither_spring']) {
    assert.ok(ids.includes(id), id);
  }

  // 全部买满并装备后的汇总
  const meta = MetaData.sanitize({ qi: 100000 });
  for (const item of MetaData.SHOP_ITEMS) {
    while (MetaData.canBuy(meta, item.id).ok) assert.equal(MetaData.buy(meta, item.id).ok, true);
    assert.equal(MetaData.canBuy(meta, item.id).reason, 'maxed', item.id);
  }
  const bonuses = MetaData.computeBonuses(meta);
  assert.equal(bonuses.boonWaiveMax, 3);
  assert.equal(bonuses.startDna, 10);
  assert.equal(bonuses.dnaMult, 0.16);
  assert.equal(bonuses.qiGainMult, 0.24);
  assert.equal(bonuses.boonStashMax, 2);
  assert.equal(bonuses.boonRerollPlus, 1);
  const expectMods = { infectivity: 0.06, lethality: 0.04, wealthBonus: 0.04, cureSlow: 0.10, cultivationSlow: 0.12, waning: 0.004 };
  for (const k of Object.keys(expectMods)) {
    assert.ok(Math.abs(bonuses.modifiers[k] - expectMods[k]) < 1e-9, k + '=' + bonuses.modifiers[k]);
  }
  for (const k of ['severity', 'recoveryMult', 'deathMult', 'landSpreadMult', 'airSpreadMult', 'seaSpreadMult', 'dnaMult', 'envFlat']) {
    assert.equal(bonuses.modifiers[k], 0, k);
  }
  const summary = MetaData.summarizeBonuses(bonuses);
  for (const token of ['机缘放弃上限 +3', '机缘暂存上限 +2', '机缘每卡刷新 +1', '开局 DNA +10', 'DNA 获取 +16%', '结算灵气 +24%',
    '传染性 +6%', '致死性 +4%', '富庶地区传播 +0.04', '解药推进 -10%', '修士修行速度 -12%', '免疫逃逸 +0.004/日']) {
    assert.ok(summary.includes(token), `摘要应含「${token}」：${summary}`);
  }

  // 开局快照写入 state 并并入 modifiers
  const game = Engine.createGame({ seed: 1, difficulty: 'normal', meta });
  const s = game.state;
  assert.equal(s.boonWaiveMax, Engine.BOON_WAIVE_BASE + 3);
  assert.equal(s.metaStartDna, 10);
  assert.equal(s.metaDnaMult, 0.16);
  assert.equal(s.qiGainMult, 0.24);
  assert.equal(s.boonStashMax, Engine.BOON_STASH_MAX + 2);
  assert.equal(s.boonRerollBonus, 1);
  assert.deepEqual(s.metaModifiers, bonuses.modifiers);
  assert.equal(s.dna, Engine.DIFFICULTIES.normal.startDna + 10);
  assert.ok(Math.abs(s.modifiers.infectivity - 0.06) < 1e-9);
  assert.ok(Math.abs(s.modifiers.lethality - 0.04) < 1e-9);
  assert.ok(Math.abs(s.attributes.infectivity - (Engine.constants.BASE_ATTRIBUTES.infectivity + 0.06)) < 1e-9);
  assert.ok(Math.abs(s.modifiers.dnaMult - 0.16) < 1e-9);
  assert.ok(Math.abs(s.modifiers.cureSlow - 0.10) < 1e-9);
  assert.ok(Math.abs(s.modifiers.cultivationSlow - 0.12) < 1e-9);
  assert.ok(Math.abs(s.modifiers.waning - 0.004) < 1e-9);

  // 机缘：每卡 2 次刷新、暂存上限 5
  s.totalInfectedEver = 1000;
  infectUpTo(s, 1);
  game.tick();
  assert.ok(s.boonOffer);
  for (const op of s.boonOffer.options) assert.equal(op.rerollsLeft, 2);
  assert.equal(game.rerollBoon(0).ok, true);
  assert.equal(game.rerollBoon(0).ok, true);
  assert.equal(game.rerollBoon(0).ok, false, '超过 2 次刷新应被拒绝');
  assert.equal(game.stashBoon().ok, true);
  const caps = [5, 10, 15, 20];
  for (let i = 0; i < caps.length; i++) {
    readyBoon(s);
    infectUpTo(s, caps[i]);
    game.tick();
    assert.ok(s.boonOffer, '里程碑 ' + caps[i] + ' 应触发机缘');
    const st = game.stashBoon();
    assert.equal(st.ok, true);
    assert.equal(st.count, i + 2);
  }
  readyBoon(s);
  infectUpTo(s, 25);
  game.tick();
  assert.ok(s.boonOffer);
  const full = game.stashBoon();
  assert.equal(full.ok, false);
  assert.equal(full.reason, 'stashFull');
  assert.ok(full.message.includes('5'));

  // 存档往返逐位一致（含非零新字段与 5 条暂存）
  const loaded = Engine.loadGame(JSON.stringify(game.exportSave()));
  assert.equal(game.exportSave().v, Engine.SAVE_VERSION);
  assert.equal(loaded.toJSON(), game.toJSON());
  assert.equal(loaded.state.boonStash.length, 5);
  assert.equal(loaded.state.boonStashMax, 5);
  assert.equal(loaded.state.boonRerollBonus, 1);
  assert.equal(loaded.state.qiGainMult, 0.24);
  assert.ok(Math.abs(loaded.state.modifiers.cultivationSlow - 0.12) < 1e-9);
  assert.ok(loaded.state.boonOffer.options.every(op => op.rerollsLeft === 2));
  game.tick(); loaded.tick();
  assert.equal(loaded.toJSON(), game.toJSON());

  // 坏档拒绝且不破坏当前对局
  const good = JSON.parse(JSON.stringify(game.exportSave()));
  const target = Engine.createGame({ seed: 3 });
  target.start('liuli');
  const before = target.toJSON();
  function reject(mutator, label) {
    const bad = mutator(JSON.parse(JSON.stringify(good)));
    assert.throws(() => target.loadState(bad), /存档/, '应拒绝：' + label);
    assert.equal(target.toJSON(), before, '拒绝后不应改变：' + label);
  }
  reject(x => { x.state.boonStashMax = 2; return x; }, '暂存上限低于基础');
  reject(x => { x.state.boonStashMax = 1.5; return x; }, '暂存上限非整数');
  reject(x => { delete x.state.boonStashMax; return x; }, '暂存上限缺失');
  reject(x => { x.state.boonRerollBonus = -1; return x; }, '刷新加成为负');
  reject(x => { delete x.state.boonRerollBonus; return x; }, '刷新加成缺失');
  reject(x => { x.state.qiGainMult = -0.1; return x; }, '结算加成为负');
  reject(x => { x.state.qiGainMult = 101; return x; }, '结算加成越界');
  reject(x => { delete x.state.qiGainMult; return x; }, '结算加成缺失');
  reject(x => { delete x.state.metaModifiers; return x; }, '仓库修饰缺失');
  reject(x => { x.state.metaModifiers = []; return x; }, '仓库修饰非对象');
  reject(x => { x.state.metaModifiers.unknown = 0.1; return x; }, '仓库修饰未知键');
  reject(x => { x.state.metaModifiers.infectivity = '0.1'; return x; }, '仓库修饰非数字');
  reject(x => { x.state.metaModifiers.infectivity = NaN; return x; }, '仓库修饰 NaN');
  reject(x => { x.state.metaModifiers.infectivity = 11; return x; }, '仓库修饰越界');
  reject(x => { x.state.boonOffer.options[0].rerollsLeft = 3; return x; }, '刷新次数超过扩容上限');

  // v3 旧档：缺新字段按默认值补齐
  const settleMeta = MetaData.sanitize({ qi: 1000 });
  MetaData.buy(settleMeta, 'qi_harvest'); MetaData.buy(settleMeta, 'qi_harvest'); MetaData.buy(settleMeta, 'qi_harvest');
  const sg = Engine.createGame({ seed: 2, difficulty: 'normal', meta: settleMeta });
  assert.equal(sg.state.qiGainMult, 0.24);
  const v3 = JSON.parse(JSON.stringify(sg.exportSave()));
  v3.v = 3;
  delete v3.state.boonStashMax;
  delete v3.state.boonRerollBonus;
  delete v3.state.qiGainMult;
  delete v3.state.metaModifiers;
  const old3 = Engine.loadGame(v3);
  assert.equal(old3.state.boonStashMax, Engine.BOON_STASH_MAX);
  assert.equal(old3.state.boonRerollBonus, 0);
  assert.equal(old3.state.qiGainMult, 0);
  for (const k of Engine.META_MODIFIER_KEYS) assert.equal(old3.state.metaModifiers[k], 0);
  assert.equal(old3.exportSave().v, Engine.SAVE_VERSION);
  old3.tick();

  // 灵气结算：胜局与负局均乘 (1 + qiGainMult)，首通 +25 不乘
  const raw = sg.exportSave();
  for (const r of raw.state.regions) r.infectedEver = true;
  raw.state.status = 'won';
  raw.state.ending = 'purge';
  raw.state.endingDay = 300;
  raw.state.day = 300;
  raw.state.qiSettled = false;
  const won = Engine.loadGame(raw);
  const res = won.computeQi({ firstWins: { normal: true } });
  assert.equal(res.qi, Math.round(152 * 1.24));
  assert.equal(res.qi, 188);
  assert.ok(Math.abs(res.breakdown.qiGainMult - 0.24) < 1e-9);
  const first = won.computeQi({});
  assert.equal(first.qi, Math.round(152 * 1.24) + 25);
  assert.equal(first.qi, 213);
  const lossRaw = JSON.parse(JSON.stringify(raw));
  lossRaw.state.status = 'lost';
  lossRaw.state.ending = 'cure';
  const loss = Engine.loadGame(lossRaw);
  const lossRes = loss.computeQi({});
  assert.equal(lossRes.qi, Math.round(45 * 0.35 * 1.24));
  assert.equal(lossRes.qi, 20);
  assert.ok(Math.abs(lossRes.breakdown.qiGainMult - 0.24) < 1e-9);
});

// ==== §5.8B 两界（B1 天庭九重天 / B2 地府十殿）====

function infectAllRegions(state) {
  for (const r of state.regions) {
    if (!r.infectedEver) {
      const c = Math.min(100, r.S);
      r.S -= c; r.I += c; r.infectedEver = true;
    }
  }
  state.totalInfectedEver = 1e4;
}

function realmGame(realm, opts = {}) {
  const game = Engine.createGame({ seed: opts.seed || 20261224, difficulty: opts.difficulty || 'normal', meta: opts.meta });
  game.start('qinglan');
  infectAllRegions(game.state);
  game.state.day = 300;
  game.state.phase = 'choice';
  assert.equal(game.chooseRealm(realm), true);
  return game;
}

function setComp(comp, S, I, R = 0, D = 0) { comp.S = S; comp.I = I; comp.R = R; comp.D = D; }

function setI(comp, I) {
  const pop = comp.S + comp.I + comp.R + comp.D;
  comp.S = pop - I; comp.I = I; comp.R = 0; comp.D = 0;
}

function realmRemoveRate(game) {
  const rules = Engine.REALM_RULES;
  const mods = game.getModifiers();
  const attrs = game.state.attributes;
  const gamma = Engine.constants.BASE_RECOVERY * rules.gammaMult * Math.max(0.15, 1 + mods.recoveryMult);
  const alpha = Engine.constants.BASE_DEATH * Math.max(0, attrs.lethality) * rules.alphaMult * Math.max(0, 1 + mods.deathMult);
  return gamma + alpha;
}

test('§5.8B B1：天庭九重天初始化（16 宫 / 97,001 仙神 / 9 重天系数）、守恒与确定性', () => {
  assert.equal(Data.HEAVEN_LAYERS.length, 9);
  assert.equal(Data.HEAVEN_PALACES.length, 16);
  assert.equal(Data.HEAVEN_ROUTES.length, 22);
  assert.deepEqual(Data.HEAVEN_LAYERS.map(l => l.suscept), [0.22, 0.29, 0.36, 0.44, 0.53, 0.63, 0.74, 0.86, 1.00]);
  const sum = { zhen: 0, jin: 0, daluo: 0 };
  for (const p of Data.HEAVEN_PALACES) { sum.zhen += p.zhen; sum.jin += p.jin; sum.daluo += p.daluo; }
  assert.equal(sum.zhen, 93000);
  assert.equal(sum.jin, 4000);
  assert.equal(sum.daluo, 1);
  assert.equal(sum.zhen + sum.jin + sum.daluo, 97001);
  assert.equal(Engine.REALM_RULES.heaven.layers.length, 9);
  assert.equal(Engine.ENDINGS.heaven_win.status, 'won');
  assert.equal(Engine.ENDINGS.heaven_purge.status, 'lost');
  assert.equal(Engine.ENDINGS.underworld_win.status, 'won');
  assert.equal(Engine.ENDINGS.underworld_awaken.status, 'lost');

  const game = realmGame('heaven');
  const info0 = game.getRealmInfo();
  assert.equal(info0.realm, 'heaven');
  assert.equal(info0.totalPop, 97001);
  assert.equal(info0.classes.zhen.pop, 93000);
  assert.equal(info0.classes.jin.pop, 4000);
  assert.equal(info0.classes.daluo.pop, 1);
  assert.equal(game.state.heaven.palaces.jieyin.zhen.I, Engine.constants.START_INFECTED, '接引云台种下 10 例真仙');
  assert.equal(game.state.heaven.palaces.daluo.daluo.S, 1, '大罗未动摇不染');
  assert.equal(info0.daosway, false);
  assert.equal(info0.purge, 0);
  assert.equal(info0.strikeTimer, 12);

  const regionsBefore = JSON.stringify(game.state.regions);
  const cultBefore = JSON.stringify(game.state.cultivators);
  let ran = 0;
  for (let i = 0; i < 150; i++) {
    game.tick();
    ran++;
    if (game.state.status !== 'playing') break;
    for (const b of Data.HEAVEN_PALACES) {
      for (const cls of ['zhen', 'jin', 'daluo']) {
        const c = game.state.heaven.palaces[b.id][cls];
        for (const k of ['S', 'I', 'R', 'D']) {
          assert.ok(Number.isFinite(c[k]) && c[k] >= 0, `${b.name}.${cls}.${k} 非法`);
        }
        assert.ok(Math.abs(c.S + c.I + c.R + c.D - (b[cls] || 0)) < 1e-4, `${b.name}.${cls} 人口漂移`);
      }
    }
  }
  assert.equal(game.state.heaven.day, ran);
  assert.equal(JSON.stringify(game.state.regions), regionsBefore, '两界期间人界地区数据不变');
  assert.equal(JSON.stringify(game.state.cultivators), cultBefore, '两界期间修士冻结');

  // 确定性：同种子同操作逐位一致
  const a = realmGame('heaven', { seed: 77 });
  const b = realmGame('heaven', { seed: 77 });
  for (let i = 0; i < 60; i++) { a.tick(); b.tick(); }
  assert.equal(a.toJSON(), b.toJSON());

  // v4 旧档已入天庭：按新结构初始化
  const raw = game.exportSave();
  raw.v = 4;
  delete raw.state.heaven;
  delete raw.state.underworld;
  const loaded = Engine.loadGame(raw);
  assert.equal(loaded.state.phase, 'heaven');
  assert.equal(loaded.state.heaven.day, 0);
  assert.equal(loaded.getRealmInfo().totalPop, 97001);
  assert.equal(loaded.exportSave().v, Engine.SAVE_VERSION);
});

test('§5.8B B1：天门锁重（10% 开 / 3% 重封）、香火断绝与周天净世', () => {
  // 天门锁重
  const g = realmGame('heaven');
  setI(g.state.heaven.palaces.yaochi.zhen, 3000); // 第三重天 3000/9000 = 33%
  g.tick();
  assert.equal(g.state.heaven.gates[1], true, '较低重天感染率 ≥10% 开往上一重天的天门');
  assert.equal(g.state.heaven.gates[0], false);
  assert.ok(g.state.news.some(n => n.text.includes('天门开启')));
  setI(g.state.heaven.palaces.yaochi.zhen, 0);
  setI(g.state.heaven.palaces.pantao.zhen, 0);
  g.tick();
  assert.equal(g.state.heaven.gates[1], false, '染疫率 <3% 天门重封');
  // 5% 区间已开不关；<3% 重封
  const h = realmGame('heaven');
  h.state.heaven.gates[1] = true;
  setI(h.state.heaven.palaces.yaochi.zhen, 450); // 5%
  h.tick();
  assert.equal(h.state.heaven.gates[1], true, '5% 不低于 3% 不重封');
  setI(h.state.heaven.palaces.yaochi.zhen, 180); // 2%
  setI(h.state.heaven.palaces.pantao.zhen, 0);
  h.tick();
  assert.equal(h.state.heaven.gates[1], false, '2% < 3% 重封');

  // 香火断绝：每 45 天易感 ×1.06（上限 ×1.5）、净世 ×0.95（下限 0.5）
  const inc1 = realmGame('heaven');
  inc1.state.heaven.day = 44;
  inc1.tick();
  const i1 = inc1.getRealmInfo();
  assert.equal(i1.incenseCount, 1);
  assert.ok(Math.abs(i1.incenseSuscept - 1.06) < 1e-12);
  assert.ok(Math.abs(i1.incensePurge - 0.95) < 1e-12);
  assert.equal(i1.incenseNext, 45);
  const inc2 = realmGame('heaven');
  inc2.state.heaven.day = 89;
  inc2.tick();
  const i2 = inc2.getRealmInfo();
  assert.equal(i2.incenseCount, 2);
  assert.ok(Math.abs(i2.incenseSuscept - 1.06 * 1.06) < 1e-12);
  assert.ok(Math.abs(i2.incensePurge - 0.95 * 0.95) < 1e-12);
  const incCap = realmGame('heaven');
  incCap.state.heaven.day = 45 * 40;
  incCap.tick();
  const iCap = incCap.getRealmInfo();
  assert.equal(iCap.incenseCount, 40);
  assert.equal(iCap.incenseSuscept, 1.5, '易感加成上限 ×1.5');
  assert.equal(iCap.incensePurge, 0.5, '净世速率下限 0.5');

  // 周天净世：基准 100/300 天（normal 1.0），未动摇额外 +20%
  const delta = 100 / 300 * 1.2;
  const p = realmGame('heaven');
  p.tick();
  const pi = p.getRealmInfo();
  assert.ok(Math.abs(pi.purge - delta) < 1e-9, '首日净世进度 ' + pi.purge);
  assert.ok(Math.abs(pi.purgeRate - delta) < 1e-9);
  // 阵眼宫感染率 ≥20% 速率 −12%/宫
  const eye = realmGame('heaven');
  setI(eye.state.heaven.palaces.doushuai.zhen, 3000); // 兜率宫 3000/6000 = 50%
  eye.tick();
  const ei = eye.getRealmInfo();
  assert.equal(ei.eyeHot, 1);
  assert.ok(Math.abs(ei.purgeRate - delta * 0.88) < 1e-9);
  // 四阵眼全热 −48%
  const eye4 = realmGame('heaven');
  for (const id of ['doushuai', 'danfang', 'doubu', 'ziwei']) {
    setI(eye4.state.heaven.palaces[id].zhen, Math.floor(Data.HEAVEN_BY_ID[id].zhen * 0.5));
  }
  eye4.tick();
  const e4 = eye4.getRealmInfo();
  assert.equal(e4.eyeHot, 4);
  assert.ok(Math.abs(e4.purgeRate - delta * 0.52) < 1e-9);
  // 难度乘区：easy 0.80 / hard 1.25
  const easy = realmGame('heaven', { difficulty: 'easy' });
  easy.tick();
  assert.ok(Math.abs(easy.getRealmInfo().purgeRate - delta * 0.8) < 1e-9);
  const hard = realmGame('heaven', { difficulty: 'hard' });
  hard.tick();
  assert.ok(Math.abs(hard.getRealmInfo().purgeRate - delta * 1.25) < 1e-9);

  // 净世 100% → 败「周天荡疫」
  const lose = realmGame('heaven');
  lose.state.heaven.purge = 99.95;
  lose.tick();
  assert.equal(lose.state.status, 'lost');
  assert.equal(lose.state.ending, 'heaven_purge');
  assert.equal(lose.state.heaven.purge, 100);
  assert.ok(lose.state.news.some(n => n.kind === 'ending' && n.text.includes('周天荡疫')));
  const frozen = lose.state.day;
  lose.tick();
  assert.equal(lose.state.day, frozen, '终局后不再推进');
  const rtLose = Engine.loadGame(JSON.stringify(lose.exportSave()));
  assert.equal(rtLose.state.ending, 'heaven_purge');
  assert.equal(rtLose.state.status, 'lost');
});

test('§5.8B B1：大道镇压（大罗锁疫 / 全庭 ×0.85）→ 大道动摇 → 大罗染劫', () => {
  // 未动摇：大罗不染，且镇压使感染力 ×0.85
  const lock = realmGame('heaven');
  setI(lock.state.heaven.palaces.lingxiao.zhen, 3000);
  for (let i = 0; i < 20; i++) lock.tick();
  assert.equal(lock.state.heaven.daosway, false);
  assert.equal(lock.state.heaven.daluoEver, false);
  assert.deepEqual({ ...lock.state.heaven.palaces.daluo.daluo }, { S: 1, I: 0, R: 0, D: 0 }, '未动摇大罗免疫');
  assert.ok(Math.abs(lock.getRealmInfo().pressure - Engine.REALM_RULES.heaven.pressureLocked) < 1e-12);

  const setA = realmGame('heaven', { seed: 9 });
  const setB = realmGame('heaven', { seed: 9 });
  setI(setA.state.heaven.palaces.lingxiao.zhen, 300);
  setI(setB.state.heaven.palaces.lingxiao.zhen, 300);
  setB.state.heaven.daosway = true;
  setB.state.heaven.gates[0] = true;
  const SA = setA.state.heaven.palaces.lingxiao.zhen.S;
  const SB = setB.state.heaven.palaces.lingxiao.zhen.S;
  setA.tick(); setB.tick();
  const dA = SA - setA.state.heaven.palaces.lingxiao.zhen.S;
  const dB = SB - setB.state.heaven.palaces.lingxiao.zhen.S;
  assert.ok(dA > 0 && dB > 0);
  assert.ok(Math.abs(dB / dA - 1 / 0.85) < 1e-9, '动摇前后感染力比 1 / 0.85：' + dB / dA);

  // 15 宫曾染且全庭 ≥40% → 动摇 → 大罗可染
  const win = realmGame('heaven');
  win.state.attributes.infectivity = 5;
  for (const b of Data.HEAVEN_PALACES) {
    if (b.layer < 2) continue;
    const p = win.state.heaven.palaces[b.id];
    if (b.zhen) setI(p.zhen, Math.floor(b.zhen * 0.5));
    if (b.jin) setI(p.jin, Math.floor(b.jin * 0.5));
  }
  win.tick();
  assert.equal(win.state.heaven.daosway, true, '15 宫曾染且感染率 ≥40% → 大道动摇');
  assert.equal(win.state.heaven.gates[0], true, '一重天云桥开启');
  assert.ok(Math.abs(win.getRealmInfo().pressure - 1) < 1e-12);
  assert.ok(win.state.news.some(n => n.text.includes('大道动摇')));
  let guard = 0;
  while (win.state.status === 'playing' && guard++ < 600) win.tick();
  assert.equal(win.state.status, 'won');
  assert.equal(win.state.ending, 'heaven_win');
  assert.equal(win.state.heaven.daluoEver, true);
  assert.equal(win.state.heaven.palaces.daluo.daluo.S, 0);
  assert.ok(win.state.news.some(n => n.kind === 'ending' && n.text.includes('大罗染劫')));
  const rt = Engine.loadGame(JSON.stringify(win.exportSave()));
  assert.equal(rt.state.status, 'won');
  assert.equal(rt.state.ending, 'heaven_win');
  assert.equal(rt.state.heaven.daluoEver, true);
  const endDay = rt.state.day;
  rt.tick();
  assert.equal(rt.state.day, endDay, '终局后不推进');
});

test('§5.8B B1：天雷诛邪——间隔（easy 15 / normal 12 / hard 9）、减疫 20%、6 日 ×0.7 与雷部+雷池削弱', () => {
  assert.deepEqual(Engine.REALM_RULES.strikeInterval, { easy: 15, normal: 12, hard: 9 });
  assert.equal(realmGame('heaven', { difficulty: 'easy' }).state.heaven.strikeTimer, 15);
  assert.equal(realmGame('heaven', { difficulty: 'normal' }).state.heaven.strikeTimer, 12);
  assert.equal(realmGame('heaven', { difficulty: 'hard' }).state.heaven.strikeTimer, 9);

  const g = realmGame('heaven');
  g.state.attributes.infectivity = 0;
  setI(g.state.heaven.palaces.leibu.zhen, 5000);
  g.state.heaven.strikeTimer = 1;
  const removeRate = realmRemoveRate(g);
  g.tick();
  assert.equal(g.state.heaven.strikeCount, 1);
  assert.equal(g.state.heaven.thunder.layer, 7);
  assert.equal(g.state.heaven.thunder.daysLeft, 5, '6 日首日结算余 5 日');
  assert.equal(g.state.heaven.strikeTimer, 12);
  const expectedI = 5000 * 0.8 * (1 - removeRate);
  assert.ok(Math.abs(g.state.heaven.palaces.leibu.zhen.I - expectedI) < 1e-6, '锁定最高感染率重天减疫 20%');
  assert.ok(g.state.news.some(n => n.text.includes('天雷锁定第7重天')));
  for (let i = 0; i < 5; i++) g.tick();
  assert.equal(g.state.heaven.thunder.daysLeft, 0, '6 日期满解禁');

  // 抑制：6 日内该重天感染力 ×0.7
  const a = realmGame('heaven', { seed: 31 });
  const b = realmGame('heaven', { seed: 31 });
  for (const gm of [a, b]) { setI(gm.state.heaven.palaces.leibu.zhen, 200); gm.state.heaven.strikeTimer = 50; }
  a.state.heaven.thunder = { layer: 7, daysLeft: 3 };
  b.state.heaven.thunder = { layer: 7, daysLeft: 0 };
  const sA = a.state.heaven.palaces.leibu.zhen.S;
  const sB = b.state.heaven.palaces.leibu.zhen.S;
  a.tick(); b.tick();
  const nA = sA - a.state.heaven.palaces.leibu.zhen.S;
  const nB = sB - b.state.heaven.palaces.leibu.zhen.S;
  assert.ok(nA > 0 && nB > 0);
  assert.ok(Math.abs(nA / nB - 0.7) < 1e-9, '雷罚 6 日内感染力 ×0.7：' + nA / nB);
  assert.equal(a.state.heaven.thunder.daysLeft, 2);

  // 雷部 + 雷池均曾染疫 → 间隔 ×2、减疫减半
  const w = realmGame('heaven');
  w.state.attributes.infectivity = 0;
  setI(w.state.heaven.palaces.leibu.zhen, 5000);
  setComp(w.state.heaven.palaces.leichi.zhen, 6819.999, 0.001);
  w.state.heaven.strikeTimer = 1;
  const rrW = realmRemoveRate(w);
  w.tick();
  assert.equal(w.state.heaven.strikeCount, 1);
  assert.equal(w.state.heaven.thunder.layer, 7);
  assert.equal(w.state.heaven.strikeTimer, 24, '雷部+雷池均曾染疫 → 间隔 ×2');
  const expectedW = 5000 * 0.9 * (1 - rrW);
  assert.ok(Math.abs(w.state.heaven.palaces.leibu.zhen.I - expectedW) < 1e-4, '减疫减半为 10%');
  const rt = Engine.loadGame(JSON.stringify(w.exportSave()));
  assert.equal(rt.state.heaven.thunder.layer, 7);
  assert.equal(rt.state.heaven.thunder.daysLeft, 5);
  assert.equal(rt.state.heaven.strikeCount, 1);
});

test('§5.8B B2：地府十殿初始化（18 节点 / 101,760 鬼众 / 十殿阎王）、守恒与确定性', () => {
  assert.equal(Data.UNDERWORLD_NODES.length, 18);
  assert.equal(Data.UNDERWORLD_ROUTES.length, 20);
  const sum = { yanwang: 0, panguan: 0, yinchai: 0, guizu: 0, dizang: 0 };
  for (const n of Data.UNDERWORLD_NODES) {
    for (const k of Object.keys(sum)) sum[k] += n[k] || 0;
  }
  assert.deepEqual(sum, { yanwang: 10, panguan: 600, yinchai: 3150, guizu: 98000, dizang: 1 });
  assert.equal(sum.yanwang + sum.panguan + sum.yinchai + sum.guizu, 101760);

  const game = realmGame('underworld');
  const info = game.getRealmInfo();
  assert.equal(info.realm, 'underworld');
  assert.equal(info.totalPop, 101760, '可染疫鬼众 101,760（地藏王不染疫）');
  assert.equal(info.classes.yanwang.pop, 10);
  assert.equal(info.classes.dizang.pop, 1);
  assert.equal(info.classes.dizang.awake, false);
  assert.equal(info.yanwangEverCount, 0);
  assert.equal(info.zhenhunCount, 10);
  assert.equal(game.state.underworld.nodes.guimen.guizu.I, Engine.constants.START_INFECTED, '鬼门关种下 10 例鬼卒');
  assert.equal(info.nodes.length, 18);
  assert.equal(info.halls.length, 10);
  assert.deepEqual(info.halls.map(h => h.king), ['秦广王', '楚江王', '宋帝王', '五官王', '阎罗王', '卞城王', '泰山王', '都市王', '平等王', '转轮王']);
  assert.equal(info.strikeTimer, 12);
  assert.equal(info.lotus, 0);

  const regionsBefore = JSON.stringify(game.state.regions);
  const cultBefore = JSON.stringify(game.state.cultivators);
  let ran = 0;
  for (let i = 0; i < 150; i++) {
    game.tick();
    ran++;
    if (game.state.status !== 'playing') break;
    for (const b of Data.UNDERWORLD_NODES) {
      for (const cls of ['yanwang', 'panguan', 'yinchai', 'guizu']) {
        const c = game.state.underworld.nodes[b.id][cls];
        for (const k of ['S', 'I', 'R', 'D']) assert.ok(Number.isFinite(c[k]) && c[k] >= 0, `${b.name}.${cls}.${k} 非法`);
        assert.ok(Math.abs(c.S + c.I + c.R + c.D - (b[cls] || 0)) < 1e-4, `${b.name}.${cls} 人口漂移`);
      }
    }
  }
  assert.equal(game.state.underworld.day, ran);
  assert.equal(JSON.stringify(game.state.regions), regionsBefore, '两界期间人界地区数据不变');
  assert.equal(JSON.stringify(game.state.cultivators), cultBefore, '两界期间修士冻结');

  const a = realmGame('underworld', { seed: 88 });
  const b = realmGame('underworld', { seed: 88 });
  for (let i = 0; i < 60; i++) { a.tick(); b.tick(); }
  assert.equal(a.toJSON(), b.toJSON());
});

test('§5.8B B2：殿门链（10% 开 / 3% 重封）、后门、十殿镇魂与莲花池', () => {
  // 殿门：一殿感染率 ≥10% 开二殿门，<3% 重封，5% 区间不重封
  const g = realmGame('underworld');
  setI(g.state.underworld.nodes.h1.guizu, 2000); // 一殿 2000/8331 = 24%
  g.tick();
  assert.equal(g.state.underworld.doors[0], true, '一殿 ≥10% → 开二殿门');
  assert.equal(g.state.underworld.doors[1], false);
  assert.ok(g.state.news.some(n => n.text.includes('殿门开启')));
  setI(g.state.underworld.nodes.h1.guizu, 0);
  g.tick();
  assert.equal(g.state.underworld.doors[0], false, '一殿 <3% → 殿门重封');
  const h = realmGame('underworld');
  h.state.underworld.doors[0] = true;
  setI(h.state.underworld.nodes.h1.guizu, 416); // 5%
  h.tick();
  assert.equal(h.state.underworld.doors[0], true, '5% 不重封');
  setI(h.state.underworld.nodes.h1.guizu, 166); // 2%
  h.tick();
  assert.equal(h.state.underworld.doors[0], false, '2% < 3% 重封');

  // 后门：九殿曾染疫后开启，不绕过殿链
  const b = realmGame('underworld');
  assert.equal(b.state.underworld.backdoor, false);
  setI(b.state.underworld.nodes.h9.guizu, 10); // 九殿 10/5251 = 0.19%
  b.tick();
  assert.equal(b.state.underworld.backdoor, true, '九殿曾染疫 → 后门通轮回台');
  assert.equal(b.state.underworld.doors[8], false, '染率不足不绕开殿链');

  // 十殿镇魂：未染疫阎王数 n → 全府感染力 0.98^n、莲花池速率 ×(1+0.02n)
  const z = realmGame('underworld');
  let zi = z.getRealmInfo();
  assert.equal(zi.zhenhunCount, 10);
  assert.ok(Math.abs(zi.zhenhunForce - Math.pow(0.98, 10)) < 1e-12);
  assert.ok(Math.abs(zi.zhenhunLotus - (1 + 0.02 * 10)) < 1e-12);
  z.state.underworld.yanwangEver[0] = true;
  setComp(z.state.underworld.nodes.h1.yanwang, 0, 0, 1, 0);
  zi = z.getRealmInfo();
  assert.equal(zi.zhenhunCount, 9);
  assert.equal(zi.yanwangEverCount, 1);
  assert.ok(Math.abs(zi.zhenhunForce - Math.pow(0.98, 9)) < 1e-12);
  assert.ok(Math.abs(zi.zhenhunLotus - (1 + 0.02 * 9)) < 1e-12);

  // 莲花池：基准 100/300 天 × 镇魂加成（normal）
  const baseRate = 100 / 300 * 1.2;
  const l = realmGame('underworld');
  l.state.attributes.infectivity = 0;
  l.tick();
  const li = l.getRealmInfo();
  assert.ok(Math.abs(li.lotus - baseRate) < 1e-9, '莲花池首日进度 ' + li.lotus);
  assert.ok(Math.abs(li.lotusRate - baseRate) < 1e-9);
  // 3 殿 ≥20% → −12%；6 殿 → 上限 −48%
  const l3 = realmGame('underworld');
  l3.state.attributes.infectivity = 0;
  for (const id of ['h1', 'h2', 'h3']) setI(l3.state.underworld.nodes[id].guizu, Math.floor(Data.UNDERWORLD_BY_ID[id].guizu * 0.5));
  l3.tick();
  const l3i = l3.getRealmInfo();
  assert.equal(l3i.hotHalls, 3);
  assert.equal(l3i.lotusBlocks, 1);
  assert.ok(Math.abs(l3i.lotusRate - baseRate * 0.88) < 1e-9, '3 殿受阻 −12%：' + l3i.lotusRate);
  const l6 = realmGame('underworld');
  l6.state.attributes.infectivity = 0;
  for (const id of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) setI(l6.state.underworld.nodes[id].guizu, Math.floor(Data.UNDERWORLD_BY_ID[id].guizu * 0.5));
  l6.tick();
  const l6i = l6.getRealmInfo();
  assert.equal(l6i.hotHalls, 6);
  assert.equal(l6i.lotusBlocks, 4);
  assert.ok(Math.abs(l6i.lotusRate - baseRate * 0.52) < 1e-9, '6 殿受阻达上限 −48%：' + l6i.lotusRate);
  // 难度乘区 easy 0.80 / hard 1.25；缉疫间隔 easy 15 / normal 12 / hard 9
  const lEasy = realmGame('underworld', { difficulty: 'easy' });
  lEasy.state.attributes.infectivity = 0;
  lEasy.tick();
  assert.ok(Math.abs(lEasy.getRealmInfo().lotusRate - baseRate * 0.8) < 1e-9);
  assert.equal(realmGame('underworld', { difficulty: 'easy' }).state.underworld.strikeTimer, 15);
  assert.equal(realmGame('underworld', { difficulty: 'normal' }).state.underworld.strikeTimer, 12);
  assert.equal(realmGame('underworld', { difficulty: 'hard' }).state.underworld.strikeTimer, 9);
  const lHard = realmGame('underworld', { difficulty: 'hard' });
  lHard.state.attributes.infectivity = 0;
  lHard.tick();
  assert.ok(Math.abs(lHard.getRealmInfo().lotusRate - baseRate * 1.25) < 1e-9);

  // 莲花池 100% → 败「地藏苏醒」
  const awake = realmGame('underworld');
  awake.state.underworld.lotus = 99.9;
  awake.tick();
  assert.equal(awake.state.status, 'lost');
  assert.equal(awake.state.ending, 'underworld_awaken');
  assert.equal(awake.state.underworld.lotus, 100);
  assert.ok(awake.state.news.some(n => n.kind === 'ending' && n.text.includes('地藏苏醒')));
  assert.equal(awake.getRealmInfo().classes.dizang.awake, true);
  const rt = Engine.loadGame(JSON.stringify(awake.exportSave()));
  assert.equal(rt.state.ending, 'underworld_awaken');
  assert.equal(rt.state.status, 'lost');
});

test('§5.8B B2：阴差缉疫、轮回失序、阎王染疫与十殿蒙疫', () => {
  // 阴差缉疫：间隔 12、减疫 20%、6 日 ×0.7
  const g = realmGame('underworld');
  g.state.attributes.infectivity = 0;
  setI(g.state.underworld.nodes.guimen.guizu, 5000);
  g.state.underworld.strikeTimer = 1;
  const rr = realmRemoveRate(g);
  g.tick();
  assert.equal(g.state.underworld.strikeCount, 1);
  assert.equal(g.state.underworld.strike.node, 'guimen');
  assert.equal(g.state.underworld.strike.daysLeft, 5);
  assert.equal(g.state.underworld.strikeTimer, 12);
  const expI = 5000 * 0.8 * (1 - rr);
  assert.ok(Math.abs(g.state.underworld.nodes.guimen.guizu.I - expI) < 1e-6, '缉疫减 20%');
  assert.ok(g.state.news.some(n => n.text.includes('阴差缉疫')));
  for (let i = 0; i < 5; i++) g.tick();
  assert.equal(g.state.underworld.strike.daysLeft, 0);

  // 抑制：6 日内该节点感染力 ×0.7
  const a = realmGame('underworld', { seed: 32 });
  const b = realmGame('underworld', { seed: 32 });
  for (const gm of [a, b]) { setI(gm.state.underworld.nodes.guimen.guizu, 200); gm.state.underworld.strikeTimer = 50; }
  a.state.underworld.strike = { node: 'guimen', daysLeft: 3 };
  b.state.underworld.strike = { node: 'guimen', daysLeft: 0 };
  const sA = a.state.underworld.nodes.guimen.guizu.S;
  const sB = b.state.underworld.nodes.guimen.guizu.S;
  a.tick(); b.tick();
  const nA = sA - a.state.underworld.nodes.guimen.guizu.S;
  const nB = sB - b.state.underworld.nodes.guimen.guizu.S;
  assert.ok(nA > 0 && nB > 0);
  assert.ok(Math.abs(nA / nB - 0.7) < 1e-9, '缉疫 6 日内感染力 ×0.7：' + nA / nB);

  // 一殿 + 十殿均曾染 → 间隔 ×2、减疫 10%
  const w = realmGame('underworld');
  w.state.attributes.infectivity = 0;
  for (const idx of [0, 9]) {
    w.state.underworld.yanwangEver[idx] = true;
    setComp(w.state.underworld.nodes['h' + (idx + 1)].yanwang, 0, 0, 1, 0);
  }
  setI(w.state.underworld.nodes.guimen.guizu, 5000);
  w.state.underworld.strikeTimer = 1;
  const rrW = realmRemoveRate(w);
  w.tick();
  assert.equal(w.state.underworld.strikeTimer, 24, '一殿+十殿曾染 → 缉疫间隔 ×2');
  const expW = 5000 * 0.9 * (1 - rrW);
  assert.ok(Math.abs(w.state.underworld.nodes.guimen.guizu.I - expW) < 1e-6, '缉疫减半 10%');

  // 轮回失序：轮回台 ≥20% → 全府已愈按 0.5%/日回流易感（阎王不回流）
  const ro = realmGame('underworld');
  ro.state.attributes.infectivity = 0;
  setI(ro.state.underworld.nodes.lunhui.guizu, 1500); // 1500/5200 = 28.8%
  setComp(ro.state.underworld.nodes.naihe.guizu, 4000, 0, 1000, 0);
  ro.state.underworld.yanwangEver[0] = true;
  setComp(ro.state.underworld.nodes.h1.yanwang, 0, 0, 1, 0);
  ro.tick();
  assert.equal(ro.state.underworld.reorder, true);
  const naihe = ro.state.underworld.nodes.naihe.guizu;
  assert.ok(Math.abs(naihe.R - 995) < 1e-9, '0.5%/日 R→S：' + naihe.R);
  assert.ok(Math.abs(naihe.S - 4005) < 1e-9);
  assert.ok(Math.abs(naihe.S + naihe.R - 5000) < 1e-9, '回流守恒');
  assert.deepEqual({ ...ro.state.underworld.nodes.h1.yanwang }, { S: 0, I: 0, R: 1, D: 0 }, '阎王不参与回流');
  assert.ok(ro.state.news.some(n => n.text.includes('轮回失序')));
  setI(ro.state.underworld.nodes.lunhui.guizu, 0);
  ro.tick();
  assert.equal(ro.state.underworld.reorder, false);
  assert.ok(Math.abs(ro.state.underworld.nodes.naihe.guizu.R - 995) < 1e-9, '未失序不回流');

  // 阎王染疫：伯努利判定，存活状态保持 0/1 整数
  const k = realmGame('underworld');
  k.state.attributes.infectivity = 10;
  setI(k.state.underworld.nodes.h1.guizu, 2000);
  k.state.underworld.strikeTimer = 100;
  let kGuard = 0;
  while (!k.state.underworld.yanwangEver[0] && kGuard++ < 120) k.tick();
  assert.equal(k.state.underworld.yanwangEver[0], true, '阎王应被感染');
  assert.ok(k.state.news.some(n => n.text.includes('秦广王')));
  const king = k.state.underworld.nodes.h1.yanwang;
  assert.equal(king.S, 0);
  assert.equal(king.I + king.R + king.D, 1, '阎王仓室保持整数与守恒');
  for (let i = 0; i < 20; i++) {
    k.tick();
    const kk = k.state.underworld.nodes.h1.yanwang;
    assert.ok(kk.I === 0 || kk.I === 1);
    assert.ok(kk.R === 0 || kk.R === 1);
    assert.ok(kk.D === 0 || kk.D === 1);
    assert.equal(kk.I + kk.R + kk.D, 1);
  }

  // 十殿阎王全部曾染 → 胜「十殿蒙疫」
  const win = realmGame('underworld');
  win.state.attributes.infectivity = 0;
  for (let i = 0; i < 10; i++) {
    win.state.underworld.yanwangEver[i] = true;
    setComp(win.state.underworld.nodes['h' + (i + 1)].yanwang, 0, 1, 0, 0);
  }
  win.state.underworld.lotus = 0;
  win.tick();
  assert.equal(win.state.status, 'won');
  assert.equal(win.state.ending, 'underworld_win');
  assert.ok(win.state.news.some(n => n.kind === 'ending' && n.text.includes('十殿蒙疫')));
  assert.equal(win.getRealmInfo().yanwangEverCount, 10);
  const rt = Engine.loadGame(JSON.stringify(win.exportSave()));
  assert.equal(rt.state.status, 'won');
  assert.equal(rt.state.ending, 'underworld_win');
  const wEnd = rt.state.day;
  rt.tick();
  assert.equal(rt.state.day, wEnd, '终局后不推进');
});

test('§5.8B：两界存档 v7 往返、v4 旧档初始化与坏档拒绝', () => {
  // 天庭往返
  const h = realmGame('heaven');
  for (let i = 0; i < 30; i++) h.tick();
  const hSave = JSON.parse(JSON.stringify(h.exportSave()));
  assert.equal(hSave.v, 7);
  const hLoaded = Engine.loadGame(hSave);
  assert.equal(hLoaded.toJSON(), h.toJSON(), '天庭存档往返逐位一致');
  h.tick(); hLoaded.tick();
  assert.equal(hLoaded.toJSON(), h.toJSON(), '读档后继续演化一致');

  // 地府往返
  const u = realmGame('underworld');
  for (let i = 0; i < 30; i++) u.tick();
  const uSave = JSON.parse(JSON.stringify(u.exportSave()));
  const uLoaded = Engine.loadGame(uSave);
  assert.equal(uLoaded.toJSON(), u.toJSON(), '地府存档往返逐位一致');
  u.tick(); uLoaded.tick();
  assert.equal(uLoaded.toJSON(), u.toJSON());

  // v4 旧档（无 heaven/underworld 字段）进入两界阶段按新结构初始化
  const hv4 = JSON.parse(JSON.stringify(h.exportSave()));
  hv4.v = 4; delete hv4.state.heaven; delete hv4.state.underworld;
  const hOld = Engine.loadGame(hv4);
  assert.equal(hOld.state.phase, 'heaven');
  assert.equal(hOld.state.heaven.day, 0);
  assert.equal(hOld.getRealmInfo().totalPop, 97001);
  hOld.tick();
  assert.equal(hOld.state.heaven.day, 1);
  const uv4 = JSON.parse(JSON.stringify(u.exportSave()));
  uv4.v = 4; delete uv4.state.heaven; delete uv4.state.underworld;
  const uOld = Engine.loadGame(uv4);
  assert.equal(uOld.state.phase, 'underworld');
  assert.equal(uOld.state.underworld.day, 0);
  assert.equal(uOld.getRealmInfo().totalPop, 101760);
  uOld.tick();
  assert.equal(uOld.state.underworld.day, 1);

  // 坏档拒绝（天庭）
  const target = realmGame('heaven', { seed: 5 });
  const before = target.toJSON();
  function rejectRealm(mutator, label) {
    const bad = JSON.parse(JSON.stringify(hSave));
    mutator(bad);
    assert.throws(() => target.loadState(bad), /存档/, '应拒绝：' + label);
    assert.equal(target.toJSON(), before, '拒绝后不应改变当前对局：' + label);
  }
  rejectRealm(x => { delete x.state.heaven; return x; }, '天庭阶段缺天庭状态');
  rejectRealm(x => { x.state.heaven.purge = 150; return x; }, '净世进度越界');
  rejectRealm(x => { x.state.heaven.gates = x.state.heaven.gates.slice(0, 7); return x; }, '天门数量不符');
  rejectRealm(x => { x.state.heaven.gates[0] = true; return x; }, '未动摇开启一重天云桥');
  rejectRealm(x => { x.state.heaven.thunder.daysLeft = 9; return x; }, '天雷余日越界');
  rejectRealm(x => { x.state.heaven.strikeTimer = 0; return x; }, '天雷倒计时非法');
  rejectRealm(x => { delete x.state.heaven.palaces.lingxiao; return x; }, '宫阙缺失');
  rejectRealm(x => { x.state.heaven.palaces.lingxiao.zhen.S += 10; return x; }, '宫阙人口不守恒');
  rejectRealm(x => { x.state.heaven.daluoEver = true; return x; }, '大罗标记与仓室不一致');
  rejectRealm(x => { x.state.heaven.day = x.state.day + 1; return x; }, '天庭日数超过总日数');
  rejectRealm(x => { x.state.underworld = {}; return x; }, '天庭阶段出现地府状态');
  rejectRealm(x => { x.state.day = 1000 + 2001; return x; }, '两界总日数越界');

  // 坏档拒绝（地府）
  const uTarget = realmGame('underworld', { seed: 6 });
  const uBefore = uTarget.toJSON();
  function rejectUw(mutator, label) {
    const bad = JSON.parse(JSON.stringify(uSave));
    mutator(bad);
    assert.throws(() => uTarget.loadState(bad), /存档/, '应拒绝：' + label);
    assert.equal(uTarget.toJSON(), uBefore, '拒绝后不应改变当前对局：' + label);
  }
  rejectUw(x => { delete x.state.underworld; return x; }, '地府阶段缺地府状态');
  rejectUw(x => { x.state.underworld.lotus = 101; return x; }, '莲花池进度越界');
  rejectUw(x => { x.state.underworld.doors = x.state.underworld.doors.slice(0, 8); return x; }, '殿门数量不符');
  rejectUw(x => { x.state.underworld.yanwangEver = x.state.underworld.yanwangEver.slice(0, 9); return x; }, '阎王标记数量不符');
  rejectUw(x => { x.state.underworld.strike.node = 'nope'; return x; }, '缉疫节点非法');
  rejectUw(x => { x.state.underworld.strike.daysLeft = 7; return x; }, '缉疫余日越界');
  rejectUw(x => { delete x.state.underworld.nodes.guimen; return x; }, '节点缺失');
  rejectUw(x => { x.state.underworld.nodes.guimen.guizu.S += 1; return x; }, '节点人口不守恒');
  rejectUw(x => { x.state.underworld.yanwangEver[0] = true; return x; }, '阎王标记与仓室不一致');
  rejectUw(x => { x.state.heaven = {}; return x; }, '地府阶段出现天庭状态');
  rejectUw(x => { x.state.underworld.yanwangEver = new Array(10).fill(true); return x; }, '阎王全染标记与胜局不符');

  // 人界阶段携带两界状态被拒
  const mSave = JSON.parse(JSON.stringify(Engine.createGame({ seed: 2 }).exportSave()));
  const mTarget = realmGame('heaven', { seed: 7 });
  const mBefore = mTarget.toJSON();
  const withHeaven = JSON.parse(JSON.stringify(mSave));
  withHeaven.state.heaven = JSON.parse(JSON.stringify(hSave.state.heaven));
  withHeaven.state.underworld = null;
  assert.throws(() => mTarget.loadState(withHeaven), /存档/, '人界阶段不应带天庭状态');
  assert.equal(mTarget.toJSON(), mBefore);
  const withUnder = JSON.parse(JSON.stringify(mSave));
  withUnder.state.heaven = null;
  withUnder.state.underworld = JSON.parse(JSON.stringify(uSave.state.underworld));
  assert.throws(() => mTarget.loadState(withUnder), /存档/, '人界阶段不应带地府状态');
  assert.equal(mTarget.toJSON(), mBefore);
});

test('§5.8B：两界终局灵气结算——通关终局且最终灵气整体 ×2（败局与人界不翻倍）', () => {
  const meta = MetaData.sanitize({ qi: 1000 });
  MetaData.buy(meta, 'qi_harvest'); MetaData.buy(meta, 'qi_harvest'); MetaData.buy(meta, 'qi_harvest');
  assert.ok(Math.abs(Engine.createGame({ seed: 1, meta }).state.qiGainMult - 0.24) < 1e-9);

  const W = Engine.QI_SETTLE;
  const expectedWin = (qiGainMult, day, first) => {
    let qi = Math.round((W.winBase + 37 * W.winPerRegion + Math.max(0, Engine.constants.MAX_DAYS - day) * W.winDayRate) * 1.0 * (1 + qiGainMult));
    if (first) qi += W.firstWinBonus;
    return Math.round(qi * 2);
  };

  // 天庭胜：大罗染劫
  const h = realmGame('heaven', { meta });
  h.state.attributes.infectivity = 0;
  h.state.heaven.daosway = true;
  h.state.heaven.gates[0] = true;
  setComp(h.state.heaven.palaces.daluo.daluo, 0, 1, 0, 0);
  h.state.heaven.daluoEver = true;
  h.tick();
  assert.equal(h.state.status, 'won');
  assert.equal(h.state.ending, 'heaven_win');
  const hFirst = h.computeQi({});
  assert.equal(hFirst.qi, expectedWin(0.24, h.state.endingDay, true), '天庭通关（含首通 +25 与聚灵玉壶后）整体 ×2');
  assert.equal(hFirst.qi, 426);
  assert.equal(hFirst.breakdown.realmMult, 2);
  assert.equal(hFirst.breakdown.realmDouble, true);
  const hAgain = h.computeQi({ firstWins: { normal: true } });
  assert.equal(hAgain.qi, expectedWin(0.24, h.state.endingDay, false));
  assert.equal(hAgain.qi, 376);
  assert.equal(hAgain.firstWin, false);

  // 天庭败：周天荡疫（不翻倍）
  const hl = realmGame('heaven', { meta });
  hl.state.attributes.infectivity = 0;
  hl.state.heaven.purge = 99.95;
  hl.tick();
  assert.equal(hl.state.status, 'lost');
  assert.equal(hl.state.ending, 'heaven_purge');
  const hlRes = hl.computeQi({});
  const lossExpected = Math.round((W.lossBase + 37 * W.lossPerRegion) * W.lossFactor * 1.0 * (1 + 0.24));
  assert.equal(hlRes.won, false);
  assert.equal(hlRes.qi, lossExpected, '两界失败按现行失败档结算、不翻倍');
  assert.equal(hlRes.breakdown.realmMult, 1);
  assert.equal(hlRes.breakdown.realmDouble, false);

  // 地府胜：十殿蒙疫（×2）
  const u = realmGame('underworld', { meta });
  u.state.attributes.infectivity = 0;
  for (let i = 0; i < 10; i++) {
    u.state.underworld.yanwangEver[i] = true;
    setComp(u.state.underworld.nodes['h' + (i + 1)].yanwang, 0, 0, 1, 0);
  }
  u.state.underworld.lotus = 0;
  u.tick();
  assert.equal(u.state.status, 'won');
  assert.equal(u.state.ending, 'underworld_win');
  const uFirst = u.computeQi({});
  assert.equal(uFirst.qi, expectedWin(0.24, u.state.endingDay, true));
  assert.equal(uFirst.qi, 426);
  assert.equal(uFirst.breakdown.realmMult, 2);
  assert.equal(uFirst.breakdown.realmDouble, true);

  // 地府败：地藏苏醒（不翻倍）
  const ua = realmGame('underworld', { meta });
  ua.state.attributes.infectivity = 0;
  ua.state.underworld.lotus = 99.9;
  ua.tick();
  assert.equal(ua.state.ending, 'underworld_awaken');
  const uaRes = ua.computeQi({});
  assert.equal(uaRes.qi, lossExpected);
  assert.equal(uaRes.breakdown.realmMult, 1);

  // 人界结局（purge / mortal_end）不翻倍
  const rawMortal = Engine.createGame({ seed: 3, difficulty: 'normal', meta }).exportSave();
  infectAllRegions(rawMortal.state);
  rawMortal.state.day = 300;
  rawMortal.state.status = 'won';
  rawMortal.state.ending = 'purge';
  rawMortal.state.endingDay = 300;
  rawMortal.state.qiSettled = false;
  const mp = Engine.loadGame(rawMortal);
  const mpRes = mp.computeQi({ firstWins: { normal: true } });
  assert.equal(mpRes.breakdown.realmMult, 1);
  assert.equal(mpRes.breakdown.realmDouble, false);
  assert.equal(mpRes.qi, 188, '人界胜利按原公式结算');
});


test('P0-1：全境历染但累计感染/病亡未达阈值时不进三界抉择，达标后进入', () => {
  const game = Engine.createGame({ seed: 4242, difficulty: 'normal' });
  game.start('qinglan');
  const state = game.state;
  let worldPop = 0;
  for (const r of state.regions) {
    worldPop += r.pop;
    r.infectedEver = true;
    r.S = r.pop; r.I = 0; r.R = 0; r.D = 0;
  }
  state.totalInfectedEver = 37 * 100;
  state.awareness = 0;
  state.cureProgress = 0;
  state.cureStarted = false;
  state.cureStartDay = null;
  game.tick();
  assert.equal(state.status, 'playing');
  assert.equal(state.phase, 'mortal', '未达复合门槛不应直接进入三界抉择');
  assert.equal(state.ending, null);
  assert.ok(state.news.some(n => n.text.includes('尚需继续经营')), '应播报未达门槛提示');
  const loaded = Engine.loadGame(JSON.stringify(game.exportSave()));
  assert.equal(loaded.state.phase, 'mortal', '未达门槛的历染状态可存档往返');

  // 累计感染率达到门槛后进入三界抉择
  loaded.state.totalInfectedEver = Math.ceil(worldPop * Engine.constants.CHOICE_CUM_RATIO);
  loaded.state.awareness = 0;
  loaded.state.cureProgress = 0;
  loaded.state.cureStarted = false;
  loaded.state.cureStarted = false;
  loaded.tick();
  assert.equal(loaded.state.phase, 'choice');
  assert.ok(loaded.state.news.some(n => n.text.includes('可攻天庭，或入地府')));
  assert.equal(loaded.chooseRealm('mortal_end'), true);
  assert.equal(loaded.state.status, 'won');
  assert.equal(loaded.state.ending, 'mortal_end');

  // 病亡率达到门槛也可进入
  const death = Engine.createGame({ seed: 4243, difficulty: 'normal' });
  death.start('qinglan');
  const ds = death.state;
  let pop2 = 0;
  for (const r of ds.regions) {
    pop2 += r.pop;
    r.infectedEver = true;
    r.D = r.pop * 0.26; r.S = r.pop - r.D - 1; r.I = 1; r.R = 0;
  }
  ds.totalInfectedEver = 37 * 100;
  ds.awareness = 0;
  ds.cureProgress = 0;
  ds.cureStarted = false;
  ds.cureStartDay = null;
  death.tick();
  assert.equal(ds.phase, 'choice', '病亡率 ≥ 25% 应进入三界抉择');
});

test('P0-2：DNA 收入——未开局不产、前期保底滴流每日可见、后期边际递减有上限', () => {
  const idle = Engine.createGame({ seed: 5, difficulty: 'normal' });
  for (let i = 0; i < 20; i++) idle.tick();
  assert.equal(idle.state.dna, Engine.DIFFICULTIES.normal.startDna, '未开局不产生 DNA');
  assert.equal(idle.state.dnaLastGain, 0);

  const game = Engine.createGame({ seed: 5, difficulty: 'normal' });
  game.start('qinglan');
  const startDna = game.state.dna;
  const base = Engine.constants.DNA_TRICKLE_BASE * Engine.DIFFICULTIES.normal.dnaGain;
  let totalGain = 0;
  for (let i = 0; i < 30; i++) {
    const before = game.state.dna;
    game.tick();
    const gain = game.state.dna - before;
    assert.ok(gain >= base - 1e-9, '每日至少应有保底滴流');
    assert.ok(Math.abs(game.state.dnaLastGain - gain) < 1e-9, 'dnaLastGain 应与当日实际收入一致');
    if (i === 0) assert.ok(gain > 0, '开局第一天就应有可见 DNA 收入');
    totalGain += gain;
  }
  assert.ok(totalGain >= 30 * base, '前期 30 天 DNA 应持续增长而非长期卡死');
  assert.ok(game.state.dna >= startDna + 30 * base - 1e-9);

  // 后期大量新增病例时日收入仍受上限约束（半饱和边际递减）
  const cap = (Engine.constants.DNA_TRICKLE_CAP + Engine.constants.DNA_CASE_MAX) * Engine.DIFFICULTIES.normal.dnaGain;
  const late = Engine.createGame({ seed: 6, difficulty: 'normal' });
  late.start('qinglan');
  for (const r of late.state.regions) {
    r.S = r.pop * 0.5; r.I = r.pop * 0.5; r.R = 0; r.D = 0; r.infectedEver = true;
  }
  late.state.totalInfectedEver = 1000;
  late.tick();
  assert.ok(late.state.dnaLastGain <= cap + 1e-6, '日收入不得超过上限 ' + cap);
  assert.ok(late.state.dnaLastGain > Engine.constants.DNA_CASE_MAX, '大量新增病例应接近病例收入上限而非线性暴涨');
});

test('P0-3：解药可由警觉/现存感染率/病亡率任一唤醒，警觉回落也会播报原因', () => {
  function fresh(seed) {
    const g = Engine.createGame({ seed, difficulty: 'normal' });
    g.start('qinglan');
    g.state.awareness = 0;
    g.state.cureStarted = false;
    g.state.cureStartDay = null;
    g.state.cureProgress = 0;
    return g;
  }
  // 警觉达标
  const a = fresh(11);
  a.state.awareness = Engine.constants.CURE_START_AWARENESS + 5;
  a.tick();
  assert.equal(a.state.cureStarted, true);
  assert.ok(a.state.news.some(n => n.text.includes('联合丹阁正式启动解药研究') && n.text.includes('警觉')));
  assert.ok(a.state.cureDaily > 0);
  const p1 = a.state.cureProgress;
  a.state.awareness = Engine.constants.CURE_START_AWARENESS + 5;
  a.tick();
  assert.ok(a.state.cureProgress > p1, '启动后每日按 cureDaily 推进');
  assert.ok(Math.abs((a.state.cureProgress - p1) - a.state.cureDaily) < 1e-9);

  // 现存感染率难遮掩（警觉很低也能唤醒）
  const b = Engine.createGame({ seed: 12, difficulty: 'normal' });
  b.start('qinglan');
  b.state.awareness = 0;
  b.state.cureStarted = false;
  b.state.cureStartDay = null;
  b.state.cureProgress = 0;
  const pop = b.state.regions.reduce((x, r) => x + r.pop, 0);
  const big = b.state.regions.slice().sort((x, y) => y.pop - x.pop)[0];
  const addI = Math.ceil(pop * Engine.constants.CURE_WAKE_I_RATIO * 1.1);
  big.S -= addI; big.I += addI; big.infectedEver = true;
  b.tick();
  assert.equal(b.state.cureStarted, true);
  assert.ok(b.state.news.some(n => n.text.includes('解药研究') && n.text.includes('现存感染率')), '应说明因现存感染率唤醒');

  // 病亡率惊动天下
  const c = Engine.createGame({ seed: 13, difficulty: 'normal' });
  c.start('qinglan');
  c.state.awareness = 0;
  c.state.cureStarted = false;
  c.state.cureStartDay = null;
  c.state.cureProgress = 0;
  const pop3 = c.state.regions.reduce((x, r) => x + r.pop, 0);
  const big3 = c.state.regions.slice().sort((x, y) => y.pop - x.pop)[0];
  const addD = Math.ceil(pop3 * Engine.constants.CURE_WAKE_D_RATIO * 1.1);
  big3.S -= addD; big3.D += addD; big3.infectedEver = true;
  c.tick();
  assert.equal(c.state.cureStarted, true);
  assert.ok(c.state.news.some(n => n.text.includes('解药研究') && n.text.includes('病亡率')), '应说明因病亡率唤醒');

  // 警觉回落有原因播报
  const d = Engine.createGame({ seed: 14, difficulty: 'normal' });
  d.start('qinglan');
  d.state.awareness = 20;
  d.state.cureStarted = false;
  d.state.cureStartDay = null;
  d.state.cureProgress = 0;
  d.tick();
  assert.ok(d.state.news.some(n => n.kind === 'milestone' && n.text.includes('警觉回落至') && n.text.includes('现存疫者减少')), '警觉回落应给出原因');
});

test('P1-4：机缘冷却 15 日、冷却内多里程碑合并为一次、未决不叠加', () => {
  const game = Engine.createGame({ seed: 21, difficulty: 'normal' });
  const s = game.state;
  s.totalInfectedEver = 1000;
  infectUpTo(s, 1);
  game.tick();
  assert.ok(s.boonOffer);
  assert.equal(s.boonOffer.milestone, 1);
  assert.equal(s.boonNextDay, s.day + Engine.constants.BOON_COOLDOWN_DAYS);
  assert.equal(game.chooseBoon(0).ok, true);
  const cooldownUntil = s.boonNextDay;

  // 冷却期间连续跨过 5/10 两个里程碑：不立即触发、也不丢失
  infectUpTo(s, 5);
  game.tick();
  assert.equal(s.boonOffer, null, '冷却期间不应触发机缘');
  infectUpTo(s, 10);
  while (s.day < cooldownUntil - 1) {
    game.tick();
    assert.equal(s.boonOffer, null, '冷却未满不应触发机缘');
  }
  game.tick();
  assert.equal(s.day, cooldownUntil, '冷却 15 日整后触发');
  assert.ok(s.boonOffer, '冷却结束后应触发合并机缘');
  assert.equal(s.boonOffer.milestone, 10, '合并队列以最新里程碑为准');
  assert.ok(s.news.some(n => n.kind === 'boon' && n.text.includes('5/10') && n.text.includes('并作一缘')), '应播报合并原因');
  assert.deepEqual(s.boonMilestones, [1, 5, 10]);

  // 未决时继续 tick 不叠加新机缘
  const offer = s.boonOffer;
  game.tick();
  assert.equal(s.boonOffer, offer);

  // 处理完后重新进入冷却，无新里程碑不再触发
  assert.equal(game.chooseBoon(0).ok, true);
  for (let i = 0; i < Engine.constants.BOON_COOLDOWN_DAYS + 2; i++) game.tick();
  assert.equal(s.boonOffer, null);
});

test('存档兼容：v7 旧档缺新可选字段可载入并按缺省补齐；非法新字段被拒绝', () => {
  const game = Engine.createGame({ seed: 31, difficulty: 'normal' });
  for (let i = 0; i < 5; i++) game.tick();
  const raw = JSON.parse(JSON.stringify(game.exportSave()));
  const legacy = JSON.parse(JSON.stringify(raw));
  delete legacy.state.dnaLastGain;
  delete legacy.state.awarenessDelta;
  delete legacy.state.awarenessNewsDay;
  delete legacy.state.boonNextDay;
  const loaded = Engine.loadGame(legacy);
  assert.equal(loaded.state.dnaLastGain, 0);
  assert.equal(loaded.state.awarenessDelta, 0);
  assert.equal(loaded.state.awarenessNewsDay, -999);
  assert.equal(loaded.state.boonNextDay, -999);
  assert.equal(loaded.toJSON(), game.toJSON());
  assert.equal(loaded.exportSave().v, Engine.SAVE_VERSION);
  loaded.tick();
  assert.equal(loaded.state.day, 6);

  const target = Engine.createGame({ seed: 32 });
  target.start('liuli');
  const before = target.toJSON();
  for (const [key, val] of [['dnaLastGain', -1], ['awarenessDelta', 200], ['awarenessNewsDay', -1000], ['boonNextDay', -1000]]) {
    const bad = JSON.parse(JSON.stringify(raw));
    bad.state[key] = val;
    assert.throws(() => target.loadState(bad), /存档/, '应拒绝：' + key);
    assert.equal(target.toJSON(), before, '拒绝后不应改变当前对局：' + key);
  }
});

test('口径：mortalEverTotal 旧档回填、非法值拒绝、进入两界后冻结', () => {
  const game = Engine.createGame({ seed: 5150, difficulty: 'normal' });
  game.start('qinglan');
  for (let i = 0; i < 12; i++) game.tick();
  const raw = JSON.parse(JSON.stringify(game.exportSave()));
  assert.equal(raw.state.mortalEverTotal, raw.state.totalInfectedEver, '人界阶段应与累计感染同步');

  // 旧档（缺 mortalEverTotal）载入时按当前累计回填，且再次导出保留同值
  const legacy = JSON.parse(JSON.stringify(raw));
  delete legacy.state.mortalEverTotal;
  const loaded = Engine.loadGame(legacy);
  assert.equal(loaded.state.mortalEverTotal, raw.state.totalInfectedEver);
  assert.equal(loaded.exportSave().state.mortalEverTotal, raw.state.totalInfectedEver);
  assert.equal(loaded.state.day, raw.state.day);

  // 非法值拒绝且不破坏当前对局
  const target = Engine.createGame({ seed: 5151 });
  target.start('liuli');
  const before = target.toJSON();
  for (const badVal of [-1, 'abc', null, NaN]) {
    const bad = JSON.parse(JSON.stringify(raw));
    bad.state.mortalEverTotal = badVal;
    if (badVal === null) delete bad.state.mortalEverTotal; // null 视为缺省，走回填
    if (badVal === null) {
      assert.doesNotThrow(() => Engine.loadGame(bad), '缺省/null 应按旧档回填');
      continue;
    }
    assert.throws(() => target.loadState(bad), /人界累计感染数无效|存档/, '应拒绝：' + String(badVal));
    assert.equal(target.toJSON(), before, '拒绝后不改变当前对局：' + String(badVal));
  }

  // 进入两界后 mortalEverTotal 冻结，totalInfectedEver 仍累计
  const heaven = realmGame('heaven', { seed: 5152 });
  heaven.state.mortalEverTotal = heaven.state.totalInfectedEver;
  const frozenMortal = heaven.state.mortalEverTotal;
  const frozenTotal = heaven.state.totalInfectedEver;
  for (let i = 0; i < 30; i++) {
    heaven.tick();
    if (heaven.state.status !== 'playing') break;
  }
  assert.equal(heaven.state.mortalEverTotal, frozenMortal, '两界期间人界累计感染应冻结');
  assert.ok(heaven.state.totalInfectedEver >= frozenTotal, '两界累计感染只增不减');
  const rt = Engine.loadGame(heaven.exportSave());
  assert.equal(rt.state.mortalEverTotal, frozenMortal, '往返存档保留冻结的人界累计值');
});
