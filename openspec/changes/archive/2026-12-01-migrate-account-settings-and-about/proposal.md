# Proposal

## Why

原生应用的「权限设置」仍停留在旧版通知／隐私双入口卡片形态，「语言设置」仍跳转独立说明页，且缺少「关于」页、手动检查更新以及用户守则／隐私协议阅读页。同时 `docs/design-demo` 的权限设置包含未实际使用的权限项（如位置），需要以原生真实权限能力为准重构并双向对齐，完成「我的」二级子页的最后一块迁移。

## What Changes

- **目标端**：原生应用（`apps/native`）并**同步修改 `docs/design-demo`** 的权限设置页及相关文档说明。
- **「权限设置」重构与双端对齐（以原生真实能力为主）**：
  - 合并原通知设置与隐私授权双入口为统一平铺「权限设置」页，采用去卡片化平铺分组布局与清晰状态标签，不保留无扰心率开关。
  - 只保留产品实际用到的权限项：**摄像头、传感器、通知（含系统应用通知总开关与被动渠道状态）、后台运行**（新增 Android 忽略电池优化状态真实检测 `isIgnoringBatteryOptimizations`），以及视头像选图实现决定是否保留的相册说明；**移除未使用的「位置」权限**，并同步精简 `docs/design-demo` 权限设置页与协议中对应的未使用权限描述，使两端一致。
  - 点击单项可查看用途说明与真实状态，并提供按需授权或跳转系统应用设置入口，返回前台自动刷新真实系统快照。
- **「语言设置」改为页内滚轮 Sheet**：
  - 移除独立 `LanguageInfoScreen` 路由；在「我的」页点击「语言设置」直接弹出底部单列滚轮选择 Sheet（复用 `migrate-profile-and-account-security` 沉淀的 `WheelPicker`），当前版本仅提供「简体中文」一项，保留既有国际化与旧偏好兼容边界。
- **新增「关于」页及协议阅读页（`About`、`AboutTerms`、`AboutPrivacy`）**：
  - 展示品牌头、真实客户端版本（读取应用配置而非硬编码）、**「检查更新」**入口、官方联系邮箱（`chenlabspace@outlook.com`，引入 `expo-clipboard` 支持点击复制并 Toast 反馈）及「用户守则」「隐私协议」独立阅读页（沿用 Demo 既有条款正文）。
  - 为 `UpdateCoordinator` 补齐显式手动检查更新路径：发现更新复用既有 `UpdateDialog`，无可用更新或检查失败给出明确安全 Toast 反馈（不影响启动静默检查语义）。
- **全局迁移约束**：不添加 design-demo 中不存在的文字说明或免责声明；完成后在 Android 模拟器与本地 design-demo（`4173`）同页截图对比视觉效果。

## Capabilities

### New Capabilities
- `app-about-and-legal`: 提供「关于」页（真实版本、手动检查更新入口、官方联系邮箱复制）以及「用户守则」「隐私协议」独立阅读页。

### Modified Capabilities
- `local-permission-settings`: 统一通知与隐私为单一平铺「权限设置」页，按原生真实能力展示摄像头、传感器、通知及后台运行（含 Android 电池优化状态查询），移除未使用权限项并同步更新 design-demo。
- `app-localization`: 将「我的」页语言入口由独立说明页改为页内底部滚轮 Sheet（仅简体中文），保持旧偏好兼容。
- `app-updates`: 为更新协调器新增显式手动检查更新方法，区分发现更新、已是最新与检查失败的用户反馈。
- `native-product-pages`: 开放「我的」页「关于」入口并改为页内语言滚轮，移除「我的」页未开放占位弹窗。
- `native-app-shell`: 根导航栈移除 `LanguageInfo`，调整 `PermissionSettings` 路由参数为无分区单入口，新增无底栏 `About`、`AboutTerms`、`AboutPrivacy` 路由。

## Impact

- **受影响代码**：`apps/native/src/app/permissions/`、`apps/native/src/app/updates/`、`apps/native/src/app/navigation/`、`apps/native/src/pages/user/`、`apps/native/src/app/i18n/locales/zh-CN.json`、`docs/design-demo/`，以及承载电池优化状态查询的 Android 原生桥接代码。
- **原生依赖与发版**：需新增 `expo-clipboard` 与 Android 忽略电池优化状态原生查询，建议与 `migrate-profile-and-account-security` 合并为同一次新 Android APK 基准发版。
- **前序依赖**：复用 `migrate-profile-and-account-security` 沉淀的 `WheelPicker` 组件与重组后的「我的」页菜单结构。
