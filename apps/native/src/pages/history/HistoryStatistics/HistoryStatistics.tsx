/** 无卡片全宽平铺统计与基于 SVG 的分段渐变区间分布标尺；血压按两行全宽堆叠。 */

import { useEffect, useId, useRef, useState } from 'react'
import { Animated, Easing } from 'react-native'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import { useReducedMotion } from '@/shared/motion'
import {
  classifyHistoryReading,
  computeHistoryMeterBounds,
  formatHistoryNumber,
  meterRatio,
} from '../historyModel'
import type {
  HistoryMetric,
  HistoryNormalRange,
  HistoryReadingStatus,
  HistoryStatistic,
} from '../historyModel'
import {
  AverageGroup,
  ExtremeRow,
  ExtremesColumn,
  MainRow,
  RangeDot,
  RangeHeader,
  RangeMeter,
  RangeScale,
  RangeTrack,
  StatisticBlock,
  StatisticsContainer,
} from './styles'

/** 平铺统计组件属性。 */
export interface HistoryStatisticsProps {
  /** 当前展示指标。 */
  metric: HistoryMetric
  /** 各读数组件的统计结果，血压依次为收缩压与舒张压。 */
  statistics: readonly HistoryStatistic[]
  /** 与读数组件对应的参考正常区间配置。 */
  normalRanges: readonly HistoryNormalRange[]
  /** 各读数组件本地化名称。 */
  labels: readonly string[]
  /** 指标单位。 */
  unit: string
  /** 均值前缀文案（如「平均」）。 */
  averagePrefix: string
  /** 区间分布标签文案。 */
  rangeDistributionLabel: string
  /** 正常区间前缀文案（如「正常」）。 */
  normalRangePrefix: string
}

interface GradientStop {
  offset: string
  color: string
}

const WARM_TRANSITION_COLOR = '#EE9F6E'
const METER_TRANSITION_MS = 350

/** 计算平滑分段渐变的 SVG 停靠点，与设计稿偏低／正常／偏高渐变色带一致。 */
function buildRangeGradientStops(
  range: HistoryNormalRange | undefined,
  minimum: number,
  maximum: number,
  barWidthPct: number,
  palette: { low: string; normalStart: string; normalEnd: string; high: string },
): readonly GradientStop[] {
  const span = maximum - minimum
  if (!range || span <= 0) {
    return [
      { offset: '0%', color: palette.normalStart },
      { offset: '100%', color: palette.normalEnd },
    ]
  }
  const lowCut = range.lowBelow
  const highCut = range.highAt ?? range.highAbove
  if (lowCut !== undefined && maximum <= lowCut) {
    return [{ offset: '0%', color: palette.low }, { offset: '100%', color: palette.low }]
  }
  if (highCut !== undefined && minimum >= highCut) {
    return [{ offset: '0%', color: palette.high }, { offset: '100%', color: palette.high }]
  }
  const pLow = lowCut !== undefined && lowCut > minimum && lowCut < maximum
    ? ((lowCut - minimum) / span) * 100
    : null
  const pHigh = highCut !== undefined && highCut > minimum && highCut < maximum
    ? ((highCut - minimum) / span) * 100
    : null
  if (pLow === null && pHigh === null) {
    return [
      { offset: '0%', color: palette.normalStart },
      { offset: '100%', color: palette.normalEnd },
    ]
  }
  let half = Math.min(10, Math.max(3.5, (2 / Math.max(barWidthPct, 10)) * 100))
  if (pLow !== null && pHigh !== null) half = Math.min(half, (pHigh - pLow) * 0.4)
  const stops: GradientStop[] = []
  if (pLow !== null) {
    const lowEnd = Math.max(0, pLow - half)
    const normStart = Math.min(pHigh ?? 100, pLow + half)
    stops.push(
      { offset: '0%', color: palette.low },
      { offset: `${lowEnd.toFixed(2)}%`, color: palette.low },
      { offset: `${normStart.toFixed(2)}%`, color: palette.normalStart },
    )
  } else {
    stops.push({ offset: '0%', color: palette.normalStart })
  }
  if (pHigh !== null) {
    const normEnd = Math.max(pLow ?? 0, pHigh - half)
    const highStart = Math.min(100, pHigh + half)
    stops.push(
      { offset: `${normEnd.toFixed(2)}%`, color: palette.normalEnd },
      { offset: `${pHigh.toFixed(2)}%`, color: WARM_TRANSITION_COLOR },
      { offset: `${highStart.toFixed(2)}%`, color: palette.high },
      { offset: '100%', color: palette.high },
    )
  } else {
    stops.push({ offset: '100%', color: palette.normalEnd })
  }
  return stops
}

/** 单条区间分布标尺；按实测宽度绘制分段渐变条与均值落点，并在筛选切换时执行 350ms 原生驱动过渡。 */
function DistributionMeter({
  metric,
  componentIndex,
  statistic,
  range,
  singleSeries,
  unit,
  rangeDistributionLabel,
  normalRangePrefix,
}: {
  metric: HistoryMetric
  componentIndex: number
  statistic: HistoryStatistic
  range?: HistoryNormalRange
  singleSeries: boolean
  unit: string
  rangeDistributionLabel: string
  normalRangePrefix: string
}) {
  const theme = useTheme()
  const reducedMotion = useReducedMotion()
  const [trackWidth, setTrackWidth] = useState(0)
  const gradientId = `hist-range-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  const bounds = computeHistoryMeterBounds(metric, componentIndex, statistic.minimum, statistic.maximum)
  const minPos = meterRatio(statistic.minimum, bounds)
  const maxPos = meterRatio(statistic.maximum, bounds)
  const avgPos = meterRatio(statistic.average, bounds)
  const sameExtreme = statistic.minimum === statistic.maximum
  const barWidthPct = Math.max(0, maxPos - minPos)
  const avgStatus = classifyHistoryReading(statistic.average, range)

  const normalStart = singleSeries
    ? theme.colors.brand.primary
    : componentIndex === 1
      ? theme.colors.brand.gradient.end
      : theme.colors.brand.primary
  const normalEnd = singleSeries ? theme.colors.brand.gradient.end : normalStart
  const dotColor = avgStatus === 'high'
    ? theme.colors.accent.rose
    : avgStatus === 'low'
      ? theme.colors.accent.blue
      : componentIndex === 1
        ? theme.colors.brand.gradient.end
        : theme.colors.brand.primary

  const stops = sameExtreme
    ? []
    : buildRangeGradientStops(range, statistic.minimum, statistic.maximum, barWidthPct, {
      low: theme.colors.accent.blue,
      normalStart,
      normalEnd,
      high: theme.colors.accent.rose,
    })

  const lastStopsRef = useRef<readonly GradientStop[]>([
    { offset: '0%', color: normalStart },
    { offset: '100%', color: normalEnd },
  ])
  if (stops.length > 0) {
    lastStopsRef.current = stops
  }
  const activeStops = stops.length > 0 ? stops : lastStopsRef.current
  const startCapColor = activeStops[0]?.color ?? normalStart
  const endCapColor = activeStops[activeStops.length - 1]?.color ?? normalEnd

  const fillLeft = (minPos / 100) * trackWidth
  const fillWidth = Math.max(0, (barWidthPct / 100) * trackWidth)
  const hasRange = !sameExtreme && fillWidth > 0
  const dotLeft = Math.min(Math.max(0, (avgPos / 100) * trackWidth - 6), Math.max(0, trackWidth - 12))

  // 将范围渐变条拆为左右 6dp 半圆端点与中段缩放体，实现全原生驱动 350ms 滑动且保持两端圆角不变形。
  const pillWidth = hasRange ? Math.max(6, fillWidth) : 0
  const pillLeft = hasRange ? Math.min(Math.max(0, fillLeft), Math.max(0, trackWidth - pillWidth)) : dotLeft + 3
  const pillRight = hasRange ? pillLeft + pillWidth : dotLeft + 9
  const midWidth = hasRange ? Math.max(0, pillWidth - 6) : 0
  const targetLeftCapX = hasRange ? pillLeft : dotLeft + 3
  const targetRightCapX = hasRange ? Math.max(pillLeft, pillRight - 6) : dotLeft + 3
  const targetMidCenterX = trackWidth > 0
    ? (hasRange ? (pillLeft + pillRight) / 2 - trackWidth / 2 : dotLeft + 6 - trackWidth / 2)
    : 0
  const targetMidScaleX = trackWidth > 0 ? midWidth / trackWidth : 0
  const targetBarOpacity = hasRange ? 1 : 0

  const dotX = useRef(new Animated.Value(0)).current
  const leftCapX = useRef(new Animated.Value(0)).current
  const rightCapX = useRef(new Animated.Value(0)).current
  const midCenterX = useRef(new Animated.Value(0)).current
  const midScaleX = useRef(new Animated.Value(0)).current
  const barOpacity = useRef(new Animated.Value(0)).current
  const layoutInitializedRef = useRef(false)
  const animRef = useRef<Animated.CompositeAnimation | null>(null)

  useEffect(() => () => {
    animRef.current?.stop()
  }, [])

  useEffect(() => {
    if (trackWidth <= 0) return
    animRef.current?.stop()
    animRef.current = null

    if (!layoutInitializedRef.current || reducedMotion) {
      layoutInitializedRef.current = true
      dotX.setValue(dotLeft)
      leftCapX.setValue(targetLeftCapX)
      rightCapX.setValue(targetRightCapX)
      midCenterX.setValue(targetMidCenterX)
      midScaleX.setValue(targetMidScaleX)
      barOpacity.setValue(targetBarOpacity)
      return
    }

    const anim = Animated.parallel([
      Animated.timing(dotX, {
        toValue: dotLeft,
        duration: METER_TRANSITION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(leftCapX, {
        toValue: targetLeftCapX,
        duration: METER_TRANSITION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(rightCapX, {
        toValue: targetRightCapX,
        duration: METER_TRANSITION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(midCenterX, {
        toValue: targetMidCenterX,
        duration: METER_TRANSITION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(midScaleX, {
        toValue: targetMidScaleX,
        duration: METER_TRANSITION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(barOpacity, {
        toValue: targetBarOpacity,
        duration: METER_TRANSITION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ])
    animRef.current = anim
    anim.start()
  }, [
    trackWidth,
    dotLeft,
    targetLeftCapX,
    targetRightCapX,
    targetMidCenterX,
    targetMidScaleX,
    targetBarOpacity,
    reducedMotion,
    dotX,
    leftCapX,
    rightCapX,
    midCenterX,
    midScaleX,
    barOpacity,
  ])

  const unitSuffix = unit ? ` ${unit}` : ''
  const rangeText = sameExtreme
    ? `${formatHistoryNumber(statistic.average)}${unitSuffix}`
    : `${formatHistoryNumber(statistic.minimum)}–${formatHistoryNumber(statistic.maximum)}${unitSuffix}`

  return (
    <RangeMeter>
      <RangeHeader>
        <AppText variant="caption" tone="muted">
          {rangeDistributionLabel}
          {range?.label ? (
            <AppText style={{ fontSize: 11, lineHeight: 18, color: theme.colors.text.muted }}>
              {`（${normalRangePrefix} ${range.label}）`}
            </AppText>
          ) : null}
        </AppText>
        <AppText
          variant="caption"
          tone="secondary"
          style={{ fontWeight: '500', fontVariant: ['tabular-nums'] }}
        >
          {rangeText}
        </AppText>
      </RangeHeader>
      <RangeTrack onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}>
        {trackWidth > 0 && (
          <>
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: startCapColor,
                opacity: barOpacity,
                transform: [{ translateX: leftCapX }],
              }}
            />
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: endCapColor,
                opacity: barOpacity,
                transform: [{ translateX: rightCapX }],
              }}
            />
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: trackWidth,
                height: 6,
                opacity: barOpacity,
                transform: [{ translateX: midCenterX }, { scaleX: midScaleX }],
              }}
            >
              <Svg width="100%" height={6} viewBox="0 0 100 6" preserveAspectRatio="none" accessible={false}>
                <Defs>
                  <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                    {activeStops.map((stop, idx) => (
                      <Stop key={`${idx}-${stop.offset}`} offset={stop.offset} stopColor={stop.color} />
                    ))}
                  </LinearGradient>
                </Defs>
                <Rect x={0} y={0} width={100} height={6} fill={`url(#${gradientId})`} />
              </Svg>
            </Animated.View>
            <RangeDot
              pointerEvents="none"
              $borderColor={dotColor}
              style={{
                transform: [{ translateX: dotX }],
                boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 3, color: 'rgba(8, 125, 131, 0.22)' }],
              }}
            />
          </>
        )}
      </RangeTrack>
      <RangeScale accessible={false}>
        <AppText style={{ fontSize: 11, lineHeight: 14, color: theme.colors.text.muted, fontVariant: ['tabular-nums'] }}>
          {formatHistoryNumber(bounds[0])}
        </AppText>
        <AppText style={{ fontSize: 11, lineHeight: 14, color: theme.colors.text.muted, fontVariant: ['tabular-nums'] }}>
          {formatHistoryNumber(bounds[1])}
        </AppText>
      </RangeScale>
    </RangeMeter>
  )
}

/** 渲染去卡片全宽平铺统计与分布标尺；不增加设计稿之外的文字说明。 */
export function HistoryStatistics({
  metric,
  statistics,
  normalRanges,
  labels,
  unit,
  averagePrefix,
  rangeDistributionLabel,
  normalRangePrefix,
}: HistoryStatisticsProps) {
  const theme = useTheme()
  if (statistics.length === 0) return null
  const singleSeries = statistics.length === 1

  /** 按组件与参考区间状态返回上下三角标记颜色。 */
  function statusMarkColor(status: HistoryReadingStatus, componentIndex: number): string {
    if (status === 'high') return theme.colors.accent.rose
    if (status === 'low') return theme.colors.accent.blue
    return componentIndex === 1 ? theme.colors.brand.gradient.end : theme.colors.brand.primary
  }

  return (
    <StatisticsContainer>
      {statistics.map((statistic, index) => {
        const range = normalRanges[index]
        const maxStatus = classifyHistoryReading(statistic.maximum, range)
        const minStatus = classifyHistoryReading(statistic.minimum, range)
        return (
          <StatisticBlock key={index}>
            <AppText variant="label" tone="secondary" style={{ marginBottom: 6 }}>
              {`${averagePrefix}${labels[index]}`}
            </AppText>
            <MainRow>
              <AverageGroup>
                <AppText variant="display" style={{ letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}>
                  {formatHistoryNumber(statistic.average)}
                </AppText>
                {unit !== '' && <AppText variant="caption" tone="muted">{unit}</AppText>}
              </AverageGroup>
              <ExtremesColumn>
                <ExtremeRow>
                  <Svg width={9} height={9} viewBox="0 0 10 10" accessible={false}>
                    <Path d="M5 1 10 9H0Z" fill={statusMarkColor(maxStatus, index)} />
                  </Svg>
                  <AppText
                    variant="caption"
                    tone="secondary"
                    style={{ lineHeight: 16, fontVariant: ['tabular-nums'] }}
                  >
                    {formatHistoryNumber(statistic.maximum)}
                    {unit !== '' && <AppText variant="caption" tone="muted">{` ${unit}`}</AppText>}
                  </AppText>
                </ExtremeRow>
                <ExtremeRow>
                  <Svg width={9} height={9} viewBox="0 0 10 10" accessible={false}>
                    <Path d="M0 1h10L5 9Z" fill={statusMarkColor(minStatus, index)} />
                  </Svg>
                  <AppText
                    variant="caption"
                    tone="secondary"
                    style={{ lineHeight: 16, fontVariant: ['tabular-nums'] }}
                  >
                    {formatHistoryNumber(statistic.minimum)}
                    {unit !== '' && <AppText variant="caption" tone="muted">{` ${unit}`}</AppText>}
                  </AppText>
                </ExtremeRow>
              </ExtremesColumn>
            </MainRow>
            <DistributionMeter
              metric={metric}
              componentIndex={index}
              statistic={statistic}
              range={range}
              singleSeries={singleSeries}
              unit={unit}
              rangeDistributionLabel={rangeDistributionLabel}
              normalRangePrefix={normalRangePrefix}
            />
          </StatisticBlock>
        )
      })}
    </StatisticsContainer>
  )
}
