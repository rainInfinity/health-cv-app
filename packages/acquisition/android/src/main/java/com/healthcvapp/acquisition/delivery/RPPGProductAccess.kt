/** 产品资格由认证权威注入，采集模块不读取凭据或发起 HTTP。 */
package com.healthcvapp.acquisition.delivery

import android.content.Context
import com.healthcvapp.acquisition.passive.runtime.PassiveCaptureRuntimes
import java.util.concurrent.atomic.AtomicLong
import org.json.JSONObject

object RPPGProductAccess {
  private val generation = AtomicLong(0L)
  @Volatile private var validator: ((RPPGProductContext) -> Boolean)? = null

  fun registerValidator(validator: (RPPGProductContext) -> Boolean) { this.validator = validator }
  internal fun generation(): Long = generation.get()
  internal fun permits(context: RPPGProductContext?, expectedGeneration: Long): Boolean =
    context == null || (generation.get() == expectedGeneration && validator?.invoke(context) == true)

  /** 同步撤销所有旧上下文；不等待网络、主线程或关闭锁。 */
  fun revoke(context: Context) {
    generation.incrementAndGet()
    PassiveCaptureRuntimes.get(context).revokeProductAuthorization()
  }

  /** 关闭失败向认证调用者抛出真实错误，已撤销资格绝不回滚。 */
  suspend fun close(context: Context) {
    val result = PassiveCaptureRuntimes.get(context).disable()
    result.errorCode?.asSecondOrNull()?.let { code ->
      throw IllegalStateException("$code: ${result.errorMessage?.asSecondOrNull().orEmpty()}")
    }
  }

  internal fun parse(json: String): RPPGProductContext? {
    if (json == "null") return null
    val value = JSONObject(json)
    val id = value.getDouble("userId")
    require(id.isFinite() && id > 0 && id <= 9_007_199_254_740_991.0 && id == kotlin.math.floor(id)) {
      "产品账号必须是安全正整数。"
    }
    return RPPGProductContext(value.getString("serviceBaseUrl"), value.getString("channel"), id.toLong())
  }
}
