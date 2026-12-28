// UI 改版截图 harness：生成 6 个场景（标题 / 感染地图 / HUD+事件卡 / 技能树 / 机缘 / 异象）的临时注入页与 375px 窄屏包装页
// 用法：node design/tools/make-ui-revamp-harness.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '../../wozai-xiuxianjie-chuanbo-wenyi');
const Engine = require(join(gameDir, 'src/engine.js'));
const Upgrades = require(join(gameDir, 'src/upgrades.js'));

function buyWhatWeCan(g) {
  for (const u of Upgrades.UPGRADES) {
    if (g.canBuyUpgrade(u.id)) {
      const r = g.buyUpgrade(u.id);
      if (r && r.ok) return true;
    }
  }
  return false;
}

// ---- 主线模拟：normal / seed 42101 / qinglan，遇机缘择第一项 ----
const g = Engine.createGame({ seed: 42101, difficulty: 'normal' });
g.start('qinglan');
const saves = {};
const tierOf = ratio => (ratio < 0.002 ? 1 : ratio < 0.02 ? 2 : ratio < 0.12 ? 3 : 4);
let prevInf = new Set();
for (let d = 0; d < 500; d++) {
  if (g.state.day > 158) break;
  buyWhatWeCan(g);
  if (g.state.boonOffer) {
    const opt = g.state.boonOffer.options && g.state.boonOffer.options[0];
    if (opt) g.chooseBoon(0);
    else g.waiveBoon();
    continue;
  }
  if (g.state.status !== 'playing' || g.state.phase !== 'mortal') break;
  const day = g.state.day;
  const pre = g.exportSave();
  const curInf = new Set(g.state.regions.filter(r => r.I > 0).map(r => r.id));
  // 地图存档：次日将新增感染地区、且当前已覆盖 4 档（退而求其次 3 档）
  if (day >= 70 && day <= 160 && !saves.map) {
    const inf = g.state.regions.filter(r => r.I > 0);
    const tiers = new Set(inf.map(r => tierOf(r.I / r.pop)));
    if (tiers.size >= 4 && inf.length >= 6) {
      saves.mapCandidate = { day, pre, curInf: [...curInf], tiers: [...tiers].sort() };
    } else if (tiers.size >= 3 && inf.length >= 6 && !saves.mapFallback) {
      saves.mapFallback = { day, pre, curInf: [...curInf], tiers: [...tiers].sort() };
    }
  }
  const logBefore = g.state.eventLog.length;
  g.tick();
  const newInf = [...new Set(g.state.regions.filter(r => r.I > 0).map(r => r.id))].filter(id => !curInf.has(id));
  if (saves.mapCandidate && !saves.map && newInf.length >= 1) {
    saves.map = { day, pre: saves.mapCandidate.pre, newInf, tiers: saves.mapCandidate.tiers };
    delete saves.mapCandidate;
  }
  if (!saves.hud && g.state.eventLog.length > logBefore && g.state.day >= 125) {
    const st = g.state;
    saves.hud = { day, pre, event: st.eventLog[st.eventLog.length - 1], infected: st.regions.reduce((s, r) => s + r.I, 0), dead: st.regions.reduce((s, r) => s + r.D, 0), cure: st.cureProgress };
  }
  if (g.state.day >= 140 && !saves.tree) saves.tree = { day: g.state.day, pre: g.exportSave(), upg: Object.keys(g.state.upgrades).length, dna: g.state.dna };
  prevInf = new Set(g.state.regions.filter(r => r.I > 0).map(r => r.id));
}
if (!saves.map) saves.map = saves.mapFallback;
if (!saves.map || !saves.hud || !saves.tree) throw new Error('主线场景存档缺失: ' + Object.keys(saves).join(','));
for (const k of ['map', 'hud', 'tree']) {
  const s = saves[k];
  const st = s.pre.state || s.pre;
  const inf = (st.regions || []).filter(r => r.I > 0).length;
  console.log(k, 'day', s.day, 'infected', inf, 'dna', st.dna != null ? Math.round(st.dna) : '?', 'upg', st.upgrades ? Object.keys(st.upgrades).length : '?', s.newInf ? 'newInf=' + s.newInf.join(',') + ' tiers=' + s.tiers.join('') : '', s.event ? 'event=' + s.event.id + ' I=' + Math.round(s.infected) + ' D=' + Math.round(s.dead) + ' cure=' + s.cure.toFixed(1) : '');
}

// ---- 机缘存档：easy / seed 42101 推进到首次 boonOffer ----
const gBoon = Engine.createGame({ seed: 42101, difficulty: 'easy' });
gBoon.start('qinglan');
let boonDays = 0;
while (!gBoon.state.boonOffer && gBoon.state.status === 'playing' && boonDays < 600) {
  buyWhatWeCan(gBoon);
  gBoon.tick();
  boonDays++;
}
if (!gBoon.state.boonOffer) throw new Error('未触发机缘');
const boonSave = JSON.stringify(gBoon.exportSave());
console.log('boon offer at day', boonDays);

// ---- 注入页拼装 ----
const html = readFileSync(join(gameDir, 'index.html'), 'utf8');
const SCRIPT_ANCHOR = '  <script src="src/data.js"></script>';
const HEAD_ANCHOR = '</head>';
if (!html.includes(SCRIPT_ANCHOR)) throw new Error('找不到脚本锚点');
if (!html.includes(HEAD_ANCHOR)) throw new Error('找不到 head 锚点');

const FREEZE = `<style id="shot-freeze">
*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; }
</style>`;

function build(name, { prelude = '', tail = '', freeze = true } = {}) {
  let out = html;
  if (freeze) out = out.replace(HEAD_ANCHOR, FREEZE + '\n' + HEAD_ANCHOR);
  if (prelude) out = out.replace(SCRIPT_ANCHOR, prelude + '\n' + SCRIPT_ANCHOR);
  if (tail) out = out.replace('</body>', tail + '\n</body>');
  writeFileSync(join(gameDir, name), out, 'utf8');
  console.log('written:', name);
}

const savePrelude = save => `<script>localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(JSON.stringify(save))});</script>`;

const hideFront = `
function hideFront() {
  var g = document.querySelector('.gate'); if (g) g.hidden = true;
  var layers = document.querySelectorAll('.menu-layer');
  for (var i = 0; i < layers.length; i++) layers[i].hidden = true;
}`;

// 1) 标题页（直接 index.html 即可，不注入）
// 2) 地图：1× 运行，次日新增感染触发扩散脉冲；另加悬停节点高亮航线
const mapHover = process.env.UI_MAP_HOVER === '1';
build('_ui_map.html', {
  prelude: savePrelude(saves.map.pre),
  tail: `<script>
${hideFront}
window.addEventListener('load', function () {
  setTimeout(function () {
    hideFront();
    var sp = document.querySelector('#speedBox [data-speed="1"]');
    if (sp) sp.click();
    ${mapHover ? `
    setTimeout(function () {
      var reg = WorldData.byId['luoyan'];
      var cv = document.getElementById('map');
      var rect = cv.getBoundingClientRect();
      var W = rect.width, H = rect.height;
      var MAP_H = 1000 * 1024 / 1792;
      var sc = Math.min((W - 20) / 1000, (H - 20) / MAP_H);
      var ox = (W - 1000 * sc) / 2, oy = (H - MAP_H * sc) / 2;
      var sx = ox + reg.x * sc, sy = oy + reg.y * sc;
      cv.dispatchEvent(new PointerEvent('pointermove', { clientX: rect.left + sx, clientY: rect.top + sy, bubbles: true, pointerType: 'mouse' }));
    }, 60);` : ''}
  }, 220);
});
</script>`
});

// 3) HUD：3× 运行触发事件卡，截取事件卡 + 主数字区
build('_ui_hud.html', {
  prelude: savePrelude(saves.hud.pre),
  tail: `<script>
${hideFront}
window.addEventListener('load', function () {
  setTimeout(function () {
    hideFront();
    var sp = document.querySelector('#speedBox [data-speed="3"]');
    if (sp) sp.click();
  }, 220);
});
</script>`
});

// 4) 技能树：打开三系进化，选中一个分支节点
build('_ui_tree.html', {
  prelude: savePrelude(saves.tree.pre),
  tail: `<script>
${hideFront}
window.addEventListener('load', function () {
  setTimeout(function () {
    hideFront();
    var btn = document.getElementById('openEvolve');
    if (btn) btn.click();
    setTimeout(function () {
      var node = document.querySelector('.tree-node[data-upgrade="xuanluo"]');
      if (node) node.click();
    }, 120);
  }, 240);
});
</script>`
});

// 5) 机缘弹窗
build('_ui_boon.html', {
  prelude: savePrelude(JSON.parse(boonSave)),
  tail: `<script>
${hideFront}
window.addEventListener('load', function () {
  setTimeout(function () { hideFront(); }, 240);
});
</script>`
});

// 6) 异象页：静态显形（reduce-motion 形态，确定性截图）+ 动态尝试页
const omenTail = `<script>
window.addEventListener('load', function () {
  setTimeout(function () {
    var g = document.querySelector('.gate'); if (g) g.hidden = true;
    var layers = document.querySelectorAll('.menu-layer');
    for (var i = 0; i < layers.length; i++) layers[i].hidden = true;
    var el = document.getElementById('omenLayer');
    el.dataset.realm = '5';
    document.getElementById('omenTitle').innerHTML = '<span class="omen-clause">有修士突破元婴，</span><span class="omen-clause">晋入化神！</span>';
    document.getElementById('omenRegion').textContent = '（青岚州）';
    el.hidden = false;
    el.classList.add('show', 'static');
  }, 260);
});
</script>`;
build('_ui_omen.html', { tail: omenTail });
build('_ui_omen_live.html', {
  freeze: false,
  tail: `<script>
window.addEventListener('load', function () {
  setTimeout(function () {
    var g = document.querySelector('.gate'); if (g) g.hidden = true;
    var layers = document.querySelectorAll('.menu-layer');
    for (var i = 0; i < layers.length; i++) layers[i].hidden = true;
    var el = document.getElementById('omenLayer');
    el.dataset.realm = '5';
    document.getElementById('omenTitle').innerHTML = '<span class="omen-clause">有修士突破元婴，</span><span class="omen-clause">晋入化神！</span>';
    document.getElementById('omenRegion').textContent = '（青岚州）';
    el.hidden = false;
    el.classList.add('show');
  }, 200);
});
</script>`
});

// 7) 375px 窄屏包装页（Chrome headless 最小 512 CSS px，借 iframe 固定 375 宽后裁切）
const scenes = [
  ['title', 'index.html'],
  ['map', '_ui_map.html'],
  ['hud', '_ui_hud.html'],
  ['tree', '_ui_tree.html'],
  ['boon', '_ui_boon.html'],
  ['omen', '_ui_omen.html']
];
for (const [name, src] of scenes) {
  const wrap = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;background:#E5DCC7;overflow:hidden}
iframe{width:375px;height:840px;border:0;display:block}
</style></head><body><iframe src="${src}"></iframe></body></html>`;
  writeFileSync(join(gameDir, `_ui_narrow_${name}.html`), wrap, 'utf8');
}
console.log('written: narrow wrappers');
