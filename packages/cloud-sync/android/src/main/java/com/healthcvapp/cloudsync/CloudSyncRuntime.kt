/** 原生进程唯一执行器；服务与 Worker 共用串行锁、持久领取和更新资格。 */
package com.healthcvapp.cloudsync

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.healthcvapp.acquisition.delivery.RPPGBackgroundExecution
import com.healthcvapp.acquisition.delivery.RPPGDeliveries
import com.healthcvapp.acquisition.updates.RPPGUpdateGate
import com.healthcvapp.cloudsync.auth.NativeSessionBroker
import com.healthcvapp.cloudsync.metadata.ClientMetadataCollector
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject

class CloudSyncRuntime internal constructor(
  context: Context,
  val broker: NativeSessionBroker = NativeSessionBroker.get(context.applicationContext),
  private val database: SyncDatabase = SyncDatabase(context.applicationContext),
  private val networkAvailable: () -> Boolean = { connected(context.applicationContext) },
  private val acquireBusiness: () -> AutoCloseable? = RPPGUpdateGate::tryAcquireBusiness,
) {
  private val app = context.applicationContext
  private val clientMetadataCollector = ClientMetadataCollector(app)
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val execution = Mutex()
  private val configuration = Mutex()
  private val startupComplete = CompletableDeferred<Unit>()
  private val activeJobs = ConcurrentHashMap.newKeySet<Job>()
  private val listeners = ConcurrentHashMap.newKeySet<() -> Unit>()
  private val main = Handler(Looper.getMainLooper())
  private val resumed = AtomicInteger()
  private val preferences = app.getSharedPreferences("rppg-cloud-sync-config", Context.MODE_PRIVATE)
  private val directLock = Any()
  private var directPending = false

  init {
    database.recover()
    (app as Application).registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      override fun onActivityResumed(activity: Activity) { resumed.incrementAndGet() }
      override fun onActivityPaused(activity: Activity) { resumed.decrementAndGet() }
      override fun onActivityCreated(activity: Activity, state: Bundle?) = Unit
      override fun onActivityStarted(activity: Activity) = Unit
      override fun onActivityStopped(activity: Activity) = Unit
      override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
      override fun onActivityDestroyed(activity: Activity) = Unit
    })
    RPPGDeliveries.registerReceiver { delivery ->
      // 交付调用方不等待 SQLite 或网络，不占用相机关闭锁。
      scope.launch {
        val data = SyncRecord.delivery(delivery) ?: return@launch
        database.register(data)
        publish()
        scheduleRecovery()
        requestDirect()
      }
    }
    RPPGBackgroundExecution.registerTimeoutHandler { cancelExecution("DATA_SYNC_TIMEOUT") }
    broker.addRevocationListener { cancelExecution("AUTH_PAUSED") }
    broker.addSessionListener {
      publish()
      if (broker.snapshot().optString("status") == "authenticated") scope.launch {
        scheduleRecovery()
        requestDirect()
      }
    }
  }

  /** 在全部 ContentProvider 初始化后执行；不需要 React runtime。 */
  fun initialize() {
    scope.launch {
      try {
        configuration.withLock {
          val base = preferences.getString("serviceBaseUrl", null)
          val channel = preferences.getString("channel", null)
          if (base != null && channel != null && broker.snapshot().optString("status") == "restoring") {
            broker.configure(base, channel)
            broker.command("restore", JSONObject())
          }
        }
        scan()
        scheduleRecovery()
        requestDirect()
      } finally { startupComplete.complete(Unit) }
    }
  }
  suspend fun configure(base: String, channel: String) = withContext(Dispatchers.IO) {
    require(channel.matches(Regex("[A-Za-z0-9_-]+")) && !channel.equals("manager", true))
    val canonical = canonicalBase(base)
    configuration.withLock {
      broker.configure(canonical, channel)
      check(preferences.edit().putString("serviceBaseUrl", canonical).putString("channel", channel).commit()) { "同步服务配置保存失败" }
    }
    scan()
    scheduleRecovery()
    publish()
  }
  suspend fun resume() = withContext(Dispatchers.IO) {
    scan()
    scheduleRecovery()
    requestDirect()
  }
  suspend fun list(): String = withContext(Dispatchers.IO) {
    val owner = broker.snapshot()
    JSONArray().apply { database.all().filter { matches(it, owner) }.forEach { put(it.publicJson()) } }.toString()
  }
  suspend fun acknowledge(taskId: Long, validResult: Boolean) = withContext(Dispatchers.IO) {
    val owner = broker.snapshot()
    val record = database.all().firstOrNull { it.taskId == taskId && matches(it, owner) } ?: throw SyncFailure("TASK_OWNER_MISMATCH")
    if (!record.data.optBoolean("healthRevisionPending")) return@withContext
    database.change(record.id) {
      it.put("phase", "terminal").put("healthRevisionPending", false)
      // 只保留前台已核对这一事实，不保存读数或完整 result。
      it.put("lastFact", if (validResult) "acknowledged_valid" else "acknowledged_terminal")
    }
    publish()
  }
  fun subscribe(listener: () -> Unit): AutoCloseable {
    listeners.add(listener)
    return AutoCloseable { listeners.remove(listener) }
  }
  private fun publish() { main.post { listeners.forEach { runCatching { it() } } } }
  private suspend fun scan() {
    for (delivery in RPPGDeliveries.scan(app)) {
      val data = SyncRecord.delivery(delivery) ?: continue
      database.register(data)
    }
    publish()
  }
  private fun matches(record: SyncRecord, owner: JSONObject): Boolean = owner.optString("status") == "authenticated" && owner.optLong("userId") == record.userId && owner.optString("serviceBaseUrl") == record.base && owner.optString("channel") == record.channel
  private fun recoverable(record: SyncRecord): Boolean = record.phase !in setOf("submitted", "terminal", "create_unknown", "error") && !(record.phase == "paused" && record.data.optString("errorCode") in setOf("MODEL_VERSION_CONFLICT", "MODEL_OR_SUBMIT_CONFLICT"))
  private fun hasPending(): Boolean {
    val owner = broker.snapshot()
    return database.all().any { matches(it, owner) && recoverable(it) }
  }
  private fun scheduleRecovery() {
    val owner = broker.snapshot()
    val pending = database.all().filter { matches(it, owner) && recoverable(it) }
    if (pending.isEmpty()) return
    val manager = WorkManager.getInstance(app)
    for (record in pending) {
      val work = OneTimeWorkRequestBuilder<CloudSyncWorker>()
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .setInitialDelay(30, TimeUnit.SECONDS)
        .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS).build()
      // 每个登记项独立恢复唤醒，避免新产物与另一 Worker 收尾竞争而丢失唤醒。
      manager.enqueueUniqueWork("rppg-cloud-sync-${record.id}", ExistingWorkPolicy.KEEP, work)
    }
  }
  private fun online(): Boolean = networkAvailable()
  private fun requestDirect() {
    if (!hasPending()) return
    if (!online()) { pauseEligible("WAITING_NETWORK"); return }
    synchronized(directLock) {
      if (directPending) return
      directPending = true
    }
    val host = try { RPPGBackgroundExecution.tryAcquireDataSync() } catch (_: Exception) { null }
    if (host != null) {
      scope.launch {
        try { executeOwned(true) } finally {
          try { host.close() } finally { synchronized(directLock) { directPending = false } }
        }
      }
      return
    }
    // 没有合法可见用户动作时仅保留 Worker，不从后台强行启动新前台服务。
    if (resumed.get() <= 0) {
      synchronized(directLock) { directPending = false }
      pauseEligible("BACKGROUND_EXECUTION_UNAVAILABLE")
      return
    }
    try {
      ContextCompat.startForegroundService(app, Intent(app, CloudSyncService::class.java))
    } catch (_: Exception) {
      synchronized(directLock) { directPending = false }
      pauseEligible("FOREGROUND_START_REJECTED")
    }
  }
  internal suspend fun executeFromService() {
    try { executeOwned(true) } finally { synchronized(directLock) { directPending = false } }
  }
  internal fun serviceStopped() { synchronized(directLock) { directPending = false } }
  internal suspend fun executeFromWorker(): Boolean {
    if (broker.snapshot().optString("status") == "restoring") startupComplete.await()
    scan()
    return executeOwned(false)
  }
  /** 单个宿主最多四分钟；无网络不持锁、不占 dataSync 等待。 */
  private suspend fun executeOwned(wake: Boolean): Boolean {
    val job = checkNotNull(currentCoroutineContext()[Job])
    // 等待串行锁的执行同样属于可撤销宿主，不能在退出或系统超时后复活。
    activeJobs.add(job)
    try {
      return execution.withLock {
        if (!hasPending()) return@withLock false
        if (!online()) { pauseEligible("WAITING_NETWORK"); return@withLock true }
        val gate = acquireBusiness() ?: run { pauseEligible("UPDATE_RELOADING"); return@withLock true }
        var wakeLock: PowerManager.WakeLock? = null
        try {
          if (wake) {
            wakeLock = app.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "healthcv:rppg-sync")
            wakeLock.setReferenceCounted(false)
            wakeLock.acquire(BUDGET_MS + 5_000L)
          }
          withTimeout(BUDGET_MS) {
            val owner = broker.snapshot()
            val workflow = SyncWorkflow(database, BrokerSyncTransport(broker, owner.getLong("generation")), clientMetadataCollector::collect, ::publish)
            val attempted = mutableSetOf<Long>()
            // 新定稿项继续按登记顺序排队；失败项本轮只尝试一次，不自旋重试。
            while (true) {
              currentCoroutineContext().ensureActive()
              val candidate = database.all().firstOrNull { it.id !in attempted && matches(it, owner) && recoverable(it) } ?: break
              attempted.add(candidate.id)
              if (!matches(candidate, broker.snapshot()) || broker.snapshot().optLong("generation") != owner.optLong("generation")) break
              if (!online()) { pauseEligible("WAITING_NETWORK"); break }
              if (!database.claim(candidate.id)) continue
              try {
                workflow.execute(candidate.id)
              } catch (error: TimeoutCancellationException) {
                preserveFailure(candidate.id, "EXECUTION_BUDGET_EXCEEDED", false)
                throw error
              } catch (error: CancellationException) {
                preserveFailure(candidate.id, "EXECUTION_CANCELLED", false)
                throw error
              } catch (error: Throwable) {
                val failure = error as? SyncFailure
                val code = failure?.code ?: if (error is org.json.JSONException) "INVALID_RESPONSE" else "NETWORK_UNCONFIRMED"
                val fatal = error is org.json.JSONException || failure != null && (failure.httpStatus in 400..499 && failure.httpStatus !in setOf(401, 429) || code in setOf("MODEL_VERSION_CONFLICT", "MODEL_INPUT_MISMATCH", "MODEL_UNAVAILABLE", "LOCAL_FILE_CHANGED", "INVALID_FILE_RECEIPT", "TASK_IDENTITY_MISMATCH", "TASK_VERSION_MISMATCH", "INVALID_TASK_STATUS", "INVALID_MODEL_PAGE", "INVALID_RESPONSE"))
                preserveFailure(candidate.id, code, fatal)
              } finally { database.release(candidate.id); publish() }
            }
          }
        } catch (_: TimeoutCancellationException) {
          pauseEligible("EXECUTION_BUDGET_EXCEEDED")
        } finally {
          try { if (wakeLock?.isHeld == true) wakeLock.release() } finally { gate.close() }
        }
        hasPending()
      }
    } finally { activeJobs.remove(job) }
  }
  private fun preserveFailure(id: Long, code: String, fatal: Boolean) {
    Log.w("RPPGCloudSync", "同步执行未确认完成：$code")
    database.change(id) {
      val phase = it.getString("phase")
      if (phase !in setOf("submitted", "terminal", "create_unknown")) it.put("phase", if (phase == "creating") "create_unknown" else if (fatal) "error" else "paused")
      if (phase !in setOf("submitted", "terminal")) it.put("errorCode", if (phase == "creating") "CREATE_OUTCOME_UNKNOWN" else code)
    }
  }
  private fun pauseEligible(code: String) {
    val owner = broker.snapshot()
    database.all().filter { matches(it, owner) && recoverable(it) }.forEach { preserveFailure(it.id, code, false) }
    publish()
  }
  fun cancelExecution(code: String) {
    activeJobs.toList().forEach { it.cancel(CancellationException(code)) }
    database.pauseAll(code)
    publish()
  }
  companion object {
    const val BUDGET_MS = 240_000L
    private fun connected(context: Context): Boolean {
      val manager = context.getSystemService(ConnectivityManager::class.java)
      val network = manager.activeNetwork ?: return false
      return manager.getNetworkCapabilities(network)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
    }
    @Volatile private var instance: CloudSyncRuntime? = null
    fun get(context: Context): CloudSyncRuntime = instance ?: synchronized(this) { instance ?: CloudSyncRuntime(context).also { instance = it } }
  }
}
