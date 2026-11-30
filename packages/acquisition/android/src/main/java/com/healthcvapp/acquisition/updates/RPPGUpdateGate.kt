/** 原生写链和认证刷新整轮持有资格，文件间隙不向热更新漏放。 */
package com.healthcvapp.acquisition.updates

object RPPGUpdateGate {
  /** 同步领取与更新最终冻结共用原子门控；更新先取得时不发请求。 */
  fun tryAcquireBusiness(): AutoCloseable? = try {
    UpdateReloadGate.enter("RPPG_SYNC_BUSY")
  } catch (_: UpdateReloadFailure) {
    null
  }
}
