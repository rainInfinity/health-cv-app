/** 验证同一实际执行内核的领取、更新互斥和资源释放，不替代系统调度验收。 */
package com.healthcvapp.cloudsync

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.healthcvapp.acquisition.delivery.RPPGDelivery
import com.healthcvapp.acquisition.delivery.RPPGDeliveryFile
import com.healthcvapp.cloudsync.auth.CredentialStore
import com.healthcvapp.cloudsync.auth.NativeSessionBroker
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okhttp3.mockwebserver.SocketPolicy
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowPowerManager

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [35])
class CloudSyncRuntimeTest {
  private lateinit var context: Context
  private lateinit var server: MockWebServer
  private lateinit var broker: NativeSessionBroker
  private lateinit var database: SyncDatabase
  private val held = AtomicInteger()
  private val entered = AtomicInteger()
  private var online = true
  private var updateHeld = false
  private var id = 0L

  @Before fun setUp() = runBlocking {
    context = ApplicationProvider.getApplicationContext()
    context.getSharedPreferences("cloud-session-control", Context.MODE_PRIVATE).edit().clear().commit()
    context.deleteDatabase("runtime-test.db")
    server = MockWebServer().apply { start() }
    val base = server.url("/").toString().trimEnd('/')
    val seed = JSONObject().put("takenOver", true).put("migrationComplete", true).put("credentialVersion", 1).put("userId", 42)
      .put("tokens", JSONObject().put("accessToken", "test-access").put("refreshToken", "test-refresh"))
    val store = object : CredentialStore {
      private var value = seed.toString()
      override fun read(scope: String) = JSONObject(value)
      override fun write(scope: String, record: JSONObject) { value = record.toString() }
    }
    broker = NativeSessionBroker(context, store,
      OkHttpClient.Builder().callTimeout(5, TimeUnit.SECONDS).retryOnConnectionFailure(false).build(),
      revokeAcquisition = {}, closeAcquisition = {}, acquireBusiness = { AutoCloseable {} })
    broker.configure(base, "android-cn")
    server.enqueue(ok(JSONObject().put("userId", 42).put("username", "test-user")))
    assertFalse(broker.command("restore", JSONObject()).has("error"))
    assertEquals("authenticated", broker.snapshot().getString("status"))
    database = SyncDatabase(context, "runtime-test.db")
    val files = SyncRecord.inputNames.map { logical ->
      val file = java.io.File(context.filesDir, "runtime-$logical").apply { writeText("header\n") }
      RPPGDeliveryFile(logical, file.path, file.length())
    }
    val data = checkNotNull(SyncRecord.delivery(RPPGDelivery("runtime-session", "active", 1, "target_duration", base, "android-cn", 42, files)))
      .put("taskId", 101).put("modelId", 17).put("versionId", 31).put("version", "3.1").put("phase", "uploading")
    SyncRecord.inputNames.forEach { data.getJSONObject("receipts").put(it, JSONObject().put("fileId", 301).put("isSelected", true)) }
    id = database.register(data)
  }
  @After fun tearDown() { server.shutdown(); database.close(); context.deleteDatabase("runtime-test.db") }
  private fun ok(data: JSONObject) = MockResponse().setHeader("Content-Type", "application/json").setBody(JSONObject().put("code", "OK").put("data", data).toString())
  private fun model() = JSONObject().put("modelId", 17).put("modelCode", "rppg.active.offline.hr").put("versionId", 31).put("version", "3.1").put("isExample", false).put("requiredInputs", JSONArray(SyncRecord.inputNames))
  private fun task(status: String) = JSONObject(model().toString()).put("taskId", 101).put("status", status)
  private fun runtime() = CloudSyncRuntime(context, broker, database, { online }) {
    if (updateHeld) null else {
      entered.incrementAndGet()
      assertEquals(1, held.incrementAndGet())
      AutoCloseable { held.decrementAndGet() }
    }
  }
  private fun page() = JSONObject().put("items", JSONArray().put(model())).put("total", 1).put("offset", 0).put("limit", 100)

  @Test fun disconnectedExecutionPausesWithoutGateOrWakeLock() = runBlocking {
    online = false
    val runtime = runtime()
    runtime.executeFromService()
    assertEquals("paused", database.get(id).phase)
    assertEquals("WAITING_NETWORK", database.get(id).data.getString("errorCode"))
    assertEquals(0, entered.get())
    assertEquals(0, held.get())
    assertNull(ShadowPowerManager.getLatestWakeLock())
    assertEquals(1, server.requestCount)
  }

  @Test fun updateQualificationStopsExecutionBeforeAnyHttpRequest() = runBlocking {
    updateHeld = true
    val runtime = runtime()
    runtime.executeFromService()
    assertEquals("UPDATE_RELOADING", database.get(id).data.getString("errorCode"))
    assertEquals(0, entered.get())
    assertEquals(1, server.requestCount)
  }

  @Test fun directAndWorkerUseOneChainAndReleaseResourcesOnCompletion() = runBlocking {
    val started = CountDownLatch(1)
    val proceed = CountDownLatch(1)
    val queries = AtomicInteger()
    val submits = AtomicInteger()
    server.dispatcher = object : Dispatcher() {
      override fun dispatch(request: RecordedRequest): MockResponse = when {
        request.path == "/api/v1/android-cn/tasks/101" -> {
          queries.incrementAndGet(); started.countDown(); proceed.await(5, TimeUnit.SECONDS); ok(task("DRAFT"))
        }
        request.path!!.contains("/models?") -> ok(page())
        else -> { submits.incrementAndGet(); ok(task("SUBMITTED")) }
      }
    }
    val runtime = runtime()
    val direct = async(Dispatchers.IO) { runtime.executeFromService() }
    try {
      assertTrue(started.await(5, TimeUnit.SECONDS))
      val recovery = async(Dispatchers.IO) { runtime.executeFromWorker() }
      proceed.countDown()
      direct.await(); recovery.await()
      assertEquals(1, queries.get())
      assertEquals(1, submits.get())
      assertEquals("submitted", database.get(id).phase)
      assertEquals(1, entered.get())
      assertEquals(0, held.get())
      assertFalse(checkNotNull(ShadowPowerManager.getLatestWakeLock()).isHeld)
      assertTrue(database.claim(id))
      database.release(id)
    } finally { proceed.countDown() }
  }

  @Test fun cancellationReleasesWakeLockGateAndClaimWithoutLosingSubmitIntent() = runBlocking {
    val submitted = CountDownLatch(1)
    server.dispatcher = object : Dispatcher() {
      override fun dispatch(request: RecordedRequest): MockResponse = when {
        request.path == "/api/v1/android-cn/tasks/101" -> ok(task("DRAFT"))
        request.path!!.contains("/models?") -> ok(page())
        else -> { submitted.countDown(); MockResponse().setSocketPolicy(SocketPolicy.NO_RESPONSE) }
      }
    }
    val runtime = runtime()
    val execution = async(Dispatchers.IO) { runtime.executeFromService() }
    assertTrue(submitted.await(5, TimeUnit.SECONDS))
    assertEquals(1, held.get())
    runtime.cancelExecution("AUTH_PAUSED")
    try { execution.await(); fail() } catch (_: CancellationException) { }
    assertEquals(0, held.get())
    assertFalse(checkNotNull(ShadowPowerManager.getLatestWakeLock()).isHeld)
    assertEquals("paused", database.get(id).phase)
    assertEquals("submit", database.get(id).data.getString("intent"))
    assertEquals(101L, database.get(id).taskId)
    assertTrue(database.claim(id))
    database.release(id)
  }
}
