# Tasks

## 1. 资料完善度纯函数、文案与共享弹窗底座

- [x] 1.1 在 `apps/native/src/pages/user/ProfileHealthScreen/profilePatch.ts`（或共享 `apps/native/src/app/profile/healthProfileCompleteness.ts`）实现基本体征 5 项（姓名／称呼、性别、出生日期、身高、体重）完善度判定纯函数，并补充单元测试覆盖缺失、空空白、病史不影响判定与 5/5 完整场景，运行 `pnpm --filter @health-cv-app/native test` 验证通过。
- [x] 1.2 在 `apps/native/src/app/i18n/locales/zh-CN.json`、`en-US.json` 及对应 messages 模块补充健康资料完善引导条、首次引导弹窗、检测前拦截弹窗与编辑页必填提示／校验文案（保持两语言键名一致），并通过 TypeScript 类型检查确认无缺失键。
- [x] 1.3 扩展 `apps/native/src/shared/components/FeedbackDialog/` 支持可选 `content?: ReactNode` 自定义正文区，并保持 `FeedbackHost` 单弹窗与强制更新互斥优先级不变；核对既有居中标题、48 dp 右上角关闭按钮及滚动安全区行为未回退。

## 2. 路由契约、健康资料编辑页适配与引导组件

- [x] 2.1 在 `apps/native/src/app/navigation/types.ts` 为 `ProfileHealth` 增加可选 `flow` 路由参数（区分常规 `profile`、引导 `guide`、检测拦截 `gate` 含主动检测目标或无扰开启），并确认全项目 `pnpm --filter @health-cv-app/native exec tsc --noEmit` 通过。
- [x] 2.2 改造 `apps/native/src/pages/user/ProfileHealthScreen/`：为基本体征 5 项添加轻量红色必填星号 `*`、分组头部完善度胶囊与随草稿实时刷新的顶部提示条；在 `guide`／`gate` 模式下适配主按钮文案、提交前校验 5 项必填并高亮滚动至首个缺失项、保存成功后写回资料缓存并执行返回或自动续接（主动检测经模型核验后 `replace` 进入目标页，无扰心率设置一次性待续接标记并返回功能页）；保持常规从 `Profile` 进入的自由差量保存与病史默认「不清楚」行为不变，运行相关单元测试验证通过。
- [x] 2.3 新增原生轻量引导条组件 `HealthProfileGuideBanner` 及引导／拦截弹窗正文组件（对齐 `design-demo` 视觉层级、主题 Token 与进度／缺失标签样式），遵循组件同名目录与 `index.ts` / `.tsx` / `styles.ts` 约定。

## 3. 首页、功能页引导触点与全量检测前门控接入

- [x] 3.1 在 `ProductTabs` 容器接入每认证代次一次的登录后首次完善引导弹窗逻辑（仅 `authenticated`、主界面聚焦且真实 `profile` 拉取确认未完善时弹出一次，同代次关闭不重弹，退出／换号复位，拉取失败不误弹），并在 `HomeScreen`（非骨架／刷新态）与 `FeaturesScreen` 顶部挂载 `HealthProfileGuideBanner`（完善或退出后自动隐藏）。
- [x] 3.2 扩展 `apps/native/src/app/measurement/useMeasurementAccess.ts` 在认证检查之后、模型目录准备之前接入健康资料完善度检查（`ensureQueryData(profile)`，失败弹安全错误 Toast 阻断，未完善弹「请先完善健康资料」拦截弹窗并跳转 `ProfileHealth` 携带续接目标），同步适配 `HomeScreen` 血压主按钮、`FeaturesScreen` 三张部位卡片和 `HistoryQuickMeasure`（含心率二选一）入口。
- [x] 3.3 在 `apps/native/src/app/passive-capture-interaction.ts` 接入无扰心率开启前的健康资料完善度拦截（未完善弹出「请先完善健康资料」且次按钮为「暂不开启」，开关保持关闭；关闭已开启的无扰服务不受拦截），并在功能页聚焦消费从 `ProfileHealth` 补全返回的待续接标记，自动进入既有「确认后台运行设置」知情说明弹窗。
- [x] 3.4 同步更新 `docs/development/frontend-development.md` 记录原生健康资料完善引导、检测前强制检查与续接行为。

## 4. 原生集成验证与 Pushy 热更新发布

- [x] 4.1 运行 `pnpm --filter @health-cv-app/native exec tsc --noEmit` 与单元测试，并在 Android 模拟器／Debug 环境按常规竖屏默认字号验证完整闭环：登录后首次引导弹窗、首页与功能页引导条显隐、首页／功能页／趋势页主动检测及无扰开启拦截、编辑页缺失高亮校验、补全保存后自动续接与返回栈正确性、常规编辑差量保存。
- [x] 4.2 确认全部改动不涉及原生代码与 `app.json`，运行 `pnpm --filter @health-cv-app/native run pushy:bundle` 生成最新本地 PPK 产物（禁止重编同版本 `1.0.6` Release APK 覆装真机）。
- [x] 4.3 向用户核对目标已归档原生基准 `1.0.6`（`pushyPackageId: 103321`）、热更新版本名与面向用户的更新说明，取得明确远端发布授权后执行 `pnpm --filter @health-cv-app/native run pushy:publish` 上传并绑定 PPK，核对发布成功回执。

## Workflow follow-up

- 发布验证完成后，按项目流程通过 `/openspec-archive-change` 归档 `native-health-profile-gate` 变更并同步主规格。
