/** 仅采集任务留档白名单，不读取设备标识、账号或运行时性能。 */
package com.healthcvapp.cloudsync.metadata

import android.app.ActivityManager
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Build
import android.view.Display
import androidx.core.content.pm.PackageInfoCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject

class ClientMetadataCollector(context: Context) {
  private val applicationContext = context.applicationContext

  /** 返回首次提交前的配置快照；字段读取失败保留其余字段，整份不可用返回 null。 */
  fun collect(): JSONObject? = try {
    val packageInfo = read {
      @Suppress("DEPRECATION")
      applicationContext.packageManager.getPackageInfo(applicationContext.packageName, 0)
    }
    val display = read {
      (applicationContext.getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager)
        ?.getDisplay(Display.DEFAULT_DISPLAY)
    }
    val mode = read { display?.mode }
    val metrics = read {
      display?.let { applicationContext.createDisplayContext(it).resources.displayMetrics }
    }
    val totalMemory = read {
      val manager = applicationContext.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
      manager?.let {
        val info = ActivityManager.MemoryInfo()
        it.getMemoryInfo(info)
        info.totalMem.takeIf { bytes -> bytes > 0 }
      }
    }
    val supportedAbis = read {
      val values = JSONArray()
      for (abi in Build.SUPPORTED_ABIS) knownString(abi)?.let { values.put(it) }
      if (values.length() == 0) null else values
    }
    val collectedAt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
      timeZone = TimeZone.getTimeZone("UTC")
    }.format(Date())

    JSONObject()
      .put("schemaVersion", 1)
      .put("collectedAt", collectedAt)
      .put("device", JSONObject()
        .put("brand", read { knownString(Build.BRAND) } ?: JSONObject.NULL)
        .put("manufacturer", read { knownString(Build.MANUFACTURER) } ?: JSONObject.NULL)
        .put("model", read { knownString(Build.MODEL) } ?: JSONObject.NULL))
      .put("os", JSONObject()
        .put("name", "android")
        .put("version", read { knownString(Build.VERSION.RELEASE) } ?: JSONObject.NULL)
        .put("apiLevel", read { Build.VERSION.SDK_INT.takeIf { it > 0 } } ?: JSONObject.NULL))
      .put("app", JSONObject()
        .put("version", read { knownString(packageInfo?.versionName) } ?: JSONObject.NULL)
        .put("buildNumber", read {
          packageInfo?.let { PackageInfoCompat.getLongVersionCode(it).toString() }
        } ?: JSONObject.NULL))
      .put("screen", JSONObject()
        // Display.Mode 为自然方向的显示模式，不采用页面窗口宽高。
        .put("widthPx", read { mode?.physicalWidth?.takeIf { it > 0 } } ?: JSONObject.NULL)
        .put("heightPx", read { mode?.physicalHeight?.takeIf { it > 0 } } ?: JSONObject.NULL)
        .put("density", read { metrics?.density?.takeIf { it.isFinite() && it > 0 } } ?: JSONObject.NULL)
        .put("densityDpi", read { metrics?.densityDpi?.takeIf { it > 0 } } ?: JSONObject.NULL))
      .put("hardware", JSONObject()
        .put("totalMemoryBytes", totalMemory ?: JSONObject.NULL)
        .put("availableProcessorCount", read {
          Runtime.getRuntime().availableProcessors().takeIf { it > 0 }
        } ?: JSONObject.NULL)
        .put("supportedAbis", supportedAbis ?: JSONObject.NULL)
        .put("socManufacturer", read {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) knownString(Build.SOC_MANUFACTURER) else null
        } ?: JSONObject.NULL)
        .put("socModel", read {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) knownString(Build.SOC_MODEL) else null
        } ?: JSONObject.NULL))
  } catch (_: Exception) {
    null
  }

  /** 单个系统来源不可用时只将对应字段置空。 */
  private inline fun <T> read(block: () -> T?): T? = try {
    block()
  } catch (_: Exception) {
    null
  }

  /** 空白和系统 unknown 均不作为有效配置上传。 */
  private fun knownString(value: String?): String? =
    value?.trim()?.takeIf { it.isNotEmpty() && !it.equals(Build.UNKNOWN, ignoreCase = true) }
}
