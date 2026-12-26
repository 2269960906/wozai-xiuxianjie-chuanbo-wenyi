// 人界水墨概念图叠绘：AI 水墨底图 + data.js 真实坐标节点/航线，输出 SVG
// 用法：node design/tools/build-ink-mortal-map.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const data = require(join(here, '../../wozai-xiuxianjie-chuanbo-wenyi/src/data.js'));

const W = 1792, H = 1024;
const SX = W / 1000, SY = H / 551;
const px = (r) => r.x * SX;
const py = (r) => r.y * SY;

const GROUP_COLOR = Object.fromEntries(data.GROUPS.map(g => [g.id, g.color]));
const _OLD = {
  frost: '#5C87A0', dusk: '#A0673F', east: '#B4543F',
  verdant: '#5F8A5C', sun: '#9A7B33', ring: '#6B5B95'
};

// 底图上会落进海里的「屿/镇/湾」节点 → 补画墨色小岛（逻辑坐标半径，宁小勿大）
const ISLETS = [
  { id: 'shiqiao', r: 24 }, { id: 'hupo', r: 22 }, { id: 'wuyin', r: 14 },
  { id: 'cangyu', r: 15 }, { id: 'henglang', r: 15 }, { id: 'yanhu', r: 20 },
  { id: 'zhenzhu', r: 17 }, { id: 'huoshan', r: 17 }, { id: 'chaoxi', r: 15 },
  { id: 'qiling', r: 15 }, { id: 'luoyan', r: 14 }, { id: 'bailing', r: 13 }
];
// 暮港为西陆海港：从西岸刻入一道纸色海湾，使节点落在岸线
const INLETS = [{ id: 'mugang', rx: 55, ry: 22, dx: -40 }];

const byId = {};
for (const r of data.REGIONS) byId[r.id] = r;

// 确定性伪随机（mulberry32），小岛轮廓手绘抖动
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function isletPath(cx, cy, r, seed) {
  const rnd = mulberry32(seed);
  const n = 9, pts = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    const rad = r * (0.72 + rnd() * 0.5);
    pts.push([cx + Math.cos(ang) * rad * 1.15, cy + Math.sin(ang) * rad]);
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    d += ` Q ${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  return d + ' Z';
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const parts = [];

// 1) 底图
parts.push(`<image href="ink-mortal-base.png" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>`);

// 2) 纸色海湾（锐边，靠陆块轮廓自然成岸）
for (const t of INLETS) {
  const r = byId[t.id];
  parts.push(`<ellipse cx="${(px(r) + t.dx * SX).toFixed(1)}" cy="${py(r).toFixed(1)}" rx="${(t.rx * SX).toFixed(1)}" ry="${(t.ry * SY).toFixed(1)}" fill="#E5DCC7"/>`);
}

// 3) 补画小岛
ISLETS.forEach((s, i) => {
  const r = byId[s.id];
  parts.push(`<path d="${isletPath(px(r), py(r), s.r * SX, 1000 + i * 77)}" fill="#4C463C" opacity="0.85" stroke="#1C1915" stroke-width="1.2"/>`);
});

// 4) 航线
const line = (a, b) => `${px(byId[a]).toFixed(1)},${py(byId[a]).toFixed(1)} ${px(byId[b]).toFixed(1)},${py(byId[b]).toFixed(1)}`;
const land = data.ROUTES.filter(r => r.type === 'land');
const sea = data.ROUTES.filter(r => r.type === 'sea');
const air = data.ROUTES.filter(r => r.type === 'air');
const mkLines = (list, attrs) => `<g fill="none" ${attrs}>` + list.map(r => {
  const [p1, p2] = line(r.a, r.b).split(' ');
  const [x1, y1] = p1.split(',');
  const [x2, y2] = p2.split(',');
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
}).join('') + '</g>';
parts.push(mkLines(air, 'stroke="#8C8678" stroke-width="1.3" stroke-dasharray="2 6" opacity="0.7"'));
parts.push(mkLines(sea, 'stroke="#2E9BE6" stroke-width="1.5" stroke-dasharray="9 7" opacity="0.85"'));
parts.push(mkLines(land, 'stroke="#1C1915" stroke-width="1.7" opacity="0.8" stroke-linecap="round"'));

// 5) 节点 + 标签
const nodes = data.REGIONS.map((r, i) => {
  const x = px(r).toFixed(1), y = py(r).toFixed(1);
  const left = px(r) > W - 130;
  const tx = left ? (+x - 12).toFixed(1) : (+x + 12).toFixed(1);
  const anchor = left ? 'end' : 'start';
  return `<circle cx="${x}" cy="${y}" r="6.8" fill="${GROUP_COLOR[r.group]}" stroke="#1C1915" stroke-width="1.5"/>` +
    `<text x="${tx}" y="${(+y + 5).toFixed(1)}" text-anchor="${anchor}" font-family="KaiTi,STKaiti,serif" font-size="16" fill="#1C1915" stroke="#F5F1E8" stroke-width="3.6" paint-order="stroke">${esc(r.name)}</text>`;
}).join('');
parts.push(`<g>${nodes}</g>`);

// 6) 图例
const legend = data.GROUPS.map((g, i) =>
  `<circle cx="40" cy="${40 + i * 26}" r="7" fill="${g.color}" stroke="#1C1915" stroke-width="1.4"/>` +
  `<text x="56" y="${45 + i * 26}" font-family="KaiTi,STKaiti,serif" font-size="17" fill="#1C1915" stroke="#F5F1E8" stroke-width="3" paint-order="stroke">${esc(g.name)}</text>`
).join('');
parts.push(`<g>${legend}<text x="40" y="${H - 26}" font-family="KaiTi,STKaiti,serif" font-size="14" fill="#4C463C" stroke="#F5F1E8" stroke-width="3" paint-order="stroke">墨线=陆路 · 天青虚线=海路 · 灰点线=鹤路 · 节点坐标取自 src/data.js（1000×551）</text></g>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter></defs>
<rect width="${W}" height="${H}" fill="#E5DCC7"/>
${parts.join('\n')}
</svg>`;

const out = join(here, '../realm-concepts/ink-mortal-map-annotated.svg');
writeFileSync(out, svg, 'utf8');
console.log('written:', out);
