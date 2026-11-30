/** 内部持久上下文与上传四文件分离，不从旧产物推算归属或实际时长。 */
package com.healthcvapp.acquisition.rppg.output

import com.healthcvapp.acquisition.delivery.RPPGProductContext
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.Properties

internal data class RPPGLocalContext(
  val sessionId: String,
  val source: String,
  val productContext: RPPGProductContext?,
  val durationMs: Long? = null,
  val termination: String? = null,
  val finalized: Boolean = false,
)

/** 初始归属先落盘，最终值在四文件发布前原子替换；失败不发布同步资格。 */
internal class RPPGLocalContextStore(private val directory: File) {
  private fun path(sessionId: String): File {
    require(sessionId.matches(Regex("[A-Za-z0-9_-]+"))) { "会话标识无效。" }
    return File(File(directory, "rppg-context"), "$sessionId.properties")
  }

  fun begin(sessionId: String, source: String, owner: RPPGProductContext?) {
    val target = path(sessionId)
    if (target.exists()) throw IOException("采集归属已存在，拒绝覆盖。")
    write(RPPGLocalContext(sessionId, source, owner))
  }

  fun finalize(sessionId: String, durationMs: Long, termination: String) {
    require(durationMs >= 0L)
    val original = read(sessionId) ?: throw IOException("采集初始上下文缺失。")
    check(!original.finalized) { "采集上下文不能重复定稿。" }
    write(original.copy(durationMs = durationMs, termination = termination, finalized = true))
  }

  fun read(sessionId: String): RPPGLocalContext? {
    val file = path(sessionId)
    if (!file.isFile) return null
    return runCatching {
      val values = Properties().apply { file.inputStream().use { load(it) } }
      require(values.getProperty("version") == "1" && values.getProperty("sessionId") == sessionId)
      val source = values.getProperty("source").also { require(it == "active" || it == "passive") }
      val owner = if (values.getProperty("product") == "true") RPPGProductContext(
        values.getProperty("serviceBaseUrl"), values.getProperty("channel"), values.getProperty("userId").toLong(),
      ) else null
      val finalized = values.getProperty("finalized") == "true"
      val duration = values.getProperty("durationMs")?.toLong()?.also { require(it >= 0L) }
      val termination = values.getProperty("termination")
      require(!finalized || (duration != null && termination != null))
      RPPGLocalContext(sessionId, source, owner, duration, termination, finalized)
    }.getOrNull()
  }

  private fun write(value: RPPGLocalContext) {
    val target = path(value.sessionId)
    val parent = checkNotNull(target.parentFile)
    if (!parent.isDirectory && !parent.mkdirs()) throw IOException("无法建立采集上下文目录。")
    val values = Properties().apply {
      setProperty("version", "1")
      setProperty("sessionId", value.sessionId)
      setProperty("source", value.source)
      setProperty("product", (value.productContext != null).toString())
      value.productContext?.let {
        setProperty("serviceBaseUrl", it.serviceBaseUrl)
        setProperty("channel", it.channel)
        setProperty("userId", it.userId.toString())
      }
      setProperty("finalized", value.finalized.toString())
      value.durationMs?.let { setProperty("durationMs", it.toString()) }
      value.termination?.let { setProperty("termination", it) }
    }
    val temporary = File(parent, "${target.name}.tmp")
    FileOutputStream(temporary).use { stream -> values.store(stream, null); stream.fd.sync() }
    if (!temporary.renameTo(target)) throw IOException("无法原子保存采集上下文。")
  }
}
