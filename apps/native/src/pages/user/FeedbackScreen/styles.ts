/** 定义意见反馈页的去卡片化全宽平铺样式与评论回复式历史列表布局。 */

import { SafeAreaView } from 'react-native-safe-area-context'
import styled from 'styled-components/native'

export const ScreenSurface = styled(SafeAreaView)`
  flex: 1;
  background-color: ${({ theme }) => theme.colors.surface.canvas};
`

export const TopGlowOverlay = styled.View`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 148px;
`

export const TopBar = styled.View`
  height: 52px;
  padding-horizontal: 12px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
`

export const BackButton = styled.Pressable`
  width: 48px;
  height: 48px;
  align-items: center;
  justify-content: center;
`

export const TopBarSpacer = styled.View`
  width: 48px;
  height: 48px;
`

export const PageBody = styled.View`
  gap: 16px;
  padding-top: 8px;
  padding-bottom: 32px;
`

export const FlatGroup = styled.View`
  flex-direction: column;
`

export const SectionHead = styled.View`
  flex-direction: row;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding-horizontal: 20px;
  padding-bottom: 8px;
`

export const FlatSection = styled.View`
  background-color: ${({ theme }) => theme.colors.surface.default};
  border-top-width: 1px;
  border-bottom-width: 1px;
  border-color: rgba(230, 230, 230, 0.7);
`

export const FieldSection = styled(FlatSection)`
  padding: 12px 20px;
`

export const HistoryToggleButton = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 12px 20px;
`

export const HistoryIconBadge = styled.View`
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
  align-items: center;
  justify-content: center;
`

export const HistoryToggleCopy = styled.View`
  flex: 1;
  min-width: 0;
  flex-direction: row;
  align-items: baseline;
  gap: 8px;
`

export const HistoryToggleState = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 4px;
`

export const HistoryChevronWrap = styled.View<{ $expanded: boolean }>`
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  transform: ${({ $expanded }) => ($expanded ? 'rotate(180deg)' : 'rotate(0deg)')};
`

export const HistoryPanel = styled.View`
  border-top-width: 1px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export const HistoryStateBox = styled.View`
  min-height: 204px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding-vertical: 16px;
`

export const HistoryRetryButton = styled.Pressable`
  min-height: 36px;
  padding: 6px 14px;
  border-radius: 9999px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
  align-items: center;
  justify-content: center;
`

export const ThreadItem = styled.View<{ $first: boolean }>`
  padding-vertical: 12px;
  border-top-width: ${({ $first }) => ($first ? 0 : 1)}px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export const ThreadHead = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`

export const ThreadAuthor = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
`

export const UserBadge = styled.View`
  width: 22px;
  height: 22px;
  border-radius: 11px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
  align-items: center;
  justify-content: center;
`

export const StatusPill = styled.View<{ $replied: boolean }>`
  padding: 2px 8px;
  border-radius: 9999px;
  background-color: ${({ theme, $replied }) =>
    ($replied ? theme.colors.brand.subtle : theme.colors.surface.subtle)};
`

export const ReplyBox = styled.View`
  margin-top: 10px;
  margin-left: 10px;
  padding: 10px 12px;
  border-left-width: 2.5px;
  border-left-color: ${({ theme }) => theme.colors.brand.primary};
  border-top-right-radius: 10px;
  border-bottom-right-radius: 10px;
  background-color: ${({ theme }) => theme.colors.surface.canvas};
`

export const ReplyHead = styled.View`
  flex-direction: row;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
`

export const LoadMoreButton = styled.Pressable`
  min-height: 36px;
  margin-top: 6px;
  padding: 6px 12px;
  border-radius: 8px;
  align-items: center;
  justify-content: center;
`

export const HistoryFooterStatus = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  margin-top: 4px;
`

export const CategoryRow = styled.View`
  flex-direction: row;
  gap: 10px;
`

export const CategoryOption = styled.Pressable<{ $selected: boolean }>`
  flex: 1;
  min-height: 40px;
  padding: 8px 6px;
  border-width: 1px;
  border-color: ${({ theme, $selected }) =>
    ($selected ? theme.colors.brand.action : 'transparent')};
  border-radius: 10px;
  background-color: ${({ theme, $selected }) =>
    ($selected ? theme.colors.brand.subtle : theme.colors.surface.canvas)};
  align-items: center;
  justify-content: center;
`

export const EmailInputField = styled.TextInput<{ $focused: boolean; $invalid: boolean }>`
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border-width: 1px;
  border-color: ${({ theme, $focused, $invalid }) => {
    if ($invalid) return theme.colors.feedback.error
    if ($focused) return theme.colors.brand.action
    return 'transparent'
  }};
  border-radius: 10px;
  background-color: ${({ theme, $focused, $invalid }) => {
    if ($invalid) return '#FDF7F9'
    if ($focused) return theme.colors.surface.default
    return theme.colors.surface.canvas
  }};
  color: ${({ theme }) => theme.colors.text.primary};
  font-size: 14px;
  line-height: 20px;
`

export const TextareaWrap = styled.View<{ $focused: boolean }>`
  position: relative;
  height: 160px;
  border-width: 1px;
  border-color: ${({ theme, $focused }) =>
    ($focused ? theme.colors.brand.action : 'transparent')};
  border-radius: 10px;
  background-color: ${({ theme, $focused }) =>
    ($focused ? theme.colors.surface.default : theme.colors.surface.canvas)};
`

export const ContentTextarea = styled.TextInput`
  flex: 1;
  padding: 12px 12px 30px 12px;
  color: ${({ theme }) => theme.colors.text.primary};
  font-size: 14px;
  line-height: 22px;
`

export const CounterOverlay = styled.View`
  position: absolute;
  right: 12px;
  bottom: 8px;
`

export const SubmitFooter = styled.View`
  padding-top: 8px;
  padding-horizontal: 24px;
  align-items: center;
`

export const SubmitButtonWrap = styled.View`
  width: 90%;
`
