/** 将被动 Nitro 控制命令连接到仅持有 Application Context 的运行时。 */

package com.margelo.nitro.acquisition

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactContext
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.Promise
import com.healthcvapp.acquisition.passive.runtime.PassiveCaptureRuntimes
import com.healthcvapp.acquisition.passive.service.PassiveCaptureNotifications
import kotlinx.coroutines.CompletableDeferred
import java.util.concurrent.atomic.AtomicBoolean

/** 暴露被动服务控制、真实状态、RPPG 结果及历史视频查询。 */
class HybridPassiveCapture : HybridPassiveCaptureSpec() {
  private val context = checkNotNull(NitroModules.applicationContext) {
    "Nitro Application Context is unavailable"
  }.applicationContext
  private val runtime = PassiveCaptureRuntimes.get(context)
  private val batteryRequestLock = Any()
  private var pendingBatteryRequest: CompletableDeferred<Boolean>? = null

  /** 查询通知系统状态，不创建渠道或启用被动服务。 */
  override fun getNotificationSettings(): PassiveCaptureNotificationSettings =
    PassiveCaptureNotifications.settingsSnapshot(context)

  /** 查询当前应用是否已忽略系统电池优化；Android 6.0 以下无需授权并返回 true。 */
  override fun isIgnoringBatteryOptimizations(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
    val powerManager = checkNotNull(context.getSystemService(PowerManager::class.java)) {
      "PowerManager service is unavailable"
    }
    return powerManager.isIgnoringBatteryOptimizations(context.packageName)
  }

  /** 在当前 Activity 上拉起系统忽略电池优化授权，结束后返回最新真实白名单状态。 */
  @SuppressLint("BatteryLife")
  override fun requestIgnoreBatteryOptimizations(): Promise<Boolean> = Promise.async {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || safeIsIgnoringBatteryOptimizations()) {
      return@async true
    }

    var shouldLaunch = false
    val deferred = synchronized(batteryRequestLock) {
      val existing = pendingBatteryRequest
      if (existing != null && !existing.isCompleted) {
        existing
      } else {
        shouldLaunch = true
        CompletableDeferred<Boolean>().also { pendingBatteryRequest = it }
      }
    }
    if (!shouldLaunch) return@async deferred.await()

    val reactContext = NitroModules.applicationContext as? ReactContext
    val currentActivity = reactContext?.currentActivity
    val targetIntent = resolveBatteryOptimizationIntent()
    if (reactContext == null || currentActivity == null || targetIntent == null) {
      completeBatteryRequest(deferred)
      return@async deferred.await()
    }

    val finished = AtomicBoolean(false)
    lateinit var activityListener: BaseActivityEventListener
    lateinit var lifecycleListener: LifecycleEventListener

    fun finish() {
      if (!finished.compareAndSet(false, true)) return
      reactContext.removeActivityEventListener(activityListener)
      reactContext.removeLifecycleEventListener(lifecycleListener)
      completeBatteryRequest(deferred)
    }

    activityListener = object : BaseActivityEventListener() {
      override fun onActivityResult(
        activity: Activity,
        requestCode: Int,
        resultCode: Int,
        data: Intent?,
      ) {
        if (requestCode != REQUEST_CODE_IGNORE_BATTERY_OPTIMIZATIONS) return
        finish()
      }
    }
    lifecycleListener = object : LifecycleEventListener {
      override fun onHostResume() = Unit
      override fun onHostPause() = Unit
      override fun onHostDestroy() = finish()
    }

    reactContext.addActivityEventListener(activityListener)
    reactContext.addLifecycleEventListener(lifecycleListener)
    currentActivity.runOnUiThread {
      if (finished.get() || currentActivity.isFinishing || currentActivity.isDestroyed) {
        finish()
        return@runOnUiThread
      }
      try {
        @Suppress("DEPRECATION")
        currentActivity.startActivityForResult(targetIntent, REQUEST_CODE_IGNORE_BATTERY_OPTIMIZATIONS)
      } catch (_: Throwable) {
        finish()
      }
    }

    deferred.await()
  }

  /** 优先解析系统忽略电池优化弹窗，不支持时兜底电池优化设置列表。 */
  @SuppressLint("BatteryLife")
  private fun resolveBatteryOptimizationIntent(): Intent? {
    val packageManager = context.packageManager
    val directIntent = Intent(
      Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
      Uri.parse("package:${context.packageName}"),
    )
    if (directIntent.resolveActivity(packageManager) != null) return directIntent
    val fallbackIntent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
    return if (fallbackIntent.resolveActivity(packageManager) != null) fallbackIntent else null
  }

  /** 安全读取当前忽略电池优化状态，系统服务不可用时回退 false。 */
  private fun safeIsIgnoringBatteryOptimizations(): Boolean =
    runCatching { isIgnoringBatteryOptimizations() }.getOrDefault(false)

  /** 结束挂起请求并释放并发占位。 */
  private fun completeBatteryRequest(deferred: CompletableDeferred<Boolean>) {
    synchronized(batteryRequestLock) {
      if (pendingBatteryRequest === deferred) pendingBatteryRequest = null
    }
    deferred.complete(safeIsIgnoringBatteryOptimizations())
  }

  private companion object {
    const val REQUEST_CODE_IGNORE_BATTERY_OPTIMIZATIONS = 41023
  }

  /** 返回原生服务快照，不根据保存的用户偏好推断运行状态。 */
  override fun getSnapshot(): PassiveCaptureSnapshot = runtime.getSnapshot()

  /** 保存仅在服务关闭时修改的周期和正式测量时长。 */
  override fun setConfig(config: PassiveCaptureConfig): Promise<PassiveCaptureCommandResult> = Promise.async {
    runtime.setConfig(config)
  }

  override fun setProductContext(contextJson: String): Promise<PassiveCaptureCommandResult> = Promise.async {
    runtime.setProductContext(contextJson)
  }

  /** 用户明确启用后启动前台服务，等待状态不打开相机。 */
  override fun enable(): Promise<PassiveCaptureCommandResult> = updateReloadCommand(
    "PASSIVE_COMMAND",
    { PassiveCaptureCommandResult(Variant_NullType_String.create(it.code), Variant_NullType_String.create(it.message ?: "更新期间不能启用无扰。")) },
  ) {
    runtime.enable()
  }

  /** 停止接收解锁事件，并等待当前 RPPG 会话收尾和相机释放。 */
  override fun disable(): Promise<PassiveCaptureCommandResult> = Promise.async {
    runtime.disable()
  }

  /** 查询共用结果存储中已发布的被动 RPPG 三件套。 */
  override fun listArtifacts(): Promise<Array<com.margelo.nitro.acquisition.RPPGArtifact>> = Promise.async {
    runtime.listArtifacts().map { RPPGArtifactNitroMapper.toNitro(it) }.toTypedArray()
  }

  /** 查询保留在旧目录中的已完成历史视频。 */
  override fun listVideoArtifacts(): Promise<Array<PassiveVideoArtifact>> = Promise.async {
    runtime.listVideoArtifacts()
  }

  /** 注册应用级低频状态监听并返回释放标识。 */
  override fun addListener(listener: (PassiveCaptureSnapshot) -> Unit): Double = runtime.addListener(listener)

  /** 解除指定状态监听，不影响原生服务或其它订阅。 */
  override fun removeListener(listenerId: Double) {
    runtime.removeListener(listenerId)
  }
}
