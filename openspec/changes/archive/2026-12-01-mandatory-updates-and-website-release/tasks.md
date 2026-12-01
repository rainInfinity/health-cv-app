# Tasks

## 1. design-demo 统一强制更新弹窗与文档同步

- [x] 1.1 更新 `docs/design-demo/update-preview.js` 与 `docs/design-demo/update-preview.css`：将侧栏节点更名为「更新弹窗」，全部状态启用 `confirmOnly: true`（隐藏关闭按钮、禁用遮罩与 `Esc` 关闭），移除「暂不更新／收起／稍后生效／关闭」，下载及准备中不显示按钮，其余非重载阶段副按钮改为「退出应用」（演示回到 `#desktop`），并新增 `#update-native`（展示原生版本号与更新说明）及 `#update-native-fallback`（隐藏版本区并展示固定引导，点击「前往官网下载」提示并保持弹窗常驻）；完成后在端口 `4173` 启动预览，核对各衍生路由及「关于 → 检查更新」的排版与核心交互
- [x] 1.2 同步更新 `docs/design-demo/README.md` 与 `docs/design-demo/AGENTS.md` 中的更新弹窗路由说明、强制更新规则及原生包预览约束，核对引用路径与文案一致

## 2. Android 原生统一强制更新与原生包过期接入

- [x] 2.1 更新 `apps/native/src/app/updates/coordinator.ts` 与 `apps/native/src/app/updates/runtime.ts`：区分 `kind: 'hot' | 'native'` 更新模型，优先识别 Pushy `expired: true` 与合法 `http:`／`https:` `downloadUrl` 并以 3 秒超时拉取同源 `/releases/android/latest.json`（失败静默降级），提供原生包外部浏览器跳转与 `BackHandler.exitApp()` 退出入口，移除用户侧收起与稍后生效分支，保留启动检查断网静默放行及热更新重载准入互斥；通过 `pnpm --filter @health-cv-app/native run typecheck`
- [x] 2.2 更新 `apps/native/src/shared/components/FeedbackHost/FeedbackHost.tsx`、`apps/native/src/shared/components/UpdateDialog/UpdateDialog.tsx`、`apps/native/src/app/updates/AppUpdateRoot/AppUpdateRoot.tsx` 及 `apps/native/src/app/i18n/locales/zh-CN.json`（同步 `en-US.json` 键集合）：锁死系统返回／遮罩／关闭图标，对齐热更新与原生包各阶段展示与按钮规则（下载中无按钮、原生包无版本信息时隐藏版本区、跳转失败在弹窗内给安全错误提示），并核对 `AboutScreen` 手动检查的 Toast 与弹窗衔接；通过 `pnpm --filter @health-cv-app/native run typecheck`
- [x] 2.3 更新 `apps/native/tests/app-updates.test.cjs`，覆盖热更新强制流程（含忙碌态与重载准入）、原生包过期优先判定、`latest.json` 成功读取与失败降级、断网／未配置静默放行及手动检查反馈，执行 `pnpm --filter @health-cv-app/native run test` 全部通过
- [x] 2.4 同步更新 `docs/development/frontend-development.md` 与 `docs/development/pushy-release.md`，修订“允许暂不更新／收起／稍后生效／不展示安装包版本”等既有描述并补充官网与 Pushy 同源发布顺序，核对两份文档无冲突表述

## 3. 官网动态下载区、纯静态打包与上传脚本

- [x] 3.1 更新 `docs/website-preview/index.html`、`docs/website-preview/app.js`、`docs/website-preview/styles.css` 与 `docs/website-preview/server.mjs`（放行 `connect-src 'self'`）：页面加载请求同源 `/releases/android/latest.json`（`cache: 'no-store'`），存在有效清单时动态渲染真实版本、包体积、发布日期、更新说明与可点击下载按钮，404 或失败时保持「尚未发布」兜底；本地启动预览核对默认兜底态与样例清单渲染态均正常
- [x] 3.2 新增根级发布脚本（如 `scripts/release-deploy.mjs`）、根 `package.json` 命令（`website:build`、`website:deploy`、`release:android:upload`）与根 `.env.template`（`DEPLOY_API_BASE_URL`、`DEPLOY_MANAGER_TOKEN`，不含真实凭据且不带 `EXPO_PUBLIC_` 前缀）：实现官网纯静态导出与 `website.zip` 打包、管理 Token 上传官网包、以及校验同源归档 APK SHA-256 并上传至 `POST /api/v1/manager/releases/android`（支持测试期 `http://<IP>:<端口>`，对 `401/403/409/422/500` 与网络错误以非零退出并清晰提示）；运行 `website:build` 核对产物完整且 `website.zip` 满足后端归档校验（根目录直接包含 `index.html`，无 `__MACOSX/`、`.DS_Store`、`.` 路径段、符号链接及 15 种白名单外后缀），运行无凭据／非法参数检查验证失败路径报错清晰
- [x] 3.3 同步更新 `docs/website-preview/README.md`，补充 `latest.json` 动态下载区行为、静态构建命令、上传环境变量及与 Pushy 同源发布顺序说明，核对文档命令与实际脚本参数一致
- [x] 3.4 对接已运行的本机后端（`http://127.0.0.1:8000`）与静态托管容器（`http://127.0.0.1:8080`）完成发布联调：使用有效 `manager` Token 执行 `website:deploy` 上传 `website.zip`，访问 `http://127.0.0.1:8080/` 核对页面、`/app-theme.css`、`/brand-assets/*`、`/assets/*` 加载及无 `latest.json` 时的 404「尚未发布」兜底；对 `release:android:upload` 执行无写入失败路径联调（如无效 Token 返回 `401`、摘要不匹配返回 `422`）验证非零退出与中文提示，不写入一次性假 APK 以避免污染 `versionCode` 水位线
