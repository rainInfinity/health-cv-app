/** 提供具备触控、按压微缩、禁用、加载和无障碍反馈的共享操作按钮。 */

import { useId, type ReactNode } from 'react'
import { type PressableProps } from 'react-native'
import { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useTheme } from 'styled-components/native'

import { LoadingIndicator } from '@/shared/components/LoadingIndicator'
import { PressableScale } from '@/shared/components/PressableScale'

import { ButtonContent, ButtonGradient, ButtonLabel, ButtonRoot, IconSlot } from './styles'

/** 描述共享按钮的语义、加载状态和图标内容。 */
export interface ActionButtonProps extends Omit<PressableProps, 'children' | 'disabled' | 'onPress' | 'style'> {
  /** 按钮可见且用于默认无障碍名称的操作文本。 */
  label: string
  /** 禁用当前操作，且向辅助技术公开禁用状态。 */
  disabled?: boolean
  /** 可选保留淡化渐变；仅改变外观，仍保持真实禁用语义。 */
  disabledAppearance?: 'neutral' | 'gradient'
  /** 使用白色表面和品牌边界的次要按钮样式。 */
  secondary?: boolean
  /** 使用危险操作渐变样式。 */
  danger?: boolean
  /** 显示处理中反馈并阻止重复按压。 */
  loading?: boolean
  /** 与可见文本配合显示的装饰图标。 */
  icon?: ReactNode
  /** 图标位于文字前方或后方。 */
  iconPosition?: 'leading' | 'trailing'
  /** 覆盖可见文本的辅助技术名称。 */
  accessibilityLabel?: string
  /** 辅助技术在名称后朗读的操作说明。 */
  accessibilityHint?: string
  /** 用户手动触发的界面操作。 */
  onPress: () => void
}

/** 将 CSS 角度（0 度向上、顺时针增加）换算为 SVG 百分比渐变端点，避免首帧等待 onLayout。 */
function gradientAngleToPercent(angle: number): { x1: string; y1: string; x2: string; y2: string } {
  const radians = (angle * Math.PI) / 180
  const dx = Math.sin(radians)
  const dy = -Math.cos(radians)
  return {
    x1: `${((0.5 - dx * 0.5) * 100).toFixed(2)}%`,
    y1: `${((0.5 - dy * 0.5) * 100).toFixed(2)}%`,
    x2: `${((0.5 + dx * 0.5) * 100).toFixed(2)}%`,
    y2: `${((0.5 + dy * 0.5) * 100).toFixed(2)}%`,
  }
}

/** 渲染至少 48 dp、首帧即显完整渐变且按压平滑微缩的共享按钮。 */
export function ActionButton({
  label,
  disabled = false,
  disabledAppearance = 'neutral',
  secondary = false,
  danger = false,
  loading = false,
  icon,
  iconPosition = 'leading',
  accessibilityLabel,
  accessibilityHint,
  onPress,
  ...pressableProps
}: ActionButtonProps) {
  const theme = useTheme()
  const gradientId = useId()
  const recipe = danger ? theme.roles.button.danger.gradient : theme.roles.button.primary.gradient
  const coords = gradientAngleToPercent(recipe.angle)
  const unavailable = disabled || loading
  // Android 需整体混合重叠的底色、渐变和白字，避免禁用透明度逐层叠加后偏深。
  const dimmedGradient = disabled && !loading && !secondary && disabledAppearance === 'gradient'
  const color = secondary
    ? theme.roles.button.secondary.foreground
    : loading
      ? danger ? theme.roles.button.danger.foreground : theme.roles.button.primary.foreground
      : unavailable && !dimmedGradient
        ? theme.roles.button.disabled.foreground
        : danger
          ? theme.roles.button.danger.foreground
          : theme.roles.button.primary.foreground
  const iconContent = icon == null ? null : (
    <IconSlot accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {icon}
    </IconSlot>
  )

  return (
    <PressableScale
      {...pressableProps}
      activeScale={0.985}
      containerStyle={{ width: '100%' }}
      needsOffscreenAlphaCompositing={dimmedGradient || pressableProps.needsOffscreenAlphaCompositing}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: unavailable, busy: loading }}
      disabled={unavailable}
      onPress={onPress}
    >
      {({ pressed }) => (
        <ButtonRoot
          $disabled={disabled && !loading && !dimmedGradient}
          $secondary={secondary}
          $danger={danger}
          style={dimmedGradient
            ? { opacity: 0.45 }
            : pressed && !unavailable
              ? {
                  backgroundColor: secondary
                    ? theme.colors.brand.subtle
                    : danger
                      ? theme.roles.button.danger.background
                      : theme.roles.button.primary.pressed,
                }
              : undefined}
        >
          {!secondary && (loading || !unavailable || dimmedGradient) && (
            <ButtonGradient
              width="100%"
              height="100%"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              pointerEvents="none"
              opacity={loading ? 1 : pressed ? 0.78 : 1}
            >
              <Defs>
                <LinearGradient id={gradientId} x1={coords.x1} y1={coords.y1} x2={coords.x2} y2={coords.y2}>
                  {recipe.colors.map((stopColor, index) => (
                    <Stop key={index} offset={recipe.locations[index]} stopColor={stopColor} />
                  ))}
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={100} height={100} fill={`url(#${gradientId})`} />
            </ButtonGradient>
          )}
          <ButtonContent>
            {loading && (
              <LoadingIndicator color={secondary ? undefined : color} size={theme.icon.compact} />
            )}
            {!loading && iconPosition === 'leading' && iconContent}
            <ButtonLabel $disabled={disabled && !loading && !dimmedGradient} $secondary={secondary} $danger={danger}>
              {label}
            </ButtonLabel>
            {!loading && iconPosition === 'trailing' && iconContent}
          </ButtonContent>
        </ButtonRoot>
      )}
    </PressableScale>
  )
}
