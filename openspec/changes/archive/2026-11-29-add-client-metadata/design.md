# Design

## Context

动机见 `proposal.md`。本变更涉及原生采集、Nitro 边界、前台提交和持久同步，需在实现前统一字段口径和快照生命周期。

当前实现依据：

- `packages/cloud-client/src/types/dto/request.ts` 的提交 DTO 已接收可选 `Record<string, unknown> | null`，无需修改通用 HTTP 合同。
- `apps/native/src/app/measurement/cloudWorkflow.ts` 在同轮文件上传完成后提交 `measurement`，既有 `measurement-cloud-workflow.test.cjs` 直接断言完整请求对象。
- `packages/cloud-sync/android/.../SyncWorkflow.kt` 直接构造原生提交 JSON；`CloudSyncRuntime` 可在没有 JS 的情况下恢复写链，`SyncDatabase` 将同步记录保存在现有 `payload` JSON 中。
- `packages/cloud-sync/src/native/CloudSync.nitro.ts` 和 `HybridCloudSync.kt` 已具备窄异步 JSON 桥模式，可以复用，不需新建原生包。
- 旧项目 `nxhe-app-intl/src/common/device/index.ts` 整份序列化 Taro 系统信息；只参考字段用途，不迁移 Taro、工具类接口或整包上传方式。
- `docs/development/acquisition-upload-protocol.md` 当前明确不添加算法不需要的元数据；实现时需改成独立任务留档用途。现有 SDK 规格已经允许该对象，与本次新增能力不冲突。
- 进行中的 `integrate-active-passive-rppg` 提供原生提交与持久恢复基础。本变更基于工作区已有实现，不修改该变更的任务状态或产物。

## Goals / Non-Goals

**Goals:**

- 用一套 Android 原生实现保证两条提交路径字段、类型和单位一致。
- 以第一次尝试提交前的环境为快照语义，持久恢复不改变已经保存的对象。
- 元数据读取不增加测量准入、账号依赖或页面依赖；正常缺项不使任务失败。

**Non-Goals:**

- 不改变采集算法、文件内容或正式时钟，不采集每轮处理性能。
- 不识别唯一设备、不查询设备市场参数、不推断性能评分。
- 不建立通用设备服务框架，不将接触式任务迁入持久队列，不扩展现有写入重试规则。
- 不接入热更新版本。安装包版本只能定位原生包，不能区分同一 APK 下的不同 JS 更新，此限制在字段说明中明确保留。

## Decisions

### 1. 将工具限定在任务元数据职责内

在 `packages/cloud-sync/android/src/main/java/com/healthcvapp/cloudsync/metadata/` 增加 `ClientMetadataCollector`，只持有 Application Context，通过 Android 公共 API 读取配置并构造白名单对象。对象读取不访问认证 broker，不发网络请求、不注册监听、不申请危险权限。

通过现有 CloudSync Nitro 对象增加 `collectClientMetadata()`，桥内沿用 JSON 字符串传输，包公开入口将其还原为 `Promise<ClientMetadata | null>`。TS 使用显式对象类型而不是 `any`，类型与采集器归同一个包；业务调用方得到对象，不处理桥接 JSON。`ClientMetadata` 采用可直接传入 SDK `Record<string, unknown>` 的对象类型，SDK 不依赖 `cloud-sync` 类型。

接触式 workflow 通过应用组装注入采集函数，原生 RPPG workflow 通过构造依赖注入同一采集器，便于现有合同测试提供确定性配置。无需复制 TS 版采集器或一组重复查询系统的 `getBrand/getModel` 方法。

不选纯 TS 工具：无扰后台不能依赖 JS。暂不新增设备信息包：现有包已经拥有两条路径都需要的原生任务桥；本次仅增加任务留档能力，不将其扩展成通用硬件服务。也不把采集放入 `cloud-client`，避免 HTTP 请求产生隐式设备读取。

### 2. 固定 v1 字段、类型与来源

完整结构由固定分组组成，以下字段之外不扩展 `custom` 或整包透传。除 `schemaVersion/collectedAt/os.name` 外，下列字段均允许 `null`，分组本身始终存在。

| 路径 | 非空类型 | 来源与含义 |
| --- | --- | --- |
| `schemaVersion` | 整数，固定 1 | 客户端快照结构版本，不是应用或模型版本 |
| `collectedAt` | 字符串 | 快照生成时的 UTC ISO 8601 时间，不参与测量计时或健康归档 |
| `device.brand` | 字符串 | `Build.BRAND` |
| `device.manufacturer` | 字符串 | `Build.MANUFACTURER` |
| `device.model` | 字符串 | `Build.MODEL`，不额外推断市场名称 |
| `os.name` | 字符串，固定 `android` | 当前目标平台 |
| `os.version` | 字符串 | `Build.VERSION.RELEASE` |
| `os.apiLevel` | 整数 | `Build.VERSION.SDK_INT` |
| `app.version` | 字符串 | PackageManager 返回的实际安装包 `versionName` |
| `app.buildNumber` | 十进制字符串 | PackageInfo 的实际构建号，使用字符串避免跨桥整数精度问题 |
| `screen.widthPx` | 正整数 | 主屏当前 `Display.Mode` 的像素宽，自然方向口径 |
| `screen.heightPx` | 正整数 | 同一显示模式的像素高，不使用 Activity 窗口高度 |
| `screen.density` | 正数 | 主屏显示上下文的逻辑密度缩放，不是实际物理 DPI |
| `screen.densityDpi` | 正整数 | 同一主屏配置的逻辑密度 DPI |
| `hardware.totalMemoryBytes` | 正整数 | `ActivityManager.MemoryInfo.totalMem`，内核可访问总内存字节数 |
| `hardware.availableProcessorCount` | 正整数 | `Runtime.availableProcessors()`，当前进程可用处理器数，不宣称是物理核心总数 |
| `hardware.supportedAbis` | 字符串数组 | `Build.SUPPORTED_ABIS`，保留系统优先顺序；无可用项为 null |
| `hardware.socManufacturer` | 字符串 | API 31 及以上的 `Build.SOC_MANUFACTURER` |
| `hardware.socModel` | 字符串 | API 31 及以上的 `Build.SOC_MODEL` |

屏幕信息通过 DisplayManager 的主屏及其显示上下文读取；Display.Mode 自当前支持的 Android 版本即可使用，不借用可见 Activity，不把 RN 窗口尺寸、相机输入大小或 `xdpi/ydpi` 混入该结构。显示模式可能不同于厂商宣传的面板规格，密度也可能随系统设置变化，因此不计算英寸或额外派生 dp。

空白字符串与 Android 明确的 `unknown` 值规范化为 `null`；对于已规定为正数的字段，没有有效读数时同样为 `null`，不造默认配置。芯片字段只做 API 可用性分支，不读 `/proc`、不执行 shell、不联网补全。

品牌、型号、ABI 等进程内稳定配置可缓存；时间、屏幕和处理器可用数量在生成快照时读取。不建立周期刷新任务，不把对象写入 Query Cache 或普通页面状态。

### 3. 首次提交前冻结，不冒充采集现场

快照表示首次尝试提交时客户端的配置，不表示采样时的设备负载。无需为本需求修改 acquisition 的会话上下文、四文件或跨模块交付协议。

接触式在全部必需输入取得上传回执后、首次提交前读取一次，暂存于本轮写链局部。异步读取返回后重新检查当前轮次、认证代次、可见性及暂停状态，保持原有提交资格检查。取消后不得让迟到结果提交旧任务；原有 `request` 准入仍是最后一道检查。

原生 RPPG 在确认草稿可继续、四输入已有回执后，先检查该同步记录是否已有 `clientMetadata` 键：

- 没有键：采集一次，在已有数据库更新中保存对象或明确 `JSONObject.NULL`，并与 `submitting/intent=submit` 一起持久化，再发起提交。
- 已有键：直接使用记录中的对象或 null，不重新采集，不改写原 `collectedAt`。

使用“键不存在”和“已保存 null”区分尚未采集与已尝试但不可用，不增加另一个状态标志。请求正文必须从保存后的记录构造，不能先发送、后保存；持久化失败沿用既有写链失败处理，不绕过进度屏障。

快照不进入同步公开列表，不写入原四文件，不与账号资料合并。同步项仍按原账号、服务、渠道、session 唯一身份保存；恢复时先查原 taskId 的协议不变。

### 4. 正常缺项与整个调用不可用均不新增任务失败

采集器按字段组读取系统信息；不支持或系统读取失败的字段填 null，保留其他真实字段。不引入自动重试、权限申请或备用识别算法。

正常能够构造对象时，即使部分字段未知也发送带版本的对象；整份采集调用无法取得有效结果时，本轮使用 `clientMetadata=null`，RPPG 同样将此结果持久保存。TS 只在这段可选采集调用边界处理失败，不捕获、吞掉认证、文件、数据库或真正提交的错误，不将已取消轮次恢复执行。

这不是数据造假降级：后端已有可空元数据合同，null 明确表示未取得信息。SDK 的无请求体、独立 measurement 和调用方自定义元数据能力保持不变。

### 5. 白名单直接约束隐私与职责

采用本模块显式构造，不展开系统或第三方 SDK 返回的完整对象。不收集 Android ID、IMEI、序列号、广告 ID、安装 UUID、设备昵称、账号、位置、安装列表或凭据；不将完整元数据写入普通日志。

不加入电量、温度、剩余内存、CPU 负载、每轮帧率、处理耗时或性能等级。这些数据的时机与成本不同，而且当前用户只需要硬件配置。若以后确需采集会话统计，应以独立需求重新确认，不预留假数据、无消费字段或后台监听器。

### 6. 升级沿用现有 JSON 记录，不回填历史任务

`SyncDatabase` 的表结构与版本保持不变，只在既有 payload 中增加可选键。旧记录无需扫描迁移：仍为可提交草稿时按上述规则首次读取当前配置；已提交或终态只按既有查询协议继续，绝不重新提交来补字段。独立 Dev、无可信归属旧产物及中断产物不获得新的上传资格。

通用 SDK 请求 DTO 与后端接口不改变。新增 Nitro 方法需要重新生成绑定并发布新的 Android 安装包，不能只向旧 APK 发布调用该方法的 JS 热更新。

## Risks / Trade-offs

- [提交时环境与采集时环境不同] → 字段明确以 `collectedAt` 表达首次提交前快照，不宣称能解释采样时负载；恢复复用已经冻结的对象。
- [厂商不提供完整硬件字段] → 缺项为 null，不靠型号映射、额外权限或网络查询补造。
- [显示模式与用户看到的窗口大小不同] → 明确记录主屏显示模式及逻辑密度，排除窗口、相机和英寸解释。
- [同一 APK 可能运行不同热更新代码] → 本版 app 字段仅描述安装包，不承诺定位 JS 更新；不额外接入更新 SDK 元数据。
- [与进行中的 RPPG 实现共享文件] → 以实施时已有原生同步合同为基础，仅增加可选 payload 和提交字段，不改动原变更产物或重构写链。

## Migration Plan

1. 在现有 cloud-sync 包完成采集器、类型与 Nitro 方法，重新生成绑定；接入前台依赖与原生提交后，发布包含新方法的完整 Android 安装包。
2. 旧 payload 按缺键规则惰性补充，仅在原协议允许提交时生成；不修改已提交任务，不修改原始采集文件。
3. 验证核心路径后保留已有文件与同步进度。停止启用元数据时可停止附加可选字段；回退 JS 必须匹配当前原生接口，不通过清库、卸载或删除产物实现回退。
