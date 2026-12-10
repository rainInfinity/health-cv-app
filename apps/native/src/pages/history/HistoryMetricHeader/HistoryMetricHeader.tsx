/** 居中当前指标＋下拉弹层入口与两侧相邻指标快捷切换（连续轨道位移、缩放与变色动画）。 */

import { useEffect, useRef, useState } from 'react'
import { Animated, Easing } from 'react-native'
import { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import { ChevronRight } from '@/shared/graphics'
import { UI_MOTION, useReducedMotion } from '@/shared/motion'
import { HISTORY_METRICS, adjacentHistoryMetric } from '../historyModel'
import type { HistoryMetric } from '../historyModel'
import {
  HeaderRow,
  HitOverlay,
  MetricChevronSlot,
  MetricChoiceButton,
  MetricItemBody,
  MetricLabelActive,
  MetricLabelStack,
  MetricTrackItem,
  MetricTrackViewport,
  NeighbourButton,
} from './styles'

/** 侧翼非选中态相对选中态（20px）的缩放比（约 12.4px）。 */
const SIDE_METRIC_SCALE = 0.62
/** 相邻指标中心间距相对容器宽度的比例，兼顾五字指标与下拉箭头留白。 */
const TRACK_STEP_RATIO = 0.36
/** 尚未完成首次布局测量前的默认轨道步距。 */
const DEFAULT_TRACK_STEP = 116
/** 选中态向左微调距离，使“标题＋下拉箭头”整体视觉居中。 */
const ACTIVE_OPTICAL_SHIFT_X = -8

/** 顶部指标切换栏属性。 */
export interface HistoryMetricHeaderProps {
  /** 当前已提交的指标。 */
  metric: HistoryMetric
  /** 五项指标的展示名称映射。 */
  names: Record<HistoryMetric, string>
  /** 中央指标选择按钮的无障碍名称。 */
  chooseMetricLabel: string
  /** 底部指标选择弹层当前是否展开。 */
  expanded: boolean
  /** 点击中央按钮打开指标选择弹层。 */
  onOpenSheet: () => void
  /** 点击左右相邻指标立即切换。 */
  onSelectMetric: (metric: HistoryMetric) => void
  /** 历史记录页使用更紧凑的底部间距。 */
  compact?: boolean
  /** 外部静默落位令牌（如首页卡片跨 Tab 直达时递增），变化时跳过动画直接定位。 */
  snapToken?: number
}

/** 复用趋势页与历史记录页一致的指标切换交互，不持有弹层状态。 */
export function HistoryMetricHeader({
  metric,
  names,
  chooseMetricLabel,
  expanded,
  onOpenSheet,
  onSelectMetric,
  compact = false,
  snapToken = 0,
}: HistoryMetricHeaderProps) {
  const theme = useTheme()
  const reducedMotion = useReducedMotion()
  const targetIndex = Math.max(0, HISTORY_METRICS.indexOf(metric))
  const previousMetric = adjacentHistoryMetric(metric, -1)
  const nextMetric = adjacentHistoryMetric(metric, 1)

  const [trackWidth, setTrackWidth] = useState(0)
  const step = trackWidth > 0 ? Math.round(trackWidth * TRACK_STEP_RATIO) : DEFAULT_TRACK_STEP

  const position = useRef(new Animated.Value(targetIndex)).current
  const currentPosRef = useRef(targetIndex)
  const lastTargetRef = useRef(targetIndex)
  const departingIndexRef = useRef(targetIndex)
  const lastSnapTokenRef = useRef(snapToken)

  if (lastTargetRef.current !== targetIndex) {
    departingIndexRef.current = lastTargetRef.current
    lastTargetRef.current = targetIndex
  }

  useEffect(() => {
    const id = position.addListener(({ value }) => {
      currentPosRef.current = value
    })
    return () => {
      position.removeListener(id)
    }
  }, [position])

  useEffect(() => {
    const shouldSnap = snapToken !== lastSnapTokenRef.current
    lastSnapTokenRef.current = snapToken

    const distance = Math.abs(targetIndex - currentPosRef.current)
    if (distance < 0.001) {
      position.setValue(targetIndex)
      currentPosRef.current = targetIndex
      return
    }

    if (reducedMotion || shouldSnap) {
      position.stopAnimation()
      position.setValue(targetIndex)
      currentPosRef.current = targetIndex
      return
    }

    const steps = Math.max(1, Math.round(distance))
    const isMultiStep = steps >= 2
    const duration = isMultiStep
      ? Math.min(
          UI_MOTION.metricJumpMaxMs,
          UI_MOTION.metricStepMs + (steps - 1) * UI_MOTION.metricJumpPerStepMs,
        )
      : UI_MOTION.metricStepMs
    const easing = isMultiStep
      ? Easing.bezier(0.32, 0.72, 0, 1)
      : Easing.out(Easing.cubic)

    const animation = Animated.timing(position, {
      toValue: targetIndex,
      duration,
      easing,
      useNativeDriver: true,
    })
    animation.start()
    return () => {
      animation.stop()
    }
  }, [targetIndex, snapToken, reducedMotion, position])

  const lastMetricIndex = HISTORY_METRICS.length - 1
  const textBaseStyle = {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600' as const,
    textAlign: 'center' as const,
  }

  return (
    <HeaderRow
      $compact={compact}
      onLayout={(event) => {
        const nextWidth = Math.round(event.nativeEvent.layout.width)
        if (nextWidth > 0 && nextWidth !== trackWidth) {
          setTrackWidth(nextWidth)
        }
      }}
    >
      <MetricTrackViewport
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {HISTORY_METRICS.map((itemMetric, index) => {
          const translateX = position.interpolate({
            inputRange: [0, lastMetricIndex],
            outputRange: [index * step, (index - lastMetricIndex) * step],
          })
          const opticalShiftX = position.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [0, ACTIVE_OPTICAL_SHIFT_X, 0],
            extrapolate: 'clamp',
          })
          const scale = position.interpolate({
            inputRange: [index - 1, index, index + 1],
            outputRange: [SIDE_METRIC_SCALE, 1, SIDE_METRIC_SCALE],
            extrapolate: 'clamp',
          })
          const itemOpacity = position.interpolate({
            inputRange: [index - 1.65, index - 1, index + 1, index + 1.65],
            outputRange: [0, 1, 1, 0],
            extrapolate: 'clamp',
          })
          const activeOpacity = position.interpolate({
            inputRange: [index - 0.72, index, index + 0.72],
            outputRange: [0, 1, 0],
            extrapolate: 'clamp',
          })
          const inactiveOpacity = position.interpolate({
            inputRange: [index - 0.72, index, index + 0.72],
            outputRange: [1, 0, 1],
            extrapolate: 'clamp',
          })
          const showChevron = index === targetIndex || index === departingIndexRef.current
          const chevronOpacity = showChevron
            ? position.interpolate({
                inputRange: [index - 0.35, index, index + 0.35],
                outputRange: [0, 1, 0],
                extrapolate: 'clamp',
              })
            : 0

          return (
            <MetricTrackItem
              key={itemMetric}
              style={{
                opacity: itemOpacity,
                transform: [{ translateX }],
              }}
            >
              <MetricItemBody
                style={{
                  transform: [{ translateX: opticalShiftX }, { scale }],
                }}
              >
                <MetricLabelStack>
                  <Animated.View style={{ opacity: inactiveOpacity }}>
                    <AppText numberOfLines={1} style={[textBaseStyle, { color: theme.colors.text.secondary }]}>
                      {names[itemMetric]}
                    </AppText>
                  </Animated.View>
                  <MetricLabelActive style={{ opacity: activeOpacity }}>
                    <AppText numberOfLines={1} style={[textBaseStyle, { color: theme.colors.brand.action }]}>
                      {names[itemMetric]}
                    </AppText>
                  </MetricLabelActive>
                </MetricLabelStack>
                {showChevron && (
                  <MetricChevronSlot style={{ opacity: chevronOpacity }}>
                    <ChevronRight
                      size={16}
                      color={theme.colors.brand.action}
                      style={{ transform: [{ rotate: '90deg' }] }}
                    />
                  </MetricChevronSlot>
                )}
              </MetricItemBody>
            </MetricTrackItem>
          )
        })}
      </MetricTrackViewport>

      <HitOverlay>
        <NeighbourButton
          disabled={previousMetric === null}
          accessibilityRole="button"
          accessibilityLabel={previousMetric ? names[previousMetric] : undefined}
          onPress={() => previousMetric && onSelectMetric(previousMetric)}
        />
        <MetricChoiceButton
          onPress={onOpenSheet}
          accessibilityRole="button"
          accessibilityLabel={`${chooseMetricLabel}，${names[metric]}`}
          accessibilityState={{ expanded }}
        />
        <NeighbourButton
          disabled={nextMetric === null}
          accessibilityRole="button"
          accessibilityLabel={nextMetric ? names[nextMetric] : undefined}
          onPress={() => nextMetric && onSelectMetric(nextMetric)}
        />
      </HitOverlay>
    </HeaderRow>
  )
}
