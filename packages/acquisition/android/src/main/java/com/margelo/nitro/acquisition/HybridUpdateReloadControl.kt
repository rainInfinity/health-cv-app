/** 将更新控制映射到真实资源门控和被动服务的串行交接入口。 */
package com.margelo.nitro.acquisition

import android.os.Handler
import android.os.Looper
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactContext
import com.healthcvapp.acquisition.passive.runtime.PassiveCaptureRuntimes
import com.healthcvapp.acquisition.updates.UpdateReloadFailure
import com.healthcvapp.acquisition.updates.UpdateReloadGate
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.NullType
import com.margelo.nitro.core.Promise
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/** 生命周期只清理本桥订阅，不从宿主事件自行恢复服务。 */
class HybridUpdateReloadControl : HybridUpdateReloadControlSpec(), LifecycleEventListener {
  private val context = checkNotNull(NitroModules.applicationContext) as ReactContext
  private val runtime = PassiveCaptureRuntimes.get(context)
  private val handler = Handler(Looper.getMainLooper())
  private val ids = AtomicLong(0L)
  private val listeners = ConcurrentHashMap<Double, (UpdateReloadSnapshot) -> Unit>()
  private val gateSubscription = UpdateReloadGate.subscribe(::publish)
  private val passiveSubscription = runtime.observeState(::publish)

  init { context.addLifecycleEventListener(this) }

  /** 快照不触发服务条件核查或任何设备副作用。 */
  override fun getSnapshot() = UpdateReloadSnapshot(
    busyReason = nullable(UpdateReloadGate.busyReason() ?: runtime.updateBusyReason()),
    reloading = UpdateReloadGate.isReloading(),
  )

  override fun addListener(listener: (UpdateReloadSnapshot) -> Unit): Double {
    val id = ids.incrementAndGet().toDouble()
    listeners[id] = listener
    publish()
    return id
  }

  override fun removeListener(listenerId: Double) { listeners.remove(listenerId) }

  /** 原子判定、冻结及服务屏障均由运行时完成；失败不泄漏资格。 */
  override fun prepareReload(): Promise<UpdateReloadResult> = result {
    runtime.prepareReload(context)
  }

  override fun cancelReload(token: String): Promise<UpdateReloadResult> = result {
    runtime.cancelReload(token, ::isForeground)
    null
  }

  override fun completeHandoff(): Promise<UpdateReloadResult> = result {
    runtime.completeHandoff(context, ::isForeground)
    null
  }

  override fun onHostResume() = Unit
  override fun onHostPause() = Unit
  override fun onHostDestroy() {
    listeners.clear()
    gateSubscription.close()
    passiveSubscription.close()
    context.removeLifecycleEventListener(this)
  }

  /** 原生前台事实优先，不能用 JS 的旧 AppState 绕过服务限制。 */
  private fun isForeground(): Boolean =
    (context.currentActivity as? LifecycleOwner)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) == true

  private fun publish() {
    handler.post {
      val snapshot = getSnapshot()
      listeners.values.forEach { listener -> runCatching { listener(snapshot) } }
    }
  }

  /** 统一传回结构化代码，保留系统拒绝或实际启动失败。 */
  private fun result(command: suspend () -> String?): Promise<UpdateReloadResult> = Promise.async {
    try {
      UpdateReloadResult(nullable(command()), nullable(null), nullable(null))
    } catch (error: Throwable) {
      UpdateReloadResult(
        nullable(null),
        nullable((error as? UpdateReloadFailure)?.code ?: "UPDATE_RELOAD_FAILED"),
        nullable(error.message ?: "更新交接失败。"),
      )
    }
  }

  private fun nullable(value: String?): Variant_NullType_String =
    value?.let { Variant_NullType_String.create(it) } ?: Variant_NullType_String.create(NullType.NULL)
}
