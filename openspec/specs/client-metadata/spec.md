# client-metadata Specification

## Purpose

为 Android 产品检测任务提供一致、最小且可解释的客户端配置快照，用于按设备、系统、屏幕和硬件能力留档排查；前台接触式与原生后台 RPPG 提交共享同一数据口径，不将客户端配置误认为采集质量或实测性能。

## Requirements

### Requirement: 快照使用带版本的固定对象结构

系统 MUST 将成功采集的快照表示为 JSON 对象，包含 `schemaVersion=1`、UTC ISO 8601 格式的 `collectedAt` 及 `device/os/app/screen/hardware` 五个分组。分组字段 MUST 使用本规格定义的白名单；字段不可用 MUST 为 `null`，不得用空字符串、零或伪造值替代未知。`collectedAt` MUST 表示首次提交前读取客户端配置的时间，不代表采集时间或服务端提交时间。

#### Scenario: 取得客户端环境快照
- **WHEN** 应用为一轮待提交任务取得配置
- **THEN** 得到带结构版本、采集时间和固定分组的对象，而不是嵌套 JSON 字符串或整份系统信息

### Requirement: 设备系统与安装包字段使用实际系统信息

快照 MUST 提供 `device.brand/manufacturer/model`、`os.name/version/apiLevel` 和 `app.version/buildNumber`。设备与系统字符串 MUST 保留系统原始含义，`os.name` 固定为 `android`；`apiLevel` 为整数，`buildNumber` 为安装包构建号的十进制字符串。应用版本 MUST 来自实际安装包，不得用源码常量或待下载版本替代，不包含热更新版本追踪。

#### Scenario: 已安装版本不同于源码版本
- **WHEN** 设备上运行的安装包版本与工作区配置不同
- **THEN** 上传实际安装包的版本名称和构建号，不上传工作区版本作为设备事实

### Requirement: 屏幕字段区分显示模式和应用窗口

快照 MUST 提供 `screen.widthPx/heightPx/density/densityDpi`。像素宽高 MUST 按主屏当前显示模式及其自然方向记录，密度 MUST 来自主屏显示配置；这些字段不表示应用窗口尺寸、相机分辨率、英寸或真实物理 DPI。没有可用主屏信息时对应字段 MUST 为 `null`，不得借用历史页面布局冒充当前配置。

#### Scenario: 无可见页面时生成快照
- **WHEN** 无扰同步运行时没有可见 Activity 或 JS 页面
- **THEN** 仍可读取主屏配置，不要求页面先上报窗口尺寸

### Requirement: 硬件字段只表达可读取的配置能力

快照 MUST 提供 `hardware.totalMemoryBytes/availableProcessorCount/supportedAbis/socManufacturer/socModel`。内存 MUST 为内核可访问总内存字节数，处理器数量 MUST 为当前进程可用数量，ABI MUST 为系统支持的字符串数组；不得将它们表述为商品标注容量、物理核心总数或跑分。系统未提供 SoC 信息时 MUST 为 `null`。

#### Scenario: 系统不支持读取芯片型号
- **WHEN** 当前 Android 版本或设备没有提供 SoC 字段
- **THEN** 两个芯片字段按实际可用性保留值或 `null`，其余有效配置保留，不猜测芯片型号

### Requirement: 采集范围不包含唯一标识与运行时性能监测

系统 MUST 只收集本规格列出的客户端配置，不包含账号资料、密码、令牌、设备或安装级唯一标识、设备昵称、位置、安装列表。系统 MUST NOT 因元数据采集请求额外危险权限、运行基准测试或持续监听设备状态；不收集帧率、处理耗时、剩余内存、电量、温度或推断性能档位。

#### Scenario: 上传任务留档信息
- **WHEN** 任一产品检测提交客户端快照
- **THEN** 对象仅包含白名单配置和结构信息，不附带设备或安装标识及实测性能数据

### Requirement: 接触式提交使用本轮原生配置快照

指尖与血压流程 MUST 在原有正常文件上传完成、首次提交前，通过原生统一采集能力取得本轮快照，并与 `measurement` 并列发送 `clientMetadata`。快照 MUST 不改变认证归属、离页取消、文件集合、正式时长或提交不确定性处理。字段不可用 MUST 不阻断任务；整份采集能力不可用时 MUST 发送 `clientMetadata=null`，不重试采集或重放任务写入。

#### Scenario: 指尖或血压完整提交
- **WHEN** 当前轮次与认证仍有效且全部必需文件上传成功
- **THEN** 提交原有完整 measurement 和同轮元数据对象，重复完成事件不会生成第二次提交

#### Scenario: 元数据采集期间离页或换号
- **WHEN** 获取快照尚未返回时本轮被取消或认证代次发生变化
- **THEN** 迟到快照不触发提交，也不进入新轮次

#### Scenario: 元数据字段或能力不可用
- **WHEN** 某字段不支持读取或整份采集调用失败
- **THEN** 保留有效字段并将未知字段置空，或使用空值元数据，仍按原有资格提交真实 measurement

### Requirement: 原生 RPPG 提交冻结并复用持久快照

产品主动面部和无扰同步 MUST 无需 JS 存活即可调用同一原生采集能力。在首次提交请求前，系统 MUST 将快照对象或整份不可用的 `null` 结果保存到该轮现有同步记录，再并列发送 `measurement/clientMetadata`。恢复原草稿提交 MUST 复用已保存结果及其 `collectedAt`，不得重新读取新环境覆盖快照；该行为不改变原账号归属、四文件或恢复协议。

#### Scenario: 无扰在后台首次提交
- **WHEN** 正常四文件已上传且原账号允许继续同步，当前没有运行中的 JS 页面
- **THEN** 原生生成并持久保存快照后提交，face、passive 和真实 durationMs 保持原值

#### Scenario: 保存快照后恢复原草稿
- **WHEN** 首次提交前的快照已保存，执行中断后按原协议查询原任务仍为草稿
- **THEN** 使用原快照继续允许的提交，即使系统配置已经变化也不重采；已保存的 null 同样不会触发重采

### Requirement: 新增元数据不回填已提交任务或扩大同步资格

缺少元数据字段的既有可恢复同步项 MUST 仅在原协议允许首次或后续草稿提交时采集并保存当前配置，不得宣称是历史采集时配置。已提交或终态任务 MUST 不为补充元数据再次提交；独立 Dev 和原本无可信同步资格的产物 MUST 不因此创建或上传任务。普通 SDK 调用方 MUST 继续可省略元数据，不被自动采集。

#### Scenario: 升级后遇到旧同步记录
- **WHEN** 恢复一个缺少元数据的已知任务
- **THEN** 先按原协议查询；草稿允许继续时才补充本次配置，已提交及终态仅沿用原有查询流程，不补传
