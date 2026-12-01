/** 将运行时被动采集深链映射到产品功能页；冷启动 URL 交由 Startup 单次读取。 */

import { Linking } from 'react-native'
import type { LinkingOptions } from '@react-navigation/native'

import type { RootStackParamList } from './types'
import { requestAcquisitionLeave } from './acquisitionNavigationGuard'
import { requestRPPGLeave } from './rppgNavigationGuard'

/** 仅处理进程运行期间的链接，冷启动目标由品牌页计时后决定。 */
export const appLinking: LinkingOptions<RootStackParamList> = {
  prefixes: ['healthcvapp://'],
  getInitialURL: async () => null,
  config: {
    screens: {
      ProductTabs: {
        initialRouteName: 'Home',
        screens: {
          Features: 'passive-capture',
        },
      },
    },
  },
  subscribe(listener) {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const isPassiveCaptureLink = /^healthcvapp:\/\/passive-capture(?:[/?#]|$)/i.test(url)
      if (
        isPassiveCaptureLink
        && requestRPPGLeave(() => listener(url))
      ) return
      if (
        isPassiveCaptureLink
        && requestAcquisitionLeave(() => listener(url))
      ) return
      listener(url)
    })
    return () => subscription.remove()
  },
}
