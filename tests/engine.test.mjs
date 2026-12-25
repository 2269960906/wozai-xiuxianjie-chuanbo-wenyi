import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Data = require('../src/data.js');
const Engine = require('../src/engine.js');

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
  g.tick();
  const qiInfected = g.state.cultivators.filter(c => c.realm === 1 && c.infected).length;
  const nascentInfected = g.state.cultivators.filter(c => c.realm === 4 && c.infected).length;
  assert.ok(qiInfected > nascentInfected + 40, `高境界应更难染疫：练气 ${qiInfected} / 元婴 ${nascentInfected}`);
  for (const c of g.state.cultivators) {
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
  g2.tick();
  const qiSurvive = g2.state.cultivators.filter(c => c.realm === 1).length;
  const nascentSurvive = g2.state.cultivators.filter(c => c.realm === 4).length;
  assert.ok(nascentSurvive > qiSurvive + 15, `高境界应更少陨落：练气存活 ${qiSurvive} / 元婴存活 ${nascentSurvive}`);
  for (const c of g2.state.cultivators) {
    assert.equal(c.infected, true);
    assert.equal(c.progress, 123, '染疫未陨落者修行不应增长');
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
