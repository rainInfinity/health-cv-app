/** 基于 DirectByteBuffer 零拷贝计算 YUV 4:2:0 全帧与二维分块像素累加和。 */

#include <jni.h>

#include <cstdint>
#include <vector>

namespace {

constexpr jint kStatusOk = 0;
constexpr jint kStatusInvalidArgument = -1;
constexpr jint kStatusOutOfBounds = -2;
constexpr int kMaxUint32RowPixels = 16777215;

/** 描述经过校验的直接内存平面视图。 */
struct DirectPlaneView {
  const uint8_t* data;
  uint64_t capacity;
  int64_t baseOffset;
  int64_t rowStride;
  int64_t pixelStride;
};

/** 校验并提取 DirectByteBuffer 原生指针与平面步长。 */
jint extractDirectPlane(
    JNIEnv* env,
    jobject buffer,
    jint baseOffset,
    jint rowStride,
    jint pixelStride,
    DirectPlaneView* out) {
  if (buffer == nullptr || baseOffset < 0 || rowStride <= 0 || pixelStride <= 0) {
    return kStatusInvalidArgument;
  }
  void* address = env->GetDirectBufferAddress(buffer);
  const jlong capacity = env->GetDirectBufferCapacity(buffer);
  if (address == nullptr || capacity <= 0) {
    return kStatusInvalidArgument;
  }
  out->data = static_cast<const uint8_t*>(address);
  out->capacity = static_cast<uint64_t>(capacity);
  out->baseOffset = static_cast<int64_t>(baseOffset);
  out->rowStride = static_cast<int64_t>(rowStride);
  out->pixelStride = static_cast<int64_t>(pixelStride);
  return kStatusOk;
}

/** 校验指定平面在闭合样本坐标范围 [firstCol, lastCol] × [firstRow, lastRow] 内的最大字节偏移不越界。 */
bool isPlaneRangeWithinCapacity(
    const DirectPlaneView& plane,
    int firstCol,
    int lastCol,
    int firstRow,
    int lastRow) {
  if (firstCol < 0 || lastCol < firstCol || firstRow < 0 || lastRow < firstRow) {
    return false;
  }
  const uint64_t maxOffset =
      static_cast<uint64_t>(plane.baseOffset) +
      static_cast<uint64_t>(lastRow) * static_cast<uint64_t>(plane.rowStride) +
      static_cast<uint64_t>(lastCol) * static_cast<uint64_t>(plane.pixelStride);
  return maxOffset < plane.capacity;
}

/** 校验三平面 DirectByteBuffer 与 cropRect 覆盖范围。 */
jint validateAllPlanes(
    JNIEnv* env,
    jobject yBuffer,
    jint yBaseOffset,
    jint yRowStride,
    jint yPixelStride,
    jobject uBuffer,
    jint uBaseOffset,
    jint uRowStride,
    jint uPixelStride,
    jobject vBuffer,
    jint vBaseOffset,
    jint vRowStride,
    jint vPixelStride,
    jint cropLeft,
    jint cropTop,
    jint cropRight,
    jint cropBottom,
    DirectPlaneView* yPlane,
    DirectPlaneView* uPlane,
    DirectPlaneView* vPlane) {
  if (cropLeft < 0 || cropTop < 0 || cropRight <= cropLeft || cropBottom <= cropTop) {
    return kStatusInvalidArgument;
  }
  jint status = extractDirectPlane(env, yBuffer, yBaseOffset, yRowStride, yPixelStride, yPlane);
  if (status != kStatusOk) return status;
  status = extractDirectPlane(env, uBuffer, uBaseOffset, uRowStride, uPixelStride, uPlane);
  if (status != kStatusOk) return status;
  status = extractDirectPlane(env, vBuffer, vBaseOffset, vRowStride, vPixelStride, vPlane);
  if (status != kStatusOk) return status;

  if (!isPlaneRangeWithinCapacity(*yPlane, cropLeft, cropRight - 1, cropTop, cropBottom - 1)) {
    return kStatusOutOfBounds;
  }
  const int firstChromaCol = cropLeft / 2;
  const int lastChromaCol = (cropRight - 1) / 2;
  const int firstChromaRow = cropTop / 2;
  const int lastChromaRow = (cropBottom - 1) / 2;
  if (!isPlaneRangeWithinCapacity(*uPlane, firstChromaCol, lastChromaCol, firstChromaRow, lastChromaRow)) {
    return kStatusOutOfBounds;
  }
  if (!isPlaneRangeWithinCapacity(*vPlane, firstChromaCol, lastChromaCol, firstChromaRow, lastChromaRow)) {
    return kStatusOutOfBounds;
  }
  return kStatusOk;
}

/** 对同一扫描行内连续或等步长样本求和，兼顾紧邻像素 NEON 向量化与交错步长。 */
inline int64_t sumRowSegment(
    const uint8_t* rowPtr,
    int startCol,
    int count,
    int64_t pixelStride) {
  if (pixelStride == 1) {
    const uint8_t* ptr = rowPtr + startCol;
    if (count <= kMaxUint32RowPixels) {
      uint32_t sum = 0;
      for (int i = 0; i < count; ++i) {
        sum += ptr[i];
      }
      return static_cast<int64_t>(sum);
    }
    int64_t sum = 0;
    for (int i = 0; i < count; ++i) {
      sum += ptr[i];
    }
    return sum;
  }
  if (pixelStride == 2) {
    const uint8_t* ptr = rowPtr + static_cast<int64_t>(startCol) * 2;
    if (count <= kMaxUint32RowPixels) {
      uint32_t sum = 0;
      for (int i = 0; i < count; ++i) {
        sum += ptr[static_cast<int64_t>(i) * 2];
      }
      return static_cast<int64_t>(sum);
    }
    int64_t sum = 0;
    for (int i = 0; i < count; ++i) {
      sum += ptr[static_cast<int64_t>(i) * 2];
    }
    return sum;
  }
  int64_t sum = 0;
  int64_t offset = static_cast<int64_t>(startCol) * pixelStride;
  for (int i = 0; i < count; ++i) {
    sum += rowPtr[offset];
    offset += pixelStride;
  }
  return sum;
}

/** 累加指定平面矩形区域内全部样本值。 */
int64_t sumPlaneRegion(
    const DirectPlaneView& plane,
    int firstCol,
    int firstRow,
    int width,
    int height) {
  int64_t total = 0;
  const int endRow = firstRow + height;
  for (int row = firstRow; row < endRow; ++row) {
    const uint8_t* rowPtr = plane.data + plane.baseOffset + static_cast<int64_t>(row) * plane.rowStride;
    total += sumRowSegment(rowPtr, firstCol, width, plane.pixelStride);
  }
  return total;
}

/** 校验块边界数组严格递增并完整覆盖目标坐标区间。 */
bool validateBounds(const std::vector<jint>& bounds, jint expectedStart, jint expectedEnd) {
  if (bounds.size() < 2) return false;
  if (bounds.front() != expectedStart || bounds.back() != expectedEnd) return false;
  for (size_t i = 1; i < bounds.size(); ++i) {
    if (bounds[i] <= bounds[i - 1]) return false;
  }
  return true;
}

}  // namespace

extern "C" {

/** 全帧零拷贝累加 Y/U/V 样本和及样本计数；结果按 [ySum, uSum, vSum, yCount, chromaCount] 写入 fullOut。 */
JNIEXPORT jint JNICALL
Java_com_healthcvapp_acquisition_ppg_processing_NativePixelStatistics_accumulateFullFrame(
    JNIEnv* env,
    jclass /*clazz*/,
    jobject yBuffer,
    jint yBaseOffset,
    jint yRowStride,
    jint yPixelStride,
    jobject uBuffer,
    jint uBaseOffset,
    jint uRowStride,
    jint uPixelStride,
    jobject vBuffer,
    jint vBaseOffset,
    jint vRowStride,
    jint vPixelStride,
    jint cropLeft,
    jint cropTop,
    jint cropRight,
    jint cropBottom,
    jlongArray fullOut) {
  if (fullOut == nullptr || env->GetArrayLength(fullOut) < 5) {
    return kStatusInvalidArgument;
  }

  DirectPlaneView yPlane{};
  DirectPlaneView uPlane{};
  DirectPlaneView vPlane{};
  const jint status = validateAllPlanes(
      env,
      yBuffer,
      yBaseOffset,
      yRowStride,
      yPixelStride,
      uBuffer,
      uBaseOffset,
      uRowStride,
      uPixelStride,
      vBuffer,
      vBaseOffset,
      vRowStride,
      vPixelStride,
      cropLeft,
      cropTop,
      cropRight,
      cropBottom,
      &yPlane,
      &uPlane,
      &vPlane);
  if (status != kStatusOk) return status;

  const int width = cropRight - cropLeft;
  const int height = cropBottom - cropTop;
  const int firstChromaCol = cropLeft / 2;
  const int chromaWidth = (cropRight + 1) / 2 - firstChromaCol;
  const int firstChromaRow = cropTop / 2;
  const int chromaHeight = (cropBottom + 1) / 2 - firstChromaRow;

  const int64_t fullYSum = sumPlaneRegion(yPlane, cropLeft, cropTop, width, height);
  const int64_t fullUSum = sumPlaneRegion(uPlane, firstChromaCol, firstChromaRow, chromaWidth, chromaHeight);
  const int64_t fullVSum = sumPlaneRegion(vPlane, firstChromaCol, firstChromaRow, chromaWidth, chromaHeight);

  const jlong results[5] = {
      static_cast<jlong>(fullYSum),
      static_cast<jlong>(fullUSum),
      static_cast<jlong>(fullVSum),
      static_cast<jlong>(static_cast<int64_t>(width) * static_cast<int64_t>(height)),
      static_cast<jlong>(static_cast<int64_t>(chromaWidth) * static_cast<int64_t>(chromaHeight)),
  };
  env->SetLongArrayRegion(fullOut, 0, 5, results);
  return kStatusOk;
}

/** 零拷贝同时累加全帧与二维分块的 Y/U/V 样本和及样本计数，严格保持 4:2:0 跨块色度共享归属。 */
JNIEXPORT jint JNICALL
Java_com_healthcvapp_acquisition_ppg_processing_NativePixelStatistics_accumulateBlocks(
    JNIEnv* env,
    jclass /*clazz*/,
    jobject yBuffer,
    jint yBaseOffset,
    jint yRowStride,
    jint yPixelStride,
    jobject uBuffer,
    jint uBaseOffset,
    jint uRowStride,
    jint uPixelStride,
    jobject vBuffer,
    jint vBaseOffset,
    jint vRowStride,
    jint vPixelStride,
    jint cropLeft,
    jint cropTop,
    jint cropRight,
    jint cropBottom,
    jintArray rowBoundsArray,
    jintArray colBoundsArray,
    jlongArray fullOut,
    jlongArray blockYSumsOut,
    jlongArray blockUSumsOut,
    jlongArray blockVSumsOut,
    jlongArray blockYCountsOut,
    jlongArray blockChromaCountsOut) {
  if (rowBoundsArray == nullptr || colBoundsArray == nullptr || fullOut == nullptr ||
      blockYSumsOut == nullptr || blockUSumsOut == nullptr || blockVSumsOut == nullptr ||
      blockYCountsOut == nullptr || blockChromaCountsOut == nullptr) {
    return kStatusInvalidArgument;
  }
  if (env->GetArrayLength(fullOut) < 5) {
    return kStatusInvalidArgument;
  }

  const jsize rowBoundsLen = env->GetArrayLength(rowBoundsArray);
  const jsize colBoundsLen = env->GetArrayLength(colBoundsArray);
  if (rowBoundsLen < 2 || colBoundsLen < 2) {
    return kStatusInvalidArgument;
  }
  const int rows = static_cast<int>(rowBoundsLen) - 1;
  const int cols = static_cast<int>(colBoundsLen) - 1;
  const int64_t blockCount64 = static_cast<int64_t>(rows) * static_cast<int64_t>(cols);
  if (blockCount64 <= 0 || blockCount64 > INT32_MAX) {
    return kStatusInvalidArgument;
  }
  const jsize blockCount = static_cast<jsize>(blockCount64);
  if (env->GetArrayLength(blockYSumsOut) < blockCount ||
      env->GetArrayLength(blockUSumsOut) < blockCount ||
      env->GetArrayLength(blockVSumsOut) < blockCount ||
      env->GetArrayLength(blockYCountsOut) < blockCount ||
      env->GetArrayLength(blockChromaCountsOut) < blockCount) {
    return kStatusInvalidArgument;
  }

  DirectPlaneView yPlane{};
  DirectPlaneView uPlane{};
  DirectPlaneView vPlane{};
  const jint status = validateAllPlanes(
      env,
      yBuffer,
      yBaseOffset,
      yRowStride,
      yPixelStride,
      uBuffer,
      uBaseOffset,
      uRowStride,
      uPixelStride,
      vBuffer,
      vBaseOffset,
      vRowStride,
      vPixelStride,
      cropLeft,
      cropTop,
      cropRight,
      cropBottom,
      &yPlane,
      &uPlane,
      &vPlane);
  if (status != kStatusOk) return status;

  std::vector<jint> rowBounds(static_cast<size_t>(rowBoundsLen));
  std::vector<jint> colBounds(static_cast<size_t>(colBoundsLen));
  env->GetIntArrayRegion(rowBoundsArray, 0, rowBoundsLen, rowBounds.data());
  env->GetIntArrayRegion(colBoundsArray, 0, colBoundsLen, colBounds.data());
  if (!validateBounds(rowBounds, cropTop, cropBottom) ||
      !validateBounds(colBounds, cropLeft, cropRight)) {
    return kStatusInvalidArgument;
  }

  std::vector<jlong> blockYSums(static_cast<size_t>(blockCount), 0);
  std::vector<jlong> blockUSums(static_cast<size_t>(blockCount), 0);
  std::vector<jlong> blockVSums(static_cast<size_t>(blockCount), 0);
  std::vector<jlong> blockYCounts(static_cast<size_t>(blockCount), 0);
  std::vector<jlong> blockChromaCounts(static_cast<size_t>(blockCount), 0);

  for (int r = 0; r < rows; ++r) {
    const int yStart = rowBounds[static_cast<size_t>(r)];
    const int yEnd = rowBounds[static_cast<size_t>(r + 1)];
    const int rowBlockBase = r * cols;
    const int64_t rowHeight = static_cast<int64_t>(yEnd - yStart);
    for (int c = 0; c < cols; ++c) {
      const int64_t colWidth =
          static_cast<int64_t>(colBounds[static_cast<size_t>(c + 1)] - colBounds[static_cast<size_t>(c)]);
      blockYCounts[static_cast<size_t>(rowBlockBase + c)] = static_cast<jlong>(rowHeight * colWidth);
    }
    for (int y = yStart; y < yEnd; ++y) {
      const uint8_t* rowPtr =
          yPlane.data + yPlane.baseOffset + static_cast<int64_t>(y) * yPlane.rowStride;
      for (int c = 0; c < cols; ++c) {
        const int xStart = colBounds[static_cast<size_t>(c)];
        const int xCount = colBounds[static_cast<size_t>(c + 1)] - xStart;
        blockYSums[static_cast<size_t>(rowBlockBase + c)] +=
            static_cast<jlong>(sumRowSegment(rowPtr, xStart, xCount, yPlane.pixelStride));
      }
    }
  }

  int64_t fullYSum = 0;
  for (int b = 0; b < static_cast<int>(blockCount); ++b) {
    fullYSum += static_cast<int64_t>(blockYSums[static_cast<size_t>(b)]);
  }
  const int64_t fullYCount =
      static_cast<int64_t>(cropRight - cropLeft) * static_cast<int64_t>(cropBottom - cropTop);

  const int firstChromaCol = cropLeft / 2;
  const int afterLastChromaCol = (cropRight + 1) / 2;
  const int firstChromaRow = cropTop / 2;
  const int afterLastChromaRow = (cropBottom + 1) / 2;
  const int64_t fullChromaCount =
      static_cast<int64_t>(afterLastChromaCol - firstChromaCol) *
      static_cast<int64_t>(afterLastChromaRow - firstChromaRow);

  int64_t fullUSum = 0;
  int64_t fullVSum = 0;
  int firstBlockRow = 0;
  int lastBlockRow = 0;
  for (int chromaY = firstChromaRow; chromaY < afterLastChromaRow; ++chromaY) {
    const int64_t cellTop = static_cast<int64_t>(chromaY) * 2;
    const int firstY = static_cast<int>(cellTop > cropTop ? cellTop : cropTop);
    const int lastY =
        static_cast<int>((cellTop + 2 < cropBottom ? cellTop + 2 : cropBottom) - 1);
    while (firstBlockRow + 1 < rows &&
           rowBounds[static_cast<size_t>(firstBlockRow + 1)] <= firstY) {
      ++firstBlockRow;
    }
    if (lastBlockRow < firstBlockRow) {
      lastBlockRow = firstBlockRow;
    }
    while (lastBlockRow + 1 < rows &&
           rowBounds[static_cast<size_t>(lastBlockRow + 1)] <= lastY) {
      ++lastBlockRow;
    }

    const uint8_t* uRowPtr =
        uPlane.data + uPlane.baseOffset + static_cast<int64_t>(chromaY) * uPlane.rowStride;
    const uint8_t* vRowPtr =
        vPlane.data + vPlane.baseOffset + static_cast<int64_t>(chromaY) * vPlane.rowStride;
    int64_t uOffset = static_cast<int64_t>(firstChromaCol) * uPlane.pixelStride;
    int64_t vOffset = static_cast<int64_t>(firstChromaCol) * vPlane.pixelStride;

    int firstBlockCol = 0;
    int lastBlockCol = 0;
    for (int chromaX = firstChromaCol; chromaX < afterLastChromaCol; ++chromaX) {
      const int64_t cellLeft = static_cast<int64_t>(chromaX) * 2;
      const int firstX = static_cast<int>(cellLeft > cropLeft ? cellLeft : cropLeft);
      const int lastX =
          static_cast<int>((cellLeft + 2 < cropRight ? cellLeft + 2 : cropRight) - 1);
      while (firstBlockCol + 1 < cols &&
             colBounds[static_cast<size_t>(firstBlockCol + 1)] <= firstX) {
        ++firstBlockCol;
      }
      if (lastBlockCol < firstBlockCol) {
        lastBlockCol = firstBlockCol;
      }
      while (lastBlockCol + 1 < cols &&
             colBounds[static_cast<size_t>(lastBlockCol + 1)] <= lastX) {
        ++lastBlockCol;
      }

      const int64_t uVal = uRowPtr[uOffset];
      const int64_t vVal = vRowPtr[vOffset];
      uOffset += uPlane.pixelStride;
      vOffset += vPlane.pixelStride;

      fullUSum += uVal;
      fullVSum += vVal;

      if (firstBlockRow == lastBlockRow && firstBlockCol == lastBlockCol) {
        const size_t blockIdx = static_cast<size_t>(firstBlockRow * cols + firstBlockCol);
        blockUSums[blockIdx] += static_cast<jlong>(uVal);
        blockVSums[blockIdx] += static_cast<jlong>(vVal);
        blockChromaCounts[blockIdx] += 1;
      } else {
        for (int br = firstBlockRow; br <= lastBlockRow; ++br) {
          const int rowBase = br * cols;
          for (int bc = firstBlockCol; bc <= lastBlockCol; ++bc) {
            const size_t blockIdx = static_cast<size_t>(rowBase + bc);
            blockUSums[blockIdx] += static_cast<jlong>(uVal);
            blockVSums[blockIdx] += static_cast<jlong>(vVal);
            blockChromaCounts[blockIdx] += 1;
          }
        }
      }
    }
  }

  const jlong fullResults[5] = {
      static_cast<jlong>(fullYSum),
      static_cast<jlong>(fullUSum),
      static_cast<jlong>(fullVSum),
      static_cast<jlong>(fullYCount),
      static_cast<jlong>(fullChromaCount),
  };
  env->SetLongArrayRegion(fullOut, 0, 5, fullResults);
  env->SetLongArrayRegion(blockYSumsOut, 0, blockCount, blockYSums.data());
  env->SetLongArrayRegion(blockUSumsOut, 0, blockCount, blockUSums.data());
  env->SetLongArrayRegion(blockVSumsOut, 0, blockCount, blockVSums.data());
  env->SetLongArrayRegion(blockYCountsOut, 0, blockCount, blockYCounts.data());
  env->SetLongArrayRegion(blockChromaCountsOut, 0, blockCount, blockChromaCounts.data());
  return kStatusOk;
}

}  // extern "C"
