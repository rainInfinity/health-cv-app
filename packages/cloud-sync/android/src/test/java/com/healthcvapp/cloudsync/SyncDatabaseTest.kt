/** 实际 SQLite 重建与唯一领取，不依赖 JS 事件或内存队列。 */
package com.healthcvapp.cloudsync

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.healthcvapp.acquisition.delivery.RPPGDelivery
import com.healthcvapp.acquisition.delivery.RPPGDeliveryFile
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.test.runTest
import okhttp3.RequestBody
import okio.Buffer
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [35])
class SyncDatabaseTest {
  private lateinit var context: Context
  private lateinit var database: SyncDatabase
  @Before fun setUp() {
    context = ApplicationProvider.getApplicationContext()
    context.deleteDatabase("sync-test.db")
    database = SyncDatabase(context, "sync-test.db")
    database.recover()
  }
  @After fun tearDown() { database.close(); context.deleteDatabase("sync-test.db") }
  private fun data(user: Long = 42L): JSONObject {
    val files = SyncRecord.inputNames.map { name ->
      val file = java.io.File(context.filesDir, "test-$name").apply { writeText("header\n") }
      RPPGDeliveryFile(name, file.path, file.length())
    }
    return checkNotNull(SyncRecord.delivery(RPPGDelivery("session", "passive", 0, "observation_timeout", "https://example.com/", "android-cn", user, files)))
  }
  @Test fun registrationIsUniqueWithinOriginalOwnerAndKeepsOriginalProgress() {
    val first = database.register(data())
    database.change(first) { it.put("taskId", 19).put("lastFact", "created") }
    assertEquals(first, database.register(data()))
    assertEquals(19L, database.get(first).taskId)
    assertNotEquals(first, database.register(data(99)))
    assertEquals(2, database.all().size)
  }
  @Test fun reconstructionKeepsFilesFrozenDurationVersionAndReceipts() {
    val id = database.register(data())
    database.change(id) {
      it.put("taskId", 19).put("modelId", 5).put("versionId", 8).put("version", "1.2").put("phase", "uploading").put("lastFact", "uploaded:session")
      it.getJSONObject("receipts").put("session", JSONObject().put("fileId", 61).put("logicalName", "session").put("isSelected", true).put("sizeBytes", 7))
    }
    assertTrue(database.claim(id))
    database.close()
    database = SyncDatabase(context, "sync-test.db")
    database.recover()
    val restored = database.get(id)
    assertEquals(19L, restored.taskId)
    assertEquals(0L, restored.data.getLong("durationMs"))
    assertEquals(4, restored.data.getJSONObject("files").length())
    assertEquals(8, restored.data.getInt("versionId"))
    assertEquals(61, restored.data.getJSONObject("receipts").getJSONObject("session").getInt("fileId"))
    assertTrue(database.claim(id))
    assertFalse(restored.data.has("accessToken"))
    assertFalse(restored.data.has("result"))
  }
  @Test fun creationIntentSurvivesRestartAsUnknownAndCannotBecomeReady() {
    val id = database.register(data())
    database.change(id) { it.put("phase", "creating").put("intent", "create") }
    database.close()
    database = SyncDatabase(context, "sync-test.db")
    database.recover()
    assertEquals("create_unknown", database.get(id).phase)
    database.pauseAll("AUTH_PAUSED")
    assertEquals("create_unknown", database.get(id).phase)
    assertNull(database.get(id).taskId)
  }
  @Test fun directAndRecoveryContendForSamePersistentClaim() {
    val id = database.register(data())
    val pool = Executors.newFixedThreadPool(2)
    val start = CountDownLatch(1)
    try {
      val attempts = (0..1).map { pool.submit<Boolean> { start.await(); database.claim(id) } }
      start.countDown()
      assertEquals(1, attempts.count { it.get(5, TimeUnit.SECONDS) })
      database.release(id)
      assertTrue(database.claim(id))
    } finally { pool.shutdownNow() }
  }
  @Test fun pauseKeepsConfirmedReceiptsAndSubmittedHealthMarker() {
    val id = database.register(data())
    database.change(id) { it.put("phase", "submitted").put("taskId", 19).put("lastFact", "submitted").put("healthRevisionPending", true)
      it.getJSONObject("receipts").put("session", JSONObject().put("fileId", 61)) }
    database.pauseAll("AUTH_PAUSED")
    val record = database.get(id)
    assertEquals("paused", record.phase)
    assertEquals("submitted", record.data.getString("lastFact"))
    assertTrue(record.data.getBoolean("healthRevisionPending"))
    assertEquals(61, record.data.getJSONObject("receipts").getJSONObject("session").getInt("fileId"))
  }

  @Test fun reopenedDraftKeepsObjectOrNullAndOnlyMissingMetadataIsCollected() = runTest {
    val snapshot = JSONObject().put("schemaVersion", 1).put("collectedAt", "2026-11-29T01:02:03Z")
      .put("device", JSONObject().put("model", "original-device"))
    val cases = listOf("object", "null", "missing", "submitted", "terminal")
    val ids = cases.associateWith { kind ->
      val id = database.register(data().put("sessionId", "metadata-$kind"))
      database.change(id) {
        it.put("taskId", 101).put("modelId", 17).put("versionId", 31).put("version", "3.1")
          .put("phase", if (kind in listOf("submitted", "terminal")) kind else "submitting").put("intent", "submit")
        for (name in SyncRecord.inputNames) it.getJSONObject("receipts").put(name, JSONObject().put("fileId", 300 + SyncRecord.inputNames.indexOf(name)))
        when (kind) {
          "object" -> it.put("clientMetadata", snapshot)
          "null" -> it.put("clientMetadata", JSONObject.NULL)
        }
      }
      id
    }
    database.close()
    database = SyncDatabase(context, "sync-test.db")
    database.recover()
    assertEquals(1, database.readableDatabase.version)
    database.readableDatabase.rawQuery("PRAGMA table_info(progress)", null).use { cursor ->
      val columns = buildList { while (cursor.moveToNext()) add(cursor.getString(cursor.getColumnIndexOrThrow("name"))) }
      assertEquals(listOf("id", "base", "channel", "user_id", "session_id", "payload", "claim"), columns)
    }
    for (kind in cases) {
      val id = ids.getValue(kind)
      val restored = database.get(id)
      when (kind) {
        "object" -> assertEquals(snapshot.toString(), restored.data.getJSONObject("clientMetadata").toString())
        "null" -> { assertTrue(restored.data.has("clientMetadata")); assertTrue(restored.data.isNull("clientMetadata")) }
        else -> assertFalse(restored.data.has("clientMetadata"))
      }
      assertFalse(restored.publicJson().has("clientMetadata"))
      var collections = 0
      val calls = mutableListOf<String>()
      val model = JSONObject().put("modelId", 17).put("modelCode", "rppg.passive.offline.hr")
        .put("versionId", 31).put("version", "3.1").put("isExample", false).put("requiredInputs", JSONArray(SyncRecord.inputNames))
      val transport = object : SyncTransport {
        override suspend fun request(record: SyncRecord, method: String, path: String, body: RequestBody?): JSONObject {
          calls.add("$method $path")
          return when {
            path == "tasks/101" -> JSONObject(model.toString()).put("taskId", 101).put("status", "DRAFT")
            path.startsWith("models?") -> JSONObject().put("items", JSONArray().put(model)).put("offset", 0).put("limit", 100).put("total", 1)
            else -> {
              assertEquals("tasks/101/submit", path)
              val saved = database.get(id)
              assertEquals("submitting", saved.phase)
              assertEquals("submit", saved.data.getString("intent"))
              assertEquals(4, saved.data.getJSONObject("receipts").length())
              val submission = JSONObject(Buffer().also { body!!.writeTo(it) }.readUtf8())
              assertEquals(saved.data.get("clientMetadata").toString(), submission.get("clientMetadata").toString())
              val measurement = submission.getJSONObject("measurement")
              assertEquals("face", measurement.getString("captureMethod"))
              assertEquals("passive", measurement.getString("captureMode"))
              assertEquals(0L, measurement.getLong("durationMs"))
              JSONObject(model.toString()).put("taskId", 101).put("status", "SUBMITTED")
            }
          }
        }
      }
      SyncWorkflow(database, transport, {
        collections++
        assertEquals("GET tasks/101", calls.first())
        assertEquals(4, database.get(id).data.getJSONObject("receipts").length())
        JSONObject(snapshot.toString()).put("collectedAt", "2026-11-30T00:00:00Z")
      }).execute(id)
      assertEquals(if (kind == "missing") 1 else 0, collections)
      if (kind in listOf("submitted", "terminal")) {
        assertTrue(calls.isEmpty())
        assertFalse(database.get(id).data.has("clientMetadata"))
      } else {
        assertEquals(listOf("GET tasks/101", "GET models?offset=0&limit=100", "POST tasks/101/submit"), calls)
        val saved = database.get(id).data
        when (kind) {
          "object" -> assertEquals(snapshot.toString(), saved.getJSONObject("clientMetadata").toString())
          "null" -> assertTrue(saved.isNull("clientMetadata"))
          "missing" -> assertEquals("2026-11-30T00:00:00Z", saved.getJSONObject("clientMetadata").getString("collectedAt"))
        }
      }
      assertFalse(database.get(id).publicJson().has("clientMetadata"))
    }
  }
}
