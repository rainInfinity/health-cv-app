/** 趋势页快速检测条与心率二选一弹窗样式。 */
import styled from 'styled-components/native'

export const QuickMeasureButton = styled.Pressable`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 46px;
  margin-top: 14px;
  padding: 10px 14px;
  border-width: 1px;
  border-color: #B1DCE0;
  border-radius: 16px;
  background-color: rgba(255, 255, 255, 0.72);
`

export const CopyRow = styled.View`
  flex-direction: row;
  align-items: baseline;
  gap: 8px;
  flex: 1;
  min-width: 0;
`

export const ActionRow = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
`

export const Scrim = styled.Pressable`
  flex: 1;
  background-color: rgba(38, 38, 38, 0.32);
  justify-content: center;
  padding: ${({ theme }) => `${theme.spacing.xl}px ${theme.spacing.md}px`};
`

export const ChoiceList = styled.View`
  gap: 10px;
`

export const ChoiceCard = styled.Pressable`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
  padding: 12px 14px;
  border-width: 1px;
  border-color: ${({ theme }) => theme.colors.border.default};
  border-radius: 16px;
  background-color: ${({ theme }) => theme.colors.surface.default};
`

export const ChoiceCopy = styled.View`
  flex: 1;
  gap: 2px;
  min-width: 0;
`
