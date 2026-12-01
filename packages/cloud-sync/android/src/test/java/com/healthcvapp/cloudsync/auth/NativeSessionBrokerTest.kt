package com.healthcvapp.cloudsync.auth

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import okhttp3.mockwebserver.SocketPolicy
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.atomic.AtomicInteger

/** 使用真实 broker/OkHttp/持久记录协议；平台 Keystore 与实际采集关闭仍需 Android 联调。 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
class NativeSessionBrokerTest {
  private lateinit var context: Context
  private lateinit var server: MockWebServer
  private lateinit var store: MemoryStore
  private lateinit var broker: NativeSessionBroker
  private val events = java.util.Collections.synchronizedList(mutableListOf<String>())
  private var closeFails = false

  private class MemoryStore : CredentialStore {
    val entries = mutableMapOf<String, String>()
    var failWrite = false
    override fun read(scope: String): JSONObject? = entries[scope]?.let { JSONObject(it) }
    override fun write(scope: String, record: JSONObject) {
      if (failWrite) error("不可泄露的底层错误")
      entries[scope] = record.toString()
    }
  }

  @Before fun setUp() {
    context = ApplicationProvider.getApplicationContext()
    context.getSharedPreferences("cloud-session-control", Context.MODE_PRIVATE).edit().clear().commit()
    server = MockWebServer().apply { start() }
    store = MemoryStore()
    broker = createBroker()
    broker.configure(server.url("/").toString().trimEnd('/'), "android-cn")
    events.clear()
  }

  private fun createBroker(client: OkHttpClient = OkHttpClient.Builder().retryOnConnectionFailure(false).build()): NativeSessionBroker =
    NativeSessionBroker(context, store, client,
      revokeAcquisition = { events.add("revoke") },
      closeAcquisition = { events.add("close"); if (closeFails) error("相机关闭失败") },
      acquireBusiness = { events.add("gate"); AutoCloseable { events.add("release") } })

  @After fun tearDown() { server.shutdown() }

  private fun ok(data: Any?): MockResponse = MockResponse().setHeader("Content-Type", "application/json")
    .setBody(JSONObject().put("code", "OK").put("data", data ?: JSONObject.NULL).toString())
  private fun account() = JSONObject().put("userId", 17).put("username", "native-user")
  private fun tokens(access: String = "old-access", refresh: String = "old-refresh") =
    JSONObject().put("accessToken", access).put("refreshToken", refresh)
  private fun unauthorized() = MockResponse().setResponseCode(401)
    .setBody("{\"code\":\"INVALID_TOKEN\",\"data\":null}")
  private fun scopeKey() = server.url("/").toString().trimEnd('/') + "\nandroid-cn"
  private fun seed() {
    store.entries[scopeKey()] = JSONObject().put("takenOver", true).put("migrationComplete", true)
      .put("tokens", tokens()).put("credentialVersion", 1).put("userId", 17).toString()
  }
  private fun success(reply: JSONObject): JSONObject {
    assertFalse(reply.toString(), reply.has("error"))
    return reply
  }

  @Test fun concurrentForegroundAndBackground401ShareOneRefreshAndLateVersionDoesNotRotateAgain() = runBlocking {
    seed()
    val oldRequests = CountDownLatch(2)
    val rotations = AtomicInteger()
    server.dispatcher = object : Dispatcher() {
      override fun dispatch(request: RecordedRequest): MockResponse = when {
        request.path!!.endsWith("users/me") -> ok(account())
        request.path!!.endsWith("auth/refresh") -> {
          rotations.incrementAndGet()
          assertTrue(oldRequests.await(3, TimeUnit.SECONDS))
          ok(tokens("new-access", "new-refresh"))
        }
        request.getHeader("Authorization") == "Bearer old-access" -> {
          oldRequests.countDown()
          unauthorized()
        }
        else -> ok(JSONObject().put("accepted", true))
      }
    }
    success(broker.command("restore", JSONObject()))
    val old = broker.snapshot()
    val request = Request.Builder().url(server.url("/api/v1/android-cn/tasks/1")).build()
    val background = async(Dispatchers.IO) { broker.execute(request, 17).use { assertEquals(200, it.code) } }
    val foregroundFailure = async(Dispatchers.IO) { broker.execute(request, 17).use { assertEquals(200, it.code) } }
    background.await()
    foregroundFailure.await()
    assertEquals(1, rotations.get())
    val foreground = success(broker.command("refresh", JSONObject().put("generation", old.getLong("generation"))
      .put("credentialVersion", old.getLong("credentialVersion"))))
    assertEquals("new-access", foreground.getJSONObject("data").getString("accessToken"))
    assertFalse(foreground.getJSONObject("data").has("refreshToken"))
    assertEquals(1, rotations.get())
    assertEquals("new-refresh", store.read(scopeKey())!!.getJSONObject("tokens").getString("refreshToken"))
    assertEquals(1, events.count { it == "gate" })
    assertEquals(1, events.count { it == "release" })
  }

  @Test fun uncertainRefreshPersistsIntentAndRestartNeverReusesOldRefresh() = runBlocking {
    seed()
    val shortClient = OkHttpClient.Builder().retryOnConnectionFailure(false).callTimeout(200, TimeUnit.MILLISECONDS).build()
    val timedBroker = createBroker(shortClient)
    server.enqueue(ok(account()))
    success(timedBroker.command("restore", JSONObject()))
    server.enqueue(ok(tokens("unobserved-access", "unobserved-refresh")).setHeadersDelay(800, TimeUnit.MILLISECONDS))
    val snapshot = timedBroker.snapshot()
    val reply = timedBroker.command("refresh", JSONObject().put("generation", snapshot.getLong("generation"))
      .put("credentialVersion", snapshot.getLong("credentialVersion")))
    assertTrue(reply.has("error"))
    assertEquals("refresh-indeterminate", reply.getJSONObject("snapshot").getString("reason"))
    assertTrue(store.read(scopeKey())!!.getBoolean("refreshUnknown"))
    val restarted = createBroker()
    val requestsBefore = server.requestCount
    val restored = success(restarted.command("restore", JSONObject()))
    assertEquals("refresh-indeterminate", restored.getJSONObject("snapshot").getString("reason"))
    val denied = restarted.command("refresh", JSONObject().put("generation", restarted.snapshot().getLong("generation"))
      .put("credentialVersion", 1))
    assertTrue(denied.has("error"))
    assertEquals(requestsBefore, server.requestCount)
  }

  @Test fun interruptedTakeoverKeepsMarkerAndRequiresCleanupBeforeAuthorization() = runBlocking {
    server.enqueue(ok(account()))
    success(broker.command("importLegacy", tokens()))
    assertEquals("migration-pending", broker.snapshot().getString("reason"))
    val restarted = createBroker()
    val migration = success(restarted.command("migrationStatus", JSONObject())).getJSONObject("data")
    assertTrue(migration.getBoolean("takenOver"))
    assertFalse(migration.getBoolean("complete"))
    assertTrue(restarted.command("importLegacy", tokens("stale", "stale")).has("error"))
    assertEquals(1, server.requestCount)
    server.enqueue(ok(account()))
    success(restarted.command("completeMigration", JSONObject()))
    assertEquals("authenticated", restarted.snapshot().getString("status"))
    server.enqueue(ok(null))
    success(restarted.command("logout", JSONObject()))
    assertTrue(store.read(scopeKey())!!.getBoolean("takenOver"))
    assertTrue(restarted.command("importLegacy", tokens("stale", "stale")).has("error"))
  }

  @Test fun logoutDuringRefreshRevokesFirstAndNeverPersistsLateTokens() = runBlocking {
    seed()
    val refreshStarted = CountDownLatch(1)
    val releaseRefresh = CountDownLatch(1)
    var revokedToken: String? = null
    server.dispatcher = object : Dispatcher() {
      override fun dispatch(request: RecordedRequest): MockResponse = when {
        request.path!!.endsWith("users/me") -> ok(account())
        request.path!!.endsWith("auth/refresh") -> {
          refreshStarted.countDown()
          assertTrue(releaseRefresh.await(3, TimeUnit.SECONDS))
          ok(tokens("late-access", "latest-refresh"))
        }
        else -> {
          revokedToken = JSONObject(request.body.readUtf8()).getString("refreshToken")
          ok(null)
        }
      }
    }
    success(broker.command("restore", JSONObject()))
    events.clear()
    val previous = broker.snapshot()
    val rotation = async(Dispatchers.IO) { broker.command("refresh", JSONObject().put("generation", previous.getLong("generation"))
      .put("credentialVersion", previous.getLong("credentialVersion"))) }
    assertTrue(refreshStarted.await(3, TimeUnit.SECONDS))
    val revoked = CountDownLatch(1)
    broker.addRevocationListener { events.add("cancel-sync"); revoked.countDown() }
    val logout = async(Dispatchers.IO) { broker.command("logout", JSONObject()) }
    assertTrue(revoked.await(3, TimeUnit.SECONDS))
    assertEquals("anonymous", broker.snapshot().getString("status"))
    releaseRefresh.countDown()
    assertTrue(rotation.await().has("error"))
    val result = success(logout.await()).getJSONObject("data")
    assertEquals("confirmed", result.getString("remoteRevocation"))
    assertEquals("latest-refresh", revokedToken)
    assertEquals(listOf("revoke", "cancel-sync", "close"), events.filter { it in listOf("revoke", "cancel-sync", "close") })
    assertNull(store.read(scopeKey())!!.optJSONObject("tokens"))
    assertTrue(store.read(scopeKey())!!.getBoolean("takenOver"))
  }

  @Test fun failedDeletionAndCameraClosureCannotRestoreOldAuthorizationAfterRestart() = runBlocking {
    seed()
    server.enqueue(ok(account()))
    success(broker.command("restore", JSONObject()))
    store.failWrite = true
    closeFails = true
    server.enqueue(ok(null))
    val data = success(broker.command("logout", JSONObject())).getJSONObject("data")
    assertEquals("failed", data.getString("credentialDeletion"))
    assertEquals("failed", data.getString("acquisitionClosure"))
    store.failWrite = false
    val restarted = createBroker()
    success(restarted.command("restore", JSONObject()))
    assertEquals("anonymous", restarted.snapshot().getString("status"))
    assertEquals(2, server.requestCount)
  }

  @Test fun wrongOwnerAndScopeAreRejectedBeforeAnyRequest() = runBlocking {
    seed()
    server.enqueue(ok(account()))
    success(broker.command("restore", JSONObject()))
    val request = Request.Builder().url(server.url("/api/v1/android-cn/tasks/1")).build()
    try { broker.execute(request, 99).close(); fail("不同账号不应执行") } catch (_: NativeSessionBroker.SessionFailure) { }
    val other = Request.Builder().url(server.url("/api/v1/other/tasks/1")).build()
    try { broker.execute(other, 17).close(); fail("不同渠道不应执行") } catch (_: NativeSessionBroker.SessionFailure) { }
    assertEquals(1, server.requestCount)
  }

  @Test fun failedRotationCommitKeepsOldVersionAndDoesNotReplayRefresh() = runBlocking {
    seed()
    server.dispatcher = object : Dispatcher() {
      override fun dispatch(request: RecordedRequest): MockResponse =
        if (request.path!!.endsWith("users/me")) ok(account()) else {
          store.failWrite = true
          ok(tokens("unsaved-access", "unsaved-refresh"))
        }
    }
    success(broker.command("restore", JSONObject()))
    val previous = broker.snapshot()
    val payload = JSONObject().put("generation", previous.getLong("generation"))
      .put("credentialVersion", previous.getLong("credentialVersion"))
    val failed = broker.command("refresh", payload)
    assertTrue(failed.has("error"))
    assertEquals("credential-storage", failed.getJSONObject("snapshot").getString("reason"))
    assertEquals(previous.getLong("credentialVersion"), broker.snapshot().getLong("credentialVersion"))
    assertEquals("old-refresh", store.read(scopeKey())!!.getJSONObject("tokens").getString("refreshToken"))
    assertTrue(store.read(scopeKey())!!.getBoolean("refreshUnknown"))
    assertTrue(broker.command("refresh", payload).has("error"))
    assertEquals(2, server.requestCount)
    store.failWrite = false
  }

  /** 读取恢复不能顺带重放结果未知的写入或轮换。 */
  @Test fun readConnectionRecoveryNeverEnablesWriteReplay() = runBlocking {
    seed()
    server.enqueue(ok(account()))
    success(broker.command("restore", JSONObject()))
    val owner = broker.snapshot().getLong("userId")
    server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST))
    server.enqueue(ok(JSONObject().put("items", org.json.JSONArray())))
    broker.execute(Request.Builder().url(server.url("/api/v1/android-cn/models")).build(), owner).use {
      assertEquals(200, it.code)
    }
    assertEquals(3, server.requestCount)
    server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST))
    try {
      broker.execute(Request.Builder().url(server.url("/api/v1/android-cn/tasks"))
        .post("{}".toRequestBody()).build(), owner)
      fail("连接失败的任务创建不得被重放。")
    } catch (error: NativeSessionBroker.SessionFailure) {
      assertEquals("request-failed", error.errorCode)
    }
    assertEquals(4, server.requestCount)
  }

  @Test fun logoutWithSkipRemoteRevokesLocalSessionWithoutRemoteLogoutRequest() = runBlocking {
    seed()
    server.enqueue(ok(account()))
    success(broker.command("restore", JSONObject()))
    events.clear()
    val requestsBefore = server.requestCount
    val previousGeneration = broker.snapshot().getLong("generation")
    broker.addRevocationListener { events.add("cancel-sync") }

    val reply = success(broker.command("logout", JSONObject().put("skipRemote", true)))
    val data = reply.getJSONObject("data")

    assertEquals("anonymous", broker.snapshot().getString("status"))
    assertEquals(previousGeneration + 1, broker.snapshot().getLong("generation"))
    assertEquals("succeeded", data.getString("credentialDeletion"))
    assertEquals("not-attempted", data.getString("remoteRevocation"))
    assertEquals("succeeded", data.getString("acquisitionClosure"))
    assertEquals(requestsBefore, server.requestCount)
    assertEquals(listOf("revoke", "cancel-sync", "close"), events.filter { it in listOf("revoke", "cancel-sync", "close") })
    assertNull(store.read(scopeKey())!!.optJSONObject("tokens"))
    assertTrue(store.read(scopeKey())!!.getBoolean("revoked"))
  }
}
