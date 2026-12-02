/** 指标切换栏布局：居中当前指标与下拉图标，两侧对称相邻指标入口。 */
import styled from 'styled-components/native'

export const HeaderRow = styled.View<{ $compact?: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  margin-bottom: ${({ $compact }) => ($compact ? 10 : 16)}px;
`

export const NeighbourButton = styled.Pressable`
  flex: 1;
  min-width: 0;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
`

export const MetricChoiceButton = styled.Pressable`
  max-width: 176px;
  padding-top: 8px;
  padding-bottom: 8px;
  padding-left: 12px;
  padding-right: 32px;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  position: relative;
`
