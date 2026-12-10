/** 定义共享操作按钮的主题化样式组件。 */

import styled from 'styled-components/native'
import Svg from 'react-native-svg'

/** 按钮视觉表面及其禁用、次要语义；内边距由 ButtonContent 承载，确保绝对定位渐变铺满整颗按钮无裁切边。 */
export const ButtonRoot = styled.View<{ $disabled: boolean; $secondary: boolean; $danger: boolean }>`
  width: 100%;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  border-width: ${({ $secondary }) => ($secondary ? 1 : 0)}px;
  border-color: ${({ theme, $disabled, $secondary }) =>
    $disabled
      ? theme.colors.border.default
      : $secondary
        ? theme.roles.button.secondary.border
        : 'transparent'};
  border-radius: ${({ theme }) => theme.radius.pill}px;
  overflow: hidden;
  background-color: ${({ theme, $disabled, $secondary, $danger }) =>
    $disabled
      ? theme.roles.button.disabled.background
      : $secondary
        ? theme.roles.button.secondary.background
        : $danger
          ? theme.roles.button.danger.background
          : theme.roles.button.primary.background};
  opacity: ${({ $disabled }) => ($disabled ? 0.72 : 1)};
`

/** 将品牌渐变铺满按钮，使用 viewBox 与百分比坐标首帧即绘且不拦截触控。 */
export const ButtonGradient = styled(Svg)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
`

/** 让按钮文字、装饰图标和加载反馈按需换行并保持居中。 */
export const ButtonContent = styled.View`
  width: 100%;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  padding: ${({ theme }) => theme.spacing.sm}px ${({ theme }) => theme.spacing.md}px;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.xs}px;
`

/** 显示可缩放且可换行的按钮名称。 */
export const ButtonLabel = styled.Text<{ $disabled: boolean; $secondary: boolean; $danger: boolean }>`
  flex-shrink: 1;
  color: ${({ theme, $disabled, $secondary, $danger }) =>
    $disabled
      ? theme.roles.button.disabled.foreground
      : $secondary
        ? theme.roles.button.secondary.foreground
        : $danger
          ? theme.roles.button.danger.foreground
          : theme.roles.button.primary.foreground};
  font-size: ${({ theme }) => theme.typography.size.md}px;
  line-height: ${({ theme }) => theme.typography.lineHeight.md}px;
  font-weight: ${({ theme }) => theme.typography.weight.semibold};
  text-align: center;
`

/** 隐藏装饰图标的布局槽，不参与控件无障碍名称。 */
export const IconSlot = styled.View`
  align-items: center;
  justify-content: center;
`
