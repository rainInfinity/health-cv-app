/** 独立历史记录页：顶部指标选择、按起止日期筛选、默认覆盖最近 50 条记录与每页 50 条分页。 */
import { dates, formatRiskLevel, records, recordTimes } from './data.js';
import { formatDateTimeFull, rangeLabel, recordSource, renderRecordRow, targetRouteForSource } from './history.js';
import { escapeHtml, icon } from './ui.js';

export const HISTORY_RECORDS_PAGE_SIZE = 50;

/** 历史记录页固定模板，复用趋势页浅青渐变背景与指标选择结构，无底部 Tab。 */
export const historyRecordsPage = `
<div class="phone history-records-page">
<div class="status">
<span>9:41</span>
<span class="system">▮▮▮ <svg width="16" height="12" viewBox="0 0 16 12">
<path d="M1 4Q8-2 15 4M4 7q4-4 8 0M7 10h2" fill="none" stroke="currentColor" stroke-width="2"/>
</svg> <svg width="23" height="12" viewBox="0 0 23 12">
<rect x="1" y="1" width="18" height="10" rx="3" fill="none" stroke="currentColor"/>
<rect x="3" y="3" width="14" height="6" rx="1" fill="currentColor"/>
<path d="M21 4v4" stroke="currentColor" stroke-width="2"/>
</svg>
</span>
</div>
<header class="guide-topbar history-records-topbar">
<button type="button" class="guide-back" data-action="history-records-back" aria-label="返回">
<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
</button>
<h1>历史记录</h1>
<span aria-hidden="true"></span>
</header>
<main class="content history-records-main">
<div class="hist-metric-picker hr-metric-picker" aria-label="历史记录指标">
<button type="button" data-action="history-records-metric-step" data-offset="-1" aria-label="上一个指标"></button>
<div class="hist-metric-select">
<button type="button" id="history-records-metric" data-action="history-records-metric-menu" aria-label="选择健康指标" aria-haspopup="dialog" aria-expanded="false"><span data-history-records-metric-label>血压</span></button>
<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
</div>
<button type="button" data-action="history-records-metric-step" data-offset="1" aria-label="下一个指标"></button>
</div>
<section class="hr-filter-bar" aria-label="日期筛选">
<button type="button" class="hr-date-trigger" data-action="history-records-dates" aria-label="选择日期区间">
<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>
<span id="history-records-range-label"></span>
<svg class="icon hr-date-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
</button>
<span class="hr-summary" id="history-records-summary"></span>
</section>
<div id="history-records-panel" class="hr-panel" role="region" aria-label="历史记录列表">
<ul class="history-records hr-list"></ul>
<div class="hr-empty" hidden></div>
<nav class="hr-pagination" aria-label="分页导航" hidden>
<button type="button" class="hr-page-btn" data-action="history-records-page" data-offset="-1">上一页</button>
<span class="hr-page-status"></span>
<button type="button" class="hr-page-btn" data-action="history-records-page" data-offset="1">下一页</button>
</nav>
</div>
<p class="hist-disclaimer">检测仅供健康管理参考，非医学诊断依据。</p>
</main>
</div>
`;

const heartSourceCycle = [
  { method: 'fingertip', mode: 'active' },
  { method: 'face', mode: 'active' },
  { method: 'face', mode: 'passive' },
];

/**
 * 构建历史记录页使用的固定演示记录集（按时间倒序）：
 * - 2026-10-01 至 2026-11-01 每天 08:30 与 data.js 中的首页／趋势页样例逐条一致；
 * - 补充部分日期的午／晚记录及 2026-09-01 至 2026-09-30 历史记录（累计超过 70 条），
 *   且第 50 条所在边界日含多条记录，用于自然演示「默认日期覆盖最近 50 条、超 50 条走分页」。
 */
function buildHistoryRecordEntries() {
  const entries = [];
  let seq = 1;
  const pushEntry = (entry) => {
    entries.push({ id: `rec-${seq++}`, ...entry });
  };

  // 2026-09-01 至 2026-09-30 的更早样例，每 3 天额外多测一次，9 月 29 日设置 3 条使默认日期区间自然超过 50 条
  for (let day = 1; day <= 30; day += 1) {
    const date = `2026-09-${String(day).padStart(2, '0')}`;
    const slots = day === 29
      ? ['08:20', '13:15', '20:40']
      : day % 3 === 0
        ? ['08:30', '20:10']
        : ['08:30'];
    slots.forEach((time, slotIndex) => {
      const seed = day * 7 + slotIndex * 11;
      const systolic = 116 + (seed % 19) + (day === 12 && slotIndex === 0 ? 12 : 0);
      const diastolic = 74 + (seed % 13);
      const heart = 66 + (seed % 21);
      const breath = 14 + (seed % 6);
      const oxygen = 96 + (seed % 4);
      const risk = seed % 13 === 0 ? 2 : seed % 4 === 0 ? 1 : 0;
      pushEntry({
        date,
        time,
        systolic,
        diastolic,
        heart,
        breath,
        oxygen,
        risk,
        heartSource: heartSourceCycle[(day + slotIndex) % heartSourceCycle.length],
      });
    });
  }

  // 2026-10-01 至 2026-11-01 保留与趋势页一致的记录，并在部分单条日期增加晚间记录
  const syntheticEveningDates = new Set();
  dates.forEach((date, index) => {
    pushEntry({
      date,
      time: recordTimes[index] ?? '08:30',
      systolic: records[0].values[0][index],
      diastolic: records[0].values[1][index],
      heart: records[1].values[0][index],
      breath: records[2].values[0][index],
      oxygen: records[3].values[0][index],
      risk: records[4].values[0][index],
      heartSource: recordSource(1, index),
    });
    // 10 月偶数日（不含已有同日多条的 10 月 31 日与 11 月 1 日）补充一条晚间记录，使 10 月至边界日期自然超过 50 条
    const dayOfMonth = Number(date.slice(-2));
    if (date < '2026-10-31' && dayOfMonth % 2 === 0 && !syntheticEveningDates.has(date)) {
      syntheticEveningDates.add(date);
      const delta = (index % 5) - 2;
      pushEntry({
        date,
        time: index % 4 === 1 ? '19:45' : '21:10',
        systolic: Math.max(92, records[0].values[0][index] + delta),
        diastolic: Math.max(62, records[0].values[1][index] + Math.trunc(delta / 2)),
        heart: Math.max(58, records[1].values[0][index] + delta),
        breath: Math.max(12, Math.min(20, records[2].values[0][index] + (delta > 0 ? 1 : 0))),
        oxygen: Math.max(95, Math.min(100, records[3].values[0][index])),
        risk: records[4].values[0][index],
        heartSource: heartSourceCycle[(index + 1) % heartSourceCycle.length],
      });
    }
  });

  // 按日期与时间严格倒序（最新在前）
  return entries.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
}

const allHistoryEntries = buildHistoryRecordEntries();
const entryMap = new Map(allHistoryEntries.map((entry) => [entry.id, entry]));

/** 按默认页容量计算覆盖最近 50 条记录的起止日期区间（若边界日含多条记录，总条数可能大于 50）。 */
export function defaultHistoryRecordsRange() {
  if (!allHistoryEntries.length) return { from: '2026-10-01', to: '2026-10-31' };
  const newest = allHistoryEntries[0];
  const boundary = allHistoryEntries[Math.min(HISTORY_RECORDS_PAGE_SIZE, allHistoryEntries.length) - 1];
  return { from: boundary.date, to: newest.date };
}

/** 构造历史记录页的初始状态。 */
export function initialHistoryRecords(metricIndex = 0, returnRoute = 'account') {
  return {
    metricIndex,
    ...defaultHistoryRecordsRange(),
    page: 1,
    returnRoute,
  };
}

/** 根据记录 ID 查找对应样例，用于进入详细结果页。 */
export function findHistoryRecordEntry(id) {
  return entryMap.get(id) || null;
}

/** 按当前指标获取单条历史记录的采集方式与模式。 */
export function entrySourceForMetric(metricIndex, entry) {
  if (metricIndex === 1) return entry.heartSource;
  return records[metricIndex]?.defaultSource ?? null;
}

/** 按当前指标格式化单条历史记录的展示读数。 */
function entryReadingText(metricIndex, entry) {
  if (metricIndex === 0) return `${entry.systolic} / ${entry.diastolic}`;
  if (metricIndex === 1) return String(entry.heart);
  if (metricIndex === 2) return String(entry.breath);
  if (metricIndex === 3) return String(entry.oxygen);
  return formatRiskLevel(entry.risk);
}

/** 按起止日期筛选记录（含首尾日，保持倒序）。 */
export function filterHistoryRecordEntries(from, to) {
  if (!from || !to || from > to) return [];
  return allHistoryEntries.filter((entry) => entry.date >= from && entry.date <= to);
}

/** 判定历史记录条目点击后跳转的详细结果页路由。 */
export function entryTargetRoute(metricIndex, entry) {
  if (!entry) return null;
  return targetRouteForSource(metricIndex, entrySourceForMetric(metricIndex, entry));
}

/** 按历史记录条目构造详细结果页的同步日期、读数与返回上下文。 */
export function buildEntryResultOverride(route, entry, returnRoute = 'history-records') {
  const time = formatDateTimeFull(entry.date, entry.time);
  if (route === 'blood-pressure-results') {
    return {
      time,
      systolic: entry.systolic,
      diastolic: entry.diastolic,
      returnRoute,
    };
  }
  return {
    time,
    heart: entry.heart,
    breath: entry.breath,
    oxygen: entry.oxygen,
    riskLevel: entry.risk,
    returnRoute,
  };
}

/** 渲染历史记录页的日期区间、记录列表、空态与分页条。 */
export function renderHistoryRecordsView(root, state, metricOptions) {
  const metric = records[state.metricIndex];
  const metricOption = metricOptions[state.metricIndex];
  const labelNode = root.querySelector('[data-history-records-metric-label]');
  if (labelNode) labelNode.textContent = metricOption.label;
  root.querySelectorAll('[data-action="history-records-metric-step"]').forEach((button) => {
    const offset = Number(button.dataset.offset);
    const option = metricOptions[state.metricIndex + offset];
    button.disabled = !option;
    button.textContent = option?.label ?? '';
    button.setAttribute('aria-label', `${offset < 0 ? '上一个指标' : '下一个指标'}${option ? `：${option.label}` : ''}`);
  });
  const backButton = root.querySelector('[data-action="history-records-back"]');
  if (backButton) {
    backButton.setAttribute('aria-label', state.returnRoute === 'trends' ? '返回趋势' : '返回我的');
  }
  const rangeNode = root.querySelector('#history-records-range-label');
  if (rangeNode) rangeNode.textContent = rangeLabel(state.from, state.to);

  const matched = filterHistoryRecordEntries(state.from, state.to);
  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / HISTORY_RECORDS_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, state.page), totalPages);
  state.page = currentPage;

  const startIndex = (currentPage - 1) * HISTORY_RECORDS_PAGE_SIZE;
  const pageItems = matched.slice(startIndex, startIndex + HISTORY_RECORDS_PAGE_SIZE);
  const summaryNode = root.querySelector('#history-records-summary');
  if (summaryNode) {
    summaryNode.textContent = total ? `共 ${total} 条` : '共 0 条';
  }

  const list = root.querySelector('.hr-list');
  const empty = root.querySelector('.hr-empty');
  const pagination = root.querySelector('.hr-pagination');
  const spansMultipleYears = total > 0 && matched[0].date.slice(0, 4) !== matched.at(-1).date.slice(0, 4);

  if (!total) {
    list.hidden = true;
    list.innerHTML = '';
    pagination.hidden = true;
    empty.hidden = false;
    empty.innerHTML = `
      <div class="ds-notice-copy">
        <strong>当前日期区间暂无${escapeHtml(metricOption.label)}记录</strong>
        <p>可切换日期区间查看，或开始一次新的检测。</p>
      </div>
      <button type="button" class="ds-state-link" data-action="navigate" data-route="functions">前往检测 ${icon('arrow')}</button>
    `;
    return;
  }

  empty.hidden = true;
  list.hidden = false;
  list.innerHTML = pageItems.map((entry) => `<li>${renderRecordRow({
    metricIndex: state.metricIndex,
    date: entry.date,
    time: entry.time,
    readingText: entryReadingText(state.metricIndex, entry),
    source: entrySourceForMetric(state.metricIndex, entry),
    action: 'history-record-item',
    datasetAttr: 'data-record-id',
    datasetValue: entry.id,
    showYear: spansMultipleYears,
  })}</li>`).join('');

  const showPagination = totalPages > 1;
  pagination.hidden = !showPagination;
  if (showPagination) {
    const prevBtn = pagination.querySelector('[data-offset="-1"]');
    const nextBtn = pagination.querySelector('[data-offset="1"]');
    const status = pagination.querySelector('.hr-page-status');
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= totalPages;
    const rangeStart = startIndex + 1;
    const rangeEnd = startIndex + pageItems.length;
    status.textContent = `第 ${currentPage} / ${totalPages} 页 · ${rangeStart}–${rangeEnd} 条`;
  }
}
