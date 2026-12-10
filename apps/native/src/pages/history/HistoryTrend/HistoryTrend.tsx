/** 历史正向健康读数的独立 ECharts 原生 SVG；支持参考区间分段着色与均值参考虚线。 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, View, type GestureResponderEvent } from 'react-native'
import SvgChart, { SVGRenderer } from '@wuba/react-native-echarts/svgChart'
import { init, use } from 'echarts/core'
import type { ComposeOption, EChartsType } from 'echarts/core'
import { install as LineChart } from 'echarts/lib/chart/line/install'
import type { LineSeriesOption } from 'echarts/charts'
import { install as GridComponent } from 'echarts/lib/component/grid/install'
import { install as LegendPlainComponent } from 'echarts/lib/component/legend/installLegendPlain'
import { install as MarkLineComponent } from 'echarts/lib/component/marker/installMarkLine'
import { install as MarkPointComponent } from 'echarts/lib/component/marker/installMarkPoint'
import { install as TooltipComponent } from 'echarts/lib/component/tooltip/install'
import { install as VisualMapPiecewiseComponent } from 'echarts/lib/component/visualMap/installVisualMapPiecewise'
import type {
  GridComponentOption,
  LegendComponentOption,
  MarkLineComponentOption,
  MarkPointComponentOption,
  TooltipComponentOption,
  VisualMapComponentOption,
} from 'echarts/components'
import { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import { formatBeijingDateTime } from '@/shared/dateTime'
import { classifyHistoryReading, formatHistoryNumber } from '../historyModel'
import type {
  HistoryMetric,
  HistoryNormalRange,
  HistoryRange,
  HistoryReadingStatus,
  HistoryRecord,
  HistoryStatistic,
} from '../historyModel'
import { ChartStage, ChartTitle, LegendButton, LegendRow, LegendStroke, ReadingTooltip } from './styles'

use([
  LineChart,
  GridComponent,
  LegendPlainComponent,
  TooltipComponent,
  MarkPointComponent,
  MarkLineComponent,
  VisualMapPiecewiseComponent,
  SVGRenderer,
])

type TrendOption = ComposeOption<
  | LineSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | TooltipComponentOption
  | MarkPointComponentOption
  | MarkLineComponentOption
  | VisualMapComponentOption
>

/** 当前筛选结果的纯展示输入，不承担认证、查询或医学判断。 */
export interface HistoryTrendProps {
  /** 当前展示的健康指标；用于区分同指标平滑更新与跨指标从左向右描线入场。 */
  metric: HistoryMetric
  /** 图内左上角展示的趋势标题，如「血压趋势」。 */
  title: string
  /** 按测量时间正序排列的实际区间记录，不补零或补造日期。 */
  records: readonly HistoryRecord[]
  /** 与 records 同源、按读数组件顺序排列的区间统计。 */
  statistics: readonly HistoryStatistic[]
  /** 与读数组件一一对应的参考正常区间，仅用于分段着色展示。 */
  normalRanges: readonly HistoryNormalRange[]
  /** 已提交的含首尾日历区间，用于保持真实日期坐标边界。 */
  range: HistoryRange
  /** 各读数组件的本地化名称，血压依次为收缩压和舒张压。 */
  labels: readonly string[]
  /** 当前指标单位，供交互提示显示。 */
  unit: string
  /** 纵轴下界、上界及刻度间隔，不用于推断健康等级。 */
  domain: readonly [number, number, number]
  /** 均值参考线标签前缀，如「均值」。 */
  averageLabel: string
  /** 最高值标记的本地化语义名称，图中以状态色上三角表示。 */
  maximumLabel: string
  /** 最低值标记的本地化语义名称，图中以状态色下三角表示。 */
  minimumLabel: string
  /** 最高最低相等时的合并语义名称，图中以双三角表示。 */
  combinedLabel: string
  /** 趋势区域的完整无障碍说明。 */
  accessibilityLabel: string
  /** 图例显隐操作的无障碍说明。 */
  legendAccessibility: string
  /** 外层处于加载浮层期间暂停交互并立即撤下已打开的点位提示。 */
  suspended?: boolean
}

/** 将六位十六进制颜色转为 rgba 字符串，避免原生 SVG 渲染器忽略八位十六进制透明度。 */
function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

/** 按正常、偏低与偏高参考区间拆分 ECharts 分段着色配置；保留有限区间以兼容 SVG 渲染器。 */
function buildVisualMapPieces(
  range: HistoryNormalRange | undefined,
  domain: readonly [number, number, number],
  palette: { low: string; normal: string; high: string },
) {
  if (!range) return [{ gte: domain[0], lte: domain[1], color: palette.normal }]
  const pieces: Array<{ lt?: number; gte?: number; lte?: number; gt?: number; color: string }> = []
  if (range.lowBelow !== undefined) pieces.push({ lt: range.lowBelow, color: palette.low })
  const normalPiece: { gte?: number; lt?: number; lte?: number; color: string } = { color: palette.normal }
  if (range.lowBelow !== undefined) normalPiece.gte = range.lowBelow
  if (range.highAt !== undefined) normalPiece.lt = range.highAt
  else if (range.highAbove !== undefined) normalPiece.lte = range.highAbove
  else normalPiece.lte = Math.max(domain[1], (range.lowBelow ?? 0) + 1)
  pieces.push(normalPiece)
  if (range.highAt !== undefined) pieces.push({ gte: range.highAt, color: palette.high })
  else if (range.highAbove !== undefined) pieces.push({ gt: range.highAbove, color: palette.high })
  else pieces.push({ gt: normalPiece.lte, color: palette.normal })
  return pieces
}

/** 日粒度按当日实际记录时间戳动态计算 X 轴起止范围，避免固定 24 小时刻度导致数据聚集。 */
function dailyTimeBounds(
  times: readonly number[],
  dayStart: number,
  dayEnd: number,
): { min: number; max: number } {
  if (times.length === 0) return { min: dayStart, max: dayEnd }
  const first = Math.min(...times)
  const last = Math.max(...times)
  const span = last - first
  if (span === 0) {
    const halfWindow = 30 * 60_000
    return {
      min: Math.max(dayStart, first - halfWindow),
      max: Math.min(dayEnd, last + halfWindow),
    }
  }
  const pad = Math.max(2 * 60_000, Math.round((span * 0.08) / 60_000) * 60_000)
  return {
    min: Math.max(dayStart, first - pad),
    max: Math.min(dayEnd, last + pad),
  }
}

/** 图例仅操作血压双曲线、面积、均值线和极值，统计始终由调用方的筛选结果决定。 */
export function HistoryTrend(props: HistoryTrendProps) {
  const theme = useTheme()
  const host = useRef<HTMLElement | null>(null)
  const chart = useRef<EChartsType | null>(null)
  const [width, setWidth] = useState(0)
  const opacity = useRef(new Animated.Value(0)).current
  const rendered = useRef(false)
  const entered = useRef(false)
  const [initialized, setInitialized] = useState(false)
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null)
  const readingId = useRef(0)
  const [reading, setReading] = useState<{
    /** 本次点击标识，隔离已撤下浮层的迟到布局。 */
    id: number
    /** 点击时图表配置的身份，更新后不再展示旧内容。 */
    option: TrendOption
    /** 点击时区域宽度，尺寸变化后撤下旧定位。 */
    width: number
    /** 当前区间实际记录的索引。 */
    index: number
    /** 选中点在图表内的横向位置，单位 dp。 */
    x: number
    /** 选中点在图表内的纵向位置，单位 dp。 */
    y: number
    /** 浮层自然尺寸，首次测量前不显示。 */
    size: { width: number; height: number } | null
  } | null>(null)
  const selectionKey = JSON.stringify([props.metric, props.range.from, props.range.to, props.records.map((record) => record.id), props.labels])
  const [legendState, setLegendState] = useState<{ selectionKey: string; hidden: readonly number[] }>({ selectionKey, hidden: [] })
  const hidden = legendState.selectionKey === selectionKey ? legendState.hidden : []
  const lastPoint = useRef<number | null>(null)
  /** 按下位置确定触摸坐标，横向意图明确后才阻止父页面接管。 */
  const touch = useRef<{ pageX: number; pageY: number; x: number; dragging: boolean } | null>(null)
  const colors = [theme.colors.brand.primary, theme.colors.brand.gradient.end]
  const showLegend = props.labels.length > 1

  useEffect(() => {
    let mounted = true
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (mounted) setReduceMotion(enabled)
    })
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => { if (mounted) setReduceMotion(enabled) },
      () => { if (mounted) setReduceMotion(true) },
    )
    return () => {
      mounted = false
      subscription.remove()
      opacity.stopAnimation()
    }
  }, [opacity])

  useEffect(() => {
    if (!initialized || reduceMotion === null) return
    if (reduceMotion) {
      entered.current = true
      opacity.stopAnimation()
      opacity.setValue(1)
      return
    }
    if (entered.current) return
    entered.current = true
    Animated.timing(opacity, {
      toValue: 1,
      duration: 350,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start()
  }, [initialized, opacity, reduceMotion])

  useEffect(() => {
    setLegendState((previous) => previous.selectionKey === selectionKey ? previous : { selectionKey, hidden: [] })
  }, [selectionKey])

  useEffect(() => {
    if (!props.suspended) return
    chart.current?.dispatchAction({ type: 'downplay' })
    chart.current?.dispatchAction({ type: 'hideTip' })
    lastPoint.current = null
    touch.current = null
    setReading(null)
  }, [props.suspended])

  const option = useMemo<TrendOption>(() => {
    const singleSeries = props.labels.length === 1
    const isSingleDay = props.range.from === props.range.to
    const dayStart = Date.parse(`${props.range.from}T00:00:00+08:00`)
    const dayEnd = Date.parse(`${props.range.to}T23:59:59.999+08:00`)
    const xBounds = isSingleDay
      ? dailyTimeBounds(
        props.records.map((record) => Date.parse(record.measuredAt)),
        dayStart,
        dayEnd,
      )
      : { min: dayStart, max: dayEnd }
    const lowColor = theme.colors.accent.blue
    const highColor = theme.colors.accent.rose
    const highTextColor = theme.colors.accent.roseMuted
    const statusColor = (status: HistoryReadingStatus, normalColor: string) =>
      status === 'high' ? highColor : status === 'low' ? lowColor : normalColor
    const statusTextColor = (status: HistoryReadingStatus, normalColor: string) =>
      status === 'high' ? highTextColor : status === 'low' ? lowColor : normalColor

    return {
      animation: reduceMotion === false,
      animationDuration: 350,
      animationDurationUpdate: 350,
      animationEasing: 'cubicOut',
      animationEasingUpdate: 'cubicOut',
      useUTC: true,
      grid: { left: 0, right: 32, top: singleSeries ? 46 : 52, bottom: 28 },
      legend: {
        show: false,
        data: props.labels.slice(),
        selected: Object.fromEntries(props.labels.map((label, index) => [label, !hidden.includes(index)])),
      },
      visualMap: props.labels.map((_, component) => ({
        show: false,
        type: 'piecewise' as const,
        seriesIndex: component,
        dimension: 1,
        pieces: buildVisualMapPieces(props.normalRanges[component], props.domain, {
          low: lowColor,
          normal: component === 0 ? theme.colors.brand.primary : theme.colors.brand.gradient.end,
          high: highColor,
        }),
      })),
      tooltip: {
        trigger: 'axis',
        triggerOn: 'none',
        showContent: false,
        axisPointer: {
          type: 'line',
          snap: true,
          animation: false,
          lineStyle: { color: theme.colors.text.muted, type: 'dashed' },
        },
      },
      xAxis: {
        type: 'time',
        min: xBounds.min,
        max: xBounds.max,
        ...(isSingleDay ? { minInterval: 60_000 } : {}),
        splitNumber: isSingleDay ? 4 : 3,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: {
          color: theme.colors.text.muted,
          fontSize: 12,
          hideOverlap: true,
          showMinLabel: !isSingleDay,
          alignMinLabel: 'left',
          formatter: (value: number) =>
            formatBeijingDateTime(value, isSingleDay ? 'time' : 'axisDate'),
        },
      },
      yAxis: {
        type: 'value',
        position: 'right',
        min: props.domain[0],
        max: props.domain[1],
        interval: props.domain[2],
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: theme.colors.text.muted, fontSize: 12, margin: 6 },
        splitLine: { lineStyle: { color: theme.colors.border.default, type: 'dashed' } },
      },
      series: props.labels.map((label, component) => {
        const seriesColor = component === 0 ? theme.colors.brand.primary : theme.colors.brand.gradient.end
        const transparentColor = hexToRgba(seriesColor, 0)
        const range = props.normalRanges[component]
        const statistic = props.statistics[component]
        const avgStatus = classifyHistoryReading(statistic.average, range)
        const maxStatus = classifyHistoryReading(statistic.maximum, range)
        const minStatus = classifyHistoryReading(statistic.minimum, range)
        const avgLineColor = statusColor(avgStatus, singleSeries ? theme.colors.brand.action : seriesColor)
        const avgLabelColor = statusTextColor(
          avgStatus,
          singleSeries ? theme.colors.brand.action : (component === 1 ? '#1D9B7B' : theme.colors.brand.action),
        )

        /** 极值绑定时间顺序首条位置，以对应区间状态色三角图标和截断数值标注。 */
        const mark = (
          record: HistoryRecord,
          value: number,
          status: HistoryReadingStatus,
          text: string,
          icon: '▲' | '▼' | '▲▼',
          position: 'top' | 'bottom',
        ) => {
          const index = props.records.indexOf(record)
          return {
            name: text,
            coord: [Date.parse(record.measuredAt), value],
            value,
            label: {
              formatter: `{${status}|${icon}} ${formatHistoryNumber(value)}`,
              position,
              align: props.records.length === 1
                ? 'center' as const
                : index === 0 ? 'left' as const : index >= props.records.length - 2 ? 'right' as const : 'center' as const,
            },
          }
        }

        return {
          id: `history-${props.metric}-${component}`,
          name: label,
          type: 'line' as const,
          data: props.records.map((record) => {
            const value = record.values[component]
            const pointColor = statusColor(classifyHistoryReading(value, range), seriesColor)
            return {
              value: [Date.parse(record.measuredAt), value],
              itemStyle: { color: theme.colors.surface.default, borderWidth: 2, borderColor: pointColor },
              emphasis: { itemStyle: { color: theme.colors.surface.default, borderWidth: 2, borderColor: pointColor } },
            }
          }),
          showSymbol: false,
          symbol: 'circle',
          symbolSize: 7,
          smooth: 0.3,
          smoothMonotone: 'x' as const,
          connectNulls: false,
          lineStyle: { width: 2.5, type: component === 0 ? 'solid' as const : 'dashed' as const },
          areaStyle: {
            origin: 'start' as const,
            opacity: 0.22,
            color: {
              type: 'linear' as const,
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: seriesColor },
                { offset: 1, color: transparentColor },
              ],
            },
          },
          itemStyle: { color: theme.colors.surface.default, borderWidth: 2, borderColor: seriesColor },
          emphasis: { scale: 1.5 },
          markPoint: {
            symbolSize: 0,
            silent: true,
            label: {
              color: theme.colors.text.secondary,
              fontSize: 11,
              distance: 6,
              backgroundColor: hexToRgba(theme.colors.surface.default, 0.9),
              padding: [3, 5],
              borderRadius: 5,
              rich: {
                normal: { color: seriesColor, fontSize: 10 },
                low: { color: lowColor, fontSize: 10 },
                high: { color: highColor, fontSize: 10 },
              },
            },
            data: statistic.minimum === statistic.maximum
              ? [mark(statistic.maximumRecord, statistic.maximum, maxStatus, props.combinedLabel, '▲▼', 'top')]
              : [
                mark(statistic.maximumRecord, statistic.maximum, maxStatus, props.maximumLabel, '▲', 'top'),
                mark(statistic.minimumRecord, statistic.minimum, minStatus, props.minimumLabel, '▼', 'bottom'),
              ],
          },
          markLine: {
            silent: true,
            symbol: ['none', 'none'] as [string, string],
            animation: false,
            lineStyle: { color: hexToRgba(avgLineColor, 0.52), width: 1.5, type: 'dashed' as const },
            label: {
              show: true,
              position: 'insideStartTop' as const,
              distance: 4,
              formatter: `${props.averageLabel} ${formatHistoryNumber(statistic.average)}`,
              color: avgLabelColor,
              fontSize: 11,
              backgroundColor: hexToRgba(theme.colors.surface.default, 0.88),
              padding: [2, 6],
              borderRadius: 4,
            },
            data: [{ yAxis: statistic.average }],
          },
        }
      }),
    }
  }, [props, theme, hidden, reduceMotion])

  useEffect(() => {
    if (!host.current || width <= 0) return
    if (!chart.current) {
      const instance = init(host.current, undefined, { renderer: 'svg', width, height: 232 })
      chart.current = instance
      // 正尺寸布局和首次实际绘制完成后才入场，筛选及交互更新不重播。
      const onFinished = () => {
        if (!rendered.current) {
          rendered.current = true
          setInitialized(true)
        }
        instance.off('finished', onFinished)
      }
      instance.on('finished', onFinished)
    } else if (chart.current.getWidth() !== width) {
      chart.current.resize({ width, height: 232 })
    }
    chart.current.dispatchAction({ type: 'downplay' })
    chart.current.dispatchAction({ type: 'hideTip' })
    // 首帧沿用原生渐入；后续同指标复用系列做平滑过渡，跨指标更换系列 ID 触发从左向右描线入场。
    chart.current.setOption(
      { ...option, animationDuration: rendered.current ? 350 : 0 },
      { replaceMerge: ['series', 'visualMap'] },
    )
    lastPoint.current = null
    touch.current = null
    setReading(null)
  }, [option, width])

  useEffect(() => () => {
    chart.current?.dispose()
    chart.current = null
  }, [])

  /** 原生触摸选择最近的实际记录，提示不补造缺失日期。 */
  function showReading(x: number) {
    const instance = chart.current
    if (!instance || props.records.length === 0 || hidden.length === props.labels.length) return
    const timestamp = instance.convertFromPixel({ xAxisIndex: 0 }, x) as number
    if (!Number.isFinite(timestamp)) return
    let nearest = 0
    for (let index = 1; index < props.records.length; index += 1) {
      if (Math.abs(Date.parse(props.records[index].measuredAt) - timestamp) < Math.abs(Date.parse(props.records[nearest].measuredAt) - timestamp)) {
        nearest = index
      }
    }
    if (lastPoint.current === nearest) return
    if (lastPoint.current !== null) instance.dispatchAction({ type: 'downplay', dataIndex: lastPoint.current })
    lastPoint.current = nearest
    const seriesIndex = props.labels.findIndex((_, index) => !hidden.includes(index))
    if (seriesIndex < 0) return
    const record = props.records[nearest]
    const point = instance.convertToPixel({ seriesIndex }, [Date.parse(record.measuredAt), record.values[seriesIndex]]) as number[]
    if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return
    instance.dispatchAction({ type: 'highlight', dataIndex: nearest })
    instance.dispatchAction({ type: 'showTip', seriesIndex, dataIndex: nearest })
    const id = ++readingId.current
    setReading((previous) => ({ id, option, width, index: nearest, x: point[0], y: point[1], size: previous?.size ?? null }))
  }

  /** 仅接管明确的横向拖动，纵向移动继续由外层页面滚动处理。 */
  function shouldDrag(event: GestureResponderEvent) {
    const start = touch.current
    if (!start || event.nativeEvent.touches.length !== 1) return false
    const dx = event.nativeEvent.pageX - start.pageX
    const dy = event.nativeEvent.pageY - start.pageY
    return Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)
  }

  /** 以按下时的图表坐标加绝对位移选点，不依赖 SVG 子元素的局部坐标。 */
  function dragReading(event: GestureResponderEvent) {
    const start = touch.current
    if (!start) return
    start.dragging = true
    showReading(start.x + event.nativeEvent.pageX - start.pageX)
  }

  // 同一帧即撤下旧筛选、旧尺寸或加载挂起期间的内容，不等待图表更新 effect。
  const activeReading = !props.suspended && reading?.option === option && reading.width === width ? reading : null
  const record = activeReading ? props.records[activeReading.index] : null
  const tooltipSize = activeReading?.size
  const tooltipLeft = activeReading && tooltipSize
    ? Math.max(8, Math.min(width - tooltipSize.width - 8, activeReading.x + 12 + tooltipSize.width <= width - 8 ? activeReading.x + 12 : activeReading.x - tooltipSize.width - 12))
    : 8
  const tooltipTop = activeReading && tooltipSize
    ? Math.max(8, Math.min(232 - tooltipSize.height - 8, activeReading.y - tooltipSize.height / 2))
    : 8

  return (
    <ChartStage style={{ opacity }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <ChartTitle pointerEvents="none">
        <AppText variant="label" tone="secondary">{props.title}</AppText>
      </ChartTitle>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={props.accessibilityLabel}
        style={{ height: 232 }}
        onTouchStart={(event) => {
          const { pageX, pageY, locationX, touches } = event.nativeEvent
          touch.current = touches.length === 1 ? { pageX, pageY, x: locationX, dragging: false } : null
          if (touch.current) showReading(locationX)
        }}
        onStartShouldSetResponder={() => false}
        onMoveShouldSetResponder={shouldDrag}
        onResponderGrant={dragReading}
        onResponderMove={dragReading}
        onResponderTerminationRequest={() => false}
        onResponderRelease={(event) => { dragReading(event); touch.current = null }}
        onResponderTerminate={() => { touch.current = null }}
        onTouchCancel={() => { touch.current = null }}
        onTouchEnd={(event) => {
          const start = touch.current
          if (!start || start.dragging) return
          if (Math.abs(event.nativeEvent.pageX - start.pageX) < 6 && Math.abs(event.nativeEvent.pageY - start.pageY) < 6) {
            showReading(start.x)
          }
          touch.current = null
        }}
      >
        <View pointerEvents="none">
          <SvgChart ref={host} handleGesture={false} style={{ width, height: 232 }} />
        </View>
      </View>
      {showLegend && (
        <LegendRow accessibilityLabel={props.legendAccessibility}>
          {props.labels.map((label, index) => {
            const isHidden = hidden.includes(index)
            return (
              <LegendButton
                key={label}
                accessibilityRole="button"
                accessibilityState={{ selected: !isHidden }}
                onPress={() =>
                  setLegendState({
                    selectionKey,
                    hidden: isHidden ? hidden.filter((item) => item !== index) : [...hidden, index],
                  })
                }
                style={{ opacity: isHidden ? 0.4 : 1 }}
              >
                <LegendStroke style={{ borderColor: colors[index], borderStyle: index === 0 ? 'solid' : 'dashed' }} />
                <AppText
                  variant="caption"
                  tone="secondary"
                  style={isHidden ? { textDecorationLine: 'line-through' } : undefined}
                >
                  {label}
                </AppText>
              </LegendButton>
            )
          })}
        </LegendRow>
      )}
      {activeReading && record ? (
        <ReadingTooltip
          pointerEvents="none"
          onLayout={(event) => {
            const { width: tooltipWidth, height } = event.nativeEvent.layout
            setReading((previous) => previous?.id === activeReading.id
              && (previous.size?.width !== tooltipWidth || previous.size.height !== height)
              ? { ...previous, size: { width: tooltipWidth, height } }
              : previous)
          }}
          style={{
            left: tooltipLeft,
            top: tooltipTop,
            maxWidth: Math.max(0, width - 16),
            opacity: tooltipSize ? 1 : 0,
            boxShadow: [{ offsetX: 0, offsetY: 4, blurRadius: 16, color: `${theme.colors.text.primary}1F` }],
          }}
        >
          <AppText variant="caption" tone="muted">{formatBeijingDateTime(record.measuredAt, 'fullDateTime')}</AppText>
          {record.values.map((value, component) => (
            <AppText key={component} variant="caption">{`${props.labels[component]}  ${formatHistoryNumber(value)} ${props.unit}`}</AppText>
          ))}
        </ReadingTooltip>
      ) : null}
    </ChartStage>
  )
}
