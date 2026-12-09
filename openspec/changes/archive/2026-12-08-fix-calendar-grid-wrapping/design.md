# Design

## Context

详见 `proposal.md` 的背景说明。当前原生端两处日期弹窗（`apps/native/src/pages/history/HistoryDateModal/` 与 `apps/native/src/shared/components/BirthDateModal/`）均采用同一套网格布局模式：

- 日期面板：单个 `CalendarGrid`（`flex-direction: row; flex-wrap: wrap`）直接容纳 7 个星期标题与 42 个日期单元格，每个子项设置 `width: 14.285714%`。
- 年／月面板：单个 `CalendarGrid`（`flex-direction: row; flex-wrap: wrap`）容纳 12 个选项，每个子项设置 `width: 33.333333%`。

React Native 0.86.3 内置的 Yoga 引擎按 IEEE 754 单精度浮点（`float32`）解析百分比宽度（`value * referenceLength * 0.01f`），并在 `calculateFlexLine` 中使用严格大于判定（无浮点容差）决定是否折行。当容器宽度为如 `334.0 dp`（`1200px @ 480dpi`，400 dp 屏宽扣除 66 dp 横向边距与边框）或 `345.42856 dp`（411.4 dp 屏宽）时，7 个 `14.285714%` 子项的单精度累加值比容器宽超出约 `0.00003 dp`，触发每 6 格提前折行，导致第 7 列（周六）落至下一行首列且右侧留下约一列宽的空白。

## Goals / Non-Goals

**Goals:**
- 在不依赖任何屏幕宽度、DPI 或浮点舍入行为的前提下，彻底消除 `HistoryDateModal` 与 `BirthDateModal` 日期面板（7 列）及年／月面板（3 列）的末列折行错位。
- 保留两处弹窗既有视觉规格（固定 6 行高度、48 dp 最小触控高度、日格内居中 1:1 圆角正方形高亮、年月项四边内缩高亮）与全部状态／交互语义。

**Non-Goals:**
- 不改动 `docs/design-demo` Web 设计稿（Web 端使用 CSS Grid，无此问题）。
- 不将 `HistoryDateModal` 与 `BirthDateModal` 合并抽象为新的共享日历基础组件，避免超出本次缺陷修复范围的额外重构。
- 不改动头像抽屉（`AvatarGrid`，`width: 25%`）等其他网格组件。

## Decisions

### 决策 1：以显式行容器 + 子项 `flex: 1` 替代 `flex-wrap: wrap` + 百分比宽度

- **做法**：
  - 将 `CalendarGrid` 改为纵向容器（默认列方向，无需 `flex-wrap: wrap`），新增 `CalendarRow`（`flex-direction: row; width: 100%`）。
  - 日期面板渲染为 1 个星期标题行（7 个 `CalendarWeekdayCell`，`flex: 1; min-width: 0`）+ 6 个日期行（将 42 格按每 7 格分组，每格 `CalendarCell` 使用 `flex: 1; min-width: 0`）。
  - 年／月面板渲染为 4 个 `CalendarRow`（将 12 项按每 3 项分组，每项 `CalendarOption` 使用 `flex: 1; min-width: 0`）。
  - `CalendarHighlight` 保持现有 `width: 100%; max-width: ${theme.icon.touchTarget - 8}px; aspect-ratio: 1`（日期格）与绝对定位四边内缩 `4px`（年月格）。
- **理由**：Yoga 在单行内对 7 个或 3 个 `flex: 1` 子项做均分分配且不启用换行，从结构上不存在跨行折行的可能，也不受浮点累加精度影响；同时无需 `onLayout` 测量，首帧即可稳定渲染。
- **备选方案与取舍**：
  - *调小百分比（如改为 `14.28%`）*：仍依赖隐式换行机制，且行末留出未填满空隙，属于脆弱规避手段，舍弃。
  - *通过 `onLayout` 测量容器宽并计算 `Math.floor(width / 7)`*：引入状态与二次测量，首帧存在闪动风险且代码更复杂，舍弃。

### 决策 2：两处弹窗各自独立修改，不提前抽取公共网格组件

- **做法**：分别更新 `HistoryDateModal` 与 `BirthDateModal` 的样式与渲染分组（仅需极简的按固定步长分组逻辑），不新增跨目录公共日历组件。
- **理由**：两处组件本身在区间选择、禁用未来日期、清除按钮与高亮 props（`$inside` vs `$disabled`）上已有差异，本次改动每处仅涉及约 20–30 行 JSX 与样式，直接就地修改最简单、回归面最小。

## Risks / Trade-offs

- **文本极长撑宽单列的风险** → 给 `CalendarWeekdayCell`、`CalendarCell` 与 `CalendarOption` 同时设置 `flex: 1` 与 `min-width: 0`，且星期（单字）、日期（1–2 位数字）、年（4 位数字）和月（1–2 位＋「月」）宽度均远小于单列宽，常规字号下不会挤压邻列。
- **日格高亮正方形在 `flex: 1` 容器下的尺寸一致性** → `CalendarCell` 仍提供明确的均分宽度与 `padding: 4px`，子元素 `CalendarHighlight` 通过 `width: 100%; max-width: 40px; aspect-ratio: 1` 与原布局保持完全一致的宽高计算。
