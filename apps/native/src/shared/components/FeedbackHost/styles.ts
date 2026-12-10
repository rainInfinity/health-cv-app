/** 定义全局 Toast 的遮罩、卡片、图标与正文布局。 */

import { Animated } from 'react-native'
import styled from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'

/** 在屏幕中央定位 Toast，不直接绘制背景色以便遮罩独立淡入淡出。 */
export const ToastOverlay = styled.View`
  flex: 1;
  justify-content: center;
  align-items: center;
  padding: ${({ theme }) => theme.spacing.md}px;
`

/** 覆盖全屏并隔离背景操作的半透明蒙版。 */
export const ToastBackdrop = styled(Animated.View)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background-color: ${({ theme }) => `${theme.colors.text.primary}54`};
`

/** 与 Demo 保持 196 dp 宽、1:1 比例及上图下文布局，支持缩放渐隐。 */
export const ToastSurface = styled(Animated.View)`
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.md}px;
  width: 196px;
  max-width: 100%;
  aspect-ratio: 1;
  padding: ${({ theme }) => `${theme.spacing.xs}px ${theme.spacing.xl}px`};
  border-width: 1px;
  border-style: solid;
  border-color: ${({ theme }) => theme.roles.feedback.border};
  border-radius: ${({ theme }) => theme.radius.lg}px;
  background-color: ${({ theme }) => theme.roles.feedback.background};
`

/** 包裹状态图标，在替换切换为非加载结果时执行轻微弹入。 */
export const ToastIconStage = styled(Animated.View)`
  width: 64px;
  height: 64px;
  align-items: center;
  justify-content: center;
`

/** Toast 正文居中换行，字号、行高和字重与 Demo 一致。 */
export const ToastCopy = styled(AppText)`
  width: 100%;
  text-align: center;
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
`
