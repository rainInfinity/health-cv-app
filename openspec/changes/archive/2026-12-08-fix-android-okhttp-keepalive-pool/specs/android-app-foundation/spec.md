# Spec Delta

## ADDED Requirements

### Requirement: Android 全局 React Native 网络客户端使用短保活连接池
Android 应用 MUST 在进程初始化阶段（早于 React Native `NetworkingModule` 创建网络客户端）通过 `OkHttpClientProvider.setOkHttpClientFactory` 注册客户端工厂，在保留默认 HTTP 缓存与 Cookie 容器的前提下，将全局 `OkHttpClient` 连接池空闲保活时间收紧为 3 秒；该配置 MUST 通过原生模块初始化持久生效，不依赖手工修改 `expo prebuild` 生成的 `MainApplication`。

#### Scenario: 页面停留超过服务端 Keep-Alive 后上传文件
- **WHEN** 应用通过 React Native 网络层完成页面资料读取并在空闲超过 5 秒后发起 `FormData` 文件上传（如修改头像或上传任务文件）
- **THEN** 全局连接池已在 3 秒后淘汰旧空闲连接，本次上传建立新连接发送请求，不因一次性文件流复用过期连接而触发网络失败

#### Scenario: 重新生成 Android 宿主工程后配置保留
- **WHEN** 开发者执行 `expo prebuild --platform android` 重新生成原生宿主工程并构建应用
- **THEN** 无需手工修改 `MainApplication`，应用启动后仍使用 3 秒保活连接池的 React Native `OkHttpClient`
