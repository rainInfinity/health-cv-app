/** 定义健康资料首次完善引导弹窗与检测前拦截弹窗正文样式，对齐 design-demo 视觉层级。 */

import styled from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'

/** 弹窗自定义正文纵向容器。 */
export const DialogBodyRoot = styled.View`
  align-items: stretch;
`

/** 顶部居中圆形状态徽章。 */
export const StatusBadge = styled.View<{ $tone: 'guide' | 'gate' }>`
  width: 52px;
  height: 52px;
  border-radius: 26px;
  align-self: center;
  align-items: center;
  justify-content: center;
  margin-top: 4px;
  margin-bottom: 12px;
  background-color: ${({ theme, $tone }) =>
    $tone === 'gate' ? 'rgba(221, 93, 125, 0.12)' : theme.colors.brand.subtle};
`

/** 居中引导或拦截说明文案。 */
export const LeadText = styled(AppText)`
  margin-bottom: 14px;
  text-align: center;
  font-size: 14px;
  line-height: 22px;
  color: ${({ theme }) => theme.colors.text.secondary};
`

/** 首次完善引导进度卡片。 */
export const ProgressCard = styled.View`
  padding: 12px 14px;
  border-radius: 14px;
  border-width: 1px;
  border-color: ${({ theme }) => theme.colors.border.default};
  background-color: ${({ theme }) => theme.colors.surface.canvas};
`

/** 检测前拦截缺失必填项卡片。 */
export const MissingBox = styled.View`
  padding: 12px 14px;
  border-radius: 14px;
  border-width: 1px;
  border-color: rgba(221, 93, 125, 0.22);
  background-color: rgba(221, 93, 125, 0.04);
`

/** 卡片头部元数据行。 */
export const CardMetaRow = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`

/** 卡片头部左侧标签。 */
export const CardMetaLabel = styled(AppText)`
  font-size: 12px;
  line-height: 18px;
  color: ${({ theme }) => theme.colors.text.secondary};
`

/** 卡片头部右侧强调数值。 */
export const CardMetaValue = styled(AppText)<{ $tone: 'guide' | 'gate' }>`
  font-size: 12px;
  line-height: 18px;
  font-weight: 600;
  font-variant: tabular-nums;
  color: ${({ theme, $tone }) =>
    $tone === 'gate' ? theme.colors.accent.roseMuted : theme.colors.brand.action};
`

/** 进度条灰色圆角轨道。 */
export const ProgressTrack = styled.View`
  height: 6px;
  margin-top: 8px;
  margin-bottom: 12px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.border.default};
  overflow: hidden;
`

/** 进度条填充容器，宽度按已完成比例控制。 */
export const ProgressFillWrap = styled.View`
  height: 100%;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  overflow: hidden;
`

/** 五项基本体征状态清单流式布局。 */
export const ChecklistWrap = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  gap: 8px;
`

/** 单个体征状态胶囊。 */
export const ChecklistItem = styled.View<{ $filled: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  border-width: ${({ $filled }) => ($filled ? 0 : 1)}px;
  border-color: ${({ theme }) => theme.colors.border.default};
  background-color: ${({ theme, $filled }) =>
    $filled ? theme.colors.brand.subtle : theme.colors.surface.default};
`

/** 清单胶囊左侧勾选或空心圆点。 */
export const CheckDot = styled.View<{ $filled: boolean }>`
  width: 14px;
  height: 14px;
  border-radius: 7px;
  align-items: center;
  justify-content: center;
  border-width: ${({ $filled }) => ($filled ? 0 : 1.5)}px;
  border-color: ${({ theme }) => theme.colors.border.default};
  background-color: ${({ theme, $filled }) =>
    $filled ? theme.colors.brand.action : 'transparent'};
`

/** 清单胶囊文字。 */
export const ChecklistLabel = styled(AppText)<{ $filled: boolean }>`
  font-size: 12px;
  line-height: 18px;
  font-weight: ${({ $filled }) => ($filled ? '500' : '400')};
  color: ${({ theme, $filled }) =>
    $filled ? theme.colors.brand.action : theme.colors.text.secondary};
`

/** 缺失项标签流式容器。 */
export const MissingTagsWrap = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
`

/** 单个缺失必填项玫红浅底胶囊。 */
export const MissingTag = styled.View`
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: rgba(221, 93, 125, 0.12);
`

/** 缺失项胶囊文字。 */
export const MissingTagText = styled(AppText)`
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.accent.roseMuted};
`
