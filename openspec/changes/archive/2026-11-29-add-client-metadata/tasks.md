# Tasks

## 1. 原生统一采集与公开入口

- [x] 1.1 在 cloud-sync 的 `metadata/` 模块实现 `ClientMetadataCollector`，按 design 的 v1 白名单读取设备、系统、实际安装包、主屏和硬件配置；补充定向原生测试，完成判据：返回类型、单位和来源符合规格，主屏读取不依赖 Activity，SoC 不支持及读取缺项为 null，不包含唯一标识或运行时性能字段。
- [x] 1.2 为现有 CloudSync Nitro 对象和 TS 客户端增加 `collectClientMetadata()`，公开 `ClientMetadata` 对象类型并生成绑定；完成判据：应用调用得到对象或 null 而非 JSON 字符串，可直接作为 SDK 元数据传入，`pnpm --filter @health-cv-app/cloud-sync run nitrogen` 生成所需绑定，cloud-sync 与 native 的 typecheck 通过。
- [x] 1.3 更新 `docs/architecture/code-organization.md` 中 cloud-sync 的任务快照职责及包边界；完成判据：文档说明原生采集器与两条提交路径复用，不将采集职责迁入 HTTP SDK 或 acquisition。

## 2. 指尖与血压提交接入

- [x] 2.1 在应用组装处注入采集函数，在 `cloudWorkflow.ts` 的必需文件上传完成后、首次提交前读取一次并附加 `clientMetadata`；同步更新 `measurement-cloud-workflow.test.cjs` 中完整请求断言，完成判据：指尖与血压均发送对象，原 measurement、文件顺序及重复通知仅提交一次的合同保持不变。
- [x] 2.2 在现有接触式合同测试中覆盖元数据不可用和读取期间取消／换号；完成判据：不可用时发送 null 且不阻断有效任务，迟到结果不继续旧轮提交，不新增自动重试或补传路径。
- [x] 2.3 更新 `docs/development/cloud-client-api.md` 的应用元数据字段与示例说明；完成判据：示例为对象并与 design 字段和类型一致，明确安装包版本、快照时机、未知值和后端不向普通查询返回元数据，保留通用 SDK 仍可省略或自定义对象的能力。

## 3. 面部与无扰持久提交接入

- [x] 3.1 为原生 `SyncWorkflow` 注入同一采集器，首次提交前将对象或明确 null 与提交意图一并保存到现有 JSON payload，并从保存后的记录构造请求；扩展 `SyncWorkflowTest`，完成判据：active 与 passive 提交均携带同结构元数据，四回执先于提交，真实 durationMs 包括 face 的零时长保持不变，原生路径无需 JS。
- [x] 3.2 在 `SyncWorkflowTest` 与 `SyncDatabaseTest` 覆盖保存后重开记录、恢复草稿复用对象／null，以及缺键旧记录的惰性采集；完成判据：恢复不重采已保存快照、不改 collectedAt，已提交／终态不补传，表结构和数据库版本不变，公开同步列表不暴露完整元数据。
- [x] 3.3 更新 `docs/development/acquisition-upload-protocol.md` 的接触式与 RPPG 提交说明，移除“不添加算法不需要的 clientMetadata”的旧限制；完成判据：文档区分任务留档与算法必需输入，说明首次提交前快照、RPPG 持久复用及缺项不阻断，不改变原文件和同步资格约定。

## 4. 定向集成验证

- [x] 4.1 在所有改动完成后集中运行针对本次改动的检查：cloud-sync 和 native 的 `typecheck`；在 native 下用 `pnpm exec tsc --project tsconfig.test.json` 编译后，仅运行 `pnpm exec node --experimental-strip-types --test tests/measurement-cloud-workflow.test.cjs`；在 `apps/native/android` 下运行 `./gradlew :health-cv-app_cloud-sync:testDebugUnitTest --tests 'com.healthcvapp.cloudsync.metadata.ClientMetadataCollectorTest' --tests 'com.healthcvapp.cloudsync.SyncWorkflowTest' --tests 'com.healthcvapp.cloudsync.SyncDatabaseTest'`；完成判据：上述定向检查通过，不以完整测试套件代替。
- [x] 4.2 使用包含新 Nitro 方法的 Android 安装包，在一台常规设备或模拟器上实际读取配置，核对型号、主屏尺寸及密度、安装包版本和字段类型，并确认前台桥接读取与无 Activity 的原生读取均可工作；完成判据：得到真实配置或明确 null，没有额外权限提示，测试传输捕获的两类提交正文使用 JSON 对象且不含禁止字段。普通任务查询不返回元数据，不将查询成功误当作后端已保存内容的证据；不扩展人体信号、长时间后台、多机型或性能测试，不在项目文档保存验收记录。
