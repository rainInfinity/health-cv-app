/** 根环境按身份和前台生命周期核对原生持久任务，页面只观察当前会话。 */
import { atom } from 'nanostores'
import { AppState } from 'react-native'
import { getCloudSyncClient } from '@health-cv-app/cloud-sync'
import { appServices } from '@/app/bootstrap'
import { subscribeToAppState } from '@/app/lifecycle/foreground'
import { updateActivities } from '@/app/updates/activity'
import { RPPGSyncResults } from './syncResults'
import type { RPPGSyncView } from './syncResults'

/** 只包含当前确认账号在本环境中的展示投影；完整任务仍归 Query Cache。 */
export const rppgSyncViews = atom<ReadonlyMap<string, RPPGSyncView>>(new Map())
/** 原生持久项读取失败与不存在同步项不是同一事实。 */
export const rppgSyncReadFailed = atom(false)
let coordinator: RPPGSyncResults | null = null
let observedSession: string | null = null

/** 在稳定根环境安装一次；冷启动和回前台不依赖历史完成事件。 */
export function connectRPPGSyncResults(): () => void {
  if (!appServices) return () => undefined
  const services = appServices
  const native = getCloudSyncClient()
  let foreground = AppState.currentState === 'active'
  const current = new RPPGSyncResults({
    native,
    currentOwner() {
      const identity = services.auth.state.get()
      return foreground && identity.status === 'authenticated' ? {
        serviceBaseUrl: services.scope.serviceRoot, channel: services.scope.channel,
        userId: identity.userId, generation: services.auth.getSessionGeneration(),
      } : null
    },
    readTask(taskId, generation, signal) {
      return services.queryClient.fetchQuery({
        ...services.queries.task(taskId), staleTime: 0,
        queryFn: () => services.auth.runProtected((options) => services.client.tasks.getById(taskId, options), { signal }, generation),
      })
    },
    invalidate: (generation) => services.queries.invalidateMeasurements(generation),
    publish(views, failed) { rppgSyncViews.set(views); rppgSyncReadFailed.set(failed) },
    beginObservation: () => updateActivities.begin('RPPG_RESULT_OBSERVATION'),
  })
  coordinator = current
  current.observe(observedSession)
  const unsubscribeNative = native.subscribe(() => { void current.refresh() })
  const unsubscribeAuth = services.auth.state.subscribe(() => { void current.refresh() })
  const unsubscribeState = subscribeToAppState((state) => { foreground = state === 'active'; void current.refresh() })
  return () => {
    unsubscribeNative(); unsubscribeAuth(); unsubscribeState(); current.dispose()
    if (coordinator === current) coordinator = null
    rppgSyncViews.set(new Map())
    rppgSyncReadFailed.set(false)
  }
}

/** 离开正常完成页只撤下结果观察，原生上传仍拥有自己的执行资格。 */
export function observeRPPGSession(sessionId: string): () => void {
  observedSession = sessionId
  coordinator?.observe(sessionId)
  return () => {
    if (observedSession !== sessionId) return
    observedSession = null
    coordinator?.observe(null)
  }
}

/** 显式重新获取只查询持久项关联的原 taskId，不重开设备或重传文件。 */
export function refreshRPPGResults(): Promise<void> {
  return coordinator?.refresh() ?? Promise.resolve()
}
