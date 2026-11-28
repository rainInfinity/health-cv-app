/** 热更新弹窗的独立视觉预览与本地下载演示，不连接 Pushy 或执行真实重载。 */
import { loadingIcon } from './ui.js';

/** 启动展示中的状态入口；下载预览停留在指定状态，点击下载才推进流程。 */
const updateStates = [
  ['available', '热更新弹窗'], ['downloading', '下载中'], ['unknown', '总量未知'],
  ['preparing', '准备更新'], ['ready', '下载完成'], ['busy', '暂不能重启'],
  ['error', '下载失败'], ['reloading', '重启中'],
];

/** 复用首页作为更新背景，不改变品牌开屏与首次引导的展示。 */
export const updatePreviews = Object.fromEntries(updateStates.map(([phase, label]) => [
  phase === 'available' ? 'update' : `update-${phase}`,
  { route: 'home', updateState: phase, label },
]));

/** 状态沿父节点右侧展开，入口留在启动展示，不新增手机内的预览控件。 */
export function updateNavigationNode() {
  return `<li><a href="#update" data-action="navigate" data-route="update">热更新弹窗</a><ul class="demo-derived-views">${updateStates.slice(1).map(([phase, label]) => `<li><a href="#update-${phase}" data-action="navigate" data-route="update-${phase}">${label}</a></li>`).join('')}</ul></li>`;
}

/** 更新图标只表达软件升级，不沿用健康结果的成功图形。 */
function updateArtwork(phase) {
  const path = phase === 'error'
    ? '<path d="M12 8v5m0 3h.01"/><circle cx="12" cy="12" r="9"/>'
    : phase === 'ready' || phase === 'busy'
      ? '<path d="m6 12 4 4 8-8"/><path d="M20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8"/>'
      : '<path d="M12 16V4m-5 5 5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>';
  return `<div class="update-artwork${phase === 'error' ? ' is-error' : ''}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${path}</svg></div>`;
}

/** 以便于阅读的单位展示本地样例字节量；不估算未知总量。 */
function formatBytes(bytes) {
  return `${(bytes / 1000000).toFixed(2)} MB`;
}

/** 挂载到既有弹层宿主；收起只停止呈现，离页才撤销本轮演示及监听。 */
export function mountUpdatePreview(initialPhase, { openSheet, closeSheet, navigate, toast }) {
  const sheet = document.querySelector('#sheet');
  const content = document.querySelector('#sheet-content');
  const title = document.querySelector('#sheet-title');
  const closeButton = sheet.querySelector('.sheet-close');
  const total = 4800000;
  let phase = initialPhase;
  let received = phase === 'preparing' ? total : 2016000;
  let knownTotal = phase !== 'unknown';
  let visible = true;
  let disposed = false;
  let timer;

  /** 更新状态与操作区，保留版本说明滚动位置和仍可用的操作焦点。 */
  function renderStatus() {
    if (!visible || disposed) return;
    const downloading = phase === 'downloading' || phase === 'unknown';
    const preparing = phase === 'preparing';
    const ready = phase === 'ready' || phase === 'busy';
    const reloading = phase === 'reloading';
    const titles = {
      available: '发现可用更新', downloading: '正在下载更新', unknown: '正在下载更新',
      preparing: '正在准备更新', ready: '更新已准备就绪', busy: '更新已准备就绪',
      error: '更新下载失败', reloading: '正在准备重启',
    };
    title.textContent = titles[phase];
    sheet.dataset.confirmOnly = String(reloading);
    closeButton.hidden = reloading;
    closeButton.setAttribute('aria-label', '关闭更新提示');
    content.querySelector('.update-artwork')?.replaceWith(document.createRange().createContextualFragment(updateArtwork(phase)));
    const percent = Math.floor(received / total * 100);
    let status = '';
    if (downloading || preparing) {
      status = `<div class="update-download"><div class="update-progress-label"><span>${loadingIcon()}${preparing ? '下载完成，正在准备更新' : '正在下载'}</span>${knownTotal ? `<strong data-update-percent>${percent}%</strong>` : ''}</div>${knownTotal ? `<div class="update-progress" role="progressbar" aria-label="更新下载进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div>` : ''}<p class="update-bytes" data-update-bytes>已下载 ${formatBytes(received)}${knownTotal ? ` / ${formatBytes(total)}` : ''}</p></div><p class="update-hint">收起后仍会继续下载，不会立即重启。</p>`;
    } else if (ready) {
      status = `<p class="update-hint">重启后使用新版本，也可以选择稍后生效。</p>${phase === 'busy' ? '<div class="update-notice" role="status"><strong>暂时无法立即重启</strong><p>正在检测或处理本次数据，请结束后再重启。</p></div>' : ''}`;
    } else if (phase === 'error') {
      status = '<div class="update-notice is-error" role="alert"><strong>更新未能下载完成</strong><p>请重新下载，或关闭后继续使用当前版本。</p></div>';
    } else if (reloading) {
      status = '<p class="update-hint" role="status">正在安全释放资源，请稍候。</p>';
    }
    const previousAction = content.contains(document.activeElement) ? document.activeElement.dataset.updateAction : null;
    content.querySelector('.update-status').innerHTML = status;
    content.querySelector('.update-actions').innerHTML = phase === 'available'
      ? '<button type="button" class="cta" data-update-action="download">立即下载</button><button type="button" class="sheet-secondary" data-update-action="dismiss">暂不更新</button>'
      : downloading || preparing
        ? '<button type="button" class="sheet-secondary" data-update-action="dismiss">收起</button>'
        : ready
          ? `<button type="button" class="cta" data-update-action="restart"${phase === 'busy' ? ' disabled aria-describedby="update-busy-hint"' : ''}>立即重启</button><button type="button" class="update-secondary" data-update-action="later">稍后生效</button>`
          : phase === 'error'
            ? '<button type="button" class="cta" data-update-action="download">重新下载</button><button type="button" class="update-secondary" data-update-action="dismiss">关闭</button>'
            : `<button type="button" class="cta" disabled>${loadingIcon({ foreground: true })}正在准备重启</button>`;
    const notice = content.querySelector('.update-notice');
    if (phase === 'busy') notice.id = 'update-busy-hint';
    if (previousAction) (content.querySelector(`[data-update-action="${previousAction}"]:not(:disabled)`) || content.querySelector('.update-actions button:not(:disabled)') || sheet).focus();
  }

  /** 只更新进度节点，不在每次计时回调中重建说明和可操作按钮。 */
  function renderProgress() {
    if (!visible || disposed) return;
    const percent = Math.floor(received / total * 100);
    const progress = content.querySelector('.update-progress');
    if (progress) {
      progress.setAttribute('aria-valuenow', String(percent));
      progress.firstElementChild.style.width = `${percent}%`;
      content.querySelector('[data-update-percent]').textContent = `${percent}%`;
    }
    content.querySelector('[data-update-bytes]').textContent = `已下载 ${formatBytes(received)}${knownTotal ? ` / ${formatBytes(total)}` : ''}`;
  }

  /** 显式下载后推进一轮本地进度，100% 与更新就绪之间保留准备阶段。 */
  function advanceDownload() {
    if (disposed) return;
    received = Math.min(total, received + 240000);
    renderProgress();
    if (received < total) {
      timer = setTimeout(advanceDownload, 200);
      return;
    }
    phase = 'preparing';
    renderStatus();
    timer = setTimeout(() => {
      phase = 'ready';
      renderStatus();
    }, 900);
  }

  /** 所有演示动作只在当前弹窗有效时响应；忙碌时不能通过操作绕过禁用。 */
  function onClick(event) {
    const action = event.target.closest('[data-update-action]')?.dataset.updateAction;
    if (!action || !visible || disposed) return;
    if (action === 'download' && (phase === 'available' || phase === 'error')) {
      received = 0;
      knownTotal = true;
      phase = 'downloading';
      renderStatus();
      timer = setTimeout(advanceDownload, 200);
    } else if (action === 'restart' && phase === 'ready') {
      phase = 'reloading';
      renderStatus();
      sheet.focus();
      timer = setTimeout(() => {
        navigate('home');
        toast('更新已生效', 'success');
      }, 1200);
    } else if (action === 'later' && (phase === 'ready' || phase === 'busy')) {
      closeSheet();
    } else if (action === 'dismiss' && phase !== 'reloading') {
      closeSheet();
    }
  }

  openSheet('', `<div class="update-intro">${updateArtwork(phase)}</div><div class="update-scroll"><div class="update-version"><span>热更新版本</span><strong>2026.11.28.1</strong></div><section class="update-release-notes" aria-labelledby="update-notes-title"><h3 id="update-notes-title">更新说明</h3><ul><li>优化血压检测引导，操作提示更清晰。</li><li>调整检测结果展示，健康指标更易读。</li><li>修复部分已知问题，改善使用体验。</li></ul></section></div><div class="update-status" aria-live="polite"></div><div class="update-actions"></div>`, {
    layout: 'update',
    onClose: () => { visible = false; },
  });
  sheet.setAttribute('aria-modal', 'true');
  renderStatus();
  if (phase === 'reloading') sheet.focus();
  content.addEventListener('click', onClick);

  return () => {
    disposed = true;
    clearTimeout(timer);
    content.removeEventListener('click', onClick);
    sheet.removeAttribute('aria-modal');
    closeButton.setAttribute('aria-label', '关闭弹层');
  };
}
