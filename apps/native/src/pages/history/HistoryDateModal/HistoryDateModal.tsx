/** 固定六行日历与年月日切换弹窗；仅在显式选日并确认合法区间后提交。 */

import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, ScrollView, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStore } from '@nanostores/react'
import { useTheme } from 'styled-components/native'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppText } from '@/shared/components/AppText'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { ArrowLeft, ArrowRight } from '@/shared/graphics'
import { UI_MOTION, useReducedMotion } from '@/shared/motion'
import { historyMessages } from '../historyMessages'
import { calendarMonthCells, isValidHistoryRange, moveCalendarMonth } from '../historyModel'
import type { HistoryRange } from '../historyModel'
import {
  CalendarCell,
  CalendarGrid,
  CalendarHighlight,
  CalendarOption,
  CalendarRow,
  CalendarWeekdayCell,
  Row,
  Sheet,
  SheetHeader,
  TextButton,
} from './styles'

/** 将扁平网格项按固定列数切分为显式行数组。 */
function chunkRows<T>(items: readonly T[], columns: number): T[][] {
  const rows: T[][] = []
  for (let start = 0; start < items.length; start += columns) {
    rows.push(items.slice(start, start + columns))
  }
  return rows
}

/** 日期区间选择弹窗属性。 */
export interface HistoryDateModalProps {
  /** 是否可见。 */
  visible: boolean
  /** 当前已提交的起止日期区间，每次打开据此建立独立草稿。 */
  range: HistoryRange
  /** 取消、遮罩或系统返回回调，不改动已提交筛选。 */
  onCancel: () => void
  /** 显式选日并确认合法起止区间时回调提交。 */
  onConfirm: (range: HistoryRange) => void
}

/** 复用趋势页与历史记录页统一的固定六行日期与年月日选择弹窗。 */
export function HistoryDateModal({ visible, range, onCancel, onConfirm }: HistoryDateModalProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { fontScale } = useWindowDimensions()
  const messages = useStore(historyMessages)
  const [draft, setDraft] = useState<HistoryRange>(range)
  const [calendarField, setCalendarField] = useState<'from' | 'to'>('from')
  const [month, setMonth] = useState(range.from.slice(0, 7))
  const [calendarMode, setCalendarMode] = useState<'day' | 'month' | 'year'>('day')
  const [yearPage, setYearPage] = useState(() => Math.floor(Number(range.from.slice(0, 4)) / 12) * 12)
  const [dateError, setDateError] = useState(false)
  const [dateSelected, setDateSelected] = useState(false)
  const reducedMotion = useReducedMotion()
  const gridOpacity = useRef(new Animated.Value(1)).current
  const gridTranslateX = useRef(new Animated.Value(0)).current
  const gridTranslateY = useRef(new Animated.Value(0)).current
  const gridAnimRef = useRef<Animated.CompositeAnimation | null>(null)

  /** 翻月或切换日／月／年视图时为网格区播放 160ms 轻位移淡入，保持容器高度稳定。 */
  function animateGridSwitch(direction: -1 | 0 | 1) {
    gridAnimRef.current?.stop()
    if (reducedMotion) {
      gridOpacity.setValue(1)
      gridTranslateX.setValue(0)
      gridTranslateY.setValue(0)
      return
    }
    gridOpacity.setValue(0)
    gridTranslateX.setValue(direction === 0 ? 0 : direction * 12)
    gridTranslateY.setValue(direction === 0 ? 6 : 0)
    const anim = Animated.parallel([
      Animated.timing(gridOpacity, {
        toValue: 1,
        duration: UI_MOTION.calendarSwitchMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(gridTranslateX, {
        toValue: 0,
        duration: UI_MOTION.calendarSwitchMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(gridTranslateY, {
        toValue: 0,
        duration: UI_MOTION.calendarSwitchMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ])
    gridAnimRef.current = anim
    anim.start()
  }

  useEffect(() => () => {
    gridAnimRef.current?.stop()
  }, [])

  useEffect(() => {
    if (!visible) return
    gridAnimRef.current?.stop()
    gridOpacity.setValue(1)
    gridTranslateX.setValue(0)
    gridTranslateY.setValue(0)
    setDraft({ from: range.from, to: range.to })
    setMonth(range.from.slice(0, 7))
    setYearPage(Math.floor(Number(range.from.slice(0, 4)) / 12) * 12)
    setCalendarField('from')
    setCalendarMode('day')
    setDateError(false)
    setDateSelected(false)
  }, [visible, range.from, range.to, gridOpacity, gridTranslateX, gridTranslateY])

  /** 箭头根据当前面板浏览月份、年份或十二年区间，不提交日期草稿。 */
  function moveCalendar(direction: -1 | 1) {
    if (calendarMode === 'year') setYearPage((current) => current + direction * 12)
    else if (calendarMode === 'month') setMonth((current) => `${Number(current.slice(0, 4)) + direction}${current.slice(4)}`)
    else setMonth((current) => moveCalendarMonth(current, direction))
    animateGridSwitch(direction)
  }

  /** 未点选日期时原样取消；只有显式选日且范围合法才提交。 */
  function handleConfirm() {
    if (!dateSelected) {
      onCancel()
      return
    }
    if (!isValidHistoryRange(draft)) {
      setDateError(true)
      return
    }
    onConfirm(draft)
  }

  return (
    <CenteredModal
      visible={visible}
      dismissOnBackdrop
      onRequestClose={onCancel}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
    >
      <Sheet style={theme.surfaceElevation.overlay} accessibilityViewIsModal>
          <SheetHeader>
            <AppText
              style={{
                flex: 1,
                fontSize: theme.typography.size.xl,
                lineHeight: theme.typography.lineHeight.xl * fontScale,
                fontWeight: theme.typography.weight.bold,
                textAlign: 'center',
              }}
            >
              {messages.chooseDates}
            </AppText>
          </SheetHeader>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 12 }}
            showsVerticalScrollIndicator={false}
          >
            <Row>
              {(['from', 'to'] as const).map((field) => (
                <TextButton
                  key={field}
                  style={{
                    flex: 1,
                    borderRadius: 8,
                    backgroundColor: calendarField === field ? theme.colors.brand.subtle : theme.colors.surface.subtle,
                  }}
                  onPress={() => {
                    setCalendarField(field)
                    setMonth(draft[field].slice(0, 7))
                    setCalendarMode('day')
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: calendarField === field }}
                >
                  <AppText variant="caption" tone="secondary">
                    {field === 'from' ? messages.startDate : messages.endDate}
                  </AppText>
                  <AppText variant="label">{draft[field]}</AppText>
                </TextButton>
              ))}
            </Row>
            <Row>
              <TextButton
                onPress={() => moveCalendar(-1)}
                accessibilityRole="button"
                accessibilityLabel={
                  calendarMode === 'day' ? messages.previousMonth : calendarMode === 'month' ? '上一年' : '上十二年'
                }
              >
                <ArrowLeft size={20} color={theme.colors.brand.action} />
              </TextButton>
              <Row style={{ gap: 0 }}>
                <TextButton
                  onPress={() => {
                    setYearPage(Math.floor(Number(month.slice(0, 4)) / 12) * 12)
                    setCalendarMode((current) => (current === 'year' ? 'day' : 'year'))
                    animateGridSwitch(0)
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="选择年份"
                  accessibilityState={{ selected: calendarMode === 'year' }}
                >
                  <AppText
                    variant="section"
                    style={{ color: calendarMode === 'year' ? theme.colors.brand.action : theme.colors.text.primary }}
                  >
                    {calendarMode === 'year' ? `${yearPage}至${yearPage + 11}` : `${month.slice(0, 4)}年`}
                  </AppText>
                </TextButton>
                {calendarMode !== 'year' && (
                  <TextButton
                    onPress={() => {
                      setCalendarMode((current) => (current === 'month' ? 'day' : 'month'))
                      animateGridSwitch(0)
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="选择月份"
                    accessibilityState={{ selected: calendarMode === 'month' }}
                  >
                    <AppText
                      variant="section"
                      style={{ color: calendarMode === 'month' ? theme.colors.brand.action : theme.colors.text.primary }}
                    >
                      {month.slice(5)}月
                    </AppText>
                  </TextButton>
                )}
              </Row>
              <TextButton
                onPress={() => moveCalendar(1)}
                accessibilityRole="button"
                accessibilityLabel={
                  calendarMode === 'day' ? messages.nextMonth : calendarMode === 'month' ? '下一年' : '下十二年'
                }
              >
                <ArrowRight size={20} color={theme.colors.brand.action} />
              </TextButton>
            </Row>
            <Animated.View
              style={{
                opacity: gridOpacity,
                transform: [{ translateX: gridTranslateX }, { translateY: gridTranslateY }],
              }}
            >
            {calendarMode === 'day' ? (
              <CalendarGrid>
                <CalendarRow>
                  {messages.weekdays.split(',').map((weekday: string) => (
                    <CalendarWeekdayCell key={weekday}>
                      <AppText variant="caption" tone="secondary">{weekday}</AppText>
                    </CalendarWeekdayCell>
                  ))}
                </CalendarRow>
                {chunkRows(calendarMonthCells(month), 7).map((week, rowIndex) => (
                  <CalendarRow key={`week-${rowIndex}`}>
                    {week.map((date, colIndex) => (
                      <CalendarCell
                        key={date ?? `empty-${rowIndex}-${colIndex}`}
                        disabled={date === null}
                        accessibilityRole="button"
                        accessibilityLabel={date ?? undefined}
                        accessibilityState={{ selected: date !== null && (date === draft.from || date === draft.to) }}
                        onPress={() => {
                          if (!date) return
                          setDraft((current) => ({ ...current, [calendarField]: date }))
                          setDateSelected(true)
                          setDateError(false)
                          if (calendarField === 'from') setCalendarField('to')
                        }}
                      >
                        <CalendarHighlight
                          $day
                          pointerEvents="none"
                          $selected={date !== null && (date === draft.from || date === draft.to)}
                          $inside={date !== null && date > draft.from && date < draft.to}
                        >
                          <AppText
                            variant="label"
                            style={{
                              color:
                                date === draft.from || date === draft.to
                                  ? theme.colors.surface.default
                                  : theme.colors.text.primary,
                            }}
                          >
                            {date ? Number(date.slice(-2)) : ''}
                          </AppText>
                        </CalendarHighlight>
                      </CalendarCell>
                    ))}
                  </CalendarRow>
                ))}
              </CalendarGrid>
            ) : (
              <CalendarGrid>
                {chunkRows(
                  Array.from({ length: 12 }, (_, index) => (calendarMode === 'year' ? yearPage + index : index + 1)),
                  3,
                ).map((optionRow, rowIndex) => (
                  <CalendarRow key={`option-row-${rowIndex}`}>
                    {optionRow.map((value) => {
                      const selected = value === Number(calendarMode === 'year' ? month.slice(0, 4) : month.slice(5))
                      return (
                        <CalendarOption
                          key={value}
                          onPress={() => {
                            setMonth(
                              calendarMode === 'year'
                                ? `${value}${month.slice(4)}`
                                : `${month.slice(0, 4)}-${String(value).padStart(2, '0')}`,
                            )
                            setCalendarMode(calendarMode === 'year' ? 'month' : 'day')
                            animateGridSwitch(0)
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`${value}${calendarMode === 'year' ? '年' : '月'}`}
                          accessibilityState={{ selected }}
                        >
                          <CalendarHighlight pointerEvents="none" $selected={false} $inside={selected} />
                          <AppText
                            variant="label"
                            style={{ color: selected ? theme.colors.brand.action : theme.colors.text.primary }}
                          >
                            {value}
                            {calendarMode === 'month' ? '月' : ''}
                          </AppText>
                        </CalendarOption>
                      )
                    })}
                  </CalendarRow>
                ))}
              </CalendarGrid>
            )}
            </Animated.View>
            {dateError && (
              <AppText accessibilityRole="alert" variant="caption" style={{ color: theme.colors.feedback.error }}>
                {messages.invalidRange}
              </AppText>
            )}
            <Row>
              <View style={{ flex: 1 }}>
                <ActionButton label={messages.cancel} secondary onPress={onCancel} />
              </View>
              <View style={{ flex: 1 }}>
                <ActionButton label={messages.confirm} onPress={handleConfirm} />
              </View>
            </Row>
          </ScrollView>
      </Sheet>
    </CenteredModal>
  )
}
