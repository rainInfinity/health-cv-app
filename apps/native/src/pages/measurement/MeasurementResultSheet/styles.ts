/** 接触式页内结果面板与顶边入口，不参与采集区域排版。 */

import { StyleSheet } from 'react-native'
import Animated from 'react-native-reanimated'
import styled from 'styled-components/native'

/** 底部向上轻拉阻尼时用于衔接屏幕底边的延伸垫片高度，单位 dp。 */
export const RESULT_SHEET_SKIRT_HEIGHT = 36

export const Overlay = styled.View`
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 10;
`

export const Backdrop = styled(Animated.View)`
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
`

export const SheetMotion = styled(Animated.View)`
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
`

/** 位于面板主体下方，防止向上轻拉时面板底边离开屏幕底部出现黑缝。 */
export const SheetBottomSkirt = styled.View`
  position: absolute;
  left: 0;
  right: 0;
  top: ${({ theme }) => theme.radius.lg}px;
  bottom: -${RESULT_SHEET_SKIRT_HEIGHT}px;
  background-color: ${({ theme }) => theme.colors.surface.default};
`

export const Sheet = styled.View`
  width: 100%;
  border-top-left-radius: ${({ theme }) => theme.radius.lg}px;
  border-top-right-radius: ${({ theme }) => theme.radius.lg}px;
  background-color: ${({ theme }) => theme.colors.surface.default};
`

export const SheetScroll = styled.ScrollView`
  flex-grow: 0;
  border-top-left-radius: ${({ theme }) => theme.radius.lg}px;
  border-top-right-radius: ${({ theme }) => theme.radius.lg}px;
`

export const Collapse = styled.Pressable`
  position: absolute;
  top: -24px;
  left: 50%;
  margin-left: -32px;
  width: 64px;
  height: 48px;
  align-items: center;
  justify-content: center;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.surface.default};
`

export const EntrySlot = styled.View`
  position: absolute;
  top: -12px;
  left: 0;
  right: 0;
  align-items: center;
  z-index: 1;
`

export const Entry = styled.Pressable`
  min-height: 48px;
  padding: 8px 16px;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.surface.default};
`

export const resultSheetStyles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  gradientClip: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
})
