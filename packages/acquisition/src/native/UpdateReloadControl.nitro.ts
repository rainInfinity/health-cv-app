/** 定义原生进程内的更新重载准入与一次性无扰交接契约。 */

import type { HybridObject } from 'react-native-nitro-modules'

/** 当前真实活动及重载资格，不代替采集模块状态。 */
export interface UpdateReloadSnapshot {
  /** 稳定忙碌代码；空值仅表示当前未观测到活动，最终仍需原子准入。 */
  busyReason: string | null
  /** 是否仍持有本次重载资格（包括后台延后的交接）。 */
  reloading: boolean
}

/** 所有控制命令返回结构化失败，令牌不携带可解析业务含义。 */
export interface UpdateReloadResult {
  token: string | null
  errorCode: string | null
  errorMessage: string | null
}

/** Android 真实资源门控；创建不恢复服务、不取得重载资格。 */
export interface UpdateReloadControl extends HybridObject<{ android: 'kotlin' }> {
  getSnapshot(): UpdateReloadSnapshot
  addListener(listener: (snapshot: UpdateReloadSnapshot) => void): number
  removeListener(listenerId: number): void
  prepareReload(): Promise<UpdateReloadResult>
  cancelReload(token: string): Promise<UpdateReloadResult>
  completeHandoff(): Promise<UpdateReloadResult>
}
