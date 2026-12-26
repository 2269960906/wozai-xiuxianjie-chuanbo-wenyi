// 换肤回归用：生成带真实存档的临时注入页（机缘三选一 / 近终局→结局弹层 / 化神异象 / 商店占位）
// 用法：node design/tools/make-skin-check-harness.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '../../wozai-xiuxianjie-chuanbo-wenyi');
const Engine = require(join(gameDir, 'src/engine.js'));
const Upgrades = require(join(gameDir, 'src/upgrades.js'));

function buyWhatWeCan(game) {
  for (const u of Upgrades.UPGRADES) {
    if (game.canBuyUpgrade(u.id)) { game.buyUpgrade(u.id); return true; }
  }
  return false;
}

// ---- 机缘存档：推进到出现 boonOffer ----
const gBoon = Engine.createGame({ seed: 42101, difficulty: 'easy' });
gBoon.start('qinglan');
let boonDays = 0;
while (!gBoon.state.boonOffer && gBoon.state.status === 'playing' && boonDays < 600) {
  buyWhatWeCan(gBoon);
  gBoon.tick();
  boonDays++;
}
if (!gBoon.state.boonOffer) throw new Error('未触发机缘，day=' + boonDays);
const boonSave = JSON.stringify(gBoon.exportSave());
console.log('boon offer at day', boonDays, JSON.stringify(gBoon.state.boonOffer).slice(0, 200));

// ---- 近终局存档：死亡比逼近 25% 胜利线 ----
const gEnd = Engine.createGame({ seed: 77001, difficulty: 'easy' });
gEnd.start('qinglan');
let endDays = 0;
let deathRatio = 0;
while (gEnd.state.status === 'playing' && endDays < 1000) {
  buyWhatWeCan(gEnd);
  gEnd.tick();
  endDays++;
  let sumD = 0, pop = 0;
  for (const r of gEnd.state.regions) { sumD += r.D; pop += r.pop; }
  deathRatio = sumD / pop;
  const allInfected = gEnd.state.regions.every(r => r.infectedEver);
  if (allInfected && deathRatio >= 0.245) break;
  if (gEnd.state.cureProgress >= 97) break;
}
console.log('near-end at day', endDays, 'deathRatio', deathRatio.toFixed(4), 'cure', gEnd.state.cureProgress.toFixed(1), 'status', gEnd.state.status);
gEnd.state.boonOffer = null; // 清掉待择机缘，避免恢复后阻塞推进
const endSave = JSON.stringify(gEnd.exportSave());

// ---- 注入页拼装 ----
const html = readFileSync(join(gameDir, 'index.html'), 'utf8');
const SCRIPT_ANCHOR = '  <script src="src/data.js"></script>';
if (!html.includes(SCRIPT_ANCHOR)) throw new Error('找不到脚本锚点');

function build(name, prelude, tail) {
  let out = html;
  if (prelude) out = out.replace(SCRIPT_ANCHOR, prelude + '\n' + SCRIPT_ANCHOR);
  if (tail) out = out.replace('</body>', tail + '\n</body>');
  writeFileSync(join(gameDir, name), out, 'utf8');
  console.log('written:', name);
}

const setBoon = `<script>localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(boonSave)});</script>`;
const setEnd = `<script>localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(endSave)});</script>`;

const hideFront = `<script>
window.addEventListener('load', function(){
  setTimeout(function(){
    var g = document.querySelector('.gate'); if (g) g.hidden = true;
    var m = document.querySelector('.menu-layer'); if (m) m.hidden = true;
  }, 200);
});
</script>`;

// 机缘层：恢复存档后 main.js 自动 showBoonOffer，只需掀开标题/菜单层
build('_shot_boon.html', setBoon, hideFront);

// 结局层：恢复后点 3× 推进到终局
build('_shot_end.html', setEnd, `<script>
window.addEventListener('load', function(){
  setTimeout(function(){
    var g = document.querySelector('.gate'); if (g) g.hidden = true;
    var m = document.querySelector('.menu-layer'); if (m) m.hidden = true;
    setTimeout(function(){
      var b = document.querySelector('#speedBox [data-speed="3"]');
      if (b) b.click();
    }, 200);
  }, 200);
});
</script>`);

// 化神异象层：静态显形（皮肤检查，非真实触发）
build('_shot_omen.html', null, `<script>
window.addEventListener('load', function(){
  setTimeout(function(){
    var g = document.querySelector('.gate'); if (g) g.hidden = true;
    var m = document.querySelector('.menu-layer'); if (m) m.hidden = true;
    var el = document.getElementById('omenLayer');
    document.getElementById('omenRegion').textContent = '（青岚州）';
    el.hidden = false;
    el.classList.add('show', 'static');
  }, 300);
});
</script>`);

// 商店占位弹窗：标题页 → 主菜单 → 商店
build('_shot_shop.html', null, `<script>
window.addEventListener('load', function(){
  setTimeout(function(){
    var g = document.querySelector('.gate'); if (g && !g.hidden) g.click();
    setTimeout(function(){
      var btns = Array.prototype.slice.call(document.querySelectorAll('.menu-btn'));
      var shop = btns.find(function(b){ return b.textContent.replace(/\\s/g,'') === '商店'; });
      if (shop) shop.click();
    }, 200);
  }, 300);
});
</script>`);
