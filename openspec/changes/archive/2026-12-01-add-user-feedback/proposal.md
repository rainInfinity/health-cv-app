# Proposal

## Why

原生应用的「意见反馈」入口目前仍为未开放占位弹窗，而服务端已完整提供用户反馈提交、分页历史查询与单条官方回复接口（`POST/GET /api/v1/{channel}/feedbacks`），`docs/design-demo` 也已完成反馈页面布局与历史反馈折叠列表设计。需要将意见反馈功能接入原生与 `cloud-client`，并同步为 `docs/design-demo` 补齐后端必填的反馈分类选择，保持两端设计一致。

## What Changes

- **目标端**：原生应用（`apps/native`）、云端客户端（`packages/cloud-client`），并**同步修改 `docs/design-demo`** 的意见反馈页与说明文档。
- **云端接口封装（`packages/cloud-client`）**：新增 `feedbacks` API 模块与请求／响应 DTO，封装 `POST /api/v1/{channel}/feedbacks`（`category`、`content`、可选 `contact`、`appVersion`）与 `GET /api/v1/{channel}/feedbacks`（`offset`、`limit` 分页，含 `reply` 单条官方回复）。
- **设计稿同步（`docs/design-demo`）**：在意见反馈表单中补充后端必填的三选一反馈类型（`problem` 问题反馈、`suggestion` 功能建议、`other` 其他，默认选中一项），保持现有去卡片化开放平铺风格与历史反馈样式不变；不新增多余提示文案或免责声明。
- **原生「意见反馈」页（`FeedbackScreen`）**：
  - 入口从「我的」页触发；未登录点击时引导进入现有登录流程，登录后返回，不以匿名请求受保护接口。
  - 顶部提供默认收起、可点击展开／收起的评论回复式「历史反馈」列表（每条展示提交时间、状态标识、正文及至多 1 条「心沐官方团队」回复），首次展开按分页读取最新记录，向上滑触底加载更多，提交新反馈成功后置顶展示并刷新列表。
  - 下方提供分类选择（`problem`／`suggestion`／`other`）、选填联系邮箱（实时格式校验）、必填 500 字反馈内容（实时字数计数）与底部提交按钮，提交时自动附带当前应用版本号 `appVersion`，防止重复提交并以统一 Toast 反馈结果。
- **全局迁移约束**：不添加 design-demo 中不存在的文字说明或免责声明；完成后在 Android 模拟器与本地 design-demo（`4173`）同页截图对比视觉效果。

## Capabilities

### New Capabilities
- `user-feedback`: 为已登录用户提供带分类的意见反馈提交、可选邮箱校验以及可展开分页浏览的历史反馈与官方回复能力，并同步对齐 design-demo。

### Modified Capabilities
- `cloud-api-access`: 新增普通渠道用户反馈创建与分页列表接口及对应 DTO 契约。
- `native-product-pages`: 开放「我的」页意见反馈入口，移除未开放占位弹窗并接入登录门控。
- `native-app-shell`: 根导航栈新增无底栏 `Feedback` 页面路由。

## Impact

- **受影响代码**：`packages/cloud-client/src/`、`apps/native/src/app/navigation/`、`apps/native/src/app/query/`、`apps/native/src/pages/user/`、`apps/native/src/app/i18n/locales/zh-CN.json`、`docs/design-demo/`。
- **后端与原生依赖**：对接已有服务端反馈接口，无新增原生依赖，可通过 Pushy PPK 热更新发布。
- **与后续 Change 关系**：本 Change 先通过既有「我的」页反馈入口挂载；待 `migrate-profile-and-account-security` 重组「我的」页菜单与图标时沿用该路由。
