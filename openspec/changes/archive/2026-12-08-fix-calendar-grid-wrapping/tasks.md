# Tasks

## 1. 历史日期区间弹窗网格布局修复

- [x] 1.1 更新 `apps/native/src/pages/history/HistoryDateModal/styles.ts` 与 `HistoryDateModal.tsx`，移除 `flex-wrap: wrap` 和百分比宽度（`14.285714%`、`33.333333%`），改为显式 `CalendarRow` + 子项 `flex: 1; min-width: 0`（1 行星期头 + 6 行 × 7 列日期格，以及 4 行 × 3 列年／月选项），并通过 `pnpm --filter @health-cv-app/native run typecheck` 验证无类型错误

## 2. 出生日期单日弹窗网格布局修复

- [x] 2.1 更新 `apps/native/src/shared/components/BirthDateModal/styles.ts` 与 `BirthDateModal.tsx`，同步改为显式 `CalendarRow` + 子项 `flex: 1; min-width: 0`（1 行星期头 + 6 行 × 7 列日期格，以及 4 行 × 3 列年／月选项），并通过 `pnpm --filter @health-cv-app/native run typecheck` 验证无类型错误

## 3. 集成与运行验证

- [x] 3.1 运行 `pnpm --filter @health-cv-app/native run test` 确认既有单测通过，并在 Android 模拟器（如 400 dp / 411.4 dp 逻辑宽度，或常规模拟器）启动 Debug 构建分别验证趋势页／历史记录页日期弹窗与健康资料出生日期弹窗的星期标题、六行七列日期格（含选中态正方形与切月不跳高）及年／月 4×3 面板均对齐且无末列折行
