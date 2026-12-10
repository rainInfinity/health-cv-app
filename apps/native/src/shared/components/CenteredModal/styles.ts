/** 定义共享居中弹窗过渡容器的遮罩与卡片承载层样式。 */

import { Animated } from 'react-native'
import styled from 'styled-components/native'

/** 居中弹窗根层，覆盖完整视口含透明状态栏与导航栏。 */
export const ModalRoot = styled.View`
  flex: 1;
  justify-content: center;
  align-items: center;
`

/** 半透明遮罩层，仅执行透明度淡入淡出，不随卡片缩放。 */
export const ModalBackdrop = styled(Animated.View)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background-color: rgba(38, 38, 38, 0.32);
`

/** 居中留白承载层，仅负责全屏居中与安全区留白，不施加缩放变换避免偏移缩放中心。 */
export const ModalCardStage = styled.View`
  width: 100%;
  flex: 1;
  justify-content: center;
  align-items: center;
  padding-horizontal: ${({ theme }) => theme.spacing.md}px;
`

/** 紧包卡片内容高度的动效层，使缩放与轻位移始终围绕卡片自身几何中心执行。 */
export const ModalCardMotion = styled(Animated.View)`
  width: 100%;
  max-height: 100%;
  flex-shrink: 1;
  align-items: center;
`
