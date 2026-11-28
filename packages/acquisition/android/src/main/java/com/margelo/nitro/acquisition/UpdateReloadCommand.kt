/** 在 Promise 调度前登记真实在途命令，收尾返回后才撤销登记。 */
package com.margelo.nitro.acquisition

import com.healthcvapp.acquisition.updates.UpdateReloadGate
import com.healthcvapp.acquisition.updates.UpdateReloadFailure
import com.margelo.nitro.core.Promise

/** 拒绝被冻结的新命令，既有命令继续完成且不被更新取消。 */
internal fun <T> updateReloadCommand(
  reason: String,
  rejected: (UpdateReloadFailure) -> T,
  command: suspend () -> T,
): Promise<T> {
  val activity = try { UpdateReloadGate.enter(reason) } catch (error: UpdateReloadFailure) {
    return Promise.async { rejected(error) }
  }
  return try {
    Promise.async {
      try { command() } finally { activity.close() }
    }
  } catch (error: Throwable) {
    activity.close()
    throw error
  }
}
