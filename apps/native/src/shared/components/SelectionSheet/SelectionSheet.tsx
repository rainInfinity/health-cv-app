/** 底部六成屏高的单选菜单；草稿由组件持有，确认后才通知调用方提交。 */

import { useState } from 'react'
import { ScrollView, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'

import { AppText } from '@/shared/components/AppText'
import {
  BottomSheet,
  BottomSheetDragArea,
  useBottomSheetControls,
} from '@/shared/components/BottomSheet'
import { CircleCheck } from '@/shared/graphics'

import { Header, HeaderAction, OptionButton } from './styles'

/** 通用选项只包含稳定值和可见名称，不绑定具体业务。 */
export interface SelectionOption<Value extends string> {
  /** 选项的稳定业务值。 */
  value: Value
  /** 显示给用户的名称。 */
  label: string
}

/** 调用方控制显示和提交值，关闭不改变已提交选择。 */
export interface SelectionSheetProps<Value extends string> {
  /** 是否打开菜单；重新打开时从 value 建立草稿。 */
  visible: boolean
  /** 居中的菜单标题。 */
  title: string
  /** 左侧取消操作文案。 */
  cancelLabel: string
  /** 右侧确认操作文案。 */
  confirmLabel: string
  /** 当前已提交的选项值，应存在于 options 中。 */
  value: Value
  /** 按展示顺序排列的可选项，值应唯一。 */
  options: readonly SelectionOption<Value>[]
  /** 取消、遮罩或系统返回关闭完成后调用。 */
  onCancel: () => void
  /** 确认关闭完成后提交草稿，调用方应同时关闭菜单。 */
  onConfirm: (value: Value) => void
}

/** 单次打开会话的草稿管理与内容布局；头部栏绑定下拉关闭手势，选项区独立滚动。 */
function SelectionSheetBody<Value extends string>({
  title,
  cancelLabel,
  confirmLabel,
  value,
  options,
  onCancel,
  onConfirm,
}: Omit<SelectionSheetProps<Value>, 'visible'>) {
  const theme = useTheme()
  const { dismiss, isClosing } = useBottomSheetControls()
  const [draft, setDraft] = useState(value)

  return (
    <>
      <BottomSheetDragArea>
        <Header>
          <HeaderAction onPress={() => dismiss(onCancel)} accessibilityRole="button">
            <AppText tone="secondary">{cancelLabel}</AppText>
          </HeaderAction>
          <AppText
            variant="section"
            accessibilityRole="header"
            style={{ flex: 1, textAlign: 'center', fontWeight: '700' }}
          >
            {title}
          </AppText>
          <HeaderAction
            onPress={() => dismiss(() => onConfirm(draft))}
            accessibilityRole="button"
          >
            <AppText style={{ color: theme.colors.brand.action, fontWeight: '600' }}>
              {confirmLabel}
            </AppText>
          </HeaderAction>
        </Header>
      </BottomSheetDragArea>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: theme.spacing.md, gap: theme.spacing.xs }}
        showsVerticalScrollIndicator={false}
      >
        {options.map((option) => (
          <OptionButton
            key={option.value}
            $selected={draft === option.value}
            onPress={() => {
              if (!isClosing()) setDraft(option.value)
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: draft === option.value }}
          >
            <AppText
              style={{
                flex: 1,
                color:
                  draft === option.value ? theme.colors.brand.action : theme.colors.text.primary,
              }}
            >
              {option.label}
            </AppText>
            <View
              style={{ width: theme.icon.compact, height: theme.icon.compact }}
              accessible={false}
            >
              {draft === option.value && (
                <CircleCheck size={theme.icon.compact} color={theme.colors.brand.action} />
              )}
            </View>
          </OptionButton>
        ))}
      </ScrollView>
    </>
  )
}

/** 复用共享 BottomSheet 提供平滑弹簧进出场与头部跟手下拉关闭。 */
export function SelectionSheet<Value extends string>({
  visible,
  onCancel,
  ...rest
}: SelectionSheetProps<Value>) {
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const sheetHeight = height * 0.6

  return (
    <BottomSheet
      visible={visible}
      onRequestClose={onCancel}
      surfaceStyle={{ height: sheetHeight, paddingBottom: insets.bottom }}
    >
      <SelectionSheetBody onCancel={onCancel} {...rest} />
    </BottomSheet>
  )
}
