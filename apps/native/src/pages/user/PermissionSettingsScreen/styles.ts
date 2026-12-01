/** 定义权限设置平铺分组、条目图标徽章与三态状态胶囊样式。 */

import styled from 'styled-components/native'

/** 权限项状态徽章配色语义。 */
export type PermissionBadgeTone = 'granted' | 'neutral' | 'denied'

/** 权限项左侧图标底色语义。 */
export type PermissionIconTone = 'teal' | 'mint' | 'neutral'

export const PageBody = styled.View`
  gap: 16px;
  padding-top: 8px;
  padding-bottom: 32px;
`

export const FlatGroup = styled.View`
  flex-direction: column;
`

export const GroupTitleWrap = styled.View`
  padding-horizontal: 20px;
  padding-bottom: 8px;
`

export const FlatSection = styled.View`
  background-color: ${({ theme }) => theme.colors.surface.default};
  border-top-width: 1px;
  border-bottom-width: 1px;
  border-color: rgba(230, 230, 230, 0.7);
  padding-horizontal: 20px;
  padding-vertical: 2px;
`

export const PermissionItemButton = styled.Pressable<{ $bordered?: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: 12px;
  min-height: 64px;
  padding-vertical: 12px;
  border-top-width: ${({ $bordered }) => ($bordered ? 1 : 0)}px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export const ItemIconBadge = styled.View<{ $tone: PermissionIconTone }>`
  width: 32px;
  height: 32px;
  border-radius: 10px;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'mint') return '#DCF6F0'
    if ($tone === 'neutral') return theme.colors.surface.subtle
    return theme.colors.brand.subtle
  }};
`

export const ItemCopy = styled.View`
  flex: 1;
  gap: 2px;
`

export const StatusBadge = styled.View<{ $tone: PermissionBadgeTone }>`
  padding: 3px 10px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'granted') return 'rgba(22, 131, 107, 0.12)'
    if ($tone === 'denied') return 'rgba(197, 72, 104, 0.12)'
    return theme.colors.surface.subtle
  }};
`

export const FootnoteWrap = styled.View`
  margin-top: -4px;
  padding-horizontal: 20px;
`
