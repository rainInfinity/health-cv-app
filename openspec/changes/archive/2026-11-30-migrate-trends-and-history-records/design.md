# Design: 趋势改版与独立历史记录页

## Context

参见 [proposal.md](./proposal.md) 的背景与目标。当前原生历史实现位于 `apps/native/src/pages/history/`（`HistoryScreen`、`HistoryTrend`、`historyModel`、`useHistoryInterval`），使用 `ProductTabs` 第 3 个 Tab（`History`），数据通过 `app/query/resources.ts` 的 `measurementHistory` 整段分页拉取，并通过页面内 `Modal` 承载「全部记录」和简易单条详情。本变更在保留既有真实后端查询、认证代次隔离和北京时间归档规则的前提下，对齐 `docs/design-demo` 的趋势页视觉与交互，并拆分独立的 `HistoryRecords` 页面。

## Goals / Non-Goals

**Goals:**
- 完整迁移趋势页（底栏图标与名称、分段着色趋势图、均值虚线、无卡片平铺统计与区间分布标尺、快速检测入口、双来源标签独立卡片与接触式直达详细报告）和独立分页 `HistoryRecords` 页。
- 复用现有云端接口（`GET /api/v1/{channel}/measurements` 与任务详情）和测量门控（`useMeasurementAccess`），零新增原生依赖，支持 Pushy PPK 热更新。
- 严格不添加 `docs/design-demo` 之外的文字说明或免责声明。

**Non-Goals:**
- 不修改 `docs/design-demo` 页面或后端接口契约。
- 不修改 `FingertipResultsScreen` / `BloodPressureResultsScreen` 报告页内部布局（直接复用既有 `taskId` 路由）。
- 不在本变更中重组「我的」页菜单整体结构（仅将既有「我的健康记录」入口路由改为 `HistoryRecords`，菜单重组留待 `migrate-profile-and-account-security`）。

## Decisions

### 1. 趋势图按参考区间分段着色与均值虚线的原生 ECharts SVG 适配
- **决策**：在 `HistoryTrend.tsx` 按需注册 ECharts 6.0.0 的 `VisualMapComponent`（piecewise）与 `MarkLineComponent`，继续使用 `@wuba/react-native-echarts/svgChart` 的 SVG 渲染器；通过 `setOption(..., { replaceMerge: ['series', 'visualMap'] })` 更新，确保指标切换时不残留旧分段映射。
- **细节与替代方案**：
  - 沿用现有 `rgba(..., 0)` 透明端点写法处理面积渐变（避免 Android SVG 忽略 8 位十六进制透明色导致初帧变黑）。
  - 血压两条曲线（收缩压品牌青 `#0AB6C0`、舒张压薄荷绿 `#2BC7A0`）和单指标曲线按 Demo `normalRanges` 分段着色：偏低统一 `accent.blue`，偏高统一 `accent.rose`（均值文字标签采用高对比玫瑰深色）。
  - 备选方案是手绘 `react-native-svg` 折线图；但 ECharts 已承担坐标映射、平滑曲线、动态图例与 350 ms 过渡，复用 ECharts 成本最低且与 Demo 渲染器一致。

### 2. 图表外扩与图内标题布局
- **决策**：`HistoryScreen` 内容容器保留 `24 dp` 水平内边距（`theme.layout.pageGutter`），`ChartStage` 使用 `marginHorizontal: -16` 向左右外扩至距屏边 `8 dp`，图内趋势标题绝对定位在左上角 `left: 16`（视觉上与下方 24 dp 内容左对齐），血压图例绝对定位在右上角 `right: 16`，单曲线指标不渲染图例。
- **理由**：与 `docs/design-demo/styles.css` 外扩拉宽绘图区的设计语义一致，同时不破坏页面内其他区域的统一 24 dp 边距。

### 3. 无卡片平铺统计区与分段渐变区间分布标尺
- **决策**：移除 `StatisticCard` 白底边框卡片，改为全宽平铺容器（血压按收缩压／舒张压两行全宽堆叠）。区间分布范围条使用 `react-native-svg` 的 `LinearGradient` + `Rect` 按偏低／正常／偏高阈值计算线性渐变停靠点绘制，均值圆点以绝对定位 `View` 叠加在条带上方。
- **理由**：React Native 原生 `View` 不支持 CSS `linear-gradient`；使用既有 `react-native-svg` 绘制渐变条无需引入新依赖，且避免多段拼接产生的像素缝隙。
- **参考刻度与边界**：收缩压默认 `90–150`（正常 `90–139`）、舒张压默认 `60–110`（正常 `60–89`）、心率默认 `50–110`（正常 `60–100`）、呼吸率默认 `8–20`（正常 `12–20`）、血氧默认 `85–100`（正常 `95–100%`）；当区间真实极值超出默认刻度时直接以真实极值作为端点；最高等于最低时只显示均值落点。

### 4. 趋势页最近记录展示数量与独立卡片复用
- **决策**：抽出共享目录组件：
  - `HistoryMetricHeader`：居中指标＋下拉图标＋左右相邻指标切换，配合 `SelectionSheet`。
  - `HistoryDateModal`：固定六行日期与年月日切换的页内日历弹窗。
  - `HistoryRecordCard`：单条独立白底细边框无阴影卡片，包含日期、时间、拆分后的「采集方式／采集模式」双来源标签、中性读数（风险 16/22 两行居中）及可跳转右箭头（面部主动／无扰心率隐藏箭头并用等宽占位对齐）。
- **原生滚动权衡**：Demo 在主页面内嵌了限高 5 条、最多 20 条的内部滚动区；Android `ScrollView` 内嵌垂直滚动容易与整页滑动冲突。原生趋势页直接平铺展示当前区间最近 5 条记录卡片（标题旁显示 `最近 x 条、共 y 条`），查看全部记录由「查看全部」进入独立 `HistoryRecords` 页。
- **来源标签兼容**：真实后端记录的 `captureMethod` / `captureMode` 对旧历史数据可能为 `null`；为 `null` 时仅省略缺失的标签，不根据算法名或指标补造来源；接触式指标（血压、呼吸率、血氧、糖尿病风险）及 `captureMethod === 'fingertip' && captureMode === 'active'` 的心率记录凭 `record.taskId` 跳转对应详细结果页，其余心率记录保持静态行。

### 5. 独立 `HistoryRecords` 页的真分页查询与默认日期区间
- **决策**：
  - 在 `RootStackParamList` 新增 `HistoryRecords: { metric?: HistoryMetric; from?: string; to?: string; source?: 'trends' | 'account' } | undefined`，在 `RootNavigator` 中注册为无底栏页面。
  - 在 `apps/native/src/app/query/keys.ts` 与 `resources.ts` 新增 `measurementHistoryPage({ metric, from, to, offset, limit })`，按每页 `50` 条直接请求单页 `GET /api/v1/{channel}/measurements`，不拉取全量区间；查询键挂在 `[...root, 'measurements', 'records', metric, from, to, offset, limit]` 下，使既有 `invalidateMeasurements()` 按 `[...root, 'measurements']` 前缀自动统一失效最新、趋势与历史记录分页缓存。
  - 从「趋势 → 查看全部」进入时直接继承当前指标与起止日期区间；从「我的」进入时，因后端 `from`/`to` 为必填参数，默认查询血压及截至北京时间当天的近 30 天闭区间（`moveCalendarDate(today, -29)` 至 `today`），初始页码为 1。
  - 切换指标或确认新日期区间时重置页码为 1；进入详细结果页再返回时，由于 `HistoryRecords` 留在根栈中，页面内存筛选与当前页码自然保留。

### 6. 趋势页快速检测入口
- **决策**：在统计区下方（糖尿病风险在日期栏下方）新增 `QuickMeasureBar` 组件，点击后统一经 `useMeasurementAccess` 检查认证、渠道模型与跳过准备偏好：
  - 血压 → `method: 'chest', target: 'bloodPressure'`
  - 呼吸率／血氧／糖尿病风险 → `method: 'fingertip'` 对应 target
  - 心率 → 弹出轻量选择（复用 `SelectionSheet` 或 `showModal` 二选一：「面部心率检测」对应 `method: 'face'`，「指尖脉搏检测」对应 `method: 'fingertip', target: 'heartRate'`）
- 进入检测准备或检测后返回，自然回到趋势 Tab。

### 7. 底部 Tab 名称与图标
- **决策**：保留内部路由键名 `History`（避免大范围改动导航深链与参数引用），将展示标签由「历史」改为「趋势」，在 `ProductTabIcon` 中将 `kind="history"` 的 SVG 路径替换为 Demo 的圆角图框＋上升趋势折线（未选中描边、选中通过独立 `<Mask>` 实心镂空折线）。

## Risks / Trade-offs

- **[ECharts SVG `visualMap` 在原生渲染器的兼容性]** → 在 Android 模拟器上实测血压双曲线和单曲线的分段着色、面积填充、均值虚线与图例切换，若 `visualMap` 与面积渐变在 SVG 渲染器下有色带偏差，通过明确指定 `areaStyle` 渐变与有限 `pieces` 区间规避。
- **[旧历史记录缺失 `captureMethod`/`captureMode` 导致心率是否可跳转判断]** → 仅在确认 `captureMethod === 'fingertip' && captureMode === 'active'` 时允许心率跳转 `FingertipResults`，缺失来源的旧记录按静态行处理，避免点进无详情或错误报告页。
- **[「我的 → 历史记录」默认近 30 天在长期未测用户下可能为空]** → 空态保留清晰日期区间选择器与「前往检测」入口，用户可一步改选更长日期区间，避免为凑 50 条发多次探测请求。

## Migration Plan

1. 纯前端 JS 变更，无数据库迁移、无后端改动、无原生依赖新增。
2. 完成后运行 `pnpm --filter @health-cv-app/native run typecheck`、`pnpm --filter @health-cv-app/native run test`，并在 Android 模拟器与本地 `docs/design-demo`（端口 `4173`）逐页截图比对视觉效果。
3. 可直接通过 Pushy PPK 热更新发布到现有 `1.0.3` 基准。
