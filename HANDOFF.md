# 换 Agent 交接手册

> 更新：2026-12-28　·　适用：任何接手本项目的 AI agent 或开发者
> 用法：新接手先读本文件（约 10 分钟），再读 [AGENTS.md](./AGENTS.md) 的 §1 铁律与 §6 工作约定；其余按需查目录索引。

---

## 1. 一句话现状

- 项目：**《我在修仙界传播瘟疫》**——原创古代修仙题材的单机网页疫情模拟 / 策略推演（roguelite）。原生 HTML / CSS / JS + Canvas 2D，**零外部依赖、零构建、零网络请求**，双击 `wozai-xiuxianjie-chuanbo-wenyi/index.html` 即玩，适配桌面与 390px 竖屏。
- 仓库结构：运行目录为 `wozai-xiuxianjie-chuanbo-wenyi/`（`gh-pages` 只发布该子目录）；根目录其余（`AGENTS.md`、`HANDOFF.md`、`docs/`、`design/`、`spark-output/`、`tools/`、`vibe_images/`）为开发、设计与交接资料，不参与线上试玩。
- 仓库（公开）：https://github.com/2269960906/wozai-xiuxianjie-chuanbo-wenyi
- 在线试玩（`gh-pages`）：https://2269960906.github.io/wozai-xiuxianjie-chuanbo-wenyi/
- 异象预览页：https://2269960906.github.io/wozai-xiuxianjie-chuanbo-wenyi/preview-omens.html
- 发行版：https://github.com/2269960906/wozai-xiuxianjie-chuanbo-wenyi/releases （当前 `v1.0.0`）
- 最新功能提交：`633331d`（全境历染即进三界抉择；三系合一网状技能树；「打开面板时暂停时间」设置；`SAVE_VERSION = 7`）。其后的交接提交与 2026-12-28 玩法数值修复提交见 `git log`。
- 云端状态：`main`、`gh-pages` 已同步；`v1.0.0` 标签与发行版 zip 停在 `83d277a`，**不含 `633331d` 及之后的改动**（线上试玩已含）。要发新版本请另行打 tag / 发 Release，不要覆盖 `v1.0.0`。
- 工作树状态（2026-12-28）：本轮玩法数值与体验修复（P0 胜利判定/DNA 曲线/警觉解药、P1 机缘/技能树/难度/口径/文案、新手引导/战况趋势与排行、单测 66 项、文档与字体子集）**已提交并推送 `main`，`gh-pages` 已同步**；并行的界面 revamp（`src/realm-ui.css`、`src/render.js` 及 `design/realm-concepts/ui-revamp/` 等未跟踪文件）**仍只在本地、未提交**，接手时先看 `git status` 分清两条线。

---

## 2. 新 Agent 上手顺序（30 秒）

1. 打开游戏：`wozai-xiuxianjie-chuanbo-wenyi/index.html`（Chrome / Edge，`file://` 即可）。
2. 跑基线：
   ```bash
   cd "D:/agent workplace/wozai-xiuxianjie-chuanbo-wenyi"
   node --test tests/engine.test.mjs      # 期望 66/66 通过
   node tools/balance-sim.mjs 120         # 期望 NaN=0、死循环=0
   ```
3. 读文档（按改动类型挑）：
   - 任何改动前：`AGENTS.md` §1 铁律、§5.7 已完成实现速查、§6 分工与 backlog。
   - 改玩法 / 数值：`AGENTS.md` §5.3–§5.8；改完同步对应小节与 `README.md`。
   - 改界面：`docs/全局水墨写意画风规范.md`、`docs/天庭与地府美术UI设计规范.md`、`docs/游戏界面调研与开始界面优化.md`。
4. 改动后按第 7 节验证，再按第 5 节提交与同步。

---

## 3. 本机环境与硬性约定（Windows + Git Bash）

| 项 | 事实 / 做法 |
| --- | --- |
| 工作目录 | `D:/agent workplace`（git 根） |
| 运行环境 | Node v24.17.0（测试与模拟脚本用）；无 `python3`；游戏运行不需要 npm 依赖 |
| 无头 Chrome | `C:/Program Files/Google/Chrome/Application/chrome.exe`（可用环境变量 `CHROME` 覆盖） |
| GitHub 代理 | 直连 `github.com` 不稳，git / gh 网络操作带本机 Clash 代理：`git -c http.proxy=http://127.0.0.1:7897 -c https.proxy=http://127.0.0.1:7897 push origin main`；`gh` 位于 `/d/GitHubCLI/bin/gh`，已登录 `2269960906` |
| 提交身份 | 仓库与全局都没配 `user.name/email`，**必须注入**：`git -c user.name="2269960906" -c user.email="2269960906@qq.com" commit -m "..."` |
| 暂存文件 | 用 `git add <具体文件/目录>`，不要 `git add -A`；不要纳入无关临时文件 |
| 发布同步 | `bash tools/sync-gh-pages.sh`（或双击 `tools/sync-gh-pages.bat`），自动探测代理、自动跳过游戏目录下未跟踪文件 |
| 忽略规则 | `.gitignore` 忽略 `node_modules/`、`.qoder-credits/`、原版研究导出物、`wozai-xiuxianjie-chuanbo-wenyi/_shot_*.html`、`.e2e-out/` |
| 回复口径 | 中文、结论先行；关键文件用绝对路径 Markdown 链接；不编造验证，没验证就明说 |

---

## 4. 仓库地图

```
D:/agent workplace/
├─ HANDOFF.md                 本文件（接手先读）
├─ AGENTS.md                  项目总纲：铁律、REA、版权边界、系统设计、逐项实现记录、分工与 backlog
├─ README.md                  对外介绍、快速开始、结构、测试命令、原创声明
├─ docs/                      设计/验收文档（见下表）
├─ tools/                     sync-gh-pages.sh/.bat（同步线上试玩）；e2e/*.cjs（无头 Chrome 回归）
├─ wozai-xiuxianjie-chuanbo-wenyi/   游戏本体（gh-pages 发布内容 = 此目录的子树）
│  ├─ index.html              游戏入口
│  ├─ preview-omens.html      天象异象独立预览页
│  ├─ src/                    运行代码（见下）
│  ├─ assets/ fonts/          运行素材（assets 1,633,801 B + fonts 1,653,084 B ≈ 3.13 MB，须保持 ≤4 MB）
│  ├─ tests/engine.test.mjs   引擎单测（node:test，66 项）
│  └─ tools/balance-sim.mjs   平衡模拟（bot 批量跑局）
├─ design/                    美术/设计源文件、令牌、预处理与 harness 脚本（含历史 .bak 归档）
├─ vibe_images/               美术生成源图（含拆分图与旧备份）
└─ spark-output/              设计调研看板与 mood board 静态产物
```

文档索引：

| 文件 | 用途 |
| --- | --- |
| `AGENTS.md` | 长期约束与唯一项目总纲；改动玩法/加系统后**必须同步更新对应小节** |
| `README.md` | 对外说明；新增玩法/命令/版本口径时同步 |
| `docs/游戏界面调研与开始界面优化.md` | 开始界面流程、设置项、验收清单（含勾选记录） |
| `docs/全局水墨写意画风规范.md` | 全局画风（方案 D 水墨写意）与令牌 |
| `docs/天庭与地府美术UI设计规范.md` | 两界视觉、地图坐标与面板规范 |
| `docs/AI逆向工程工作流调研与优化.md` | REA 工具调研（本项目只用原创实现，REA 仅备查） |

游戏源码：

| 文件 | 职责 | 主线归属 |
| --- | --- | --- |
| `src/engine.js` | 纯逻辑引擎（UMD，可 Node 直跑）：SIRD 传播、三属性、升级、事件、机缘、灵气、修士、两界、结局、存档校验（v7 兼容 v1–v6） | 主推进 |
| `src/data.js` | 37 地区 / 航线 / 两界节点；地图坐标归美术，数值归玩法 | 数值/坐标分开 |
| `src/upgrades.js` | 三系 28 项升级单根 DAG（传播根 `zhangqi` / 症状根 `xiere` / 能力根 `yijing`，30 条 `requires`，深度 1–5，互斥 `wuxiang/lieyi`、`danlu/fenhun`） | 主推进 |
| `src/events.js` | 15 种随机事件 | 主推进 |
| `src/boons.js` | 24 条机缘（3 选 1、刷新/暂存/放弃、两界折减；含 4 条 role 取舍型：险招/代价/潜行/风险） | 主推进 |
| `src/meta.js` | 灵气商店 12 件商品与加成 | 主推进 |
| `src/audio.js` | Web Audio 程序化 6 段 BGM + 13 组音效（无音频文件） | 音频/主推进 |
| `src/icons.js` / `src/render.js` | 地区徽记 / Canvas 2D 地图渲染与流动动画 | 美术 |
| `src/main.js` | UI 交互、网状技能树（拖拽/缩放/购买/实时刷新）、异象队列、面板暂停开关、存档读写、音频接入 | 主推进 |
| `src/styles.css` / `src/realm-ui.css` | 全局水墨样式 / 两界面板 + 网状技能树样式（技能树追加在 `realm-ui.css` 末尾） | 美术 / 主推进 |

---

## 5. 云端同步与发布

分支 / 标签：

- `main`：源码与文档主分支。
- `gh-pages`：只放 `wozai-xiuxianjie-chuanbo-wenyi/` 子树，GitHub Pages 从此分支发布（通常推送后 1 分钟内生效）。
- `v1.0.0`：2026-12-27 的首个发行版（`wozai-xiuxianjie-chuanbo-wenyi-v1.0.0.zip`），tag 指向 `83d277a`。

同步 `main` 并更新线上试玩：

```bash
cd "/d/agent workplace"
# 1) 提交（只 add 自己改的文件；仓库必须注入身份）
git add <文件...>
git -c user.name="2269960906" -c user.email="2269960906@qq.com" commit -m "说明"

# 2) 推主分支（走代理）
git -c http.proxy=http://127.0.0.1:7897 -c https.proxy=http://127.0.0.1:7897 push origin main

# 3) 同步线上试玩（subtree split → 推 gh-pages；脚本自动探测代理）
bash tools/sync-gh-pages.sh
```

验证已生效（等约 40 秒后轮询）：

```bash
curl -fsS -m 15 -x http://127.0.0.1:7897 \
  "https://2269960906.github.io/wozai-xiuxianjie-chuanbo-wenyi/" | grep -o "upgradeWorld\|pauseOnPanelChk"
```

说明：

- 脚本只同步**已提交**的文件；游戏目录里的未跟踪文件会被列出并跳过（临时文件不要 `git add`，`_shot_*.html` 已被忽略）。
- 只要 `wozai-xiuxianjie-chuanbo-wenyi/` 下已提交内容没变，`gh-pages` 自动判定为最新、无需重复推送。
- 发新 Release 时才用 `gh release create` + 上传 zip；当前没有 CI，测试与发布都靠本地命令。
- 推 `main` / 跑同步脚本前会先用 `git status --short` 确认工作树干净。

---

## 6. 核心机制速查（改代码必看）

- **流程状态机**：启动页 → 主菜单（开始游戏 / 存档 / 设置 / 商店 / 仓库）→ 出征页（难度、疫种命名、种子）→ 人界对局（点图选零号疫区）→ 三界抉择 → 天庭 / 地府 / 人界终局。
- **三界触发（复合终局门，2026-12-28 起）**：tick 判定顺序 `hedao → cure(≥100) → allInfected && (累计感染率 ≥ 0.5 || 病亡率 ≥ 0.25) → enterChoice() → allInfectedHold 快报 → collapse → timeout`（`CHOICE_CUM_RATIO = 0.5`、`WIN_DEATH_RATIO = 0.25`）。37 地区全部曾染疫但未达阈值时不判胜不进抉择，推一次「尚需继续经营」快报（带当前累计/病亡数值）继续对局；达标才 `enterChoice()`（`state.phase = 'choice'`）并暂停。旧 `purge` 结局与旧档兼容。
- **DNA 曲线**：`dnaDailyGain = (trickle + caseGain) × (1 + mods.dnaMult) × diff.dnaGain`；`trickle = min(1.2, 0.15 + 0.005 × day)`（保底滴流），`caseGain = 4.5 × 当日新增 ÷ (当日新增 + 350000)`（边际递减）。两界 tick 也发 DNA（`realmDnaGain`）。HUD「进化点」副文案 `+0.xx/日`，悬停给出完整公式与昨日实收。
- **警觉与解药**：警觉每日 `awareness += (target − awareness) × 0.035`，目标与回落受现存病例/严重性/防疫/事件影响，增减在快报写明原因；解药在「警觉 ≥ 20 / 现存感染率 ≥ 0.3% / 病亡率 ≥ 0.1%」任一满足时启动；`cureDaily = 2.0 × 严重性 × 染疫地区 × 警觉 × 抗药减速 × 难度系数`（写回 `state.cureDaily`，仅人界 tick 推进）。HUD 悬停显示门槛、日进度与预计天数。
- **两界**：`chooseRealm('heaven' | 'underworld' | 'mortal_end')`；天庭 9 重 16 宫 / 地府 18 节点，各自有失败条与终局，两界通关灵气 ×2（`REALM_WIN_QI_MULT`）。
- **结局**：`purge / cure / collapse / timeout / hedao / mortal_end / heaven_win / heaven_purge / underworld_win / underworld_awaken`。`mortal_end` 需在抉择层二次点击确认（`.arming`）；结算页显示难度、疫区、累计感染率、当前感染率、死亡率、治愈率、种子，并说明所选终局口径（人界留驻 / 两界 / 人界阶段）。
- **存档**：`SAVE_VERSION = 7`（本轮未升版本），`LEGACY_SAVE_VERSIONS = [1..6]`，格式 `{ v: 7, savedAt, state }`。v7 严格校验升级前置；旧档载入按 `requires` 闭包递归补齐缺失前置（不扣 DNA）；`exportSave()` 先同步 RNG 再深拷贝；校验失败抛 `存档损坏：…` 且不伤当前局。本轮新增可选字段校验：`mortalEverTotal`（人界累计感染，进入两界后冻结；旧档缺失回填 `totalInfectedEver`，非法值拒绝）、`cureStartDay`（`cureStarted` 时不得为 null）、`cureDaily`（有限非负）。
- **存档 key**：自动存档 `localStorage['pandemic-web-autosave']`；偏好 `localStorage['pandemic-web-prefs']`（含 `pauseOnPanels`、`tutorialDone`、`reduceMotion`、`muted`）。
- **新手引导**：首次入局 5 步高亮（选地区 → 调速 → 攒 DNA → 三系进化 → 警觉/解药），`.tut-mask{pointer-events:none}` 不阻断操作，可跳过；点「下一步」走完或跳过都写 `prefs.tutorialDone = true`，此后不再出现（清本机数据后重置）。
- **战况弹层（顶栏「战况」/ T）**：`#intelStatus` 摘要、趋势图画布（累计感染率/当前感染率/病亡率/解药进度/全球警觉，自载入起采样、不写存档）、37 地区排行 `#intelRegionList`、筛选 `#intelFilter`、排序 `#intelSort`，点行选中地区并关闭；引导激活时不弹出。
- **数值口径条**：`globalStripHtml()` 在地图下方显示当前感染 / 累计感染（历染人次）/ 治愈 / 病亡，`title` 注明人口口径；与快报里程碑同一数据源（`totalInfectedEver` 等），首例死亡对齐。
- **难度单点选择**：仅在出征页 `.diff-card`（`role=radio`、`.active` + 勾选、`<b>`名 + `<span>`副文案）；对局内只读显示「难度 · 普通」，不可再改。
- **技能树平移**：`clampTreePan()` 限制 tx/ty 边界（`padX = max(20,min(64,w×0.12))`、`padY = max(20,min(56,h×0.10))`，图小于视口时居中）；工具栏「居中」= `fitTreeView`、「回根」= `focusTreeRoot()`（把当前/默认根节点放到视口内，再由 `clampTreePan` 钳制；窄屏改为 `centerOnBranch`）。
- **机缘节奏**：`BOON_COOLDOWN_DAYS = 15`（`state.boonNextDay`），冷却期内多个里程碑合并为一次；已有待选 `boonOffer` 不叠加；来袭时用非模态 `#boonToast` 浮条（不暂停、可点开或稍后处理），`#boonLayer` 底栏可「稍后处理 / 暂存此机缘 / 放弃」；窄屏（≤680px）`#boonLayer` 为 flex 列，卡片区独立滚动、底栏固定可见，`#boonToast` 固定在 `#openEvolve` 上方不重叠。
- **网状技能树**：世界坐标 1240×600、三系中心 x=210/622/1034、5 层 y=76/180/284/388/492；SVG 贝塞尔连线 + 绝对定位节点按钮；工具栏/图例/三系导航/详情；桌面滚轮缩放 + 拖拽，移动端双指捏合；每 tick `refreshUpgradeTreeLive()` 就地刷新不重建 DOM。≤699px 显示为底部弹层。
- **面板暂停**：设置 `#pauseOnPanelChk`（`prefs.pauseOnPanels`，默认开启）。开启时打开存档 / 帮助 / 修士 / 机缘 / 三系进化面板会 `setSpeed(0)` 并在关闭时恢复原倍速；关闭时时间继续流动。
- **确定性**：mulberry32 自实现 PRNG；事件、机缘各自独立 RNG 流，避免扰动传播随机序列。
- **机缘提示**：感染地区数里程碑触发 `state.boonOffer`。2026-12-28 起来袭改为非模态浮条 `#boonToast`（冷却 15 日、不暂停），但构造测试存档仍建议设 `state.boonMilestones` / 清空 `boonOffer` 避免干扰；注意菜单/存档恢复关闭后需调用 `syncBoonToast()` 才会显示浮条。

---

## 7. 验证与测试

### 7.1 Node 基线（每次改动后跑）

```bash
cd "D:/agent workplace/wozai-xiuxianjie-chuanbo-wenyi"
node --test tests/engine.test.mjs     # 2026-12-28 基线：66/66 通过
node tools/balance-sim.mjs 200        # 每档每界 200 局；2026-12-28 复核 NaN=0、死循环=0
```

平衡参考（2026-12-28，`balance-sim 200`，种子 `1000+i*7919`，起点轮换 `qinglan/liuli/beishuang`；`--realms` 每档每界各 200 局）：

- easy：天庭 52.0%（均 428 天，中位胜天 220，解药启动中位 94，终局 DNA 中位 40）/ 地府 58.5%（354 天，217 / 94 / 36）
- normal：天庭 41.5%（382 天，中位胜天 224，解药启动中位 97，终局 DNA 中位 30，cure 17/200）/ 地府 52.0%（321 天，228 / 97 / 24）
- hard：天庭 37.0%（307 天，中位胜天 244，解药启动中位 110，终局 DNA 中位 20，cure 56/200）/ 地府 40.0%（285 天，236 / 110 / 19）
- 改前基线（旧 DNA/解药规则，200 局）：normal 天庭 50.5%（中位 247 天，解药启动中位 178，终局 DNA 中位 9）/ 地府 60.0%（249 / 178 / 9）。

### 7.2 无头 Chrome 回归脚本（已收进 `tools/e2e/`）

无需 Puppeteer：脚本用 Node 24 内置 `WebSocket` + Chrome DevTools Protocol + 本地静态服务器；默认输出到 `.e2e-out/`（已 gitignore），可用环境变量覆盖：

```bash
cd "D:/agent workplace"
node tools/e2e/treetest.cjs     # 最新：技能树 / 暂停开关 / 三界触发 / 1366+1920+390 移动端
node tools/e2e/realmtest.cjs    # 天庭/地府两界 UI 与终局
node tools/e2e/omentest.cjs     # 逐境界天象异象
node tools/e2e/exttest.cjs      # 商店/仓库/机缘层/人界独尊
```

- 环境变量：`GAME_ROOT`（默认 `../../wozai-xiuxianjie-chuanbo-wenyi`）、`E2E_OUT`（默认 `../../.e2e-out`）、`CHROME`（默认 `C:/Program Files/Google/Chrome/Application/chrome.exe`）。
- 每个脚本会 spawn 无头 Chrome 并跑断词断言，末尾输出 `FAIL` / `ERRORS` 汇总；`treetest.cjs` 2026-12-27 全 PASS、0 页面异常、0 控制台错误。
- 2026-12-28 本轮修复的回归脚本在仓库外 `C:/Users/Public/m1/round2-e2e.cjs`（106 PASS / 0 FAIL，桌面 1366×900 + 窄屏 375×812，覆盖引导、HUD 口径、技能树钳制/回根、战况、机缘浮条与窄屏面板、解药终局、三界抉择与留驻二次确认），截图在 `C:/Users/Public/m1/e2e-out/`；如需长期保留可整理后移入 `tools/e2e/`。
- 脚本固定调试端口（treetest 9395、realmtest 9385、omentest 9391、exttest 9385），逐个运行避免端口冲突。

### 7.3 无头回归的两个坑（踩过）

1. **reload 前注入的 localStorage 会被旧页面覆盖**：`Page.reload` 时旧页触发 `pagehide`/`visibilitychange` 写自动存档。必须用 `Page.addScriptToEvaluateOnNewDocument` 在新文档脚本前注入存档 / 偏好，并在每次 reload 前 `Page.removeScriptToEvaluateOnNewDocument` 移除旧注入。
2. **机缘弹层遮挡**：测试构造存档若达到过机缘里程碑但没写 `boonMilestones`，下一次 tick 会弹 `boonLayer` 遮挡点击并暂停。构造存档时设 `st.boonMilestones = [1,5,10,15,20,25,30,35]`（或清空 `st.boonOffer`/跳过机缘）。
3. **菜单关闭后机缘浮条不刷新（2026-12-28 已修）**：`syncBoonToast()` 依赖 `menuLayerOpen()`；从存档恢复 / 出征进局必须在 `closeMenuScreens()` 之后再调一次 `syncBoonToast()`，否则浮条隐藏。
4. **窄屏机缘面板**：≤680px `.boon-layer` 必须保持 flex 列 + `.boon-cards` 内部滚动 + `.boon-foot` 固定；给 `.boon-cards` 加 `align-content:start; grid-auto-rows:max-content`，否则网格行被压扁会裁掉卡内按钮。
5. **技能树「回根」不能再减 `TREE_H*s`**：`focusTreeRoot()` 直接设 `ty = h×0.34 − root.y×s`，交给 `applyTreeView → clampTreePan` 钳制；自行 `Math.min(..., h − TREE_H*s − 20)` 在放大时会把根顶出视口。

### 7.4 未验证 / 需留意的覆盖缺口

- 面板暂停开关只在无头浏览器实测了三系进化面板；修士 / 机缘 / 存档 / 帮助四个面板仅代码检查，**未逐一浏览器实测**。
- 字体子集已于 2026-12-28 用 `design/font-tools/subset-all.cjs` 重跑（1488 字符；运行文案覆盖率：WenKai/Noto 缺 0、MaShanZheng 仅源字体本身缺「箓」回退 WenKai），4 个 woff2 体积 589/333/331/400 KB，合计 1,653,084 字节（≈1.58 MB）；`assets/` 1,633,801 字节，运行素材合计 3,286,885 字节 ≈ 3.13 MB ≤ 4 MB。
- 2026-12-28 截图仅抽检部分关键帧（375 机缘面板/HUD、1366 引导第 4 步与战况、375 技能树回根/终局、375 机缘浮条、1366 HUD），其余截图未逐张目检。
- 两界胜局回归是构造临胜合法存档触发引擎自然 tick，不是 bot 全流程真实通关。
- 手改动 UI 后请至少目检截图，并在 1366 / 390 宽度下检查无横向溢出与 0 控制台报错。

---

## 8. 分工与边界（AGENTS.md §6 摘要）

| 线 | 职责 | 拥有文件 | 不碰 |
| --- | --- | --- | --- |
| 玩法 | 规则、数值、系统设计、里程碑规划、总纲维护 | `AGENTS.md` §5.8 与 backlog、`docs/` 设计文档 | 游戏代码 |
| 主推进 | 功能实现、bug、存档、单测、平衡、发布 | `src/engine.js`、`src/main.js`、`tests/`、`tools/`、`index.html` 结构、`src/realm-ui.css` | `src/styles.css`、`src/render.js` 视觉层 |
| 美术 | 视觉资产、皮肤、字体子集、底图坐标、启动/主菜单 UI | `src/styles.css`、`src/render.js`、`fonts/`、`assets/`、`design/` | `engine.js` 逻辑 |

- 同一个文件不要两条线同时改；动手前先看 `git status` 与最新提交。
- 铁律（AGENTS.md §1）：只做原创实现；绝不反编译 / 拆包 / 提取 Plague Inc 原版；不碰侵权仓库；不用原版商标与表达；不编造验证；不擅自扩大范围（不做后端 / 联机 / 联网抓取 / 付费）。
- `src/audio.js` 由音频提交引入，归其原负责人；改动前先看 `git log -- src/audio.js`。
- 临时调研脚本放 `C:/Users/Public/m1/`（不在仓库）；要长期保留的脚本放 `tools/e2e/` 并提交。

---

## 9. 当前 backlog / 未完成事项

- 修仙措辞核对（「玄幻→修仙」词表归玩法线，代码侧已无「玄幻」残留，文案仍需核对）。
- 修士数值标定：首位化神 60–120 天、首位合道 700–850 天（`balance-sim` 专门标定）；修士与警觉 / 解药联动、与随机事件接入。
- 两界胜局真实 bot 全流程通关回归（现为构造临胜存档触发引擎 tick）。
- 三界机缘折减系数实值校准。
- M6 3D / 真实世界地图：已定**不做**（2D 虚构世界）。
- REA 从 6.7.0 升级 7.x 属可选待办（当前环境 Node 已满足，升级需刷新 Qoder MCP，非游戏任务）。
- 发布面：`v1.0.0` Release 早于 `633331d`，若需要让下载 zip 也含最新网状技能树、三界修复与 2026-12-28 数值/体验修复，需新发版本（如 `v1.0.1`）并上传新 zip。
- 2026-12-28：本轮修复已提交 `fdf13d2` 并推送 `main`、同步 `gh-pages`；根目录整理按建议不移动目录（README/HANDOFF 顶部已补仓库结构说明）；许可已定稿：代码 MIT（`LICENSE`）+ 原创内容保留所有权利 + 字体 OFL 1.1（`NOTICE`、`wozai-xiuxianjie-chuanbo-wenyi/fonts/OFL.txt`）；并行会话的界面 revamp 改动仍留在本地未提交。
- 归档：`design/assets-scheme-c.bak/`、`design/world-map-scheme-c.bak.jpg`、`design/realm-concepts/ink-world-base-flat-patch.bak.png`、`vibe_images/corner_*`、`vibe_images/split_*` 是历史备份/拆图，已随「全部同步云端」归档进仓库，运行时不引用。

---

## 10. 给新 Agent 的首条消息模板（直接复制）

> 你接手位于 `D:/agent workplace` 的原创修仙疫情推演游戏《我在修仙界传播瘟疫》（原生 HTML/CSS/JS，零依赖零构建，双击 `wozai-xiuxianjie-chuanbo-wenyi/index.html` 即玩）。
> 请先读根目录 `HANDOFF.md`、`AGENTS.md`（尤其 §1 铁律、§6 分工、§5.7/§5.8 进度）与 `README.md`，然后运行 `cd wozai-xiuxianjie-chuanbo-wenyi && node --test tests/engine.test.mjs` 确认基线为 66/66。后续所有改动都遵守原创铁律、同步文档、带身份提交，推送/同步线上试玩走 HANDOFF 第 5 节流程。先只读文档并报告你理解的项目现状，不要改代码，等我下一条具体需求。
