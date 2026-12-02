# Tasks

## 1. Android 原生忽略电池优化申请能力

- [x] 1.1 在 `apps/native/android/app/src/main/AndroidManifest.xml` 声明 `android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`，在 `packages/acquisition/src/native/PassiveCapture.nitro.ts` 新增 `requestIgnoreBatteryOptimizations(): Promise<boolean>` 并运行 `pnpm --filter @health-cv-app/acquisition run nitrogen` 生成绑定，确认生成代码无报错且 TypeScript 类型检查通过
- [x] 1.2 在 `packages/acquisition/android/src/main/java/com/margelo/nitro/acquisition/HybridPassiveCapture.kt` 实现 `requestIgnoreBatteryOptimizations()`（API < 23 或已忽略时直接返回 `true`；否则在当前 `Activity` 上通过 `startActivityForResult` 拉起 `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`，无法解析时兜底 `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`，结束后移除监听并返回最新 `isIgnoringBatteryOptimizations()`），同时在 `packages/acquisition/src/passive/client.ts` 暴露 `requestIgnoreBatteryOptimizations()`，并在 `docs/acquisition/android-passive-capture.md` 同步说明；通过包编译与类型检查验证

## 2. 多品牌精简无扰开启引导与开启流程联动

- [x] 2.1 新增品牌识别与精简引导文案映射模块（`apps/native/src/app/passive-capture-guidance.ts`），按 `Platform.constants.Brand` / `Manufacturer` 匹配荣耀、华为、小米／红米、OPPO／一加／真我、vivo／iQOO、三星及通用兜底，同步更新 `apps/native/src/app/i18n/locales/zh-CN.json` 与 `en-US.json` 中 `acquisition/passive` 的精简文案键，并补充单元测试覆盖各品牌映射及已忽略／未忽略两种状态，运行 `pnpm --filter @health-cv-app/native test` 通过
- [x] 2.2 更新 `apps/native/src/app/passive-capture-interaction.ts` 与 `apps/native/src/app/passive-capture.ts`：弹窗改为 2 个按钮（主按钮「继续开启」、次按钮「打开应用设置」，取消走右上角 `X`／遮罩／系统返回）与匹配当前品牌的 1~2 句简短说明；点击「继续开启」且当前未忽略电池优化时，在原有相机／通知授权与服务启动前先调用一次 `requestIgnoreBatteryOptimizations()`（拒绝或异常不阻断后续流程）；更新现有单元测试并运行 `pnpm --filter @health-cv-app/native test` 与 `typecheck` 验证

## 3. 权限设置页「后台运行」直达开启与口径说明

- [x] 3.1 在 `apps/native/src/app/permissions/permissionServiceCore.ts` 与 `permissionService.ts` 补充 `requestBatteryOptimization()`，并更新 `apps/native/src/pages/user/PermissionSettingsScreen/PermissionSettingsScreen.tsx` 与 `zh-CN.json` / `en-US.json` 中 `pages/permissions` 文案：说明检测口径为系统「忽略电池优化」且区分厂商后台活动；未开启（API >= 23）时弹窗提供「立即开启」与「前往系统设置」两个按钮，点击「立即开启」拉起系统弹窗并在返回后自动刷新真实状态；已开启等其他状态提供「前往系统设置」与「关闭」；更新 `permissionServiceCore` 对应单元测试与 `docs/development/frontend-development.md`，运行 `pnpm --filter @health-cv-app/native test` 与 `typecheck` 通过

## 4. design-demo 同步与端到端核查

- [x] 4.1 同步更新 `docs/design-demo/app.js`、`docs/design-demo/account-pages.js` 与 `docs/design-demo/README.md`：将无扰开启弹窗精简为 2 按钮（「继续开启」「打开应用设置」）与简短说明，将权限设置页「后台运行」详情弹窗对齐「忽略电池优化」说明与「立即开启／前往系统设置」两按钮；按端口 `4173` 启动预览检查功能页无扰弹窗与权限设置页「后台运行」弹窗的核心交互
- [x] 4.2 在 Android 模拟器或真机上构建并运行调试包（遵循不覆盖已归档同版本 Release APK 约束），实际走通：功能页点击无扰开关确认两按钮精简弹窗、点击「继续开启」触发系统忽略电池优化弹窗并接续启用；进入「我的 → 权限设置 → 后台运行」验证未开启时点击「立即开启」授权后状态刷新为「已开启」，以及仅点「打开应用设置」或取消时不启动服务
