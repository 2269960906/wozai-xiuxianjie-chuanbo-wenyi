# 瘟疫公司（Plague Inc: Evolved）REA 逆向分析报告（首轮）

> 日期：2026-12-24　·　目标：`C:\Users\坂森晖\Downloads\DuTe8042201`（用户自备副本）
> 授权与边界：按 `D:\agent workplace\agents.md` 铁律，本次只做**玩法机制与数值规格**研究，不搬运任何代码、素材、文本、音乐或商标；分析全程只读，**未启动游戏、未运行目标进程**。

---

## 1. 结论先行

1. 目标可分析：这是一个 **Unity 2019.4.41f2、Mono（非 IL2CPP）** 的 PC 版，核心玩法逻辑全部在未混淆的 `Assembly-CSharp.dll`（1562 个类型、17016 个方法）里，IL 可读，REA 托管检查 + 补充 IL 解析都能稳定进行。
2. 玩法骨架已摸清：`World → SPWorld` 主循环，`Disease → LocalDisease → SPLocalDisease → SPDisease` 病原体状态，`Country/SPCountry` 国家状态，`Technology`/`Reward` 构成升级树与效果词表，`GameEventManager` / `GovernmentActionManager` 构成数据驱动的随机事件与政府应对系统，解药竞赛与特殊模式（吸血鬼、假新闻、解药模式、Xenolith、猿流感、死灵）各有独立分支。
3. **具体数值（科技名称/价格/前置、国家人口/航线、事件与政府行动的条件与效果）不在 C# 里**，而是作为文本资源放在 Unity 资产（`sharedassets0.assets` 等）里，由 `DataImporter.ImportWorld` / `World.LoadEvents` / `LoadGovernmentActions` / `LoadDynamicNews` 等在启动时读入。要看这些数据还需要额外的 Unity 资产提取步骤，本轮未做。
4. 来源提示：目录里有「独特吧」推广 `.url`、`._.DS_Store`、以及 `ScenarioCreator/steam_api64.dll.valve` + `steam_settings/`，**像第三方绿色/分流打包**。只取机制研究，不要传播包，也不要在分析中启用任何打包自带的组件。
5. 对自研项目的直接价值：升级系统的 `changeTo*` / `tech_impact_*` 效果键、事件与政府行动的条件/效果结构、解药推进与封关逻辑、特殊模式分支，这些「结构」都值得借鉴；具体数值本项目应自己设计并重新平衡。

---

## 2. 证据与可信度标注

| 来源 | 性质 | 说明 |
| --- | --- | --- |
| REA 证据（`ev_...`） | 工具产物，可引用 | `rea inspect-managed-artifact` / `inspect-managed-members` 的只读元数据与 CIL 哈希证据；只证明类型/成员/字符串存在，**不给出 IL 文本** |
| 补充 IL 解析（`il_*.txt`） | 我自写的派生解析 | 用 `System.Reflection.Metadata` 自写只读反汇编器（`il_dump.cs`）输出的 IL 指令；与 REA 证据区分，属于 **inference 级别** 的阅读结果，未做运行时验证 |
| 运行时观察 | 无 | 未启动游戏，不含任何 L4 运行时证据 |

关键 REA 证据 ID（与 `rea_*.json` 对应）：

- 程序集/成员：`ev_151d608e319a5389236bed680c7c16d955d8e911d077b00ffba2a2dbcc352340`（artifact 摘要）、`ev_7dad388b5d45cb087fe4f696846ec472d37ffcf00f21b107bad6677ad11fd0ea`（Disease 成员与字符串）
- 世界/疾病：World `ev_416404d1…82fd`、SPWorld `ev_4cb896ca…82fc`、LocalDisease `ev_08f91868…4c37`、SPLocalDisease `ev_5524833c…76d9`、SPDisease `ev_b9896338…f218`、SPDiseaseData `ev_40eeceec…d1f6`、SPLocalDiseaseData `ev_b2e1ce38…0c76`
- 国家：Country `ev_fb9cd39c…b9c7`、SPCountry `ev_b7ba57c9…fff2`
- 升级/奖励：Technology `ev_02a5bd88…e757d`、Gene `ev_d4db2a8c…4836`、GemAbility `ev_852c42c4…9f9e`
- 事件/政府：GameEventManager `ev_9c72b6f8…3750`、GameEvent `ev_e5718314…02a4c5`、AllEvents `ev_b118a974…0210`、GovernmentActionManager `ev_1e12a527…d5a1`、GovernmentAction `ev_1b5c9c7e…480d`
- 其他：DiseaseSimulator `ev_e6f353cb…3e9`、Population `ev_963860cb…0d0b`、TravelRoute `ev_fd922e13…6f16`、History `ev_30fdf2bf…ad16`、GameStats `ev_4279e838…a07c`

（完整哈希见各 `rea_<Type>.json` 的 `normalized_result.evidence.evidence_id`。）

---

## 3. 目标身份与来源

| 项 | 值 |
| --- | --- |
| 形态 | Unity 2019.4.41f2（`globalgamemanagers` 内版本串），Mono 2.x 运行时，Windows x64 |
| 主程序 | `PlagueIncEvolved.exe`（650,752 B）+ `UnityPlayer.dll`（26,173,352 B） |
| 核心程序集 | `PlagueIncEvolved_Data/Managed/Assembly-CSharp.dll`（2,983,936 B，sha256 `22fe1e99…d192`，MVID `e2b3c389-17c4-42d5-a061-9c87578ad156`） |
| 规模 | 1562 个类型，17016 个方法，未混淆 |
| 其他程序集 | `Assembly-CSharp-firstpass.dll`、`Flow.dll`；另有独立编辑器 `ScenarioCreator/`（自带一套 `Assembly-CSharp.dll`，本轮未展开） |
| 打包痕迹 | 两个 `独特吧…url`、`._.DS_Store`（macOS 元数据）、`ScenarioCreator/steam_api64.dll.valve`、`ScenarioCreator/steam_settings/` → 第三方绿色/分流打包，非 Steam 原样目录 |

`app.info` 写着 "Ndemic Creations / Plague Inc Evolved"。按工作区铁律，这些只用于身份确认，不进我们的产品。

---

## 4. 代码架构地图

### 4.1 继承骨架

- **世界**：`World`（抽象）→ `SPWorld`（单机）；另有 `MPWorld`、`CoopWorld`（多人/合作，本轮不展开）。
- **疾病**：`Disease` → `LocalDisease` → `SPLocalDisease` → `SPDisease`；本地分支带 `LocalDiseaseData`/`SPLocalDiseaseData`，全局带 `DiseaseData`/`SPDiseaseData`（509 个字段）。
- **国家/地区**：`Country` → `SPCountry`，数据在 `SPCountryData`。
- **升级树**：`Technology`（179 字段）+ `Reward`（效果载体，`tech_impact_*`）+ `Gene` + `GemAbility`。
- **事件**：`GameEventManager` + `GameEvent` + `EventOutcome` + `ParameterCondition` + `ParameterEffect` + `AllEvents`。
- **政府应对**：`GovernmentActionManager` + `GovernmentAction`（96 字段）。
- **工具层**：`Population`、`TravelRoute`、`Vehicle`、`GameStats`、`History`、`DiseaseSimulator`、`CRand`/`FixedSeedRand`、`ModelUtils`、`EncodedResources`/`XMLManager`。
- **存档/场景**：`GameSerializer`、`SaveSerializer`、`Scenario`、`CGameManager`、`DataImporter`。

### 4.2 主循环（观察）

- `World.GameUpdate()`：`DiseaseTurn += 1` → 调 `DoGameUpdate(DiseaseTurn)`；`EventUpdate()` → `DoEventUpdate(int)`。
- `SPWorld.DoGameUpdate(int)`（约 1006 行 IL）：教学触发计数（`turnsToTrigger3B/5A/7A/8A/9A/10A/11A/19A/22A/25A/27A`）→ 胜负检查 → 设置 `disease.turnNumber = DiseaseTurn` → 循环 `preSimulate + 1` 次 `Disease.GameUpdate()` → 任务模式钩子 `MapModsCommon.OnDiseaseSimulate` → `ShowGameEndMessage`、`turnsUntilGameEnd`（假新闻模式固定 5）、`zombieWin/zombieLoss/vampireWin/vampireLoss`、`IsTechEvolved` 检查。
- `World` 里还有 `CheckGovernmentActions(Country)`、`LoadEvents(string|byte[], EEventDiseaseType, bool, string)`、`LoadGovernmentActions(string, EActionDiseaseType)`、`LoadDynamicNews`、`EvolveRandomTech` / `DeEvolveRandomTech`。
- `World.Initialise(...)` 第一步调 `DataImporter.ImportWorld(...)` 与 `DataImporter.ImportPetriDishSymptoms(...)` —— 数据入口在 `DataImporter`。

### 4.3 疾病更新分派（观察）

`SPDisease.GameUpdate` 按 `diseaseType` 分派：

| diseaseType 值 | 分支 |
| --- | --- |
| 11 | `GameUpdate_Vampire`（约 2050 行） |
| 12 | `GameUpdate_FakeNews`（约 617 行） |
| 13 | `GameUpdate_Cure`（约 1897 行） |
| 17 | `GameUpdate_Xenolith`（约 2077 行） |
| 其他 | 标准更新 `GameUpdate`（约 850 行） |

`SPLocalDisease` 同构：`GameUpdate`（约 1966 行）、`GameUpdate_Cure`（约 3313 行）、`GameUpdate_Vampire`（约 1291 行）、`GameUpdate_FakeNews`（约 492 行）。

### 4.4 国家更新

`SPCountry.GameUpdate`（约 620 行）驱动本地转移：`TransferPopulation` / `TransferPopulationNoPipe`、`VehicleArrived`（约 1012 行）、`TransmissionUpdate_Vampire`、`DroneAttack`、`ProcessNeuraxPlaneArrival`、`GameUpdate_Cure`、`GameUpdate_Vampire`。

`SPCountry.GameUpdate_Cure` 里能看到口径：重算 `totalInfected`（含 `controlledInfected`）、`totalZombie`、`currentPopulation = totalInfected + totalZombie + totalHealthy + healthyRecoveredPopulation`，并以 `原始人口` 为分母算 `deadPercent / infectedPercent / zombiePercent / healthyPercent / healthyRecoveredPercent`。

---

## 5. 数据放在哪（关键发现）

- C# 里**没有**「科技表 / 国家表 / 事件表」的硬编码内容；`World.Initialise` 把外部字符串交给 `DataImporter.ImportWorld`，其余通过 `LoadEvents` / `LoadGovernmentActions` / `LoadDynamicNews` 加载。
- 资源读取走 `EncodedResources.Load(string, Type)`（返回 `TextAsset`）和 `XMLManager.LoadXMLData<T>(string)`；实际文本资源打包在 Unity 资产文件里：`PlagueIncEvolved_Data/sharedassets0.assets`（约 151 MB）、`level0`、`resources.assets` 等。
- 结论（inference）：要拿到**升级项名称/价格/前置/效果数值、国家人口/气候/经济/医疗/航线、事件与政府行动条目**，需要解析 Unity 资产里的 TextAsset（例如用 UnityPy 类工具，或写一个只读的 Unity 资产序列化解析器）。本轮**未做**，也未动 `ScenarioCreator/` 目录。

---

## 6. 已识别系统与要点（inference，来自 IL 阅读）

### 6.1 三属性与全局/本地词表

- 全局：`globalInfectiousness(/Max/TopMultipler/BottomValue)`、`globalSeverity(...)`、`globalLethality(...)`、`globalSeverityPlusLethality`、`globalAirRate` / `globalSeaRate` / `globalLandRate`、`globalInfectedPercent`、`globalZombiePercent`。
- 本地：`localInfectiousness`、`localSeverity`、`localLethality`、`localCorpseTransmission`、`localDeadBodyTransmission`、`overflowLocalLethality` 等。
- 解药：`cureRequirements`、`cureRequirementBase`、`cureBaseMultiplier`、`researchInefficiency(Multiplier)`、`globalCureResearch`、`globalCureResearchThisTurn`、`cureCompletePercent`、`numCureBubblesWithoutTouch`。
- DNA / 进化点：`dnaPointsGained`、`evoPoints`、`evoSpent`、`evoPrevTurn`、`evoBoost`、`symptom/ability/transmission ExtraCost` 与 `DevolveCost`、`CostIncrease`、`geneticDrift(Max)`、`numDNABubbles(WithoutTouch)`、`blueBubbleBonusDNA`、`orangeBubbleMult`、`redBubbleMult`、`bubbleAutopress`。
- 行为：`closedBordersSpreadEnhance`、`nexusBonus`、`lethalityDelayTurns`、`uncontrolledAttackBias`、`natCatCounter`、`diseaseNoticed`、`diseaseNotified`、`daysToGameWin`、`ape*`、`zombieWin/Loss`、`zombie` 系列。

### 6.2 升级树（Technology / Reward）

- `Technology`：`id、level、name、gridType、gridPosition、cost、original_cost、startPoint、techRequirementOr/And、notRequirementOr/And、eventRequirementAnd、requiredTechOR/AND、notTechOR/AND、category、diseaseType、devolveCostMultipler、cantDevolve、eventLocked、padlocked/padlockId、devolveId/applyDevolveIds、refundPerc、unlockGem、unlockAa、rewardLevel、techLevel`，以及约 150 个 `changeTo*` 效果浮点字段。
- 效果键覆盖：三属性、陆/海/空传播、富/贫/城/乡/热/冷/湿/旱环境传播、尸体传播、`cureBaseMultiplier`、`researchInefficiencyMultiplier`、突变、非受控/受控攻防、跨疾病统计、以及大量布尔能力位（domination、spontaneousInfection、geneticMimic、nexusSmashed、nucleicAcid、replication/interceptor overload、geneCompression、wormPlaneChance、transcendence…）、猿流感/死灵/吸血鬼/解药模式专属字段、`shading*` 人体图着色系数。
- `Reward` 用 `tech_impact_*` 同一套词表，另带 `power_level`、`odds`、`dependencies`、`tech_ident(s)`、`gene_ident`、`loadout_ident`，说明「随机突变/事件奖励」与「手动购买的科技」共用同一效果系统。
- `Technology.Apply(Reward)`（约 442 行 IL）是把效果写进疾病/世界状态的地方，另有 `GetNumber`、`Clone`、`get_LocalisedDescription`、`get_isPreEvolved`。

### 6.3 升级/演变示例机制

- `SPDisease.GameUpdate` 中：`numTurnsWithoutEvoChange >= 3` 时清零并 `evoBoost++`（连续若干回合没有进化点变化会累积「突变运势」）。
- 迷你死灵（`mini_necroa` 场景）：以 `ModelUtils.IntRand(1, 130)` 与 `10 - apeSpeed + evoBoost` 比较决定是否给进化点，成功则 `evoBoost = 0`、`apeSpeed -= 0.5`（下限 -10），奖励点数与 `globalZombiePercent` 相关；潮湿地区会移除僵尸殖民地并让能力 23 免费、反演化 `mn_infestation_remove` 并置 `eventLocked`。
- `DiseaseSimulator`：每个指标是 `{min, value, max}`，`SetSimulatorValuePercentage` 做 `value = clamp(max * pct / 100, min, max)`，`GetSimulatorValueFromPercentage` 为逆运算——用于编辑/沙盒场景的三属性滑杆。

### 6.4 事件与政府行动

- `GameEventManager`：17 字段、24 方法，核心是 `ParameterCondition`（条件）→ `EventOutcome`（结果）→ `ParameterEffect`（效果）的数据驱动管线；`AllEvents` 存全量事件表；`GameEvent` 带 `EEventDiseaseType`（ALL/STANDARD/NECROA/SIMIAN/CUSTOM）。
- `GovernmentActionManager`：`ActionPossible`（约 1061 行）判定可执行性，`MeetsConditions` / `MeetsPriorityCondition` / `MeetsCureOverrideConditions` 做条件与优先级，`PerformGovernmentAction`（约 410 行）执行，`AmendActions` / `CheckGovernmentActions(Country)` 接入主循环。

### 6.5 枚举（节选）

- `EDiseaseType`：BACTERIA=0, VIRUS=1, FUNGUS=2, PARASITE=3, PRION=4, NANO_VIRUS=5, BIO_WEAPON=6, NEURAX=7, NECROA=8, SIMIAN_FLU=9, TUTORIAL=10, VAMPIRE=11, FAKE_NEWS=12, CURE=13, CURETUTORIAL=14, DISEASEX=15, FROZEN_VIRUS=16, XENOLITH_TYPE=17。
- `EPopulationType`：HEALTHY=0, INFECTED=1, DEAD=2, ZOMBIE=3, NONE=4, HEALTHY_SUSCEPTIBLE=5, HEALTHY_IMMUNE=6, APE_HEALTHY=7, APE_INFECTED=8, APE_DEAD=9, INFECTED_SHARED=10, HEALTHY_RECOVERED=11。
- `ERouteType`：None/Land/Air/Sea/Ape。
- `EContinentType`：NONE..ASIA=5。
- `EInfectionMethod`：IM_UNKNOWN=0, IM_PLANE=1, IM_LAND=2, IM_NEXUS=3, IM_BOAT=4, IM_FUNGALSPORE=5。
- `EndGameResult`：None=0, Infected=1, Dead=2, Cured=3, Disconnected=4, Resigned=5, Destroyed=6。
- 其余：`ECountrySize`、`ECureScenario`、`EVaccineProgressStage`、`EResearchStage`、`EDefeatType`、`EAbilityType`（reanimate=0 … antivax_capital_aa=26）。

---

## 7. 本轮未完成 / 未知项

| 项 | 状态 |
| --- | --- |
| 具体数值表（科技/国家/事件/政府行动/新闻文本） | **未知**：在 Unity 资产 TextAsset 里，未提取 |
| 分支模式的完整行为（死灵、猿流感、吸血鬼、Xenolith、解药模式、多人/合作） | 只看了分派与入口，未逐行通读 |
| `SPCountry.GameUpdate` / `TransferPopulation` / `SPLocalDisease.GameUpdate` 的精确公式 | 已定位，未深读（最长方法 3300+ 行 IL） |
| 随机数实现（`CRand` / `FixedSeedRand`）的种子与分布细节 | 已导出 IL，未细读 |
| 存档格式（`GameSerializer` / `SaveSerializer`） | 未展开 |
| `ScenarioCreator/` 编辑器与数据格式 | 未展开（可能是导出资产数据的捷径） |
| 运行时行为（是否真的这样跑） | **未验证**：未启动游戏，全部为静态推断 |
| 反编译为 C# 的可读性 | IL 可读但冗长；若需更高效率可装 ILSpy/ilspycmd（未安装，属可选） |

---

## 8. 建议的下一步

1. **拿数据表**：解析 `sharedassets0.assets`（及 `level0`、`resources.assets`）里的 TextAsset，或看 `ScenarioCreator/` 的数据导出/格式定义；目标是升级项、国家、事件、政府行动四张表。
2. **精读三处核心**：`SPDisease.GameUpdate`（标准传播 + DNA/突变/警觉）、`SPLocalDisease.GameUpdate`（本地 SIRD 转移与航线）、`SPCountry.GameUpdate` / `TransferPopulation`（跨地区转移与封关）。
3. **整理成规格文档**：把「观察到的机制」翻译成原创游戏的设计参数（不要照搬数值与命名），再落到工作区 `AGENTS.md` 的 M0–M6 里程碑。
4. 可选：若想省读 IL 的时间，可安装 ilspycmd 做只读反编译辅助理解（同类工具，不改变证据边界）。

---

## 9. 工作产物

全部在 `D:\agent workplace\docs\plagueinc-rea-notes\`：

- 类型清单：`types.txt`、`enums.txt`、`enums_out.txt`
- REA 导出与摘要：`rea_<Type>.json`、`sum_<Type>.txt`
- 自写解析脚本：`dump_types.ps1`、`summarize.js`、`method_sizes.js`、`enum_dump.cs/.ps1`、`il_dump.cs`、`il_dump.ps1`、`il_dump_all.ps1`
- IL 转储（32 个类型）：`il_<Type>.txt`
