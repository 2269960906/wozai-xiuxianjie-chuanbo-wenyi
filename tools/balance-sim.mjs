// 平衡模拟：按固定策略 bot 跑多局（人界 → 三界抉择 → 天庭/地府），统计三档难度结局分布与守恒/死局情况
// 用法：node tools/balance-sim.mjs [每档每界局数=200] [起始种子=1000] [--json] [--realms heaven,underworld]
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const Engine = require(path.join(here, '../src/engine.js'));
const Data = require(path.join(here, '../src/data.js'));

// bot 购买顺序：尊重网状前置（先根节点与基础能力，再经济/潜伏/解药反制，最后致死收尾）
export const BUILD_ORDER = [
  'yijing', 'shiyuan', 'xiere', 'wuxiang', 'xuanbing', 'fulu', 'huoxin',
  'zhangqi', 'yidao', 'wuyuan', 'guchong', 'shizhang', 'hansui', 'lihuo', 'hanba', 'yiling', 'yinyang', 'taichu',
  'xuanluo', 'shigu', 'xuesha', 'yifen', 'mengyan', 'yuanpo', 'wensha', 'danlu', 'fenhun', 'lieyi'
];

const REALM_PHASES = ['heaven', 'underworld'];
const LOOP_CAP = 3200;

function resolveBoon(game) {
  const picked = game.chooseBoon(0);
  if (!picked.ok) {
    if (!game.stashBoon().ok) game.waiveBoon();
  }
}

export function playGame({ seed, difficulty, start = 'qinglan', order = BUILD_ORDER, buyEvery = 1, realm = 'heaven', meta = null }) {
  const game = Engine.createGame({ seed, difficulty, meta });
  game.start(start);
  const state = game.state;
  const knownCults = new Set(state.cultivators);
  let entrants = 0;
  let guard = 0;
  let lastBuyDay = -1;
  let chosenRealm = null;
  let choiceDay = null;
  while (state.status === 'playing' && guard++ < LOOP_CAP) {
    if (state.phase === 'choice') {
      if (choiceDay === null) choiceDay = state.day;
      if (state.boonOffer) resolveBoon(game);
      if (chosenRealm === null) {
        const pick = typeof realm === 'function' ? realm({ seed, difficulty, start, state }) : realm;
        if (!pick || pick === 'none' || !game.chooseRealm(pick)) break;
        chosenRealm = pick;
      }
      continue;
    }
    if (state.phase !== 'mortal' && !REALM_PHASES.includes(state.phase)) break;
    game.tick();
    for (const c of state.cultivators) if (!knownCults.has(c)) { knownCults.add(c); entrants++; }
    if (state.status !== 'playing' || state.phase === 'choice') continue;
    if (state.boonOffer) resolveBoon(game);
    if (state.day - lastBuyDay >= buyEvery) {
      let bought = false;
      for (const id of order) {
        if (game.canBuyUpgrade(id).ok) {
          game.buyUpgrade(id);
          bought = true;
        }
      }
      if (bought) lastBuyDay = state.day;
    }
  }
  let pop = 0, dead = 0, ever = 0, nan = false;
  for (const r of state.regions) {
    pop += r.pop;
    dead += r.D;
    if (r.infectedEver) ever++;
    for (const k of ['S', 'I', 'R', 'D']) {
      if (!Number.isFinite(r[k]) || r[k] < -1e-6) nan = true;
    }
    if (Math.abs(r.S + r.I + r.R + r.D - r.pop) > 1e-3) nan = true;
  }
  let realmDay = 0, realmRatio = 0, realmProgress = 0, realmPop = 0;
  let realmInfo = null;
  if (state.heaven) {
    const hs = state.heaven;
    realmDay = hs.day;
    realmProgress = hs.purge;
    realmInfo = game.getRealmInfo();
    realmPop = realmInfo.totalPop;
    realmRatio = realmInfo.totalI / realmInfo.totalPop;
    for (const b of Data.HEAVEN_PALACES) {
      const comp = hs.palaces[b.id];
      if (!comp) { nan = true; continue; }
      for (const cls of ['zhen', 'jin', 'daluo']) {
        const c = comp[cls];
        for (const k of ['S', 'I', 'R', 'D']) {
          if (!Number.isFinite(c[k]) || c[k] < -1e-6) nan = true;
        }
        if (Math.abs(c.S + c.I + c.R + c.D - (b[cls] || 0)) > 1e-3) nan = true;
      }
    }
  } else if (state.underworld) {
    const uw = state.underworld;
    realmDay = uw.day;
    realmProgress = uw.lotus;
    realmInfo = game.getRealmInfo();
    realmPop = realmInfo.totalPop;
    realmRatio = realmInfo.totalI / realmInfo.totalPop;
    for (const b of Data.UNDERWORLD_NODES) {
      const comp = uw.nodes[b.id];
      if (!comp) { nan = true; continue; }
      for (const cls of ['yanwang', 'panguan', 'yinchai', 'guizu']) {
        const c = comp[cls];
        for (const k of ['S', 'I', 'R', 'D']) {
          if (!Number.isFinite(c[k]) || c[k] < -1e-6) nan = true;
        }
        if (Math.abs(c.S + c.I + c.R + c.D - (b[cls] || 0)) > 1e-3) nan = true;
      }
    }
  }
  const ending = state.status === 'playing'
    ? (state.phase === 'mortal' ? 'none' : (state.phase === 'choice' ? 'choice' : 'dominion'))
    : state.ending;
  return {
    seed, difficulty, start, realm: chosenRealm,
    status: state.status, ending, day: state.day, phase: state.phase,
    ever, total: state.regions.length, deadRatio: dead / pop,
    dna: state.dna, entrants, nan, guard, stuck: guard >= LOOP_CAP,
    cureStartDay: state.cureStarted ? state.cureStartDay : null,
    choiceDay, everTotal: state.totalInfectedEver, cumRatio: state.totalInfectedEver / pop,
    realmDay, realmRatio, realmProgress, realmPop,
    realmDaosway: state.heaven ? state.heaven.daosway : false,
    yanwangEver: state.underworld ? realmInfo.yanwangEverCount : 0
  };
}

function aggregate(results, count) {
  const agg = { runs: count, won: 0, ended: 0, nan: 0, stuck: 0, endings: {}, days: [], realmDays: [], deadRatios: [], entrants: [], everFull: 0, realmProgress: [], realmRatio: [], daosway: 0, winDays: [], cureStartDays: [], endingDnas: [], choiceDays: [], cumRatios: [] };
  for (const r of results) {
    if (r.nan) agg.nan++;
    if (r.stuck) agg.stuck++;
    if (r.ending !== 'none') agg.ended++;
    if (r.status === 'won') agg.won++;
    agg.endings[r.ending] = (agg.endings[r.ending] || 0) + 1;
    agg.days.push(r.day);
    agg.realmDays.push(r.realmDay);
    agg.deadRatios.push(r.deadRatio);
    agg.entrants.push(r.entrants);
    agg.realmProgress.push(r.realmProgress);
    agg.realmRatio.push(r.realmRatio);
    if (r.realmDaosway) agg.daosway++;
    if (r.ever === r.total) agg.everFull++;
    if (r.status === 'won') agg.winDays.push(r.day);
    if (r.cureStartDay !== null && r.cureStartDay !== undefined) agg.cureStartDays.push(r.cureStartDay);
    agg.endingDnas.push(r.dna);
    if (r.choiceDay !== null && r.choiceDay !== undefined) agg.choiceDays.push(r.choiceDay);
    agg.cumRatios.push(r.cumRatio);
  }
  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const median = arr => { if (!arr.length) return null; const a = arr.slice().sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
  agg.medianWinDay = median(agg.winDays);
  agg.cureStartDayMedian = median(agg.cureStartDays);
  agg.cureStartedRuns = agg.cureStartDays.length;
  agg.endingDnaMedian = median(agg.endingDnas);
  agg.choiceDayMedian = median(agg.choiceDays);
  agg.avgCumRatio = Number(avg(agg.cumRatios).toFixed(3));
  agg.avgDay = Math.round(avg(agg.days));
  agg.avgRealmDay = Math.round(avg(agg.realmDays));
  agg.avgRealmProgress = Number(avg(agg.realmProgress).toFixed(1));
  agg.avgRealmRatio = Number(avg(agg.realmRatio).toFixed(3));
  agg.avgDeadRatio = Number(avg(agg.deadRatios).toFixed(3));
  agg.winRate = Number((agg.won / count).toFixed(3));
  agg.avgEntrants = Math.round(avg(agg.entrants));
  agg.minEntrants = Math.min(...agg.entrants);
  agg.maxEntrants = Math.max(...agg.entrants);
  delete agg.days; delete agg.realmDays; delete agg.deadRatios; delete agg.entrants; delete agg.realmProgress; delete agg.realmRatio; delete agg.winDays; delete agg.cureStartDays; delete agg.endingDnas; delete agg.choiceDays; delete agg.cumRatios;
  return agg;
}

function main() {
  const args = process.argv.slice(2);
  const count = Number(args.find(a => /^\d+$/.test(a)) || 200);
  const baseSeed = Number(args.find((a, i) => /^\d+$/.test(a) && i > 0) || 1000);
  const realmArg = args.find(a => a.startsWith('--realms='));
  const realms = realmArg ? realmArg.slice('--realms='.length).split(',').filter(r => REALM_PHASES.includes(r) || r === 'mortal_end') : REALM_PHASES;
  const diffs = ['easy', 'normal', 'hard'];
  const starts = ['qinglan', 'liuli', 'beishuang'];
  const report = {};

  for (const difficulty of diffs) {
    report[difficulty] = {};
    for (const realm of realms) {
      const results = [];
      for (let i = 0; i < count; i++) {
        const start = starts[i % starts.length];
        results.push(playGame({ seed: baseSeed + i * 7919, difficulty, start, realm }));
      }
      report[difficulty][realm] = aggregate(results, count);
    }
  }

  if (args.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`平衡模拟（每档每界 ${count} 局，种子 ${baseSeed}+i*7919，起点轮换 ${starts.join('/')}，界域 ${realms.join('/')}）`);
    for (const d of diffs) {
      for (const realm of realms) {
        const a = report[d][realm];
        const tag = realm === 'heaven' ? '天庭' : realm === 'underworld' ? '地府' : '人界';
        console.log(`${(d + '·' + tag).padEnd(8)} 胜率 ${(a.winRate * 100).toFixed(1)}%  结局 ${JSON.stringify(a.endings)}  总均 ${a.avgDay} 天  两界 ${a.avgRealmDay} 天  进度 ${a.avgRealmProgress}  感染率 ${a.avgRealmRatio}  动摇/阎王 ${a.daosway}  完整感染 ${a.everFull}/${a.runs}  死亡比 ${a.avgDeadRatio}  累计感染率 ${a.avgCumRatio}  中位胜天 ${a.medianWinDay}  解药启动中位 ${a.cureStartDayMedian}（${a.cureStartedRuns}/${a.runs}）  终局DNA中位 ${a.endingDnaMedian}  抉择中位天 ${a.choiceDayMedian}  凡人入道 ${a.avgEntrants}（${a.minEntrants}–${a.maxEntrants}）  NaN=${a.nan}  死循环=${a.stuck}`);
      }
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
