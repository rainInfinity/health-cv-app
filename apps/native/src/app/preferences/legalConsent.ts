/** 管理设备级协议同意版本号的持久化读取、版本比对与写入失败时的本进程内存容错。 */

import { persistentAtom } from '@nanostores/persistent'
import type { WritableAtom } from 'nanostores'

/** 当前内置《用户协议》与《隐私政策》的生效版本，与正文生效日期对应。 */
export const CURRENT_LEGAL_CONSENT_VERSION = '2026-04-16'

/** 设备级协议同意版本的持久化存储键名；不随账号退出清除。 */
export const LEGAL_CONSENT_VERSION_KEY = 'app.legal-consent-version'

/** 解码持久化版本号；空值或空白内容统一视为未同意。 */
export function decodeLegalConsentVersion(value: string): string | null {
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

/** 创建保存设备级协议同意版本的持久化原子。 */
export function createLegalConsentVersionPreference(key: string = LEGAL_CONSENT_VERSION_KEY) {
  return persistentAtom<string | null>(key, null, {
    listen: false,
    decode: decodeLegalConsentVersion,
    encode: (value: string | null) => value ?? '',
  })
}

/** 描述协议同意状态的读取与容错写入能力。 */
export interface LegalConsentTracker {
  /** 返回当前设备或本进程是否已同意目标协议版本。 */
  hasAgreed(): boolean
  /** 记录已同意目标版本；持久化成功返回 true，写入失败时保留本进程内存放行并返回 false。 */
  recordConsent(): boolean
}

/** 组合持久化原子与本进程内存兜底，防止本地写入异常将用户死锁在协议弹窗内。 */
export function createLegalConsentTracker(
  preference: WritableAtom<string | null>,
  currentVersion: string = CURRENT_LEGAL_CONSENT_VERSION,
): LegalConsentTracker {
  let sessionAgreedVersion: string | null = null

  return {
    hasAgreed(): boolean {
      return sessionAgreedVersion === currentVersion || preference.get() === currentVersion
    },
    recordConsent(): boolean {
      sessionAgreedVersion = currentVersion
      try {
        preference.set(currentVersion)
        return true
      } catch {
        return false
      }
    },
  }
}
