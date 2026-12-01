/** 定义「关于」页品牌头、平铺列表、更新提示徽章与页脚样式。 */

import styled from 'styled-components/native'

/** 条目左侧图标底色语义。 */
export type AboutIconTone = 'teal' | 'mint' | 'blue' | 'neutral'

export const PageBody = styled.View`
  gap: 16px;
  padding-top: 8px;
  padding-bottom: 32px;
`

export const AboutHero = styled.View`
  align-items: center;
  padding: 18px 20px 6px;
`

export const VersionPill = styled.View`
  padding: 2px 10px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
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

export const StaticRow = styled.View<{ $bordered?: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: 12px;
  min-height: 54px;
  padding-vertical: 12px;
  border-top-width: ${({ $bordered }) => ($bordered ? 1 : 0)}px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export const ActionRow = styled.Pressable<{ $bordered?: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: 12px;
  min-height: 54px;
  padding-vertical: 12px;
  border-top-width: ${({ $bordered }) => ($bordered ? 1 : 0)}px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export const ItemIconBadge = styled.View<{ $tone: AboutIconTone }>`
  width: 32px;
  height: 32px;
  border-radius: 10px;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'mint') return '#DCF6F0'
    if ($tone === 'blue') return '#E5EFF4'
    if ($tone === 'neutral') return theme.colors.surface.subtle
    return theme.colors.brand.subtle
  }};
`

export const UpdatePill = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
`

export const UpdateDot = styled.View`
  width: 6px;
  height: 6px;
  border-radius: 3px;
  background-color: ${({ theme }) => theme.colors.accent.rose};
`

export const CopyIconWrap = styled.View`
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
`

export const AboutFooter = styled.View`
  align-items: center;
  gap: 4px;
  padding: 8px 20px 4px;
`
