# android-app-foundation Specification

## Purpose

为 Android 应用提供可重复安装、编译和启动的工程基线，使后续测量与采集功能可以在经过验证的依赖组合上开发；本能力不代表采集业务已经实现。

## Requirements

### Requirement: Android 开发应用可启动
项目 MUST 提供可在 Android 模拟器或设备上安装并启动的开发构建，启动后显示可手动操作的采集验证界面，且不依赖 Expo Go、登录或云端环境配置。启动展示采集入口 MUST NOT 自动打开相机或开始保存数据。

#### Scenario: 首次启动
- **WHEN** 开发者按项目说明从干净的依赖安装状态生成并构建 Android 应用，随后在 Android 模拟器或设备上启动
- **THEN** 应用成功打开并显示采集验证界面，尚未自动打开相机，且不会因缺失原生模块或依赖冲突而在启动时崩溃

### Requirement: 已选依赖组合可共同构建
项目 MUST 锁定本阶段已确定的应用依赖及必要配套依赖的版本，并使同一锁文件下的 Android 开发构建成功完成；构建验证 MUST 包含已选原生依赖的链接，而不能仅以 JavaScript 包可解析为依据。

#### Scenario: 干净环境重建
- **WHEN** 开发者按项目说明使用锁文件安装依赖、重新生成 Android 宿主工程并执行开发构建
- **THEN** Android 构建成功，包含所安装的原生依赖，且应用能够安装并启动

### Requirement: 验证范围可辨识
项目 MUST 记录实际验证的构建命令、工具链与依赖版本组合，并区分应用依赖的构建通过和自研采集模块的功能验证。

#### Scenario: 查阅构建基线
- **WHEN** 开发者查阅 Android 构建说明
- **THEN** 能识别如何复现该构建，以及哪些原生依赖已纳入验证、哪些采集和业务功能尚未验证

### Requirement: Android 全局 React Native 网络客户端使用短保活连接池
Android 应用 MUST 在进程初始化阶段（早于 React Native `NetworkingModule` 创建网络客户端）通过 `OkHttpClientProvider.setOkHttpClientFactory` 注册客户端工厂，在保留默认 HTTP 缓存与 Cookie 容器的前提下，将全局 `OkHttpClient` 连接池空闲保活时间收紧为 3 秒；该配置 MUST 通过原生模块初始化持久生效，不依赖手工修改 `expo prebuild` 生成的 `MainApplication`。

#### Scenario: 页面停留超过服务端 Keep-Alive 后上传文件
- **WHEN** 应用通过 React Native 网络层完成页面资料读取并在空闲超过 5 秒后发起 `FormData` 文件上传（如修改头像或上传任务文件）
- **THEN** 全局连接池已在 3 秒后淘汰旧空闲连接，本次上传建立新连接发送请求，不因一次性文件流复用过期连接而触发网络失败

#### Scenario: 重新生成 Android 宿主工程后配置保留
- **WHEN** 开发者执行 `expo prebuild --platform android` 重新生成原生宿主工程并构建应用
- **THEN** 无需手工修改 `MainApplication`，应用启动后仍使用 3 秒保活连接池的 React Native `OkHttpClient`
