# Tasks

## 1. 底部导航与路由骨架

- [x] 1.1 更新 `apps/native/src/shared/graphics/icons/ProductTabIcon/ProductTabIcon.tsx` 与 `apps/native/src/app/i18n/locales/zh-CN.json`，将第 3 个产品 Tab 标签由「历史」改为「趋势」，图标替换为圆角图框＋上升折线（未选中描边、选中实心镂空折线），并确认 `pnpm --filter @health-cv-app/native run typecheck` 通过。
- [x] 1.2 在 `apps/native/src/app/navigation/types.ts`、`RootNavigator.tsx` 注册无底栏独立路由 `HistoryRecords`（支持传入可选指标、起止日期区间与来源页标识），并更新 `apps/native/src/pages/user/UserScreen/UserScreen.tsx` 使「我的健康记录」入口跳转至 `HistoryRecords`（默认近 30 天），确认路由类型检查通过。

## 2. 历史模型与分页查询层

- [x] 2.1 在 `apps/native/src/app/query/keys.ts` 与 `apps/native/src/app/query/resources.ts` 新增单页分页查询 `measurementHistoryPage({ metric, from, to, offset, limit })`，挂载于 `[...root, 'measurements', 'records', ...]` 前缀下以与 `invalidateMeasurements()` 协同失效，并补充对应查询单测验证分页与认证代次隔离通过。
- [x] 2.2 扩展 `apps/native/src/pages/history/historyModel.ts`：补充各指标参考正常区间配置、区间状态判定（`low` / `normal` / `high`）、范围条起止刻度计算、采集方式／模式双标签映射、接触式详情跳转判定（血压、指尖各指标及指尖主动心率可跳转，面部心率与未知来源不可跳转）以及默认近 30 天计算，更新/补充现有 `apps/native/tests/` 历史模型测试并通过 `pnpm --filter @health-cv-app/native run test`。

## 3. 趋势图、统计区与共享历史组件

- [x] 3.1 升级 `apps/native/src/pages/history/HistoryTrend/`：按需注册 ECharts `VisualMapComponent` 与 `MarkLineComponent`，实现按参考区间分段着色、水平均值参考虚线与标注、极值状态色三角标记、交互白心点状态色外圈、图内左上趋势标题、血压右上图例（单曲线隐藏图例）与 `marginHorizontal: -16` 外扩布局，并确认 `replaceMerge: ['series', 'visualMap']` 切换指标与图例时无旧系列或提示残留。
- [x] 3.2 在 `apps/native/src/pages/history/` 抽出共享目录组件 `HistoryMetricHeader`、`HistoryDateModal`（固定六行日历与年月日切换）与 `HistoryRecordCard`（单条独立白底细边框无阴影卡片、采集方式／模式双标签、糖尿病风险 16/22 两行居中、可跳转右箭头与面部静态行等宽留白），并确认与现有 `SelectionSheet` 配合无类型或布局回归。
- [x] 3.3 在 `apps/native/src/pages/history/` 实现去卡片全宽平铺统计组件（含基于 `react-native-svg` 的分段渐变区间分布标尺与均值落点，血压两行全宽堆叠）及按指标区分的快速检测入口组件（心率二选一、复用 `useMeasurementAccess` 门控与跳过偏好），确认不增加 design-demo 之外的文字说明或免责声明。

## 4. 趋势页重构与独立历史记录页

- [x] 4.1 重构 `apps/native/src/pages/history/HistoryScreen/`：接入新版趋势图、平铺统计区、快速检测入口与单条独立卡片最近 5 条记录（标题旁标注区间数量），移除旧的「全部记录」与简易单条详情弹窗；「查看全部」带入当前指标与起止日期跳转 `HistoryRecords`，接触式记录凭 `taskId` 直达 `BloodPressureResults` / `FingertipResults`，确认 `pnpm --filter @health-cv-app/native run typecheck` 通过。
- [x] 4.2 新增 `apps/native/src/pages/history/HistoryRecordsScreen/` 及对应分页 Hook：顶部复用 `HistoryMetricHeader` 与 `SelectionSheet`，下方提供起止日期区间按钮（复用 `HistoryDateModal`）与总条数展示，按每页 50 条分页加载并展示上一页／页码／下一页导航，复用 `HistoryRecordCard` 跳转详细结果页并在返回后保留筛选与页码；加载、空态与失败沿用趋势页统一无 Toast 语义，补充中文文案到 `zh-CN.json` 并确认单测与类型检查通过。
- [x] 4.3 同步更新 `docs/development/frontend-development.md` 中关于趋势 Tab、趋势图分段着色与独立历史记录页的对应说明，确认文档与实现口径一致。

## 5. 集成与视觉对比验证

- [x] 5.1 运行 `pnpm --filter @health-cv-app/native run typecheck` 与 `pnpm --filter @health-cv-app/native run test`，确认全部通过。
- [x] 5.2 启动 Android 模拟器与本地 `docs/design-demo`（端口 `4173`），逐页验证并截图对比：底部「趋势」Tab、血压／心率／糖尿病风险趋势页（含分段着色、均值虚线、平铺统计、分布标尺、快速检测入口与双标签独立卡片）、接触式记录跳转详细结果页并返回、面部心率不可点击、以及从趋势页和「我的」分别进入 `HistoryRecords` 的日期筛选与分页切换，确认视觉效果与 Demo 对齐且无多余文案或免责声明。
