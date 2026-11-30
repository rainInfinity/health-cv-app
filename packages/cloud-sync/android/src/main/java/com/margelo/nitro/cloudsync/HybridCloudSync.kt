/** React 桥仅观察持久事实和发送命令，不拥有后台写链生命周期。 */
package com.margelo.nitro.cloudsync

import com.healthcvapp.cloudsync.CloudSyncRuntime
import com.healthcvapp.cloudsync.metadata.ClientMetadataCollector
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.Promise
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import org.json.JSONObject

class HybridCloudSync : HybridCloudSyncSpec() {
  private val runtime = CloudSyncRuntime.get(checkNotNull(NitroModules.applicationContext))
  private val metadataCollector = ClientMetadataCollector(checkNotNull(NitroModules.applicationContext))
  private val ids = AtomicLong()
  private val subscriptions = ConcurrentHashMap<Double, AutoCloseable>()
  override fun configure(serviceBaseUrl: String, channel: String): Promise<Unit> = Promise.async { runtime.configure(serviceBaseUrl, channel) }
  override fun authSnapshot(): String = runtime.broker.snapshot().toString()
  override fun authCommand(action: String, payload: String): Promise<String> = Promise.async { runtime.broker.command(action, JSONObject(payload)).toString() }
  override fun collectClientMetadata(): Promise<String> = Promise.async { metadataCollector.collect()?.toString() ?: "null" }
  override fun list(): Promise<String> = Promise.async { runtime.list() }
  override fun resume(): Promise<Unit> = Promise.async { runtime.resume() }
  override fun acknowledge(taskId: Double, validResult: Boolean): Promise<Unit> = Promise.async {
    require(taskId.isFinite() && taskId > 0 && taskId == taskId.toLong().toDouble())
    runtime.acknowledge(taskId.toLong(), validResult)
  }
  override fun addListener(listener: () -> Unit): Double {
    val id = ids.incrementAndGet().toDouble()
    subscriptions[id] = runtime.subscribe(listener)
    return id
  }
  override fun removeListener(listenerId: Double) { subscriptions.remove(listenerId)?.close() }
  override fun dispose() {
    subscriptions.values.forEach { it.close() }
    subscriptions.clear()
    super.dispose()
  }
}
