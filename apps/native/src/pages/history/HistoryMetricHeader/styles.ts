/** 指标切换栏布局：底层连续水平轨道叠加左／中／右透明点击热区。 */
import { StyleSheet } from 'react-native'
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

/** 灰色底稿确定自然文本宽度，深青高亮层绝对叠放实现原生驱动变色。 */
export const MetricLabelStack = styled.View`
  position: relative;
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

/** Reanimated 动画层固定布局样式，直接传给 Reanimated Animated.View 避免多层包装。 */
export const metricTrackStyles = StyleSheet.create({
  trackItem: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  labelActive: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronSlot: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
