# Proposal: 原生健康资料完善引导与检测前强制检查

## Why

当前原生应用虽已开放健康资料编辑，但缺少引导触点与检测前准入检查，用户可能在未填写性别、出生日期、身高、体重等核心基本体征的情况下直接发起检测，影响血压估计等算法结果的准确性。目前已在 `docs/design-demo/` 完成健康资料完善引导、检测前强制拦截及完善后自动续接的交互设计，现需将该能力完整迁移到 `apps/native` 原生端，并通过 Pushy PPK 热更新发布到现网 `1.0.6` 原生基准。

## What Changes

- **目标端范围**：仅针对原生端 `apps/native` 落地实现并更新相关前端开发文档；`docs/design-demo/` 已定稿，本次不再修改 Web 设计稿。
- **健康资料完善度判定**：以基本体征 5 项（姓名／称呼、性别、出生日期、身高、体重）作为健康资料已完善的唯一判定标准；高血压、糖尿病及其他病史不作为检测阻塞条件，仍保留服务端缺键默认「不清楚」与差量 `PATCH` 语义。
- **健康资料完善引导触点**：
  - **登录后首次引导弹窗**：保留现有登录成功返回原页面的导航行为；已确认认证的会话代次在产品主界面处于前台焦点且首次拉取到未完善的真实资料时，弹出一次「完善健康资料」居中弹窗（展示完善进度与 5 项清单，支持「立即完善」与「暂不完善」），同代次关闭后不重复弹出，退出或换号自动复位。
  - **首页与功能页顶部轻量引导条**：在已确认登录且资料未完善时，分别于首页（标题栏与血压主卡之间，首载骨架／刷新态不展示）和功能页（标题栏与无扰心率卡片之间）展示紧凑引导条，显示已完成进度、缺失项摘要与「去完善」入口，5 项全部补全或退出登录后自动隐藏。
- **检测前强制资料检查与自动续接**：
  - 全部主动检测入口（首页血压主按钮、功能页三张部位卡、趋势页快速检测含心率二选一）以及功能页**开启**无扰心率检测开关前（关闭开关不拦截），在通过认证检查后、启动模型目录与采集前，强制检查本人健康资料完善度。
  - 资料拉取失败时以安全错误 Toast 提示并阻断进入检测；确认未完善时弹出居中拦截弹窗「请先完善健康资料」列出待补充必填项，点击「前往完善资料」跳转至 `ProfileHealth` 并携带待续接上下文。
- **健康资料编辑页适配**：
  - 基本体征 5 项标签旁增加轻量红色必填星号 `*`（不标注「选填」），顶部提示区随表单草稿实时刷新完善进度与缺失项。
  - 从引导或检测拦截进入时，提交按钮适配为「保存并完成／保存并继续检测／保存并继续开启」，提交前强制校验 5 项必填并高亮滚动至首个缺失项；保存成功后写回资料缓存，检测拦截来源经模型目录核验后自动续接原检测准备页／检测页（使用 `replace` 保证返回回到原入口页）或返回功能页自动弹出既有无扰心率后台运行说明弹窗；从「个人资料」常规进入仍保持自由局部差量保存语义。
- **Pushy 纯 JS 热更新发布**：本次全部改动均为 JS/TS 层实现，不新增原生模块或修改原生工程，最终基于已归档原生基准 `1.0.6`（`versionCode: 7`，`pushyPackageId: 103321`）打包 PPK，并在取得明确远端发布授权后发布绑定。

## Capabilities

### New Capabilities

（无新增独立顶层能力；本次需求全部归属既有个人资料、产品页面与历史趋势能力边界。）

### Modified Capabilities

- `user-profile-management`: 增加基本体征 5 项完善度判定、`ProfileHealth` 必填星号与实时进度提示，以及引导／检测拦截模式下的必填校验、保存后自动续接与常规差量保存共存约束。
- `native-product-pages`: 增加已登录产品主界面的每认证代次首次资料完善引导弹窗、首页与功能页顶部未完善轻量引导条，以及首页血压入口、功能页三张部位卡片和无扰心率开启前的健康资料完善度强制检查与拦截回流。
- `native-health-history`: 趋势页快速检测入口（含心率面部／指尖二选一）接入统一检测前健康资料完善度检查与完善后自动续接检测流程。

## Impact

- **受影响源码目录**：
  - `apps/native/src/app/measurement/`（统一检测门控 `useMeasurementAccess` 及续接辅助）
  - `apps/native/src/app/passive-capture-interaction.ts`（无扰心率开启前资料门控与回流续接）
  - `apps/native/src/app/navigation/types.ts`（`ProfileHealth` 可选进入流程参数）
  - `apps/native/src/shared/components/FeedbackDialog/`（可选自定义内容槽以承载引导与拦截弹窗，保持与 `FeedbackHost` 强更互斥一致）
  - `apps/native/src/pages/user/ProfileHealthScreen/`（5 项完善度判定、必填星号、实时进度提示、校验高亮与续接处理）
  - `apps/native/src/pages/home/HomeScreen/`、`apps/native/src/pages/features/FeaturesScreen/`、`apps/native/src/pages/history/HistoryQuickMeasure/`（引导条、首次引导弹窗挂载与检测入口参数适配）
  - `apps/native/src/app/i18n/locales/zh-CN.json`、`en-US.json` 及相关 messages 文件
- **后端与原生边界**：复用现有 `GET /api/v1/{channel}/users/me/profile` 与 `PATCH /api/v1/{channel}/users/me/profile` 接口，无需后端改动或原生 APK 重建。
- **发布与风控**：严格遵守 `docs/development/pushy-release.md`，仅通过 PPK 向 `1.0.6`（`packageId: 103321`）热更新，禁止同版本重编 Release APK 覆盖真机；远端 `pushy:publish` 需用户明确授权后执行。
