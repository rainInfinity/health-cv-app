# Design: 意见反馈（原生 + cloud-client + design-demo 同步）

## Context

参见 [proposal.md](./proposal.md) 的背景与目标。服务端已提供普通渠道用户反馈接口（`POST /api/v1/{channel}/feedbacks`、`GET /api/v1/{channel}/feedbacks`），`docs/design-demo/account-pages.js` 已定义去卡片化开放平铺风格的意见反馈页（顶部可折叠评论回复式历史反馈＋底部邮箱与 500 字表单），但 Demo 表单缺少服务端必填的 `category` 分类选择，且原生与 `packages/cloud-client` 尚未接入。本设计同时覆盖 `cloud-client` 契约封装、原生页面实现与 `docs/design-demo` 表单同步。

## Goals / Non-Goals

**Goals:**
- 在 `packages/cloud-client` 封装无自动编排的反馈创建与分页查询接口。
- 在 `docs/design-demo` 与 `apps/native` 同步落地带三选一分类（`problem`／`suggestion`／`other`）的意见反馈表单，以及顶部默认折叠、展开后支持上滑分页浏览单条官方回复的历史反馈列表。
- 全程零新增原生依赖，支持 Pushy PPK 热更新；严格不新增 Demo 之外的文字说明或免责声明。

**Non-Goals:**
- 不接入管理端反馈查询／回复接口（`manager/feedbacks`），不实现截图上传、工单流转、编辑／删除反馈或用户追问。
- 不在本变更中重组「我的」页菜单排序或更换其他二级入口（仅将现有反馈入口接通至 `Feedback` 路由，菜单整体重组留待 `migrate-profile-and-account-security`）。

## Decisions

### 1. 反馈分类选择交互（原生与 design-demo 双端同步）
- **决策**：在「历史反馈」折叠区下方、「联系邮箱」上方新增「反馈类型」全宽分组，提供横向等宽三选一圆角标签／分段选项：`功能建议`（`suggestion`，默认选中）、`问题反馈`（`problem`）、`其他`（`other`）。
- **视觉语义**：沿用 `docs/design-demo` 开放平铺分组风格（`.profile-flat-group` + `.profile-flat-section`）；选中项使用浅青底（`brand.subtle`）、深青文字与边框（`brand.action`），未选中项使用画布底（`surface.canvas`）与次要文字色；不附带额外解释文案或免责声明。
- **同步范围**：同步更新 `docs/design-demo/account-pages.js`、`styles.css`、`AGENTS.md` 与 `README.md`，并在 Demo 演示历史反馈草稿与提交状态中保存所选分类，保持双端视觉和交互一致。

### 2. `packages/cloud-client` 反馈接口封装
- **决策**：新增 `packages/cloud-client/src/apis/feedback.ts`，在 `CloudClient` 公开 `feedbacks: FeedbacksApi`，提供：
  - `create(payload: Req.Feedbacks.CreateFeedbackRequest, options?: CloudRequestOptions): Promise<Rsp.Feedbacks.FeedbackDetail>` → `POST feedbacks`
  - `list(query?: Req.Feedbacks.FeedbackListParams, options?: CloudRequestOptions): Promise<Rsp.Feedbacks.FeedbackPage>` → `GET feedbacks`
- **白名单与规范化**：`create` 仅发送公开字段 `category`、`content`（trim 后）、`contact`（去除首尾空白后为空则传 `null`）、`appVersion`（为空则传 `null`），不发送额外未知字段；遵循单次请求不自动重试写入的原则。
- **DTO 原始语义**：保留服务端 `feedbackId`、`category`、`content`、`contact`、`appVersion`、`channel`、北京时间原字符串 `createdAt` 以及可空单回复 `reply: { content: string; repliedAt: string } | null`。

### 3. 原生查询层、分页与认证隔离
- **决策**：
  - 在 `apps/native/src/app/query/keys.ts` 与 `resources.ts` 增加 `feedbacks(query)` 查询与 `createFeedback()` mutation（`retry: false`），绑定当前 `[scope.serviceRoot, scope.channel, generation]`。
  - 原生页内由 `useFeedbackHistory` 管理展开态与增量分页：
    - 历史区默认收起，不主动发请求（或展开后才首次拉取第 1 页，避免用户仅打开反馈页提交时产生不必要列表请求；若已展开则随页加载）。
    - 每页按 `limit = 10`（服务端支持 `1–100`）按 `offset` 顺序加载；使用 `feedbackId` 去重合并，防止翻页期间新增记录造成重复项；触底或点击「加载更多」时拉取下一页，且加载期间防重。
    - 提交新反馈成功后，直接把服务端返回的 `FeedbackDetail` 置顶插入本地已展示列表，并同步使当前代次 `feedbacks` 查询缓存失效，同时重置分类（回默认）、清空邮箱与正文输入。
  - 认证状态变为非 `authenticated` 时，立即清空页面历史记录与草稿加载状态并阻断迟到响应写回。

### 4. 原生 `FeedbackScreen` 布局、版本读取与错误反馈
- **决策**：
  - 路由：`RootStackParamList` 新增 `Feedback: undefined`，在 `RootNavigator` 中配置无底栏页面；顶部导航栏沿用原生页面顶栏返回风格（标题「意见反馈」，左侧返回按钮）。
  - 入口门控：在 `UserScreen` 点击原反馈入口时，若 `authState.status !== 'authenticated'`，直接跳转 `Login` 页面；已登录则跳转 `Feedback` 页面。
  - 布局结构：与 Demo 完全对齐的浅灰页面底色（`surface.canvas`）＋全宽白底分组（无卡片外阴影与圆角框）：
    1. 顶部「历史反馈」可折叠白底全宽区块（左为浅青底气泡图标＋标题与总条数，右为「展开／收起」与旋转箭头）；展开后显示最小高度 220 dp、最大高度 280 dp 的内部滚动区（`nestedScrollEnabled`），包含加载中、空态、加载失败重试、评论回复列表与触底／点击加载更多。
    2. 表单区依次为「反馈类型」（三选一）、「联系邮箱」（行内右侧错误提示 `*请输入有效的邮箱地址`）、「反馈内容」（多行输入，高 160 dp，右下角 `x/500` 实时计数）与底部 90% 宽主按钮「提交」。
  - `appVersion` 读取：提交时优先通过 `getCloudSyncClient().collectClientMetadata()` 读取原生 `appVersion`（与既有 `client-metadata` 能力一致），若不可用则回退读取 `apps/native/app.json` 的 `expo.version`，不硬编码版本号。
  - 时间展示：通过 `shared/dateTime` 将服务端无时区后缀的北京时间 `createdAt` / `reply.repliedAt` 格式化为 `YYYY-MM-DD HH:mm`，不直接调用 `new Date(raw)` 依赖设备本地时区。
  - 反馈提示与隐私保护：提交过程展示禁用／加载态并防止重复点击；校验失败、网络错误或服务端 `422 / 429 / 500` 以统一 Toast 给出安全中文提示；不向控制台日志或错误提示写入正文、邮箱或官方回复内容。

## Risks / Trade-offs

- **[Android 嵌套滚动冲突]** → 历史反馈展开区作为整页 `ScrollView` 内的局部 `ScrollView`/`FlatList`（高 220–280 dp），启用 `nestedScrollEnabled` 并保留列表底部「加载更多」可点击按钮，即使在局部触底手势受限时仍可稳定翻页。
- **[与 `migrate-trends-and-history-records` 并存归档]** → 本变更在 `specs/native-product-pages/spec.md` 中对 `未开放业务只保留入口` 做 `MODIFIED` 时，同时保留趋势 Tab 与独立 `HistoryRecords` 入口描述，仅将反馈入口转为开放，避免与前序 Change 归档冲突。
- **[服务端 2000 字上限 vs 界面 500 字上限]** → 界面保持与 Demo 一致的 500 字上限（严格落在服务端 1–2000 字范围内），提交前做 `trim()` 校验，避免全空白文本触发 422。

## Migration Plan

1. 先落地 `packages/cloud-client` 反馈 API 与单测，并同步更新 `docs/design-demo` 反馈分类交互与说明文档。
2. 再落地原生查询层、路由、`UserScreen` 登录门控与 `FeedbackScreen` UI，运行 `typecheck` 与单元测试。
3. 在 Android 模拟器与本地 `docs/design-demo`（端口 `4173`）实测并截图对比（收起态、历史展开含官方回复态、邮箱格式校验态、提交成功置顶态），确认视觉与文案一致后可通过 Pushy PPK 热更新发布。
