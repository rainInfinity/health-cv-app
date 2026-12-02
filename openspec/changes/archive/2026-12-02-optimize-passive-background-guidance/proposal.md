# Proposal

## Why

当前开启无扰心率检测时存在两项影响真实使用体验的问题：一是确认弹窗只写了荣耀设备的后台设置路径且正文冗长、按钮多达三个；二是「权限设置 → 后台运行」读取的是 Android 原生「忽略电池优化白名单」（`PowerManager.isIgnoringBatteryOptimizations`），用户在荣耀等机型上按弹窗开启了厂商私有的「允许后台活动」后，权限页仍显示「未开启」，且页面缺少直接申请忽略电池优化的入口。

## What Changes

- **精简无扰开启确认弹窗并扩展多品牌匹配（原生 Android 与 `docs/design-demo/`）**：
  - 将开启确认弹窗收缩为最多 2 个操作按钮：主按钮「继续开启」与次按钮「打开应用设置」，取消统一走弹窗右上角关闭按钮、点击遮罩与系统返回键。
  - 压缩弹窗正文至 1~2 句简短说明；原生端按设备品牌（`Brand` / `Manufacturer`）自动展示当前手机对应的后台设置路径（覆盖荣耀、华为、小米／红米、OPPO／一加／真我、vivo／iQOO、三星及通用 Android 兜底），并根据当前电池优化状态动态微调提示；`docs/design-demo/` 同步精简为相同的两按钮与简短说明。
- **新增系统「忽略电池优化」直达申请并打通两处入口（原生 Android 与 `docs/design-demo/`）**：
  - 在原生 Android 声明 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` 权限，并扩展 Nitro `PassiveCapture` 能力支持在当前 `Activity` 上直接拉起系统「忽略电池优化」授权弹窗（无法解析时兜底跳转系统电池优化列表），等待用户操作返回后重新读取真实状态。
  - 无扰开启确认弹窗点击「继续开启」时，若 Android 6+ 且当前尚未忽略电池优化，先触发一次系统「忽略电池优化」申请，再接续原有相机、通知权限检查与服务启动；用户拒绝该项不阻断后续启用。
  - 「权限设置 → 后台运行」详情弹窗明确说明状态口径为系统「忽略电池优化」并与厂商「允许后台活动」区分；未开启时提供「立即开启」（直接拉起系统忽略电池优化弹窗并刷新状态）与「前往系统设置」两个按钮，已开启时保持「前往系统设置」与「关闭」。`docs/design-demo/` 同步对齐该弹窗文案与两按钮结构。
- **同步相关开发文档**：更新 `docs/development/frontend-development.md`、`docs/acquisition/android-passive-capture.md` 与 `docs/design-demo/README.md` 中对无扰开启弹窗按钮数量、品牌引导及后台运行权限申请口径的描述。

## Capabilities

### New Capabilities

（无新增独立能力，全部改动落在既有无扰采集与本地权限设置能力中。）

### Modified Capabilities

- `android-passive-capture`: 将启用前的后台运行设置弹窗由三按钮＋固定荣耀长文案调整为两按钮（取消走通用关闭入口）＋按品牌匹配的简短说明，并在点击「继续开启」且尚未忽略电池优化时按需触发一次系统忽略电池优化申请。
- `local-permission-settings`: 为「后台运行」权限补充系统「忽略电池优化」显式申请入口（未开启时提供「立即开启」与「前往系统设置」），并在详情说明中区分系统电池优化白名单与厂商私有后台活动设置。

## Impact

- **原生与包接口（需随新原生 APK 基准发布，不能仅通过 Pushy PPK 热更新向旧原生包下发）**：
  - `apps/native/android/app/src/main/AndroidManifest.xml`（新增 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`）
  - `packages/acquisition/src/native/PassiveCapture.nitro.ts`、`packages/acquisition/src/passive/client.ts`、`packages/acquisition/android/src/main/java/com/margelo/nitro/acquisition/HybridPassiveCapture.kt` 及 Nitrogen 生成产物
- **前端原生页面与逻辑**：
  - `apps/native/src/app/passive-capture.ts`、`apps/native/src/app/passive-capture-interaction.ts`、品牌引导映射模块、`apps/native/src/app/permissions/`、`apps/native/src/pages/user/PermissionSettingsScreen/`、`apps/native/src/app/i18n/locales/zh-CN.json`、`apps/native/src/app/i18n/locales/en-US.json`
- **Web 设计稿与文档**：
  - `docs/design-demo/app.js`、`docs/design-demo/account-pages.js`、`docs/design-demo/README.md`
  - `docs/development/frontend-development.md`、`docs/acquisition/android-passive-capture.md`
