package com.healthcvapp.cloudsync.auth

import android.content.Context
import android.util.Log
import com.healthcvapp.acquisition.delivery.RPPGProductAccess
import com.healthcvapp.acquisition.updates.RPPGUpdateGate
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.Callback
import okhttp3.ConnectionPool
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.CopyOnWriteArrayList
import okhttp3.ResponseBody
import okio.ForwardingSource
import okio.buffer
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resumeWithException

/** 唯一可写的会话权威；所有状态与凭据提交在同一短临界区内完成。 */
class NativeSessionBroker internal constructor(
  context: Context,
  private val storage: CredentialStore = NativeCredentialStore(context),
  internal val http: OkHttpClient = OkHttpClient.Builder()
    .connectTimeout(30, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS)
    .callTimeout(45, TimeUnit.SECONDS).retryOnConnectionFailure(false)
    .connectionPool(ConnectionPool(0, 1, TimeUnit.MILLISECONDS))
    .followRedirects(false).followSslRedirects(false).build(),
  private val revokeAcquisition: () -> Unit = { RPPGProductAccess.revoke(context) },
  private val closeAcquisition: suspend () -> Unit = { RPPGProductAccess.close(context) },
  private val acquireBusiness: () -> AutoCloseable? = { RPPGUpdateGate.tryAcquireBusiness() },
) {
  // 只读请求允许 OkHttp 恢复失效连接并使用独立短保活连接池；写请求与令牌轮换禁止空闲复用与传输重放。
  internal val readHttp = http.newBuilder()
    .connectionPool(ConnectionPool(5, 3, TimeUnit.SECONDS))
    .retryOnConnectionFailure(true)
    .build()
  private val context = context.applicationContext
  private val preferences = context.getSharedPreferences("cloud-session-control", Context.MODE_PRIVATE)
  private val lock = Any()
  private val closing = Mutex()
  private var closedGeneration = -1L
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val revocationListeners = CopyOnWriteArrayList<() -> Unit>()
  private val sessionListeners = CopyOnWriteArrayList<() -> Unit>()
  private val barriers = CopyOnWriteArrayList<suspend () -> Unit>()
  private val calls = mutableSetOf<Call>()
  private var publishedSnapshot = ""
  private var baseUrl = preferences.getString("baseUrl", "")!!
  private var channel = preferences.getString("channel", "")!!
  private var generation = preferences.getLong("generation", 0)
  private var version = 0L
  private var status = "restoring"
  private var reason: String? = null
  private var record: JSONObject? = null
  private var identity: JSONObject? = null
  private var loaded = false
  private var refreshFlight: Pair<Long, Deferred<JSONObject>>? = null
  private data class ProductGrant(val baseUrl: String, val channel: String, val userId: Long)
  @Volatile private var productGrant: ProductGrant? = null

  init {
    RPPGProductAccess.registerValidator { owner ->
      // 采集锁内的准入不得反向获取 broker 锁，避免与同步撤权形成锁反转。
      val grant = productGrant
      grant != null && grant.userId == owner.userId &&
        grant.baseUrl == owner.serviceBaseUrl.trimEnd('/') && grant.channel == owner.channel
    }
  }

  fun addRevocationListener(listener: () -> Unit) { revocationListeners.add(listener) }
  fun addSessionListener(listener: () -> Unit) { sessionListeners.add(listener) }
  fun addRevocationBarrier(barrier: suspend () -> Unit) { barriers.add(barrier) }

  fun configure(serviceBaseUrl: String, channel: String) {
    val url = serviceBaseUrl.trim().trimEnd('/').toHttpUrl()
    require(url.username.isEmpty() && url.password.isEmpty() && url.query == null && url.fragment == null)
    require(channel.isNotBlank() && !channel.equals("manager", true) && !channel.contains('/'))
    synchronized(lock) {
      if (baseUrl == url.toString().trimEnd('/') && this.channel == channel) return
      retireLocked()
      baseUrl = url.toString().trimEnd('/')
      this.channel = channel
      check(preferences.edit().putString("baseUrl", baseUrl).putString("channel", channel).commit())
      record = null
      loaded = false
      version = 0
      status = "restoring"
    }
    changed()
  }

  fun snapshot(): JSONObject = synchronized(lock) {
    JSONObject().put("generation", generation).put("credentialVersion", version)
      .put("status", status).put("serviceBaseUrl", baseUrl).put("channel", channel).apply {
        reason?.let { put("reason", it) }
        if (status == "authenticated") {
          put("userId", identity!!.getLong("userId"))
          put("username", identity!!.getString("username"))
        }
      }
  }

  /** 返回安全错误封套，不将网络异常的 URL、正文或凭据交给普通状态。 */
  suspend fun command(action: String, payload: JSONObject): JSONObject = withContext(Dispatchers.IO) {
    try {
      val data: Any? = when (action) {
        "migrationStatus" -> synchronized(lock) {
          loadLocked()
          if (payload.optBoolean("beginCleanup")) {
            saveLocked(copyRecord().put("migrationComplete", false))
            unavailableLocked("migration-pending")
          }
          JSONObject().put("takenOver", record?.optBoolean("takenOver") == true)
            .put("complete", migrationComplete())
        }
        "importLegacy" -> importLegacy(payload)
        "completeMigration" -> {
          synchronized(lock) {
            loadLocked()
            val next = copyRecord().put("takenOver", true).put("migrationComplete", true)
            saveLocked(next)
          }
          restore()
        }
        "restore" -> restore()
        "login" -> login(payload)
        "register" -> api("auth/register", payload)
        "logout" -> logout(payload.optBoolean("skipRemote"))
        "lease" -> synchronized(lock) { leaseLocked(payload.getLong("generation")) }
        "refresh" -> {
          refresh(payload.getLong("generation"), payload.getLong("credentialVersion"))
          synchronized(lock) { leaseLocked(payload.getLong("generation")) }
        }
        else -> throw SessionFailure("invalid-command")
      }
      JSONObject().put("snapshot", snapshot()).put("data", data ?: JSONObject.NULL)
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (error: Exception) {
      val failure = error as? SessionFailure
      JSONObject().put("snapshot", snapshot()).put("error", JSONObject()
        .put("kind", failure?.kind ?: "session")
        .put("code", failure?.errorCode ?: "credential-storage-failed")
        .apply { failure?.httpStatus?.let { put("status", it) } })
    }
  }

  /** 每次请求捕获代次及凭据版本；只对明确 INVALID_TOKEN 最多刷新和重发一次。 */
  suspend fun execute(request: Request, expectedUserId: Long? = null): Response {
    val start = synchronized(lock) {
      requireOwnerLocked(request, expectedUserId)
      leaseLocked(generation)
    }
    val expectedGeneration = start.getLong("generation")
    val first = sendAuthorized(request, start, expectedUserId)
    if (!invalidAccess(first)) return first
    first.close()
    refresh(expectedGeneration, start.getLong("credentialVersion"))
    val next = synchronized(lock) {
      checkGenerationLocked(expectedGeneration)
      requireOwnerLocked(request, expectedUserId)
      leaseLocked(expectedGeneration)
    }
    return sendAuthorized(request, next, expectedUserId)
  }

  private suspend fun sendAuthorized(request: Request, lease: JSONObject, userId: Long?): Response {
    val call = synchronized(lock) {
      checkGenerationLocked(lease.getLong("generation"))
      requireOwnerLocked(request, userId)
      (if (request.method == "GET") readHttp else http).newCall(request.newBuilder().header("Authorization", "Bearer ${lease.getString("accessToken")}").build())
        .also { calls.add(it) }
    }
    return awaitCall(call, tracked = true)
  }

  private fun requireOwnerLocked(request: Request, userId: Long?) {
    if (status != "authenticated" || !migrationComplete() ||
      (userId != null && identity?.optLong("userId") != userId)) throw SessionFailure("not-authenticated")
    val root = apiUrl("")
    if (request.url.scheme != root.scheme || request.url.host != root.host || request.url.port != root.port ||
      !request.url.encodedPath.startsWith(root.encodedPath)) throw SessionFailure("session-changed")
  }

  private fun leaseLocked(expected: Long): JSONObject {
    checkGenerationLocked(expected)
    if (status != "authenticated" || !migrationComplete()) throw SessionFailure("not-authenticated")
    return pairLocked().put("generation", generation).put("credentialVersion", version).apply { remove("refreshToken") }
  }

  private fun pairLocked(): JSONObject {
    val pair = record?.optJSONObject("tokens") ?: throw SessionFailure("not-authenticated")
    return JSONObject(pair.toString())
  }

  private fun checkGenerationLocked(expected: Long) {
    if (expected != generation) throw SessionFailure("session-changed")
  }

  private suspend fun importLegacy(payload: JSONObject): JSONObject? {
    val expected = synchronized(lock) {
      loadLocked()
      if (record?.optBoolean("takenOver") == true) throw SessionFailure("migration-already-owned")
      val tokens = checkedPair(payload)
      saveLocked(copyRecord().put("tokens", tokens).put("takenOver", true)
        .put("migrationComplete", false).put("refreshUnknown", false).put("revoked", false)
        .put("credentialVersion", version + 1))
      generation
    }
    return confirm(expected)
  }

  private suspend fun restore(): JSONObject? {
    val expected = synchronized(lock) {
      loadLocked()
      if (status == "authenticated" && migrationComplete()) return identity
      if (record?.optBoolean("refreshUnknown") == true) {
        unavailableLocked("refresh-indeterminate")
        return null
      }
      if (record?.optJSONObject("tokens") == null || record?.optBoolean("revoked") == true ||
        preferences.getBoolean(revokedKey(), false)) {
        status = "anonymous"
        reason = null
        changed()
        return null
      }
      status = "restoring"
      generation
    }
    return confirm(expected)
  }

  private suspend fun login(payload: JSONObject): JSONObject {
    val expected = synchronized(lock) {
      loadLocked()
      retireLocked()
      status = "restoring"
      reason = null
      saveLocked(copyRecord().apply { remove("userId") }.put("tokens", JSONObject.NULL).put("revoked", true))
      generation
    }
    changed()
    closeRevokedResources(expected)
    try {
      val tokens = checkedPair(api("auth/login", payload, expected = expected) as? JSONObject ?: throw SessionFailure("invalid-response"))
      synchronized(lock) {
        checkGenerationLocked(expected)
        saveLocked(copyRecord().put("tokens", tokens).put("revoked", false)
          .put("refreshUnknown", false).put("credentialVersion", version + 1))
        if (!preferences.edit().putBoolean(revokedKey(), false).commit()) {
          unavailableLocked("credential-storage")
          throw SessionFailure("credential-storage-failed")
        }
      }
      return confirm(expected) ?: throw SessionFailure("identity-unconfirmed")
    } catch (error: Exception) {
      synchronized(lock) {
        if (generation == expected && status == "restoring") status = "anonymous"
      }
      changed()
      throw error
    }
  }

  private suspend fun confirm(expected: Long): JSONObject? {
    try {
      closeRevokedResources(expected)
      var lease = synchronized(lock) {
        checkGenerationLocked(expected)
        pairLocked().put("credentialVersion", version)
      }
      var response = identityRequest(expected, lease.getString("accessToken"))
      if (invalidAccess(response)) {
        response.close()
        refresh(expected, lease.getLong("credentialVersion"))
        lease = synchronized(lock) { checkGenerationLocked(expected); pairLocked() }
        response = identityRequest(expected, lease.getString("accessToken"))
      }
      val account = decode(response) as? JSONObject ?: throw SessionFailure("invalid-response")
      require(account.getLong("userId") > 0 && account.getString("username").isNotEmpty())
      synchronized(lock) {
        checkGenerationLocked(expected)
        val previous = record?.optLong("userId", 0) ?: 0
        if (previous != 0L && previous != account.getLong("userId")) throw SessionFailure("identity-unconfirmed")
        saveLocked(copyRecord().put("userId", account.getLong("userId")))
        identity = JSONObject().put("userId", account.getLong("userId")).put("username", account.getString("username"))
        status = if (migrationComplete()) "authenticated" else "unavailable"
        reason = if (migrationComplete()) null else "migration-pending"
        productGrant = if (status == "authenticated") ProductGrant(baseUrl, channel, account.getLong("userId")) else null
      }
      changed()
      return account
    } catch (error: Exception) {
      if (error is SessionFailure && error.httpStatus == 401 && error.errorCode == "INVALID_TOKEN") {
        invalidate(expected)
      } else synchronized(lock) {
        if (generation == expected && reason != "refresh-indeterminate" && reason != "credential-storage") {
          unavailableLocked(if (error is SessionFailure && error.kind in listOf("network", "timeout")) "network" else "identity-unconfirmed")
        }
      }
      changed()
      throw error
    }
  }

  private suspend fun identityRequest(expected: Long, access: String): Response {
    val call = synchronized(lock) {
      checkGenerationLocked(expected)
      readHttp.newCall(Request.Builder().url(apiUrl("users/me")).header("Authorization", "Bearer $access").build())
        .also { calls.add(it) }
    }
    return awaitCall(call, true)
  }

  /** 未知意图先落盘，进程被杀也不能再次消费旧一次性 Refresh。 */
  private suspend fun refresh(expected: Long, expectedVersion: Long): JSONObject {
    val flight = synchronized(lock) {
      checkGenerationLocked(expected)
      if (version != expectedVersion) return pairLocked()
      refreshFlight?.takeIf { it.first == expected }?.second ?: run {
        if (record?.optBoolean("refreshUnknown") == true) throw SessionFailure("refresh-indeterminate")
        val gate = acquireBusiness() ?: throw SessionFailure("update-in-progress")
        val previous = pairLocked()
        val refreshUrl = apiUrl("auth/refresh")
        try {
          saveLocked(copyRecord().put("refreshUnknown", true))
        } catch (error: Exception) {
          gate.close()
          throw error
        }
        scope.async {
          try {
            val rotated = checkedPair(api("auth/refresh", JSONObject().put("refreshToken", previous.getString("refreshToken")), tracked = false, frozenUrl = refreshUrl)
              as? JSONObject ?: throw SessionFailure("invalid-response"))
            synchronized(lock) {
              if (generation == expected) {
                saveLocked(copyRecord().put("tokens", rotated).put("refreshUnknown", false)
                  .put("credentialVersion", version + 1))
              }
            }
            changed()
            rotated
          } catch (error: Exception) {
            if (error is SessionFailure && error.httpStatus == 401 && error.errorCode == "INVALID_TOKEN") invalidate(expected)
            else synchronized(lock) {
              if (generation == expected && reason != "credential-storage") unavailableLocked("refresh-indeterminate")
            }
            changed()
            throw error
          } finally {
            gate.close()
          }
        }.also { deferred ->
          refreshFlight = expected to deferred
          deferred.invokeOnCompletion {
            synchronized(lock) { if (refreshFlight?.second === deferred) refreshFlight = null }
          }
        }
      }
    }
    return flight.await().also { synchronized(lock) { checkGenerationLocked(expected) } }
  }

  private suspend fun invalidate(expected: Long) {
    val retired = synchronized(lock) {
      if (generation != expected) return
      retireLocked()
      saveLocked(copyRecord().put("tokens", JSONObject.NULL).put("revoked", true).put("refreshUnknown", false))
      status = "anonymous"
      generation
    }
    changed()
    closeRevokedResources(retired)
  }

  private suspend fun logout(skipRemote: Boolean = false): JSONObject {
    val previous: JSONObject?
    val pending: Deferred<JSONObject>?
    val logoutUrl: okhttp3.HttpUrl
    val retired: Long
    synchronized(lock) {
      try { loadLocked() } catch (_: SessionFailure) { /* 读取失败也必须先撤权。 */ }
      logoutUrl = apiUrl("auth/logout")
      previous = record?.optJSONObject("tokens")?.let { JSONObject(it.toString()) }
      pending = refreshFlight?.takeIf { it.first == generation }?.second
      retireLocked()
      retired = generation
      status = "anonymous"
      reason = null
    }
    changed()
    var closure = "succeeded"
    try { closeRevokedResources(retired) } catch (_: Exception) { closure = "failed" }
    val deletion = synchronized(lock) {
      try {
        if (retired != generation) return@synchronized "succeeded"
        saveLocked(copyRecord().put("takenOver", true).put("tokens", JSONObject.NULL).put("revoked", true).put("refreshUnknown", false))
        "succeeded"
      } catch (_: Exception) {
        unavailableLocked("credential-storage")
        "failed"
      }
    }
    val remote = if (skipRemote) {
      "not-attempted"
    } else {
      // 刷新可能已经轮换。只用于撤销，不将迟到令牌发布或落盘。
      val latest = try { pending?.await() ?: previous } catch (_: Exception) { previous }
      if (latest == null) "not-attempted" else try {
        api("auth/logout", JSONObject().put("refreshToken", latest.getString("refreshToken")), tracked = false, frozenUrl = logoutUrl)
        "confirmed"
      } catch (_: Exception) { "unconfirmed" }
    }
    changed()
    return JSONObject().put("credentialDeletion", deletion).put("remoteRevocation", remote).put("acquisitionClosure", closure)
  }

  private suspend fun closeRevokedResources(expected: Long) = closing.withLock {
    val needed = synchronized(lock) { generation == expected && closedGeneration < expected }
    if (!needed) return@withLock
    var failure: Exception? = null
    for (barrier in barriers) try { barrier() } catch (error: Exception) { failure = error }
    try { closeAcquisition() } catch (error: Exception) { failure = error }
    failure?.let { throw SessionFailure("acquisition-close-failed") }
    synchronized(lock) { closedGeneration = expected }
  }

  /** 同步撤权先于任何等待；持久墓碑保证删除失败重启后也不会恢复旧凭据。 */
  private fun retireLocked() {
    generation += 1
    identity = null
    productGrant = null
    status = "anonymous"
    reason = null
    val saved = preferences.edit().putLong("generation", generation).putBoolean(revokedKey(), true).commit()
    revokeAcquisition()
    calls.toList().forEach { it.cancel() }
    revocationListeners.forEach { it() }
    if (!saved) {
      unavailableLocked("credential-storage")
      throw SessionFailure("credential-storage-failed")
    }
  }

  private fun loadLocked() {
    if (loaded) return
    if (baseUrl.isBlank() || channel.isBlank()) throw SessionFailure("not-configured")
    try {
      record = storage.read(scopeKey())
      version = record?.optLong("credentialVersion", 0) ?: 0
      loaded = true
    } catch (_: Exception) {
      unavailableLocked("credential-storage")
      throw SessionFailure("credential-storage-failed")
    }
  }

  private fun copyRecord() = JSONObject(record?.toString() ?: "{}")
  private fun migrationComplete() = record?.optBoolean("migrationComplete") == true
  private fun scopeKey() = "$baseUrl\n$channel"
  private fun revokedKey() = "revoked:${scopeKey()}"
  private fun saveLocked(next: JSONObject) {
    try { storage.write(scopeKey(), next); record = next; version = next.optLong("credentialVersion", version) } catch (_: Exception) {
      unavailableLocked("credential-storage")
      throw SessionFailure("credential-storage-failed")
    }
  }
  private fun unavailableLocked(value: String) { productGrant = null; status = "unavailable"; reason = value; changed() }
  private fun changed() {
    val changed = synchronized(lock) {
      val next = snapshot().toString()
      if (publishedSnapshot == next) false else { publishedSnapshot = next; true }
    }
    if (changed) sessionListeners.forEach { it() }
  }

  private fun apiUrl(path: String) = baseUrl.toHttpUrl().newBuilder().addPathSegment("api").addPathSegment("v1")
    .addPathSegment(channel).apply { if (path.isEmpty()) addPathSegment("") else path.split('/').forEach { addPathSegment(it) } }.build()

  private suspend fun api(
    path: String,
    payload: JSONObject,
    tracked: Boolean = true,
    expected: Long? = null,
    frozenUrl: okhttp3.HttpUrl? = null,
  ): Any? {
    val call = synchronized(lock) {
      expected?.let { checkGenerationLocked(it) }
      http.newCall(Request.Builder().url(frozenUrl ?: apiUrl(path)).header("Accept", "application/json")
        .post(payload.toString().toRequestBody("application/json".toMediaType())).build()).also { if (tracked) calls.add(it) }
    }
    return decode(awaitCall(call, tracked))
  }

  private fun checkedPair(value: JSONObject): JSONObject {
    val access = value.getString("accessToken")
    val refresh = value.getString("refreshToken")
    if (access.isBlank() || refresh.isBlank()) throw SessionFailure("invalid-response")
    return JSONObject().put("accessToken", access).put("refreshToken", refresh)
  }

  private fun invalidAccess(response: Response): Boolean = response.code == 401 && try {
    JSONObject(response.peekBody(65536).string()).optString("code") == "INVALID_TOKEN"
  } catch (_: Exception) { false }

  private fun decode(response: Response): Any? = response.use {
    val body = try { JSONObject(it.body?.string() ?: "") } catch (_: Exception) { throw SessionFailure("invalid-response", "api", it.code) }
    if (!it.isSuccessful || body.optString("code") != "OK") {
      throw SessionFailure(body.optString("code", "invalid-response"), "api", it.code)
    }
    if (!body.has("data")) throw SessionFailure("invalid-response", "api", it.code)
    body.opt("data").takeUnless { data -> data == JSONObject.NULL }
  }

  private suspend fun awaitCall(call: Call, tracked: Boolean): Response =
    suspendCancellableCoroutine { continuation ->
      continuation.invokeOnCancellation { call.cancel() }
      call.enqueue(object : Callback {
        override fun onFailure(call: Call, error: IOException) {
          Log.w("RPPGCloudSync", "请求连接失败：${error.javaClass.simpleName}，原因类型：${error.cause?.javaClass?.simpleName ?: "无"}")
          if (tracked) synchronized(lock) { calls.remove(call) }
          if (continuation.isActive) continuation.resumeWithException(
            SessionFailure("request-failed", if (error is java.net.SocketTimeoutException) "timeout" else "network"))
        }
        override fun onResponse(call: Call, response: Response) {
          val body = response.body
          val delivered = if (!tracked || body == null) response else response.newBuilder().body(object : ResponseBody() {
            private val input = object : ForwardingSource(body.source()) {
              override fun close() {
                try { super.close() } finally { synchronized(lock) { calls.remove(call) } }
              }
            }.buffer()
            override fun contentType() = body.contentType()
            override fun contentLength() = body.contentLength()
            override fun source() = input
          }).build()
          if (tracked && body == null) synchronized(lock) { calls.remove(call) }
          continuation.resume(delivered) { _, value, _ -> value.close() }
        }
      })
    }

  class SessionFailure(val errorCode: String, val kind: String = "session", val httpStatus: Int? = null) : IOException(errorCode)

  companion object {
    @Volatile private var instance: NativeSessionBroker? = null
    fun get(context: Context): NativeSessionBroker = instance ?: synchronized(this) {
      instance ?: NativeSessionBroker(context.applicationContext).also { instance = it }
    }
  }
}
