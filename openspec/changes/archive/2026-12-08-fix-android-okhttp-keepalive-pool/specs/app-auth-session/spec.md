# Spec Delta

## ADDED Requirements

### Requirement: 原生认证与同步写请求不复用过期空闲连接
Android 原生会话权威的写请求与认证命令客户端（包含登录、注册、令牌刷新、登出及非 GET 受保护写请求）MUST 在保持 `retryOnConnectionFailure(false)` 的同时配置无空闲保留连接池（最大空闲连接数为 0），且只读客户端 MUST 使用独立的短保活连接池（3 秒），不与写客户端共享默认长空闲连接池。

#### Scenario: 空闲超过服务端 Keep-Alive 后执行登录或刷新
- **WHEN** 前一次原生认证或身份确认请求结束并经过超过服务端 5 秒 Keep-Alive 超时后，用户发起登录或会话触发令牌刷新
- **THEN** 写客户端不从共享连接池取出已关闭的旧连接，而是建立新连接发起请求，不因连接池复用过期连接而触发网络错误或误进入 `refresh-indeterminate`

#### Scenario: 只读请求与写请求连接池隔离
- **WHEN** 原生会话权威执行只读身份确认请求（如 `GET users/me`）后再执行写请求
- **THEN** 只读请求的连接保留在其独立的 3 秒短保活连接池中，不会被写客户端复用
