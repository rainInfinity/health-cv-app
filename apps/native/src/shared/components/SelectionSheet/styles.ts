/** 底部选择菜单的固定操作栏与滚动单选项样式（弹窗壳由共享 BottomSheet 承载）。 */

import styled from 'styled-components/native'

export const Header = styled.View`
  flex-direction: row;
  align-items: center;
  padding-horizontal: ${({ theme }) => theme.spacing.xs}px;
  min-height: 64px;
  border-bottom-width: 1px;
  border-bottom-color: ${({ theme }) => theme.colors.border.default};
`

export const HeaderAction = styled.Pressable`
  width: 72px;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
`

export const OptionButton = styled.Pressable<{ $selected: boolean }>`
  min-height: 56px;
  padding: ${({ theme }) => theme.spacing.sm}px ${({ theme }) => theme.spacing.md}px;
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm}px;
  border-radius: ${({ theme }) => theme.radius.md}px;
  background-color: ${({ theme, $selected }) => ($selected ? theme.colors.brand.subtle : 'transparent')};
`
