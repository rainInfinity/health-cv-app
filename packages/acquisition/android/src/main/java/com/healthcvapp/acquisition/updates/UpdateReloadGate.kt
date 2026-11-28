/** 只登记重载互斥事实，不代替相机、传感器或会话的原有所有权。 */
package com.healthcvapp.acquisition.updates

import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/** 带稳定代码的原生准入失败。 */
internal class UpdateReloadFailure(val code: String, message: String) : IllegalStateException(message)

/** 全进程的命令和资源屏障；检查空闲与冻结新入口使用同一把锁。 */
internal object UpdateReloadGate {
  private val lock = Any()
  private val activities = LinkedHashMap<Any, String>()
  private val listeners = ConcurrentHashMap<Any, () -> Unit>()
  private var token: String? = null

  /** 读取稳定忙碌代码；等待服务由被动运行时补充判断。 */
  fun busyReason(): String? = synchronized(lock) { activities.values.firstOrNull() }
  fun isReloading(): Boolean = synchronized(lock) { token != null }

  /** 在入口处登记实际命令或资源；资格持有期间绝不接受新活动。 */
  fun enter(reason: String): AutoCloseable = synchronized(lock) {
    if (token != null) throw UpdateReloadFailure("UPDATE_RELOADING", "更新正在切换运行环境。")
    val key = Any()
    activities[key] = reason
    changed()
    val closed = AtomicBoolean(false)
    AutoCloseable {
      if (closed.compareAndSet(false, true)) synchronized(lock) {
        activities.remove(key)
        changed()
      }
    }
  }

  /** 必须由被动服务的解锁串行入口调用，成功后所有新采集入口冻结。 */
  fun prepare(): String = synchronized(lock) {
    if (token != null) throw UpdateReloadFailure("UPDATE_RELOADING", "已有更新重载正在进行。")
    activities.values.firstOrNull()?.let { throw UpdateReloadFailure(it, "采集命令或资源尚未完成收尾。") }
    UUID.randomUUID().toString().also { token = it; changed() }
  }

  /** 只释放本次资格，旧回调不能取消后来的重载。 */
  fun release(value: String) = synchronized(lock) {
    if (token == value) { token = null; changed() }
  }
  fun owns(value: String): Boolean = synchronized(lock) { token == value }


  /** 仅通知事实变化，外部自行切换到所需线程。 */
  fun subscribe(listener: () -> Unit): AutoCloseable = synchronized(lock) {
    val key = Any()
    listeners[key] = listener
    AutoCloseable { synchronized(lock) { listeners.remove(key) } }
  }

  private fun changed() { listeners.values.forEach { it() } }
}
