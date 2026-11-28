/** 按设计稿组织更新弹窗，滚动正文与状态、操作分别持有布局空间。 */

import styled from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import { DialogSurface as FeedbackSurface } from '@/shared/components/FeedbackDialog/styles'

export { Overlay } from '@/shared/components/FeedbackDialog/styles'

/** 仅覆盖更新表面的间距，不改变普通业务弹窗。 */
export const DialogSurface = styled(FeedbackSurface)`
  gap: 0;
  padding: ${({ theme }) => theme.spacing.xl + theme.spacing.xxs}px ${({ theme }) => theme.spacing.xl}px ${({ theme }) => theme.spacing.md}px;
  overflow: hidden;
`

/** 图形和标题固定在滚动区上方，按内容自然增高。 */
export const DialogHeader = styled.View`
  flex-shrink: 0;
  align-items: center;
  margin-bottom: ${({ theme }) => theme.spacing.lg}px;
`

/** 状态底图与线性图标共用居中画布。 */
export const ArtworkFrame = styled.View`
  width: ${({ theme }) => theme.layout.updateDialog.artworkSize}px;
  height: ${({ theme }) => theme.layout.updateDialog.artworkSize}px;
  align-items: center;
  justify-content: center;
`

/** 使用更新标题角色，保留系统字号对应的行高。 */
export const DialogTitle = styled(AppText)<{ $fontScale: number }>`
  flex-shrink: 0;
  margin-top: ${({ theme }) => theme.spacing.lg}px;
  font-size: ${({ theme }) => theme.typography.roles.dialogTitle.fontSize}px;
  line-height: ${({ theme, $fontScale }) => theme.typography.roles.dialogTitle.lineHeight * $fontScale}px;
  font-weight: ${({ theme }) => theme.typography.roles.dialogTitle.fontWeight};
  text-align: center;
`

/** 关闭图形保持右上角定位和至少 48 dp 的触控区域。 */
export const CloseButton = styled.Pressable`
  position: absolute;
  top: ${({ theme }) => theme.spacing.xs}px;
  right: ${({ theme }) => theme.spacing.xs}px;
  min-width: ${({ theme }) => theme.icon.touchTarget}px;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
`

/** 不主动撑高短说明，只有整体高度受限时才收缩滚动。 */
export const UpdateBody = styled.ScrollView`
  flex-grow: 0;
  flex-shrink: 1;
`

/** 版本标识和版本号采用居中层级。 */
export const VersionGroup = styled.View`
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xxs}px;
`

/** 说明与版本之间保留独立分隔和内边距。 */
export const ReleaseNotes = styled.View`
  margin-top: ${({ theme }) => theme.spacing.xl}px;
  padding-top: ${({ theme }) => theme.spacing.lg}px;
  border-top-width: 1px;
  border-top-color: ${({ theme }) => theme.roles.divider};
`

/** 说明段落保持固定的列表间距。 */
export const NotesList = styled.View`
  margin-top: ${({ theme }) => theme.spacing.sm}px;
  gap: ${({ theme }) => theme.spacing.xs}px;
`

/** 项目标记和真实段落同行，长文本只在正文内换行。 */
export const NoteRow = styled.View`
  flex-direction: row;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing.sm}px;
  padding-left: ${({ theme }) => theme.spacing.xxs}px;
`

/** 标记对齐首行中央，不以普通文字字符占用排版宽度。 */
export const NoteMarker = styled.View<{ $fontScale: number }>`
  width: ${({ theme }) => theme.spacing.xxs}px;
  height: ${({ theme }) => theme.spacing.xxs}px;
  border-radius: ${({ theme }) => theme.radius.sm}px;
  margin-top: ${({ theme, $fontScale }) => (theme.typography.roles.dialogBody.lineHeight * $fontScale - theme.spacing.xxs) / 2}px;
  background-color: ${({ theme }) => theme.colors.brand.action};
`

/** 紧凑说明使用主题文字角色和原生换行。 */
export const NoteText = styled(AppText)<{ $fontScale: number }>`
  flex: 1;
  font-size: ${({ theme }) => theme.typography.roles.dialogBody.fontSize}px;
  line-height: ${({ theme, $fontScale }) => theme.typography.roles.dialogBody.lineHeight * $fontScale}px;
  font-weight: ${({ theme }) => theme.typography.roles.dialogBody.fontWeight};
`

/** 下载反馈固定在正文下方，不随说明滚动。 */
export const DownloadSection = styled.View`
  flex-shrink: 0;
  margin-top: ${({ theme }) => theme.spacing.xl}px;
`

/** 状态和百分比分列，始终保留真实比例的空间。 */
export const StatusRow = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.xs}px;
`

/** 加载圈与状态文字作为同一组换行。 */
export const StatusLabel = styled.View`
  flex-direction: row;
  flex-shrink: 1;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs}px;
`

/** 进度轨道仅承载已知总量的真实比例。 */
export const ProgressTrack = styled.View`
  height: ${({ theme }) => theme.layout.updateDialog.progressHeight}px;
  margin-top: ${({ theme }) => theme.spacing.sm}px;
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
`

/** 实际下载比例控制渐变层宽度，不通过计时推进。 */
export const ProgressFill = styled.View`
  height: 100%;
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radius.pill}px;
`

/** 下载量与辅助说明沿用紧凑字号，禁止被正文挤压。 */
export const BytesText = styled(AppText).attrs({ variant: 'caption', tone: 'muted' })`
  flex-shrink: 0;
  margin-top: ${({ theme }) => theme.spacing.xs}px;
`

/** 提示随真实阶段出现，不参与滚动高度分配。 */
export const HintText = styled(AppText).attrs({ variant: 'caption', tone: 'muted' })`
  flex-shrink: 0;
  margin-top: ${({ theme }) => theme.spacing.md}px;
`

/** 忙碌与失败使用主题派生浅色块，真实原因始终保留。 */
export const Notice = styled.View<{ $error: boolean }>`
  flex-shrink: 0;
  margin-top: ${({ theme }) => theme.spacing.md}px;
  padding: ${({ theme }) => theme.spacing.sm}px;
  gap: ${({ theme }) => theme.spacing.xxs}px;
  border-radius: ${({ theme }) => theme.spacing.sm}px;
  background-color: ${({ theme, $error }) => $error ? `${theme.colors.feedback.error}12` : theme.colors.brand.subtle};
`

/** 主次操作始终固定在可用区域内。 */
export const DialogActions = styled.View`
  flex-shrink: 0;
  margin-top: ${({ theme }) => theme.spacing.xl}px;
  gap: ${({ theme }) => theme.spacing.xxs}px;
`

/** 更新专用次操作不改变共享按钮的全局边框语义。 */
export const SecondaryAction = styled.Pressable<{ $outlined: boolean }>`
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => theme.spacing.xs}px;
  border-width: ${({ $outlined }) => $outlined ? 1 : 0}px;
  border-color: ${({ theme }) => theme.colors.border.default};
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme, $outlined }) => $outlined ? theme.colors.surface.default : 'transparent'};
`
