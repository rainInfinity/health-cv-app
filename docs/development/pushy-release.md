# Android Pushy 上传与发布

本文是心沐 Android Pushy 原生包登记、热更新打包和发布的操作入口。Android 环境、CNG 与通用构建说明见 [Android 开发手册](android-development.md)。命令默认在仓库根目录执行；`pushy:*` 脚本的文件参数相对于 `apps/native`。

## 先判断发布类型

| 本次改动 | 发布方式 |
| --- | --- |
| 现有安装包能够运行的 JS／TS 业务、文案及 JS 引用的静态资源 | 生成 PPK，发布并绑定兼容的原生基准，不重建 APK |
| Kotlin／Java／C++、原生算法、Nitro Spec／绑定、原生模块增删或升级、权限、Expo／React Native／Hermes／原生工具链，或影响原生工程的 app.json／config plugin | 递增原生版本，重新 prebuild、构建、登记并分发 APK，再向新基准发布兼容的热更新 |

旧 APK 不能通过 OTA 获得新原生模块、接口、算法或网络权限。不要用运行时假兼容或宽版本范围向旧基准发布依赖新能力的更新。

## 基准身份与内容指纹

Pushy 用原生版本号 `packageVersion`、编译时间戳 `buildTime` 和内置 Bundle 内容指纹 `bundleHash` 识别安装包。内容指纹是 APK 内置 JS Bundle 的 SHA-256，不是 PPK 的版本名称，也不是整个 APK 的 SHA-256；发布正常热更新不要求新 PPK 与内置 Bundle 指纹相同。

当前 SDK／CLI 支持内容指纹匹配：同版本、同内置 Bundle 的重复构建可以复用基准；修改 JS、打包期环境变量或编译配置后，不能假定重建的 Bundle 仍相同。仅递增 `versionCode` 或沿用相同版本名称，不能证明两个 APK 是同一基准。

**统一采用最简单的规则：一次构建，归档最终 APK，上传与实际分发／覆盖安装均使用该文件。** 上传后不要再构建一个“同版本”APK用于分发或临时真机测试。APK 全文件 SHA-256 用于本地核对文件身份；后台内容指纹用于核对内置 Bundle，两者用途不同。

**禁止为临时真机验证而用已登记的同一原生版本号重编并覆盖安装 Release APK。** 改动 JS 后以同版本号执行 `android:release` 会产出不同的内置 `bundleHash`，该包一旦装到真机并连接 Pushy，就会立即触发「内容指纹不匹配」。纯 JS／资源改动的验证应遵循：
- 日常开发与预验证优先使用 Android 模拟器或 Debug + Metro；
- 需要在真机验证生产态行为时，保持设备安装对应版本的归档基准 APK（`dist/pushy/native/<原生版本>/app-release.apk`），通过发布 PPK 验证热更新；
- 确需安装新构建的 Release APK 时，先递增 `expo.version` 与 `android.versionCode`，按“发布新原生基准”归档并登记后再安装；
- 设备覆盖安装前先核对已装版本与 `dist/pushy/native/` 归档，禁止直接将默认输出目录 `android/app/build/outputs/apk/release/app-release.apk` 中的未归档同版本包覆盖安装到真机。

## 配置与权限边界

项目固定使用 `react-native-update@10.63.0` 和项目级 `react-native-update-cli@2.30.2`，通过 pnpm 调用，不安装全局 CLI，不并装 `expo-updates`。Expo Go 和 Debug Metro 刷新不能验证 OTA。

- `EXPO_PUBLIC_PUSHY_APP_KEY`：心沐独立 Android Pushy 应用的公开 appKey，客户端和发布脚本共同读取，会进入 Bundle，不是发布权限凭据。
- `PUSHY_APP_ID`：同一应用的数字 appId，仅由本地登记／发布脚本读取，不进入客户端配置。
- 实际配置放在未提交的 `apps/native/.env.production.local` 或进程环境中；`.env.template` 中标识保持空白。不复用其他项目标识，不使用虚构 ID 或默认 key。
- Pushy 账号、密码和令牌不得使用 `EXPO_PUBLIC_` 前缀，不写入 app.json、客户端源码、发布说明或仓库。CLI 本地 `.update` 与 `.pushy` 已忽略。

创建远端应用、登录、上传 APK、上传 PPK、创建版本及绑定发布均需获得对应的明确授权；本文命令不是远端操作授权。仅本地生成 APK／PPK 不代表已登记或已发布。

Release 与 PPK 必须使用相同的服务地址、渠道及 Pushy 公开 appKey。两种打包都强制 `NODE_ENV=production`、清除 `CI`，通过 Expo 环境加载规则读取配置：进程环境优先，文件依次为 `.env.production.local`、`.env.local`、`.env.production`、`.env`。环境文件变化后应重新生成对应产物，不能只重装旧 APK。

## 发布新原生基准

### 1. 更新版本并构建

将 `apps/native/app.json` 的 `expo.version` 更新为新原生版本，同时递增 `android.versionCode`，并同步 `apps/native/package.json.version`。版本以 app.json 为源；prebuild 将其同步到生成的 Android 工程。

首次接入必须构建包含 Pushy SDK、原生重载门控和无扰交接接口的 APK。宿主配置维护在 app.json 和 config plugin 中，不以生成目录的手工修改作为唯一配置来源。

```sh
pnpm --dir apps/native exec expo prebuild --platform android
pnpm --filter @health-cv-app/native run android:release
```

`android:release` 先生成 acquisition 与 cloud-sync 的 Nitrogen 绑定，再执行 `assembleRelease`。默认产物为 `apps/native/android/app/build/outputs/apk/release/app-release.apk`，会被后续构建替换。

Pushy 的 `expo-module.config.json` 通过 Expo Module 自动链接选择 Bundle，不在 plugins 中另加 SDK，不手改 MainApplication。本地 `with-pushy-android` 插件固化 `android.enablePngCrunchInReleaseBuilds=false`，防止 PNG crunch 改写资源；不覆盖 Expo splash 注册、`super.onCreate(null)` 或 screens Activity 恢复行为。应用入口保持 `index.ts`。

当前 Release 与 Debug 都使用 `debug.keystore`，只供内部安装，不是正式商店签名。

### 2. 归档最终 APK

将下面的 `<原生版本>` 替换为本次版本。归档位于已忽略的 `apps/native/dist/`，不提交 APK、账号信息或发布记录到项目文档。目标文件若已存在，先核对，不覆盖已有发布包。

```sh
mkdir -p 'apps/native/dist/pushy/native/<原生版本>'
cp -i apps/native/android/app/build/outputs/apk/release/app-release.apk \
  'apps/native/dist/pushy/native/<原生版本>/app-release.apk'
shasum -a 256 'apps/native/dist/pushy/native/<原生版本>/app-release.apk'
```

在归档旁保存原生版本、APK SHA-256 和后续登记返回的真实 `packageId`，不要只记版本名称。若文件已存在且本次未复制，不能把旧归档误当作本次构建。

### 3. 上传登记

以下步骤会访问账号服务、上传 APK 并创建远端基准，仅在已授权后执行。已登录时不必重复登录。

```sh
pnpm --dir apps/native exec pushy login
pnpm --filter @health-cv-app/native run pushy:register \
  --apk 'dist/pushy/native/<原生版本>/app-release.apk'
```

记录 CLI 返回的 `packageId`，核对后台原生版本与内容指纹。需要查看归档 APK 元数据时，可使用只读解析命令：

```sh
pnpm --dir apps/native exec pushy parseApk \
  'dist/pushy/native/<原生版本>/app-release.apk'
```

### 4. 上传官网归档与同源分发

人工分发、设备覆盖安装与官网下载均使用上一步已登记 Pushy 的同一份归档 APK，不再从默认构建输出目录取包。通过官网对外发布新原生安装包时，必须严格遵守以下顺序，避免强制更新策略下旧版本客户端无新包可下：

1. 在本地完成归档与 `pushy:register`，记录真实 `packageId` 与 APK 的 64 位小写 SHA-256。
2. 如官网静态页面有改动，在仓库根目录执行 `pnpm run website:build` 与 `pnpm run website:deploy` 部署官网包。
3. 在仓库根目录执行 `pnpm run release:android:upload -- --apk apps/native/dist/pushy/native/<原生版本>/app-release.apk --package-id <真实packageId> --notes '<更新说明>'`，将同一份归档 APK 上传至 `health-service` 管理发布接口（`POST /api/v1/manager/releases/android`），确认官网 `/releases/android/latest.json` 与 `apkUrl` 可正常访问并下载。
4. **最后**才在 Pushy 控制台为旧原生基准配置官网下载页 `downloadUrl`（例如测试期 `http://<IP>:<端口>/#download` 或正式 `https://<官网域名>/#download`）并将其标记为 `expired`，触发旧安装包进入强制官网更新引导。

设备本地覆盖安装同样是独立操作，需对应授权：

```sh
adb -s <device-serial> install -r \
  'apps/native/dist/pushy/native/<原生版本>/app-release.apk'
```

相同签名覆盖安装通常可保留数据；不要为排查热更新随意卸载或清数据，以免删除采集文件。APK 登记成功不等于已有热更新，仍须将兼容的 PPK 绑定到该 `packageId`。

## 仅本地生成热更新包

确认改动不依赖新原生能力，且生产环境配置与目标基准一致。以下命令只生成本地产物，不上传、不绑定、不安装设备：

```sh
pnpm --filter @health-cv-app/native run pushy:bundle
# 推荐按四段式热更新版本号指定输出文件；相同路径会被本次打包覆盖。
pnpm --filter @health-cv-app/native run pushy:bundle \
  --output dist/pushy/<原生版本>.<序号>.ppk
```

默认产物为 `apps/native/dist/pushy/android.ppk`，中间文件位于 `apps/native/dist/pushy/intermediate/`。正式发布建议同步使用与热更新版本同名的输出文件（如 `dist/pushy/1.0.8.1.ppk`）；发布前确认所选文件就是本次产物，需要保留多个候选时使用不同输出文件名。

脚本固定 `--expo --dev false --entryFile index.ts --hermes --no-interactive`，不创建第二个入口，并关闭 CLI 自升级。应先填入真实公开 appKey；缺配置时本地打包成功不代表可分发或可更新。

`apps/native` 显式锁定与 React Native 一致的 `hermes-compiler`，保证 pnpm 隔离依赖布局下使用同一编译器。升级 React Native 时同步核对，不使用另一个 Hermes 编译器生成更新。

不要绕过包装脚本运行交互式 `pushy bundle`：当前 CLI 的 `bundle --name ...` 会直接上传并创建版本，不带 name 的交互模式也会询问上传。包装脚本禁止透传这些参数。

`--hermesBase none` 仅禁用远端基准查询和 Hermes `-base-bytecode` 编译优化，仍生成兼容的 HBC，不切换成 JS、不改变原生接口兼容规则，也不禁止服务端为最终 APK 生成差量补丁。本地打包不依赖远端账号或基准；CLI 仍可能只读查询 npm 版本信息。

## 上传 PPK 并发布

以下命令会上传 PPK、创建热更新版本并立即绑定指定原生基准；符合条件的客户端随后可检查到更新。取得远端发布授权后，将占位值替换为真实值：

```sh
pnpm --filter @health-cv-app/native run pushy:publish \
  --ppk dist/pushy/<原生版本>.<序号>.ppk --package-id '<真实packageId>' \
  --name '<原生版本>.<序号>' --description '<面向用户的更新说明>'
```

- `--ppk` 必须指向实际生成的文件（如 `dist/pushy/1.0.8.1.ppk`）；若使用了其他输出路径，这里同步替换。
- `--package-id` 必须来自目标归档 APK 的登记结果，不能仅凭同名版本猜测。包装脚本只接受单个精确 `packageId`，不接受版本范围；有多个兼容基准时分别核对并授权发布，不扩大到未经确认的旧包。
- 热更新版本名称（`--name`）统一采用四段式版本号 `<原生版本>.<序号>`（例如 `1.0.8` 基准上的第 1、2 次热更新分别命名为 `1.0.8.1`、`1.0.8.2`），用于标识 PPK 并在客户端更新弹窗展示，不代替原生版本号；只发布 PPK 时不为此递增原生版本。
- 更新说明使用用户能理解的变化，不包含健康数据、账号或认证凭据。
- CLI `publish --dryRun` 只影响后续绑定，之前的上传和版本创建仍会执行，不能作为无远端写入的演练。项目包装脚本不提供该选项。
- 当前命令不上传 sourcemap；CLI 提示未归档时，不能声称源码映射已上传。

## 发布后核对

在后台核对目标原生基准是否已绑定本次热更新，再使用安装了该归档 Release APK 的设备检查更新、下载、确认重启并核对实际变化。Debug、Metro 刷新或仅打包成功都不能作为 OTA 生效证据。

客户端启动后非阻塞检查，断网或检查失败静默放行；一旦发现兼容热更新或原生包 `expired`，统一弹出强制更新弹窗（不提供暂不更新、收起或稍后生效，非下载／非重载阶段副按钮为「退出应用」）。原生包过期优先于旧基准热更新，通过 `downloadUrl` 拉取同源 `/releases/android/latest.json` 展示版本与说明（失败静默降级为固定引导）并经系统浏览器跳转官网下载。实际采集、文件收尾、接触式当前云端链，以及 RPPG 原生整条写链、认证刷新和可见任务观察期间禁止重载，文件间隙也不得放行；暂停且无在途项本身不永久阻塞。业务结束不自动执行此前被拒绝的重启。

仅用户明确立即更新时，已开启且等待中的无扰可安全关闭，并在同进程新环境前台就绪后一次性恢复；产品还须原账号资格有效，退出／换号／关闭会撤销旧恢复意图。普通启动、进程死亡及系统停止不自动恢复。新 cloud-sync 与凭据 broker 必须随新 APK 分发，不能作为旧基准的纯 JS OTA。

## 后台提示“内容指纹不匹配”

此告警表示部分客户端上报的内置 Bundle 指纹与后台登记不一致；通常是重建并分发了 APK，却未上传实际分发的那份产物。不要把它当成 PPK 版本号问题，也不要用“忽略编译时间戳”代替登记正确基准。

1. 从后台实时数据查看受影响版本与指纹，核对对应的实际分发 APK，而不是当前默认构建目录中的最新文件。
2. 实际 APK 仍保留时，经授权上传该文件，核对登记结果，并为对应基准绑定兼容 PPK。不要假定旧 `packageId` 或旧绑定已自动覆盖新登记结果。
3. 实际 APK 已丢失时，重新编译一个同版本 APK 不保证还原原指纹。按新原生版本流程构建、归档、登记，再让受影响设备覆盖安装。
4. 后续纯 JS／资源改动只发 PPK；确需分发新 APK 时使用新的原生版本，并坚持上传、安装同一归档文件。

## 官方参考

- [发布热更新](https://pushy.reactnative.cn/docs/publish)
- [Android 多渠道打包与基准识别](https://pushy.reactnative.cn/docs/android-channels-and-aab)
- [热更新不生效与回滚排查](https://pushy.reactnative.cn/docs/troubleshooting)
