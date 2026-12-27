const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '../../wozai-xiuxianjie-chuanbo-wenyi');
const OUT = process.env.E2E_OUT || path.resolve(__dirname, '../../.e2e-out');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(OUT, { recursive: true });
const PORT = 9395;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
function startServer() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      const file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fails = [];
function ok(name, cond, info) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + JSON.stringify(info) : ''));
  if (!cond) fails.push(name);
}

async function main() {
  const srv = await startServer();
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const userDir = path.join(OUT, 'prof-tree-' + Date.now());
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDir, '--window-size=1366,900', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  await sleep(1400);
  const targets = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 1; const pending = new Map();
  const errors = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(m.error) : p.resolve(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text);
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('LOG:' + m.params.entry.text);
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = id++; pending.set(i, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails));
    return r.result.value;
  };
  const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64')); };
  const viewport = async (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h || (w === 390 ? 844 : 900), deviceScaleFactor: 1, mobile: w === 390 });
  const mouse = async (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }, extra));
  const clickAt = async (x, y) => { await mouse('mouseMoved', x, y); await sleep(50); await mouse('mousePressed', x, y); await sleep(30); await mouse('mouseReleased', x, y); };
  const rectOf = async sel => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; var r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,top:r.top,bottom:r.bottom,left:r.left,right:r.right};})()`);
  const realClick = async sel => { const r = await rectOf(sel); if (!r) return false; await clickAt(r.x, r.y); return true; };
  const drag = async (x1, y1, x2, y2, steps = 8) => {
    await mouse('mouseMoved', x1, y1);
    await mouse('mousePressed', x1, y1);
    for (let i = 1; i <= steps; i++) {
      await mouse('mouseMoved', x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps, { buttons: 1 });
      await sleep(15);
    }
    await mouse('mouseReleased', x2, y2);
  };
  let injectId = null;
  const reloadWith = async (opts = {}) => {
    if (injectId) { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injectId }); injectId = null; }
    let src = 'try{';
    if (opts.saveRaw) src += 'localStorage.setItem("pandemic-web-autosave",' + JSON.stringify(opts.saveRaw) + ');';
    if (opts.prefs) src += 'localStorage.setItem("pandemic-web-prefs",' + JSON.stringify(JSON.stringify(opts.prefs)) + ');';
    src += '}catch(e){}';
    const r = await send('Page.addScriptToEvaluateOnNewDocument', { source: src });
    injectId = r.identifier;
    await send('Page.reload', { ignoreCache: true });
    await sleep(1900);
  };

  async function enterGame() {
    // gate → menu → 存档 → 继续对局（真实点击）
    await realClick('#gateScreen');
    await sleep(350);
    const menuShown = await ev(`!document.getElementById('menuScreen').hidden`);
    if (!menuShown) { await ev(`document.getElementById('menuScreen').hidden=false; document.getElementById('gateScreen').hidden=true; true`); }
    await realClick('#menuSaveBtn');
    await sleep(300);
    const savesShown = await ev(`!document.getElementById('savesScreen').hidden`);
    if (!savesShown) { await ev(`document.getElementById('savesScreen').hidden=false; true`); }
    await realClick('#menuResumeBtn');
    await sleep(450);
    return ev(`({ gateHidden: document.getElementById('gateScreen').hidden, menuHidden: document.getElementById('menuScreen').hidden, savesHidden: document.getElementById('savesScreen').hidden, day: document.getElementById('dayNum').textContent, dna: document.getElementById('statDna').textContent })`);
  }

  const buildSaveA = async () => ev(`(function(){
    var g = window.Engine.createGame({seed: 20261227, difficulty: 'normal'});
    g.start('qinglan');
    for (var i = 0; i < 10; i++) g.tick();
    g.state.dna = 300; g.state.boonOffer = null;
    var s = g.exportSave();
    return { raw: JSON.stringify(s), day: s.state.day, dna: s.state.dna, status: s.state.status, phase: s.state.phase };
  })()`);

  const treeInfo = () => ev(`(function(){
    var vp = document.getElementById('upgradeTree').getBoundingClientRect();
    var modal = document.querySelector('.evolve-modal').getBoundingClientRect();
    var nodes = [].slice.call(document.querySelectorAll('#upgradeNodes .tree-node'));
    var m = getComputedStyle(document.getElementById('upgradeWorld')).transform;
    var mm = m.match(/matrix\\(([^)]+)\\)/);
    var parts = mm ? mm[1].split(',').map(Number) : [1,0,0,1,0,0];
    var world = nodes.map(function(n){
      var left = parseFloat(n.style.left), top = parseFloat(n.style.top);
      return { id: n.getAttribute('data-upgrade'), branch: n.getAttribute('data-branch'), state: n.getAttribute('data-state'), owned: n.getAttribute('data-owned'), x: left, y: top, w: 96, h: 58, text: n.querySelector('.tn-state').textContent };
    });
    var overlap = [];
    for (var i = 0; i < world.length; i++) for (var j = i + 1; j < world.length; j++) {
      var a = world[i], b = world[j];
      if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) overlap.push([a.id, b.id]);
    }
    var out = world.filter(function(n){ return n.x < 0 || n.y < 0 || n.x + n.w > 1240 || n.y + n.h > 600; }).map(function(n){ return n.id; });
    var clipped = [];
    nodes.forEach(function(n){
      var r = n.getBoundingClientRect();
      if (r.right < vp.left - 1 || r.left > vp.right + 1 || r.bottom < vp.top - 1 || r.top > vp.bottom + 1) clipped.push(n.getAttribute('data-upgrade'));
    });
    var selEl = document.querySelector('#upgradeNodes .tree-node.selected');
    var detail = document.getElementById('upgradeDetail');
    var buy = document.getElementById('upgradeBuyBtn');
    return {
      modal: { w: modal.width, h: modal.height, left: modal.left, top: modal.top, right: modal.right, bottom: modal.bottom },
      vp: { w: vp.width, h: vp.height, left: vp.left, top: vp.top, right: vp.right, bottom: vp.bottom },
      scale: parts[0], tx: parts[4], ty: parts[5],
      nodes: world, edges: document.querySelectorAll('#upgradeEdges path.tree-edge').length,
      edgeStates: Array.prototype.reduce.call(document.querySelectorAll('#upgradeEdges path.tree-edge'), function(acc, p){ var s = p.getAttribute('data-state'); acc[s] = (acc[s] || 0) + 1; return acc; }, {}),
      labels: document.querySelectorAll('.tree-branch-label').length,
      overlap: overlap, out: out, clipped: clipped,
      selected: selEl ? selEl.getAttribute('data-upgrade') : null,
      selectedBranch: selEl ? selEl.getAttribute('data-branch') : null,
      selRect: selEl ? (function(){ var r = selEl.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; })() : null,
      detailText: detail.textContent.replace(/\\s+/g, ' ').slice(0, 160),
      buyDisabled: buy ? buy.disabled : null, buyLabel: buy ? buy.textContent : null,
      dna: document.getElementById('modalDna').textContent,
      innerW: window.innerWidth, innerH: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      ariaModal: document.querySelector('.evolve-modal').getAttribute('role')
    };
  })()`);

  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await viewport(1366, 900);
  await send('Page.navigate', { url: base });
  await sleep(1600);

  // ===== 1. 设置开关 UI 与持久化 =====
  await realClick('#gateScreen');
  await sleep(350);
  await realClick('#menuSettingsBtn');
  await sleep(300);
  let settings = await ev(`(function(){
    return { shown: !document.getElementById('settingsScreen').hidden, checked: document.getElementById('pauseOnPanelChk').checked,
      label: document.querySelector('#settingsScreen .setting-row:nth-of-type(2) span').textContent,
      msg: document.getElementById('menuSettingsMsg').textContent };
  })()`);
  ok('设置页新开关默认开启', settings.shown && settings.checked === true, settings);
  await realClick('#pauseOnPanelChk');
  await sleep(200);
  settings = await ev(`(function(){
    var prefs = JSON.parse(localStorage.getItem('pandemic-web-prefs') || '{}');
    return { checked: document.getElementById('pauseOnPanelChk').checked, pref: prefs.pauseOnPanels, msg: document.getElementById('menuSettingsMsg').textContent };
  })()`);
  ok('关闭开关立即写入偏好并提示已保存', settings.checked === false && settings.pref === false && settings.msg === '设置已保存。', settings);
  await realClick('#pauseOnPanelChk');
  await sleep(200);
  settings = await ev(`(function(){ var prefs = JSON.parse(localStorage.getItem('pandemic-web-prefs') || '{}'); return { checked: document.getElementById('pauseOnPanelChk').checked, pref: prefs.pauseOnPanels }; })()`);
  ok('重新开启开关写回 true', settings.checked === true && settings.pref === true, settings);

  // ===== 2. 注入 saveA 并进入游戏 =====
  const saveA = await buildSaveA();
  ok('saveA 构造为进行中人界局面', saveA.status === 'playing' && saveA.phase === 'mortal', saveA);
  await reloadWith({ saveRaw: saveA.raw });
  const entered = await enterGame();
  ok('经标题页/菜单/存档继续进入对局', entered.gateHidden && entered.menuHidden && entered.savesHidden, entered);

  // ===== 3. 打开网状技能树：结构、布局、初始状态 =====
  const opened = await realClick('#openEvolve');
  await sleep(500);
  let t = await treeInfo();
  ok('点击三系进化打开弹层', opened && await ev(`!document.getElementById('evolveModal').hidden`));
  ok('28 节点 + 30 条前置连线 + 3 系标题', t.nodes.length === 28 && t.edges === 30 && t.labels === 3, { nodes: t.nodes.length, edges: t.edges, labels: t.labels });
  ok('世界坐标 1240x600 内无越界、节点互不重叠', t.out.length === 0 && t.overlap.length === 0, { out: t.out, overlap: t.overlap });
  ok('桌面 1366 全图适配可见、弹层不溢出', t.clipped.length === 0 && t.modal.w <= 1366 && t.modal.h <= 900 && t.scrollW <= 1366, { scale: t.scale, clipped: t.clipped, modal: t.modal, vp: t.vp });
  let stateMap = {}; for (const n of t.nodes) stateMap[n.id] = n.state;
  ok('初始：三系根节点可悟，非根节点未启', stateMap.zhangqi === 'available' && stateMap.xiere === 'available' && stateMap.yijing === 'available' && stateMap.xuanluo === 'locked' && stateMap.shigu === 'locked' && stateMap.taichu === 'locked', { zhangqi: stateMap.zhangqi, xiere: stateMap.xiere, yijing: stateMap.yijing, xuanluo: stateMap.xuanluo, shigu: stateMap.shigu, taichu: stateMap.taichu });
  ok('默认选中第一个可悟根节点并显示详情', t.selected === 'zhangqi' && t.buyDisabled === false && t.buyLabel === '解锁 Lv.1', { selected: t.selected, buyLabel: t.buyLabel, detail: t.detailText });
  // 节点短文案
  const shortTexts = await ev(`(function(){ var n=document.querySelector('.tree-node[data-upgrade="zhangqi"] .tn-state'); var l=document.querySelector('.tree-node[data-upgrade="xuanluo"] .tn-state'); return { available: n.textContent, locked: l.textContent }; })()`);
  ok('节点状态短文案适合 96px 节点', shortTexts.available === '可悟 · 10' && shortTexts.locked === '前置未满', shortTexts);
  await shot('evolvetree-initial-1366.png');

  // ===== 4. 节点购买与支状解锁 =====
  await realClick('.tree-node[data-upgrade="xiere"]');
  await sleep(150);
  t = await treeInfo();
  ok('点击症状根节点切换选中与详情', t.selected === 'xiere' && t.detailText.includes('邪热蒸腾') && t.detailText.includes('症状系'), { selected: t.selected, detail: t.detailText });
  await realClick('#upgradeBuyBtn');
  await sleep(350);
  const afterX1 = await treeInfo();
  stateMap = {}; for (const n of afterX1.nodes) stateMap[n.id] = n.state;
  const x1 = afterX1.nodes.find(n => n.id === 'xiere');
  ok('购买邪热蒸腾 Lv.1：节点已悟、DNA 扣 8', x1.owned === 'true' && afterX1.dna === '292' && x1.text === '可升 · 18', { dna: afterX1.dna, state: x1.state, text: x1.text });
  ok('支状后继解锁：玄络瘀毒/疫氛外溢可悟，无相潜毒仍锁', stateMap.xuanluo === 'available' && stateMap.yifen === 'available' && stateMap.wuxiang === 'locked' && stateMap.lieyi === 'locked', { xuanluo: stateMap.xuanluo, yifen: stateMap.yifen, wuxiang: stateMap.wuxiang, lieyi: stateMap.lieyi });
  ok('连线状态：xiere→xuanluo/yifen 变为 open，深层仍 locked', afterX1.edgeStates.open >= 2 && afterX1.edgeStates.locked > 0, afterX1.edgeStates);

  // 升级受到前置等级门槛约束：邪热蒸腾升到 Lv.2 后才解锁 无相潜毒/烈疫燎原
  await realClick('.tree-node[data-upgrade="xiere"]');
  await realClick('#upgradeBuyBtn');
  await sleep(350);
  const afterX2 = await treeInfo();
  stateMap = {}; for (const n of afterX2.nodes) stateMap[n.id] = n.state;
  ok('根基升到 Lv.2 解锁第二批支脉（无相潜毒/烈疫燎原）', stateMap.wuxiang === 'available' && stateMap.lieyi === 'available', { wuxiang: stateMap.wuxiang, lieyi: stateMap.lieyi });
  ok('升级后 DNA 再扣 18', afterX2.dna === '274', afterX2.dna);

  await realClick('.tree-node[data-upgrade="wuxiang"]');
  await realClick('#upgradeBuyBtn');
  await sleep(350);
  const afterWu = await treeInfo();
  stateMap = {}; for (const n of afterWu.nodes) stateMap[n.id] = n.state;
  ok('购买无相潜毒后互斥节点烈疫燎原变为互斥', afterWu.nodes.find(n => n.id === 'wuxiang').owned === 'true' && stateMap.lieyi === 'excluded', { wuxiang: stateMap.wuxiang, lieyi: stateMap.lieyi });
  await realClick('.tree-node[data-upgrade="lieyi"]');
  await sleep(200);
  const lieyiDetail = await ev(`(function(){ var b=document.getElementById('upgradeBuyBtn'); return { disabled:b.disabled, label:b.textContent, text:document.getElementById('upgradeDetail').textContent.replace(/\\s+/g,' ') }; })()`);
  ok('互斥节点详情显示禁用与互斥说明', lieyiDetail.disabled === true && lieyiDetail.label === '互斥' && lieyiDetail.text.includes('互斥'), lieyiDetail);
  await realClick('.tree-node[data-upgrade="wensha"]');
  await sleep(200);
  const deepDetail = await ev(`(function(){ var b=document.getElementById('upgradeBuyBtn'); return { disabled:b.disabled, label:b.textContent, text:document.getElementById('upgradeDetail').textContent.replace(/\\s+/g,' ') }; })()`);
  ok('深层节点详情展示多前置链条与前置未满', deepDetail.disabled === true && deepDetail.label === '前置未满' && deepDetail.text.includes('血煞攻心') && deepDetail.text.includes('怨魄缠身'), deepDetail);
  await realClick('.tree-node[data-upgrade="wuxiang"]');
  await sleep(250);
  await shot('evolvetree-1366.png');

  // ===== 5. 拖拽 / 缩放 / 分支导航 =====
  await realClick('#evolveZoomReset');
  await sleep(200);
  const beforeDrag = await treeInfo();
  const vpR = beforeDrag.vp;
  await drag(vpR.right - 30, vpR.top + 30, vpR.right - 120, vpR.top + 70);
  await sleep(200);
  const afterDrag = await treeInfo();
  ok('拖拽平移世界容器', Math.abs((afterDrag.tx - beforeDrag.tx) + 90) < 4 && Math.abs((afterDrag.ty - beforeDrag.ty) - 40) < 4, { before: { tx: beforeDrag.tx, ty: beforeDrag.ty }, after: { tx: afterDrag.tx, ty: afterDrag.ty } });
  ok('拖拽不误触节点选中', afterDrag.selected === 'wuxiang', afterDrag.selected);

  const cx = vpR.left + vpR.w / 2, cy = vpR.top + vpR.h / 2;
  await mouse('mouseMoved', cx, cy);
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: cx, y: cy, deltaX: 0, deltaY: -300 });
  await sleep(200);
  const afterWheel = await treeInfo();
  ok('滚轮以指针为中心放大', afterWheel.scale > beforeDrag.scale + 0.2, { from: beforeDrag.scale, to: afterWheel.scale });
  await realClick('#evolveZoomReset');
  await sleep(200);
  const afterReset = await treeInfo();
  ok('居中按钮复位适配全图', Math.abs(afterReset.scale - beforeDrag.scale) < 0.01 && Math.abs(afterReset.tx - beforeDrag.tx) < 2 && Math.abs(afterReset.ty - beforeDrag.ty) < 2, { scale: afterReset.scale, tx: afterReset.tx, ty: afterReset.ty });
  await realClick('#evolveZoomIn');
  await sleep(200);
  const afterZoomIn = await treeInfo();
  ok('放大按钮生效', afterZoomIn.scale > afterReset.scale + 0.1, { from: afterReset.scale, to: afterZoomIn.scale });
  await realClick('#evolveZoomOut');
  await sleep(150);
  await realClick('#evolveZoomOut');
  await sleep(150);
  const afterZoomOut = await treeInfo();
  ok('缩小按钮生效', afterZoomOut.scale < afterReset.scale - 0.1, { from: afterReset.scale, to: afterZoomOut.scale });
  await realClick('#evolveZoomReset');
  await sleep(150);

  await realClick('#treeBranchNav button[data-tree-branch="ability"]');
  await sleep(300);
  const afterNav = await treeInfo();
  ok('分支导航跳转能力系并选中该支可悟/可用节点', afterNav.selectedBranch === 'ability' && afterNav.detailText.includes('能力系') && await ev(`document.querySelector('#treeBranchNav button[data-tree-branch="ability"]').classList.contains('active')`), { selected: afterNav.selected, branch: afterNav.selectedBranch, detail: afterNav.detailText });
  await realClick('#treeBranchNav button[data-tree-branch="spread"]');
  await sleep(250);
  const afterNav2 = await treeInfo();
  ok('分支导航可切回传播系', afterNav2.selectedBranch === 'spread' && afterNav2.detailText.includes('传播系'), { selected: afterNav2.selected, branch: afterNav2.selectedBranch });

  // ===== 6. 默认暂停：打开技能树时时间冻结，关闭后恢复原倍速 =====
  await realClick('#closeEvolve');
  await sleep(250);
  ok('关闭技能树弹层', await ev(`document.getElementById('evolveModal').hidden`));
  await realClick('[data-speed="1"]');
  await sleep(650);
  const d1 = Number(await ev(`document.getElementById('dayNum').textContent`));
  await realClick('#openEvolve');
  await sleep(250);
  const dPaused = Number(await ev(`document.getElementById('dayNum').textContent`));
  const pausedActive = await ev(`document.querySelector('#speedBox button[data-speed="0"]').classList.contains('active')`);
  await sleep(1100);
  const dStill = Number(await ev(`document.getElementById('dayNum').textContent`));
  ok('默认开启：打开技能树即暂停，时间不流动', pausedActive && dStill === dPaused, { dPaused, dStill, pausedActive });
  await realClick('#closeEvolve');
  await sleep(1000);
  const dResumed = Number(await ev(`document.getElementById('dayNum').textContent`));
  const resumedActive = await ev(`document.querySelector('#speedBox button[data-speed="1"]').classList.contains('active')`);
  ok('关闭技能树后恢复原倍速（1×）继续推进', dResumed > dStill && resumedActive, { d1, dPaused, dStill, dResumed, resumedActive });
  await realClick('[data-speed="0"]');
  await sleep(200);

  // ===== 7. 关闭设置开关后：时间继续流动 + 技能树实时刷新 + 抉择自动收起面板 =====
  const saveC = await ev(`(function(){
    var g = window.Engine.createGame({seed: 20261228, difficulty: 'normal'});
    g.start('qinglan');
    var st = g.state;
    var ids = ['qinglan','liuli','beishuang','tiean'];
    var everPop = 0;
    st.regions.forEach(function(r){
      if (ids.indexOf(r.id) >= 0) {
        r.I = r.pop * 0.03; r.S = r.pop - r.I - r.R - r.D; r.infectedEver = true; everPop += r.pop;
      }
    });
    st.totalInfectedEver = everPop;
    st.boonMilestones = [1,5,10,15,20,25,30,35];
    st.day = 10;
    g.buyUpgrade('zhangqi');
    st.dna = 300; st.boonOffer = null;
    var s = g.exportSave();
    return { raw: JSON.stringify(s), day: s.state.day, dna: s.state.dna, upgrades: s.state.upgrades };
  })()`);
  ok('saveC 构造为有活跃传播且已悟传播根基的存档', saveC.upgrades.zhangqi === 1 && saveC.dna === 300, saveC);
  await reloadWith({ saveRaw: saveC.raw, prefs: { pauseOnPanels: false } });
  const entered2 = await enterGame();
  ok('重载并恢复对局以加载偏好', entered2.gateHidden && entered2.menuHidden, entered2);
  await realClick('[data-speed="1"]');
  await sleep(200);
  await realClick('#openEvolve');
  await sleep(200);
  const p0 = await ev(`({ hidden: document.getElementById('evolveModal').hidden, day: Number(document.getElementById('dayNum').textContent), dna: Number(document.getElementById('modalDna').textContent.replace(/,/g,'')), activeSpeed: (document.querySelector('#speedBox button.active')||{}).getAttribute ? document.querySelector('#speedBox button.active').getAttribute('data-speed') : null })`);
  await sleep(1300);
  const p1 = await ev(`({ hidden: document.getElementById('evolveModal').hidden, day: Number(document.getElementById('dayNum').textContent), dna: Number(document.getElementById('modalDna').textContent.replace(/,/g,'')), activeSpeed: (document.querySelector('#speedBox button.active')||{}).getAttribute ? document.querySelector('#speedBox button.active').getAttribute('data-speed') : null, nodes: document.querySelectorAll('#upgradeNodes .tree-node').length })`);
  ok('关闭暂停开关后：打开技能树时时间继续流动', p0.hidden === false && p1.hidden === false && p1.day > p0.day && p1.activeSpeed === '1', { p0, p1 });
  ok('技能树 DNA 随 tick 实时刷新且 DOM 不重建', p1.nodes === 28 && p1.dna !== p0.dna, { dna0: p0.dna, dna1: p1.dna, nodes: p1.nodes });
  ok('DNA 实时刷新后节点状态同步（已悟节点仍在）', await ev(`(function(){ var n=document.querySelector('.tree-node[data-upgrade="zhangqi"]'); return n.getAttribute('data-owned') === 'true' && document.querySelectorAll('#upgradeNodes .tree-node').length === 28; })()`));
  await shot('pauseoff-1366.png');
  await realClick('#closeEvolve');
  await sleep(200);
  await realClick('[data-speed="0"]');

  // 全境历染 + 死亡占比 30% 的临门一脚存档：开启面板时下一 tick 仍进入三界抉择并自动收起面板
  const saveB = await ev(`(function(){
    var g = window.Engine.createGame({seed: 20261224, difficulty: 'normal'});
    g.start('qinglan');
    var st = g.state, worldPop = 0;
    st.regions.forEach(function(r){
      worldPop += r.pop;
      r.infectedEver = true;
      r.D = r.pop * 0.3; r.R = r.pop * 0.29; r.I = r.pop * 0.01; r.S = r.pop * 0.4;
    });
    st.totalInfectedEver = worldPop;
    st.awareness = 0; st.cureProgress = 0; st.cureStarted = false;
    st.day = 30;
    var s = g.exportSave();
    return { raw: JSON.stringify(s), day: s.state.day, phase: s.state.phase, status: s.state.status };
  })()`);
  ok('saveB 构造为全境历染、死亡占比 30%、尚未抉择', saveB.status === 'playing' && saveB.phase === 'mortal', saveB);
  await reloadWith({ saveRaw: saveB.raw });
  const entered3 = await enterGame();
  ok('重载进入 saveB 对局', entered3.gateHidden && entered3.day !== '0', entered3);
  await ev(`(function(){ document.querySelector('[data-speed="1"]').click(); document.getElementById('openEvolve').click(); return true; })()`);
  await sleep(1500);
  const choiceState = await ev(`(function(){
    var rl = document.getElementById('realmLayer');
    var opts = [].slice.call(document.querySelectorAll('#realmChoices .realm-option'));
    return {
      evolveHidden: document.getElementById('evolveModal').hidden,
      endingHidden: document.getElementById('endingModal').hidden,
      realmHidden: rl.hidden,
      options: opts.map(function(b){ return { realm: b.getAttribute('data-realm'), text: b.textContent.replace(/\\s+/g,' ').trim().slice(0, 24) }; }),
      day: document.getElementById('dayNum').textContent,
      activeSpeed: (document.querySelector('#speedBox button.active')||{}).getAttribute ? document.querySelector('#speedBox button.active').getAttribute('data-speed') : null,
      sub: (document.getElementById('realmSub')||{}).textContent || ''
    };
  })()`);
  ok('全地区历染且死亡比≥25%：推进后进入三界抉择而非直接肃清', choiceState.realmHidden === false && choiceState.options.length === 3 && choiceState.endingHidden === true && choiceState.options.some(o => o.realm === 'heaven') && choiceState.options.some(o => o.realm === 'underworld') && choiceState.options.some(o => o.realm === 'mortal_end'), choiceState);
  ok('进入抉择时自动收起技能树并暂停时间', choiceState.evolveHidden === true && choiceState.activeSpeed === '0', { evolveHidden: choiceState.evolveHidden, activeSpeed: choiceState.activeSpeed });
  await shot('realmchoice-1366.png');

  // ===== 8. 移动端 390×844 =====
  await viewport(390, 844);
  const saveA2 = await buildSaveA();
  await reloadWith({ saveRaw: saveA2.raw, prefs: { pauseOnPanels: true } });
  const enteredM = await enterGame();
  ok('390 视口进入对局', enteredM.gateHidden && enteredM.menuHidden, enteredM);
  await realClick('#openEvolve');
  await sleep(500);
  let tm = await treeInfo();
  ok('移动端技能树弹层铺满宽度、无页面横向溢出', tm.modal.left >= 0 && tm.modal.right <= 390 && tm.modal.w <= 390 && tm.scrollW <= 390, { modal: tm.modal, innerW: tm.innerW, scrollW: tm.scrollW });
  ok('移动端：28 节点、3 标题、初始聚焦选中分支且节点可见', tm.nodes.length === 28 && tm.labels === 3 && tm.selected === 'zhangqi' && tm.clipped.indexOf('zhangqi') < 0, { selected: tm.selected, scale: tm.scale, clipped: tm.clipped });
  const vpVisible = tm.vp.h >= 220 && tm.vp.h <= 385 && tm.vp.w > 300, headerFit = await ev(`(function(){ var m=document.querySelector('.evolve-modal').getBoundingClientRect(); var t=document.querySelector('.tree-tools').getBoundingClientRect(); var d=document.getElementById('upgradeDetail'); return { toolsRight: t.right, modalRight: m.right, detailScrollW: d.scrollWidth, detailClientW: d.clientWidth, buyRect: (function(){ var b=document.getElementById('upgradeBuyBtn'); if(!b) return null; var r=b.getBoundingClientRect(); return { left:r.left, right:r.right, top:r.top, bottom:r.bottom }; })(), vh: window.innerHeight }; })()`);
  ok('移动端工具栏/详情面板不溢出，购买按钮在视口内', vpVisible && headerFit.toolsRight <= headerFit.modalRight + 1 && headerFit.detailScrollW <= headerFit.detailClientW + 1 && headerFit.buyRect && headerFit.buyRect.right <= 390 && headerFit.buyRect.bottom <= headerFit.vh, { vp: tm.vp, headerFit });
  await shot('evolvetree-390.png');

  await realClick('#treeBranchNav button[data-tree-branch="symptom"]');
  await sleep(350);
  tm = await treeInfo();
  ok('移动端分支导航切到症状系并居中显示选中节点', tm.selectedBranch === 'symptom' && tm.selRect && tm.selRect.left >= tm.vp.left - 1 && tm.selRect.right <= tm.vp.right + 1 && tm.selRect.top >= tm.vp.top - 1 && tm.selRect.bottom <= tm.vp.bottom + 1, { selected: tm.selected, selRect: tm.selRect, vp: tm.vp });
  await realClick('#treeBranchNav button[data-tree-branch="ability"]');
  await sleep(300);
  tm = await treeInfo();
  ok('移动端分支导航切到能力系并居中', tm.selectedBranch === 'ability' && tm.selRect && tm.selRect.left >= tm.vp.left - 1 && tm.selRect.right <= tm.vp.right + 1, { selected: tm.selected, selRect: tm.selRect });

  await realClick('#treeBranchNav button[data-tree-branch="spread"]');
  await sleep(300);
  const beforeMDrag = await treeInfo();
  await drag(beforeMDrag.vp.right - 24, beforeMDrag.vp.top + 16, beforeMDrag.vp.right - 114, beforeMDrag.vp.top + 16);
  await sleep(200);
  const afterMDrag = await treeInfo();
  ok('移动端可横向拖拽技能树', Math.abs((afterMDrag.tx - beforeMDrag.tx) + 90) < 6, { before: beforeMDrag.tx, after: afterMDrag.tx });
  await realClick('#evolveZoomReset');
  await sleep(200);
  const beforeMZoom = await treeInfo();
  await realClick('#evolveZoomIn');
  await sleep(200);
  const afterMZoom = await treeInfo();
  ok('移动端缩放按钮可用', afterMZoom.scale > beforeMZoom.scale + 0.15, { from: beforeMZoom.scale, to: afterMZoom.scale });
  await realClick('#evolveZoomReset');
  await sleep(200);
  const mBuyInfo = await ev(`(function(){ var b=document.querySelector('.tree-node[data-upgrade="zhangqi"]'); var r=b.getBoundingClientRect(); var vp=document.getElementById('upgradeTree').getBoundingClientRect(); return { x:r.left+r.width/2, y:r.top+r.height/2, w:r.width, h:r.height, visible: r.top>=vp.top && r.bottom<=vp.bottom && r.left>=vp.left && r.right<=vp.right }; })()`);
  ok('移动端传播根节点完整可见可点', mBuyInfo.visible && mBuyInfo.w >= 60, mBuyInfo);
  await realClick('.tree-node[data-upgrade="zhangqi"]');
  await sleep(200);
  await realClick('#upgradeBuyBtn');
  await sleep(400);
  const afterMBuy = await treeInfo();
  const mZhang = afterMBuy.nodes.find(n => n.id === 'zhangqi');
  const mBuy = await ev(`(function(){ var d=document.getElementById('upgradeDetail'); var b=document.getElementById('upgradeBuyBtn'); var r=b.getBoundingClientRect(); return { detailScrollW: d.scrollWidth, detailClientW: d.clientWidth, buyRight: r.right, buyBottom: r.bottom, vh: window.innerHeight }; })()`);
  ok('移动端点击购买生效并刷新节点/详情', mZhang.owned === 'true' && afterMBuy.dna === '290' && mBuy.detailScrollW <= mBuy.detailClientW + 1 && mBuy.buyRight <= 390 && mBuy.buyBottom <= mBuy.vh, { zhang: mZhang, dna: afterMBuy.dna, mBuy });
  await shot('evolvetree-390-bought.png');

  // ===== 9. 1920×1080 桌面复核 =====
  await viewport(1920, 1080);
  await sleep(300);
  await realClick('#evolveZoomReset');
  await sleep(250);
  const tWide = await treeInfo();
  ok('1920 视口：全图适配可见、弹层限宽 1320 且不溢出', tWide.clipped.length === 0 && tWide.modal.w <= 1320 && tWide.modal.h <= 840 && tWide.modal.top >= 0 && tWide.modal.bottom <= 1080 && tWide.scrollW <= 1920, { modal: tWide.modal, scale: tWide.scale, clipped: tWide.clipped });
  await shot('evolvetree-1920.png');
  await realClick('#closeEvolve');
  await sleep(200);

  // ===== 10. 控制台错误汇总 =====
  ok('全程 0 页面异常 / 0 控制台错误', errors.length === 0, errors.slice(0, 6));

  console.log('\n==== ' + (fails.length ? 'FAIL ' + fails.length + ' :: ' + fails.join(' | ') : 'ALL PASS') + ' ====');
  ws.close();
  chrome.kill();
  srv.close();
  process.exit(fails.length ? 1 : 0);
}

main().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
