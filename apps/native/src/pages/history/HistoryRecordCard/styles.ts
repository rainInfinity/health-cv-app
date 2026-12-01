/** 单条独立白底细边框无阴影卡片样式；来源标签配色仅区分采集方式与模式。 */
import styled from 'styled-components/native'
import type { HistorySourceTagTone } from '../historyModel'

export const CardFrame = styled.View`
  border-width: 1px;
  border-color: #EFEFEF;
  border-radius: 18px;
  background-color: ${({ theme }) => theme.colors.surface.default};
  overflow: hidden;
`

export const PressableRow = styled.Pressable`
  min-height: 68px;
  padding: 12px 16px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`

export const StaticRow = styled.View`
  min-height: 68px;
  padding: 12px 16px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`

export const DateColumn = styled.View`
  flex: 1;
  min-width: 0;
  gap: 4px;
`

export const MetaRow = styled.View`
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
`

export const TagsRow = styled.View`
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
`

export const SourceTagBadge = styled.View<{ $tone: HistorySourceTagTone }>`
  padding: 1px 6px;
  border-radius: 4px;
  border-width: 1px;
  border-color: ${({ $tone }) => ($tone === 'active' ? '#9BD5D9' : 'transparent')};
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'fingertip') return theme.colors.brand.subtle
    if ($tone === 'face') return 'rgba(46, 111, 145, 0.12)'
    if ($tone === 'passive') return 'rgba(221, 93, 125, 0.12)'
    return theme.colors.surface.default
  }};
`

export const ReadingColumn = styled.View`
  align-items: flex-end;
  flex-shrink: 0;
`

export const ChevronSpacer = styled.View`
  width: 16px;
  height: 16px;
  flex-shrink: 0;
`
