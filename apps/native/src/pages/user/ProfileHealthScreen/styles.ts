/** 定义编辑健康资料页的提示条、必填标记、错误高亮、性别单选卡片、三态凹槽分段胶囊与多行病史输入框样式。 */

import styled from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'

export const HealthEditBody = styled.View`
  gap: 16px;
  padding-top: 4px;
  padding-bottom: 32px;
`

/** 顶部填写提示条；按来源和完善状态切换默认、警告和就绪视觉态。 */
export const AccuracyTipBar = styled.View<{ $tone?: 'default' | 'warning' | 'ready' }>`
  flex-direction: row;
  align-items: flex-start;
  gap: 8px;
  margin-horizontal: 20px;
  padding: 10px 12px;
  border-radius: 12px;
  border-width: ${({ $tone }) => ($tone === 'warning' ? 1 : 0)}px;
  border-color: rgba(221, 93, 125, 0.22);
  background-color: ${({ theme, $tone }) =>
    $tone === 'warning'
      ? 'rgba(221, 93, 125, 0.1)'
      : $tone === 'ready'
        ? 'rgba(43, 199, 160, 0.16)'
        : theme.colors.brand.subtle};
`

export const FlatGroup = styled.View`
  flex-direction: column;
`

export const FlatGroupTitleWrap = styled.View`
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-horizontal: 20px;
  padding-bottom: 8px;
`

/** 分组头部右侧的五项基本体征完善度胶囊。 */
export const CompletenessTag = styled.View<{ $complete: boolean }>`
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme, $complete }) =>
    $complete ? theme.colors.brand.subtle : theme.colors.surface.subtle};
`

/** 字段标签行，用于在标签旁紧贴展示轻量红色必填星号。 */
export const FieldLabelRow = styled.View<{ $flex?: boolean }>`
  flex-direction: row;
  align-items: center;
  ${({ $flex }) => ($flex ? 'flex: 1;' : 'flex-shrink: 0;')}
`

/** 基本体征五项必填的轻量红色星号。 */
export const RequiredMark = styled(AppText)`
  margin-left: 3px;
  color: ${({ theme }) => theme.colors.accent.rose};
  font-weight: 600;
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

export const NameTextInput = styled.TextInput<{ $error?: boolean }>`
  flex: 1;
  min-height: 44px;
  text-align: right;
  font-size: 15px;
  color: ${({ theme }) => theme.colors.text.primary};
  padding-vertical: 6px;
  padding-horizontal: ${({ $error }) => ($error ? 10 : 0)}px;
  border-radius: 10px;
  border-width: ${({ $error }) => ($error ? 1 : 0)}px;
  border-color: ${({ theme, $error }) =>
    $error ? theme.colors.feedback.error : 'transparent'};
  background-color: ${({ $error }) =>
    $error ? 'rgba(197, 72, 104, 0.05)' : 'transparent'};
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

export const GenderCardButton = styled.Pressable<{
  $kind: 'male' | 'female'
  $selected: boolean
  $error?: boolean
}>`
  flex: 1;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 58px;
  padding: 10px 12px;
  border-radius: 14px;
  border-width: 1.5px;
  border-color: ${({ theme, $kind, $selected, $error }) =>
    $selected
      ? $kind === 'male'
        ? theme.colors.accent.blue
        : theme.colors.accent.rose
      : $error
        ? 'rgba(197, 72, 104, 0.7)'
        : theme.colors.border.default};
  background-color: ${({ theme, $kind, $selected, $error }) =>
    $selected
      ? $kind === 'male'
        ? '#ECF3F7'
        : '#FCF0F3'
      : $error
        ? 'rgba(197, 72, 104, 0.04)'
        : theme.colors.surface.canvas};
`

export const PickerRow = styled.Pressable<{ $bordered?: boolean; $error?: boolean }>`
  flex-direction: row;
  align-items: center;
  gap: 8px;
  min-height: 54px;
  padding-vertical: 12px;
  margin-horizontal: ${({ $error }) => ($error ? -8 : 0)}px;
  padding-horizontal: ${({ $error }) => ($error ? 8 : 0)}px;
  border-radius: ${({ $error }) => ($error ? 10 : 0)}px;
  background-color: ${({ $error }) =>
    $error ? 'rgba(197, 72, 104, 0.06)' : 'transparent'};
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

/** 提交前必填校验失败时的居中错误提示。 */
export const ValidationErrorText = styled(AppText)`
  margin-bottom: 10px;
  text-align: center;
  color: ${({ theme }) => theme.colors.feedback.error};
  font-size: 13px;
  line-height: 18px;
`
