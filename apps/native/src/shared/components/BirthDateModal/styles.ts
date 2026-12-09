/** 出生日期单日历弹窗样式，视觉对齐历史日期固定六行日历。 */

import styled from 'styled-components/native'

export const Scrim = styled.Pressable`
  flex: 1;
  background-color: ${({ theme }) => `${theme.colors.text.primary}66`};
  justify-content: center;
  padding: ${({ theme }) => theme.spacing.md}px;
`

export const Sheet = styled.View`
  max-height: 92%;
  border-radius: ${({ theme }) => theme.radius.lg}px;
  border-width: 1px;
  border-color: ${({ theme }) => theme.colors.border.default};
  background-color: ${({ theme }) => theme.colors.surface.default};
  overflow: hidden;
`

export const SheetHeader = styled.View`
  padding-horizontal: ${({ theme }) => theme.spacing.md}px;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  min-height: 52px;
`

export const SummaryBar = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-radius: 12px;
  background-color: ${({ theme }) => theme.colors.surface.canvas};
`

export const SummaryCopy = styled.View`
  gap: 2px;
`

export const ClearAction = styled.Pressable`
  min-height: 36px;
  padding-horizontal: 10px;
  align-items: center;
  justify-content: center;
`

export const Row = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.xs}px;
`

export const TextButton = styled.Pressable<{ $disabled?: boolean }>`
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
  padding-horizontal: ${({ theme }) => theme.spacing.xs}px;
  opacity: ${({ $disabled }) => ($disabled ? 0.35 : 1)};
`

export const CalendarGrid = styled.View`
  width: 100%;
`

/** 显式单行容器，避免 flex-wrap 与百分比宽度在 Yoga 单精度浮点下触发末列折行。 */
export const CalendarRow = styled.View`
  flex-direction: row;
  width: 100%;
`

export const CalendarWeekdayCell = styled.View`
  flex: 1;
  min-width: 0;
  align-items: center;
  padding-vertical: 8px;
`

export const CalendarCell = styled.Pressable<{ $disabled?: boolean }>`
  flex: 1;
  min-width: 0;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  padding: 4px;
  align-items: center;
  justify-content: center;
  opacity: ${({ $disabled }) => ($disabled ? 0.32 : 1)};
`

/** 日期选中背景为 1:1 圆角正方形，年月选项采用四边内缩圆角背景。 */
export const CalendarHighlight = styled.View<{ $selected: boolean; $day?: boolean }>`
  ${({ theme, $day }) =>
    $day
      ? `
    width: 100%;
    max-width: ${theme.icon.touchTarget - 8}px;
    aspect-ratio: 1;
    align-items: center;
    justify-content: center;
  `
      : `
    position: absolute;
    top: 4px;
    right: 4px;
    bottom: 4px;
    left: 4px;
  `}
  border-radius: ${({ theme }) => theme.radius.md}px;
  background-color: ${({ theme, $selected, $day }) =>
    $selected ? ($day ? theme.colors.brand.action : theme.colors.brand.subtle) : 'transparent'};
`

export const CalendarOption = styled.Pressable<{ $disabled?: boolean }>`
  flex: 1;
  min-width: 0;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
  opacity: ${({ $disabled }) => ($disabled ? 0.32 : 1)};
`
