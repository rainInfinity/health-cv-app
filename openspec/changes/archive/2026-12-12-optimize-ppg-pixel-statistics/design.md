# Design

## Context

当前主动 PPG 采集链路为 `CameraSource`（CameraX `ImageAnalysis` + `STRATEGY_BLOCK_PRODUCER`）→ `PPGFrameHandler` → `FramePipeline` → `PixelStatisticsExtractor` → `PixelReader` → `PixelFrameView`。背景问题与各机型实测数据见 `proposal.md` 的 Why 部分。

`packages/acquisition/android/CMakeLists.txt` 已经配置了 `NitroAcquisition` 共享库（C++20，release 使用 `-O2`），由 Nitro 自动链接并打包进 Android 产物，因此新增 C++/JNI 像素统计无需引入额外的 NDK 构建基础设施或第三方依赖。

## Goals / Non-Goals

**Goals:**
- 将 `1088x1088` 等高分辨率 YUV_420_888 帧的全帧与分块像素统计耗时从数十毫秒级降至 1–2 ms 级，使主动 PPG 采集在 OPPO PLJ110 及其他机型上恢复稳定 30 fps，消除队列积压与 HAL 跳帧。
- 保持数值计算与现有 `PixelStatisticsExtractor` 完全一致（包括非零 `cropRect`、`rowStride`、`pixelStride`、4:2:0 跨块色度共享边界与 `Double` 均值口径）。
- 保持既有 JVM 单元测试（堆 `ByteBuffer`）无需依赖 `.so` 即可继续运行，并补齐针对 `DirectByteBuffer` 的 Android Instrumented 等价性验证。

**Non-Goals:**
- 不修改 `AcquisitionCameraAnalyzer` 线程优先级（避免影响共享 `CameraSource` 的主动/被动 rPPG 链路）。
- 不修改 CameraX 分辨率选择、协商契约或 `STRATEGY_BLOCK_PRODUCER` 背压策略。
- 不修改 `FingertipCoverageEstimator`（每帧仅采样约 804 点，耗时 < 0.2 ms）。
- 不修改 PPG/frame CSV 字段格式、JS 桥接接口或后端推理算法。

## Decisions

### 1. 采用 JNI/C++ 零拷贝指针读取，而非纯 Kotlin 批量 `ByteArray` 拷贝

- **选择**：新增独立的 `packages/acquisition/android/src/main/cpp/pixel_statistics_jni.cpp`，加入 `NitroAcquisition` 共享库，通过 JNI `GetDirectBufferAddress` 直接读取 Y/U/V 三个 `DirectByteBuffer` 指针并完成累加；在非 direct buffer 或 `NitroAcquisition` 未加载（如宿主 JVM 单元测试）时回退至 Kotlin 实现。
- **理由**：
  - 零拷贝避免了每帧约 1.8 MB 的堆数组拷贝与内存带宽占用。
  - C++ `-O2` 对紧邻像素内循环（`pixelStride == 1`）可自动生成 ARM64 NEON 向量指令，在 `1088x1088` 甚至更高分辨率及能效小核限频下仍有 20× 以上时间余量。
  - 不修改 Nitrogen 自动生成代码，原生文件边界清晰、易维护。
- **备选方案（未选）**：参考 `RppgYuvFrameBuffer` 在纯 Kotlin 中批量 `ByteBuffer.get(ByteArray)` 拷贝到复用数组。虽然改动面略小，但仍有每帧 1.8 MB 拷贝和 JVM 循环开销，在更高分辨率或低频小核上余量不如 C++ 零拷贝方案充裕。

### 2. 前置一次性有效期与三平面边界校验

- **选择**：在进入 JNI 之前，Kotlin 侧调用一次 `frame.checkActive()` 并按 `cropRect` 校验 Y/U/V 三个平面的首尾可访问字节偏移均在 `[baseOffset, buffer.limit())` 范围内；C++ 侧再次检查 `GetDirectBufferAddress != nullptr` 以及 `GetDirectBufferCapacity` 足够覆盖最大字节偏移，任一不满足则抛出对应异常（`IllegalStateException` / `IndexOutOfBoundsException`）而不读取像素内存。
- **理由**：`PixelStatisticsExtractor.extractFrame` 在 `FramePipeline.processWithBlocks` 的同步借用作用域内串行执行且带有 `@Synchronized`，统计期间帧不会被释放。将校验从每像素一次提到每帧一次，在保持借用有效期与越界防护语义等价的同时，彻底消除单帧 177 万次 ARM64 `LDAR`（`@Volatile` 读）屏障与逐像素边界检查。

### 3. 单块快路径与多块区间累加算法

- **选择**：
  - **预览（`blockLayout == null`）与 `[1, 1]` 单块模式**：只执行全帧 Y 扫描和全帧 U/V 扫描；`[1, 1]` 模式直接用全帧均值构造单块 `PixelBlockStatistics`，避免重复累加和块坐标查询。
  - **多块模式（`rows * columns > 1`）**：由 `PixelBlockGeometry` 暴露块边界起止坐标（按行、列连续分段，保持现有余数从首块开始分配的规则），C++ 中：
    - Y 平面按块行 → 扫描线 `y` → 块列区间 `[colStart, colEnd)` 做连续内循环累加（内循环零查表、零分支），各块累加和合并即为全帧 `fullYSum` 与 `fullYCount`。
    - U/V 平面按 `chromaY` → `chromaX` 遍历有效 4:2:0 色度单元，先累加一次全帧 `fullUSum`/`fullVSum`/`fullChromaCount`，再按该色度单元实际相交的 `[firstBlockRow..lastBlockRow]` × `[firstBlockCol..lastBlockCol]` 累加至对应块，严格保持与现有实现一致的跨块色度共享口径与真实分母。
  - 所有平面扫描按 `pixelStride == 1` 与通用 `pixelStride > 1` 分离内循环，兼顾 Y 平面紧邻向量化与常见 NV12/NV21 交错 UV 平面（`pixelStride == 2`）。
  - 累加器统一使用 64 位整数（`int64_t` / `Long`），最终均值与现有 Kotlin 逻辑一样按 `sum.toDouble() / count` 计算，确保两条路径输出位级一致。

### 4. 原生库加载与回退隔离

- **选择**：在 `com.healthcvapp.acquisition.ppg.processing` 下新增独立的包私有桥接对象（如 `NativePixelStatistics`）负责声明 `external` JNI 方法并按需尝试 `System.loadLibrary("NitroAcquisition")`（静默记录加载结果，失败不崩溃）。`PixelStatisticsExtractor` 仅在三平面均为 `DirectByteBuffer` 且本地库可用时调用 JNI，否则回退 Kotlin 路径。
- **理由**：应用运行时 `NitroAcquisition` 已由 Nitro 加载；在独立的 `androidTest` APK 中由桥接对象主动触发 `loadLibrary` 也能正常加载；在宿主 JVM 的 `src/test` 单元测试中加载失败后自动回退 Kotlin，无需 mock 或改动现有测试。

## Risks / Trade-offs

- **[C++ 原生指针越界导致进程崩溃]** → Kotlin 侧按 `Long` 计算首尾字节偏移并在 `limit` 内校验，C++ 侧独立以 `int64_t` 复核 `capacity`、非负 `baseOffset`、正 `rowStride`/`pixelStride` 和合法 `cropRect` 范围，校验失败立即返回错误码由 Kotlin 抛 `IndexOutOfBoundsException`。
- **[JVM 单元测试仅覆盖 Kotlin 回退路径]** → 在 `packages/acquisition/android/src/androidTest/` 新增 Instrumented 测试，以 `ByteBuffer.allocateDirect` 覆盖紧邻、交错（`pixelStride=2`）、非零裁剪、奇数色度跨块、`[1,1]` 与 `[2,3]` 等场景，与 Kotlin 回退路径逐项比对（误差 `0.0`），并覆盖过期帧与越界 buffer 拒绝路径。
- **[原生层改动不能走 Pushy PPK 热更新]** → 开发期通过 Android 模拟器或 Debug + Metro 验证；后续真机分发按 `docs/development/pushy-release.md` 递增原生版本号并归档新 APK 基准（不在本次变更内自动发版）。
