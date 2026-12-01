/** 无底栏独立历史记录页：按指标与起止日期每页 50 条分页浏览并直达接触式详细结果。 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useIsFocused } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useStore } from '@nanostores/react'
import { useTheme } from 'styled-components/native'
import Svg, { Path } from 'react-native-svg'
import { useAuthState } from '@/app/auth/useAuthState'
import type { RootStackParamList } from '@/app/navigation/types'
import { AppText } from '@/shared/components/AppText'
import { GradientBackground } from '@/shared/components/GradientBackground'
import { LoadingIndicator } from '@/shared/components/LoadingIndicator'
import { SelectionSheet } from '@/shared/components/SelectionSheet'
import { ArrowRight, ChevronRight } from '@/shared/graphics'
import { historyMessages } from '../historyMessages'
import { HistoryDateModal } from '../HistoryDateModal'
import { HistoryMetricHeader } from '../HistoryMetricHeader'
import { HistoryRecordCard } from '../HistoryRecordCard'
import {
  HISTORY_METRICS,
  HISTORY_RECORDS_PAGE_SIZE,
  defaultHistoryRecordsRange,
  formatHistoryRangeLabel,
  isValidHistoryRange,
  mapHistoryRecordsPage,
} from '../historyModel'
import type {
  HistoryMetric,
  HistoryRange,
  HistoryRecord,
  HistoryRecordTargetRoute,
} from '../historyModel'
import { useHistoryRecordsPage } from './useHistoryRecordsPage'
import {
  ActionLink,
  BackButton,
  DateTrigger,
  EmptyState,
  FilterBar,
  PageButton,
  PaginationBar,
  RecordsList,
  ScreenSurface,
  TopBar,
  TopBarSpacer,
} from './styles'

type Overlay = 'metrics' | 'calendar' | null

/** 日历图标，与日期区间入口配色一致。 */
function CalendarIcon() {
  const theme = useTheme()
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" accessible={false}>
      <Path
        d="M8 3v4m8-4v4M4 10h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z"
        fill="none"
        stroke={theme.colors.brand.action}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

/** 独立历史记录页：从趋势页带入筛选或从我的页默认查询血压近 30 天，支持真实分页与详情返回保留。 */
export function HistoryRecordsScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'HistoryRecords'>) {
  const theme = useTheme()
  const messages = useStore(historyMessages)
  const auth = useAuthState()
  const focused = useIsFocused()
  const scrollRef = useRef<ScrollView | null>(null)

  const [metric, setMetric] = useState<HistoryMetric>(() => route.params?.metric ?? 'bloodPressure')
  const [range, setRange] = useState<HistoryRange>(() => {
    const from = route.params?.from
    const to = route.params?.to
    if (from && to && isValidHistoryRange({ from, to })) return { from, to }
    return defaultHistoryRecordsRange()
  })
  const [page, setPage] = useState(1)
  const [overlay, setOverlay] = useState<Overlay>(null)

  const pageQuery = useHistoryRecordsPage(metric, range, page, focused)
  const mapped = useMemo(
    () => mapHistoryRecordsPage(auth, metric, range, pageQuery.data),
    [auth, metric, range, pageQuery.data],
  )
  const loading = auth.status === 'authenticated' && pageQuery.fetching
  const failed = auth.status === 'authenticated' && !loading && pageQuery.error != null
  const totalPages = Math.max(1, Math.ceil(mapped.total / HISTORY_RECORDS_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)

  useEffect(() => {
    if (!focused) setOverlay(null)
  }, [focused])

  useEffect(() => {
    if (!loading && !failed && page > totalPages) {
      setPage(totalPages)
    }
  }, [loading, failed, page, totalPages])

  const names: Record<HistoryMetric, string> = {
    bloodPressure: messages.bloodPressure,
    heartRate: messages.heartRate,
    respirationRate: messages.respirationRate,
    oxygenSaturation: messages.oxygenSaturation,
    diabetesRisk: messages.diabetesRisk,
  }
  const unit = metric === 'bloodPressure'
    ? messages.bloodPressureUnit
    : metric === 'oxygenSaturation'
      ? messages.oxygenUnit
      : metric === 'diabetesRisk'
        ? ''
        : messages.rateUnit
  const rangeLabel = formatHistoryRangeLabel(range)
  const spansMultipleYears = range.from.slice(0, 4) !== range.to.slice(0, 4)
    || (mapped.items.length > 1
      && mapped.items[0].date.slice(0, 4) !== mapped.items[mapped.items.length - 1].date.slice(0, 4))

  /** 切换指标时回到第 1 页，保留日期区间。 */
  function chooseMetric(nextMetric: HistoryMetric) {
    setMetric(nextMetric)
    setPage(1)
    setOverlay(null)
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }

  /** 确认合法日期区间时回到第 1 页。 */
  function confirmRange(nextRange: HistoryRange) {
    setRange(nextRange)
    setPage(1)
    setOverlay(null)
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }

  /** 翻页并滚回列表顶部。 */
  function movePage(delta: -1 | 1) {
    const next = Math.min(totalPages, Math.max(1, currentPage + delta))
    if (next === currentPage) return
    setPage(next)
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }

  /** 接触式记录凭 taskId 直达对应详细结果页，返回后保留当前筛选与页码。 */
  function handleOpenDetail(targetRoute: Exclude<HistoryRecordTargetRoute, null>, record: HistoryRecord) {
    navigation.navigate(targetRoute, { taskId: record.taskId })
  }

  const startIndex = (currentPage - 1) * HISTORY_RECORDS_PAGE_SIZE
  const rangeStart = mapped.items.length > 0 ? startIndex + 1 : 0
  const rangeEnd = startIndex + mapped.items.length
  const showEmpty = !loading && !failed && (auth.status !== 'authenticated' || mapped.total === 0 || mapped.items.length === 0)

  return (
    <>
      <ScreenSurface edges={['top', 'left', 'right', 'bottom']}>
        <GradientBackground variant="home" />
        <TopBar>
          <BackButton
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={messages.historyRecordsBack}
            style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
          >
            <Svg
              width={24}
              height={24}
              viewBox="0 0 24 24"
              fill="none"
              stroke={theme.colors.brand.action}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              accessible={false}
            >
              <Path d="m15 18-6-6 6-6" />
            </Svg>
          </BackButton>
          <AppText style={{ fontSize: 18, lineHeight: 26, fontWeight: '600' }} accessibilityRole="header">
            {messages.historyRecordsTitle}
          </AppText>
          <TopBarSpacer accessible={false} />
        </TopBar>

        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            flexGrow: 1,
            paddingTop: 4,
            paddingHorizontal: theme.layout.pageGutter,
            paddingBottom: 24,
          }}
        >
          <HistoryMetricHeader
            metric={metric}
            names={names}
            chooseMetricLabel={messages.chooseMetric}
            expanded={overlay === 'metrics'}
            onOpenSheet={() => setOverlay('metrics')}
            onSelectMetric={chooseMetric}
            compact
          />
          <FilterBar>
            <DateTrigger
              onPress={() => setOverlay('calendar')}
              accessibilityRole="button"
              accessibilityLabel={messages.chooseDates}
              style={({ pressed }) =>
                pressed ? { backgroundColor: theme.colors.brand.subtle } : undefined
              }
            >
              <CalendarIcon />
              <AppText
                style={{
                  fontSize: 13,
                  lineHeight: 18,
                  fontWeight: '500',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {rangeLabel}
              </AppText>
              <ChevronRight
                size={14}
                color={theme.colors.text.muted}
                style={{ transform: [{ rotate: '90deg' }] }}
              />
            </DateTrigger>
            {!loading && !failed && (
              <AppText variant="caption" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                {messages.historyRecordsTotal({ total: auth.status === 'authenticated' ? mapped.total : 0 })}
              </AppText>
            )}
          </FilterBar>

          {loading ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 260 }}>
              <LoadingIndicator size={36} />
            </View>
          ) : failed ? (
            <EmptyState>
              <AppText style={{ fontSize: 16, lineHeight: 24, fontWeight: '500', textAlign: 'center' }}>
                {messages.loadFailed}
              </AppText>
              <ActionLink accessibilityRole="button" onPress={pageQuery.refresh}>
                <AppText variant="label" style={{ color: theme.colors.brand.action }}>
                  {messages.retry}
                </AppText>
                <ArrowRight size={16} color={theme.colors.brand.action} />
              </ActionLink>
            </EmptyState>
          ) : showEmpty ? (
            <EmptyState>
              <AppText style={{ fontSize: 16, lineHeight: 24, fontWeight: '500', textAlign: 'center' }}>
                {messages.historyRecordsEmptyTitle({ metric: names[metric] })}
              </AppText>
              <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
                {messages.historyRecordsEmptyHint}
              </AppText>
              <ActionLink
                accessibilityRole="button"
                onPress={() => navigation.navigate('ProductTabs', { screen: 'Features' })}
              >
                <AppText variant="label" style={{ color: theme.colors.brand.action }}>
                  {messages.measure}
                </AppText>
                <ArrowRight size={16} color={theme.colors.brand.action} />
              </ActionLink>
            </EmptyState>
          ) : (
            <>
              <RecordsList>
                {mapped.items.map((record) => (
                  <HistoryRecordCard
                    key={record.id}
                    record={record}
                    unit={unit}
                    showYear={spansMultipleYears}
                    onOpenDetail={handleOpenDetail}
                  />
                ))}
              </RecordsList>
              {totalPages > 1 && (
                <PaginationBar>
                  <PageButton
                    $disabled={currentPage <= 1}
                    disabled={currentPage <= 1}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: currentPage <= 1 }}
                    onPress={() => movePage(-1)}
                    style={({ pressed }) =>
                      pressed && currentPage > 1 ? { backgroundColor: theme.colors.brand.subtle } : undefined
                    }
                  >
                    <AppText
                      style={{
                        fontSize: 13,
                        lineHeight: 18,
                        fontWeight: '500',
                        color: currentPage <= 1 ? theme.colors.text.muted : theme.colors.brand.action,
                      }}
                    >
                      {messages.previousPage}
                    </AppText>
                  </PageButton>
                  <AppText
                    variant="caption"
                    tone="secondary"
                    style={{ textAlign: 'center', fontVariant: ['tabular-nums'], flex: 1 }}
                  >
                    {messages.pageStatus({
                      page: currentPage,
                      totalPages,
                      start: rangeStart,
                      end: rangeEnd,
                    })}
                  </AppText>
                  <PageButton
                    $disabled={currentPage >= totalPages}
                    disabled={currentPage >= totalPages}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: currentPage >= totalPages }}
                    onPress={() => movePage(1)}
                    style={({ pressed }) =>
                      pressed && currentPage < totalPages ? { backgroundColor: theme.colors.brand.subtle } : undefined
                    }
                  >
                    <AppText
                      style={{
                        fontSize: 13,
                        lineHeight: 18,
                        fontWeight: '500',
                        color: currentPage >= totalPages ? theme.colors.text.muted : theme.colors.brand.action,
                      }}
                    >
                      {messages.nextPage}
                    </AppText>
                  </PageButton>
                </PaginationBar>
              )}
            </>
          )}

          {!loading && !failed && (
            <AppText
              variant="caption"
              tone="muted"
              style={{ lineHeight: 18, textAlign: 'center', marginTop: 20, marginBottom: 4 }}
            >
              {messages.disclaimer}
            </AppText>
          )}
        </ScrollView>
      </ScreenSurface>

      <SelectionSheet
        visible={focused && overlay === 'metrics'}
        title={messages.chooseMetric}
        cancelLabel={messages.cancel}
        confirmLabel={messages.confirm}
        value={metric}
        options={HISTORY_METRICS.map((item) => ({ value: item, label: names[item] }))}
        onCancel={() => setOverlay(null)}
        onConfirm={chooseMetric}
      />
      <HistoryDateModal
        visible={focused && overlay === 'calendar'}
        range={range}
        onCancel={() => setOverlay(null)}
        onConfirm={confirmRange}
      />
    </>
  )
}
