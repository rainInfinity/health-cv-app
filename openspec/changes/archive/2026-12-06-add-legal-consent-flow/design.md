# Design: 用户协议与隐私政策同意流程

## Context

详见 `proposal.md` 中的背景与目标。当前原生应用（`apps/native`）已完成离线协议正文与独立阅读页（`AboutTerms`、`AboutPrivacy`），设备级偏好通过 MMKV + `@nanostores/persistent` 存储在 `apps/native/src/app/preferences/index.ts`，全局弹窗与强制更新分别由 `FeedbackHost` 和 `AppUpdateRoot` 托管。

现有代码有三个直接约束影响实现方式：
1. `RootNavigator` 在路由变化时会调用 `dismissModal()` 清空 `FeedbackHost` 的当前普通弹窗；若协议同意弹窗直接交给 `FeedbackHost.showModal()`，点击《用户协议》跳转 `AboutTerms` 时会被立即销毁，返回后无法自动恢复。
2. `FeedbackDialog` 默认显示右上角关闭按钮并支持系统返回键取消，而首次启动／仅浏览拦截的协议弹窗要求不可点遮罩、不可用系统返回关闭且无关闭按钮。
3. `AppUpdateRoot` 依赖 `updatesPresentationAllowed` 控制 `UpdateDialog` 呈现时机，需避免强制更新弹窗与协议同意弹窗同时出现或抢占焦点。

## Goals / Non-Goals

**Goals:**
- 以最小耦合实现设备级版本化协议同意状态、首次启动协议弹窗与仅浏览模式跨入口拦截续接。
- 保证在协议弹窗或登录／注册页点击《用户协议》／《隐私政策》跳入独立阅读页后，返回时无缝恢复原弹窗与表单输入状态。
- 复用现有主题令牌（`shared/theme/theme.ts`）、`ActionButton`、`AppText` 与 `react-native-svg` 绘制原生弹窗与圆形复选框，与 `docs/design-demo/` 已确认的交互与视觉层级保持一致。
- 确保协议弹窗呈现期间，强制更新弹窗（`UpdateDialog`）自动让位。

**Non-Goals:**
- 不改造 `Pushy` 的 `onAppStart` 自动更新检查或 `bootstrap.ts` 的冷启动认证恢复（不要求同意前零联网）。
- 不新增后端接口或修改协议正文条款。
- 不改变 `docs/design-demo/` 文件（设计稿已先行确认）。

## Decisions

### 1. 设备级版本化同意存储放在 `app/preferences/index.ts`
- **决定**：新增 `CURRENT_LEGAL_CONSENT_VERSION = '2026-04-16'`（与 `TERMS_DOCUMENT.updatedAt` 生效日对应）和设备级 MMKV 偏好 `legalConsentVersion`（键名 `app.legal-consent-version`，默认 `null`）。提供纯函数工具 `hasAgreedLegalConsent()` 与 `recordLegalConsent()`；退出或切换账号不清除。
- **理由**：存版本号而非布尔值，后续协议发生实质变更时只需更新常量即可自然重新弹窗，数据结构零迁移成本。若 MMKV 写入失败，在当前进程内存保持已同意标记并以错误 Toast 如实提示，不阻塞用户当前使用（与 `app.onboarding-completed` 策略一致）。
- **备选**：存入 `SecureStore` 或服务端接口——协议同意标记非敏感凭据，后端目前也无协议登记接口，MMKV 设备级偏好最轻且同步可读。

### 2. 协议同意弹窗采用独立受控宿主 `LegalConsentHost`，不走 `FeedbackHost.showModal()`
- **决定**：新增 `apps/native/src/app/legal/` 模块维护单一协议弹窗状态（`activeRequest: { source: 'startup' | 'gate'; onAgree?: () => void } | null` 与 `startupPromptHandled: boolean`），并由 `LegalConsentHost` 根据 `currentRoute` 决定是否渲染原生 `Modal`：
  - 当 `currentRoute` 首次离开 `'Startup'`（即进入 `'Onboarding'` 或 `'ProductTabs'`）且未同意当前协议版本、且本进程未展示过启动弹窗时，自动激活 `{ source: 'startup' }`。
  - 当 `currentRoute` 处于 `'Startup'`、`'AboutTerms'`、`'AboutPrivacy'` 时，隐藏弹窗但不清空 `activeRequest`；用户从阅读页返回后，弹窗自动重新呈现并保留原 `onAgree` 回调。
  - 弹窗使用 `Modal` + `onRequestClose={() => {}}` 屏蔽 Android 系统返回键与外部遮罩点击，不渲染右上角关闭按钮。
  - 首次启动弹窗中点「暂不同意，仅浏览」且当前路由为 `'Onboarding'` 时，直接 `navigationRef.dispatch(StackActions.replace('ProductTabs'))` 进入主页仅浏览，不写 `app.onboarding-completed`；点「同意并继续」则写入同意版本、关闭弹窗，原地继续两步引导。
- **理由**：天然避开 `RootNavigator` 切页时的 `dismissModal()` 清理，完整支持阅读协议往返恢复且不污染 `FeedbackHost` 的单普通弹窗语义。
- **备选**：在 `FeedbackHost` 里加特殊标记跳过 `dismissModal()`——会增加全局反馈宿主的状态分支复杂度，且仍需单独处理 `AboutTerms` / `AboutPrivacy` 避让。

### 3. 协议弹窗与强制更新弹窗的优先级协调
- **决定**：在 `app/updates/presentation.ts` 中订阅或组合协议弹窗的激活状态（`legalConsentActive`）：当协议弹窗处于激活展示态时，`updatesPresentationAllowed`（或 `AppUpdateRoot` 中的 `visible` 判定）强制为 `false`，待协议弹窗关闭后再恢复原有规则。
- **理由**：改动仅数行，无需修改 `UpdateCoordinator` 状态机或下载逻辑，即可确保协议弹窗绝对优先于强更弹窗。

### 4. 仅浏览模式的四类门控入口与自动续接
- **决定**：在 `app/legal/` 暴露统一方法 `requireLegalConsent(onAgree: () => void): boolean`（以及异步封装 `ensureLegalConsent(): Promise<boolean>` 供 `useMeasurementAccess` 使用）：
  1. **全部主动检测与无扰开启**：在 `app/measurement/useMeasurementAccess.ts` 最前端（认证检查前）执行 `await ensureLegalConsent()`，用户点「同意并继续」后直接继续同一轮认证／健康资料／目录检查，一次性覆盖首页血压主按钮、功能页三张部位卡、无扰心率开关开启与趋势页快速检测。
  2. **所有跳登录／注册入口**：`HomeScreen`（未登录点指标卡）与 `UserScreen`（账号区、底部登录按钮、未登录个人资料、意见反馈）统一经 `requireLegalConsent(...)` 包装。
  3. **权限设置页主动向系统申请权限**：`PermissionSettingsScreen` 保持对仅浏览模式开放查看真实系统状态；仅在点击「立即开启／立即授权」（相机、通知、忽略电池优化三个主动请求动作）时先经 `requireLegalConsent(...)`，同意后再调用对应系统权限请求（不阻断只读查看和「前往系统设置」）。
- **理由**：覆盖所有涉及账号、生理采集、意见反馈和系统索权的入口，同时不给纯浏览页面引入多余分支。

### 5. 登录／注册页圆形协议勾选与未勾选快捷确认弹窗
- **决定**：
  - 在 `AuthScreen` 主按钮上方渲染默认未勾选（`agreed = false`）的圆形复选框（48 dp 触控目标、18 dp 圆形选框，选中态绘制品牌青绿渐变圆与白色勾图标）及左对齐协议行（内嵌深青 `brand.action` 可点击《用户协议》《隐私政策》）。
  - 因 RN native-stack `navigation.navigate('AboutTerms' | 'AboutPrivacy')` 将阅读页压栈在 `AuthScreen` 之上，`AuthScreen` 保持挂载，返回后用户名、密码、确认密码与勾选态天然保留。
  - 点击提交时先执行现有 `validate()` 字段校验；通过后再检查 `agreed`。若未勾选，调用 `FeedbackHost.showModal()` 弹出居中快捷确认弹窗（标题「用户协议与隐私政策」，带关闭按钮，允许遮罩与返回键取消；正文使用 `content` 渲染内嵌可点击的《用户协议》和《隐私政策》）。若用户在快捷确认弹窗里点击协议链接进入阅读页，`AuthScreen` 记录一个局部 `reopenLegalConfirmRef`，回到焦点且仍未勾选时自动重新展示快捷确认弹窗。
  - 点击快捷确认弹窗主按钮「同意并登录」／「同意并注册」后，自动将 `agreed` 置为 `true`、调用 `recordLegalConsent()` 同步设备级同意版本，并直接发起原认证提交。
- **理由**：完全复用 `FeedbackHost` 既有居中弹窗与 `AuthScreen` 原生栈保活机制，交互体验与已确认的 `docs/design-demo/` 保持一致。

### 6. 原生弹窗布局与安全区适配
- **决定**：`LegalConsentDialog` 遵循 `docs/development/frontend-development.md` 的布局原则：
  - 使用 `useWindowDimensions` 与 `useSafeAreaInsets` 计算弹窗最大高度（上下安全区外留白），顶部通过 `react-native-svg` 绘制柔和薄荷绿径向渐变与 52×52 dp 盾牌徽标；
  - 正文区域置于独立 `ScrollView` 内，短屏或大字号时仅正文滚动，顶部徽标标题与底部双按钮固定可见；
  - 副按钮使用清晰可见的次级描边样式（`ActionButton secondary`），不隐藏或弱化拒绝入口。

## Risks / Trade-offs

- **老用户升级已登录但无本地同意记录** → 升级后冷启动落入 `ProductTabs` 时会弹出一次协议弹窗；若点击「暂不同意，仅浏览」，不删除其本地安全凭据，仅在点击新检测／权限申请等受限入口时再次提示，避免误登出或丢失已有凭据。
- **`FeedbackHost` 切页自动收起快捷确认弹窗** → 从登录页快捷确认弹窗点击《用户协议》跳阅读页时，弹窗会被 `RootNavigator` 收起；通过 `AuthScreen` 局部 `reopenLegalConfirmRef` 在 `focus` 返回时自动重开，用户无感知断层。
- **MMKV 写入失败** → 进程内存仍记录已同意状态并提示一次写入失败 Toast，不把用户死锁在协议弹窗里，下次重启重新提示（与 `onboardingCompleted` 现有行为一致）。
