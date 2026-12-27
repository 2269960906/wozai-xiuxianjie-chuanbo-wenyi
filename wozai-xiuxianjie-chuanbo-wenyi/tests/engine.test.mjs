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
  for (const u of Upgrades.UPGRADES) {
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
  assert.equal(game.buyUpgrade('wuxiang').ok, true);
  const blocked = game.buyUpgrade('lieyi');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'excluded');
  assert.equal(game.getUpgradeLevel('lieyi'), 0);

  const g2 = Engine.createGame({ seed: 1 });
  g2.state.dna = 10000;
  assert.equal(g2.buyUpgrade('lieyi').ok, true);
  assert.equal(g2.buyUpgrade('wuxiang').reason, 'excluded');
});

test('M2：升级修正真实进入传播率、航线流量与 DNA 收入', () => {
  const game = Engine.createGame({ seed: 1 });
  game.state.dna = 10000;
  const cold = game.getRegion('beishuang');
  const betaBefore = game.ratesAt(cold).beta;
  assert.equal(game.buyUpgrade('hansui').ok, true); // 寒髓养瘟：寒冷传播 +30%
  assert.ok(game.ratesAt(cold).beta > betaBefore, '寒冷传播未生效');
  assert.ok(Math.abs(game.state.modifiers.climate.cold - 0.3) < 1e-9);

  assert.equal(game.buyUpgrade('zhangqi').ok, true);
  assert.ok(Math.abs(game.state.modifiers.airSpreadMult - 0.3) < 1e-9);

  assert.equal(game.buyUpgrade('shiyuan').ok, true);
  assert.ok(Math.abs(game.state.modifiers.dnaMult - 0.25) < 1e-9);

  // 同一模拟在买升级后 DNA 收入更高
  function dnaAfter20Days(withUpgrade) {
    const g = Engine.createGame({ seed: 7 });
    g.start('qinglan');
    if (withUpgrade) { g.state.dna = 1000; g.buyUpgrade('shiyuan'); g.buyUpgrade('shiyuan'); }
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
      for (const id of upgrades) g.buyUpgrade(id);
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
      assert.ok(game.state.awareness >= Engine.constants.CURE_START_AWARENESS, '警觉未达门槛不应启动解药');
      assert.ok(game.state.day > 1, '解药不应在开局立刻启动');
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
  game.tick();
  assert.equal(state.day, frozenDay, '选定界域后待启阶段不应推进');
  assert.ok(state.news.some(n => n.text.includes('攻打天庭')));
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
  assert.equal(game.buyUpgrade('wuxiang').ok, true);
  assert.equal(game.buyUpgrade('fulu').ok, true);
  assert.equal(game.buyUpgrade('yijing').ok, true);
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
  assert.deepEqual(loaded.state.upgrades, { wuxiang: 1, fulu: 1, yijing: 1 });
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
  expectReject(s => { delete s.state.omenSeen; return s; }, '化神异象标记缺失');
  expectReject(s => { s.state.omenSeen = 'yes'; return s; }, '化神异象标记非布尔');
  expectReject(s => { s.state.omenSeen = true; s.state.omenDay = null; s.state.omenRegion = null; return s; }, '化神异象记录不完整');
  expectReject(s => {
    s.state.omenSeen = false; s.state.omenDay = null; s.state.omenRegion = null;
    s.state.cultivators[0].realm = 5; s.state.cultivators[0].progress = 0;
    return s;
  }, '化神异象记录缺失');
  expectReject(s => { s.state.status = 'lost'; s.state.ending = 'hedao'; return s; }, '合道结局缺少合道修士');
  expectReject(s => {
    s.state.omenSeen = true; s.state.omenDay = 0; s.state.omenRegion = 'qinglan';
    s.state.cultivators[0].realm = 10; s.state.cultivators[0].progress = 0;
    return s;
  }, '合道修士与结局不一致');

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

test('§5.8A3：化神首次异象、存档续写与合道结局优先级', () => {
  const game = Engine.createGame({ seed: 1, difficulty: 'normal' });
  const nascent = game.state.cultivators.filter(c => c.realm === 4);
  assert.equal(nascent.length, 3);
  nascent[0].progress = Engine.CULTIVATION_THRESHOLDS[4] - 0.5;
  for (let i = 1; i < nascent.length; i++) nascent[i].progress = 0;
  game.tick();
  assert.equal(nascent[0].realm, 5);
  assert.equal(game.state.omenSeen, true);
  assert.equal(game.state.omenDay, 1);
  assert.equal(game.state.omenRegion, nascent[0].region);
  const omens = game.state.news.filter(n => n.text.includes('天象异动'));
  assert.equal(omens.length, 1);
  assert.ok(omens[0].text.includes('有修士突破元婴，晋入化神'));
  assert.ok(omens[0].text.includes(game.getRegion(nascent[0].region).name));

  // 再次有人突破化神：不重置首次异象标志与地区
  nascent[1].progress = Engine.CULTIVATION_THRESHOLDS[4] - 0.5;
  game.tick();
  assert.equal(nascent[1].realm, 5);
  assert.equal(game.state.omenDay, 1);
  assert.equal(game.state.omenRegion, nascent[0].region);
  assert.equal(game.state.news.filter(n => n.text.includes('天象异动')).length, 1);

  // 存档往返：修士个体、修行 RNG、异象标志均逐位一致
  const loaded = Engine.loadGame(JSON.stringify(game.exportSave()));
  assert.equal(loaded.state.omenSeen, true);
  assert.equal(loaded.state.omenDay, 1);
  assert.equal(loaded.state.omenRegion, nascent[0].region);
  assert.deepEqual(loaded.state.cultivators, game.state.cultivators);
  assert.equal(loaded.state.cultivationRngState, game.state.cultivationRngState);
  for (let i = 0; i < 10; i++) { game.tick(); loaded.tick(); }
  assert.equal(loaded.toJSON(), game.toJSON());

  // 合道优先级高于解药：同一日解药到 100% 与有人晋入合道同时发生，应判合道失败
  const g = Engine.createGame({ seed: 1, difficulty: 'normal' });
  const target = g.state.cultivators[0];
  target.realm = 9;
  target.progress = Engine.CULTIVATION_THRESHOLDS[9] - 0.5;
  g.state.omenSeen = true;
  g.state.omenDay = 0;
  g.state.omenRegion = target.region;
  g.state.cureStarted = true;
  g.state.cureStartDay = 0;
  g.state.cureProgress = 99.99;
  g.state.awareness = 100;
  g.tick();
  assert.equal(target.realm, 10);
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
  assert.equal(hedaoLoaded.state.cultivators.filter(c => c.realm === 10).length, 1);
  hedaoLoaded.tick();
  assert.equal(hedaoLoaded.state.day, 1, '合道终局后不再推进');
});

test('§5.8A3：v1 旧版存档载入时补齐初始修行状态', () => {
  const game = Engine.createGame({ seed: 20261224, difficulty: 'normal' });
  game.start('qinglan');
  for (let i = 0; i < 40; i++) game.tick();
  const raw = JSON.parse(JSON.stringify(game.exportSave()));
  raw.v = 1;
  delete raw.state.cultivationRngState;
  delete raw.state.cultivators;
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
  assert.equal(loaded.state.omenSeen, false);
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

  infectUpTo(game.state, 5);
  game.tick();
  assert.equal(game.state.boonOffer.milestone, 5);
  assert.equal(game.stashBoon().ok, true);
  infectUpTo(game.state, 10);
  game.tick();
  assert.equal(game.state.boonOffer.milestone, 10);
  assert.equal(game.stashBoon().ok, true);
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
  infectUpTo(game.state, 20);
  game.tick();
  assert.equal(game.state.boonOffer.milestone, 20);
  assert.equal(game.waiveBoon().ok, true);
  assert.equal(game.state.boonWaiveUsed, 2);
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
  assert.ok(Math.abs(g.state.modifiers.cultivationSlow - 0.024) < 1e-9, '修士干涉天庭折减 30%');
  assert.ok(Math.abs(g.state.modifiers.cureSlow - 0.03) < 1e-9);

  const g2 = Engine.loadGame(sraw);
  assert.equal(g2.chooseRealm('underworld'), true);
  assert.ok(Math.abs(g2.state.modifiers.dnaMult - 0.10) < 1e-9);
  assert.ok(Math.abs(g2.state.modifiers.airSpreadMult - 0.075) < 1e-9);
  assert.ok(Math.abs(g2.state.modifiers.cultivationSlow - 0.024) < 1e-9);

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
  // 37 个地区：进入三界抉择，不再触发机缘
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
  infectUpTo(game.state, 5);
  game.tick();
  assert.ok(game.state.boonOffer);
  assert.equal(game.rerollBoon(0).ok, true);
  assert.equal(game.rerollBoon(2).ok, true);
  assert.equal(game.chooseBoon(1).ok, true);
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
  infectUpTo(wg.state, 1); wg.tick();
  assert.equal(wg.waiveBoon().ok, true);
  infectUpTo(wg.state, 5); wg.tick();
  assert.equal(wg.waiveBoon().ok, true);
  infectUpTo(wg.state, 10); wg.tick();
  assert.equal(wg.waiveBoon().ok, true);
  assert.equal(wg.state.boonWaiveUsed, 3);
  infectUpTo(wg.state, 15); wg.tick();
  assert.equal(wg.waiveBoon().ok, true);
  assert.equal(wg.state.boonWaiveUsed, 4);
  infectUpTo(wg.state, 20); wg.tick();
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

test('§5.8A2 商品扩展：12 件货品、新 effect.type、开局快照、机缘扩容、结算加成与存档 v4', () => {
  assert.equal(Engine.SAVE_VERSION, 4);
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
    infectUpTo(s, caps[i]);
    game.tick();
    assert.ok(s.boonOffer, '里程碑 ' + caps[i] + ' 应触发机缘');
    const st = game.stashBoon();
    assert.equal(st.ok, true);
    assert.equal(st.count, i + 2);
  }
  infectUpTo(s, 25);
  game.tick();
  assert.ok(s.boonOffer);
  const full = game.stashBoon();
  assert.equal(full.ok, false);
  assert.equal(full.reason, 'stashFull');
  assert.ok(full.message.includes('5'));

  // 存档 v4 往返逐位一致（含非零新字段与 5 条暂存）
  const loaded = Engine.loadGame(JSON.stringify(game.exportSave()));
  assert.equal(game.exportSave().v, 4);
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
  assert.equal(old3.exportSave().v, 4);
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
