/** 独立历史记录页布局：固定透明顶栏、起止日期胶囊、列表区与底部分页导航。 */
import { SafeAreaView } from 'react-native-safe-area-context'
import styled from 'styled-components/native'

export const ScreenSurface = styled(SafeAreaView)`
  flex: 1;
  background-color: transparent;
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

export const FilterBar = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
`

export const DateTrigger = styled.Pressable`
  flex-direction: row;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding-horizontal: 12px;
  border-width: 1px;
  border-color: #B1DCE0;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: rgba(255, 255, 255, 0.78);
`

export const RecordsList = styled.View`
  gap: 10px;
`

export const EmptyState = styled.View`
  flex: 1;
  min-height: 260px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px 16px;
`

export const ActionLink = styled.Pressable`
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding-horizontal: 8px;
`

export const PaginationBar = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 16px;
  padding-top: 4px;
`

export const PageButton = styled.Pressable<{ $disabled: boolean }>`
  min-height: 40px;
  padding-horizontal: 14px;
  border-width: 1px;
  border-color: ${({ theme, $disabled }) => ($disabled ? theme.colors.border.default : '#A6D7DC')};
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.surface.default};
  align-items: center;
  justify-content: center;
  opacity: ${({ $disabled }) => ($disabled ? 0.42 : 1)};
`
