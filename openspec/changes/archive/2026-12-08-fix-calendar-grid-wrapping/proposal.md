# Proposal

## Why

原生端日期选择弹窗在小米 17 Pro Max 等特定逻辑宽度与像素密度的 Android 设备上会出现第 7 列（周六）折行到下一行周日下方、原周六列变成空列的布局错位。根因是两处日期弹窗均使用单容器 `flex-wrap: wrap` 搭配近似百分比宽度（`14.285714%`），在 Yoga 单精度浮点累加下超过容器可用宽度从而触发隐式换行。

## What Changes

- 目标端仅限原生端（`apps/native`），不修改 `docs/design-demo` Web 设计稿。
- 将历史日期区间弹窗（`HistoryDateModal`）与出生日期单日弹窗（`BirthDateModal`）的日期网格从扁平 `flex-wrap: wrap` + 百分比宽度重构为显式按行等分结构：1 行星期标题（7 格 `flex: 1`）+ 6 行日期（每行 7 格 `flex: 1`）。
- 同步将两处弹窗的年份／月份 12 项选择面板从 `width: 33.333333%` + `flex-wrap: wrap` 改为显式 4 行 × 每行 3 格 `flex: 1`，统一消除近似百分比折行隐患。
- 保持既有视觉层级、1:1 圆角正方形日期高亮、48 dp 最小触控高度、固定六行不跳高以及全部交互语义不变。

## Capabilities

### New Capabilities
（无）

### Modified Capabilities
- `native-health-history`: 明确原生日期弹层的星期标题、六行七列日期与四行三列年月面板按显式行结构等分布局，在各常见 Android 逻辑宽度下均不发生末列折行错位。
- `user-profile-management`: 明确健康资料出生日期单日历弹窗沿用显式按行等分的七列六行日期与四行三列年月网格，确保各常见逻辑宽度下不发生末列折行错位。

## Impact

- 影响文件：
  - `apps/native/src/pages/history/HistoryDateModal/HistoryDateModal.tsx`
  - `apps/native/src/pages/history/HistoryDateModal/styles.ts`
  - `apps/native/src/shared/components/BirthDateModal/BirthDateModal.tsx`
  - `apps/native/src/shared/components/BirthDateModal/styles.ts`
- 不涉及接口、数据模型、依赖或原生模块变更，无需重新发布原生基准包。
