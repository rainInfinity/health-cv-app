/** 定义编辑健康资料页的提示条、性别单选卡片、三态凹槽分段胶囊与多行病史输入框样式。 */

import styled from 'styled-components/native'

export const HealthEditBody = styled.View`
  gap: 16px;
  padding-top: 4px;
  padding-bottom: 32px;
`

export const AccuracyTipBar = styled.View`
  flex-direction: row;
  align-items: flex-start;
  gap: 8px;
  margin-horizontal: 20px;
  padding: 10px 12px;
  border-radius: 12px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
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
`

export const NameInputRow = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 12px;
  min-height: 54px;
  padding-vertical: 6px;
  border-bottom-width: 1px;
  border-bottom-color: rgba(230, 230, 230, 0.65);
`

export const NameTextInput = styled.TextInput`
  flex: 1;
  min-height: 44px;
  text-align: right;
  font-size: 15px;
  color: ${({ theme }) => theme.colors.text.primary};
  padding-vertical: 6px;
`

export const GenderField = styled.View`
  padding-vertical: 14px;
  border-bottom-width: 1px;
  border-bottom-color: rgba(230, 230, 230, 0.65);
`

export const GenderHeader = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
`

export const InlineClearButton = styled.Pressable`
  min-height: 28px;
  padding-horizontal: 6px;
  justify-content: center;
`

export const GenderChoicesRow = styled.View`
  flex-direction: row;
  gap: 12px;
`

export const GenderCardButton = styled.Pressable<{ $kind: 'male' | 'female'; $selected: boolean }>`
  flex: 1;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 58px;
  padding: 10px 12px;
  border-radius: 14px;
  border-width: 1.5px;
  border-color: ${({ theme, $kind, $selected }) =>
    $selected
      ? $kind === 'male'
        ? theme.colors.accent.blue
        : theme.colors.accent.rose
      : theme.colors.border.default};
  background-color: ${({ theme, $kind, $selected }) =>
    $selected
      ? $kind === 'male'
        ? '#ECF3F7'
        : '#FCF0F3'
      : theme.colors.surface.canvas};
`

export const PickerRow = styled.Pressable<{ $bordered?: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: 8px;
  min-height: 54px;
  padding-vertical: 12px;
  border-top-width: ${({ $bordered }) => ($bordered ? 1 : 0)}px;
  border-top-color: rgba(230, 230, 230, 0.65);
`

export const HistoryRow = styled.View<{ $bordered?: boolean }>`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 56px;
  padding-vertical: 8px;
  border-top-width: ${({ $bordered }) => ($bordered ? 1 : 0)}px;
  border-top-color: rgba(230, 230, 230, 0.55);
`

export const TriSegmentContainer = styled.View`
  position: relative;
  width: 162px;
  height: 40px;
  padding: 3px;
  flex-direction: row;
  align-items: center;
  gap: 2px;
`

export const TriSegmentTrackOverlay = styled.View`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
`

export const TriSegmentButton = styled.Pressable<{ $width: number; $selected: boolean }>`
  width: ${({ $width }) => $width}px;
  height: 34px;
  border-radius: 17px;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme, $selected }) =>
    $selected ? theme.colors.surface.default : 'transparent'};
`

export const NoteField = styled.View`
  padding-top: 12px;
  padding-bottom: 16px;
  border-top-width: 1px;
  border-top-color: rgba(230, 230, 230, 0.55);
`

export const NoteHead = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`

export const NoteTools = styled.View`
  flex-direction: row;
  align-items: center;
  gap: 10px;
`

export const NoteBox = styled.View<{ $focused: boolean }>`
  padding: 10px 12px;
  border-radius: 12px;
  border-width: 1px;
  border-color: ${({ theme, $focused }) =>
    $focused ? theme.colors.brand.action : 'rgba(230, 230, 230, 0.85)'};
  background-color: ${({ theme, $focused }) =>
    $focused ? theme.colors.surface.default : theme.colors.surface.canvas};
`

export const NoteTextInput = styled.TextInput`
  height: 70px;
  font-size: 14px;
  line-height: 22px;
  color: ${({ theme }) => theme.colors.text.primary};
  padding: 0;
  text-align-vertical: top;
`

export const SaveFooter = styled.View`
  width: 90%;
  align-self: center;
  padding-top: 4px;
`
