# 心沐官网

独立的产品官网静态页面，包含产品首屏、检测方式切换、健康记录介绍、基于同源版本清单动态渲染的 Android 下载区与常见问题。页面不修改原生应用或 design-demo，不经 `/api/v1/` 转发，不依赖 CORS。

## 本地预览

在项目根目录运行：

```sh
node docs/website-preview/server.mjs
```

打开 <http://127.0.0.1:4178/>。可在命令末尾传入其他端口；服务只监听本机，只提供 GET／HEAD 精确白名单资源（CSP 允许 `connect-src 'self'` 以验证 `/releases/android/latest.json` 的 404 未发布兜底态），不开放项目目录或安装包。不需要新增依赖。

## 动态下载区与未发布兜底

- 页面加载时通过 `fetch('/releases/android/latest.json', { cache: 'no-store' })` 读取同源公开元数据。
- 当响应为 2xx 且包含合法 `version` 与同源相对路径或 HTTP(S) `apkUrl` 时，下载区自动切换为已发布视图，展示真实版本号、可读包体积、北京时间发布日期（直接解析 `YYYY-MM-DD HH:mm:ss` 字符串，不经设备时区换算）、更新说明列表（`notes` 为空数组时自动隐藏）以及指向 `apkUrl` 的可点击下载链接。
- 当站点尚未发布安装包（`/releases/android/latest.json` 返回 404）、网络异常或字段不完整时，页面静默保持默认的「尚未发布」兜底展示与禁用按钮，不渲染伪造版本或失效链接。

## 设计与内容边界

- 沿用心沐名称、标志与青绿品牌色，使用系统中文无衬线字体。应用图标、标志及三种检测操作图片在本地预览通过 `/brand-assets/` 直接读取原生资源，静态构建时按白名单导出至独立输出目录，不在源码目录维护副本。
- 导航使用吸顶亚克力玻璃表面，包含浅青—白—薄荷绿半透明渐变、背景模糊、细描边与轻阴影；页面锚点避让导航高度。
- 页面支持浅色与深色模式：默认跟随系统配色，同时在顶栏右侧提供两态切换按钮，可主动翻转浅／深色模式并持久化至本地存储（浅色保留白底及历史区浅绿色背景，深色使用深青灰表面并提升按钮、版本标签与版本信息的对比度），不使用 APP 分区渐变。`/app-theme.css` 由 `app-theme.mjs` 从原生 `theme.ts` 生成，仅映射品牌、文字及插画颜色；主题修改后需重新执行官网静态构建或重启本地预览服务。
- 导航图标沿用 `ProductTabIcon` 的功能和历史轮廓；三种检测方式沿用 `FeatureIllustration` 的面部、指尖及血压 SVG 路径，以浏览器 SVG 呈现，插画颜色仍来自原生主题，不引入新图标库。
- 检测方式选项右侧使用向右折角图标，相对整条选项垂直居中，不跟随标题行；保留原有选中态显示及切换行为。
- 首屏及健康记录区直接使用 `assets/demo-home.png`、`assets/demo-history.png` 两张 design-demo 截图，不另行绘制应用界面；页面不额外展示截图来源说明。截图中的数值为设计样例，不代表真实检测结果。
- 面部心率保持本地边界；指尖及血压介绍保留登录、上传处理及结果有效性说明，不承诺诊断或医学准确性。

### 更新界面截图

启动 `node docs/design-demo/server.mjs`，使用 Chromium 浏览器在 1200×1000 视口、2 倍设备像素比下打开 `http://127.0.0.1:4173/#home-logged-in`，直接截取 `.device` 区域保存为 `assets/demo-home.png`；再通过底栏进入“趋势”，等待趋势图绘制完成，按相同区域保存为 `assets/demo-history.png`。Demo 本身不绘制手势横线，白色底栏已贴底，不需要注入截图专用样式。截图不包含侧栏或外部演示按钮，不改写业务状态或数值。

## 静态构建与后端托管发布

本地构建与上传脚本位于 `scripts/release-deploy.mjs`，在仓库根目录执行，与 `health-service` 管理端发布接口对接。

### 1. 配置发布环境变量

复制仓库根目录 `.env.template` 为未提交的 `.env.deploy.local`（或通过进程环境变量传入）：

- `DEPLOY_API_BASE_URL`：`health-service` 后端基础地址，支持测试期 `http://<IP>:<端口>` 与正式 `https://<域名>`。
- `DEPLOY_MANAGER_TOKEN`：`health-service` `manager` 渠道登录获取的 Access Token。

不要将真实凭据提交到仓库，也不要使用 `EXPO_PUBLIC_` 前缀（防止管理令牌进入 Expo 客户端产物）。

### 2. 导出并部署官网静态包

```sh
# 导出纯静态目录 dist/website/site/ 并生成 dist/website/website.zip
pnpm run website:build

# 上传 website.zip 至 POST /api/v1/manager/website/deploy
pnpm run website:deploy
```

`website:build` 会静态生成 `app-theme.css`、复制白名单页面资源与品牌图标，并以根目录直接包含 `index.html` 的结构打包为 `dist/website/website.zip`（排除 macOS 扩展属性、隐藏文件及预览服务 `server.mjs`），满足后端 15 种静态扩展名白名单与安全归档校验。

### 3. 上传与 Pushy 同源的 Android 归档 APK

上传前必须先按 [Android Pushy 上传与发布](../development/pushy-release.md) 完成归档与 `pushy:register`，确保官网分发的 APK 与 Pushy 登记基准是**同一份归档文件**：

```sh
pnpm run release:android:upload -- \
  --apk apps/native/dist/pushy/native/<原生版本>/app-release.apk \
  --package-id <Pushy真实packageId> \
  --notes $'修复已知问题\n优化心率测量体验'
```

可选参数：

- `--notes-file <路径>`：从 UTF-8 文本文件按行读取更新说明（与 `--notes` 互斥）。
- `--version <版本号>`、`--version-code <正整数>`：默认从 `apps/native/app.json` 读取，也可显式传入核对。

脚本自动计算归档 APK 的 64 位小写 SHA-256，提交至 `POST /api/v1/manager/releases/android`。发布新原生包时必须先验证官网 `/releases/android/latest.json` 与 `apkUrl` 可正常访问下载，**最后**才在 Pushy 控制台配置官网 `downloadUrl` 并将旧原生基准标为 `expired`。
