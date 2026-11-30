/** 管理应用级被动服务、正式测量配置和低频真实运行状态。 */

package com.healthcvapp.acquisition.passive.runtime

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.healthcvapp.acquisition.passive.output.PassiveVideoArtifactStore
import com.healthcvapp.acquisition.passive.service.PassiveCaptureNotifications
import com.healthcvapp.acquisition.passive.service.PassiveCaptureService
import com.healthcvapp.acquisition.rppg.model.RPPGArtifact
import com.healthcvapp.acquisition.rppg.model.RPPGConfig
import com.healthcvapp.acquisition.rppg.model.RPPGInstantHeartRate
import com.healthcvapp.acquisition.rppg.model.RPPGSessionSource
import com.healthcvapp.acquisition.rppg.output.RPPGArtifactStore
import com.healthcvapp.acquisition.storage.acquisitionFilesDirectory
import com.margelo.nitro.acquisition.BuildConfig
import com.margelo.nitro.acquisition.PassiveCaptureCommandResult
import com.margelo.nitro.acquisition.PassiveCaptureConfig
import com.margelo.nitro.acquisition.PassiveCaptureSnapshot
import com.margelo.nitro.acquisition.PassiveCaptureState
import com.margelo.nitro.acquisition.RPPGInstantHeartRateNitroMapper
import com.margelo.nitro.acquisition.Variant_NullType_String
import com.margelo.nitro.core.NullType
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import com.healthcvapp.acquisition.updates.UpdateReloadFailure
import com.healthcvapp.acquisition.updates.UpdateReloadGate
import kotlinx.coroutines.withTimeoutOrNull
import com.healthcvapp.acquisition.delivery.RPPGProductAccess
import com.healthcvapp.acquisition.delivery.RPPGProductContext

/** 应用进程内唯一的被动服务控制器。 */
internal class PassiveCaptureRuntime internal constructor(
  context: Context,
  private val startService: (Context) -> Unit = {
    ContextCompat.startForegroundService(it, Intent(it, PassiveCaptureService::class.java))
  },
  private val checkConditions: (Context) -> Pair<String, String>? = PassiveCaptureNotifications::availabilityFailure,
  private val ensureChannel: (Context) -> Unit = PassiveCaptureNotifications::ensureChannel,
) {
  private val applicationContext = context.applicationContext
  private val preferences = applicationContext.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE)
  private val lock = Any()
  private val commandMutex = Mutex()
  private val mainHandler = Handler(Looper.getMainLooper())
  private val listenerIds = AtomicLong(0L)
  private val listeners = ConcurrentHashMap<Double, (PassiveCaptureSnapshot) -> Unit>()
  private val stateObservers = ConcurrentHashMap<Any, () -> Unit>()
  /** 当前真实服务对象；空值表示没有运行中的服务。 */
  private var service: PassiveCaptureServiceControl? = null
  /** 前台服务首次启动完成时通知启用命令的屏障。 */
  private var pendingStart: CompletableDeferred<PassiveCaptureCommandResult>? = null
  /** 已持久化配置；不会据此推断服务正在运行。 */
  private var config = loadConfig()
  /** 当前由服务回报的真实运行阶段。 */
  private var state = PassiveCaptureState.DISABLED
  /** 当前被动 RPPG 会话；等待或关闭时为空。 */
  private var sessionId: String? = null
  /** 仅属于当前测量会话的逐搏值；不持久化也不用于频谱信号结论。 */
  private var latestInstantHeartRate: RPPGInstantHeartRate? = null
  /** 最近一次触发、跳过、完成或失败原因。 */
  private var lastReason: String? = null
  /** 最近一次命令或设备错误。 */
  private var errorCode: String? = null
  private var errorMessage: String? = null
  /** 仅在当前原生进程内存在，不写入任何持久存储。 */
  private var reloadToken: String? = null
  private var handoffConfig: PassiveCaptureConfig? = null
  private var handoffReady = false
  private var reloadEnvironment: Any? = null
  private var productContext: RPPGProductContext? = null
  private var productGeneration = 0L

  /** 服务关闭时才允许绑定归属，启用中的开发服务不可被产品接管。 */
  suspend fun setProductContext(json: String): PassiveCaptureCommandResult = commandMutex.withLock {
    val owner: RPPGProductContext?
    val generation = RPPGProductAccess.generation()
    try {
      owner = RPPGProductAccess.parse(json)
      if (!RPPGProductAccess.permits(owner, generation)) {
        return@withLock commandResult("PRODUCT_AUTHORIZATION_REVOKED", "产品无扰资格已失效。")
      }
    } catch (error: Throwable) {
      return@withLock commandResult("INVALID_PRODUCT_CONTEXT", error.message ?: "产品归属无效。")
    }
    synchronized(lock) {
      if (service != null || state == PassiveCaptureState.STARTING || state == PassiveCaptureState.STOPPING ||
        UpdateReloadGate.isReloading()
      ) return@withLock commandResult("SERVICE_RUNNING", "请先关闭当前无扰服务，再设置产品归属。")
      productContext = owner
      productGeneration = generation
      commandResult()
    }
  }

  fun productBinding(): Pair<RPPGProductContext?, Long> = synchronized(lock) { productContext to productGeneration }
  fun productAuthorized(): Boolean {
    val (owner, generation) = productBinding()
    return RPPGProductAccess.permits(owner, generation)
  }

  /** 与解锁回调同步撤权；真正资源释放仍由 suspend disable 等待。 */
  fun revokeProductAuthorization() {
    revokePendingHandoff()
    synchronized(lock) {
      service?.revokeProductAuthorization()
      pendingStart?.complete(commandResult("PRODUCT_AUTHORIZATION_REVOKED", "账号已退出，不能启用无扰。"))
      pendingStart = null
    }
  }

  /** 返回服务真实快照，并异步核对正在运行所需的系统条件。 */
  fun getSnapshot(): PassiveCaptureSnapshot {
    synchronized(lock) { service }?.verifyConditions()
    return synchronized(lock) { snapshotLocked() }
  }

  /** 原生控制器的事实订阅独立于会在重载前清理的 JS 服务订阅。 */
  fun observeState(observer: () -> Unit): AutoCloseable {
    val key = Any()
    stateObservers[key] = observer
    return AutoCloseable { stateObservers.remove(key) }
  }

  /** 注册低频状态监听并立即发送真实快照。 */
  fun addListener(listener: (PassiveCaptureSnapshot) -> Unit): Double {
    val id = listenerIds.incrementAndGet().toDouble()
    listeners[id] = listener
    dispatch(id, getSnapshot())
    return id
  }

  /** 移除指定低频监听，不影响其它页面。 */
  fun removeListener(id: Double) {
    listeners.remove(id)
  }

  /** 仅在服务关闭时保存合法配置。 */
  fun setConfig(value: PassiveCaptureConfig): PassiveCaptureCommandResult {
    validateConfig(value)?.let { return commandResult(it.first, it.second) }
    synchronized(lock) {
      if (UpdateReloadGate.isReloading()) return commandResult("UPDATE_RELOADING", "更新交接期间不能修改配置。")
      if (service != null || state == PassiveCaptureState.STARTING || state == PassiveCaptureState.STOPPING) {
        return commandResult("SERVICE_RUNNING", "请先关闭被动采集，再修改周期或正式测量时长。")
      }
      config = value
      preferences.edit()
        .putLong(KEY_INTERVAL_MILLIS, secondsToMillis(value.intervalSeconds))
        .putLong(KEY_MEASUREMENT_DURATION_MILLIS, secondsToMillis(value.measurementDurationSeconds))
        .putInt(KEY_DEFAULTS_VERSION, DEFAULTS_VERSION)
        .apply()
      state = PassiveCaptureState.DISABLED
      sessionId = null
      latestInstantHeartRate = null
      lastReason = "CONFIGURATION_SAVED"
      errorCode = null
      errorMessage = null
      dispatch(snapshotLocked())
    }
    return commandResult()
  }

  /** 用户命令与更新关闭、恢复共用串行入口。 */
  suspend fun enable(): PassiveCaptureCommandResult = commandMutex.withLock {
    if (UpdateReloadGate.isReloading()) return@withLock commandResult("UPDATE_RELOADING", "更新交接期间不能启用采集。")
    enableLocked()
  }

  /** 调用方已持有命令锁；恢复同样等待真实服务启动结果。 */
  private suspend fun enableLocked(restoring: Boolean = false): PassiveCaptureCommandResult {
    if (!productAuthorized()) return commandResult("PRODUCT_AUTHORIZATION_REVOKED", "产品无扰资格已失效。")
    synchronized(lock) {
      if (state == PassiveCaptureState.WAITING ||
        state == PassiveCaptureState.OBSERVING ||
        state == PassiveCaptureState.MEASURING
      ) {
        return commandResult()
      }
      if (service != null || state == PassiveCaptureState.STOPPING) {
        return commandResult("SERVICE_BUSY", "被动采集服务正在完成上一次操作。")
      }
    }
    validateConfig(getSnapshot().config)?.let { return commandResult(it.first, it.second) }
    try {
      if (!restoring) ensureChannel(applicationContext)
    } catch (error: Throwable) {
      return commandResult(
        "NOTIFICATION_CHANNEL_FAILED",
        error.message ?: "无法创建被动采集通知渠道。",
      )
    }
    checkConditions(applicationContext)?.let {
      return commandResult(it.first, it.second)
    }

    val ready = CompletableDeferred<PassiveCaptureCommandResult>()
    synchronized(lock) {
      state = PassiveCaptureState.STARTING
      sessionId = null
      lastReason = "SERVICE_START_REQUESTED"
      errorCode = null
      errorMessage = null
      pendingStart = ready
      dispatch(snapshotLocked())
    }

    try {
      startService(applicationContext)
    } catch (error: Throwable) {
      val details = "FOREGROUND_SERVICE_START_FAILED" to (error.message ?: "系统拒绝启动相机前台服务。")
      failStart(details.first, details.second)
      return commandResult(details.first, details.second)
    }

    return withTimeoutOrNull(SERVICE_START_TIMEOUT_MILLIS) { ready.await() }
      ?: run {
        val details = "FOREGROUND_SERVICE_START_TIMEOUT" to "系统未在限定时间内确认被动服务启动。"
        failStart(details.first, details.second)
        commandResult(details.first, details.second)
      }
  }

  /** 先停止服务接收事件，再等待当前 RPPG 会话收尾并释放相机。 */
  suspend fun disable(): PassiveCaptureCommandResult = commandMutex.withLock {
    revokePendingHandoff()
    val activeService = synchronized(lock) { service }
    if (activeService == null) {
      synchronized(lock) {
        state = PassiveCaptureState.DISABLED
        sessionId = null
        lastReason = "USER_DISABLED"
        errorCode = null
        errorMessage = null
        dispatch(snapshotLocked())
      }
      return@withLock commandResult()
    }

    update(
      state = PassiveCaptureState.STOPPING,
      reason = "USER_DISABLED",
      clearError = true,
    )
    try {
      activeService.stopForUser()
      commandResult()
    } catch (error: Throwable) {
      val message = error.message ?: "关闭被动采集时发生未知错误。"
      update(
        state = PassiveCaptureState.FAILED,
        reason = "STOP_FAILED",
        error = "PASSIVE_STOP_FAILED" to message,
      )
      commandResult("PASSIVE_STOP_FAILED", message)
    }
  }

  /** 合并新旧目录，按真实开始时间查询已发布的被动会话。 */
  suspend fun listArtifacts(): List<RPPGArtifact> = buildList {
    addAll(RPPGArtifactStore(applicationContext.acquisitionFilesDirectory(), localContextDirectory = applicationContext.filesDir).listArtifacts(RPPGSessionSource.PASSIVE))
    addAll(RPPGArtifactStore(applicationContext.filesDir).listArtifacts(RPPGSessionSource.PASSIVE))
    sortWith(compareBy<RPPGArtifact> { it.startedAtSortKey }.thenBy { it.sessionId })
  }

  /** 从旧视频目录扫描完整且媒体可读的历史录像。 */
  suspend fun listVideoArtifacts(): Array<com.margelo.nitro.acquisition.PassiveVideoArtifact> =
    PassiveVideoArtifactStore(applicationContext).listVideoArtifacts()

  /** 服务成功进入前台后建立等待状态并完成启用屏障。 */
  fun onServiceReady(startedService: PassiveCaptureServiceControl): Boolean {
    if (!productAuthorized()) return false
    synchronized(lock) {
      if (pendingStart == null || state != PassiveCaptureState.STARTING) return false
      service = startedService
      state = PassiveCaptureState.WAITING
      sessionId = null
      latestInstantHeartRate = null
      lastReason = "WAITING_FOR_UNLOCK"
      errorCode = null
      errorMessage = null
      pendingStart?.complete(commandResult())
      pendingStart = null
      dispatch(snapshotLocked())
      return true
    }
  }

  /** 服务无法进入前台时如实结束启用命令。 */
  fun onServiceStartFailed(code: String, message: String) {
    failStart(code, message)
  }

  /** 更新服务阶段、当前会话与最近一次低频原因。 */
  fun update(
    state: PassiveCaptureState,
    sessionId: String? = null,
    reason: String? = null,
    error: Pair<String, String>? = null,
    clearError: Boolean = false,
  ) {
    synchronized(lock) {
      this.state = state
      if (this.sessionId != sessionId || state != PassiveCaptureState.MEASURING) {
        latestInstantHeartRate = null
      }
      this.sessionId = sessionId
      if (reason != null) lastReason = reason
      if (clearError) {
        errorCode = null
        errorMessage = null
      }
      error?.let {
        errorCode = it.first
        errorMessage = it.second
      }
      dispatch(snapshotLocked())
    }
  }

  /** 仅接收当前测量会话的逐搏变更，拒绝停止后及旧会话的迟到值。 */
  fun updateInstantHeartRate(sessionId: String, value: RPPGInstantHeartRate?) {
    synchronized(lock) {
      if (this.sessionId != sessionId || state != PassiveCaptureState.MEASURING) return
      if (latestInstantHeartRate == value) return
      latestInstantHeartRate = value
      dispatch(snapshotLocked())
    }
  }

  /** 只更新最近原因，保留正在运行的真实阶段与会话。 */
  fun updateReason(reason: String) {
    synchronized(lock) {
      lastReason = reason
      dispatch(snapshotLocked())
    }
  }

  /** 服务完整收尾后清除运行事实；失败状态保留给界面展示。 */
  fun onServiceStopped(stoppedService: PassiveCaptureServiceControl) {
    synchronized(lock) {
      if (service !== stoppedService) return
      service = null
      sessionId = null
      latestInstantHeartRate = null
      if (state != PassiveCaptureState.FAILED) {
        state = PassiveCaptureState.DISABLED
        errorCode = null
        errorMessage = null
      }
      dispatch(snapshotLocked())
    }
  }

  /** 瞬时状态只用于展示；最终判定还须经过服务的解锁串行入口。 */
  fun updateBusyReason(): String? = synchronized(lock) {
    when (state) {
      PassiveCaptureState.STARTING -> "PASSIVE_STARTING"
      PassiveCaptureState.OBSERVING -> "PASSIVE_OBSERVING"
      PassiveCaptureState.MEASURING -> "PASSIVE_MEASURING"
      PassiveCaptureState.STOPPING -> "PASSIVE_STOPPING"
      PassiveCaptureState.FAILED -> if (service != null) "PASSIVE_RESOURCES_PENDING" else null
      else -> null
    }
  }

  /** 只接受当前空闲事实，不排队等待任何启停或测量结束。 */
  suspend fun prepareReload(environment: Any): String {
    if (!commandMutex.tryLock()) throw UpdateReloadFailure("PASSIVE_COMMAND", "无扰启停命令尚未结束。")
    var acquired: String? = null
    try {
      updateBusyReason()?.let { throw UpdateReloadFailure(it, "无扰正在采集或完成资源收尾。") }
      val activeService = synchronized(lock) { service }
      val previousConfig = synchronized(lock) { if (state == PassiveCaptureState.WAITING && service != null) config else null }
      val acquire = {
        UpdateReloadGate.prepare().also {
          acquired = it
          synchronized(lock) {
            reloadToken = it
            handoffConfig = previousConfig
            handoffReady = false
            reloadEnvironment = environment
          }
        }
      }
      val token = if (activeService != null) activeService.stopForUpdate(acquire) else acquire()
      if (synchronized(lock) { service != null }) {
        throw UpdateReloadFailure("PASSIVE_STOP_FAILED", "无扰服务未确认关闭。")
      }
      listeners.clear()
      return token
    } catch (error: Throwable) {
      acquired?.let { token ->
        synchronized(lock) { reloadToken = null; handoffConfig = null; handoffReady = false; reloadEnvironment = null }
        UpdateReloadGate.release(token)
        val failure = error as? UpdateReloadFailure
          ?: UpdateReloadFailure("PASSIVE_STOP_FAILED", error.message ?: "无扰服务未能安全关闭。")
        update(PassiveCaptureState.FAILED, reason = failure.code, error = failure.code to checkNotNull(failure.message))
      }
      throw (error as? UpdateReloadFailure
        ?: UpdateReloadFailure("PASSIVE_STOP_FAILED", error.message ?: "无扰服务未能安全关闭。"))
    } finally {
      commandMutex.unlock()
    }
  }

  /** 显式关闭立即撤销尚未消费的恢复意图，迟到的前台通知没有开启资格。 */
  fun revokePendingHandoff() {
    val token = synchronized(lock) {
      handoffConfig = null
      handoffReady = false
      reloadToken.also { reloadToken = null; reloadEnvironment = null }
    }
    token?.let(UpdateReloadGate::release)
  }

  /** 重载失败仍只使用本次资格；后台保留一次等待前台的机会。 */
  suspend fun cancelReload(token: String, isForeground: () -> Boolean) = commandMutex.withLock {
    if (!UpdateReloadGate.owns(token) || synchronized(lock) { reloadToken != token }) {
      throw UpdateReloadFailure("UPDATE_TOKEN_INVALID", "更新交接资格已失效。")
    }
    synchronized(lock) { handoffReady = true }
    restoreHandoffLocked(isForeground)
  }

  /** 新根或前台可重复通知；资格在首次前台尝试前消费，失败不重试。 */
  suspend fun completeHandoff(environment: Any, isForeground: () -> Boolean) = commandMutex.withLock {
    synchronized(lock) {
      if (reloadToken == null || (reloadEnvironment === environment && !handoffReady)) return@withLock
      handoffReady = true
    }
    restoreHandoffLocked(isForeground)
  }

  private suspend fun restoreHandoffLocked(isForeground: () -> Boolean) {
    val token = synchronized(lock) { reloadToken } ?: return
    val saved = synchronized(lock) { handoffConfig }
    if (saved != null && !productAuthorized()) {
      revokePendingHandoff()
      return
    }
    if (saved != null && (!synchronized(lock) { handoffReady } || !isForeground())) return
    synchronized(lock) {
      reloadToken = null
      handoffConfig = null
      handoffReady = false
      reloadEnvironment = null
      if (saved != null) config = saved
    }
    try {
      if (saved != null) {
        val result = enableLocked(restoring = true)
        val code = result.errorCode?.asSecondOrNull()
        if (code != null) {
          val message = result.errorMessage?.asSecondOrNull() ?: "无扰恢复失败，服务保持关闭。"
          update(PassiveCaptureState.FAILED, reason = code, error = code to message)
          throw UpdateReloadFailure(code, message)
        }
      }
    } finally {
      UpdateReloadGate.release(token)
    }
  }

  private fun failStart(code: String, message: String) {
    synchronized(lock) {
      service = null
      state = PassiveCaptureState.FAILED
      sessionId = null
      latestInstantHeartRate = null
      lastReason = code
      errorCode = code
      errorMessage = message
      val result = commandResult(code, message)
      pendingStart?.complete(result)
      pendingStart = null
      dispatch(snapshotLocked())
    }
  }

  private fun snapshotLocked() = PassiveCaptureSnapshot(
    state = state,
    config = config,
    minimumHeartRateMeasurementSeconds =
      RPPGConfig.EXPERIMENTAL_V2.minimumSpectralMeasurementNanos.toDouble() / NANOS_PER_SECOND,
    sessionId = nullableString(sessionId),
    latestInstantHeartRate = RPPGInstantHeartRateNitroMapper.toNitro(latestInstantHeartRate),
    lastReason = nullableString(lastReason),
    errorCode = nullableString(errorCode),
    errorMessage = nullableString(errorMessage),
  )

  private fun dispatch(snapshot: PassiveCaptureSnapshot) {
    mainHandler.post {
      stateObservers.values.forEach { it() }
    }
    for (id in listeners.keys) dispatch(id, snapshot)
  }

  private fun dispatch(id: Double, snapshot: PassiveCaptureSnapshot) {
    mainHandler.post {
      listeners[id]?.let { listener ->
        try {
          listener(snapshot)
        } catch (_: Throwable) {
          // 订阅者异常不能中断原生服务控制。
        }
      }
    }
  }

  private fun loadConfig(): PassiveCaptureConfig {
    if (preferences.getInt(KEY_DEFAULTS_VERSION, 0) < DEFAULTS_VERSION) {
      val editor = preferences.edit().putInt(KEY_DEFAULTS_VERSION, DEFAULTS_VERSION)
      // 旧版没有记录配置来源，只迁移与旧默认相等的字段；其余自定义值独立保留。
      // 删除默认键而非写入 debug 数值，确保后续 release 仍按自己的默认周期读取。
      if (preferences.getLong(KEY_INTERVAL_MILLIS, -1L) == LEGACY_DEFAULT_INTERVAL_MILLIS) {
        editor.remove(KEY_INTERVAL_MILLIS)
      }
      if (preferences.getLong(KEY_MEASUREMENT_DURATION_MILLIS, -1L) == LEGACY_DEFAULT_DURATION_MILLIS) {
        editor.remove(KEY_MEASUREMENT_DURATION_MILLIS)
      }
      editor.apply()
    }
    val defaultIntervalMillis = secondsToMillis(DEFAULT_INTERVAL_SECONDS.toDouble())
    val defaultDurationMillis = secondsToMillis(DEFAULT_MEASUREMENT_DURATION_SECONDS.toDouble())
    val intervalMillis = preferences.getLong(KEY_INTERVAL_MILLIS, defaultIntervalMillis)
    val measurementDurationMillis = preferences.getLong(KEY_MEASUREMENT_DURATION_MILLIS, defaultDurationMillis)
    return PassiveCaptureConfig(
      intervalSeconds = intervalMillis.toDouble() / MILLIS_PER_SECOND,
      measurementDurationSeconds = measurementDurationMillis.toDouble() / MILLIS_PER_SECOND,
    )
  }

  private fun validateConfig(value: PassiveCaptureConfig): Pair<String, String>? {
    if (!value.intervalSeconds.isFinite() || value.intervalSeconds <= 0.0 || !canConvertSecondsToNanos(value.intervalSeconds)) {
      return "INVALID_INTERVAL" to "采集周期必须是可换算为纳秒的有限正数。"
    }
    if (
      !value.measurementDurationSeconds.isFinite() ||
      value.measurementDurationSeconds <= 0.0 ||
      !canConvertSecondsToNanos(value.measurementDurationSeconds)
    ) {
      return "INVALID_MEASUREMENT_DURATION" to "正式测量时长必须是可表示的有限正数。"
    }
    return null
  }

  private fun canConvertSecondsToNanos(seconds: Double): Boolean =
    seconds * NANOS_PER_SECOND <= Long.MAX_VALUE.toDouble()
  private fun secondsToMillis(seconds: Double): Long =
    kotlin.math.ceil(seconds * MILLIS_PER_SECOND).toLong().coerceAtLeast(1L)

  private fun commandResult(code: String? = null, message: String? = null) = PassiveCaptureCommandResult(
    errorCode = nullableString(code),
    errorMessage = nullableString(message),
  )

  private fun nullableString(value: String?): Variant_NullType_String =
    if (value == null) Variant_NullType_String.create(NullType.NULL)
    else Variant_NullType_String.create(value)

  private companion object {
    const val PREFERENCES_NAME = "passive_capture"
    const val KEY_INTERVAL_MILLIS = "interval_millis"
    const val KEY_MEASUREMENT_DURATION_MILLIS = "duration_millis"
    const val KEY_DEFAULTS_VERSION = "defaults_version"
    const val DEFAULTS_VERSION = 2
    const val LEGACY_DEFAULT_INTERVAL_MILLIS = 7_200_000L
    const val LEGACY_DEFAULT_DURATION_MILLIS = 30_000L
    val DEFAULT_INTERVAL_SECONDS = if (BuildConfig.DEBUG) 30 else 600
    const val DEFAULT_MEASUREMENT_DURATION_SECONDS = 12
    const val MILLIS_PER_SECOND = 1_000.0
    const val NANOS_PER_SECOND = 1_000_000_000.0
    const val SERVICE_START_TIMEOUT_MILLIS = 8_000L
  }

}

/** 复用应用级被动运行时实例，并且只保留 Application Context。 */
internal object PassiveCaptureRuntimes {
  private val lock = Any()
  /** 单进程持有的唯一控制实例。 */
  private var runtime: PassiveCaptureRuntime? = null

  /** 使用应用 Context 创建或取得运行时，绝不依赖 ReactActivity。 */
  fun get(context: Context): PassiveCaptureRuntime = synchronized(lock) {
    runtime ?: PassiveCaptureRuntime(context.applicationContext).also { runtime = it }
  }
}
