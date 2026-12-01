# Tasks

## 1. 原生能力扩展与依赖接入

- [x] 1.1 在 `packages/acquisition/src/native/PassiveCapture.nitro.ts`、`packages/acquisition/src/passive/client.ts` 与 `packages/acquisition/android/src/main/java/com/margelo/nitro/acquisition/HybridPassiveCapture.kt` 新增 Android 忽略电池优化状态查询（`PowerManager.isIgnoringBatteryOptimizations`，API < 23 按无需授权处理），运行 `pnpm --filter @health-cv-app/acquisition run nitrogen` 生成绑定并确认 Kotlin 与 TypeScript 检查通过。
- [x] 1.2 扩展 `apps/native/src/app/permissions/permissionServiceCore.ts` 与 `permissionService.ts`，在快照中补齐传感器硬件可用性（接入既有 `sensorCaptureClient`）与后台运行电池优化真实状态查询，补充/更新 `apps/native/tests/` 权限服务单元测试并确认通过。
- [x] 1.3 在 `apps/native` 安装 `expo-clipboard`（供官方联系邮箱复制）；扩展 `apps/native/src/app/updates/coordinator.ts` 新增 `manualCheck()`（覆盖 `available` / `up-to-date` / `downloading` / `ready` / `unavailable` / `error` 且不干扰启动静默检查），更新 `apps/native/tests/app-updates.test.cjs` 并确认 `pnpm --filter @health-cv-app/native run test` 通过。

## 2. design-demo 权限设置与协议同步精简

- [x] 2.1 更新 `docs/design-demo/account-pages.js`，将 `PERMISSION_ITEMS` 精简为与原生一致的四项（摄像头、传感器、通知、后台运行，移除位置与相册），并同步清理 `mountAboutTermsPage` 与 `mountAboutPrivacyPage` 中未使用的位置权限描述（将相册条款收敛为仅在主动选择头像时访问所选图片）。
- [x] 2.2 同步更新 `docs/design-demo/AGENTS.md` 与 `docs/design-demo/README.md` 中的权限设置描述，并在端口 `4173` 打开 `#permission-settings`、`#about`、`#about-terms`、`#about-privacy` 检查渲染与文案无误。

## 3. 原生权限设置重构与语言滚轮改造

- [x] 3.1 更新 `apps/native/src/app/navigation/types.ts` 与 `RootNavigator.tsx`：移除 `LanguageInfo` 路由并删除无调用方的 `apps/native/src/pages/user/LanguageInfoScreen/`；将 `PermissionSettings` 参数收敛为 `undefined`；注册无底栏路由 `About`、`AboutTerms`、`AboutPrivacy`，确认 `pnpm --filter @health-cv-app/native run typecheck` 通过。
- [x] 3.2 重构 `apps/native/src/pages/user/PermissionSettingsScreen/` 与 `permissionMessages.ts`（及 `zh-CN.json`）：采用去卡片化全宽平铺布局展示摄像头、传感器、通知、后台运行四项真实状态与用途；点击单项打开详情弹窗展示系统明细（通知区分运行时／应用总开关／被动渠道）并提供按需「立即授权」或「前往系统设置」入口，聚焦与回前台自动刷新快照且不启动任何采集或添加 Demo 外文案。
- [x] 3.3 更新 `apps/native/src/pages/user/UserScreen/UserScreen.tsx`：点击「语言设置」直接弹出复用的 `WheelPicker`（单列仅「简体中文」一项）；点击「权限设置」跳转无参 `PermissionSettings`；点击「关于」跳转 `About` 并移除不再使用的未开放占位弹窗，确认 `typecheck` 通过。

## 4. 原生「关于」页与协议阅读页实现

- [x] 4.1 实现 `apps/native/src/pages/user/AboutScreen/`（及 `zh-CN.json` 中文资源）：对齐 design-demo 去卡片化平铺布局，展示品牌头、从 `app.json` 读取的真实版本、「检查更新」（仅在 `updateCoordinator` 存在真实可用更新时显示新版本提示徽章，点击执行 `manualCheck()` 并弹窗或安全 Toast 反馈）、点击通过 `expo-clipboard` 复制 `chenlabspace@outlook.com` 并弹出成功 Toast、「用户守则」与「隐私协议」入口及「心沐官方团队」页脚。
- [x] 4.2 实现共享 `LegalDocumentView` 与 `apps/native/src/pages/user/AboutTermsScreen/`、`AboutPrivacyScreen/`，完整呈现与精简后 design-demo 一致的用户守则和隐私协议正文与可滚动平铺布局，不添加 Demo 之外的多余说明或免责声明。
- [x] 4.3 同步更新 `docs/development/frontend-development.md` 中关于「权限设置」「语言设置」「关于及手动检查更新」的说明，确保文档与实现一致。

## 5. 联调与视觉对比验证

- [x] 5.1 运行 `pnpm --filter @health-cv-app/native run typecheck` 与 `pnpm --filter @health-cv-app/native run test`（含权限服务与更新协调器单测），确认全部通过。
- [x] 5.2 重新构建 Android Debug 包并在模拟器与本地 `docs/design-demo`（端口 `4173`）逐页截图对比：「我的」页点击语言设置弹出单列滚轮 Sheet、权限设置四项平铺页及单项详情／回前台刷新、「关于」页版本展示／复制邮箱 Toast／手动检查更新反馈，以及「用户守则」「隐私协议」阅读页，确认双端视觉与文案一致且无多余说明。
