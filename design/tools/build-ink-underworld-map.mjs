// 地府·十殿与莲花池叠绘标注图：v4 无字底图 + B2 十八节点坐标（1000×551 逻辑系）叠绘大殿方印/地标圆墉/殿链冥途
// 节点语义（两界规范 v2 §4 + B2 美术包）：十殿=大殿方印+重色大字（画面主体），地标=圆墉；殿链=朱砂实线，冥途=枯墨（暗底用淡墨）实线，后门=朱砂虚线
// 用法：node design/tools/build-ink-underworld-map.mjs → 无头 Chrome 截图 ink-underworld-map-annotated.svg
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const W = 1792, H = 1024;
const SX = W / 1000, SY = H / 551;
const X = (x) => +(x * SX).toFixed(1);
const Y = (y) => +(y * SY).toFixed(1);

// 八地标（圆墉，逻辑坐标锚定底图建筑）
const LAND = [
  { id: 'guimen',  name: '鬼门关', x: 103, y: 129, note: '入口首染' },
  { id: 'huangquan', name: '黄泉路', x: 218, y: 178 },
  { id: 'wangxiang', name: '望乡台', x: 273, y: 135 },
  { id: 'sansheng', name: '三生石', x: 313, y: 194 },
  { id: 'naihe',   name: '奈何桥', x: 346, y: 245 },
  { id: 'mengpo',  name: '孟婆亭', x: 251, y: 414 },
  { id: 'lianhua', name: '莲花池', x: 709, y: 406, azure: true, note: '地藏·失败条' },
  { id: 'lunhui',  name: '轮回台', x: 820, y: 108, label: 'left' }
];
// 十殿（大殿方印，链式排布：一殿近奈何桥、十殿近轮回台）
const HALLS = [
  { id: 'h1',  name: '一殿·秦广王殿', glyph: '秦', x: 346, y: 86 },
  { id: 'h2',  name: '二殿·楚江王殿', glyph: '楚', x: 407, y: 70 },
  { id: 'h3',  name: '三殿·宋帝王殿', glyph: '宋', x: 463, y: 94 },
  { id: 'h4',  name: '四殿·五官王殿', glyph: '五', x: 547, y: 68 },
  { id: 'h5',  name: '五殿·阎罗王殿', glyph: '阎', x: 575, y: 178 },
  { id: 'h6',  name: '六殿·卞城王殿', glyph: '卞', x: 642, y: 81 },
  { id: 'h7',  name: '七殿·泰山王殿', glyph: '泰', x: 742, y: 75 },
  { id: 'h8',  name: '八殿·都市王殿', glyph: '都', x: 848, y: 199 },
  { id: 'h9',  name: '九殿·平等王殿', glyph: '平', x: 781, y: 344 },
  { id: 'h10', name: '十殿·转轮王殿', glyph: '轮', x: 871, y: 145 }
];
const byId = Object.fromEntries([...LAND, ...HALLS].map(n => [n.id, n]));

// 地标区冥途：鬼门关→黄泉路→{望乡台,三生石,奈何桥}；望乡/三生→奈何桥；奈何桥→{孟婆亭,一殿}；孟婆亭→{莲花池,轮回台}
const PATHS = [
  ['guimen', 'huangquan'], ['huangquan', 'wangxiang'], ['huangquan', 'sansheng'], ['huangquan', 'naihe'],
  ['wangxiang', 'naihe'], ['sansheng', 'naihe'],
  ['naihe', 'mengpo'], ['naihe', 'h1'],
  ['mengpo', 'lianhua'], ['mengpo', 'lunhui']
];
// 十殿链 + 后门（九殿曾染疫后开启，不绕过殿链）
const CHAIN = HALLS.slice(0, -1).map((h, i) => [h.id, HALLS[i + 1].id]);
const BACKDOOR = [['h9', 'lunhui']];

const parts = [];
parts.push(`<image href="ink-underworld-base.png" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>`);

// 12% 安全区参考线（逻辑 y=66/485）
parts.push(`<line x1="0" y1="${Y(66)}" x2="${W}" y2="${Y(66)}" stroke="#E5DCC7" stroke-width="1" stroke-dasharray="3 9" opacity="0.35"/>`);
parts.push(`<line x1="0" y1="${Y(485)}" x2="${W}" y2="${Y(485)}" stroke="#E5DCC7" stroke-width="1" stroke-dasharray="3 9" opacity="0.35"/>`);

const edge = (a, b, attrs) => `<line x1="${X(byId[a].x)}" y1="${Y(byId[a].y)}" x2="${X(byId[b].x)}" y2="${Y(byId[b].y)}" ${attrs}/>`;
// 冥途（暗底淡墨实线）
parts.push('<g fill="none">' + PATHS.map(([a, b]) => edge(a, b, 'stroke="#B8AE98" stroke-width="2" opacity="0.75" stroke-linecap="round"')).join('') + '</g>');
// 后门（朱砂虚线）
parts.push('<g fill="none">' + BACKDOOR.map(([a, b]) => edge(a, b, 'stroke="#C43628" stroke-width="2.2" stroke-dasharray="9 7" opacity="0.9"')).join('') + '</g>');
// 十殿链（朱砂实线，画面主体）
parts.push('<g fill="none">' + CHAIN.map(([a, b]) => edge(a, b, 'stroke="#C43628" stroke-width="3.2" opacity="0.92" stroke-linecap="round"')).join('') + '</g>');

// 地标节点：圆墉（纸色底，莲花池天青廓呼应地藏）
for (const n of LAND) {
  const cx = X(n.x), cy = Y(n.y);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="13" fill="#EFE7D4" stroke="${n.azure ? '#2E9BE6' : '#4C463C'}" stroke-width="3"/>` +
    `<circle cx="${cx}" cy="${cy}" r="4" fill="${n.azure ? '#2E9BE6' : '#8E241A'}"/>`);
}
// 十殿节点：大殿方印 + 洇墨光晕 + 重色大字
const SEAL = 40;
for (const n of HALLS) {
  const cx = X(n.x), cy = Y(n.y);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="31" fill="#C43628" opacity="0.2" filter="url(#bleed)"/>` +
    `<rect x="${(cx - SEAL / 2).toFixed(1)}" y="${(cy - SEAL / 2).toFixed(1)}" width="${SEAL}" height="${SEAL}" rx="3" fill="#C43628" stroke="#F5F1E8" stroke-width="2.2"/>` +
    `<text x="${cx}" y="${(cy + 8.5).toFixed(1)}" text-anchor="middle" font-family="KaiTi,STKaiti,serif" font-size="24" font-weight="700" fill="#F5F1E8">${n.glyph}</text>`);
}

// 标签（纸色字 + 深墨衬环）
const LF = 'font-family="KaiTi,STKaiti,serif" font-size="19" fill="#EFE7D4" stroke="#1C1915" stroke-width="4.5" paint-order="stroke"';
const LF_HALL = 'font-family="KaiTi,STKaiti,serif" font-size="21" font-weight="700" fill="#F5F1E8" stroke="#1C1915" stroke-width="5" paint-order="stroke"';
for (const n of LAND) {
  const cx = X(n.x), cy = Y(n.y);
  const label = n.note ? `${n.name}（${n.note}）` : n.name;
  if (n.label === 'left') parts.push(`<text x="${(cx - 21).toFixed(1)}" y="${(cy + 6).toFixed(1)}" text-anchor="end" ${LF}>${label}</text>`);
  else parts.push(`<text x="${(cx + 21).toFixed(1)}" y="${(cy + 6).toFixed(1)}" text-anchor="start" ${LF}>${label}</text>`);
}
for (const n of HALLS) {
  const cx = X(n.x), cy = Y(n.y);
  parts.push(`<text x="${cx.toFixed(1)}" y="${(cy + SEAL / 2 + 24).toFixed(1)}" text-anchor="middle" ${LF_HALL}>${n.name}</text>`);
}

// 图例
parts.push(`<g>
<rect x="34" y="${H - 92}" width="26" height="26" rx="3" fill="#C43628" stroke="#F5F1E8" stroke-width="1.8"/>
<text x="72" y="${H - 74}" ${LF}>十殿大殿方印（链式推进）</text>
<circle cx="300" cy="${H - 79}" r="11" fill="#EFE7D4" stroke="#4C463C" stroke-width="2.6"/>
<text x="320" y="${H - 74}" ${LF}>地标圆墉</text>
<line x1="420" y1="${H - 79}" x2="490" y2="${H - 79}" stroke="#C43628" stroke-width="3.2"/>
<text x="502" y="${H - 74}" ${LF}>殿链</text>
<line x1="570" y1="${H - 79}" x2="640" y2="${H - 79}" stroke="#B8AE98" stroke-width="2"/>
<text x="652" y="${H - 74}" ${LF}>冥途</text>
<line x1="730" y1="${H - 79}" x2="800" y2="${H - 79}" stroke="#C43628" stroke-width="2.2" stroke-dasharray="9 7"/>
<text x="812" y="${H - 74}" ${LF}>轮回台后门（九殿曾染疫启）</text>
<text x="34" y="${H - 34}" ${LF}>疫自鬼门关首染，黄泉朱砂笔带为路 · 莲花池进度满＝地藏苏醒 · 坐标 1000×551 逻辑系</text>
</g>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><filter id="bleed" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter></defs>
<rect width="${W}" height="${H}" fill="#1C1915"/>
${parts.join('\n')}
</svg>`;
const out = join(here, '../realm-concepts/ink-underworld-map-annotated.svg');
writeFileSync(out, svg, 'utf8');
console.log('written:', out);
