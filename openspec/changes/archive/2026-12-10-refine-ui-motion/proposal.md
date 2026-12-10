# Proposal

## Why

当前原生应用（`apps/native`）与 Web 交互设计稿（`docs/design-demo/`）在底部抽屉和历史趋势图已有克制的过渡效果，但居中弹窗、Toast、页面与 Tab 切换、高频卡片/按钮按压反馈以及页内状态切换普遍存在闪消失、生硬瞬切或缺少反馈的问题。本次变更同步打磨双端 UI 展示与交互动效，在保证双端展现一致的前提下提升日常操作的流畅度与跟手度：自定义微动效沿用 RN `Animated`（`useNativeDriver: true`，不引入 Reanimated 4），原生根栈则由 `@react-navigation/native-stack` 切换为官方 JS 驱动的 `@react-navigation/stack`（配套引入 `react-native-gesture-handler`），以彻底解决 Android Fragment 转场在二次及以后偶发丢失动画且无法自定义局部平移淡入淡出曲线的问题（发版时按新原生 APK 基准递增版本并归档登记）。

## What Changes

本次目标端为**两端同步**（原生 `apps/native` 与 Web `docs/design-demo/`），按平台惯用机制分别落地同一套动效节奏与视觉语义：

- **居中弹窗与 Toast 统一缩放渐隐动效**：
  - 全应用居中弹窗（通用弹窗、强制更新、协议同意、历史/出生日期日历、心率方式选择、指尖/贴胸放置指导等）与 Toast 统一采用「进场放大淡入、退场微缩淡出并在动画完成后卸载」的过渡机制。
  - Toast 连续替换（如 loading 转为 success/error）时保持外层遮罩与卡片在位不闪退，仅平滑切换内部状态内容。
  - 原生端补全日期弹窗全面屏透明状态栏/导航栏覆盖，在 Android 9+ 将浮层阴影升级为更柔和的 `boxShadow`；同时将 `CenteredModal` 与阻断式 Toast 改为会话级独立挂载、单进度值驱动并等待 `<Modal onShow>` 与容器非零尺寸后再启动进场，且将缩放变换下沉至紧包卡片的内层节点，彻底消除 Android Fabric `<Modal>` 首帧 `0×0 → 全屏` 引起的位置跳变及二次打开缩放动画消失。
- **页面与底部 Tab 切换流畅度优化**：
  - 统一页面转场语义：开屏（保持画面本身静态、不加品牌动画）离开切入引导页或主页采用淡入过渡；其余常规二级页（含登录/注册）采用**局部水平平移 + 淡入淡出 + 缓动曲线**转场（跳转页面从右向左局部平移淡入，返回页面从左向右局部平移淡出；具体位移幅值、时长与曲线先在 `design-demo` 试调确认后双端锁定一致）。
  - 底部四个产品 Tab 切换采用轻柔淡入过渡，选中 Tab 图标增加轻微回弹反馈。
  - 原生端根栈由 `@react-navigation/native-stack` 切换为 `@react-navigation/stack`（配套引入 `react-native-gesture-handler` 并在根入口包裹 `GestureHandlerRootView`，`detachInactiveScreens={false}`、`gestureEnabled={false}`），通过 `cardStyleInterpolator` 与 `transitionSpec` 以原生驱动 `Animated` 稳定播放开屏淡入及二级页局部平移淡入淡出曲线，彻底摆脱 `react-native-screens` Android Fragment 事务在第二次及以后偶发丢失转场动画的问题；同时保留 `GradientBackground` 记忆化、`ActionButton` 消除首帧纯色闪跳、`RootNavigator` 路由切换即时收起弹窗遮罩、同步安全区容器 `SafeAreaBox` 替代页面根级原生 `<SafeAreaView>` 以及 `ProductTabs` 仅首屏同步挂载 `Home` 并在开屏淡入后再后台预挂载其余 Tab；Web `design-demo` 仅点击侧栏衍生状态预览时跳过转场，常规页面跳转（含个人资料三页）稳定按确认参数播放局部平移淡入淡出转场。
- **高频交互入口统一按压微反馈**：
  - 为按钮（`ActionButton`）、首页 4 张指标卡与「血压详情」、功能页 3 张部位大卡、可跳转历史记录卡提供统一的按压轻缩放反馈，消除点击无反馈或生硬变透明的手感差异。
- **页内状态切换轻量过渡**：
  - 首页骨架屏切至真实读数采用淡入过渡；首次引导两步切换采用带方向感的轻位移淡入；日历月/年面板切换与翻月增加轻位移淡入；意见反馈历史区与账号安全互斥表单展开/收起采用箭头平滑旋转与内容轻淡入。
  - 原生趋势页切换指标／周期／日期时的加载态改为内容区浮层（同一已登录会话内保留底层图表与统计实例在位不卸载，失败、空态或退出仍立即清除），加载圈居中定位于筛选栏下方的当前可视区域内；双端趋势图按指标区分系列身份——**同指标**切换周期／日期／图例执行 `350 ms cubicOut` 平滑过渡，**跨指标**切换触发 `350 ms cubicOut` 从左向右描线展开动画（避免不同指标折线强行点对点扭曲变形）；双端区间分布标尺（范围渐变条与均值落点）同步执行 `350 ms cubicOut` 平滑滑动过渡。
  - 双端趋势页与独立历史记录页的顶部指标切换栏改为连续水平轨道动画，切换时同步呈现左右位移、字号缩放与颜色过渡，下拉跨多项选择时采用次线性快速曲线飞掠中间项并柔和刹停落位。
- **平台适配差异约束**：
  - 原生端全部自定义动效与页面栈转场由 RN `Animated`（`useNativeDriver: true`）驱动（栈导航使用 `@react-navigation/stack` 与 `react-native-gesture-handler`，不引入 Reanimated 4），且遵循系统 `reduceMotion` 设置。
  - Web `docs/design-demo/` 使用 CSS Transitions / Keyframes 与 Web Animations API 对齐相同展示节奏，按 `docs/design-demo/AGENTS.md` 只按正常动态效果实现与验证，不新增 `prefers-reduced-motion` 分支。

## Capabilities

### New Capabilities

- `ui-motion-and-transitions`: 定义原生应用与 Web 设计稿共用的居中弹窗/Toast 缩放渐隐过渡、页面与底部 Tab 转场语义、高频交互按压微反馈及页内状态轻量过渡契约。

### Modified Capabilities

<!-- 无既有规格需求变更；既有开屏静态展示、采集离页守卫、协议拦截与历史查询时机保持不变。 -->

## Impact

- **原生应用（`apps/native`）**：
  - 共享组件与主题：`shared/theme/theme.ts`、新增共享居中浮层壳、`PressableScale` 与同步安全区容器 `SafeAreaBox`、`PageContainer`、`FeedbackHost`、`FeedbackDialog`、`ActionButton`、`GradientBackground`、`BirthDateModal`。
  - 导航与宿主：`app/navigation/RootNavigator`、`app/navigation/ProductTabs`、`app/legal/LegalConsentHost`。
  - 页面局部组件：`pages/home/HomeScreen`、`pages/home/HomeDataSlot`、`pages/home/OnboardingScreen`、`pages/features/FeaturesScreen`、`pages/history/HistoryMetricHeader`、`pages/history/HistoryScreen`、`pages/history/HistoryRecordsScreen`、`pages/history/HistoryTrend`、`pages/history/HistoryStatistics`、`pages/history/HistoryDateModal`、`pages/history/HistoryQuickMeasure`、`pages/history/HistoryRecordCard`、`pages/measurement/MeasurementGuide`、`pages/measurement/FingertipResults`、`pages/measurement/BloodPressureResults`、`pages/measurement/ContactMeasurement/FingertipPlacementGuide`、`pages/measurement/BloodPressureMeasurement/ChestPlacementGuide`、`pages/user/profile/ProfilePageShell`、`pages/user/FeedbackScreen`、`pages/user/ProfileAccountScreen`。
  - 依赖与发版：新增 `@react-navigation/stack` 与 `react-native-gesture-handler`（应用入口顶部引入并以 `GestureHandlerRootView` 包裹根视图，路由类型同步切换为 `StackNavigationProp` / `StackScreenProps`）；因引入原生依赖，发版须递增原生版本号（`expo.version` 与 `android.versionCode`）并按 Pushy 新原生 APK 基准流程重新构建与归档登记，不直接沿用旧基准 PPK 热更。
- **Web 交互设计稿（`docs/design-demo/`）**：
  - `app.js`、`pages.js`、`styles.css`、`data-states.css` / `data-states.js`、`history.js`、`history-records.js`、`history-date-picker.js`、`birth-date-picker.js`、`profile.js`、`account-pages.js`，并在完成后同步文档约定（`docs/development/frontend-development.md`、`docs/design-demo/AGENTS.md`、`docs/design-demo/README.md`）。
