/** 出生日期单日选择六行日历弹窗；支持 12 年分页年份／月份切换、清除与禁选未来日期。 */

import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, ScrollView, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppText } from '@/shared/components/AppText'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { beijingToday } from '@/shared/dateTime'
import { ArrowLeft, ArrowRight } from '@/shared/graphics'
import { UI_MOTION, useReducedMotion } from '@/shared/motion'
import {
  CalendarCell,
  CalendarGrid,
  CalendarHighlight,
  CalendarOption,
  CalendarRow,
  CalendarWeekdayCell,
  ClearAction,
  Row,
  Sheet,
  SheetHeader,
  SummaryBar,
  SummaryCopy,
  TextButton,
} from './styles'

const DEFAULT_MONTH = '1995-01'
const DEFAULT_MIN_YEAR = 1900
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'] as const

/** 将扁平网格项按固定列数切分为显式行数组。 */
function chunkRows<T>(items: readonly T[], columns: number): T[][] {
  const rows: T[][] = []
  for (let start = 0; start < items.length; start += columns) {
    rows.push(items.slice(start, start + columns))
  }
  return rows
}

/** 按 UTC 构造固定六行（42 格）日历数组，避免切月时弹窗高度跳变。 */
function buildMonthCells(month: string): (string | null)[] {
  const [yearText, monthText] = month.split('-')
  const year = Number(yearText)
  const monthIndex = Number(monthText) - 1
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay()
  const totalDays = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  const cells: (string | null)[] = Array<null>(firstDay).fill(null)
  for (let day = 1; day <= totalDays; day += 1) {
    cells.push(`${month}-${String(day).padStart(2, '0')}`)
  }
  while (cells.length < 42) {
    cells.push(null)
  }
  return cells
}

/** 按月份偏移移动 YYYY-MM 字符串，并限制在合法年月边界内。 */
function shiftMonth(month: string, delta: number, minYear: number, maxMonth: string): string {
  const [yearText, monthText] = month.split('-')
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1 + delta, 1))
  const next = `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
  const minMonth = `${minYear}-01`
  if (next < minMonth) return minMonth
  if (next > maxMonth) return maxMonth
  return next
}

/** 出生日期单日历弹窗属性。 */
export interface BirthDateModalProps {
  /** 是否可见。 */
  visible: boolean
  /** 当前已保存出生日期（YYYY-MM-DD）；未填写时为 null。 */
  value: string | null
  /** 弹窗标题，默认「选择出生日期」。 */
  title?: string
  /** 可选上限日期（YYYY-MM-DD），默认取北京时间今天。 */
  maxDate?: string
  /** 最小可选年份，默认 1900。 */
  minYear?: number
  /** 取消、遮罩或系统返回回调，不修改已保存值。 */
  onCancel: () => void
  /** 点选日期或清除并确认后回调提交。 */
  onConfirm: (date: string | null) => void
}

/** 受控单日历弹窗，视觉与交互对齐历史页六行日历。 */
export function BirthDateModal({
  visible,
  value,
  title = '选择出生日期',
  maxDate,
  minYear = DEFAULT_MIN_YEAR,
  onCancel,
  onConfirm,
}: BirthDateModalProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { fontScale } = useWindowDimensions()
  const upperDate = maxDate ?? beijingToday()
  const maxYear = Number(upperDate.slice(0, 4))
  const maxMonth = upperDate.slice(0, 7)

  const [draft, setDraft] = useState<string | null>(value)
  const [month, setMonth] = useState(() => (value ?? DEFAULT_MONTH).slice(0, 7))
  const [mode, setMode] = useState<'day' | 'month' | 'year'>('day')
  const [yearPage, setYearPage] = useState(() => Math.floor(Number((value ?? DEFAULT_MONTH).slice(0, 4)) / 12) * 12)
  const [dirty, setDirty] = useState(false)
  const reducedMotion = useReducedMotion()
  const gridOpacity = useRef(new Animated.Value(1)).current
  const gridTranslateX = useRef(new Animated.Value(0)).current
  const gridTranslateY = useRef(new Animated.Value(0)).current
  const gridAnimRef = useRef<Animated.CompositeAnimation | null>(null)

  /** 翻月或切换日／月／年视图时为网格区播放 160ms 轻位移淡入，保持六行高度不变。 */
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
    const baseMonth = (value && value <= upperDate ? value : DEFAULT_MONTH).slice(0, 7)
    setDraft(value)
    setMonth(baseMonth)
    setMode('day')
    setYearPage(Math.floor(Number(baseMonth.slice(0, 4)) / 12) * 12)
    setDirty(false)
  }, [visible, value, upperDate, gridOpacity, gridTranslateX, gridTranslateY])

  const currentYear = Number(month.slice(0, 4))
  const currentMonthNumber = Number(month.slice(5))

  const prevDisabled =
    mode === 'year'
      ? yearPage <= minYear
      : mode === 'month'
        ? currentYear <= minYear
        : month <= `${minYear}-01`

  const nextDisabled =
    mode === 'year'
      ? yearPage + 12 > maxYear
      : mode === 'month'
        ? currentYear >= maxYear
        : month >= maxMonth

  function moveView(direction: -1 | 1) {
    if ((direction === -1 && prevDisabled) || (direction === 1 && nextDisabled)) return
    if (mode === 'year') {
      setYearPage((current) => current + direction * 12)
      animateGridSwitch(direction)
      return
    }
    if (mode === 'month') {
      const nextYear = Math.max(minYear, Math.min(maxYear, currentYear + direction))
      setMonth(`${nextYear}-${month.slice(5)}`)
      animateGridSwitch(direction)
      return
    }
    setMonth((current) => shiftMonth(current, direction, minYear, maxMonth))
    animateGridSwitch(direction)
  }

  function handleConfirm() {
    if (!dirty) {
      onCancel()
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
              {title}
            </AppText>
          </SheetHeader>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 12 }}
            showsVerticalScrollIndicator={false}
          >
            <SummaryBar>
              <SummaryCopy>
                <AppText variant="caption" tone="secondary">
                  已选出生日期
                </AppText>
                <AppText
                  variant="label"
                  style={{
                    color: draft ? theme.colors.text.primary : theme.colors.text.muted,
                    fontWeight: draft ? '600' : '400',
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {draft ?? '未填写'}
                </AppText>
              </SummaryCopy>
              {draft ? (
                <ClearAction
                  onPress={() => {
                    setDraft(null)
                    setDirty(true)
                    setMode('day')
                  }}
                  accessibilityRole="button"
                >
                  <AppText variant="label" style={{ color: theme.colors.brand.action }}>
                    清除
                  </AppText>
                </ClearAction>
              ) : null}
            </SummaryBar>

            <Row>
              <TextButton
                $disabled={prevDisabled}
                disabled={prevDisabled}
                onPress={() => moveView(-1)}
                accessibilityRole="button"
                accessibilityLabel={mode === 'day' ? '上个月' : mode === 'month' ? '上一年' : '上十二年'}
              >
                <ArrowLeft size={20} color={theme.colors.brand.action} />
              </TextButton>
              <Row style={{ gap: 0 }}>
                <TextButton
                  onPress={() => {
                    setYearPage(Math.floor(currentYear / 12) * 12)
                    setMode((current) => (current === 'year' ? 'day' : 'year'))
                    animateGridSwitch(0)
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="选择年份"
                  accessibilityState={{ selected: mode === 'year' }}
                >
                  <AppText
                    variant="section"
                    style={{ color: mode === 'year' ? theme.colors.brand.action : theme.colors.text.primary }}
                  >
                    {mode === 'year' ? `${yearPage}至${yearPage + 11}` : `${currentYear}年`}
                  </AppText>
                </TextButton>
                {mode !== 'year' ? (
                  <TextButton
                    onPress={() => {
                      setMode((current) => (current === 'month' ? 'day' : 'month'))
                      animateGridSwitch(0)
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="选择月份"
                    accessibilityState={{ selected: mode === 'month' }}
                  >
                    <AppText
                      variant="section"
                      style={{ color: mode === 'month' ? theme.colors.brand.action : theme.colors.text.primary }}
                    >
                      {month.slice(5)}月
                    </AppText>
                  </TextButton>
                ) : null}
              </Row>
              <TextButton
                $disabled={nextDisabled}
                disabled={nextDisabled}
                onPress={() => moveView(1)}
                accessibilityRole="button"
                accessibilityLabel={mode === 'day' ? '下个月' : mode === 'month' ? '下一年' : '下十二年'}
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
            {mode === 'day' ? (
              <CalendarGrid>
                <CalendarRow>
                  {WEEKDAYS.map((weekday) => (
                    <CalendarWeekdayCell key={weekday}>
                      <AppText variant="caption" tone="secondary">
                        {weekday}
                      </AppText>
                    </CalendarWeekdayCell>
                  ))}
                </CalendarRow>
                {chunkRows(buildMonthCells(month), 7).map((week, rowIndex) => (
                  <CalendarRow key={`week-${rowIndex}`}>
                    {week.map((date, colIndex) => {
                      const disabled =
                        date === null || date > upperDate || Number(date.slice(0, 4)) < minYear
                      const selected = date !== null && date === draft
                      return (
                        <CalendarCell
                          key={date ?? `empty-${rowIndex}-${colIndex}`}
                          $disabled={date !== null && disabled}
                          disabled={disabled}
                          accessibilityRole="button"
                          accessibilityLabel={date ?? undefined}
                          accessibilityState={{ selected, disabled }}
                          onPress={() => {
                            if (!date || disabled) return
                            setDraft(date)
                            setDirty(true)
                          }}
                        >
                          <CalendarHighlight $day $selected={selected} pointerEvents="none">
                            <AppText
                              variant="label"
                              style={{
                                color: selected ? theme.colors.surface.default : theme.colors.text.primary,
                              }}
                            >
                              {date ? Number(date.slice(-2)) : ''}
                            </AppText>
                          </CalendarHighlight>
                        </CalendarCell>
                      )
                    })}
                  </CalendarRow>
                ))}
              </CalendarGrid>
            ) : (
              <CalendarGrid>
                {chunkRows(
                  Array.from({ length: 12 }, (_, index) => (mode === 'year' ? yearPage + index : index + 1)),
                  3,
                ).map((optionRow, rowIndex) => (
                  <CalendarRow key={`option-row-${rowIndex}`}>
                    {optionRow.map((optionValue) => {
                      const selected = optionValue === (mode === 'year' ? currentYear : currentMonthNumber)
                      const disabled =
                        mode === 'year'
                          ? optionValue < minYear || optionValue > maxYear
                          : `${currentYear}-${String(optionValue).padStart(2, '0')}-01` > upperDate
                      return (
                        <CalendarOption
                          key={optionValue}
                          $disabled={disabled}
                          disabled={disabled}
                          onPress={() => {
                            if (disabled) return
                            if (mode === 'year') {
                              const targetMonth = `${optionValue}-${month.slice(5)}`
                              setMonth(targetMonth > maxMonth ? maxMonth : targetMonth)
                              setMode('month')
                            } else {
                              setMonth(`${currentYear}-${String(optionValue).padStart(2, '0')}`)
                              setMode('day')
                            }
                            animateGridSwitch(0)
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`${optionValue}${mode === 'year' ? '年' : '月'}`}
                          accessibilityState={{ selected, disabled }}
                        >
                          <CalendarHighlight $selected={selected} pointerEvents="none" />
                          <AppText
                            variant="label"
                            style={{ color: selected ? theme.colors.brand.action : theme.colors.text.primary }}
                          >
                            {optionValue}
                            {mode === 'month' ? '月' : ''}
                          </AppText>
                        </CalendarOption>
                      )
                    })}
                  </CalendarRow>
                ))}
              </CalendarGrid>
            )}
            </Animated.View>

            <Row>
              <View style={{ flex: 1 }}>
                <ActionButton label="取消" secondary onPress={onCancel} />
              </View>
              <View style={{ flex: 1 }}>
                <ActionButton label="确认" onPress={handleConfirm} />
              </View>
            </Row>
          </ScrollView>
      </Sheet>
    </CenteredModal>
  )
}
