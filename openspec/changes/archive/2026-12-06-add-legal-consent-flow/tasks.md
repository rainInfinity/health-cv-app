# Tasks

## 1. 协议同意偏好与状态控制器

- [x] 1.1 在 `apps/native/src/app/preferences/index.ts` 新增 `CURRENT_LEGAL_CONSENT_VERSION`（`'2026-04-16'`）与设备级 MMKV 持久化原子 `legalConsentVersion`（`app.legal-consent-version`），实现同意判定与写入容错（退出账号不清除，写入失败时本进程内存放行并返回 `false`）；通过新增单测及 `pnpm --filter @health-cv-app/native run test` 验证同意持久化、版本升级重弹与写入失败容错。
- [x] 1.2 新增 `apps/native/src/app/legal/` 状态控制器（含 `legalConsentController`、`requireLegalConsent`、`ensureLegalConsent`、首次启动单次拉起标记与 `legalConsentActive` 订阅态），并在 `apps/native/src/app/i18n/locales/zh-CN.json` 补充协议弹窗、仅浏览提示与登录快捷确认文案；通过单测验证首次启动拉起、仅浏览拦截待续接回调与重复点击防重。

## 2. 协议同意弹窗组件、根宿主与路由／更新协调

- [x] 2.1 新增共享受控组件 `apps/native/src/shared/components/LegalConsentDialog/`（`index.ts`、`LegalConsentDialog.tsx`、`styles.ts`），对齐 `docs/design-demo/` 顶部柔和径向渐变、盾牌徽标、居中标题「服务协议与隐私保护」、内嵌可点击《用户协议》《隐私政策》、三项要点摘要可滚动正文及固定底部「同意并继续」「暂不同意，仅浏览／继续仅浏览」双按钮；通过 `pnpm --filter @health-cv-app/native run typecheck` 验证组件类型与主题令牌引用无误。
- [x] 2.2 新增 `apps/native/src/app/legal/LegalConsentHost/` 并在 `apps/native/src/app/navigation/RootNavigator/RootNavigator.tsx` 与 `apps/native/src/app/updates/presentation.ts` 接入：在非 `Startup` 首屏（`Onboarding` / `ProductTabs`）自动弹出首次协议弹窗；隐藏关闭按钮并拦截遮罩与 Android 返回键；位于 `AboutTerms` / `AboutPrivacy` 路由时暂隐弹窗，返回来源页自动恢复；在 `Onboarding` 点击「暂不同意，仅浏览」直接 `replace('ProductTabs')` 且不写 `app.onboarding-completed`；协议弹窗激活期间让 `UpdateDialog` 让位；同时更新 `AboutTermsScreen` / `AboutPrivacyScreen` 返回按钮无障碍标签。通过单测验证路由避让与更新让位逻辑。

## 3. 仅浏览模式受限入口门控

- [x] 3.1 在 `apps/native/src/app/measurement/useMeasurementAccess.ts` 的认证检查前接入 `ensureLegalConsent()`，覆盖首页血压主按钮、功能页三张部位卡、无扰心率开关开启与趋势页快速检测；确认同意后自动续接后续认证／资料／目录门控，点击「继续仅浏览」直接中止并返回 `false`。
- [x] 3.2 在 `apps/native/src/pages/home/HomeScreen/HomeScreen.tsx`（未登录指标卡跳登录）、`apps/native/src/pages/user/UserScreen/UserScreen.tsx`（账号区、底部登录、未登录个人资料、意见反馈）与 `apps/native/src/pages/user/PermissionSettingsScreen/PermissionSettingsScreen.tsx`（相机、通知、忽略电池优化三项主动申请权限回调，保留页面与状态只读开放）接入 `requireLegalConsent()`；通过 `pnpm --filter @health-cv-app/native run typecheck` 验证所有调用方编译通过。

## 4. 登录与注册页圆形协议勾选及快捷确认弹窗

- [x] 4.1 在 `apps/native/src/pages/user/AuthScreen/`（`AuthScreen.tsx`、`styles.ts`）与 `apps/native/src/pages/user/authMessages.ts` 中，于主按钮上方实现默认未勾选的圆形复选框与左对齐协议文案（`我已阅读并同意《用户协议》和《隐私政策》`），支持点击跳转 `AboutTerms` / `AboutPrivacy` 返回保留表单输入与勾选态；在 `validate()` 通过但未勾选时通过 `FeedbackHost.showModal()` 弹出「用户协议与隐私政策」快捷确认弹窗（含阅读协议返回自动重开逻辑），点击「同意并登录／同意并注册」自动勾选、记录设备级同意版本并直接发起认证提交。
- [x] 4.2 同步更新 `docs/development/frontend-development.md`，记录原生端首次启动协议弹窗、仅浏览模式门控及登录／注册协议勾选约定；复核文档表述与实现一致。

## 5. 集成验证

- [x] 5.1 执行 `pnpm --filter @health-cv-app/native run typecheck` 与 `pnpm --filter @health-cv-app/native run test` 全部通过；在 Android 模拟器常规竖屏默认字号下实机验证完整主链路：全新安装开屏后弹窗→阅读协议返回恢复→点「暂不同意，仅浏览」跳过引导进主页→仅浏览逛各 Tab 与权限状态只读→点检测／登录／主动申请权限触发重新拦截并同意续接→登录／注册页圆形复选框未勾选触发快捷确认弹窗并完成提交→重启后不再弹出首次协议弹窗。
