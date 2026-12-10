# Proposal

## Why

当前原生指尖详细结果的指标解读卡片右上角评估标签硬编码为 `"--"`（连成员失败时也残留该标签），解读正文也只有静态概念介绍，且心率参考区间文案残留 `60–80 次/分`，与趋势页及 `design-demo` 的 `60–100 次/分` 和区间解读语义不一致；同时，主动面部心率页在接入云端同步状态后，4 字与 5 字状态标签受限于早期 92 dp 固定槽位宽度而折行。本次同步调整原生端与 `design-demo`，使详细结果解读分类、配色、结论及面部状态展示在两端保持一致。

## What Changes

本次目标端为 **两端（原生 `apps/native` 与 Web 设计稿 `docs/design-demo`）**，仅调整展示判定、配色、文案与局部布局，不修改后端接口、采集协议或云端同步流程：

- **指尖详细结果评估标签与状态分色（两端同步）**：
  - 复用趋势页与 `design-demo` 已确认的参考正常区间（心率 `60–100 次/分`、呼吸率 `12–20 次/分`、血氧饱和度 `>= 95%`），在前端按**原始数值**（不使用展示截断值）判定 `low` / `normal` / `high`。
  - 沿用 `design-demo` 的标签文案：心率与呼吸率为「偏低／静息范围内／偏高」，血氧饱和度为「偏低／参考范围内」；成员失败时隐藏右上角评估标签，不保留 `"--"` 胶囊。
  - 标签按状态使用既有主题三色：偏低采用深蓝 `accent.blue` 与浅蓝底，正常保持深青 `brand.action` 与浅青底 `brand.subtle`，偏高采用深玫红 `accent.roseMuted` 与浅粉底；`design-demo` 的 `.result-assessment` 同步补齐这组偏低／偏高配色。
  - 修正原生 `zh-CN.json` 中指尖看板心率参考区间文案，由 `60–80 次/分` 统一为 `60–100 次/分`。
- **指尖与血压详细结果解读结论文案（原生对齐 `design-demo`）**：
  - 指尖心率、呼吸率、血氧饱和度在成员成功时，于概念介绍后按实际区间状态动态拼接「处于／低于／高于常见（成人静息）参考范围」的结论句；糖尿病风险按服务端 `riskLevel` 区分 `0`（「本次筛查提示较低风险，不表示没有糖尿病，也不是血糖检测结果。」）与 `1 / 2`（「本次筛查提示中风险／较高风险，不表示患有糖尿病，也不是血糖检测结果。」）。
  - 血压详细结果的整体解读、收缩压及舒张压分项解读，按原始双读数与各自参考区间（收缩压 `90–139`、舒张压 `60–89`）动态拼接对应区间结论句，与 `design-demo` 一致；成员失败时不附带成功结论或建议。
- **主动面部心率状态标签精简与防折行（原生与 `design-demo` 布局语义对齐）**：
  - 将原生主动面部心率云端正常无信号的状态标签由 5 字「无有效结果」精简为 3 字「无结果」（下方辅助说明保留「本轮未生成有效心率」）。
  - 放宽原生面部检测页右侧状态列固定宽度限制并约束胶囊内文字单行展示，使常规竖屏、默认字号下全部 12 种采集与云端状态标签（3–4 字）均不换行且不挤压心率读数与计时器；同步核对 `design-demo` 面部检测页状态胶囊的单行样式约束。

**与既有规格的变更说明**：既有 `native-measurement-pages` 规格此前仅确认了血压三级前端判定，指尖详细结果未明确指标解读的区间分类标签与状态分色；本变更将指尖三项参考区间展示判定、解读结论句、评估标签分色及面部状态单行展示纳入规格，仍明确其仅作健康参考展示，不构成医学诊断。

## Capabilities

### New Capabilities
<!-- 本次变更仅修订已有测量页面展示规格，不新增独立 capability。 -->

### Modified Capabilities
- `native-measurement-pages`: 完善指尖详细结果指标解读的参考区间分类标签（按原始数值判定、沿用 `design-demo` 文案、按状态分色、失败隐藏）、修正心率参考区间为 `60–100 次/分`、补齐指尖与血压详细结果的动态解读结论文案，以及将主动面部心率无信号状态标签精简为「无结果」并确保常规显示下全部状态标签单行不换行。

## Impact

- **原生前端（`apps/native`）**：
  - `src/pages/measurement/FingertipResults/`（指标解读组件、样式与区间判定复用）
  - `src/pages/measurement/BloodPressureResults/`（整体与收缩压／舒张压解读文案）
  - `src/pages/measurement/FaceMeasurement/`（状态列布局与防折行）
  - `src/app/i18n/locales/zh-CN.json`（指尖、血压解读文案、心率参考区间及面部 `noSignal` 标签文案）
  - `tests/measurement-results.test.cjs` 等相关核心单元测试
- **Web 设计稿（`docs/design-demo`）**：
  - `fingertip-results.js`、`styles.css`（为 `.result-assessment` 增加偏低／偏高主题分色，核对失败态与文案一致）
  - `face-measurement.js` / `styles.css`（核对状态胶囊单行展示约束）
  - 如有必要同步 `docs/design-demo/AGENTS.md` 与 `docs/development/frontend-development.md`、`docs/development/measurement.md` 中的对应展示约定
- **无影响范围**：不涉及后端 API、数据模型、原生采集模块（`packages/acquisition`）、云端同步队列（`packages/cloud-sync`）及权限流程变更。
