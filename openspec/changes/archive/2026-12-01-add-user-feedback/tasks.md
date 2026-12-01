# Tasks

## 1. 云端客户端反馈接口封装

- [x] 1.1 在 `packages/cloud-client/src/types/dto/request.ts` 与 `response.ts` 新增 `Req.Feedbacks`（`FeedbackCategory`、`CreateFeedbackRequest`、`FeedbackListParams`）与 `Rsp.Feedbacks`（`FeedbackReply`、`FeedbackDetail`、`FeedbackPage`）DTO，并新增 `packages/cloud-client/src/apis/feedback.ts` 实现 `POST feedbacks`（白名单字段与可选空白归一 `null`）和 `GET feedbacks` 分页查询，在 `packages/cloud-client/src/index.ts` 导出 `feedbacks`；确认 `pnpm --filter @health-cv-app/cloud-client run typecheck` 通过。
- [x] 1.2 在 `packages/cloud-client/tests/` 补充反馈提交、分页响应保留 `reply: null` 与单条官方回复及错误不泄密行为的单元测试，确认 `pnpm --filter @health-cv-app/cloud-client run test` 通过。

## 2. design-demo 意见反馈分类同步

- [x] 2.1 更新 `docs/design-demo/account-pages.js`、`docs/design-demo/app.js` 与 `docs/design-demo/styles.css`，在意见反馈表单「历史反馈」下方、「联系邮箱」上方新增三选一「反馈类型」（`功能建议` 默认选中、`问题反馈`、`其他`），保持去卡片化全宽平铺分组视觉风格且不新增多余说明文案或免责声明；提交草稿与新置顶演示记录同步保存所选分类。
- [x] 2.2 同步更新 `docs/design-demo/AGENTS.md` 与 `docs/design-demo/README.md` 中的意见反馈描述，并在端口 `4173` 打开 `#feedback` 检查分类切换、邮箱校验、历史反馈展开／分页与提交流程正常。

## 3. 原生查询层、路由与登录门控

- [x] 3.1 在 `apps/native/src/app/query/keys.ts` 与 `apps/native/src/app/query/resources.ts` 新增认证代次隔离的 `feedbacks(query)` 分页查询与 `createFeedback()` mutation（`retry: false`，提交成功失效当前代次 `feedbacks` 缓存），并补充对应单元测试验证作用域隔离与缓存失效通过。
- [x] 3.2 在 `apps/native/src/app/navigation/types.ts`、`RootNavigator.tsx` 注册无底栏独立路由 `Feedback`，并更新 `apps/native/src/pages/user/UserScreen/UserScreen.tsx` 移除原反馈入口的未开放弹窗：未确认登录时跳转 `Login`，已确认登录时跳转 `Feedback`，确认 `pnpm --filter @health-cv-app/native run typecheck` 通过。

## 4. 原生意见反馈页实现

- [x] 4.1 在 `apps/native/src/pages/user/FeedbackScreen/` 实现 `feedbackValidation.ts`（邮箱可选格式校验、500 字非空正文校验与分类默认管理）、`feedbackMessages.ts` 及 `useFeedbackHistory.ts`（默认收起、首次展开按分页读取、按 `feedbackId` 去重追加、加载／空态／失败重试与退出登录清空），补充对应单元测试并确认 `pnpm --filter @health-cv-app/native run test` 通过。
- [x] 4.2 实现 `FeedbackScreen.tsx` 与 `styles.ts`（及 `zh-CN.json` 中文资源）：还原 design-demo 去卡片化全宽平铺风格，包含顶部可折叠评论回复式「历史反馈」（含最小高度 220 dp 的内部滚动、状态标识、单条「心沐官方团队」回复、触底／点击加载更多）与下方表单（三选一分类、选填邮箱及行内错误提示、500 字计数多行输入框、自动读取 `appVersion` 的防重「提交」按钮及统一 Toast 反馈），确保键盘不遮挡输入且不添加 Demo 之外的文字说明或免责声明。
- [x] 4.3 同步更新 `docs/development/frontend-development.md` 中关于「意见反馈」入口开放状态的说明，确保文档与实现一致。

## 5. 联调与视觉对比验证

- [x] 5.1 运行 `pnpm --filter @health-cv-app/cloud-client run typecheck && pnpm --filter @health-cv-app/cloud-client run test && pnpm --filter @health-cv-app/native run typecheck && pnpm --filter @health-cv-app/native run test`，确认全部通过。
- [x] 5.2 在 Android 模拟器登录测试账号（`test-user-01`）并与本地 `docs/design-demo`（端口 `4173`）同页截图对比：游客点击反馈入口跳转登录、已登录进入反馈页默认收起态、历史反馈展开含官方回复与分页加载、非法邮箱拦截、提交反馈成功置顶及退出后清空历史，确认视觉效果与 Demo 一致且无多余文案。
