# Design

## Context

动机与问题背景见 [proposal.md](./proposal.md)。本次变更目标端为 **原生 `apps/native` 与 Web 设计稿 `docs/design-demo` 双端同步**，仅覆盖详细结果展示判定、三色标签样式、动态解读结论文案与主动面部检测页状态列局部布局，不改变后端契约、采集协议或云端同步流程。

当前约束：
- 原生趋势页 [historyModel.ts](../../../apps/native/src/pages/history/historyModel.ts) 已集中定义 `HISTORY_NORMAL_RANGES`（收缩压 `90–139`、舒张压 `60–89`、心率 `60–100`、呼吸率 `12–20`、血氧 `>=95`）与 `classifyHistoryReading`。
- 原生历史记录卡 [HistoryRecordCard/styles.ts](../../../apps/native/src/pages/history/HistoryRecordCard/styles.ts) 与 `design-demo` [styles.css](../../../docs/design-demo/styles.css) 已建立一致的三色柔和底色配方，本次沿用同一色值体系，不新增主题色表。
- 当前工作区存在未提交变更 `refine-ui-motion`，其中 `docs/design-demo/styles.css`、`docs/design-demo/README.md` 与 `docs/development/frontend-development.md` 存在在途修改；本次修改严格限定于目标区块，保持完全隔离。

## Goals / Non-Goals

**Goals:**
- 指尖详细结果（原生与 `design-demo`）在成员成功时复用统一参考区间按原始数值判定 `low` / `normal` / `high`，统一标签文案与三色样式，成员失败隐藏右上角评估标签。
- 原生指尖心率参考区间修正为 `60–100 次/分`，原生指尖与血压详细结果补齐与 `design-demo` 对齐的动态解读结论文案（含糖尿病风险按 `riskLevel` 区分 `0` 与 `1 / 2`）。
- 原生主动面部心率无信号标签精简为「无结果」，放宽状态列宽度并施加单行约束，确保常规竖屏、默认字号下 12 种状态标签单行不折行；同步核对 `design-demo` 状态胶囊单行样式。

**Non-Goals:**
- 不改动后端接口、采集算法、云端同步状态机或原生权限流程。
- 不为大字号、横屏或极端尺寸扩展专项布局矩阵；大字号折行保底行为沿用现有 `expandedText` 逻辑。
- 不改动 `design-demo` 面部检测页的状态机范围（其演示仍只包含 `ready` / `running` / `ended`）。

## Decisions

1. **参考区间与单值分类直接复用 `historyModel.ts`**
   - 方案：在指尖与血压详细结果解读中直接复用 `HISTORY_NORMAL_RANGES` 与 `classifyHistoryReading`（基于原始浮点读数判定，不使用 `Math.trunc` 后的展示值）；血压整体三级继续沿用 `classifyBloodPressure`。
   - 原因：趋势页与详细结果页必须使用完全一致的边界定义（心率 `<60` / `>100`、呼吸率 `<12` / `>20`、血氧 `<95`、收缩压 `<90` / `>=140`、舒张压 `<60` / `>=90`），复用单一数据源可避免阈值漂移。
   - 替代方案：在 `FingertipResults` 与 `BloodPressureResults` 各自重写阈值判断或新建共享层。前者重复定义易不一致，后者对当前少量调用方属于过度抽象，因此直接复用 `historyModel.ts`。

2. **评估标签三色沿用既有主题与柔和底色配方**
   - 方案：
     - `normal`：前景 `brand.action`（`#087D83`），背景 `brand.subtle`（`#E5F7F6`）
     - `low`：前景 `accent.blue`（`#2E6F91`），背景原生 `rgba(46, 111, 145, 0.12)` / Web `color-mix(in srgb, var(--accent-blue) 12%, var(--surface))`
     - `high`：前景 `accent.roseMuted`（`#A64D63`），背景原生 `rgba(221, 93, 125, 0.12)` / Web `color-mix(in srgb, var(--accent-rose) 12%, var(--surface))`
   - 原因：与 `HistoryRecordCard` 来源标签及 `BloodPressureResultCard` 三态色系完全一致，无需改动 `theme.ts` 令牌表（也避免与 `refine-ui-motion` 在 `theme.ts` 产生交叉修改）。

3. **动态解读结论文案通过语义化 i18n 键维护并同步 `en-US.json`**
   - 方案：在 `zh-CN.json` 的 `fingertipResults`、`bloodPressureResults` 与 `pages/face-measurement` 中按状态新增语义键（而非在 TSX 中硬编码中文拼接），同步更新 `en-US.json` 保持命名空间与键结构一致。
   - 原因：符合 `frontend-development.md` 第 5 节的文案资源组织约束，并便于单测与后续维护。

4. **主动面部心率状态列放宽宽度并约束常态单行**
   - 方案：在 `FaceMeasurementScreen.tsx` 中将右侧状态列宽度由固定 `width < 360 ? 78 : 92` 调整为 `width < 360 ? 96 : width < 389 ? 108 : 116`（大字号 `expandedText` 下仍不限固定宽）；状态胶囊使用 `paddingHorizontal: width < 360 ? 6 : 8` 与 `flexShrink: 0`，状态文本在非大字号下设置 `numberOfLines={1}` 且不施加 `flexShrink: 1`。
   - 测算依据：常规屏宽 `360–412 dp`（内宽 `320–372 dp`）下，左侧心率区 `118 dp` + 中间计时器约 `80–84 dp` + 两侧 `8 dp` 间距占用约 `214–218 dp`，剩余 `106–156 dp`；4 字胶囊实宽约 `16 (padding) + 14 (icon) + 6 (gap) + 56–58 (4 chars) ≈ 94 dp`，在 `108–116 dp` 状态列内完全单行且留有余量，同时与左侧 `118 dp` 接近对称，不挤压心率或计时器。
   - `design-demo` 核对：`.face-capture-status` 已有 `white-space: nowrap`，在 `390px` 手机预览内 `.face-session`（`30% ≈ 105px`）可单行容纳 3–4 字标签，核对样式保持单行不截断。

## Risks / Trade-offs

- **与未提交 `refine-ui-motion` 共用部分文档与样式文件** → 仅对目标样式与段落执行精确局部编辑，变更完成后通过 `git diff` 逐段核查，确保未触碰或回退任何 `refine-ui-motion` 改动。
- **Android 模拟器缺乏真实异常人体指尖／血压样本** → 通过单元测试覆盖全部边界数值、成员失败、糖尿病风险三档及 12 种面部状态文案，并在模拟器上实机检查面部检测页及测试账号历史指尖／血压报告的实际视觉渲染；在端口 `4173` 的 `design-demo` 上通过历史记录跳转与部分失败衍生路由直观验证偏低／正常／偏高分色与失败隐藏效果。
