/** 更新提示只在正常产品界面且协议同意弹窗未激活时自动呈现，不抢占开屏、引导、协议和测量页面。 */

import { atom, computed } from 'nanostores'

const routeAllowed = atom(false)
const legalConsentBlocked = atom(false)

/** 根导航尚未就绪或协议弹窗激活时保持关闭；不控制下载、无扰或更新应用状态。 */
export const updatesPresentationAllowed = computed(
  [routeAllowed, legalConsentBlocked],
  (allowed, blocked) => allowed && !blocked,
)

/** 根据真实当前路由避让开屏、引导、页面内指导、检测和结果等待。 */
export function setUpdatesPresentationRoute(name: string | undefined): void {
  routeAllowed.set(name != null && ![
    'Startup', 'Onboarding', 'MeasurementGuide', 'FaceMeasurement',
    'FingertipMeasurement', 'BloodPressureMeasurement', 'FingertipResults', 'BloodPressureResults',
  ].includes(name))
}

/** 协议同意弹窗激活期间强制让位，避免与强制更新弹窗叠层或抢占焦点。 */
export function setUpdatesLegalConsentBlocked(blocked: boolean): void {
  legalConsentBlocked.set(blocked)
}
