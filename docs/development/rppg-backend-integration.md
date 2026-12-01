# RPPG 后端接入交接（临时）

本文供 health-service 实现主动及无扰 RPPG 接入时参考，后端完成接收后可删除。本文是待实现方案，不表示接口、算法、模型或测试环境已经具备这些能力；不修改现有前后端实现，不作为长期维护的第二份接口规范。

## 1. 已确认范围

- 主动面部检测与无扰采集统一要求登录，两种来源均接入后端。
- 每轮完整上传 `session.json`、`pulse.csv`、`hr.csv`、`beat.csv`，不缩减产物，也不额外生成结果摘要文件。四份文件后续均有用途，后端需要完整保存。
- 手机继续执行人脸定位、脉搏提取、窗口心率及逐搏计算。后端处理这些已有结果，从有效频谱窗口汇总本轮平均心率；不重新执行 RPPG 信号算法。
- 本次只发布心率指标，单位为 `beats_per_minute`。波形、逐搏和 RR 数据保留供后续使用，本次不增加相关产品展示或分析功能。
- 复用现有模型目录、创建任务、上传文件、提交、任务查询、文件下载和健康查询接口，不增加专用 RPPG 上传接口。
- 无扰每轮完成后自动上传；断网时保留待上传文件，网络恢复且原账号认证有效时继续同步。前端负责独立于页面的同步流程、账号归属、任务关联和进度持久化，后端负责支持相应契约。
- 创建任务的幂等问题由后端处理，不能只靠前端防重复点击。

## 2. 现有实现与改动边界

### 2.1 可以复用

路径均带 `/api/v1/{channel}` 前缀，继续使用普通渠道 Bearer 认证、账号及渠道隔离、JSON 响应封套和结构化错误。

| 能力 | 现有接口 |
| --- | --- |
| 模型目录 | `GET /models` |
| 创建草稿 | `POST /tasks` |
| 上传文件 | `POST /tasks/{taskId}/files`，multipart 字段仍为 `logicalName`、`file` |
| 最终提交 | `POST /tasks/{taskId}/submit` |
| 任务详情 | `GET /tasks/{taskId}` |
| 原始输入下载 | `GET /tasks/{taskId}/files/{fileId}/download` |
| 最新健康结果 | `GET /measurements/latest` |
| 指标历史 | `GET /measurements?metric=heartRate&from=...&to=...` |

现有上传逻辑根据任务固定算法检查 `required_inputs` 和 `input_extensions`。因此不需要新增上传端点，但必须先注册接收四文件的 RPPG 算法定义，不能将现有 `ppg` 输入契约直接用于这些文件。

### 2.2 需要扩展

- 算法注册、输入读取、结果校验、模型发布及渠道选择。
- 任务创建的幂等请求、存储约束与重放规则。
- 面部、主动／无扰采集属性的请求校验、内部类型、数据库约束和响应类型。
- 健康查询的合法算法来源映射。目前心率仅支持既有独立 PPG HR 及统一 PPG 场景的 HR 成员。
- 无有效频谱窗口的失败语义，以及 RPPG 质量信息的公开边界。

## 3. 主动与无扰算法创建建议

以下名称及版本为建议，后端确认后应更新正式对接文档，前端再按实际 `modelCode` 绑定。它们不是当前已注册标识，也不代表已经部署。

| 项目 | 主动面部 | 无扰 |
| --- | --- | --- |
| 建议算法标识 | `rppg.active.offline.hr.v1` | `rppg.passive.offline.hr.v1` |
| 建议模型编码 | `rppg.active.offline.hr` | `rppg.passive.offline.hr` |
| 建议初始发布版本 | `1.0.0` | `1.0.0` |
| 对应 `session.source` | `active` | `passive` |
| 必需输入 | `session`、`pulse`、`hr`、`beat` | 同左 |
| 输出指标 | `hr` / `number` / `beats_per_minute` | 同左 |
| 模型制品、健康资料 | 无额外要求 | 同左 |
| 参数 | `null` 或空对象，不开放客户端算法参数 | 同左 |

建议注册两个明确的算法定义，复用同一个四文件解析与汇总实现，仅在来源检查及契约身份上区分，避免复制算法处理逻辑。`isExample=false` 不代表医学认证或准确性保证。

创建顺序沿用现有管理能力：注册代码受控执行器，创建模型及版本，绑定既有或新建的 `hr` 指标定义，发布版本，再为目标渠道选择该版本。前端使用渠道目录返回的实际 `modelId`，不得硬编码示例 ID 或把版本号作为请求参数。

本次首先服务 `android-cn`；其他渠道是否发布由后端配置决定，不将尚无原生采集实现的平台视为已支持。

## 4. 四文件输入契约

新接入面向当前 `rppg-session-v2` 的完整四文件产物。旧 v1 三件套及旧视频不因本次接入自动补造、转换或上传。

| 建议 logicalName | 文件名 | 后缀 | 内容 |
| --- | --- | --- | --- |
| `session` | `session.json` | `.json` | 会话元信息、配置、来源及最终结论 |
| `pulse` | `pulse.csv` | `.csv` | 已定稿脉搏样本 |
| `hr` | `hr.csv` | `.csv` | 频谱心率窗口及有效性 |
| `beat` | `beat.csv` | `.csv` | 合格逐搏及 RR 序列 |

字段格式的现有来源为本项目 `docs/acquisition/android-rppg.md` 与 `packages/acquisition/src/native/RPPG.nitro.ts`。上传文件不重写列名、数值、片段或时标，不在 JS 中另建一份摘要替代它们。

### 4.1 session.json

主要字段包括：

- `schemaVersion`：当前为 `rppg-session-v2`。
- `algorithmVersion`：手机端算法实现版本，与后端任务固定算法标识分别保存，不相互覆盖。
- `sessionId`：本轮唯一标识。
- `source`：`active` 或 `passive`，须与所选算法匹配。
- `sensorTimeOriginNs`：传感器时间原点，十进制纳秒字符串。
- `startedAt`、`finishedAt`：UTC 墙钟时间，包含观察及收尾，不等于正式测量起止。
- `config`：冻结配置，包含配置版本、目标时长、窗口与质量规则等。
- `cameraSummary`：实际相机协商及观测摘要。
- `termination`、`signalStatus`：结束原因与最终信号结论，两者独立。
- `sampleCounts`：脉搏样本、评估窗口、有效及拒绝窗口数量。
- `segmentRanges`：已定稿脉搏片段范围。
- `complete`：必须为 `true`，表示元信息已定稿。

绝对纳秒不得先转为浮点数再参与比较或计算。手机端算法版本与冻结配置需要保留，不把不同配置下的 SNR 当成完全可比的分数。

### 4.2 CSV 表头与时间

```text
pulse.csv
segmentIndex,sampleIndex,timeMs,value

hr.csv
segmentIndex,windowStartNs,windowEndNs,heartRateBpm,valid,reason,spectralSnrDb

beat.csv
segmentIndex,previousPeakTimestampNs,peakTimestampNs,intervalNs,heartRateBpm
```

- `pulse.timeMs` 是相对 `sensorTimeOriginNs` 的毫秒，`value` 是任意单位幅值。
- `hr` 的窗口起止、`beat` 的峰与间隔均使用十进制纳秒整数。
- 不同片段不拼成连续采样，不插值、补点、补零或重采样。
- 无效频谱窗口的 `heartRateBpm` 留空；SNR 无法计算时可为空，不写 `NaN`、`Infinity` 或零心率。
- 没有合格逐搏时，`beat.csv` 只有表头是合法情况，不因此拒绝其他有效结果。
- 原生正常无信号或合法中断仍可能发布四份完整文件。文件完整不等于有有效心率，达到目标时长也不等于信号有效。

### 4.3 必要校验

仅覆盖正确保存结果所必需的检查，不增加医学质量阈值或重新执行手机算法：

1. 四个声明输入齐全、可读，JSON 与 CSV 结构及字段类型符合约定。
2. 元信息已完成，schema、来源及会话身份合法；创建幂等标识如使用会话 ID，需与元信息一致。
3. 片段和样本序号合法，有限数值不接受布尔值或数值文本冒充解析后的数值；CSV 按其固定格式解析。
4. 窗口起止顺序合法，窗口身份以 `segmentIndex + windowStartNs + windowEndNs` 确定。重复窗口应报告输入不一致，不通过重复计数改变均值。
5. `sampleCounts` 与文件中的实际记录数量一致；有效及拒绝窗口数与 `valid` 一致。`segmentRanges` 与脉搏文件实际范围一致。
6. `beat` 的峰先后和 RR 关系一致；逐搏文件不参与最终平均心率。

技术损坏不得伪装成正常无信号。输入无效使用受控失败信息，不回传内部路径、文件内容或异常堆栈。

## 5. 处理与结果保存

### 5.1 平均心率

仅取完整 `hr.csv` 中 `valid=true` 且具有合法有限心率的唯一窗口，计算：

```text
hr = 所有有效频谱窗口 heartRateBpm 之和 / 有效窗口数
```

- 每个有效窗口权重相同，与当前手机端定义一致。
- 不按窗口长度、SNR 或片段进行加权。
- 不将 `beat.csv`、最新逐搏值、波形幅度或其他会话数据加入均值。
- 不重新进行频谱分析，不放宽质量门槛，不重算或改写文件中的有效性标记。
- 保存原始精度，不舍入、截断或限幅；界面展示精度由前端负责。

建议成功权威载荷至少包含 `hr`、`sessionId`、`source`、`validWindowCount`、`algorithmVersion`、`configVersion`、`termination` 和 `signalStatus`。公开的精确字段结构由后端在正式对接文档中固定，不能直接套用现有独立 PPG HR 的结果校验器。

算法输出使用 `InferenceOutput.payload` 保存完整权威结果，`metrics={"hr": 平均心率}` 提供指标投影。现有执行成功事务负责保存 `Task.result_payload`、`SUCCEEDED` 状态及 `TaskMetric`，不新增另一套心率存储流程。

四份原始输入通过任务文件存储保留，并继续通过现有输入文件下载接口鉴权访问。无需为表示成功而复制四份文件到输出目录，或生成没有新增信息的处理后副本；后续实际生成新文件时再定义输出契约。

### 5.2 无有效心率与中断

- 没有有效频谱窗口，不生成 `hr=0`、旧值或其他占位心率，不创建健康指标投影。
- 四份输入仍应保留，便于后续使用和排查；失败不等于删除输入。
- 建议沿用现有“质量拒绝”失败类别表达正常无有效信号，但须先核对现有 `QualityRejectedError`、质量失败结构和公开 DTO 是否适合无百分制评分的 RPPG。必要时扩展受控原因，不编造评分或阈值。
- 有效窗口存在但会话提前停止时，是否仍发布这轮均值尚未单独确认。完整文件与 `valid_heart_rate` 不能被静默解释为“正常到时”；后端实施前需明确该规则。
- 只有逐搏、没有有效频谱窗口时，不将逐搏均值替代频谱均值。

### 5.3 健康记录查询

现有健康查询以任务权威 JSON 为依据，`TaskMetric` 投影本身不足以让新算法进入查询。因此需要同步扩展：

- `domain/measurements.py` 的合法心率来源定义，支持主动与无扰 RPPG 的结果路径。
- 如现有同指标映射假定只有一个成员算法，需要让返回的 `algorithmKey` 表达任务实际固定算法，不能将 RPPG 标成原始 PPG HR。
- 必要的持久查询映射、公开响应类型和结果有效性判断。

继续返回现有 `heartRate` 指标、`hr` 读数和 `beats_per_minute` 单位；记录身份继续使用 `<taskId>:heartRate`，保留任务固定模型、版本、渠道与账号归属。无有效心率或任务失败不覆盖此前有效的最新记录。

RPPG 没有现有 PPG 算法的百分制质量分，健康记录 `quality` 应保持 `null`，除非未来另有明确质量合同。不能把 SNR（dB）、有效窗口比例或固定默认值塞进 `score/threshold`。

## 6. 采集属性与时间边界

当前后端请求、内部结构、公开响应及数据库约束仅支持 `fingertip/fingertip_chest + active`。建议新增 `captureMethod=face`，并支持 `captureMode=active/passive`，同一次扩展应覆盖所有受影响层，不只放宽请求类型。

来源不能只靠客户端提交的字段断言：需要核对其与任务固定 RPPG 算法及 `session.source` 一致。旧接触式算法不因此自动开放被动来源。

当前 `measurement` 非空时要求实际 `durationMs`，但现有 RPPG 元信息没有独立保存实际正式测量时长。不得用目标时长、`finishedAt-startedAt`、脉搏文件跨度或观察耗时代替。后端需明确 RPPG 是否允许时长未知，或由前端另行补充原生实际正式时长；本文不擅自增加必填前端数据。

现有健康记录按服务端 `submittedAt` 归档。本文保持这一现有合同，不直接新增 `capturedAt` 或改写查询规则。断网后延迟提交会使记录归入提交当天，这与测量当天可能不同；是否改为测量时间归档属于待确认的跨端合同变更。

## 7. 创建任务幂等问题与修复建议

### 7.1 已定位问题

- 当前 `CreateTaskRequest` 仅接受 `modelId`，未知字段被拒绝。
- `create_task_draft()` 在渠道与选择记录锁定后，每次直接调用 `Task.objects.create(...)`。
- 现有锁负责渠道选择与固定版本一致性，不代表同一测量只创建一次。
- 如果首次创建已提交数据库但响应丢失，前端不知道 `taskId`；恢复网络后重发会得到另一个任务，可能最终形成重复健康记录。

该问题不能通过查询相似任务、前端防抖、内存标记或以相近时间匹配任务解决。

### 7.2 建议保留现有端点，扩展创建请求

建议增加可选 `idempotencyKey`；RPPG 客户端以本轮 `sessionId` 作为键值。以下仅为建议请求，当前接口尚不接受该字段：

```json
{
  "modelId": 7,
  "idempotencyKey": "<本轮 sessionId>"
}
```

`modelId` 使用渠道目录实际返回值。无键请求是否保留旧行为，建议按不破坏现有接触式调用方处理；前端 RPPG 同步必须始终使用稳定会话键，不能每次重试生成新键。

幂等身份建议为 `账号 + 渠道 + idempotencyKey`，而不是键值全局唯一，也不按请求时间或访问令牌生成身份。`modelId` 作为原请求语义进行比对，不放进唯一键来掩盖同键不同模型的冲突。

### 7.3 数据库与事务规则

1. 在持久层保存键及原请求所需语义，为非空键建立数据库唯一约束；现有无键任务不被错误合并。
2. 并发相同键必须依赖数据库约束及事务处理收敛到一条任务，不能仅用“先查再插”的应用判断保证唯一。
3. 相同账号、渠道、键、模型重放时，返回原任务及其当前状态，无论其处于草稿、已提交、运行还是终态；不重置、不重新执行，也不生成新任务。
4. 同键不同模型返回 `409 CONFLICT`，不默默改绑模型或创建第二条任务。
5. 已存在任务的重放应先识别既有绑定，再判断新建时的当前渠道选择。目录后来切换版本不能让同键重放绑定新版本；旧草稿如已被模型切换置为失败，仍返回该失败任务。
6. 首次新建仍沿用现有模型归属、渠道选择、发布状态及固定版本校验。没有既有幂等绑定时，不绕过新建权限。
7. 明确首次创建与重放的 HTTP 状态，建议分别为 `201`、`200`，响应均使用现有任务摘要封套。若采用该建议，需同步扩展 API 声明及 SDK 的成功状态处理合同。
8. 将键、任务绑定与任务创建放在同一个成功提交边界内，不能出现任务已创建但键未保存的可见状态。

后端具体字段、索引和事务实现应沿用现有持久化风格，不为此引入独立分布式锁或新的服务。

### 7.4 与文件上传及提交的关系

创建幂等仅保证找回同一任务，不意味着文件上传与提交自动幂等：

- 现有同逻辑名重传会新增文件记录并选择新记录，旧文件保留；不能宣称重复上传已实现去重。
- 上传响应丢失时，前端可在确认仍为原草稿后按既有契约重传同一文件；需要接受当前契约可能产生历史文件副本的事实。是否进一步做文件级幂等不是创建幂等修复的默认范围。
- 当前任务详情不返回已选输入集合。后台恢复如何确认四文件进度，需要以前端持久回执及既有重传语义为基础；如果后端决定扩展详情返回输入回执，须明确写进正式合同，不假定已有此能力。
- 已提交、运行或终态任务不再上传或重复提交；提交回执未知时查询原 `taskId`，不能创建替代任务。
- 客户端断开或退出不代表取消服务端任务，已有任务与文件仍受原账号及渠道鉴权。

## 8. 核心检查范围

以下是建议实现检查，不是已执行的验收记录：

- 主动、无扰分别完成四文件任务，均值只由各自有效频谱窗口计算，权威结果、投影及健康查询值一致。
- 无有效频谱窗口不生成心率记录；只有逐搏不冒充有效频谱心率；合法空逐搏文件不影响有效频谱结果。
- 文件缺失、损坏、计数不一致或来源不符不产生伪成功结果，原始输入仍按任务鉴权保存。
- 同会话响应丢失后重放及并发创建均只得到一个任务；不同账号／渠道互不串用，同键不同模型产生冲突。
- 模型切换后的同键重放保留原任务和固定版本，不新建替代任务。
- 四文件通过现有输入下载接口可读取；新 RPPG 心率可通过现有 latest／历史查询取得，不影响旧 PPG 记录。

## 9. 后端交付给前端的信息

后端完成后，在正式 `docs/frontend-integration.md` 和 OpenAPI 中给出：

1. 实际算法标识、模型编码、必需输入逻辑名、文件后缀及已配置渠道。
2. 精确成功结果、无有效心率及输入损坏失败结构，不冒用原始 PPG 的质量定义。
3. 面部及主动／无扰采集属性、实际时长未知时的提交方式。
4. 创建幂等字段、作用域、重放状态码及冲突规则。
5. 四文件上传、恢复、原始输入下载及任务状态读取约定。
6. 健康记录来源映射及既有时间口径；如有新时间规则，明确其跨端影响。

账号退出后的无扰停止、旧归属任务的后续同步、本地文件清理时点及中断会话是否入健康记录，尚未逐项确认；不应在后端实现时将建议默认为新的已确认产品需求。

## 10. 参考位置

前端仓库：

- `docs/acquisition/android-rppg.md`：四文件 schema、时间、有效性与发布边界。
- `docs/acquisition/android-passive-capture.md`：无扰生命周期及产物来源。
- `packages/acquisition/src/native/RPPG.nitro.ts`：JS 可见类型。
- `apps/native/src/app/rppg/rppgHeartRateSummary.ts`：现有唯一有效频谱窗口均值计算。
- `packages/cloud-client/src/apis/task.ts`：当前上传请求及任务接口。

后端仓库 `health-service`：

- `docs/frontend-integration.md`：当前正式接口、模型发布及健康记录合同。
- `packages/health-inference/src/health_inference/algorithms/__init__.py`：算法注册。
- `packages/health-inference/src/health_inference/types.py`：算法输入、输出与指标合同。
- `packages/health-inference/src/health_inference/algorithms/ppg_active_offline_hr_v1/`：独立 HR 的组装与结果模式；RPPG 不复用其信号处理及百分制质量规则。
- `packages/health-service/src/health_service/schemas/requests/tasks.py`：创建和提交请求。
- `packages/health-service/src/health_service/application/tasks.py`：上传、提交与算法输入校验。
- `packages/health-service/src/health_service/infrastructure/persistence/tasks.py`：任务创建和成功结果保存事务。
- `packages/health-service/src/health_service/models/tasks.py`：任务、输入文件及指标约束。
- `packages/health-service/src/health_service/domain/measurements.py`：健康指标与来源映射。
- `packages/health-service/src/health_service/infrastructure/persistence/measurements.py`：合法结果筛选及健康记录查询。
