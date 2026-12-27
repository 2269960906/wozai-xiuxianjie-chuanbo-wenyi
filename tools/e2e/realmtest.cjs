const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '../../wozai-xiuxianjie-chuanbo-wenyi');
const OUT = process.env.E2E_OUT || path.resolve(__dirname, '../../.e2e-out');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(OUT, { recursive: true });
const PORT = 9385;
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
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? ' :: ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''));
  if (!cond) fails.push(name);
}

const BUILD_HELPER = `
window.__realmBuild = function(realm, difficulty, seed, targetDay, wantEnding) {
  var ORDER = ['shiyuan','yijing','wuxiang','fulu','huoxin','zhangqi','yidao','wuyuan','guchong','shizhang','yiling','hansui','lihuo','hanba','yinyang','xuanbing','taichu','xuanluo','shigu','xuesha','mengyan','yuanpo','wensha','xiere','yifen','danlu','fenhun','lieyi'];
  var meta = window.MetaData.sanitize(null);
  var g = window.Engine.createGame({ seed: seed, difficulty: difficulty, meta: meta });
  g.start('qinglan');
  g.state.regions.forEach(function(r){ if(!r.infectedEver){ var c=Math.min(100, r.S); r.S-=c; r.I+=c; r.infectedEver=true; } });
  g.state.totalInfectedEver = 10000;
  g.state.day = 300;
  g.state.phase = 'choice';
  if (!g.chooseRealm(realm)) return { error: 'chooseRealm failed' };
  var st = g.state;
  var guard = 0; var prev = null; var ending = null;
  while (guard++ < 5000) {
    if (st.status !== 'playing') { ending = st.ending; break; }
    if (!wantEnding && st.day - 300 >= targetDay) break;
    if (wantEnding) prev = g.exportSave();
    g.tick();
    if (st.boonOffer) { if (!g.chooseBoon(0).ok) { if (!g.stashBoon().ok) g.waiveBoon(); } }
    for (var k = 0; k < ORDER.length; k++) { if (g.canBuyUpgrade(ORDER[k]).ok) g.buyUpgrade(ORDER[k]); }
    if (!wantEnding && st.day - 300 >= targetDay) break;
    if (wantEnding && st.status !== 'playing') { ending = st.ending; break; }
  }
  var save = wantEnding ? prev : g.exportSave();
  return { ending: ending, status: st.status, save: save, realmDay: save ? save.state[realm].day : 0, day: save ? save.state.day : 0 };
};
window.__realmSetupBase = function(realm, seed) {
  var meta = window.MetaData.sanitize(null);
  var g = window.Engine.createGame({ seed: seed, difficulty: 'easy', meta: meta });
  g.start('qinglan');
  g.state.regions.forEach(function(r){ if(!r.infectedEver){ var c=Math.min(100, r.S); r.S-=c; r.I+=c; r.infectedEver=true; } });
  g.state.totalInfectedEver = 10000;
  g.state.day = 300;
  g.state.phase = 'choice';
  if (!g.chooseRealm(realm)) return null;
  return g;
};
window.__realmBuildWinSave = function(realm) {
  var D = window.WorldData;
  for (var ti2 = 0; ti2 < 4000; ti2++) {
    var seed = 5000 + ti2 * 97;
    var g = window.__realmSetupBase(realm, seed);
    if (!g) return { error: 'chooseRealm failed' };
    if (realm === 'heaven') {
      var hs = g.state.heaven;
      D.HEAVEN_PALACES.forEach(function(base){
        var ps = hs.palaces[base.id];
        ['zhen','jin'].forEach(function(cls){
          var pop = base[cls] || 0;
          if (ps[cls]) { ps[cls].S = 0; ps[cls].I = pop; ps[cls].R = 0; ps[cls].D = 0; }
        });
        if (base.daluo > 0) { ps.daluo = { S: base.daluo, I: 0, R: 0, D: 0 }; }
      });
    } else {
      var uw = g.state.underworld;
      D.UNDERWORLD_NODES.forEach(function(base){
        var ns = uw.nodes[base.id];
        ['panguan','yinchai','guizu'].forEach(function(cls){
          var pop = base[cls] || 0;
          if (ns[cls]) { ns[cls].S = 0; ns[cls].I = pop; ns[cls].R = 0; ns[cls].D = 0; }
        });
        if (base.yanwang > 0) {
          if (base.hall <= 9) { ns.yanwang = { S: 0, I: 1, R: 0, D: 0 }; uw.yanwangEver[base.hall - 1] = true; }
          else { ns.yanwang = { S: 1, I: 0, R: 0, D: 0 }; }
        }
      });
    }
    var prev = g.exportSave();
    g.tick();
    if (g.state.status === 'won' && g.state.ending === realm + '_win') {
      return { save: prev, seed: seed, ending: g.state.ending, realmDay: g.state[realm].day, day: g.state.day };
    }
  }
  return { error: 'no win seed' };
};
window.__realmPoint = function(realm, id) {
  var D = window.WorldData;
  var P = realm === 'heaven' ? D.HEAVEN_BY_ID[id] : D.UNDERWORLD_BY_ID[id];
  var c = document.getElementById('realmMap');
  var r = c.getBoundingClientRect();
  var W = 1000, H = 1000 * 1024 / 1792, pad = 10;
  var scale = Math.min((r.width - pad * 2) / W, (r.height - pad * 2) / H);
  var ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
  return { x: r.left + ox + P.x * scale, y: r.top + oy + P.y * scale };
};
true;
`;

async function main() {
  const srv = await startServer();
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const chrome = spawn(CHROME, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=' + PORT,'--user-data-dir=' + path.join(OUT, 'prof-realm-' + Date.now()),'--window-size=1366,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
  await sleep(1300);
  const targets = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const page = targets.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 1; const pending = new Map(); const errors = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(m.error) : p.resolve(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text);
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('LOG:' + m.params.entry.text);
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = id++; pending.set(i, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
  const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64')); };
  const mouse = async (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }, extra));
  const clickAt = async (x, y) => { await mouse('mouseMoved', x, y); await sleep(60); await mouse('mousePressed', x, y); await sleep(40); await mouse('mouseReleased', x, y); };
  const rectOf = async sel => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; var r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,top:r.top,bottom:r.bottom,left:r.left,right:r.right};})()`);
  const key = async (k) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k }); };
  const viewport = async w => send('Emulation.setDeviceMetricsOverride', { width: w, height: w === 390 ? 844 : 900, deviceScaleFactor: 1, mobile: w === 390 });
  let injectScriptId = null;
  const reloadWith = async source => {
    if (injectScriptId) { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injectScriptId }); injectScriptId = null; }
    if (source) {
      const r = await send('Page.addScriptToEvaluateOnNewDocument', { source });
      injectScriptId = r.identifier;
    }
    await send('Page.reload', { ignoreCache: true });
    await sleep(1700);
  };
  const resumeFromMenu = async () => {
    const r = await ev(`(function(){
      var gate=document.getElementById('gateScreen'); if(gate && !gate.hidden) gate.hidden=true;
      var btn=document.getElementById('menuResumeBtn'); if(btn) btn.click();
      return !!btn;
    })()`);
    await sleep(800);
    return r;
  };
  const loadSave = async saveObj => {
    await reloadWith(`try{localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(JSON.stringify(saveObj))});}catch(e){}`);
    await resumeFromMenu();
  };
  const pointOf = async (realm, nodeId) => ev(`(function(){ ${BUILD_HELPER} return window.__realmPoint(${JSON.stringify(realm)}, ${JSON.stringify(nodeId)}); })()`);
  const realmState = () => ev(`(function(){
    var D=window.WorldData;
    var map=document.getElementById('realmMap'), mc=document.getElementById('map'), mech=document.getElementById('realmMech');
    var mr=map.getBoundingClientRect();
    var mr2=document.getElementById('mapWrap').getBoundingClientRect();
    var pills=[].slice.call(mech.querySelectorAll('.rm-pill')).map(function(p){return p.textContent.trim();});
    return {
      layerHidden: document.getElementById('realmLayer').hidden,
      mapHidden: map.hidden, mapDisplay: getComputedStyle(map).display, mapW: map.width, mapH: map.height,
      mortalDisplay: getComputedStyle(mc).display,
      mechHidden: mech.hidden, pills: pills,
      banner: document.getElementById('realmBanner').hidden ? '' : document.getElementById('realmBanner').textContent,
      legend: document.getElementById('legend').innerText.replace(/\\s+/g,' '),
      labels: [document.getElementById('lblInf').textContent, document.getElementById('lblDead').textContent, document.getElementById('lblCure').textContent, document.getElementById('lblAlert').textContent, document.getElementById('lblCureTrack').textContent],
      cultBtn: document.getElementById('openCultivators').textContent,
      day: document.getElementById('dayNum').textContent,
      infected: document.getElementById('statInfected').textContent,
      cure: document.getElementById('statCure').textContent,
      alert: document.getElementById('alertVal').textContent,
      alertMark: getComputedStyle(document.getElementById('alertMark')).display,
      cureTrack: document.getElementById('cureVal').textContent,
      info: document.getElementById('infoPanel').innerText.replace(/\\s+/g,' ').slice(0, 700),
      mapInside: mr.left >= mr2.left - 1 && mr.right <= mr2.right + 1 && mr.top >= mr2.top - 1 && mr.bottom <= mr2.bottom + 1,
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth
    };
  })()`);

  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await viewport(1366);
  await send('Page.navigate', { url: base });
  await sleep(1600);
  await ev(`localStorage.removeItem('pandemic-web-autosave'); localStorage.removeItem('pandemic-web-meta'); true`);
  await ev(BUILD_HELPER);

  // ===== 1. 天庭中盘存档 =====
  const hMid = await ev(`window.__realmBuild('heaven', 'normal', 20261271, 70, false)`);
  console.log('HEAVEN-MID-BUILD', JSON.stringify({ err: hMid.error, ending: hMid.ending, day: hMid.day, realmDay: hMid.realmDay, status: hMid.status }));
  ok('heaven mid save built', !!hMid.save && hMid.realmDay >= 65, { realmDay: hMid.realmDay });
  await loadSave(hMid.save);
  let st = await realmState();
  console.log('HEAVEN-UI', JSON.stringify({ pills: st.pills, labels: st.labels, legend: st.legend, cultBtn: st.cultBtn, day: st.day, cure: st.cure, alert: st.alert, mapInside: st.mapInside }));
  ok('heaven realmLayer hidden', st.layerHidden === true);
  ok('heaven realmMap visible & mortal map hidden', st.mapHidden === false && st.mapDisplay === 'block' && st.mortalDisplay === 'none' && st.mapW > 300 && st.mapInside === true, { w: st.mapW, h: st.mapH, mapInside: st.mapInside });
  ok('heaven mech pills present', st.mechHidden === false && st.pills.length >= 3 && st.pills.some(p => p.includes('周天净世')) && st.pills.some(p => p.includes('香尽')) && st.pills.some(p => p.includes('天雷')), st.pills);
  ok('heaven labels switched', st.labels.join('|') === '染疫仙神|病亡|净世|全庭染疫|周天净世', st.labels);
  ok('heaven legend switched', st.legend.includes('天门云桥') && st.legend.includes('阵眼宫'), st.legend);
  ok('heaven C button=仙谱', st.cultBtn === '仙谱', st.cultBtn);
  ok('heaven alertMark hidden', st.alertMark === 'none');
  ok('heaven overview info', st.info.includes('天庭 · 九重天') && st.info.includes('大道动摇') && st.info.includes('动摇进度'), st.info.slice(0, 80));
  await shot('realm-heaven-desktop.png');

  // 点宫阙
  const p1 = await pointOf('heaven', 'lingxiao');
  await clickAt(p1.x, p1.y);
  await sleep(300);
  st = await realmState();
  ok('heaven click palace info', st.info.includes('凌霄宝殿') && st.info.includes('易感系数') && st.info.includes('连通'), st.info.slice(0, 120));
  const p2 = await pointOf('heaven', 'daluo');
  await clickAt(p2.x, p2.y);
  await sleep(300);
  st = await realmState();
  ok('heaven click daluo info', st.info.includes('大罗宫') && (st.info.includes('大罗 · 昊天') || st.info.includes('大道未动摇')), st.info.slice(0, 140));
  // 点空白清选择 → 总览
  const wrapRect = await rectOf('#mapWrap');
  await clickAt(wrapRect.left + 8, wrapRect.bottom - 8);
  await sleep(250);
  st = await realmState();
  ok('heaven clear selection -> overview', st.info.includes('天庭 · 九重天'));

  // 仙谱
  await key('c');
  await sleep(350);
  let roster = await ev(`(function(){
    var m=document.getElementById('cultivatorsModal');
    var rows=[].slice.call(document.querySelectorAll('#cultivatorsBody .realm-spec-row')).map(function(r){return {cls:r.className, text:r.innerText.replace(/\\s+/g,' ')};});
    return { hidden: m.hidden, title: document.getElementById('cultivatorsTitle').textContent, top: document.getElementById('cultivatorsTop').textContent, rows: rows,
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('HEAVEN-ROSTER', JSON.stringify(roster));
  ok('仙谱 opens & 3 rows', roster.hidden === false && roster.title === '仙谱' && roster.rows.length === 3 && roster.rows[2].cls.includes('daluo'), { title: roster.title, rows: roster.rows.length });
  ok('仙谱 大罗 唯一·昊天', roster.rows[2].text.includes('唯一 · 昊天') && roster.top.includes('大道动摇'), roster.rows[2].text.slice(0, 60));
  await shot('realm-heaven-roster.png');
  await key('Escape');
  await sleep(250);

  // 进化弹层
  await key('e');
  await sleep(300);
  const evo = await ev(`(function(){ return { hidden: document.getElementById('evolveModal').hidden, cards: document.querySelectorAll('#upgradeList .upgrade-card').length, dna: document.getElementById('modalDna').textContent }; })()`);
  ok('evolve modal opens in heaven', evo.hidden === false && evo.cards > 0, evo);
  await key('Escape');
  await sleep(250);

  // 推进
  const dayBefore = (await realmState()).day;
  await ev(`(function(){ var b=document.querySelector('#speedBox button[data-speed="3"]'); b.click(); return true; })()`);
  await sleep(2700);
  st = await realmState();
  const autosaveInfo = await ev(`(function(){ document.getElementById('openSave').click(); var t=document.getElementById('autosaveInfo').textContent; var txt=document.getElementById('saveText').value; document.getElementById('closeSave').click(); return { text: t, saveLen: localStorage.getItem('pandemic-web-autosave').length }; })()`);
  ok('heaven ticks advance day', Number(st.day) > Number(dayBefore), { before: dayBefore, after: st.day });
  ok('heaven autosave updated', autosaveInfo.saveLen > 1000 && autosaveInfo.text.includes('自动存档'), autosaveInfo.text);
  await shot('realm-heaven-running.png');

  // 停顿/重载恢复
  await ev(`(function(){ document.querySelector('#speedBox button[data-speed="0"]').click(); return true; })()`);
  await sleep(200);
  const savedAfterRun = await ev(`localStorage.getItem('pandemic-web-autosave')`);
  await reloadWith(`try{if(!localStorage.getItem('pandemic-web-autosave')) localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(savedAfterRun)});}catch(e){}`);
  await resumeFromMenu();
  st = await realmState();
  ok('heaven reload restores realm UI', st.layerHidden === true && st.mapHidden === false && st.labels[0] === '染疫仙神' && st.pills.some(p => p.includes('周天净世')), { day: st.day, pills: st.pills.length });
  await ev(`localStorage.removeItem('pandemic-web-autosave'); true`);

  // ===== 2. 天庭胜局结局（通关 ×2 灵气）=====
  await ev(BUILD_HELPER);
  const hWin = await ev(`window.__realmBuildWinSave('heaven')`);
  console.log('HEAVEN-WIN-BUILD', JSON.stringify({ err: hWin.error, seed: hWin.seed, ending: hWin.ending, realmDay: hWin.realmDay }));
  ok('heaven win save built', !!hWin.save && hWin.ending === 'heaven_win', { seed: hWin.seed, ending: hWin.ending });
  if (hWin.save) {
    await loadSave(hWin.save);
    await ev(`(function(){ var b=document.querySelector('#speedBox button[data-speed="3"]'); b.click(); return true; })()`);
    for (let i = 0; i < 16; i++) {
      await sleep(500);
      const ended = await ev(`!document.getElementById('endingModal').hidden`);
      if (ended) break;
    }
    const end = await ev(`(function(){
      var m=document.getElementById('endingModal');
      var meta=JSON.parse(localStorage.getItem('pandemic-web-meta'));
      return { hidden: m.hidden, won: m.classList.contains('won'), title: document.getElementById('endingTitle').textContent,
        art: document.getElementById('endingArt').getAttribute('src'), stats: document.getElementById('endingStats').innerText.replace(/\\s+/g,' '),
        qiHidden: document.getElementById('endingQi').hidden, qi: document.getElementById('endingQi').innerText.replace(/\\s+/g,' '),
        expectTitle: window.Engine.ENDINGS.heaven_win.title, meta: meta };
    })()`);
    console.log('HEAVEN-ENDING', JSON.stringify({ hidden: end.hidden, title: end.title, art: end.art, stats: end.stats, qi: end.qi }));
    ok('heaven ending shown', end.hidden === false && end.won === true && end.title === end.expectTitle, { title: end.title, expect: end.expectTitle });
    ok('heaven ending art', end.art.endsWith('ending-heaven-win.jpg'), end.art);
    ok('heaven ending stats', end.stats.includes('天庭历时') && end.stats.includes('周天净世') && end.stats.includes('大罗'), end.stats);
    ok('heaven ending qi ×2', end.qiHidden === false && end.qi.includes('两界通关 ×2'), end.qi);
    await shot('realm-heaven-ending.png');
    await ev(`localStorage.removeItem('pandemic-web-autosave'); true`);
  }

  // ===== 3. 地府中盘存档 =====
  await send('Page.reload'); await sleep(1500);
  await removeInjected();
  await ev(BUILD_HELPER);
  const uMid = await ev(`window.__realmBuild('underworld', 'normal', 20261272, 70, false)`);
  console.log('UNDERWORLD-MID-BUILD', JSON.stringify({ err: uMid.error, ending: uMid.ending, day: uMid.day, realmDay: uMid.realmDay }));
  ok('underworld mid save built', !!uMid.save && uMid.realmDay >= 65, { realmDay: uMid.realmDay });
  await loadSave(uMid.save);
  st = await realmState();
  console.log('UNDERWORLD-UI', JSON.stringify({ pills: st.pills, labels: st.labels, legend: st.legend, cultBtn: st.cultBtn, day: st.day, cure: st.cure, alert: st.alert }));
  ok('underworld realmLayer hidden', st.layerHidden === true);
  ok('underworld realmMap visible', st.mapHidden === false && st.mapDisplay === 'block' && st.mortalDisplay === 'none' && st.mapW > 300 && st.mapInside === true);
  ok('underworld mech pills present', st.mechHidden === false && st.pills.some(p => p.includes('莲花池')) && st.pills.some(p => p.includes('阎王蒙疫')) && st.pills.some(p => p.includes('镇魂')), st.pills);
  ok('underworld labels switched', st.labels.join('|') === '染疫鬼众|病亡|度化|全府染疫|莲花池度化', st.labels);
  ok('underworld legend switched', st.legend.includes('莲花池') && st.legend.includes('殿门'), st.legend);
  ok('underworld C button=鬼簿', st.cultBtn === '鬼簿', st.cultBtn);
  ok('underworld overview info', st.info.includes('地府 · 十殿幽冥') && st.info.includes('十殿蒙疫') && st.info.includes('地藏王苏醒'), st.info.slice(0, 100));
  await shot('realm-underworld-desktop.png');

  const u1 = await pointOf('underworld', 'h1');
  await clickAt(u1.x, u1.y);
  await sleep(300);
  st = await realmState();
  ok('underworld click hall info', st.info.includes('一殿·秦广王殿') && st.info.includes('第 1 殿') && st.info.includes('连通'), st.info.slice(0, 140));
  const u2 = await pointOf('underworld', 'guimen');
  await clickAt(u2.x, u2.y);
  await sleep(300);
  st = await realmState();
  ok('underworld click landmark info', st.info.includes('鬼门关') && st.info.includes('首染入口'), st.info.slice(0, 120));
  const u3 = await pointOf('underworld', 'lianhua');
  await clickAt(u3.x, u3.y);
  await sleep(300);
  st = await realmState();
  ok('underworld click lotus info', st.info.includes('莲花池') && st.info.includes('地藏王') && st.info.includes('不染疫'), st.info.slice(0, 140));

  await key('c');
  await sleep(350);
  roster = await ev(`(function(){
    var m=document.getElementById('cultivatorsModal');
    var rows=[].slice.call(document.querySelectorAll('#cultivatorsBody .realm-spec-row')).map(function(r){return {cls:r.className, text:r.innerText.replace(/\\s+/g,' ')};});
    var details=document.querySelector('#cultivatorsBody details.realm-kings');
    var kings=details ? [].slice.call(details.querySelectorAll('.realm-king')).map(function(k){return k.textContent.trim();}) : [];
    return { hidden: m.hidden, title: document.getElementById('cultivatorsTitle').textContent, top: document.getElementById('cultivatorsTop').textContent, rows: rows, kings: kings,
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('UNDERWORLD-ROSTER', JSON.stringify({ title: roster.title, top: roster.top, rows: roster.rows.map(r => r.cls), kings: roster.kings }));
  ok('鬼簿 opens & 5 rows', roster.hidden === false && roster.title === '鬼簿' && roster.rows.length === 5, { title: roster.title, rows: roster.rows.length });
  ok('鬼簿 rows & 十殿名录', roster.rows[0].cls.includes('yanwang') && roster.rows[4].cls.includes('dizang') && roster.kings.length === 10 && roster.rows[4].text.includes('地藏王'), { kings: roster.kings.length });
  ok('鬼簿 镇魂 note', roster.rows[0].text.includes('×0.98') && roster.rows[0].text.includes('+2%'), roster.rows[0].text.slice(0, 100));
  await shot('realm-underworld-roster.png');
  await key('Escape');
  await sleep(250);

  const uDayBefore = (await realmState()).day;
  await ev(`(function(){ var b=document.querySelector('#speedBox button[data-speed="3"]'); b.click(); return true; })()`);
  await sleep(2700);
  st = await realmState();
  ok('underworld ticks advance day', Number(st.day) > Number(uDayBefore), { before: uDayBefore, after: st.day });
  await shot('realm-underworld-running.png');
  await ev(`document.querySelector('#speedBox button[data-speed="0"]').click(); localStorage.removeItem('pandemic-web-autosave'); true`);

  // ===== 4. 地府胜局结局 =====
  await ev(BUILD_HELPER);
  const uWin = await ev(`window.__realmBuildWinSave('underworld')`);
  console.log('UNDERWORLD-WIN-BUILD', JSON.stringify({ err: uWin.error, seed: uWin.seed, ending: uWin.ending, realmDay: uWin.realmDay }));
  ok('underworld win save built', !!uWin.save && uWin.ending === 'underworld_win', { seed: uWin.seed, ending: uWin.ending });
  if (uWin.save) {
    await loadSave(uWin.save);
    await ev(`(function(){ var b=document.querySelector('#speedBox button[data-speed="3"]'); b.click(); return true; })()`);
    for (let i = 0; i < 16; i++) {
      await sleep(500);
      const ended = await ev(`!document.getElementById('endingModal').hidden`);
      if (ended) break;
    }
    const end2 = await ev(`(function(){
      var m=document.getElementById('endingModal');
      return { hidden: m.hidden, won: m.classList.contains('won'), title: document.getElementById('endingTitle').textContent,
        art: document.getElementById('endingArt').getAttribute('src'), stats: document.getElementById('endingStats').innerText.replace(/\\s+/g,' '),
        qiHidden: document.getElementById('endingQi').hidden, qi: document.getElementById('endingQi').innerText.replace(/\\s+/g,' '),
        expectTitle: window.Engine.ENDINGS.underworld_win.title };
    })()`);
    console.log('UNDERWORLD-ENDING', JSON.stringify({ hidden: end2.hidden, title: end2.title, art: end2.art, stats: end2.stats, qi: end2.qi }));
    ok('underworld ending shown', end2.hidden === false && end2.won === true && end2.title === end2.expectTitle, { title: end2.title, expect: end2.expectTitle });
    ok('underworld ending art', end2.art.endsWith('ending-underworld-win.jpg'), end2.art);
    ok('underworld ending stats', end2.stats.includes('地府历时') && end2.stats.includes('莲花池') && end2.stats.includes('十殿阎王') && end2.stats.includes('蒙疫 10 / 10'), end2.stats);
    ok('underworld ending qi ×2', end2.qiHidden === false && end2.qi.includes('两界通关 ×2'), end2.qi);
    await shot('realm-underworld-ending.png');
    await ev(`localStorage.removeItem('pandemic-web-autosave'); true`);
  }

  // ===== 5. 移动端 390×844 =====
  await removeInjected();
  await viewport(390);
  await send('Page.reload'); await sleep(1600);
  await ev(BUILD_HELPER);
  const hMidM = await ev(`window.__realmBuild('heaven', 'normal', 20261273, 60, false)`);
  await loadSave(hMidM.save);
  st = await realmState();
  const mechRect = await rectOf('#realmMech');
  const btnRect = await rectOf('#openEvolve');
  console.log('HEAVEN-MOBILE', JSON.stringify({ pills: st.pills, labels: st.labels, mapInside: st.mapInside, mech: mechRect, scrollW: st.scrollW, innerW: st.innerW }));
  ok('mobile heaven no horizontal overflow', st.scrollW <= st.innerW + 1, { scrollW: st.scrollW, innerW: st.innerW });
  ok('mobile heaven map visible', st.mapHidden === false && st.mapInside === true && st.mortalDisplay === 'none');
  ok('mobile heaven mech inside viewport', st.mechHidden === false && mechRect && mechRect.left >= -1 && mechRect.right <= 391 && mechRect.top >= 0 && mechRect.bottom <= 844, mechRect);
  ok('mobile heaven labels', st.labels[0] === '染疫仙神' && st.cultBtn === '仙谱');
  await shot('realm-heaven-mobile.png');
  const pm = await pointOf('heaven', 'lingxiao');
  await clickAt(pm.x, pm.y);
  await sleep(300);
  st = await realmState();
  ok('mobile heaven click palace', st.info.includes('凌霄宝殿'), st.info.slice(0, 80));
  await key('c');
  await sleep(350);
  const rosterM = await ev(`(function(){
    var m=document.getElementById('cultivatorsModal');
    var body=document.getElementById('cultivatorsBody');
    var rows=[].slice.call(body.querySelectorAll('.realm-spec-row'));
    var out=rows.filter(function(r){var b=r.getBoundingClientRect(); return b.right>window.innerWidth+0.5 || b.left<-0.5;}).length;
    return { hidden: m.hidden, title: document.getElementById('cultivatorsTitle').textContent, rows: rows.length, out: out,
      bodyScrollW: body.scrollWidth, bodyClientW: body.clientWidth, modalScrollH: m.scrollHeight > m.clientHeight,
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  ok('mobile 仙谱 no overflow', rosterM.hidden === false && rosterM.title === '仙谱' && rosterM.rows === 3 && rosterM.out === 0 && rosterM.scrollW <= rosterM.innerW + 1, rosterM);
  await shot('realm-heaven-roster-mobile.png');
  await key('Escape');
  await sleep(250);

  await ev(`localStorage.removeItem('pandemic-web-autosave'); true`);
  await removeInjected();
  const uMidM = await ev(`window.__realmBuild('underworld', 'normal', 20261274, 60, false)`);
  await loadSave(uMidM.save);
  st = await realmState();
  const mechRectM = await rectOf('#realmMech');
  console.log('UNDERWORLD-MOBILE', JSON.stringify({ pills: st.pills, labels: st.labels, mapInside: st.mapInside, mech: mechRectM, scrollW: st.scrollW, innerW: st.innerW }));
  ok('mobile underworld no overflow', st.scrollW <= st.innerW + 1, { scrollW: st.scrollW, innerW: st.innerW });
  ok('mobile underworld map visible', st.mapHidden === false && st.mapInside === true && st.mortalDisplay === 'none');
  ok('mobile underworld mech inside viewport', st.mechHidden === false && mechRectM && mechRectM.left >= -1 && mechRectM.right <= 391 && mechRectM.top >= 0 && mechRectM.bottom <= 844, mechRectM);
  ok('mobile underworld labels', st.labels[0] === '染疫鬼众' && st.cultBtn === '鬼簿');
  await shot('realm-underworld-mobile.png');

  console.log('ERRORS', JSON.stringify(errors));
  if (errors.length) fails.push('console errors');
  console.log(fails.length ? ('RESULT FAIL count=' + fails.length + ' :: ' + fails.join(', ')) : 'RESULT ALL PASS');
  ws.close(); chrome.kill(); srv.close();
  process.exit(fails.length ? 1 : 0);

  async function removeInjected() {
    if (injectScriptId) { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injectScriptId }); injectScriptId = null; }
  }
}
main().catch(e => { console.error(e); process.exit(1); });
