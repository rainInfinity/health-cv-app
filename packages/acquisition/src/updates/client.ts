/** 将原生原子重载准入及一次性交接映射为应用可消费的公开客户端。 */

import { Platform } from 'react-native'
import { NitroModules } from 'react-native-nitro-modules'

import type {
  UpdateReloadControl,
  UpdateReloadResult,
  UpdateReloadSnapshot,
} from '../native/UpdateReloadControl.nitro'

/** 带稳定错误代码的重载拒绝或恢复失败。 */
export class UpdateReloadError extends Error {
  /** 保留原生拒绝原因，不把服务恢复失败伪装为成功。 */
  constructor(readonly code: string, message: string) {
    super(message)
    this.name = 'UpdateReloadError'
  }
}

/** 不持久化资格、不自动启动采集的更新控制客户端。 */
export class UpdateReloadClient {
  /** 持有当前环境的 Nitro 控制对象。 */
  constructor(private readonly native: UpdateReloadControl) {}

  /** 读取当前真实忙碌事实；此快照不是稍后命令的放行凭证。 */
  getSnapshot(): UpdateReloadSnapshot {
    return this.native.getSnapshot()
  }

  /** 订阅真实活动和资格变化，解除监听不取消交接。 */
  subscribe(listener: (snapshot: UpdateReloadSnapshot) => void): () => void {
    const id = this.native.addListener(listener)
    return () => this.native.removeListener(id)
  }

  /** 原子冻结采集并等待无扰安全关闭后返回不透明资格。 */
  async prepareReload(): Promise<string> {
    const result = await this.native.prepareReload()
    this.unwrap(result)
    if (result.token == null) {
      throw new UpdateReloadError('UPDATE_TOKEN_MISSING', '原生未返回更新重载资格。')
    }
    return result.token
  }

  /** 切换调用失败后恢复原先的等待意图；后台仅保留一次前台交接。 */
  async cancelReload(token: string): Promise<void> {
    this.unwrap(await this.native.cancelReload(token))
  }

  /** 新根或前台就绪时通知原生；没有资格时无副作用，重复调用不重复恢复。 */
  async completeHandoff(): Promise<void> {
    this.unwrap(await this.native.completeHandoff())
  }

  /** 只转换显式原生失败，不吞掉真实服务启动错误。 */
  private unwrap(result: UpdateReloadResult): void {
    if (result.errorCode != null || result.errorMessage != null) {
      throw new UpdateReloadError(result.errorCode ?? 'UPDATE_RELOAD_FAILED', result.errorMessage ?? '更新交接失败。')
    }
  }
}

/** 创建当前 JS 根的原生客户端；普通创建不恢复无扰服务。 */
export function createUpdateReloadClient(): UpdateReloadClient {
  if (Platform.OS !== 'android') {
    throw new UpdateReloadError('PLATFORM_UNSUPPORTED', '更新重载当前仅支持 Android。')
  }
  return new UpdateReloadClient(NitroModules.createHybridObject<UpdateReloadControl>('UpdateReloadControl'))
}
