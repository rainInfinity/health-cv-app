# Tasks

## 1. 收紧原生 NativeSessionBroker 连接池

- [x] 1.1 修改 `packages/cloud-sync/android/src/main/java/com/healthcvapp/cloudsync/auth/NativeSessionBroker.kt`，将默认写客户端 `http` 配置为 `ConnectionPool(0, 1, TimeUnit.MILLISECONDS)`（保持 `retryOnConnectionFailure(false)`），并为只读客户端 `readHttp` 显式配置独立的 `ConnectionPool(5, 3, TimeUnit.SECONDS)`（保持 `retryOnConnectionFailure(true)`）；确认 `NativeSessionBroker` 单元测试与既有回归全部通过。
- [x] 1.2 在 `packages/cloud-sync/android/src/test/java/com/healthcvapp/cloudsync/auth/NativeSessionBrokerTest.kt` 中补充回归测试，验证在服务端关闭空闲连接或默认构造客户端下，写客户端与只读客户端使用隔离的连接池策略且登录/刷新不复用过期空闲连接；运行 `cd apps/native/android && ./gradlew :health-cv-app_cloud-sync:testDebugUnitTest` 通过。

## 2. 配置 React Native 全局短保活 OkHttp 连接池

- [x] 2.1 在 `packages/cloud-sync/android/src/main/java/com/healthcvapp/cloudsync/CloudSyncInitializer.kt` 的进程初始化链路中注册 `OkHttpClientProvider.setOkHttpClientFactory`，基于 `OkHttpClientProvider.createClientBuilder(appContext)` 保留默认 `http-cache` 与 `CookieJar` 并将连接池收紧为 `ConnectionPool(5, 3, TimeUnit.SECONDS)`；新增对应单元测试验证工厂注册后的客户端连接池、缓存与 Cookie 配置，并运行 `:health-cv-app_cloud-sync:testDebugUnitTest` 通过。

## 3. 递增原生版本、构建归档与核心验证

- [x] 3.1 将 `apps/native/app.json` 更新为 `expo.version = "1.0.8"`、`android.versionCode = 9`，同步更新 `apps/native/package.json` 的 `version = "1.0.8"`，执行 `pnpm --dir apps/native exec expo prebuild --platform android` 确认生成的原生工程版本号已同步且不依赖手改 `MainApplication.kt`。
- [x] 3.2 执行 `pnpm --filter @health-cv-app/native run android:release` 构建 Release APK，按 `docs/development/pushy-release.md` 归档至 `apps/native/dist/pushy/native/1.0.8/app-release.apk` 并记录 64 位 SHA-256。
- [x] 3.3 在 Android 模拟器或 Debug/归档构建上验证核心路径：登录后空闲等待超过 6 秒再执行登出/重新登录与修改头像，确认不再触发因服务端 5 秒 Keep-Alive 断开导致的网络错误。

## Workflow follow-up

- 取得用户对远端操作的明确授权后，按 `docs/development/pushy-release.md` 使用归档的 `apps/native/dist/pushy/native/1.0.8/app-release.apk` 依次执行 Pushy 登记（`pushy:register`）、官网安装包上传（`release:android:upload`）及 Pushy 控制台旧基准过期配置。
- 实施与验证完成后归档 `fix-android-okhttp-keepalive-pool` 变更。
