/** 权威健康区间的页面派生；不生成记录、不改写服务端原值。 */

import type { AuthState } from '@/app/auth/types'
import type { HealthMetric } from '@/app/navigation/types'
import type { Rsp } from '@health-cv-app/cloud-client'
import { beijingToday, parseSubmittedAt } from '../../shared/dateTime'
import { measurementReading } from '../home/healthPresentation'
import { formatHealthNumber, formatRiskLevel } from '../../shared/healthNumber'

export type HistoryMetric = Exclude<HealthMetric, 'faceHeartRate'>
export type HistoryPeriod = 1 | 7 | 30

/** 北京时间日历日期的闭区间，起止日期均包含在筛选内。 */
export interface HistoryRange {
  /** 起始日，格式为 YYYY-MM-DD。 */
  from: string
  /** 结束日，格式为 YYYY-MM-DD。 */
  to: string
}

/** 仅保留在当前页面内存中的已提交筛选。 */
export interface HistoryFilter extends HistoryRange {
  /** 稳定指标标识，不使用译文或数组下标作为协议。 */
  metric: HistoryMetric
  /** 固定周期天数；null 表示已确认的自定义日期区间。 */
  period: HistoryPeriod | null
  /** 周期结束基准日；切换周期时保持不变。 */
  anchor: string
}

/** 同日多条以 recordId 区分，保留 taskId、来源、质量及固定版本。 */
export interface HistoryRecord extends Rsp.Measurements.MeasurementRecord {
  readonly id: string
  readonly date: string
  /** 仅供现有绘图组件使用的明确时区时刻；submittedAt 保持原字符串。 */
  readonly measuredAt: string
  readonly values: readonly number[]
}

export interface HistoryInterval {
  readonly items: readonly Rsp.Measurements.MeasurementRecord[]
  readonly total: number
  readonly complete: boolean
  readonly error: unknown | null
}

/** 同一筛选区间内某一读数组件的统计，不受图例显隐影响。 */
export interface HistoryStatistic {
  /** 原始读数计算的均值，仅最终展示时截去小数。 */
  readonly average: number
  /** 区间内最低原始读数，缺失记录不作为零值。 */
  readonly minimum: number
  /** 区间内最高原始读数。 */
  readonly maximum: number
  /** 首次出现最低值的记录，供图中极值位置使用。 */
  readonly minimumRecord: HistoryRecord
  /** 首次出现最高值的记录；与最低相等时合并图中标注。 */
  readonly maximumRecord: HistoryRecord
}

/** 单个读数组件的参考正常区间；仅作产品参考展示，不构成医学诊断。 */
export interface HistoryNormalRange {
  /** 严格低于该值时按偏低展示。 */
  readonly lowBelow?: number
  /** 达到或高于该值时按偏高展示，用于血压上限。 */
  readonly highAt?: number
  /** 严格高于该值时按偏高展示，用于心率与呼吸率上限。 */
  readonly highAbove?: number
  /** 区间分布栏内展示的正常参考文案。 */
  readonly label: string
}

/** 参考区间展示状态，仅决定趋势曲线、极值三角与分布标尺颜色。 */
export type HistoryReadingStatus = 'low' | 'normal' | 'high'

/** 来源标签的固定视觉类别，用于区分采集方式与模式，不表达健康状态。 */
export type HistorySourceTagTone = 'fingertip' | 'face' | 'active' | 'passive'

/** 单枚来源展示标签。 */
export interface HistorySourceTag {
  /** 展示文案。 */
  readonly text: string
  /** 固定配色类别。 */
  readonly tone: HistorySourceTagTone
}

/** 点击历史记录后可直达的详细结果路由；不可跳转时为 null。 */
export type HistoryRecordTargetRoute = 'BloodPressureResults' | 'FingertipResults' | null

export const HISTORY_METRICS: readonly HistoryMetric[] = ['bloodPressure', 'heartRate', 'respirationRate', 'oxygenSaturation', 'diabetesRisk']
export const HISTORY_PERIODS: readonly (HistoryPeriod | null)[] = [1, 7, 30, null]
export const HISTORY_RECENT_LIMIT = 5
export const HISTORY_RECORDS_PAGE_SIZE = 50
export const CALENDAR_DAY_MS = 86_400_000

/** 各指标组件的参考正常区间；仅用于分段着色与分布标尺展示。 */
export const HISTORY_NORMAL_RANGES: Record<HistoryMetric, readonly HistoryNormalRange[]> = {
  bloodPressure: [
    { lowBelow: 90, highAt: 140, label: '90–139' },
    { lowBelow: 60, highAt: 90, label: '60–89' },
  ],
  heartRate: [{ lowBelow: 60, highAbove: 100, label: '60–100' }],
  respirationRate: [{ lowBelow: 12, highAbove: 20, label: '12–20' }],
  oxygenSaturation: [{ lowBelow: 95, label: '95–100%' }],
  diabetesRisk: [],
}

/** 区间分布标尺的默认起止刻度；血压收缩压与舒张压分开刻度以避免色段过窄。 */
export const HISTORY_METER_BASE_DOMAINS: Record<HistoryMetric, readonly (readonly [number, number])[]> = {
  bloodPressure: [[90, 150], [60, 110]],
  heartRate: [[50, 110]],
  respirationRate: [[8, 20]],
  oxygenSaturation: [[85, 100]],
  diabetesRisk: [],
}

/** 趋势图默认纵轴下界、上界与步长；实测超出时自动向外扩展。 */
const HISTORY_CHART_BASE_DOMAINS: Record<HistoryMetric, readonly [number, number, number]> = {
  bloodPressure: [50, 150, 25],
  heartRate: [50, 110, 20],
  respirationRate: [8, 20, 4],
  oxygenSaturation: [85, 100, 5],
  diabetesRisk: [0, 1, 1],
}

const METHOD_TAGS: Record<string, HistorySourceTag> = {
  fingertip_chest: { text: '指尖＋胸口', tone: 'fingertip' },
  fingertip: { text: '指尖', tone: 'fingertip' },
  face: { text: '面部', tone: 'face' },
}

const MODE_TAGS: Record<string, HistorySourceTag> = {
  active: { text: '主动', tone: 'active' },
  passive: { text: '无扰', tone: 'passive' },
}

const READING_CODES: Record<HistoryMetric, readonly string[]> = {
  bloodPressure: ['sbp', 'dbp'],
  heartRate: ['hr'],
  respirationRate: ['br'],
  oxygenSaturation: ['spo2'],
  diabetesRisk: ['diabetes_probability'],
}

/** 仅以 UTC 计算日历日；真实测量时刻另以北京时间表示。 */
export function calendarTimestamp(date: string): number {
  return Date.parse(`${date}T00:00:00Z`)
}

/** 跨月跨年按完整日历日移动，不受设备时区和夏令时影响。 */
export function moveCalendarDate(date: string, days: number): string {
  return new Date(calendarTimestamp(date) + days * CALENDAR_DAY_MS).toISOString().slice(0, 10)
}

/** 判断日历输入是否完整、有效且起止有序。 */
export function isValidHistoryRange(range: HistoryRange): boolean {
  return [range.from, range.to].every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(calendarTimestamp(date))
    && new Date(calendarTimestamp(date)).toISOString().slice(0, 10) === date) && range.from <= range.to
}

/** 计算包含基准日的固定周期。 */
export function periodRange(period: HistoryPeriod, anchor: string): HistoryRange {
  return { from: moveCalendarDate(anchor, 1 - period), to: anchor }
}

/** 进程首次进入趋势页以北京时间今天为基准，默认 7 天闭区间。 */
export function initialHistoryFilter(nowMillis: number = Date.now()): HistoryFilter {
  const anchor = beijingToday(nowMillis)
  return { metric: 'bloodPressure', period: 7, anchor, ...periodRange(7, anchor) }
}

/** 计算独立历史记录页默认筛选区间：截至北京时间当天的近 30 天闭区间。 */
export function defaultHistoryRecordsRange(nowMillis: number = Date.now()): HistoryRange {
  return periodRange(30, beijingToday(nowMillis))
}

/** 格式化日期区间标签；单日仅展示一个日期。 */
export function formatHistoryRangeLabel(range: HistoryRange): string {
  return range.from === range.to
    ? range.from.replaceAll('-', '.')
    : `${range.from.replaceAll('-', '.')} — ${range.to.replaceAll('-', '.')}`
}

/** 切换周期保留基准日，自定义区间的结束日成为新的基准日。 */
export function selectHistoryPeriod(filter: HistoryFilter, period: HistoryPeriod): HistoryFilter {
  return { ...filter, period, ...periodRange(period, filter.anchor) }
}

/** 固定周期整体平移；自定义范围没有周期箭头。 */
export function moveHistoryPeriod(filter: HistoryFilter, direction: -1 | 1): HistoryFilter {
  if (filter.period === null) return filter
  const anchor = moveCalendarDate(filter.anchor, filter.period * direction)
  return { ...filter, anchor, ...periodRange(filter.period, anchor) }
}

/** 有效日期确认才提交；错误或取消不改动当前筛选。 */
export function commitHistoryRange(filter: HistoryFilter, range: HistoryRange): HistoryFilter {
  return isValidHistoryRange(range) ? { ...filter, ...range, period: null, anchor: range.to } : filter
}

/** 顺序稳定且首尾不循环。 */
export function adjacentHistoryMetric(metric: HistoryMetric, direction: -1 | 1): HistoryMetric | null {
  return HISTORY_METRICS[HISTORY_METRICS.indexOf(metric) + direction] ?? null
}

/** 按参考正常区间判定单值展示状态：偏低、正常或偏高。 */
export function classifyHistoryReading(value: number, range?: HistoryNormalRange): HistoryReadingStatus {
  if (!range || !Number.isFinite(value)) return 'normal'
  if (range.lowBelow !== undefined && value < range.lowBelow) return 'low'
  if (range.highAt !== undefined && value >= range.highAt) return 'high'
  if (range.highAbove !== undefined && value > range.highAbove) return 'high'
  return 'normal'
}

/** 计算区间分布范围条的起止刻度；实测极值超出默认刻度时直接取真实极值作为端点。 */
export function computeHistoryMeterBounds(
  metric: HistoryMetric,
  componentIndex: number,
  minimum: number,
  maximum: number,
): readonly [number, number] {
  const base = HISTORY_METER_BASE_DOMAINS[metric][componentIndex]
  if (!base) return [minimum, maximum]
  return [Math.min(base[0], minimum), Math.max(base[1], maximum)]
}

/** 将数值映射到区间分布标尺 0–100 的百分比位置。 */
export function meterRatio(value: number, bounds: readonly [number, number]): number {
  const span = bounds[1] - bounds[0]
  if (!Number.isFinite(span) || span <= 0) return 50
  return Math.min(100, Math.max(0, ((value - bounds[0]) / span) * 100))
}

/** 结合默认纵轴刻度与区间真实极值计算趋势图纵轴下界、上界与刻度间隔。 */
export function computeHistoryChartDomain(
  metric: HistoryMetric,
  statistics: readonly HistoryStatistic[],
): readonly [number, number, number] {
  const base = HISTORY_CHART_BASE_DOMAINS[metric]
  if (statistics.length === 0) return base
  const low = Math.min(...statistics.map((item) => item.minimum))
  const high = Math.max(...statistics.map((item) => item.maximum))
  if (low >= base[0] && high <= base[1]) return base
  const step = base[2]
  const min = low < base[0] ? Math.floor(low / step) * step : base[0]
  const max = high > base[1] ? Math.ceil(high / step) * step : base[1]
  const span = max - min
  const adjustedStep = span / step > 6 ? Math.ceil(span / 4 / step) * step : step
  return [min, min + Math.ceil(span / adjustedStep) * adjustedStep, adjustedStep]
}

/** 按记录的采集方式与采集模式拆分为独立标签；缺失字段不补造来源。 */
export function historyRecordSourceTags(
  record: Pick<Rsp.Measurements.MeasurementRecord, 'captureMethod' | 'captureMode'>,
): readonly HistorySourceTag[] {
  const tags: HistorySourceTag[] = []
  if (record.captureMethod && METHOD_TAGS[record.captureMethod]) {
    tags.push(METHOD_TAGS[record.captureMethod])
  }
  if (record.captureMode && MODE_TAGS[record.captureMode]) {
    tags.push(MODE_TAGS[record.captureMode])
  }
  return tags
}

/** 判定单条历史记录点击后是否可直达接触式详细结果页；心率仅指尖主动可跳转。 */
export function historyRecordTargetRoute(
  record: Pick<Rsp.Measurements.MeasurementRecord, 'metric' | 'captureMethod' | 'captureMode' | 'taskId'>,
): HistoryRecordTargetRoute {
  if (!Number.isInteger(record.taskId) || record.taskId <= 0) return null
  if (record.metric === 'bloodPressure') return 'BloodPressureResults'
  if (record.metric === 'heartRate') {
    return record.captureMethod === 'fingertip' && record.captureMode === 'active'
      ? 'FingertipResults'
      : null
  }
  if (
    record.metric === 'respirationRate'
    || record.metric === 'oxygenSaturation'
    || record.metric === 'diabetesRisk'
  ) {
    return 'FingertipResults'
  }
  return null
}

/** 风险只映射后端档位，其他读数截去小数；原始记录与统计输入保持不变。 */
export function formatHistoryValue(record: HistoryRecord, value: number): string {
  return record.metric === 'diabetesRisk' ? formatRiskLevel(record.riskLevel) : formatHistoryNumber(value)
}

/** 将服务端记录投影为带北京时间日历与有效读数组件的页面条目。 */
function projectHistoryRecord(
  record: Rsp.Measurements.MeasurementRecord,
  metric: HistoryMetric,
  range: HistoryRange,
): HistoryRecord | null {
  if (record.metric !== metric) return null
  const timestamp = parseSubmittedAt(record.submittedAt)
  if (!Number.isFinite(timestamp)) return null
  const measuredAt = new Date(timestamp).toISOString()
  const date = new Date(timestamp + 8 * 3_600_000).toISOString().slice(0, 10)
  if (date < range.from || date > range.to) return null
  const values = READING_CODES[metric].map((code) => measurementReading(record, code))
  if (values.some((value) => value === null)) return null
  return { ...record, id: record.recordId, date, measuredAt, values: values as number[] }
}

/** 当前指标及日期内的全部记录同源派生；完整区间才提供最终趋势及统计。 */
export function selectHistoryView(
  auth: AuthState,
  filter: HistoryFilter,
  interval?: HistoryInterval,
) {
  const selected: HistoryRecord[] = []
  if (auth.status === 'authenticated' && interval?.complete && interval.error == null && isValidHistoryRange(filter)) {
    for (const record of interval.items) {
      const projected = projectHistoryRecord(record, filter.metric, filter)
      if (projected) selected.push(projected)
    }
  }
  // 同秒记录保留接口的权威倒序；秒级展示时间无法恢复服务端内部更高精度。
  selected.sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt))
  const all = selected
  const complete = auth.status === 'authenticated' && interval?.complete === true && interval.error == null
  const records = complete && filter.metric !== 'diabetesRisk' ? all.slice().reverse() : []
  const statistics: HistoryStatistic[] = records.length === 0 ? [] : records[0].values.map((_, component) => {
    let total = 0
    let minimumRecord = records[0]
    let maximumRecord = records[0]
    for (const record of records) {
      const value = record.values[component]
      total += value
      if (value < minimumRecord.values[component]) minimumRecord = record
      if (value > maximumRecord.values[component]) maximumRecord = record
    }
    return {
      average: total / records.length,
      minimum: minimumRecord.values[component],
      maximum: maximumRecord.values[component],
      minimumRecord,
      maximumRecord,
    }
  })
  return {
    records,
    statistics,
    all,
    recent: all.slice(0, HISTORY_RECENT_LIMIT),
    complete,
    total: auth.status === 'authenticated' ? interval?.total ?? 0 : 0,
  }
}

/** 将独立历史记录页的单页服务端响应映射为页面条目，保留服务端原始倒序。 */
export function mapHistoryRecordsPage(
  auth: AuthState,
  metric: HistoryMetric,
  range: HistoryRange,
  page?: Rsp.Measurements.MeasurementPage,
): { readonly items: readonly HistoryRecord[]; readonly total: number } {
  if (auth.status !== 'authenticated' || !page || !isValidHistoryRange(range)) {
    return { items: [], total: 0 }
  }
  const items: HistoryRecord[] = []
  for (const record of page.items) {
    const projected = projectHistoryRecord(record, metric, range)
    if (projected) items.push(projected)
  }
  return { items, total: page.total }
}

/** 最后展示时直接舍弃小数，统计计算保留原始精度。 */
export function formatHistoryNumber(value: number): string {
  return formatHealthNumber(value)
}

/** 固定输出六行日历；空格只占位，避免切月时弹窗高度跳变。 */
export function calendarMonthCells(month: string): readonly (string | null)[] {
  const first = `${month}-01`
  const date = new Date(calendarTimestamp(first))
  const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1))
  const length = (next.getTime() - date.getTime()) / CALENDAR_DAY_MS
  const cells: (string | null)[] = Array(date.getUTCDay()).fill(null)
  for (let day = 0; day < length; day += 1) cells.push(moveCalendarDate(first, day))
  while (cells.length < 42) cells.push(null)
  return cells
}

/** 月浏览保持日历日期语义，不经过设备本地时区。 */
export function moveCalendarMonth(month: string, direction: -1 | 1): string {
  const date = new Date(calendarTimestamp(`${month}-01`))
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + direction, 1)).toISOString().slice(0, 7)
}
