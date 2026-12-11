/** 接触式检测共用的页内结果面板；采用 UI 线程弹簧进出场与跟手下拉关闭，只处理展示与交互。 */

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  BackHandler,
  Pressable,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'
import { useTheme } from 'styled-components/native'

import { AppText } from '@/shared/components/AppText'
import { LoadingIndicator } from '@/shared/components/LoadingIndicator'
import { SHEET_SPRING_CONFIG, UI_MOTION } from '@/shared/motion'

import {
  Backdrop,
  Collapse,
  Entry,
  EntrySlot,
  Overlay,
  Sheet,
  SheetBottomSkirt,
  SheetMotion,
  SheetScroll,
  resultSheetStyles,
} from './styles'

/** 顶部居中收起按钮突出于面板上沿 24dp，附加投影余量确保收起态完全离开屏幕底边。 */
const COLLAPSE_OVERHANG_DP = 32

/** 遮罩完全展开时的最大不透明度。 */
const BACKDROP_MAX_OPACITY = 0.34

/** 退场收起减速曲线，与全应用底部抽屉保持一致。 */
const SHEET_EXIT_EASING = Easing.bezier(0.32, 0.72, 0, 1)

/** 展示资格由本轮结果状态提供；面板只负责布局、动画与关闭入口。 */
interface MeasurementResultSheetProps {
  /** 本页可见且本轮面板已展开。 */
  expanded: boolean
  /** 失焦或后台立即停止不可见动画。 */
  active: boolean
  /** 兼容既有页面入参，当前面板统一自屏幕底边完整滑入滑出。 */
  panelTop?: number
  /** 沿用页面已有动态效果偏好。 */
  reducedMotion: boolean
  /** 收起当前结果，不离开检测。 */
  onClose(): void
  /** 方式提供的正文，面板不依赖具体结果或采集控制。 */
  children: ReactNode
  /** 方式提供的收起操作名称。 */
  collapseLabel: string
}

/** 入口绝对定位于原面板顶边，不增加状态或分页的排版高度。 */
export function MeasurementResultEntry({
  waiting,
  waitingLabel,
  availableLabel,
  onPress,
}: {
  /** 真实云端处理中不可操作，不以固定时长推进。 */
  waiting: boolean
  /** 等待与可用入口的方式文案。 */
  waitingLabel: string
  availableLabel: string
  /** 重新展开当前轮结果。 */
  onPress(): void
}) {
  const theme = useTheme()
  return (
    <EntrySlot pointerEvents="box-none">
      <Entry
        accessibilityRole="button"
        accessibilityState={{ disabled: waiting, busy: waiting }}
        disabled={waiting}
        onPress={onPress}
        style={theme.surfaceElevation.raised}
      >
        {waiting ? (
          <LoadingIndicator size={24} />
        ) : (
          <Svg
            width={24}
            height={24}
            viewBox="0 0 24 24"
            fill="none"
            stroke={theme.colors.brand.action}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            accessible={false}
          >
            <Path d="m6 14 6-6 6 6" />
          </Svg>
        )}
        <AppText variant="label" style={{ color: theme.colors.brand.action, fontWeight: '500' }}>
          {waiting ? waitingLabel : availableLabel}
        </AppText>
      </Entry>
    </EntrySlot>
  )
}

/** 根据剩余滑出距离与松手速度计算退场时长，让甩出关闭自然衔接手势惯性。 */
function resolveExitDuration(remaining: number, velocityY: number): number {
  'worklet'
  if (remaining <= 0) return UI_MOTION.sheetExitMinMs
  if (velocityY > 200) {
    const projectedMs = Math.round((remaining / velocityY) * 1000)
    return Math.max(UI_MOTION.sheetExitMinMs, Math.min(UI_MOTION.sheetExitMs, projectedMs))
  }
  return UI_MOTION.sheetExitMs
}

/** 根据正文真实高度自底边平滑展开；支持点击收起与跟手下拉关闭，正文超高时内部滚动。 */
export function MeasurementResultSheet({
  expanded,
  active,
  reducedMotion,
  onClose,
  collapseLabel,
  children,
}: MeasurementResultSheetProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const id = `result-sheet-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  const [retained, setRetained] = useState(false)
  const [exiting, setExiting] = useState(false)

  const maximumHeight = Math.max(1, height - insets.top - 80)

  const closedDistance = useSharedValue(0)
  const translateY = useSharedValue(0)
  const ready = useSharedValue(0)
  const dragging = useSharedValue(false)
  const dragStartY = useSharedValue(0)
  const scrollOffsetY = useSharedValue(0)
  const exitingShared = useSharedValue(false)
  const reducedMotionShared = useSharedValue(reducedMotion)

  const mountedRef = useRef(true)
  const activeRef = useRef(active)
  activeRef.current = active
  const expandedRef = useRef(expanded)
  expandedRef.current = expanded
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const measuredDistanceRef = useRef(0)
  const phaseRef = useRef<'waiting' | 'entering' | 'open' | 'exiting'>('waiting')
  const dismissedByGestureRef = useRef(false)
  const rafIdRef = useRef<number | null>(null)
  const generationRef = useRef(0)

  // 同步滞留态，确保展开首帧即挂载面板并完成真实高度测量。
  if (active && expanded && !retained) {
    setRetained(true)
    setExiting(false)
  }

  useEffect(() => {
    reducedMotionShared.value = reducedMotion
  }, [reducedMotion, reducedMotionShared])

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current != null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
  }, [])

  const handleEnterFinished = useCallback((generation: number) => {
    if (!mountedRef.current || generationRef.current !== generation) return
    if (activeRef.current && expandedRef.current) {
      phaseRef.current = 'open'
    }
  }, [])

  const finishExit = useCallback((generation: number) => {
    if (!mountedRef.current || generationRef.current !== generation) return
    if (expandedRef.current && activeRef.current) return
    measuredDistanceRef.current = 0
    phaseRef.current = 'waiting'
    dismissedByGestureRef.current = false
    scheduleOnUI(() => {
      'worklet'
      ready.value = 0
      translateY.value = 0
      scrollOffsetY.value = 0
      exitingShared.value = false
    })
    setExiting(false)
    setRetained(false)
  }, [exitingShared, ready, scrollOffsetY, translateY])

  const startEnter = useCallback(() => {
    if (!mountedRef.current || !activeRef.current || !expandedRef.current) return
    const targetDistance = measuredDistanceRef.current
    if (targetDistance <= 0) return

    if (reducedMotionRef.current) {
      cancelPendingFrame()
      phaseRef.current = 'open'
      setExiting(false)
      scheduleOnUI(() => {
        'worklet'
        cancelAnimation(translateY)
        closedDistance.value = targetDistance
        translateY.value = 0
        ready.value = 1
        exitingShared.value = false
      })
      return
    }

    if (phaseRef.current === 'entering' || phaseRef.current === 'open') return

    const generation = ++generationRef.current
    cancelPendingFrame()

    const launchEnter = () => {
      rafIdRef.current = null
      if (!mountedRef.current || !activeRef.current || !expandedRef.current) return
      if (generationRef.current !== generation) return
      const currentDistance = Math.max(1, measuredDistanceRef.current)
      const fromExisting = phaseRef.current === 'exiting'
      phaseRef.current = 'entering'
      setExiting(false)
      scheduleOnUI(() => {
        'worklet'
        cancelAnimation(translateY)
        closedDistance.value = currentDistance
        exitingShared.value = false
        if (!fromExisting) {
          translateY.value = currentDistance
        }
        ready.value = 1
        translateY.value = withSpring(0, SHEET_SPRING_CONFIG, (finished) => {
          if (finished) {
            scheduleOnRN(handleEnterFinished, generation)
          }
        })
      })
    }

    if (phaseRef.current === 'exiting') {
      launchEnter()
      return
    }

    // 首次测出正文真实高度后等待一帧，确保渐变层与投影布局稳定后再由底边升起。
    rafIdRef.current = requestAnimationFrame(launchEnter)
  }, [cancelPendingFrame, closedDistance, exitingShared, handleEnterFinished, ready, translateY])

  const handleGestureDismissStart = useCallback(() => {
    dismissedByGestureRef.current = true
    phaseRef.current = 'exiting'
    setExiting(true)
  }, [])

  const handleGestureDismissFinished = useCallback(() => {
    if (!mountedRef.current) return
    measuredDistanceRef.current = 0
    phaseRef.current = 'waiting'
    scheduleOnUI(() => {
      'worklet'
      ready.value = 0
      translateY.value = 0
      scrollOffsetY.value = 0
      exitingShared.value = false
    })
    setExiting(false)
    setRetained(false)
    onCloseRef.current()
  }, [exitingShared, ready, scrollOffsetY, translateY])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      generationRef.current += 1
      cancelPendingFrame()
      cancelAnimation(translateY)
    }
  }, [cancelPendingFrame, translateY])

  useEffect(() => {
    if (!active) {
      generationRef.current += 1
      cancelPendingFrame()
      measuredDistanceRef.current = 0
      phaseRef.current = 'waiting'
      dismissedByGestureRef.current = false
      setExiting(false)
      setRetained(false)
      scheduleOnUI(() => {
        'worklet'
        cancelAnimation(translateY)
        ready.value = 0
        translateY.value = 0
        closedDistance.value = 0
        scrollOffsetY.value = 0
        dragging.value = false
        exitingShared.value = false
      })
      return
    }

    if (expanded) {
      dismissedByGestureRef.current = false
      setExiting(false)
      if (measuredDistanceRef.current > 0) {
        startEnter()
      }
      return
    }

    if (!retained) return

    if (dismissedByGestureRef.current) {
      dismissedByGestureRef.current = false
      measuredDistanceRef.current = 0
      phaseRef.current = 'waiting'
      setExiting(false)
      setRetained(false)
      return
    }

    const generation = ++generationRef.current
    cancelPendingFrame()
    const targetDistance = Math.max(1, measuredDistanceRef.current)

    if (reducedMotion || phaseRef.current === 'waiting' || measuredDistanceRef.current <= 0) {
      finishExit(generation)
      return
    }

    phaseRef.current = 'exiting'
    setExiting(true)
    scheduleOnUI(() => {
      'worklet'
      exitingShared.value = true
      cancelAnimation(translateY)
      const remaining = Math.max(0, targetDistance - translateY.value)
      const duration = resolveExitDuration(remaining, 0)
      translateY.value = withTiming(
        targetDistance,
        { duration, easing: SHEET_EXIT_EASING },
        (finished) => {
          if (finished) {
            scheduleOnRN(finishExit, generation)
          }
        },
      )
    })
  }, [
    active,
    expanded,
    retained,
    reducedMotion,
    cancelPendingFrame,
    closedDistance,
    dragging,
    exitingShared,
    finishExit,
    ready,
    scrollOffsetY,
    startEnter,
    translateY,
  ])

  useEffect(() => {
    if (!active || !expanded) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose()
      return true
    })
    return () => subscription.remove()
  }, [active, expanded, onClose])

  const handleSurfaceLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = Math.ceil(event.nativeEvent.layout.height)
      if (nextHeight <= 0) return
      const nextDistance = nextHeight + COLLAPSE_OVERHANG_DP
      const wasMeasured = measuredDistanceRef.current > 0
      measuredDistanceRef.current = nextDistance
      closedDistance.value = nextDistance
      if (!wasMeasured && activeRef.current && expandedRef.current) {
        startEnter()
      }
    },
    [closedDistance, startEnter],
  )

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollOffsetY.value = Math.max(0, event.nativeEvent.contentOffset.y)
    },
    [scrollOffsetY],
  )

  const scrollNativeGesture = useMemo(() => Gesture.Native(), [])

  /** 顶部收起按钮拖动：支持轻微向上阻尼与向下跟手关闭。 */
  const handlePanGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-8, 8])
        .failOffsetX([-16, 16])
        .onStart(() => {
          'worklet'
          if (exitingShared.value || ready.value === 0) return
          cancelAnimation(translateY)
          dragging.value = true
          dragStartY.value = translateY.value
        })
        .onUpdate((event) => {
          'worklet'
          if (!dragging.value || exitingShared.value) return
          const raw = dragStartY.value + event.translationY
          if (raw < 0) {
            translateY.value = Math.max(
              -UI_MOTION.sheetOverscrollMaxDp,
              raw * UI_MOTION.sheetOverscrollDamping,
            )
          } else {
            translateY.value = raw
          }
        })
        .onEnd((event) => {
          'worklet'
          if (!dragging.value || exitingShared.value) return
          dragging.value = false
          const targetDistance = Math.max(1, closedDistance.value)
          const currentY = translateY.value
          const velocityY = event.velocityY
          const dismissThreshold = Math.min(
            targetDistance * UI_MOTION.sheetDismissRatio,
            UI_MOTION.sheetDismissDistanceDp,
          )
          const shouldDismiss =
            currentY >= dismissThreshold ||
            (velocityY >= UI_MOTION.sheetDismissVelocity && currentY > 12)

          if (shouldDismiss) {
            exitingShared.value = true
            scheduleOnRN(handleGestureDismissStart)
            if (reducedMotionShared.value) {
              translateY.value = targetDistance
              scheduleOnRN(handleGestureDismissFinished)
              return
            }
            const remaining = Math.max(0, targetDistance - currentY)
            const duration = resolveExitDuration(remaining, velocityY)
            translateY.value = withTiming(
              targetDistance,
              { duration, easing: SHEET_EXIT_EASING },
              (finished) => {
                if (finished) {
                  scheduleOnRN(handleGestureDismissFinished)
                }
              },
            )
            return
          }

          if (reducedMotionShared.value) {
            translateY.value = 0
            return
          }
          translateY.value = withSpring(0, {
            ...SHEET_SPRING_CONFIG,
            velocity: velocityY,
          })
        })
        .onFinalize((_event, success) => {
          'worklet'
          if (!success && dragging.value && !exitingShared.value) {
            dragging.value = false
            if (reducedMotionShared.value) {
              translateY.value = 0
            } else {
              translateY.value = withSpring(0, SHEET_SPRING_CONFIG)
            }
          }
        }),
    [
      closedDistance,
      dragStartY,
      dragging,
      exitingShared,
      handleGestureDismissFinished,
      handleGestureDismissStart,
      ready,
      reducedMotionShared,
      translateY,
    ],
  )

  /** 正文区协同下拉：仅当 ScrollView 处于顶部且向下拖动时接管面板下滑，不干扰正文滚动。 */
  const contentPanGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(10)
        .failOffsetX([-16, 16])
        .simultaneousWithExternalGesture(scrollNativeGesture)
        .onStart(() => {
          'worklet'
          if (exitingShared.value || ready.value === 0 || scrollOffsetY.value > 2) return
          cancelAnimation(translateY)
          dragging.value = true
          dragStartY.value = translateY.value
        })
        .onUpdate((event) => {
          'worklet'
          if (!dragging.value || exitingShared.value) return
          if (scrollOffsetY.value > 2) {
            dragging.value = false
            translateY.value = 0
            return
          }
          translateY.value = Math.max(0, dragStartY.value + event.translationY)
        })
        .onEnd((event) => {
          'worklet'
          if (!dragging.value || exitingShared.value) return
          dragging.value = false
          const targetDistance = Math.max(1, closedDistance.value)
          const currentY = translateY.value
          const velocityY = event.velocityY
          const dismissThreshold = Math.min(
            targetDistance * UI_MOTION.sheetDismissRatio,
            UI_MOTION.sheetDismissDistanceDp,
          )
          const shouldDismiss =
            currentY >= dismissThreshold ||
            (velocityY >= UI_MOTION.sheetDismissVelocity && currentY > 12)

          if (shouldDismiss) {
            exitingShared.value = true
            scheduleOnRN(handleGestureDismissStart)
            if (reducedMotionShared.value) {
              translateY.value = targetDistance
              scheduleOnRN(handleGestureDismissFinished)
              return
            }
            const remaining = Math.max(0, targetDistance - currentY)
            const duration = resolveExitDuration(remaining, velocityY)
            translateY.value = withTiming(
              targetDistance,
              { duration, easing: SHEET_EXIT_EASING },
              (finished) => {
                if (finished) {
                  scheduleOnRN(handleGestureDismissFinished)
                }
              },
            )
            return
          }

          if (reducedMotionShared.value) {
            translateY.value = 0
            return
          }
          translateY.value = withSpring(0, {
            ...SHEET_SPRING_CONFIG,
            velocity: velocityY,
          })
        })
        .onFinalize((_event, success) => {
          'worklet'
          if (!success && dragging.value && !exitingShared.value) {
            dragging.value = false
            if (reducedMotionShared.value) {
              translateY.value = 0
            } else {
              translateY.value = withSpring(0, SHEET_SPRING_CONFIG)
            }
          }
        }),
    [
      closedDistance,
      dragStartY,
      dragging,
      exitingShared,
      handleGestureDismissFinished,
      handleGestureDismissStart,
      ready,
      reducedMotionShared,
      scrollNativeGesture,
      scrollOffsetY,
      translateY,
    ],
  )

  const backdropAnimatedStyle = useAnimatedStyle(() => {
    const distance = closedDistance.value
    if (ready.value === 0 || distance <= 0) {
      return { opacity: 0 }
    }
    return {
      opacity: interpolate(
        translateY.value,
        [0, distance],
        [BACKDROP_MAX_OPACITY, 0],
        Extrapolation.CLAMP,
      ),
    }
  })

  const sheetAnimatedStyle = useAnimatedStyle(() => {
    if (ready.value === 0) {
      return { opacity: 0 }
    }
    return {
      opacity: 1,
      transform: [{ translateY: translateY.value }],
    }
  })

  if (!active || (!expanded && !retained)) return null

  const interactive = !exiting && expanded

  return (
    <Overlay accessibilityViewIsModal pointerEvents={interactive ? 'box-none' : 'none'}>
      <Backdrop
        pointerEvents="none"
        style={[{ backgroundColor: theme.colors.text.primary }, backdropAnimatedStyle]}
      >
        <View style={resultSheetStyles.fill} />
      </Backdrop>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={collapseLabel}
        onPress={interactive ? onClose : undefined}
        style={resultSheetStyles.fill}
      />
      <SheetMotion
        pointerEvents={interactive ? 'box-none' : 'none'}
        style={sheetAnimatedStyle}
      >
        <SheetBottomSkirt pointerEvents="none" />
        <Sheet
          onLayout={handleSurfaceLayout}
          style={[theme.surfaceElevation.overlay, { maxHeight: maximumHeight }]}
        >
          <View
            pointerEvents="none"
            style={[
              resultSheetStyles.gradientClip,
              { borderTopLeftRadius: theme.radius.lg, borderTopRightRadius: theme.radius.lg },
            ]}
          >
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id={id} x1="32%" y1="0%" x2="68%" y2="100%">
                  <Stop stopColor={theme.colors.brand.subtle} />
                  <Stop offset="0.7" stopColor={theme.colors.surface.default} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill={`url(#${id})`} />
            </Svg>
          </View>

          <GestureDetector gesture={contentPanGesture}>
            <View collapsable={false}>
              <GestureDetector gesture={scrollNativeGesture}>
                <SheetScroll
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                  onScroll={handleScroll}
                  scrollEventThrottle={16}
                  contentContainerStyle={{ paddingBottom: insets.bottom }}
                >
                  {children}
                </SheetScroll>
              </GestureDetector>
            </View>
          </GestureDetector>

          <GestureDetector gesture={handlePanGesture}>
            <Collapse
              accessibilityRole="button"
              accessibilityLabel={collapseLabel}
              onPress={interactive ? onClose : undefined}
              style={theme.surfaceElevation.raised}
            >
              <Svg
                width={24}
                height={24}
                viewBox="0 0 24 24"
                fill="none"
                stroke={theme.colors.text.secondary}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                accessible={false}
              >
                <Path d="m6 10 6 6 6-6" />
              </Svg>
            </Collapse>
          </GestureDetector>
        </Sheet>
      </SheetMotion>
    </Overlay>
  )
}
