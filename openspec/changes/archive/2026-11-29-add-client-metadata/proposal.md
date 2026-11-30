# Proposal

## Why

后端已支持在提交任务时保存独立的 `clientMetadata`，但当前接触式与 RPPG 提交链路均未采集和发送客户端配置，无法按机型、屏幕、系统和硬件能力排查任务差异。需要定义一份稳定、最小的字段白名单，并让前台和不依赖 JS 的原生后台同步使用同一采集实现。

## What Changes

- 为 Android 增加类型化的客户端环境采集工具，包含设备品牌与型号、系统版本、实际安装包版本、屏幕像素与密度、总内存、可用处理器数、ABI 和系统可提供的 SoC 信息。
- 定义带 `schemaVersion` 和 `collectedAt` 的对象结构；未知字段明确为 `null`，不上传整份系统信息，不收集设备或安装级唯一标识。
- 指尖／血压在首次提交前生成本轮快照，与原有 `measurement` 并列发送；面部／无扰从原生生成同结构快照，在提交前写入已有同步记录，恢复时复用。
- 保留现有认证、上传资格、文件、采集时长及不确定写入处理，不因元数据字段不可用阻断正常任务；SDK 继续只负责透传可选对象。
- 实现时更新现有开发文档中“不添加算法不需要的 clientMetadata”的限制，明确其用途为任务留档和设备配置分析。

## Capabilities

### New Capabilities

- `client-metadata`：Android 客户端环境快照的白名单、原生统一采集、缺失语义、任务提交及持久恢复行为。

### Modified Capabilities

无。现有 `cloud-api-access` 已支持可选 `clientMetadata`；本次不改变其请求接口或为 SDK 增加自动采集。接触式与 RPPG 的新增元数据行为由 `client-metadata` 规格统一约束。

## Impact

- 目标端仅为 `apps/native` 的 Android 应用；不修改 design-demo、iOS 或旧项目。
- 主要代码范围为 `packages/cloud-sync` 的原生采集器、Nitro／TS 公开入口、同步提交和持久记录，以及 `apps/native/src/app` 的依赖组装和接触式提交流程。
- 沿用现有 Android 系统 API、Nitro 和同步数据库 JSON 载荷，不新增设备信息依赖、数据库表、常驻服务或后端接口。
- 定向更新现有接触式和原生同步合同测试，并覆盖真实系统取值、不可用字段和恢复后快照不变的核心行为。
- 实现时同步 `docs/development/cloud-client-api.md`、`docs/development/acquisition-upload-protocol.md` 和 `docs/architecture/code-organization.md` 的相关约定；本提案阶段不修改这些文档。
- 不采集运行时帧率、处理耗时、剩余内存、电量或温度，不跑性能基准、不产生性能档位，不追踪热更新版本，不新增展示页面、普通用户查询接口或历史任务回填。
