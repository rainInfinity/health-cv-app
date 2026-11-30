/** 一轮已领取写链；持久意图先于请求，已知任务永远先读原详情。 */
package com.healthcvapp.cloudsync

import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

internal class SyncWorkflow(
  private val store: ProgressStore,
  private val transport: SyncTransport,
  private val collectClientMetadata: () -> JSONObject?,
  private val changed: () -> Unit = {},
) {
  private val jsonType = "application/json".toMediaType()
  suspend fun execute(id: Long) {
    var record = store.get(id)
    if (record.phase in setOf("create_unknown", "terminal", "error", "submitted")) return
    if (record.taskId == null && (record.phase == "creating" || record.data.optString("intent") == "create")) {
      save(id) { it.put("phase", "create_unknown").put("errorCode", "CREATE_OUTCOME_UNKNOWN") }; return
    }
    if (record.taskId != null) {
      if (!acceptStatus(record, query(record))) return
    } else {
      val model = selectModel(record)
      save(id) { it.put("phase", "creating").put("intent", "create").put("errorCode", JSONObject.NULL) }
      try {
        val created = transport.request(record, "POST", "tasks", JSONObject().put("modelId", model.getLong("modelId")).toString().toRequestBody(jsonType))
        val taskId = created.getLong("taskId")
        require(taskId > 0)
        // 可信 taskId 先落盘，即使后续模型字段错误也不能再次创建。
        record = save(id) { it.put("taskId", taskId).put("lastFact", "created").put("intent", JSONObject.NULL).put("phase", "uploading") }
        validateTask(record, created, false)
        if (created.getLong("modelId") != model.getLong("modelId")) throw SyncFailure("TASK_IDENTITY_MISMATCH")
        record = save(id) { it.put("modelId", created.getLong("modelId")).put("versionId", created.getLong("versionId")).put("version", created.getString("version")) }
        if (!acceptStatus(record, created)) return
      } catch (error: Throwable) {
        if (store.get(id).taskId == null) save(id) { it.put("phase", "create_unknown").put("errorCode", "CREATE_OUTCOME_UNKNOWN") }
        throw error
      }
    }
    record = store.get(id)
    val current = selectModel(record)
    if (current.getLong("modelId") != record.data.getLong("modelId") || current.getLong("versionId") != record.data.getLong("versionId")) throw SyncFailure("MODEL_VERSION_CONFLICT")
    for (name in SyncRecord.inputNames) {
      record = store.get(id)
      if (record.data.getJSONObject("receipts").has(name)) continue
      currentCoroutineContext().ensureActive()
      val fileInfo = record.data.getJSONObject("files").getJSONObject(name)
      val file = File(fileInfo.getString("path"))
      if (!file.isFile || file.length() != fileInfo.getLong("sizeBytes")) throw SyncFailure("LOCAL_FILE_CHANGED")
      val filename = when (name) { "session" -> "session.json"; else -> "$name.csv" }
      val mime = if (name == "session") "application/json" else "text/csv"
      val body = MultipartBody.Builder().setType(MultipartBody.FORM).addFormDataPart("logicalName", name)
        .addFormDataPart("file", filename, file.asRequestBody(mime.toMediaType())).build()
      save(id) { it.put("phase", "uploading").put("intent", "upload:$name") }
      try {
        val receipt = transport.request(record, "POST", "tasks/${record.taskId}/files", body)
        if (receipt.getString("logicalName") != name || !receipt.getBoolean("isSelected") || receipt.getLong("fileId") <= 0 || receipt.getLong("sizeBytes") != file.length()) throw SyncFailure("INVALID_FILE_RECEIPT")
        save(id) { it.getJSONObject("receipts").put(name, JSONObject().put("fileId", receipt.getLong("fileId")).put("logicalName", name).put("isSelected", true).put("sizeBytes", receipt.getLong("sizeBytes")).put("uploadedAt", receipt.get("uploadedAt")))
          it.put("lastFact", "uploaded:$name").put("intent", JSONObject.NULL) }
      } catch (error: SyncFailure) {
        if (error.httpStatus == 409) {
          if (!acceptStatus(store.get(id), query(store.get(id)))) return
          throw SyncFailure("UPLOAD_CONFLICT", 409)
        }
        throw error
      }
    }
    record = store.get(id)
    check(SyncRecord.inputNames.all { record.data.getJSONObject("receipts").has(it) })
    currentCoroutineContext().ensureActive()
    val clientMetadata = if (record.data.has("clientMetadata")) record.data.get("clientMetadata") else try {
      collectClientMetadata() ?: JSONObject.NULL
    } catch (error: Throwable) {
      if (error is CancellationException) throw error
      JSONObject.NULL
    }
    currentCoroutineContext().ensureActive()
    // 缺键才首次采集；快照与提交意图同次落盘，恢复时对象和明确 null 都不重采。
    record = save(id) {
      if (!it.has("clientMetadata")) it.put("clientMetadata", clientMetadata)
      it.put("phase", "submitting").put("intent", "submit")
    }
    val measurement = JSONObject().put("captureMethod", "face").put("captureMode", record.source).put("durationMs", record.data.getLong("durationMs"))
    val submission = JSONObject().put("measurement", measurement).put("clientMetadata", record.data.get("clientMetadata"))
    try {
      val submitted = transport.request(record, "POST", "tasks/${record.taskId}/submit", submission.toString().toRequestBody(jsonType))
      if (acceptStatus(record, submitted)) throw SyncFailure("SUBMIT_NOT_CONFIRMED")
    } catch (error: Throwable) {
      if (error is CancellationException) throw error
      // 不确定提交和 409 均先查原任务；若还是草稿，本轮不盲目重放。
      val status = query(store.get(id))
      if (acceptStatus(store.get(id), status)) throw if (error is SyncFailure && error.httpStatus == 409) SyncFailure("MODEL_OR_SUBMIT_CONFLICT", 409) else error
    }
  }

  private suspend fun selectModel(record: SyncRecord): JSONObject {
    var offset = 0
    while (true) {
      val page = transport.request(record, "GET", "models?offset=$offset&limit=100")
      val items = page.getJSONArray("items")
      if (page.getInt("offset") != offset || page.getInt("limit") !in 1..100 || page.getInt("total") < 0) throw SyncFailure("INVALID_MODEL_PAGE")
      for (index in 0 until items.length()) {
        val model = items.getJSONObject(index)
        if (model.getString("modelCode") != record.modelCode) continue
        val inputs = model.getJSONArray("requiredInputs")
        if (model.getBoolean("isExample") || model.getLong("modelId") <= 0 || model.getLong("versionId") <= 0 || model.getString("version").isBlank() || inputs.length() != 4 || (0 until inputs.length()).map { inputs.getString(it) }.toSet() != SyncRecord.inputNames.toSet()) throw SyncFailure("MODEL_INPUT_MISMATCH")
        return model
      }
      offset += items.length()
      if (offset >= page.getInt("total")) throw SyncFailure("MODEL_UNAVAILABLE")
      if (items.length() == 0) throw SyncFailure("INVALID_MODEL_PAGE")
    }
  }
  private suspend fun query(record: SyncRecord) = transport.request(record, "GET", "tasks/${record.taskId}")
  private fun validateTask(record: SyncRecord, task: JSONObject, fixed: Boolean = true) {
    if (task.getLong("taskId") != record.taskId || task.getString("modelCode") != record.modelCode || task.getBoolean("isExample") || task.getLong("modelId") <= 0 || task.getLong("versionId") <= 0 || task.getString("version").isBlank()) throw SyncFailure("TASK_IDENTITY_MISMATCH")
    if (fixed && record.data.has("versionId") && (task.getLong("modelId") != record.data.getLong("modelId") || task.getLong("versionId") != record.data.getLong("versionId") || task.getString("version") != record.data.getString("version"))) throw SyncFailure("TASK_VERSION_MISMATCH")
  }
  /** 返回 true 仅表示仍是可写草稿，提交后立即结束，绝不后台轮询。 */
  private fun acceptStatus(record: SyncRecord, task: JSONObject): Boolean {
    validateTask(record, task)
    if (!record.data.has("versionId")) save(record.id) { it.put("modelId", task.getLong("modelId")).put("versionId", task.getLong("versionId")).put("version", task.getString("version")) }
    when (task.getString("status")) {
      "DRAFT" -> { save(record.id) { it.put("phase", "uploading").put("errorCode", JSONObject.NULL) }; return true }
      "SUBMITTED", "RUNNING" -> save(record.id) { it.put("phase", "submitted").put("lastFact", "submitted").put("intent", JSONObject.NULL).put("errorCode", JSONObject.NULL).put("healthRevisionPending", true) }
      "SUCCEEDED", "FAILED" -> save(record.id) { it.put("phase", "terminal").put("lastFact", task.getString("status")).put("intent", JSONObject.NULL).put("errorCode", task.opt("failureCode") ?: JSONObject.NULL).put("healthRevisionPending", true) }
      else -> throw SyncFailure("INVALID_TASK_STATUS")
    }
    return false
  }
  private fun save(id: Long, update: (JSONObject) -> Unit): SyncRecord = store.change(id, update).also { changed() }
}
