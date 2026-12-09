# Proposal

## Why

当前云端服务（`uvicorn` 默认 `--timeout-keep-alive 5`）会在 TCP 连接空闲 5 秒后静默关闭，而 Android 端原生 `NativeSessionBroker` 与 React Native 全局 `OkHttpClient` 均使用 OkHttp 默认 5 分钟连接池。相邻请求间隔超过 5 秒时，登录、Token 刷新等禁止重放的原生写请求，以及修改头像、任务文件上传等使用一次性 `InputStream` 的 `FormData` 请求，都会因复用到已关闭的过期连接而概率性触发网络错误（刷新撞上时还会误触 `refresh-indeterminate`）。本次需要从 Android 客户端收紧两套 OkHttp 连接池策略，并同步递增原生版本准备发版。

## What Changes

- 收紧原生 `NativeSessionBroker` 的 HTTP 连接池配置：写客户端（保持 `retryOnConnectionFailure(false)`）使用无空闲保留连接池（`ConnectionPool(0, 1, TimeUnit.MILLISECONDS)`），只读客户端（`retryOnConnectionFailure(true)`）使用独立短保活连接池（`ConnectionPool(5, 3, TimeUnit.SECONDS)`），不再与写客户端共享默认 5 分钟连接池。
- 在 Android 进程初始化阶段（`CloudSyncInitializer`）通过 `OkHttpClientProvider.setOkHttpClientFactory` 为 React Native 全局网络客户端配置 3 秒空闲保活连接池（`ConnectionPool(5, 3, TimeUnit.SECONDS)`），保留原有 `http-cache` 与 `CookieJar` 行为，且不手改 `MainApplication.kt`，确保 `expo prebuild` 后配置不丢失。
- 递增 Android 原生版本（`apps/native/app.json` 与 `apps/native/package.json` 从 `1.0.7` / `versionCode: 8` 升级为 `1.0.8` / `versionCode: 9`），按项目 Pushy 原生基准发布流程完成本地构建与归档准备（远端上传登记与分发在实施阶段取得单独授权后执行）。

## Capabilities

### New Capabilities

### Modified Capabilities
- `app-auth-session`: 约束 Android 原生会话权威的写请求与令牌轮换客户端不复用空闲连接，只读客户端使用独立短保活连接池，避免服务端短 Keep-Alive 引发偶发网络失败和误入 `refresh-indeterminate`。
- `android-app-foundation`: 约束 Android 应用在进程启动初始化阶段为 React Native 全局 OkHttp 客户端配置短保活连接池（3 秒），且配置不依赖手工修改生成的 `MainApplication`，以防止 `FormData` 文件上传复用到服务端已关闭的空闲连接。

## Impact

- 原生认证与同步模块：`packages/cloud-sync/android/src/main/java/com/healthcvapp/cloudsync/auth/NativeSessionBroker.kt`、`packages/cloud-sync/android/src/main/java/com/healthcvapp/cloudsync/CloudSyncInitializer.kt` 及相关单测。
- Android 原生版本配置：`apps/native/app.json`、`apps/native/package.json`（及 `expo prebuild --platform android` 同步生成的原生版本字段）。
- 不修改服务端接口协议、JS 侧 `cloud-client` 公开 API 或页面交互逻辑；因涉及原生 Kotlin 改动，需按新原生基准 APK 发布，不走纯 JS 热更新（PPK）。
