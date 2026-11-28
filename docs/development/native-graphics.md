# 原生图形资源约定

## 归属与入口

可复用原生图形位于 `apps/native/src/shared/graphics/`，公开入口为 `@/shared/graphics`。页面、导航与共享组件不跨目录引用实现，也不直接导入 `lucide-react-native`。

| 入口 | 契约 |
| --- | --- |
| `illustrations/FeatureIllustration` | 五项功能插画：`fingertip`、`face`、`pressure`、`oxygen`、`risk`；默认画布 96×84 dp |
| `illustrations/HealthIndicatorArtwork` | 首页 `heartRate`、`respirationRate`、`oxygenSaturation`、`diabetesRisk`；血氧由 `value` 驱动，心率波纹遵循减少动态效果 |
| `brand/XinmuLogo` | 品牌标志，保持 `0 0 160 160` 比例，默认 40 dp |
| `icons/ProductTabIcon` | 四个产品 Tab 的同轮廓描边／实心图标，固定 24 dp；历史实心态时针用实例唯一蒙版镂空 |
| `icons/index.ts` | 仅具名导出实际使用的 Lucide 图标，不复制源码或全量导出 |

根入口同时导出各组件的 Props 和类别类型；完整清单以 `shared/graphics/index.ts` 为准。

```ts
import { FeatureIllustration, LoaderCircle, XinmuLogo } from '@/shared/graphics'
import type { FeatureIllustrationKind } from '@/shared/graphics'
```

## 来源、生成与维护边界

功能插画按 [设计 Demo](../design-demo/README.md) 原稿绘制为本地 TSX；首页心率、呼吸和圆形血滴路径来自旧项目 `src/assets/iconfont/` 的 `IconXinlv`、`IconFei`、`IconXueya`，不依赖旧组件或字体。品牌资源与 Demo 共用本地标志。复用路径不是授权证明：保留来源，第三方图标遵循依赖许可，新增或复用旧素材前先核实授权，不把未确认授权写成已获许可。

- 新组件使用同名目录、`index.ts` 入口和独立 TSX，实现样式放同级 `styles.ts`，无样式不建空文件。
- 图形内部仅使用局部或内部模块导入，不反向导入聚合入口，避免循环依赖。
- 保留主题 token、尺寸、`viewBox`、实例唯一渐变／蒙版 ID、无障碍语义和数据驱动行为；动态插画不能替换为静态图片。
- 人工维护的图形组件与生成源、生成脚本、生成产物分开管理，不把 SVG Path 下标作为长期业务接口，不运行时下载图标。主题总览图的生成流程归 [前端主题约定](./frontend-development.md#主题总览图维护)，不手工维护另一套参数。
- 按业务含义选图，不因外观相似合并不同语义；装饰颜色不表示医学状态。功能插画根 SVG 使用 `fill="none"`，避免仅描边路径继承默认黑填充。

## 独立 SVG 与开屏资源

独立 `.svg` 不属于 TSX 聚合入口，保留原路径且不增加运行时导出：

- `apps/native/assets/xinmu-logo.svg` 由 `docs/design-demo/server.mjs` 映射到 `/brand-assets/xinmu-logo.svg` 供 Demo 使用。
- `apps/native/assets/brand-splash-preview.svg` 当前没有消费者。
- Expo 开屏使用 `apps/native/app.json` 的 `./assets/splash-bridge.png`；独立 SVG 不替代该 PNG 链路。

## 产品检测页图形

### 操作照片与页面专用插画

功能卡和准备页通过 `app/measurement/operationPhotos.ts` 选择页面专用尺寸：`card` 为 480×480，`guide` 为 828×828，均由原图等比 Lanczos 缩小，不裁切、不调整颜色。面部源图为 `op3.png`、指尖为 `op1.png`、贴胸为 `op2.png`；原图和既有派生 PNG 保留供生成与官网预览使用，原生运行时仅引用同尺寸 `opN-card.webp` 和 `opN-guide.webp`，使用 WebP Q95 编码以减小完整热更新包。有损编码不改变图片尺寸，更新后仍需检查实际画质与加载。`CapturePhoto` 在右侧 44% 图片区域使用原生 multiply，并以横纵 alpha 蒙版软化边缘，不用白色遮罩掩盖原图白底。

检测部位卡片的柔和阴影由外层圆角容器绘制，内层关闭自身阴影，仅负责圆角裁剪、渐变与照片乘色；阴影节点不与隔离混合层共用，避免 Android 合成时露出矩形硬边。

更新源图后，在仓库根目录重新生成两档 PNG 与运行时 WebP：

```sh
uv run --no-project --with pillow python - <<'PY'
from pathlib import Path
from PIL import Image
root = Path('apps/native/assets')
for name in ('op1', 'op2', 'op3'):
    with Image.open(root / f'{name}.png') as image:
        for kind, size in (('card', 480), ('guide', 828)):
            resized = image.resize((size, size), Image.Resampling.LANCZOS)
            resized.save(root / f'{name}-{kind}.png', optimize=True)
            resized.save(root / f'{name}-{kind}.webp',
                         format='WEBP', quality=95, method=6)
PY
```

准备页 `OperationPhoto` 复用 Demo 的 360 坐标系、138 半径圆裁、双水纹及端点渐隐几何。照片使用原生 Image 与圆形容器裁剪，固定画布只作整体缩放；水纹使用预计算路径与端点分段透明度，避免 SVG 图片裁剪和离屏蒙版参与入页转场。`pages/measurement/ContactMeasurement` 承载指尖与血压实际共用的 `FingertipInstructionArtwork`、`FingertipRearCameraArtwork`、`FingertipPreview` 和 `FingertipPlacementGuide`。圆形真实相机、静态底图、覆盖环、局部手指节点及文字分别分层；覆盖环和说明图共享局部 Animated 值，数字读取节流后的真实空间覆盖，不读取动画中间值或用红色模拟层替代预览。中央提示使用 `expo-blur` 原生模糊层与独立清晰文字，模糊目标不含提示本身；后摄使用 TextureView，系统版本与外观边界见[检测页面约定](./frontend-development.md#28-检测准备与检测页面)。这些产品组合不扩充通用图形入口，照片及动作图不属于采集数据。

`BloodPressureMeasurement/ChestInstructionArtwork` 的十二帧矢量完整迁移设计稿 `chest-reference-illustrations.js`，原生运行时不读取 Demo、不直接嵌入 GIF、截图或 WebView。保留两组原始 512×512 轮廓、颈部以下双肩透视、自然握持、摄像头位置、衣物分界及皮肤内轻量阴影；主题替换原 CSS 色变量，每实例使用独立裁切／引用 ID，前三帧无贴靠高亮、后三帧保留手机上方青绿短线。两图共享同一 native driver 离散帧值，每 320 ms 切帧、周期 1.92 秒，原生合成层只切换静态帧透明度，不补间人体路径或逐帧同步 React；非当前页、失焦或后台停止，减少动态效果遵循已有静态约定。高亮不表示原生准入或胸口识别。

### Android SVG 陷阱

- `react-native-svg` 的停靠点字符串必须带前导零：使用 `offset="0.32"`，不能照搬 Web 的 `offset=".32"`；Android 会将后者当作零位置，造成照片消失或渐变过早变白。
- 渐变停靠点的透明度显式使用 `stopOpacity`，不能只把零透明度写在 `stopColor` 的 RGBA 中；当前库解析渐变时会用 `stopOpacity` 重写 alpha。脉搏波固定渐隐层两端使用同一表面色，透明度分别为 1 和 0，避免退化成硬遮挡。
- 用户空间蒙版使用数值裁切边界，避免 Android 百分比边界得到空画面。功能卡片的蒙版边界覆盖窗口，实际渐隐矩形与照片按 SVG 画布百分比铺满；不设 `viewBox`，由原生画布尺寸保持裁剪比例，无需等待 `onLayout` 回传。
- 每个实例使用独立渐变／蒙版 ID，保留 alpha 语义，不依赖未实现的 SVG `FeImage`。
- SVG 的 Animated 变换使用数值变换数组，不传插值后的 `translate(...)` 字符串；Fabric 的原生 View 变换属性接收数组，字符串可能触发类型转换崩溃。

### 预览与波形分层

面部取景四角位于 `FaceMeasurementScreen`：24×2 dp 实色线段向画面内侧填充，不使用边界上被裁半的描边；同一径向渐变经四次方向变换还原 24 dp 色块内 22→22.5 dp 过渡与 35% 青色弧形衬底。图形和真实预览分层，构图圆不代表算法 ROI。

产品面部与指尖共用 `shared/components/PulseWaveHistory` 管理固定六秒回看、窗口范围和回到最新浮层，图表只接收窗口、边缘邻点及最多 200 ms 预绘区，由 `PulseWaveChart` 使用 ECharts 原生 SVG 绘制。`ScrollingSvgChart` 在 SVG 提交后用原生合成层平移，不逐帧改写路径；坐标区域固定裁切，渐隐和薄荷绿模糊内边缘不随图层移动，不绘制底部基线。内边缘由 RN `boxShadow` 的 inset 阴影绘制，不增加整张背景或曲线填充。Dev 真实 RPPG 沿用 `RPPGWaveform` 的有限样本适配，诊断样式不变。产品绘图区随剩余空间实测伸展，保留左 4／右 12／上下 8 dp 留白，最小高度不限制实际画布；回到最新浮层相对实际绘图区居中，不包含标题。其他预览、覆盖环和操作插画仍使用原有 SVG。历史保留、固定窗口、幅度映射、断线、样本不改写及有效心率边界统一见 [图表与波形](./frontend-development.md#24-图表与波形)。

检测状态圈使用 `shared/components/LoadingIndicator`，面部进行中、指尖覆盖／检测中旋转，待开始和结束静止；通用周期与减少动态效果见 [前端主题约定](./frontend-development.md#21-样式组织与主题)，不额外添加加载说明文案。
