/** 「我的」二级子页与设置交互：权限设置、语言选择滚轮、意见反馈、关于及用户协议／隐私政策阅读页。 */
import { escapeHtml, icon, loadingIcon } from './ui.js';
import { mountWheelPicker } from './wheel-picker.js';

export const APP_CLIENT_VERSION = '1.0.3';
export const OFFICIAL_EMAIL = 'chenlabspace@outlook.com';
const MAX_FEEDBACK_LENGTH = 500;
const FEEDBACK_PAGE_SIZE = 3;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const DEFAULT_FEEDBACK_CATEGORY = 'suggestion';
export const FEEDBACK_CATEGORIES = [
  { value: 'suggestion', label: '功能建议' },
  { value: 'problem', label: '问题反馈' },
  { value: 'other', label: '其他' },
];

/** 校验并归一反馈分类，缺省或非法值回退默认分类。 */
function normalizeFeedbackCategory(value) {
  return FEEDBACK_CATEGORIES.some((item) => item.value === value) ? value : DEFAULT_FEEDBACK_CATEGORY;
}

/** 初始历史反馈演示列表（按时间倒序），每条反馈至多包含一条官方回复。 */
export function initialFeedbackHistory() {
  return [
    {
      id: 'fb-6',
      category: 'suggestion',
      content: '希望历史趋势页在自定义日期区间时，能记住上一次查看的指标，切回来更省事。',
      createdAt: '2026-10-31 09:15',
      reply: null,
    },
    {
      id: 'fb-5',
      category: 'suggestion',
      content: '指尖检测语音提示很清晰，但晚上安静的时候稍微有点突然，建议后续增加检测语音开关。',
      createdAt: '2026-10-28 20:42',
      reply: {
        author: '心沐官方团队',
        content: '感谢您的细致建议！我们已记录检测语音播报开关需求，将在后续版本评估上线。',
        repliedAt: '2026-10-29 10:18',
      },
    },
    {
      id: 'fb-4',
      category: 'other',
      content: '血压贴胸引导的插画很直观，第一次测就顺利完成了，希望能补充更多日常血压管理小贴士。',
      createdAt: '2026-10-21 16:08',
      reply: {
        author: '心沐官方团队',
        content: '谢谢您的认可！我们正在整理更易读的日常健康管理参考内容，敬请期待。',
        repliedAt: '2026-10-22 09:30',
      },
    },
    {
      id: 'fb-3',
      category: 'suggestion',
      content: '在个人资料里填写身高体重时，滚轮选择很顺手，不过如果能支持手动清除历史填写就更好了。',
      createdAt: '2026-10-14 11:30',
      reply: {
        author: '心沐官方团队',
        content: '您好，身高、体重滚轮底部和出生日期弹窗均已支持「清除」入口，欢迎体验。',
        repliedAt: '2026-10-15 14:12',
      },
    },
    {
      id: 'fb-2',
      category: 'problem',
      content: '切换 7 天和 30 天趋势时动画很顺滑，偶尔在光线较暗的环境下指尖覆盖提示触发偏慢。',
      createdAt: '2026-10-06 18:55',
      reply: {
        author: '心沐官方团队',
        content: '感谢反馈！弱光下建议保持后置镜头补光开启并让指腹完整轻覆镜头，我们也会持续优化覆盖识别灵敏度。',
        repliedAt: '2026-10-07 11:05',
      },
    },
    {
      id: 'fb-1',
      category: 'other',
      content: '首次引导页的权限说明很清楚，不会一上来就弹窗索要权限，体验不错。',
      createdAt: '2026-09-27 08:40',
      reply: {
        author: '心沐官方团队',
        content: '感谢支持！心沐始终坚持按需说明权限用途，保障您的使用体验与隐私安全。',
        repliedAt: '2026-09-27 17:20',
      },
    },
  ];
}

/** 格式化当前本地时间为 YYYY-MM-DD HH:mm，用于新提交的演示反馈。 */
function formatNowTimestamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

/** 语言设置选项，当前仅提供简体中文。 */
export const LANGUAGE_OPTIONS = [
  { value: 'zh-CN', label: '简体中文' },
];

/** 应用权限展示清单，状态仅用于设计演示，不调用系统权限接口。 */
export const PERMISSION_ITEMS = [
  {
    key: 'camera',
    label: '摄像头',
    desc: '用于面部与指尖健康检测采集',
    status: 'granted',
    icon: 'camera',
    tone: 'teal',
  },
  {
    key: 'sensor',
    label: '传感器',
    desc: '用于血压检测中的心震与姿态采集',
    status: 'granted',
    icon: 'sensor',
    tone: 'mint',
  },
  {
    key: 'notification',
    label: '通知',
    desc: '用于测量提醒与无扰检测状态提示',
    status: 'granted',
    icon: 'bell',
    tone: 'teal',
  },
  {
    key: 'background',
    label: '后台运行',
    desc: '用于无扰心率检测在后台保持运行',
    status: 'off',
    icon: 'background',
    tone: 'neutral',
  },
];

const PERMISSION_STATUS_META = {
  granted: { label: '已授权', className: 'is-granted' },
  enabled: { label: '已开启', className: 'is-granted' },
  undetermined: { label: '未授权', className: 'is-undetermined' },
  off: { label: '未开启', className: 'is-undetermined' },
  denied: { label: '已拒绝', className: 'is-denied' },
};

/** 线性图标集合，统一 24px 视图与 1.8 线宽。 */
function subpageIcon(name) {
  const paths = {
    camera: '<path d="M4 8h3l1.5-2h7L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="14" r="3"/>',
    sensor: '<path d="M2 12h3l2.5-6 4 12 3-8 2 2H22"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    background: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    tag: '<path d="M12 3H5a2 2 0 0 0-2 2v7l8.6 8.6a2 2 0 0 0 2.8 0l5.2-5.2a2 2 0 0 0 0-2.8Z"/><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>',
    doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    shield: '<path d="M12 3 4 7v5c0 5 8 9 8 9s8-4 8-9V7Z"/><path d="m9 12 2 2 4-4"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/><path d="M8 9h8M8 13h5"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".8" fill="currentColor" stroke="none"/>',
  };
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.info}</svg>`;
}

/** 构造「我的」二级子页共用的手机页面壳，沿用个人资料页顶栏与平铺背景。 */
function buildAccountSubpageShell({ title, backAction, backLabel, rootId }) {
  return `
<div class="phone profile-page profile-edit-page">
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
<header class="guide-topbar profile-topbar">
<button type="button" class="guide-back" data-action="${backAction}" aria-label="${escapeHtml(backLabel)}">
<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
</button>
<h1>${escapeHtml(title)}</h1>
<span aria-hidden="true"></span>
</header>
<main class="content profile-main" id="${rootId}"></main>
</div>
`;
}

export const permissionSettingsPage = buildAccountSubpageShell({
  title: '权限设置',
  backAction: 'account-route',
  backLabel: '返回我的',
  rootId: 'permission-settings-root',
});

export const feedbackPage = buildAccountSubpageShell({
  title: '意见反馈',
  backAction: 'account-route',
  backLabel: '返回我的',
  rootId: 'feedback-root',
});

export const aboutPage = buildAccountSubpageShell({
  title: '关于',
  backAction: 'account-route',
  backLabel: '返回我的',
  rootId: 'about-root',
});

export const aboutTermsPage = buildAccountSubpageShell({
  title: '用户协议',
  backAction: 'about-route',
  backLabel: '返回关于',
  rootId: 'about-terms-root',
});

export const aboutPrivacyPage = buildAccountSubpageShell({
  title: '隐私政策',
  backAction: 'about-route',
  backLabel: '返回关于',
  rootId: 'about-privacy-root',
});

/** 根据语言代码获取展示名称。 */
export function languageLabel(code = 'zh-CN') {
  return (LANGUAGE_OPTIONS.find((item) => item.value === code) || LANGUAGE_OPTIONS[0]).label;
}

/** 打开底部滚轮滑动语言选择 Sheet。 */
export function openLanguagePickerSheet({ currentLanguage = 'zh-CN', onLanguageChange, openSheet, closeSheet, toast }) {
  let dispose;
  const sheetContent = document.querySelector('#sheet-content');
  openSheet('选择语言', '<div data-wheel-picker></div>', {
    layout: 'wheel',
    onClose: () => dispose?.(),
  });
  dispose = mountWheelPicker(sheetContent.querySelector('[data-wheel-picker]'), {
    title: '选择语言',
    columns: [
      {
        key: 'language',
        label: '应用语言',
        value: currentLanguage,
        options: LANGUAGE_OPTIONS,
      },
    ],
    onCancel: closeSheet,
    onConfirm: ({ language: nextLanguage }) => {
      const changed = nextLanguage !== currentLanguage;
      onLanguageChange?.(nextLanguage);
      closeSheet();
      if (changed) toast(`已切换为${languageLabel(nextLanguage)}`, 'success', { showLabel: false });
    },
  });
}

/** 挂载「权限设置」页：展示四项应用权限状态，并为未开启的后台运行提供直达开启与系统设置入口。 */
export function mountPermissionSettings(root, { openSheet, getBackgroundEnabled }) {
  const container = root.querySelector('#permission-settings-root');

  /** 根据当前后台运行白名单状态解析单项状态键。 */
  function resolveItemStatus(item) {
    if (item.key === 'background') return getBackgroundEnabled?.() ? 'enabled' : 'off';
    return item.status;
  }

  /** 渲染四项权限列表。 */
  function render() {
    container.innerHTML = `<div class="account-subpage">
    <div class="profile-flat-group">
      <h2 class="profile-flat-title" id="settings-permissions-heading">权限管理</h2>
      <section class="profile-flat-section settings-list-section" aria-labelledby="settings-permissions-heading">
        ${PERMISSION_ITEMS.map((item) => {
      const statusMeta = PERMISSION_STATUS_META[resolveItemStatus(item)] || PERMISSION_STATUS_META.undetermined;
      return `<button type="button" class="settings-action-row is-permission" data-permission-key="${item.key}" aria-haspopup="dialog">
          <span class="profile-item-icon is-${item.tone}" aria-hidden="true">${subpageIcon(item.icon)}</span>
          <span class="settings-row-copy">
            <span class="settings-row-title">${escapeHtml(item.label)}</span>
            <span class="settings-row-desc">${escapeHtml(item.desc)}</span>
          </span>
          <span class="permission-status-badge ${statusMeta.className}">${escapeHtml(statusMeta.label)}</span>
          ${icon('chevron')}
        </button>`;
    }).join('')}
      </section>
    </div>
    <p class="settings-footnote">如需变更系统权限，请前往系统应用设置中调整。</p>
  </div>`;
  }

  /** 查看单项权限状态详情，后台运行未开启时提供「立即开启」与「前往系统设置」两按钮。 */
  function openPermissionDetail(key) {
    const item = PERMISSION_ITEMS.find((entry) => entry.key === key);
    if (!item) return;
    const statusKey = resolveItemStatus(item);
    const statusMeta = PERMISSION_STATUS_META[statusKey] || PERMISSION_STATUS_META.undetermined;
    if (key === 'background') {
      const hint = '当前状态反映系统「忽略电池优化」设置，用于减少无扰心率检测后台中断；部分手机另需在应用设置中手动开启厂商后台活动开关。';
      const actions = statusKey === 'off'
        ? '<button type="button" class="cta" data-action="enable-background-permission">立即开启</button><button type="button" class="sheet-secondary" data-action="open-system-settings-notice">前往系统设置</button>'
        : '<button type="button" class="cta" data-action="open-system-settings-notice">前往系统设置</button><button type="button" class="sheet-secondary" data-action="close-sheet">关闭</button>';
      openSheet(`${item.label}权限`, `
      <p>当前状态：<strong>${escapeHtml(statusMeta.label)}</strong></p>
      <p>${escapeHtml(hint)}</p>
      ${actions}
    `);
      return;
    }
    openSheet(`${item.label}权限`, `
      <p>当前状态：<strong>${escapeHtml(statusMeta.label)}</strong></p>
      <p>${escapeHtml(item.desc)}。可在系统应用设置中随时开启或撤回授权。</p>
      <button type="button" class="cta" data-action="open-system-settings-notice">前往系统设置</button>
      <button type="button" class="sheet-secondary" data-action="close-sheet">关闭</button>
    `);
  }

  function onClick(event) {
    const permButton = event.target.closest('[data-permission-key]');
    if (permButton && container.contains(permButton)) {
      openPermissionDetail(permButton.dataset.permissionKey);
    }
  }

  function onSync() {
    render();
  }

  render();
  container.addEventListener('click', onClick);
  root.addEventListener('permission-settings-sync', onSync);
  return () => {
    container.removeEventListener('click', onClick);
    root.removeEventListener('permission-settings-sync', onSync);
  };
}

/** 挂载「意见反馈」页：顶部提供默认收起的评论回复式历史反馈，下方提供反馈类型、联系邮箱与 500 字表单。 */
export function mountFeedbackPage(root, { draft, history, onDraftChange, onSubmitSuccess, toast }) {
  const container = root.querySelector('#feedback-root');
  let selectedCategory = normalizeFeedbackCategory(draft?.category);
  const initialContact = draft?.contact ?? '';
  const initialContent = draft?.content ?? '';
  let items = Array.isArray(history) ? history.slice() : initialFeedbackHistory();
  let visibleCount = Math.min(FEEDBACK_PAGE_SIZE, items.length);
  let historyExpanded = false;
  let loadingMore = false;
  let loadTimer = null;

  container.innerHTML = `<div class="account-subpage feedback-page">
    <div class="profile-flat-group feedback-history-group">
      <section class="profile-flat-section feedback-history-section" aria-labelledby="feedback-history-heading">
        <button
          type="button"
          class="feedback-history-toggle"
          data-feedback-action="toggle-history"
          aria-expanded="false"
          aria-controls="feedback-history-panel"
        >
          <span class="profile-item-icon is-teal" aria-hidden="true">${subpageIcon('message')}</span>
          <span class="feedback-history-toggle-copy">
            <span class="settings-row-title" id="feedback-history-heading">历史反馈</span>
            <span class="feedback-history-count" data-feedback-history-count></span>
          </span>
          <span class="feedback-history-toggle-state">
            <span data-feedback-toggle-label>展开</span>
            <span class="feedback-history-chevron" aria-hidden="true">${subpageIcon('chevronDown')}</span>
          </span>
        </button>
        <div class="feedback-history-panel" id="feedback-history-panel" data-feedback-panel hidden>
          <div class="feedback-history-scroll" data-feedback-scroll tabindex="0" aria-label="历史反馈与回复列表"></div>
        </div>
      </section>
    </div>

    <form class="feedback-form" data-form="feedback-page" novalidate>
      <div class="profile-flat-group">
        <div class="feedback-section-head">
          <span class="profile-flat-title" id="feedback-category-heading">反馈类型</span>
        </div>
        <section class="profile-flat-section feedback-field-section" aria-labelledby="feedback-category-heading">
          <div class="feedback-category-grid" role="radiogroup" aria-labelledby="feedback-category-heading">
            ${FEEDBACK_CATEGORIES.map((item) => {
    const selected = item.value === selectedCategory;
    return `<button
              type="button"
              class="feedback-category-option${selected ? ' is-selected' : ''}"
              data-feedback-category="${item.value}"
              role="radio"
              aria-checked="${selected}"
            >${escapeHtml(item.label)}</button>`;
  }).join('')}
          </div>
        </section>
      </div>

      <div class="profile-flat-group">
        <div class="feedback-section-head">
          <label class="profile-flat-title" for="feedback-contact">联系邮箱</label>
          <span class="feedback-email-tip" data-feedback-email-tip role="alert"></span>
        </div>
        <section class="profile-flat-section feedback-field-section">
          <input
            id="feedback-contact"
            name="contact"
            type="email"
            class="feedback-input"
            value="${escapeHtml(initialContact)}"
            maxlength="120"
            autocomplete="email"
            placeholder="请输入您的邮箱（选填）"
          >
        </section>
      </div>

      <div class="profile-flat-group">
        <div class="feedback-section-head">
          <label class="profile-flat-title" for="feedback-content">反馈内容</label>
        </div>
        <section class="profile-flat-section feedback-field-section">
          <div class="feedback-textarea-wrap">
            <textarea
              id="feedback-content"
              name="content"
              class="feedback-textarea"
              maxlength="${MAX_FEEDBACK_LENGTH}"
              placeholder="请输入您的反馈内容（必填，最多500字）"
            >${escapeHtml(initialContent)}</textarea>
            <span class="feedback-counter" data-feedback-counter>${initialContent.length}/${MAX_FEEDBACK_LENGTH}</span>
          </div>
        </section>
      </div>

      <div class="profile-footer profile-edit-footer feedback-footer">
        <button type="submit" class="cta profile-save">提交</button>
      </div>
    </form>
  </div>`;

  const historyToggle = container.querySelector('[data-feedback-action="toggle-history"]');
  const historyToggleLabel = container.querySelector('[data-feedback-toggle-label]');
  const historyPanel = container.querySelector('[data-feedback-panel]');
  const historyScroll = container.querySelector('[data-feedback-scroll]');
  const historyCount = container.querySelector('[data-feedback-history-count]');
  const form = container.querySelector('form[data-form="feedback-page"]');
  const categoryButtons = [...form.querySelectorAll('[data-feedback-category]')];
  const emailInput = form.querySelector('#feedback-contact');
  const emailTip = form.querySelector('[data-feedback-email-tip]');
  const contentInput = form.querySelector('#feedback-content');
  const counter = form.querySelector('[data-feedback-counter]');

  /** 同步反馈类型三选一按钮的视觉与无障碍选中态。 */
  function syncCategorySelection() {
    for (const button of categoryButtons) {
      const selected = button.dataset.feedbackCategory === selectedCategory;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-checked', String(selected));
    }
  }

  /** 同步历史反馈区域的展开／收起状态与图标指示。 */
  function syncHistoryExpanded() {
    historyToggle.setAttribute('aria-expanded', String(historyExpanded));
    historyToggleLabel.textContent = historyExpanded ? '收起' : '展开';
    historyPanel.hidden = !historyExpanded;
    if (!historyExpanded && loadingMore) {
      clearTimeout(loadTimer);
      loadTimer = null;
      loadingMore = false;
      renderHistory();
    }
  }

  /** 渲染顶部评论回复式历史反馈列表与底部加载提示。 */
  function renderHistory() {
    historyCount.textContent = items.length ? `共 ${items.length} 条` : '暂无记录';
    if (!items.length) {
      historyScroll.innerHTML = '<div class="feedback-history-empty">暂无历史反馈记录</div>';
      return;
    }
    const visibleItems = items.slice(0, visibleCount);
    const remaining = items.length - visibleItems.length;
    const footerHtml = loadingMore
      ? `<div class="feedback-history-status is-loading" role="status">${loadingIcon({ className: 'feedback-load-spinner' })}<span>正在加载更多…</span></div>`
      : remaining > 0
        ? `<button type="button" class="feedback-load-more" data-feedback-action="load-more">上滑加载更多（还有 ${remaining} 条）</button>`
        : '<div class="feedback-history-status">已显示全部反馈记录</div>';

    historyScroll.innerHTML = `<ul class="feedback-thread-list">${visibleItems.map((item) => {
      const hasReply = Boolean(item.reply && item.reply.content);
      return `<li class="feedback-thread">
        <div class="feedback-comment-head">
          <span class="feedback-comment-author">
            <span class="feedback-user-badge" aria-hidden="true">我</span>
            <time class="feedback-comment-time">${escapeHtml(item.createdAt)}</time>
          </span>
          <span class="feedback-status-pill ${hasReply ? 'is-replied' : 'is-pending'}">${hasReply ? '已回复' : '待回复'}</span>
        </div>
        <p class="feedback-comment-body">${escapeHtml(item.content)}</p>
        ${hasReply ? `<div class="feedback-reply-box" aria-label="官方回复">
          <div class="feedback-reply-head">
            <span class="feedback-reply-author">${escapeHtml(item.reply.author || '心沐官方团队')}</span>
            <time class="feedback-reply-time">${escapeHtml(item.reply.repliedAt)}</time>
          </div>
          <p class="feedback-reply-body">${escapeHtml(item.reply.content)}</p>
        </div>` : ''}
      </li>`;
    }).join('')}</ul>${footerHtml}`;
  }

  /** 分批追加更早的历史反馈，模拟上滑触底分页加载。 */
  function triggerLoadMore() {
    if (!historyExpanded || loadingMore || visibleCount >= items.length) return;
    loadingMore = true;
    renderHistory();
    loadTimer = setTimeout(() => {
      loadTimer = null;
      loadingMore = false;
      visibleCount = Math.min(items.length, visibleCount + FEEDBACK_PAGE_SIZE);
      renderHistory();
    }, 420);
  }

  /** 上滑接近列表底部时自动加载更多更早反馈。 */
  function onHistoryScroll() {
    if (!historyExpanded || loadingMore || visibleCount >= items.length) return;
    if (historyScroll.scrollTop > 0 && historyScroll.scrollTop + historyScroll.clientHeight >= historyScroll.scrollHeight - 24) {
      triggerLoadMore();
    }
  }

  function onHistorySectionClick(event) {
    const action = event.target.closest('[data-feedback-action]')?.dataset.feedbackAction;
    if (!action) return;
    if (action === 'toggle-history') {
      historyExpanded = !historyExpanded;
      syncHistoryExpanded();
      return;
    }
    if (action === 'load-more') {
      triggerLoadMore();
    }
  }

  /** 校验可选邮箱格式并同步行内提示。 */
  function validateEmail() {
    const contact = emailInput.value.trim();
    const invalid = contact !== '' && !EMAIL_PATTERN.test(contact);
    emailTip.textContent = invalid ? '*请输入有效的邮箱地址' : '';
    emailInput.setAttribute('aria-invalid', String(invalid));
    return !invalid;
  }

  /** 同步草稿、字数与校验提示。 */
  function syncDraft() {
    counter.textContent = `${contentInput.value.length}/${MAX_FEEDBACK_LENGTH}`;
    onDraftChange?.({
      category: selectedCategory,
      contact: emailInput.value,
      content: contentInput.value,
    });
  }

  function onFormClick(event) {
    const categoryButton = event.target.closest('[data-feedback-category]');
    if (!categoryButton || !form.contains(categoryButton)) return;
    selectedCategory = normalizeFeedbackCategory(categoryButton.dataset.feedbackCategory);
    syncCategorySelection();
    syncDraft();
  }

  function onInput(event) {
    if (event.target === emailInput) validateEmail();
    syncDraft();
  }

  function onSubmit(event) {
    event.preventDefault();
    const emailValid = validateEmail();
    if (!emailValid) {
      emailInput.focus();
      toast('请检查邮箱格式', 'error', { showLabel: false });
      return;
    }
    const content = contentInput.value.trim();
    if (!content) {
      contentInput.focus();
      toast('请输入反馈内容', 'error', { showLabel: false });
      return;
    }
    const newItem = {
      id: `fb-${Date.now()}`,
      category: selectedCategory,
      content,
      createdAt: formatNowTimestamp(),
      reply: null,
    };
    items = [newItem, ...items];
    visibleCount = Math.min(items.length, Math.max(FEEDBACK_PAGE_SIZE, visibleCount));
    renderHistory();
    if (historyExpanded) historyScroll.scrollTop = 0;

    selectedCategory = DEFAULT_FEEDBACK_CATEGORY;
    syncCategorySelection();
    emailInput.value = '';
    contentInput.value = '';
    emailTip.textContent = '';
    emailInput.setAttribute('aria-invalid', 'false');
    syncDraft();
    onSubmitSuccess?.(newItem);
    toast('提交成功，感谢您的反馈', 'success', { showLabel: false });
  }

  const historySection = container.querySelector('.feedback-history-section');
  renderHistory();
  syncHistoryExpanded();
  syncCategorySelection();
  validateEmail();
  historyScroll.addEventListener('scroll', onHistoryScroll, { passive: true });
  historySection.addEventListener('click', onHistorySectionClick);
  form.addEventListener('click', onFormClick);
  form.addEventListener('input', onInput);
  form.addEventListener('submit', onSubmit);
  return () => {
    clearTimeout(loadTimer);
    historyScroll.removeEventListener('scroll', onHistoryScroll);
    historySection.removeEventListener('click', onHistorySectionClick);
    form.removeEventListener('click', onFormClick);
    form.removeEventListener('input', onInput);
    form.removeEventListener('submit', onSubmit);
  };
}

/** 挂载「关于」页：品牌头、客户端版本、检查更新、官方邮箱、用户协议与隐私政策。 */
export function mountAboutPage(root, { onCheckUpdate, toast }) {
  const container = root.querySelector('#about-root');

  container.innerHTML = `<div class="account-subpage about-page">
    <section class="about-hero" aria-label="客户端信息">
      <img class="about-logo" src="/brand-assets/xinmu-logo.svg" width="68" height="68" alt="">
      <h2 class="about-brand-name">心沐</h2>
      <span class="about-version-pill">版本 ${APP_CLIENT_VERSION}</span>
      <p class="about-slogan">关心每一次心动。</p>
    </section>

    <div class="profile-flat-group">
      <h2 class="profile-flat-title" id="about-app-heading">版本与联系</h2>
      <section class="profile-flat-section settings-list-section" aria-labelledby="about-app-heading">
        <div class="settings-static-row">
          <span class="profile-item-icon is-teal" aria-hidden="true">${subpageIcon('tag')}</span>
          <span class="settings-row-copy">
            <span class="settings-row-title">当前版本</span>
          </span>
          <span class="settings-row-value">v${APP_CLIENT_VERSION}</span>
        </div>
        <button type="button" class="settings-action-row" data-about-action="check-update">
          <span class="profile-item-icon is-mint" aria-hidden="true">${subpageIcon('refresh')}</span>
          <span class="settings-row-copy">
            <span class="settings-row-title">检查更新</span>
          </span>
          <span class="about-update-pill"><span class="about-update-dot" aria-hidden="true"></span>发现新版本</span>
          ${icon('chevron')}
        </button>
        <button type="button" class="settings-action-row" data-about-action="copy-email" aria-label="复制官方联系邮箱 ${OFFICIAL_EMAIL}">
          <span class="profile-item-icon is-blue" aria-hidden="true">${subpageIcon('mail')}</span>
          <span class="settings-row-copy">
            <span class="settings-row-title">官方联系邮箱</span>
          </span>
          <span class="settings-row-value about-email-value">${OFFICIAL_EMAIL}</span>
          <span class="about-copy-icon" aria-hidden="true">${subpageIcon('copy')}</span>
        </button>
      </section>
    </div>

    <div class="profile-flat-group">
      <h2 class="profile-flat-title" id="about-legal-heading">协议与条款</h2>
      <section class="profile-flat-section settings-list-section" aria-labelledby="about-legal-heading">
        <button type="button" class="settings-action-row" data-action="about-terms-route">
          <span class="profile-item-icon is-teal" aria-hidden="true">${subpageIcon('doc')}</span>
          <span class="settings-row-copy">
            <span class="settings-row-title">用户协议</span>
          </span>
          ${icon('chevron')}
        </button>
        <button type="button" class="settings-action-row" data-action="about-privacy-route">
          <span class="profile-item-icon is-neutral" aria-hidden="true">${subpageIcon('shield')}</span>
          <span class="settings-row-copy">
            <span class="settings-row-title">隐私政策</span>
          </span>
          ${icon('chevron')}
        </button>
      </section>
    </div>

    <footer class="about-footer">
      <p>心沐官方团队</p>
      <p>本应用结果仅供日常健康管理参考，不能替代专业医疗诊断。</p>
      <p class="about-copyright">© 2026 心沐官方团队 保留所有权利</p>
    </footer>
  </div>`;

  function onClick(event) {
    const action = event.target.closest('[data-about-action]')?.dataset.aboutAction;
    if (!action) return;
    if (action === 'check-update') {
      onCheckUpdate?.();
      return;
    }
    if (action === 'copy-email') {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(OFFICIAL_EMAIL).catch(() => {});
      }
      toast('已复制官方联系邮箱', 'success', { showLabel: false });
    }
  }

  container.addEventListener('click', onClick);
  return () => {
    container.removeEventListener('click', onClick);
  };
}

/** 渲染法律条款阅读页正文，沿用旧项目用户服务协议与隐私政策章节结构。 */
function renderLegalDocument(container, { badge, title, updatedAt, notice, sections }) {
  container.innerHTML = `<article class="account-subpage legal-doc">
    <section class="legal-doc-hero">
      <span class="legal-doc-badge">${escapeHtml(badge)}</span>
      <h2>${escapeHtml(title)}</h2>
      <p class="legal-doc-meta">生效日期：${escapeHtml(updatedAt)}</p>
    </section>

    <div class="profile-accuracy-tip legal-doc-notice" role="note">
      ${subpageIcon('info')}
      <span>${escapeHtml(notice)}</span>
    </div>

    ${sections.map((section, index) => `<div class="profile-flat-group">
      <h3 class="profile-flat-title">${escapeHtml(`${section.num}、${section.title}`)}</h3>
      <section class="profile-flat-section legal-doc-section" aria-label="${escapeHtml(section.title)}">
        ${section.items.map((item) => `<div class="legal-doc-item">
          ${item.label ? `<h4>${escapeHtml(item.label)}</h4>` : ''}
          <p>${escapeHtml(item.body)}</p>
        </div>`).join('')}
      </section>
    </div>`).join('')}

    <footer class="about-footer legal-doc-footer">
      <p>如有疑问，请联系官方邮箱：${OFFICIAL_EMAIL}</p>
      <p class="about-copyright">© 2026 心沐官方团队</p>
    </footer>
  </article>`;
}

/** 挂载「用户协议」阅读页（参考旧项目 terms.html 条款）。 */
export function mountAboutTermsPage(root) {
  renderLegalDocument(root.querySelector('#about-terms-root'), {
    badge: '服务条款',
    title: '心沐用户协议',
    updatedAt: '2026年04月16日',
    notice: '使用心沐服务即代表您已阅读并同意以下条款。本应用健康分析结果仅供参考，不构成医学诊断或治疗建议。',
    sections: [
      {
        num: '一',
        title: '服务内容',
        items: [
          {
            label: '工具定位',
            body: '心沐是为用户提供日常健康数据检测与趋势管理的工具，通过访问设备摄像头及惯性传感器等信息，提供血压估计、心率、呼吸率、血氧及健康趋势管理服务。',
          },
          {
            label: '非医疗声明',
            body: '本应用提供的健康数据分析结果和建议仅供日常健康管理参考，不构成医疗诊断或治疗依据。如有身体不适，请及时咨询专业医疗人员。',
          },
          {
            label: '自愿原则',
            body: '本服务基于用户的自愿使用行为提供。您应根据自身实际情况，在遵循医嘱的前提下合理使用相关功能。',
          },
        ],
      },
      {
        num: '二',
        title: '用户信息与权限说明',
        items: [
          {
            label: '合规承诺',
            body: '我们将严格遵守《隐私政策》规定，在必要范围内合法收集、存储和保护您的个人信息。',
          },
          {
            label: '权限授权',
            body: '为实现核心检测与无扰提醒功能，您可在需要时按需授权访问摄像头、传感器、通知及后台运行权限，未开启不影响浏览基础界面。',
          },
          {
            label: '撤回授权',
            body: '您可随时在系统设置中撤回相关权限授权；撤回后对应依赖该权限的采集或上传功能将停止使用。',
          },
        ],
      },
      {
        num: '三',
        title: '账号管理',
        items: [
          {
            label: '保管义务',
            body: '您应妥善保管账号与登录密码，并对该账号下的操作行为负责；如发现异常请及时修改密码或联系我们。',
          },
          {
            label: '账号注销',
            body: '如需注销账号或删除健康记录，可发送申请至官方联系邮箱，我们将在核验后依法完成处理。',
          },
        ],
      },
      {
        num: '四',
        title: '责任与免责声明',
        items: [
          {
            label: '免责条款',
            body: '本服务不应作为临床医疗决策依据，因自行依据估算结果进行诊断或治疗产生的后果由用户自行承担；因不可抗力、网络或设备故障导致的服务中断，我们将尽力配合恢复。',
          },
          {
            label: '法律适用',
            body: '本协议的订立、执行与争议解决适用中华人民共和国法律。',
          },
        ],
      },
    ],
  });
}

/** 挂载「隐私政策」阅读页（参考旧项目 privacy.html 条款）。 */
export function mountAboutPrivacyPage(root) {
  renderLegalDocument(root.querySelector('#about-privacy-root'), {
    badge: '隐私保护',
    title: '心沐隐私政策',
    updatedAt: '2026年04月16日',
    notice: '心沐深知个人信息对您的重要性。本政策说明我们在提供健康检测与管理服务过程中，如何收集、使用、存储及保护您的个人信息。',
    sections: [
      {
        num: '一',
        title: '我们如何收集和使用信息',
        items: [
          {
            label: '摄像头',
            body: '用于面部与指尖脉搏波等生理光学信号采集，仅在您主动开启检测或明确授权相关功能时使用。',
          },
          {
            label: '传感器数据',
            body: '调用加速度计、陀螺仪等设备传感器，用于血压贴胸检测中的心震信号采集与动作稳定性分析。',
          },
          {
            label: '头像图片选择',
            body: '仅在您主动选择自定义头像时通过系统图片选择器访问所选图片，不主动扫描或读取相册内其他文件。',
          },
        ],
      },
      {
        num: '二',
        title: '信息的存储与安全',
        items: [
          {
            label: '存储期限',
            body: '除法律法规另有规定外，我们仅在实现服务目的所必需的最短时间内保存您的个人资料与健康记录。',
          },
          {
            label: '安全措施',
            body: '我们采用加密传输与访问隔离等符合行业标准的技术手段保护您的数据，防止未经授权的访问、泄露或篡改。',
          },
        ],
      },
      {
        num: '三',
        title: '信息的共享、转让与披露',
        items: [
          {
            label: '不主动共享',
            body: '我们不会向任何第三方出售、共享或转让您的个人健康数据，也不会将其用于商业广告用途。',
          },
          {
            label: '不公开披露',
            body: '除非获得您的单独同意或根据法律法规及监管机关强制性要求，我们不会公开披露您的个人信息。',
          },
        ],
      },
      {
        num: '四',
        title: '您的权利与控制',
        items: [
          {
            label: '撤回授权与查阅更正',
            body: '您可随时在「我的 → 个人资料」查阅或更正基础健康资料，或在系统设置中撤回任意权限授权。',
          },
          {
            label: '账号注销与联系我们',
            body: `如需申请注销账号或咨询隐私相关问题，请发送邮件至 ${OFFICIAL_EMAIL}，我们将在 3–7 个工作日内核查并处理。`,
          },
        ],
      },
      {
        num: '五',
        title: '未成年人保护',
        items: [
          {
            body: '本应用主要面向成人日常健康管理使用。如您为未成年人，请在监护人陪同下阅读本政策并在征得同意后使用。',
          },
        ],
      },
    ],
  });
}
