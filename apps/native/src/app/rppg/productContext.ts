/** 在显式产品命令前固定原账号归属，不在完成时读取当前账号补造。 */
import type { RPPGProductContext } from '@health-cv-app/acquisition'
import { appServices } from '@/app/bootstrap'

/** 绑定本次准备的认证代次；权限及布局等待后须再次检查。 */
export interface PreparedRPPGContext {
  /** 原生产物持久归属，不含凭据。 */
  context: RPPGProductContext
  /** 仅保护本次启动，不随产物持久化。 */
  isCurrent(): boolean
}

/** 精确核对来源模型并取得不可变归属；不会创建任务或打开设备。 */
export async function prepareRPPGProductContext(source: 'active' | 'passive'): Promise<PreparedRPPGContext> {
  if (!appServices) throw Object.assign(new Error('云端检测服务不可用'), { code: 'CLOUD_UNAVAILABLE' })
  const { auth, scope, measurements } = appServices
  const generation = auth.getSessionGeneration()
  const identity = auth.state.get()
  if (identity.status !== 'authenticated') throw Object.assign(new Error('请先确认登录'), { code: 'AUTH_REQUIRED' })
  const method = source === 'active' ? 'face' : 'passive'
  if (!measurements.getPlan(method, generation)) await measurements.prepare(method)
  if (!auth.isAuthenticatedAt(generation)) throw Object.assign(new Error('账号已变化'), { code: 'SESSION_CHANGED' })
  return {
    context: { serviceBaseUrl: scope.serviceRoot, channel: scope.channel, userId: identity.userId },
    isCurrent: () => auth.isAuthenticatedAt(generation),
  }
}
