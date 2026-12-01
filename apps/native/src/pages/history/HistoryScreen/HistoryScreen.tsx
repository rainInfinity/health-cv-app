/** 趋势页：真实健康趋势图、平铺统计区、快速检测入口与独立卡片最近记录。 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, View } from 'react-native'
import { useIsFocused } from '@react-navigation/native'
import type { CompositeScreenProps } from '@react-navigation/native'
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { useStore } from '@nanostores/react'
import { useTheme } from 'styled-components/native'
import Svg, { Path } from 'react-native-svg'
import { useAuthState } from '@/app/auth/useAuthState'
import type { ProductTabParamList, RootStackParamList } from '@/app/navigation/types'
import { AppText } from '@/shared/components/AppText'
import { PageContainer } from '@/shared/components/PageContainer'
import { InsetTrack } from '@/shared/components/InsetTrack'
import { SelectionSheet } from '@/shared/components/SelectionSheet'
import { LoadingIndicator } from '@/shared/components/LoadingIndicator'
import { ArrowLeft, ArrowRight, ChevronRight } from '@/shared/graphics'
import { historyMessages } from '../historyMessages'
import { HistoryDateModal } from '../HistoryDateModal'
import { HistoryMetricHeader } from '../HistoryMetricHeader'
import { HistoryQuickMeasure } from '../HistoryQuickMeasure'
import { HistoryRecordCard } from '../HistoryRecordCard'
import { HistoryStatistics } from '../HistoryStatistics'
import { HistoryTrend } from '../HistoryTrend'
import {
  HISTORY_METRICS,
  HISTORY_NORMAL_RANGES,
  HISTORY_PERIODS,
  commitHistoryRange,
  computeHistoryChartDomain,
  formatHistoryRangeLabel,
  initialHistoryFilter,
  moveHistoryPeriod,
  selectHistoryPeriod,
  selectHistoryView,
} from '../historyModel'
import type { HistoryMetric, HistoryRange, HistoryRecord, HistoryRecordTargetRoute } from '../historyModel'
import { useHistoryInterval } from '../useHistoryInterval'
import {
  Empty,
  PeriodButton,
  PeriodHighlight,
  PeriodLabel,
  PeriodTrack,
  RecordsHeader,
  RecordsHeading,
  RecordsList,
  Row,
  Slider,
  TextButton,
  ViewAllButton,
} from './styles'

type Overlay = 'metrics' | 'calendar' | null

type HistoryScreenProps = CompositeScreenProps<
  BottomTabScreenProps<ProductTabParamList, 'History'>,
  NativeStackScreenProps<RootStackParamList>
>

/** 原生 SVG 的日期入口图标，沿用共享线性图标线宽与主题色。 */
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

/** 认证、入口参数和筛选均在本页面组合，不复制认证事实或本地模拟读数。 */
export function HistoryScreen({ route, navigation }: HistoryScreenProps) {
  const theme = useTheme()
  const messages = useStore(historyMessages)
  const auth = useAuthState()
  const focused = useIsFocused()
  const [filter, setFilter] = useState(initialHistoryFilter)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [periodWidth, setPeriodWidth] = useState(0)
  const periodStep = (periodWidth - 4) / 4
  const slider = useRef(new Animated.Value(1)).current
  const [labelOpacity] = useState(() =>
    HISTORY_PERIODS.map((period) => new Animated.Value(filter.period === period ? 1 : 0)),
  )
  const interval = useHistoryInterval(filter, focused)
  const view = useMemo(() => selectHistoryView(auth, filter, interval.data), [auth, filter, interval.data])
  const loading = auth.status === 'authenticated' && (interval.fetching || (!view.complete && !interval.error))
  const names: Record<HistoryMetric, string> = {
    bloodPressure: messages.bloodPressure,
    heartRate: messages.heartRate,
    respirationRate: messages.respirationRate,
    oxygenSaturation: messages.oxygenSaturation,
    diabetesRisk: messages.diabetesRisk,
  }
  const labels = filter.metric === 'bloodPressure' ? [messages.systolic, messages.diastolic] : [names[filter.metric]]
  const unit = filter.metric === 'bloodPressure'
    ? messages.bloodPressureUnit
    : filter.metric === 'oxygenSaturation'
      ? messages.oxygenUnit
      : filter.metric === 'diabetesRisk'
        ? ''
        : messages.rateUnit
  const domain = useMemo(
    () => computeHistoryChartDomain(filter.metric, view.statistics),
    [filter.metric, view.statistics],
  )
  const trendTitle = `${filter.metric === 'oxygenSaturation' ? messages.oxygenTrendName : names[filter.metric]}${messages.trend}`
  const emptyMessage = messages.emptyInterval({ metric: names[filter.metric] })
  const rangeLabel = formatHistoryRangeLabel(filter)
  const periodLabels = [messages.day, messages.sevenDays, messages.thirtyDays, messages.customPeriod]

  useEffect(() => {
    if (route.params?.metric === undefined) return
    const { metric, day } = route.params
    setFilter((current) =>
      day ? { metric: metric!, period: 1, anchor: day, from: day, to: day } : { ...current, metric: metric! },
    )
    setOverlay(null)
    navigation.setParams({ metric: undefined, day: undefined, requestId: undefined })
  }, [route.params?.metric, route.params?.day, route.params?.requestId, navigation])

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(slider, {
        toValue: HISTORY_PERIODS.indexOf(filter.period),
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      ...HISTORY_PERIODS.map((period, index) =>
        Animated.timing(labelOpacity[index], {
          toValue: filter.period === period ? 1 : 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ),
    ])
    animation.start()
    return () => animation.stop()
  }, [filter.period, slider, labelOpacity])

  useEffect(() => {
    if (!focused) setOverlay(null)
  }, [focused])

  /** 指标切换只改指标，保留已提交日期与周期。 */
  function chooseMetric(metric: HistoryMetric) {
    setFilter((current) => ({ ...current, metric }))
    setOverlay(null)
  }

  /** 提交合法自定义日期区间。 */
  function handleConfirmRange(range: HistoryRange) {
    setFilter((current) => commitHistoryRange(current, range))
    setOverlay(null)
  }

  /** 接触式记录凭 taskId 直达对应详细结果页。 */
  function handleOpenDetail(targetRoute: Exclude<HistoryRecordTargetRoute, null>, record: HistoryRecord) {
    navigation.navigate(targetRoute, { taskId: record.taskId })
  }

  /** 携带当前指标与日期区间进入独立历史记录页。 */
  function handleOpenAllRecords() {
    navigation.navigate('HistoryRecords', {
      metric: filter.metric,
      from: filter.from,
      to: filter.to,
      source: 'trends',
    })
  }

  const failed = Boolean(interval.error && !view.complete)
  const isEmpty = !loading && (!view.complete || view.all.length === 0)

  return (
    <>
      <PageContainer
        backgroundVariant="home"
        edges={['top', 'left', 'right']}
        contentContainerStyle={{
          paddingTop: 12,
          paddingHorizontal: theme.layout.pageGutter,
          paddingBottom: 8,
          gap: 0,
        }}
      >
        <HistoryMetricHeader
          metric={filter.metric}
          names={names}
          chooseMetricLabel={messages.chooseMetric}
          expanded={overlay === 'metrics'}
          onOpenSheet={() => setOverlay('metrics')}
          onSelectMetric={chooseMetric}
        />
        <PeriodTrack onLayout={(event) => setPeriodWidth(event.nativeEvent.layout.width)}>
          {periodWidth > 0 && (
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0 }}>
              <InsetTrack width={periodWidth} height={52} />
            </View>
          )}
          {periodWidth > 0 && (
            <Slider
              pointerEvents="none"
              style={{
                width: periodStep - 4,
                transform: [{ translateX: Animated.multiply(slider, periodStep) }],
                boxShadow: `0px 2px 4px ${theme.colors.brand.action}2E, 2px 4px 12px ${theme.colors.text.primary}11`,
              }}
            >
              <InsetTrack width={periodStep - 4} height={44} highlighted recessed={false} />
            </Slider>
          )}
          {HISTORY_PERIODS.map((period, index) => (
            <PeriodButton
              key={period ?? 'custom'}
              hitSlop={{ top: 2, bottom: 2 }}
              accessibilityRole="button"
              accessibilityLabel={periodLabels[index]}
              accessibilityState={{ selected: filter.period === period }}
              onPress={() =>
                period === null
                  ? setOverlay('calendar')
                  : setFilter((current) => selectHistoryPeriod(current, period))
              }
            >
              <PeriodLabel>
                <AppText variant="label" tone="secondary">{periodLabels[index]}</AppText>
                <PeriodHighlight
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{ opacity: labelOpacity[index] }}
                >
                  <AppText variant="label" style={{ color: theme.colors.surface.default }}>
                    {periodLabels[index]}
                  </AppText>
                </PeriodHighlight>
              </PeriodLabel>
            </PeriodButton>
          ))}
        </PeriodTrack>
        <Row style={{ marginTop: 4, marginBottom: 2 }}>
          {filter.period !== null && (
            <TextButton
              onPress={() => setFilter((current) => moveHistoryPeriod(current, -1))}
              accessibilityRole="button"
              accessibilityLabel={messages.previousPeriod}
            >
              <ArrowLeft size={18} color={theme.colors.brand.action} />
            </TextButton>
          )}
          <TextButton
            style={{ flex: 1, flexDirection: 'row', gap: 8, paddingHorizontal: 0 }}
            onPress={() => setOverlay('calendar')}
            accessibilityRole="button"
            accessibilityLabel={messages.chooseDates}
          >
            <AppText variant="caption">{rangeLabel}</AppText>
            <CalendarIcon />
          </TextButton>
          {filter.period !== null && (
            <TextButton
              onPress={() => setFilter((current) => moveHistoryPeriod(current, 1))}
              accessibilityRole="button"
              accessibilityLabel={messages.nextPeriod}
            >
              <ArrowRight size={18} color={theme.colors.brand.action} />
            </TextButton>
          )}
        </Row>

        {loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <LoadingIndicator size={36} />
          </View>
        ) : isEmpty ? (
          <Empty style={{ flex: 1 }}>
            <AppText style={{ fontSize: 16, lineHeight: 24, fontWeight: '500', textAlign: 'center' }}>
              {failed ? messages.loadFailed : emptyMessage}
            </AppText>
            {!failed && (
              <AppText variant="caption" tone="secondary">
                {filter.metric === 'diabetesRisk' ? messages.emptyAssessmentHint : messages.emptyMeasurementHint}
              </AppText>
            )}
            <TextButton
              style={{ flexDirection: 'row', gap: 6 }}
              accessibilityRole="button"
              onPress={failed ? interval.refresh : () => navigation.navigate('Features')}
            >
              <AppText variant="label" style={{ color: theme.colors.brand.action }}>
                {failed ? messages.retry : messages.measure}
              </AppText>
              <ArrowRight size={16} color={theme.colors.brand.action} />
            </TextButton>
          </Empty>
        ) : (
          <>
            {filter.metric !== 'diabetesRisk' && focused && (
              <HistoryTrend
                title={trendTitle}
                records={view.records}
                statistics={view.statistics}
                normalRanges={HISTORY_NORMAL_RANGES[filter.metric]}
                range={filter}
                labels={labels}
                unit={unit}
                domain={domain}
                averageLabel={messages.averageShort}
                maximumLabel={messages.maximum}
                minimumLabel={messages.minimum}
                combinedLabel={messages.combinedExtreme}
                accessibilityLabel={messages.chartAccessibility}
                legendAccessibility={messages.legendAccessibility}
              />
            )}
            {filter.metric !== 'diabetesRisk' && view.statistics.length > 0 && (
              <HistoryStatistics
                metric={filter.metric}
                statistics={view.statistics}
                normalRanges={HISTORY_NORMAL_RANGES[filter.metric]}
                labels={labels}
                unit={unit}
                averagePrefix={messages.average}
                rangeDistributionLabel={messages.rangeDistribution}
                normalRangePrefix={messages.normalRange}
              />
            )}
            <HistoryQuickMeasure metric={filter.metric} focused={focused} />
            <RecordsHeader>
              <RecordsHeading>
                <AppText style={{ fontSize: 16, lineHeight: 24, fontWeight: '500' }}>
                  {filter.metric === 'diabetesRisk' ? messages.recentAssessments : messages.recentMeasurements}
                </AppText>
                <AppText variant="caption" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                  {messages.recentCountSummary({ recent: view.recent.length, total: view.all.length })}
                </AppText>
              </RecordsHeading>
              <ViewAllButton
                accessibilityRole="button"
                onPress={handleOpenAllRecords}
                style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
              >
                <AppText variant="caption" style={{ color: theme.colors.brand.action }}>
                  {messages.viewAll}
                </AppText>
                <ChevronRight size={16} color={theme.colors.brand.action} />
              </ViewAllButton>
            </RecordsHeader>
            <RecordsList>
              {view.recent.map((record) => (
                <HistoryRecordCard
                  key={record.id}
                  record={record}
                  unit={unit}
                  onOpenDetail={handleOpenDetail}
                />
              ))}
            </RecordsList>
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
      </PageContainer>

      <SelectionSheet
        visible={focused && overlay === 'metrics'}
        title={messages.chooseMetric}
        cancelLabel={messages.cancel}
        confirmLabel={messages.confirm}
        value={filter.metric}
        options={HISTORY_METRICS.map((metric) => ({ value: metric, label: names[metric] }))}
        onCancel={() => setOverlay(null)}
        onConfirm={chooseMetric}
      />
      <HistoryDateModal
        visible={focused && overlay === 'calendar'}
        range={{ from: filter.from, to: filter.to }}
        onCancel={() => setOverlay(null)}
        onConfirm={handleConfirmRange}
      />
    </>
  )
}
