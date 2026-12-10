/** 驱动离线交互演示；不请求后端，不调用设备权限，不保存密码。 */
import { pages } from './pages.js';
import { dates, records, routes } from './data.js';
import { formatRecordFullTime, mountHistoryPanel, mountMetricPicker, recordTargetRoute, initialHistory, periodRange, rangeLabel } from './history.js';
import { buildEntryResultOverride, entryTargetRoute, findHistoryRecordEntry, initialHistoryRecords, renderHistoryRecordsView } from './history-records.js';
import { mountHistoryDatePicker } from './history-date-picker.js';
import { mountSelectionSheet } from './selection-sheet.js';
import { escapeHtml, icon, loadingIcon } from './ui.js';
import {
  initialProfile,
  mountProfileOverview,
  mountProfileAccountEdit,
  mountProfileHealthEdit,
  renderAvatarGraphic,
  avatarTone,
  createProfilePatch,
  applyProfilePatch,
  getHealthProfileCompleteness,
  renderHealthGuideBanner,
  renderHealthGuideDialogBody,
  renderMeasurementGateDialogBody,
  validateRequiredHealthForm,
} from './profile.js';
import { mountPermissionSettings, openLanguagePickerSheet, languageLabel, initialFeedbackHistory, mountFeedbackPage, mountAboutPage, mountAboutTermsPage, mountAboutPrivacyPage } from './account-pages.js';
import { mountFaceMeasurement } from './face-measurement.js';
import { mountContactMeasurement } from './contact-measurement.js';
import { mountFingertipResults, fingertipResultsForState } from './fingertip-results.js';
import { mountBloodPressureResults, bloodPressureResultsForState } from './blood-pressure-results.js';
import { applyDataState } from './data-states.js';
import { statePreviews, statePreviewRoute, statePreviewChildren } from './state-previews.js';
import { updatePreviews, updateNavigationNode, mountUpdatePreview } from './update-preview.js';
import { legalPreviewViews, renderLegalConsentDialog, renderAuthLegalConfirmDialog } from './legal-consent.js';

const app = document.querySelector('#app');
const sheet = document.querySelector('#sheet');
const sheetOverlay = document.querySelector('#sheet-overlay');
const sheetContent = document.querySelector('#sheet-content');
const toastElement = document.querySelector('#toast');
const toastOverlay = document.querySelector('#toast-overlay');
const homeRefreshControl = document.querySelector('[data-home-refresh]');
/** Toast 关闭后恢复被蒙版隔离前的焦点，不抢占预览侧栏中的新焦点。 */
let toastReturnFocus;
let toastTimer;
let toastOverlayAnimation;
let toastCardAnimation;
let toastIconAnimation;
let toastClosing = false;
let toastGeneration = 0;
let activeRoute = '';
let lastRenderedRoute = '';
let suppressNextRouteTransition = false;
let routeTransitionGhost = null;
let routeTransitionAnimations = [];
let lastRenderedDataState = '';
let lastFocus;
let sheetAnimation;
let sheetSlideAnimation;
let sheetClosing = false;
let sheetGeneration = 0;
let sheetOnClose;
let registeredNames = new Set();
let pendingAuthAction;
/** 知情说明与本地启停共用锁；稳定偏好只在等待完成后提交。 */
let passiveConfirmation;
let pendingPassiveAction;
let measurementReturnRoute = 'functions';
/** 当前说明页的测量目标；直接预览说明页时为空。 */
let measurementTarget = null;
/** 测量页切换时释放绘图和本地事件。 */
let disposeMeasurement;
/** 历史页持有独立图表实例，筛选复用、离页释放。 */
let historyPanel;
/** 趋势页与历史记录页共用的顶部指标连续轨道动效实例，离页释放。 */
let metricPicker;
/** 从历史记录跳转至详细结果页时保留选中记录及返回路由，离页即清除。 */
let historyResultContext = null;
/** 状态预览独立于样例数据，离页撤销局部展示及模拟重试。 */
let activePreview;
let disposeDataState;
let previewRetryTimer;
let pendingPreviewRetry;
/** 个人资料独立页持有滚轮与日历事件，离页释放。 */
let disposeProfile;
/** 健康资料编辑页的来源与待续接意图；离开编辑页或重置时清空。 */
let profileHealthFlow = null;
/** 检测前资料拦截弹窗持有的待续接目标；关闭弹窗时清空。 */
let pendingGateContext = null;
/** 路由切换完成后需立刻打开的弹层或后续动作（如续接无扰开启说明）。 */
let pendingPostNavigateAction = null;
/** 权限设置、意见反馈与关于页持有局部交互，离页释放。 */
let disposeAccountSubpage;
/** 关于页检查更新短暂加载计时，离页取消。 */
let checkUpdateTimer;
/** 更新下载可在收起后继续演示，切页时释放独立计时与事件。 */
let disposeUpdatePreview;
/** 仅浏览模式下被协议弹窗拦截的待续接动作；关闭或切页时清空。 */
let pendingLegalAction = null;
/** 从协议弹窗或登录／注册页进入协议阅读页时的返回上下文。 */
let legalReturnContext = null;
/** 登录／注册页跳去阅读协议时临时保留的表单草稿。 */
let pendingAuthDraft = null;
/** 历史菜单及相邻指标入口共用同一组可见名称。 */
const historyMetricOptions = ['血压', '心率', '呼吸率', '血氧饱和度', '糖尿病风险'].map((label, index) => ({ value: String(index), label }));

/** 标签页内的演示状态，刷新即清除；没有真实认证含义。 */
const state = {
  user: '',
  pendingUsername: '',
  avatar: 'default',
  /** 裁剪后的自定义头像 data URL；仅当前标签页有效，重置时清空。 */
  customAvatar: null,
  /** 最近一次上传的自定义头像原图 data URL，便于重新进入弹窗时继续微调裁剪。 */
  customAvatarSource: null,
  passwordUpdated: false,
  profile: initialProfile(),
  /** 本轮登录会话是否已展示过健康资料首次完善引导；退出或重置时复位。 */
  loginProfileGuideShown: false,
  /** 是否已同意用户协议与隐私政策；默认已同意以免打断常规预览，选仅浏览后置为 false。 */
  legalAgreed: true,
  /** 登录成功后切至首页时自动弹出一次资料完善引导。 */
  pendingLoginProfileGuide: false,
  /** 功能页无扰心率检测开关；仅当前标签页有效。 */
  passivePreference: false,
  /** 权限页「后台运行（忽略电池优化）」状态；仅当前标签页有效，重置恢复未开启。 */
  backgroundPermissionEnabled: false,
  /** 语言设置偏好；当前仅简体中文。 */
  language: 'zh-CN',
  /** 意见反馈草稿；仅当前标签页有效。 */
  feedbackDraft: { category: 'suggestion', contact: '', content: '' },
  /** 历史意见反馈及单条官方回复演示数据；仅当前标签页有效。 */
  feedbackHistory: initialFeedbackHistory(),
  /** 按测量方式记录说明页跳过偏好；仅当前标签页有效。 */
  skippedMeasurementGuides: new Set(),
  /** 血压贴胸指导独立跳过偏好；仅当前标签页有效，确认后保存。 */
  skippedChestPlacementGuide: false,
  /** 趋势页指标、周期与日期边界；切页保留，刷新清除。 */
  history: initialHistory(),
  /** 独立历史记录页指标、日期区间、页码与返回路由；切页保留，刷新清除。 */
  historyRecords: initialHistoryRecords(),
  /** 仅在检测页与本轮详细结果间保留完成状态，离开该流程即清除。 */
  fingertipCompleted: false,
  /** 血压只在自身检测与报告之间保留完成状态，与指尖轮次隔离。 */
  bloodPressureCompleted: false,
};

/** 状态预览链接直接切换本地演示身份，两个业务页面仍共用同一登录状态。 */
const stateViews = {
  'home-guest': { route: 'home', loggedIn: false },
  'home-logged-in': { route: 'home', loggedIn: true },
  'home-profile-guide': { route: 'home', loggedIn: true, profileOverlay: 'guide', label: '完善引导' },
  'functions-profile-gate': { route: 'functions', loggedIn: true, profileOverlay: 'gate', label: '检测前拦截' },
  'account-guest': { route: 'account', loggedIn: false },
  'account-logged-in': { route: 'account', loggedIn: true },
  profile: { route: 'profile', loggedIn: true },
  'profile-account': { route: 'profile-account', loggedIn: true },
  'profile-health': { route: 'profile-health', loggedIn: true },
  ...statePreviews,
  ...updatePreviews,
  ...legalPreviewViews,
};

/** 将原稿中的整行入口转换为原生按钮，提供键盘和读屏语义。 */
function asButton(element, action, metric) {
  if (!element) return null;
  let button = element;
  if (element.tagName !== 'BUTTON') {
    button = document.createElement('button');
    const isSvg = element instanceof SVGElement;
    button.className = isSvg ? 'profile-access' : element.className;
    button.innerHTML = isSvg ? element.outerHTML : element.innerHTML;
    element.replaceWith(button);
  }
  button.type = 'button';
  button.dataset.action = action;
  if (metric !== undefined) button.dataset.metric = String(metric);
  return button;
}

/** 四种提示状态的名称、示例文案和装饰图形，不表示真实服务结果。 */
const toastStates = {
  success: { label: '成功', message: '示例：演示资料已保存', path: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="m7.5 12 3 3 6-6" stroke="white" stroke-width="2"/>' },
  error: { label: '错误', message: '示例：操作未完成，请重试', path: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="m8.5 8.5 7 7m0-7-7 7" stroke="white" stroke-width="2"/>' },
  loading: { label: '加载中', message: '示例：正在处理中，请稍候…' },
  information: { label: '信息', message: '示例：测量读数仅供健康管理参考', path: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><circle cx="12" cy="7.5" r="1.2" fill="white" stroke="none"/><path d="M12 11v6" stroke="white" stroke-width="2"/>' },
};

document.querySelector('.demo-toast-states').innerHTML = Object.entries(toastStates)
  .map(([status, item]) => `<button type="button" data-action="preview-toast-state" data-status="${status}" aria-label="${status} · ${item.label}" title="${status}">${item.label}</button>`)
  .join('');

/** 显示带蒙版的主题提示；加载不可点外部关闭，替换已有提示时外层在位不闪退并对结果图标轻弹入。 */
function toast(message, status = 'information', { showLabel = true } = {}) {
  clearTimeout(toastTimer);
  const generation = ++toastGeneration;
  const wasVisible = !toastOverlay.hidden && !toastClosing;
  const wasClosing = !toastOverlay.hidden && toastClosing;
  const currentOverlayOpacity = wasClosing ? getComputedStyle(toastOverlay).opacity : '0';
  const currentCardOpacity = wasClosing ? getComputedStyle(toastElement).opacity : '0';
  const presentation = toastStates[status];
  toastElement.dataset.status = status;
  const iconSlot = toastElement.querySelector('.toast-icon');
  iconSlot.innerHTML = status === 'loading' ? loadingIcon() : `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${presentation.path}</svg>`;
  const text = toastElement.querySelector('.toast-message');
  text.setAttribute('role', status === 'error' ? 'alert' : 'status');
  text.setAttribute('aria-live', status === 'error' ? 'assertive' : 'polite');
  text.textContent = showLabel ? `${presentation.label}：${message}` : message;
  if (toastOverlay.hidden) toastReturnFocus = document.activeElement;
  toastOverlay.dataset.dismissOnBackdrop = String(status !== 'loading');
  toastOverlay.style.pointerEvents = '';
  app.inert = true;
  sheet.inert = true;

  if (wasVisible) {
    toastIconAnimation?.cancel();
    if (status !== 'loading') {
      toastIconAnimation = iconSlot.animate(
        [
          { opacity: 0.6, transform: 'scale(0.85)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        { duration: 160, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    }
  } else {
    toastOverlayAnimation?.cancel();
    toastCardAnimation?.cancel();
    toastIconAnimation?.cancel();
    toastClosing = false;
    toastOverlay.hidden = false;
    toastOverlayAnimation = toastOverlay.animate(
      [{ opacity: currentOverlayOpacity }, { opacity: 1 }],
      { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    toastCardAnimation = toastElement.animate(
      [
        { opacity: currentCardOpacity, transform: 'translate(-50%, -50%) scale(0.88)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
      ],
      { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    toastOverlayAnimation.onfinish = () => {
      if (toastGeneration !== generation) return;
      toastOverlayAnimation = undefined;
      toastCardAnimation = undefined;
    };
  }
  if (status !== 'loading') toastTimer = setTimeout(() => closeToast(), status === 'success' ? 1500 : 3500);
}

/** 播放微缩淡出完成后关闭提示并恢复交互；immediate 为 true 时立即收起。 */
function closeToast({ immediate = false } = {}) {
  clearTimeout(toastTimer);
  if (toastOverlay.hidden) return;
  const generation = ++toastGeneration;
  if (immediate) {
    toastOverlayAnimation?.cancel();
    toastCardAnimation?.cancel();
    toastIconAnimation?.cancel();
    toastOverlayAnimation = undefined;
    toastCardAnimation = undefined;
    toastIconAnimation = undefined;
    toastClosing = false;
    toastOverlay.style.pointerEvents = '';
    toastOverlay.hidden = true;
    sheet.inert = false;
    app.inert = sheet.open;
    if (toastReturnFocus?.isConnected && document.activeElement === document.body) toastReturnFocus.focus();
    toastReturnFocus = undefined;
    return;
  }
  if (toastClosing) return;
  const overlayOpacity = getComputedStyle(toastOverlay).opacity;
  const cardOpacity = getComputedStyle(toastElement).opacity;
  toastOverlayAnimation?.cancel();
  toastCardAnimation?.cancel();
  toastClosing = true;
  toastOverlay.style.pointerEvents = 'none';
  toastOverlayAnimation = toastOverlay.animate(
    [{ opacity: overlayOpacity }, { opacity: 0 }],
    { duration: 150, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
  );
  toastCardAnimation = toastElement.animate(
    [
      { opacity: cardOpacity, transform: 'translate(-50%, -50%) scale(1)' },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.92)' },
    ],
    { duration: 150, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
  );
  toastOverlayAnimation.onfinish = () => {
    if (toastGeneration !== generation) return;
    toastOverlay.hidden = true;
    toastOverlay.style.pointerEvents = '';
    toastOverlayAnimation?.cancel();
    toastCardAnimation?.cancel();
    toastIconAnimation?.cancel();
    toastOverlayAnimation = undefined;
    toastCardAnimation = undefined;
    toastIconAnimation = undefined;
    toastClosing = false;
    sheet.inert = false;
    app.inert = sheet.open;
    if (toastReturnFocus?.isConnected && document.activeElement === document.body) toastReturnFocus.focus();
    toastReturnFocus = undefined;
  };
}

/** 恢复操作按钮；切页时取消尚未完成的演示，避免旧计时修改新页面。 */
function cancelAuthAction({ keepToast = false } = {}) {
  if (!pendingAuthAction) return;
  const { timer, button, content } = pendingAuthAction;
  clearTimeout(timer);
  button.innerHTML = content;
  button.disabled = false;
  button.removeAttribute('aria-busy');
  pendingAuthAction = undefined;
  if (!keepToast) closeToast({ immediate: true });
}

/** 按钮与 Toast 同步展示一秒加载，仅模拟本地账户操作的等待反馈。 */
function startAuthAction(button, label, message, complete) {
  if (pendingAuthAction) return;
  const content = button.innerHTML;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.innerHTML = `${loadingIcon({ className: 'button-spinner', foreground: true })}<span>${label}</span>`;
  toast(message, 'loading');
  const timer = setTimeout(() => {
    cancelAuthAction({ keepToast: true });
    complete();
  }, 1000);
  pendingAuthAction = { timer, button, content };
}

/** 两处偏好入口共用首页心形与局部加载图形。 */
function mountPassiveIcons(root) {
  const template = document.createElement('template');
  template.innerHTML = pages.home;
  root.querySelectorAll('.passive-heart-icon').forEach((slot) => {
    slot.append(template.content.querySelector('.heart-halo').cloneNode(true));
    slot.insertAdjacentHTML('beforeend', loadingIcon({ className: 'passive-heart-spinner button-spinner', hidden: true }));
  });
}

/** 等待期间保留最后确认外观；说明弹窗同样锁住两个入口。 */
function syncPassivePreference() {
  const busy = Boolean(passiveConfirmation || pendingPassiveAction);
  [app, sheetContent].forEach((root) => {
    root.querySelectorAll('[data-setting="passivePreference"]').forEach((input) => {
      input.checked = state.passivePreference;
      input.disabled = busy;
      input.setAttribute('aria-busy', String(busy));
      const control = input.closest('.passive-heart-control');
      control.dataset.pending = String(busy);
      control.querySelector('.passive-heart-spinner').toggleAttribute('hidden', !busy);
    });
  });
}

/** 离页、刷新与重置撤销未完成动作，不改变最后已确认的偏好。 */
function cancelPassiveAction() {
  clearTimeout(pendingPassiveAction?.timer);
  pendingPassiveAction = undefined;
  passiveConfirmation = undefined;
  syncPassivePreference();
}

/** 只模拟一秒本地等待，不请求权限、启动采集或生成心率。 */
function startPassiveAction(enabled) {
  if (passiveConfirmation || pendingPassiveAction) return;
  const action = { timer: undefined, route: location.hash };
  pendingPassiveAction = action;
  syncPassivePreference();
  action.timer = setTimeout(() => {
    if (pendingPassiveAction !== action) return;
    if (location.hash !== action.route) return cancelPassiveAction();
    pendingPassiveAction = undefined;
    state.passivePreference = enabled;
    syncPassivePreference();
  }, 1000);
}

/** 打开首次启动或仅浏览模式拦截的协议同意弹窗。 */
function openLegalConsentDialog({ source = 'startup', onAgree = null } = {}) {
  pendingLegalAction = onAgree;
  openSheet('服务协议与隐私保护', renderLegalConsentDialog({ source }), {
    confirmOnly: true,
    layout: 'legal-consent',
  });
}

/** 未同意协议时弹出拦截弹窗，同意后自动续接原动作。 */
function requireLegalConsent(onAgree) {
  if (state.legalAgreed) return onAgree();
  openLegalConsentDialog({ source: 'gate', onAgree });
}

/** 打开登录或注册页未勾选协议时的快捷确认弹窗。 */
function openAuthLegalConfirmDialog(mode = 'login') {
  openSheet('用户协议与隐私政策', renderAuthLegalConfirmDialog(mode));
}

/** 读取当前登录或注册页的表单输入与勾选态，供阅读协议返回时恢复。 */
function captureAuthDraft(mode) {
  const form = app.querySelector(`#form-${mode}`);
  if (!form) return null;
  return {
    mode,
    username: form.querySelector(`#${mode}-username`)?.value ?? '',
    password: form.querySelector(`#${mode}-password`)?.value ?? '',
    confirm: mode === 'register' ? (form.querySelector('#register-confirm')?.value ?? '') : '',
    agreed: Boolean(form.querySelector(`[data-auth-agreement="${mode}"]`)?.checked),
  };
}

/** 打开无扰心率后台运行说明弹窗；精简为两按钮，确认后才进入等待并开启。 */
function openPassiveConfirmation() {
  if (passiveConfirmation || pendingPassiveAction) return;
  const confirmation = {};
  passiveConfirmation = confirmation;
  syncPassivePreference();
  const lead = state.backgroundPermissionEnabled
    ? '已忽略系统电池优化。'
    : '继续开启时将申请忽略电池优化，以减少后台中断。';
  const brandHint = '如需更稳定运行，另可在应用设置的「电池」或「启动管理」中允许后台活动。';
  openSheet('确认后台运行设置', `<p>${lead}</p><p>${brandHint}</p><button type="button" class="cta" data-action="passive-enable-confirm">继续开启</button><button type="button" class="sheet-secondary" data-action="passive-open-settings">打开应用设置</button>`, {
    onClose: () => {
      if (passiveConfirmation !== confirmation) return;
      passiveConfirmation = undefined;
      syncPassivePreference();
    },
  });
}

/** 获取用于引导或拦截弹窗展示的资料：普通模式取真实资料，侧栏预览态在资料已满时回退未完善样例。 */
function profileForOverlay(isPreview = false) {
  if (isPreview && getHealthProfileCompleteness(state.profile).isComplete) return initialProfile();
  return state.profile;
}

/** 打开登录后首次健康资料完善引导弹窗。 */
function openHealthProfileGuideDialog({ isPreview = false } = {}) {
  const sample = profileForOverlay(isPreview);
  openSheet('完善健康资料', renderHealthGuideDialogBody(sample));
}

/** 打开检测前健康资料未完善拦截弹窗，并暂存待续接目标。 */
function openHealthProfileGateDialog(context, { isPreview = false } = {}) {
  const sample = profileForOverlay(isPreview);
  const kind = context?.target?.type === 'passive' ? 'passive' : 'measurement';
  pendingGateContext = context;
  openSheet('请先完善健康资料', renderMeasurementGateDialogBody(sample, { kind }), {
    onClose: () => {
      if (pendingGateContext === context) pendingGateContext = null;
    },
  });
}

/** 采用原生后台活动说明；开启前须先通过协议同意与健康资料完善检查。 */
function requestPassivePreference(input) {
  const enabled = input.checked;
  syncPassivePreference();
  if (passiveConfirmation || pendingPassiveAction || enabled === state.passivePreference) return;
  if (!enabled) return startPassiveAction(false);
  if (!state.legalAgreed) {
    openLegalConsentDialog({
      source: 'gate',
      onAgree: () => {
        if (!getHealthProfileCompleteness(state.profile).isComplete) {
          openHealthProfileGateDialog({
            returnRoute: 'functions',
            target: { type: 'passive' },
          });
          return;
        }
        openPassiveConfirmation();
      },
    });
    return;
  }
  if (!getHealthProfileCompleteness(state.profile).isComplete) {
    openHealthProfileGateDialog({
      returnRoute: 'functions',
      target: { type: 'passive' },
    });
    return;
  }
  openPassiveConfirmation();
}

/** 在手机区域内打开弹层，禁用背景页面；居中弹层执行缩放渐隐进场，底部抽屉保持滑入。 */
function openSheet(title, html, { confirmOnly = false, layout = 'default', onClose } = {}) {
  const generation = ++sheetGeneration;
  if (!sheet.open) lastFocus = document.activeElement;
  sheetOnClose?.();
  sheetOnClose = onClose;
  const openingOpacity = sheet.open ? getComputedStyle(sheetOverlay).opacity : '0';
  sheetAnimation?.cancel();
  sheetSlideAnimation?.cancel();
  sheetClosing = false;
  sheetOverlay.style.pointerEvents = '';
  sheet.dataset.confirmOnly = String(confirmOnly);
  sheet.dataset.layout = layout;
  const closeButton = sheet.querySelector('.sheet-close');
  const isBottomSheet = layout === 'selection' || layout === 'wheel';
  const isCustomHeaderDialog = layout === 'calendar' || layout === 'avatar-crop';
  closeButton.hidden = confirmOnly || isCustomHeaderDialog || isBottomSheet;
  document.querySelector('#sheet-title').textContent = title;
  sheetContent.innerHTML = html;
  app.inert = true;
  document.querySelector('.demo-controls').inert = true;
  sheetOverlay.hidden = false;
  if (!sheet.open) sheet.show();
  if (isBottomSheet) {
    sheetAnimation = sheetOverlay.animate(
      [{ opacity: openingOpacity }, { opacity: 1 }],
      { duration: 200, easing: 'ease-out' },
    );
    sheetSlideAnimation = sheet.animate(
      [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }],
      { duration: 280, easing: 'cubic-bezier(.22,1,.36,1)' },
    );
  } else {
    sheetAnimation = sheetOverlay.animate(
      [{ opacity: openingOpacity }, { opacity: 1 }],
      { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    sheetSlideAnimation = sheet.animate(
      [
        { opacity: 0, transform: 'translateY(8px) scale(0.92)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ],
      { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }
  sheetAnimation.onfinish = () => {
    if (sheetGeneration !== generation) return;
    sheetAnimation = undefined;
    sheetSlideAnimation = undefined;
  };
  (layout === 'legal-consent'
    ? (sheetContent.querySelector('.cta') || sheetContent.querySelector('button'))
    : (confirmOnly || isCustomHeaderDialog || isBottomSheet ? sheetContent.querySelector('button') : closeButton))?.focus();
}

/** 退场完成后才隐藏弹层并恢复焦点；居中弹层微缩淡出，底部抽屉下滑；immediate 为 true 时立即收起。 */
function closeSheet({ immediate = false } = {}) {
  if (!sheet.open) return;
  if (immediate) {
    sheetGeneration += 1;
    sheetOnClose?.();
    sheetOnClose = undefined;
    sheetAnimation?.cancel();
    sheetSlideAnimation?.cancel();
    sheetAnimation = undefined;
    sheetSlideAnimation = undefined;
    sheetClosing = false;
    sheetOverlay.style.pointerEvents = '';
    sheet.close();
    sheetOverlay.hidden = true;
    app.inert = !toastOverlay.hidden;
    document.querySelector('.demo-controls').inert = false;
    return;
  }
  if (sheetClosing) return;
  const generation = ++sheetGeneration;
  sheetOnClose?.();
  sheetOnClose = undefined;
  const opacity = getComputedStyle(sheetOverlay).opacity;
  const cardOpacity = getComputedStyle(sheet).opacity;
  const cardTransform = getComputedStyle(sheet).transform;
  sheetAnimation?.cancel();
  sheetSlideAnimation?.cancel();
  sheetClosing = true;
  sheetOverlay.style.pointerEvents = 'none';
  const isBottomSheet = sheet.dataset.layout === 'selection' || sheet.dataset.layout === 'wheel';
  if (isBottomSheet) {
    sheetSlideAnimation = sheet.animate(
      [{ transform: cardTransform === 'none' ? 'translateY(0)' : cardTransform }, { transform: 'translateY(100%)' }],
      { duration: 220, easing: 'ease-in', fill: 'forwards' },
    );
    sheetAnimation = sheetOverlay.animate(
      [{ opacity }, { opacity: 0 }],
      { duration: 220, easing: 'ease-in', fill: 'forwards' },
    );
  } else {
    sheetSlideAnimation = sheet.animate(
      [
        { opacity: cardOpacity, transform: cardTransform === 'none' ? 'translateY(0) scale(1)' : cardTransform },
        { opacity: 0, transform: 'translateY(0) scale(0.94)' },
      ],
      { duration: 160, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
    );
    sheetAnimation = sheetOverlay.animate(
      [{ opacity }, { opacity: 0 }],
      { duration: 160, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
    );
  }
  sheetAnimation.onfinish = () => {
    if (sheetGeneration !== generation) return;
    sheet.close();
    sheetOverlay.hidden = true;
    sheetOverlay.style.pointerEvents = '';
    sheetAnimation?.cancel();
    sheetAnimation = undefined;
    sheetSlideAnimation?.cancel();
    sheetSlideAnimation = undefined;
    sheetClosing = false;
    app.inert = !toastOverlay.hidden;
    document.querySelector('.demo-controls').inert = false;
    if (toastOverlay.hidden && lastFocus?.isConnected) lastFocus.focus();
  };
}

const PRIMARY_TAB_ROUTES = new Set(['home', 'functions', 'trends', 'account']);
const ROUTE_DEPTH = {
  desktop: 0,
  welcome: 0,
  onboarding: 0,
  privacy: 0,
  home: 0,
  functions: 0,
  trends: 0,
  account: 0,
  'history-records': 1,
  login: 1,
  register: 2,
  profile: 1,
  'profile-account': 2,
  'profile-health': 2,
  'permission-settings': 1,
  feedback: 1,
  about: 1,
  'about-terms': 2,
  'about-privacy': 2,
  'measure-face': 1,
  'measure-fingertip': 1,
  'measure-chest': 1,
  'face-measurement': 2,
  'fingertip-measurement': 2,
  'blood-pressure-measurement': 2,
  'fingertip-results': 3,
  'blood-pressure-results': 3,
};

/** 仅侧栏衍生态（加载／空态／失败／结果态／弹窗覆盖预览）属于状态预览，常规页面及个人资料三页不抑制转场。 */
function isDerivedStatePreview(preview) {
  return Boolean(
    preview && (
      preview.dataState != null
      || preview.resultState != null
      || preview.updateState != null
      || preview.legalOverlay != null
      || preview.profileOverlay != null
      || preview.feedback != null
    ),
  );
}

/** 二级页局部水平平移与淡入淡出转场参数（供双端对齐参考，可按实测微调）。 */
const SECONDARY_PAGE_TRANSITION = {
  offsetPx: 32,
  underOffsetPx: 12,
  underOpacity: 0.92,
  pushDurationMs: 220,
  popDurationMs: 200,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
};

/** 立即清理上一次路由转场残留的过渡动画与旧页快照节点。 */
function clearRouteTransition() {
  for (const animation of routeTransitionAnimations) {
    animation.cancel();
  }
  routeTransitionAnimations = [];
  routeTransitionGhost?.remove();
  routeTransitionGhost = null;
}

/** 在替换 #app 内容前抓取旧页面静态快照，用于在二级页局部平移淡入淡出期间还原双层衔接。 */
function captureOutgoingPhoneSnapshot() {
  const currentPhone = app.querySelector('.phone');
  if (!currentPhone) return null;
  const clone = currentPhone.cloneNode(true);
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  const scrollTops = [currentPhone.scrollTop];
  const scrollableSelectors = ['.history-records-main'];
  for (const selector of scrollableSelectors) {
    scrollTops.push(currentPhone.querySelector(selector)?.scrollTop ?? 0);
  }
  return { clone, scrollTops, scrollableSelectors };
}

/** 对所有常规业务路由切换施加稳定转场，仅跳过首屏直出与侧栏衍生状态预览点击。 */
function playRouteTransition(previousRoute, nextRoute, { suppressTransition, outgoingSnapshot }) {
  clearRouteTransition();
  if (!previousRoute || previousRoute === nextRoute || suppressTransition) return;
  const phone = app.querySelector('.phone');
  if (!phone) return;
  if (previousRoute === 'welcome' && (nextRoute === 'onboarding' || PRIMARY_TAB_ROUTES.has(nextRoute))) {
    routeTransitionAnimations = [
      phone.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }),
    ];
    return;
  }
  if ((previousRoute === 'onboarding' && nextRoute === 'privacy') || (previousRoute === 'privacy' && nextRoute === 'onboarding')) {
    const direction = nextRoute === 'privacy' ? 1 : -1;
    const stage = phone.querySelector('.intro-main') || phone.querySelector('.content') || phone;
    routeTransitionAnimations = [
      stage.animate(
        [
          { opacity: 0, transform: `translateX(${direction * 24}px)` },
          { opacity: 1, transform: 'translateX(0)' },
        ],
        { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      ),
    ];
    return;
  }
  if (PRIMARY_TAB_ROUTES.has(previousRoute) && PRIMARY_TAB_ROUTES.has(nextRoute)) {
    phone.dataset.tabTransition = 'true';
    const content = phone.querySelector('.content');
    if (content) {
      routeTransitionAnimations = [
        content.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' }),
      ];
    }
    return;
  }
  const prevDepth = ROUTE_DEPTH[previousRoute] ?? 0;
  const nextDepth = ROUTE_DEPTH[nextRoute] ?? 0;
  const entering = nextDepth >= prevDepth;
  const { offsetPx, underOffsetPx, underOpacity, pushDurationMs, popDurationMs, easing } = SECONDARY_PAGE_TRANSITION;
  const duration = entering ? pushDurationMs : popDurationMs;

  const device = app.closest('.device');
  if (device && outgoingSnapshot) {
    const ghost = document.createElement('div');
    ghost.className = `route-transition-ghost ${entering ? 'under' : 'over'}`;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.appendChild(outgoingSnapshot.clone);
    device.insertBefore(ghost, app.nextSibling);
    outgoingSnapshot.clone.scrollTop = outgoingSnapshot.scrollTops[0] ?? 0;
    outgoingSnapshot.scrollableSelectors.forEach((selector, index) => {
      const target = outgoingSnapshot.clone.querySelector(selector);
      if (target) target.scrollTop = outgoingSnapshot.scrollTops[index + 1] ?? 0;
    });
    routeTransitionGhost = ghost;

    const incomingAnim = phone.animate(
      entering
        ? [
            { opacity: 0, transform: `translateX(${offsetPx}px)` },
            { opacity: 1, transform: 'translateX(0)' },
          ]
        : [
            { opacity: underOpacity, transform: `translateX(${-underOffsetPx}px)` },
            { opacity: 1, transform: 'translateX(0)' },
          ],
      { duration, easing },
    );
    const outgoingAnim = ghost.animate(
      entering
        ? [
            { opacity: 1, transform: 'translateX(0)' },
            { opacity: underOpacity, transform: `translateX(${-underOffsetPx}px)` },
          ]
        : [
            { opacity: 1, transform: 'translateX(0)' },
            { opacity: 0, transform: `translateX(${offsetPx}px)` },
          ],
      { duration, easing, fill: 'forwards' },
    );
    routeTransitionAnimations = [incomingAnim, outgoingAnim];
    outgoingAnim.finished.then(() => {
      if (routeTransitionGhost === ghost) {
        ghost.remove();
        routeTransitionGhost = null;
        routeTransitionAnimations = [];
      }
    }).catch(() => {});
    return;
  }

  routeTransitionAnimations = [
    phone.animate(
      [
        { opacity: 0, transform: `translateX(${entering ? offsetPx : -offsetPx}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ],
      { duration, easing },
    ),
  ];
}

/** 基于 hash 的页面跳转支持浏览器前进和后退。 */
function navigate(route) {
  cancelPassiveAction();
  closeSheet({ immediate: true });
  if (location.hash === `#${route}`) render();
  else location.hash = route;
}

/** 基础页面与每页导航均由同一路由源生成。 */
function render() {
  clearTimeout(checkUpdateTimer);
  checkUpdateTimer = null;
  disposeUpdatePreview?.();
  disposeUpdatePreview = null;
  disposeAccountSubpage?.();
  disposeAccountSubpage = null;
  disposeProfile?.();
  disposeProfile = null;
  clearTimeout(previewRetryTimer);
  disposeDataState?.();
  disposeDataState = null;
  disposeMeasurement?.();
  disposeMeasurement = null;
  closeToast({ immediate: true });
  historyPanel?.dispose();
  historyPanel = null;
  metricPicker?.dispose();
  metricPicker = null;
  cancelAuthAction();
  cancelPassiveAction();
  closeSheet({ immediate: true });
  const previousRoute = lastRenderedRoute;
  const suppressTransition = suppressNextRouteTransition;
  suppressNextRouteTransition = false;
  clearRouteTransition();
  const outgoingSnapshot = !suppressTransition && previousRoute ? captureOutgoingPhoneSnapshot() : null;
  const previousDataState = lastRenderedDataState;
  const requested = location.hash.slice(1);
  const preview = Object.hasOwn(stateViews, requested) ? stateViews[requested] : null;
  activePreview = preview;
  if (typeof preview?.loggedIn === 'boolean') {
    state.user = preview.loggedIn ? state.user || state.profile.name || '小安' : '';
    if (preview.loggedIn) state.legalAgreed = true;
  }
  if (preview?.legalOverlay === 'startup') state.legalAgreed = false;
  if ((requested.startsWith('measure-') || requested.endsWith('-measurement')) && activeRoute && !activeRoute.startsWith('measure-') && !activeRoute.endsWith('-measurement') && activeRoute !== 'fingertip-results' && activeRoute !== 'blood-pressure-results' && activeRoute !== 'profile-health') {
    measurementReturnRoute = activeRoute;
  }
  activeRoute = preview?.route || (Object.hasOwn(pages, requested) ? requested : 'home');
  if (activeRoute !== 'profile-health') profileHealthFlow = null;
  if (activeRoute !== 'about-terms' && activeRoute !== 'about-privacy') legalReturnContext = null;
  if (preview || historyResultContext?.route !== activeRoute) historyResultContext = null;
  if (activeRoute === 'fingertip-results') state.fingertipCompleted = true;
  else if (activeRoute !== 'fingertip-measurement') state.fingertipCompleted = false;
  if (activeRoute === 'blood-pressure-results') state.bloodPressureCompleted = true;
  else if (activeRoute !== 'blood-pressure-measurement') state.bloodPressureCompleted = false;
  if (!activeRoute.startsWith('measure-')) measurementTarget = null;
  if (!preview && requested !== activeRoute) history.replaceState(null, '', `#${activeRoute}`);
  const hasStateView = activeRoute === 'home' || activeRoute === 'account';
  const viewRoute = preview ? requested : hasStateView ? `${activeRoute}-${state.user ? 'logged-in' : 'guest'}` : activeRoute;
  document.title = `${routes[activeRoute]}${preview?.label ? ` · ${preview.label}` : hasStateView ? ` · ${state.user ? '已登录' : '未登录'}` : ''} · 心沐设计演示`;
  const recordOverride = historyResultContext ? historyResultOverride(historyResultContext) : null;
  app.innerHTML = activeRoute === 'fingertip-results' ? fingertipResultsForState(preview?.resultState, recordOverride)
    : activeRoute === 'blood-pressure-results' ? bloodPressureResultsForState(preview?.resultState, recordOverride) : pages[activeRoute];
  if (activeRoute === 'fingertip-measurement' || activeRoute === 'fingertip-results' || activeRoute === 'blood-pressure-measurement') bindResultIcons();
  document.querySelectorAll('.demo-routes a').forEach((link) => {
    if (link.hash === `#${viewRoute}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (preview?.updateState) {
    document.querySelector('.demo-routes a[href="#home-logged-in"]').removeAttribute('aria-current');
    document.querySelector(`.demo-routes a[href="#${requested}"]`)?.setAttribute('aria-current', 'page');
  }
  if (preview?.legalOverlay) {
    document.querySelectorAll('.demo-routes a[aria-current]').forEach((link) => link.removeAttribute('aria-current'));
    document.querySelector(`.demo-routes a[href="#${requested}"]`)?.setAttribute('aria-current', 'page');
  }
  app.querySelectorAll('.phone > nav .navitem').forEach((item, index) => {
    const button = asButton(item, 'navigate');
    button.dataset.route = ['home', 'functions', 'trends', 'account'][index];
    if (button.classList.contains('selected')) button.setAttribute('aria-current', 'page');
  });
  if (activeRoute === 'account') {
    const control = asButton(app.querySelector('.circle-btn'), 'settings');
    control.setAttribute('aria-label', '账户设置');
  }
  if (activeRoute === 'home') bindHome();
  if (activeRoute === 'functions') bindFunctions();
  if (activeRoute === 'trends') bindHistory();
  if (activeRoute === 'history-records') bindHistoryRecords();
  if (activeRoute === 'account') bindAccount();
  if (activeRoute === 'profile') mountProfileOverview(app, { profile: state.profile, username: state.user, avatarId: state.avatar, customAvatar: state.customAvatar, passwordUpdated: state.passwordUpdated });
  if (activeRoute === 'profile-account') disposeProfile = mountProfileAccountEdit(app, {
    username: state.user,
    avatarId: state.avatar,
    customAvatar: state.customAvatar,
    customAvatarSource: state.customAvatarSource,
    onAvatarChange: ({ avatarId: nextAvatar, customAvatar: nextCustomAvatar, customAvatarSource: nextCustomSource }) => {
      const changed = nextAvatar !== state.avatar || (nextAvatar === 'custom' && nextCustomAvatar !== state.customAvatar);
      state.avatar = nextAvatar;
      if (nextCustomAvatar !== undefined) state.customAvatar = nextCustomAvatar;
      if (nextCustomSource !== undefined) state.customAvatarSource = nextCustomSource;
      if (changed) toast('头像已更新', 'success', { showLabel: false });
    },
    openSheet,
    closeSheet,
  });
  if (activeRoute === 'profile-health') {
    const backButton = app.querySelector('.profile-topbar .guide-back');
    if (backButton) {
      const returnRoute = profileHealthFlow?.returnRoute || 'profile';
      backButton.setAttribute('aria-label', `返回${routes[returnRoute] || '上一页'}`);
    }
    disposeProfile = mountProfileHealthEdit(app, { profile: state.profile, openSheet, closeSheet, flow: profileHealthFlow });
  }
  if (activeRoute === 'permission-settings') {
    disposeAccountSubpage = mountPermissionSettings(app, {
      openSheet,
      getBackgroundEnabled: () => state.backgroundPermissionEnabled,
    });
  }
  if (activeRoute === 'feedback') disposeAccountSubpage = mountFeedbackPage(app, {
    draft: state.feedbackDraft,
    history: state.feedbackHistory,
    onDraftChange: (nextDraft) => { state.feedbackDraft = nextDraft; },
    onSubmitSuccess: (newItem) => {
      state.feedbackDraft = { category: 'suggestion', contact: '', content: '' };
      if (newItem) state.feedbackHistory = [newItem, ...state.feedbackHistory];
    },
    toast,
  });
  if (activeRoute === 'about') disposeAccountSubpage = mountAboutPage(app, {
    onCheckUpdate: triggerAboutUpdateCheck,
    toast,
  });
  if (activeRoute === 'about-terms' || activeRoute === 'about-privacy') {
    if (activeRoute === 'about-terms') mountAboutTermsPage(app);
    else mountAboutPrivacyPage(app);
    if (legalReturnContext) {
      const backButton = app.querySelector('.profile-topbar .guide-back');
      if (backButton) {
        backButton.dataset.action = 'legal-doc-back';
        backButton.setAttribute('aria-label', '返回上一页');
      }
    }
  }
  if (activeRoute === 'login' || activeRoute === 'register') bindAuth();
  if (activeRoute === 'home') {
    const currentHomeState = preview?.dataState ?? 'success';
    disposeDataState = applyDataState(app, {
      page: 'home',
      state: currentHomeState,
      restoredFromLoading: previousRoute === 'home' && (previousDataState === 'loading' || previousDataState === 'refreshing') && currentHomeState === 'success',
    });
  }
  playRouteTransition(previousRoute, activeRoute, { suppressTransition, outgoingSnapshot });
  lastRenderedRoute = activeRoute;
  lastRenderedDataState = preview?.dataState ?? 'success';
  homeRefreshControl.hidden = activeRoute !== 'home';
  homeRefreshControl.disabled = !state.user || preview?.dataState === 'loading' || preview?.dataState === 'refreshing';
  homeRefreshControl.textContent = preview?.dataState === 'refreshing' ? '刷新中…' : '刷新首页';
  if (activeRoute === 'face-measurement') disposeMeasurement = mountFaceMeasurement(app);
  if (activeRoute === 'fingertip-measurement' || activeRoute === 'blood-pressure-measurement') {
    const isBloodPressure = activeRoute === 'blood-pressure-measurement';
    const completedKey = isBloodPressure ? 'bloodPressureCompleted' : 'fingertipCompleted';
    disposeMeasurement = mountContactMeasurement(app, (title, html) => openSheet(title, html, { confirmOnly: true }), {
      completed: state[completedKey] || preview?.resultState === 'success',
      previewState: preview?.resultState ?? 'success',
      onComplete: () => { state[completedKey] = true; },
      onReset: () => {
        state[completedKey] = false;
        activePreview = null;
        history.replaceState(null, '', `#${activeRoute}`);
      },
      onDetails: (resultState = 'success') => navigate(statePreviewRoute(isBloodPressure ? 'blood-pressure-results' : 'fingertip-results', resultState)),
      shouldShowChestGuide: () => !state.skippedChestPlacementGuide,
      onProcessingChange: (processing) => {
        if (processing) toast('等待检测结果，请稍候…', 'loading', { showLabel: false });
        else closeToast();
      },
    });
  }
  if (activeRoute === 'fingertip-results') disposeMeasurement = mountFingertipResults(app, { previewState: preview?.resultState ?? 'success' });
  if (activeRoute === 'blood-pressure-results') disposeMeasurement = mountBloodPressureResults(app, { previewState: preview?.resultState ?? 'success' });
  if (activeRoute.startsWith('measure-')) {
    if (measurementTarget?.route === activeRoute) {
      app.querySelector('.guide-topbar > span').textContent = measurementTarget.label;
    }
    const checkbox = app.querySelector('[data-skip-guide]');
    checkbox.checked = state.skippedMeasurementGuides.has(checkbox.dataset.skipGuide);
    app.querySelector('h1').focus({ preventScroll: true });
  }
  if (pendingPreviewRetry?.loadingRoute === requested) {
    const { successRoute } = pendingPreviewRetry;
    pendingPreviewRetry = null;
    previewRetryTimer = setTimeout(() => {
      if (location.hash !== `#${requested}`) return;
      if (successRoute === 'fingertip-measurement') state.fingertipCompleted = true;
      if (successRoute === 'blood-pressure-measurement') state.bloodPressureCompleted = true;
      navigate(successRoute);
    }, 1000);
  } else pendingPreviewRetry = null;
  if (preview?.feedback) toast(preview.feedback.message, preview.feedback.tone, { showLabel: false });
  if (preview?.updateState) disposeUpdatePreview = mountUpdatePreview(preview.updateState, { openSheet, closeSheet, navigate, toast });
  if (preview?.legalOverlay === 'startup') {
    openLegalConsentDialog({ source: 'startup' });
  } else if (preview?.legalOverlay === 'auth-confirm') {
    openAuthLegalConfirmDialog('login');
  } else if (preview?.profileOverlay === 'guide') {
    openHealthProfileGuideDialog({ isPreview: true });
  } else if (preview?.profileOverlay === 'gate') {
    openHealthProfileGateDialog({
      returnRoute: 'functions',
      target: { type: 'measurement', kind: 'chest', targetLabel: '血压估计', measurementReturn: 'functions' },
    }, { isPreview: true });
  } else if (activeRoute === 'home' && state.user && state.pendingLoginProfileGuide) {
    state.pendingLoginProfileGuide = false;
    if (!state.loginProfileGuideShown && !getHealthProfileCompleteness(state.profile).isComplete) {
      state.loginProfileGuideShown = true;
      openHealthProfileGuideDialog();
    }
  }
  if (pendingPostNavigateAction) {
    const run = pendingPostNavigateAction;
    pendingPostNavigateAction = null;
    run();
  }
}

/** 渲染首页或功能页顶部的健康资料未完善轻量引导条。 */
function mountHealthGuideBanner(source, { visible, isPreview = false } = {}) {
  const slot = app.querySelector(`[data-health-guide-slot="${source}"]`);
  if (!slot) return;
  if (!visible) {
    slot.innerHTML = '';
    slot.hidden = true;
    return;
  }
  const html = renderHealthGuideBanner(profileForOverlay(isPreview), { source });
  slot.innerHTML = html;
  slot.hidden = !html;
}

/** 主页按共享登录状态展示读数或空态；未登录入口统一指向登录页。 */
function bindHome() {
  const loggedIn = Boolean(state.user);
  app.querySelector('.home').classList.toggle('home-guest', !loggedIn);
  const dataState = activePreview?.dataState ?? 'success';
  const showBanner = loggedIn && !['loading', 'refreshing'].includes(dataState);
  mountHealthGuideBanner('home', { visible: showBanner, isPreview: Boolean(activePreview?.profileOverlay) });
  const detail = asButton(app.querySelector('.bp-detail'), loggedIn ? 'home-history' : 'login-route', 0);
  detail.setAttribute('aria-label', '查看血压日记录');
  const primary = asButton(app.querySelector('.revised-bp .cta'), loggedIn ? 'measurement' : 'login-route', 0);
  if (!loggedIn) {
    app.querySelectorAll('.pressure-number').forEach((number) => {
      number.firstChild.textContent = '-- ';
    });
    app.querySelector('.bp-last time').textContent = '暂无记录';
    primary.firstChild.textContent = '登录体验完整功能 ';
    app.querySelectorAll('.lively-number strong, .risk-body .empty-state').forEach((number) => {
      number.textContent = '--';
    });
    app.querySelectorAll('.revised-time').forEach((time) => { time.textContent = '暂无记录'; });
    app.querySelector('.source-tag').hidden = true;
    app.querySelector('.oxygen-dial').setAttribute('aria-label', '血氧饱和度，暂无记录');
    app.querySelector('.oxygen-dial text').textContent = '--';
    app.querySelectorAll('.dial-segment').forEach((segment) => {
      segment.dataset.filled = 'false';
      segment.setAttribute('stroke', 'var(--border)');
      segment.setAttribute('stroke-opacity', '1');
    });
  }
  app.querySelectorAll('.revised-metric').forEach((card, index) => {
    const button = asButton(card, loggedIn ? 'home-history' : 'login-route', index + 1);
    button.setAttribute('aria-label', `${records[index + 1].title}${loggedIn ? '日记录' : '，暂无记录'}`);
  });
}

/** 恢复无扰心率检测开关及首页同源图标；未完善健康资料时在顶部展示轻量引导条。 */
function bindFunctions() {
  mountHealthGuideBanner('functions', { visible: true, isPreview: Boolean(activePreview?.profileOverlay) });
  mountPassiveIcons(app);
  syncPassivePreference();
}

/** 更新同源统计和记录，保留指标及周期控件的焦点。 */
function updateHistory({ animateMetric = true } = {}) {
  disposeDataState?.();
  disposeDataState = null;
  historyPanel.update(state.history);
  metricPicker?.update(state.history.metricIndex, { animate: animateMetric });
  app.querySelector('[data-history-metric-label]').textContent = historyMetricOptions[state.history.metricIndex].label;
  app.querySelectorAll('[data-action="history-metric-step"]').forEach((button) => {
    const offset = Number(button.dataset.offset);
    const option = historyMetricOptions[state.history.metricIndex + offset];
    button.disabled = !option;
    button.textContent = option?.label ?? '';
    button.setAttribute('aria-label', `${offset < 0 ? '上一个指标' : '下一个指标'}${option ? `：${option.label}` : ''}`);
  });
  app.querySelector('#history-range-label').textContent = rangeLabel(state.history.from, state.history.to);
  app.querySelectorAll('[data-action="history-period"]').forEach((button, index) => {
    const selected = button.dataset.period === state.history.period;
    button.setAttribute('aria-pressed', String(selected));
    if (selected) app.querySelector('.hist-period-options').style.setProperty('--tab-index', index);
  });
  app.querySelectorAll('[data-action="history-shift"]').forEach((button) => {
    button.disabled = state.history.period === 'custom';
  });
  disposeDataState = applyDataState(app, { page: 'trends', state: activePreview?.dataState ?? 'success' });
}

/** 指标菜单只在确认时应用草稿，不影响已提交日期区间。 */
function historyMetricMenu() {
  const trigger = app.querySelector('#history-metric');
  let dispose;
  trigger.setAttribute('aria-expanded', 'true');
  openSheet('选择指标', '<div data-selection-sheet></div>', {
    layout: 'selection',
    onClose: () => { dispose?.(); trigger.setAttribute('aria-expanded', 'false'); },
  });
  dispose = mountSelectionSheet(sheetContent.querySelector('[data-selection-sheet]'), {
    title: '选择指标', cancelLabel: '取消', confirmLabel: '确认',
    value: String(state.history.metricIndex), options: historyMetricOptions,
    onCancel: closeSheet,
    onConfirm: (value) => {
      state.history.metricIndex = Number(value);
      updateHistory();
      closeSheet();
    },
  });
}

/** 日期日历使用独立草稿，确认才更新趋势；关闭时释放局部事件。 */
function historyDateForm() {
  let dispose;
  openSheet('选择日期区间', '<div data-history-date-picker></div>', { layout: 'calendar', onClose: () => dispose?.() });
  dispose = mountHistoryDatePicker(sheetContent.querySelector('[data-history-date-picker]'), state.history, {
    onConfirm: ({ from, to }) => {
      Object.assign(state.history, { period: 'custom', anchor: to, from, to });
      updateHistory();
      closeSheet();
    },
    onCancel: closeSheet,
  });
}

/** 重新进入趋势页时保留当前标签页中的日期和指标选择。 */
function bindHistory() {
  metricPicker = mountMetricPicker(app.querySelector('.hist-metric-picker'), historyMetricOptions, state.history.metricIndex);
  historyPanel = mountHistoryPanel(app.querySelector('#history-panel'));
  updateHistory({ animateMetric: false });
}

/** 刷新历史记录页视图；可选在筛选或翻页后回到顶部。 */
function updateHistoryRecords({ scrollTop = false, animateMetric = true } = {}) {
  metricPicker?.update(state.historyRecords.metricIndex, { animate: animateMetric });
  renderHistoryRecordsView(app, state.historyRecords, historyMetricOptions);
  if (scrollTop) {
    const main = app.querySelector('.history-records-main');
    if (main) main.scrollTop = 0;
  }
}

/** 历史记录页顶部指标底部单选菜单；确认后重置为第 1 页并刷新列表。 */
function historyRecordsMetricMenu() {
  const trigger = app.querySelector('#history-records-metric');
  let dispose;
  trigger.setAttribute('aria-expanded', 'true');
  openSheet('选择指标', '<div data-selection-sheet></div>', {
    layout: 'selection',
    onClose: () => { dispose?.(); trigger.setAttribute('aria-expanded', 'false'); },
  });
  dispose = mountSelectionSheet(sheetContent.querySelector('[data-selection-sheet]'), {
    title: '选择指标', cancelLabel: '取消', confirmLabel: '确认',
    value: String(state.historyRecords.metricIndex), options: historyMetricOptions,
    onCancel: closeSheet,
    onConfirm: (value) => {
      state.historyRecords.metricIndex = Number(value);
      state.historyRecords.page = 1;
      updateHistoryRecords({ scrollTop: true });
      closeSheet();
    },
  });
}

/** 历史记录页日期区间选择弹窗；确认后按新日期筛选并重置为第 1 页。 */
function historyRecordsDateForm() {
  let dispose;
  openSheet('选择日期区间', '<div data-history-date-picker></div>', { layout: 'calendar', onClose: () => dispose?.() });
  dispose = mountHistoryDatePicker(sheetContent.querySelector('[data-history-date-picker]'), state.historyRecords, {
    onConfirm: ({ from, to }) => {
      Object.assign(state.historyRecords, { from, to, page: 1 });
      updateHistoryRecords({ scrollTop: true });
      closeSheet();
    },
    onCancel: closeSheet,
  });
}

/** 绑定历史记录页初始视图。 */
function bindHistoryRecords() {
  metricPicker = mountMetricPicker(app.querySelector('.hr-metric-picker'), historyMetricOptions, state.historyRecords.metricIndex);
  updateHistoryRecords({ animateMetric: false });
}

/** 按选中的趋势或历史记录构造详细结果页的同步日期、读数与返回上下文。 */
function historyResultOverride({ route, index, entry, returnRoute }) {
  if (entry) return buildEntryResultOverride(route, entry, returnRoute);
  const time = formatRecordFullTime(index);
  if (route === 'blood-pressure-results') {
    return {
      time,
      systolic: records[0].values[0][index],
      diastolic: records[0].values[1][index],
      returnRoute,
    };
  }
  return {
    time,
    heart: records[1].values[0][index],
    breath: records[2].values[0][index],
    oxygen: records[3].values[0][index],
    riskLevel: records[4].values[0][index],
    returnRoute,
  };
}

/** 趋势页按当前指标快速进入检测准备；心率提供面部与指尖两种方式选择。 */
function historyQuickMeasure() {
  const index = state.history.metricIndex;
  if (index === 0) return captureEntry('chest');
  if (index === 1) {
    return openSheet('选择心率检测方式', `
      <p class="scope-note">两种方式均可获取心率结果，返回时回到当前趋势页。</p>
      <div class="hist-measure-choices">
        <button type="button" class="hist-measure-choice" data-action="capture-entry" data-measurement="face">
          <span><strong>面部心率检测</strong><small>前置摄像头非接触式测量心率</small></span>${icon('chevron')}
        </button>
        <button type="button" class="hist-measure-choice" data-action="capture-entry" data-measurement="fingertip">
          <span><strong>指尖脉搏检测</strong><small>指腹轻覆后置镜头，同步获取多项指标</small></span>${icon('chevron')}
        </button>
      </div>
    `);
  }
  return captureEntry('fingertip');
}

/** 账户、资料和菜单入口全部接入本地弹层或演示页面。 */
function bindAccount() {
  const avatarElement = app.querySelector('.profile .avatar');
  if (state.user) {
    avatarElement.className = `avatar is-${avatarTone(state.avatar, state.customAvatar)}`;
    avatarElement.innerHTML = renderAvatarGraphic(state.avatar, 'icon', state.customAvatar);
  }
  app.querySelector('.profile h2').textContent = state.user ? state.profile.name || state.user : '未登录';
  app.querySelector('.profile p').textContent = state.user ? '今天，也照顾好自己' : '点击登录体验完整功能';
  asButton(app.querySelector('.profile'), state.user ? 'personal-profile' : 'login-route');
  app.querySelector('.account-logout').hidden = !state.user;
  app.querySelector('.account-login').hidden = Boolean(state.user);
  const languageDisplay = app.querySelector('[data-account-language]');
  if (languageDisplay) languageDisplay.textContent = languageLabel(state.language);
  const actions = [state.user ? 'personal-profile' : 'login-route', 'history-records-route', 'permission-settings-route', 'pick-language', 'feedback-route', 'about-route'];
  app.querySelectorAll('.row').forEach((row, index) => {
    const button = asButton(row, actions[index]);
    if (actions[index] === 'pick-language') button.setAttribute('aria-haspopup', 'dialog');
  });
}

/** 关于页点击检查更新：短暂加载后直接复用热更新弹窗演示发现可用更新。 */
function triggerAboutUpdateCheck() {
  clearTimeout(checkUpdateTimer);
  disposeUpdatePreview?.();
  disposeUpdatePreview = null;
  toast('正在检查更新…', 'loading', { showLabel: false });
  checkUpdateTimer = setTimeout(() => {
    checkUpdateTimer = null;
    if (activeRoute !== 'about') return;
    closeToast();
    disposeUpdatePreview = mountUpdatePreview('available', { openSheet, closeSheet, navigate, toast });
  }, 600);
}

/** 登录、注册只演示本地表单与页面状态，不表示账号验证通过。 */
function bindAuth() {
  const register = activeRoute === 'register';
  const mode = activeRoute;
  app.querySelector('.auth-back').dataset.action = register ? 'login-route' : 'account-route';
  app.querySelector('.auth-top-link').dataset.action = register ? 'login-route' : 'register-route';
  app.querySelector('.auth-alternate button').dataset.action = register ? 'login-route' : 'register-route';
  app.querySelector('form').dataset.form = mode;
  if (!register && state.pendingUsername) app.querySelector('#login-username').value = state.pendingUsername;
  if (pendingAuthDraft?.mode === mode) {
    app.querySelector(`#${mode}-username`).value = pendingAuthDraft.username;
    app.querySelector(`#${mode}-password`).value = pendingAuthDraft.password;
    if (register) app.querySelector('#register-confirm').value = pendingAuthDraft.confirm;
    const agreeInput = app.querySelector(`[data-auth-agreement="${mode}"]`);
    if (agreeInput) agreeInput.checked = pendingAuthDraft.agreed;
    pendingAuthDraft = null;
  }
  app.querySelectorAll('[data-password]').forEach((button) => { button.dataset.action = 'toggle-password'; });
}


/** 结果同源复用首页指标图形及 Toast 成功图形；看板保留完整血氧仪表。 */
function bindResultIcons() {
  const template = document.createElement('template');
  template.innerHTML = pages.home;
  const selectors = {
    heart: '.heart-halo .icon',
    breath: '.breathing-art .icon',
    oxygen: '.oxygen-dial',
    risk: '.risk-emblem .icon',
  };
  app.querySelectorAll('[data-result-icon], [data-result-dial]').forEach((slot) => {
    const key = slot.hasAttribute('data-result-dial') ? 'oxygen' : slot.dataset.resultIcon;
    const graphic = template.content.querySelector(selectors[key]).cloneNode(true);
    graphic.classList.add('icon');
    graphic.setAttribute('aria-hidden', 'true');
    graphic.removeAttribute('role');
    graphic.removeAttribute('aria-label');
    slot.append(graphic);
  });
  const success = app.querySelector('[data-result-success]');
  if (success) success.innerHTML = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${toastStates.success.path}</svg>`;
}

/** 测量入口只介绍交互，不打开相机，也不自动产生结果。 */
function measurement(index) {
  if (index === 0) return cameraMeasurement('chest');
  if (index === 1 || index === 2) return cameraMeasurement('fingertip');
  const metric = records[index];
  const instructions = ['本页展示对应功能的入口与说明。', '网站不连接传感器、相机或风险评估服务。', '可前往历史页体验固定样例的筛选与详情。'];
  openSheet(metric.title, `<p>${metric.description}</p><ol>${instructions.map((text) => `<li>${text}</li>`).join('')}</ol><p class="scope-note">演示模式，不会执行真实测量或上传。</p><button type="button" class="cta" data-action="history-route" data-metric="${index}">查看示例记录 ${icon('arrow')}</button><button type="button" class="sheet-secondary" data-action="close-sheet">返回</button>`);
}

/** 三种方式共用独立说明页；进入检测前强制检查健康资料是否完善。 */
function cameraMeasurement(kind, target = '', { bypassProfileGate = false } = {}) {
  if (!bypassProfileGate && !getHealthProfileCompleteness(state.profile).isComplete) {
    const returnRoute = activeRoute === 'trends' ? 'trends' : activeRoute === 'home' ? 'home' : 'functions';
    openHealthProfileGateDialog({
      returnRoute,
      target: {
        type: 'measurement',
        kind,
        targetLabel: target,
        measurementReturn: returnRoute,
      },
    });
    return;
  }
  if (state.skippedMeasurementGuides.has(kind)) return promptMeasurement(kind);
  const route = `measure-${kind}`;
  const method = kind === 'face' ? '面部检测' : kind === 'chest' ? '联合检测' : '指尖检测';
  measurementTarget = target ? { route, label: `${method} · ${target}` } : null;
  navigate(route);
}

/** 资料完善后按原拦截意图自动续接主动检测或无扰心率开启说明。 */
function resumePendingGateTarget(flow) {
  const target = flow?.target;
  const returnRoute = flow?.returnRoute || 'functions';
  if (!target) {
    navigate(returnRoute);
    toast('健康资料已完善', 'success', { showLabel: false });
    return;
  }
  if (target.type === 'passive') {
    pendingPostNavigateAction = () => openPassiveConfirmation();
    navigate('functions');
    return;
  }
  if (target.type === 'measurement') {
    measurementReturnRoute = target.measurementReturn || returnRoute;
    if (state.skippedMeasurementGuides.has(target.kind)) {
      pendingPostNavigateAction = () => promptMeasurement(target.kind);
      navigate(returnRoute);
      return;
    }
    cameraMeasurement(target.kind, target.targetLabel || '', { bypassProfileGate: true });
    toast('健康资料已完善，可开始检测', 'success', { showLabel: false });
  }
}

/** 检测部位入口直接进入对应准备页，指尖不预先指定指标。 */
function captureEntry(kind) {
  const target = kind === 'face' ? '面部心率' : kind === 'chest' ? '血压估计' : '';
  return cameraMeasurement(kind, target);
}

/** 开始前提醒开启声音；跳过说明页也需确认，不读取或调整系统音量。 */
function promptMeasurement(kind) {
  openSheet('提示', `<p>为便于听取检测过程中的操作引导，请打开手机声音，并将媒体音量调至清晰可闻。</p><button type="button" class="cta" data-action="measurement-confirm" data-measurement="${kind}">立即检测</button><button type="button" class="sheet-secondary" data-action="close-sheet">返回准备</button>`);
}

/** 账户入口显式区分示例身份和真实认证。 */
function accountSession() {
  if (!state.user) return requireLegalConsent(() => navigate('login'));
  openSheet('演示账户', `<p>当前演示用户名：${escapeHtml(state.user)}</p><p>本网站不验证真实账号，不签发令牌，也不保存密码。</p><button type="button" class="cta" data-action="login-route">切换演示账户</button>`);
}

/** 演示设置弹层提供启动页、功能引导及重置入口。 */
function settings() {
  openSheet('演示设置', '<p>本次演示仅提供浅色、简体中文界面。</p><button type="button" class="sheet-secondary" data-action="account-session">账户与登录</button><button type="button" class="sheet-secondary" data-action="welcome-route">查看启动页</button><button type="button" class="sheet-secondary" data-action="onboarding-route">重看功能引导</button><button type="button" class="sheet-secondary" data-action="reset-demo">重置演示</button>');
}

/** 所有点击由实际按钮分发，替代原稿中的不可点击装饰入口。 */
function onClick(event) {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const action = control.dataset.action;
  const metric = Number(control.dataset.metric || 0);
  if (action === 'home-refresh') {
    if (control.disabled || activeRoute !== 'home' || !state.user) return;
    const loadingRoute = statePreviewRoute('home', 'refreshing');
    pendingPreviewRetry = { loadingRoute, successRoute: statePreviewRoute('home', 'success') };
    return navigate(loadingRoute);
  }
  if (action === 'state-retry') {
    const group = activePreview?.group ?? activeRoute;
    const measurement = group.endsWith('-measurement');
    const loadingRoute = statePreviewRoute(group, measurement ? 'waiting' : 'loading');
    pendingPreviewRetry = { loadingRoute, successRoute: statePreviewRoute(group, 'success') };
    return navigate(loadingRoute);
  }
  if (action === 'navigate') return navigate(control.dataset.route);
  if (action === 'legal-open-doc') {
    const docRoute = control.dataset.doc;
    const isConsentSheet = sheet.open && sheet.dataset.layout === 'legal-consent';
    const isAuthConfirmSheet = sheet.open && Boolean(sheetContent.querySelector('.auth-legal-confirm'));
    const currentHash = location.hash.slice(1) || activeRoute || 'home';
    const inAuthPage = activeRoute === 'login' || activeRoute === 'register';
    const savedPending = isConsentSheet ? pendingLegalAction : null;
    const source = isConsentSheet ? (sheetContent.querySelector('[data-legal-source]')?.dataset.legalSource || 'startup') : null;
    legalReturnContext = {
      route: currentHash,
      reopen: isConsentSheet ? { kind: 'consent', source, onAgree: savedPending } : isAuthConfirmSheet ? { kind: 'auth-confirm', mode: activeRoute === 'register' ? 'register' : 'login' } : null,
      authDraft: inAuthPage ? captureAuthDraft(activeRoute) : null,
    };
    pendingLegalAction = null;
    return navigate(docRoute);
  }
  if (action === 'legal-doc-back') {
    const ctx = legalReturnContext;
    legalReturnContext = null;
    if (!ctx) return navigate('about');
    if (ctx.authDraft) pendingAuthDraft = ctx.authDraft;
    if (ctx.reopen?.kind === 'consent' && ctx.route !== 'legal-consent') {
      const { source, onAgree } = ctx.reopen;
      pendingPostNavigateAction = () => openLegalConsentDialog({ source, onAgree });
    } else if (ctx.reopen?.kind === 'auth-confirm' && ctx.route !== 'login-legal-confirm') {
      const { mode } = ctx.reopen;
      pendingPostNavigateAction = () => openAuthLegalConfirmDialog(mode);
    }
    return navigate(ctx.route);
  }
  if (action === 'legal-agree') {
    const resume = pendingLegalAction;
    pendingLegalAction = null;
    state.legalAgreed = true;
    const wasStartupPreview = location.hash === '#legal-consent';
    closeSheet();
    if (wasStartupPreview) {
      activePreview = null;
      history.replaceState(null, '', '#onboarding');
      document.querySelectorAll('.demo-routes a[aria-current]').forEach((link) => link.removeAttribute('aria-current'));
      document.querySelector('.demo-routes a[href="#onboarding"]')?.setAttribute('aria-current', 'page');
      document.title = `${routes.onboarding} · 心沐设计演示`;
    }
    if (resume) resume();
    return;
  }
  if (action === 'legal-browse-only') {
    const source = control.dataset.legalSource;
    pendingLegalAction = null;
    state.legalAgreed = false;
    if (source === 'startup') {
      state.user = '';
      return navigate('home-guest');
    }
    return closeSheet();
  }
  if (action === 'auth-legal-confirm') {
    const mode = control.dataset.authMode === 'register' ? 'register' : 'login';
    state.legalAgreed = true;
    const agreeInput = app.querySelector(`[data-auth-agreement="${mode}"]`);
    if (agreeInput) agreeInput.checked = true;
    const wasConfirmPreview = location.hash === '#login-legal-confirm';
    closeSheet();
    if (wasConfirmPreview) {
      activePreview = null;
      history.replaceState(null, '', `#${mode}`);
      document.querySelectorAll('.demo-routes a[aria-current]').forEach((link) => link.removeAttribute('aria-current'));
      document.querySelector(`.demo-routes a[href="#${mode}"]`)?.setAttribute('aria-current', 'page');
      document.title = `${routes[mode]} · 心沐设计演示`;
    }
    const form = app.querySelector(`#form-${mode}`);
    if (!form) return;
    const usernameVal = form.querySelector(`#${mode}-username`)?.value.trim();
    const passwordVal = form.querySelector(`#${mode}-password`)?.value;
    if (!usernameVal || !passwordVal) {
      toast('已同意用户协议和隐私政策', 'success', { showLabel: false });
      form.querySelector(`#${mode}-username`)?.focus();
      return;
    }
    return submitAuth(form, mode);
  }
  if (action === 'capture-entry') return requireLegalConsent(() => captureEntry(control.dataset.measurement));
  if (action === 'measurement-back') return navigate(measurementReturnRoute);
  if (action === 'measurement-preview') return promptMeasurement(app.querySelector('[data-guide]').dataset.guide);
  if (action === 'measurement-confirm') {
    const kind = control.dataset.measurement;
    return navigate(kind === 'chest' ? 'blood-pressure-measurement' : `${kind}-measurement`);
  }
  if (action === 'chest-guide-confirm') {
    state.skippedChestPlacementGuide = sheetContent.querySelector('[data-skip-chest-guide]').checked;
    return closeSheet();
  }
  if (action === 'close-sheet') return closeSheet();
  if (action === 'passive-enable-confirm') {
    if (!passiveConfirmation || sheetClosing) return;
    passiveConfirmation = undefined;
    startPassiveAction(true);
    closeSheet();
    return;
  }
  if (action === 'passive-open-settings') {
    if (!passiveConfirmation || sheetClosing) return;
    passiveConfirmation = undefined;
    navigate('permission-settings');
    return;
  }
  if (action === 'preview-sheet') return openSheet('弹窗预览', '<p>这是手机区域内的示例弹窗，仅用于预览样式，不会修改演示数据。</p><p>可点击关闭按钮、遮罩或按 Esc 关闭。</p><button type="button" class="cta" data-action="close-sheet">知道了</button>');
  if (action === 'preview-toast-state') {
    const status = control.dataset.status;
    closeSheet();
    return toast(toastStates[status].message, status);
  }
  if (action === 'home-history') {
    const anchor = initialHistory().anchor;
    Object.assign(state.history, { metricIndex: metric, period: '1', anchor }, periodRange('1', anchor));
    return navigate('trends');
  }
  if (action === 'measurement') return requireLegalConsent(() => measurement(metric));
  if (action === 'history-metric-step') {
    state.history.metricIndex += Number(control.dataset.offset);
    updateHistory(); return;
  }
  if (action === 'history-metric-menu') return historyMetricMenu();
  if (action === 'history-quick-measure') return requireLegalConsent(() => historyQuickMeasure());
  if (action === 'history-dates') return historyDateForm();
  if (action === 'history-period') {
    const period = control.dataset.period;
    if (period === 'custom') return historyDateForm();
    Object.assign(state.history, { period }, periodRange(period, state.history.anchor));
    updateHistory(); return;
  }
  if (action === 'history-shift') {
    const period = state.history.period;
    const range = periodRange(period, state.history.to, Number(control.dataset.offset));
    Object.assign(state.history, range, { anchor: range.to });
    updateHistory(); return;
  }
  if (action === 'history-route') {
    if (control.dataset.metric !== undefined) state.history.metricIndex = metric;
    return navigate('trends');
  }
  if (action === 'history-records-route') {
    state.historyRecords = initialHistoryRecords(0, 'account');
    return navigate('history-records');
  }
  if (action === 'history-records-back') return navigate(state.historyRecords.returnRoute || 'account');
  if (action === 'history-records-metric-step') {
    state.historyRecords.metricIndex += Number(control.dataset.offset);
    state.historyRecords.page = 1;
    updateHistoryRecords({ scrollTop: true });
    return;
  }
  if (action === 'history-records-metric-menu') return historyRecordsMetricMenu();
  if (action === 'history-records-dates') return historyRecordsDateForm();
  if (action === 'history-records-page') {
    state.historyRecords.page += Number(control.dataset.offset);
    updateHistoryRecords({ scrollTop: true });
    return;
  }
  if (action === 'history-record-item') {
    const entry = findHistoryRecordEntry(control.dataset.recordId);
    const target = entryTargetRoute(state.historyRecords.metricIndex, entry);
    if (!target) return;
    historyResultContext = { route: target, entry, returnRoute: 'history-records' };
    return navigate(target);
  }
  if (action === 'record') {
    const index = Number(control.dataset.index);
    const target = recordTargetRoute(state.history.metricIndex, index);
    if (!target) return;
    historyResultContext = { route: target, index, returnRoute: 'trends' };
    return navigate(target);
  }
  if (action === 'all-records') {
    state.historyRecords = {
      metricIndex: state.history.metricIndex,
      from: state.history.from,
      to: state.history.to,
      page: 1,
      returnRoute: 'trends',
    };
    return navigate('history-records');
  }
  if (action === 'toggle-password') {
    const input = document.getElementById(control.dataset.password);
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    control.setAttribute('aria-pressed', String(visible));
    control.setAttribute('aria-label', `${visible ? '隐藏' : '显示'}${input.id.includes('confirm') ? '确认' : ''}密码`);
    return;
  }
  if (action === 'login-route') return requireLegalConsent(() => navigate('login'));
  if (action === 'register-route') return requireLegalConsent(() => navigate('register'));
  if (action === 'account-route') return navigate('account');
  if (action === 'home-route') return navigate('home');
  if (action === 'welcome-route') return navigate('welcome');
  if (action === 'onboarding-next') return navigate('privacy');
  if (action === 'onboarding-route') return navigate('onboarding');
  if (action === 'personal-profile') return navigate('profile');
  if (action === 'profile-account-route') return navigate('profile-account');
  if (action === 'profile-health-route') {
    profileHealthFlow = { mode: 'profile', returnRoute: 'profile' };
    return navigate('profile-health');
  }
  if (action === 'profile-guide-entry') {
    const source = control.dataset.guideSource || activeRoute || 'home';
    profileHealthFlow = { mode: 'guide', returnRoute: source };
    return navigate('profile-health');
  }
  if (action === 'profile-guide-complete') {
    profileHealthFlow = { mode: 'guide', returnRoute: activeRoute || 'home' };
    return navigate('profile-health');
  }
  if (action === 'profile-gate-complete') {
    const context = pendingGateContext || {
      returnRoute: activeRoute || 'functions',
      target: { type: 'measurement', kind: 'chest', targetLabel: '血压估计', measurementReturn: activeRoute || 'functions' },
    };
    pendingGateContext = null;
    profileHealthFlow = { mode: 'gate', returnRoute: context.returnRoute, target: context.target };
    return navigate('profile-health');
  }
  if (action === 'profile-health-back') {
    const returnRoute = profileHealthFlow?.returnRoute || 'profile';
    profileHealthFlow = null;
    return navigate(returnRoute);
  }
  if (action === 'permission-settings-route') return navigate('permission-settings');
  if (action === 'pick-language') return openLanguagePickerSheet({
    currentLanguage: state.language,
    onLanguageChange: (nextLanguage) => {
      state.language = nextLanguage;
      const languageDisplay = app.querySelector('[data-account-language]');
      if (languageDisplay) languageDisplay.textContent = languageLabel(nextLanguage);
    },
    openSheet,
    closeSheet,
    toast,
  });
  if (action === 'feedback-route') return requireLegalConsent(() => navigate('feedback'));
  if (action === 'about-route') return navigate('about');
  if (action === 'about-terms-route') return navigate('about-terms');
  if (action === 'about-privacy-route') return navigate('about-privacy');
  if (action === 'enable-background-permission') {
    return requireLegalConsent(() => {
      state.backgroundPermissionEnabled = true;
      closeSheet();
      app.dispatchEvent(new CustomEvent('permission-settings-sync'));
      toast('已开启忽略电池优化', 'success', { showLabel: false });
    });
  }
  if (action === 'open-system-settings-notice') {
    closeSheet();
    return toast('请在系统应用设置中调整该权限', 'information', { showLabel: false });
  }
  if (action === 'account-session') return accountSession();
  if (action === 'settings') return settings();
  if (action === 'logout-demo') {
    if (pendingAuthAction || !state.user) return;
    return openSheet('退出登录', '<p>确定要退出当前账号吗？退出后需要重新登录才能查看健康记录与进行检测。</p><button type="button" class="cta account-logout" data-action="confirm-logout">退出</button><button type="button" class="sheet-secondary" data-action="close-sheet">取消</button>');
  }
  if (action === 'confirm-logout') {
    if (pendingAuthAction || !state.user) return;
    const logoutButton = app.querySelector('.account-logout');
    closeSheet();
    if (!logoutButton) return;
    return startAuthAction(logoutButton, '退出中…', '正在退出登录…', () => {
      state.user = '';
      state.loginProfileGuideShown = false;
      state.pendingLoginProfileGuide = false;
      profileHealthFlow = null;
      pendingGateContext = null;
      navigate('account'); toast('已退出演示账户', 'success');
    });
  }
  if (action === 'reset-demo') return openSheet('重置演示', '<p>清除当前标签页中的演示账户、资料、偏好和筛选条件。不会影响真实 App 或本地采集文件。</p><button type="button" class="cta" data-action="confirm-reset">确认重置</button>');
  if (action === 'confirm-reset') {
    cancelPassiveAction();
    state.user = ''; state.pendingUsername = ''; state.avatar = 'default'; state.customAvatar = null; state.customAvatarSource = null; state.passwordUpdated = false; state.profile = initialProfile();
    state.loginProfileGuideShown = false;
    state.legalAgreed = true;
    state.pendingLoginProfileGuide = false;
    profileHealthFlow = null;
    pendingGateContext = null;
    pendingPostNavigateAction = null;
    pendingLegalAction = null;
    legalReturnContext = null;
    pendingAuthDraft = null;
    state.passivePreference = false;
    state.backgroundPermissionEnabled = false;
    state.language = 'zh-CN'; state.feedbackDraft = { category: 'suggestion', contact: '', content: '' }; state.feedbackHistory = initialFeedbackHistory();
    state.skippedMeasurementGuides.clear();
    state.skippedChestPlacementGuide = false;
    measurementTarget = null;
    historyResultContext = null;
    state.history = initialHistory();
    state.historyRecords = initialHistoryRecords();
    registeredNames = new Set(); navigate('home'); toast('演示状态已重置', 'success');
  }
}

/** 本地认证演示只验证输入完整性；不替代真实服务端的密码检查。 */
function submitAuth(form, mode) {
  if (pendingAuthAction) return;
  const username = form.querySelector(`#${mode}-username`);
  const password = form.querySelector(`#${mode}-password`);
  const error = form.querySelector('.auth-error');
  const name = username.value.trim();
  let message = '';
  let invalidInput;
  if (!name) { message = '请输入用户名'; invalidInput = username; }
  else if (!password.value) { message = '请输入密码'; invalidInput = password; }
  else if (mode === 'register' && password.value !== form.querySelector('#register-confirm').value) {
    message = '两次输入的密码不一致'; invalidInput = form.querySelector('#register-confirm');
  } else if (mode === 'register' && registeredNames.has(name)) { message = '当前演示中已注册此用户名'; invalidInput = username; }
  form.querySelectorAll('[aria-invalid]').forEach((input) => input.removeAttribute('aria-invalid'));
  if (message) {
    error.hidden = false; error.textContent = message;
    invalidInput.setAttribute('aria-invalid', 'true');
    invalidInput.setAttribute('aria-describedby', error.id);
    invalidInput.focus(); return;
  }
  error.hidden = true;
  const agreeInput = form.querySelector(`[data-auth-agreement="${mode}"]`);
  if (agreeInput && !agreeInput.checked) {
    openAuthLegalConfirmDialog(mode);
    return;
  }
  state.legalAgreed = true;
  startAuthAction(form.querySelector('[type="submit"]'), mode === 'register' ? '注册中…' : '登录中…', mode === 'register' ? '正在注册…' : '正在登录…', () => {
    if (mode === 'register') {
      registeredNames.add(name); state.pendingUsername = name;
      form.reset(); navigate('login'); toast('演示注册完成，请登录；未创建真实账号', 'success');
    } else {
      state.user = name; state.pendingUsername = name;
      form.reset();
      const needsGuide = !state.loginProfileGuideShown && !getHealthProfileCompleteness(state.profile).isComplete;
      state.pendingLoginProfileGuide = needsGuide;
      navigate('home');
      if (!needsGuide) toast('已登录演示账户', 'success', { showLabel: false });
    }
  });
}

/** 校验修改账号表单（需验证当前账号与密码），成功后更新账号并退出登录。 */
function submitProfileUsername(form) {
  const currentUsernameInput = form.querySelector('#profile-current-username');
  const currentPasswordInput = form.querySelector('#profile-username-password');
  const newUsernameInput = form.querySelector('#profile-new-username');
  const error = form.querySelector('.auth-error');
  const expectedUsername = state.user || state.profile.name || '小安';
  const currentUsername = currentUsernameInput.value.trim();
  const nextUsername = newUsernameInput.value.trim();
  let message = '';
  let invalidInput;
  if (!currentUsername) {
    message = '请输入当前账号';
    invalidInput = currentUsernameInput;
  } else if (currentUsername !== expectedUsername) {
    message = '当前账号输入不正确';
    invalidInput = currentUsernameInput;
  } else if (!currentPasswordInput.value) {
    message = '请输入当前密码';
    invalidInput = currentPasswordInput;
  } else if (!nextUsername) {
    message = '请输入新账号';
    invalidInput = newUsernameInput;
  } else if (nextUsername === expectedUsername) {
    message = '新账号不能与当前账号相同';
    invalidInput = newUsernameInput;
  } else if (registeredNames.has(nextUsername)) {
    message = '该账号已被占用';
    invalidInput = newUsernameInput;
  }
  form.querySelectorAll('[aria-invalid]').forEach((input) => {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  });
  if (message) {
    error.hidden = false;
    error.textContent = message;
    invalidInput.setAttribute('aria-invalid', 'true');
    invalidInput.setAttribute('aria-describedby', error.id);
    invalidInput.focus();
    return;
  }
  error.hidden = true;
  if (registeredNames.has(expectedUsername)) {
    registeredNames.delete(expectedUsername);
  }
  registeredNames.add(nextUsername);
  state.pendingUsername = nextUsername;
  state.user = '';
  navigate('login');
  toast('账号已修改，请使用新账号重新登录', 'success', { showLabel: false });
}

/** 校验修改密码表单，成功后标记密码已更新并退出登录。 */
function submitProfilePassword(form) {
  const currentPassword = form.querySelector('#profile-current-password');
  const newPassword = form.querySelector('#profile-new-password');
  const confirmPassword = form.querySelector('#profile-confirm-password');
  const error = form.querySelector('.auth-error');
  let message = '';
  let invalidInput;
  if (!currentPassword.value) {
    message = '请输入当前密码';
    invalidInput = currentPassword;
  } else if (!newPassword.value) {
    message = '请输入新密码';
    invalidInput = newPassword;
  } else if (newPassword.value === currentPassword.value) {
    message = '新密码不能与当前密码相同';
    invalidInput = newPassword;
  } else if (!confirmPassword.value) {
    message = '请再次输入新密码';
    invalidInput = confirmPassword;
  } else if (newPassword.value !== confirmPassword.value) {
    message = '两次输入的新密码不一致';
    invalidInput = confirmPassword;
  }
  form.querySelectorAll('[aria-invalid]').forEach((input) => {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  });
  if (message) {
    error.hidden = false;
    error.textContent = message;
    invalidInput.setAttribute('aria-invalid', 'true');
    invalidInput.setAttribute('aria-describedby', error.id);
    invalidInput.focus();
    return;
  }
  error.hidden = true;
  state.passwordUpdated = true;
  state.pendingUsername = state.user || state.profile.name || '小安';
  state.user = '';
  navigate('login');
  toast('密码已修改，请使用新密码重新登录', 'success', { showLabel: false });
}

/** 表单提交仅修改演示状态，不发送网络请求。 */
function onSubmit(event) {
  const form = event.target;
  if (!form.matches('form[data-form]')) return;
  event.preventDefault();
  if (['login', 'register'].includes(form.dataset.form)) return submitAuth(form, form.dataset.form);
  if (form.dataset.form === 'profile-account-username') return submitProfileUsername(form);
  if (form.dataset.form === 'profile-account-password') return submitProfilePassword(form);
  if (form.dataset.form === 'profile-health') {
    if (!form.reportValidity()) return;
    const flow = profileHealthFlow;
    if (flow?.mode === 'gate' || flow?.mode === 'guide') {
      const check = validateRequiredHealthForm(form);
      if (!check.ok) return;
    }
    const data = new FormData(form);
    if (!data.has('gender')) data.set('gender', '0');
    state.profile = applyProfilePatch(state.profile, createProfilePatch(data, state.profile));
    profileHealthFlow = null;
    const completeness = getHealthProfileCompleteness(state.profile);
    if (flow?.mode === 'gate') {
      resumePendingGateTarget(flow);
      return;
    }
    if (flow?.mode === 'guide') {
      navigate(flow.returnRoute || 'home');
      toast('健康资料已完善', 'success', { showLabel: false });
      return;
    }
    navigate('profile');
    toast(completeness.isComplete ? '健康资料已保存' : '健康资料已保存，补全基本体征后可检测', 'success', { showLabel: false });
  }
}

/** 桌面树形导航保留根节点、分类分支和页面叶节点，基础页面标题取自 routes。 */
const navigationGroups = [
  { label: '主界面', children: ['home', 'functions', 'trends', 'account'] },
  { label: '账户', children: ['login', 'register'] },
  { label: '启动展示', children: ['desktop', 'welcome', 'update'] },
  { label: '首次体验', children: ['legal-consent', 'onboarding', 'privacy'] },
];
/** 功能说明与业务入口共用路由，侧栏标签独立于页面标题。 */
const functionPreviewRoutes = [
  { route: 'measure-face', label: '面部检测引导', measurement: 'face-measurement' },
  { route: 'measure-fingertip', label: '指尖检测引导', measurement: 'fingertip-measurement' },
  { route: 'measure-chest', label: '血压检测引导', measurement: 'blood-pressure-measurement' },
];

/** 检测及详细结果的父入口直接展示成功样例，其他状态作为各自子节点。 */
function measurementPreviewNode({ route, label, measurement }) {
  const report = measurement.replace('-measurement', '-results');
  const reportNode = measurement === 'face-measurement' ? '' : `<li><a href="#${report}">详细结果</a>${statePreviewChildren(report)}</li>`;
  const children = measurement === 'face-measurement' ? '' : statePreviewChildren(measurement, reportNode);
  return `<li><a href="#${route}">${label}</a><ul class="demo-measure-views"><li><a href="#${statePreviewRoute(measurement, 'success')}">${routes[measurement]}</a>${children}</li></ul></li>`;
}

/** 主页面的成功入口保留在原层级，状态预览与原有账户、功能分支分开组合。 */
function pageNavigationNode(route) {
  if (route === 'update') return updateNavigationNode();
  if (route === 'legal-consent') return '<li><a href="#legal-consent">协议弹窗</a></li>';
  if (route === 'login') return `<li><a href="#login">${routes.login}</a><ul class="demo-derived-views"><li><a href="#login-legal-confirm" aria-label="登录，未勾选确认">未勾选确认</a></li></ul></li>`;
  if (route === 'home') return `<li><a href="#home-logged-in">${routes.home}</a>${statePreviewChildren(route, '<li><a href="#home-guest" aria-label="健康，未登录">未登录</a></li><li><a href="#home-profile-guide" aria-label="健康，完善引导">完善引导</a></li>')}</li>`;
  if (route === 'trends') return `<li><a href="#trends">${routes.trends}</a>${statePreviewChildren(route)}</li>`;
  if (route === 'functions') return `<li><a href="#functions">${routes.functions}</a><ul class="demo-function-views">${functionPreviewRoutes.map(measurementPreviewNode).join('')}<li><a href="#functions-profile-gate" aria-label="功能，检测前拦截">检测前拦截</a></li></ul></li>`;
  if (route === 'account') return `<li><a href="#account">${routes.account}</a><ul class="demo-derived-views"><li><a href="#account-guest" aria-label="我的，未登录">未登录</a></li><li><a href="#account-logged-in" aria-label="我的，已登录">已登录</a><ul class="demo-derived-views"><li><a href="#profile" aria-label="我的，已登录，个人资料">个人资料</a><ul class="demo-derived-views"><li><a href="#profile-account" aria-label="个人资料，编辑账号资料">账号资料</a></li><li><a href="#profile-health" aria-label="个人资料，编辑健康资料">健康资料</a></li></ul></li></ul></li><li><a href="#history-records" aria-label="我的，历史记录">历史记录</a></li><li><a href="#permission-settings" aria-label="我的，权限设置">权限设置</a></li><li><a href="#feedback" aria-label="我的，意见反馈">意见反馈</a></li><li><a href="#about" aria-label="我的，关于">关于</a><ul class="demo-derived-views"><li><a href="#about-terms" aria-label="关于，用户协议">用户协议</a></li><li><a href="#about-privacy" aria-label="关于，隐私政策">隐私政策</a></li></ul></li></ul></li>`;
  return `<li><a href="#${route}">${routes[route]}</a></li>`;
}
document.querySelector('.demo-routes').innerHTML = `<div class="demo-nav-root">页面</div><div class="demo-nav-branches">${navigationGroups.map((group, index) =>
  `<section class="demo-nav-group" aria-labelledby="demo-group-${index}"><h2 id="demo-group-${index}">${group.label}</h2><ul>${group.children.map(pageNavigationNode).join('')}</ul></section>`,
).join('')}</div>`;
document.querySelector('.demo-routes').addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  const targetKey = link.getAttribute('href').slice(1);
  suppressNextRouteTransition = isDerivedStatePreview(stateViews[targetKey]);
});
document.addEventListener('click', onClick);
document.addEventListener('submit', onSubmit);
document.addEventListener('change', (event) => {
  const target = event.target;
  if (target.matches('[data-setting="passivePreference"]')) return requestPassivePreference(target);
  if (target.matches('[data-setting]')) state[target.dataset.setting] = target.checked;
  if (target.matches('[data-skip-guide]')) {
    const kind = target.dataset.skipGuide;
    if (target.checked) state.skippedMeasurementGuides.add(kind);
    else state.skippedMeasurementGuides.delete(kind);
  }
});
document.querySelector('.sheet-close').addEventListener('click', closeSheet);
sheetOverlay.addEventListener('click', (event) => {
  if (event.target === sheetOverlay && sheet.dataset.confirmOnly !== 'true') closeSheet();
});
toastOverlay.addEventListener('click', (event) => {
  if (event.target === toastOverlay && toastOverlay.dataset.dismissOnBackdrop === 'true') closeToast();
});
sheet.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    if (sheet.dataset.confirmOnly !== 'true') closeSheet();
  }
  if (event.key !== 'Tab') return;
  const controls = [...sheet.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')]
    .filter((element) => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length);
  const first = controls[0];
  const last = controls.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
window.addEventListener('hashchange', render);
window.addEventListener('pagehide', cancelPassiveAction);
window.addEventListener('beforeunload', cancelPassiveAction);
render();
