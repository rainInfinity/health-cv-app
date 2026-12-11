/** 将有效裁剪区域映射为行优先的二维像素块。 */

package com.healthcvapp.acquisition.ppg.pixels

import com.healthcvapp.acquisition.camera.model.CameraConfigFailure
import com.healthcvapp.acquisition.pixels.PixelCropRect
import com.healthcvapp.acquisition.ppg.model.CameraBlockLayout

/** 为实际有效裁剪区域预计算每个像素所属的网格行列及块起止边界。 */
internal class PixelBlockGeometry private constructor(
  /** 本次几何对应的有效原帧坐标区域。 */
  val cropRect: PixelCropRect,
  /** 网格行数。 */
  val rows: Int,
  /** 网格列数。 */
  val columns: Int,
  /** 按有效区域纵坐标索引的网格行号映射。 */
  private val rowByY: IntArray,
  /** 按有效区域横坐标索引的网格列号映射。 */
  private val columnByX: IntArray,
  /** 原帧纵坐标下每个块行的起止边界，长度为 rows + 1，第 r 行覆盖 [rowBounds[r], rowBounds[r + 1])。 */
  internal val rowBounds: IntArray,
  /** 原帧横坐标下每个块列的起止边界，长度为 columns + 1，第 c 列覆盖 [columnBounds[c], columnBounds[c + 1])。 */
  internal val columnBounds: IntArray,
) {
  /** 当前有效裁剪区域中非空块的总数。 */
  val blockCount: Int = rows * columns

  /** 返回指定网格行在原帧中的起始纵坐标（包含）。 */
  fun rowStart(row: Int): Int {
    require(row in 0 until rows) { "block row is outside 0 until $rows" }
    return rowBounds[row]
  }

  /** 返回指定网格行在原帧中的结束纵坐标（不包含）。 */
  fun rowEnd(row: Int): Int {
    require(row in 0 until rows) { "block row is outside 0 until $rows" }
    return rowBounds[row + 1]
  }

  /** 返回指定网格列在原帧中的起始横坐标（包含）。 */
  fun columnStart(column: Int): Int {
    require(column in 0 until columns) { "block column is outside 0 until $columns" }
    return columnBounds[column]
  }

  /** 返回指定网格列在原帧中的结束横坐标（不包含）。 */
  fun columnEnd(column: Int): Int {
    require(column in 0 until columns) { "block column is outside 0 until $columns" }
    return columnBounds[column + 1]
  }

  /** 返回原帧坐标对应的网格行号。 */
  fun rowAt(y: Int): Int {
    require(y in cropRect.top until cropRect.bottom) { "pixel row is outside the effective crop" }
    return rowByY[y - cropRect.top]
  }

  /** 返回原帧坐标对应的网格列号。 */
  fun columnAt(x: Int): Int {
    require(x in cropRect.left until cropRect.right) { "pixel column is outside the effective crop" }
    return columnByX[x - cropRect.left]
  }

  /** 按行优先编号返回一个有效像素所属块。方向和预览镜像不参与坐标映射。 */
  fun blockIndexAt(x: Int, y: Int): Int = rowAt(y) * columns + columnAt(x)

  companion object {
    /** 基于实际 crop 校验并构造本帧分块几何。 */
    fun create(cropRect: PixelCropRect, layout: CameraBlockLayout): PixelBlockGeometry {
      val width = cropRect.right - cropRect.left
      val height = cropRect.bottom - cropRect.top
      require(cropRect.left >= 0 && cropRect.top >= 0 && width > 0 && height > 0) {
        "effective crop must be nonempty and use nonnegative coordinates"
      }
      if (layout.blockCount > CameraBlockLayout.MAX_BLOCK_COUNT) {
        throw CameraConfigFailure("INVALID_CAMERA_CONFIG", "分块数量超过本地最大处理上限。")
      }
      if (layout.rows > height || layout.columns > width) {
        throw CameraConfigFailure("CAMERA_CONFIGURATION_UNAVAILABLE", "实际有效帧尺寸不足以容纳请求的分块布局。")
      }

      val rowBounds = createBounds(cropRect.top, height, layout.rows)
      val columnBounds = createBounds(cropRect.left, width, layout.columns)
      return PixelBlockGeometry(
        cropRect = cropRect,
        rows = layout.rows,
        columns = layout.columns,
        rowByY = createCoordinateMap(cropRect.top, height, rowBounds),
        columnByX = createCoordinateMap(cropRect.left, width, columnBounds),
        rowBounds = rowBounds,
        columnBounds = columnBounds,
      )
    }

    /** 将余数像素从首块开始逐一分配，生成原帧坐标系下的连续非空分段边界。 */
    private fun createBounds(origin: Int, extent: Int, partCount: Int): IntArray {
      val bounds = IntArray(partCount + 1)
      val baseSize = extent / partCount
      val remainder = extent % partCount
      var offset = origin
      bounds[0] = offset
      for (part in 0 until partCount) {
        offset += baseSize + if (part < remainder) 1 else 0
        bounds[part + 1] = offset
      }
      check(offset == origin + extent)
      return bounds
    }

    /** 根据分段边界生成按相对坐标索引的块号映射表。 */
    private fun createCoordinateMap(origin: Int, extent: Int, bounds: IntArray): IntArray {
      val mapping = IntArray(extent)
      for (part in 0 until bounds.size - 1) {
        val start = bounds[part] - origin
        val end = bounds[part + 1] - origin
        for (index in start until end) mapping[index] = part
      }
      return mapping
    }
  }
}
