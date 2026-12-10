/** 无卡片全宽平铺统计布局与区间分布标尺样式。 */
import { Animated } from 'react-native'
import styled from 'styled-components/native'

export const StatisticsContainer = styled.View`
  margin-top: 12px;
  gap: 16px;
`

export const StatisticBlock = styled.View`
  width: 100%;
`

export const MainRow = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`

export const AverageGroup = styled.View`
  flex-direction: row;
  align-items: baseline;
  gap: 4px;
`

export const ExtremesColumn = styled.View`
  align-items: flex-end;
  gap: 2px;
  flex-shrink: 0;
`

export const ExtremeRow = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
`

export const RangeMeter = styled.View`
  margin-top: 10px;
`

export const RangeHeader = styled.View`
  flex-direction: row;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
`

export const RangeTrack = styled.View`
  position: relative;
  height: 6px;
  border-radius: 9999px;
  background-color: rgba(38, 38, 38, 0.08);
`

export const RangeDot = styled(Animated.View)<{ $borderColor: string }>`
  position: absolute;
  left: 0;
  top: -3px;
  width: 12px;
  height: 12px;
  border-radius: 6px;
  border-width: 2.5px;
  border-color: ${({ $borderColor }) => $borderColor};
  background-color: ${({ theme }) => theme.colors.surface.default};
`

export const RangeScale = styled.View`
  flex-direction: row;
  justify-content: space-between;
  margin-top: 6px;
`
