/** 底部两行四列头像选择抽屉：7 项预设与末项自定义上传。 */

import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, Modal } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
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
  SheetBackdrop,
  SheetBackdropButton,
  SheetHeader,
  SheetHeaderAction,
  SheetRoot,
  SheetSurface,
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

/** 关闭时卸载内容，避免残留旧草稿与未完成动画。 */
export function AvatarPickerSheet(props: AvatarPickerSheetProps) {
  return props.visible ? <AvatarPickerSheetContent {...props} /> : null
}

function AvatarPickerSheetContent({
  title,
  cancelLabel,
  confirmLabel,
  customLabel,
  hasCurrentAvatar,
  onCancel,
  onConfirmPreset,
  onPickCustom,
}: AvatarPickerSheetProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [selectedId, setSelectedId] = useState<AvatarPresetItem['id']>(
    hasCurrentAvatar ? 'mint' : 'default',
  )
  const progress = useRef(new Animated.Value(0)).current
  const motion = useRef<Animated.CompositeAnimation | null>(null)
  const mounted = useRef(true)
  const closing = useRef(false)
  const reducedMotion = useRef(false)
  const sheetHeight = 320 + insets.bottom

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      motion.current?.stop()
    }
  }, [])

  function open() {
    const animate = (reduced: boolean) => {
      if (!mounted.current || closing.current) return
      reducedMotion.current = reduced
      motion.current = Animated.timing(progress, {
        toValue: 1,
        duration: reduced ? 0 : theme.motion.overlay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      })
      motion.current.start()
    }
    void AccessibilityInfo.isReduceMotionEnabled().then(animate, () => animate(true))
  }

  function finish(action: 'cancel' | 'confirm' | 'custom') {
    if (closing.current) return
    closing.current = true
    motion.current?.stop()
    motion.current = Animated.timing(progress, {
      toValue: 0,
      duration: reducedMotion.current ? 0 : theme.motion.standard,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    })
    motion.current.start(({ finished }) => {
      if (!finished || !mounted.current) return
      if (action === 'confirm') {
        const preset = AVATAR_PRESETS.find((item) => item.id === selectedId) ?? AVATAR_PRESETS[0]
        onConfirmPreset(preset)
      } else if (action === 'custom') {
        onPickCustom()
      } else {
        onCancel()
      }
    })
  }

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={open}
      onRequestClose={() => finish('cancel')}
    >
      <SheetRoot>
        <SheetBackdrop style={{ opacity: progress }}>
          <SheetBackdropButton accessible={false} onPress={() => finish('cancel')} />
        </SheetBackdrop>
        <SheetSurface
          accessibilityViewIsModal
          style={{
            paddingBottom: Math.max(20, insets.bottom + 8),
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [sheetHeight, 0],
                }),
              },
            ],
          }}
        >
          <SheetHeader>
            <SheetHeaderAction onPress={() => finish('cancel')} accessibilityRole="button">
              <AppText tone="secondary">{cancelLabel}</AppText>
            </SheetHeaderAction>
            <AppText
              variant="section"
              accessibilityRole="header"
              style={{ flex: 1, textAlign: 'center', fontWeight: '700' }}
            >
              {title}
            </AppText>
            <SheetHeaderAction onPress={() => finish('confirm')} accessibilityRole="button">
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
                      if (!closing.current) setSelectedId(preset.id)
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
                onPress={() => finish('custom')}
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
        </SheetSurface>
      </SheetRoot>
    </Modal>
  )
}
