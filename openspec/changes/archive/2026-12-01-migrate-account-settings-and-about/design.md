# Design: 权限设置、语言与关于（原生 + design-demo 同步）

## Context

参见 [proposal.md](./proposal.md) 的背景与目标。前序三个变更已落地趋势／独立历史记录、意见反馈、「我的」页重组（76 dp 头像与双分组菜单）、个人资料三页以及通用 `WheelPicker` 组件。目前仅剩「我的」最后三类二级能力待收尾：旧版通知／隐私双入口卡片式 `PermissionSettingsScreen`、独立说明页 `LanguageInfoScreen`，以及尚未开放的「关于」（含手动检查更新、邮箱复制与协议阅读页）。同时 `docs/design-demo` 的权限设置页仍包含未使用的「位置」与「相册」项，需要以原生真实权限能力为准同步精简两端。

## Goals / Non-Goals

**Goals:**
- 将 `PermissionSettingsScreen` 重构为去卡片化全宽平铺的单入口「权限设置」页，仅展示产品真实使用的 **4 项权限**（摄像头、传感器、通知、后台运行），补齐 Android 电池优化白名单真实查询，并同步精简 `docs/design-demo` 权限页与协议中未使用的权限描述。
- 将「我的」页「语言设置」改为直接弹出基于既有 `WheelPicker` 的单列底部滚轮 Sheet（仅简体中文），移除 `LanguageInfoScreen` 独立页面路由。
- 扩展 `UpdateCoordinator` 支持显式手动检查更新反馈，安装 `expo-clipboard` 支持复制官方邮箱，实现 `About`、`AboutTerms`、`AboutPrivacy` 三页并开放「我的」页最后一个未开放入口。
- 严格不添加 `docs/design-demo` 之外的文字说明或免责声明。

**Non-Goals:**
- 不在「权限设置」页放无扰心率业务开关（仍归功能页管理）。
- 不开放英文或跟随系统语言切换（保持当前版本固定简体中文与旧偏好兼容边界）。
- 不接入应用商店强更或独立后端版本检查接口（手动检查更新复用现有 Pushy `UpdateCoordinator`）。

## Decisions

### 1. 权限设置 4 项边界与双端同步（以原生真实能力为主）
- **决策**：原生与 `docs/design-demo` 统一保留产品真实用到的 **4 项权限**，移除未使用的「位置」与走 Android 系统 Photo Picker 免运行时权限的「相册」：
  1. **摄像头**：用途「用于面部与指尖健康检测采集」；来自 `PermissionsAndroid.check(CAMERA)`，未授权时弹窗支持「立即授权」，永久拒绝或已授权提供「前往系统设置」。
  2. **传感器**：用途「用于血压检测中的心震与姿态采集」；Android 加速度计／陀螺仪无运行时权限，读取既有 `sensorCaptureClient` 硬件能力快照映射为「已可用」「设备不支持」或「无法确认」，弹窗展示用途说明。
  3. **通知**：用途「用于测量提醒与无扰检测状态提示」；综合 `notificationRuntime`（API 33+）、`notificationApp`（系统通知总开关）与 `notificationChannel`（被动采集渠道，`not-created` 尚未创建渠道不视为拒绝）。任一已启用项被关闭则行状态显示未开启／未授权，弹窗展示系统真实状态，API 33+ 运行时未授权提供「立即授权」，总开关或渠道关闭提供「前往系统设置」。
  4. **后台运行**：用途「用于无扰心率检测在后台保持运行」；新增 Android 电池优化白名单真实查询，返回「已开启」（已忽略电池优化）、「未开启」（受系统电池优化限制）、「无需授权」（API < 23）或「无法确认」，弹窗提供「前往系统设置」。
- **原生桥接扩展**：在 `packages/acquisition` 既有的 `PassiveCapture.nitro.ts` 与 `HybridPassiveCapture.kt` 中扩展 `PassiveCaptureNotificationSettings`（或新增 `isIgnoringBatteryOptimizations(): boolean` / `batteryOptimizationIgnored: boolean`），通过 `PowerManager.isIgnoringBatteryOptimizations(context.packageName)` 读取真实状态，然后执行 `nitrogen` 重新生成 Nitro 绑定并补充 Kotlin/JS 单测。不新建额外原生模块。
- **design-demo 同步**：更新 `docs/design-demo/account-pages.js`（`PERMISSION_ITEMS` 精简为摄像头、传感器、通知、后台运行 4 项；同步清理用户守则与隐私协议中关于「位置信息」的未使用条款，并将相册表述对齐为仅在主动选择头像时使用系统图片选择器）、`docs/design-demo/AGENTS.md` 与 `docs/design-demo/README.md`。

### 2. 「权限设置」路由收敛与平铺 UI
- **决策**：将 `RootStackParamList['PermissionSettings']` 改为 `undefined`（移除旧的 `{ section: 'notifications' | 'privacy' }` 参数），统一标题为「权限设置」。
- **页面结构**：采用与 `FeedbackScreen` / `ProfileScreen` 一致的浅灰底（`surface.canvas`）＋全宽白底分组「权限管理」（含 4 行权限条目＋状态徽章＋右箭头）＋底部页脚提示「如需变更系统权限，请前往系统应用设置中调整。」；点击单项弹出统一模态详情弹窗（复用 `FeedbackDialog` 或页内受控弹层），聚焦或 `AppState` 回前台自动刷新真实系统快照，不触发任何权限申请或采集启动。

### 3. 「语言设置」复用 `WheelPicker` 并移除 `LanguageInfoScreen`
- **决策**：
  - 在 `UserScreen` 点击「语言设置」时直接打开 `WheelPicker`（`title="选择语言"`，`columns=[{ key: 'language', label: '应用语言', value: 'zh-CN', options: [{ value: 'zh-CN', label: '简体中文' }] }]`），确认或取消关闭抽屉，不改变有效语言也不清除旧偏好。
  - 从 `RootStackParamList` 与 `RootNavigator` 移除 `LanguageInfo` 路由并删除无调用方的 `apps/native/src/pages/user/LanguageInfoScreen/`；保留 `DevNavigator` 内的 `LanguageSettings` 验证页与国际化基础不变。

### 4. `UpdateCoordinator` 手动检查更新语义
- **决策**：在 `apps/native/src/app/updates/coordinator.ts` 新增 `manualCheck(): Promise<ManualUpdateCheckResult>`，其中 `ManualUpdateCheckResult = 'available' | 'up-to-date' | 'downloading' | 'ready' | 'unavailable' | 'error'`：
  - `this.driver == null`（未配置 Pushy AppKey 或非 Android 环境）→ 返回 `'unavailable'`，不伪造「当前已是最新版本」。
  - `this.state.update != null`（已发现更新、下载中、准备完成或下载出错）→ 保持当前状态，将 `presented` 置为 `true` 重新唤起 `UpdateDialog`，返回对应状态，绝不打断在途下载或替换版本。
  - `this.operation` 为真（已有检查或重载在途）→ 防止并发重入。
  - 否则置 `phase: 'checking'` 调用 `this.driver.check()`：
    - 存在更新 → `publish({ phase: 'available', update, presented: true, error: null })`，返回 `'available'`（由 `AppUpdateRoot` 弹出既有 `UpdateDialog`）。
    - 无更新 → `publish({ phase: 'idle' })`，返回 `'up-to-date'`。
    - 异常 → `publish({ phase: 'idle' })`，返回 `'error'`。
- **启动静默检查不受影响**：原 `check()` 与 `discovered()` 行为保持原样。

### 5. 「关于」页及协议阅读页（`About`、`AboutTerms`、`AboutPrivacy`）
- **决策**：
  - 在 `RootStackParamList` 与 `RootNavigator` 注册无底栏路由 `About`、`AboutTerms`、`AboutPrivacy`。
  - `AboutScreen` 采用去卡片化全宽平铺布局，严格对齐 `docs/design-demo/account-pages.js`：
    - 顶部品牌头：`XinmuLogo`（68 dp）、「心沐」、版本胶囊（从 `app.json` 读取 `expo.version`）、Slogan「关心每一次心动。」。
    - 第一分组「版本与联系」：静态行「当前版本（`v{version}`）」、可点击行「检查更新」（仅当 `updateCoordinator` 当前快照存在真实 `update != null` 时显示「发现新版本」红点胶囊，不伪造新版本提示；点击后显示短暂加载并按 `manualCheck()` 结果弹窗或 Toast 提示）、可点击行「官方联系邮箱（`chenlabspace@outlook.com`）」（使用 `expo-clipboard` 写入系统剪贴板并弹出成功 Toast「已复制官方联系邮箱」）。
    - 第二分组「协议与条款」：「用户守则」→ `AboutTerms`、「隐私协议」→ `AboutPrivacy`。
    - 底部版权与参考页脚：沿用 Demo 署名「心沐官方团队」与页脚文案。
  - `AboutTermsScreen` 与 `AboutPrivacyScreen` 共用 `LegalDocumentView` 纯展示组件渲染条款正文（从集中中文资源／文档常量读取，与精简后的 Demo 协议条款完全一致）。
  - 更新 `UserScreen` 开放 `about` 入口跳转 `About`，移除不再使用的 `showUnavailable` 占位弹窗。

## Risks / Trade-offs

- **[新增 `expo-clipboard` 与 `packages/acquisition` 原生方法需重新构建 Android 包]** → 本变更与 Change 3（`expo-image-picker` + `NativeSessionBroker`）正好合并构成同一轮新 Android APK 基准升级（`1.0.4`），无需拆分两次发版。
- **[Debug 包未配置 `EXPO_PUBLIC_PUSHY_APP_KEY` 时「检查更新」行为]** → 通过返回 `'unavailable'` 并提示「当前版本暂不支持在线检查更新」，避免误报「已是最新」或直接报错崩溃；在单测中完整覆盖 `available` / `up-to-date` / `downloading` / `ready` / `error` / `unavailable` 全部路径。
- **[与 `migrate-profile-and-account-security` 尚未归档的增量并存]** → 本变更对 `native-product-pages` 的 `MODIFIED` 块保留个人资料、历史记录、意见反馈已开放的事实，并补充「关于」入口开放，避免归档覆盖。

## Migration Plan

1. 扩展 `packages/acquisition` 原生电池优化状态读取与 `apps/native/src/app/permissions/`，补充单测。
2. 安装 `expo-clipboard`，扩展 `UpdateCoordinator.manualCheck()` 并补充 `apps/native/tests/app-updates.test.cjs` 单测。
3. 同步更新 `docs/design-demo` 权限设置与协议文案，验证端口 `4173`。
4. 重构 `PermissionSettingsScreen`、移除 `LanguageInfoScreen` 并在 `UserScreen` 接入 `WheelPicker` 语言选择与 `About` 入口、实现 `About` / `AboutTerms` / `AboutPrivacy` 三页。
5. 重新编译 Android Debug 包并在模拟器逐页实测与本地 Demo（`4173`）截图比对。
