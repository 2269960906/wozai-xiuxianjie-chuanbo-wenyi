import fontkit from 'fontkit';
import fs from 'fs';
import path from 'path';

const root = 'D:/agent workplace/wozai-xiuxianjie-chuanbo-wenyi';
const files = ['index.html'];
for (const d of ['src', 'tests', 'tools']) {
  const abs = path.join(root, d);
  if (fs.existsSync(abs)) for (const f of fs.readdirSync(abs)) if (/\.(js|mjs|css)$/.test(f)) files.push(path.join(d, f));
}
files.push('src/styles.css');
let chars = new Set();
for (const f of files) {
  const abs = path.join(root, f);
  if (!fs.existsSync(abs)) continue;
  const text = fs.readFileSync(abs, 'utf8');
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c > 0x2000) chars.add(ch); // skip ascii/space punctuation below
  }
}
const fontFiles = ['MaShanZheng-subset','LXGWWenKai-Regular-subset','LXGWWenKai-Medium-subset','NotoSansSC-subset'];
for (const ff of fontFiles) {
  const font = fontkit.openSync(path.join(root, 'fonts', ff + '.woff2'));
  const missing = [...chars].filter(ch => {
    const cp = ch.codePointAt(0);
    const g = font.glyphForCodePoint(cp);
    return cp >= 0x4e00 && cp <= 0x9fff && (!g || g.id === 0);
  });
  console.log(ff, 'cmap entries:', font.characterSet.length, 'missing CJK:', missing.length, missing.join(''));
}
