# 普通渠道云端请求接口

## 配置与请求边界

应用端通过 `createCloudClient` 显式创建服务作用域，不使用模块级单例。`baseUrl` 必须是 HTTP(S) 服务根地址（可包含部署前缀），不含 `/api/v1`；客户端内部追加 `/api/v1/{channel}`，调用方不再拼 API 版本或渠道段。`channel` 由运行配置显式提供，不从语言、时区或设备型号推断，也不能使用管理端 `manager`。

```ts
const client = createCloudClient({
  baseUrl: runtimeConfig.serviceRoot,
  channel: runtimeConfig.channel,
  getAccessToken: readCurrentAccessToken,
});
```

`getAccessToken` 是 SDK 的同步凭据来源；Android 应用由原生 broker 为每次受保护调用取得私有 `CloudRequestOptions.accessToken`，该值优先于回调，避免并发轮换时将请求与错误凭据版本配对。注册、登录、刷新和登出不附带 Access Token。密码与令牌只通过对应请求体或 `Authorization: Bearer` 发送，不放入 URL、普通状态或缓存。SDK 单次方法不自动刷新、重发、重试、轮询或串联任务；Android 会话和单飞刷新权威位于 `packages/cloud-sync`，`app/auth` 只投影公开状态。

每个方法可单独传入 `signal` 和 `timeoutMs`。请求失败以 `CloudClientError` reject，`kind` 为 `api`、`network`、`timeout`、`cancelled` 或 `protocol`；HTTP 状态与后端业务 `code` 分开保留，可取得的 `requestId` 和 `Retry-After` 也会保留。错误对象不携带 Axios 配置、原始响应或请求载荷。

## 普通渠道 JSON 接口

下表路径相对于客户端内部构造的 `/api/v1/{channel}` 前缀。JSON 成功响应必须包含 `code: "OK"` 和 `data`；SDK 只返回 `data`，合法的 `data: null` 保持为 `null`。SDK 校验 HTTP 状态、JSON 语法和响应封套，不校验或改写业务 DTO 字段。

请求/响应 DTO 集中定义在包内 `types/dto/request.ts` 和 `types/dto/response.ts`，由包根的 `Req`、`Rsp` 命名空间导出，例如 `Req.Tasks.SubmitTaskRequest`、`Req.Measurements.MeasurementListParams` 与 `Rsp.Measurements.MeasurementRecord`。包根同时公开 `CloudClient`、`MeasurementsApi` 等接口类型。DTO 提供 TypeScript 编译期类型，不执行业务字段运行时校验。

| SDK 方法 | 请求 | 认证 | 请求与返回语义 |
| --- | --- | --- | --- |
| `auth.register` | `POST /auth/register` | 无 Access | 接收用户名和密码，返回公开账号；不自动登录。 |
| `auth.login` | `POST /auth/login` | 无 Access | 接收用户名和密码，返回当前渠道的 Access/Refresh Token 对。 |
| `auth.refresh` | `POST /auth/refresh` | 无 Access | 请求体为 `{ refreshToken }`，显式返回轮换后的 Token 对。 |
| `auth.logout` | `POST /auth/logout` | 无 Access | 请求体为 `{ refreshToken }`；成功的 `data: null` 仍表示成功。 |
| `users.getMe` | `GET /users/me` | Bearer | 返回当前账号公开标识。 |
| `users.getProfile` | `GET /users/me/profile` | Bearer | 返回本人资料，不把十进制字符串或时间改成数值或 `Date`。 |
| `users.updateProfile` | `PATCH /users/me/profile` | Bearer | 只发送显式提供的白名单字段，并使用服务端完整资料响应。 |
| `models.list` | `GET /models` | Bearer | 返回当前普通渠道可用模型分页。 |
| `tasks.create` | `POST /tasks` | Bearer | 请求体只含 `{ modelId }`；返回固定模型版本的草稿摘要。 |
| `tasks.list` | `GET /tasks` | Bearer | 返回当前账号任务摘要分页。 |
| `tasks.getById` | `GET /tasks/{task_id}` | Bearer | 返回任务详情及可空 `measurement`；`FAILED` 是成功取得的业务状态，不是请求异常。 |
| `tasks.submit` | `POST /tasks/{task_id}/submit` | Bearer | 可不传请求体；也可独立提供采集属性、客户端元数据；返回不含 `measurement` 的任务摘要。 |
| `measurements.latest` | `GET /measurements/latest` | Bearer | 返回固定五键，各为最新有效记录或 `null`，不填默认读数。 |
| `measurements.list` | `GET /measurements` | Bearer | 必填 `metric/from/to`，可选 `offset/limit`；只返回一页 `items/total/offset/limit`。 |

Android 应用提交请求示例（配置值仅为示例，实际由原生读取）：

```json
{
  "measurement": {
    "captureMethod": "fingertip",
    "captureMode": "active",
    "durationMs": 30001
  },
  "clientMetadata": {
    "schemaVersion": 1,
    "collectedAt": "2026-11-29T03:40:00Z",
    "device": {
      "brand": "google",
      "manufacturer": "Google",
      "model": "Pixel 9"
    },
    "os": {
      "name": "android",
      "version": "16",
      "apiLevel": 36
    },
    "app": {
      "version": "1.0.2",
      "buildNumber": "3"
    },
    "screen": {
      "widthPx": 1080,
      "heightPx": 2424,
      "density": 2.75,
      "densityDpi": 440
    },
    "hardware": {
      "totalMemoryBytes": 11274289152,
      "availableProcessorCount": 8,
      "supportedAbis": ["arm64-v8a"],
      "socManufacturer": null,
      "socModel": null
    }
  }
}
```

提交接口兼容不传请求体。省略整个请求体、发送 `{}` 或将 `clientMetadata` 设为 `null`，均表示未提供元数据；`clientMetadata: {}` 是有效的空对象。`clientMetadata` 必须是 JSON 对象或 `null`，其他类型会被拒绝。服务端将其作为独立任务快照保存，不返回给普通用户查询；它是客户端自报信息，不证明设备身份。不要提交密码、令牌或其他敏感信息。SDK 调用形式为 `tasks.submit(taskId, request?, options?)`。

`measurement` 与 `clientMetadata` 独立，可以省略或传 `null` 表示未知；非空 `measurement` 对象必须完整提供三项。接触式为 `fingertip | fingertip_chest`、`active` 和实际正整数 `durationMs`；面部为 `face`、`active | passive`，正式时长允许 0。未进入正式测量的正常观察超时明确发送 0，不当作缺失。应用使用原生首次逻辑停止时冻结的实际整数毫秒，不以目标时长代替；SDK 不添加默认值、转换数值或新增身份／版本覆盖字段，调用方应提供 JS 可精确表达的整数。

### Android 应用的客户端配置快照

`packages/cloud-sync` 公开 `ClientMetadata` 与 `collectClientMetadata(): Promise<ClientMetadata | null>`。指尖／血压在必需文件上传完成、首次提交前读取一次；面部／无扰从同一原生采集器直接读取，不要求 JS 或可见 Activity。`collectedAt` 是这次配置读取的 UTC ISO 8601 时间，不是测量或服务端提交时间。RPPG 在请求前将对象或明确 `null` 与提交意图保存到已有同步记录，恢复原草稿复用已保存值；缺键旧记录仅在仍允许提交时惰性读取，不补传已提交或终态任务。

| 字段 | 非空类型与含义 |
| --- | --- |
| `schemaVersion`、`collectedAt` | 固定整数 `1`、UTC ISO 8601 字符串。 |
| `device.brand/manufacturer/model` | 系统原始字符串，不推断市场名称。 |
| `os.name/version/apiLevel` | 固定 `android`、系统版本字符串、整数 API 等级。 |
| `app.version/buildNumber` | 实际安装包版本名称、十进制字符串构建号；不取源码常量、待下载版本或热更新版本。 |
| `screen.widthPx/heightPx` | 主屏当前显示模式、自然方向的正整数像素，不是应用窗口或相机尺寸。 |
| `screen.density/densityDpi` | 主屏配置的正数逻辑密度、正整数逻辑 DPI，不是物理 DPI 或英寸。 |
| `hardware.totalMemoryBytes` | 内核可访问总内存的正整数字节数，不是剩余内存或商品标注容量。 |
| `hardware.availableProcessorCount` | 当前进程可用处理器正整数数量，不等于物理核心总数。 |
| `hardware.supportedAbis` | 保留系统优先顺序的字符串数组，无可用项为 `null`。 |
| `hardware.socManufacturer/socModel` | API 31 及以上系统提供的芯片字符串；不支持或未知为 `null`。 |

五个分组始终存在；除 `schemaVersion/collectedAt/os.name` 外，字段未知或读取失败均为 `null`，空白及系统 `unknown` 不冒充有效配置。整份调用不可用则发送 `clientMetadata=null`，不阻断有效测量，也不重试采集。读取期间取消、换号或暂停后不得用迟到配置继续旧轮提交。

快照只用于任务留档，不是算法必需输入、设备身份或实测性能证据；不包含唯一标识、账号、凭据、位置、设备昵称、安装列表、帧率、剩余内存、电量或温度，不申请额外危险权限。后端不向普通查询返回完整元数据，普通任务查询成功也不证明后端保存了哪些元数据。通用 SDK 仍可省略该字段或传自定义 JSON 对象，不自动采集或依赖 `cloud-sync`；新增 Nitro 方法须随完整 Android 安装包发布，不能只对旧包下发 JS。

详情的 `measurement` 为已冻结三项或 `null`；草稿和缺少采集属性的旧任务保留 `null`。任务摘要、列表和提交响应不含该字段，不从模型或算法补造采集属性。`result` 仍为原始 `Record<string, unknown>` 或 `null`，不在 SDK 内解析场景成员、推断指标或改写键名。

任务详情的 `qualityFailure` 仅表示算法质量拒绝：`LOW_SCORE` 携带 `{ score, threshold }`，`NO_VALID_SIGNAL` 的 `details` 为 `null`。成功任务、普通失败，以及没有有效历史质量明细的任务均为 `null`；任务摘要和列表项不包含 `qualityFailure`。`FAILED` 仍是正常取得的业务状态，不代表 HTTP 或请求失败。

## 最新健康结果与指标历史

```ts
import type { Req, Rsp } from '@health-cv-app/cloud-client';

const latest: Rsp.Measurements.LatestMeasurements =
  await client.measurements.latest({ signal });
const query: Req.Measurements.MeasurementListParams = {
  metric: 'heartRate',
  from: '2026-11-01',
  to: '2026-11-22',
  offset: 0,
  limit: 100,
};
const page: Rsp.Measurements.MeasurementPage =
  await client.measurements.list(query, { signal, timeoutMs: 10000 });
```

`Rsp.Measurements.Metric` 为 `bloodPressure | heartRate | respirationRate | oxygenSaturation | diabetesRisk`；最新接口始终返回同名五键，每项独立取当前账号、当前渠道的最新有效记录或 `null`。失败任务、失败成员、`ALL_FAILED`、示例和未知算法不生成记录；某指标无新有效值时，服务端可保留此前有效值。完整报告通过记录的 `taskId` 继续查询任务与下载输出。

每条 `Rsp.Measurements.MeasurementRecord` 保留以下后端字段，不转换时间、补默认来源或解释医学等级：

| 字段 | 类型与语义 |
| --- | --- |
| `recordId` | 稳定字符串 `<taskId>:<metric>`；同任务不同指标分别标识。 |
| `taskId`、`metric` | 关联任务主键与上述五种指标之一。 |
| `submittedAt` | 服务端冻结提交时刻的北京时间原字符串，如 `2026-11-22 08:30:00`；不是采集开始、创建或完成时刻，不新增 `capturedAt`。 |
| `captureMethod` | `fingertip`、`fingertip_chest`、`face` 或 `null`；旧任务未知保持 `null`。 |
| `captureMode` | `active`、`passive` 或 `null`；无扰只用于面部来源。 |
| `durationMs` | 实际毫秒数或 `null`；不补目标时长。 |
| `readings` | `{ code: string, value: number, unit: string }[]`；不舍入、限幅、换单位或改名。 |
| `quality` | `{ score: number, threshold: number }` 或 `null`，只保留实际合法质量。 |
| `riskLevel` | 风险原始 `0`、`1`、`2` 编码，其余指标为 `null`，不重算档位。 |
| `modelId`、`versionId`、`version` | 任务固定模型、版本主键及原版本字符串；场景记录保留场景版本，不跟随当前渠道选择变化。 |
| `algorithmKey` | 实际成功成员或独立算法标识，不等于场景模型版本。 |

血压读数为同任务的 `sbp/dbp`（`mmHg`）；心率为 `hr`（`beats_per_minute`），呼吸率为 `br`（`breaths_per_minute`），血氧为 `spo2`（`percent`），风险为 `diabetes_probability`（`ratio`）。风险概率保留原值，不转换成血糖或临床患病概率。

历史的 `from/to` 是严格北京时间 `YYYY-MM-DD`，包含首尾日，按 `submittedAt` 筛选。分页缺省交由服务端使用 `offset=0/limit=20`，`limit` 为 1–100；SDK 原样发送显式筛选，不纠正日期或分页。非法日期、反向区间、未知指标及越界分页的 `422 / INVALID_INPUT` 按现有 `CloudClientError` reject，不伪装空列表。真正无结果或偏移超过范围时保留成功返回的空 `items` 及完整区间 `total`。

这是普通 offset 分页，不是固定快照；一次 `list` 只读取一页，不自动取完整区间、去重、计算统计或轮询。上层应完整加载后再展示最终趋势与统计；任一页失败不能当空页，发现总数变化、重复 `recordId` 或已知新有效结果时应整段刷新，不混用旧页。可比性分组及 UTC+8 展示属于应用层职责，SDK 不改 DTO。


## 文件传输

上传路由为 `POST /tasks/{task_id}/files`，调用 `tasks.uploadFile(taskId, { logicalName, file: { uri, name, type } }, options)`，每次发送一个输入逻辑名和一个文件。已有 URI scheme 保持不变，裸本地路径转成 `file://`；SDK 不读取整文件或编码 Base64，不手写 `Content-Type`，由 React Native 生成 multipart boundary。

上传返回 `fileId`、`logicalName`、`sizeBytes`（字节）、`uploadedAt` 和 `isSelected`。后端合同要求文件非空，默认上限为 `52,428,800` 字节（50 MiB），实际部署及代理限制可能不同，接口不提供上限查询。仅可上传到本人当前渠道的 `DRAFT` 任务。

同一 `logicalName` 再次上传会选择新文件记录，旧记录和文件仍保留；超时重传可能新增记录，不是覆盖或幂等重放。普通用户没有输入文件列表接口，任务详情也不返回完整输入集合，调用方需保存回执，不能仅靠详情恢复上传历史。

输入下载为 `GET /tasks/{task_id}/files/{file_id}/download`，输出下载为 `GET /tasks/{task_id}/outputs/{logical_name}/download`；输出名按单一路径段编码。下载返回 `{ body: Blob, contentType, contentDisposition }`，成功载荷是二进制，不是 JSON 业务包装，也不自动落盘。

进度通过单次请求的 `onProgress({ loadedBytes, totalBytes? })` 提供，字节数来自 Axios 事件，总量无法可靠取得时省略。SDK 不合成百分比或定时进度，上传到 100% 后仍可能返回业务错误。请求结束或取消后不再发出迟到进度；`signal` 只终止本地传输，不撤销已到达服务端的操作，进度也不代表云端处理或上层落盘。

不存在普通用户的管理模型、任务取消、任务删除或文件列表接口。不要调用 `/manager/...`，也不要把取消本地传输描述成服务端撤销任务。

### Android RPPG 原生同步

产品主动／无扰分别精确选择目录 `rppg.active.offline.hr`／`rppg.passive.offline.hr` 的真实非示例模型，核对必需输入 `session/pulse/hr/beat`。原生用文件流顺序上传 `session.json`、`pulse.csv`、`hr.csv`、`beat.csv`，逐份持久保存匹配的回执，四份确认后才提交 `face`、原生来源和实际时长。采集前固定账号归属；旧无归属产物、无产品上下文的本地模式及中断会话不登记。

创建请求前保存意图，响应后立即保存 taskId；创建回执未知不自动重建或按列表认领。已知 taskId 恢复先查详情：DRAFT 才续传缺回执的原文件；SUBMITTED／RUNNING 不再写入；终态不重放。提交未知及 409 先查原任务，版本冲突不创建替代项。同名重传可能增加文件历史，不能承诺精确一次。进度保存在原账号 SQLite 记录，不含凭据或完整结果；退出暂停，原账号重新确认登录才恢复，不自动启用无扰。

最终 RPPG 心率来自关联任务顶层 `result.hr`，同时核对 `sessionId/source` 及采集属性；不从实时均值或逐搏填补。无 `quality/output_files` 不补评分、不下载不存在的输出。NO_VALID_SIGNAL 不新增健康记录；有效结果只触发既有健康接口重取，仍按 submittedAt 归档，quality=null 不阻断有效读数。后台提交后结束写链，前台启动／恢复从持久待核对项读取原任务，可见观察才进行非重叠轮询。


## 分页、时间与空值

模型目录和任务列表都接受可选 `offset`、`limit`。未提供时让服务端使用 OpenAPI 默认值 `offset=0`、`limit=20`；返回页包含 `items`、`total`、`offset`、`limit`，不改名为 `count`。

任务时间是 Asia/Shanghai 的原始字符串，格式示例为 `YYYY-MM-DD HH:mm:ss`，没有时区后缀。资料出生日期是日期字符串；身高和体重响应为十进制字符串或 `null`。SDK 不转为浮点数、不按设备时区解析时间。

PATCH 中缺席字段表示不修改，显式 `null` 表示清空可空资料字段，具体值按原意提交。病史布尔值的 `false` 是明确的否；`historyJson` 内部键的 `null` 表示删除该键，整个 `historyJson: null` 表示清空对象。性别使用 `0` 未知、`1` 男、`2` 女；SDK 请求 DTO 不允许 `null`。

任务摘要和详情保留服务端状态、固定模型版本、`isExample`、安全失败字段及原始扩展对象。客户端不递归转换键名，不推断失败任务结果，也不解释算法字段为通用医学指标。

## OpenAPI 差异

测试环境 [OpenAPI](http://117.72.36.218:11111/api/v1/openapi.json) 的 `ProfilePatchRequest.gender` schema 同时允许整数和 `null`，但其描述写明不能为 `null`。实现遵守接口描述及业务约束：`gender` 只能是 `0 | 1 | 2`；如需修正 schema，应在后端处理，不把矛盾扩散到调用方类型。

OpenAPI 对两个下载路由的 HTTP 200 只声明状态说明，没有声明 JSON schema 或二进制媒体载荷。调用方应按文件接口接收 Blob，并从响应头读取可用媒体类型和附件信息；只有错误状态才尝试解析 JSON 错误包装，不能将错误正文当成文件成功。

React Native 的 Blob 可能没有标准 `text()` 方法；读取下载错误时，SDK 使用平台 `FileReader.readAsText` 解析 JSON，并在完成后释放失败响应 Blob。成功下载的 Blob 由调用方负责消费和按平台能力释放；SDK 不复制或落盘。


## 只读错误路径验证

无凭据时可执行一次只读的 `GET /users/me`，验证 Access 缺席时 SDK 不伪造身份、不刷新或重试，并将后端拒绝映射为结构化错误。该路径不创建或修改账号、资料、模型、任务或文件：

```ts
import { CloudClientError, createCloudClient } from '@health-cv-app/cloud-client';

const client = createCloudClient({
  baseUrl: runtimeConfig.apiBaseUrl,
  channel: runtimeConfig.channel,
  getAccessToken: () => null,
});

try {
  await client.users.getMe();
  throw new Error('预期未认证请求返回 HTTP 401');
} catch (error) {
  if (!(error instanceof CloudClientError) || error.kind !== 'api' || error.status !== 401) {
    throw error;
  }
  console.log(error.code, error.requestId);
}
```


只记录错误类别、状态、业务码和请求标识；不要输出凭据、完整资料、请求配置或原始响应。无凭据错误不替代使用受控账号验证成功路径。
