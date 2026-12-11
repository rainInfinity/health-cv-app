/** 桥接 NitroAcquisition 的 DirectByteBuffer 零拷贝 YUV 像素统计原生实现。 */

package com.healthcvapp.acquisition.ppg.processing

import java.nio.ByteBuffer

/** 封装原生像素统计 JNI 入口，并在无本地库环境中安全暴露回退标记。 */
internal object NativePixelStatistics {
  /** 原生统计成功返回码。 */
  const val STATUS_OK = 0

  /** 参数非法或传入非 DirectByteBuffer 时的错误返回码。 */
  const val STATUS_INVALID_ARGUMENT = -1

  /** 缓冲区容量不足以覆盖目标裁剪区域最大偏移时的错误返回码。 */
  const val STATUS_OUT_OF_BOUNDS = -2

  /** 标识 NitroAcquisition 原生库是否已可用。 */
  val isAvailable: Boolean = loadLibrary()

  /** 按需加载 NitroAcquisition，在宿主 JVM 单测等无原生库环境下静默返回 false。 */
  private fun loadLibrary(): Boolean = try {
    System.loadLibrary("NitroAcquisition")
    true
  } catch (_: UnsatisfiedLinkError) {
    false
  } catch (_: SecurityException) {
    false
  }

  /** 零拷贝累加全帧 Y/U/V 样本和及样本数；结果按 [ySum, uSum, vSum, yCount, chromaCount] 写入 fullOut。 */
  @JvmStatic
  external fun accumulateFullFrame(
    yBuffer: ByteBuffer,
    yBaseOffset: Int,
    yRowStride: Int,
    yPixelStride: Int,
    uBuffer: ByteBuffer,
    uBaseOffset: Int,
    uRowStride: Int,
    uPixelStride: Int,
    vBuffer: ByteBuffer,
    vBaseOffset: Int,
    vRowStride: Int,
    vPixelStride: Int,
    cropLeft: Int,
    cropTop: Int,
    cropRight: Int,
    cropBottom: Int,
    fullOut: LongArray,
  ): Int

  /** 零拷贝同时累加全帧与二维分块的 Y/U/V 样本和及样本数，保持 4:2:0 跨块色度共享归属。 */
  @JvmStatic
  external fun accumulateBlocks(
    yBuffer: ByteBuffer,
    yBaseOffset: Int,
    yRowStride: Int,
    yPixelStride: Int,
    uBuffer: ByteBuffer,
    uBaseOffset: Int,
    uRowStride: Int,
    uPixelStride: Int,
    vBuffer: ByteBuffer,
    vBaseOffset: Int,
    vRowStride: Int,
    vPixelStride: Int,
    cropLeft: Int,
    cropTop: Int,
    cropRight: Int,
    cropBottom: Int,
    rowBounds: IntArray,
    colBounds: IntArray,
    fullOut: LongArray,
    blockYSums: LongArray,
    blockUSums: LongArray,
    blockVSums: LongArray,
    blockYCounts: LongArray,
    blockChromaCounts: LongArray,
  ): Int
}
