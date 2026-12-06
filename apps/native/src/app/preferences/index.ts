/** 注册设备存储后创建唯一的语言、引导与提示偏好 Store。 */

import { persistentAtom } from '@nanostores/persistent'

import { initializePersistentStorage } from '../storage/mmkv'
import { decodeLanguagePreference } from './types'
import type { LanguagePreference } from './types'
import { createChestPlacementGuidePreference, createMeasurementGuidePreferences } from './measurementGuide'
import {
  CURRENT_LEGAL_CONSENT_VERSION,
  createLegalConsentTracker,
  createLegalConsentVersionPreference,
} from './legalConsent'

initializePersistentStorage()

/** 持久保留的语言选择；无记录或内容无效时默认简体中文。 */
export const languagePreference = persistentAtom<LanguagePreference>(
  'app.language-preference',
  'zh-CN',
  {
    listen: false,
    decode: decodeLanguagePreference,
    encode: (value: LanguagePreference) => value,
  },
)
/** 设备级引导完成标记；退出账号不清除该偏好。 */
export const onboardingCompleted = persistentAtom<boolean>(
  'app.onboarding-completed',
  false,
  {
    listen: false,
    decode: (value: string) => value === 'true',
    encode: (value: boolean) => String(value),
  },
)

/** 三种检测方式的准备跳过偏好；不随账号退出清除。 */
export const measurementGuideSkipped = createMeasurementGuidePreferences()

/** 血压贴胸动作指导的独立跳过偏好，不影响检测准备或账号状态。 */
export const chestPlacementGuideSkipped = createChestPlacementGuidePreference()

/** 设备级协议同意版本号；退出或切换账号不清除。 */
export const legalConsentVersion = createLegalConsentVersionPreference()

const legalConsentTracker = createLegalConsentTracker(
  legalConsentVersion,
  CURRENT_LEGAL_CONSENT_VERSION,
)

/** 返回当前设备或本进程是否已同意最新生效的协议版本。 */
export function hasAgreedLegalConsent(): boolean {
  return legalConsentTracker.hasAgreed()
}

/** 写入当前协议同意版本；本地写入失败时在当前进程内放行并返回 false。 */
export function recordLegalConsent(): boolean {
  return legalConsentTracker.recordConsent()
}

export { CURRENT_LEGAL_CONSENT_VERSION }
export type { LanguagePreference } from './types'
