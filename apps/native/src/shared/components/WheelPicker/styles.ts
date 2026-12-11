/** 底部滚轮选择器样式；支持单列／双列、居中高亮带与底部清除区（弹窗壳由共享 BottomSheet 承载）。 */

import styled from 'styled-components/native'

export const WHEEL_ITEM_HEIGHT = 44
export const WHEEL_VISIBLE_ROWS = 5
export const WHEEL_STAGE_HEIGHT = WHEEL_ITEM_HEIGHT * WHEEL_VISIBLE_ROWS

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
