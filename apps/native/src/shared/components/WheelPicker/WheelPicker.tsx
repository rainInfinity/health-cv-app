/** 通用底部滚轮选择 Sheet；支持单列／双列、单位展示与可选清除，供身高体重与语言设置复用。 */

import { useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  FlatList,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import {
  Backdrop,
  BackdropButton,
  ClearButton,
  ColumnListContainer,
  ColumnsRow,
  ColumnWrap,
  Footer,
  Header,
  HeaderAction,
  HighlightBand,
  Root,
  Stage,
  Surface,
  UnitLabel,
  WHEEL_ITEM_HEIGHT,
  WHEEL_STAGE_HEIGHT,
  WheelOptionRow,
} from './styles'

/** 单列滚轮的选项定义。 */
export interface WheelPickerOption {
  /** 提交给调用方的稳定值。 */
  value: string
  /** 显示在滚轮中的文案。 */
  label: string
}

/** 单列滚轮的配置项；多列按传入顺序横向排列。 */
export interface WheelPickerColumn {
  /** 该列在确认返回值对象中的键名。 */
  key: string
  /** 无障碍标签；未提供时使用标题。 */
  label?: string
  /** 打开时的初始选中值。 */
  value: string
  /** 有序可选项列表，至少包含一项。 */
  options: readonly WheelPickerOption[]
  /** 可选单位文本，居中显示在该列右侧。 */
  unit?: string
}

/** 通用底部滚轮选择器属性。 */
export interface WheelPickerProps {
  /** 是否显示底部滚轮抽屉。 */
  visible: boolean
  /** 居中标题。 */
  title: string
  /** 左侧取消按钮文案，默认「取消」。 */
  cancelLabel?: string
  /** 右侧确认按钮文案，默认「确认」。 */
  confirmLabel?: string
  /** 列定义数组（单列或双列）。 */
  columns: readonly WheelPickerColumn[]
  /** 可选底部清除按钮文案；为空时不展示清除区。 */
  clearLabel?: string
  /** 取消、点击遮罩或系统返回完成关闭后调用。 */
  onCancel: () => void
  /** 点击确认并完成关闭后提交当前各列草稿值。 */
  onConfirm: (values: Record<string, string>) => void
  /** 点击清除并完成关闭后回调。 */
  onClear?: () => void
}

/** 限制滚轮索引落在有效范围内。 */
function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0
  return Math.max(0, Math.min(length - 1, index))
}

/** 计算列的初始索引，找不到时回退到第 0 项。 */
function resolveInitialIndex(column: WheelPickerColumn): number {
  const found = column.options.findIndex((item) => item.value === column.value)
  return found >= 0 ? found : 0
}

/** 关闭时卸载内容，避免残留旧草稿和未完成动画。 */
export function WheelPicker(props: WheelPickerProps) {
  return props.visible ? <WheelPickerContent {...props} /> : null
}

interface WheelColumnViewProps {
  column: WheelPickerColumn
  single: boolean
  selectedValue: string
  disabled: boolean
  fallbackLabel: string
  onSelect: (value: string) => void
}

/** 渲染单列可吸附滚轮，支持拖拽滑动与点击邻近项居中。 */
function WheelColumnView({
  column,
  single,
  selectedValue,
  disabled,
  fallbackLabel,
  onSelect,
}: WheelColumnViewProps) {
  const theme = useTheme()
  const listRef = useRef<FlatList<WheelPickerOption>>(null)
  const initialIndex = resolveInitialIndex(column)
  const activeIndex = clampIndex(
    column.options.findIndex((item) => item.value === selectedValue),
    column.options.length,
  )

  function syncOffset(offsetY: number) {
    if (disabled || column.options.length === 0) return
    const nextIndex = clampIndex(Math.round(offsetY / WHEEL_ITEM_HEIGHT), column.options.length)
    const option = column.options[nextIndex]
    if (option && option.value !== selectedValue) {
      onSelect(option.value)
    }
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    syncOffset(event.nativeEvent.contentOffset.y)
  }

  function handlePressOption(index: number) {
    if (disabled) return
    const clamped = clampIndex(index, column.options.length)
    const option = column.options[clamped]
    if (option) onSelect(option.value)
    listRef.current?.scrollToOffset({ offset: clamped * WHEEL_ITEM_HEIGHT, animated: true })
  }

  return (
    <ColumnWrap $single={single}>
      <ColumnListContainer $single={single}>
        <FlatList
          ref={listRef}
          data={column.options}
          keyExtractor={(item) => item.value}
          accessibilityLabel={column.label ?? fallbackLabel}
          initialScrollIndex={initialIndex}
          getItemLayout={(_, index) => ({
            length: WHEEL_ITEM_HEIGHT,
            offset: WHEEL_ITEM_HEIGHT * index,
            index,
          })}
          contentContainerStyle={{ paddingVertical: WHEEL_ITEM_HEIGHT * 2 }}
          snapToInterval={WHEEL_ITEM_HEIGHT}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          onScroll={handleScroll}
          onMomentumScrollEnd={handleScroll}
          scrollEventThrottle={16}
          renderItem={({ item, index }) => {
            const distance = Math.abs(index - activeIndex)
            const isSelected = distance === 0
            return (
              <WheelOptionRow
                onPress={() => handlePressOption(index)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <AppText
                  style={{
                    fontSize: isSelected ? 18 : distance === 1 ? 16 : 14,
                    lineHeight: 24,
                    fontWeight: isSelected ? '600' : '400',
                    color: isSelected
                      ? theme.colors.brand.action
                      : distance === 1
                        ? theme.colors.text.secondary
                        : theme.colors.text.muted,
                    opacity: isSelected ? 1 : distance === 1 ? 0.8 : 0.45,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {item.label}
                </AppText>
              </WheelOptionRow>
            )
          }}
        />
      </ColumnListContainer>
      {column.unit ? (
        <UnitLabel accessible={false}>
          <AppText variant="label" style={{ color: theme.colors.brand.action, fontWeight: '600' }}>
            {column.unit}
          </AppText>
        </UnitLabel>
      ) : null}
    </ColumnWrap>
  )
}

/** 管理独立草稿、弹出／收起动画以及单次确认／取消／清除回调。 */
function WheelPickerContent({
  title,
  cancelLabel = '取消',
  confirmLabel = '确认',
  columns,
  clearLabel,
  onCancel,
  onConfirm,
  onClear,
}: WheelPickerProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      columns.map((column) => {
        const index = resolveInitialIndex(column)
        return [column.key, column.options[index]?.value ?? '']
      }),
    ),
  )
  const progress = useRef(new Animated.Value(0)).current
  const motion = useRef<Animated.CompositeAnimation | null>(null)
  const mounted = useRef(true)
  const closing = useRef(false)
  const reducedMotion = useRef(false)
  const estimatedHeight = WHEEL_STAGE_HEIGHT + 160 + insets.bottom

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

  function finish(action: 'cancel' | 'confirm' | 'clear') {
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
      if (action === 'confirm') onConfirm({ ...draft })
      else if (action === 'clear') onClear?.()
      else onCancel()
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
      <Root>
        <Backdrop style={{ opacity: progress }}>
          <BackdropButton accessible={false} onPress={() => finish('cancel')} />
        </Backdrop>
        <Surface
          accessibilityViewIsModal
          style={{
            paddingBottom: Math.max(theme.spacing.sm, insets.bottom),
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [estimatedHeight, 0],
                }),
              },
            ],
          }}
        >
          <Header>
            <HeaderAction onPress={() => finish('cancel')} accessibilityRole="button">
              <AppText tone="secondary">{cancelLabel}</AppText>
            </HeaderAction>
            <AppText
              variant="section"
              accessibilityRole="header"
              style={{ flex: 1, textAlign: 'center', fontWeight: '700' }}
            >
              {title}
            </AppText>
            <HeaderAction onPress={() => finish('confirm')} accessibilityRole="button">
              <AppText style={{ color: theme.colors.brand.action, fontWeight: '600' }}>
                {confirmLabel}
              </AppText>
            </HeaderAction>
          </Header>

          <Stage>
            <HighlightBand pointerEvents="none" />
            <ColumnsRow>
              {columns.map((column) => (
                <WheelColumnView
                  key={column.key}
                  column={column}
                  single={columns.length === 1}
                  selectedValue={draft[column.key] ?? column.options[0]?.value ?? ''}
                  disabled={closing.current}
                  fallbackLabel={title}
                  onSelect={(nextValue) => {
                    if (closing.current) return
                    setDraft((current) =>
                      current[column.key] === nextValue ? current : { ...current, [column.key]: nextValue },
                    )
                  }}
                />
              ))}
            </ColumnsRow>
          </Stage>

          {clearLabel ? (
            <Footer>
              <ClearButton onPress={() => finish('clear')} accessibilityRole="button">
                <AppText variant="label" tone="secondary">
                  {clearLabel}
                </AppText>
              </ClearButton>
            </Footer>
          ) : null}
        </Surface>
      </Root>
    </Modal>
  )
}
