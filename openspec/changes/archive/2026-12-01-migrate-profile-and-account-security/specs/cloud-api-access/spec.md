# Spec Delta

## MODIFIED Requirements

### Requirement: 普通用户接口覆盖且不自动编排
客户端 MUST 提供普通渠道注册、登录、刷新、登出，本人账号与资料读取、资料局部更新、修改用户名、修改密码与私有头像上传／读取／删除，模型目录，任务创建、单文件上传、提交、列表、详情、输入下载和输出下载，最新健康结果和按指标日期查询健康记录，以及用户意见反馈提交和分页查询能力。一次接口方法调用 MUST 只执行对应操作，不自动刷新、重试、轮询或串联其他操作。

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

#### Scenario: 改名改密与头像请求不自动编排
- **WHEN** 调用方执行修改用户名、修改密码或上传／读取／删除私有头像
- **THEN** 客户端只发送对应单次 HTTP 请求并解包结果，不自动退出登录、重试写入或串联其他查询

## ADDED Requirements

### Requirement: 账号凭据修改接口遵循字段与错误语义
客户端 MUST 提供受普通渠道 Access Token 保护的 `PATCH users/me/username`（仅发送 `currentPassword`、`username`，返回 `{ userId, username }`）与 `POST users/me/password`（仅发送 `currentPassword`、`newPassword`，返回 `null`）。失败时 MUST 完整保留 `401 / INVALID_CREDENTIALS`、`409 / USERNAME_EXISTS`、`422 / INVALID_INPUT` 及 `429 / RATE_LIMITED` 及其等待提示，且错误对象 MUST NOT 泄露密码。

#### Scenario: 当前密码错误或用户名冲突
- **WHEN** 改密或改名接口返回 `401 / INVALID_CREDENTIALS` 或 `409 / USERNAME_EXISTS`
- **THEN** 客户端 reject 并保留 HTTP 状态、业务错误码与 `requestId`，错误不包含用户提交的密码文本

### Requirement: 私有头像接口支持文件上传、鉴权读取与删除
客户端 MUST 扩展内部传输方法支持 `PUT` 与 `DELETE`，并提供受普通渠道 Access Token 保护的 `PUT users/me/avatar`（单文件字段 `file` 的 multipart 上传，返回 `{ avatarUrl }`）、`GET users/me/avatar`（鉴权二进制读取，保留媒体类型）与 `DELETE users/me/avatar`（返回 `null`）。`UserAccount` DTO MUST 保留可选的 `avatarUrl: string | null`。

#### Scenario: 上传、读取与删除私有头像
- **WHEN** 调用方通过文件引用上传头像、鉴权读取头像或删除头像
- **THEN** 上传以运行时 multipart 边界发送单字段 `file` 并解包 `{ avatarUrl }`，读取返回二进制 `Blob` 载荷且失败时解析 JSON 错误，删除成功返回 `null`
