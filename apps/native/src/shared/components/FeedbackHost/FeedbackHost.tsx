/** 提供全局单弹窗、单 Toast 队列及其缩放渐隐与稳态替换原生呈现。 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Animated, Easing, Modal, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStore } from '@nanostores/react'
import { useTheme } from 'styled-components/native'

import { CenteredModal } from '@/shared/components/CenteredModal'
import { FeedbackDialog } from '@/shared/components/FeedbackDialog'
import type { FeedbackModalOptions } from '@/shared/components/FeedbackDialog'
import { LoadingIndicator } from '@/shared/components/LoadingIndicator'
import { UI_MOTION, useReducedMotion } from '@/shared/motion'
import { feedbackMessages } from '@/app/i18n/feedbackMessages'
import { ToastBackdrop, ToastCopy, ToastIconStage, ToastOverlay, ToastSurface } from './styles'

import { SingleToastLifecycle } from './toastLifecycle'
import type { FeedbackTone } from './toastLifecycle'
export type { FeedbackTone } from './toastLifecycle'

/** 描述单一 Toast 状态、正文、持续时间和用户关闭能力。 */
export interface FeedbackToastOptions {
  /** 成功、错误、加载或信息状态。 */
  tone: FeedbackTone
  /** 单行或多行反馈正文。 */
  message: string
  /** 自动关闭时间；成功默认1500毫秒，错误和信息默认3500毫秒，加载等待显式结束。 */
  durationMs?: number
  /** 是否允许系统返回关闭；默认普通提示允许、加载提示不允许，不影响外部点击规则。 */
  dismissOnBack?: boolean
  /** 默认使用原生窗口；false 使用隔离触摸的根覆盖层，保留 Android 系统返回。 */
  blocking?: boolean
  /** 是否添加中文状态名前缀；默认显示，检测结果等待仅显示业务正文。 */
  showLabel?: boolean
}

/** 定义供页面使用的单一弹窗和 Toast 操作契约。 */
interface FeedbackContextValue {
  /** 用新 Toast 立即替换旧 Toast，并返回其序号。 */
  showToast: (options: FeedbackToastOptions) => number
  /** 仅在预期 Toast 仍显示时替换它，避免迟到结果覆盖新反馈。 */
  replaceToast: (expectedId: number, options: FeedbackToastOptions) => number | null
  /** 关闭提示；指定序号时仅关闭本操作仍持有的 Toast。 */
  dismissToast: (expectedId?: number) => void
  /** 显示单一弹窗，并替换当前弹窗。 */
  showModal: (options: FeedbackModalOptions) => void
  /** 关闭弹窗；路由切换时可传 immediate 立即卸载，避免遮挡新页面转场。 */
  dismissModal: (options?: { immediate?: boolean }) => void
}

/** 共享反馈上下文；缺少根 Provider 时显式暴露集成错误。 */
const FeedbackContext = createContext<FeedbackContextValue | null>(null)

/** 描述 Toast 的唯一可见序号，避免过期计时器关闭新提示。 */
interface ActiveToast extends FeedbackToastOptions {
  /** 每次替换都会递增的本地序号。 */
  id: number
}

/** 普通提示使用原生窗口；长任务覆盖层隔离触摸但不截获系统返回。 */
function ToastLayer({ blocking, interactive, onShow, onRequestClose, children }: {
  /** 是否使用阻断式原生窗口。 */
  blocking: boolean
  /** 退场或重载期间禁用底层拦截。 */
  interactive: boolean
  /** 阻断式原生窗口显示完成后的通知。 */
  onShow?: () => void
  /** 阻断窗口收到用户关闭时的动作。 */
  onRequestClose: () => void
  /** 提示正文。 */
  children: ReactNode
}) {
  if (!blocking) {
    return (
      <View pointerEvents={interactive ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>
        {children}
      </View>
    )
  }
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={onShow}
      onRequestClose={interactive ? onRequestClose : () => undefined}
    >
      {children}
    </Modal>
  )
}

/** 单次 Toast 会话渲染与动效控制器，每次新开全新挂载，避免跨 Modal 复用原生 AnimatedNode。 */
function AnimatedToastSession({
  toast,
  displayToast,
  reloading,
  dismissLabel,
  toneLabels,
  onDismissBackdrop,
  onDismissBack,
  onSessionClosed,
}: {
  /** 当前目标 Toast，为空时播放退场后通知外层卸载。 */
  toast: ActiveToast | null
  /** 当前展示的 Toast 内容（退场期间保留最后一份）。 */
  displayToast: ActiveToast
  /** 重载阶段禁用用户关闭交互。 */
  reloading: boolean
  /** 蒙版点击关闭的无障碍标签。 */
  dismissLabel: string
  /** 各状态前缀文案映射。 */
  toneLabels: Record<FeedbackTone, string>
  /** 点击外部蒙版关闭非加载提示。 */
  onDismissBackdrop: () => void
  /** 系统返回关闭非加载提示。 */
  onDismissBack: () => void
  /** 退场动画结束或静默关闭后通知外层卸载会话。 */
  onSessionClosed: () => void
}) {
  const theme = useTheme()
  const reducedMotion = useReducedMotion()
  const isBlocking = displayToast.blocking !== false
  const [exiting, setExiting] = useState(false)

  const shellProgress = useRef(new Animated.Value(0)).current
  const cardScale = useRef(
    shellProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [0.88, 1],
    }),
  ).current
  const iconScale = useRef(new Animated.Value(1)).current
  const iconOpacity = useRef(new Animated.Value(1)).current

  const mountedRef = useRef(true)
  const toastRef = useRef<ActiveToast | null>(toast)
  toastRef.current = toast
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion
  const onSessionClosedRef = useRef(onSessionClosed)
  onSessionClosedRef.current = onSessionClosed

  const shownRef = useRef(!isBlocking)
  const laidOutRef = useRef(false)
  const phaseRef = useRef<'waiting' | 'entering' | 'open' | 'exiting'>('waiting')
  const lastRenderedIdRef = useRef<number | null>(toast?.id ?? null)
  const generationRef = useRef(0)
  const shellAnimRef = useRef<Animated.CompositeAnimation | null>(null)
  const iconAnimRef = useRef<Animated.CompositeAnimation | null>(null)
  const rafIdRef = useRef<number | null>(null)

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current != null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
  }, [])

  /** 阻断式 Modal 须等待 onShow 与非零尺寸布局后再启动进场，消除首帧跳变与二次丢缩放。 */
  const tryStartEnter = useCallback(() => {
    if (!mountedRef.current || toastRef.current == null) return
    if (!shownRef.current || !laidOutRef.current) return

    if (reducedMotionRef.current) {
      cancelPendingFrame()
      shellAnimRef.current?.stop()
      shellAnimRef.current = null
      phaseRef.current = 'open'
      setExiting(false)
      shellProgress.setValue(1)
      return
    }

    if (phaseRef.current === 'entering' || phaseRef.current === 'open') return

    const generation = ++generationRef.current
    cancelPendingFrame()
    shellAnimRef.current?.stop()
    shellAnimRef.current = null

    const launchEnter = () => {
      rafIdRef.current = null
      if (!mountedRef.current || toastRef.current == null || generationRef.current !== generation) return
      phaseRef.current = 'entering'
      setExiting(false)
      const enterAnim = Animated.timing(shellProgress, {
        toValue: 1,
        duration: UI_MOTION.toastEnterMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      })
      shellAnimRef.current = enterAnim
      enterAnim.start(({ finished }) => {
        if (!mountedRef.current || generationRef.current !== generation) return
        shellAnimRef.current = null
        if (finished && toastRef.current != null) {
          phaseRef.current = 'open'
        }
      })
    }

    if (phaseRef.current === 'exiting') {
      launchEnter()
      return
    }

    rafIdRef.current = requestAnimationFrame(launchEnter)
  }, [cancelPendingFrame, shellProgress])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      generationRef.current += 1
      cancelPendingFrame()
      shellAnimRef.current?.stop()
      iconAnimRef.current?.stop()
    }
  }, [cancelPendingFrame])

  useEffect(() => {
    if (toast != null) {
      const prevId = lastRenderedIdRef.current
      const isReplacement =
        prevId != null && prevId !== toast.id && (phaseRef.current === 'entering' || phaseRef.current === 'open')
      lastRenderedIdRef.current = toast.id

      if (isReplacement) {
        // 替换已有 Toast 时保持外层遮罩与卡片在位不闪退，仅对新结果图标做轻弹入。
        iconAnimRef.current?.stop()
        if (!reducedMotion && toast.tone !== 'loading') {
          iconScale.setValue(0.85)
          iconOpacity.setValue(0.6)
          const popAnim = Animated.parallel([
            Animated.timing(iconScale, {
              toValue: 1,
              duration: UI_MOTION.toastIconPopMs,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(iconOpacity, {
              toValue: 1,
              duration: UI_MOTION.toastIconPopMs,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ])
          iconAnimRef.current = popAnim
          popAnim.start()
        } else {
          iconScale.setValue(1)
          iconOpacity.setValue(1)
        }
        return
      }

      iconScale.setValue(1)
      iconOpacity.setValue(1)
      tryStartEnter()
      return
    }

    const generation = ++generationRef.current
    cancelPendingFrame()
    shellAnimRef.current?.stop()
    shellAnimRef.current = null
    iconAnimRef.current?.stop()

    if (reducedMotion || phaseRef.current === 'waiting') {
      onSessionClosedRef.current()
      return
    }

    phaseRef.current = 'exiting'
    setExiting(true)
    const exitAnim = Animated.timing(shellProgress, {
      toValue: 0,
      duration: UI_MOTION.toastExitMs,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    })
    shellAnimRef.current = exitAnim
    exitAnim.start(({ finished }) => {
      if (!mountedRef.current || generationRef.current !== generation) return
      shellAnimRef.current = null
      if (!finished || toastRef.current != null) return
      onSessionClosedRef.current()
    })
  }, [toast, reducedMotion, cancelPendingFrame, iconOpacity, iconScale, shellProgress, tryStartEnter])

  const handleModalShow = useCallback(() => {
    shownRef.current = true
    tryStartEnter()
  }, [tryStartEnter])

  const handleOverlayLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout
      if (width > 0 && height > 0 && !laidOutRef.current) {
        laidOutRef.current = true
        tryStartEnter()
      }
    },
    [tryStartEnter],
  )

  const interactive = !exiting && !reloading
  const iconColorByTone = {
    success: theme.colors.feedback.success,
    error: theme.colors.feedback.error,
    information: theme.colors.feedback.information,
  } as const

  return (
    <ToastLayer
      blocking={isBlocking}
      interactive={interactive}
      onShow={isBlocking ? handleModalShow : undefined}
      onRequestClose={onDismissBack}
    >
      <ToastOverlay pointerEvents={interactive ? 'auto' : 'none'} onLayout={handleOverlayLayout}>
        <ToastBackdrop style={{ opacity: shellProgress }}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={interactive ? onDismissBackdrop : undefined}
            accessible={displayToast.tone !== 'loading'}
            accessibilityRole="button"
            accessibilityLabel={dismissLabel}
          />
        </ToastBackdrop>
        <ToastSurface
          accessibilityViewIsModal={isBlocking}
          accessibilityRole={displayToast.tone === 'error' ? 'alert' : undefined}
          accessibilityState={{ busy: displayToast.tone === 'loading' }}
          style={[
            theme.surfaceElevation.overlay,
            { opacity: shellProgress, transform: [{ scale: cardScale }] },
          ]}
          accessibilityLiveRegion={displayToast.tone === 'error' ? 'assertive' : 'polite'}
          onStartShouldSetResponder={() => true}
        >
          <ToastIconStage style={{ opacity: iconOpacity, transform: [{ scale: iconScale }] }}>
            {displayToast.tone === 'loading' ? (
              <LoadingIndicator size={64} />
            ) : (
              <Svg
                width={64}
                height={64}
                viewBox="0 0 24 24"
                fill="none"
                stroke={theme.colors.surface.default}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                accessible={false}
              >
                <Circle cx={12} cy={12} r={10} fill={iconColorByTone[displayToast.tone]} stroke="none" />
                {displayToast.tone === 'success' ? (
                  <Path d="m7.5 12 3 3 6-6" />
                ) : displayToast.tone === 'error' ? (
                  <Path d="m8.5 8.5 7 7m0-7-7 7" />
                ) : (
                  <>
                    <Circle cx={12} cy={7.5} r={1.2} fill={theme.colors.surface.default} stroke="none" />
                    <Path d="M12 11v6" />
                  </>
                )}
              </Svg>
            )}
          </ToastIconStage>
          <ToastCopy>
            {displayToast.showLabel === false
              ? displayToast.message
              : `${toneLabels[displayToast.tone]}：${displayToast.message}`}
          </ToastCopy>
        </ToastSurface>
      </ToastOverlay>
    </ToastLayer>
  )
}

/** 承载 Toast 会话生命周期与替换态稳态过渡。 */
function AnimatedToastView({
  toast,
  reloading,
  dismissLabel,
  toneLabels,
  onDismissBackdrop,
  onDismissBack,
}: {
  /** 当前目标 Toast，为空时播放退场后卸载。 */
  toast: ActiveToast | null
  /** 重载阶段禁用用户关闭交互。 */
  reloading: boolean
  /** 蒙版点击关闭的无障碍标签。 */
  dismissLabel: string
  /** 各状态前缀文案映射。 */
  toneLabels: Record<FeedbackTone, string>
  /** 点击外部蒙版关闭非加载提示。 */
  onDismissBackdrop: () => void
  /** 系统返回关闭非加载提示。 */
  onDismissBack: () => void
}) {
  const [session, setSession] = useState<{ key: number; retained: ActiveToast | null }>(() => ({
    key: toast != null ? 1 : 0,
    retained: toast,
  }))

  if (toast != null) {
    if (session.retained == null) {
      setSession((current) => ({ key: current.key + 1, retained: toast }))
    } else if (session.retained.id !== toast.id) {
      const blockingChanged = (session.retained.blocking !== false) !== (toast.blocking !== false)
      setSession((current) => ({
        key: blockingChanged ? current.key + 1 : current.key,
        retained: toast,
      }))
    }
  }

  const handleSessionClosed = useCallback(() => {
    setSession((current) => (current.retained != null ? { key: current.key, retained: null } : current))
  }, [])

  const displayToast = toast ?? session.retained
  if (displayToast == null) return null

  return (
    <AnimatedToastSession
      key={session.key}
      toast={toast}
      displayToast={displayToast}
      reloading={reloading}
      dismissLabel={dismissLabel}
      toneLabels={toneLabels}
      onDismissBackdrop={onDismissBackdrop}
      onDismissBack={onDismissBack}
      onSessionClosed={handleSessionClosed}
    />
  )
}

/** 描述由更新协调器持有、让位于普通反馈的受控强制更新内容。 */
export interface FeedbackUpdateModal {
  /** 已包含表面内容的更新组件，不得自行创建原生窗口。 */
  content: ReactNode
  /** 正在协调重载时禁止关闭及根页面的新操作。 */
  reloading: boolean
  /** 回执实际呈现；被业务反馈遮挡不等于更新窗口已经打开。 */
  onVisibilityChange?: (visible: boolean) => void
}

/** 保留业务反馈接口，并接受根更新协调器的受控内容。 */
export interface FeedbackHostProps {
  /** 应用原有页面子树。 */
  children: ReactNode
  /** 普通弹窗或 Toast 存在时只让出呈现，不变更更新状态。 */
  updateModal?: FeedbackUpdateModal | null
}

/** 将弹窗和 Toast 主机置于应用根下，供所有页面共享。 */
export function FeedbackHost({ children, updateModal = null }: FeedbackHostProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const reloading = updateModal?.reloading === true
  const sharedMessages = useStore(feedbackMessages)
  const toastLifecycleRef = useRef<SingleToastLifecycle | null>(null)
  if (toastLifecycleRef.current == null) toastLifecycleRef.current = new SingleToastLifecycle()
  const toastLifecycle = toastLifecycleRef.current
  const nextToastId = useRef(0)
  const activeToastId = useRef<number | null>(null)
  const [modal, setModal] = useState<FeedbackModalOptions | null>(null)
  const [immediateHideModal, setImmediateHideModal] = useState(false)
  const activeModal = useRef<FeedbackModalOptions | null>(null)
  const modalOverlayOpenRef = useRef(false)
  const [toast, setToast] = useState<ActiveToast | null>(null)

  /** 用唯一生命周期替换 Toast，自动过期回调只能关闭自己的提示。 */
  const showToast = useCallback((options: FeedbackToastOptions): number => {
    const id = ++nextToastId.current
    activeToastId.current = id
    setToast({ ...options, id })
    toastLifecycle.replace(
      { id, tone: options.tone, durationMs: options.durationMs },
      (expiredId) => {
        if (activeToastId.current !== expiredId) return
        activeToastId.current = null
        setToast((current) => (current?.id === expiredId ? null : current))
      },
    )
    return id
  }, [toastLifecycle])

  /** 只替换仍为当前提示的 Toast，隔离迟到的异步结果。 */
  const replaceToast = useCallback((expectedId: number, options: FeedbackToastOptions): number | null => {
    if (activeToastId.current !== expectedId) return null
    return showToast(options)
  }, [showToast])

  /** 显式结束持有的提示；旧操作清理不得关闭后来替换的反馈。 */
  const dismissToast = useCallback((expectedId?: number) => {
    if (expectedId != null && activeToastId.current !== expectedId) return
    activeToastId.current = null
    toastLifecycle.dismiss()
    setToast(null)
  }, [toastLifecycle])

  /** 系统返回沿用调用方的关闭策略，不结束或取消业务操作。 */
  const dismissToastOnBack = useCallback(() => {
    if (!reloading && toast != null && (toast.dismissOnBack ?? toast.tone !== 'loading')) dismissToast(toast.id)
  }, [dismissToast, reloading, toast])

  /** 所有非加载提示都允许点击外部关闭，不改变正在执行的业务。 */
  const dismissToastOnBackdrop = useCallback(() => {
    if (!reloading && toast != null && toast.tone !== 'loading') dismissToast(toast.id)
  }, [dismissToast, reloading, toast])

  /** 替换当前弹窗并保留调用方提供的明确操作。 */
  const showModal = useCallback((options: FeedbackModalOptions) => {
    modalOverlayOpenRef.current = true
    activeModal.current = options
    setImmediateHideModal(false)
    setModal(options)
  }, [])

  /** 程序关闭不等同于用户取消；路由切换传入 immediate 时立即收起以避免遮挡页面转场。 */
  const dismissModal = useCallback((options?: { immediate?: boolean }) => {
    const immediate = options?.immediate === true
    if (activeModal.current == null) {
      if (immediate && modalOverlayOpenRef.current) {
        modalOverlayOpenRef.current = false
        setImmediateHideModal(true)
      }
      return
    }
    activeModal.current = null
    if (immediate) modalOverlayOpenRef.current = false
    setImmediateHideModal(immediate)
    setModal(null)
  }, [])

  /** 只取消一次当前弹窗，并在关闭后执行页面的取消语义。 */
  const cancelModal = useCallback(() => {
    if (reloading) return
    const current = activeModal.current
    if (current == null) return
    dismissModal()
    current.onCancel?.()
  }, [dismissModal, reloading])

  useEffect(() => () => toastLifecycle.dispose(), [toastLifecycle])

  const context = useMemo(
    () => ({ showToast, replaceToast, dismissToast, showModal, dismissModal }),
    [dismissModal, dismissToast, replaceToast, showModal, showToast],
  )
  const showUpdate = updateModal != null && modal == null && toast == null
  const onUpdateVisibilityChange = updateModal?.onVisibilityChange
  useEffect(() => {
    onUpdateVisibilityChange?.(showUpdate)
    return () => onUpdateVisibilityChange?.(false)
  }, [onUpdateVisibilityChange, showUpdate])

  const hideBackground = toast != null || modal != null || showUpdate || reloading
  /** 记住当前或最后一次弹窗类型，避免退场滞留期间容器内边距跳变。 */
  const lastDialogKindRef = useRef<'modal' | 'update'>('modal')
  if (modal != null) {
    lastDialogKindRef.current = 'modal'
  } else if (showUpdate) {
    lastDialogKindRef.current = 'update'
  }
  const dialogPaddingStyle = lastDialogKindRef.current === 'update'
    ? { paddingHorizontal: 0 }
    : {
        paddingHorizontal: theme.spacing.md,
        paddingTop: insets.top + theme.spacing.xl,
        paddingBottom: insets.bottom + theme.spacing.xl,
      }
  /** 强制更新弹窗拦截 Android 系统返回键，不允许用户关闭。 */
  const blockUpdateBack = () => {}

  const toneLabels: Record<FeedbackTone, string> = {
    success: sharedMessages.success,
    error: sharedMessages.error,
    loading: sharedMessages.loading,
    information: sharedMessages.information,
  }

  return (
    <FeedbackContext.Provider value={context}>
      <View
        style={{ flex: 1 }}
        pointerEvents={reloading ? 'none' : 'auto'}
        accessibilityElementsHidden={hideBackground}
        importantForAccessibility={hideBackground ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      <CenteredModal
        visible={modal != null || showUpdate}
        immediateHide={immediateHideModal}
        dismissOnBackdrop={modal != null && modal.dismissOnBackdrop !== false && !reloading}
        onRequestClose={modal != null ? cancelModal : blockUpdateBack}
        disableInteraction={reloading}
        contentContainerStyle={dialogPaddingStyle}
        onExited={() => {
          modalOverlayOpenRef.current = false
        }}
      >
        {modal != null ? (
          <FeedbackDialog
            standalone={false}
            options={modal}
            onCancel={cancelModal}
            onAction={(action) => {
              if (reloading) return
              dismissModal()
              void action.onPress?.()
            }}
          />
        ) : (
          updateModal?.content ?? null
        )}
      </CenteredModal>
      <AnimatedToastView
        toast={toast}
        reloading={reloading}
        dismissLabel={sharedMessages.dismiss}
        toneLabels={toneLabels}
        onDismissBackdrop={dismissToastOnBackdrop}
        onDismissBack={dismissToastOnBack}
      />
    </FeedbackContext.Provider>
  )
}

/** 获取根反馈主机公开的 Toast 与弹窗控制器。 */
export function useFeedback(): FeedbackContextValue {
  const context = useContext(FeedbackContext)
  if (context == null) {
    throw new Error('useFeedback 必须在 FeedbackHost 内调用。')
  }
  return context
}
