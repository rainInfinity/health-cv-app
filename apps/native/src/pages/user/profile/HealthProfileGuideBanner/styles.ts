/** 定义首页与功能页顶部共用的健康资料未完善轻量引导条样式。 */

import styled from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'

/** 外层阴影包装，避免 Android 阴影与内层圆角裁剪产生矩形边。 */
export const BannerShadowWrap = styled.View`
  border-radius: 16px;
`

/** 引导条可点击表面，使用浅青描边与圆角裁剪承载背景渐变。 */
export const BannerSurface = styled.Pressable`
  position: relative;
  overflow: hidden;
  border-radius: 16px;
  border-width: 1px;
  border-color: rgba(10, 182, 192, 0.26);
  background-color: ${({ theme }) => theme.colors.surface.default};
`

/** 绝对定位的背景渐变层。 */
export const BannerGradientFill = styled.View`
  position: absolute;
  top: 0px;
  right: 0px;
  bottom: 0px;
  left: 0px;
`

/** 引导条水平内容行。 */
export const BannerRow = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
`

/** 左侧剪贴板线性图标浅青圆角底。 */
export const BannerIconBox = styled.View`
  width: 34px;
  height: 34px;
  border-radius: 10px;
  align-items: center;
  justify-content: center;
  background-color: rgba(10, 182, 192, 0.14);
`

/** 中间标题、进度胶囊与缺失项摘要纵向容器。 */
export const BannerCopy = styled.View`
  flex: 1;
  min-width: 0px;
  gap: 2px;
`

/** 标题与进度胶囊同行容器。 */
export const BannerHead = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 6px;
`

/** 引导条主标题。 */
export const BannerTitle = styled(AppText)`
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
`

/** 已完成数量进度胶囊。 */
export const ProgressPill = styled.View`
  padding: 1px 6px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: rgba(10, 182, 192, 0.16);
`

/** 进度胶囊数字文本。 */
export const ProgressPillText = styled(AppText)`
  font-size: 11px;
  line-height: 16px;
  font-weight: 600;
  font-variant: tabular-nums;
  color: ${({ theme }) => theme.colors.brand.action};
`

/** 缺失项单行摘要。 */
export const BannerDesc = styled(AppText)`
  font-size: 12px;
  line-height: 17px;
  color: ${({ theme }) => theme.colors.text.secondary};
`

/** 右侧“去完善”跳转提示组。 */
export const BannerCta = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
`

/** 右侧“去完善”文案。 */
export const BannerCtaText = styled(AppText)`
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.brand.action};
`
