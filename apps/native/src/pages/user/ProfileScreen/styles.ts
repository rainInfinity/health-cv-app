/** 定义个人资料只读展示页的开放平铺分组、图标徽章与三态胶囊样式。 */

import styled from 'styled-components/native'

export const OverviewBody = styled.View`
  gap: 16px;
  padding-top: 4px;
  padding-bottom: 32px;
`

export const HeroSection = styled.View`
  align-items: center;
  justify-content: center;
  padding-top: 14px;
  padding-bottom: 6px;
`

export const FlatGroup = styled.View`
  flex-direction: column;
`

export const FlatGroupHeader = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding-horizontal: 20px;
  padding-bottom: 8px;
`

export const EditEntryButton = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding-horizontal: 6px;
`

export const FlatSection = styled.View`
  background-color: ${({ theme }) => theme.colors.surface.default};
  border-top-width: 1px;
  border-bottom-width: 1px;
  border-color: rgba(230, 230, 230, 0.7);
  padding-horizontal: 20px;
`

export const DisplayRow = styled.View<{ $bordered?: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding-vertical: 10px;
  border-top-width: ${({ $bordered }) => ($bordered ? 1 : 0)}px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export type ItemIconTone = 'teal' | 'blue' | 'mint' | 'rose' | 'neutral'

export const ItemIconBadge = styled.View<{ $tone: ItemIconTone }>`
  width: 32px;
  height: 32px;
  border-radius: 10px;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme, $tone }) => {
    switch ($tone) {
      case 'blue':
        return '#E5EFF4'
      case 'mint':
        return '#DCF6F0'
      case 'rose':
        return '#FBEBEF'
      case 'neutral':
        return theme.colors.surface.subtle
      case 'teal':
      default:
        return theme.colors.brand.subtle
    }
  }};
`

export const GenderBadge = styled.View<{ $kind: 'male' | 'female' }>`
  flex-direction: row;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 6px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ $kind }) => ($kind === 'male' ? '#E5EFF4' : '#FBEBEF')};
`

export const HistorySubBlock = styled.View`
  padding-top: 14px;
  padding-bottom: 14px;
  border-top-width: 1px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export const StatusPill = styled.View<{ $tone: 'yes' | 'no' | 'unknown' }>`
  padding: 4px 12px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'yes') return '#FAE8ED'
    if ($tone === 'no') return theme.colors.brand.subtle
    return theme.colors.surface.subtle
  }};
`

export const NoteBlock = styled.View`
  margin-top: 6px;
  padding-top: 12px;
  border-top-width: 1px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export const NoteHeader = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 12px;
`

export const NoteBodyBox = styled.View`
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background-color: ${({ theme }) => theme.colors.surface.canvas};
`
