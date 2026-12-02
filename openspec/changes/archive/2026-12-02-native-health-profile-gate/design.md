# Design: 原生健康资料完善引导与检测前强制检查

## Context

详见 `proposal.md` 的 Why 与 What Changes。当前原生应用（`apps/native`）已完成个人资料三页（`Profile`、`ProfileAccount`、`ProfileHealth`）、统一测量入口门控（`useMeasurementAccess`）、产品无扰心率启用链路（`usePassiveCaptureEnable`）以及首页／功能页／趋势页快速检测入口，并且最新已归档 Android 原生基准为 `1.0.6`（`versionCode: 7`，`pushyPackageId: 103321`）。

本设计负责将已在 `docs/design-demo/` 确认的健康资料完善引导与检测前强制检查交互语义适配至原生实现：
- **目标端**：仅修改 `apps/native`（及同步 `docs/development/frontend-development.md` 实施说明），不修改 `docs/design-demo/`、后端服务或 Android 原生工程。
- **平台适配边界**：原生不再使用 Demo 的内存样例状态，而是直接基于 React Query 管理的真实本人资料查询（`services.queries.profile()`、`GET /api/v1/{channel}/users/me/profile`）与认证代次（`sessionGeneration`）驱动引导条、首次引导弹窗及检测前拦截；浮层遵循既有 `FeedbackHost` 单弹窗所有权（与强制更新弹窗互斥优先级不变）。

## Goals / Non-Goals

**Goals:**
- 统一以基本体征 5 项（姓名／称呼、性别、出生日期、身高、体重）作为健康资料完善度判定纯函数，供引导条、首次引导弹窗、检测前拦截弹窗和编辑页共同消费。
- 在所有产品主动检测入口（首页血压主按钮、功能页三张部位卡、趋势页快速检测含心率二选一）与开启无扰心率检测前，强制完成健康资料完善度检查，并在补全保存后自动续接原检测或无扰开启说明流程。
- 在已确认登录状态下，为产品主界面提供每认证代次一次的首次完善引导弹窗，并在首页与功能页顶部提供紧凑未完善引导条。
- 保持纯 JS/TS 变更边界，确保可通过 Pushy PPK 热更新安全分发至 `1.0.6` 基准安装包。

**Non-Goals:**
- 不修改后端接口、算法输入契约或原生采集／云端同步模块。
- 不修改首次启动引导 `Onboarding`（维持两步功能与授权引导，不新增健康资料第三步）。
- 不改变常规从 `Profile` 进入 `ProfileHealth` 时的自由差量局部更新与病史默认「不清楚」语义。
- 不为极端尺寸、大字号矩阵、横屏或高并发压力场景引入额外降级层。

## Decisions

### 1. 健康资料完善度模型与复用位置

- **决策**：在 `apps/native/src/pages/user/ProfileHealthScreen/profilePatch.ts`（或抽至 `apps/native/src/app/profile/healthProfileCompleteness.ts` 并由 `profilePatch.ts` 复用）实现纯函数 `evaluateHealthProfileCompleteness(profile)`，接受 `Rsp.Users.MyProfile` 或 `ProfileHealthDraft`，统一判定 5 项必填：
  - `name`：去除首尾空白后非空
  - `gender`：`1`（男）或 `2`（女）
  - `birthDate`：非空字符串
  - `heightCm`：有限数值且 `> 0`
  - `weightKg`：有限数值且 `> 0`
- **理由**：后端血压等模型依赖核心体征，病史字段（`isHypertensive`、`isDiabetic`、`medicalHistory`）保持选填且服务端缺键按「不清楚」展示，不阻塞检测。纯函数可直接被单元测试覆盖，避免首页、门控与编辑页各自维护口径。
- **替代方案**：在服务端新增 `isProfileComplete` 布尔字段。拒绝原因：需改动后端与契约版本，且前端编辑页草稿实时计算进度仍需本地规则。

### 2. 弹窗呈现：扩展共享 `FeedbackDialog` 支持自定义正文节点

- **决策**：在 `FeedbackModalOptions` 增加可选 `content?: ReactNode` 字段；`FeedbackDialog` 在存在 `content` 时将其渲染于居中标题与底部 `DialogActions` 之间（同样受 `DialogMessageScroll` 安全区高度滚动约束），并保留右上角关闭按钮、遮罩关闭与 Android 系统返回取消语义。
- **理由**：`FeedbackHost` 负责全应用单弹窗所有权与强制更新 `UpdateDialog` 的让出互斥逻辑（业务弹窗打开时强更让出呈现，避免双 `Modal` 叠加冲突）。复用 `FeedbackHost.showModal` 承载「完善健康资料」与「请先完善健康资料」弹窗，既能天然复用居中标题、右上角 48 dp 关闭按钮、主题遮罩与动效，又能保证与 `UpdateDialog` 和其他业务弹窗不冲突。
- **替代方案**：为两个弹窗各自创建独立 React Native `Modal`。拒绝原因：绕开 `FeedbackHost` 单弹窗协调，容易与 `UpdateDialog` 或 `Toast` 叠层冲突。

### 3. 登录后首次完善引导触发机制

- **决策**：保留 `AuthScreen` 登录成功后 `navigation.goBack()` 返回原来源页的既有导航语义。新建轻量前端协调 Hook（挂载于 `ProductTabs` 容器级，避免四个 Tab 重复触发），按 `auth.getSessionGeneration()` 记录「当前认证代次已提示集合（内存 `Set<number>`，不持久化，进程重启或换号／重新登录产生新代次自然重置）」：
  - 当认证状态为 `authenticated`、`ProductTabs` 当前处于栈顶焦点、当前代次尚未弹过引导、且 `services.queries.profile()` 已成功返回（不因加载中或请求失败误判）并确认 `!isComplete` 时，调用 `showModal` 弹出「完善健康资料」引导弹窗。
  - 点击「立即完善」导航至 `ProfileHealth`（`{ flow: { mode: 'guide' } }`）；点击「暂不完善」、关闭按钮、遮罩或系统返回后关闭弹窗，当前认证代次不再重复弹出。
- **理由**：与既有 `app-auth-session` 和 `native-product-pages` 的「登录回原来源」规格无冲突；且原生真实登录后 `profile` 为异步拉取，放在 `ProductTabs` 焦点＋查询成功回执后触发，既不会在 `Login` 页关闭动画中抢占焦点，也不会在断网／拉取失败时误弹。
- **替代方案**：登录成功后强制 `reset` 到 `Home` 再弹窗。拒绝原因：破坏既有「从功能页或趋势页引导登录后回原来源」的用户体验和既有规格。

### 4. 检测前资料检查门控顺序与自动续接架构

- **决策**：扩展 `useMeasurementAccess` 为支持统一检测前门控（认证 → 健康资料完善度 → 渠道模型目录），并显式区分「主动检测续接」与「无扰心率续接」：
  1. **门控顺序**：
     - 步骤 1：核对认证状态（`anonymous` 跳转 `Login`，`restoring` / `unavailable` 弹信息 Toast，保持既有行为）。
     - 步骤 2：在有效认证代次与页面焦点下，通过 `queryClient.ensureQueryData(services.queries.profile())` 获取本人资料（命中 1 分钟内缓存则零延迟；无缓存或过期则拉取服务端最新资料，支持 `AbortSignal` 随离页取消）。
       - 若拉取失败：以安全错误 Toast 反馈「健康资料获取失败，请稍后重试」，阻断进入检测。
       - 若资料未完善：调用 `showModal` 弹出「请先完善健康资料」拦截弹窗，展示缺失项标签；点击「前往完善资料」导航至 `ProfileHealth`，携带路由参数：
         - 主动检测：`{ flow: { mode: 'gate', target: { kind: 'measurement', entry } } }`
         - 无扰心率：`{ flow: { mode: 'gate', target: { kind: 'passive' } } }`
       - 若资料已完善：继续步骤 3。
     - 步骤 3：执行既有 `measurements.prepare(method, signal)` 渠道模型目录校验。
  2. **补全保存后的自动续接**：
     - 在 `ProfileHealth` 中：
       - `flow.mode === 'guide'`：强制校验 5 项必填，保存成功写回 `profile` 缓存，提示「健康资料已完善」并 `navigation.goBack()` 返回原页面。
       - `flow.mode === 'gate'` 且 `target.kind === 'measurement'`：强制校验 5 项必填，保存成功写回缓存后，在当前有效焦点与认证代次下调用 `measurements.prepare(entry.method)`；模型通过后使用 `navigation.replace(...resolveMeasurementEntry(entry, measurementGuideSkipped[entry.method].get()))` 直接进入准备页或目标检测页（使用 `replace` 将 `ProfileHealth` 出栈，用户从准备页或检测页返回时直接回到原首页／功能页／趋势页）；若模型目录不可用，Toast 报错并返回原页面，不丢失已保存的健康资料。
       - `flow.mode === 'gate'` 且 `target.kind === 'passive'`：强制校验 5 项必填，保存成功写回缓存后，通知功能页待续接一次无扰开启（如通过 `app/passive-capture-interaction` 模块级轻量一次性待续接标记＋`navigation.goBack()`），回到 `Features` 聚焦时自动消费该标记并触发既有无扰开启流程（模型核验 →「确认后台运行设置」说明弹窗 → 系统权限与启用），绝不跳过后台活动说明或系统权限授权。
       - 无 `flow`（从 `Profile` 常规进入）：保持原有自由差量保存与清空可空字段语义；保存成功后若仍未完善，Toast 提示「健康资料已保存，补全基本体征后可检测」，否则提示「健康资料已保存」，并返回 `Profile`。
- **理由**：将资料检查收口到 `useMeasurementAccess` 与 `ProfileHealth` 路由参数中，避免在首页、功能页、趋势页、无扰卡片四处复制拦截与续接状态；用 `navigation.replace` 解决续接后返回栈退回编辑页的问题。
- **替代方案**：在 `ProfileHealth` 外部维护全局回调表保存函数引用。拒绝原因：React Navigation 路由参数应保持可序列化，且页面卸载／认证代次切换时函数回调容易泄漏或持有过期闭包；仅对无扰心率使用带 `sessionGeneration` 校验的一次性模块标记，清理更可控。

### 5. 首页与功能页轻量引导条布局与数据状态协作

- **决策**：新建共享组件 `HealthProfileGuideBanner`（位于 `apps/native/src/pages/user/profile/HealthProfileGuideBanner/` 或 `shared/components/`，遵循同名目录 + `index.ts` + `.tsx` + `styles.ts` 约定），样式对齐 `design-demo` 浅青渐变描边紧凑条：
  - 仅在 `authState.status === 'authenticated'` 且 `profileQuery.data` 已返回且 `!isComplete` 时显示；未登录、加载中或拉取失败不展示。
  - `HomeScreen` 在 `latest.mode === 'loading' || latest.mode === 'refreshing'` 时隐藏引导条，避免与首页骨架／刷新占位互相推移。
  - `FeaturesScreen` 置于 `FeatureIntro` 下方、`PassiveHeartRateCard` 上方，补全保存返回后因 React Query 缓存已即时更新，引导条立即消失。
  - 点击整条引导条导航至 `ProfileHealth`（`{ flow: { mode: 'guide' } }`）。

### 6. 编辑页校验高亮与键盘滚动定位

- **决策**：在 `ProfileHealthScreen` 中为 5 项基本体征容器记录 `onLayout` 的纵坐标 `y`（`fieldYRef`），在 `guide`／`gate` 模式提交发现必填缺失时：
  - 标记所有缺失字段的错误高亮状态（红边／淡红底，任一字段补填后立即清除该项错误态），在提交按钮上方展示错误提示文案；
  - 调用 `scrollViewRef.current?.scrollTo({ y: Math.max(0, firstMissingY - 24), animated: true })` 平滑滚动到首个缺失项（若是姓名输入框则同时聚焦），确保用户在小屏或已滚动到页面底部点击保存时一眼看到缺失项。

## Risks / Trade-offs

- **[Risk] 首次登录或冷启恢复会话时，`ProductTabs` 尚未拿到 `profile` 导致用户立即点击检测** → 通过在 `useMeasurementAccess` 中使用 `queryClient.ensureQueryData(services.queries.profile())` 统一等待或复用在途查询，并用 `opening` 锁防重复点击；离页或认证代次变更立即中止，不产生迟到弹窗。
- **[Risk] 用户在 `ProfileHealth` 拦截模式补全保存成功，但后续 `measurements.prepare` 因网络或渠道未配置模型失败** → 健康资料已成功持久化并写回缓存，不能回滚或提示资料未保存；先 Toast 提示当前渠道检测场景不可用，再返回原页面，用户下次点击检测无需重新填写资料。
- **[Risk] 强制更新弹窗 `UpdateDialog` 与登录首次引导弹窗同时就绪** → 两者共用 `FeedbackHost` 单弹窗所有权，普通弹窗存在时 `UpdateDialog` 让出呈现，关闭引导弹窗后强更弹窗自动接管，不出现双窗口卡死。
- **[Risk] Pushy 热更新误发或同版本重编 APK 触发内容指纹不匹配** → 严格遵循 `docs/development/pushy-release.md`，仅用模拟器／Debug Metro 验证后再通过 `pushy:bundle` 打 PPK，取得明确授权后以精确 `--package-id 103321` 发布至 `1.0.6` 归档基准，绝不重编 `1.0.6` Release APK 覆装真机。

## Migration Plan

1. 在 `apps/native` 完成类型、组件、门控、编辑页与文案实现，并补充纯函数单元测试。
2. 执行 `pnpm --filter @health-cv-app/native exec tsc --noEmit` 与 Vitest 单元测试，确认类型与测试通过。
3. 在 Android 模拟器或 Debug + Metro 环境实测核心链路（常规竖屏、默认字号）：
   - 登录后首次引导弹窗（展示一次、关闭不重弹、退出重登复位）
   - 首页与功能页顶部轻量引导条（未完善展示、补全即隐藏、游客不展示）
   - 首页血压、功能页三部位、趋势页快速检测（含心率二选一）与开启无扰心率全部拦截 → 编辑页必填校验高亮 → 补全保存自动续接且返回栈正确
   - 从「个人资料」常规进入 `ProfileHealth` 仍支持自由差量保存与病史「不清楚」语义
4. 更新 `docs/development/frontend-development.md` 记录原生实施状态。
5. 执行 `pnpm --filter @health-cv-app/native run pushy:bundle` 生成本地 PPK；向用户确认目标原生基准 `1.0.6`（`packageId: 103321`）、热更新版本名与用户可见更新说明，取得明确远端发布授权后执行 `pushy:publish` 并核对绑定结果。
6. 若热更新上线后出现异常，可在 Pushy 控制台将基准 `103321` 回退至上一可用版本或解绑该 PPK。
