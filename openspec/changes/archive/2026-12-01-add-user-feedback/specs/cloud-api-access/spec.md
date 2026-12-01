# Spec Delta

## MODIFIED Requirements

### Requirement: 普通用户接口覆盖且不自动编排
客户端 MUST 提供普通渠道注册、登录、刷新、登出，本人账号与资料读取、资料局部更新，模型目录，任务创建、单文件上传、提交、列表、详情、输入下载和输出下载，最新健康结果和按指标日期查询健康记录，以及用户意见反馈提交和分页查询能力。一次接口方法调用 MUST 只执行对应操作，不自动刷新、重试、轮询或串联其他操作。

#### Scenario: 注册成功不自动登录
- **WHEN** 注册请求成功
- **THEN** 调用方取得注册返回的账号数据，不额外产生登录请求或改变应用认证状态

#### Scenario: 创建任务不自动上传和提交
- **WHEN** 创建任务请求成功
- **THEN** 调用方取得包含固定版本的草稿摘要，客户端不继续上传、提交或查询任务

#### Scenario: Access 请求被拒绝
- **WHEN** 受保护接口返回 401 / INVALID_TOKEN
- **THEN** 客户端返回结构化错误，不自行刷新或重发请求

#### Scenario: 获取一页健康历史
- **WHEN** 调用方按 metric、from、to、offset、limit 查询
- **THEN** 客户端只读取对应一页并返回完整分页结构，不自动取完区间或计算统计

#### Scenario: 提交与分页查询意见反馈
- **WHEN** 调用方调用意见反馈提交或分页列表接口
- **THEN** 客户端只执行对应单次 HTTP 请求并解包返回业务数据，不自动重试提交或连续拉取后续分页

## ADDED Requirements

### Requirement: 意见反馈接口遵循渠道鉴权与字段契约
客户端 MUST 在当前服务与普通渠道下提供受 Access Token 保护的 `POST feedbacks` 与 `GET feedbacks`。提交请求 MUST 仅发送允许字段 `category`、`content` 及规范化后的可选 `contact`、`appVersion`（空白可选字段归一为 `null`）；响应 MUST 保留 `feedbackId`、`category`、`content`、`contact`、`appVersion`、`channel`、北京时间 `createdAt` 原字符串以及单个可空 `reply` 对象，且错误对象 MUST NOT 泄露反馈正文、联系方式或官方回复。

#### Scenario: 提交带可选字段的意见反馈
- **WHEN** 调用方提交 `category`、`content`、空白 `contact` 与 `appVersion`
- **THEN** 客户端向 `/api/v1/{channel}/feedbacks` 发送规范化后的 JSON（`contact: null`），解包返回 HTTP 201 反馈详情且不含额外字段

#### Scenario: 分页读取反馈与官方回复
- **WHEN** 调用方传入 `offset`、`limit` 查询意见反馈列表
- **THEN** 客户端返回 `{ items, total, offset, limit }`，保留无回复项 `reply: null` 与已回复项的 `{ content, repliedAt }` 结构，不改写北京时间字符串
