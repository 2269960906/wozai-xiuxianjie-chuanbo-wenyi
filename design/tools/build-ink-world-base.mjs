// 人界运行底图换墨：ink-mortal-base 水墨衬底 + 暮港纸色海湾 + 补画墨岛（无节点/标签/航线），
// 输出 SVG 供无头 Chrome 截图，再压成 assets/world-map.jpg
// 色斑修复（2026-12-25）：海湾由锐边椭圆改为不规则岸线+羽化+水纹；墨岛改为双档岩色+洇墨边+笔触纹理
// 用法：node design/tools/build-ink-world-base.mjs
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

const ISLETS = [
  { id: 'shiqiao', r: 24 }, { id: 'hupo', r: 22 }, { id: 'wuyin', r: 14 },
  { id: 'cangyu', r: 15 }, { id: 'henglang', r: 15 }, { id: 'yanhu', r: 20 },
  { id: 'zhenzhu', r: 17 }, { id: 'huoshan', r: 17 }, { id: 'chaoxi', r: 15 },
  { id: 'qiling', r: 15 }, { id: 'luoyan', r: 14 }, { id: 'bailing', r: 13 }
];
const INLETS = [{ id: 'mugang', rx: 55, ry: 22, dx: -40 }];

const byId = {};
for (const r of data.REGIONS) byId[r.id] = r;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 不规则卵石轮廓：n 顶点 + 半径抖动 + Q 平滑
function blobPath(cx, cy, rx, ry, seed, opts) {
  const o = opts || {};
  const rnd = mulberry32(seed);
  const n = o.n || 10, lo = o.lo ?? 0.68, hi = o.hi ?? 0.52;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    const rad = lo + rnd() * hi;
    pts.push([cx + Math.cos(ang) * rx * rad, cy + Math.sin(ang) * ry * rad, ang]);
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    d += ` Q ${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  return { d: d + ' Z', pts };
}

const parts = [];
parts.push(`<image href="ink-mortal-base.png" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>`);

// 1) 暮港纸色海湾：不规则岸线、冷调水面、环缘浅滩晕、湾内水纹
for (const t of INLETS) {
  const r = byId[t.id];
  const cx = px(r) + t.dx * SX, cy = py(r);
  const bay = blobPath(cx, cy, t.rx * SX, t.ry * SY, 7000 + Math.round(cx), { n: 16, lo: 0.72, hi: 0.5 });
  parts.push(`<path d="${bay.d}" fill="#D5C2A5" filter="url(#feather)"/>`);
  // 环缘浅滩：同轮廓粗描淡青灰再虚化，海面侧自然融掉，陆面侧成洇边
  parts.push(`<path d="${bay.d}" fill="none" stroke="#A9B7C2" stroke-opacity="0.32" stroke-width="7" filter="url(#bleed)"/>`);
  // 湾内三四笔淡青水纹
  const rnd = mulberry32(Math.round(cx * 7 + cy));
  for (let i = 0; i < 4; i++) {
    const wx = cx + (rnd() - 0.4) * t.rx * SX * 0.85, wy = cy + (rnd() - 0.5) * t.ry * SY * 0.8;
    const wl = 10 + rnd() * 14;
    parts.push(`<path d="M ${wx.toFixed(1)} ${wy.toFixed(1)} q ${(wl / 2).toFixed(1)} -3 ${wl.toFixed(1)} 0" fill="none" stroke="#7E93A6" stroke-opacity="0.5" stroke-width="1.1" stroke-linecap="round"/>`);
  }
}

// 2) 补画墨岛：洇墨光晕 + 双档岩色渐变石体 + 墨线勾边 + 淡色笔触
ISLETS.forEach((s, i) => {
  const r = byId[s.id];
  const cx = px(r), cy = py(r), rr = s.r * SX;
  const blob = blobPath(cx, cy, rr, rr * 0.88, 1000 + i * 77, { n: 11, lo: 0.66, hi: 0.56 });
  const halo = blobPath(cx, cy + rr * 0.1, rr * 1.3, rr * 1.15, 1000 + i * 77, { n: 11, lo: 0.66, hi: 0.56 });
  parts.push(`<path d="${halo.d}" fill="#8C8678" opacity="0.3" filter="url(#bleed)"/>`);
  parts.push(`<path d="${blob.d}" fill="url(#rockGrad)" opacity="0.94" stroke="#1C1915" stroke-opacity="0.8" stroke-width="1.3"/>`);
  const rnd = mulberry32(2000 + i * 31);
  for (let k = 0; k < 3; k++) {
    const ang = rnd() * Math.PI * 2, dist = rr * (0.15 + rnd() * 0.4);
    const tx = cx + Math.cos(ang) * dist, ty = cy + Math.sin(ang) * dist * 0.85;
    const tl = rr * (0.25 + rnd() * 0.3);
    parts.push(`<path d="M ${(tx - tl / 2).toFixed(1)} ${ty.toFixed(1)} l ${tl.toFixed(1)} ${(-tl * 0.25).toFixed(1)}" fill="none" stroke="#A39B89" stroke-opacity="0.55" stroke-width="1" stroke-linecap="round"/>`);
  }
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<filter id="feather" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.8"/></filter>
<filter id="bleed" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="4"/></filter>
<linearGradient id="rockGrad" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#6B6558"/><stop offset="0.55" stop-color="#4C463C"/><stop offset="1" stop-color="#332F26"/>
</linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="#E5DCC7"/>
${parts.join('\n')}
</svg>`;

const out = join(here, '../realm-concepts/ink-world-base.svg');
writeFileSync(out, svg, 'utf8');
console.log('written:', out);
