/** 底部滚轮滑动选择器；宿主管理弹层与动画，组件只维护独立草稿与显式提交。 */
import { escapeHtml } from './ui.js';

const ITEM_HEIGHT = 48;

/** 限制索引位于当前列选项范围内。 */
function clampIndex(index, length) {
  return Math.max(0, Math.min(length - 1, index));
}

/**
 * 挂载底部滚轮滑动选择器，支持触摸、滚轮、鼠标拖拽、点击邻近项与键盘上下键。
 * 取消、遮罩或 Esc 丢弃草稿；点击确认或清除才回调提交。
 */
export function mountWheelPicker(root, {
  title,
  cancelLabel = '取消',
  confirmLabel = '确认',
  columns,
  clearLabel = '',
  onCancel,
  onConfirm,
  onClear,
}) {
  const draft = Object.fromEntries(columns.map((column) => {
    const found = column.options.findIndex((option) => option.value === column.value);
    return [column.key, column.options[found >= 0 ? found : 0].value];
  }));
  let finished = false;
  const disposers = [];

  root.classList.add('wheel-picker-sheet');
  root.innerHTML = `<div class="selection-menu-header">
      <button type="button" data-wheel-action="cancel">${escapeHtml(cancelLabel)}</button>
      <h2>${escapeHtml(title)}</h2>
      <button type="button" data-wheel-action="confirm">${escapeHtml(confirmLabel)}</button>
    </div>
    <div class="wheel-picker-stage">
      <div class="wheel-picker-highlight" aria-hidden="true"></div>
      <div class="wheel-picker-columns">
        ${columns.map((column) => `<div class="wheel-column-wrap">
          <div class="wheel-column" role="listbox" tabindex="0" aria-label="${escapeHtml(column.label || title)}" data-wheel-column="${escapeHtml(column.key)}">
            ${column.options.map((option, index) => `<button type="button" role="option" class="wheel-option" tabindex="-1" data-wheel-index="${index}" data-wheel-value="${escapeHtml(option.value)}" aria-selected="false">${escapeHtml(option.label)}</button>`).join('')}
          </div>
          ${column.unit ? `<span class="wheel-unit" aria-hidden="true">${escapeHtml(column.unit)}</span>` : ''}
        </div>`).join('')}
      </div>
      <div class="wheel-picker-mask wheel-picker-mask-top" aria-hidden="true"></div>
      <div class="wheel-picker-mask wheel-picker-mask-bottom" aria-hidden="true"></div>
    </div>
    ${clearLabel ? `<div class="wheel-picker-footer"><button type="button" class="wheel-clear-button" data-wheel-action="clear">${escapeHtml(clearLabel)}</button></div>` : ''}`;

  /** 绑定单列滚动、拖拽、点击与键盘选择，实时同步选中外观。 */
  function bindColumn(columnSpec) {
    const scroller = root.querySelector(`[data-wheel-column="${columnSpec.key}"]`);
    const buttons = [...scroller.querySelectorAll('.wheel-option')];
    let activeIndex = clampIndex(
      columnSpec.options.findIndex((option) => option.value === draft[columnSpec.key]),
      columnSpec.options.length,
    );
    let dragging = false;
    let moved = false;
    let startY = 0;
    let startScrollTop = 0;
    let pointerId = null;

    /** 更新当前列草稿值与视觉选中层级。 */
    function applyActive(index) {
      activeIndex = clampIndex(index, columnSpec.options.length);
      draft[columnSpec.key] = columnSpec.options[activeIndex].value;
      buttons.forEach((button, idx) => {
        const distance = Math.abs(idx - activeIndex);
        button.setAttribute('aria-selected', String(idx === activeIndex));
        button.dataset.distance = String(Math.min(distance, 3));
      });
    }

    /** 滚动到指定选项位置。 */
    function scrollToIndex(index, behavior = 'smooth') {
      const clamped = clampIndex(index, columnSpec.options.length);
      applyActive(clamped);
      scroller.scrollTo({ top: clamped * ITEM_HEIGHT, behavior });
    }

    /** 滚动时按最近项更新草稿。 */
    function onScroll() {
      const nearest = clampIndex(Math.round(scroller.scrollTop / ITEM_HEIGHT), columnSpec.options.length);
      if (nearest !== activeIndex) applyActive(nearest);
    }

    /** 桌面鼠标按住垂直拖动滚轮，兼顾点击邻近项直接居中。 */
    function onPointerDown(event) {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      dragging = true;
      moved = false;
      pointerId = event.pointerId;
      startY = event.clientY;
      startScrollTop = scroller.scrollTop;
      scroller.classList.add('is-dragging');
      scroller.setPointerCapture(pointerId);
    }

    function onPointerMove(event) {
      if (!dragging || event.pointerId !== pointerId) return;
      const delta = event.clientY - startY;
      if (Math.abs(delta) > 4) moved = true;
      if (moved) scroller.scrollTop = startScrollTop - delta;
    }

    function endDrag(event) {
      if (!dragging || event.pointerId !== pointerId) return;
      dragging = false;
      scroller.classList.remove('is-dragging');
      if (scroller.hasPointerCapture(pointerId)) scroller.releasePointerCapture(pointerId);
      pointerId = null;
      if (moved) {
        const nearest = clampIndex(Math.round(scroller.scrollTop / ITEM_HEIGHT), columnSpec.options.length);
        scrollToIndex(nearest, 'smooth');
      }
    }

    /** 点击任意可见选项平滑滚动到居中高亮区。 */
    function onOptionClick(event) {
      if (moved) {
        moved = false;
        return;
      }
      const option = event.target.closest('.wheel-option');
      if (!option || !scroller.contains(option)) return;
      scrollToIndex(Number(option.dataset.wheelIndex), 'smooth');
    }

    /** 支持方向键及首尾键切换当前列。 */
    function onKeyDown(event) {
      if (finished) return;
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? columnSpec.options.length - 1
          : activeIndex + (event.key === 'ArrowDown' ? 1 : -1);
      scrollToIndex(next, 'smooth');
    }

    scroller.addEventListener('scroll', onScroll, { passive: true });
    scroller.addEventListener('pointerdown', onPointerDown);
    scroller.addEventListener('pointermove', onPointerMove);
    scroller.addEventListener('pointerup', endDrag);
    scroller.addEventListener('pointercancel', endDrag);
    scroller.addEventListener('click', onOptionClick);
    scroller.addEventListener('keydown', onKeyDown);

    applyActive(activeIndex);
    scroller.scrollTop = activeIndex * ITEM_HEIGHT;

    disposers.push(() => {
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('pointerdown', onPointerDown);
      scroller.removeEventListener('pointermove', onPointerMove);
      scroller.removeEventListener('pointerup', endDrag);
      scroller.removeEventListener('pointercancel', endDrag);
      scroller.removeEventListener('click', onOptionClick);
      scroller.removeEventListener('keydown', onKeyDown);
    });
  }

  columns.forEach(bindColumn);

  /** 头部取消、确认和底部清除按钮各仅触发一次。 */
  function onClick(event) {
    if (finished) return;
    const action = event.target.closest('[data-wheel-action]')?.dataset.wheelAction;
    if (!action) return;
    finished = true;
    if (action === 'confirm') onConfirm({ ...draft });
    else if (action === 'clear') onClear?.();
    else onCancel();
  }

  root.addEventListener('click', onClick);
  return () => {
    finished = true;
    root.removeEventListener('click', onClick);
    disposers.forEach((dispose) => dispose());
  };
}
