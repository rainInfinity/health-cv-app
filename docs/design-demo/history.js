/** 趋势页的周期筛选、同源统计、趋势图与最近记录；不生成医学评估。 */
import { dates, formatRiskLevel, records, recordTimes } from './data.js';
import { escapeHtml, icon } from './ui.js';
import { init, color as chartColor } from '/vendor/echarts.esm.min.js';

/** 将日历日期转换为 UTC，避免夏令时改变周期天数。 */
function calendarDate(value) {
  return new Date(`${value}T00:00:00Z`);
}

/** 按 UTC 解释日历日期与 HH:mm，用于与趋势图 useUTC 坐标一致。 */
function recordTimestamp(date, time = '08:30') {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return calendarDate(date).getTime() + (hours * 60 + minutes) * 60_000;
}

/** 以日历日期格式输出周期边界。 */
function dateKey(value) {
  return value.toISOString().slice(0, 10);
}

/** 按所选天数计算含基准日在内的连续区间，前后切换移动一个完整区间。 */
export function periodRange(period, anchor, offset = 0) {
  const days = Number(period);
  const end = calendarDate(anchor);
  end.setUTCDate(end.getUTCDate() + offset * days);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { from: dateKey(start), to: dateKey(end) };
}

/** 固定以十月末为预览基准，默认展示截至该日的连续7天。 */
export function initialHistory() {
  return { metricIndex: 0, period: '7', anchor: '2026-10-31', ...periodRange('7', '2026-10-31') };
}

/** 输出用于周期导航的明确日期，不依赖浏览器当前时间。 */
export function rangeLabel(from, to) {
  const display = (date) => date.replaceAll('-', '.');
  return from === to ? display(from) : `${display(from)} — ${display(to)}`;
}

/** 按用户选择的日期范围取得样例下标，日期为空或反向时不返回记录。 */
export function selectedIndices(from, to) {
  if (!from || !to || from > to) return [];
  return dates.flatMap((date, index) => date >= from && date <= to ? [index] : []);
}

/** 从同一条样例取得所有分量；血压按收缩压、舒张压顺序展示，风险映射既定档位。 */
export function reading(metricIndex, index) {
  if (metricIndex === 4) return formatRiskLevel(records[4].values[0][index]);
  return records[metricIndex].values.map((series) => series[index]).join(' / ');
}

/** 采集方式与采集模式的独立展示标签文案及固定区分样式。 */
const methodLabels = {
  fingertip_chest: { text: '指尖＋胸口', tone: 'fingertip' },
  fingertip: { text: '指尖', tone: 'fingertip' },
  face: { text: '面部', tone: 'face' },
};
const modeLabels = {
  active: { text: '主动', tone: 'active' },
  passive: { text: '无扰', tone: 'passive' },
};

/** 取得单条记录的采集方式与采集模式元数据。 */
export function recordSource(metricIndex, index) {
  const metric = records[metricIndex];
  return metric?.sources?.[index] ?? metric?.defaultSource ?? null;
}

/** 按来源元数据返回拆分为方式与模式的两个独立标签（颜色仅用于来源区分，不表达禁用状态）。 */
export function labelsForSource(source) {
  if (!source) return [];
  const labels = [];
  if (methodLabels[source.method]) labels.push(methodLabels[source.method]);
  if (modeLabels[source.mode]) labels.push(modeLabels[source.mode]);
  return labels;
}

/** 返回单条样例记录拆分为方式与模式的两个独立标签。 */
export function recordLabels(metricIndex, index) {
  return labelsForSource(recordSource(metricIndex, index));
}

/** 根据指标与来源判定单条记录点击后跳转的详细结果页；心率仅指尖主动可跳转。 */
export function targetRouteForSource(metricIndex, source) {
  if (metricIndex === 0) return 'blood-pressure-results';
  if (metricIndex === 1) {
    return source?.method === 'fingertip' && source?.mode === 'active' ? 'fingertip-results' : null;
  }
  return 'fingertip-results';
}

/** 判定单条趋势页记录点击后跳转的详细结果页；心率仅指尖主动可跳转。 */
export function recordTargetRoute(metricIndex, index) {
  const metric = records[metricIndex];
  if (!metric?.values.length || !Number.isInteger(index) || index < 0 || index >= dates.length) return null;
  return targetRouteForSource(metricIndex, recordSource(metricIndex, index));
}

/** 将 YYYY-MM-DD 与 HH:mm 格式化为与详细结果页一致的完整中文日期时间。 */
export function formatDateTimeFull(date, time = '08:30') {
  const [year, month, day] = date.split('-');
  return `${Number(year)}年${Number(month)}月${Number(day)}日 ${time}`;
}

/** 将趋势页样例日期格式化为与详细结果页一致的完整中文日期时间。 */
export function formatRecordFullTime(index) {
  return formatDateTimeFull(dates[index], recordTimes[index] ?? '08:30');
}


/** 同一组区间记录计算各分量的均值和范围，不从读数推断健康等级。 */
function summary(metric, indices) {
  return metric.values.map((series) => {
    const values = indices.map((index) => series[index]);
    return {
      average: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
      minimum: Math.min(...values),
      maximum: Math.max(...values),
    };
  });
}

/** 血压两项统计卡使用各自默认刻度，避免共用纵轴导致色段过窄。 */
const statDomains = {
  bp: [[90, 150], [60, 110]],
};

/** 各指标快速检测入口文案；心率支持面部与指尖两种方式。 */
const quickMeasures = [
  { label: '测一次血压', method: '指尖＋胸口' },
  { label: '测一次心率', method: '面部或指尖' },
  { label: '测一次呼吸率', method: '指尖检测' },
  { label: '测一次血氧', method: '指尖检测' },
  { label: '测一次糖尿病风险', method: '指尖检测' },
];

/** 按指标参考正常区间判定单值状态：偏低、正常或偏高。 */
function readingStatus(value, range) {
  if (!range) return 'normal';
  if (range.lowBelow !== undefined && value < range.lowBelow) return 'low';
  if (range.highAt !== undefined && value >= range.highAt) return 'high';
  if (range.highAbove !== undefined && value > range.highAbove) return 'high';
  return 'normal';
}

/** 按正常、偏低与偏高区间拆分 ECharts 分段着色配置；确保至少包含一个有限区间以兼容 ECharts 渐变映射。 */
function visualMapPieces(range, domain, { low, normal, high }) {
  if (!range) return [{ gte: domain[0], lte: domain.at(-1), color: normal }];
  const pieces = [];
  if (range.lowBelow !== undefined) pieces.push({ lt: range.lowBelow, color: low });
  const normalPiece = { color: normal };
  if (range.lowBelow !== undefined) normalPiece.gte = range.lowBelow;
  if (range.highAt !== undefined) normalPiece.lt = range.highAt;
  else if (range.highAbove !== undefined) normalPiece.lte = range.highAbove;
  else normalPiece.lte = Math.max(domain.at(-1), (range.lowBelow ?? 0) + 1);
  pieces.push(normalPiece);
  if (range.highAt !== undefined) pieces.push({ gte: range.highAt, color: high });
  else if (range.highAbove !== undefined) pieces.push({ gt: range.highAbove, color: high });
  else pieces.push({ gt: normalPiece.lte, color: normal });
  return pieces;
}

/** 按偏低／正常／偏高阈值生成单条平滑渐变背景，避免多段拼接错位与硬切。 */
function rangeGradient(metric, part, index, barWidthPct) {
  const range = metric.normalRanges?.[index];
  const low = 'var(--accent-blue)';
  const warm = 'color-mix(in srgb, var(--illustration-flash) 58%, var(--accent-rose))';
  const high = 'var(--accent-rose)';
  const single = metric.values.length === 1;
  const normalStart = single ? 'var(--primary)' : (index ? 'var(--mint)' : 'var(--primary)');
  const normalEnd = single ? 'var(--mint)' : normalStart;
  const min = part.minimum;
  const max = part.maximum;
  const span = max - min;
  if (!range || span <= 0) return normalStart === normalEnd ? normalStart : 'var(--gradient-button)';
  const lowCut = range.lowBelow;
  const highCut = range.highAt ?? range.highAbove;
  if (lowCut !== undefined && max <= lowCut) return low;
  if (highCut !== undefined && min >= highCut) return high;
  const pLow = lowCut !== undefined && lowCut > min && lowCut < max ? ((lowCut - min) / span) * 100 : null;
  const pHigh = highCut !== undefined && highCut > min && highCut < max ? ((highCut - min) / span) * 100 : null;
  if (pLow === null && pHigh === null) {
    return normalStart === normalEnd ? normalStart : 'var(--gradient-button)';
  }
  let half = Math.min(10, Math.max(3.5, (2 / Math.max(barWidthPct, 10)) * 100));
  if (pLow !== null && pHigh !== null) half = Math.min(half, (pHigh - pLow) * .4);
  const stops = [];
  if (pLow !== null) {
    const lowEnd = Math.max(0, pLow - half);
    const normStart = Math.min(pHigh ?? 100, pLow + half);
    stops.push(`${low} 0%`, `${low} ${lowEnd.toFixed(2)}%`, `${normalStart} ${normStart.toFixed(2)}%`);
  } else {
    stops.push(`${normalStart} 0%`);
  }
  if (pHigh !== null) {
    const normEnd = Math.max(pLow ?? 0, pHigh - half);
    const highStart = Math.min(100, pHigh + half);
    stops.push(`${normalEnd} ${normEnd.toFixed(2)}%`, `${warm} ${pHigh.toFixed(2)}%`, `${high} ${highStart.toFixed(2)}%`, `${high} 100%`);
  } else {
    stops.push(`${normalEnd} 100%`);
  }
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/** 计算范围条起止刻度；真实极值超出默认刻度时直接取真实极值作为端点。 */
function meterBounds(metric, part, index) {
  const base = statDomains[metric.key]?.[index] ?? [metric.domain[0], metric.domain.at(-1)];
  return [Math.min(base[0], part.minimum), Math.max(base[1], part.maximum)];
}

/** 将数值映射到范围条起止刻度的百分比，供区间分布标尺定位。 */
function domainRatio(value, domain) {
  const start = domain[0];
  const span = domain.at(-1) - start;
  if (!Number.isFinite(span) || span <= 0) return 50;
  return Math.min(100, Math.max(0, ((value - start) / span) * 100));
}

/** 按范围条刻度渲染区间分布、正常区间说明与平滑异常渐变着色。 */
function rangeMeterMarkup(metric, part, index) {
  const range = metric.normalRanges?.[index];
  const bounds = meterBounds(metric, part, index);
  const [scaleMin, scaleMax] = bounds;
  const minPos = domainRatio(part.minimum, bounds);
  const maxPos = domainRatio(part.maximum, bounds);
  const avgPos = domainRatio(part.average, bounds);
  const avgStatus = readingStatus(part.average, range);
  const sameExtreme = part.minimum === part.maximum;
  const barWidth = Math.max(0, maxPos - minPos);
  const rangeText = sameExtreme
    ? `${part.average}${metric.unit ? ` ${metric.unit}` : ''}`
    : `${part.minimum}–${part.maximum}${metric.unit ? ` ${metric.unit}` : ''}`;
  const normalNote = range?.label ? `（正常 ${range.label}）` : '';
  const background = sameExtreme ? '' : rangeGradient(metric, part, index, barWidth);
  return `
        <div class="hist-range-meter">
          <div class="hist-range-header"><span>区间分布<small>${normalNote}</small></span><strong>${rangeText}</strong></div>
          <div class="hist-range-track" aria-hidden="true" data-min-pos="${minPos}" data-bar-width="${barWidth}" data-avg-pos="${avgPos}" data-same-extreme="${sameExtreme}">
            ${sameExtreme ? '' : `<span class="hist-range-fill" style="left:${minPos}%;width:${barWidth}%;background:${background}"></span>`}
            <span class="hist-range-dot is-${avgStatus}" style="left:${avgPos}%"></span>
          </div>
          <div class="hist-range-scale" aria-hidden="true"><span>${scaleMin}</span><span>${scaleMax}</span></div>
        </div>`;
}

/** 所有数值指标统计均采用全宽无卡片平铺（血压按收缩压、舒张压分两行），极值与范围条按异常区间着色。 */
function statCardsMarkup(metric, statistics) {
  const unit = metric.unit ? `<small> ${metric.unit}</small>` : '';
  const singleClass = statistics.length === 1 ? ' hist-stat-card--single' : '';
  return statistics.map((part, index) => {
    const range = metric.normalRanges?.[index];
    const maxStatus = readingStatus(part.maximum, range);
    const minStatus = readingStatus(part.minimum, range);
    return `
      <article class="hist-stat-card${singleClass}">
        <h3>平均${metric.labels[index]}</h3>
        <div class="hist-dual-main">
          <div class="hist-average"><b>${part.average}</b><small>${metric.unit}</small></div>
          <div class="hist-compact-extremes">
            <span aria-label="最高 ${part.maximum} ${metric.unit}"><span class="hist-extreme-mark is-${maxStatus}" aria-hidden="true">▲</span><span>${part.maximum}${unit}</span></span>
            <span aria-label="最低 ${part.minimum} ${metric.unit}"><span class="hist-extreme-mark is-${minStatus}" aria-hidden="true">▼</span><span>${part.minimum}${unit}</span></span>
          </div>
        </div>${rangeMeterMarkup(metric, part, index)}
      </article>`;
  }).join('');
}

/** 统一趋势页与历史记录页的单条记录卡片渲染；不可跳转的心率记录保持静态展示，数值中性对齐。 */
export function renderRecordRow({ metricIndex, date, time = '08:30', readingText, source, action = 'record', datasetAttr = 'data-index', datasetValue = '', showYear = false }) {
  const metric = records[metricIndex];
  const [year, month, day] = date.split('-');
  const dateLabel = showYear ? `${Number(year)}年${Number(month)}月${Number(day)}日` : `${Number(month)}月${Number(day)}日`;
  const target = targetRouteForSource(metricIndex, source);
  const labels = labelsForSource(source);
  const tagsMarkup = labels.length
    ? `<span class="record-tags">${labels.map((label) => `<span class="record-tag is-${label.tone}">${escapeHtml(label.text)}</span>`).join('')}</span>`
    : '';
  const readingMarkup = `<span class="record-reading"><strong${metricIndex === 4 ? ' class="record-risk-value"' : ''}>${escapeHtml(readingText)}</strong>${metric.unit ? `<small>${metric.unit}</small>` : ''}</span>`;
  const inner = `<span class="record-date"><span>${dateLabel}</span><span class="record-meta"><small>${escapeHtml(time)}</small>${tagsMarkup}</span></span>${readingMarkup}${target ? icon('chevron') : '<span class="record-chevron-spacer" aria-hidden="true"></span>'}`;
  if (!target) return `<div class="record-row is-static">${inner}</div>`;
  return `<button type="button" class="record-row" data-action="${action}" ${datasetAttr}="${escapeHtml(datasetValue)}">${inner}</button>`;
}

/** 渲染趋势页最近记录单行。 */
function recordRow(metricIndex, index) {
  return renderRecordRow({
    metricIndex,
    date: dates[index],
    time: recordTimes[index] ?? '08:30',
    readingText: reading(metricIndex, index),
    source: recordSource(metricIndex, index),
    action: 'record',
    datasetAttr: 'data-index',
    datasetValue: String(index),
  });
}

/** 以日历时钟显示图表日期。 */
function chartDate(value, timeOnly = false) {
  const date = new Date(value);
  const time = `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
  return timeOnly ? time : `${date.getUTCMonth() + 1}月${date.getUTCDate()}日 ${time}`;
}

/** 日粒度按当日实际记录动态计算 X 轴起止时间，避免固定 24 小时刻度导致数据聚集。 */
function dailyTimeBounds(times, dayStart, dayEnd) {
  const first = Math.min(...times);
  const last = Math.max(...times);
  const span = last - first;
  if (span === 0) {
    const halfWindow = 30 * 60_000;
    return {
      min: Math.max(dayStart, first - halfWindow),
      max: Math.min(dayEnd, last + halfWindow),
    };
  }
  const pad = Math.max(2 * 60_000, Math.round((span * 0.08) / 60_000) * 60_000);
  return {
    min: Math.max(dayStart, first - pad),
    max: Math.min(dayEnd, last + pad),
  };
}

/** 按实际日期绘制平滑趋势、渐变面积、均值虚线与异常分段着色；平滑仅影响连线，不改写读数或补零。 */
function chartOptions({ metric, indices, times, from, to, statistics }, plot) {
  const styles = getComputedStyle(plot);
  const color = (name) => styles.getPropertyValue(name).trim();
  const day = 86_400_000;
  const isSingleDay = from === to;
  const dayStart = calendarDate(from).getTime();
  const dayEnd = calendarDate(to).getTime() + day - 1;
  const xBounds = isSingleDay ? dailyTimeBounds(times, dayStart, dayEnd) : { min: dayStart, max: dayEnd };
  const singleSeries = metric.values.length === 1;
  const lowColor = color('--accent-blue');
  const highColor = color('--accent-rose');
  const highTextColor = color('--accent-rose-muted');
  const statusColor = (status, normal) => status === 'high' ? highColor : status === 'low' ? lowColor : normal;
  const statusTextColor = (status, normal) => status === 'high' ? highTextColor : status === 'low' ? lowColor : normal;
  return {
    animation: true,
    animationDuration: 350,
    animationDurationUpdate: 350,
    animationEasing: 'cubicOut',
    animationEasingUpdate: 'cubicOut',
    useUTC: true,
    textStyle: { fontFamily: styles.fontFamily },
    grid: { left: 0, right: 28, top: singleSeries ? 46 : 52, bottom: 28 },
    legend: { show: false, data: metric.labels, selected: Object.fromEntries(metric.labels.map((label) => [label, true])) },
    visualMap: metric.values.map((_, index) => ({
      show: false,
      type: 'piecewise',
      seriesIndex: index,
      dimension: 1,
      pieces: visualMapPieces(metric.normalRanges?.[index], metric.domain, {
        low: lowColor,
        normal: color(index ? '--mint' : '--primary'),
        high: highColor,
      }),
    })),
    tooltip: {
      trigger: 'axis', triggerOn: 'none', confine: true,
      renderMode: 'html', className: 'history-chart-tooltip', transitionDuration: 0,
      backgroundColor: color('--surface'), borderColor: color('--border'),
      textStyle: { color: color('--ink'), fontSize: 12 },
      axisPointer: { type: 'line', snap: true, animation: false, lineStyle: { color: color('--muted'), type: 'dashed' } },
      formatter: (items) => {
        if (!items.length) return '';
        return `<strong>${chartDate(items[0].value[0])}</strong>${items.map((item) => `<div><span>${escapeHtml(item.seriesName)}</span><b>${item.value[1]} ${metric.unit}</b></div>`).join('')}`;
      },
    },
    xAxis: {
      type: 'time', min: xBounds.min, max: xBounds.max,
      ...(isSingleDay ? { minInterval: 60_000 } : {}),
      splitNumber: isSingleDay ? 4 : 3,
      axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false },
      axisLabel: {
        color: color('--muted'), fontSize: 12, hideOverlap: true, showMinLabel: !isSingleDay, alignMinLabel: 'left',
        formatter: (value) => isSingleDay ? chartDate(value, true) : `${new Date(value).getUTCMonth() + 1}/${new Date(value).getUTCDate()}`,
      },
    },
    yAxis: {
      type: 'value', position: 'right', min: metric.domain[0], max: metric.domain.at(-1),
      interval: (metric.domain.at(-1) - metric.domain[0]) / (metric.domain.length - 1),
      axisLine: { show: false }, axisTick: { show: false },
      axisLabel: { color: color('--muted'), fontSize: 12, margin: 6 },
      splitLine: { lineStyle: { color: color('--border'), type: 'dashed' } },
    },
    series: metric.values.map((values, index) => {
      const seriesColor = color(index ? '--mint' : '--primary');
      const range = metric.normalRanges?.[index];
      const { average, minimum, maximum } = statistics[index];
      const avgStatus = readingStatus(average, range);
      const maxStatus = readingStatus(maximum, range);
      const minStatus = readingStatus(minimum, range);
      const avgLineColor = statusColor(avgStatus, singleSeries ? color('--action') : seriesColor);
      const avgLabelColor = statusTextColor(avgStatus, singleSeries ? color('--action') : (index ? '#1D9B7B' : color('--action')));
      const labelAlign = (value) => {
        if (indices.length === 1) return 'center';
        const position = indices.findIndex((sample) => values[sample] === value);
        return position === 0 ? 'left' : position >= indices.length - 2 ? 'right' : 'center';
      };
      return {
        id: `history-${metric.key}-${index}`, name: metric.labels[index], type: 'line',
        data: indices.map((position, sample) => {
          const val = values[position];
          const pointColor = statusColor(readingStatus(val, range), seriesColor);
          return {
            value: [times[sample], val],
            itemStyle: { color: color('--surface'), borderWidth: 2, borderColor: pointColor },
            emphasis: { itemStyle: { color: color('--surface'), borderColor: pointColor } },
          };
        }),
        showSymbol: false, symbol: 'circle', symbolSize: 7, smooth: .3, smoothMonotone: 'x', connectNulls: false,
        lineStyle: { width: 2.5, type: index ? 'dashed' : 'solid' },
        markPoint: {
          symbolSize: 0, silent: true,
          label: {
            show: true, color: color('--secondary'), fontSize: 11, distance: 6,
            backgroundColor: chartColor.modifyAlpha(color('--surface'), .9), padding: [3, 5], borderRadius: 5,
            rich: {
              normal: { color: seriesColor, fontSize: 10 },
              low: { color: lowColor, fontSize: 10 },
              high: { color: highColor, fontSize: 10 },
            },
          },
          data: minimum === maximum
            ? [{ type: 'max', name: '最高 / 最低', label: { formatter: `{${maxStatus}|▲▼} {c}`, position: 'top', align: labelAlign(maximum) } }]
            : [
              { type: 'max', name: '最高', label: { formatter: `{${maxStatus}|▲} {c}`, position: 'top', align: labelAlign(maximum) } },
              { type: 'min', name: '最低', label: { formatter: `{${minStatus}|▼} {c}`, position: 'bottom', align: labelAlign(minimum) } },
            ],
        },
        markLine: {
          silent: true,
          symbol: ['none', 'none'],
          animation: false,
          lineStyle: { color: chartColor.modifyAlpha(avgLineColor, .52), width: 1.5, type: 'dashed' },
          label: {
            show: true,
            position: 'insideStartTop',
            distance: 4,
            formatter: `均值 ${average}`,
            color: avgLabelColor,
            fontSize: 11,
            backgroundColor: chartColor.modifyAlpha(color('--surface'), .88),
            padding: [2, 6],
            borderRadius: 4,
          },
          data: [{ yAxis: average }],
        },
        areaStyle: {
          origin: 'start', opacity: .22,
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: seriesColor }, { offset: 1, color: chartColor.modifyAlpha(seriesColor, 0) }],
          },
        },
        itemStyle: { color: color('--surface'), borderWidth: 2, borderColor: seriesColor },
        emphasis: { scale: 1.5 },
      };
    }),
  };
}

/** 挂载稳定的历史面板；切换筛选复用 ECharts 实例，离页统一释放。 */
export function mountHistoryPanel(panel) {
  panel.innerHTML = `
    <section class="hist-trend">
      <div class="hist-chart-stage">
        <h2 class="hist-chart-title"></h2>
        <div class="hist-chart" role="img"></div>
        <div class="hist-legend" role="group" aria-label="显示或隐藏趋势曲线"></div>
      </div>
      <div class="empty-history" hidden>
        <span class="hist-empty-mark">${icon('heart')}</span><strong></strong><span class="hist-empty-hint"></span>
      </div>
    </section>
    <div class="hist-stat-cards" role="group" aria-label="当前区间平均数据"></div>
    <button type="button" class="hist-quick-measure" data-action="history-quick-measure">
      <span class="hist-quick-measure-copy"><strong></strong><small></small></span>
      <span class="hist-quick-measure-action">立即检测 ${icon('arrow')}</span>
    </button>
    <div class="records-title"><div class="records-heading"><h3></h3><span class="records-count"></span></div><button type="button" data-action="all-records">查看全部 ${icon('chevron')}</button></div>
    <ul class="history-records"></ul><div class="history-records-empty" hidden></div>`;
  const trendSection = panel.querySelector('.hist-trend');
  const stage = panel.querySelector('.hist-chart-stage');
  const chartTitle = panel.querySelector('.hist-chart-title');
  const plot = panel.querySelector('.hist-chart');
  const legend = panel.querySelector('.hist-legend');
  const statisticsCards = panel.querySelector('.hist-stat-cards');
  const quickMeasure = panel.querySelector('.hist-quick-measure');
  const recordsCount = panel.querySelector('.records-count');
  let chart;
  let current;
  /** 手势只选择记录，不改变坐标范围；松手后保留最后一条。 */
  let pointer;
  let lastPoint = null;
  /** 记录上一次有效渲染的各槽位区间分布标尺几何位置，供筛选切换时播放 350ms 平滑过渡。 */
  let previousMeters = [];

  /** 在容器可见且尺寸有效后创建实例；空态不生成图表数据。 */
  function renderChart() {
    if (!current.indices.length || !plot.clientWidth || !plot.clientHeight) return;
    if (!chart) {
      chart = init(plot, null, { renderer: 'svg' });
      chart.on('legendselectchanged', (event) => {
        legend.querySelectorAll('button').forEach((button) => {
          button.setAttribute('aria-pressed', String(event.selected[button.textContent]));
        });
        lastPoint = null;
        chart.dispatchAction({ type: 'hideTip' });
      });
    }
    chart.resize();
    chart.setOption(chartOptions(current, plot), { replaceMerge: ['series', 'visualMap'] });
  }

  /** 图例只改变曲线可见性，区间统计与记录不随显隐变化。 */
  function toggleSeries(event) {
    const button = event.target.closest('[data-series]');
    if (button) chart.dispatchAction({ type: 'legendToggleSelect', name: button.textContent });
  }

  /** 按横向坐标查找最近实际记录，只在跨过记录位置时更新提示。 */
  function showReading(clientX) {
    if (!chart || !current?.indices.length) return;
    const legendButtons = [...legend.querySelectorAll('button')];
    const seriesIndex = legendButtons.length
      ? legendButtons.findIndex((button) => button.getAttribute('aria-pressed') === 'true')
      : 0;
    if (seriesIndex < 0) return;
    const timestamp = chart.convertFromPixel({ xAxisIndex: 0 }, clientX - plot.getBoundingClientRect().left);
    if (!Number.isFinite(timestamp)) return;
    let nearest = 0;
    for (let index = 1; index < current.times.length; index += 1) {
      if (Math.abs(current.times[index] - timestamp) < Math.abs(current.times[nearest] - timestamp)) nearest = index;
    }
    if (nearest === lastPoint) return;
    if (lastPoint !== null) chart.dispatchAction({ type: 'downplay', dataIndex: lastPoint });
    lastPoint = nearest;
    chart.dispatchAction({ type: 'highlight', dataIndex: nearest });
    chart.dispatchAction({ type: 'showTip', seriesIndex, dataIndex: nearest });
  }

  /** 鼠标与触摸共用按下查看，纵向触摸仍交给页面滚动。 */
  function pointerDown(event) {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
    showReading(event.clientX);
  }

  /** 明确横向移动后捕获指针，离开图表边缘仍可连续选点。 */
  function pointerMove(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (!pointer.horizontal) {
      const dx = Math.abs(event.clientX - pointer.x);
      const dy = Math.abs(event.clientY - pointer.y);
      if (dy > 6 && dy >= dx) { pointer = undefined; return; }
      if (dx <= 6 || dx <= dy) return;
      pointer.horizontal = true;
      plot.setPointerCapture(event.pointerId);
    }
    showReading(event.clientX);
  }

  /** 松手或取消只结束手势，保留最后一次查看，不延续到新筛选。 */
  function pointerEnd(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    pointer = undefined;
    if (plot.hasPointerCapture(event.pointerId)) plot.releasePointerCapture(event.pointerId);
  }

  /** 统计、图表和记录从同一组区间下标派生，保持画布节点不变。 */
  function update({ metricIndex, from, to }) {
    const metric = records[metricIndex];
    const isRisk = metricIndex === 4;
    const indices = metric.values.length ? selectedIndices(from, to) : [];
    const available = indices.length > 0;
    const recentIndices = indices.slice(-20).reverse();
    const statistics = !isRisk && available ? summary(metric, indices) : [];
    const emptyMessage = isRisk ? '暂无评估记录' : '这个区间还没有测量记录';
    const quick = quickMeasures[metricIndex] ?? quickMeasures[0];
    current = { metric, indices, times: indices.map((position) => recordTimestamp(dates[position], recordTimes[position])), from, to, statistics };
    pointer = undefined;
    lastPoint = null;
    trendSection.hidden = isRisk;
    chartTitle.textContent = isRisk ? '' : `${metricIndex === 2 ? '呼吸率' : metric.name}趋势`;
    statisticsCards.hidden = isRisk || !available;
    statisticsCards.innerHTML = !isRisk && available ? statCardsMarkup(metric, statistics) : '';
    if (!isRisk && available) {
      const tracks = [...statisticsCards.querySelectorAll('.hist-range-track')];
      const nextMeters = tracks.map((track) => ({
        minPos: Number(track.dataset.minPos),
        barWidth: Number(track.dataset.barWidth),
        avgPos: Number(track.dataset.avgPos),
        sameExtreme: track.dataset.sameExtreme === 'true',
      }));
      tracks.forEach((track, index) => {
        const prev = previousMeters[index];
        const next = nextMeters[index];
        if (!prev) return;
        const timing = { duration: 350, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
        const dot = track.querySelector('.hist-range-dot');
        if (dot) {
          dot.animate([{ left: `${prev.avgPos}%` }, { left: `${next.avgPos}%` }], timing);
        }
        const fill = track.querySelector('.hist-range-fill');
        if (fill) {
          if (prev.sameExtreme) {
            fill.animate(
              [
                { left: `${prev.avgPos}%`, width: '0%', opacity: 0 },
                { left: `${next.minPos}%`, width: `${next.barWidth}%`, opacity: 1 },
              ],
              timing,
            );
          } else {
            fill.animate(
              [
                { left: `${prev.minPos}%`, width: `${prev.barWidth}%` },
                { left: `${next.minPos}%`, width: `${next.barWidth}%` },
              ],
              timing,
            );
          }
        }
      });
      previousMeters = nextMeters;
    } else {
      previousMeters = [];
    }
    quickMeasure.querySelector('strong').textContent = quick.label;
    quickMeasure.querySelector('small').textContent = quick.method;
    panel.querySelector('.empty-history').hidden = isRisk || available;
    panel.querySelector('.empty-history strong').textContent = emptyMessage;
    panel.querySelector('.hist-empty-hint').textContent = '试试其他日期，或完成一次检测';
    stage.hidden = isRisk || !available;
    plot.setAttribute('aria-label', `${metric.title}，${from}至${to}，${indices.length}条记录趋势，具体数值见下方测量记录`);
    const showLegend = !isRisk && available && metric.labels.length > 1;
    legend.hidden = !showLegend;
    legend.innerHTML = showLegend ? metric.labels.map((label, index) => `<button type="button" data-series="${index}" aria-pressed="true">${label}</button>`).join('') : '';
    panel.querySelector('.records-title h3').textContent = isRisk ? '最近评估记录' : '最近测量记录';
    recordsCount.hidden = !available;
    recordsCount.textContent = available ? `最近${recentIndices.length}条、共${indices.length}条` : '';
    panel.querySelector('[data-action="all-records"]').disabled = !available;
    const list = panel.querySelector('.history-records');
    list.hidden = !available;
    list.classList.toggle('is-scrollable', recentIndices.length > 5);
    list.innerHTML = recentIndices.map((index) => `<li>${recordRow(metricIndex, index)}</li>`).join('');
    list.scrollTop = 0;
    const emptyRecords = panel.querySelector('.history-records-empty');
    emptyRecords.hidden = available;
    emptyRecords.textContent = emptyMessage;
    chart?.dispatchAction({ type: 'hideTip' });
    if (!isRisk && available) renderChart();
    else chart?.clear();
  }

  const observer = new ResizeObserver(() => {
    if (!current?.indices.length || !plot.clientWidth || !plot.clientHeight) return;
    if (chart) chart.resize();
    else renderChart();
  });
  observer.observe(plot);
  legend.addEventListener('click', toggleSeries);
  plot.addEventListener('pointerdown', pointerDown);
  plot.addEventListener('pointermove', pointerMove);
  plot.addEventListener('pointerup', pointerEnd);
  plot.addEventListener('pointercancel', pointerEnd);
  plot.addEventListener('lostpointercapture', pointerEnd);

  /** 移除图例监听、尺寸观察及 ECharts 实例，不保留跨页面资源。 */
  function dispose() {
    observer.disconnect();
    legend.removeEventListener('click', toggleSeries);
    plot.removeEventListener('pointerdown', pointerDown);
    plot.removeEventListener('pointermove', pointerMove);
    plot.removeEventListener('pointerup', pointerEnd);
    plot.removeEventListener('pointercancel', pointerEnd);
    plot.removeEventListener('lostpointercapture', pointerEnd);
    pointer = undefined;
    chart?.dispose();
  }

  return { update, dispose };
}

/** 求解三次贝塞尔缓动曲线在进度 t∈[0,1] 处的输出值，用于顶部指标连续轨道动画。 */
function cubicBezier(x1, y1, x2, y2) {
  const sampleX = (u) => ((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u;
  const sampleDX = (u) => (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;
  const sampleY = (u) => ((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 6; i += 1) {
      const dx = sampleDX(u);
      if (Math.abs(dx) < 1e-6) break;
      u = Math.min(1, Math.max(0, u - (sampleX(u) - t) / dx));
    }
    return sampleY(u);
  };
}

const METRIC_STEP_EASE = cubicBezier(0.22, 1, 0.36, 1);
const METRIC_JUMP_EASE = cubicBezier(0.32, 0.72, 0, 1);

/**
 * 挂载趋势页与历史记录页共用的顶部指标连续轨道动效控制器。
 * 单步切换使用 260ms cubicOut，下拉跨多项跳转使用次线性快速曲线掠过中间项并柔和刹停。
 */
export function mountMetricPicker(container, options, initialIndex = 0) {
  if (!container) return { update() {}, dispose() {} };
  const track = document.createElement('div');
  track.className = 'hist-metric-track';
  track.setAttribute('aria-hidden', 'true');
  track.innerHTML = options.map((option) => `
    <span class="hist-metric-track-item">
      <span class="hist-metric-track-body">
        <span class="hist-metric-label-stack">
          <span class="hist-metric-label-base">${escapeHtml(option.label)}</span>
          <span class="hist-metric-label-active">${escapeHtml(option.label)}</span>
        </span>
        <svg class="icon hist-metric-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </span>
    </span>`).join('');
  container.prepend(track);
  container.classList.add('is-animated');

  const items = [...track.querySelectorAll('.hist-metric-track-item')].map((node) => ({
    node,
    body: node.querySelector('.hist-metric-track-body'),
    base: node.querySelector('.hist-metric-label-base'),
    active: node.querySelector('.hist-metric-label-active'),
    chevron: node.querySelector('.hist-metric-chevron'),
  }));

  let currentPos = initialIndex;
  let targetIndex = initialIndex;
  let departingIndex = initialIndex;
  let rafId = 0;

  /** 按连续位置 pos 刷新全部五项指标的水平位移、缩放、双层变色与箭头显隐。 */
  function renderAt(pos) {
    const step = Math.round((container.clientWidth || 342) * 0.36);
    items.forEach((item, index) => {
      const delta = index - pos;
      const absDelta = Math.abs(delta);
      const centerRatio = Math.max(0, 1 - absDelta);
      const translateX = delta * step;
      const opticalShiftX = -8 * centerRatio;
      const scale = 0.62 + 0.38 * centerRatio;
      const itemOpacity = absDelta <= 1 ? 1 : Math.max(0, 1 - (absDelta - 1) / 0.65);
      const activeOpacity = Math.max(0, 1 - absDelta / 0.72);
      const inactiveOpacity = 1 - activeOpacity;
      const showChevron = index === targetIndex || index === departingIndex;
      const chevronOpacity = showChevron ? Math.max(0, 1 - absDelta / 0.35) : 0;

      item.node.style.opacity = String(itemOpacity);
      item.node.style.transform = `translate3d(${translateX.toFixed(2)}px, 0, 0)`;
      item.body.style.transform = `translate3d(${opticalShiftX.toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
      item.base.style.opacity = String(inactiveOpacity);
      item.active.style.opacity = String(activeOpacity);
      item.chevron.style.opacity = String(chevronOpacity);
    });
  }

  /** 更新目标指标下标；支持首次静默落位与动画中途无缝衔接。 */
  function update(nextIndex, { animate = true } = {}) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    const distance = Math.abs(nextIndex - currentPos);
    if (!animate || distance < 0.001) {
      currentPos = nextIndex;
      targetIndex = nextIndex;
      departingIndex = nextIndex;
      renderAt(currentPos);
      container.dataset.metricAnimating = 'false';
      return;
    }
    departingIndex = targetIndex;
    targetIndex = nextIndex;
    const fromPos = currentPos;
    const steps = Math.max(1, Math.round(distance));
    const isMultiStep = steps >= 2;
    const duration = isMultiStep ? Math.min(400, 260 + (steps - 1) * 45) : 260;
    const ease = isMultiStep ? METRIC_JUMP_EASE : METRIC_STEP_EASE;
    const startTime = performance.now();
    container.dataset.metricAnimating = 'true';
    container.dataset.metricDuration = String(duration);

    const tick = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      currentPos = fromPos + (nextIndex - fromPos) * ease(progress);
      renderAt(currentPos);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
        currentPos = nextIndex;
        departingIndex = nextIndex;
        renderAt(currentPos);
        container.dataset.metricAnimating = 'false';
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  const observer = new ResizeObserver(() => renderAt(currentPos));
  observer.observe(container);
  renderAt(currentPos);

  /** 离页时停止补间帧循环与尺寸观察。 */
  function dispose() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    observer.disconnect();
  }

  return { update, dispose };
}
