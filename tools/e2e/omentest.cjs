const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '../../wozai-xiuxianjie-chuanbo-wenyi');
const OUT = process.env.E2E_OUT || path.resolve(__dirname, '../../.e2e-out');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(OUT, { recursive: true });
const PORT = 9391;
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

const BUILD = `
window.__omenBuild = function(cfg) {
  var meta = window.MetaData.sanitize(null);
  var g = window.Engine.createGame({ seed: cfg.seed || 20261227, difficulty: 'easy', meta: meta });
  if (!g.start('qinglan')) return { error: 'start failed' };
  var st = g.state;
  st.day = cfg.day || 300;
  st.boonMilestones = [1];
  st.boonOffer = null;
  st.omens = cfg.omens || [];
  st.cultivators = cfg.cultivators.map(function(c){ return { realm: c.realm, progress: c.progress, region: c.region, infected: false }; });
  var save = g.exportSave();
  try { window.Engine.loadGame(save); } catch (e) { return { error: String(e && e.message || e) }; }
  return { save: save, regionNames: cfg.cultivators.map(function(c){ return window.WorldData.byId[c.region].name; }) };
};
true;
`;

async function main() {
  const srv = await startServer();
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + path.join(OUT, 'prof-omen-' + Date.now()), '--window-size=1366,900', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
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
    await sleep(700);
    return r;
  };
  const loadSave = async saveObj => {
    await reloadWith(`try{localStorage.removeItem('pandemic-web-autosave');localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(JSON.stringify(saveObj))});}catch(e){}`);
    await resumeFromMenu();
  };
  const omenState = () => ev(`(function(){
    var l=document.getElementById('omenLayer'), t=document.getElementById('omenTitle'), r=document.getElementById('omenRegion');
    var tr=t.getBoundingClientRect(), lr=l.getBoundingClientRect();
    var active=document.querySelector('#speedBox button.active');
    var save=null; try{save=JSON.parse(localStorage.getItem('pandemic-web-autosave'));}catch(e){}
    return {
      hidden:l.hidden, static:l.classList.contains('static'), show:l.classList.contains('show'),
      title:t.textContent, region:r.textContent,
      day:Number(document.getElementById('dayNum').textContent),
      activeSpeed: active?active.getAttribute('data-speed'):null,
      endingHidden: document.getElementById('endingModal').hidden,
      endingTitle: document.getElementById('endingTitle').textContent,
      saveOmens: save && save.state && save.state.omens ? save.state.omens.map(function(o){return o.realm;}) : null,
      saveV: save ? save.v : null,
      innerW: window.innerWidth, innerH: window.innerHeight, scrollW: document.documentElement.scrollWidth,
      titleRect: {left:tr.left, right:tr.right, top:tr.top, bottom:tr.bottom, w:tr.width, h:tr.height},
      layerRect: {left:lr.left, right:lr.right, top:lr.top, bottom:lr.bottom}
    };
  })()`);
  const waitFor = async (fn, timeout = 6000, interval = 120) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const v = await fn();
      if (v) return v;
      await sleep(interval);
    }
    return null;
  };
  const speedClick = s => ev(`(function(){ var b=document.querySelector('#speedBox button[data-speed="${s}"]'); if(!b) return false; b.click(); return true; })()`);

  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await viewport(1366);
  await send('Page.navigate', { url: base });
  await sleep(1600);
  await ev(`localStorage.removeItem('pandemic-web-autosave'); localStorage.removeItem('pandemic-web-meta'); true`);
  await ev(BUILD);
  const builds = await ev(`(function(){
    var T = window.Engine.CULTIVATION_THRESHOLDS;
    function near(r){ return T[r] - 0.001; }
    function hist(maxR){ var a=[]; for (var r=5; r<=maxR; r++) a.push({realm:r, day:200, region:'qinglan'}); return a; }
    var out = {};
    out.A = window.__omenBuild({ seed: 20261227, cultivators: [
      { realm: 3, progress: near(3), region: 'liuli' },
      { realm: 4, progress: near(4), region: 'beishuang' }
    ], omens: [] });
    out.B = window.__omenBuild({ seed: 20261228, cultivators: [ { realm: 9, progress: near(9), region: 'liuli' } ], omens: hist(9) });
    for (var r2=6; r2<=9; r2++) {
      out['R'+r2] = window.__omenBuild({ seed: 20261300 + r2, cultivators: [ { realm: r2-1, progress: near(r2-1), region: 'liuli' } ], omens: hist(r2-1) });
    }
    return out;
  })()`);
  for (const k of Object.keys(builds)) {
    ok('build save ' + k, !!builds[k].save && !builds[k].error, builds[k].error || { v: builds[k].save.v, omens: builds[k].save.state.omens.length });
  }
  const titles = await ev(`[0,1,2,3,4,5,6,7,8,9,10].map(function(r){ return window.Engine.omenTitleFor(r); })`);
  console.log('TITLES', JSON.stringify(titles));
  ok('omenTitleFor 4..10 non-empty & 0..3 empty', titles.slice(0, 4).every(t => t === '') && titles.slice(4).every(t => t.length > 0 && t.endsWith('！')), titles);

  // ===== A. 同刻两修士晋入元婴/化神：异象逐条播放 =====
  await loadSave(builds.A.save);
  await speedClick(3);
  let st = await waitFor(async () => { const s = await omenState(); return s.hidden === false ? s : null; }, 5000);
  ok('A first omen appears', !!st, st);
  if (st) {
    ok('A first title 元婴', st.title === '有修士突破金丹，晋入元婴！', st.title);
    ok('A first region liuli', st.region === '（' + builds.A.regionNames[0] + '）', st.region);
    ok('A speed paused at 0', st.activeSpeed === '0', st.activeSpeed);
    ok('A autosave written with omens [4,5]', st.saveV === 6 && JSON.stringify(st.saveOmens) === '[4,5]', { v: st.saveV, omens: st.saveOmens });
    const dayPaused = st.day;
    await sleep(700);
    const stPaused = await omenState();
    ok('A day frozen while omen shows', stPaused.day === dayPaused, { before: dayPaused, after: stPaused.day });
    await sleep(700);
    await shot('omen-desktop-realm4.png');
    await clickAt(st.layerRect.left + st.layerRect.right - st.layerRect.left <= 0 ? 10 : 640, 450);
    await sleep(250);
    st = await omenState();
    ok('A click skips to second omen 化神', st.hidden === false && st.title === '有修士突破元婴，晋入化神！' && st.region === '（' + builds.A.regionNames[1] + '）', { hidden: st.hidden, title: st.title, region: st.region });
    await sleep(850);
    await shot('omen-desktop-realm5.png');
    st = await waitFor(async () => { const s = await omenState(); return s.hidden === true ? s : null; }, 6000);
    ok('A second omen auto-closes & speed resumes 3', !!st && st.activeSpeed === '3', st && { hidden: st.hidden, speed: st.activeSpeed });
    const dayAfter = st ? st.day : 0;
    const grew = await waitFor(async () => { const s = await omenState(); return s.day > dayAfter ? s : null; }, 5000);
    ok('A days advance after omens', !!grew, grew && { from: dayAfter, to: grew.day });
  }

  // ===== B. 合道：先播合道异象，再弹合道镇疫结局，自动清档 =====
  await loadSave(builds.B.save);
  await speedClick(3);
  st = await waitFor(async () => { const s = await omenState(); return s.hidden === false ? s : null; }, 5000);
  ok('B hedao omen appears first', !!st && st.title === '有修士渡劫功成，晋入合道！', st && st.title);
  if (st) {
    ok('B ending modal still hidden during hedao omen', st.endingHidden === true, st.endingHidden);
    ok('B hedao omen speeds to 0', st.activeSpeed === '0', st.activeSpeed);
    await sleep(800);
    await shot('omen-desktop-hedao.png');
    const mid = await omenState();
    ok('B hedao ending not shown early (~0.8s)', mid.hidden === false && mid.endingHidden === true, { omenHidden: mid.hidden, endingHidden: mid.endingHidden });
    const ended = await waitFor(async () => { const s = await omenState(); return s.hidden === true && s.endingHidden === false ? s : null; }, 6000);
    ok('B ending shown after hedao omen', !!ended && ended.endingTitle === '合道镇疫', ended && { omenHidden: ended.hidden, endingHidden: ended.endingHidden, title: ended.endingTitle });
    if (ended) {
      const autosave = await ev(`localStorage.getItem('pandemic-web-autosave')`);
      ok('B autosave cleared on hedao ending', autosave === null, autosave === null ? 'null' : String(autosave).slice(0, 40));
      await shot('omen-desktop-hedao-ending.png');
    }
  }

  // ===== C. 逐境界标题：炼虚/合体/大乘/渡劫 =====
  for (const r of [6, 7, 8, 9]) {
    const b = builds['R' + r];
    await loadSave(b.save);
    await speedClick(3);
    const s = await waitFor(async () => { const x = await omenState(); return x.hidden === false ? x : null; }, 5000);
    ok('R' + r + ' omen title', !!s && s.title === titles[r] && s.region === '（' + b.regionNames[0] + '）', s && { title: s.title, region: s.region, expect: titles[r] });
    if (s) {
      await ev(`document.getElementById('omenLayer').click(); true`);
      await sleep(1200);
      const after = await omenState();
      ok('R' + r + ' resumes after skip & save omens includes ' + r, after.hidden === true && after.activeSpeed === '3' && after.saveOmens && after.saveOmens.indexOf(r) >= 0, { hidden: after.hidden, speed: after.activeSpeed, omens: after.saveOmens });
    }
  }

  // ===== D. 移动端 390：合道长标题不溢出 =====
  await viewport(390);
  await loadSave(builds.B.save);
  await speedClick(3);
  st = await waitFor(async () => { const s = await omenState(); return s.hidden === false ? s : null; }, 5000);
  ok('D mobile hedao omen appears', !!st && st.title === '有修士渡劫功成，晋入合道！', st && st.title);
  if (st) {
    console.log('MOBILE-OMEN', JSON.stringify({ title: st.title, titleRect: st.titleRect, innerW: st.innerW, innerH: st.innerH, scrollW: st.scrollW }));
    ok('D mobile title within viewport & no horizontal overflow', st.titleRect.left >= 0 && st.titleRect.right <= st.innerW + 0.5 && st.titleRect.top >= 0 && st.titleRect.bottom <= st.innerH && st.scrollW <= st.innerW, { left: st.titleRect.left, right: st.titleRect.right, top: st.titleRect.top, bottom: st.titleRect.bottom, innerW: st.innerW, scrollW: st.scrollW });
    await sleep(800);
    await shot('omen-mobile-hedao.png');
    const ended = await waitFor(async () => { const s = await omenState(); return s.hidden === true && s.endingHidden === false ? s : null; }, 6000);
    ok('D mobile hedao ending follows & no overflow', !!ended && ended.endingTitle === '合道镇疫' && ended.scrollW <= ended.innerW, ended && { title: ended.endingTitle, scrollW: ended.scrollW, innerW: ended.innerW });
  }

  // ===== E. 减少动效：静态横幅 =====
  await viewport(1366);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await loadSave(builds.R8.save);
  await speedClick(3);
  st = await waitFor(async () => { const s = await omenState(); return s.hidden === false ? s : null; }, 5000);
  ok('E reduced-motion omen uses static class', !!st && st.static === true && st.title === titles[8], st && { static: st.static, title: st.title });
  if (st) { await sleep(500); await shot('omen-reduced-motion.png'); }
  await send('Emulation.setEmulatedMedia', { features: [] });

  ok('no console/runtime errors', errors.length === 0, errors.slice(0, 5));
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL PASS');
  try { await send('Browser.close'); } catch (e) {}
  try { ws.close(); } catch (e) {}
  srv.close();
  chrome.kill();
  process.exit(fails.length ? 1 : 0);
}
main().catch(e => { console.error('ERR', e); process.exit(1); });
