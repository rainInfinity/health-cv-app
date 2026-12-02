/** 将产品和开发入口的后台活动知情交互接入同一真实命令，并支持补全资料返回后的自动续接。 */

import { useCallback, useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useStore } from '@nanostores/react'

import { appServices } from '@/app/bootstrap'
import { feedbackMessages } from '@/app/i18n/feedbackMessages'
import { enablePassiveCapture, readIgnoringBatteryOptimizations } from '@/app/passive-capture'
import { buildPassiveGuidanceMessage, type PassiveDeviceBrandInfo } from '@/app/passive-capture-guidance'
import { passiveCaptureMessages } from '@/app/passive-capture-messages'
import { consumePassiveEnableResume } from '@/app/profile/passiveResume'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { useMeasurementAccess } from '@/app/measurement/useMeasurementAccess'
import { prepareRPPGProductContext } from '@/app/rppg/productContext'

/** 说明弹窗只返回用户选择；系统设置不构成启用授权。 */
type BackgroundActivityDecision = 'enable' | 'settings' | 'cancel'

/** 从 React Native 平台常量安全读取 Android 设备品牌与制造商。 */
function readAndroidDeviceBrandInfo(): PassiveDeviceBrandInfo | null {
  if (Platform.OS !== 'android') return null
  const constants = Platform.constants as { Brand?: unknown; Manufacturer?: unknown } | undefined
  return {
    brand: typeof constants?.Brand === 'string' ? constants.Brand : null,
    manufacturer: typeof constants?.Manufacturer === 'string' ? constants.Manufacturer : null,
  }
}

/** 提供两入口共用的显式启用动作；产品模式在补全健康资料返回功能页时自动续接开启说明弹窗。 */
export function usePassiveCaptureEnable(mode: 'local' | 'product' = 'local') {
  const messages = useStore(passiveCaptureMessages)
  const sharedMessages = useStore(feedbackMessages)
  const { showModal, dismissModal } = useFeedback()
  const checkAccess = useMeasurementAccess()
  const pendingConfirmation = useRef<((decision: BackgroundActivityDecision) => void) | null>(null)

  useEffect(() => () => {
    if (pendingConfirmation.current == null) return
    pendingConfirmation.current('cancel')
    dismissModal()
  }, [dismissModal])

  const requestEnable = useCallback(async () => {
    if (mode === 'product' && !await checkAccess('passive')) return
    enablePassiveCapture((decide) => {
      /** 仅消费当前说明一次，迟到按钮不能重复发起授权。 */
      const finish = (decision: BackgroundActivityDecision) => {
        if (pendingConfirmation.current !== finish) return
        pendingConfirmation.current = null
        decide(decision)
      }
      pendingConfirmation.current = finish
      const guidanceMessage = buildPassiveGuidanceMessage(messages, {
        ignoringBatteryOptimizations: readIgnoringBatteryOptimizations(),
        device: readAndroidDeviceBrandInfo(),
      })
      showModal({
        title: messages.guidanceTitle,
        message: guidanceMessage,
        closeLabel: sharedMessages.dismiss,
        onCancel: () => finish('cancel'),
        actions: [
          { label: messages.continueEnable, primary: true, onPress: () => finish('enable') },
          { label: messages.openSettings, onPress: () => finish('settings') },
        ],
      })
    }, mode === 'product' ? () => prepareRPPGProductContext('passive') : undefined)
  }, [checkAccess, mode, messages, sharedMessages.dismiss, showModal])

  useFocusEffect(useCallback(() => {
    if (mode !== 'product' || !appServices) return
    const { auth } = appServices
    if (auth.state.get().status !== 'authenticated') return
    if (!consumePassiveEnableResume(auth.getSessionGeneration())) return

    let cancelled = false
    const timer = setTimeout(() => {
      if (!cancelled) void requestEnable()
    }, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [mode, requestEnable]))

  return requestEnable
}
