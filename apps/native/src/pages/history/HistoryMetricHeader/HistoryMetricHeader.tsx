/** 居中当前指标＋下拉弹层入口与两侧相邻指标快捷切换（Reanimated 4 连续轨道与横向跟手滑动）。 */

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import { ChevronRight } from '@/shared/graphics'
import { UI_MOTION, useReducedMotion } from '@/shared/motion'
import { HISTORY_METRICS, adjacentHistoryMetric } from '../historyModel'
import type { HistoryMetric } from '../historyModel'
import {
  HeaderRow,
  HitOverlay,
  MetricChoiceButton,
  MetricLabelStack,
  MetricTrackViewport,
  NeighbourButton,
  metricTrackStyles,
} from './styles'

/** 侧翼非选中态相对选中态（20px）的缩放比（约 12.4px）。 */
const SIDE_METRIC_SCALE = 0.62
/** 相邻指标中心间距相对容器宽度的比例，兼顾五字指标与下拉箭头留白。 */
const TRACK_STEP_RATIO = 0.36
/** 尚未完成首次布局测量前的默认轨道步距。 */
const DEFAULT_TRACK_STEP = 116
/** 选中态向左微调距离，使“标题＋下拉箭头”整体视觉居中。 */
const ACTIVE_OPTICAL_SHIFT_X = -8
/** 首尾越界拖拽阻尼系数与最大可拉出步数。 */
const EDGE_OVERSCROLL_DAMPING = 0.25
const EDGE_OVERSCROLL_MAX = 0.35
/** 单格拖动提交阈值（步数）与轻甩切换速度阈值（步/秒）。 */
const SWIPE_COMMIT_STEP = 0.25
const SWIPE_FLICK_STEPS_PER_SEC = 2.2
/** 轨道最大合法索引。 */
const LAST_METRIC_INDEX = HISTORY_METRICS.length - 1

const SINGLE_STEP_EASING = Easing.out(Easing.cubic)
const MULTI_STEP_EASING = Easing.bezier(0.32, 0.72, 0, 1)

const METRIC_TEXT_BASE_STYLE = {
  fontSize: 20,
  lineHeight: 28,
  fontWeight: '600' as const,
  textAlign: 'center' as const,
}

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
  /** 点击或横向滑动切换指标后提交新指标。 */
  onSelectMetric: (metric: HistoryMetric) => void
  /** 历史记录页使用更紧凑的底部间距。 */
  compact?: boolean
  /** 外部静默落位令牌（如首页卡片跨 Tab 直达时递增），变化时跳过动画直接定位。 */
  snapToken?: number
}

/** 单个轨道指标项属性。 */
interface MetricTrackItemViewProps {
  index: number
  label: string
  position: SharedValue<number>
  step: SharedValue<number>
  dragging: SharedValue<boolean>
  targetIndex: SharedValue<number>
  departingIndex: SharedValue<number>
  activeColor: string
  inactiveColor: string
}

/** 根据共享进度在 UI 线程连续驱动单个指标的水平位移、缩放、双层变色与下拉箭头显隐。 */
function MetricTrackItemView({
  index,
  label,
  position,
  step,
  dragging,
  targetIndex,
  departingIndex,
  activeColor,
  inactiveColor,
}: MetricTrackItemViewProps) {
  const itemStyle = useAnimatedStyle(() => {
    const pos = position.value
    const translateX = (index - pos) * step.value
    const opacity = interpolate(
      pos,
      [index - 1.65, index - 1, index + 1, index + 1.65],
      [0, 1, 1, 0],
      Extrapolation.CLAMP,
    )
    return {
      opacity,
      transform: [{ translateX }],
    }
  })

  const bodyStyle = useAnimatedStyle(() => {
    const pos = position.value
    const opticalShiftX = interpolate(
      pos,
      [index - 1, index, index + 1],
      [0, ACTIVE_OPTICAL_SHIFT_X, 0],
      Extrapolation.CLAMP,
    )
    const scale = interpolate(
      pos,
      [index - 1, index, index + 1],
      [SIDE_METRIC_SCALE, 1, SIDE_METRIC_SCALE],
      Extrapolation.CLAMP,
    )
    return {
      transform: [{ translateX: opticalShiftX }, { scale }],
    }
  })

  const inactiveLabelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      position.value,
      [index - 0.72, index, index + 0.72],
      [1, 0, 1],
      Extrapolation.CLAMP,
    ),
  }))

  const activeLabelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      position.value,
      [index - 0.72, index, index + 0.72],
      [0, 1, 0],
      Extrapolation.CLAMP,
    ),
  }))

  const chevronStyle = useAnimatedStyle(() => {
    // 跨多项点击／下拉跳转飞掠中间项时不闪烁箭头；跟手拖动经过中心时允许自然浮现。
    const allowed =
      dragging.value || index === targetIndex.value || index === departingIndex.value
    if (!allowed) {
      return { opacity: 0 }
    }
    return {
      opacity: interpolate(
        position.value,
        [index - 0.35, index, index + 0.35],
        [0, 1, 0],
        Extrapolation.CLAMP,
      ),
    }
  })

  return (
    <Animated.View style={[metricTrackStyles.trackItem, itemStyle]}>
      <Animated.View style={[metricTrackStyles.itemBody, bodyStyle]}>
        <MetricLabelStack>
          <Animated.View style={inactiveLabelStyle}>
            <AppText numberOfLines={1} style={[METRIC_TEXT_BASE_STYLE, { color: inactiveColor }]}>
              {label}
            </AppText>
          </Animated.View>
          <Animated.View style={[metricTrackStyles.labelActive, activeLabelStyle]}>
            <AppText numberOfLines={1} style={[METRIC_TEXT_BASE_STYLE, { color: activeColor }]}>
              {label}
            </AppText>
          </Animated.View>
        </MetricLabelStack>
        <Animated.View style={[metricTrackStyles.chevronSlot, chevronStyle]}>
          <ChevronRight
            size={16}
            color={activeColor}
            style={{ transform: [{ rotate: '90deg' }] }}
          />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  )
}

/** 复用趋势页与历史记录页一致的指标切换交互，支持左右跟手滑动、相邻点击与弹层跳转。 */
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

  const position = useSharedValue(targetIndex)
  const stepShared = useSharedValue(DEFAULT_TRACK_STEP)
  const dragging = useSharedValue(false)
  const dragStartPos = useSharedValue(targetIndex)
  const targetIndexShared = useSharedValue(targetIndex)
  const departingIndexShared = useSharedValue(targetIndex)
  const reducedMotionShared = useSharedValue(reducedMotion)

  const lastTargetRef = useRef(targetIndex)
  const lastSnapTokenRef = useRef(snapToken)
  const gestureTargetIndexRef = useRef<number | null>(null)
  const onSelectMetricRef = useRef(onSelectMetric)
  onSelectMetricRef.current = onSelectMetric

  const commitMetricByIndex = useCallback((index: number) => {
    const nextMetricValue = HISTORY_METRICS[index]
    if (!nextMetricValue) return
    gestureTargetIndexRef.current = index
    onSelectMetricRef.current(nextMetricValue)
  }, [])

  useEffect(() => {
    reducedMotionShared.value = reducedMotion
  }, [reducedMotion, reducedMotionShared])

  useEffect(() => {
    if (lastTargetRef.current !== targetIndex) {
      departingIndexShared.value = lastTargetRef.current
      lastTargetRef.current = targetIndex
    }
    targetIndexShared.value = targetIndex

    const shouldSnap = snapToken !== lastSnapTokenRef.current
    lastSnapTokenRef.current = snapToken

    if (gestureTargetIndexRef.current === targetIndex && !shouldSnap) {
      gestureTargetIndexRef.current = null
      return
    }
    gestureTargetIndexRef.current = null

    if (reducedMotion || shouldSnap) {
      cancelAnimation(position)
      position.value = targetIndex
      return
    }

    const distance = Math.abs(targetIndex - position.value)
    if (distance < 0.001) {
      position.value = targetIndex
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

    position.value = withTiming(targetIndex, {
      duration,
      easing: isMultiStep ? MULTI_STEP_EASING : SINGLE_STEP_EASING,
    })
  }, [targetIndex, snapToken, reducedMotion, position, departingIndexShared, targetIndexShared])

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-12, 12])
        .failOffsetY([-10, 10])
        .onStart(() => {
          'worklet'
          cancelAnimation(position)
          dragging.value = true
          dragStartPos.value = position.value
        })
        .onUpdate((event) => {
          'worklet'
          const currentStep = Math.max(1, stepShared.value)
          const raw = dragStartPos.value - event.translationX / currentStep
          let nextPos = raw
          if (raw < 0) {
            nextPos = Math.max(-EDGE_OVERSCROLL_MAX, raw * EDGE_OVERSCROLL_DAMPING)
          } else if (raw > LAST_METRIC_INDEX) {
            nextPos = Math.min(
              LAST_METRIC_INDEX + EDGE_OVERSCROLL_MAX,
              LAST_METRIC_INDEX + (raw - LAST_METRIC_INDEX) * EDGE_OVERSCROLL_DAMPING,
            )
          }
          position.value = nextPos
        })
        .onEnd((event) => {
          'worklet'
          const currentStep = Math.max(1, stepShared.value)
          const deltaPos = -event.translationX / currentStep
          const velocityStepsPerSec = -event.velocityX / currentStep
          const currentTarget = targetIndexShared.value
          let nextIndex: number

          if (Math.abs(deltaPos) >= 0.75) {
            const projected = dragStartPos.value + deltaPos + velocityStepsPerSec * 0.12
            nextIndex = Math.round(projected)
          } else if (deltaPos >= SWIPE_COMMIT_STEP || velocityStepsPerSec >= SWIPE_FLICK_STEPS_PER_SEC) {
            nextIndex = currentTarget + 1
          } else if (deltaPos <= -SWIPE_COMMIT_STEP || velocityStepsPerSec <= -SWIPE_FLICK_STEPS_PER_SEC) {
            nextIndex = currentTarget - 1
          } else {
            nextIndex = currentTarget
          }

          nextIndex = Math.max(0, Math.min(LAST_METRIC_INDEX, nextIndex))
          dragging.value = false

          const distance = Math.abs(nextIndex - position.value)
          if (reducedMotionShared.value || distance < 0.001) {
            position.value = nextIndex
          } else {
            const steps = Math.max(1, Math.round(distance))
            const isMultiStep = steps >= 2
            const duration = isMultiStep
              ? Math.min(
                  UI_MOTION.metricJumpMaxMs,
                  UI_MOTION.metricStepMs + (steps - 1) * UI_MOTION.metricJumpPerStepMs,
                )
              : UI_MOTION.metricStepMs
            position.value = withTiming(nextIndex, {
              duration,
              easing: isMultiStep ? MULTI_STEP_EASING : SINGLE_STEP_EASING,
            })
          }

          if (nextIndex !== currentTarget) {
            departingIndexShared.value = currentTarget
            scheduleOnRN(commitMetricByIndex, nextIndex)
          }
        })
        .onFinalize((_event, success) => {
          'worklet'
          if (!success && dragging.value) {
            dragging.value = false
            const fallbackTarget = targetIndexShared.value
            if (reducedMotionShared.value) {
              position.value = fallbackTarget
            } else {
              position.value = withTiming(fallbackTarget, {
                duration: UI_MOTION.metricStepMs,
                easing: SINGLE_STEP_EASING,
              })
            }
          }
        }),
    [
      commitMetricByIndex,
      departingIndexShared,
      dragStartPos,
      dragging,
      position,
      reducedMotionShared,
      stepShared,
      targetIndexShared,
    ],
  )

  return (
    <GestureDetector gesture={panGesture}>
      <HeaderRow
        $compact={compact}
        onLayout={(event) => {
          const nextWidth = Math.round(event.nativeEvent.layout.width)
          if (nextWidth > 0) {
            stepShared.value = Math.round(nextWidth * TRACK_STEP_RATIO)
          }
        }}
      >
        <MetricTrackViewport
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {HISTORY_METRICS.map((itemMetric, index) => (
            <MetricTrackItemView
              key={itemMetric}
              index={index}
              label={names[itemMetric]}
              position={position}
              step={stepShared}
              dragging={dragging}
              targetIndex={targetIndexShared}
              departingIndex={departingIndexShared}
              activeColor={theme.colors.brand.action}
              inactiveColor={theme.colors.text.secondary}
            />
          ))}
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
    </GestureDetector>
  )
}
