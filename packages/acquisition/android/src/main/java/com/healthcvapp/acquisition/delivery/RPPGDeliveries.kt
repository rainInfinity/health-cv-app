/** 采集仅发布可信本地文件；网络与认证由外部接收者独立负责。 */
package com.healthcvapp.acquisition.delivery

import android.content.Context
import com.healthcvapp.acquisition.rppg.model.RPPGArtifact
import com.healthcvapp.acquisition.rppg.model.RPPGArtifactFileKind
import com.healthcvapp.acquisition.rppg.model.RPPGTerminationReason
import com.healthcvapp.acquisition.rppg.output.RPPGArtifactStore
import com.healthcvapp.acquisition.storage.acquisitionFilesDirectory
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** 不含凭据、在采集前固定的产品归属。 */
data class RPPGProductContext(
  /** 不含 API 版本和渠道段的服务根地址。 */
  val serviceBaseUrl: String,
  /** 凭据和模型目录所属渠道。 */
  val channel: String,
  /** 采集前确认的原账号标识。 */
  val userId: Long,
) {
  init {
    require(serviceBaseUrl.isNotBlank() && channel.isNotBlank() && userId > 0L) { "产品采集归属不完整。" }
  }
}

/** 上传集合仅有原四文件，不含内部归属记录。 */
data class RPPGDeliveryFile(
  /** 固定输入名 session／pulse／hr／beat。 */
  val logicalName: String,
  /** 原文件绝对路径，不含文件正文。 */
  val path: String,
  /** 定稿文件的实际字节数。 */
  val sizeBytes: Long,
)
/** 只有正常定稿且相机释放后的产品会话才形成此交付。 */
data class RPPGDelivery(
  /** 原生会话唯一身份。 */
  val sessionId: String,
  /** 原生主动或无扰来源 active／passive。 */
  val source: String,
  /** 首次逻辑停止冻结的正式整数毫秒；未测量为 0。 */
  val durationMs: Long,
  /** 正常目标结束或观察超时，不接受中断。 */
  val termination: String,
  /** 采集前固定的服务根地址。 */
  val serviceBaseUrl: String,
  /** 采集前固定的渠道。 */
  val channel: String,
  /** 原账号身份，不能被完成时当前账号替换。 */
  val userId: Long,
  /** 四份原始定稿文件，不包含内部归属记录。 */
  val files: List<RPPGDeliveryFile>,
)

/** 原生启动注册一次；事件遗漏时仍可从持久事实补扫。 */
object RPPGDeliveries {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  @Volatile private var receiver: ((RPPGDelivery) -> Unit)? = null

  /** 注册独立原生同步接收者，不要求 React runtime 存活。 */
  fun registerReceiver(receiver: (RPPGDelivery) -> Unit) { this.receiver = receiver }

  /** 从内部可信上下文补扫正常产物，漏事件不影响恢复。 */
  suspend fun scan(context: Context): List<RPPGDelivery> =
    RPPGArtifactStore(
      context.acquisitionFilesDirectory(),
      localContextDirectory = context.filesDir,
    ).listArtifacts(source = null).mapNotNull(::fromArtifact)

  /** 调用方已释放相机；接收者不在会话、关闭或解锁锁中运行。 */
  internal fun emit(artifact: RPPGArtifact) {
    val delivery = fromArtifact(artifact) ?: return
    scope.launch { receiver?.invoke(delivery) }
  }

  /** 缺归属、未知时长、旧三件套和中断产物均不授予同步资格。 */
  internal fun fromArtifact(artifact: RPPGArtifact): RPPGDelivery? {
    val local = artifact.localContext ?: return null
    val owner = local.productContext ?: return null
    val duration = local.durationMs ?: return null
    if (!local.finalized || local.sessionId != artifact.sessionId || local.source != artifact.source.wireValue ||
      local.termination != artifact.termination.wireValue || artifact.files.size != 4 ||
      (artifact.termination != RPPGTerminationReason.TARGET_DURATION &&
        artifact.termination != RPPGTerminationReason.OBSERVATION_TIMEOUT)
    ) return null
    return RPPGDelivery(
      artifact.sessionId, artifact.source.wireValue, duration, artifact.termination.wireValue,
      owner.serviceBaseUrl, owner.channel, owner.userId,
      artifact.files.map { file ->
        val name = when (file.kind) {
          RPPGArtifactFileKind.SESSION_JSON -> "session"
          RPPGArtifactFileKind.PULSE -> "pulse"
          RPPGArtifactFileKind.HEART_RATE -> "hr"
          RPPGArtifactFileKind.INSTANT_HEART_RATE -> "beat"
        }
        RPPGDeliveryFile(name, file.path, file.sizeBytes)
      },
    )
  }
}
