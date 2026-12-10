/** 指标切换栏布局：底层连续水平轨道叠加左／中／右透明点击热区。 */
import { Animated } from 'react-native'
import styled from 'styled-components/native'

export const HeaderRow = styled.View<{ $compact?: boolean }>`
  position: relative;
  height: 48px;
  justify-content: center;
  margin-bottom: ${({ $compact }) => ($compact ? 10 : 16)}px;
`

/** 裁切溢出项的视觉轨道层，纯展示不截获点击。 */
export const MetricTrackViewport = styled.View`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  overflow: hidden;
`

/** 单个指标的绝对居中容器，由 translateX 相对轨道中心定位。 */
export const MetricTrackItem = styled(Animated.View)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  align-items: center;
  justify-content: center;
`

/** 包裹双层标题与下拉箭头的缩放层，对称留出右侧箭头空间避免 Android 动画层裁切。 */
export const MetricItemBody = styled(Animated.View)`
  position: relative;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  padding-horizontal: 20px;
`

/** 灰色底稿确定自然文本宽度，深青高亮层绝对叠放实现原生驱动变色。 */
export const MetricLabelStack = styled.View`
  position: relative;
  align-items: center;
  justify-content: center;
`

export const MetricLabelActive = styled(Animated.View)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  align-items: center;
  justify-content: center;
`

/** 下拉箭头位于 MetricItemBody 右侧内边距内，避免非选中态改变文字居中基准且不被硬件层裁切。 */
export const MetricChevronSlot = styled(Animated.View)`
  position: absolute;
  right: 0px;
  top: 0;
  bottom: 0;
  width: 16px;
  align-items: center;
  justify-content: center;
`

/** 覆盖在视觉轨道之上的三段透明交互层，保持既有点按热区与无障碍语义。 */
export const HitOverlay = styled.View`
  flex: 1;
  flex-direction: row;
  align-items: center;
  gap: 8px;
`

export const NeighbourButton = styled.Pressable`
  flex: 1;
  min-width: 0;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
`

export const MetricChoiceButton = styled.Pressable`
  width: 148px;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
`
