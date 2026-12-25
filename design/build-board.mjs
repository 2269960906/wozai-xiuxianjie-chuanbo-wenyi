import fs from "node:fs";
import path from "node:path";

const ROOT = "D:/agent workplace";
const ASSETS = path.join(ROOT, "design/board-assets");

const b64 = {};
for (const k of ["a1","a2","a3","b1","b2","b3","c1","c2","c3"]) {
  b64[k] = fs.readFileSync(path.join(ASSETS, `${k}_thumb.jpg`)).toString("base64");
}

// ---- WCAG contrast helpers ----
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const lum = (hex) => {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contrast = (a, b) => {
  const l1 = lum(a), l2 = lum(b);
  return +(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
};

const schemes = [
  {
    id: "a",
    name: "宣纸淡墨",
    desc: "山水呼吸于宣纸——世界留白大，朱砂印泥只标记危机。低饱和高可读，适合长时间经营的桌面对局，也最贴近「仙人观局」的超然视角。",
    keywords: ["仙气留白", "宣纸", "朱砂印", "淡而有险"],
    font: "KaiTi",
    img_keys: ["a1", "a2", "a3"],
    img_labels: ["地图氛围", "卷轴推演", "印章特写"],
    primary: ["#5A6472", "#98A2AE", "#39414C", "#DDE2E8", "#242A33"],
    secondary: ["#C5453B", "#E29A92", "#8E2F27", "#F8E5E2", "#5C1B16"],
    btn_bg: "#C5453B", btn_color: "#FBF7EF",
    input_border: "#98A2AE",
    card_border: "#E5DCCB",
    tag_bg: "#F8E5E2", tag_color: "#8E2F27",
    toggle_bg: "#5A6472",
    surface: { page: "#F5F1E8", panel: "#EFE9DC", panel_raised: "#FAF6EC", overlay: "rgba(43,47,54,0.45)" },
    text: { heading: "#2B2F36", body: "#4A4E56", muted: "#9AA3AD", inverted: "#F5F1E8" },
    semantic: {
      infection: { base: "#C5453B", soft: "#E29A92", meaning: "疫毒/感染区" },
      death:     { base: "#5C1B16", soft: "#8E2F27", meaning: "死亡/黑印" },
      cure:      { base: "#3E7C8C", soft: "#A9CBD4", meaning: "解药/丹鼎司进度" },
      awareness: { base: "#A06E14", soft: "#E3CB92", meaning: "天下警觉" },
      resource:  { base: "#96742C", soft: "#E8DBB8", meaning: "疫元(DNA)" },
      blocked:   { base: "#39414C", soft: "#DDE2E8", meaning: "封关/闭关" }
    },
    branch: { spread: "#5F8A5C", symptom: "#C5453B", ability: "#33697B" },
    usage_ratio: "60 纸面 / 30 墨色 / 10 朱砂",
    map_language: {
      node: "直径14-22px 墨晕圆点，半径随人口开方缩放；边缘淡墨洇开(outside glow)；零号地区加朱砂细环+呼吸动画",
      diffusion: "感染率→径向渐变墨晕 overlay，opacity 0.15→0.45；重度感染区边缘出现干笔飞白噪点",
      land_route: "实笔短线(墨色, lineWidth 1.5, 端点圆头)",
      sea_route: "波纹线(长虚线 + 正弦微起伏, 青色 #3E7C8C)",
      air_route: "点划线( dash [6,3,1,3], 淡灰, 隐喻鹤路)",
      closure: "口岸上盖 12px 朱砂方印(旋转±6°随机)+对角划押线；解封=印章淡出",
      immunity: "淡青绿洗染(overlay 0.12)+留白边缘",
      awareness_band: "大陆组外缘墨色飘带，警觉升档则逐段加深"
    },
    component: {
      material: "宣纸底纹(两层极淡 linear-gradient 叠印)，面板直角细边——1px 墨线勾边+内侧淡影",
      radius: { sm: "2px", md: "4px", lg: "8px", seal: "0" },
      shadow: "0 2px 8px rgba(36,42,51,0.12)（墨雾漫射，禁硬投影）",
      panel: "背景 #EFE9DC，边 1px #E5DCCB，标题用楷体+左侧 3px 朱砂短竖线引首",
      button_primary: "#C5453B 底 #FBF7EF 字；hover 深一档 #B03A31；active 内凹(位移1px)；disabled 去饱和至 #D9CFC4 且字 #A8A094",
      button_ghost: "透明底 1px #5A6472 描边 #39414C 字；hover 淡墨洗 #DDE2E8",
      upgrade_card: "竖排名+费用(疫元计数金色)；三系顶边分别用 branch.spread/symptom/ability 色条 3px；已购=左上角小朱印",
      news_ticker: "木简条幅横滚：底 #E8DFC8，两端绳结纹，字 #4A4E56，急讯转朱砂字",
      dna_counter: "顶部右对齐：金色 #B8974A 数字+小篆感「疫元」标签(楷体)",
      modal: "宣纸卡居中+四周压暗 overlay，确认按钮朱砂、取消淡墨描边"
    },
    mobile_390: "地图上 52vh，下 48vh 抽屉三 tab(升级/news/总览)；升级卡片改双列；按钮热区≥44px；抽屉把手用墨条"
  },
  {
    id: "b",
    name: "焦墨金石",
    desc: "夜纸焦墨、金石铭文——疫出如古器铸纹的厚重玄幻叙事。暗底让高亮的疫变节点自带舞台感，适合强调压迫感与难度曲线。",
    keywords: ["焦墨枯笔", "金石铭文", "长夜氛围", "厚重"],
    font: "SimSun",
    img_keys: ["b1", "b2", "b3"],
    img_labels: ["墨夜山势", "铜纹舆图", "印泥焦墨"],
    primary: ["#B8974A", "#D8C38C", "#86692E", "#F0E6CD", "#4A3A18"],
    secondary: ["#A65B4A", "#C9907F", "#7A3E30", "#EFDCD4", "#47231A"],
    btn_bg: "#B8974A", btn_color: "#1B1E23",
    input_border: "#86692E",
    card_border: "#3A4048",
    tag_bg: "#2A2F36", tag_color: "#D8C38C",
    toggle_bg: "#B8974A",
    surface: { page: "#1B1E23", panel: "#24282F", panel_raised: "#2C313A", overlay: "rgba(10,12,15,0.65)" },
    text: { heading: "#F0E6CD", body: "#C9C3B4", muted: "#7C828C", inverted: "#1B1E23" },
    semantic: {
      infection: { base: "#D98A5A", soft: "#6B3A20", meaning: "疫毒/感染区" },
      death:     { base: "#D4534B", soft: "#5A1B17", meaning: "死亡/焦土" },
      cure:      { base: "#6FB3C0", soft: "#2E5963", meaning: "解药/丹鼎司进度" },
      awareness: { base: "#D9B23E", soft: "#6E5719", meaning: "天下警觉" },
      resource:  { base: "#E4C878", soft: "#4A3A18", meaning: "疫元(DNA)" },
      blocked:   { base: "#7C828C", soft: "#2A2F36", meaning: "封关/铁闸" }
    },
    branch: { spread: "#6FB3C0", symptom: "#D06A52", ability: "#B8974A" },
    usage_ratio: "70 夜墨 / 20 金文 / 10 铜赤",
    map_language: {
      node: "青铜圆锭：径向渐变(#3A4048→#1B1E23)+1px 金线外环；感染=环内渗出赤色辉光，随疫力增强",
      diffusion: "干笔皴染(不规则多边形噪声填充, 赤褐→透明)；重灾区可见龟裂纹理",
      land_route: "錾刻实线(暗金 1.5px + 1px 下缘高光模拟金属刻痕)",
      sea_route: "浪纹金线(dash + 微波浪路径)",
      air_route: "细金点线(1px, dash [2,4])",
      closure: "铁闸=口岸处两道平行短横杠(灰 #7C828C)+锁钮圆点；解除=闸杠上滑淡出",
      immunity: "青碧锈色晕染(#2E5963 overlay 0.25)",
      awareness_band: "陆组边缘铭文飘带(金字暗底)，警觉升档点亮更多铭文"
    },
    component: {
      material: "暗麻纸+器纹肌理(45°极淡重复斜纹)，面板 1px #3A4048 边+金线内嵌(1px #86692E inset 2px)",
      radius: { sm: "2px", md: "4px", lg: "6px", seal: "0" },
      shadow: "0 4px 12px rgba(0,0,0,0.5)（夜色深坠）",
      panel: "背景 #24282F，标题宋体加粗+字距 0.08em，饰以两端回纹角花(内联SVG)",
      button_primary: "#B8974A 底 #1B1E23 字；hover 提亮至 #C9A85B；active 压暗+内影；disabled 灰化 #4A4F57 字 #7C828C",
      button_ghost: "透明底 1px #86692E 描边 #D8C38C 字；hover 底色 #2C313A",
      upgrade_card: "铭文简牌：暗底金字，三系侧边竖排篆意标签用 branch 色；费用数字金色，不足时变 #7C828C",
      news_ticker: "青铜诏板：底 #2C313A 描金边，急讯金字闪烁一次后转常",
      dna_counter: "顶部金币计数：#E4C878 数字，增减时金粒子(3-5粒,600ms)汇聚/飞散",
      modal: "诏书展开式(上下缘卷轴杆)，确认金字、取消灰字"
    },
    mobile_390: "暗底 OLED 友好；地图上 55vh 金色节点在小屏放大 1.15x；抽屉深色贴底，tab 选中=金色下划线；触控目标≥44px"
  },
  {
    id: "c",
    name: "青绿矿色",
    desc: "石青石绿的舆图旧彩——六方大陆组天然按矿彩分区，信息最富、色相区隔最强。适合把「疆域图」本身做成主角的图鉴式玩法呈现。",
    keywords: ["青绿山水", "矿物颜料", "绢本设色", "疆域舆图"],
    font: "LXGW WenKai",
    img_keys: ["c1", "c2", "c3"],
    img_labels: ["青绿山卷", "矿彩海图", "颜料研石"],
    primary: ["#33697B", "#7FA3AF", "#1F4552", "#D7E3E8", "#122C36"],
    secondary: ["#5F8A5C", "#96B691", "#425F40", "#E2EBE0", "#263824"],
    btn_bg: "#33697B", btn_color: "#F4F1E6",
    input_border: "#7FA3AF",
    card_border: "#DACEB4",
    tag_bg: "#E2EBE0", tag_color: "#425F40",
    toggle_bg: "#5F8A5C",
    surface: { page: "#F2EDE0", panel: "#EAE3D2", panel_raised: "#F7F3E8", overlay: "rgba(18,44,54,0.45)" },
    text: { heading: "#22333A", body: "#3F4E54", muted: "#8B988F", inverted: "#F2EDE0" },
    semantic: {
      infection: { base: "#A84B36", soft: "#E4AC9D", meaning: "疫毒/感染区" },
      death:     { base: "#6E2B20", soft: "#A15C4C", meaning: "死亡/沉墨" },
      cure:      { base: "#2F6E80", soft: "#B4D4DD", meaning: "解药/丹鼎司进度" },
      awareness: { base: "#8F6A1C", soft: "#E6CF96", meaning: "天下警觉" },
      resource:  { base: "#7E6224", soft: "#DFCFA0", meaning: "疫元(DNA)" },
      blocked:   { base: "#425F40", soft: "#E2EBE0", meaning: "封关/山门" }
    },
    branch: { spread: "#4E93A6", symptom: "#BC5B45", ability: "#6B5B95" },
    usage_ratio: "55 绢底 / 30 青绿 / 15 赭点",
    map_language: {
      node: "矿彩圆印：石青#33697B 外环+石绿#5F8A5C 内芯双色叠印，边缘晕染 2px；人口大=环加粗",
      diffusion: "赭石晕染(暖褐→透明的柔边水渍形)；感染率驱动晕圈半径",
      land_route: "赭线实笔(#9A7B33, 1.5px)",
      sea_route: "青碧双细线(航道感, 间隔2px)",
      air_route: "白点青线(dash [1,4] 叠 0.5px 青底)",
      closure: "山门符=对勾形双线闸口(石绿)；海运=断锚点；空运=叉羽点",
      immunity: "浅青绿洗染 overlay 0.18",
      awareness_band: "陆组轮廓金泥描边随警觉加粗(0.5→2px)"
    },
    component: {
      material: "绢本底(极细网格纹理 2% 透明度)，面板描边用 1.5px 花青+外缘 1px 米色垫边",
      radius: { sm: "3px", md: "6px", lg: "10px", seal: "50%" },
      shadow: "0 3px 10px rgba(18,44,54,0.14)",
      panel: "背景 #EAE3D2，标题仿宋+花青色，角落压一枚小矿彩圆印作页脚",
      button_primary: "#33697B 底 #F4F1E6 字；hover #3E7A8E；active 深 #1F4552；disabled 灰绿 #A9B3A8 字 #F2EDE0",
      button_ghost: "透明底 1.5px #4E93A6 描边 #22333A 字；hover 淡青洗 #D7E3E8",
      upgrade_card: "设色册页卡：三系按 branch 色做卡头横幅(22px高白字)；已购=卡角矿彩圆印",
      news_ticker: "绢带条幅：底 #DFCFA0 淡赭，字 #3F4E56，急讯前缀赭点",
      dna_counter: "赭金数字 #9A7B33，标签「疫元」花青小字",
      modal: "册页翻开式，确认石青、取消绢白描边"
    },
    mobile_390: "地图上 50vh，节点环加粗至 2px 保小屏可辨；下 50vh 手风琴面板；三系卡头色在移动端的对比度复核过"
  }
];

const project_title = "《疫落九霄》（暂定名）— 古代玄幻疫情模拟 · 水墨古风视觉方向";
const persona_line = "玩家：策略休闲玩家（桌面浏览器 + 手机竖屏，后续或入抖音小游戏）";
const jtbd_line = "JTBD：把一场玄幻疫毒布向九州八荒，赶在天下一统闭关炼药之前令万灵俯首";

const BTN_PRIMARY = "释放疫毒";
const BTN_SECONDARY = "吐纳疫元";
const INPUT_PLACEHOLDER = "检索地域 · 云京城";
const CARD_TITLE = "琉璃港";
const CARD_DESC = "瘴气已破城垣";
const TAG_A = "传疫";
const TAG_B = "已染";

const LOCKED_CSS = `* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  font-family: "PingFang SC", -apple-system, sans-serif;
  background: #FFFFFF;
  color: #1F2937;
  padding: 48px 40px;
  min-height: 100vh;
}
.container { max-width: 100%; margin: 0 auto; }
.scheme-nav {
  display: flex;
  gap: 0;
  margin-bottom: 48px;
  border-bottom: 1px solid #D1D5DB;
}
.scheme-tab {
  padding: 10px 24px;
  font-size: 13px;
  font-weight: 400;
  color: #6B7280;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  transition: all 0.2s;
}
.scheme-tab:hover { color: #1F2937; }
.scheme-tab.active {
  color: #1F2937;
  font-weight: 600;
  border-bottom-color: #1F2937;
}
.scheme-panel { display: none; }
.scheme-panel.active { display: block; }
.mood-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 40px;
}
.mood-img {
  height: 100px;
  display: flex;
  align-items: flex-end;
  padding: 8px;
}
.mood-img span {
  font-size: 9px;
  color: #fff;
  background: rgba(0,0,0,0.4);
  padding: 2px 6px;
}
.row-type {
  display: flex;
  align-items: center;
}
.type-display {
  flex: 0 0 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.type-display .aa {
  font-size: 120px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -2px;
}
.type-display .font-name {
  font-size: 11px;
  color: #6B7280;
  margin-top: 10px;
}
.intro {
  flex: 1;
  padding-left: 40px;
}
.intro h2 {
  font-size: 15px;
  font-weight: 600;
  color: #1F2937;
  margin-bottom: 10px;
}
.intro p {
  font-size: 13px;
  color: #6B7280;
  line-height: 1.7;
  margin-bottom: 2px;
}
.intro .keywords {
  display: flex;
  gap: 6px;
  margin-top: 12px;
}
.intro .kw {
  font-size: 10px;
  padding: 2px 8px;
  border: 1px solid #D1D5DB;
  color: #4B5563;
}
.divider {
  height: 1px;
  background: #D1D5DB;
  margin: 40px 0;
}
.row-colors {
  display: flex;
  gap: 40px;
}
.row-colors > div {
  flex: 1;
  min-width: 25%;
}
.color-group {
  display: flex;
  gap: 0;
  height: 160px;
  width: 100%;
}
.color-strip {
  height: 100%;
}
.color-module-title {
  font-size: 11px;
  font-weight: 600;
  color: #6B7280;
  margin-bottom: 10px;
  text-transform: uppercase;
  letter-spacing: 1px;
}
.row-comps {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0;
}
.comp-col {
  padding: 0 15px;
  border-right: 1px solid #D1D5DB;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.comp-col:first-child { padding-left: 0; }
.comp-col:last-child { border-right: none; padding-right: 0; }
.comp-col-title {
  font-size: 10px;
  color: #6B7280;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  margin-bottom: 4px;
}
.btn {
  display: inline-block;
  padding: 6px 16px;
  font-size: 11px;
  font-weight: 600;
  border: none;
  cursor: pointer;
  text-align: center;
  white-space: nowrap;
}
.input-demo {
  padding: 6px 10px;
  border: 1px solid #D1D5DB;
  font-size: 11px;
  background: #F9FAFB;
  width: 120px;
  color: #6B7280;
}
.card-demo {
  border: 1px solid #D1D5DB;
  padding: 10px;
  max-width: 140px;
}
.card-demo .card-title {
  font-size: 11px;
  font-weight: 600;
  margin-bottom: 3px;
}
.card-demo .card-desc {
  font-size: 10px;
  color: #6B7280;
}
.tag {
  display: inline-block;
  padding: 2px 6px;
  font-size: 9px;
  font-weight: 500;
}
.toggle {
  width: 30px; height: 16px;
  border-radius: 8px;
  position: relative;
}
.toggle::after {
  content: '';
  position: absolute;
  width: 12px; height: 12px;
  background: #fff;
  border-radius: 50%;
  top: 2px; right: 2px;
}
.header {
  margin-bottom: 32px;
}
.header h1 {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 6px;
}
.header p {
  font-size: 12px;
  color: #6B7280;
}`;

function renderScheme(s, active) {
  let moodHtml = "";
  s.img_keys.forEach((key, i) => {
    moodHtml += `<div class="mood-img" style="background:url(data:image/jpeg;base64,${b64[key]}) center/cover no-repeat;"><span>${s.img_labels[i]}</span></div>\n`;
  });
  moodHtml += `<div class="mood-img" style="background:linear-gradient(135deg, ${s.primary[0]}, ${s.secondary[0]});"><span>色彩延伸</span></div>\n`;
  const flexes = [8, 4, 3, 2, 2];
  const pri = s.primary.map((c, i) => `<div class="color-strip" style="flex:${flexes[i]};background:${c};"></div>`).join("");
  const sec = s.secondary.map((c, i) => `<div class="color-strip" style="flex:${flexes[i]};background:${c};"></div>`).join("");
  const kw = s.keywords.map((k) => `<span class="kw">${k}</span>`).join("");
  return `<div class="scheme-panel${active ? " active" : ""}" id="panel-${s.id}">
  <div class="mood-row">${moodHtml}</div>
  <div class="row-type">
    <div class="type-display">
      <div class="aa" style="font-family:'${s.font}',sans-serif;">Aa</div>
      <div class="font-name">${s.font}</div>
    </div>
    <div class="intro">
      <h2>${s.name}</h2>
      <p>${s.desc}</p>
      <div class="keywords">${kw}</div>
    </div>
  </div>
  <div class="divider"></div>
  <div class="row-colors">
    <div><div class="color-module-title">Primary</div><div class="color-group">${pri}</div></div>
    <div><div class="color-module-title">Secondary</div><div class="color-group">${sec}</div></div>
  </div>
  <div class="divider"></div>
  <div class="row-comps">
    <div class="comp-col">
      <div class="comp-col-title">Buttons</div>
      <button class="btn" style="background:${s.btn_bg};color:${s.btn_color};">${BTN_PRIMARY}</button>
      <button class="btn" style="background:transparent;color:${s.btn_bg};border:1px solid ${s.btn_bg};">${BTN_SECONDARY}</button>
    </div>
    <div class="comp-col">
      <div class="comp-col-title">Input</div>
      <input class="input-demo" style="border-color:${s.input_border};" value="${INPUT_PLACEHOLDER}" readonly>
    </div>
    <div class="comp-col">
      <div class="comp-col-title">Card</div>
      <div class="card-demo" style="border-color:${s.card_border};">
        <div class="card-title">${CARD_TITLE}</div>
        <div class="card-desc">${CARD_DESC}</div>
      </div>
    </div>
    <div class="comp-col">
      <div class="comp-col-title">Tags</div>
      <span class="tag" style="background:${s.tag_bg};color:${s.tag_color};">${TAG_A}</span>
      <span class="tag" style="background:${s.tag_bg};color:${s.tag_color};">${TAG_B}</span>
      <div class="toggle" style="background:${s.toggle_bg};"></div>
    </div>
  </div>
</div>`;
}

const tabsHtml = schemes.map((s, i) => `<div class="scheme-tab${i === 0 ? " active" : ""}" onclick="switchTab('${s.id}')">${s.name}</div>`).join("");
const panelsHtml = schemes.map((s, i) => renderScheme(s, i === 0)).join("\n");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${project_title} — Design System Mood Board</title>
<style>
${LOCKED_CSS}
</style>
</head>
<body>
<div class="container">
  <div class="header">
    <h1>${project_title} &mdash; Design System Mood Board</h1>
    <p>${persona_line} &middot; ${jtbd_line}</p>
  </div>
  <div class="scheme-nav">${tabsHtml}</div>
  ${panelsHtml}
</div>
<script>
function switchTab(id) {
  document.querySelectorAll('.scheme-tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelectorAll('.scheme-panel').forEach(function(p) { p.classList.remove('active'); });
  event.currentTarget.classList.add('active');
  document.getElementById('panel-' + id).classList.add('active');
}
</script>
</body>
</html>`;

const outPaths = [
  path.join(ROOT, "design/pandemic-moodboard.html"),
  path.join(ROOT, "spark-output/board/pandemic-moodboard.html")
];
fs.mkdirSync(path.dirname(outPaths[1]), { recursive: true });
for (const p of outPaths) fs.writeFileSync(p, html, "utf8");
console.log("HTML written:", outPaths.map((p) => `${p} (${(fs.statSync(p).size / 1024).toFixed(0)} KB)`).join(" | "));

// ---- per-scheme design tokens JSON + contrast report ----
const tokensDir = path.join(ROOT, "design/tokens");
fs.mkdirSync(tokensDir, { recursive: true });
const fontStacks = {
  a: {
    display_stack: '"Ma Shan Zheng","KaiTi","STKaiti",serif',
    heading_stack: '"LXGW WenKai","KaiTi","STKaiti","DFKai-SB",serif',
    body_stack: '"Noto Sans SC","Source Han Sans SC","PingFang SC","Microsoft YaHei",sans-serif',
    data_stack: '"LXGW WenKai","SimSun",serif'
  },
  b: {
    display_stack: '"ZCOOL XiaoWei","SimSun",serif',
    heading_stack: '"Noto Serif SC","Source Han Serif SC","SimSun","Songti SC",serif',
    body_stack: '"Noto Sans SC","Source Han Sans SC","HarmonyOS Sans SC","Microsoft YaHei",sans-serif',
    data_stack: '"Georgia","Noto Serif SC","SimSun",serif'
  },
  c: {
    display_stack: '"Ma Shan Zheng","LXGW WenKai","FangSong","STFangsong",serif',
    heading_stack: '"LXGW WenKai","FangSong","STFangsong",serif',
    body_stack: '"Noto Sans SC","Source Han Sans SC","HarmonyOS Sans SC","PingFang SC","Microsoft YaHei",sans-serif',
    data_stack: '"LXGW WenKai","Noto Serif SC","SimSun",serif'
  }
};
const contrastRows = [];
for (const s of schemes) {
  const cr = {};
  for (const [k, v] of Object.entries(s.semantic)) cr[k] = contrast(v.base, s.surface.page);
  cr.text_heading = contrast(s.text.heading, s.surface.page);
  cr.btn_primary = contrast(s.btn_color, s.btn_bg);
  cr.panel_text_on_panel = contrast(s.text.body, s.surface.panel);
  const tokens = {
    name: `scheme-${s.id}`,
    display_name: s.name,
    desc: s.desc,
    style_keywords: s.keywords,
    usage_ratio: s.usage_ratio,
    color: {
      primary: { "500": s.primary[0], "300": s.primary[1], "700": s.primary[2], "100": s.primary[3], "900": s.primary[4] },
      secondary: { "500": s.secondary[0], "300": s.secondary[1], "700": s.secondary[2], "100": s.secondary[3], "900": s.secondary[4] },
      surface: s.surface,
      text: s.text,
      semantic: s.semantic,
      branch: s.branch
    },
    typography: {
      ...fontStacks[s.id],
      scale: { display: "32px", h1: "24px", h2: "18px", body: "14px", caption: "12px", data: "16px" },
      weights: { heading: "700", body: "400", data: "600" },
      line_height: { body: "1.7", data: "1.4" }
    },
    spacing: { xs: "4px", sm: "8px", md: "16px", lg: "24px", xl: "32px" },
    radius: s.component.radius,
    shadow: s.component.shadow,
    map_language: s.map_language,
    component: s.component,
    mobile_390: s.mobile_390,
    platform_notes: {
      douyin_minigame: "不可用 webfont；标题字体栈在部分安卓机回退为系统宋/黑，墨韵风味减但版式不塌。Canvas 内文字一律 measureText 后回退渲染；避免 filter:blur 低端机性能塌方，晕染用预烘焙径向渐变。",
      browser_single_file: "全部效果可用 CSS 渐变 + Canvas 2D 达成，零位图零 CDN，符合单文件 index.html 约束。"
    },
    contrast_on_page_bg: cr,
    generated_at: new Date().toISOString(),
    source: "product-design:board (Qoder), mood images via host ImageGen pending if-Studio re-auth"
  };
  const p = path.join(tokensDir, `scheme-${s.id}-${{ a: "xuanzhi-danmo", b: "jiaomo-jinshi", c: "qinglv-kuangse" }[s.id]}.json`);
  fs.writeFileSync(p, JSON.stringify(tokens, null, 2), "utf8");
  console.log("Tokens written:", p);
  contrastRows.push({ scheme: s.name, ...cr });
}
console.table(contrastRows);
