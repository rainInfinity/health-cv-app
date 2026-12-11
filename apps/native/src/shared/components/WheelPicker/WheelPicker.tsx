/** 通用底部滚轮选择 Sheet；支持单列／双列、单位展示与可选清除，供身高体重与语言设置复用。 */

import { memo, useCallback, useRef, useState } from 'react'
import { FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'

import { AppText } from '@/shared/components/AppText'
import {
  BottomSheet,
  BottomSheetDragArea,
  useBottomSheetControls,
} from '@/shared/components/BottomSheet'

import {
  ClearButton,
  ColumnListContainer,
  ColumnsRow,
  ColumnWrap,
  Footer,
  Header,
  HeaderAction,
  HighlightBand,
  Stage,
  UnitLabel,
  WHEEL_ITEM_HEIGHT,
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

interface WheelColumnViewProps {
  column: WheelPickerColumn
  single: boolean
  fallbackLabel: string
  isClosing: () => boolean
  onSelectValue: (key: string, value: string) => void
}

/** 单列滚轮自行维护高亮索引并回写父级 ref，避免滚动时重渲染外层弹窗和无关列。 */
const WheelColumnView = memo(function WheelColumnView({
  column,
  single,
  fallbackLabel,
  isClosing,
  onSelectValue,
}: WheelColumnViewProps) {
  const theme = useTheme()
  const listRef = useRef<FlatList<WheelPickerOption>>(null)
  const initialIndexRef = useRef(resolveInitialIndex(column))
  const [activeIndex, setActiveIndex] = useState(initialIndexRef.current)
  const activeIndexRef = useRef(activeIndex)

  const syncOffset = useCallback(
    (offsetY: number) => {
      if (isClosing() || column.options.length === 0) return
      const nextIndex = clampIndex(Math.round(offsetY / WHEEL_ITEM_HEIGHT), column.options.length)
      if (nextIndex === activeIndexRef.current) return
      activeIndexRef.current = nextIndex
      setActiveIndex(nextIndex)
      const option = column.options[nextIndex]
      if (option) {
        onSelectValue(column.key, option.value)
      }
    },
    [column.key, column.options, isClosing, onSelectValue],
  )

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      syncOffset(event.nativeEvent.contentOffset.y)
    },
    [syncOffset],
  )

  const handlePressOption = useCallback(
    (index: number) => {
      if (isClosing()) return
      const clamped = clampIndex(index, column.options.length)
      if (clamped !== activeIndexRef.current) {
        activeIndexRef.current = clamped
        setActiveIndex(clamped)
      }
      const option = column.options[clamped]
      if (option) {
        onSelectValue(column.key, option.value)
      }
      listRef.current?.scrollToOffset({ offset: clamped * WHEEL_ITEM_HEIGHT, animated: true })
    },
    [column.key, column.options, isClosing, onSelectValue],
  )

  const getItemLayout = useCallback(
    (_: ArrayLike<WheelPickerOption> | null | undefined, index: number) => ({
      length: WHEEL_ITEM_HEIGHT,
      offset: WHEEL_ITEM_HEIGHT * index,
      index,
    }),
    [],
  )

  const renderItem = useCallback(
    ({ item, index }: { item: WheelPickerOption; index: number }) => {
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
    },
    [
      activeIndex,
      handlePressOption,
      theme.colors.brand.action,
      theme.colors.text.muted,
      theme.colors.text.secondary,
    ],
  )

  return (
    <ColumnWrap $single={single}>
      <ColumnListContainer $single={single}>
        <FlatList
          ref={listRef}
          data={column.options}
          extraData={activeIndex}
          keyExtractor={(item) => item.value}
          accessibilityLabel={column.label ?? fallbackLabel}
          initialScrollIndex={initialIndexRef.current}
          getItemLayout={getItemLayout}
          contentContainerStyle={{ paddingVertical: WHEEL_ITEM_HEIGHT * 2 }}
          snapToInterval={WHEEL_ITEM_HEIGHT}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          removeClippedSubviews={false}
          onScroll={handleScroll}
          onMomentumScrollEnd={handleScroll}
          scrollEventThrottle={16}
          renderItem={renderItem}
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
})

/** 单次打开会话的草稿管理与布局；头部与底部清除区支持下拉关闭，滚轮区保持独立滑动。 */
function WheelPickerBody({
  title,
  cancelLabel = '取消',
  confirmLabel = '确认',
  columns,
  clearLabel,
  onCancel,
  onConfirm,
  onClear,
}: Omit<WheelPickerProps, 'visible'>) {
  const theme = useTheme()
  const { dismiss, isClosing } = useBottomSheetControls()
  const draftRef = useRef<Record<string, string>>(
    Object.fromEntries(
      columns.map((column) => {
        const index = resolveInitialIndex(column)
        return [column.key, column.options[index]?.value ?? '']
      }),
    ),
  )

  const handleSelectValue = useCallback((key: string, nextValue: string) => {
    draftRef.current[key] = nextValue
  }, [])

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
            onPress={() => dismiss(() => onConfirm({ ...draftRef.current }))}
            accessibilityRole="button"
          >
            <AppText style={{ color: theme.colors.brand.action, fontWeight: '600' }}>
              {confirmLabel}
            </AppText>
          </HeaderAction>
        </Header>
      </BottomSheetDragArea>

      <Stage>
        <HighlightBand pointerEvents="none" />
        <ColumnsRow>
          {columns.map((column) => (
            <WheelColumnView
              key={column.key}
              column={column}
              single={columns.length === 1}
              fallbackLabel={title}
              isClosing={isClosing}
              onSelectValue={handleSelectValue}
            />
          ))}
        </ColumnsRow>
      </Stage>

      {clearLabel ? (
        <BottomSheetDragArea>
          <Footer>
            <ClearButton onPress={() => dismiss(() => onClear?.())} accessibilityRole="button">
              <AppText variant="label" tone="secondary">
                {clearLabel}
              </AppText>
            </ClearButton>
          </Footer>
        </BottomSheetDragArea>
      ) : null}
    </>
  )
}

/** 复用共享 BottomSheet，按实际测量高度执行弹簧进场与跟手下拉关闭。 */
export function WheelPicker({ visible, onCancel, ...rest }: WheelPickerProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()

  return (
    <BottomSheet
      visible={visible}
      onRequestClose={onCancel}
      surfaceStyle={{ paddingBottom: Math.max(theme.spacing.sm, insets.bottom) }}
    >
      <WheelPickerBody onCancel={onCancel} {...rest} />
    </BottomSheet>
  )
}
