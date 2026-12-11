/** 底部两行四列头像选择抽屉：7 项预设与末项自定义上传。 */

import { useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'

import { AppText } from '@/shared/components/AppText'
import { BottomSheet, useBottomSheetControls } from '@/shared/components/BottomSheet'

import {
  AVATAR_PRESETS,
  AvatarPresetGraphic,
  type AvatarPresetItem,
  resolveAvatarToneColors,
} from '../profile/profileIcons'
import {
  AvatarGrid,
  AvatarOptionButton,
  AvatarOptionWrap,
  PresetCircle,
  SheetHeader,
  SheetHeaderAction,
} from './styles'

/** 头像选择抽屉属性。 */
export interface AvatarPickerSheetProps {
  /** 是否可见。 */
  visible: boolean
  /** 标题文案。 */
  title: string
  /** 取消文案。 */
  cancelLabel: string
  /** 确认文案。 */
  confirmLabel: string
  /** 自定义末项文案。 */
  customLabel: string
  /** 是否已有服务端头像（无头像时默认预选 default）。 */
  hasCurrentAvatar: boolean
  /** 取消关闭回调。 */
  onCancel: () => void
  /** 确认选择某项预设（含 default 恢复默认）后回调。 */
  onConfirmPreset: (preset: AvatarPresetItem) => void
  /** 点击「自定义」触发系统相册选图裁切回调。 */
  onPickCustom: () => void
}

/** 单次打开会话的头像选择草稿与网格布局。 */
function AvatarPickerSheetBody({
  title,
  cancelLabel,
  confirmLabel,
  customLabel,
  hasCurrentAvatar,
  onCancel,
  onConfirmPreset,
  onPickCustom,
}: Omit<AvatarPickerSheetProps, 'visible'>) {
  const theme = useTheme()
  const { dismiss, isClosing } = useBottomSheetControls()
  const [selectedId, setSelectedId] = useState<AvatarPresetItem['id']>(
    hasCurrentAvatar ? 'mint' : 'default',
  )

  return (
    <>
      <SheetHeader>
        <SheetHeaderAction onPress={() => dismiss(onCancel)} accessibilityRole="button">
          <AppText tone="secondary">{cancelLabel}</AppText>
        </SheetHeaderAction>
        <AppText
          variant="section"
          accessibilityRole="header"
          style={{ flex: 1, textAlign: 'center', fontWeight: '700' }}
        >
          {title}
        </AppText>
        <SheetHeaderAction
          onPress={() =>
            dismiss(() => {
              const preset =
                AVATAR_PRESETS.find((item) => item.id === selectedId) ?? AVATAR_PRESETS[0]
              onConfirmPreset(preset)
            })
          }
          accessibilityRole="button"
        >
          <AppText style={{ color: theme.colors.brand.action, fontWeight: '600' }}>
            {confirmLabel}
          </AppText>
        </SheetHeaderAction>
      </SheetHeader>

      <AvatarGrid>
        {AVATAR_PRESETS.map((preset) => {
          const colors = resolveAvatarToneColors(preset.tone)
          const selected = selectedId === preset.id
          return (
            <AvatarOptionWrap key={preset.id}>
              <AvatarOptionButton
                $selected={selected}
                onPress={() => {
                  if (!isClosing()) setSelectedId(preset.id)
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <PresetCircle $bg={colors.background}>
                  <AvatarPresetGraphic id={preset.id} size={26} color={colors.foreground} />
                </PresetCircle>
                <AppText
                  variant="caption"
                  style={{
                    color: selected ? theme.colors.brand.action : theme.colors.text.secondary,
                    fontWeight: selected ? '600' : '400',
                  }}
                >
                  {preset.label}
                </AppText>
              </AvatarOptionButton>
            </AvatarOptionWrap>
          )
        })}

        <AvatarOptionWrap>
          <AvatarOptionButton
            $selected={false}
            onPress={() => dismiss(onPickCustom)}
            accessibilityRole="button"
            accessibilityLabel={customLabel}
          >
            <PresetCircle $bg={theme.colors.surface.canvas} $dashed>
              <AvatarPresetGraphic id="custom" size={24} color={theme.colors.brand.action} />
            </PresetCircle>
            <AppText variant="caption" tone="secondary">
              {customLabel}
            </AppText>
          </AvatarOptionButton>
        </AvatarOptionWrap>
      </AvatarGrid>
    </>
  )
}

/** 复用共享 BottomSheet，支持整张面板跟手下拉关闭与弹簧进出场。 */
export function AvatarPickerSheet({ visible, onCancel, ...rest }: AvatarPickerSheetProps) {
  const insets = useSafeAreaInsets()

  return (
    <BottomSheet
      visible={visible}
      onRequestClose={onCancel}
      dragEntireSurface
      surfaceStyle={{ paddingBottom: Math.max(20, insets.bottom + 8) }}
    >
      <AvatarPickerSheetBody onCancel={onCancel} {...rest} />
    </BottomSheet>
  )
}
