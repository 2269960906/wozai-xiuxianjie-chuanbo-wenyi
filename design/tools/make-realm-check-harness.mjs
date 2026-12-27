// 两界运行态美术验收：推进出 抉择 / 天庭 / 地府 存档，生成注入页供无头 Chrome 截图
// 用法：node design/tools/make-realm-check-harness.mjs
//   然后对每个 _shot_*.html 用 chrome --headless=new --screenshot 截图（见脚本尾部打印的命令清单）
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '../../wozai-xiuxianjie-chuanbo-wenyi');
const Engine = require(join(gameDir, 'src/engine.js'));
const { BUILD_ORDER } = await import(pathToFileURL(join(gameDir, 'tools/balance-sim.mjs')).href);

function buyRound(game) {
  for (const id of BUILD_ORDER) {
    if (game.canBuyUpgrade(id).ok) game.buyUpgrade(id);
  }
}

function runTo(game, pred, maxDays) {
  let n = 0;
  while (game.state.status === 'playing' && n < maxDays) {
    game.tick();
    n++;
    game.state.boonOffer = null; // 截图局不吃机缘弹层
    if (game.state.status !== 'playing' || game.state.phase === 'choice') continue;
    buyRound(game);
    if (pred && pred(game)) break;
  }
  return n;
}

let CHOICE_SEED = null;
function choiceGame() {
  if (CHOICE_SEED === null) {
    for (let i = 0; i < 30; i++) {
      const seed = 51127 + i * 7919;
      const g = Engine.createGame({ seed, difficulty: 'easy' });
      g.start('qinglan');
      runTo(g, (x) => x.state.phase === 'choice', 900);
      if (g.state.phase === 'choice') { CHOICE_SEED = seed; return g; }
    }
    throw new Error('30 个种子均未停在抉择态');
  }
  const g = Engine.createGame({ seed: CHOICE_SEED, difficulty: 'easy' });
  g.start('qinglan');
  runTo(g, (x) => x.state.phase === 'choice', 900);
  if (g.state.phase !== 'choice') throw new Error('同种子未复现抉择态，seed=' + CHOICE_SEED);
  return g;
}

// ---- 1) 三界抉择页（默认 + 天庭聚焦 + 地府聚焦）----
const gChoice = choiceGame();
const choiceSave = JSON.stringify(gChoice.exportSave());

// ---- 2) 天庭局：入局再推 60 日，等出现染疫宫阙 ----
const gHeaven = choiceGame();
gHeaven.chooseRealm('heaven');
runTo(gHeaven, (x) => {
  const info = x.getRealmInfo();
  return info && info.palaces.some(p => p.I > 0.5) && info.gates.some(Boolean);
}, 120);
gHeaven.state.boonOffer = null;
const heavenSave = JSON.stringify(gHeaven.exportSave());
console.log('heaven day', gHeaven.state.day, 'gates', JSON.stringify(gHeaven.getRealmInfo().gates));

// ---- 3) 地府局：入局再推，等十殿有染疫、莲花池有进度 ----
const gUnder = choiceGame();
gUnder.chooseRealm('underworld');
runTo(gUnder, (x) => {
  const info = x.getRealmInfo();
  return info && info.yanwangEverCount >= 2 && info.lotus >= 5;
}, 260);
gUnder.state.boonOffer = null;
const underSave = JSON.stringify(gUnder.exportSave());
console.log('underworld day', gUnder.state.day, 'yanwang', gUnder.getRealmInfo().yanwangEverCount, 'lotus', gUnder.getRealmInfo().lotus.toFixed(1));

// ---- 注入页拼装 ----
const html = readFileSync(join(gameDir, 'index.html'), 'utf8');
const SCRIPT_ANCHOR = '  <script src="src/data.js"></script>';
if (!html.includes(SCRIPT_ANCHOR)) throw new Error('找不到脚本锚点');

function build(name, save, tail) {
  let out = html;
  out = out.replace(SCRIPT_ANCHOR, `<script>localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(save)});</script>\n` + SCRIPT_ANCHOR);
  out = out.replace('</body>', tail + '\n</body>');
  writeFileSync(join(gameDir, name), out, 'utf8');
  console.log('written:', name);
}

const openFront = `
    var g = document.querySelector('.gate'); if (g) g.hidden = true;
    var m = document.querySelector('.menu-layer'); if (m) m.hidden = true;`;

// 无头截图里合成器过渡不随虚拟时间走完，注入页关掉相机/底图过渡直接定格终态
function tail(script) {
  return `<style>.realm-cam,.realm-peek-map,.realm-mortal-map{transition:none!important}</style>
<script>
window.addEventListener('load', function(){
  setTimeout(function(){${openFront}
    setTimeout(function(){${script}
    }, 500);
  }, 250);
});
</script>`;
}

build('_shot_choice.html', choiceSave, tail(''));
build('_shot_choice_heaven.html', choiceSave, tail(`
      var layer = document.getElementById('realmLayer');
      if (layer) layer.dataset.focus = 'heaven';`));
build('_shot_choice_under.html', choiceSave, tail(`
      var layer = document.getElementById('realmLayer');
      if (layer) layer.dataset.focus = 'underworld';`));
build('_shot_heaven_map.html', heavenSave, tail(''));
build('_shot_heaven_roster.html', heavenSave, tail(`
      var b = document.getElementById('openCultivators'); if (b) b.click();`));
build('_shot_under_map.html', underSave, tail(''));
build('_shot_under_roster.html', underSave, tail(`
      var b = document.getElementById('openCultivators'); if (b) b.click();`));

console.log('截图命令（在 wozai-xiuxianjie-chuanbo-wenyi 目录，1366×900，virtual-time 让定时与过渡走完）：');
console.log('"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --hide-scrollbars --window-size=1366,900 --virtual-time-budget=6000 --screenshot="<abs out.png>" "file://<abs _shot_*.html>"');
