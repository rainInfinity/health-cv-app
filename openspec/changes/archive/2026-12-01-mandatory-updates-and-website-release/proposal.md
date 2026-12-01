# Proposal

## Why

当前 Android 应用仅处理 Pushy 兼容基准的 PPK 热更新，忽略原生包过期（`expired`）与 `downloadUrl`，导致已安装旧原生包无法在应用内被引导升级到新 APK；同时产品需要将更新策略统一为“发现更新即强制升级、不更新则退出应用”，并将官网与 Android 归档 APK 发布收口到同一套后端托管链路，保证官网分发包与 Pushy 登记基准严格一致。

## What Changes

- **Android 原生应用（`apps/native`）**：
  - **BREAKING**：将热更新与原生安装包更新统一为全量强制更新弹窗，移除“暂不更新”、下载中“收起”、就绪后“稍后生效”、右上角关闭、遮罩关闭及系统返回关闭；非下载／非重载阶段副按钮统一改为「退出应用」（`BackHandler.exitApp()`），下载中不展示退出按钮。
  - 在既有单次 Pushy `checkUpdate()` 流程中新增原生包过期分支（优先于旧基准热更新）：当服务端返回 `expired: true` 与合法 `http:`／`https:` `downloadUrl` 时，推导并请求同源 `/releases/android/latest.json` 读取新原生版本号与更新说明（超时或失败静默降级为固定引导文案），主操作通过系统浏览器打开 `downloadUrl`，不新增 `REQUEST_INSTALL_PACKAGES` 权限。
  - 明确断网／检查失败边界：启动静默检查失败、网络不可达或 Pushy 未配置时静默放行，不拦截进入应用；「关于」页手动检查仍沿用既有 Toast 反馈，并在确认存在热更新或原生包更新时弹出统一强制更新弹窗。
- **官网动态下载区与本地发布脚本（`docs/website-preview` 与仓库脚本）**：
  - 官网下载区接入同源 `/releases/android/latest.json`，存在有效发布信息时动态渲染版本号、包体积、发布日期、更新说明与真实 APK 下载链接；文件缺失或请求失败时保持当前“尚未发布”兜底状态。
  - 新增本地构建与上传脚本：支持将 `docs/website-preview/` 静态导出打包为 `website.zip`，并使用后端 `manager` Access Token 调用 `health-service` 管理端接口分别上传官网静态包与已归档、已登记 Pushy 的同一份 Android APK（附 `version`、`versionCode`、`sha256`、`packageId`、`notes`），兼容测试期 `http://<IP>:<端口>`。
  - 新增根级环境变量模板 `.env.template`（说明部署接口地址与管理 Token，不提交真实 Token，且不进入 Expo 客户端环境）。
- **设计稿同步（`docs/design-demo`）**：
  - 将「热更新弹窗」示例同步升级为统一的「更新弹窗」强制更新示例：移除关闭按钮、遮罩／`Esc` 关闭与「暂不更新／收起／稍后生效」，下载中不显示退出按钮，其余状态副按钮改为「退出应用」（演示回到 `#desktop` 桌面页），并新增原生安装包更新（`#update-native`）与默认引导降级（`#update-native-fallback`）两个衍生状态预览。
- **项目文档同步**：
  - 同步更新 `docs/development/frontend-development.md`、`docs/development/pushy-release.md`、`docs/website-preview/README.md`、`docs/design-demo/README.md` 与 `docs/design-demo/AGENTS.md`，使文档与统一强制更新、原生包升级及官网发布流程保持一致。

## Capabilities

### New Capabilities
- `website-release-distribution`: 官网动态下载区读取同源 `latest.json`（含未发布兜底）、官网纯静态构建打包，以及基于 `manager` Token 对接后端上传官网包与 Android 归档 APK 的本地发布工具链。

### Modified Capabilities
- `app-updates`: 将热更新弹窗扩展为热更新与原生安装包统一的强制更新弹窗（移除暂不更新、收起与稍后生效，改为退出应用），新增 Pushy `expired` 识别、官网 `latest.json` 读取与降级文案，并明确保留启动检查不可用／断网静默放行边界。

## Impact

- **受影响代码与资源**：
  - `apps/native/src/app/updates/`（`runtime.ts`、`coordinator.ts`、`AppUpdateRoot/`）、`apps/native/src/shared/components/FeedbackHost/`、`apps/native/src/shared/components/UpdateDialog/`、`apps/native/src/app/i18n/locales/`、`apps/native/src/pages/user/AboutScreen/` 及 `apps/native/tests/app-updates.test.cjs`
  - `docs/website-preview/`（`index.html`、`app.js`、`styles.css`、`README.md`）、根目录发布脚本与 `.env.template`
  - `docs/design-demo/`（`update-preview.js`、`update-preview.css`、`README.md`、`AGENTS.md`）
  - `docs/development/frontend-development.md`、`docs/development/pushy-release.md`
- **跨仓库依赖**：
  - 官网包与 Android APK 上传接口由 `health-service` 后端仓库独立提案并实现（`POST /api/v1/manager/website/deploy`、`POST /api/v1/manager/releases/android`），本变更中的上传脚本按约定契约对接，不直接修改 `health-service` 代码。
- **原生工程边界**：
  - 原生包升级走外部浏览器打开 `downloadUrl`，不改动 `apps/native/app.json` 权限，不引入 `REQUEST_INSTALL_PACKAGES`，纯 JS 改动可通过 PPK 下发到已接入 Pushy 的原生基准。
