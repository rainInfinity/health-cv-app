# Proposal

## Why

`docs/design-demo` 已将「我的」页面升级为 76 dp 头像与重组后的双分组菜单，并新增开放平铺风格的个人资料展示页、账号安全编辑页（含 7 预设＋自定义裁切头像、互斥展开的改账号与改密码表单）与健康资料编辑页；同时服务端也已就绪修改账号、修改密码、私有头像 CRUD 及健康资料局部更新接口。需要在原生端打通完整的个人资料与账号安全能力，并沉淀通用滚轮选择组件供后续语言设置复用。

## What Changes

- **目标端**：原生应用（`apps/native`）与云端客户端（`packages/cloud-client`）；`docs/design-demo` 作为视觉与交互参照。
- **云端接口与认证联动（`packages/cloud-client` + `apps/native/src/app/auth`）**：
  - 补齐 `PATCH /api/v1/{channel}/users/me/username`、`POST /api/v1/{channel}/users/me/password` 及 `PUT/GET/DELETE /api/v1/{channel}/users/me/avatar` 接口（头像读取携带 Bearer 鉴权，不将令牌放入 URL）。
  - 修改用户名或修改密码成功后，遵守服务端 `authVersion` 全端失效语义：主动清除本地凭证、健康／资料与头像缓存并跳转登录页，不因旧凭证 401 触发循环刷新；失败按 401/409/422/429 分别反馈安全中文提示。
- **「我的」页重组（`UserScreen`）**：
  - 顶部头像放大至 76 dp，已登录态展示用户真实头像（无头像时使用默认头像）及优先展示健康资料称呼 `profile.name`（未填写时回退展示账号 `username`），点击账号区或「个人资料」进入 `Profile`。
  - 菜单重组为两组：第一组「个人资料」「历史记录」「权限设置」（移除原独立通知设置入口），第二组「语言设置」「意见反馈」「关于」（图标与右侧辅助值对齐 Demo；尚未落地的设置子页在 `migrate-account-settings-and-about` 中承接）。
- **共享输入组件沉淀**：
  - 新增通用底部滚轮选择组件 `WheelPicker`（支持单列／双列整数＋小数、单位展示与清除入口，后续供「语言设置」直接复用）。
  - 抽取单日选择日历弹窗（复用既有六行日历与年月日面板切换交互）用于出生日期编辑。
- **新增个人资料三页（去卡片化开放平铺风格）**：
  - `Profile`（个人资料展示页）：顶部居中放大头像，下方平铺「账号资料」「健康资料」两组及各自「编辑」入口。
  - `ProfileAccount`（编辑账号资料页）：
    - 头像通过底部两行四列抽屉提供 7 项预设＋「自定义」：其中 6 个非默认预设打包为 512×512 PNG 静态资源并在确认时调用 `PUT /users/me/avatar` 上传，「默认」调用 `DELETE /users/me/avatar` 恢复空头像；「自定义」接入 `expo-image-picker` 原生 1:1 裁切后上传。
    - 下方「账号」与「登录密码」两个表单在页内互斥展开、独立提交，不设页底统一提交按钮。
  - `ProfileHealth`（编辑健康资料页）：顶部保留真实填写准确性提示条；提供姓名、性别（男／女图标单选卡片）、出生日期（单日历弹窗）、身高／体重（双列滚轮 Sheet，带清除）、高血压／糖尿病三态凹槽分段胶囊（「无／有／不清楚」；服务端未返回该键时原生默认选中「不清楚」，避免隐式覆盖为 `false`）与其他病史多行输入框；保存时按 `PATCH /users/me/profile` 仅提交差量字段。
- **全局迁移约束**：不添加 design-demo 中不存在的文字说明或免责声明；完成后在 Android 模拟器与本地 design-demo（`4173`）同页截图对比视觉效果。

## Capabilities

### New Capabilities
- `user-profile-management`: 为已登录用户提供个人资料展示、私有头像更换（预设静态图上传、恢复默认与相册 1:1 裁切上传）、互斥展开的账号／密码修改以及健康资料差量编辑能力。

### Modified Capabilities
- `cloud-api-access`: 新增修改账号、修改密码与私有头像上传／鉴权获取／删除接口。
- `app-auth-session`: 改名或改密成功后统一清理本地令牌、资料与头像缓存并引导重新登录，阻断旧令牌刷新循环。
- `native-product-pages`: 重组「我的」页 76 dp 头像、称呼展示与两组菜单布局，开放个人资料入口。
- `native-app-shell`: 根导航栈新增无底栏 `Profile`、`ProfileAccount`、`ProfileHealth` 路由。

## Impact

- **受影响代码**：`packages/cloud-client/src/`、`apps/native/src/app/auth/`、`apps/native/src/app/query/`、`apps/native/src/app/navigation/`、`apps/native/src/shared/components/`、`apps/native/src/pages/user/`、`apps/native/assets/`。
- **原生依赖与发版**：需新增 `expo-image-picker` 原生依赖（用于自定义头像选图与 1:1 裁切），须随新 Android APK 基准发布；建议与 `migrate-account-settings-and-about` 合并发布一次新基准包。
- **前序依赖**：依赖 `migrate-trends-and-history-records` 提供的 `HistoryRecords` 路由与 `add-user-feedback` 提供的 `Feedback` 路由。
