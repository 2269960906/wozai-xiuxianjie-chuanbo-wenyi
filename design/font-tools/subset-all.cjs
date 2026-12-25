// 重跑字体子集：扫描 wozai-xiuxianjie-chuanbo-wenyi 实际用字 ∪ 旧子集已收录字符，生成 4 个 woff2
const fontkit = require('fontkit');
const subsetFont = require('subset-font');
const fs = require('fs');
const path = require('path');

const root = 'D:/agent workplace/wozai-xiuxianjie-chuanbo-wenyi';
const jobs = [
  { src: 'originals/MaShanZheng-Regular.ttf', out: 'MaShanZheng-subset.woff2' },
  { src: 'originals/LXGWWenKai-Regular.ttf', out: 'LXGWWenKai-Regular-subset.woff2' },
  { src: 'originals/LXGWWenKai-Medium.ttf', out: 'LXGWWenKai-Medium-subset.woff2' },
  { src: 'originals/NotoSansSC.ttf', out: 'NotoSansSC-subset.woff2', variationAxes: { wght: { min: 400, max: 700, default: 400 } } },
];

// 1) 收集项目文本
let text = '';
text += fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const f of fs.readdirSync(path.join(root, 'src'))) text += fs.readFileSync(path.join(root, 'src', f), 'utf8');

// 2) 并入旧子集字符（不回退已覆盖用字）
const cps = new Set(text);
for (const j of jobs) {
  const oldPath = path.join(root, 'fonts', j.out.replace(/\.woff2$/, '') + '.woff2');
  if (fs.existsSync(oldPath)) for (const cp of fontkit.openSync(oldPath).characterSet) cps.add(String.fromCodePoint(cp));
}
const chars = [...cps].sort((a, b) => a.codePointAt(0) - b.codePointAt(0)).join('');
console.log('charset size:', cps.size);

(async () => {
  for (const j of jobs) {
    const buf = fs.readFileSync(path.resolve(__dirname, j.src));
    const opts = { targetFormat: 'woff2' };
    if (j.variationAxes) opts.variationAxes = j.variationAxes;
    const out = await subsetFont(buf, chars, opts);
    const dest = path.join(root, 'fonts', j.out);
    fs.writeFileSync(dest, out);
    console.log(j.out, (out.length / 1024).toFixed(0) + 'KB');
  }
})();
