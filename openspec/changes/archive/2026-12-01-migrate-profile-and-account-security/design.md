# Design: 个人资料与账号安全

## Context

参见 [proposal.md](./proposal.md) 的背景与目标。服务端已提供本人账号（含 `avatarUrl`）、健康资料读取与局部 PATCH、私有头像 `PUT/GET/DELETE`、修改用户名与修改密码接口；`packages/cloud-client` 目前已有 `users.getMe`、`users.getProfile` 与 `users.updateProfile`，尚缺改名、改密、头像 CRUD 及 `PUT`/`DELETE` HTTP 方法；原生端认证权威由 `packages/cloud-sync` 的 `NativeSessionBroker` 与 `apps/native/src/app/auth/session.ts` 共同维护；`UserScreen` 仍使用旧版 6 项菜单与占位头像，尚未提供个人资料展示与编辑页面。本设计覆盖 `cloud-client` 扩展、认证失效联动、共享输入组件（`WheelPicker` 与单日历弹窗）、`UserScreen` 重组与个人资料三页实现。

## Goals / Non-Goals

**Goals:**
- 在 `packages/cloud-client` 补齐修改账号、修改密码、私有头像上传／鉴权获取／删除及 `UserAccount.avatarUrl` 字段。
- 打通改名／改密成功后的全端凭据失效本地清理与登录页重定向，防止旧令牌 401 刷新循环。
- 沉淀通用 `WheelPicker` 底部滚轮 Sheet（供身高／体重及后续 Change 4 语言设置复用）和单日历选择弹窗（供出生日期使用）。
- 完成 `UserScreen` 76 dp 头像、称呼优先展示与双分组菜单重组，以及去卡片化开放平铺风格的 `Profile`、`ProfileAccount`、`ProfileHealth` 三页。
- 引入 `expo-image-picker` 支持自定义头像 1:1 裁切上传，严格不添加 `docs/design-demo` 之外的文字说明或免责声明。

**Non-Goals:**
- 不在本变更中重构权限设置页、移除 `LanguageInfoScreen` 或实现「关于」／协议阅读页（留待 `migrate-account-settings-and-about`）。
- 不自研手势双指缩放圆形裁切器；自定义头像直接使用 `expo-image-picker` 的 1:1 系统裁切，降低原生维护复杂度。
- 不修改 `docs/design-demo` 页面行为，也不修改后端 API 契约。

## Decisions

### 1. `packages/cloud-client` 扩展 `PUT`/`DELETE` 与用户安全／头像 API
- **决策**：
  - 将 `packages/cloud-client/src/http/client.ts` 中 `HttpRequest.method` 扩展为 `'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'`。
  - 在 `Rsp.Users.UserAccount` 增加可选字段 `avatarUrl?: string | null`（登录与 `GET users/me` 返回 `avatarUrl`，注册响应不含该字段）。
  - 在 `UsersApi` 新增：
    - `changeUsername(payload: Req.Users.ChangeUsernameRequest, options?)`: `PATCH users/me/username`，仅发送 `{ currentPassword, username }`，返回 `{ userId, username }`。
    - `changePassword(payload: Req.Users.ChangePasswordRequest, options?)`: `POST users/me/password`，仅发送 `{ currentPassword, newPassword }`，返回 `null`。
    - `uploadAvatar(file: Req.Users.AvatarFileReference, options?)`: `PUT users/me/avatar`，构造仅含 `file` 字段的 multipart `FormData`，返回 `{ avatarUrl: string }`。
    - `getAvatar(options?)`: `GET users/me/avatar`，经 `http.requestFile` 携带 Bearer 读取二进制 `image/jpeg` 响应。
    - `deleteAvatar(options?)`: `DELETE users/me/avatar`，返回 `null`。
- **理由**：所有新方法保持单次无编排原则，严格遵循白名单字段提交，且错误对象不泄露密码或图片二进制内容。

### 2. 改名／改密成功后的会话撤销与清理
- **决策**：
  - 在 `packages/cloud-sync` 的 `NativeSessionBroker` 中扩展 `logout` 指令支持可选参数 `{ skipRemote?: boolean }`（或在 `AuthSessionManager` 暴露 `clearRevokedSession()`，调用原生 `logout` 并传入 `skipRemote: true`）：执行与普通登出相同的原子代次撤销（`retireLocked`）、无扰采集关闭与后台同步暂停（`closeRevokedResources`）、安全存储令牌清除及 Query Cache（含资料、健康记录、头像）全量清理，但跳过远端 `/auth/logout` 请求（服务端已因 `authVersion` 递增全端作废所有令牌）。
  - 改名／改密均通过 `auth.runProtected` 发起：
    - 若当前密码错误，服务端返回 `401 / INVALID_CREDENTIALS`，与 `session.ts` 的 `isInvalidAccess`（`401 / INVALID_TOKEN`）明确区分，不会误触发 Token 刷新。
    - 成功后立即调用 `clearRevokedSession()`，随后通过 `navigation.reset` 或跳转进入 `Login` 页（改名成功可预填服务端返回的新 `username`，改密成功不自动填密码），并弹出成功 Toast。
  - 若服务端因规范化后用户名未实际变化而未递增 `authVersion`（本地校验已拦截与当前账号相同，此处仅作兜底）：当且仅当改密成功或 `result.username !== currentUsername` 时执行登出重定向。

### 3. 私有头像的鉴权读取、内存缓存与 7 预设＋自定义落地
- **决策**：
  - **读取与缓存**：在 `apps/native/src/app/query/` 新增 `me()`、`avatar()` 查询组合 Hook（`useUserAvatar`）。仅当 `authState.status === 'authenticated'` 且 `me.avatarUrl != null` 时发起 `GET users/me/avatar`；将返回的 `Blob` 转换为内存 `data:image/jpeg;base64,...` URI 存入当前会话代次的 Query Cache（不写入磁盘或公开缓存目录，不把 Bearer 拼入 URL）。若 `GET /avatar` 返回 `404 / NOT_FOUND`，视为无头像并缓存 `null`，展示默认头像。退出登录或换号时随当前代次 Query Cache 自动清空，杜绝跨账号头像残留。
  - **7 预设＋自定义**：
    - 底部「选择头像」抽屉按 Demo 两行四列布局：前 7 项为预设（默认头像、清风、微澜、暖心、翠叶、晴光、星月），末项为「自定义」。
    - 「默认头像」确认时调用 `DELETE users/me/avatar`，成功后将当前代次 `me.avatarUrl` 与 `avatar` 缓存更新为 `null`。
    - 其余 6 项预设在 `apps/native/assets/avatars/` 存放由 Demo SVG 导出的 512×512 PNG 静态资源；确认时通过 `Image.resolveAssetSource` / 本地资产文件引用调用 `PUT users/me/avatar` 上传到服务端，成功后刷新 `me` 与 `avatar` 缓存（无需后端新增预设 ID 字段，跨设备天然一致）。
    - 「自定义」调用 `expo-image-picker` 的 `launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.9 })`，校验所选文件存在且体积 ≤ 5 MiB 后调用 `PUT users/me/avatar` 上传；用户取消选图不改变当前头像，上传失败保留原头像并 Toast 提示安全错误。

### 4. 共享组件沉淀：`WheelPicker` 与 `SingleDateModal`
- **决策**：
  - **`apps/native/src/shared/components/WheelPicker/`**：基于 `Modal` + `FlatList`（固定行高 `ITEM_HEIGHT = 44`，`snapToInterval={44}`，`decelerationRate="fast"`，上下各补 2 行占位，居中高亮选中带）实现轻量纯 RN 滚轮选择底部 Sheet。支持 `columns` 数组（1 列用于 Change 4 语言设置，2 列整数＋小数＋单位用于身高／体重）、固定头部「取消／标题／确认」、可选底部「清除」按钮；不引入额外第三方滚轮原生依赖。
  - **`apps/native/src/shared/components/BirthDateModal/`**（或复用 `HistoryDateModal` 的六行日历核心网格）：支持单日点选、年份（12 年分页）与月份面板切换、可选「清除」与底部「取消／确认」，禁止选择晚于北京今天的未来出生日期。

### 5. 健康资料三态病史与差量 PATCH 语义
- **决策**：
  - 复用 `packages/cloud-client` 既有的 `users.updateProfile` 与 `resources.updateProfile()` mutation。
  - 在 `apps/native/src/pages/user/ProfileHealth/profilePatch.ts` 实现纯函数 `createProfilePatch(draft, initialProfile)`（参考 `docs/design-demo/profile.js`）：
    - 仅提交相对 `initialProfile` 发生变化的字段；未改动字段不发送，不批量转为 `null`。
    - `gender` 清除发送 `0`（未知），绝不发送 `null`。
    - `heightCm`、`weightKg`（双列滚轮范围沿用 Demo：身高 `100.0–230.9 cm`，体重 `25.0–200.9 kg`，允许清除为 `null`）按字符串提交，保持十进制语义。
    - 高血压（`isHypertensive`）与糖尿病（`isDiabetic`）三态凹槽分段胶囊顺序为「无／有／不清楚」：读取服务端 `historyJson` 时，`true → 有`、`false → 无`、**键缺席或 `historyJson == null` → 不清楚**（不默认选中「无」，防止未改病史却隐式写入 `false`）；用户从「有／无」改为「不清楚」时发送 `{ [key]: null }` 删除该键，同时保留另一病史键与未知扩展键。
    - `medicalHistory` 最多 200 字，三行可内部滚动多行输入框，带清空按钮与实时字数计数，清空提交 `null`。

### 6. 「我的」页重组与个人资料三页路由
- **决策**：
  - `RootStackParamList` 新增无底栏路由 `Profile: undefined`、`ProfileAccount: undefined`、`ProfileHealth: undefined`，由 `RootNavigator` 注册。
  - `UserScreen`：
    - 顶部头像调整为 `76 dp`，已登录态挂载 `me` 与 `profile` 查询，展示用户头像（无头像展示默认头像）与主称呼（`profile?.name?.trim() || authState.username`），点击账号区或「个人资料」进入 `Profile`（未登录点击跳转 `Login`）。
    - 菜单按 Demo 重组为两组：
      - 第一组：`个人资料`、`历史记录`（`HistoryRecords`）、`权限设置`（暂跳转既有 `PermissionSettings`）。
      - 第二组：`语言设置`（右侧显示「简体中文」，暂跳转既有 `LanguageInfo`）、`意见反馈`（更换为气泡留言图标，跳转 `Feedback` / `Login`）、`关于`（右侧显示当前版本，本 Change 暂弹统一未开放提示，待 Change 4 开放）。
  - 个人资料三页统一采用浅灰背景（`surface.canvas`）＋全宽白底分组的去卡片化开放平铺风格，与 `FeedbackScreen` 和 Demo 保持一致；`ProfileAccount` 页底不设统一提交按钮，账号与密码表单严格互斥展开并在收起时重置输入、密码显隐与错误态。

## Risks / Trade-offs

- **[新增 `expo-image-picker` 需新 Android APK 基准]** → `expo-image-picker` 含原生模块，安装后需更新 `app.json` 插件配置（声明使用系统 Photo Picker 且不申请冗余全盘存储权限）并随下次新 APK 基准发布；建议与 `migrate-account-settings-and-about` 合并发一次新基准包。
- **[`NativeSessionBroker` 扩展 `skipRemote` 涉及 Kotlin 改动]** → 改动极小（仅判断 `payload.optBoolean("skipRemote")` 跳过远端 `auth/logout` 调用），并补充 `NativeSessionBroker` 单元测试验证凭证清理、无扰关闭与零远端请求。
- **[与 `add-user-feedback` 尚未归档的增量并存]** → 本变更对 `cloud-api-access` 与 `native-product-pages` 的 `MODIFIED` 块同时保留 `add-user-feedback` 的反馈接口与入口定义，避免归档覆盖。

## Migration Plan

1. 扩展 `packages/cloud-client`（`PUT`/`DELETE`、改名、改密、头像 CRUD）与单元测试。
2. 扩展 `packages/cloud-sync` 原生 `logout` 的 `skipRemote` 支持及 `apps/native/src/app/auth/session.ts` 的 `clearRevokedSession()`，并补齐单测。
3. 安装 `expo-image-picker` 并配置 `apps/native/app.json`，生成 6 张 512×512 预设头像静态 PNG 资源。
4. 实现共享组件 `WheelPicker`、`BirthDateModal`，重构 `UserScreen`，实现 `Profile`、`ProfileAccount`、`ProfileHealth` 三页与差量更新单测。
5. 重新构建 Android Debug 客户端在模拟器实测完整链路（登录、称呼展示、预设上传、删除回默认、相册 1:1 裁切上传、健康资料差量保存与三态病史、改密码/改用户名自动清会话跳登录），并与本地 `docs/design-demo`（端口 `4173`）同页截图比对视觉效果。
