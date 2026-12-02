# Android 无扰式被动采集协议

## 启用、权限与服务

只有用户明确启用并满足相机、通知条件后，Android 前台服务才等待新的真实解锁机会。进入页面、读取快照、保存配置或收到深链都不会启用服务；离页只解除 UI 订阅，不停止服务。拒绝相机、拒绝通知或关闭通知渠道分别报告 `CAMERA_PERMISSION_DENIED`、`NOTIFICATION_PERMISSION_DENIED`、`NOTIFICATION_CHANNEL_DISABLED`，不会启动服务或打开相机。系统未在限定时间确认服务启动时报告 `FOREGROUND_SERVICE_START_TIMEOUT`，不假报运行中。

产品无扰启用前须确认登录身份和匹配模型，调用 `setProductContext({ serviceBaseUrl, channel, userId })` 固定归属；原生实际启用及每次真实解锁再次校验认证资格和撤权代次。运行中的无归属本地服务不能被产品接管，需先明确关闭；底层客户端保留 `setProductContext()` 清空产品上下文的协议，应用层已移除独立开发 Tab 入口。

系统「忽略电池优化」白名单可通过 `isIgnoringBatteryOptimizations()` 查询，并可通过 `requestIgnoreBatteryOptimizations()` 在当前 `Activity` 上串行拉起系统 `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` 授权弹窗（不支持时兜底 `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`，Android 6.0 以下或已忽略直接返回 `true`，结束后重查真实白名单状态）。厂商私有后台活动设置与系统电池优化白名单、Android 运行时权限均分开，应用不能通用地读取或授予，仍需用户在系统应用设置中手动管理。启用前弹窗按当前设备品牌提供简短后台设置指引，并提供「继续开启」与「打开应用设置」两个操作；点击「继续开启」且当前未忽略电池优化时先触发一次系统忽略电池优化申请（拒绝或无法拉起不阻断后续相机、通知授权与服务启用），仅点击「打开应用设置」或取消均不启用服务。

状态依次如实报告 `disabled`、`starting`、`waiting`、`observing`、`measuring`、`stopping` 和 `failed`。持续通知使用静默渠道，提供“关闭无扰采集”操作；普通关闭、系统停止、进程死亡或普通启动不会自动恢复，需用户重新启用。唯一例外是用户本次明确确认的同进程热更新交接，规则如下。

## 解锁机会与周期

真实 `USER_PRESENT` 只提供启动候选：服务已启用、权限和通知条件有效、周期满足、没有正在处理的机会且相机可用时才启动。仅唤醒屏幕、周期自然到期、观察超时或相机忙都不会启动、排队或重试。

`intervalSeconds` 是两次机会首帧之间的最短周期，原生未覆写默认值在Release为600秒（10分钟）、Debug本地测试为30秒。周期满足后仍须新的真实解锁，不是定时自动开相机。每次机会首帧回调时记录 `SystemClock.elapsedRealtimeNanos()` 作为周期锚点；首帧前失败不占周期，交付首帧后即使无人脸或随后中断仍占周期。墙上时钟变化不影响周期。

`PassiveCaptureConfig.measurementDurationSeconds` 是人脸就绪后的正式测量时长，原生未覆写默认12秒；产品前端在启用无扰前统一通过 `setConfig()` 下发 `intervalSeconds = 600`、`measurementDurationSeconds = 10`，覆盖设备本地可能留存的旧自定义值。主动仍为30秒，频谱算法统一3秒窗口、1秒步长，SNR门槛保持3 dB。旧默认周期7200秒和时长30秒分别一次迁移至新默认，其他自定义值保留；旧版本未记录配置来源，无法区分恰好等于旧默认的人工配置。默认周期不写入持久键，避免Debug默认污染Release。读取或迁移设置不启用服务；非法配置仍返回错误。完整频谱首窗理想连续输入约需6.5秒，较短会话可能只有逐搏初步值或始终没有合格结果，不延长检测或补造读数。

## 共用内核与独立生命周期

服务在自身生命周期下创建共用 `RPPGSession`，复用主动 RPPG 的算法与结果存储，各会话的状态、配置、算法实例和相机租约独立。CameraX 仅绑定 `ImageAnalysis`，不创建 `Preview`、隐藏 `Surface`、视频临时文件或 JavaScript 实时波形订阅；不录音。正常产品产物交给独立后台同步，无产品上下文的本地产物不交付。

会话启动时开始有界观察计时，默认上限 5 秒，包含相机绑定时间。连续满足共用就绪条件后才开始正式计时；观察帧不回填。正式目标从就绪状态转换的单调时刻起算；丢脸或 ROI 失效时不复用旧颜色样本，按共用算法切段，但不延长截止时刻。

等待期间相机关闭；主动 PPG、主动 RPPG 和被动会话通过相机租约互斥，占用时返回 `CAMERA_BUSY`，不抢占或改用另一镜头。传感器独立采集，不因被动服务的启停而停止。被动服务不依赖 React 页面、主动 runtime 或波形订阅，应用切到后台不等同于关闭服务，实际可执行性仍受 Android 与厂商策略约束。

服务通过低频 `PassiveCaptureSnapshot.latestInstantHeartRate` 提供共用逐搏估计器的合格结果或失效清空，不逐搏刷新通知。切段、过期、锁屏／关闭、会话结束和新会话边界不沿用旧值，旧代次不能污染当前会话。每个新合格RR经原生有序记录队列另存 `beat.csv`，不依赖页面订阅；逐搏不计入频谱平均或最终频谱结论。算法与文件字段见 [RPPG逐搏瞬时心率](android-rppg.md#逐搏瞬时心率)。

## 同进程热更新交接

`createUpdateReloadClient()` 提供只读 `getSnapshot()`、低频 `subscribe()`、`prepareReload()`、`cancelReload(token)` 和 `completeHandoff()`。快照为 `{ busyReason, reloading }`；忙碌原因使用稳定代码。快照仅供呈现，不能替代真正重载前的原子准入。准备成功才返回不透明令牌，失败抛带 `code` 的结构化异常；应用业务还须先冻结检测准备及当前轮云端写入／结果等待。

主动 PPG、RPPG、独立传感器的真实在途命令、相机持有、样本／文件收尾均阻止重载。命令在 Nitro Promise 调度前登记，资格取得后拒绝新采集；资源登记只补充更新互斥，不取代原有相机、传感器或会话所有权。原生忙碌代码包括 `PPG_COMMAND`、`RPPG_COMMAND`、`SENSOR_COMMAND`、`CAMERA_ACTIVE`、`SENSOR_ACTIVE`、`PPG_FILES_PENDING`、`FILES_PENDING`、`RPPG_SYNC_BUSY` 和 `PASSIVE_*`。同步与认证刷新通过公开 `RPPGUpdateGate.tryAcquireBusiness()` 整链持有资格，文件间隙也不放行；暂停且无在途操作的记录不持有资格。

无扰只有实际处于 `waiting` 时允许协调关闭。更新与真实解锁进入同一服务串行边界：解锁已经取得会话资格，则更新拒绝且不停止该会话；更新先取得资格，则停止接受后续解锁并关闭通知和等待服务。`starting`、`observing`、`measuring`、`stopping` 及仍未释放资源的失败态均拒绝，不排队等待、不为更新中断测量，也不在业务结束后自动重启。准备失败由原生撤销已取得资格；没有确认服务关闭时不返回成功令牌。

准备成功后，原生只在当前进程保存一次性令牌、此前实际开启事实及同一份配置，并清理旧 JS 的无扰状态监听。新根重新订阅真实快照；`completeHandoff()` 核对新环境与原生前台事实，首次前台尝试前消费恢复资格，等待实际启动回执后释放重载门控。新根或前台重复通知最多恢复一次；后台只保留待前台交接，不强开相机前台服务。恢复沿用每次正常启用的新周期，只进入等待，下一次新的真实解锁才可打开相机，不恢复旧会话、旧逐搏值或错过的解锁。

产品等待意图还保留原归属及授权代次，恢复前再次校验原账号资格。退出、换号或明确关闭同步撤销旧恢复意图；迟到的重载回调及重新登录都不能自动启用。普通进程启动仍不恢复无扰。

重载调用失败时，仍可工作的旧环境使用 `cancelReload(token)` 消费同一资格恢复等待；后台取消同样延至前台。应用须重新连接已清理的无扰监听并刷新真实快照。恢复不会请求新权限或重复厂商设置说明；权限、通知或渠道失效时返回真实失败并保持关闭，资格已消费，不因后续前台通知反复尝试。显式关闭撤销尚未消费的恢复意图，迟到通知不能重新开启。无扰原本关闭时，交接只释放门控，不启动服务。

令牌和开启事实不写入偏好、文件或长期任务队列，进程终止即丢失；普通创建客户端、保存配置、页面切换及普通启动不产生恢复资格。SDK、新 Nitro 接口或 Kotlin/C++ 改动必须随新的兼容基准 APK 发布，不能向旧原生包仅下发依赖新接口的 JS 更新。

## 终止与结果查询

RPPG 文件路径、字段、时间精度、完整发布条件及全部合法终止原因统一见 [RPPG 文件 schema 与完整发布](android-rppg.md#文件-schema-与完整发布)，不在此重复定义。

- 观察期收到过相机帧但未就绪：可发布 `termination=observation_timeout`、`signalStatus=no_waveform` 的完整结果，CSV 只有表头。
- 观察期没有任何相机帧：以 `NO_CAMERA_FRAMES` 失败，不发布空成功结果。
- 首帧后锁屏、关闭服务等合法生命周期中断：可发布 `source=passive`、`termination=interrupted` 的完整结果，信号结论按实际样本记录。
- 算法、输出初始化、写入或收尾等技术失败：不发布完成产物，临时或不完整目录不可查询。

`PassiveCaptureClient` 提供服务快照、通知设置、忽略电池优化查询与申请、启停和配置保存；`listArtifacts()` 返回共用 `RPPGArtifact`，包含来源、终止原因、信号结论、样本计数及文件引用。被动来源为 `passive`。新v2会话包含 `session.json/pulse.csv/hr.csv/beat.csv`；旧v1三件套仍可查，不补造逐搏序列。

`listVideoArtifacts()` 独立查询升级前已完成且可读的 `PassiveVideoArtifact`，保留真实宽高、时长、大小和内部 `files/passive-capture/<sessionId>/video.mp4` 路径。旧视频仅供历史查询，不重编码、不迁移、不删除、不转换为 RPPG，也不再生成新录像。新 RPPG 结果保存在 `Android/data/com.healthcvapp.mobile/files/acquisition/rppg/`，查询合并已有内部结果；仅新的可信正常产品四文件具备同步资格，旧文件与无归属本地产物不自动补传，所有文件不自动清理。外部目录不需要新增存储权限，卸载仍会删除，不等于公共共享存储。

公共路径和原子文件操作由 `AcquisitionPaths`／`AcquisitionFileStore` 维护；历史视频的媒体轨检查与扫描由 `PassiveVideoArtifactStore` 负责。新会话由共用 `RPPGSession`／`RPPGArtifactStore` 持有相机并发布完整结果，不经过旧视频 `Finalize` 路径。

应用已移除独立「开发」Tab 与本地历史调试页；本地 RPPG 产物与旧视频仍保留在各自目录中，可供 `PassiveCaptureClient` 查询或通过 ADB 核查，不直接进入首页或云端健康历史。

## 原生后台同步与退出

每轮从启用时的原生绑定复制归属，在正式会话前保存内部上下文；正常定稿、四文件发布及相机释放后，`RPPGDeliveries` 在独立 IO 作用域交付，不依赖 React、JS 订阅或页面焦点。采集可回到等待，后续解锁不等待网络。普通关闭无扰只停止采集和中断当前未完成会话，先前已正常登记的同步可继续，文件保留。

服务声明 `camera|dataSync` 及 `FOREGROUND_SERVICE_DATA_SYNC`，但等待／采集本身只启用 camera 用途。同步执行器通过公开 `RPPGBackgroundExecution.tryAcquireDataSync()` 借用实际宿主，使用 Android 公共前台服务 API 加上 dataSync 并复用同一静默通知；执行句柄结束立即撤销 dataSync。普通关闭时若已有上传，可降为仅 dataSync 的短时宿主，写链结束停止，不保持相机服务或重新开启采集。通知只表达文件正在同步，不显示健康数据或宣称有效心率。没有采集宿主时的主动上传由同步模块提供合法的短时 dataSync 服务；平台拒绝启动不能伪装成立即执行。

预算、有时限唤醒锁、断网暂停及恢复 Worker 由同步模块持有；采集不在等待网络期间占用相机，也不通过重启相机服务取得执行资格。Android 15 宿主 dataSync 超时调用已注册取消处理器，撤销恢复意图并关闭无扰；不会自动复活采集。实际服务类型切换与厂商后台行为仍须真机验证。

退出先由认证权威推进代次，调用公开 `RPPGProductAccess.revoke(context)` 同步关掉新解锁及更新恢复资格，再取消／暂停旧账号同步，并等待 `suspend close(context)` 的相机和文件关闭屏障。关闭失败保留真实失败和可重试资源，撤权不回滚；其他账号不能接管旧文件。原账号重新登录只恢复其可恢复同步项，不自动启用无扰。

## 操作与真机边界

入口、真实解锁输入和文件核查见 [Android 开发手册](../development/android-development.md)。真机需记录机型／厂商、Android 与 API、应用版本及 target SDK、权限／通知渠道和后台设置，并分别检查：

1. 短周期真实解锁、页面外运行、周期内重复解锁抑制，以及周期到期但没有解锁时不启动。
2. 发布默认600秒实际等待后的解锁机会；Debug默认30秒只用于本地操作检查，不替代发布周期。
3. 观察／测量中锁屏、等待／测量中通知关闭、系统停止及进程重启后的相机释放、不自动恢复和完整结果查询。
4. 完整结果的来源、终止原因、信号结论、窗口均值及逐搏序列；历史视频不增加、不被替换。
5. 实际信号质量、逐搏初步值与频谱结果的区别，以及独立参考仪器的时间对齐与误差。

模拟器素材不代表人体信号；厂商后台兼容、长期等待、颜色／性能和心率准确性仍需真机验证，不能由文件存在或初步 bpm 推导医学有效性。
