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
async function main() {
  const srv = await startServer();
  const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const chrome = spawn(CHROME, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port='+PORT,'--user-data-dir='+path.join(OUT,'prof-ext-'+Date.now()),'--window-size=1366,900','--hide-scrollbars','about:blank'], { stdio: 'ignore' });
  await sleep(1300);
  const targets = await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();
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
  const send = (method, params={}) => new Promise((res, rej) => { const i = id++; pending.set(i, {resolve: res, reject: rej}); ws.send(JSON.stringify({id: i, method, params})); });
  const ev = async expr => { const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
  const shot = async name => { const r = await send('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64')); };
  const mouse = async (type, x, y, extra={}) => send('Input.dispatchMouseEvent', Object.assign({type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1}, extra));
  const clickAt = async (x, y) => { await mouse('mouseMoved', x, y); await sleep(60); await mouse('mousePressed', x, y); await sleep(40); await mouse('mouseReleased', x, y); };
  const rectOf = async sel => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; var r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,top:r.top,bottom:r.bottom,left:r.left,right:r.right};})()`);
  const viewport = async w => send('Emulation.setDeviceMetricsOverride', {width: w, height: w === 390 ? 844 : 900, deviceScaleFactor: 1, mobile: w === 390});
  let injectScriptId = null;
  const reloadWith = async source => {
    if (injectScriptId) { await send('Page.removeScriptToEvaluateOnNewDocument', {identifier: injectScriptId}); injectScriptId = null; }
    if (source) {
      const r = await send('Page.addScriptToEvaluateOnNewDocument', {source});
      injectScriptId = r.identifier;
    }
    await send('Page.reload', {ignoreCache: true});
    await sleep(1700);
  };
  const openMenu = async () => {
    await ev(`(function(){ var g=document.getElementById('gateScreen'); if(g) g.click(); return true; })()`);
    await sleep(300);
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
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await viewport(1366);
  await send('Page.navigate', {url: base});
  await sleep(1600);

  // ---- 1. 商店：12 件、新效果文案、点击购买 ----
  const meta1 = { v: 1, qi: 5000, owned: { qi_harvest: 1, plague_core: 2, still_vein: 1, wither_spring: 1, boon_stash: 1, boon_reroll: 1, boon_waive: 2 },
    equipped: { qi_harvest: true, plague_core: true, still_vein: true, wither_spring: true, boon_stash: true, boon_reroll: true, boon_waive: true },
    firstWins: { normal: true }, wins: 1, runs: 2 };
  await ev(`localStorage.setItem('pandemic-web-meta', ${JSON.stringify(JSON.stringify(meta1))}); localStorage.removeItem('pandemic-web-autosave'); true`);
  await reloadWith(null);
  await openMenu();
  await ev(`document.getElementById('menuShopBtn').click(); true`);
  await sleep(300);
  const shop1 = await ev(`(function(){
    var cards=[].slice.call(document.querySelectorAll('#shopList .meta-card'));
    var byId={};
    cards.forEach(function(c){
      var btn=c.querySelector('[data-shop-buy]');
      byId[btn.getAttribute('data-shop-buy')]={owned:c.classList.contains('owned'), name:(c.querySelector('.meta-name')||{}).textContent, effect:(c.querySelector('.meta-effect')||{}).textContent, btn:btn.textContent, disabled:btn.disabled};
    });
    var r=document.getElementById('shopScreen').getBoundingClientRect();
    var cardsOut=cards.filter(function(c){var b=c.getBoundingClientRect(); return b.right>window.innerWidth+0.5 || b.left<-0.5;}).length;
    var emptyEff=cards.filter(function(c){var t=(c.querySelector('.meta-effect')||{}).textContent||''; return !t.trim() || t.indexOf('undefined')>=0;}).length;
    return { hidden: document.getElementById('shopScreen').hidden, count: cards.length, qi: document.getElementById('shopQi').textContent,
      cardsOut: cardsOut, emptyEff: emptyEff, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, byId: byId };
  })()`);
  console.log('SHOP-DESKTOP', JSON.stringify(shop1));
  await shot('ext-shop-desktop.png');

  // 点击购买 gold_rot
  await ev(`document.querySelector('button[data-shop-buy="gold_rot"]').click(); true`);
  await sleep(200);
  const bought = await ev(`(function(){
    var meta=JSON.parse(localStorage.getItem('pandemic-web-meta'));
    var card=document.querySelector('button[data-shop-buy="gold_rot"]').closest('.meta-card');
    return { msg: document.getElementById('shopMsg').textContent, qi: document.getElementById('shopQi').textContent,
      owned: meta.owned.gold_rot, equipped: meta.equipped.gold_rot, qiSaved: meta.qi,
      cardOwned: card.classList.contains('owned'), effect: card.querySelector('.meta-effect').textContent };
  })()`);
  console.log('SHOP-BUY', JSON.stringify(bought));

  // ---- 2. 仓库 ----
  await ev(`document.getElementById('shopBackBtn').click(); true`);
  await sleep(200);
  await ev(`document.getElementById('menuVaultBtn').click(); true`);
  await sleep(300);
  const vault = await ev(`(function(){
    var cards=[].slice.call(document.querySelectorAll('#vaultList .meta-card'));
    var out=cards.filter(function(c){var b=c.getBoundingClientRect(); return b.right>window.innerWidth+0.5 || b.left<-0.5;}).length;
    return { hidden: document.getElementById('vaultScreen').hidden, count: cards.length,
      summary: document.getElementById('vaultSummary').textContent,
      effects: cards.map(function(c){ return c.querySelector('.meta-name').textContent + '｜' + c.querySelector('.meta-effect').textContent; }),
      out: out, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('VAULT-DESKTOP', JSON.stringify(vault));
  await shot('ext-vault-desktop.png');

  // ---- 3. 举疫旗页加成摘要 ----
  await ev(`document.getElementById('vaultBackBtn').click(); true`);
  await sleep(200);
  await ev(`document.getElementById('menuStartBtn').click(); true`);
  await sleep(300);
  const setup = await ev(`(function(){
    var e=document.getElementById('setupBonus');
    return { setupHidden: document.getElementById('setupScreen').hidden, bonusHidden: e.hidden, bonus: e.textContent, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('SETUP-BONUS', JSON.stringify(setup));
  await shot('ext-setup-desktop.png');

  // ---- 4. 机缘层：每卡刷新 2 次、暂存上限 4、放弃上限 4 ----
  const makeBoonSave = await ev(`(function(){
    var meta=JSON.parse(localStorage.getItem('pandemic-web-meta'));
    var g=window.Engine.createGame({seed: 20261227, difficulty: 'normal', meta: meta});
    g.start('qinglan');
    g.state.totalInfectedEver = 1000;
    g.tick();
    var save=g.exportSave();
    localStorage.setItem('pandemic-web-autosave', JSON.stringify(save));
    return { offer: !!save.state.boonOffer, rerolls: save.state.boonOffer ? save.state.boonOffer.options.map(function(o){return o.rerollsLeft;}) : [],
      stashMax: save.state.boonStashMax, rerollBonus: save.state.boonRerollBonus, waiveMax: save.state.boonWaiveMax, qiGain: save.state.qiGainMult };
  })()`);
  console.log('BOON-SAVE', JSON.stringify(makeBoonSave));
  const boonSaveStr = await ev(`localStorage.getItem('pandemic-web-autosave')`);
  await reloadWith(`try{localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(boonSaveStr)});}catch(e){}`);
  await resumeFromMenu();
  const boon1 = await ev(`(function(){
    var layer=document.getElementById('boonLayer');
    var cards=[].slice.call(document.querySelectorAll('#boonCards .boon-card'));
    var out=cards.filter(function(c){var b=c.getBoundingClientRect(); return b.right>window.innerWidth+0.5 || b.left<-0.5;}).length;
    return { hidden: layer.hidden, cards: cards.length, sub: document.getElementById('boonSub').textContent,
      waive: document.getElementById('boonWaiveLeft').textContent, stash: document.getElementById('boonStashCount').textContent,
      rerollBtns: cards.map(function(c){return c.querySelector('.boon-reroll').textContent + '/' + c.querySelector('.boon-reroll').disabled;}),
      out: out, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('BOON-LAYER', JSON.stringify(boon1));
  await shot('ext-boon-desktop.png');
  // 刷新两次后按钮禁用
  await ev(`(function(){ document.querySelector('[data-reroll="0"]').click(); document.querySelector('[data-reroll="0"]').click(); return true; })()`);
  await sleep(200);
  const rerolled = await ev(`(function(){
    var b=document.querySelector('[data-reroll="0"]');
    return { text: b.textContent, disabled: b.disabled };
  })()`);
  console.log('BOON-REROLL2', JSON.stringify(rerolled));
  // 暂存一条后打开机缘弹层
  await ev(`document.getElementById('boonStashBtn').click(); true`);
  await sleep(250);
  const stashed = await ev(`(function(){
    var layer=document.getElementById('boonLayer');
    document.getElementById('openBoons').click();
    var modal=document.getElementById('boonsModal');
    return { layerHidden: layer.hidden, modalHidden: modal.hidden, status: document.getElementById('boonsStatus').textContent, body: document.getElementById('boonsBody').textContent };
  })()`);
  console.log('BOON-STASH', JSON.stringify({ layerHidden: stashed.layerHidden, modalHidden: stashed.modalHidden, status: stashed.status, hasStashHead: stashed.body.includes('暂存机缘（1/4）') }));

  // ---- 5. 结局灵气明细：聚灵玉壶 +24%、首通不另乘 ----
  const meta2 = { v: 1, qi: 100, owned: { qi_harvest: 3 }, equipped: { qi_harvest: true }, firstWins: { normal: true }, wins: 1, runs: 2 };
  await ev(`localStorage.setItem('pandemic-web-meta', ${JSON.stringify(JSON.stringify(meta2))}); true`);
  const choiceSave = await ev(`(function(){
    var meta=JSON.parse(localStorage.getItem('pandemic-web-meta'));
    var g=window.Engine.createGame({seed: 20261224, difficulty: 'normal', meta: meta});
    g.start('qinglan');
    g.state.regions.forEach(function(r){ if(!r.infectedEver){ var c=Math.min(100, r.S); r.S-=c; r.I+=c; r.infectedEver=true; } });
    g.state.totalInfectedEver = 1e4;
    g.state.day = 300;
    g.state.phase = 'choice';
    var save=g.exportSave();
    localStorage.setItem('pandemic-web-autosave', JSON.stringify(save));
    return { qiGain: save.state.qiGainMult, day: save.state.day };
  })()`);
  console.log('ENDING-SAVE', JSON.stringify(choiceSave));
  const choiceSaveStr = await ev(`localStorage.getItem('pandemic-web-autosave')`);
  await reloadWith(`try{localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(choiceSaveStr)}); localStorage.setItem('pandemic-web-meta', ${JSON.stringify(JSON.stringify(meta2))});}catch(e){}`);
  await resumeFromMenu();
  await sleep(600);
  const realmVisible = await ev(`(function(){ var r=document.getElementById('realmLayer'); return { hidden: r.hidden, opts: document.querySelectorAll('#realmChoices .realm-option').length }; })()`);
  console.log('REALM-VISIBLE', JSON.stringify(realmVisible));
  const rm = await rectOf('.realm-option.mortal');
  await clickAt(rm.x, rm.y);
  await sleep(400);
  const armed = await ev(`(function(){ return { confirm: document.getElementById('realmLayer').dataset.confirm || null, armed: document.querySelector('.realm-option.mortal').classList.contains('arming') }; })()`);
  console.log('MORTAL-ARMED', JSON.stringify(armed));
  await clickAt(rm.x, rm.y);
  await sleep(900);
  const ending = await ev(`(function(){
    var m=document.getElementById('endingModal');
    var meta=JSON.parse(localStorage.getItem('pandemic-web-meta'));
    return { hidden: m.hidden, title: document.getElementById('endingTitle').textContent,
      qiHidden: document.getElementById('endingQi').hidden, qiHtml: document.getElementById('endingQi').innerText,
      metaQi: meta.qi, metaWins: meta.wins, metaRuns: meta.runs, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('ENDING-QI', JSON.stringify(ending));
  await shot('ext-ending-desktop.png');

  // ---- 6. 390 移动端：商店 / 仓库 / 机缘层 ----
  if (injectScriptId) { await send('Page.removeScriptToEvaluateOnNewDocument', {identifier: injectScriptId}); injectScriptId = null; }
  await viewport(390);
  await ev(`localStorage.setItem('pandemic-web-meta', ${JSON.stringify(JSON.stringify(meta1))}); localStorage.removeItem('pandemic-web-autosave'); true`);
  await send('Page.navigate', {url: base + '?mobile=1'});
  await sleep(1700);
  await openMenu();
  await ev(`document.getElementById('menuShopBtn').click(); true`);
  await sleep(300);
  const shopM = await ev(`(function(){
    var cards=[].slice.call(document.querySelectorAll('#shopList .meta-card'));
    var out=cards.filter(function(c){var b=c.getBoundingClientRect(); return b.right>window.innerWidth+0.5 || b.left<-0.5;}).length;
    return { count: cards.length, out: out, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('SHOP-MOBILE', JSON.stringify(shopM));
  await shot('ext-shop-mobile.png');
  await ev(`document.getElementById('shopBackBtn').click(); true`);
  await sleep(200);
  await ev(`document.getElementById('menuVaultBtn').click(); true`);
  await sleep(300);
  const vaultM = await ev(`(function(){
    var cards=[].slice.call(document.querySelectorAll('#vaultList .meta-card'));
    var out=cards.filter(function(c){var b=c.getBoundingClientRect(); return b.right>window.innerWidth+0.5 || b.left<-0.5;}).length;
    return { count: cards.length, out: out, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('VAULT-MOBILE', JSON.stringify(vaultM));
  // 移动端机缘层
  const makeBoonSaveM = await ev(`(function(){
    var meta=JSON.parse(localStorage.getItem('pandemic-web-meta'));
    var g=window.Engine.createGame({seed: 20261227, difficulty: 'normal', meta: meta});
    g.start('qinglan');
    g.state.totalInfectedEver = 1000;
    g.tick();
    localStorage.setItem('pandemic-web-autosave', JSON.stringify(g.exportSave()));
    return localStorage.getItem('pandemic-web-autosave');
  })()`);
  await reloadWith(`try{localStorage.setItem('pandemic-web-autosave', ${JSON.stringify(makeBoonSaveM)});}catch(e){}`);
  await resumeFromMenu();
  const boonM = await ev(`(function(){
    var layer=document.getElementById('boonLayer');
    var cards=[].slice.call(document.querySelectorAll('#boonCards .boon-card'));
    var out=cards.filter(function(c){var b=c.getBoundingClientRect(); return b.right>window.innerWidth+0.5 || b.left<-0.5;}).length;
    return { hidden: layer.hidden, cards: cards.length, out: out, sub: document.getElementById('boonSub').textContent,
      waive: document.getElementById('boonWaiveLeft').textContent, stash: document.getElementById('boonStashCount').textContent,
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
  })()`);
  console.log('BOON-MOBILE', JSON.stringify(boonM));
  await shot('ext-boon-mobile.png');

  console.log('ERRORS', JSON.stringify(errors));
  ws.close(); chrome.kill(); srv.close();
}
main().catch(e => { console.error(e); process.exit(1); });
