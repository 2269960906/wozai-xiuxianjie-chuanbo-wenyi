// 天庭·九重天叠绘标注图：v4 无字底图 + B1 十六宫坐标（1000×551 逻辑系）叠绘方印节点/宫名/云路云桥
// 节点语义（两界规范 v2 §4）：方印=朱砂印泥、大罗宫双廓；同层云路=天青细实线、相邻重天门云桥=松烟墨顿挫虚线
// 用法：node design/tools/build-ink-heaven-map.mjs → 无头 Chrome 截图 ink-heaven-map-annotated.svg
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const W = 1792, H = 1024;
const SX = W / 1000, SY = H / 551;
const X = (x) => +(x * SX).toFixed(1);
const Y = (y) => +(y * SY).toFixed(1);

// 十六宫（逻辑坐标，锚定底图实际殿宇；上=一重天，下=九重天首染入口）
const NODES = [
  { id: 'daluo',    layer: '一重天·大罗天', name: '大罗宫',    x: 536, y: 108, glyph: '罗', main: true,  label: 'above' },
  { id: 'lingxiao', layer: '二重天·凌霄天', name: '凌霄宝殿',  x: 452, y: 165, glyph: '霄' },
  { id: 'tongming', layer: '二重天·凌霄天', name: '通明殿',    x: 622, y: 180, glyph: '明' },
  { id: 'yaochi',   layer: '三重天·瑶池天', name: '瑶池',      x: 345, y: 200, glyph: '瑶', label: 'left' },
  { id: 'pantao',   layer: '三重天·瑶池天', name: '蟠桃园',    x: 725, y: 222, glyph: '蟠' },
  { id: 'doushuai', layer: '四重天·兜率天', name: '兜率宫',    x: 215, y: 238, glyph: '兜', label: 'left' },
  { id: 'danfang',  layer: '四重天·兜率天', name: '丹房',      x: 391, y: 250, glyph: '丹' },
  { id: 'tianhe',   layer: '五重天·广寒天', name: '天河渡',    x: 435, y: 305, glyph: '河' },
  { id: 'guanghan', layer: '五重天·广寒天', name: '广寒宫',    x: 120, y: 330, glyph: '寒' },
  { id: 'doubu',    layer: '六重天·星斗天', name: '斗部星宫',  x: 786, y: 340, glyph: '斗', label: 'left' },
  { id: 'ziwei',    layer: '六重天·星斗天', name: '紫微垣',    x: 700, y: 380, glyph: '微' },
  { id: 'leibu',    layer: '七重天·雷部天', name: '雷部',      x: 270, y: 405, glyph: '雷' },
  { id: 'leichi',   layer: '七重天·雷部天', name: '雷池',      x: 150, y: 445, glyph: '池', label: 'left' },
  { id: 'nantian',  layer: '八重天·南天门', name: '南天门',    x: 463, y: 420, glyph: '天' },
  { id: 'jieyin',   layer: '九重天·接引天', name: '接引云台',  x: 635, y: 462, glyph: '引' },
  { id: 'yunmen',   layer: '九重天·接引天', name: '云门关',    x: 475, y: 482, glyph: '关', label: 'below' }
];
const byId = Object.fromEntries(NODES.map(n => [n.id, n]));

// 同层云路（天青细实线）
const SAME = [
  ['lingxiao', 'tongming'], ['yaochi', 'pantao'], ['doushuai', 'danfang'],
  ['tianhe', 'guanghan'], ['doubu', 'ziwei'], ['leibu', 'leichi'], ['jieyin', 'yunmen']
];
// 相邻重天门云桥（松烟墨顿挫虚线，一↔二 … 八↔九）
const BRIDGES = [
  ['daluo', 'lingxiao'], ['daluo', 'tongming'],
  ['lingxiao', 'yaochi'], ['tongming', 'pantao'],
  ['yaochi', 'doushuai'], ['pantao', 'danfang'],
  ['doushuai', 'guanghan'], ['danfang', 'tianhe'],
  ['tianhe', 'ziwei'], ['tianhe', 'doubu'],
  ['ziwei', 'leibu'],
  ['leibu', 'nantian'], ['leichi', 'nantian'],
  ['nantian', 'yunmen'], ['nantian', 'jieyin']
];

const parts = [];
parts.push(`<image href="ink-heaven-base.png" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>`);

// 12% 安全区参考线（逻辑 y=66/485）
parts.push(`<line x1="0" y1="${Y(66)}" x2="${W}" y2="${Y(66)}" stroke="#8C8678" stroke-width="1" stroke-dasharray="3 9" opacity="0.5"/>`);
parts.push(`<line x1="0" y1="${Y(485)}" x2="${W}" y2="${Y(485)}" stroke="#8C8678" stroke-width="1" stroke-dasharray="3 9" opacity="0.5"/>`);

// 路线
const edge = (a, b, attrs) => `<line x1="${X(byId[a].x)}" y1="${Y(byId[a].y)}" x2="${X(byId[b].x)}" y2="${Y(byId[b].y)}" ${attrs}/>`;
parts.push('<g fill="none">' + BRIDGES.map(([a, b]) => edge(a, b, 'stroke="#1C1915" stroke-width="2.1" stroke-dasharray="14 6 4 6" opacity="0.72" stroke-linecap="round"')).join('') + '</g>');
parts.push('<g fill="none">' + SAME.map(([a, b]) => edge(a, b, 'stroke="#2E9BE6" stroke-width="1.8" opacity="0.9" stroke-linecap="round"')).join('') + '</g>');

// 节点：方印（朱砂印泥），大罗宫双廓
const SEAL = 30, SEAL_MAIN = 38;
for (const n of NODES) {
  const s = n.main ? SEAL_MAIN : SEAL;
  const cx = X(n.x), cy = Y(n.y);
  parts.push(`<g><rect x="${(cx - s / 2).toFixed(1)}" y="${(cy - s / 2).toFixed(1)}" width="${s}" height="${s}" rx="3" fill="#C43628" stroke="#571309" stroke-width="2"/>` +
    (n.main ? `<rect x="${(cx - s / 2 - 4).toFixed(1)}" y="${(cy - s / 2 - 4).toFixed(1)}" width="${s + 8}" height="${s + 8}" rx="4" fill="none" stroke="#C43628" stroke-width="1.6" opacity="0.85"/>` : '') +
    `<text x="${cx}" y="${(cy + (n.main ? 9 : 7.5)).toFixed(1)}" text-anchor="middle" font-family="KaiTi,STKaiti,serif" font-size="${n.main ? 24 : 19}" font-weight="700" fill="#F5F1E8">${n.glyph}</text></g>`);
}

// 宫名标签（纸色描边衬底）
const LABEL_FONT = 'font-family="KaiTi,STKaiti,serif" font-size="19" fill="#1C1915" stroke="#F5F1E8" stroke-width="4" paint-order="stroke"';
for (const n of NODES) {
  const cx = X(n.x), cy = Y(n.y), half = (n.main ? SEAL_MAIN : SEAL) / 2;
  let t;
  if (n.label === 'above') t = `<text x="${cx.toFixed(1)}" y="${(cy - half - 12).toFixed(1)}" text-anchor="middle" ${LABEL_FONT}>${n.name}（${n.layer}）</text>`;
  else if (n.label === 'below') t = `<text x="${cx.toFixed(1)}" y="${(cy + half + 22).toFixed(1)}" text-anchor="middle" ${LABEL_FONT}>${n.name}</text>`;
  else if (n.label === 'left') t = `<text x="${(cx - half - 10).toFixed(1)}" y="${(cy + 6).toFixed(1)}" text-anchor="end" ${LABEL_FONT}>${n.name}</text>`;
  else t = `<text x="${(cx + half + 10).toFixed(1)}" y="${(cy + 6).toFixed(1)}" text-anchor="start" ${LABEL_FONT}>${n.name}</text>`;
  parts.push(t);
}

// 图例
parts.push(`<g>
<rect x="34" y="${H - 96}" width="30" height="30" rx="3" fill="#C43628" stroke="#571309" stroke-width="2"/>
<text x="76" y="${H - 76}" ${LABEL_FONT}>宫印（方印·朱砂），双廓=大罗宫</text>
<line x1="40" y1="${H - 48}" x2="120" y2="${H - 48}" stroke="#2E9BE6" stroke-width="1.8"/>
<text x="132" y="${H - 43}" ${LABEL_FONT}>同层云路</text>
<line x1="240" y1="${H - 48}" x2="320" y2="${H - 48}" stroke="#1C1915" stroke-width="2.1" stroke-dasharray="14 6 4 6"/>
<text x="332" y="${H - 43}" ${LABEL_FONT}>天门云桥（逐层而启）</text>
<text x="560" y="${H - 43}" ${LABEL_FONT}>疫自九重天·云门关首染，向上推进 · 坐标 1000×551 逻辑系</text>
</g>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#F5F1E8"/>
${parts.join('\n')}
</svg>`;
const out = join(here, '../realm-concepts/ink-heaven-map-annotated.svg');
writeFileSync(out, svg, 'utf8');
console.log('written:', out);
