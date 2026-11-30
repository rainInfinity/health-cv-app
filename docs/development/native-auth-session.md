# Native 认证会话与服务端缓存

## 显式运行配置

应用只在同时提供 `EXPO_PUBLIC_API_BASE_URL` 和 `EXPO_PUBLIC_CHANNEL` 时组装云端服务。服务地址为不含 `/api/v1` 的 HTTP(S) 根地址；渠道为普通渠道，不能是 `manager`，不从系统语言、时区或机型推断。模板为 `apps/native/.env.template`，本机可用已忽略的 `apps/native/.env` 覆盖；账号、密码和令牌不得放入 Expo 公开环境变量。

缺少任一配置时仍可浏览产品页，但不创建默认 API 客户端、不猜测恢复作用域，登录／注册提交禁用且不额外显示配置错误。配置存在时，`apps/native/index.ts` 在注册根组件前导入 `src/app/bootstrap.ts`，组装唯一 SDK、原生 cloud-sync 会话端口、旧 SecureStore 只读／清理适配器与 QueryClient，并启动一次受控恢复，不依赖页面挂载。

## 认证状态与凭据

认证 Nano Store 仅公开 `restoring`、`anonymous`、`authenticated`、`unavailable`；身份已确认时仅含 `userId`、`username`。Android `NativeSessionBroker` 是唯一可写会话权威，拥有认证代次、凭据版本、账号确认与刷新。前台 `app/auth/session.ts` 只投影原生公开状态，不保存 Refresh Token，不自行调用 SDK 登录、刷新或登出。

完整令牌对、凭据版本、刷新意图和迁移标记保存在应用 `noBackupFilesDir` 内的一条 AES-GCM 原子记录中，密钥来自 Android Keystore；服务地址／渠道参与文件身份和加密附加认证数据。普通 SharedPreferences 只保存服务配置、代次及撤权墓碑，不保存凭据。读写失败不回退到普通文件、MMKV、Query 或日志。

升级时前台仅通过 Expo 公共 SecureStore API 读取旧 JSON。`importLegacy` 原子提交新令牌对与 `takenOver`，账号确认后仍不开放后台；先删除旧副本，再 `completeMigration`。`migrationStatus {beginCleanup:true}` 持久关闭交接资格，保证删除失败或中断时后台也暂停。已接管时永不再次读取／导入旧 Token，退出只清除令牌，保留接管标记。`createLegacyCredentialStore` 没有写入 API。

无记录进入 `anonymous`。进程重建读取凭据后必须重新确认账号；暂时网络失败保留凭据，公开 `unavailable`。刷新请求发出前持久记录一次性 Refresh 使用意图；超时、回执或持久替换未知均保留 `refresh-indeterminate`，包括重启也不自动重试旧 Refresh，须用户重新认证。明确 Refresh 失效则撤权并清除令牌。

前台恢复仅合并同一轮在途调用，确认结束后释放单飞引用。首次网络失败后，用户点击“重新检查”会重新确认原账号；已完成的旧凭据交接不重复执行。刷新结果不确定仍须重新登录，不因此重试旧 Refresh。

## 刷新、退出与迟到结果

前台和后台只在明确 `401 / INVALID_TOKEN` 时请求同一个原生单飞刷新。成功整对落盘后才推进凭据版本；迟到旧版本 401 直接使用新版本，原业务最多重发一次。403、其他 401 不触发认证刷新。原生只读 GET 允许 OkHttp 恢复失效连接；创建、上传、提交、登录和令牌轮换仍禁用传输自动重放，不增加通用业务重试。所有请求禁用重定向，请求和整轮均有界；刷新整链持有原生热更新业务资格。

前台 `runProtected` 仍是业务唯一认证入口，每次从 broker 取得短期 Access 引用，通过 `CloudRequestOptions.accessToken` 限定到本次 HTTP 调用；普通 Store 和 SDK 的全局 Token 来源不持有凭据。取消只中止当前等待者，不取消其他人共享的原生刷新。认证代次变化会中止旧请求并清理对应缓存，迟到响应不得回写新会话。

退出／换号先推进原生代次及持久撤权墓碑，同步撤销新解锁和热更新恢复资格，再通知同步内核取消 IO、暂停旧项，并等待公开采集关闭屏障。最后清除凭据并尽力远端撤销。刷新中退出只将迟到新 Refresh 私用于远端撤销，绝不落盘或发布；其他账号不能恢复旧项，同账号重新确认可恢复同步，但任何登录都不自动开启采集。

退出尽力使用最新 Refresh Token 请求远端撤销，本地清理与远端确认分别返回结果：

- 本地删除失败返回 `credentialDeletion: failed`，状态为 `unavailable`，不得呈现为本地退出成功。
- 远端网络失败不阻止本地退出，但不得呈现为已确认撤销。
- 相机或文件关闭失败返回 `acquisitionClosure: failed`，旧账号资格仍已撤销，不能声称资源已释放；后续可重试退出关闭。
- 丢弃旧 Access Token 不代表服务端立即撤销已签发的 Access Token。

## 受保护缓存与产品展示

受保护查询仅在当前代次身份已确认时启用，按服务根地址、渠道和会话代次隔离，并经 auth 入口传递取消信号。退出／换号只清理匹配的受保护查询和变更，不删除其他服务、渠道、代次或设备偏好。通用缓存时效、联网行为及文件保留归 [前端开发约定](./frontend-development.md#4-查询缓存与文件保留)。

注册、登录、刷新、登出直接消费原生命令结果，不进入通用 QueryCache 或 MutationCache。资料 PATCH 仅提交明确字段，成功后用服务端完整资料替换当前代次缓存。

仅 `authenticated` 查询和展示当前账号、渠道的真实健康记录；`anonymous`、`restoring`、`unavailable` 不显示受保护健康读数。认证切换时已打开详情同步清空，迟到响应不恢复旧内容；健康记录由 Query 管理，不以本地 mock 或采集结束事实替代服务端结果。

## 登录、注册与退出反馈

本地表单校验使用内联字段提示；请求错误使用结果 Toast，不写入字段错误。登录、注册分别显示过程文案，提交锁同时阻止按钮与键盘重复提交。登录成功只返回发起登录的原页面，保留原Tab、历史筛选或准备上下文，不重置到“我的”或自动开始检测。注册成功返回登录页并预填用户名，保留登录前的原来源。

认证过程与结果 Toast 均不显示关闭控件，不通过横向滑动或系统返回关闭。加载过程不可点外部关闭，也不自动过期；结果允许点击外部蒙版关闭，点击卡片本身不关闭。替换为结果后重新计时，成功默认1.5秒、错误默认3.5秒，并跨导航保留。点击外部仅关闭反馈，不取消认证操作。计时、关闭规则和通用加载外观遵循 [前端开发约定](./frontend-development.md#26-组件与统一反馈)，不为认证维护第二套加载动画或主题参数。

退出只在确认后开始。本地会话可先变为游客，但延迟中的退出命令仍占用操作区并显示“退出中…”，不允许从账号入口开始新登录；结果分别说明凭据删除失败、远端撤销未确认、成功或意外失败，不将远端未确认改写为成功撤销。

## 当前限制与维护检查

认证过程与结果使用共享居中 Toast，蒙版隔离页面返回、顶部模式切换及背景操作；结果可点外部关闭后恢复页面交互。Android 系统返回不关闭 Toast，也不传递给底层页面。Expo 开发菜单浮层不属于产品资源。完整软键盘弹起布局、实体设备表现及生产服务覆盖仍不完整。

在仓库根目录执行本地检查：

```sh
pnpm --filter @health-cv-app/native typecheck
pnpm --filter @health-cv-app/native exec tsc --project tsconfig.test.json
cd apps/native && node --experimental-strip-types --test tests/auth-session.test.cjs tests/credentials.test.cjs tests/resources.test.cjs tests/query-cache.test.cjs
cd android && ./gradlew :health-cv-app_cloud-sync:testDebugUnitTest --tests 'com.healthcvapp.cloudsync.auth.NativeSessionBrokerTest'
```

维护时关注前后台共享轮换、刷新未知落盘、交接中断、删除失败墓碑、退出中刷新、取消及迟到响应隔离。上述命令是维护入口，不代表已执行或通过；JVM 的凭据仓库和采集钩子是可控测试依赖，不代替 Android Keystore、实际关闭屏障、真实后台运行或服务联调。操作说明见 [Android 开发与验证](./android-development.md)，请求合同见 [普通渠道云端请求接口](./cloud-client-api.md)。
