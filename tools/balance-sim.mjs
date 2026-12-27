// 平衡模拟：按固定策略 bot 跑多局，统计三档难度结局分布与守恒/死局情况
// 用法：node tools/balance-sim.mjs [每档局数=200] [起始种子=1000] [--json]
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const Engine = require(path.join(here, '../src/engine.js'));
const Data = require(path.join(here, '../src/data.js'));

// bot 购买顺序：先经济/传播/低症状潜伏，再解药反制，最后致死收尾
export const BUILD_ORDER = [
  'shiyuan', 'yijing', 'wuxiang', 'fulu', 'huoxin',
  'zhangqi', 'yidao', 'wuyuan', 'guchong', 'shizhang', 'yiling',
  'hansui', 'lihuo', 'hanba', 'yinyang', 'xuanbing', 'taichu',
  'xuanluo', 'shigu', 'xuesha', 'mengyan', 'yuanpo', 'wensha',
  'xiere', 'yifen', 'danlu', 'fenhun', 'lieyi'
];

export function playGame({ seed, difficulty, start = 'qinglan', order = BUILD_ORDER, buyEvery = 1 }) {
  const game = Engine.createGame({ seed, difficulty });
  game.start(start);
  const state = game.state;
  const knownCults = new Set(state.cultivators);
  let entrants = 0;
  let guard = 0;
  let lastBuyDay = -1;
  while (state.status === 'playing' && state.phase === 'mortal' && guard++ < 1200) {
    game.tick();
    for (const c of state.cultivators) if (!knownCults.has(c)) { knownCults.add(c); entrants++; }
    if (state.status !== 'playing' || state.phase !== 'mortal') break;
    if (state.boonOffer) {
      const picked = game.chooseBoon(0);
      if (!picked.ok) {
        if (!game.stashBoon().ok) game.waiveBoon();
      }
    }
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
  const ending = state.status === 'playing'
    ? (state.phase === 'mortal' ? 'none' : 'dominion')
    : state.ending;
  return {
    seed, difficulty, start,
    status: state.status, ending, day: state.day,
    ever, total: state.regions.length, deadRatio: dead / pop,
    dna: state.dna, entrants, nan, guard
  };
}

function main() {
  const args = process.argv.slice(2);
  const count = Number(args.find(a => /^\d+$/.test(a)) || 200);
  const baseSeed = Number(args.find((a, i) => /^\d+$/.test(a) && i > 0) || 1000);
  const diffs = ['easy', 'normal', 'hard'];
  const starts = ['qinglan', 'liuli', 'beishuang'];
  const report = {};

  for (const difficulty of diffs) {
    const agg = { runs: count, won: 0, ended: 0, nan: 0, stuck: 0, endings: {}, days: [], deadRatios: [], entrants: [], everFull: 0 };
    for (let i = 0; i < count; i++) {
      const start = starts[i % starts.length];
      const r = playGame({ seed: baseSeed + i * 7919, difficulty, start });
      if (r.nan) agg.nan++;
      if (r.guard >= 1200) agg.stuck++;
      if (r.ending !== 'none') agg.ended++;
      if (r.status === 'won' || r.ending === 'dominion') agg.won++;
      agg.endings[r.ending] = (agg.endings[r.ending] || 0) + 1;
      agg.days.push(r.day);
      agg.deadRatios.push(r.deadRatio);
      agg.entrants.push(r.entrants);
      if (r.ever === r.total) agg.everFull++;
    }
    const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
    agg.avgDay = Math.round(avg(agg.days));
    agg.avgDeadRatio = Number(avg(agg.deadRatios).toFixed(3));
    agg.winRate = Number((agg.won / count).toFixed(3));
    agg.avgEntrants = Math.round(avg(agg.entrants));
    agg.minEntrants = Math.min(...agg.entrants);
    agg.maxEntrants = Math.max(...agg.entrants);
    delete agg.days; delete agg.deadRatios; delete agg.entrants;
    report[difficulty] = agg;
  }

  if (args.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`平衡模拟（每档 ${count} 局，种子 ${baseSeed}+i*7919，起点轮换 ${starts.join('/')}）`);
    for (const d of diffs) {
      const a = report[d];
      console.log(`${d.padEnd(6)} 胜率 ${(a.winRate * 100).toFixed(1)}%  结局 ${JSON.stringify(a.endings)}  平均 ${a.avgDay} 天  完整感染 ${a.everFull}/${a.runs}  平均死亡比 ${a.avgDeadRatio}  凡人入道 ${a.avgEntrants}（${a.minEntrants}–${a.maxEntrants}）  NaN=${a.nan}  死循环=${a.stuck}`);
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
