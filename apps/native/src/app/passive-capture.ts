/** 组装产品被动采集客户端与真实页面状态。 */

import { atom, computed, type ReadableAtom } from 'nanostores'
import { createPassiveCaptureClient } from '@health-cv-app/acquisition'
import type { PassiveCaptureConfig, PassiveCaptureSnapshot } from '@health-cv-app/acquisition'
import { Linking, Platform } from 'react-native'
import { requestBatteryOptimizationBeforeEnable } from '@/app/passive-capture-guidance'
import { updateActivities } from '@/app/updates/activity'
import type { RPPGProductContext } from '@health-cv-app/acquisition'

/** 产品无扰心率采集配置：600 秒周期与 10 秒正式测量时长，启用前写入以覆盖设备遗留旧值。 */
const PASSIVE_CAPTURE_CONFIG: PassiveCaptureConfig = {
  intervalSeconds: 600,
  measurementDurationSeconds: 10,
}

/** 应用进程唯一的被动采集 Nitro 控制对象。 */
export const passiveCaptureClient = createPassiveCaptureClient()

const snapshotAtom = atom<PassiveCaptureSnapshot>(passiveCaptureClient.getSnapshot())
const commandBusyAtom = atom(false)
const commandErrorAtom = atom<string | null>(null)
let screenConnections = 0
let subscriptionsSuspended = false
let unsubscribeSnapshot: (() => void) | null = null

/** 多入口共享的瞬时命令状态，包含知情说明、授权及原生收尾。 */
export const passiveCaptureBusy = computed(
  [commandBusyAtom, snapshotAtom],
  (commandBusy, snapshot) => commandBusy || snapshot.state === 'starting' || snapshot.state === 'stopping',
)

/** 只映射稳定错误码，不把原生异常文字直接交给产品界面。 */
export const passiveCaptureError = computed(
  [commandErrorAtom, snapshotAtom],
  (commandError, snapshot) => commandError ?? snapshot.errorCode
    ?? (snapshot.errorMessage != null || snapshot.state === 'failed' ? 'UNKNOWN' : null),
)

/** 页面只读订阅的原生被动服务真实状态。 */
export const passiveCaptureSnapshot: ReadableAtom<PassiveCaptureSnapshot> = snapshotAtom

/** 读取原生服务快照并核对运行条件，不会启用或恢复服务。 */
export function refreshPassiveCaptureSnapshot(): PassiveCaptureSnapshot {
  const snapshot = passiveCaptureClient.getSnapshot()
  snapshotAtom.set(snapshot)
  return snapshot
}

/** 页面连接低频状态通知；清理只解除订阅，不停止后台服务。 */
export function connectPassiveCaptureScreen(): () => void {
  screenConnections += 1
  refreshPassiveCaptureSnapshot()
  connectPassiveSnapshotIfNeeded()
  let connected = true
  return () => {
    if (!connected) return
    connected = false
    screenConnections -= 1
    if (screenConnections === 0) { unsubscribeSnapshot?.(); unsubscribeSnapshot = null }
  }
}

/** 重载前只解除旧环境监听，页面连接资格仍归原页面所有。 */
export function suspendPassiveCaptureSubscriptions(): void {
  subscriptionsSuspended = true
  unsubscribeSnapshot?.()
  unsubscribeSnapshot = null
}

/** 失败回到旧环境时重建唯一原生订阅，并立即核对真实开启事实。 */
export function resumePassiveCaptureSubscriptions(): void {
  subscriptionsSuspended = false
  refreshPassiveCaptureSnapshot()
  connectPassiveSnapshotIfNeeded()
}

/** 多页面共用一个原生快照监听，冻结时不能因新挂载重新连接。 */
function connectPassiveSnapshotIfNeeded(): void {
  if (screenConnections > 0 && unsubscribeSnapshot == null && !subscriptionsSuspended) {
    unsubscribeSnapshot = passiveCaptureClient.subscribe((snapshot) => snapshotAtom.set(snapshot))
  }
}

/** 只有原生已确认的稳定运行阶段才表示开关开启。 */
export function isPassiveCaptureEnabled(snapshot: PassiveCaptureSnapshot): boolean {
  return snapshot.state === 'waiting' || snapshot.state === 'observing' || snapshot.state === 'measuring'
}

/** 从结构化异常提取稳定错误码，不保留底层异常说明。 */
export function readPassiveCaptureErrorCode(error: unknown): string {
  if (error != null && typeof error === 'object' && 'code' in error
    && typeof error.code === 'string' && error.code.length > 0) return error.code
  return 'UNKNOWN'
}

/** 串行执行显式用户命令；权限弹窗和知情交互期间同样防重。 */
async function runPassiveCaptureCommand(command: () => Promise<void>, blocksReload = true): Promise<boolean> {
  if (passiveCaptureBusy.get()) return false
  commandBusyAtom.set(true)
  commandErrorAtom.set(null)
  let releaseActivity: (() => void) | undefined
  try {
    if (blocksReload) releaseActivity = updateActivities.begin('PASSIVE_COMMAND')
    await command()
    refreshPassiveCaptureSnapshot()
    return true
  } catch (error) {
    commandErrorAtom.set(readPassiveCaptureErrorCode(error))
    refreshPassiveCaptureSnapshot()
    return false
  } finally {
    releaseActivity?.()
    commandBusyAtom.set(false)
  }
}

/** 读取 Android 忽略电池优化真实状态；非 Android 或查询异常时返回 null，不阻断弹窗展示。 */
export function readIgnoringBatteryOptimizations(): boolean | null {
  if (Platform.OS !== 'android') return null
  try {
    return passiveCaptureClient.isIgnoringBatteryOptimizations()
  } catch {
    return null
  }
}

/** 判断当前设备是否为支持系统忽略电池优化申请的 Android 6 及以上版本。 */
function supportsAndroidBatteryOptimizationRequest(): boolean {
  if (Platform.OS !== 'android') return false
  const version = Platform.Version
  const apiLevel = typeof version === 'number' ? version : Number.parseInt(version, 10)
  return Number.isFinite(apiLevel) && apiLevel >= 23
}

/** 知情确认后才授权并启用；取消或仅打开设置绝不执行 enable。 */
export function enablePassiveCapture(
  showBackgroundActivity: (decide: (decision: 'enable' | 'settings' | 'cancel') => void) => void,
  prepare?: () => Promise<{ context: RPPGProductContext; isCurrent(): boolean }>,
): void {
  if (passiveCaptureBusy.get()) return
  let releaseActivity: () => void
  try { releaseActivity = updateActivities.begin('PASSIVE_COMMAND') }
  catch (error) { commandErrorAtom.set(readPassiveCaptureErrorCode(error)); return }
  commandBusyAtom.set(true)
  commandErrorAtom.set(null)
  let decided = false
  showBackgroundActivity((decision) => {
    if (decided) return
    decided = true
    // 说明本身持有共享锁，用户选择后将锁交接给同一命令入口。
    commandBusyAtom.set(false)
    releaseActivity()
    if (decision === 'enable') void runPassiveCaptureCommand(async () => {
      await requestBatteryOptimizationBeforeEnable({
        supportsBatteryOptimizationRequest: supportsAndroidBatteryOptimizationRequest(),
        isIgnoringBatteryOptimizations: readIgnoringBatteryOptimizations,
        requestIgnoreBatteryOptimizations: () => passiveCaptureClient.requestIgnoreBatteryOptimizations(),
      })
      const prepared = await prepare?.()
      if (prepared && !prepared.isCurrent()) throw { code: 'SESSION_CHANGED' }
      await passiveCaptureClient.setConfig(PASSIVE_CAPTURE_CONFIG)
      await passiveCaptureClient.setProductContext(prepared?.context)
      await passiveCaptureClient.enable()
    })
    else if (decision === 'settings') void openPassiveCaptureSettings()
  })
}

/** 关闭同一服务并等待原生文件及资源收尾，不乐观翻转服务状态。 */
export function disablePassiveCapture(): Promise<boolean> {
  return runPassiveCaptureCommand(() => passiveCaptureClient.disable(), false)
}

/** 显式打开系统设置；返回应用后只刷新快照，不自动启用。 */
export function openPassiveCaptureSettings(): Promise<boolean> {
  return runPassiveCaptureCommand(() => Linking.openSettings())
}

