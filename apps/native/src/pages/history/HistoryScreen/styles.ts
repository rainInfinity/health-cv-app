/** 趋势页局部布局：周期凹槽、日期导航、记录标题与独立卡片列表间距。 */
import styled from 'styled-components/native'
import { Animated } from 'react-native'

export const PeriodTrack = styled.View`
  height: 52px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  flex-direction: row;
  padding: 4px;
  gap: 4px;
`

export const Slider = styled(Animated.View)`
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.brand.primary};
`

export const PeriodButton = styled.Pressable`
  flex: 1;
  align-items: center;
  justify-content: center;
`

/** 灰色正文确定自然尺寸，白色副本仅改变透明度，不推移布局。 */
export const PeriodLabel = styled.View`
  position: relative;
`

/** 与滑块同组驱动原生透明度，不在切换时重建颜色插值节点。 */
export const PeriodHighlight = styled(Animated.View)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  align-items: center;
  justify-content: center;
`

export const Row = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.xs}px;
`

export const TextButton = styled.Pressable`
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
  padding-horizontal: ${({ theme }) => theme.spacing.xs}px;
`

export const RecordsHeader = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  margin-bottom: 4px;
`

export const RecordsHeading = styled.View`
  flex-direction: row;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  flex: 1;
  min-width: 0;
`

export const ViewAllButton = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: 2px;
  min-height: 44px;
  padding-left: 8px;
  flex-shrink: 0;
`

export const RecordsList = styled.View`
  gap: 10px;
`

export const Empty = styled.View`
  min-height: 156px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: ${({ theme }) => theme.spacing.md}px;
`

/** 包裹趋势内容与加载浮层，使切换筛选时保留底层图表与统计实例不被卸载。 */
export const ContentStage = styled.View`
  position: relative;
  flex: 1;
`

/** 覆盖在内容区上方的加载浮层，加载期间拦截底层触摸；加载圈纵向位置由当前可视区域计算。 */
export const LoadingOverlay = styled.View`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  align-items: center;
`
