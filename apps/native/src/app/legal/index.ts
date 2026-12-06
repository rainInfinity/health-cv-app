/** 导出进程级唯一协议同意状态控制器与供各入口复用的门控方法。 */

import { hasAgreedLegalConsent, recordLegalConsent } from '@/app/preferences'
import { setUpdatesLegalConsentBlocked } from '@/app/updates/presentation'
import { createLegalConsentController } from './legalConsentController'

/** 进程级协议同意状态控制器单例。 */
export const legalConsentController = createLegalConsentController({
  hasAgreed: hasAgreedLegalConsent,
  recordConsent: recordLegalConsent,
})

// 同步协议弹窗激活态到更新呈现准入，确保协议同意弹窗优先于强制更新弹窗。
legalConsentController.legalConsentActive.subscribe((active) => {
  setUpdatesLegalConsentBlocked(active)
})

/** 协议弹窗激活态（含跳转协议阅读页暂隐期间）。 */
export const legalConsentActive = legalConsentController.legalConsentActive

/** 协议弹窗当前是否应在界面上呈现。 */
export const legalConsentDialogVisible = legalConsentController.dialogVisible

/** 同步入口门控：已同意直接执行，未同意弹窗并在同意后自动续接。 */
export function requireLegalConsent(onAgree: () => void): boolean {
  return legalConsentController.requireLegalConsent(onAgree)
}

/** 异步入口门控：供检测与无扰开关等异步流程在认证检查前等待协议确认。 */
export function ensureLegalConsent(): Promise<boolean> {
  return legalConsentController.ensureLegalConsent()
}

export { hasAgreedLegalConsent, recordLegalConsent } from '@/app/preferences'
export { createLegalConsentController, isLegalConsentVisibleOnRoute } from './legalConsentController'
export type {
  LegalConsentController,
  LegalConsentControllerDeps,
  LegalConsentRequest,
  LegalConsentSource,
} from './legalConsentController'
export { legalMessages } from './legalMessages'
