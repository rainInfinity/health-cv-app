# Design

## Context

详见 `proposal.md` 的背景与动机。当前代码与平台约束如下：

- **原生权限检测口径**：`packages/acquisition` 的 `HybridPassiveCapture.isIgnoringBatteryOptimizations()` 仅调用 `PowerManager.isIgnoringBatteryOptimizations(packageName)`，未提供系统级申请方法；`apps/native/android/app/src/main/AndroidManifest.xml` 未声明 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`。
- **弹窗组件能力**：`FeedbackDialog` 已内置右上角关闭按钮 `X`、遮罩点击与系统返回键取消回调，原弹窗中第三个「取消」按钮属于冗余选项。
- **设备品牌来源**：React Native Android 的 `Platform.constants` 已直接暴露 `Brand` 与 `Manufacturer` 字符串，无需为品牌识别新增原生桥接接口。
- **跨端对齐范围**：本次涉及原生 Android（`apps/native` + `packages/acquisition`）与 `docs/design-demo/` Web 设计稿；Demo 不接入真实权限或设备检测，仅对齐精简文案、两按钮操作结构与交互语义。

## Goals / Non-Goals

**Goals:**
- 新增 Android 原生 `requestIgnoreBatteryOptimizations()` 能力，按顺序等待系统弹窗关闭并返回最新真实白名单状态，避免与后续相机／通知运行时权限弹窗并发冲突。
- 在原生端实现纯函数化的品牌识别与精简引导文案选择，覆盖荣耀、华为、小米／红米、OPPO／一加／真我、vivo／iQOO、三星及通用 Android 兜底。
- 统一精简无扰开启确认弹窗与权限页「后台运行」详情弹窗的文案与按钮数量（每弹窗严格不超过 2 个操作按钮），并在 `docs/design-demo/` 保持一致语义。

**Non-Goals:**
- 不硬编码各厂商私有系统设置 `ComponentName` 或私有 Intent（随厂商系统升级易失效或抛安全异常，统一使用标准 Android Intent：`ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`、`ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`、`Linking.openSettings()`）。
- 不新增“不再提示”本地偏好或将电池优化白名单设为无扰启用的硬性阻断条件（用户拒绝后仍允许继续申请相机／通知并启用服务）。
- 不调整无扰采集的相机、通知、解锁触发、周期或热更新交接协议。

## Decisions

### 1. 原生电池优化申请采用 `startActivityForResult` 串行等待

- **决策**：在 `AndroidManifest.xml` 声明 `android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`，在 `PassiveCapture.nitro.ts` 新增 `requestIgnoreBatteryOptimizations(): Promise<boolean>`，由 `HybridPassiveCapture.kt` 实现：
  1. `Build.VERSION.SDK_INT < Build.VERSION_CODES.M` 或 `isIgnoringBatteryOptimizations()` 已为 `true` 时直接返回 `true`。
  2. 构造 `Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))`；若 `resolveActivity` 为空，兜底改用 `Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)`；均不可解析时返回当前 `isIgnoringBatteryOptimizations()`。
  3. 通过 `NitroModules.applicationContext`（`ReactApplicationContext`）获取 `currentActivity` 并注册一次性 `BaseActivityEventListener`，在主线程调用 `activity.startActivityForResult(intent, requestCode)`；收到对应 `onActivityResult` 后移除监听并重新调用 `isIgnoringBatteryOptimizations()` 作为 Promise 结果返回。
  4. 增加并发保护（已有进行中的电池优化申请时复用或拒绝重复拉起），并在 `startActivityForResult` 抛异常时立即移除监听，避免泄漏。
- **替代方案**：仅调用 fire-and-forget 的 `startActivity`。但这样无法得知用户何时关掉系统弹窗，会导致无扰开启流程立即并发弹出相机／通知权限框，因此选用 `startActivityForResult`。

### 2. 无扰开启流程采用单弹窗＋两按钮＋主按钮顺带申请电池优化

- **决策**：
  - 弹窗打开前先读取当前 `isIgnoringBatteryOptimizations()`（读取失败或非 Android 视为未知，不阻断弹窗展示），仅根据该状态与设备品牌组合 1~2 句简短正文。
  - 弹窗底部固定 2 个按钮：主按钮「继续开启」、次按钮「打开应用设置」；取消操作走 `FeedbackDialog` 右上角 `X`、点遮罩与 Android 返回键。
  - 用户点击「继续开启」后，`enablePassiveCapture` 在同一 `PASSIVE_COMMAND` 串行命令锁内执行：
    1. 若 Android 6+ 且当前 `isIgnoringBatteryOptimizations()` 为 `false`，先 `await passiveCaptureClient.requestIgnoreBatteryOptimizations()`（异常捕获后忽略，不阻断后续流程）；
    2. 接着执行 `prepare()`、设置产品上下文与 `passiveCaptureClient.enable()`（依次请求相机、通知权限并启动服务）。
- **替代方案**：拆成两个连续弹窗（先弹电池优化引导、再弹厂商设置引导），或保留 3 个按钮。前者会让首次开启连弹过多对话框；后者违反不超过 2 个操作选择的约束。

### 3. 品牌识别使用纯 TS 映射，覆盖主流厂商与通用兜底

- **决策**：新增独立纯函数模块（如 `apps/native/src/app/passive-capture-guidance.ts`），输入 `brand` 与 `manufacturer`（默认取自 `Platform.constants`），忽略大小写后按以下顺序匹配分组：
  - `honor` → 荣耀
  - `huawei` → 华为
  - `xiaomi` / `redmi` / `poco` → 小米／红米
  - `oppo` / `oneplus` / `realme` → OPPO／一加／真我
  - `vivo` / `iqoo` → vivo／iQOO
  - `samsung` → 三星
  - 其他 → 通用 Android
- 每个分组只提供 1 句简短厂商指引，与首句（未忽略时提示「继续开启时将申请忽略电池优化」，已忽略时提示「已忽略系统电池优化」）组合成 2 句精简说明；`zh-CN.json` 与 `en-US.json` 保持键一致。

### 4. 权限设置页「后台运行」对齐相机／通知的两按钮授权交互

- **决策**：
  - `PermissionService` 新增 `requestBatteryOptimization(): Promise<boolean>`，对接 `passiveCaptureClient.requestIgnoreBatteryOptimizations()`。
  - `PermissionSettingsScreen` 点击「后台运行」时：
    - 未开启（`batteryOptimization === 'denied'` 且 `apiLevel >= 23`）：说明当前检测口径为系统「忽略电池优化」，部分手机另需在应用设置开启后台活动；底部 2 个按钮为「立即开启」（主，调用 `requestBatteryOptimization()` 并刷新快照）与「前往系统设置」（次）。
    - 已开启／无需授权／无法确认：简短说明状态与厂商后台活动关系；底部 2 个按钮为「前往系统设置」（主）与「关闭」（次）。
  - `docs/design-demo/app.js` 与 `docs/design-demo/account-pages.js` 同步精简两处弹窗文案与两按钮结构：无扰确认弹窗保留「继续开启」与「打开应用设置」；权限页「后台运行」（演示态 `未开启`）提供「立即开启」（演示将状态切换或提示并保持不启动无扰服务）与「前往系统设置」。

## Risks / Trade-offs

- **[需发新原生 APK 基准]** 新增 Manifest 权限与 Nitro 方法无法通过纯 JS 的 Pushy PPK 热更新生效 → 须递增原生版本号并按新 APK 基准流程归档发布，不向旧版本 APK 仅下发依赖该方法的 PPK。
- **[部分厂商 ROM 忽略或定制电池优化弹窗]** 极少数 ROM 可能不响应 `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` 或直接返回 → `resolveActivity` 检查加 `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS` 兜底，且返回后以 `isIgnoringBatteryOptimizations()` 真实查询为准，拒绝或异常均不阻断无扰启用。
- **[同品牌不同系统版本菜单字眼差异]** 如 MagicOS／HyperOS／ColorOS 大版本间子菜单名称可能微调 → 引导文案保持核心关键词简短表达，不写过深的多级路径。
