/** 将唯一 Pushy 客户端适配为应用更新命令，不读取认证或健康服务配置。 */

import { Platform } from 'react-native'
import { Pushy, type CheckResult } from 'react-native-update'
import { createUpdateReloadClient } from '@health-cv-app/acquisition'
import { suspendPassiveCaptureSubscriptions, resumePassiveCaptureSubscriptions } from '@/app/passive-capture'
import { updateActivities } from './activity'
import { UpdateCoordinator, type UpdateMetadata } from './coordinator'

/** 仅 Android 注册原生重载对象；普通创建不启动或恢复无扰服务。 */
export const updateCoordinator = Platform.OS === 'android'
  ? new UpdateCoordinator(updateActivities, createUpdateReloadClient(), {
    suspend: suspendPassiveCaptureSubscriptions,
    resume: resumePassiveCaptureSubscriptions,
  })
  : null

/** 未配置独立应用标识时不伪造更新服务，不影响现有本地应用启动。 */
const appKey = process.env.EXPO_PUBLIC_PUSHY_APP_KEY?.trim()
let checkedUpdate: CheckResult | undefined

/** 只接纳服务端明确给出的兼容更新，过期 APK 不走应用内升级。 */
function metadata(result: CheckResult | undefined): UpdateMetadata | null {
  return result?.update && result.hash
    ? { hash: result.hash, name: result.name ?? result.hash, description: result.description ?? '' }
    : null
}

/** 根环境持有的单一 SDK；缺少真实配置时保持未配置，而不是报告检查成功。 */
export const pushyClient = appKey && updateCoordinator ? new Pushy({
  appKey,
  checkStrategy: 'onAppStart',
  updateStrategy: null,
  disableNativeCheck: true,
  disableErrorReporting: true,
  disableTelemetry: true,
  testChannel: false,
  maxRetries: 0,
  throwError: true,
  beforeReload: () => updateCoordinator.beforeReload(),
  afterCheckUpdate: (state) => {
    if (state.status !== 'completed') return
    checkedUpdate = state.result
    updateCoordinator.discovered(metadata(state.result))
  },
  logger: ({ type, data }) => {
    if ((type === 'errorSwitchVersion' || type === 'errorRestart') && data.code === 'RESTART_FAILED') {
      void updateCoordinator.reloadFailed()
    }
  },
}) : null

if (pushyClient && updateCoordinator) {
  const client = pushyClient
  const coordinator = updateCoordinator
  coordinator.setDriver({
    async check() {
      checkedUpdate = await client.checkUpdate()
      return metadata(checkedUpdate)
    },
    async download() {
      if (!checkedUpdate?.hash) return false
      const hash = await client.downloadUpdate(checkedUpdate, (progress) => coordinator.progress(progress.hash, progress.received, progress.total))
      return hash === checkedUpdate.hash
    },
    async apply() {
      const hash = client.getDownloadedHash()
      if (!hash || !await client.switchVersion(hash)) throw new Error('update-reload-not-requested')
    },
    async later() {
      const hash = client.getDownloadedHash()
      if (!hash) throw new Error('update-not-ready')
      await client.switchVersionLater(hash)
    },
  })
}
