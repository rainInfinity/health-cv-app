# Tasks

## 1. 原生共享动效原语与基础渲染优化

- [x] 1.1 在 `apps/native/src/shared/theme/theme.ts` 中将 Android 9+ 的 `surfaceElevation.overlay` 调整为 `boxShadow` 投影（低版本保留原 `elevation`），并新建 `shared/components/CenteredModal`（提供缩放渐隐进出场、滞留卸载、递增代次防竞态、退场期禁用交互、全面屏透明状态栏/导航栏与 `reduceMotion` 支持）；验证 `pnpm --filter @health-cv-app/native run typecheck` 通过。
- [x] 1.2 新建 `shared/components/PressableScale`（原生驱动按压轻缩放与松手回弹，禁用及 `reduceMotion` 下静止），并用 `React.memo` 包装 `shared/components/GradientBackground`；重构 `shared/components/ActionButton` 使用百分比线性渐变消除首帧纯色闪跳并接入 `PressableScale`（禁用与加载态不缩放）；验证 `pnpm --filter @health-cv-app/native run typecheck` 通过。

## 2. 原生居中弹窗与 Toast 统一接入缩放渐隐

- [x] 2.1 改造 `shared/components/FeedbackHost` 与 `FeedbackDialog`：通用弹窗及强制更新弹窗接入 `CenteredModal`（点击按钮立即执行业务回调同时视觉平滑退场），阻断式与非阻断式 Toast 统一接入缩放渐隐进出场，且 `showToast` / `replaceToast` 替换现有提示时外层遮罩与卡片保持在位不闪退并对结果图标轻弹入；运行 `pnpm --filter @health-cv-app/native run test` 确认 `toast-lifecycle` 与 `page-feedback` 等测试全部通过。
- [x] 2.2 改造 `app/legal/LegalConsentHost` 接入 `CenteredModal`（跳转 `AboutTerms` / `AboutPrivacy` 暂隐时即时收起不残留拦截层，返回原页平滑恢复），同步将 `BirthDateModal`、`HistoryDateModal`、`HistoryQuickMeasure`、`FingertipPlacementGuide`、`ChestPlacementGuide` 统一接入 `CenteredModal`；运行 `pnpm --filter @health-cv-app/native run test` 确认 `legal-consent`、`health-history`、`fingertip-placement-reminder`、`blood-pressure-chest-guide` 测试通过。

## 3. 原生页面转场、按压反馈与页内状态过渡

- [x] 3.1 更新 `app/navigation/RootNavigator`（`Onboarding` 与 `ProductTabs` 设为 `fade`，其余二级页含登录/注册设为 `slide_from_right`，`Startup` 保持静态无品牌动画）与 `app/navigation/ProductTabs`（开启底栏 `animation: 'fade'`、选中 Tab 图标轻微回弹、`History` 设 `lazy: false` 并确认未聚焦不提前请求历史数据）；运行 `pnpm --filter @health-cv-app/native run test` 确认 `startup-flow`、`auth-navigation`、`native-product-pages` 等测试通过。
- [x] 3.2 在 `HomeScreen`（四张指标卡与血压详情）、`FeaturesScreen`（三张检测部位大卡）与 `HistoryRecordCard`（仅可跳转行）接入 `PressableScale` 统一按压微反馈；验证 `pnpm --filter @health-cv-app/native run typecheck` 通过且静态记录行与禁用态不缩放。
- [x] 3.3 实现原生页内局部过渡：`HomeDataSlot` 骨架屏/刷新态切就绪读数淡入、`OnboardingScreen` 两步方向轻位移淡入、`HistoryDateModal` 与 `BirthDateModal` 翻月及日/月/年切换轻位移淡入（保持六行高度不变）、`FeedbackScreen` 与 `ProfileAccountScreen` 折叠箭头 180° 平滑旋转及展开面板轻淡入；更新 `docs/development/frontend-development.md` 记录本次原生动效约定，并运行 `pnpm --filter @health-cv-app/native run typecheck && pnpm --filter @health-cv-app/native run test` 确认全部通过。

## 4. Web design-demo 同步对齐展现

- [x] 4.1 更新 `docs/design-demo/app.js` 与 `docs/design-demo/styles.css`：在 `openSheet` / `closeSheet` 中为居中布局补齐缩放位移渐隐进出场（底部 `selection` / `wheel` 保持既有滑入滑出），在 `showToast` / `closeToast` 中实现缩放渐隐进出场与替换态外层不闪退及图标轻弹入；在端口 `4173` 启动 Demo 验证通用弹窗、强制更新、协议弹窗、日历弹窗与四种 Toast 表现。
- [x] 4.2 在 `docs/design-demo/app.js` 与 `docs/design-demo/styles.css` 中补齐页面与 Tab 切换过渡（开屏到首屏淡入、主 Tab 间轻淡入、二级页方向轻滑淡入、底栏选中图标轻回弹，不影响侧栏衍生状态预览），并为按钮、首页指标卡、功能部位卡及可跳转历史记录卡统一 `:active` 微缩反馈；在端口 `4173` 验证核心页面跳转与点击反馈。
- [x] 4.3 在 `docs/design-demo/` 中同步页内局部过渡：首页刷新恢复读数淡入（`data-states.js` / `data-states.css`）、`#onboarding` 与 `#privacy` 方向轻位移淡入、历史与出生日期日历翻月与视图切换轻位移淡入（`history-date-picker.js` / `birth-date-picker.js`）、意见反馈历史与账号安全折叠面板轻淡入与箭头旋转（`account-pages.js` / `profile.js`）；同步更新 `docs/design-demo/AGENTS.md` 与 `docs/design-demo/README.md`，并在端口 `4173` 核查常规竖屏表现无布局跳变。

## 5. 双端联调核验

- [x] 5.1 启动 Android 模拟器运行原生应用并对照 `http://127.0.0.1:4173/` 的 `design-demo`，按常规竖屏与默认字号走查核心路径（开屏切首页、Tab 切换、二级页往返、弹窗与 Toast 进出场及替换、卡片/按钮按压、骨架屏淡入、引导切步、日历翻月及折叠面板），确认双端动效节奏一致且未破坏采集离页守卫、协议拦截与历史查询行为。

## 6. 趋势页浮层加载与区间分布标尺动画

- [x] 6.1 改造原生 `HistoryScreen` 与 `HistoryTrend`：同一已登录会话内保留上次有效视图快照并以内容区居中浮层呈现加载态（加载中禁止底层交互并隐藏旧点位提示，认证失效、请求失败或返回空区间立即清空快照），确保切换指标／周期后存活的 ECharts 实例执行 350ms 曲线切换动画；同时改造原生 `HistoryStatistics`（`key={index}` 复用槽位 + `useNativeDriver: true` 350ms 区间渐变条与均值圆点平滑过渡）。
- [x] 6.2 在 Web `docs/design-demo/history.js` 中为区间分布标尺（`.hist-range-fill` 与 `.hist-range-dot`）补齐 350ms 切换平滑过渡，并同步更新 `docs/development/frontend-development.md`、`docs/design-demo/AGENTS.md` 与 `docs/design-demo/README.md`；运行原生 `typecheck`、`test` 并在 Android 模拟器与 `http://127.0.0.1:4173/` 实测趋势图与区间标尺切换动画及失败／空态边界。

## 7. 顶部指标连续轨道动画与趋势页加载浮层可视居中

- [x] 7.1 改造原生 `HistoryMetricHeader`（及 `shared/motion.ts`、`HistoryScreen`、`HistoryRecordsScreen`）：以单个 `useNativeDriver: true` 连续轨道驱动 5 项指标的左右位移、缩放（`0.62 ↔ 1`）、双层交叉变色与下拉箭头显隐（单步 `260ms cubicOut`，跨多项 `min(400, 260 + (|delta| - 1) * 45)ms cubic-bezier(0.32, 0.72, 0, 1)`，支持中途无缝衔接与 `reduceMotion`／未聚焦静默落位）；同时优化原生 `HistoryScreen` 加载浮层内的 36 dp 加载圈定位，使其按 `ScrollView` 当前可视区与内容区交集纵向居中，不再被长内容撑至页面底部。
- [x] 7.2 在 Web `docs/design-demo/`（`history.js`、`styles.css`、`pages.js`、`app.js`、`history-records.js`）同步实现趋势页与历史记录页顶部指标连续轨道动画（同参数曲线、无 `prefers-reduced-motion` 分支），更新 `docs/development/frontend-development.md`、`docs/design-demo/AGENTS.md` 与 `docs/design-demo/README.md`，运行原生 `typecheck` 与 `test`，并在 Android 模拟器与 `http://127.0.0.1:4173/` 实测验证。

## 8. 修复非底栏页面转场稳定性与趋势图方案 D 过渡

- [x] 8.1 原生端修复非底栏页面转场稳定性（`RootNavigator` 稳定路由选项并在路由切换调用 `dismissModal({ immediate: true })`、`FeedbackHost` 支持即时收起避免弹窗退场遮挡新页面滑入、`HistoryQuickMeasure` 补充 `immediateHide={!focused}`、`ProductTabs` 延后预挂载非首屏 Tab 避免开屏 150ms 淡入被吞帧）并将趋势图改为方案 D（`HistoryScreen` 传入 `metric`、`HistoryTrend` 以 `history-${metric}-${component}` 区分同指标平滑过渡与跨指标从左向右描线展开）。
- [x] 8.2 Web `docs/design-demo/` 同步修复 `app.js`（仅点击侧栏衍生状态预览时跳过转场，修正 `#profile`/`#profile-account`/`#profile-health` 及 `#measure-chest` 转场判定）与 `history.js`（`series.id` 改为 `history-${metric.key}-${index}` 实现同指标平滑、跨指标描线展开），同步更新开发与设计约定文档，并执行原生 `typecheck`、`test` 及双端实测验证。

## 9. 修复原生二级页连续快速切页偶发丢失转场动画

- [x] 9.1 新增共享同步安全区容器 `shared/components/SafeAreaBox`（基于普通 `View` + `useSafeAreaInsets()` 按 `edges` 同步计算并与外部 `style` 内边距叠加），替换全应用全部 7 处原生 `<SafeAreaView>`（`PageContainer`、`ProfilePageShell`、`HistoryRecordsScreen`、`FeedbackScreen`、`MeasurementGuide`、`FingertipResults`、`BloodPressureResults`），并将 `RootNavigator` 二级页默认 `animation` 由 `slide_from_right` 改为 `ios_from_right`。
- [x] 9.2 同步更新 OpenSpec 变更文档与 `docs/development/frontend-development.md`，运行 `pnpm --filter @health-cv-app/native run typecheck` 与 `pnpm --filter @health-cv-app/native run test`，并在 Android 模拟器实测连续 3～5 次快速往返多个二级页确认每次转场稳定播放且安全区排版正常。

## 10. 修复真机弹窗跳变丢缩放并切换 `@react-navigation/stack` 局部平移淡入淡出转场

- [x] 10.1 先在 Web `docs/design-demo/app.js` 调整二级页局部水平平移 + 淡入淡出 + 缓动曲线参数（初稿参考：位移约 `32px`、push `220ms` / pop `200ms`、`cubic-bezier(0.22, 1, 0.36, 1)`，跳转右→左、返回左→右），在端口 `4173` 启动供用户试调并确认最终位移、时长与动画曲线参数。
- [x] 10.2 修复原生 `shared/components/CenteredModal` 与 `shared/components/FeedbackHost` 阻断式 Toast：`CenteredModal` 拆分为外层控制器与按打开会话递增 `sessionKey` 挂载的内层组件，改用单 `progress` 进度值插值驱动，进场等待 `<Modal onShow>` 且根容器 `onLayout` 非零尺寸后再经一帧启动，并将缩放/位移变换下沉至紧包卡片的 `ModalCardMotion` 层；阻断式 `AnimatedToastView` 同步改为会话级挂载并等待 `onShow` 与非零尺寸后播进场；运行 `pnpm --filter @health-cv-app/native run typecheck` 与 `pnpm --filter @health-cv-app/native run test`。
- [x] 10.3 原生端安装 `@react-navigation/stack` 与 `react-native-gesture-handler`，在应用入口顶部引入 `react-native-gesture-handler` 并用 `GestureHandlerRootView` 包裹根视图；将 `app/navigation/RootNavigator` 由 `createNativeStackNavigator` 切换为 `createStackNavigator`（`detachInactiveScreens={false}`、`gestureEnabled={false}`，`Startup` 关闭动画，`Onboarding`/`ProductTabs` 保持淡入，其余二级页按 10.1 确认参数配置右→左局部平移淡入与左→右局部平移淡出曲线并遵循 `reduceMotion`），同步更新受影响的 `StackNavigationProp` / `StackScreenProps` 类型导入。
- [x] 10.4 同步更新 `docs/development/frontend-development.md`、`docs/design-demo/AGENTS.md` 与 `docs/design-demo/README.md` 中的导航与动效约定，运行 `pnpm --filter @health-cv-app/native run typecheck && pnpm --filter @health-cv-app/native run test`，并在包含新原生依赖构建的 Android 模拟器／真机环境实测多次重复开关弹窗与连续往返二级页，确认无位置跳变、无丢缩放、无丢页面转场动画。
