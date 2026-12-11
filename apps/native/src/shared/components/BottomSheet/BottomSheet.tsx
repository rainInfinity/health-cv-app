/** 提供全应用基于 Modal 的底部抽屉共用壳：UI 线程弹簧进场、跟手下拉关闭与防 Android Fabric 首帧跳变。 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  Modal,
  Pressable,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
  type GestureType,
} from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'

import { SHEET_SPRING_CONFIG, UI_MOTION, useReducedMotion } from '@/shared/motion'

import {
  SheetBackdrop,
  SheetBottomSkirt,
  SheetMotion,
  SheetRoot,
  SheetSurface,
  sheetStyles,
} from './styles'

/** 底部抽屉退场减速曲线：起手无迟滞，快速顺滑滑离底边。 */
const SHEET_EXIT_EASING = Easing.bezier(0.32, 0.72, 0, 1)

/** 向下透传当前会话的下拉手势与受控关闭触发器，供头部拖拽区及内部按钮复用。 */
interface BottomSheetContextValue {
  panGesture: GestureType
  dismiss: (afterClose?: () => void) => void
  isClosing: () => boolean
}

const BottomSheetContext = createContext<BottomSheetContextValue | null>(null)

/** 共享底部抽屉壳属性。 */
export interface BottomSheetProps {
  /** 目标可见状态；由 true 切为 false 时默认滞留至退场动画结束再卸载。 */
  visible: boolean
  /** 点击遮罩、系统返回键或下拉关闭完成后的回调。 */
  onRequestClose: () => void
  /** 为 true 时在隐藏瞬间立即卸载，不播放退场动画。 */
  immediateHide?: boolean
  /** 外部已感知的减少动态效果偏好；省略时自动监听系统设置。 */
  reducedMotion?: boolean
  /** 显式禁用内容区交互。 */
  disableInteraction?: boolean
  /** 为 true 时整张面板均响应向下拖拽关闭，适用于无纵向滚动的抽屉。 */
  dragEntireSurface?: boolean
  /** 面板表面附加样式（如固定高度或底部安全区内边距）。 */
  surfaceStyle?: StyleProp<ViewStyle>
  /** 退场完成并卸载后的可选通知。 */
  onExited?: () => void
  /** 抽屉内容节点。 */
  children: ReactNode
}

/** 底部抽屉拖拽热区属性；用于在包含纵向滚动列表的抽屉中指定头部等可下拉区域。 */
export interface BottomSheetDragAreaProps {
  /** 可拖拽关闭的子节点。 */
  children: ReactNode
  /** 外层包裹视图附加样式。 */
  style?: StyleProp<ViewStyle>
}

/** 获取当前底部抽屉会话的受控关闭触发器（先播完下滑动画再执行提交或取消回调）。 */
export function useBottomSheetControls(): {
  dismiss: (afterClose?: () => void) => void
  isClosing: () => boolean
} {
  const context = useContext(BottomSheetContext)
  if (!context) {
    return {
      dismiss: (afterClose) => afterClose?.(),
      isClosing: () => false,
    }
  }
  return {
    dismiss: context.dismiss,
    isClosing: context.isClosing,
  }
}

/** 将头部栏或非滚动区域绑定到当前底部抽屉的下拉关闭手势。 */
export function BottomSheetDragArea({ children, style }: BottomSheetDragAreaProps) {
  const context = useContext(BottomSheetContext)
  if (!context) {
    return <View style={style}>{children}</View>
  }
  return (
    <GestureDetector gesture={context.panGesture}>
      <View style={style} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  )
}

/** 单次打开会话的内层组件属性。 */
interface BottomSheetSessionProps {
  visible: boolean
  immediateHide: boolean
  reducedMotion: boolean
  disableInteraction: boolean
  dragEntireSurface: boolean
  surfaceStyle?: StyleProp<ViewStyle>
  onRequestClose: () => void
  onSessionClosed: () => void
  children: ReactNode
}

/** 根据剩余滑出距离与松手速度计算退场时长，让甩出关闭自然衔接手指惯性。 */
function resolveExitDuration(remaining: number, velocityY: number): number {
  'worklet'
  if (remaining <= 0) return UI_MOTION.sheetExitMinMs
  if (velocityY > 200) {
    const projectedMs = Math.round((remaining / velocityY) * 1000)
    return Math.max(UI_MOTION.sheetExitMinMs, Math.min(UI_MOTION.sheetExitMs, projectedMs))
  }
  return UI_MOTION.sheetExitMs
}

/** 单次底部抽屉会话的独立渲染、手势与动画控制；每次新开全新挂载，彻底避免跨 Modal 状态残留。 */
function BottomSheetSession({
  visible,
  immediateHide,
  reducedMotion,
  disableInteraction,
  dragEntireSurface,
  surfaceStyle,
  onRequestClose,
  onSessionClosed,
  children,
}: BottomSheetSessionProps) {
  const [exiting, setExiting] = useState(false)

  const sheetHeight = useSharedValue(0)
  const translateY = useSharedValue(0)
  const ready = useSharedValue(0)
  const dragging = useSharedValue(false)
  const dragStartY = useSharedValue(0)
  const exitingShared = useSharedValue(false)
  const reducedMotionShared = useSharedValue(reducedMotion)

  const mountedRef = useRef(true)
  const visibleRef = useRef(visible)
  visibleRef.current = visible
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion
  const onRequestCloseRef = useRef(onRequestClose)
  onRequestCloseRef.current = onRequestClose
  const onSessionClosedRef = useRef(onSessionClosed)
  onSessionClosedRef.current = onSessionClosed

  const shownRef = useRef(false)
  const measuredHeightRef = useRef(0)
  const phaseRef = useRef<'waiting' | 'entering' | 'open' | 'exiting'>('waiting')
  const closingRef = useRef(false)
  const internalDismissDoneRef = useRef(false)
  const pendingActionRef = useRef<(() => void) | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const generationRef = useRef(0)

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
    if (visibleRef.current && !closingRef.current) {
      phaseRef.current = 'open'
    }
  }, [])

  const completeDismiss = useCallback((generation: number) => {
    if (!mountedRef.current || generationRef.current !== generation) return
    internalDismissDoneRef.current = true
    const action = pendingActionRef.current
    pendingActionRef.current = null
    if (action) {
      action()
    } else {
      onSessionClosedRef.current()
    }
  }, [])

  const tryStartEnter = useCallback(() => {
    if (!mountedRef.current || !visibleRef.current || closingRef.current) return
    const measuredHeight = measuredHeightRef.current
    if (!shownRef.current || measuredHeight <= 0) return

    if (reducedMotionRef.current) {
      cancelPendingFrame()
      phaseRef.current = 'open'
      setExiting(false)
      scheduleOnUI(() => {
        'worklet'
        cancelAnimation(translateY)
        sheetHeight.value = measuredHeight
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
      if (!mountedRef.current || !visibleRef.current || closingRef.current) return
      if (generationRef.current !== generation) return
      const targetHeight = Math.max(1, measuredHeightRef.current)
      const fromExisting = phaseRef.current === 'exiting'
      phaseRef.current = 'entering'
      setExiting(false)
      scheduleOnUI(() => {
        'worklet'
        cancelAnimation(translateY)
        sheetHeight.value = targetHeight
        exitingShared.value = false
        if (!fromExisting) {
          translateY.value = targetHeight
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

    // 等待一帧确保 Android Dialog 全屏安全区与 Fabric 布局提交完毕后再显现并启动弹簧。
    rafIdRef.current = requestAnimationFrame(launchEnter)
  }, [cancelPendingFrame, exitingShared, handleEnterFinished, ready, sheetHeight, translateY])

  /** 播放下滑退场动画并在结束后执行目标动作；重复触发会被忽略。 */
  const startExit = useCallback(
    (afterClose?: () => void, immediate = false) => {
      if (closingRef.current) return
      closingRef.current = true
      pendingActionRef.current = afterClose ?? null
      const generation = ++generationRef.current
      cancelPendingFrame()

      const targetHeight = Math.max(1, measuredHeightRef.current)
      if (immediate || reducedMotionRef.current || phaseRef.current === 'waiting') {
        phaseRef.current = 'exiting'
        exitingShared.value = true
        completeDismiss(generation)
        return
      }

      phaseRef.current = 'exiting'
      setExiting(true)
      scheduleOnUI(() => {
        'worklet'
        exitingShared.value = true
        cancelAnimation(translateY)
        const remaining = Math.max(0, targetHeight - translateY.value)
        const duration = resolveExitDuration(remaining, 0)
        translateY.value = withTiming(
          targetHeight,
          { duration, easing: SHEET_EXIT_EASING },
          (finished) => {
            if (finished) {
              scheduleOnRN(completeDismiss, generation)
            }
          },
        )
      })
    },
    [cancelPendingFrame, completeDismiss, exitingShared, translateY],
  )

  const handleGestureDismissStart = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    phaseRef.current = 'exiting'
    setExiting(true)
    pendingActionRef.current = () => onRequestCloseRef.current()
    return ++generationRef.current
  }, [])

  const handleGestureDismissFinished = useCallback(() => {
    if (!mountedRef.current) return
    internalDismissDoneRef.current = true
    const action = pendingActionRef.current
    pendingActionRef.current = null
    if (action) {
      action()
    } else {
      onRequestCloseRef.current()
    }
  }, [])

  const requestDismiss = useCallback(
    (afterClose?: () => void) => {
      startExit(afterClose ?? (() => onRequestCloseRef.current()), false)
    },
    [startExit],
  )

  const isClosing = useCallback(() => closingRef.current, [])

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
    if (visible) {
      // 内部点击确认/取消或手势已决定关闭时不再反向打断退场；外部重新打开则可无缝回弹。
      if (closingRef.current && pendingActionRef.current != null && !internalDismissDoneRef.current) {
        return
      }
      closingRef.current = false
      internalDismissDoneRef.current = false
      tryStartEnter()
      return
    }

    if (internalDismissDoneRef.current) {
      onSessionClosedRef.current()
      return
    }

    if (closingRef.current) {
      if (immediateHide) {
        generationRef.current += 1
        cancelPendingFrame()
        cancelAnimation(translateY)
        onSessionClosedRef.current()
      }
      return
    }

    startExit(undefined, immediateHide)
  }, [visible, immediateHide, cancelPendingFrame, startExit, translateY, tryStartEnter])

  const handleModalShow = useCallback(() => {
    shownRef.current = true
    tryStartEnter()
  }, [tryStartEnter])

  const handleSurfaceLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = Math.ceil(event.nativeEvent.layout.height)
      if (nextHeight <= 0) return
      const wasMeasured = measuredHeightRef.current > 0
      measuredHeightRef.current = nextHeight
      sheetHeight.value = nextHeight
      if (!wasMeasured) {
        tryStartEnter()
      }
    },
    [sheetHeight, tryStartEnter],
  )

  const panGesture = useMemo(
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
          const currentHeight = Math.max(1, sheetHeight.value)
          const currentY = translateY.value
          const velocityY = event.velocityY
          const dismissThreshold = Math.min(
            currentHeight * UI_MOTION.sheetDismissRatio,
            UI_MOTION.sheetDismissDistanceDp,
          )
          const shouldDismiss =
            currentY >= dismissThreshold ||
            (velocityY >= UI_MOTION.sheetDismissVelocity && currentY > 12)

          if (shouldDismiss) {
            exitingShared.value = true
            scheduleOnRN(handleGestureDismissStart)
            if (reducedMotionShared.value) {
              translateY.value = currentHeight
              scheduleOnRN(handleGestureDismissFinished)
              return
            }
            const remaining = Math.max(0, currentHeight - currentY)
            const duration = resolveExitDuration(remaining, velocityY)
            translateY.value = withTiming(
              currentHeight,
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
      dragStartY,
      dragging,
      exitingShared,
      handleGestureDismissFinished,
      handleGestureDismissStart,
      ready,
      reducedMotionShared,
      sheetHeight,
      translateY,
    ],
  )

  const contextValue = useMemo<BottomSheetContextValue>(
    () => ({
      panGesture,
      dismiss: requestDismiss,
      isClosing,
    }),
    [isClosing, panGesture, requestDismiss],
  )

  const backdropAnimatedStyle = useAnimatedStyle(() => {
    const h = sheetHeight.value
    if (ready.value === 0 || h <= 0) {
      return { opacity: 0 }
    }
    return {
      opacity: interpolate(translateY.value, [0, h], [1, 0], Extrapolation.CLAMP),
    }
  })

  const motionAnimatedStyle = useAnimatedStyle(() => {
    if (ready.value === 0) {
      return { opacity: 0 }
    }
    return {
      opacity: 1,
      transform: [{ translateY: translateY.value }],
    }
  })

  const interactive = !exiting && !disableInteraction
  const surfaceNode = (
    <SheetSurface
      accessibilityViewIsModal
      onLayout={handleSurfaceLayout}
      style={surfaceStyle}
    >
      {children}
    </SheetSurface>
  )

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={handleModalShow}
      onRequestClose={() => {
        if (interactive) requestDismiss()
      }}
    >
      <GestureHandlerRootView style={sheetStyles.gestureRoot}>
        <BottomSheetContext.Provider value={contextValue}>
          <SheetRoot pointerEvents={interactive ? 'box-none' : 'none'}>
            <SheetBackdrop style={backdropAnimatedStyle}>
              <Pressable
                style={sheetStyles.backdropPressable}
                accessible={false}
                onPress={interactive ? () => requestDismiss() : undefined}
              />
            </SheetBackdrop>
            <SheetMotion
              pointerEvents={interactive ? 'box-none' : 'none'}
              style={motionAnimatedStyle}
            >
              <SheetBottomSkirt pointerEvents="none" />
              {dragEntireSurface ? (
                <GestureDetector gesture={panGesture}>
                  <View collapsable={false}>{surfaceNode}</View>
                </GestureDetector>
              ) : (
                surfaceNode
              )}
            </SheetMotion>
          </SheetRoot>
        </BottomSheetContext.Provider>
      </GestureHandlerRootView>
    </Modal>
  )
}

/** 统一底部抽屉的弹簧进场、跟手下拉关闭、全面屏透明系统栏覆盖与退场防重击保护。 */
export function BottomSheet({
  visible,
  onRequestClose,
  immediateHide = false,
  reducedMotion: reducedMotionProp,
  disableInteraction = false,
  dragEntireSurface = false,
  surfaceStyle,
  onExited,
  children,
}: BottomSheetProps) {
  const reducedMotion = useReducedMotion(reducedMotionProp)
  const [session, setSession] = useState(() => ({ key: visible ? 1 : 0, retained: visible }))
  const onExitedRef = useRef(onExited)
  onExitedRef.current = onExited
  const wasRetainedRef = useRef(visible)

  const retainedChildrenRef = useRef<ReactNode>(visible ? children : null)
  if (visible) {
    retainedChildrenRef.current = children
  }

  if (visible && !session.retained) {
    setSession((current) => ({ key: current.key + 1, retained: true }))
  } else if (!visible && immediateHide && session.retained) {
    retainedChildrenRef.current = null
    setSession((current) => ({ key: current.key, retained: false }))
  }

  useEffect(() => {
    const previouslyRetained = wasRetainedRef.current
    wasRetainedRef.current = session.retained
    if (previouslyRetained && !session.retained) {
      onExitedRef.current?.()
    }
  }, [session.retained])

  const handleSessionClosed = useCallback(() => {
    retainedChildrenRef.current = null
    setSession((current) => (current.retained ? { key: current.key, retained: false } : current))
  }, [])

  if (!session.retained && !visible) return null

  const renderedChildren = visible ? children : retainedChildrenRef.current

  return (
    <BottomSheetSession
      key={session.key}
      visible={visible}
      immediateHide={immediateHide}
      reducedMotion={reducedMotion}
      disableInteraction={disableInteraction}
      dragEntireSurface={dragEntireSurface}
      surfaceStyle={surfaceStyle}
      onRequestClose={onRequestClose}
      onSessionClosed={handleSessionClosed}
    >
      {renderedChildren}
    </BottomSheetSession>
  )
}
