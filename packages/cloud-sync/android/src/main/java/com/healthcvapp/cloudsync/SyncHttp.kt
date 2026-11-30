/** OkHttp 仅单次传输；认证重发由唯一 broker 控制，业务写入不做通用重试。 */
package com.healthcvapp.cloudsync

import com.healthcvapp.cloudsync.auth.NativeSessionBroker
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import okhttp3.Request
import okhttp3.RequestBody
import org.json.JSONObject

internal interface SyncTransport {
  suspend fun request(record: SyncRecord, method: String, path: String, body: RequestBody? = null): JSONObject
}

internal class BrokerSyncTransport(private val broker: NativeSessionBroker, private val generation: Long) : SyncTransport {
  override suspend fun request(record: SyncRecord, method: String, path: String, body: RequestBody?): JSONObject {
    currentCoroutineContext().ensureActive()
    val owner = broker.snapshot()
    if (owner.optString("status") != "authenticated" || owner.optLong("generation") != generation || owner.optLong("userId") != record.userId || owner.optString("serviceBaseUrl") != record.base || owner.optString("channel") != record.channel) throw SyncFailure("AUTH_PAUSED")
    require(record.channel.matches(Regex("[A-Za-z0-9_-]+")))
    val request = Request.Builder().url("${record.base}/api/v1/${record.channel}/$path").method(method, body).build()
    val response = try { broker.execute(request, record.userId) } catch (error: NativeSessionBroker.SessionFailure) {
      throw SyncFailure(error.errorCode, error.httpStatus ?: 0)
    }
    return response.use {
      val text = response.body?.string() ?: throw SyncFailure("INVALID_RESPONSE", response.code)
      val envelope = try { JSONObject(text) } catch (_: Exception) { throw SyncFailure("INVALID_RESPONSE", response.code) }
      if (response.code !in setOf(200, 201) || envelope.optString("code") != "OK") throw SyncFailure(envelope.optString("code", "HTTP_ERROR"), response.code)
      envelope.optJSONObject("data") ?: throw SyncFailure("INVALID_RESPONSE", response.code)
    }
  }
}
