/** 在唯一反馈宿主内呈现更新，前后台通知不触发自动重载。 */

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AppState } from 'react-native'
import { useStore } from '@nanostores/react'
import { UpdateProvider } from 'react-native-update'
import { FeedbackHost, useFeedback } from '@/shared/components/FeedbackHost'
import { UpdateDialog } from '@/shared/components/UpdateDialog'
import { pushyClient, updateCoordinator } from '@/app/updates/runtime'
import { updatesPresentationAllowed } from '@/app/updates/presentation'
import type { AppUpdateState } from '@/app/updates/coordinator'

/** 无更新弹窗的恢复错误仍须明确反馈，不能隐藏无扰真实关闭事实。 */
function UpdateRecoveryFeedback({ error }: { error: string | null }) {
  const { showToast } = useFeedback()
  useEffect(() => { if (error) showToast({ tone: 'error', message: error }) }, [error, showToast])
  return null
}

/** 订阅唯一协调器并把更新内容交给既有宿主，不增加全局窗口栈。 */
function UpdateFeedbackRoot({ children }: { children: ReactNode }) {
  const coordinator = updateCoordinator!
  const state = useSyncExternalStore(coordinator.subscribe, coordinator.getSnapshot)
  const allowed = useStore(updatesPresentationAllowed)
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  const [presented, setPresented] = useState(false)
  const canOffer = state.busyReason == null || presented
  const visible = state.presented && state.update != null && foreground && (state.phase === 'reloading' || (allowed && canOffer))
  useEffect(() => {
    if (AppState.currentState === 'active') void coordinator.completeHandoff()
    const subscription = AppState.addEventListener('change', (next) => {
      setForeground(next === 'active')
      if (next === 'active') coordinator.foreground()
    })
    return () => { subscription.remove() }
  }, [coordinator])
  const phase = state.phase as Exclude<AppUpdateState['phase'], 'idle' | 'checking'>
  const updateModal = visible && state.update ? {
    reloading: state.phase === 'reloading',
    onVisibilityChange: setPresented,
    content: <UpdateDialog
      kind={state.update.kind}
      phase={phase}
      versionName={state.update.kind === 'hot' ? state.update.name : state.update.version}
      description={state.update.description}
      received={state.received}
      total={state.total}
      error={state.error}
      busyReason={state.busyReason}
      onDownload={() => { void coordinator.download() }}
      onRestart={() => { void coordinator.restart() }}
      onOpenDownload={() => { void coordinator.openDownload() }}
      onExit={() => coordinator.exitApp()}
    />,
  } : null
  return <FeedbackHost updateModal={updateModal}>
    {children}
    <UpdateRecoveryFeedback error={state.update == null ? state.error : null} />
  </FeedbackHost>
}

/** 保留 SDK 正常首启检查、成功标记与回滚，未配置时不伪造可用客户端。 */
export function AppUpdateRoot({ children }: { children: ReactNode }) {
  const content = updateCoordinator ? <UpdateFeedbackRoot>{children}</UpdateFeedbackRoot> : <FeedbackHost>{children}</FeedbackHost>
  return pushyClient ? <UpdateProvider client={pushyClient}>{content}</UpdateProvider> : content
}
