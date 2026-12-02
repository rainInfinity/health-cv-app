/** 定义全局弹窗和页面内弹层共用的对话框外观。 */

import styled from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'

/** 覆盖宿主并隔离浮层外部触控，留白与设计稿 #sheet-overlay 一致。 */
export const Overlay = styled.View`
  flex: 1;
  justify-content: center;
  padding: ${({ theme }) => `${theme.spacing.xl}px ${theme.spacing.md}px`};
  background-color: rgba(38, 38, 38, 0.32);
`

/** 限制对话框宽度并采用统一浮层层级。 */
export const DialogSurface = styled.View`
  position: relative;
  width: 100%;
  max-width: 420px;
  align-self: center;
  gap: ${({ theme }) => theme.spacing.md}px;
  padding: ${({ theme }) => theme.spacing.xl}px;
  border-width: 1px;
  border-style: solid;
  border-color: ${({ theme }) => theme.roles.feedback.border};
  border-radius: ${({ theme }) => theme.radius.lg}px;
  background-color: ${({ theme }) => theme.roles.feedback.background};
`

/** 居中弹窗标题行；带关闭按钮时保留对称水平留白避免与右上角按钮重叠。 */
export const DialogHeader = styled.View<{ $hasClose?: boolean }>`
  min-height: 28px;
  justify-content: center;
  align-items: center;
  padding-horizontal: ${({ $hasClose }) => ($hasClose ? 28 : 0)}px;
`

/** 统一弹窗居中标题，使用 20/28 dp 字号与半粗字重对齐设计稿。 */
export const DialogTitle = styled(AppText)<{ $fontScale: number }>`
  font-size: ${({ theme }) => theme.typography.size.xl}px;
  line-height: ${({ theme, $fontScale }) => theme.typography.lineHeight.xl * $fontScale}px;
  font-weight: ${({ theme }) => theme.typography.weight.semibold};
  text-align: center;
`

/** 右上角关闭按钮保持 48 dp 原生触控区，圆心距右上角 24 dp。 */
export const DialogCloseButton = styled.Pressable`
  position: absolute;
  top: 0px;
  right: 0px;
  z-index: 1;
  width: ${({ theme }) => theme.icon.touchTarget}px;
  height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
`

/** 常驻 28 dp 浅灰圆形视觉底，距弹窗上／右边各 10 dp。 */
export const DialogCloseCircle = styled.View<{ $pressed: boolean }>`
  width: 28px;
  height: 28px;
  border-radius: 14px;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme, $pressed }) =>
    $pressed ? theme.colors.border.default : theme.colors.surface.subtle};
`

/** 弹窗说明正文，使用 14/24 dp 对齐设计稿 #sheet-content。 */
export const DialogMessage = styled(AppText)<{ $fontScale: number }>`
  font-size: ${({ theme }) => theme.typography.size.sm}px;
  line-height: ${({ theme, $fontScale }) => theme.typography.lineHeight.md * $fontScale}px;
  font-weight: ${({ theme }) => theme.typography.weight.regular};
`

/** 为长正文提供可滚动且可收缩的内容区。 */
export const DialogMessageScroll = styled.ScrollView`
  flex-shrink: 1;
`

/** 保持多个操作之间的统一间距，并与上方正文拉开 20 dp 视觉距离。 */
export const DialogActions = styled.View`
  gap: ${({ theme }) => theme.spacing.sm}px;
  margin-top: ${({ theme }) => theme.spacing.xxs}px;
`
