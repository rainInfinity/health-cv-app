/** 同步模块只借用实际运行的采集前台宿主，不接管服务或相机。 */
package com.healthcvapp.acquisition.delivery

object RPPGBackgroundExecution {
  private val lock = Any()
  private var host: (() -> AutoCloseable?)? = null
  @Volatile private var timeoutHandler: (() -> Unit)? = null

  fun registerTimeoutHandler(handler: () -> Unit) { timeoutHandler = handler }
  fun tryAcquireDataSync(): AutoCloseable? = synchronized(lock) { host?.invoke() }

  internal fun attach(acquire: () -> AutoCloseable?): AutoCloseable {
    synchronized(lock) { host = acquire }
    return AutoCloseable { synchronized(lock) { if (host === acquire) host = null } }
  }

  internal fun timeout() { timeoutHandler?.invoke() }
}
