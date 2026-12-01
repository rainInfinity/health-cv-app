/** 趋势区域直接绘制在页面背景上，外扩至距屏边 8 dp 并内嵌左上标题与血压图例。 */
import { Animated } from 'react-native'
import styled from 'styled-components/native'

export const ChartStage = styled(Animated.View)`
  height: 232px;
  margin-top: 4px;
  margin-horizontal: -16px;
  position: relative;
`

export const ChartTitle = styled.View`
  position: absolute;
  top: 0;
  left: 16px;
  z-index: 1;
  min-height: 44px;
  justify-content: center;
`

export const LegendRow = styled.View`
  position: absolute;
  top: 0;
  right: 16px;
  z-index: 1;
  flex-direction: row;
  align-items: center;
  min-height: 44px;
  gap: 16px;
`

export const LegendButton = styled.Pressable`
  min-height: 44px;
  padding-horizontal: 0;
  align-items: center;
  flex-direction: row;
  gap: 6px;
`

export const LegendStroke = styled.View`
  width: 16px;
  border-top-width: 2px;
`

export const ReadingTooltip = styled.View`
  position: absolute;
  align-self: flex-start;
  padding: 12px;
  gap: 4px;
  border-radius: 12px;
  background-color: ${({ theme }) => theme.colors.surface.default};
`
