/** 验证系统来源、白名单与缺项语义，不依赖 Activity 或真实设备状态。 */
package com.healthcvapp.cloudsync.metadata

import android.app.ActivityManager
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.res.Resources
import android.hardware.display.DisplayManager
import android.os.Build
import android.view.Display
import androidx.test.core.app.ApplicationProvider
import java.time.Instant
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowBuild

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [35], qualifiers = "w400dp-h800dp-xhdpi")
class ClientMetadataCollectorTest {
  private val context: Context get() = ApplicationProvider.getApplicationContext()

  @Test fun readsInstalledPackageMainDisplayAndHardwareFromApplicationContext() {
    ShadowBuild.setBrand("system-brand")
    ShadowBuild.setManufacturer("system-manufacturer")
    ShadowBuild.setModel("system-model")
    ShadowBuild.setVersionRelease("15-installed")
    ShadowBuild.setSupportedAbis(arrayOf("arm64-v8a", "armeabi-v7a"))
    ShadowBuild.setSystemOnChipManufacturer("system-soc-maker")
    ShadowBuild.setSystemOnChipModel("system-soc")
    val packageInfo = PackageInfo().apply {
      packageName = context.packageName
      versionName = "7.8.9-installed"
      setLongVersionCode(9_007_199_254_740_993L)
    }
    shadowOf(context.packageManager).installPackage(packageInfo)
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    shadowOf(manager).setMemoryInfo(ActivityManager.MemoryInfo().apply {
      totalMem = 6_000_000_000L
      availMem = 123L
    })
    val foreignContext = object : ContextWrapper(context) {
      override fun getApplicationContext(): Context = context
      override fun getSystemService(name: String): Any? = error("不得保留传入上下文")
      override fun getPackageManager(): PackageManager = error("不得保留传入上下文")
      override fun getResources(): Resources = error("不得读取页面资源")
    }
    val before = Instant.now()
    val result = checkNotNull(ClientMetadataCollector(foreignContext).collect())
    val after = Instant.now()

    assertEquals(setOf("schemaVersion", "collectedAt", "device", "os", "app", "screen", "hardware"), keys(result))
    assertEquals(1, result.getInt("schemaVersion"))
    assertTrue(result.get("schemaVersion") is Int)
    val timestamp = Instant.parse(result.getString("collectedAt"))
    assertFalse(timestamp.isBefore(before.minusMillis(1)))
    assertFalse(timestamp.isAfter(after))
    assertTrue(result.getString("collectedAt").endsWith("Z"))
    val device = result.getJSONObject("device")
    assertEquals(setOf("brand", "manufacturer", "model"), keys(device))
    assertEquals(Build.BRAND, device.getString("brand"))
    assertEquals(Build.MANUFACTURER, device.getString("manufacturer"))
    assertEquals(Build.MODEL, device.getString("model"))
    val os = result.getJSONObject("os")
    assertEquals(setOf("name", "version", "apiLevel"), keys(os))
    assertEquals("android", os.getString("name"))
    assertEquals(Build.VERSION.RELEASE, os.getString("version"))
    assertEquals(Build.VERSION.SDK_INT, os.getInt("apiLevel"))
    val app = result.getJSONObject("app")
    assertEquals(setOf("version", "buildNumber"), keys(app))
    assertEquals("7.8.9-installed", app.getString("version"))
    assertEquals("9007199254740993", app.get("buildNumber"))

    val display = (context.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager)
      .getDisplay(Display.DEFAULT_DISPLAY)
    val metrics = context.createDisplayContext(display).resources.displayMetrics
    val screen = result.getJSONObject("screen")
    assertEquals(setOf("widthPx", "heightPx", "density", "densityDpi"), keys(screen))
    assertEquals(display.mode.physicalWidth, screen.getInt("widthPx"))
    assertEquals(display.mode.physicalHeight, screen.getInt("heightPx"))
    assertEquals(metrics.density.toDouble(), screen.getDouble("density"), 0.0)
    assertEquals(metrics.densityDpi, screen.getInt("densityDpi"))
    assertTrue(screen.get("widthPx") is Int)
    assertTrue(screen.get("heightPx") is Int)
    assertTrue(screen.getDouble("density") > 0)
    val hardware = result.getJSONObject("hardware")
    assertEquals(setOf("totalMemoryBytes", "availableProcessorCount", "supportedAbis", "socManufacturer", "socModel"), keys(hardware))
    assertEquals(6_000_000_000L, hardware.getLong("totalMemoryBytes"))
    assertEquals(Runtime.getRuntime().availableProcessors(), hardware.getInt("availableProcessorCount"))
    assertEquals(listOf("arm64-v8a", "armeabi-v7a"), hardware.getJSONArray("supportedAbis").let { values ->
      (0 until values.length()).map { values.getString(it) }
    })
    assertEquals(Build.SOC_MANUFACTURER, hardware.getString("socManufacturer"))
    assertEquals(Build.SOC_MODEL, hardware.getString("socModel"))
  }

  @Test fun failedSystemSourcesLeaveOtherFieldsIntactAndKeepExplicitNulls() {
    ShadowBuild.setModel("available-model")
    val unavailable = object : ContextWrapper(context) {
      override fun getApplicationContext(): Context = this
      override fun getPackageManager(): PackageManager = throw UnsupportedOperationException()
      override fun getSystemService(name: String): Any? = throw UnsupportedOperationException()
    }
    val result = checkNotNull(ClientMetadataCollector(unavailable).collect())
    assertEquals("available-model", result.getJSONObject("device").getString("model"))
    assertEquals("android", result.getJSONObject("os").getString("name"))
    val app = result.getJSONObject("app")
    assertEquals(setOf("version", "buildNumber"), keys(app))
    keys(app).forEach { assertTrue(app.isNull(it)) }
    val screen = result.getJSONObject("screen")
    assertEquals(setOf("widthPx", "heightPx", "density", "densityDpi"), keys(screen))
    keys(screen).forEach { assertTrue(screen.isNull(it)) }
    val hardware = result.getJSONObject("hardware")
    assertTrue(hardware.isNull("totalMemoryBytes"))
    assertTrue(hardware.getInt("availableProcessorCount") > 0)
  }

  @Test fun failedDisplayContextDoesNotDiscardValidMode() {
    val unavailableDensity = object : ContextWrapper(context) {
      override fun getApplicationContext(): Context = this
      override fun createDisplayContext(display: Display): Context = throw UnsupportedOperationException()
    }
    val screen = checkNotNull(ClientMetadataCollector(unavailableDensity).collect()).getJSONObject("screen")
    assertTrue(screen.getInt("widthPx") > 0)
    assertTrue(screen.getInt("heightPx") > 0)
    assertTrue(screen.isNull("density"))
    assertTrue(screen.isNull("densityDpi"))
  }

  @Test fun unknownStringsEmptyAbisAndNonpositiveMemoryBecomeNull() {
    ShadowBuild.setBrand(" unknown ")
    ShadowBuild.setManufacturer("  ")
    ShadowBuild.setModel("")
    ShadowBuild.setVersionRelease("UNKNOWN")
    ShadowBuild.setSystemOnChipManufacturer("unknown")
    ShadowBuild.setSystemOnChipModel(" ")
    ShadowBuild.setSupportedAbis(arrayOf("", "unknown", "  "))
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    shadowOf(manager).setMemoryInfo(ActivityManager.MemoryInfo().apply { totalMem = 0 })
    val result = checkNotNull(ClientMetadataCollector(context).collect())
    val device = result.getJSONObject("device")
    keys(device).forEach { assertTrue(device.isNull(it)) }
    assertTrue(result.getJSONObject("os").isNull("version"))
    val hardware = result.getJSONObject("hardware")
    assertTrue(hardware.isNull("supportedAbis"))
    assertTrue(hardware.isNull("totalMemoryBytes"))
    assertTrue(hardware.isNull("socManufacturer"))
    assertTrue(hardware.isNull("socModel"))
    ShadowBuild.setSupportedAbis(arrayOf("unknown", "arm64-v8a", " ", "x86_64"))
    val abis = checkNotNull(ClientMetadataCollector(context).collect()).getJSONObject("hardware")
      .getJSONArray("supportedAbis")
    assertEquals(2, abis.length())
    assertEquals("arm64-v8a", abis.getString(0))
    assertEquals("x86_64", abis.getString(1))
  }

  @Test @Config(sdk = [30]) fun preAndroid31HasNullSocWithoutLosingOtherHardware() {
    ShadowBuild.setSupportedAbis(arrayOf("arm64-v8a"))
    val result = checkNotNull(ClientMetadataCollector(context).collect())
    val hardware = result.getJSONObject("hardware")
    assertTrue(hardware.has("socManufacturer"))
    assertTrue(hardware.has("socModel"))
    assertTrue(hardware.isNull("socManufacturer"))
    assertTrue(hardware.isNull("socModel"))
    assertTrue(hardware.getInt("availableProcessorCount") > 0)
    assertEquals("arm64-v8a", hardware.getJSONArray("supportedAbis").getString(0))
    assertEquals(30, result.getJSONObject("os").getInt("apiLevel"))
  }

  private fun keys(value: JSONObject): Set<String> = value.keys().asSequence().toSet()
}
