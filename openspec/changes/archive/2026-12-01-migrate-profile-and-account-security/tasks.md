# Tasks

## 1. 云端接口与认证撤销联动

- [x] 1.1 扩展 `packages/cloud-client/src/http/client.ts` 支持 `PUT` 与 `DELETE` 请求方法，在 `request.ts`/`response.ts` 补齐 `ChangeUsernameRequest`、`ChangePasswordRequest`、`AvatarFileReference`、`AvatarUploadResponse` 与 `UserAccount.avatarUrl` DTO，并在 `packages/cloud-client/src/apis/user.ts` 实现 `changeUsername`、`changePassword`、`uploadAvatar`、`getAvatar`、`deleteAvatar`，确认 `pnpm --filter @health-cv-app/cloud-client run typecheck` 通过。
- [x] 1.2 在 `packages/cloud-client/tests/` 补充改名、改密、私有头像上传／鉴权读取／删除及错误不泄密行为的单元测试，确认 `pnpm --filter @health-cv-app/cloud-client run test` 通过。
- [x] 1.3 扩展 `packages/cloud-sync` 原生 `NativeSessionBroker` 的 `logout` 支持可选 `skipRemote: true`，并在 `apps/native/src/app/auth/session.ts` 暴露 `clearRevokedSession()`（撤销代次、关闭无扰并暂停后台同步、删除本地安全凭据、清空 Query Cache 且不发远端登出请求），补充 `cloud-sync` Kotlin 与 `apps/native` 认证单元测试并确认通过。

## 2. 原生依赖、预设头像资源与查询层

- [x] 2.1 在 `apps/native` 安装 `expo-image-picker` 并更新 `app.json` 插件配置（使用 Android 系统 Photo Picker，不新增冗余存储权限），同时生成 6 张与 Demo 一致的 512×512 PNG 预设头像静态资源至 `apps/native/assets/avatars/`，确认资源与原生工程配置完整。
- [x] 2.2 在 `apps/native/src/app/query/keys.ts` 与 `resources.ts` 新增认证代次隔离的 `avatar` 鉴权读取（将 `Blob` 转为内存 `data:image/jpeg;base64,...`，404 视为 `null`）以及 `uploadAvatar`、`deleteAvatar`、`changeUsername`、`changePassword` mutation 配置，补充查询层单元测试并确认 `pnpm --filter @health-cv-app/native run test` 通过。

## 3. 共享滚轮与出生日期选择组件

- [x] 3.1 在 `apps/native/src/shared/components/WheelPicker/` 实现通用底部滚轮选择 Sheet（支持单列／双列、单位展示、固定「取消／标题／确认」顶栏与可选「清除」按钮），确保后续可被身高／体重与语言设置直接复用，并确认 `pnpm --filter @health-cv-app/native run typecheck` 通过。
- [x] 3.2 在 `apps/native/src/shared/components/BirthDateModal/` 实现单日选择六行日历弹窗（支持 12 年分页年份与月份面板切换、禁止选择晚于北京今天的未来日期、支持清除），确认与现有历史日历视觉风格一致且无类型错误。

## 4. 「我的」页重组与个人资料三页实现

- [x] 4.1 在 `apps/native/src/app/navigation/types.ts`、`RootNavigator.tsx` 注册无底栏路由 `Profile`、`ProfileAccount`、`ProfileHealth`；重构 `apps/native/src/pages/user/UserScreen/` 放大顶部头像至 76 dp（接入 `useUserAvatar` 与称呼优先展示 `profile.name || username`），重组双分组菜单（第一组「个人资料」「历史记录」「权限设置」，第二组「语言设置」「意见反馈」「关于」，「关于」暂留未开放提示），确认 `typecheck` 通过。
- [x] 4.2 实现 `apps/native/src/pages/user/ProfileScreen/`（去卡片化全宽平铺只读展示页：居中放大头像、「账号资料」与「健康资料」双分组及各自「编辑」入口），并在 `zh-CN.json` 补齐中文文案，不添加 Demo 之外的文字说明或免责声明。
- [x] 4.3 实现 `apps/native/src/pages/user/ProfileAccountScreen/`：顶部头像预览与两行四列底部抽屉（默认头像调用 `DELETE`、6 项预设上传静态 PNG、自定义调用 `expo-image-picker` 1:1 裁切并校验 ≤ 5 MiB 后 `PUT` 上传，即时同步三页头像）；下方「账号与安全」互斥展开「修改账号」与「修改密码」表单（本地校验、防重提交、区分 401/409/422/429 安全提示、成功后调用 `clearRevokedSession()` 跳转 `Login` 并预填新账号），补充表单校验与提交流程单元测试。
- [x] 4.4 实现 `apps/native/src/pages/user/ProfileHealthScreen/` 及 `profilePatch.ts`（顶部真实填写提示条、姓名、男女图标单选卡片＋清除、单日历出生日期、双列滚轮身高／体重、高血压／糖尿病三态凹槽分段胶囊且缺键默认「不清楚」、最多 200 字多行其他病史与清空计数、差量 `PATCH` 提交并写回缓存），补充 `profilePatch.ts` 差量与三态单元测试并确认 `pnpm --filter @health-cv-app/native run test` 通过。
- [x] 4.5 同步更新 `docs/development/frontend-development.md` 中关于「我的」页与个人资料／账号安全开放状态的对应说明。

## 5. 联调与视觉对比验证

- [x] 5.1 运行 `pnpm --filter @health-cv-app/cloud-client run typecheck && pnpm --filter @health-cv-app/cloud-client run test && pnpm --filter @health-cv-app/native run typecheck && pnpm --filter @health-cv-app/native run test`（以及 `packages/cloud-sync` Kotlin 单测），确认全部通过。
- [x] 5.2 重新构建 Android Debug 包并在模拟器登录测试账号（`test-user-01`），与本地 `docs/design-demo`（端口 `4173`）逐页截图对比：「我的」页（76 dp 头像、称呼与重组双分组菜单）、`Profile`、`ProfileAccount`（头像抽屉预设上传／恢复默认／相册 1:1 裁切、互斥改账号与改密码表单）、`ProfileHealth`（性别单选、出生日期单日历、身高体重滚轮、三态病史差量保存），并实测改密或改名后自动清会话跳转登录且退出后无跨账号头像残留。
