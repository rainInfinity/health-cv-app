/** 验证 Android 端 DirectByteBuffer 原生零拷贝像素统计与 Kotlin 回退路径完全一致。 */

package com.healthcvapp.acquisition.ppg.processing

import android.util.Log
import com.healthcvapp.acquisition.pixels.PixelCropRect
import com.healthcvapp.acquisition.pixels.PixelFrameView
import com.healthcvapp.acquisition.pixels.PixelPlane
import com.healthcvapp.acquisition.ppg.model.CameraBlockLayout
import java.nio.ByteBuffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class PixelStatisticsNativeInstrumentedTest {
  @Test
  fun nativeLibraryIsLoadedInAndroidEnvironment() {
    assertTrue("NitroAcquisition native library must be available in androidTest", NativePixelStatistics.isAvailable)
  }

  @Test
  fun directAndHeapPathsProduceIdenticalStatisticsAcrossLayoutsAndStrides() {
    val scenarios = listOf(
      buildScenario(
        name = "contiguous-full-crop",
        width = 16,
        height = 12,
        crop = PixelCropRect(left = 0, top = 0, right = 16, bottom = 12),
        yBaseOffset = 0,
        yRowStride = 16,
        yPixelStride = 1,
        uvBaseOffset = 0,
        uvRowStride = 8,
        uvPixelStride = 1,
        interleavedUv = false,
      ),
      buildScenario(
        name = "interleaved-padded-odd-crop",
        width = 19,
        height = 15,
        crop = PixelCropRect(left = 3, top = 1, right = 18, bottom = 14),
        yBaseOffset = 5,
        yRowStride = 28,
        yPixelStride = 1,
        uvBaseOffset = 4,
        uvRowStride = 26,
        uvPixelStride = 2,
        interleavedUv = true,
      ),
      buildScenario(
        name = "strided-y-and-interleaved-uv-odd-chroma",
        width = 7,
        height = 5,
        crop = PixelCropRect(left = 1, top = 1, right = 6, bottom = 4),
        yBaseOffset = 3,
        yRowStride = 16,
        yPixelStride = 2,
        uvBaseOffset = 2,
        uvRowStride = 10,
        uvPixelStride = 2,
        interleavedUv = true,
      ),
      buildScenario(
        name = "non-divisible-crop-multi-block",
        width = 37,
        height = 29,
        crop = PixelCropRect(left = 3, top = 5, right = 34, bottom = 26),
        yBaseOffset = 7,
        yRowStride = 48,
        yPixelStride = 1,
        uvBaseOffset = 6,
        uvRowStride = 44,
        uvPixelStride = 2,
        interleavedUv = true,
      ),
    )
    val layouts = listOf(
      null,
      CameraBlockLayout(rows = 1, columns = 1),
      CameraBlockLayout(rows = 2, columns = 3),
      CameraBlockLayout(rows = 3, columns = 2),
    )

    val nativeExtractor = PixelStatisticsExtractor()
    val fallbackExtractor = PixelStatisticsExtractor()
    for (scenario in scenarios) {
      for (layout in layouts) {
        val nativeResult = nativeExtractor.extractFrame(scenario.directFrame, layout)
        val fallbackResult = fallbackExtractor.extractFrame(scenario.heapFrame, layout)
        assertFrameStatisticsEqual(scenario.name, layout, fallbackResult, nativeResult)
        if (layout != null && layout.blockCount == 1L) {
          val singleBlock = checkNotNull(nativeResult.blocks)
          assertEquals(nativeResult.fullFrame.avgY, singleBlock.averageY(0), 0.0)
          assertEquals(nativeResult.fullFrame.avgU, singleBlock.averageU(0), 0.0)
          assertEquals(nativeResult.fullFrame.avgV, singleBlock.averageV(0), 0.0)
        }
      }
    }
  }

  @Test
  fun expiredFrameAndOutOfBoundsDirectBuffersAreRejectedBeforeReading() {
    val extractor = PixelStatisticsExtractor()
    val validScenario = buildScenario(
      name = "expiration-check",
      width = 8,
      height = 8,
      crop = PixelCropRect(left = 1, top = 1, right = 7, bottom = 7),
      yBaseOffset = 0,
      yRowStride = 8,
      yPixelStride = 1,
      uvBaseOffset = 0,
      uvRowStride = 8,
      uvPixelStride = 2,
      interleavedUv = true,
    )
    validScenario.directFrame.expire()
    assertThrows(IllegalStateException::class.java) {
      extractor.extract(validScenario.directFrame)
    }
    assertThrows(IllegalStateException::class.java) {
      extractor.extractFrame(validScenario.directFrame, CameraBlockLayout(rows = 2, columns = 3))
    }

    // Y 平面 limit 比最大偏移少 1 字节
    val shortY = ByteBuffer.allocateDirect(8 * 8 - 1)
    val validUv = ByteBuffer.allocateDirect(4 * 8)
    val yOutOfBoundsFrame = createFrame(
      width = 8,
      height = 8,
      crop = PixelCropRect(0, 0, 8, 8),
      yPlane = PixelPlane(shortY, 0, 8, 8, 8, 1),
      uPlane = PixelPlane(validUv, 0, 4, 4, 8, 2),
      vPlane = PixelPlane(validUv, 1, 4, 4, 8, 2),
    )
    assertThrows(IndexOutOfBoundsException::class.java) {
      extractor.extractFrame(yOutOfBoundsFrame, null)
    }
    assertThrows(IndexOutOfBoundsException::class.java) {
      extractor.extractFrame(yOutOfBoundsFrame, CameraBlockLayout(2, 2))
    }

    // U/V 平面 limit 比最大偏移少 1 字节
    val validY = ByteBuffer.allocateDirect(8 * 8)
    val shortUv = ByteBuffer.allocateDirect(3 * 8 + 3 * 2 + 1)
    val vOutOfBoundsFrame = createFrame(
      width = 8,
      height = 8,
      crop = PixelCropRect(0, 0, 8, 8),
      yPlane = PixelPlane(validY, 0, 8, 8, 8, 1),
      uPlane = PixelPlane(shortUv, 0, 4, 4, 8, 2),
      vPlane = PixelPlane(shortUv, 1, 4, 4, 8, 2),
    )
    assertThrows(IndexOutOfBoundsException::class.java) {
      extractor.extractFrame(vOutOfBoundsFrame, null)
    }

    // 直接验证 C++ 侧前置容量与非 Direct 缓冲校验返回码
    val fullOut = LongArray(5)
    val outOfBoundsStatus = NativePixelStatistics.accumulateFullFrame(
      yBuffer = shortY,
      yBaseOffset = 0,
      yRowStride = 8,
      yPixelStride = 1,
      uBuffer = validUv,
      uBaseOffset = 0,
      uRowStride = 8,
      uPixelStride = 2,
      vBuffer = validUv,
      vBaseOffset = 1,
      vRowStride = 8,
      vPixelStride = 2,
      cropLeft = 0,
      cropTop = 0,
      cropRight = 8,
      cropBottom = 8,
      fullOut = fullOut,
    )
    assertEquals(NativePixelStatistics.STATUS_OUT_OF_BOUNDS, outOfBoundsStatus)

    val heapBuffer = ByteBuffer.allocate(8 * 8)
    val invalidArgStatus = NativePixelStatistics.accumulateFullFrame(
      yBuffer = heapBuffer,
      yBaseOffset = 0,
      yRowStride = 8,
      yPixelStride = 1,
      uBuffer = validUv,
      uBaseOffset = 0,
      uRowStride = 8,
      uPixelStride = 2,
      vBuffer = validUv,
      vBaseOffset = 1,
      vRowStride = 8,
      vPixelStride = 2,
      cropLeft = 0,
      cropTop = 0,
      cropRight = 8,
      cropBottom = 8,
      fullOut = fullOut,
    )
    assertEquals(NativePixelStatistics.STATUS_INVALID_ARGUMENT, invalidArgStatus)
  }

  @Test
  fun highResolution1088x1088DirectBufferStatisticsStayWellBelowFrameBudget() {
    val width = 1088
    val height = 1088
    val chromaWidth = width / 2
    val chromaHeight = height / 2
    val yBuffer = ByteBuffer.allocateDirect(width * height)
    val uvBuffer = ByteBuffer.allocateDirect(chromaHeight * width)

    var expectedYSum = 0L
    for (y in 0 until height) {
      val rowBase = y * width
      for (x in 0 until width) {
        val value = (x + y * 3) and 0xFF
        yBuffer.put(rowBase + x, value.toByte())
        expectedYSum += value
      }
    }
    var expectedUSum = 0L
    var expectedVSum = 0L
    for (cy in 0 until chromaHeight) {
      val rowBase = cy * width
      for (cx in 0 until chromaWidth) {
        val u = (64 + cx + cy) and 0xFF
        val v = (128 + cx * 2 + cy) and 0xFF
        uvBuffer.put(rowBase + cx * 2, u.toByte())
        uvBuffer.put(rowBase + cx * 2 + 1, v.toByte())
        expectedUSum += u
        expectedVSum += v
      }
    }

    val frame = createFrame(
      width = width,
      height = height,
      crop = PixelCropRect(0, 0, width, height),
      yPlane = PixelPlane(yBuffer, 0, width, height, width, 1),
      uPlane = PixelPlane(uvBuffer, 0, chromaWidth, chromaHeight, width, 2),
      vPlane = PixelPlane(uvBuffer, 1, chromaWidth, chromaHeight, width, 2),
    )

    val extractor = PixelStatisticsExtractor()
    val singleBlockLayout = CameraBlockLayout(rows = 1, columns = 1)
    val multiBlockLayout = CameraBlockLayout(rows = 2, columns = 3)

    // 预热并核对数值精度
    val singleStats = extractor.extractFrame(frame, singleBlockLayout)
    val multiStats = extractor.extractFrame(frame, multiBlockLayout)
    val expectedAvgY = expectedYSum.toDouble() / (width.toLong() * height.toLong())
    val expectedAvgU = expectedUSum.toDouble() / (chromaWidth.toLong() * chromaHeight.toLong())
    val expectedAvgV = expectedVSum.toDouble() / (chromaWidth.toLong() * chromaHeight.toLong())
    assertEquals(expectedAvgY, singleStats.fullFrame.avgY, 0.0)
    assertEquals(expectedAvgU, singleStats.fullFrame.avgU, 0.0)
    assertEquals(expectedAvgV, singleStats.fullFrame.avgV, 0.0)
    assertEquals(singleStats.fullFrame, multiStats.fullFrame)

    val iterations = 20
    val singleStartNs = System.nanoTime()
    repeat(iterations) { extractor.extractFrame(frame, singleBlockLayout) }
    val singleAvgMs = (System.nanoTime() - singleStartNs) / 1_000_000.0 / iterations

    val multiStartNs = System.nanoTime()
    repeat(iterations) { extractor.extractFrame(frame, multiBlockLayout) }
    val multiAvgMs = (System.nanoTime() - multiStartNs) / 1_000_000.0 / iterations

    Log.i(
      TAG,
      "1088x1088 DirectByteBuffer average per frame: [1,1]=${"%.3f".format(singleAvgMs)} ms, [2,3]=${"%.3f".format(multiAvgMs)} ms",
    )
    assertTrue("Expected [1,1] 1088x1088 avg time < 20 ms, actual=$singleAvgMs ms", singleAvgMs < 20.0)
    assertTrue("Expected [2,3] 1088x1088 avg time < 20 ms, actual=$multiAvgMs ms", multiAvgMs < 20.0)
  }

  private fun assertFrameStatisticsEqual(
    scenarioName: String,
    layout: CameraBlockLayout?,
    expected: PixelFrameStatistics,
    actual: PixelFrameStatistics,
  ) {
    val label = "$scenarioName layout=$layout"
    assertEquals("$label avgY", expected.fullFrame.avgY, actual.fullFrame.avgY, 0.0)
    assertEquals("$label avgU", expected.fullFrame.avgU, actual.fullFrame.avgU, 0.0)
    assertEquals("$label avgV", expected.fullFrame.avgV, actual.fullFrame.avgV, 0.0)
    assertEquals("$label ySampleCount", expected.fullFrame.ySampleCount, actual.fullFrame.ySampleCount)
    assertEquals("$label uSampleCount", expected.fullFrame.uSampleCount, actual.fullFrame.uSampleCount)
    assertEquals("$label vSampleCount", expected.fullFrame.vSampleCount, actual.fullFrame.vSampleCount)

    val expectedBlocks = expected.blocks
    val actualBlocks = actual.blocks
    if (expectedBlocks == null) {
      assertNull("$label blocks must be null", actualBlocks)
      return
    }
    assertNotNull("$label blocks must not be null", actualBlocks)
    assertEquals("$label rows", expectedBlocks.rows, actualBlocks!!.rows)
    assertEquals("$label columns", expectedBlocks.columns, actualBlocks.columns)
    for (blockIndex in 0 until expectedBlocks.blockCount) {
      assertEquals("$label block[$blockIndex] avgY", expectedBlocks.averageY(blockIndex), actualBlocks.averageY(blockIndex), 0.0)
      assertEquals("$label block[$blockIndex] avgU", expectedBlocks.averageU(blockIndex), actualBlocks.averageU(blockIndex), 0.0)
      assertEquals("$label block[$blockIndex] avgV", expectedBlocks.averageV(blockIndex), actualBlocks.averageV(blockIndex), 0.0)
    }
  }

  private data class PairedFrameScenario(
    val name: String,
    val directFrame: PixelFrameView,
    val heapFrame: PixelFrameView,
  )

  private fun buildScenario(
    name: String,
    width: Int,
    height: Int,
    crop: PixelCropRect,
    yBaseOffset: Int,
    yRowStride: Int,
    yPixelStride: Int,
    uvBaseOffset: Int,
    uvRowStride: Int,
    uvPixelStride: Int,
    interleavedUv: Boolean,
  ): PairedFrameScenario {
    val chromaWidth = (width + 1) / 2
    val chromaHeight = (height + 1) / 2
    val ySize = yBaseOffset + (height - 1) * yRowStride + (width - 1) * yPixelStride + 8
    val yBytes = ByteArray(ySize) { 0xEE.toByte() }
    for (y in 0 until height) {
      for (x in 0 until width) {
        val value = if (x in crop.left until crop.right && y in crop.top until crop.bottom) {
          (17 + x * 7 + y * 13) and 0xFF
        } else {
          0xFE
        }
        yBytes[yBaseOffset + y * yRowStride + x * yPixelStride] = value.toByte()
      }
    }

    val uBytes: ByteArray
    val vBytes: ByteArray
    val uBase: Int
    val vBase: Int
    if (interleavedUv) {
      val uvSize = uvBaseOffset + (chromaHeight - 1) * uvRowStride + (chromaWidth - 1) * uvPixelStride + 8
      val interleaved = ByteArray(uvSize) { 0xDD.toByte() }
      for (cy in 0 until chromaHeight) {
        for (cx in 0 until chromaWidth) {
          val offset = uvBaseOffset + cy * uvRowStride + cx * uvPixelStride
          interleaved[offset] = ((31 + cx * 11 + cy * 19) and 0xFF).toByte()
          interleaved[offset + 1] = ((121 + cx * 5 + cy * 23) and 0xFF).toByte()
        }
      }
      uBytes = interleaved
      vBytes = interleaved
      uBase = uvBaseOffset
      vBase = uvBaseOffset + 1
    } else {
      val planeSize = uvBaseOffset + (chromaHeight - 1) * uvRowStride + (chromaWidth - 1) * uvPixelStride + 8
      uBytes = ByteArray(planeSize) { 0xCC.toByte() }
      vBytes = ByteArray(planeSize) { 0xBB.toByte() }
      for (cy in 0 until chromaHeight) {
        for (cx in 0 until chromaWidth) {
          val offset = uvBaseOffset + cy * uvRowStride + cx * uvPixelStride
          uBytes[offset] = ((41 + cx * 9 + cy * 17) and 0xFF).toByte()
          vBytes[offset] = ((149 + cx * 3 + cy * 29) and 0xFF).toByte()
        }
      }
      uBase = uvBaseOffset
      vBase = uvBaseOffset
    }

    val directY = toDirectBuffer(yBytes)
    val directU = toDirectBuffer(uBytes)
    val directV = if (interleavedUv) directU else toDirectBuffer(vBytes)

    val heapY = ByteBuffer.wrap(yBytes.copyOf())
    val heapU = ByteBuffer.wrap(uBytes.copyOf())
    val heapV = if (interleavedUv) heapU else ByteBuffer.wrap(vBytes.copyOf())

    return PairedFrameScenario(
      name = name,
      directFrame = createFrame(
        width = width,
        height = height,
        crop = crop,
        yPlane = PixelPlane(directY, yBaseOffset, width, height, yRowStride, yPixelStride),
        uPlane = PixelPlane(directU, uBase, chromaWidth, chromaHeight, uvRowStride, uvPixelStride),
        vPlane = PixelPlane(directV, vBase, chromaWidth, chromaHeight, uvRowStride, uvPixelStride),
      ),
      heapFrame = createFrame(
        width = width,
        height = height,
        crop = crop,
        yPlane = PixelPlane(heapY, yBaseOffset, width, height, yRowStride, yPixelStride),
        uPlane = PixelPlane(heapU, uBase, chromaWidth, chromaHeight, uvRowStride, uvPixelStride),
        vPlane = PixelPlane(heapV, vBase, chromaWidth, chromaHeight, uvRowStride, uvPixelStride),
      ),
    )
  }

  private fun toDirectBuffer(bytes: ByteArray): ByteBuffer =
    ByteBuffer.allocateDirect(bytes.size).apply {
      put(bytes)
      rewind()
    }

  private fun createFrame(
    width: Int,
    height: Int,
    crop: PixelCropRect,
    yPlane: PixelPlane,
    uPlane: PixelPlane,
    vPlane: PixelPlane,
  ) = PixelFrameView(
    width = width,
    height = height,
    cropRect = crop,
    rotationDegrees = 0,
    mirrored = false,
    colorSpace = "YUV_420_888",
    sessionId = "native-statistics-test",
    frameIndex = 0,
    timestampFrameNanos = 1_000,
    processingElapsedNanos = 2_000,
    timestampSystemNanos = 3_000,
    yPlane = yPlane,
    uPlane = uPlane,
    vPlane = vPlane,
  )

  private companion object {
    const val TAG = "PixelStatsNativeTest"
  }
}
