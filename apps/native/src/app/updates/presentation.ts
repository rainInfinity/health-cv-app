/** 更新提示只在正常产品界面自动呈现，不抢占开屏、引导和测量页面。 */

import { atom } from 'nanostores'

/** 根导航尚未就绪时保持关闭；不控制下载、无扰或更新应用状态。 */
export const updatesPresentationAllowed = atom(false)

/** 根据真实当前路由避让页面内指导、检测和结果等待。 */
export function setUpdatesPresentationRoute(name: string | undefined): void {
  updatesPresentationAllowed.set(name != null && ![
    'Startup', 'Onboarding', 'MeasurementGuide', 'FaceMeasurement',
    'FingertipMeasurement', 'BloodPressureMeasurement', 'FingertipResults', 'BloodPressureResults',
  ].includes(name))
}
