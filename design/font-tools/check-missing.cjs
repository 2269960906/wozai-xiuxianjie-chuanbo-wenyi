const fontkit = require('fontkit');
const fs = require('fs');
const path = require('path');
const root = 'D:/agent workplace/wozai-xiuxianjie-chuanbo-wenyi';
const files = ['index.html'];
for (const d of ['src', 'tests', 'tools']) {
  const abs = path.join(root, d);
  if (fs.existsSync(abs)) for (const f of fs.readdirSync(abs)) if (/\.(js|mjs|css)$/.test(f)) files.push(path.join(d, f));
}
let chars = new Set();
for (const f of files) {
  const abs = path.join(root, f);
  if (!fs.existsSync(abs)) continue;
  for (const ch of fs.readFileSync(abs, 'utf8')) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x4e00 && cp <= 0x9fff) chars.add(ch);
  }
}
console.log('total CJK chars in project:', chars.size);
for (const ff of ['MaShanZheng-subset', 'LXGWWenKai-Regular-subset', 'LXGWWenKai-Medium-subset', 'NotoSansSC-subset']) {
  const font = fontkit.openSync(path.join(root, 'fonts', ff + '.woff2'));
  const have = new Set(font.characterSet);
  const missing = [...chars].filter(ch => !have.has(ch.codePointAt(0)));
  console.log(ff, '| entries:', font.characterSet.length, '| missing:', missing.length, '|', missing.join(''));
}
