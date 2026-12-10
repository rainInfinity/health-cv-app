/** 出生日期单日历弹窗；视觉与交互对齐历史页日期选择，支持年月日面板切换。 */
import { escapeHtml, icon } from './ui.js';

const DEFAULT_MONTH = '1995-01';
const MAX_DATE = '2026-11-30';
const MAX_YEAR = Number(MAX_DATE.slice(0, 4));
const MIN_YEAR = 1900;

/** 以 UTC 日历构造固定六行网格，空格占位避免切月时弹窗高度跳变。 */
function monthCells(month) {
  const first = new Date(`${month}-01T00:00:00Z`);
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array(first.getUTCDay()).fill(null);
  for (let day = 1; day <= length; day += 1) cells.push(`${month}-${String(day).padStart(2, '0')}`);
  while (cells.length < 42) cells.push(null);
  return cells;
}

/** 挂载受控单日历弹窗，关闭时释放事件监听。 */
export function mountBirthDatePicker(root, initialDate, { onConfirm, onCancel }) {
  let draft = initialDate || null;
  let month = (draft || DEFAULT_MONTH).slice(0, 7);
  let mode = 'day';
  let yearPage = Math.floor(Number(month.slice(0, 4)) / 12) * 12;
  let dirty = false;

  /** 输出日、月、年网格选项，保持 4px 内缩高亮语义。 */
  function option(action, value, label, selected = false, disabled = false) {
    return `<button type="button" data-calendar-action="${action}" data-value="${escapeHtml(value)}" aria-pressed="${selected}"${action === 'date' ? ` aria-label="${value}"` : ''}${disabled ? ' disabled' : ''}><span class="calendar-highlight${selected ? ' is-selected' : ''}" aria-hidden="true"></span><span>${label}</span></button>`;
  }

  /** 渲染日期、月份或十二年分页视图。 */
  function render() {
    const year = Number(month.slice(0, 4));
    const monthNumber = month.slice(5);
    const heading = mode === 'year'
      ? `<button type="button" data-calendar-action="year" aria-label="选择年份" aria-pressed="true">${yearPage}至${yearPage + 11}</button>`
      : `<button type="button" data-calendar-action="year" aria-label="选择年份" aria-pressed="false">${year}年</button><button type="button" data-calendar-action="month" aria-label="选择月份" aria-pressed="${mode === 'month'}">${monthNumber}月</button>`;
    const cells = mode === 'day'
      ? `<div class="calendar-weekdays">${['日', '一', '二', '三', '四', '五', '六'].map((day) => `<span>${day}</span>`).join('')}</div><div class="calendar-days">${monthCells(month).map((date) => {
        if (!date) return '<span></span>';
        const disabled = date > MAX_DATE || Number(date.slice(0, 4)) < MIN_YEAR;
        return option('date', date, Number(date.slice(-2)), date === draft, disabled);
      }).join('')}</div>`
      : `<div class="calendar-options">${Array.from({ length: 12 }, (_, index) => {
        const value = mode === 'year' ? yearPage + index : index + 1;
        const selected = value === Number(mode === 'year' ? year : monthNumber);
        const disabled = mode === 'year'
          ? value < MIN_YEAR || value > MAX_YEAR
          : `${year}-${String(value).padStart(2, '0')}-01` > MAX_DATE;
        return option('choose', value, `${value}${mode === 'month' ? '月' : ''}`, selected, disabled);
      }).join('')}</div>`;
    const prevDisabled = mode === 'year'
      ? yearPage <= MIN_YEAR
      : mode === 'month'
        ? year <= MIN_YEAR
        : month <= `${MIN_YEAR}-01`;
    const nextDisabled = mode === 'year'
      ? yearPage + 12 > MAX_YEAR
      : mode === 'month'
        ? year >= MAX_YEAR
        : month >= MAX_DATE.slice(0, 7);

    root.innerHTML = `<form class="history-calendar birth-calendar">
      <div class="birth-calendar-summary">
        <div>
          <span>已选出生日期</span>
          <strong class="${draft ? '' : 'is-empty'}">${draft ? escapeHtml(draft) : '未填写'}</strong>
        </div>
        ${draft ? '<button type="button" class="birth-calendar-clear" data-calendar-action="clear">清除</button>' : ''}
      </div>
      <div class="calendar-navigation">
        <button type="button" data-calendar-action="move" data-value="-1" aria-label="${mode === 'day' ? '上个月' : mode === 'month' ? '上一年' : '上十二年'}"${prevDisabled ? ' disabled' : ''}>${icon('arrow')}</button>
        <div class="calendar-heading">${heading}</div>
        <button type="button" data-calendar-action="move" data-value="1" aria-label="${mode === 'day' ? '下个月' : mode === 'month' ? '下一年' : '下十二年'}"${nextDisabled ? ' disabled' : ''}>${icon('arrow')}</button>
      </div>
      ${cells}
      <div class="calendar-actions">
        <button type="button" class="sheet-secondary" data-calendar-action="cancel">取消</button>
        <button type="submit" class="cta">确认</button>
      </div>
    </form>`;
  }

  /** 翻月或切换日／月／年视图后对网格区播放 160ms 轻位移淡入，保持六行高度不变。 */
  function animateGrid(direction) {
    const grid = root.querySelector('.calendar-days') || root.querySelector('.calendar-options');
    if (!grid) return;
    const fromTransform = direction === 0 ? 'translateY(6px)' : `translateX(${direction * 12}px)`;
    grid.animate(
      [
        { opacity: 0, transform: fromTransform },
        { opacity: 1, transform: 'translate(0, 0)' },
      ],
      { duration: 160, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }

  /** 年月浏览只更新视图，点选日期或清除才标记草稿改动。 */
  function click(event) {
    const control = event.target.closest('[data-calendar-action]');
    if (!control || !root.contains(control) || control.disabled) return;
    const { calendarAction: action, value } = control.dataset;
    if (action === 'cancel') return onCancel();
    let transitionDirection = null;
    if (action === 'clear') {
      draft = null;
      dirty = true;
      mode = 'day';
      transitionDirection = 0;
    }
    if (action === 'year') {
      yearPage = Math.floor(Number(month.slice(0, 4)) / 12) * 12;
      mode = mode === 'year' ? 'day' : 'year';
      transitionDirection = 0;
    }
    if (action === 'month') { mode = mode === 'month' ? 'day' : 'month'; transitionDirection = 0; }
    if (action === 'move') {
      const direction = Number(value);
      if (mode === 'year') yearPage += direction * 12;
      else if (mode === 'month') month = `${Math.max(MIN_YEAR, Math.min(MAX_YEAR, Number(month.slice(0, 4)) + direction))}${month.slice(4)}`;
      else {
        const date = new Date(`${month}-01T00:00:00Z`);
        month = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + direction, 1)).toISOString().slice(0, 7);
      }
      transitionDirection = direction;
    }
    if (action === 'choose') {
      month = mode === 'year' ? `${value}${month.slice(4)}` : `${month.slice(0, 4)}-${String(value).padStart(2, '0')}`;
      mode = mode === 'year' ? 'month' : 'day';
      transitionDirection = 0;
    }
    if (action === 'date') {
      draft = value;
      dirty = true;
    }
    render();
    if (transitionDirection !== null) animateGrid(transitionDirection);
    const selector = `[data-calendar-action="${action}"]${value !== undefined ? `[data-value="${value}"]` : ''}`;
    (root.querySelector(`${selector}:not(:disabled)`) || root.querySelector('.calendar-options [aria-pressed="true"]') || root.querySelector('[data-calendar-action="month"]') || root.querySelector('[data-calendar-action="year"]'))?.focus();
  }

  /** 未选择或清空时原样关闭；确认变更后回传日期或 null。 */
  function submit(event) {
    event.preventDefault();
    if (!dirty) {
      onCancel();
      return;
    }
    onConfirm(draft);
  }

  root.addEventListener('click', click);
  root.addEventListener('submit', submit);
  render();
  root.querySelector('[data-calendar-action="year"]')?.focus();
  return () => {
    root.removeEventListener('click', click);
    root.removeEventListener('submit', submit);
  };
}
