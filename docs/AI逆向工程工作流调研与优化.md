# AI 逆向工程工作流：REA 拆解、同类项目全景与优化框架

> 调研对象：[morluto/rea](https://github.com/morluto/rea)（Reverse Engineer Anything）
> 调研时间：2026-11-30　·　信息来源：仓库 README、SKILL.md、references、docs，以及 GitHub Search API

---

## 0. 一页结论

AI 逆向在 2025–2026 年已经从"把反编译器接给大模型"进化成一门**工程**，核心矛盾不再是有没有工具，而是三件事：

1. **上下文**：反编译输出动辄几十万 token，一次性灌给模型必然幻觉。
2. **证据**：模型"看起来说得对"和"真的有依据"是两回事，逆向的结论必须可追溯、可反驳。
3. **验收**：绝大多数项目止步于"解释这段代码做了什么"，没有人回答"你怎么证明你的重建是对的"。

在本次调研覆盖的项目里，REA 是唯一把这三件事都落成**机制**（而不是提示词建议）的一个：证据账本（Evidence）、未知项登记（Unknowns）、重建覆盖度评估（Reconstruction Coverage）。其余项目大多只解决第 0 层——让 agent 能调用 IDA / Ghidra / JADX / Frida。

由此得出的优化方向也很清楚：**工具桥 + 证据账本 + 流程门禁 + 差分验收**，四件套缺一不可。本文第 4 节给出可直接落地的工作流 v2。

| 维度 | 2024 年做法 | 2026 年现状 | 建议的优化点 |
| --- | --- | --- | --- |
| 工具接入 | 手工复制反编译结果给 ChatGPT | MCP 一行注册，agent 自主调用 | 多引擎自动路由 + headless 化 |
| 上下文 | 全文粘贴 | summary-first + 证据 ID 引用 + 分页 | 强制"先概览后钻取"，禁止全量拉取 |
| 结论 | 模型自然语言描述 | 部分项目开始区分观测/推断 | 三态强制标注 + 未知项落盘 |
| 验证 | 无 | 少数项目做重编译比对 | claim 级验收门禁 + 差分语料 |
| 复现 | 聊天记录 | 部分支持证据导出 | 交付物 = 报告 + bundle + 可重跑脚本 |

---

## 1. REA 是什么

一句话：**一个本地 MCP 服务器 + CLI，把"格式解析器、反汇编/反编译引擎、运行时观测"统一成一个带证据契约的接口，供 agent 做长链条逆向。**

- 安装：`npm install --global rea-agents` 后 `rea setup`，自动注册 MCP 并安装配套 skill。
- 分析全部在本地进行，不上传样本；结果带 Evidence 与 limitation。
- 深度原生分析复用已有引擎：Hopper、Ghidra、IDA、Kuna（REA 本身不附带商业工具授权）。
- 静态 JavaScript / Electron 分析**不需要**任何原生引擎，纯解析即可。
- 支持面极宽：原生二进制、.NET 程序集、Android APK、Harmony、固件（UEFI/ESP/OTA）、WASM、EVM 字节码、SQLite、PCAP/qlog/HAR/SAZ、Frida 运行时、浏览器与 Electron 进程、甚至逻辑分析仪录制文件。

它的差异化不在于"支持多少格式"，而在于它把逆向过程**契约化**了。下面拆解。

---

## 2. REA 的工作流拆解

### 2.1 全流程图

```mermaid
flowchart TD
    A["用户问题：<br/>这个功能怎么实现的？"] --> B{"目标路由<br/>按输入类型选第一个工具"}
    B --> C1["ASAR / JS 树<br/>analyze_javascript_application"]
    B --> C2["APK / IPA / MSIX<br/>open_binary + inspect_artifact"]
    B --> C3["原生二进制<br/>open_binary + provider"]
    B --> C4["浏览器 / 抓包<br/>list_browser_targets / inspect_web_network_capture"]
    C1 --> D["summary-first 概览<br/>detail: summary"]
    C2 --> D
    C3 --> D
    C4 --> D
    D --> E["Evidence 账本<br/>evidence_id / authority / coverage / limitations"]
    E --> F{"静态证据够回答吗"}
    F -->|不够| G["运行时观测<br/>Frida / 浏览器场景 / 进程捕获"]
    F -->|够| H["形成结论<br/>观测 / 推断 / 未知 三态"]
    G --> H
    H --> I["record_unknown<br/>登记未解问题"]
    I --> J["写重建实现<br/>用普通编码工具"]
    J --> K{"verify_reconstruction<br/>claim 级验收"}
    K -->|unknown| I
    K -->|pass| L["报告 + evidence bundle<br/>reset_investigation 存档"]
```

### 2.2 八个阶段

**① 判定是否该用**　REA 的 SKILL 开头就写明：如果目标有完整源码，用普通仓库工具，**不要**跑 REA。逆向只用于"结论依赖已发布产物或运行时行为"的场景。这条边界避免了大量无效开销。

**② 目标路由（Route the target first）**　不是让模型自己摸索，而是按输入类型直接给出"第一个该调的工具"：ASAR → JS 分析；大包 → `inspect_artifact` 摘要 + `inspect_analysis_view` 分页；原生 → `open_binary`，provider 有歧义时明确报 `capability_unavailable / ambiguous` 并要求指定；浏览器 → `list_browser_targets`；流量 → 抓包检查工具。**先路由，再分析**，这是低成本正确性的来源。

**③ summary-first + 证据账本**　所有产出工具返回的是**Evidence 对象**，不是裸数据：包含 `evidence_id`、覆盖范围、限制、残余未知、以及 `parent_evidence_id`（完整记录保留在账本里）。模型先拿摘要，再按 ID 分页钻取，永远不需要把完整反编译结果塞进上下文。跨调用可以传 `{kind: "retained-evidence", evidence_id}` 直接引用，不复制内容。

**④ 计划与并行**　多特性任务先转成"问题清单 + 每个问题需要的证据类型"，检查是否已有可用会话/数据库/书签可复用，然后从最小概览出发、沿数据流追到结果，围绕一个假设批量取数，只在出现**具体缺口**时才扩展。互不依赖的问题分派给并行 worker，各自返回来源、结论、未解项。

**⑤ 三态结论**　硬性要求：每条结论必须区分 **observation（观测）/ inference（推断）/ unknown（未知）**，必须引用 Evidence ID，必须保留限制与不完整覆盖，**绝不能暗示静态分析"观察到了执行"**。

**⑥ 运行时补证**　只有在静态证据无法回答、且宿主具备相应运行时能力时才上动态手段（Frida 注入、浏览器场景录制、进程捕获、抓包），而且严格限定在声明的生命周期与目标内。

**⑦ 未知项登记**　`record_unknown` / `update_unknown` 把没解决的问题变成**一等公民**：写明还缺什么权威或环境、支持证据、反驳证据。后续有证据才能标记为解决，且只有"合格的观测证据"可以关闭它。

**⑧ 重建与 claim 级验收**　这是最被低估的一步。重建后用 `compare_functions` / `match_native_functions` / `compare_web_screenshots` / `compare_artifacts` 做对照，再由 `verify_reconstruction` 与 `evaluate_reconstruction_coverage` 逐条 claim 判定。它给证据分了**权威等级**：

| 契约权威 | 可接受的证据来源 | 置信度门槛 |
| --- | --- | --- |
| shipped-artifact | shipped-artifact | observed 或 derived |
| controlled-replay | controlled-replay | 必须 observed |
| live-observation | controlled-replay 或 external-service | 必须 observed |
| external | external-service | 必须 observed |

规则很硬：**推断永远不能升级为 pass**；一条弱结果不能靠同 bundle 里别处的一条强结果来"修复"；旧观测不能替代最新弱结果；有未关闭的未知项就只能是 `unknown`。这实际上是给"AI 说的对不对"装了一个不可自证的判据。

**收尾**：`close_binary` 释放引擎，`reset_investigation` 前用 `save_path` 把完整 bundle 存档，新进程导入即可恢复原始引用与未知历史。**交付物不是聊天记录，而是可复现的证据包。**

### 2.3 值得直接抄走的五个机制

1. **证据即对象**，有 ID、权威等级、覆盖度、限制、残余未知——而不是"模型说了什么"。
2. **上下文下沉**：摘要在前、完整记录留在服务端账本，按需分页，任何一次调用都不会炸上下文。
3. **未知项落盘**：不解决的不能假装解决，交付时未知项是显式的 backlog。
4. **权威分级**：不同问题要求不同证据强度，杜绝"用推断证明推断"。
5. **可存档可复现**：bundle 导出/导入，让逆向从"一次性手工活"变成"可回放的分析"。

---

## 3. GitHub 上的同类项目

### 3.1 四个流派

```mermaid
flowchart LR
    S1["① 引擎桥<br/>IDA / Ghidra / Binja / JADX<br/>+ MCP"] --> M["工具接入层"]
    S2["② 一体化工作台<br/>多引擎 + 会话 + 上下文治理"] --> M
    S3["③ 流程技能包<br/>skill / prompt 封装方法论"] --> M
    S4["④ 研究型模型<br/>asm→C 微调"] --> M
    M --> G["共同缺口：<br/>证据契约 / 未知登记 / 验收门禁"]
```

- **① 引擎桥**：数量最多、星标最高，是生态基本盘。解决"让模型能调引擎"，不解决"结论可不可信"。
- **② 工作台/编排**：把多引擎、多任务、上下文治理打包成产品，工具面从几十膨胀到几百。
- **③ 流程技能包**：把"怎么逆"写成 agent 指令，工具可替换，可移植性最好，但约束力最弱。
- **④ 研究型模型**：不解决取证，解决语义翻译质量，是前三者的能力底座。

### 3.2 代表项目对照

> 星数取自 2026-11-30 GitHub API 返回值。部分项目星数与社区认知差异较大（不排除刷星或数据异常），**仅作热度参考，不作质量判断**；判断依据放在"工作流特征"一列。

| 项目 | 目标域 | 接入方式 | 工作流特征 | 验证闭环 |
| --- | --- | --- | --- | --- |
| [morluto/rea](https://github.com/morluto/rea) | 原生/JS/Android/.NET/固件/Web/运行时/流量 | MCP + CLI，多 provider | 目标路由 → summary-first → 证据账本 → 未知登记 → 重建验收 | ✅ 有（claim + 权威分级） |
| [mrexodia/ida-pro-mcp](https://github.com/mrexodia/ida-pro-mcp) | 原生（IDA） | IDA 插件 + MCP，支持 idalib 无头 | 提示词内嵌方法论：先读反编译 → 改名/改类型/加注释 → 需要时看汇编 → 产出 report.md；强调"禁止自己算进制，用 int_convert" | ❌ 靠人评审 |
| [LaurieWired/GhidraMCP](https://github.com/LaurieWired/GhidraMCP) | 原生（Ghidra） | Ghidra 插件 + HTTP → MCP | 最小工具集（列函数/反编译/改名/注释），上手最快 | ❌ |
| [bethington/ghidra-mcp](https://github.com/bethington/ghidra-mcp) | 原生（Ghidra） | 插件 + bridge wheel，GUI/无头双模 | 219 个工具；P-code 仿真、调试器、数据流分析，功能最全 | ❌ |
| [cyberkaida/reverse-engineering-assistant](https://github.com/cyberkaida/reverse-engineering-assistant)（ReVA） | 原生（Ghidra） | Ghidra 扩展 MCP | 反 context rot：小工具 + 引导性输出 + 顺带吐命名空间和 xref，诱导模型像人一样探索；可处理整块固件 | ❌ |
| [HexRaysSA/ida-mcp](https://github.com/HexRaysSA/ida-mcp) | 原生（IDA） | 官方 MCP | 官方维护，契约稳定 | ❌ |
| [blacktop/ida-mcp-rs](https://github.com/blacktop/ida-mcp-rs) | 原生（IDA） | Rust 无头 MCP | 无 GUI 依赖，适合 CI/批量 | ❌ |
| [fosdickio/binary_ninja_mcp](https://github.com/fosdickio/binary_ninja_mcp) | 原生（Binary Ninja） | 插件 MCP | Binja 生态的标准入口 | ❌ |
| [zinja-coder/jadx-ai-mcp](https://github.com/zinja-coder/jadx-ai-mcp) | Android | JADX 插件 MCP | 反编译 → 搜索 → xref 的 Java 层闭环 | ❌ |
| [zinja-coder/apktool-mcp-server](https://github.com/zinja-coder/apktool-mcp-server) | Android | MCP | 资源/清单/Smali 层，与 JADX 互补 | ❌ |
| [CreditTone/hooker](https://github.com/CreditTone/hooker) | Android 运行时 | CLI 工具包（非 MCP） | Frida 全家桶：脱壳、hook、反检测，agent 通过命令行调用 | ❌ |
| [vmoranv/jshookmcp](https://github.com/vmoranv/jshookmcp) | JS/Web/Electron | MCP 工作区 | Search-first：735 工具按 36 域建索引，先搜再调（工具爆炸的另一种解） | ❌ |
| [LING71671/open-reverselab](https://github.com/LING71671/open-reverselab) | 多域 | 桌面工作台 | 多 Goal 并行、红/蓝双视角、工作区隔离 | ❌ |
| [index-login/MobileRE-Skill](https://github.com/index-login/MobileRE-Skill) | Android | Agent skill | 技能链：Frida hook → 脱壳 → 反检测绕过 → 内存 DEX dump → Ghidra MCP 符号恢复 | ❌ |
| [Fausto-404/ai-mobile-reverse-skills](https://github.com/Fausto-404/ai-mobile-reverse-skills) | Android | Skill 总控 | 6 阶段总控：静态侦察 → 流量对齐 → SO 深度 → 加密综合 → 验证设计 → 报告 | ⚠️ 有"验证设计"环节 |
| [vgrichina/re-skill](https://github.com/vgrichina/re-skill) | 游戏/二进制 | Claude skill | 从 ROM/二进制 bootstrap 工作区 → 反汇编 → 标注 → 抽资源 → 移植到 Web | ❌ |
| [albertan017/LLM4Decompile](https://github.com/albertan017/LLM4Decompile) | 原生 | 模型（asm→C） | 用 re-compilability / re-executability 量化反编译质量 | ✅ 评测层（非工作流层） |
| [reacher-z/Awesome-REA](https://github.com/reacher-z/Awesome-REA) | 全领域 | 索引/案例库 | 5191 条资源 / 4025 个案例 / 442 篇论文，按 Website/Game/App/Binary/Firmware/Protocol 分类 | — |

### 3.3 生态的三个共同缺口

1. **没有验收标准**。除了 REA 和 LLM4Decompile 的评测指标，几乎所有项目都停在"agent 说它懂了"。没有差分、没有重编译比对、没有覆盖度声明，"重建成功"就是一句自我评价。
2. **没有未知项管理**。模型不会主动说"这块我没查到"，它会把猜测写成陈述句。缺一个强制登记未解问题的机制，幻觉就无处沉淀。
3. **工具面与上下文失控**。从 30 个工具涨到 219 个、735 个，token 预算先于逆向任务耗尽。目前两种解法：ReVA 的"小工具 + 引导输出"，jshookmcp 的"search-first 索引"；REA 的"证据下沉 + 分页"是第三种，且更彻底。

---

## 4. 优化后的工作流 v2

把上面的优点合成一条流水线：**S0 立题 → S8 归档**，每个阶段都有明确的产物和退出条件（gate）。没有通过 gate 不允许进入下一阶段。

```mermaid
flowchart TD
    S0["S0 立题与授权<br/>产物：investigation brief"] --> G0{"gate：问题可判定？<br/>有证据类型 + 失败判据"}
    G0 -->|否| S0
    G0 -->|是| S1["S1 指纹与路由<br/>产物：target card"]
    S1 --> S2["S2 分层取证 L0→L4<br/>产物：evidence ledger"]
    S2 --> S3["S3 假设-验证循环<br/>产物：finding 列表"]
    S3 --> G3{"gate：每条 finding<br/>三态 + 证据引用 + 反例"}
    G3 -->|否| S3
    G3 -->|是| S4["S4 运行时补证 / 版本差分<br/>产物：对账记录"]
    S4 --> S5["S5 重建最小可测实现<br/>产物：spec + 代码"]
    S5 --> G5{"gate：重建能跑通<br/>原始输入语料"}
    G5 -->|否| S5
    G5 -->|是| S6["S6 等价性验证<br/>行为差分 / 字节比对 / 覆盖度"]
    S6 --> G6{"gate：所有 claim<br/>pass 或显式 unknown"}
    G6 -->|否| S3
    G6 -->|是| S7["S7 交付<br/>报告 + bundle + 复现脚本"]
    S7 --> S8["S8 沉淀<br/>skill / 回归语料 / 工具改造"]
```

### S0 立题与授权（Scope & legality）

**目标**：把"帮我看看这个 App"变成可判定的问题。

产出 `investigation brief`：

- 目标产物与来源（路径、哈希、版本、获取方式）
- 允许的动作：只读静态 / 可执行 / 可注入 / 可改内存 / 可联网
- 授权依据（自有软件、CTF、授权审计、互操作性研究）
- 问题清单：每条问题写明**需要的证据类型**和**什么结果算失败**
- 时间盒与预算（引擎启动、反编译、动态分析各占多少）

**Gate**：每条问题都能回答"用什么证据判定它对不对"。做不到就说明问题太大，继续拆。

> 这一阶段 90% 的人会跳过，然后花三小时在错的目标上。

### S1 指纹与路由（Triage）

**目标**：用最低成本确定"这是什么、该用哪条工具链"。

顺序永远是**解析器优先于引擎**：先文件头/容器/签名/符号（秒级），再考虑上反编译（分钟级）。

产出 `target card`：格式与架构、打包/加壳/混淆迹象、语言与运行时、已识别依赖（Lumina/FLIRT/符号服务器）、选定工具链及理由、已知限制。

**Gate**：如果目标有明显混淆（字符串加密、控制流平坦化、导入哈希），**先脱混淆再让模型读**。这是 IDA Pro MCP 作者明确写进 README 的经验：模型在混淆代码上表现极差。

### S2 分层取证（Layered evidence）

固定五层，逐层上升，**任一层能回答问题就停**：

| 层 | 内容 | 典型手段 |
| --- | --- | --- |
| L0 容器 | 格式、签名、压缩、内嵌资源 | 文件头解析、unblob/binwalk、包清单 |
| L1 元数据 | 导入导出、字符串、配置、版本、构建信息 | 解析器直接读，不反编译 |
| L2 结构 | 函数/类/模块图、xref、调用关系 | 符号化、调用图、模块依赖 |
| L3 语义 | 伪代码、关键算法、数据结构 | 反编译 + 人工/模型标注 |
| L4 运行时 | 实际调用序列、参数值、内存状态 | hook、trace、抓包、进程捕获 |

原则：**不跳层**。跳过 L1 直接读伪代码，是"读了三小时发现密钥就在配置里"的根源。

### S3 假设-验证循环（Hypothesis loop）

一次只推进**一个**假设，围绕它批量取最小必要证据，然后判定。产出 `finding`：

```yaml
id: F-007
claim: "许可证校验在 0x4012A0 中通过 CRC32 + 常量表比对完成"
status: observed | inferred | unknown
evidence: [E-112, E-118]        # 必须可点回原始记录
counter_evidence: [E-121]       # 有反例必须写
coverage: "仅覆盖 x86-64 主模块，未覆盖插件目录"
confidence: high | medium | low
next_probe: "若需确认，hook 该函数观察入参"
```

**Gate**：三态必须显式；没有证据引用的 finding 直接作废；有反例未处理的不能升级置信度。

### S4 运行时补证与差分

只有在静态答不了、且具备运行时条件时才做：hook 关键函数、录制浏览器场景、抓包、进程内存捕获。

三个高价值用法：

1. **静态/运行时对账**：静态推断"这里会调用 X"，运行时验证是否真的调用。不一致本身就是重要发现（可能走了另一条分支或存在反调试）。
2. **版本差分**：同一功能在两个版本/两个平台上的差异，往往比读单个版本更快定位改动点。
3. **语料采集**：把运行时拿到的真实输入输出留作 S6 的差分测试集。

### S5 重建（Reconstruct）

**先写最小可测实现，再谈完整移植**。优先纯函数（算法、协议编解码、坐标/音频/加密变换），因为它们可以被差分测试；有状态、有 UI 的部分后做。

明确分离两件事：**观测到的行为**（必须有证据）和**设计选择**（可以自由，但要在报告里标注）。

### S6 等价性验证（Verification gate）

三层验证，从强到弱：

1. **行为差分**：用 S4 采集的原始语料（输入→输出对）跑原程序与重建，逐条比对。用例数、通过率必须写进报告。
2. **字节级比对**：同编译器、同编译选项重新编译，对比函数字节/指令序列。完全一致是最强证据，不一致要能解释（编译器版本、优化等级、内联差异）。
3. **覆盖度声明**：逐条 claim 标注 `pass / fail / unknown`，并说明 unknown 缺什么。**推断不得升级为 pass。**

**Gate**：存在未关闭的 unknown 时，交付物可以出，但必须显式标注"此结论未验证"，不能笼统说"已完成"。

> 这一层是当前生态最大的空白。REA 的 `verify_reconstruction` + 权威分级表就是把它工程化的样本，可以直接照抄思路。

### S7 交付

交付物应当是四件套，而不是一段聊天：

- `report.md`：结论 + 证据链 + 限制 + 未解问题
- `evidence bundle`：可导入、可回放的证据包
- `reproduce.sh` / notebook：从样本到结论的可重跑脚本
- `unknowns backlog`：按影响排序的后续调查清单

### S8 沉淀

把稳定下来的流程固化：写成 skill（方法论）、封装成 MCP 工具（重复动作）、沉淀成回归语料（下次改版直接跑）。

### 4.1 相对现状的改动点

| 环节 | 现状（多数项目） | v2 增强 | 为什么 |
| --- | --- | --- | --- |
| 路由 | 模型自由选择工具 | 格式判定 → 指定首工具 + 解析器优先 | 省 token、少走弯路 |
| 取证 | 直接拉反编译 | L0–L4 分层，能停就停 | 80% 问题在前两层就能答 |
| 结论 | 自然语言 | finding 三态 + 证据 ID + 反例 | 幻觉无处藏身 |
| 未解项 | 不提 | 落盘为 backlog，未关闭不得宣称完成 | 让"不知道"变成可管理状态 |
| 重建 | 一次性写完 | 最小可测实现 + 语料先行 | 可验证性驱动设计 |
| 验收 | 无 | 行为差分 → 字节比对 → 覆盖度 | 唯一能证明"确实一样"的手段 |
| 复现 | 聊天记录 | 报告 + bundle + 脚本 | 团队协作、回归、审计的前提 |

---

## 5. 横切实践

**上下文治理**：一律 summary-first；完整记录留在工具侧，用 ID 引用；单次返回超过预算就分页而不是重跑；长会话定期导出 bundle 存档。

**反幻觉**：三态标注是底线；禁止让模型做进制转换和算术（用工具）；"没搜到"只能表述为"在 X 范围内未发现"，不能表述为"不存在"；字符串/文件名不构成行为证据。

**成本控制**：解析器 > 符号分析 > 反编译 > 动态分析，严格按此顺序花钱；只在出现具体缺口时扩展；同一分析禁止重复执行。

**并行**：拆成互不依赖的问题（不同模块、不同层），分派子 agent，各自返回来源/结论/未解项，主 agent 合并去重。共享证据账本，避免重复劳动。

**安全与合规**：全程本地；样本不外传；只用自己拥有或获授权的软件；商业工具（IDA/Hopper）授权自负，不碰破解版。这条在 REA 的 DISCLAIMER 里写得很明确，也是这类工具能长期存在的边界。

---

## 6. 可直接套用的模板

### 6.1 Skill / 提示词骨架

```markdown
# 角色
你是逆向调查员。目标：用最少调用回答一个可判定的问题。

# 铁律
1. 先路由：判断目标类型，再选工具；解析器优先于反编译器。
2. 先概览后钻取：默认 summary，只有出现具体缺口才展开。
3. 每条结论标注 [观测] / [推断] / [未知]，并附证据 ID。
4. 未解问题立即写入 unknowns，禁止用猜测填空。
5. 不自己做进制/算术，用工具。
6. 静态分析不得表述为"观察到执行"。
7. 交付前逐条回看问题清单，标注已答/部分/未解。

# 流程
S1 指纹 → S2 分层取证 → S3 假设循环 → S4 运行时补证 →
S5 最小重建 → S6 差分验收 → S7 交付
```

### 6.2 Unknown 记录

```yaml
id: U-003
question: "首次启动时许可证是否缓存到 SQLite？"
blocked_by: "需要运行时观测，当前环境无注入权限"
supporting: [E-041]
contradicting: [E-052]
impact: "影响离线模式的重建正确性"
recommended_probe: "在受控环境 hook sqlite3_open 并观察调用"
status: open
```

### 6.3 反模式清单

- 一次拉全量反编译丢给模型（上下文爆炸 → 幻觉）
- 拿字符串出现位置当"功能存在"的证据
- 没登记未知项就开始写实现
- 重建"看起来能跑"就宣布完成，不做差分
- 在混淆/加壳代码上直接提问
- 让模型心算地址偏移和进制
- 把"样本里没找到"说成"不存在"
- 纯 GUI 手工分析，无法复现、无法 CI

---

## 7. 选型建议

| 你的场景 | 推荐组合 |
| --- | --- |
| 想快速看懂一个 App/功能 | REA（MCP + skill）+ 按需 hopper/ghidra |
| 已有 IDA 工作流 | ida-pro-mcp（或官方 ida-mcp），配上面的提示词骨架 |
| 纯开源、零商业授权 | Ghidra + GhidraMCP/ReVA，或 REA 的 Ghidra provider |
| 无 GUI / CI 批量 | ida-mcp-rs、ghidra-mcp headless、rea CLI |
| Android | jadx-ai-mcp + apktool-mcp-server + hooker（Frida） |
| Web / Electron / SPA | REA 的 JS 分析与浏览器抓包，或 Playwright/Chrome DevTools MCP |
| 游戏/ROM 重编译 | 游戏专用 skill（re-skill、字节匹配反编译 skill）+ 差分语料 |
| 需要"证明重建正确" | 只有 REA 的 claim 验收或自建差分 + 重编译比对 |

---

## 8. 参考来源

- [morluto/rea](https://github.com/morluto/rea) — README、`.agents/skills/reverse-engineer-anything/SKILL.md`、`references/evidence-workflows.md`、`docs/reconstruction-coverage.md`
- [mrexodia/ida-pro-mcp](https://github.com/mrexodia/ida-pro-mcp) — Prompt Engineering 与 Accuracy Tips 章节
- [cyberkaida/reverse-engineering-assistant](https://github.com/cyberkaida/reverse-engineering-assistant) — context rot 与工具设计理念
- [bethington/ghidra-mcp](https://github.com/bethington/ghidra-mcp)、[LaurieWired/GhidraMCP](https://github.com/LaurieWired/GhidraMCP)
- [zinja-coder/jadx-ai-mcp](https://github.com/zinja-coder/jadx-ai-mcp)、[apktool-mcp-server](https://github.com/zinja-coder/apktool-mcp-server)
- [CreditTone/hooker](https://github.com/CreditTone/hooker)、[vmoranv/jshookmcp](https://github.com/vmoranv/jshookmcp)、[LING71671/open-reverselab](https://github.com/LING71671/open-reverselab)
- [index-login/MobileRE-Skill](https://github.com/index-login/MobileRE-Skill)、[Fausto-404/ai-mobile-reverse-skills](https://github.com/Fausto-404/ai-mobile-reverse-skills)、[vgrichina/re-skill](https://github.com/vgrichina/re-skill)
- [albertan017/LLM4Decompile](https://github.com/albertan017/LLM4Decompile)、[reacher-z/Awesome-REA](https://github.com/reacher-z/Awesome-REA)
