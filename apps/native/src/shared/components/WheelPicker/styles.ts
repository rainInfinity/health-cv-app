/** 底部滚轮选择器样式；支持单列／双列、居中高亮带与底部清除区。 */

import { Animated } from 'react-native'
import styled from 'styled-components/native'

export const WHEEL_ITEM_HEIGHT = 44
export const WHEEL_VISIBLE_ROWS = 5
export const WHEEL_STAGE_HEIGHT = WHEEL_ITEM_HEIGHT * WHEEL_VISIBLE_ROWS

export const Root = styled.View`
  flex: 1;
  justify-content: flex-end;
`

export const Backdrop = styled(Animated.View)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background-color: ${({ theme }) => `${theme.colors.text.primary}66`};
`

export const BackdropButton = styled.Pressable`
  flex: 1;
`

export const Surface = styled(Animated.View)`
  width: 100%;
  background-color: ${({ theme }) => theme.colors.surface.default};
  border-top-left-radius: ${({ theme }) => theme.radius.lg}px;
  border-top-right-radius: ${({ theme }) => theme.radius.lg}px;
  overflow: hidden;
`

export const Header = styled.View`
  flex-direction: row;
  align-items: center;
  padding-horizontal: ${({ theme }) => theme.spacing.xs}px;
  min-height: 58px;
  border-bottom-width: 1px;
  border-bottom-color: ${({ theme }) => theme.colors.border.default};
`

export const HeaderAction = styled.Pressable`
  width: 72px;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
`

export const Stage = styled.View`
  position: relative;
  height: ${WHEEL_STAGE_HEIGHT}px;
  margin-vertical: ${({ theme }) => theme.spacing.sm}px;
  padding-horizontal: ${({ theme }) => theme.spacing.lg}px;
  justify-content: center;
`

export const HighlightBand = styled.View`
  position: absolute;
  left: ${({ theme }) => theme.spacing.lg}px;
  right: ${({ theme }) => theme.spacing.lg}px;
  top: ${WHEEL_ITEM_HEIGHT * 2}px;
  height: ${WHEEL_ITEM_HEIGHT}px;
  border-radius: 12px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
`

export const ColumnsRow = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: center;
  height: ${WHEEL_STAGE_HEIGHT}px;
  gap: 8px;
`

export const ColumnWrap = styled.View<{ $single: boolean }>`
  flex-direction: row;
  align-items: center;
  justify-content: center;
  height: ${WHEEL_STAGE_HEIGHT}px;
  ${({ $single }) => ($single ? 'flex: 1;' : 'min-width: 96px;')}
`

export const ColumnListContainer = styled.View<{ $single: boolean }>`
  height: ${WHEEL_STAGE_HEIGHT}px;
  ${({ $single }) => ($single ? 'flex: 1;' : 'width: 84px;')}
`

export const WheelOptionRow = styled.Pressable`
  height: ${WHEEL_ITEM_HEIGHT}px;
  align-items: center;
  justify-content: center;
`

export const UnitLabel = styled.View`
  margin-left: 6px;
  justify-content: center;
`

export const Footer = styled.View`
  align-items: center;
  padding-horizontal: ${({ theme }) => theme.spacing.lg}px;
  padding-bottom: ${({ theme }) => theme.spacing.sm}px;
  border-top-width: 1px;
  border-top-color: ${({ theme }) => `${theme.colors.border.default}99`};
`

export const ClearButton = styled.Pressable`
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  padding-horizontal: ${({ theme }) => theme.spacing.md}px;
  align-items: center;
  justify-content: center;
`
