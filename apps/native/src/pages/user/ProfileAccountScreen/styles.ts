/** 定义编辑账号资料页与头像选择抽屉的去卡片化平铺样式。 */

import { Animated } from 'react-native'
import styled from 'styled-components/native'

export const AccountEditBody = styled.View`
  gap: 16px;
  padding-top: 4px;
  padding-bottom: 32px;
`

export const AvatarHeroSection = styled.View`
  align-items: center;
  padding-top: 14px;
  padding-bottom: 6px;
  gap: 10px;
`

export const AvatarTrigger = styled.Pressable`
  position: relative;
  align-items: center;
  justify-content: center;
`

export const CameraBadge = styled.View`
  position: absolute;
  right: 1px;
  bottom: 1px;
  width: 30px;
  height: 30px;
  border-radius: 15px;
  background-color: ${({ theme }) => theme.colors.brand.action};
  border-width: 2px;
  border-color: ${({ theme }) => theme.colors.surface.default};
  align-items: center;
  justify-content: center;
`

export const AvatarLinkButton = styled.Pressable`
  min-height: 36px;
  padding-horizontal: 12px;
  align-items: center;
  justify-content: center;
`

export const FlatGroup = styled.View`
  flex-direction: column;
`

export const FlatGroupTitleWrap = styled.View`
  padding-horizontal: 20px;
  padding-bottom: 8px;
`

export const FlatSection = styled.View`
  background-color: ${({ theme }) => theme.colors.surface.default};
  border-top-width: 1px;
  border-bottom-width: 1px;
  border-color: rgba(230, 230, 230, 0.7);
  padding-horizontal: 20px;
  padding-vertical: 8px;
`

export const SecurityBlock = styled.View<{ $bordered?: boolean }>`
  padding-vertical: 12px;
  border-top-width: ${({ $bordered }) => ($bordered ? 1 : 0)}px;
  border-top-color: rgba(230, 230, 230, 0.7);
`

export const SecurityRow = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`

export const SecurityCopy = styled.View`
  flex: 1;
  min-width: 0;
  gap: 2px;
`

export const ToggleButton = styled.Pressable<{ $open: boolean }>`
  flex-direction: row;
  gap: 4px;
  min-height: 36px;
  padding-horizontal: 12px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  border-width: 1px;
  border-color: ${({ theme, $open }) =>
    $open ? theme.colors.border.default : 'rgba(8, 125, 131, 0.32)'};
  background-color: ${({ theme, $open }) =>
    $open ? theme.colors.surface.canvas : theme.colors.surface.default};
  align-items: center;
  justify-content: center;
`

/** 折叠按钮内嵌下拉箭头容器，由原生动画驱动 180° 平滑旋转。 */
export const ToggleChevronWrap = styled(Animated.View)`
  width: 14px;
  height: 14px;
  align-items: center;
  justify-content: center;
`

export const PanelForm = styled(Animated.View)`
  margin-top: 14px;
  padding-top: 14px;
  border-top-width: 1px;
  border-top-color: rgba(230, 230, 230, 0.55);
  gap: 14px;
`

export const PasswordWrap = styled.View`
  position: relative;
`

export const PasswordToggleButton = styled.Pressable`
  position: absolute;
  right: 4px;
  bottom: 2px;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
`

export const SubmitWrap = styled.View`
  padding-top: 2px;
`

/** 头像底部抽屉样式。 */
export const SheetRoot = styled.View`
  flex: 1;
  justify-content: flex-end;
`

export const SheetBackdrop = styled(Animated.View)`
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background-color: ${({ theme }) => `${theme.colors.text.primary}66`};
`

export const SheetBackdropButton = styled.Pressable`
  flex: 1;
`

export const SheetSurface = styled(Animated.View)`
  width: 100%;
  background-color: ${({ theme }) => theme.colors.surface.default};
  border-top-left-radius: ${({ theme }) => theme.radius.lg}px;
  border-top-right-radius: ${({ theme }) => theme.radius.lg}px;
  overflow: hidden;
`

export const SheetHeader = styled.View`
  flex-direction: row;
  align-items: center;
  padding-horizontal: ${({ theme }) => theme.spacing.xs}px;
  min-height: 58px;
  border-bottom-width: 1px;
  border-bottom-color: ${({ theme }) => theme.colors.border.default};
`

export const SheetHeaderAction = styled.Pressable`
  width: 72px;
  min-height: ${({ theme }) => theme.icon.touchTarget}px;
  align-items: center;
  justify-content: center;
`

export const AvatarGrid = styled.View`
  flex-direction: row;
  flex-wrap: wrap;
  padding: 18px 12px 10px;
`

export const AvatarOptionWrap = styled.View`
  width: 25%;
  padding: 5px;
`

export const AvatarOptionButton = styled.Pressable<{ $selected: boolean }>`
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding-vertical: 10px;
  padding-horizontal: 4px;
  border-radius: 14px;
  border-width: 1.5px;
  border-color: ${({ theme, $selected }) =>
    $selected ? theme.colors.brand.action : 'transparent'};
  background-color: ${({ theme, $selected }) =>
    $selected ? theme.colors.brand.subtle : 'transparent'};
`

export const PresetCircle = styled.View<{ $bg: string; $dashed?: boolean }>`
  width: 56px;
  height: 56px;
  border-radius: 28px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background-color: ${({ $bg }) => $bg};
  border-width: ${({ $dashed }) => ($dashed ? 1.5 : 0)}px;
  border-style: ${({ $dashed }) => ($dashed ? 'dashed' : 'solid')};
  border-color: rgba(8, 125, 131, 0.42);
`
