/** 将唯一 Pushy 客户端与系统跳转／退出能力适配为应用更新命令，不读取认证或健康服务配置。 */

import { BackHandler, Linking, Platform } from 'react-native'
import { Pushy, type CheckResult } from 'react-native-update'
import { createUpdateReloadClient } from '@health-cv-app/acquisition'
import { suspendPassiveCaptureSubscriptions, resumePassiveCaptureSubscriptions } from '@/app/passive-capture'
import { updateActivities } from './activity'
import { resolvePushyCheckResult, UpdateCoordinator } from './coordinator'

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
    void updateCoordinator.adoptCheckResult(() => resolvePushyCheckResult(state.result))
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
      return resolvePushyCheckResult(checkedUpdate)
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
    async openDownload(url) {
      await Linking.openURL(url)
    },
    exitApp() {
      BackHandler.exitApp()
    },
  })
}
