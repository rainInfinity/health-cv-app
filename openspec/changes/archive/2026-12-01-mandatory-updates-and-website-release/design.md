# Design

## Context

当前 `apps/native` 通过 `react-native-update@10.63.0` 与自建 `UpdateCoordinator` 实现 Android PPK 热更新，并由 `FeedbackHost` 与 `UpdateDialog` 呈现可收起、可暂不更新、可稍后生效的更新弹窗；`runtime.ts` 显式忽略了 Pushy 返回的 `expired` 与 `downloadUrl`。同时，`docs/website-preview/` 仍为本地静态原型，下载区固定显示“尚未发布”，尚未配套纯静态打包和对接 `health-service` 管理接口的上传脚本。变更动机与业务范围见 [proposal.md](proposal.md)，行为契约见 [app-updates 规格](specs/app-updates/spec.md) 与 [website-release-distribution 规格](specs/website-release-distribution/spec.md)。

## Goals / Non-Goals

**Goals:**
- 用同一套 `UpdateCoordinator` + `UpdateDialog` 承载热更新（`hot`）与原生安装包更新（`native`），统一全量强制更新交互（无关闭、无暂不更新、下载中无退出按钮、其余阶段不更新则退出应用）。
- 在不新增 `REQUEST_INSTALL_PACKAGES` 权限的前提下，基于 Pushy 单次 `checkUpdate()` 识别 `expired: true` 与合法 `downloadUrl`，从同源 `/releases/android/latest.json` 读取版本与说明（失败静默降级），并经系统浏览器跳转官网下载。
- 保持启动检查断网／不可用时静默放行，不锁死离线用户；保持热更新既有原生重载互斥准入与无扰一次性交接逻辑不受破坏。
- 让 `docs/website-preview/` 通过同源 `/releases/android/latest.json` 动态渲染真实下载区（无清单时保持“尚未发布”兜底），并提供本地纯静态打包脚本与基于 `manager` Access Token 上传官网／Android 归档 APK 的脚本（兼容测试期 `http://<IP>:<端口>`）。
- 同步更新 `docs/design-demo/` 的统一更新弹窗示例及全部相关项目文档。

**Non-Goals:**
- 不实现应用内 `downloadAndInstallApk`、不申请 `REQUEST_INSTALL_PACKAGES` 权限，不改动 `apps/native/app.json` 原生配置。
- 不在本仓库修改 `health-service` 后端代码（后端接口已在独立规格中约定，由后端仓库另行 OpenSpec 提案实施）。
- 不实现本地脚本自动登录／刷新 `manager` JWT，管理 Token 由开发者从管理后台获取后填入本地未提交环境文件。
- 不引入多环境发布流水线、分片断点续传或生产级灰度策略。

## Decisions

### 1. 更新状态模型拆分为 `hot` 与 `native` 联合类型
- **决策**：将 `UpdateMetadata` 调整为带判别字段的 `AppUpdateInfo`：
  - `{ kind: 'hot'; hash: string; name: string; description: string }`
  - `{ kind: 'native'; downloadUrl: string; version: string | null; description: string }`
- **判定优先级**：`runtime.ts` 解析 `CheckResult` 时先检查 `result?.expired === true` 且 `downloadUrl` 为合法 `http:`／`https:` URL，命中即走 `native` 分支；否则仅在 `result?.update && result.hash` 时走 `hot` 分支。这与 `react-native-update` SDK 内部优先级一致，避免对已过期原生包继续拉取旧基准 PPK。
- **替代方案**：另建一套独立的原生包检查器与弹窗组件。否决原因：会破坏 `FeedbackHost` 单弹窗所有权、路由避让及「关于」页统一 `manualCheck()` 复用。

### 2. 原生包版本与说明从 `downloadUrl` 推导同源 `latest.json`
- **决策**：当 Pushy 返回 `expired: true` 与 `downloadUrl`（例如 `http://<IP>:<端口>/#download` 或 `https://<官网域名>/#download`）时，客户端直接通过 `new URL('/releases/android/latest.json', downloadUrl)` 构造清单地址，以 `cache: 'no-store'` 和 3 秒超时发起只读 `fetch`。若返回合法 `version` 与 `notes` 数组则写入 `AppUpdateInfo`；任意网络异常、超时、非 2xx 或字段缺失均静默回退为 `version: null, description: ''`，由 `UpdateDialog` 隐藏版本区并展示固定中文引导说明。
- **原因**：不引入额外的客户端环境变量，测试期 HTTP/IP 切换到正式 HTTPS 域名时只需修改 Pushy 后台的 `downloadUrl`，客户端零改动；3 秒上限避免界面先闪出降级文案再跳变，同时在官网不可达时也能快速展示强更弹窗。

### 3. 全量强制更新锁死关闭路径，保留核心重载准入
- **决策**：
  - `FeedbackHost`：当呈现 `updateModal` 时，`Modal.onRequestClose` 不再关闭弹窗，阻断 Android 系统返回键。
  - `UpdateDialog`：移除右上角 `CloseButton` 与外部遮罩关闭点击；移除「暂不更新」「收起」「稍后生效」「关闭」；`downloading`（含准备中）与 `reloading` 不渲染退出按钮；`available`（热更新／原生包）、`ready`、`error` 统一提供「退出应用」副按钮，调用 `BackHandler.exitApp()`。
  - `UpdateCoordinator`：移除面向用户的 `dismiss()` 与 `later()` 入口；保留 `presentation.ts` 路由避让（不抢占开屏与进行中检测页）以及热更新 `restart()` 的 JS + 原生互斥准入与无扰一次性交接；`native` 分支通过 `openDownload()` 调用 `Linking.openURL(downloadUrl)`，失败时在弹窗内设置安全错误提示且保持弹窗呈现。
  - 断网与未配置边界：`check()` 启动静默检查失败维持 `idle` 放行；`manualCheck()` 维持 `up-to-date`／`unavailable`／`error` 对应 Toast 反馈。

### 4. 官网同源动态加载与独立发布脚本拆分
- **决策**：
  - **官网前端（`docs/website-preview/`）**：在 `index.html` 的下载区为待动态替换节点加上稳定 `data-*` 锚点，默认 HTML 仍保持“尚未发布”兜底；`app.js` 页面加载时请求同源 `/releases/android/latest.json`（`cache: 'no-store'`），校验 `version` 与合法相对／HTTP(S) `apkUrl` 后切换为已发布视图（版本号、可读包大小、发布时间、更新说明列表及可点击下载链接），请求失败或 404 保持兜底不变。同步将本地预览 `server.mjs` 的 CSP `connect-src` 调整为 `'self'` 以便本机直接验证 404 兜底行为。
  - **本地构建与上传脚本（`scripts/release-deploy.mjs` + 根 `package.json` 快捷命令）**：
    - `website:build`：调用 `docs/website-preview/app-theme.mjs` 生成静态 `app-theme.css`，按白名单复制 HTML／CSS／JS、`assets/` 与 `apps/native/assets/` 中被引用的品牌图标到独立目录 `dist/website/site/`，并打包为 `dist/website/website.zip`（不依赖 `server.mjs`，不含源码）。
    - `website:deploy`：读取进程环境及未提交的根目录 `.env.deploy.local`（同步提供根 `.env.template`）中的 `DEPLOY_API_BASE_URL` 与 `DEPLOY_MANAGER_TOKEN`，以 `Authorization: Bearer` + `multipart/form-data` 上传 `website.zip` 至 `POST /api/v1/manager/website/deploy`。
    - `release:android:upload`：显式接收 `--apk`（必须指向已归档且已 `pushy:register` 的 `.apk`）、`--package-id`（正整数）、`--notes`（或 `--notes-file`），读取 `apps/native/app.json`（并允许显式 `--version`／`--version-code` 核对）与 `node:crypto` 计算 64 位小写 SHA-256，提交至 `POST /api/v1/manager/releases/android`；对 `401/403/409/422` 及网络错误明确输出中文原因并以非零状态码退出。
- **原因**：将构建官网、上传官网、上传 Android APK 拆为独立命令，既避免修改官网文案时重传 APK，也避免上传失败触发重复编译 APK 导致 Pushy 内容指纹漂移；部署环境变量放在根目录 `.env.deploy.local`，与 `apps/native/.env.production.local` 物理隔离，防止管理 Token 误进入 Expo 打包流程。

### 5. `docs/design-demo` 与项目文档同步
- **决策**：
  - `docs/design-demo/update-preview.js` 与 `update-preview.css` 同步为统一强制「更新弹窗」：全部状态启用 `confirmOnly: true`，移除关闭按钮与「暂不更新／收起／稍后生效」，下载中无按钮，其余状态副按钮为「退出应用」（演示回到 `#desktop`）；新增 `#update-native`（展示版本与更新说明）和 `#update-native-fallback`（隐藏版本区并展示固定引导），点击「前往官网下载」弹轻提示并保持强更弹窗不关闭。
  - 同步更新 `docs/design-demo/README.md`、`docs/design-demo/AGENTS.md`、`docs/development/frontend-development.md`、`docs/development/pushy-release.md` 与 `docs/website-preview/README.md`。

## Risks / Trade-offs

- **[全量强制更新下误操作锁死旧包]** → 严格固化原生包发布顺序：本地构建并归档 APK → `pushy:register` 取得 `packageId` → `release:android:upload` 上传官网并验证可下载 → 最后才在 Pushy 控制台将旧包标为 `expired`。
- **[HTTP 测试期传输管理 Token 与浏览器下载警告]** → 仅限未备案测试环境使用 `http://<IP>:<端口>`；管理 Token 仅存于未提交 `.env.deploy.local` 且支持随时失效重签；待域名备案并启用 HTTPS 后只需更新环境地址与 Pushy `downloadUrl`，零代码改动。
- **[`BackHandler.exitApp()` 在 Android 上不彻底杀进程]** → 用户从最近任务切回时，内存中的强更状态与弹窗仍保持呈现；若进程被系统回收后冷启，启动检查再次命中更新并弹出强更弹窗，均无法绕过。
- **[官网与 `health-service` 后端上线节奏不同步]** → 客户端与官网均内置降级兜底（无 `latest.json` 时官网保持“尚未发布”、App 退回固定引导文案），两侧可独立开发并平滑联调。

## Migration Plan

1. 在 `health-service` 仓库完成后端两个管理上传接口及同机 Nginx 静态目录配置。
2. 在本仓库实施 `docs/design-demo/` 强制更新弹窗示例并在端口 `4173` 验证。
3. 在本仓库实施 `apps/native/` 统一强制更新协调器、弹窗、文案与测试，并实施官网动态下载区、本地静态构建与上传脚本。
4. 同步更新项目开发与发布文档。
5. 首次通过官网发布新原生包时，严格按“归档 APK → `pushy:register` → `website:build`／`website:deploy` → `release:android:upload` 验证可下载 → Pushy 控制台配置固定 `downloadUrl` 并将旧包标为 `expired`”顺序执行。
