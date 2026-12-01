# website-release-distribution Specification

## Purpose

为心沐官网提供基于同源版本清单的 Android 归档 APK 动态下载展示，并提供本地官网静态构建打包及基于管理令牌上传官网包与 Android 原生包的发布脚本，保证官网分发产物与 Pushy 登记基准严格一致。

## Requirements

### Requirement: 官网下载区动态加载同源版本清单并保留未发布兜底
官网页面加载时 MUST 请求同源 `/releases/android/latest.json`（禁用浏览器陈旧缓存）。当响应成功且包含合法 `version`、`apkUrl` 等必需字段时，下载区 MUST 自动切换为已发布状态，展示真实版本号、包体积、发布日期、更新说明列表及指向 `apkUrl` 的可点击下载入口。当 `/releases/android/latest.json` 不存在（404）、请求失败或数据不完整时，官网 MUST 保持「尚未发布」兜底展示，不渲染伪造版本号或失效下载链接。

#### Scenario: 存在有效版本清单
- **WHEN** 用户访问官网且同源 `/releases/android/latest.json` 返回有效的 `version`、`sizeBytes`、`releasedAt`、`apkUrl` 与 `notes`
- **THEN** 下载区隐藏“尚未发布”状态，展示对应版本号、可读包大小、发布时间与更新说明，并启用指向 `apkUrl` 的下载按钮

#### Scenario: 清单不存在或读取失败
- **WHEN** 官网尚未上传任何 Android 安装包（`latest.json` 返回 404）或网络请求失败
- **THEN** 下载区保持默认的“尚未发布”静态兜底内容，下载按钮保持禁用态

### Requirement: 本地脚本支持纯静态导出官网并通过管理令牌上传
仓库 MUST 提供本地官网构建与上传脚本：构建命令 MUST 将 `docs/website-preview/` 导出为独立纯静态目录并打包为 `website.zip`（包含静态生成的 `app-theme.css`、页面资源、截图及 `apps/native/assets/` 中引用的品牌资源），不依赖本地预览服务 `server.mjs`；上传命令 MUST 从本地未提交环境变量或进程环境读取后端地址（支持测试期 `http://<IP>:<端口>` 与正式 HTTPS 域名）与 `manager` Access Token，以 `Authorization: Bearer <token>` 调用 `POST /api/v1/manager/website/deploy` 上传 `website.zip`。环境变量说明 MUST 同步维护在 `.env.template` 中且不包含真实凭据，亦不得使用 `EXPO_PUBLIC_` 前缀。

#### Scenario: 本地导出并打包官网静态产物
- **WHEN** 开发者执行官网构建命令
- **THEN** 生成独立静态目录与 `website.zip`，根目录包含 `index.html`、`styles.css`、`app.js`、`app-theme.css`、`assets/` 与 `brand-assets/`，不携带无关源码文件

#### Scenario: 使用管理令牌上传官网包
- **WHEN** 开发者配置了后端地址与有效 `manager` Access Token 并执行官网上传命令
- **THEN** 脚本以 `multipart/form-data` 上传 `website.zip` 至 `POST /api/v1/manager/website/deploy`，成功时输出服务端返回的部署结果；遇到网络失败或 `401/403/422` 错误时以非零状态码退出并给出明确中文提示

### Requirement: 本地脚本支持校验并上传与 Pushy 同源的归档 Android APK
仓库 MUST 提供本地 Android 原生包上传脚本，接收已归档且已完成 `pushy:register` 登记的同一份 `.apk` 文件、真实 `packageId` 及更新说明，自动校验文件存在性与 `.apk` 扩展名、解析或核对 `version` 与 `versionCode`、计算 64 位小写 SHA-256，并以 `Authorization: Bearer <manager_access_token>` 通过 `multipart/form-data` 调用 `POST /api/v1/manager/releases/android`。后端拒绝重复或回退版本（`409 CONFLICT`）、令牌失效（`401 INVALID_TOKEN`）、校验失败（`422 INVALID_INPUT`）或网络不可达时，脚本 MUST 中止并以非零状态码返回清晰原因，不伪装成功。

#### Scenario: 上传已归档并登记 Pushy 的 Android APK
- **WHEN** 开发者传入归档 APK 路径、真实 `packageId` 与更新说明并执行上传命令
- **THEN** 脚本计算真实 SHA-256 并连同 `file`、`version`、`versionCode`、`sha256`、`packageId`、`notes` 提交至后端发布接口，成功后输出服务端返回的 `releaseId`、`apkUrl` 与发布信息

#### Scenario: 重复版本或管理令牌过期
- **WHEN** 后端返回 `409 CONFLICT`（同版本禁止覆盖）或 `401 INVALID_TOKEN`（管理令牌过期）
- **THEN** 脚本以非零退出码终止，分别明确提示版本号冲突禁止覆盖或需从管理后台重新获取管理令牌
