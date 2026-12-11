/** 定义共享平滑折叠容器的裁切层与内层测量定位样式。 */

import { StyleSheet } from 'react-native'

/** 折叠容器基础样式：外层裁切动态高度，内层绝对定位以在高度为 0 时仍可获取真实内容高度。 */
export const collapsibleStyles = StyleSheet.create({
  clipContainer: {
    width: '100%',
    overflow: 'hidden',
  },
  measureLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
})
