/** 提供全应用居中弹窗共用的缩放渐隐进出场、会话级隔离与防 Android Fabric 首帧跳变原生 Modal 壳。 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native'

import { UI_MOTION, useReducedMotion } from '@/shared/motion'

import { ModalBackdrop, ModalCardMotion, ModalCardStage, ModalRoot } from './styles'

/** 描述共享居中弹窗壳的可见性、交互策略与样式覆盖参数。 */
export interface CenteredModalProps {
  /** 目标可见状态；由 true 切为 false 时默认滞留至退场动画结束再卸载。 */
  visible: boolean
  /** 响应 Android 系统返回键；省略时拦截返回不关闭。 */
  onRequestClose?: () => void
  /** 是否允许点击遮罩关闭；默认 false，避免强更或协议弹窗被误关。 */
  dismissOnBackdrop?: boolean
  /** 点击外部遮罩时的回调；未传且允许遮罩关闭时回退到 onRequestClose。 */
  onBackdropPress?: () => void
  /** 为 true 时在隐藏瞬间立即卸载，不播放退场动画（用于跳协议阅读页暂隐等场景）。 */
  immediateHide?: boolean
  /** 外部已感知的减少动态效果偏好；省略时自动监听系统设置。 */
  reducedMotion?: boolean
  /** 内容承载层额外内边距或对齐覆盖样式。 */
  contentContainerStyle?: StyleProp<ViewStyle>
  /** 显式禁用内容区交互（例如强更重载协调期）。 */
  disableInteraction?: boolean
  /** 退场完成并卸载后的可选通知。 */
  onExited?: () => void
  /** 居中展示的弹窗卡片节点（自身不应再绘制全屏深色遮罩）。 */
  children: ReactNode
}

/** 单次打开周期的内层会话组件属性。 */
interface CenteredModalSessionProps {
  visible: boolean
  immediateHide: boolean
  reducedMotion: boolean
  dismissOnBackdrop: boolean
  disableInteraction: boolean
  contentContainerStyle?: StyleProp<ViewStyle>
  onRequestClose?: () => void
  onBackdropPress?: () => void
  onSessionClosed: () => void
  children: ReactNode
}

/** 拦截未配置关闭逻辑的硬件返回事件。 */
function noop(): void {}

/** 单次弹窗会话的独立渲染与动画控制；每次新开全新挂载，避免跨 Modal 复用原生 AnimatedNode。 */
function CenteredModalSession({
  visible,
  immediateHide,
  reducedMotion,
  dismissOnBackdrop,
  disableInteraction,
  contentContainerStyle,
  onRequestClose,
  onBackdropPress,
  onSessionClosed,
  children,
}: CenteredModalSessionProps) {
  const [exiting, setExiting] = useState(false)
  const progress = useRef(new Animated.Value(0)).current
  const cardScale = useRef(
    progress.interpolate({
      inputRange: [0, 1],
      outputRange: [0.92, 1],
    }),
  ).current
  const cardTranslateY = useRef(
    progress.interpolate({
      inputRange: [0, 1],
      outputRange: [8, 0],
    }),
  ).current

  const mountedRef = useRef(true)
  const visibleRef = useRef(visible)
  visibleRef.current = visible
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion
  const onSessionClosedRef = useRef(onSessionClosed)
  onSessionClosedRef.current = onSessionClosed

  const shownRef = useRef(false)
  const laidOutRef = useRef(false)
  const phaseRef = useRef<'waiting' | 'entering' | 'open' | 'exiting'>('waiting')
  const runningAnimRef = useRef<Animated.CompositeAnimation | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const generationRef = useRef(0)

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current != null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
  }, [])

  /** 仅在原生 Modal 已显示且完成非零尺寸布局后启动进场，彻底隐藏 Android Fabric 0x0 首帧跳变。 */
  const tryStartEnter = useCallback(() => {
    if (!mountedRef.current || !visibleRef.current) return
    if (!shownRef.current || !laidOutRef.current) return

    if (reducedMotionRef.current) {
      cancelPendingFrame()
      runningAnimRef.current?.stop()
      runningAnimRef.current = null
      phaseRef.current = 'open'
      setExiting(false)
      progress.setValue(1)
      return
    }

    if (phaseRef.current === 'entering' || phaseRef.current === 'open') return

    const generation = ++generationRef.current
    cancelPendingFrame()
    runningAnimRef.current?.stop()
    runningAnimRef.current = null

    const launchEnter = () => {
      rafIdRef.current = null
      if (!mountedRef.current || !visibleRef.current || generationRef.current !== generation) return
      phaseRef.current = 'entering'
      setExiting(false)
      const enterAnim = Animated.timing(progress, {
        toValue: 1,
        duration: UI_MOTION.modalEnterMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      })
      runningAnimRef.current = enterAnim
      enterAnim.start(({ finished }) => {
        if (!mountedRef.current || generationRef.current !== generation) return
        runningAnimRef.current = null
        if (finished && visibleRef.current) {
          phaseRef.current = 'open'
        }
      })
    }

    if (phaseRef.current === 'exiting') {
      // 退场中途重新打开时原生窗口已处于稳定尺寸，直接从当前进度反向衔接。
      launchEnter()
      return
    }

    // 新打开等待一帧确保 Android Dialog 全屏安全区与 Fabric 布局提交完毕后再显现。
    rafIdRef.current = requestAnimationFrame(launchEnter)
  }, [cancelPendingFrame, progress])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      generationRef.current += 1
      cancelPendingFrame()
      runningAnimRef.current?.stop()
      runningAnimRef.current = null
    }
  }, [cancelPendingFrame])

  useEffect(() => {
    if (visible) {
      tryStartEnter()
      return
    }

    const generation = ++generationRef.current
    cancelPendingFrame()
    runningAnimRef.current?.stop()
    runningAnimRef.current = null

    if (immediateHide || reducedMotion || phaseRef.current === 'waiting') {
      onSessionClosedRef.current()
      return
    }

    phaseRef.current = 'exiting'
    setExiting(true)
    const exitAnim = Animated.timing(progress, {
      toValue: 0,
      duration: UI_MOTION.modalExitMs,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    })
    runningAnimRef.current = exitAnim
    exitAnim.start(({ finished }) => {
      if (!mountedRef.current || generationRef.current !== generation) return
      runningAnimRef.current = null
      if (!finished || visibleRef.current) return
      onSessionClosedRef.current()
    })
  }, [visible, immediateHide, reducedMotion, cancelPendingFrame, progress, tryStartEnter])

  const handleModalShow = useCallback(() => {
    shownRef.current = true
    tryStartEnter()
  }, [tryStartEnter])

  const handleRootLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout
      if (width > 0 && height > 0 && !laidOutRef.current) {
        laidOutRef.current = true
        tryStartEnter()
      }
    },
    [tryStartEnter],
  )

  const interactive = !exiting && !disableInteraction
  const handleBackdropPress = onBackdropPress ?? onRequestClose
  const handleRequestClose = interactive && onRequestClose != null ? onRequestClose : noop

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={handleModalShow}
      onRequestClose={handleRequestClose}
    >
      <ModalRoot pointerEvents={interactive ? 'box-none' : 'none'} onLayout={handleRootLayout}>
        <ModalBackdrop style={{ opacity: progress }}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessible={false}
            onPress={interactive && dismissOnBackdrop ? handleBackdropPress : undefined}
          />
        </ModalBackdrop>
        <ModalCardStage pointerEvents={interactive ? 'box-none' : 'none'} style={contentContainerStyle}>
          <ModalCardMotion
            pointerEvents={interactive ? 'box-none' : 'none'}
            style={{
              opacity: progress,
              transform: [{ translateY: cardTranslateY }, { scale: cardScale }],
            }}
          >
            {children}
          </ModalCardMotion>
        </ModalCardStage>
      </ModalRoot>
    </Modal>
  )
}

/** 统一居中弹窗的缩放渐隐进出场、全面屏透明系统栏覆盖与退场防重击保护。 */
export function CenteredModal({
  visible,
  onRequestClose,
  dismissOnBackdrop = false,
  onBackdropPress,
  immediateHide = false,
  reducedMotion: reducedMotionProp,
  contentContainerStyle,
  disableInteraction = false,
  onExited,
  children,
}: CenteredModalProps) {
  const reducedMotion = useReducedMotion(reducedMotionProp)
  const [session, setSession] = useState(() => ({ key: visible ? 1 : 0, retained: visible }))
  const onExitedRef = useRef(onExited)
  onExitedRef.current = onExited
  const wasRetainedRef = useRef(visible)

  // 记录最后一份有效内容，保证调用方立即清空业务状态时仍能播完退场动画。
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
    <CenteredModalSession
      key={session.key}
      visible={visible}
      immediateHide={immediateHide}
      reducedMotion={reducedMotion}
      dismissOnBackdrop={dismissOnBackdrop}
      disableInteraction={disableInteraction}
      contentContainerStyle={contentContainerStyle}
      onRequestClose={onRequestClose}
      onBackdropPress={onBackdropPress}
      onSessionClosed={handleSessionClosed}
    >
      {renderedChildren}
    </CenteredModalSession>
  )
}
