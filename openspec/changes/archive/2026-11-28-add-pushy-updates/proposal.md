# Proposal

## Why

当前心沐的界面、文案和 JavaScript 业务修复仍需重新分发 APK。接入旧项目已使用的 Pushy，使用户能够查看更新说明和真实下载进度，并在不打断检测、上传及无扰服务控制的前提下应用兼容的热更新。

## What Changes

- 仅为 `apps/native` Android Release 接入 Pushy 托管热更新，使用心沐独立应用配置，保留 Expo 57／RN 0.86 与 CNG 构建方式，不接入第二套 OTA 客户端。
- 启动后非阻塞检查更新；原生更新弹窗按 design-demo 已确认样式呈现居中状态图形、热更新版本、真实更新说明与下载进度，不显示安装包版本；下载完成后由用户选择“立即重启／稍后生效”。
- “稍后生效”只安排后续启动使用已准备好的更新，不在回前台或业务结束时自动重载。
- “立即重启”通过统一协调器检查真实采集、资源收尾和当前轮云端检测链（创建、上传、提交及等待结果）；忙碌时禁止重载，空闲后仍须用户再次明确点击。
- 无扰处于等待时允许更新协调器暂时关闭服务，等待资源释放，再重载 JS；原生进程内一次性交接原有开启意图，新 JS 就绪后重新启用并等待新的真实解锁。无扰正在观察、测量或收尾时不允许重启。
- 将既有“无扰不自动恢复”规则限定为普通启动、进程死亡和系统停止；本次明确热更新的同进程交接是唯一新增例外，不引入长期自动开启偏好。
- 补齐原生基准 APK 登记、热更新打包与绑定的本地发布命令和说明，并通过实际 Release 更新验证核心链路。
- 为适配本次 3 MiB 完整更新包上传限额，将六张运行时操作照片切换为同尺寸 WebP Q95，同步引用和生成说明；保留原始及既有 PNG 素材，不改变算法、音频、权限或原生接口。

## Capabilities

### New Capabilities

- `app-updates`：更新发现、说明与进度展示、用户选择、安全应用时机及原生基准发布边界。

### Modified Capabilities

- `android-passive-capture`：允许用户明确触发的同进程热更新恢复原有无扰开启意图；保留普通启动不自启、真实解锁触发及正在测量时不被更新打断的限制。

## Impact

- 应用：`apps/native/package.json`、根 Providers／启动组装、拟新增 `src/app/updates/` 与独立更新弹窗、中文文案、测量云端流程活动状态。
- 原生：`packages/acquisition` 的更新重载准入、无扰等待状态冻结及一次性交接接口；同步 Nitro 契约、绑定生成和调用方，不能仅禁用界面按钮。
- 构建：`apps/native/app.json`、必要 Expo config plugin、工作区依赖与锁文件。首次接入必须安装包含 SDK 和新原生接口的基准 APK；既有 APK 不能靠热更新自行获得此能力。
- 静态资源：`apps/native/assets/opN-card.webp`、`opN-guide.webp` 与 `src/app/measurement/operationPhotos.ts`；官网预览的既有 PNG 引用保持不变。
- 外部系统：使用 Pushy 独立应用标识和基准包登记，不修改健康后端接口。创建远端应用、上传或绑定真实发布均在实施时单独确认外部影响；发布凭据不进入仓库或客户端。
- 文档：实施时更新 `docs/development/android-development.md`、`docs/development/frontend-development.md`、`docs/development/native-graphics.md`、`docs/acquisition/android-passive-capture.md`，不写入验收记录。
- 不包含：iOS／design-demo、自建更新服务器、APK 应用内升级、强制更新、自动业务重试、长期服务恢复、CI 发布平台和原生算法热替换。
