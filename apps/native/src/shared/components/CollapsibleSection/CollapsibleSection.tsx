/** 提供基于 Reanimated 4 UI 线程驱动的平滑高度展开、收起与内容高度自适应折叠容器。 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { UI_MOTION, useReducedMotion } from '@/shared/motion'

import { collapsibleStyles } from './styles'

/** 与页面转场一致的减速缓动曲线：轻快启动、柔和落位。 */
const COLLAPSIBLE_EASING = Easing.bezier(0.22, 1, 0.36, 1)

/** 共享平滑折叠容器属性。 */
export interface CollapsibleSectionProps {
  /** 目标展开状态；由 true 切为 false 时滞留渲染至收起动画结束后卸载。 */
  expanded: boolean
  /** 外部已感知的减少动态效果偏好；省略时自动监听系统设置。 */
  reducedMotion?: boolean
  /** 外层裁切容器附加样式（如顶部分隔线或外边距）。 */
  style?: StyleProp<ViewStyle>
  /** 收起动画结束并卸载内容后的可选通知。 */
  onCollapsed?: () => void
  /** 需要平滑展开与收起的内容节点。 */
  children: ReactNode
}

/** 在 UI 线程驱动高度与透明度过渡，使下方表单或列表随展开与收起平滑推移。 */
export function CollapsibleSection({
  expanded,
  reducedMotion: reducedMotionProp,
  style,
  onCollapsed,
  children,
}: CollapsibleSectionProps) {
  const reducedMotion = useReducedMotion(reducedMotionProp)
  const [retained, setRetained] = useState(expanded)
  const [exiting, setExiting] = useState(false)

  const animatedHeight = useSharedValue(0)
  const progress = useSharedValue(reducedMotion && expanded ? 1 : 0)

  const mountedRef = useRef(true)
  const expandedRef = useRef(expanded)
  expandedRef.current = expanded
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion
  const onCollapsedRef = useRef(onCollapsed)
  onCollapsedRef.current = onCollapsed

  const measuredHeightRef = useRef(0)
  const phaseRef = useRef<'waiting' | 'entering' | 'open' | 'exiting'>(
    expanded ? 'waiting' : 'exiting',
  )
  const generationRef = useRef(0)

  // 同步滞留挂载态，确保由收起转为展开的首帧即可挂载并测量内容高度。
  if (expanded && !retained) {
    setRetained(true)
    setExiting(false)
  }

  const finishCollapse = useCallback((generation: number) => {
    if (!mountedRef.current || generationRef.current !== generation || expandedRef.current) return
    measuredHeightRef.current = 0
    phaseRef.current = 'waiting'
    setExiting(false)
    setRetained(false)
    onCollapsedRef.current?.()
  }, [])

  const markOpen = useCallback((generation: number) => {
    if (!mountedRef.current || generationRef.current !== generation || !expandedRef.current) return
    phaseRef.current = 'open'
  }, [])

  const animateToHeight = useCallback(
    (targetHeight: number, duration: number, generation: number) => {
      cancelAnimation(animatedHeight)
      cancelAnimation(progress)
      if (reducedMotionRef.current || duration <= 0) {
        animatedHeight.value = targetHeight
        progress.value = 1
        phaseRef.current = 'open'
        return
      }
      phaseRef.current = 'entering'
      setExiting(false)
      animatedHeight.value = withTiming(
        targetHeight,
        { duration, easing: COLLAPSIBLE_EASING },
        (finished) => {
          if (finished) {
            scheduleOnRN(markOpen, generation)
          }
        },
      )
      progress.value = withTiming(1, { duration, easing: COLLAPSIBLE_EASING })
    },
    [animatedHeight, markOpen, progress],
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      generationRef.current += 1
      cancelAnimation(animatedHeight)
      cancelAnimation(progress)
    }
  }, [animatedHeight, progress])

  useEffect(() => {
    if (expanded) {
      setExiting(false)
      if (measuredHeightRef.current > 0) {
        const generation = ++generationRef.current
        animateToHeight(measuredHeightRef.current, UI_MOTION.collapsibleEnterMs, generation)
      } else {
        phaseRef.current = 'waiting'
        if (!reducedMotion) {
          progress.value = 0
        }
      }
      return
    }

    if (!retained) return

    const generation = ++generationRef.current
    cancelAnimation(animatedHeight)
    cancelAnimation(progress)

    if (reducedMotion || measuredHeightRef.current <= 0 || phaseRef.current === 'waiting') {
      animatedHeight.value = 0
      progress.value = 0
      finishCollapse(generation)
      return
    }

    phaseRef.current = 'exiting'
    setExiting(true)
    animatedHeight.value = withTiming(
      0,
      { duration: UI_MOTION.collapsibleExitMs, easing: COLLAPSIBLE_EASING },
      (finished) => {
        if (finished) {
          scheduleOnRN(finishCollapse, generation)
        }
      },
    )
    progress.value = withTiming(0, {
      duration: UI_MOTION.collapsibleExitMs,
      easing: COLLAPSIBLE_EASING,
    })
  }, [expanded, retained, reducedMotion, animatedHeight, progress, animateToHeight, finishCollapse])

  const handleContentLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = Math.ceil(event.nativeEvent.layout.height)
      if (nextHeight <= 0 || !expandedRef.current) return
      const previousHeight = measuredHeightRef.current
      measuredHeightRef.current = nextHeight

      if (phaseRef.current === 'waiting') {
        const generation = ++generationRef.current
        animateToHeight(nextHeight, UI_MOTION.collapsibleEnterMs, generation)
        return
      }

      if (Math.abs(nextHeight - previousHeight) < 1) return

      const generation = ++generationRef.current
      animateToHeight(
        nextHeight,
        phaseRef.current === 'open' ? UI_MOTION.collapsibleResizeMs : UI_MOTION.collapsibleEnterMs,
        generation,
      )
    },
    [animateToHeight],
  )

  const clipAnimatedStyle = useAnimatedStyle(() => ({
    height: animatedHeight.value,
  }))

  const contentAnimatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * -6 }],
  }))

  if (!retained && !expanded) return null

  return (
    <Animated.View
      style={[collapsibleStyles.clipContainer, style, clipAnimatedStyle]}
      pointerEvents={exiting ? 'none' : 'auto'}
    >
      <Animated.View
        style={[collapsibleStyles.measureLayer, contentAnimatedStyle]}
        onLayout={handleContentLayout}
      >
        {children}
      </Animated.View>
    </Animated.View>
  )
}
