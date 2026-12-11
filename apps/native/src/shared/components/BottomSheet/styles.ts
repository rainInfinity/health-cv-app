/** 共享底部抽屉壳的根容器、半透明遮罩、底部防露缝垫片与圆角表面样式。 */

import { StyleSheet } from 'react-native'
import Animated from 'react-native-reanimated'
import styled from 'styled-components/native'

/** 底部抽屉向上阻尼轻拉时用于衔接底边的隐藏延伸高度，单位 dp。 */
export const SHEET_BOTTOM_SKIRT_HEIGHT = 36

export const SheetRoot = styled.View`
  flex: 1;
  justify-content: flex-end;
`

export const SheetBackdrop = styled(Animated.View)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background-color: ${({ theme }) => `${theme.colors.text.primary}66`};
`

export const SheetMotion = styled(Animated.View)`
  width: 100%;
`

/** 位于面板主体下方，避免向上越界轻拉时面板底边与屏幕底部之间露出缝隙。 */
export const SheetBottomSkirt = styled.View`
  position: absolute;
  left: 0;
  right: 0;
  top: ${({ theme }) => theme.radius.lg}px;
  bottom: -${SHEET_BOTTOM_SKIRT_HEIGHT}px;
  background-color: ${({ theme }) => theme.colors.surface.default};
`

export const SheetSurface = styled.View`
  width: 100%;
  background-color: ${({ theme }) => theme.colors.surface.default};
  border-top-left-radius: ${({ theme }) => theme.radius.lg}px;
  border-top-right-radius: ${({ theme }) => theme.radius.lg}px;
  overflow: hidden;
`

export const sheetStyles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  backdropPressable: {
    flex: 1,
  },
})
