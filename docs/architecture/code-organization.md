# 代码组织与模块边界

本文维护模块职责、依赖方向和源码归属；选型见[技术选型](technology-stack.md)，具体开发规则见[前端开发约定](../development/frontend-development.md)。CV 指心血管（cardiovascular）。

## 当前目录

```text
apps/native/
├── src/app/          # 启动、导航、认证、查询、偏好及原生能力组装
├── src/pages/        # home、features、history、user、measurement、dev 页面
├── src/shared/       # 已复用组件、图形和主题
├── assets/           # 品牌与操作图片
├── plugins/          # Expo 宿主配置插件
└── app.json          # CNG 应用配置
packages/
├── acquisition/      # Android 原生采集及 TypeScript 客户端
├── cloud-sync/       # Android 持久 RPPG 同步、原生认证、任务配置快照及后台执行
└── cloud-client/     # 普通渠道单次 HTTP 与文件接口
```

`packages/measurement` 不属于当前目录。接触式云端业务归 `apps/native/src/app/measurement`；产品 RPPG 的持久写链归 `cloud-sync`，应用负责当前轮观察、真实结果适配及健康查询失效；`app/rppg` 仍保留本地预览摘要。

使用 pnpm workspace；不预建 WeApp、中央 `contracts`、独立状态包、跨端 UI 包或没有使用方的公共模块。组件目录、`@/` 别名和样式组织遵守前端开发约定，不在此重复维护。

## 应用端：`apps/native`

### `src/app`：组装与应用状态

| 模块 | 职责 |
| --- | --- |
| `bootstrap.ts`、`runtime-config.ts`、`providers/` | 读取显式服务配置，组装云端客户端、原生认证投影、QueryClient、测量依赖、主题和反馈；缺配置时保留独立开发本地能力，产品云端测量不可启动。 |
| `navigation/`、`startup/` | 根栈、产品 Tab、开发子栈、静态开屏、两步引导、深链与相机离页守卫。 |
| `auth/`、`query/` | 认证恢复、刷新与退出；按认证代次隔离的资料、模型、任务及健康查询；健康区间的整段分页与失效，不存完整采样。 |
| `i18n/`、`preferences/`、`storage/` | 文案与格式化、小型非敏感偏好及 MMKV 存储引擎；注册引擎后再创建持久化 Store。当前产品固定简体中文。 |
| `acquisition.ts`、`sensors.ts`、`passive-capture.ts` | 原生客户端与低频状态组装，不缓存完整采样或接管原生生命周期。 |
| `measurement/`、`rppg/` | 入口及操作图片、身份／用途／显式场景门控、同轮采集后的创建／顺序上传／自动提交、可见任务观察和真实报告适配；本地 RPPG 摘要与有界脉搏仍独立，不据采集事实直接产生健康记录。 |

Android 令牌由 `cloud-sync` 的唯一原生会话 broker 通过 Keystore 加密内部记录保存，普通 Store 不保存密码或令牌；Expo SecureStore 只用于受控读取和清理升级前凭据。认证代次、单飞刷新、退出及安全交接见[认证会话](../development/native-auth-session.md)。

### `src/pages`：用户界面

- `home`：首页、开屏和引导；首页首次无缓存时读取受保护最新记录，提供下拉刷新，并通过新有效记录的查询键失效更新缓存，不因返回或聚焦自动重取；加载圈随原内容尺寸变化，失败后清空可见旧值。指标直接进入对应北京时间当日历史，不保留指标详情中转。`features`：按面部、指尖、指尖＋胸口提供入口，接触式统一门控。
- `measurement`：准备、声音确认、真实采集、云端阶段及报告。覆盖、IMU 准入、正式时钟和联合文件屏障仍归原生；页面不能按动画或倒计时推进业务成功。共用失败正文区分检测、获取及创建失败，报告和局部波形分别管理加载与失败，不提供失败详细报告或样例兜底。
- `user`：认证、权限和语言说明；`history`：真实完整健康区间、全区间趋势统计及原有记录／详情。首次读取和刷新共用页面加载，任一读取失败统一为页面失败及当前区间重新获取，不使用 Toast；旧完整缓存不在加载或失败时展示。不新增算法版本分组或说明，风险不生成趋势或均值。
- `dev`：主动 PPG、主动 RPPG、被动采集、传感器及反馈等工程操作入口，不代表正式产品结果。

页面负责组合、交互入口与展示；Hook 负责订阅、展示映射和局部状态。不在页面直接调用 Axios、读写采集文件或串联上传与云端处理，也不增加只有转发作用的 Hook／桥接层。

相机离页守卫等待在途命令、关闭和文件收尾；关闭失败时保留错误处理入口，不提前交接相机。被动服务离页只解除页面订阅，独立传感器切页也不因此停止；进入后台的边界由各原生运行时负责。

### `src/shared` 与宿主工程

实际跨功能复用的组件才提升到 `shared/components`；主题在 `shared/theme`，通用及业务图形在 `shared/graphics`。模块私有工具留在所属模块，不建立包罗文件、网络和设备的 `shared/services`。

Expo Prebuild / CNG 生成宿主工程。权限、应用标识和宿主定制维护在应用配置及 config plugin；采集主体源码留在功能包，不依赖生成目录里的孤立手工修改。

## 设备采集：`packages/acquisition`

| 公开能力 | 所有权与数据边界 | 详细说明 |
| --- | --- | --- |
| `AcquisitionClient` | 相机 PPG 的查询、冻结配置、预览、手动采集与双 CSV；指尖另有覆盖门控和有界展示脉搏；显式血压轮次具有覆盖／IMU联合准入、PPG＋ACC共同接收窗口及低频组合结果，无原始逐帧／IMU JS接口。 | [PPG 协议](../acquisition/android-ppg.md) |
| `RPPGClient` | 主动前摄预览与显式测量；低频状态／心率、有界标量波形及v2四份完整产物；保留旧v1三件套查询。 | [RPPG 协议](../acquisition/android-rppg.md) |
| `PassiveCaptureClient` | 服务启停、独立配置和解锁机会；查询被动 RPPG 结果与独立的旧视频。 | [被动采集](../acquisition/android-passive-capture.md) |
| `SensorClient` | 按类型独立控制、状态与 CSV 引用；不向 JS 发送样本。 | [传感器协议](../acquisition/android-sensors.md) |

### 原生实现归属

源码位于 `packages/acquisition/android`，Nitro Spec 位于 `src/native`；React 视图通过独立的 `acquisition/react` 入口提供，控制客户端不依赖 React 组件。

| 原生目录 | 职责 |
| --- | --- |
| `camera/`、`camera/ownership/` | 相机能力与配置、CameraX 帧源、帧代次和互斥租约。 |
| `pixels/` | 同帧只读像素借用及 YUV plane／stride 读取，不包含人脸或信号算法。 |
| `ppg/` | 网格统计、Camera2 元数据精确配对、相机会话与双 CSV 输出；`fingertip/`拥有单源覆盖门控及展示脉搏，`bloodpressure/`拥有双阶段轮次、组内协调与结果，`bloodpressure/imu/`拥有有界姿态／稳定／持续心震工程判定。 |
| `rppg/` | 模型、ROI、在线信号、会话、完整结果存储和有限实时展示。 |
| `passive/` | 前台服务、真实解锁触发、首帧周期门控与独立运行状态。 |
| `sensors/` | SensorManager 适配、按源所有权、观测与正式窗口分离、回调屏障及原始 CSV；为血压提供真实同源ACC与gyro观测，不接管血压准入决策。 |
| `pipeline/`、`storage/` | 按流／会话实例化的有界 DataHub、集中路径及拒覆盖文件操作；具体完整发布策略归各自产物存储。 |
| `bridge/` | Nitro 对象与各自控制器连接，不混合会话所有权。 |

主动与被动 RPPG 共用 `RPPGSession`、处理器和 `RPPGArtifactStore`，每次会话仍拥有独立配置、队列与输出。主动 runtime 管预览与显式测量；被动服务只绑定 `ImageAnalysis`，不预览、不录像、不订阅 JS 波形。升级前视频仅保留独立查询，不转成 RPPG 结果。

主动 PPG、主动 RPPG、被动 RPPG 通过 `CameraUseGuard` 拒绝抢占和相机并发；互斥不代表主动采集可以后台运行，也不承诺 OEM 允许后台相机。传感器默认按类型独立，某一源失败不级联停止其他源；唯一协调例外是用户显式发起的血压轮次，只取得并结束自己持有的相机、ACC与gyro，不抢占或停止组外来源。共同宿主进入后台可中断全部前台传感器。

### 高频数据与产物

相机帧、像素、关键点、完整信号、传感器样本和连续文件写入留在原生。JS 只持有控制结果、低频状态、错误和文件引用；主动 RPPG 与指尖的有限标量波形是明确的窄例外，不替代完整记录存储。指尖原始 PPG 与展示脉搏同源分流，不读取 CSV 冒充实时流；本轮展示历史归页面局部，离页释放，不新增波形文件。血压不生成展示波形，只提供可空姿态／稳定性／心震工程候选；未经人体校准的参数不意味着胸口接触或医学质量已被验证。

停止采集、释放资源和删除产物是不同操作。正常停止先完成在途处理、队列排空和文件发布；技术失败不得伪装为成功文件。页面不直接读写或删除会话文件，不因上传成功隐式清理。

PPG 与传感器产物列表仅保留当前进程完成引用；RPPG 与旧视频分别扫描其完整结果目录。路径、发布条件、时钟语义和失败规则以对应采集协议为准，不在架构文档复制字段表。血压共同半开窗口仅限定原生接收上下界，PPG／ACC保留各自原始时标，不构成硬件同步或精确曝光／事件对齐；各源独立完成文件，不引入跨源共享事务，也不用历史产物补全当前轮次。旧经验提示、指尖空间覆盖估计及医学质量是不同概念，覆盖百分比不表示精确物理面积或医学有效性。

## 云端通信：`packages/cloud-client`

该包拥有普通渠道认证、本人账号／资料、模型目录、任务、文件及最新／历史健康记录的 HTTP 合同；每个资源方法执行一个请求。DTO 由包根 `Req`、`Rsp` 命名空间导出，保留原始北京时间字符串、空值、采集属性和固定版本。

Axios 负责传输、超时、取消、封套解包和结构化错误；不刷新令牌、不重试、不轮询，不编排创建／上传／提交。下载返回 Blob 与响应头，不负责落盘、CSV 解析或绘图。详细合同见[云端请求接口](../development/cloud-client-api.md)，实际产物映射见[采集文件与云端任务对接](../development/acquisition-upload-protocol.md)。

应用认证状态、React Query、Nano Stores 和页面反馈不进入通信包；完整信号也不进入查询缓存。

## 原生持久同步：`packages/cloud-sync`

公开 TypeScript 入口提供配置、认证命令／快照、当前账号同步列表、恢复、终态核对、低频订阅及 `collectClientMetadata()`；元数据调用返回类型化对象或 `null`，不向调用方暴露桥内 JSON 字符串。Nitro 桥不拥有网络任务生命周期。Android `ContentProvider` 在 React 启动前注册 `RPPGDeliveries` 接收者，进程启动和恢复补扫具有可信本地上下文的正常四文件；旧产物及独立 Dev 会话不补归属。

| 原生实现 | 职责 |
| --- | --- |
| `SyncDatabase`、`SyncRecord` | 应用内部 SQLite，按服务／渠道／账号／session 唯一登记，保存路径、冻结时长、请求意图、固定版本、文件回执、首次提交前的客户端配置快照、持久领取及待核对标记；不保存令牌、文件正文、完整任务结果或健康缓存。 |
| `SyncWorkflow`、`SyncHttp` | 来源精确模型分页、创建前意图、流式单文件上传、四回执后提交；已知任务先查详情，创建未知不重建，409 先核对，提交后不后台轮询推理。 |
| `CloudSyncRuntime`、`CloudSyncService`、`CloudSyncWorker` | 唯一串行写链及领取，借用正在运行的采集服务实际 dataSync 用途，主动完成采用合法可见动作启动的短时宿主；普通联网 Worker 仅恢复，不重开相机。整链持有原生更新门控，执行有预算，取消、超时和结束释放宿主与唤醒锁。 |
| `auth/NativeSessionBroker`、`NativeCredentialStore` | 唯一凭据写入、认证代次、账号确认、401 单飞刷新与撤权；前台私有 HTTP 和后台上传共用权威。 |
| `metadata/ClientMetadataCollector` | 仅依赖 Application Context 读取白名单设备、系统、安装包、主屏与硬件配置；接触式经 Nitro 调用，RPPG 原生写链直接复用，不依赖 Activity 或 JS 存活。 |

采集只暴露本地交付、后台宿主租约及更新资格，不引用同步数据库、HTTP 或认证实现；同步模块只调用采集公开 Kotlin 入口。普通关闭无扰不取消已登记同步，退出先撤销资格再暂停原账号并关闭采集。已提交待核对项跨 JS 生命周期保留，应用查询真实终态后确认标记；事件只是加速。

客户端配置采集属于任务留档，不属于采样或 HTTP 传输。应用在组装处将同一采集能力注入接触式提交；RPPG 在首次提交前将对象或明确 `null` 与提交意图保存于原有 JSON payload，恢复时复用。完整快照不进入公开同步列表、原采集文件或健康查询缓存；`cloud-client` 只透传调用方提供的可选对象，`acquisition` 不读取这份配置。


## 测量业务与依赖方向

接触式应用层测量模块拥有每轮业务身份、回执和内存阶段，离页保持其原取消合同；RPPG 原生模块拥有持久写链，页面卸载不取消已经登记的正常产物。两者均绑定原认证归属及任务身份，退出和换号撤销本地旧代次操作，不宣称服务端任务取消。服务端详情和健康记录归 Query；原始 CSV 留在原生，报告样本仅在报告局部保留。

现行边界遵守：

- 应用组装层注入采集、认证、云端与查询能力；页面订阅并表达操作意图，不直接编排 HTTP。
- `acquisition` 不依赖 HTTP、认证或同步模块；`cloud-sync` 通过公开采集交付接线，`cloud-client` 保持单次请求边界。
- 包间只用公开入口，不从其他包 `src` 深层导入；类型跟随概念所有者，不建立中央类型仓库。
- 只因实际复用、发布或构建需求拆包，不按代码量提前拆 `domain/state/data/contracts`。

## 文档职责

[文档索引](../README.md)维护阅读入口；架构写职责，选型写决策，采集写协议，开发写操作和使用约定，产品写目标与开放条件。OpenSpec 保留规格与变更流程，不代替这些长期说明。历史验收记录不在本目录维护。
