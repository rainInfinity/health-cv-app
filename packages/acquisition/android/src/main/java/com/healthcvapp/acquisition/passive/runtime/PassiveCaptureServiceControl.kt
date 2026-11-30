/** 被动运行时仅通过服务原有串行入口协调关闭，不接管会话所有权。 */
package com.healthcvapp.acquisition.passive.runtime

/** 运行时等待实际服务结果的最小接口。 */
interface PassiveCaptureServiceControl {
  fun verifyConditions()
  /** 认证撤权先同步关掉新解锁入口，不等待相机或网络。 */
  fun revokeProductAuthorization()
  suspend fun stopForUser()
  /** 在真实解锁入口的同一互斥边界判定等待、冻结并安全关闭。 */
  suspend fun stopForUpdate(acquire: () -> String): String
}
