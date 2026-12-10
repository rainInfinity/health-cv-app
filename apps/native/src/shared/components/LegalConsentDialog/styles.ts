/** 按 design-demo 定义协议同意弹窗的遮罩、顶部徽标、要点摘要与固定底部按钮布局。 */

import styled from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import {
  DialogSurface as FeedbackSurface,
  Overlay as FeedbackOverlay,
} from '@/shared/components/FeedbackDialog/styles'

/** 居中留白容器，保持左右 20 dp 留白；半透明遮罩与居中由外层 CenteredModal 统一承载。 */
export const Overlay = styled(FeedbackOverlay)`
  flex: 0;
  flex-shrink: 1;
  width: 100%;
  max-height: 100%;
  padding-horizontal: ${({ theme }) => theme.spacing.lg}px;
  background-color: transparent;
`

/** 协议弹窗主体卡片，裁切顶部径向渐变光晕并由子区分别管理滚动与固定操作。 */
export const DialogSurface = styled(FeedbackSurface)`
  gap: 0;
  padding: ${({ theme }) => `${theme.spacing.xl}px ${theme.spacing.lg}px ${theme.spacing.lg}px`};
  overflow: hidden;
`

/** 顶部盾牌徽标与居中标题，固定在正文滚动区上方。 */
export const DialogHeader = styled.View`
  flex-shrink: 0;
  align-items: center;
  margin-bottom: 14px;
`

/** 52×52 dp 品牌圆角盾牌徽标画布。 */
export const BadgeFrame = styled.View`
  width: 52px;
  height: 52px;
  align-items: center;
  justify-content: center;
`

/** 居中弹窗标题，保持 20/28 dp 字号与半粗字重并随系统字号放大行高。 */
export const DialogTitle = styled(AppText)<{ $fontScale: number }>`
  flex-shrink: 0;
  margin-top: 14px;
  font-size: ${({ theme }) => theme.typography.size.xl}px;
  line-height: ${({ theme, $fontScale }) => theme.typography.lineHeight.xl * $fontScale}px;
  font-weight: ${({ theme }) => theme.typography.weight.semibold};
  text-align: center;
`

/** 仅在整体高度受限时收缩滚动的正文容器，短内容自然包裹。 */
export const BodyScroll = styled.ScrollView`
  flex-grow: 0;
  flex-shrink: 1;
`

/** 引导段正文，支持内嵌可点击的协议链接文本。 */
export const LeadText = styled(AppText)<{ $fontScale: number }>`
  font-size: ${({ theme }) => theme.typography.roles.dialogBody.fontSize}px;
  line-height: ${({ theme, $fontScale }) => theme.typography.roles.dialogBody.lineHeight * $fontScale}px;
  color: ${({ theme }) => theme.colors.text.primary};
`

/** 内嵌在段落中的深青协议链接文字，继承外层字号与行高。 */
export const InlineLink = styled.Text`
  color: ${({ theme }) => theme.colors.brand.action};
  font-weight: ${({ theme }) => theme.typography.weight.medium};
`

/** 三项核心要点摘要浅灰容器。 */
export const PointsBox = styled.View`
  margin-top: ${({ theme }) => theme.spacing.sm}px;
  padding: 12px 14px;
  gap: 10px;
  border-radius: 14px;
  border-width: 1px;
  border-color: ${({ theme }) => theme.colors.border.default};
  background-color: ${({ theme }) => theme.colors.surface.canvas};
`

/** 单条要点行：左侧品牌青圆点与右侧标题／说明对齐。 */
export const PointRow = styled.View`
  flex-direction: row;
  align-items: flex-start;
  gap: 10px;
`

/** 与要点首行垂直居中的 6 dp 品牌圆点。 */
export const PointDot = styled.View<{ $fontScale: number }>`
  width: 6px;
  height: 6px;
  border-radius: 3px;
  margin-top: ${({ $fontScale }) => Math.max(4, (19 * $fontScale - 6) / 2)}px;
  background-color: ${({ theme }) => theme.colors.brand.primary};
`

/** 单条要点的右侧文案列。 */
export const PointCopy = styled.View`
  flex: 1;
  min-width: 0;
  gap: 2px;
`

/** 要点小标题（13/19 dp、半粗）。 */
export const PointTitle = styled(AppText)<{ $fontScale: number }>`
  font-size: 13px;
  line-height: ${({ $fontScale }) => 19 * $fontScale}px;
  font-weight: ${({ theme }) => theme.typography.weight.semibold};
  color: ${({ theme }) => theme.colors.text.primary};
`

/** 要点说明正文（12/18 dp、次要文字色）。 */
export const PointBody = styled(AppText)<{ $fontScale: number }>`
  font-size: ${({ theme }) => theme.typography.size.xs}px;
  line-height: ${({ $fontScale }) => 18 * $fontScale}px;
  color: ${({ theme }) => theme.colors.text.secondary};
`

/** 摘要下方的仅浏览补充说明（12/18 dp、辅助文字色）。 */
export const FootnoteText = styled(AppText)<{ $fontScale: number }>`
  margin-top: 10px;
  font-size: ${({ theme }) => theme.typography.size.xs}px;
  line-height: ${({ $fontScale }) => 18 * $fontScale}px;
  color: ${({ theme }) => theme.colors.text.muted};
`

/** 固定在滚动区下方的主次双操作区。 */
export const DialogActions = styled.View`
  flex-shrink: 0;
  margin-top: ${({ theme }) => theme.spacing.md}px;
  gap: 10px;
`
