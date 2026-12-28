// 用 CDP 真实时钟驱动截图（headless virtual-time 下 rAF 不推进，无法截到脉冲/推进后的状态）
// 用法：node design/tools/capture-ui-revamp-cdp.mjs <before|after> [scene...]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const tag = process.argv[2] || 'after';
const only = process.argv.slice(3);
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const gameDir = join(root, 'wozai-xiuxianjie-chuanbo-wenyi');
const outDir = join(root, 'design/realm-concepts/ui-revamp');
mkdirSync(outDir, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const baseUrl = 'file:///D:/agent%20workplace/wozai-xiuxianjie-chuanbo-wenyi/';
const profileDir = join(tmpdir(), 'ui-revamp-chrome-' + process.pid);
mkdirSync(profileDir, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--autoplay-policy=no-user-gesture-required', '--mute-audio',
  '--remote-debugging-port=0', '--user-data-dir=' + profileDir, 'about:blank'
], { stdio: 'ignore' });

let portFile = join(profileDir, 'DevToolsActivePort');
for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
if (!existsSync(portFile)) { chrome.kill(); throw new Error('Chrome DevToolsActivePort 未出现'); }
const port = readFileSync(portFile, 'utf8').split('\n')[0].trim();
await sleep(200);
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = targets.find(t => t.type === 'page');
if (!page) { chrome.kill(); throw new Error('找不到 page target'); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let msgId = 0;
const pending = new Map();
const events = [];
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) rej(new Error(JSON.stringify(m.error))); else res(m.result);
  } else if (m.method) {
    events.push(m);
  }
};
function send(method, params = {}) {
  return new Promise((res, rej) => {
    const id = ++msgId;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error('eval error: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result && r.result.value;
}

await send('Page.enable');
await send('Runtime.enable');

async function setViewport(w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
}
async function load(url, waitMs) {
  events.length = 0;
  await send('Page.navigate', { url });
  // 等 load 事件（最多 4s），再额外等待
  const t0 = Date.now();
  while (!events.some(e => e.method === 'Page.loadEventFired') && Date.now() - t0 < 4000) await sleep(40);
  await sleep(waitMs);
}
async function shot(file) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(outDir, file), Buffer.from(r.data, 'base64'));
  console.log('shot', file);
}

const scenes = {
  async title(viewport) {
    await setViewport(1366, 900);
    await load(baseUrl + 'index.html', 1400);
    await shot(`${tag}-title-desktop.png`);
    await setViewport(375, 840);
    await load(baseUrl + 'index.html', 1200);
    await shot(`${tag}-title-narrow.png`);
  },
  async map(viewport) {
    await setViewport(1366, 900);
    await load(baseUrl + '_ui_map.html', 1250);
    await shot(`${tag}-map-desktop.png`);
    await setViewport(375, 840);
    await load(baseUrl + '_ui_map.html', 1250);
    await shot(`${tag}-map-narrow.png`);
  },
  async hud(viewport) {
    await setViewport(1366, 900);
    await load(baseUrl + '_ui_hud.html', 1000);
    await shot(`${tag}-hud-desktop.png`);
    await setViewport(375, 840);
    await load(baseUrl + '_ui_hud.html', 1000);
    await shot(`${tag}-hud-narrow.png`);
  },
  async tree(viewport) {
    await setViewport(1366, 900);
    await load(baseUrl + '_ui_tree.html', 900);
    await shot(`${tag}-tree-desktop.png`);
    await setViewport(375, 840);
    await load(baseUrl + '_ui_tree.html', 900);
    await shot(`${tag}-tree-narrow.png`);
  },
  async boon(viewport) {
    await setViewport(1366, 900);
    await load(baseUrl + '_ui_boon.html', 750);
    await shot(`${tag}-boon-desktop.png`);
    await setViewport(375, 840);
    await load(baseUrl + '_ui_boon.html', 750);
    await shot(`${tag}-boon-narrow.png`);
  },
  async omen(viewport) {
    await setViewport(1366, 900);
    await load(baseUrl + '_ui_omen.html', 750);
    await shot(`${tag}-omen-desktop.png`);
    await setViewport(375, 840);
    await load(baseUrl + '_ui_omen.html', 750);
    await shot(`${tag}-omen-narrow.png`);
  },
  async 'omen-live'() {
    await setViewport(1366, 900);
    await load(baseUrl + '_ui_omen_live.html', 1500);
    await shot(`${tag}-omen-live-desktop.png`);
  },
  async 'map-hover'() {
    await setViewport(1366, 900);
    await load(baseUrl + '_ui_map.html', 420);
    // 悬停到落雁屿（次日新感染地区附近），展示航线高亮 + 类型标注
    await evaluate(`(function(){
      var reg = WorldData.byId['luoyan'];
      var cv = document.getElementById('map');
      var rect = cv.getBoundingClientRect();
      var W = rect.width, H = rect.height;
      var MAP_H = 1000 * 1024 / 1792;
      var sc = Math.min((W - 20) / 1000, (H - 20) / MAP_H);
      var ox = (W - 1000 * sc) / 2, oy = (H - MAP_H * sc) / 2;
      var sx = ox + reg.x * sc, sy = oy + reg.y * sc;
      cv.dispatchEvent(new PointerEvent('pointermove', { clientX: rect.left + sx, clientY: rect.top + sy, bubbles: true, pointerType: 'mouse' }));
      return sx + ',' + sy;
    })()`);
    await sleep(250);
    await shot(`${tag}-map-hover-desktop.png`);
  }
};

try {
  for (const name of Object.keys(scenes)) {
    if (only.length && !only.includes(name)) continue;
    await scenes[name]();
  }
} finally {
  try { ws.close(); } catch (e) { /* ignore */ }
  chrome.kill();
  await sleep(200);
  try { rmSync(profileDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}
