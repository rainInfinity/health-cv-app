# Design: 双端 UI 展示与动效优化

## Context

详见 `proposal.md - Why`。当前项目同时维护：
- 原生应用 `apps/native`：React Native `0.86.3`、Expo `~57`、React Navigation `7`（根栈改为 `@react-navigation/stack` 配套 `react-native-gesture-handler`，底栏沿用 `bottom-tabs`）、`styled-components/native`、`react-native-svg`，并通过 Pushy 管理原生基准 APK 与 PPK 热更新。
- Web 设计稿 `docs/design-demo/`：无框架 DOM + CSS + Web Animations API，用于产品视觉与交互语义设计演示。

现有底部抽屉（`SelectionSheet`、`WheelPicker`、`AvatarPickerSheet`）已实现基于 `Animated`（原生）与 Web Animations API（Demo）的进出场动效，但居中弹窗、Toast、页面与 Tab 转场、卡片/按钮按压反馈及页内状态切换尚未统一收口。

## Goals / Non-Goals

### Goals
- 为双端建立一致的动效节奏与空间语义：居中弹窗缩放渐隐、Toast 稳态替换与缩放渐隐、页面与 Tab 分层转场、高频控件按压微缩及页内局部状态轻量过渡。
- 消除原生端切页与交互中的已知观感瑕疵：弹窗关闭闪消失、Android Fabric `<Modal>` 首帧跳变与二次打开丢缩放、日期弹窗全面屏遮罩露边、Android 浮层投影生硬、`GradientBackground` 重复重建、`ActionButton` 首帧纯色闪跳、趋势 Tab 首次切换顿挫，以及 `react-native-screens` Android Fragment 栈转场在二次及以后偶发丢失动画。
- 动效驱动保持轻量可控（统一由 RN `Animated (useNativeDriver: true)` 与 Web CSS/WAAPI 驱动，不引入 Reanimated 4）；仅为切换 `@react-navigation/stack` 引入必需的 `react-native-gesture-handler`，发布时按新原生 APK 基准递增版本并归档登记。

### Non-Goals
- 不引入 `react-native-reanimated` 或不稳定的 Android `LayoutAnimation` 高度挤压动画；`react-native-gesture-handler` 仅作为 `@react-navigation/stack` 必需依赖接入（默认关闭 `gestureEnabled: false`，不新增手势拖拽关闭抽屉或跟手滑动翻页）。
- 不修改开屏页面本身静态呈现（遵守 `app-startup` 不加品牌动画的约束）。
- 不改变既有业务状态机：采集离页守卫、协议同意门控与阅读页往返恢复、强制更新让出规则、历史查询触发时机与缓存策略均保持不变。
- 不为 Web `docs/design-demo/` 增加 `prefers-reduced-motion` 分支（遵守 `docs/design-demo/AGENTS.md`）。

## Decisions

### 1. 动效引擎：原生用 `Animated (useNativeDriver: true)` + `@react-navigation/stack`，Web 用 CSS / WAAPI
- **决策**：所有动效严格限制在 `opacity` 与 `transform`（`scale`、`translateX`、`translateY`、`rotate`），原生端微动效与根栈页面转场全部使用 RN `Animated` + `useNativeDriver: true`（根栈采用 `@react-navigation/stack` + `react-native-gesture-handler`）；Web 端使用 CSS Transitions / Keyframes 与 `element.animate()`。
- **原因**：在 `opacity`/`transform` 场景下，RN `Animated` 原生驱动运行在 UI 线程，体感流畅且支持完全可控的局部平移淡入淡出插值与自定义贝塞尔曲线；脱离 `react-native-screens` 的 Android Fragment 事务后可彻底消除二次切页丢动画问题，也无需升级引入 Reanimated 4。
- **替代方案**：
  - 继续使用 `@react-navigation/native-stack`——底层绑定 `react-native-screens` 固定 Android XML 动画，既无法实现局部平移+淡入淡出与自定义曲线，真机二次切页仍偶发丢动画；
  - 引入 Reanimated 4 + `react-native-worklets`——需额外适配 RN 0.86 且当前无手势联动或高度布局动画需求，成本偏高。

### 2. 居中弹窗与 Toast 统一过渡壳
- **统一动效节奏**：
  - 居中弹窗进场：`240ms` `cubicOut`；遮罩 `opacity: 0 -> 1`；卡片 `scale: 0.92 -> 1`、`translateY: 8 -> 0`、`opacity: 0 -> 1`。
  - 居中弹窗退场：`160ms` `cubicIn`；卡片 `scale: 1 -> 0.94`、`opacity: 1 -> 0`；遮罩 `opacity: 1 -> 0`；动画结束后才卸载节点。
  - Toast 进出场：进场 `180ms`（`scale: 0.88 -> 1`、`opacity: 0 -> 1`）；退场 `150ms`（`scale: 1 -> 0.92`、`opacity: 1 -> 0`）。
- **原生端实现**：
  - 新增共享组件 `shared/components/CenteredModal`（按组件目录规范提供 `index.ts`、`CenteredModal.tsx`、`styles.ts`），内部封装 `Modal(animationType="none", statusBarTranslucent, navigationBarTranslucent)`、滞留挂载状态（`retained`）、退场期间 `pointerEvents="none"` 防止二次点击，以及系统 `reduceMotion` 检测。
  - **防 Android Fabric 首帧跳变与二次打开丢缩放设计**：
    - RN 0.86 Android Fabric 中 `<Modal>` 首次创建时 ShadowNode 初始尺寸为 `0×0`，待 `Dialog.show()` 触发 `onSizeChanged` 后才二次布局为全屏；若在 `useEffect` 中提前启动动画或跨卸载复用同一组 `Animated.Value`，会导致首帧位置跳变以及第二次及以后打开时缩放动画被重置丢失。
    - `CenteredModal` 拆分为外层控制器与按打开会话递增 `sessionKey` 挂载的内层会话组件：每次从关闭状态新打开均创建全新的内层组件与**单个** `progress = new Animated.Value(0)`（通过 `interpolate` 统一映射遮罩 `opacity`、卡片 `opacity`、`scale` 与 `translateY`）；退场中途快速重开复用当前存活会话直接反向回拉 `progress -> 1`。
    - 进场动画必须等待 `<Modal onShow>` **且** 根容器 `onLayout` 返回非零尺寸（`width > 0 && height > 0`）后再经一帧启动；在此之前保持 `progress = 0`（完全透明），把 `0×0 → 全屏` 初始布局过程完全隐藏在不可见帧内。
    - 布局与动画分层：`ModalCardStage`（`flex: 1`）只负责全屏居中与安全区 `padding`（不挂 `transform`），内部新增紧包卡片尺寸的 `ModalCardMotion`（`Animated.View`）承载 `opacity` 与 `transform: [{ translateY }, { scale }]`，确保缩放始终围绕卡片自身几何中心，不因不对称安全区内边距产生纵向漂移。
  - 覆盖全应用 7 处居中弹窗：`FeedbackHost`（通用弹窗 + 强制更新）、`LegalConsentHost`、`HistoryDateModal`、`BirthDateModal`、`HistoryQuickMeasure`、`FingertipPlacementGuide`、`ChestPlacementGuide`。
  - `FeedbackHost` 在点击显式动作按钮或导航变化收起时，保留最后一份渲染内容播完退场动画，但业务 `onPress` 立即执行不被退场延迟阻塞；`LegalConsentHost` 跳转 `AboutTerms` / `AboutPrivacy` 暂隐时立即收起不拦截新页面触摸，返回后按常规进场恢复。
  - `FeedbackHost` 的 Toast 同时覆盖阻断式（`Modal`）与非阻断式（根 `View`）两种形态；阻断式 `<Modal>` Toast 同步采用会话级独立挂载并等待 `onShow` + 非零尺寸后再启动进场，防止二次弹出跳变或丢缩放；通过 `showToast` / `replaceToast` 在已有 Toast 上替换时，外层遮罩与卡片保持在位不重播进出场，仅更新内部图标与文案，并在切换到非加载图标时对图标施加 `160ms` 轻弹入（`scale: 0.85 -> 1`）。
  - `shared/theme/theme.ts` 中 `surfaceElevation.overlay` 在 Android 9+（`Platform.Version >= 28`）升级为 `boxShadow: '0px 8px 28px rgba(38,38,38,0.12)'`，低版本回退原 `elevation: 4`。
- **Web Demo 实现**：
  - `docs/design-demo/app.js` 中 `openSheet` / `closeSheet` 在非底部抽屉布局（非 `selection` / `wheel`）下同步对 `#sheet` 执行 `scale + translateY + opacity` 动画，关闭完成后再调用 `sheet.close()` 与隐藏遮罩；快速重新打开时取消旧退场动画平滑衔接。
  - `showToast` / `closeToast` 改为通过 Web Animations API 执行缩放渐隐进出场；当 Toast 已可见且被新提示替换时，外层遮罩与卡片保持可见不闪烁，仅对新图标播放轻弹入动画。

### 3. 页面切换与底部 Tab 流畅度
- **路由转场语义**：
  - 原生 `RootNavigator`：由 `@react-navigation/native-stack` 切换为官方 JS 驱动的 `@react-navigation/stack`（在应用入口顶部引入 `react-native-gesture-handler` 并于根组件包裹 `GestureHandlerRootView`），彻底脱离 `react-native-screens` 的 Android `FragmentManager` 动画事务。`Stack.Navigator` 设置 `detachInactiveScreens={false}`，`screenOptions` 保持稳定引用并设置 `headerShown: false`、`gestureEnabled: false`：
    - `Startup` 保持 `animationEnabled: false`（不改开屏静态呈现）；
    - `Onboarding` 与 `ProductTabs` 使用纯淡入 `cardStyleInterpolator`（`opacity: 0 -> 1`，`220 ms` `cubicOut`），使开屏 2 秒结束后平滑淡入首屏；
    - 其余所有二级页（检测准备/采集/结果、历史记录、个人资料三页、权限、意见反馈、关于与协议、登录/注册）通过 `cardStyleInterpolator` + `transitionSpec` 实现「**局部水平平移 + 淡入淡出 + 缓动曲线**」：跳转（push）新页从右向左局部平移并淡入（初稿参考：`+32 dp -> 0`、`opacity: 0 -> 1`、`220 ms` `Easing.bezier(0.22, 1, 0.36, 1)`，底层旧页同步轻微左移 `0 -> -12 dp` 避免底层硬切），返回（pop）顶页从左向右局部平移淡出（`0 -> +32 dp`、`opacity: 1 -> 0`、`200 ms`），底层旧页同步平滑归位；具体位移、时长与缓动曲线先在 `docs/design-demo/` 试调并经用户确认后锁定为双端最终值；系统开启 `reduceMotion` 时关闭转场动画（`animationEnabled: false`）。
    - 路由切换触发关闭弹窗时仍调用 `dismissModal({ immediate: true })` 即时卸载 Android `Dialog` 窗口（`HistoryQuickMeasure` 同步补充 `immediateHide={!focused}`），避免 160ms 弹窗退场遮罩覆盖底层页面转场；页面类型导入同步由 `NativeStackNavigationProp` / `NativeStackScreenProps` 切换为 `StackNavigationProp` / `StackScreenProps`。
  - Web `docs/design-demo/app.js`：在 `render()` 中记录上一路由与目标路由类型——四个主 Tab 间切换执行 `150ms` 页面轻淡入；进入二级页执行从右向左局部平移淡入、返回父级页执行从左向右局部平移淡入（先在此试调确认位移幅值、时长与贝塞尔曲线，作为双端一致参数基准）；开屏切入引导/主页执行淡入；仅在点击侧栏衍生状态预览项（加载/空态/失败/结果态/弹窗覆盖预览）或刷新首屏时跳过转场，确保 `#profile`、`#profile-account`、`#profile-health`、`#measure-chest` 及常规画布内跳转全部稳定触发转场。
- **底部 Tab 切换**：
  - 原生 `ProductTabs` 开启 `screenOptions.animation = 'fade'`；自定义 `tabBarButton` 选中 Tab 时对图标包裹轻微缩放回弹（`scale: 0.9 -> 1`，`160ms`，原生驱动，尊重 `reduceMotion`）。
  - Web `docs/design-demo/styles.css` 为底栏选中图标添加同节奏缩放回弹动画。
- **原生切页首帧性能与闪烁修复**：
  - `GradientBackground` 使用 `React.memo` 包装，避免页面状态更新或转场时重建全屏多层径向渐变 SVG。
  - `ActionButton` 的线性渐变改用百分比坐标（`x1/y1/x2/y2` 直接由 `recipe.angle` 映射为百分比字符串，`width="100%" height="100%"`），不再依赖 `onLayout` 回调 `setSize` 后才挂载 `<ButtonGradient>`，消除按钮首帧纯色闪跳。
  - `ProductTabs` 保持首屏 `Home` 为 `lazy: false` 同步挂载，其余三个 Tab（`Features`、`History`、`User`）在 `Startup`/`Onboarding` 切入主界面动画结束后经 `InteractionManager.runAfterInteractions`（+200ms）再后台预挂载，避免首帧同步挂载四页及四份全屏 SVG 吃掉开屏 150ms 淡入；同时保留 `useHistoryInterval(filter, focused)` 的 `focused` 门控（未进入趋势页绝不触发网络请求），并避免未聚焦时提前初始化 ECharts，兼顾开屏淡入与首次点击「趋势」Tab 的流畅度。
  - 新增共享同步安全区容器 `shared/components/SafeAreaBox`（普通 `View` + `useSafeAreaInsets()` 按 `edges` 同步计算安全区 padding，并与外部 `style` 中的自定义内边距叠加），替换全应用全部 7 处原生 `<SafeAreaView>`（`PageContainer`、`ProfilePageShell`、`HistoryRecordsScreen`、`FeedbackScreen`、`MeasurementGuide`、`FingertipResults`、`BloodPressureResults`），消除 Android Fabric 下原生 `SafeAreaView` 通过 `OnPreDrawListener` 阻塞首帧绘制并触发异步 `stateWrapper.updateState()` 二次布局对页面转场收尾的干扰。

### 4. 高频交互按压微反馈
- **原生端**：新增共享组件 `shared/components/PressableScale`（基于 `Pressable` + `Animated.View`，按下 `80ms` 缩至 `activeScale`，松手 `140ms` 回到 `1`，`useNativeDriver: true`，`disabled` 或 `reduceMotion` 时静态渲染）。接入范围：
  - `ActionButton`（`activeScale = 0.985`，加载或禁用时不缩放）；
  - `HomeScreen` 四张健康指标卡（`0.975`）与血压卡片「详情」入口（`0.96`）；
  - `FeaturesScreen` 三张检测部位大卡（`0.98`，配合轻微透明度反馈替代原硬切 `0.75`）；
  - `HistoryRecordCard` 可跳转记录行（`0.985`）。
- **Web Demo**：在 `docs/design-demo/styles.css` 为对应主/次按钮、首页指标卡、功能部位卡及可跳转历史记录卡添加统一 `:active { transform: scale(...) }` 与 `transition: transform 120ms cubic-bezier(.2, .8, .2, 1)`，禁用态排除缩放。

### 5. 页内局部状态轻量过渡
- **首页骨架屏 → 真实读数**：原生 `HomeDataSlot` 在从 `loading`/`refreshing` 转为 `ready` 时对内容层执行 `180ms` 原生 `opacity` 淡入；Web `data-states` 刷新结束恢复读数时同步施加 `180ms` 淡入。
- **首次引导两步切换**：原生 `OnboardingScreen` 记录步进方向（`1 -> 2` 左移、`2 -> 1` 右移），内容区执行 `220ms` `translateX (±24dp -> 0)` + `opacity (0 -> 1)`；Web `onboarding` ↔ `privacy` 切换按方向执行同节奏轻位移淡入。
- **日历切换**：原生 `HistoryDateModal`、`BirthDateModal` 与 Web `history-date-picker.js`、`birth-date-picker.js` 在左右翻月及日/月/年视图切换时对网格区播放 `160ms` 轻位移（`±12dp -> 0`）+ 淡入，保持六行容器高度稳定不跳变。
- **折叠区展开/收起**：原生 `FeedbackScreen` 历史反馈区与 `ProfileAccountScreen` 账号/密码互斥面板使用 `Animated` 驱动箭头 `180°` 平滑旋转（`200ms`）与展开内容轻下滑淡入（`translateY: -6 -> 0`、`opacity: 0 -> 1`，`180ms`）；Web 同步在 `styles.css` / `account-pages.js` / `profile.js` 对齐展开面板轻淡入与账号安全箭头旋转。
- **趋势页浮层加载与区间分布标尺动画**：
  - 原生 `HistoryScreen` 原先在 `loading` 时卸载 `HistoryTrend` 与 `HistoryStatistics`，导致 ECharts 实例被销毁重建、切换筛选时无法触发 `350ms cubicOut` 曲线过渡。改为在同一已登录认证代次内保留上次有效视图快照并保持底层 `HistoryTrend` 与 `HistoryStatistics` 在位挂载，加载期间降低底层内容透明度、禁止交互并在内容区上方叠加浮层；36 dp 加载圈按 `ScrollView` 当前可视窗口与内容区交集动态纵向居中（不随较长的图表／统计／列表总高度下沉到页面底部），请求返回新有效数据后撤下浮层并向存活 ECharts 实例推送新 `option`；双端图表系列 `id` 均带上指标标识（`history-${metric}-${component}`），配合 `replaceMerge: ['series', 'visualMap']` 实现**同指标**切换周期／日期／图例复用系列执行 `350ms cubicOut` 平滑过渡、**跨指标**切换重建系列触发 `350ms cubicOut` 从左向右描线展开（避免不同指标折线点对点扭曲变形）；若认证失效／换号、请求失败或返回空区间，则立即清空快照呈现对应终态，不在错误态或跨账号场景暴露旧数据。
  - 原生 `HistoryStatistics` 改用槽位索引 `key={index}` 复用 `DistributionMeter`，通过 `Animated`（`useNativeDriver: true`、`350ms cubicOut`、遵循 `reduceMotion`）驱动范围渐变条（左右半圆端点 `translateX` 与中段 `translateX`／`scaleX` 组合保持圆角不变形）及均值圆点 `translateX` 平滑滑动；Web `docs/design-demo/history.js` 在更新统计 DOM 前记录各槽位上次的 `minPos`、`barWidth`、`avgPos`，更新后通过 WAAPI 对 `.hist-range-fill` 与 `.hist-range-dot` 同步施加 `350ms cubic-bezier(0.22, 1, 0.36, 1)` 过渡。
- **顶部指标切换栏连续轨道动画（趋势页与历史记录页共用）**：
  - 将五项有序指标（血压、心率、呼吸率、血氧饱和度、糖尿病风险）放入 `overflow: hidden` 水平轨道，由单个连续动画进度值 `position`（`0..4`）统一驱动各项水平位移（`(index - position) * step`，`step ≈ 容器宽 × 0.36`）、字号缩放（以 20px 基础字号在 `0.62 ↔ 1` 间平滑缩放，避免小字号放大发虚与重排抖动）、边缘渐隐及双层文字交叉淡入淡出实现次要灰与深青主题色的丝滑变色；下拉箭头紧贴目标指标右侧并在临近居中时柔和显隐，跨多项飞掠途经的中间指标不闪烁箭头。
  - 区分单步与跨步曲线：点击相邻指标或下拉选相邻项（`|delta| = 1`）使用 `260ms` `cubic-bezier(0.22, 1, 0.36, 1)`（`Easing.out(Easing.cubic)`）；下拉跨多项跳转（`|delta| >= 2`）使用次线性快速时长 `min(400, 260 + (|delta| - 1) * 45) ms` 配合 `cubic-bezier(0.32, 0.72, 0, 1)` 曲线快速掠过中间项并柔和刹停；动画中途再次切换从当前位置平滑衔接；首次挂载、离页带参直达及原生 `reduceMotion` 下直接落位不回放。
  - 原生 `HistoryMetricHeader` 全程使用 `Animated`（`useNativeDriver: true`），保留左／中／右三个透明热区与原有无障碍属性；Web 端在 `docs/design-demo/history.js` 提供共享控制器并接入 `#trends` 与 `#history-records`。

## Risks / Trade-offs

- **[弹窗退场滞留期间再次触发弹窗或跳转路由]** → `CenteredModal` 与 `FeedbackHost` 采用会话级挂载与递增代次控制动画；新开弹窗创建全新会话与 `Animated.Value`，退场中途重开平滑反向衔接，路由切换即时收起不残留旧遮罩；退场期间外层 `pointerEvents="none"` 防止重复点击。
- **[切换 `@react-navigation/stack` 引入 `react-native-gesture-handler` 与 `detachInactiveScreens={false}`]** → 引入原生依赖后无法沿用 1.0.8 基准直接发 Pushy PPK，需递增原生版本并按新 APK 基准归档登记；当前根栈深度浅（常规 2–3 层），保持 `detachInactiveScreens={false}` 内存开销可控，且彻底规避 `react-native-screens` Android Fragment 附着/销毁引发的丢动画问题。
- **[`ActionButton` 百分比渐变与像素级角度的细微差异]** → 按钮高度固定在 48dp 左右、常见宽高比稳定，`105°` 换算为标准百分比端点在视觉上与原像素渐变基本一致，换取彻底消除首帧纯色闪跳与多余二次布局渲染。
- **[Web Demo 路由过渡影响静态预览体验]** → 仅对点击触发的业务路由切换施加轻量过渡；侧栏点击状态衍生态或首次加载直接静态呈现，避免干扰页面截图与设计检查。

## Migration Plan

1. 先落地原生共享原语（`CenteredModal`、`PressableScale`、`theme.ts` 阴影调整、`GradientBackground` memo、`ActionButton` 渐变优化）并接入弹窗、导航与各业务页。
2. 同步落地 Web `docs/design-demo/` 的弹窗/Toast、路由与 Tab、按压反馈及页内状态过渡。
3. 分别执行原生 TypeScript 类型检查、现有单元测试及 Android 模拟器核心流程交互核验；在 `127.0.0.1:4173` 启动 `design-demo` 实际走查双端展现一致性。
4. 同步更新 `docs/development/frontend-development.md`、`docs/design-demo/AGENTS.md` 与 `docs/design-demo/README.md` 中的动效约定说明。
5. 因引入 `react-native-gesture-handler` 原生依赖，本地构建与真机验证通过后，发版时须按 Pushy 新原生基准流程递增 `expo.version` 与 `android.versionCode`、重新构建并归档登记 Release APK，不再向旧 1.0.8 基准发布 PPK。
