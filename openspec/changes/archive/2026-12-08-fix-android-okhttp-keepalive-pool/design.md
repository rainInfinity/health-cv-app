# Design

## Context

详见 `proposal.md` 中的 Why。当前 Android 端有两套独立的 OkHttp 实例访问云端服务（当前为裸跑 `uvicorn`，默认空闲 Keep-Alive 5 秒且不返回 `Keep-Alive` 响应头）：

1. 原生认证与后台同步会话权威 `NativeSessionBroker`（`packages/cloud-sync/android/src/main/java/com/healthcvapp/cloudsync/auth/NativeSessionBroker.kt`）：
   - `http` 显式设置了 `retryOnConnectionFailure(false)`，使用默认 5 分钟空闲保活的 `ConnectionPool`。
   - `readHttp` 通过 `http.newBuilder().retryOnConnectionFailure(true).build()` 派生，与 `http` 共享同一个默认 5 分钟 `ConnectionPool`。
2. React Native 全局网络客户端 `OkHttpClientProvider`（驱动 JS 侧 `@health-cv-app/cloud-client` 所有 Axios 请求，含 `PUT users/me/avatar` 与 `POST tasks/{id}/files`）：
   - 使用默认 5 分钟 `ConnectionPool`。
   - React Native Android 的 `NetworkingModule` + `RequestBodyUtil` 将 `FormData` 文件分片封装为持有一次性 `InputStream` 的 `RequestBody`，写入即关闭流，撞上过期连接无法安全重放。

此外，项目遵循 Expo CNG 与 Pushy 基准发布约定（`docs/development/pushy-release.md`）：宿主配置不依赖手工修改生成目录下的 `MainApplication.kt`。

## Goals / Non-Goals

**Goals:**
- 消除 Android 端两套 OkHttp 客户端因复用超过服务端 Keep-Alive 超时的空闲连接而导致的偶发网络失败。
- 保持原生写请求、登录、登出及一次性 `auth/refresh` 禁止自动重试的既有安全语义不变。
- 确保 React Native 全局 OkHttp 连接池配置在 `expo prebuild --platform android` 后持久生效，且保留默认 `http-cache` 与 `CookieJar`。
- 同步递增 Android 原生版本至 `1.0.8`（`versionCode: 9`），做好新原生基准 APK 的构建与归档准备。

**Non-Goals:**
- 不修改云端 `health-service` 的 `uvicorn` 或网关配置（服务端后续拉长 Keep-Alive 可独立进行，本方案在 5 秒默认下即可独立生效）。
- 不为写请求、登录、令牌轮换或文件上传引入自动重试机制。
- 不修改 JS 侧 `cloud-client` 公开接口或业务页面错误提示交互。
- 本设计文档不包含自动执行远端 Pushy 登记、官网发布或真机装机（均需实施时按权限边界取得对应确认）。

## Decisions

### 1. 原生 `NativeSessionBroker`：写客户端禁用空闲复用，只读客户端独立 3 秒连接池
- **决策**：
  - 默认 `http` 客户端显式配置 `.connectionPool(ConnectionPool(0, 1, TimeUnit.MILLISECONDS))`（`maxIdleConnections = 0`），仍保持 `retryOnConnectionFailure(false)`。
  - `readHttp` 在 `http.newBuilder()` 上显式配置独立的 `.connectionPool(ConnectionPool(5, 3, TimeUnit.SECONDS))` 并保持 `retryOnConnectionFailure(true)`。
- **原因**：
  - 登录、注册、刷新、登出和后台同步写入并非高频并发接口，新建 TCP 连接成本约 50ms，可完全接受；禁用写客户端空闲复用能彻底消除 `auth/login` 偶发网络错误以及 `auth/refresh` 误触 `refresh-indeterminate` 的风险。
  - `readHttp` 拥有独立短保活连接池，既不把空闲连接污染给写客户端，又保留短时间连续只读请求的复用能力。
- **备选方案与取舍**：
  - 若将 `http` 也设为 3 秒保活，在网络抖动或边界耗时接近 3–5 秒时仍存在极小概率踩中过期连接，对一次性 `auth/refresh` 而言代价过高，因此写客户端直接不保留空闲连接更稳妥。

### 2. React Native 全局 `OkHttpClientProvider`：在 `CloudSyncInitializer` 注册 3 秒保活工厂
- **决策**：
  - 在 `packages/cloud-sync/android/src/main/java/com/healthcvapp/cloudsync/CloudSyncInitializer.kt` 的 `onCreate()` 中，使用 `applicationContext` 调用 `OkHttpClientProvider.setOkHttpClientFactory`，通过 `OkHttpClientProvider.createClientBuilder(appContext).connectionPool(ConnectionPool(5, 3, TimeUnit.SECONDS)).build()` 创建客户端。
  - 为避免重复覆盖或影响已有单测，抽离一个包内可见的辅助方法（如 `configureReactNativeHttpClient(context: Context)`），供 `CloudSyncInitializer` 调用并便于单元测试验证工厂行为。
- **原因**：
  - `CloudSyncInitializer` 是已注册的 `ContentProvider`，执行时机早于 `Application.onCreate()` 及 React Native `NetworkingModule` 首次调用 `OkHttpClientProvider.createClient(context)`。
  - `packages/cloud-sync/android/build.gradle` 已具备 `com.facebook.react:react-native:+` 与 `okhttp` 依赖，无需引入新依赖，也不必修改 `MainApplication.kt` 或编写侵入源码的 Expo config plugin 补丁，天然兼容 `expo prebuild`。
  - 3 秒保活严格小于服务端 5 秒超时（预留约 2 秒余量），页面加载时并发发起的 `GET` 请求仍可复用，用户在页面停留或挑选裁切头像超过 3 秒后旧连接自动淘汰，新请求自动建连。
- **备选方案与取舍**：
  - *仅给 `FormData` 请求加 `Connection: close` 请求头*：无效。OkHttp 在请求前仍会从连接池取出前序 `GET` 留下的过期连接，`Connection: close` 只影响本次响应后是否放回池子。
  - *给 JS `cloud-client` 所有请求加 `Connection: close`*：虽可绕开原生改动，但无法修复原生 `NativeSessionBroker` 的登录/刷新链路，且会让每个高频 `GET` 请求都重新建连。
  - *通过 Expo config plugin 改写 `MainApplication.kt`*：字符串注入脆弱，不如放在既有原生模块的 `ContentProvider` 初始化链路干净可靠。

### 3. 新原生版本递增与归档策略
- **决策**：
  - 将 `apps/native/app.json` 的 `expo.version` 从 `1.0.7` 更新为 `1.0.8`、`android.versionCode` 从 `8` 递增为 `9`，并同步更新 `apps/native/package.json` 的 `version` 为 `1.0.8`。
  - 遵循 `docs/development/pushy-release.md`：执行 `expo prebuild --platform android` 与 `android:release` 构建新原生 APK，归档至 `apps/native/dist/pushy/native/1.0.8/app-release.apk` 并计算 SHA-256。

## Risks / Trade-offs

- **[Risk] 若未来在极慢网络下用户 3 秒内连续触发上传，且单次响应传输耗时超过 2 秒，仍可能逼近服务端 5 秒空闲上限** → 当前仅影响极端边界；后续若服务端升级为 Nginx 或将 `uvicorn --timeout-keep-alive` 调至 65 秒，客户端 3 秒保活仍完全兼容且余量更大。
- **[Risk] 写客户端禁用空闲复用会增加单次登录/刷新/上传约一次 TCP（未来 HTTPS 含 TLS）握手开销** → 这些属于低频交互或后台单次提交，几十毫秒开销相比消除网络报错和 `refresh-indeterminate` 误锁完全值得。
- **[Risk] 单测构造 `NativeSessionBroker` 时若传入自定义 `OkHttpClient`，不应破坏既有测试注入能力** → 默认参数创建带目标连接池的 `OkHttpClient`，`readHttp` 仍由 `http.newBuilder()` 派生并仅覆盖其连接池与 `retryOnConnectionFailure(true)`，保持注入接口兼容。

## Migration Plan

1. 实施原生代码修改并运行 `packages/cloud-sync` 单元测试验证连接池行为与旧有认证/同步用例回归。
2. 递增 `1.0.8` / `versionCode: 9`，执行 `expo prebuild --platform android` 与 `android:release`，归档 APK 到 `apps/native/dist/pushy/native/1.0.8/app-release.apk`。
3. 取得用户授权后再按 `docs/development/pushy-release.md` 顺序执行 Pushy 登记、官网上传发布与设备安装验证。
4. 如新原生基准出现异常，可继续保留线上旧基准 `1.0.7` 不设为 `expired` 即可回退分发。
