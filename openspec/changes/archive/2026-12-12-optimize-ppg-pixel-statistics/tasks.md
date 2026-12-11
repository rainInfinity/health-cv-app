# Tasks

## 1. C++ JNI 零拷贝像素统计实现

- [x] 1.1 新增 `packages/acquisition/android/src/main/cpp/pixel_statistics_jni.cpp` 并在 `packages/acquisition/android/CMakeLists.txt` 中加入 `NitroAcquisition` 目标，实现基于 `GetDirectBufferAddress` 的全帧及多块 Y/U/V 64 位整数累加（包含指针与容量前置校验、`pixelStride == 1` 与跨步双分支、4:2:0 跨块色度归属），并通过 Android 原生编译验证 CMake/NDK 构建无报错。
- [x] 1.2 在 `packages/acquisition/android/src/main/java/com/healthcvapp/acquisition/ppg/processing/` 新增包私有 `NativePixelStatistics.kt`（安全加载 `NitroAcquisition` 并在不可用时暴露回退标记），并在 `PixelBlockGeometry.kt` 补充块行列起止边界访问方法，验证模块 Kotlin 编译通过。

## 2. 集成 PixelStatisticsExtractor 与等价回退

- [x] 2.1 更新 `packages/acquisition/android/src/main/java/com/healthcvapp/acquisition/ppg/processing/PixelStatisticsExtractor.kt`：在入口统一执行单次 `frame.checkActive()` 与三平面 `cropRect` 偏移边界校验；对三平面均为 `DirectByteBuffer` 且原生加速可用时走 `NativePixelStatistics`，`[1,1]` 单块模式直接复用全帧统计；非 direct buffer 或本地库不可用时走 Kotlin 回退路径。运行 `packages/acquisition` 的 JVM 单元测试，验证既有 `PixelBlockStatisticsTest`、`PixelProcessingTest`、`PixelStatisticsSamplingTest` 与 `PPGFrameHandlerTest` 全部通过。

## 3. 原生加速路径验证

- [x] 3.1 在 `packages/acquisition/android/src/androidTest/java/com/healthcvapp/acquisition/ppg/processing/` 新增 `PixelStatisticsNativeInstrumentedTest.kt`，使用 `ByteBuffer.allocateDirect` 验证紧邻、交错（`pixelStride = 2`）、非零裁剪、奇数色度跨块以及无分块/`[1,1]`/`[2,3]` 布局下原生路径与 Kotlin 回退路径输出完全一致（误差 `0.0`），并覆盖过期帧与越界缓冲拒绝路径；在 Android 模拟器上运行该 Instrumented 测试验证通过。
- [x] 3.2 在 Android 模拟器上运行既有 `PPGRuntimeInstrumentedTest` 确认完整主动 PPG 采集与双 CSV 输出链路回归正常，并在日志或单测输出中核对 `1088x1088` 级 `DirectByteBuffer` 单帧统计耗时显著低于 33.3 ms 帧预算。
