# Spec Delta

## MODIFIED Requirements

### Requirement: 任务提交与详情支持独立采集属性
客户端 MUST 支持可选完整 measurement 请求对象及详情中的可空采集属性，保持 captureMethod、captureMode、durationMs 的后端名称和语义；MUST 继续支持不传提交请求体及独立 clientMetadata。类型 MUST 表达 fingertip/fingertip_chest 的 active 正时长，以及 face 的 active/passive 零或正整数实际时长，任务详情及健康记录类型同步覆盖。客户端 MUST 不新增 capturedAt、用户或版本覆盖字段，不在 SDK 中补默认属性、递归改名或拒绝真实零时长。

#### Scenario: 提交实际属性
- **WHEN** 调用方提交 fingertip、active 及实际整数 durationMs
- **THEN** 属性与可选 clientMetadata 独立发送，不改写数值；详情可读取冻结三项，摘要不伪造该字段

#### Scenario: 旧任务与无请求体提交
- **WHEN** 调用方不提供提交请求体，或读取缺少采集属性的旧任务
- **THEN** 仍使用后端支持的无请求体方式，详情属性保持未知，不回填采集方式或时长

#### Scenario: 无扰观察超时提交零时长
- **WHEN** 调用方提交 face、passive、durationMs=0
- **THEN** 三项完整发送，不改为目标时长或 null，仍由服务端校验来源与算法匹配

#### Scenario: 读取面部健康记录
- **WHEN** 任务详情或健康接口返回 face、active/passive、实际时长、quality=null 及真实 algorithmKey
- **THEN** 类型和返回值完整保留这些字段，不转换为接触式来源或补造评分
