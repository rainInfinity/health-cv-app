/** 定向合同测试只模拟传输，不冒充 Android 后台调度或医学验证。 */
package com.healthcvapp.cloudsync

import com.healthcvapp.acquisition.delivery.RPPGDelivery
import com.healthcvapp.acquisition.delivery.RPPGDeliveryFile
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.test.runTest
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okio.Buffer
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class SyncWorkflowTest {
  @get:Rule val temporary = TemporaryFolder()
  private fun delivery(source: String = "active", termination: String = "target_duration", duration: Long = 30_001L): RPPGDelivery {
    val files = SyncRecord.inputNames.map { name ->
      val disk = temporary.newFile("${System.nanoTime()}-$name")
      disk.writeText(if (name == "session") "{\"complete\":true}" else "header\n")
      RPPGDeliveryFile(name, disk.path, disk.length())
    }
    return RPPGDelivery("session-1", source, duration, termination, "https://example.com", "android-cn", 42L, files)
  }
  private class MemoryStore(data: JSONObject) : ProgressStore {
    private var value = JSONObject(data.toString())
    val changes = mutableListOf<JSONObject>()
    override fun get(id: Long) = SyncRecord(id, JSONObject(value.toString()))
    override fun change(id: Long, update: (JSONObject) -> Unit): SyncRecord {
      update(value)
      changes.add(JSONObject(value.toString()))
      return get(id)
    }
  }
  private class Transport(val respond: suspend (String, String, RequestBody?) -> JSONObject) : SyncTransport {
    val calls = mutableListOf<String>()
    override suspend fun request(record: SyncRecord, method: String, path: String, body: RequestBody?): JSONObject {
      calls.add("$method $path")
      return respond(method, path, body)
    }
  }
  private fun model() = JSONObject().put("modelId", 17).put("modelCode", "rppg.active.offline.hr").put("versionId", 31).put("version", "3.1").put("isExample", false).put("requiredInputs", JSONArray(SyncRecord.inputNames))
  private fun page(items: List<JSONObject> = listOf(model()), offset: Int = 0, total: Int = items.size) = JSONObject().put("items", JSONArray(items)).put("offset", offset).put("limit", 100).put("total", total)
  private fun task(status: String) = JSONObject(model().toString()).put("taskId", 101).put("status", status)
  private fun receipt(name: String, size: Long) = JSONObject().put("fileId", 300 + SyncRecord.inputNames.indexOf(name)).put("logicalName", name).put("sizeBytes", size).put("isSelected", true).put("uploadedAt", "2026-11-28 12:00:00")
  private fun name(body: RequestBody?): String = ((body as MultipartBody).parts[0].body).let { part -> Buffer().also { part.writeTo(it) }.readUtf8() }
  private fun known(data: JSONObject, phase: String = "uploading") = data.put("taskId", 101).put("modelId", 17).put("versionId", 31).put("version", "3.1").put("phase", phase)
  private fun ready(): JSONObject = checkNotNull(SyncRecord.delivery(delivery()))
  private fun metadata() = JSONObject("""{
    "schemaVersion":1,"collectedAt":"2026-11-29T01:02:03Z",
    "device":{"brand":"test","manufacturer":"test","model":"emulator"},
    "os":{"name":"android","version":"15","apiLevel":35},
    "app":{"version":"1.0.0","buildNumber":"42"},
    "screen":{"widthPx":1080,"heightPx":2400,"density":3,"densityDpi":480},
    "hardware":{"totalMemoryBytes":4294967296,"availableProcessorCount":4,
      "supportedAbis":["arm64-v8a"],"socManufacturer":null,"socModel":null}
  }""")
  private fun withReceipts(data: JSONObject = known(ready())): JSONObject = data.apply {
    SyncRecord.inputNames.forEach { getJSONObject("receipts").put(it, receipt(it, getJSONObject("files").getJSONObject(it).getLong("sizeBytes"))) }
  }

  @Test fun fourFilesAreStreamedInOrderBeforeFaceSubmission() = runTest {
    val data = ready()
    val store = MemoryStore(data)
    val names = mutableListOf<String>()
    val transport = Transport { _, path, body ->
      when {
        path.startsWith("models?") -> page()
        path == "tasks" -> {
          assertEquals("creating", store.get(1).phase)
          assertEquals("create", store.get(1).data.getString("intent"))
          val json = Buffer().also { body!!.writeTo(it) }.readUtf8()
          assertEquals(setOf("modelId"), JSONObject(json).keys().asSequence().toSet())
          task("DRAFT")
        }
        path.endsWith("/files") -> {
          val logical = name(body)
          names.add(logical)
          val part = (body as MultipartBody).parts[1]
          val filename = if (logical == "session") "session.json" else "$logical.csv"
          assertTrue(part.headers!!.get("Content-Disposition")!!.contains("filename=\"$filename\""))
          assertEquals(if (logical == "session") "application/json" else "text/csv", part.body.contentType().toString())
          receipt(logical, data.getJSONObject("files").getJSONObject(logical).getLong("sizeBytes"))
        }
        else -> {
          assertEquals(SyncRecord.inputNames, names)
          assertEquals(4, store.get(1).data.getJSONObject("receipts").length())
          val submission = JSONObject(Buffer().also { body!!.writeTo(it) }.readUtf8())
          assertEquals(setOf("measurement", "clientMetadata"), submission.keys().asSequence().toSet())
          assertEquals(metadata().toString(), submission.getJSONObject("clientMetadata").toString())
          assertEquals(store.get(1).data.getJSONObject("clientMetadata").toString(), submission.getJSONObject("clientMetadata").toString())
          assertEquals("submitting", store.get(1).phase)
          assertEquals("submit", store.get(1).data.getString("intent"))
          val measurement = submission.getJSONObject("measurement")
          assertEquals("face", measurement.getString("captureMethod"))
          assertEquals("active", measurement.getString("captureMode"))
          assertEquals(30_001L, measurement.getLong("durationMs"))
          task("SUBMITTED")
        }
      }
    }
    var collections = 0
    SyncWorkflow(store, transport, {
      assertEquals(SyncRecord.inputNames, names)
      assertEquals(4, store.get(1).data.getJSONObject("receipts").length())
      assertFalse(store.get(1).data.has("clientMetadata"))
      collections++
      metadata()
    }).execute(1)
    assertEquals(1, collections)
    val firstSnapshot = store.changes.first { it.has("clientMetadata") }
    assertEquals("submitting", firstSnapshot.getString("phase"))
    assertEquals("submit", firstSnapshot.getString("intent"))
    assertEquals("submitted", store.get(1).phase)
    assertTrue(store.get(1).data.getBoolean("healthRevisionPending"))
    assertEquals(0, transport.calls.count { it == "GET tasks/101" })
  }

  @Test fun observationTimeoutKeepsNativeZeroDuration() = runTest {
    val data = checkNotNull(SyncRecord.delivery(delivery(source = "passive", termination = "observation_timeout", duration = 0)))
    SyncRecord.inputNames.forEach { data.getJSONObject("receipts").put(it, receipt(it, data.getJSONObject("files").getJSONObject(it).getLong("sizeBytes"))) }
    val prepared = MemoryStore(known(data))
    val transport = Transport { _, path, body -> when {
      path == "tasks/101" -> task("DRAFT").put("modelCode", "rppg.passive.offline.hr")
      path.startsWith("models?") -> page(listOf(model().put("modelCode", "rppg.passive.offline.hr")))
      else -> {
        assertEquals("tasks/101/submit", path)
        assertEquals(4, prepared.get(1).data.getJSONObject("receipts").length())
        val submission = JSONObject(Buffer().also { body!!.writeTo(it) }.readUtf8())
        assertEquals(metadata().toString(), submission.getJSONObject("clientMetadata").toString())
        assertEquals(prepared.get(1).data.getJSONObject("clientMetadata").toString(), submission.getJSONObject("clientMetadata").toString())
        val measurement = submission.getJSONObject("measurement")
        assertEquals("face", measurement.getString("captureMethod"))
        assertEquals(0L, measurement.getLong("durationMs"))
        assertEquals("passive", measurement.getString("captureMode"))
        task("SUBMITTED").put("modelCode", "rppg.passive.offline.hr")
      }
    } }
    SyncWorkflow(prepared, transport, ::metadata).execute(1)
    assertEquals("submitted", prepared.get(1).phase)
  }

  @Test fun interruptedOrIncompleteDeliveryNeverGetsRegistered() {
    for (reason in listOf("user_stop", "page_left", "app_background", "interrupted")) assertNull(SyncRecord.delivery(delivery(termination = reason)))
    val complete = delivery()
    assertNull(SyncRecord.delivery(complete.copy(files = complete.files.dropLast(1))))
    assertNull(SyncRecord.delivery(complete.copy(durationMs = -1)))
  }

  @Test fun lostCreateResponseNeverCreatesAgain() = runTest {
    val store = MemoryStore(ready())
    val transport = Transport { _, path, _ -> if (path.startsWith("models?")) page() else throw IOException("响应未知") }
    try { SyncWorkflow(store, transport, ::metadata).execute(1); fail() } catch (_: IOException) { }
    assertEquals("create_unknown", store.get(1).phase)
    val calls = transport.calls.size
    SyncWorkflow(store, transport, ::metadata).execute(1)
    assertEquals(calls, transport.calls.size)
    assertEquals(1, transport.calls.count { it == "POST tasks" })
  }

  @Test fun persistedCreateIntentWithoutTaskIdDoesNotSendAnything() = runTest {
    val store = MemoryStore(ready().put("phase", "paused").put("intent", "create"))
    val transport = Transport { _, _, _ -> error("不得请求") }
    SyncWorkflow(store, transport, { error("不得采集") }).execute(1)
    assertEquals("create_unknown", store.get(1).phase)
    assertTrue(transport.calls.isEmpty())
  }

  @Test fun knownSubmittedTaskIsQueriedWithoutReplayingWrites() = runTest {
    for (status in listOf("SUBMITTED", "RUNNING", "SUCCEEDED", "FAILED")) {
      val store = MemoryStore(known(ready(), "paused"))
      val transport = Transport { _, _, _ -> task(status) }
      SyncWorkflow(store, transport, { error("不得采集") }).execute(1)
      assertEquals(listOf("GET tasks/101"), transport.calls)
      assertTrue(store.get(1).data.getBoolean("healthRevisionPending"))
      assertFalse(store.get(1).data.has("clientMetadata"))
    }
  }

  @Test fun knownDraftOnlyUploadsMissingReceipts() = runTest {
    val data = known(ready(), "paused")
    for (logical in listOf("session", "pulse", "hr")) data.getJSONObject("receipts").put(logical, receipt(logical, data.getJSONObject("files").getJSONObject(logical).getLong("sizeBytes")))
    val store = MemoryStore(data)
    val transport = Transport { _, path, body -> when {
      path == "tasks/101" -> task("DRAFT")
      path.startsWith("models?") -> page()
      path.endsWith("/files") -> {
        assertFalse(store.get(1).data.has("clientMetadata"))
        assertEquals("beat", name(body))
        receipt("beat", data.getJSONObject("files").getJSONObject("beat").getLong("sizeBytes"))
      }
      else -> {
        val submission = JSONObject(Buffer().also { body!!.writeTo(it) }.readUtf8())
        assertEquals(metadata().toString(), submission.getJSONObject("clientMetadata").toString())
        task("SUBMITTED")
      }
    } }
    var collections = 0
    SyncWorkflow(store, transport, {
      assertEquals(4, store.get(1).data.getJSONObject("receipts").length())
      assertEquals("GET tasks/101", transport.calls.first())
      collections++
      metadata()
    }).execute(1)
    assertEquals(1, collections)
    assertEquals("GET tasks/101", transport.calls.first())
    assertEquals(1, transport.calls.count { it.endsWith("/files") })
    assertFalse(transport.calls.contains("POST tasks"))
  }

  @Test fun lostSubmitResponseReadsOriginalTaskAndDoesNotResubmit() = runTest {
    val data = known(ready())
    SyncRecord.inputNames.forEach { data.getJSONObject("receipts").put(it, receipt(it, data.getJSONObject("files").getJSONObject(it).getLong("sizeBytes"))) }
    val store = MemoryStore(data)
    var queries = 0
    val transport = Transport { _, path, _ -> when {
      path == "tasks/101" -> task(if (++queries == 1) "DRAFT" else "RUNNING")
      path.startsWith("models?") -> page()
      else -> throw IOException("提交回执未知")
    } }
    SyncWorkflow(store, transport, ::metadata).execute(1)
    assertEquals("submitted", store.get(1).phase)
    assertEquals(1, transport.calls.count { it.endsWith("/submit") })
    assertEquals("GET tasks/101", transport.calls.last())
  }

  @Test fun uploadConflictChecksStatusInsteadOfInventingReceipt() = runTest {
    val store = MemoryStore(known(ready()))
    var queries = 0
    val transport = Transport { _, path, _ -> when {
      path == "tasks/101" -> task(if (++queries == 1) "DRAFT" else "SUBMITTED")
      path.startsWith("models?") -> page()
      else -> throw SyncFailure("CONFLICT", 409)
    } }
    SyncWorkflow(store, transport, { error("不得采集") }).execute(1)
    assertEquals("submitted", store.get(1).phase)
    assertEquals(0, store.get(1).data.getJSONObject("receipts").length())
    assertFalse(transport.calls.any { it.endsWith("/submit") })
  }

  @Test fun catalogContinuesPagesAndRejectsVersionReplacement() = runTest {
    val store = MemoryStore(known(ready()))
    val transport = Transport { _, path, _ -> when {
      path == "tasks/101" -> task("DRAFT")
      path.contains("offset=0") -> page(listOf(model().put("modelCode", "another")), total = 2)
      else -> page(listOf(model().put("versionId", 99)), offset = 1, total = 2)
    } }
    try { SyncWorkflow(store, transport, { error("不得采集") }).execute(1); fail() } catch (error: SyncFailure) { assertEquals("MODEL_VERSION_CONFLICT", error.code) }
    assertEquals(0, transport.calls.count { it.startsWith("POST") })
  }

  @Test fun cancellationStopsBeforeNextFileWithoutDeletingFacts() = runTest {
    val store = MemoryStore(known(ready()))
    val transport = Transport { _, path, _ -> when {
      path == "tasks/101" -> task("DRAFT")
      path.startsWith("models?") -> page()
      else -> throw CancellationException("退出")
    } }
    try { SyncWorkflow(store, transport, { error("不得采集") }).execute(1); fail() } catch (_: CancellationException) { }
    assertEquals(1, transport.calls.count { it.endsWith("/files") })
    assertEquals(101L, store.get(1).taskId)
    assertEquals("upload:session", store.get(1).data.getString("intent"))
    for (logical in SyncRecord.inputNames) assertTrue(File(store.get(1).data.getJSONObject("files").getJSONObject(logical).getString("path")).exists())
  }

  @Test fun restoredDraftReusesSavedObjectOrExplicitNullWithoutChangingSnapshot() = runTest {
    for (snapshot in listOf(metadata(), JSONObject.NULL)) {
      val saved = withReceipts().put("clientMetadata", snapshot).put("phase", "submitting").put("intent", "submit")
      val store = MemoryStore(JSONObject(saved.toString()))
      val transport = Transport { _, path, body -> when {
        path == "tasks/101" -> task("DRAFT")
        path.startsWith("models?") -> page()
        else -> {
          assertEquals("tasks/101/submit", path)
          val submission = JSONObject(Buffer().also { body!!.writeTo(it) }.readUtf8())
          assertEquals(snapshot.toString(), submission.get("clientMetadata").toString())
          task("SUBMITTED")
        }
      } }
      var collections = 0
      SyncWorkflow(store, transport, { collections++; metadata().put("collectedAt", "2026-11-30T00:00:00Z") }).execute(1)
      assertEquals(0, collections)
      assertEquals(snapshot.toString(), store.get(1).data.get("clientMetadata").toString())
      assertEquals(listOf("GET tasks/101", "GET models?offset=0&limit=100", "POST tasks/101/submit"), transport.calls)
    }
  }

  @Test fun unavailableMetadataIsPersistedAsNullAndDoesNotBlockSubmission() = runTest {
    for (throws in listOf(false, true)) {
      val store = MemoryStore(withReceipts())
      val transport = Transport { _, path, body -> when {
        path == "tasks/101" -> task("DRAFT")
        path.startsWith("models?") -> page()
        else -> {
          val submission = JSONObject(Buffer().also { body!!.writeTo(it) }.readUtf8())
          assertTrue(submission.has("clientMetadata"))
          assertTrue(submission.isNull("clientMetadata"))
          assertTrue(store.get(1).data.has("clientMetadata"))
          assertTrue(store.get(1).data.isNull("clientMetadata"))
          assertEquals("submitting", store.get(1).phase)
          assertEquals("submit", store.get(1).data.getString("intent"))
          task("SUBMITTED")
        }
      } }
      SyncWorkflow(store, transport, { if (throws) throw IOException("系统信息不可用") else null }).execute(1)
      assertEquals("submitted", store.get(1).phase)
    }
  }

  @Test fun metadataCancellationIsNotConvertedToNullOrSubmitted() = runTest {
    val store = MemoryStore(withReceipts())
    val transport = Transport { _, path, _ -> if (path == "tasks/101") task("DRAFT") else page() }
    val cancelled = CancellationException("退出")
    try {
      SyncWorkflow(store, transport, { throw cancelled }).execute(1)
      fail()
    } catch (error: CancellationException) { assertSame(cancelled, error) }
    assertFalse(store.get(1).data.has("clientMetadata"))
    assertFalse(transport.calls.any { it.endsWith("/submit") })
  }

  @Test fun snapshotPersistenceFailureDoesNotSendSubmissionOrBecomeMetadataNull() = runTest {
    val memory = MemoryStore(withReceipts())
    val store = object : ProgressStore {
      override fun get(id: Long) = memory.get(id)
      override fun change(id: Long, update: (JSONObject) -> Unit): SyncRecord {
        val pending = get(id).data
        update(pending)
        if (pending.has("clientMetadata")) throw IOException("数据库不可写")
        return memory.change(id, update)
      }
    }
    val transport = Transport { _, path, _ -> if (path == "tasks/101") task("DRAFT") else page() }
    try {
      SyncWorkflow(store, transport, ::metadata).execute(1)
      fail()
    } catch (error: IOException) { assertEquals("数据库不可写", error.message) }
    assertFalse(memory.get(1).data.has("clientMetadata"))
    assertFalse(transport.calls.any { it.endsWith("/submit") })
  }

  @Test fun localSubmittedOrTerminalRecordsNeverCollectOrReplay() = runTest {
    for (phase in listOf("submitted", "terminal")) {
      val store = MemoryStore(known(ready(), phase))
      val transport = Transport { _, _, _ -> error("不得请求") }
      SyncWorkflow(store, transport, { error("不得采集") }).execute(1)
      assertTrue(transport.calls.isEmpty())
      assertFalse(store.get(1).data.has("clientMetadata"))
    }
  }
}
