/** 提供原生驱动的按压轻度缩放与松手回弹反馈；禁用态及减少动态效果下保持静止。 */

import { useEffect, useRef } from 'react'
import {
  Animated,
  Easing,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native'

import { UI_MOTION, useReducedMotion } from '@/shared/motion'

/** 描述按压微缩反馈容器的缩放幅度、可选透明度与布局样式参数。 */
export interface PressableScaleProps extends Omit<PressableProps, 'style'> {
  /** 按下时的目标缩放比例，默认 0.98。 */
  activeScale?: number
  /** 可选按下时的目标透明度（用于替代硬切透明度的卡片按压反馈）。 */
  activeOpacity?: number
  /** 外层动画容器样式（如 flex、flexBasis、width、margin 等布局属性）。 */
  containerStyle?: StyleProp<ViewStyle>
  /** 内层 Pressable 样式。 */
  style?: PressableProps['style']
  /** 外部已知的减少动态效果偏好；省略时自动监听系统设置。 */
  reducedMotion?: boolean
}

/** 用 Animated.View 包装 Pressable，在 UI 线程执行轻度按压缩放与回弹。 */
export function PressableScale({
  activeScale = 0.98,
  activeOpacity,
  containerStyle,
  style,
  disabled,
  reducedMotion: reducedMotionProp,
  onPressIn,
  onPressOut,
  children,
  ...pressableProps
}: PressableScaleProps) {
  const reducedMotion = useReducedMotion(reducedMotionProp)
  const scale = useRef(new Animated.Value(1)).current
  const opacity = useRef(new Animated.Value(1)).current
  const runningRef = useRef<Animated.CompositeAnimation | null>(null)
  const inactive = Boolean(disabled) || reducedMotion

  useEffect(() => {
    if (!inactive) return
    runningRef.current?.stop()
    runningRef.current = null
    scale.setValue(1)
    opacity.setValue(1)
  }, [inactive, opacity, scale])

  useEffect(() => () => {
    runningRef.current?.stop()
  }, [])

  /** 按下时执行 80ms 原生驱动微缩（及可选轻透明度变化）。 */
  function handlePressIn(event: GestureResponderEvent): void {
    if (!inactive) {
      runningRef.current?.stop()
      const animations = [
        Animated.timing(scale, {
          toValue: activeScale,
          duration: UI_MOTION.pressInMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]
      if (activeOpacity != null) {
        animations.push(
          Animated.timing(opacity, {
            toValue: activeOpacity,
            duration: UI_MOTION.pressInMs,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        )
      }
      const animation = animations.length === 1 ? animations[0] : Animated.parallel(animations)
      runningRef.current = animation
      animation.start()
    }
    onPressIn?.(event)
  }

  /** 松手或取消时执行 140ms 原生驱动平滑回弹。 */
  function handlePressOut(event: GestureResponderEvent): void {
    if (!inactive) {
      runningRef.current?.stop()
      const animations = [
        Animated.timing(scale, {
          toValue: 1,
          duration: UI_MOTION.pressOutMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]
      if (activeOpacity != null) {
        animations.push(
          Animated.timing(opacity, {
            toValue: 1,
            duration: UI_MOTION.pressOutMs,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        )
      }
      const animation = animations.length === 1 ? animations[0] : Animated.parallel(animations)
      runningRef.current = animation
      animation.start()
    }
    onPressOut?.(event)
  }

  return (
    <Animated.View
      style={[
        containerStyle,
        { transform: [{ scale }] },
        activeOpacity != null ? { opacity } : null,
      ]}
    >
      <Pressable
        {...pressableProps}
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  )
}
