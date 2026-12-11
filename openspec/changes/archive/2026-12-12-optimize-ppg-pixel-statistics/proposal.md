# Proposal

## Why

在 OPPO PLJ110（MT6993）等设备上，指尖 PPG 采集阶段 Camera2 硬件本身稳定输出 30 fps（33.3 ms/帧），但原生像素统计 `PixelStatisticsExtractor` 通过纯 Kotlin 逐像素调用 `PixelReader`（单帧超过 177 万次 `@Volatile` 读和 `DirectByteBuffer.get`），叠加 CameraX 协商出的 `1088x1088` 分析分辨率，导致单帧处理耗时飙升至 87–89 ms，引发 `STRATEGY_BLOCK_PRODUCER` 队列积压和 HAL 跳帧，实际采样率跌至 11.4–12.2 fps，直接造成云端 SpO2/BR/Diabetes 推理失败和 HR 偏差。相同瓶颈也已导致 vivo（MT6989/SM8750）及降频时的 HONOR（SM8750）出现掉帧。

## What Changes

- 为 `packages/acquisition` 的 Android 原生层（已有 `NitroAcquisition` CMake 目标）新增基于 JNI/C++ 的零拷贝 YUV 像素统计加速路径，直接读取 `DirectByteBuffer` 原生内存并按实际 `cropRect`、`rowStride`、`pixelStride` 计算全帧与 `[rows, columns]` 分块均值。
- 在进入 C++ 循环前一次性完成帧借用有效期（`checkActive()`）与三平面边界校验，消除逐像素 `@Volatile` 内存屏障与 `DirectByteBuffer.get` 开销；`[1, 1]` 单块模式直接复用全帧统计，不重复计算块累加。
- 保留 Kotlin 参考实现作为回退路径（用于非 direct buffer，如 JVM 单元测试，或本地库不可用场景），确保两条路径在全帧统计、多块均值及 4:2:0 跨块色度样本归属上数值完全等价。
- 补充 Android Instrumented 测试（`src/androidTest`），使用 `DirectByteBuffer` 验证原生加速路径与 Kotlin 参考实现在紧邻、跨步、非零裁剪和 `[1, 1]`/`[R, C]` 多块网格下的一致性。
- 明确不在本次范围内：不调整 `AcquisitionCameraAnalyzer` 线程优先级，不改动 CameraX 分辨率协商与背压策略，不修改 PPG/frame CSV 字段或后端推理接口。

## Capabilities

### New Capabilities

### Modified Capabilities
- `native-acquisition`: 明确原生 PPG 像素统计在保持有效区域、非连续步长、借用有效期及 4:2:0 分块色度口径不变的前提下，对 `DirectByteBuffer` 使用原生零拷贝加速路径并保留非 direct buffer 的等价回退路径，避免逐像素托管层访问成为主动 30 fps 采集瓶颈。

## Impact

- 原生 C++/CMake：`packages/acquisition/android/CMakeLists.txt`、`packages/acquisition/android/src/main/cpp/`（新增像素统计 JNI 实现）。
- 原生 Kotlin 像素统计：`packages/acquisition/android/src/main/java/com/healthcvapp/acquisition/ppg/processing/PixelStatisticsExtractor.kt`（及同目录 JNI 桥接与单块/边界辅助代码）。
- 测试：`packages/acquisition/android/src/test/`（既有 JVM 单元回归）与 `packages/acquisition/android/src/androidTest/`（新增 DirectByteBuffer 原生路径等价性测试）。
- 不修改 JS 接口、页面交互、CSV 格式或云端协议；因涉及 Android 原生 C++/Kotlin 改动，真机发布时需递增原生版本号并走新的 Android APK 基准归档流程，不能仅通过 Pushy PPK 热更新分发。
