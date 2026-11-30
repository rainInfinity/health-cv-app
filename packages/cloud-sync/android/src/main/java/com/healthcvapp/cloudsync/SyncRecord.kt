/** 只保存写链事实，不保存凭据、文件正文或健康结果。 */
package com.healthcvapp.cloudsync

import org.json.JSONObject
import com.healthcvapp.acquisition.delivery.RPPGDelivery
import okhttp3.HttpUrl.Companion.toHttpUrl

internal fun canonicalBase(value: String): String {
  val url = value.trim().toHttpUrl()
  require(url.username.isEmpty() && url.password.isEmpty() && url.query == null && url.fragment == null)
  return url.toString().trimEnd('/')
}

internal class SyncRecord(val id: Long, val data: JSONObject) {
  val sessionId get() = data.getString("sessionId")
  val userId get() = data.getLong("userId")
  val base get() = data.getString("serviceBaseUrl")
  val channel get() = data.getString("channel")
  val source get() = data.getString("source")
  val taskId: Long? get() = if (data.isNull("taskId")) null else data.getLong("taskId")
  val phase get() = data.getString("phase")
  val modelCode get() = "rppg.$source.offline.hr"
  fun publicJson(): JSONObject = JSONObject().apply {
    for (key in listOf("sessionId", "userId", "serviceBaseUrl", "channel", "source", "durationMs", "taskId", "phase", "errorCode", "healthRevisionPending")) put(key, data.get(key))
  }
  companion object {
    val inputNames = listOf("session", "pulse", "hr", "beat")
    /** 交付还需核对四个普通文件，不能只凭 complete 或当前账号补资格。 */
    fun delivery(value: RPPGDelivery): JSONObject? {
      if (value.source !in setOf("active", "passive") || value.termination !in setOf("target_duration", "observation_timeout") || value.durationMs < 0 || value.userId <= 0 || value.sessionId.isBlank() || value.channel.isBlank()) return null
      if (value.files.size != 4 || value.files.map { it.logicalName }.toSet() != inputNames.toSet()) return null
      val files = JSONObject()
      for (file in value.files) {
        val disk = java.io.File(file.path)
        if (!disk.isFile || file.sizeBytes <= 0 || disk.length() != file.sizeBytes) return null
        files.put(file.logicalName, JSONObject().put("path", disk.canonicalPath).put("sizeBytes", file.sizeBytes))
      }
      return JSONObject().put("sessionId", value.sessionId).put("userId", value.userId)
        .put("serviceBaseUrl", canonicalBase(value.serviceBaseUrl)).put("channel", value.channel)
        .put("source", value.source).put("durationMs", value.durationMs).put("termination", value.termination)
        .put("files", files).put("receipts", JSONObject()).put("taskId", JSONObject.NULL)
        .put("phase", "ready").put("lastFact", "registered").put("intent", JSONObject.NULL)
        .put("errorCode", JSONObject.NULL).put("healthRevisionPending", false)
    }
  }
}

internal interface ProgressStore {
  fun get(id: Long): SyncRecord
  fun change(id: Long, update: (JSONObject) -> Unit): SyncRecord
}

internal class SyncFailure(val code: String, val httpStatus: Int = 0) : Exception(code)
