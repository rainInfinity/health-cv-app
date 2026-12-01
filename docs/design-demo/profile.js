/** 个人资料展示页、账号资料编辑页、健康资料编辑页及 ProfilePatchRequest 局部更新语义。 */
import { escapeHtml, icon } from './ui.js';
import { mountWheelPicker } from './wheel-picker.js';
import { mountBirthDatePicker } from './birth-date-picker.js';
import { mountAvatarCropper } from './avatar-cropper.js';

const MAX_MEDICAL_HISTORY_LENGTH = 200;

const DECIMAL_OPTIONS = Array.from({ length: 10 }, (_, index) => ({
  value: String(index),
  label: `.${index}`,
}));

/** 生成连续整数选项列表，供身高和体重滚轮复用。 */
function integerOptions(min, max) {
  return Array.from({ length: max - min + 1 }, (_, index) => {
    const value = String(min + index);
    return { value, label: value };
  });
}

const HEIGHT_INT_OPTIONS = integerOptions(100, 230);
const WEIGHT_INT_OPTIONS = integerOptions(25, 200);

/** 演示头像预设（7 项预设与最后 1 项自定义组成两行四列），使用项目主题色与线性图形。 */
export const AVATAR_PRESETS = [
  {
    id: 'default',
    label: '默认头像',
    tone: 'teal',
    svg: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  },
  {
    id: 'mint',
    label: '清风',
    tone: 'mint',
    svg: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/>',
  },
  {
    id: 'sky',
    label: '微澜',
    tone: 'blue',
    svg: '<path d="M12 3.5C8.5 8 6 11.2 6 14.2a6 6 0 0 0 12 0C18 11.2 15.5 8 12 3.5Z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2"/>',
  },
  {
    id: 'rose',
    label: '暖心',
    tone: 'rose',
    svg: '<path d="M20.4 6.2a4.8 4.8 0 0 0-6.8 0L12 7.8l-1.6-1.6a4.8 4.8 0 0 0-6.8 6.8l1.6 1.6L12 21l6.8-6.4 1.6-1.6a4.8 4.8 0 0 0 0-6.8Z"/>',
  },
  {
    id: 'leaf',
    label: '翠叶',
    tone: 'mint',
    svg: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  },
  {
    id: 'sun',
    label: '晴光',
    tone: 'teal',
    svg: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  },
  {
    id: 'moon',
    label: '星月',
    tone: 'blue',
    svg: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  },
];

/** 自定义头像未上传时的占位上传图标。 */
const CUSTOM_AVATAR_ICON_SVG = '<path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>';

/** 根据预设 ID 或自定义图片渲染圆形头像内容，供「我的」与资料页共用。 */
export function renderAvatarGraphic(avatarId = 'default', className = 'icon', customAvatar = null) {
  if (avatarId === 'custom' && customAvatar) {
    return `<img class="avatar-custom-image" src="${escapeHtml(customAvatar)}" alt="">`;
  }
  const preset = AVATAR_PRESETS.find((item) => item.id === avatarId) || AVATAR_PRESETS[0];
  return `<svg class="${escapeHtml(className)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${preset.svg}</svg>`;
}

/** 获取头像对应的配色标识；自定义图片使用独立容器态避免透出预设底色。 */
export function avatarTone(avatarId = 'default', customAvatar = null) {
  if (avatarId === 'custom' && customAvatar) return 'custom';
  return (AVATAR_PRESETS.find((item) => item.id === avatarId) || AVATAR_PRESETS[0]).tone;
}

/** 复用旧项目 IconMale／IconFemale 的原始 SVG 路径，配合主题色用于性别展示与单选。 */
function genderSymbolIcon(kind, className = 'gender-symbol') {
  if (kind === 'male') {
    return `<svg class="${escapeHtml(className)}" viewBox="0 0 1024 1024" aria-hidden="true">
      <circle cx="512" cy="512" r="456" fill="var(--surface)"/>
      <path d="M346.80000031 455.6a169.96000031 169.96000031 0 1 0 240.39999938 240.40000031c66.40000031-66.40000031 66.40000031-174 0-240.40000031s-174-66-240.39999938 0z" fill="currentColor"/>
      <path d="M512 32C246.8 32 32 246.8 32 512s214.8 480 480 480 480-214.8 480-480S777.2 32 512 32z m267.6 421.2c0 16.39999969-13.60000031 30-30 30s-30-13.60000031-30-30V365.6l-71.20000031 71.20000031c30.79999969 40.00000031 48.40000031 88.00000031 48.40000031 139.2 0 61.60000031-24 119.20000031-67.2 162.79999969-44.80000031 44.80000031-103.60000031 67.2-162.79999969 67.2s-117.6-22.39999969-162.80000062-67.2c-43.60000031-43.60000031-67.2-101.20000031-67.2-162.79999969s24-119.20000031 67.2-162.80000062 101.20000031-67.2 162.80000062-67.2c51.19999969 0 99.6 17.59999969 139.2 48.40000031l71.19999938-71.20000031h-87.6c-16.39999969 0-30-13.60000031-30-30s13.60000031-30 30-30h156c18.79999969 0 34.00000031 15.19999969 34.00000031 34.00000031v156z" fill="currentColor"/>
    </svg>`;
  }
  return `<svg class="${escapeHtml(className)}" viewBox="0 0 1024 1024" aria-hidden="true">
    <circle cx="512" cy="512" r="456" fill="var(--surface)"/>
    <path d="M512 40c260.672 0 472 211.328 472 472S772.672 984 512 984 40 772.672 40 512 251.328 40 512 40z m-104 535.456l-34.08 34.048-81.792-81.824-1.216-1.216a28.864 28.864 0 0 0-39.584 42.016l81.76 81.76-81.6 81.728a28.896 28.896 0 0 0 40.832 40.832l81.6-81.664 81.504 81.504 1.216 1.216a28.864 28.864 0 0 0 39.584-42.016l-81.472-81.504 34.08-34.08a207.744 207.744 0 0 0 250.272-0.16c91.616-69.184 109.792-199.552 40.64-291.168s-199.488-109.824-291.072-40.64a207.936 207.936 0 0 0-40.64 291.168z m59.744-19.136c-58.624-58.624-58.624-153.696-0.032-212.352s153.664-58.656 212.288-0.032c58.624 58.624 58.624 153.696 0.032 212.352s-153.664 58.656-212.288 0.032z" fill="currentColor"/>
  </svg>`;
}

/** 资料项线性图标，统一 24px 视图与 1.8 线宽。 */
function fieldIcon(name) {
  const paths = {
    account: '<circle cx="12" cy="8" r="4"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    badge: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M6.5 15.5c.8-1 1.6-1.5 2.5-1.5s1.7.5 2.5 1.5M14 10h4M14 14h3"/>',
    gender: '<circle cx="10" cy="14" r="4.5"/><path d="m13.5 10.5 5-5M14.5 5.5h4v4"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    ruler: '<path d="M16 3v18M8 3h8v18H8zM8 8h3M8 12h4M8 16h3"/>',
    scale: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 11a4.5 4.5 0 0 1 7 0l-3.5 4-3.5-4Z"/>',
    heart: '<path d="M19.5 6.8a4.6 4.6 0 0 0-6.5 0L12 7.8l-1-1a4.6 4.6 0 0 0-6.5 6.5L12 20.5l7.5-7.2a4.6 4.6 0 0 0 0-6.5Z"/>',
    droplet: '<path d="M12 3.5C8.5 8 6 11.2 6 14.2a6 6 0 0 0 12 0C18 11.2 15.5 8 12 3.5Z"/>',
    note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    camera: '<path d="M4 8h3l1.5-2h7L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="14" r="3"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".8" fill="currentColor" stroke="none"/>',
  };
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.account}</svg>`;
}

/** 初始资料仅为本地示例；病史默认选中“无”（false）。 */
export function initialProfile() {
  return {
    /** 姓名或称呼；null 表示未填写。 */
    name: '小安',
    /** 0 未知、1 男、2 女。 */
    gender: 0,
    /** YYYY-MM-DD 日期，null 表示未填写。 */
    birthDate: null,
    /** cm，保存十进制字符串或 null。 */
    heightCm: null,
    /** kg，保存十进制字符串或 null。 */
    weightKg: null,
    /** 用户自述的其他病史；null 表示未填写。 */
    medicalHistory: null,
    /** 仅以 true／false 记录明确回答，不清楚时删除对应键；默认“无”。 */
    historyJson: {
      isHypertensive: false,
      isDiabetic: false,
    },
  };
}

/** 构造个人资料及子编辑页共用的手机页面壳。 */
function buildProfileShell({ title, backAction, backLabel, rootId, pageClass = 'profile-page' }) {
  return `
<div class="phone ${pageClass}">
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

/** 个人资料展示页骨架。 */
export const profilePage = buildProfileShell({
  title: '个人资料',
  backAction: 'account-route',
  backLabel: '返回我的',
  rootId: 'profile-root',
  pageClass: 'profile-page profile-edit-page',
});

/** 编辑账号资料页骨架。 */
export const profileAccountPage = buildProfileShell({
  title: '编辑账号资料',
  backAction: 'personal-profile',
  backLabel: '返回个人资料',
  rootId: 'profile-account-root',
  pageClass: 'profile-page profile-edit-page',
});

/** 编辑健康资料页骨架。 */
export const profileHealthPage = buildProfileShell({
  title: '编辑健康资料',
  backAction: 'personal-profile',
  backLabel: '返回个人资料',
  rootId: 'profile-health-root',
  pageClass: 'profile-page profile-edit-page',
});

/** 将身高或体重格式化为带单位的展示文本。 */
function formatMeasure(value, unit) {
  if (value === null || value === undefined || String(value).trim() === '') return '未填写';
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '未填写';
  return `${parsed.toFixed(1)} ${unit}`;
}

/** 将病史三态值格式化为展示文本与样式标记。 */
function formatHistoryStatus(value) {
  if (value === true) return { text: '有', tone: 'yes' };
  if (value === false) return { text: '无', tone: 'no' };
  return { text: '不清楚', tone: 'unknown' };
}

/** 将已保存的身高或体重拆分为整数与十分位，缺失时定位到默认初值。 */
function splitDecimalValue(value, min, max, fallbackInt) {
  const parsed = Number(value);
  if (value === null || value === undefined || String(value).trim() === '' || !Number.isFinite(parsed)) {
    return { whole: String(fallbackInt), decimal: '0' };
  }
  const tenths = Math.round(parsed * 10);
  const clampedWhole = Math.max(min, Math.min(max, Math.floor(tenths / 10)));
  const decimal = Math.max(0, Math.min(9, tenths % 10));
  return { whole: String(clampedWhole), decimal: String(decimal) };
}

/** 渲染个人资料只读展示页：双卡片含图标展示，分别提供进入账号与健康编辑页的入口。 */
export function mountProfileOverview(root, { profile, username, avatarId, customAvatar = null, passwordUpdated }) {
  const container = root.querySelector('#profile-root');
  const accountName = username || profile.name || '小安';
  const nameText = profile.name || '未填写';
  const birthText = profile.birthDate || '未填写';
  const heightText = formatMeasure(profile.heightCm, 'cm');
  const weightText = formatMeasure(profile.weightKg, 'kg');
  const hypertensive = formatHistoryStatus(profile.historyJson?.isHypertensive);
  const diabetic = formatHistoryStatus(profile.historyJson?.isDiabetic);
  const historyNote = profile.medicalHistory || '';
  const genderValue = Number(profile.gender);
  const genderDisplay = genderValue === 1
    ? `<span class="profile-gender-badge is-male">${genderSymbolIcon('male')}<span>男</span></span>`
    : genderValue === 2
      ? `<span class="profile-gender-badge is-female">${genderSymbolIcon('female')}<span>女</span></span>`
      : '<span class="profile-row-value is-empty">未填写</span>';

  container.innerHTML = `<div class="profile-overview">
    <section class="profile-overview-hero" aria-label="当前头像">
      <div class="profile-avatar is-hero is-${avatarTone(avatarId, customAvatar)}" aria-hidden="true">${renderAvatarGraphic(avatarId, 'icon', customAvatar)}</div>
    </section>

    <div class="profile-flat-group">
      <div class="profile-flat-head">
        <h2 class="profile-flat-title" id="profile-account-heading">账号资料</h2>
        <button type="button" class="profile-edit-entry" data-action="profile-account-route" aria-label="编辑账号资料">${fieldIcon('edit')}<span>编辑</span></button>
      </div>
      <section class="profile-flat-section" aria-labelledby="profile-account-heading">
        <div class="profile-display-list">
          <div class="profile-display-row">
            <span class="profile-item-icon is-teal" aria-hidden="true">${fieldIcon('account')}</span>
            <span class="profile-row-label">账号</span>
            <span class="profile-row-value">${escapeHtml(accountName)}</span>
          </div>
          <div class="profile-display-row">
            <span class="profile-item-icon is-blue" aria-hidden="true">${fieldIcon('lock')}</span>
            <span class="profile-row-label">密码</span>
            <span class="profile-row-value profile-password-mask">${passwordUpdated ? '已更新 · ••••••••' : '••••••••'}</span>
          </div>
        </div>
      </section>
    </div>

    <div class="profile-flat-group">
      <div class="profile-flat-head">
        <h2 class="profile-flat-title" id="profile-health-heading">健康资料</h2>
        <button type="button" class="profile-edit-entry" data-action="profile-health-route" aria-label="编辑健康资料">${fieldIcon('edit')}<span>编辑</span></button>
      </div>
      <section class="profile-flat-section" aria-labelledby="profile-health-heading">
        <div class="profile-display-list">
          <div class="profile-display-row">
            <span class="profile-item-icon is-teal" aria-hidden="true">${fieldIcon('badge')}</span>
            <span class="profile-row-label">姓名／称呼</span>
            <span class="profile-row-value${nameText === '未填写' ? ' is-empty' : ''}">${escapeHtml(nameText)}</span>
          </div>
          <div class="profile-display-row">
            <span class="profile-item-icon is-blue" aria-hidden="true">${fieldIcon('gender')}</span>
            <span class="profile-row-label">性别</span>
            ${genderDisplay}
          </div>
          <div class="profile-display-row">
            <span class="profile-item-icon is-mint" aria-hidden="true">${fieldIcon('calendar')}</span>
            <span class="profile-row-label">出生日期</span>
            <span class="profile-row-value${birthText === '未填写' ? ' is-empty' : ''}">${escapeHtml(birthText)}</span>
          </div>
          <div class="profile-display-row">
            <span class="profile-item-icon is-teal" aria-hidden="true">${fieldIcon('ruler')}</span>
            <span class="profile-row-label">身高</span>
            <span class="profile-row-value${heightText === '未填写' ? ' is-empty' : ''}">${escapeHtml(heightText)}</span>
          </div>
          <div class="profile-display-row">
            <span class="profile-item-icon is-mint" aria-hidden="true">${fieldIcon('scale')}</span>
            <span class="profile-row-label">体重</span>
            <span class="profile-row-value${weightText === '未填写' ? ' is-empty' : ''}">${escapeHtml(weightText)}</span>
          </div>
        </div>

        <div class="profile-history-block">
          <h3>病史情况</h3>
          <div class="profile-display-list">
            <div class="profile-display-row">
              <span class="profile-item-icon is-rose" aria-hidden="true">${fieldIcon('heart')}</span>
              <span class="profile-row-label">高血压病史</span>
              <span class="profile-status-pill is-${hypertensive.tone}">${hypertensive.text}</span>
            </div>
            <div class="profile-display-row">
              <span class="profile-item-icon is-rose" aria-hidden="true">${fieldIcon('droplet')}</span>
              <span class="profile-row-label">糖尿病病史</span>
              <span class="profile-status-pill is-${diabetic.tone}">${diabetic.text}</span>
            </div>
          </div>
          <div class="profile-note-display">
            <div class="profile-note-display-head">
              <span class="profile-item-icon is-neutral" aria-hidden="true">${fieldIcon('note')}</span>
              <span>其他病史</span>
            </div>
            <p class="profile-note-display-body${historyNote ? '' : ' is-empty'}">${historyNote ? escapeHtml(historyNote) : '未填写'}</p>
          </div>
        </div>
      </section>
    </div>
  </div>`;
}

/** 挂载账号资料编辑页：头像抽屉即时保存，支持自定义头像裁剪缩放，账号与登录密码互斥展开独立提交。 */
export function mountProfileAccountEdit(root, { username, avatarId, customAvatar = null, customAvatarSource = null, onAvatarChange, openSheet, closeSheet }) {
  const container = root.querySelector('#profile-account-root');
  const currentAccount = username || '小安';
  let selectedAvatar = avatarId || 'default';
  let selectedCustomAvatar = customAvatar || null;
  let selectedCustomSource = customAvatarSource || customAvatar || null;
  let activePanel = null;

  container.innerHTML = `<div class="profile-edit-form">
    <section class="profile-edit-hero" aria-label="头像设置">
      <div class="account-avatar-editor">
        <button type="button" class="account-avatar-trigger" data-account-action="pick-avatar" aria-label="更换头像">
          <span class="profile-avatar is-hero is-${avatarTone(selectedAvatar, selectedCustomAvatar)}" data-avatar-preview>${renderAvatarGraphic(selectedAvatar, 'icon', selectedCustomAvatar)}</span>
          <span class="account-avatar-badge" aria-hidden="true">${fieldIcon('camera')}</span>
        </button>
        <button type="button" class="account-avatar-link" data-account-action="pick-avatar">点击更换头像</button>
      </div>
    </section>

    <div class="profile-flat-group">
      <h2 class="profile-flat-title" id="account-edit-cred-heading">账号与安全</h2>
      <section class="profile-flat-section" aria-labelledby="account-edit-cred-heading">
        <div class="account-security-block">
          <div class="account-security-row">
            <div class="account-security-copy">
              <span class="account-security-label">账号</span>
              <span class="account-security-hint">当前账号：${escapeHtml(currentAccount)}</span>
            </div>
            <button type="button" class="account-security-toggle" data-account-action="toggle-panel" data-panel="account" aria-expanded="false">修改账号</button>
          </div>
          <form class="account-panel-form" data-form="profile-account-username" data-account-panel="account" hidden novalidate>
            <p class="account-panel-tip">修改账号需验证当前账号与密码，修改成功后将自动退出登录。</p>
            <div class="account-field">
              <label for="profile-current-username">当前账号</label>
              <input id="profile-current-username" class="auth-input" type="text" name="currentUsername" maxlength="150" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="请输入当前账号">
            </div>
            <div class="account-field">
              <label for="profile-username-password">当前密码</label>
              <div class="auth-input-wrap">
                <input id="profile-username-password" class="auth-input password" name="currentPassword" type="password" autocomplete="current-password" placeholder="请输入当前密码">
                <button type="button" class="password-toggle" data-action="toggle-password" data-password="profile-username-password" aria-label="显示当前密码" aria-pressed="false">${fieldIcon('eye')}</button>
              </div>
            </div>
            <div class="account-field">
              <label for="profile-new-username">新账号</label>
              <input id="profile-new-username" class="auth-input" type="text" name="newUsername" maxlength="150" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="请输入新账号">
            </div>
            <p class="auth-error" id="error-profile-username" role="alert" hidden></p>
            <button type="submit" class="cta account-panel-submit">确认修改账号</button>
          </form>
        </div>

        <div class="account-security-block">
          <div class="account-security-row">
            <div class="account-security-copy">
              <span class="account-security-label">登录密码</span>
              <span class="account-security-hint">定期更新密码有助于保护账号安全</span>
            </div>
            <button type="button" class="account-security-toggle" data-account-action="toggle-panel" data-panel="password" aria-expanded="false">修改密码</button>
          </div>
          <form class="account-panel-form" data-form="profile-account-password" data-account-panel="password" hidden novalidate>
            <p class="account-panel-tip">修改密码成功后将自动退出登录，请使用新密码重新登录。</p>
            <div class="account-field">
              <label for="profile-current-password">当前密码</label>
              <div class="auth-input-wrap">
                <input id="profile-current-password" class="auth-input password" name="currentPassword" type="password" autocomplete="current-password" placeholder="请输入当前密码">
                <button type="button" class="password-toggle" data-action="toggle-password" data-password="profile-current-password" aria-label="显示当前密码" aria-pressed="false">${fieldIcon('eye')}</button>
              </div>
            </div>
            <div class="account-field">
              <label for="profile-new-password">新密码</label>
              <div class="auth-input-wrap">
                <input id="profile-new-password" class="auth-input password" name="newPassword" type="password" autocomplete="new-password" placeholder="请输入新密码">
                <button type="button" class="password-toggle" data-action="toggle-password" data-password="profile-new-password" aria-label="显示新密码" aria-pressed="false">${fieldIcon('eye')}</button>
              </div>
            </div>
            <div class="account-field">
              <label for="profile-confirm-password">确认新密码</label>
              <div class="auth-input-wrap">
                <input id="profile-confirm-password" class="auth-input password" name="confirmPassword" type="password" autocomplete="new-password" placeholder="请再次输入新密码">
                <button type="button" class="password-toggle" data-action="toggle-password" data-password="profile-confirm-password" aria-label="显示确认密码" aria-pressed="false">${fieldIcon('eye')}</button>
              </div>
            </div>
            <p class="auth-error" id="error-profile-password" role="alert" hidden></p>
            <button type="submit" class="cta account-panel-submit">确认修改密码</button>
          </form>
        </div>
      </section>
    </div>
  </div>`;

  const avatarPreview = container.querySelector('[data-avatar-preview]');
  const panelForms = {
    account: container.querySelector('[data-account-panel="account"]'),
    password: container.querySelector('[data-account-panel="password"]'),
  };
  const toggleButtons = {
    account: container.querySelector('[data-account-action="toggle-panel"][data-panel="account"]'),
    password: container.querySelector('[data-account-action="toggle-panel"][data-panel="password"]'),
  };
  const defaultLabels = { account: '修改账号', password: '修改密码' };

  /** 清空指定展开表单的输入、密码显隐态和错误提示。 */
  function resetPanelForm(form) {
    form.reset();
    form.querySelectorAll('input[data-password], input.password').forEach((input) => {
      input.type = 'password';
    });
    form.querySelectorAll('.password-toggle').forEach((button) => {
      button.setAttribute('aria-pressed', 'false');
    });
    form.querySelectorAll('[aria-invalid]').forEach((input) => {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    });
    const error = form.querySelector('.auth-error');
    if (error) {
      error.hidden = true;
      error.textContent = '';
    }
  }

  /** 互斥切换账号与密码展开区，确保同一时间至多展开一个表单。 */
  function setActivePanel(nextPanel) {
    activePanel = activePanel === nextPanel ? null : nextPanel;
    for (const key of ['account', 'password']) {
      const open = activePanel === key;
      const form = panelForms[key];
      const button = toggleButtons[key];
      form.hidden = !open;
      button.textContent = open ? '取消修改' : defaultLabels[key];
      button.setAttribute('aria-expanded', String(open));
      if (!open) resetPanelForm(form);
    }
    if (activePanel) panelForms[activePanel].querySelector('input')?.focus();
  }

  /** 更新页面头像预览并通知外层即时保存。 */
  function applyAvatar(nextId, nextCustomAvatar = selectedCustomAvatar, nextCustomSource = selectedCustomSource) {
    selectedAvatar = nextId;
    selectedCustomAvatar = nextCustomAvatar;
    selectedCustomSource = nextCustomSource;
    avatarPreview.className = `profile-avatar is-hero is-${avatarTone(nextId, selectedCustomAvatar)}`;
    avatarPreview.innerHTML = renderAvatarGraphic(nextId, 'icon', selectedCustomAvatar);
    onAvatarChange?.({
      avatarId: nextId,
      customAvatar: selectedCustomAvatar,
      customAvatarSource: selectedCustomSource,
    });
  }

  /** 打开自定义头像选图、裁剪与缩放弹窗；取消回到头像抽屉，确认直接应用新头像。 */
  function openCustomAvatarModal(returnDraftAvatar) {
    const sheetContent = document.querySelector('#sheet-content');
    let disposeCropper;
    openSheet('自定义头像', '<div data-avatar-cropper></div>', {
      layout: 'avatar-crop',
      onClose: () => {
        disposeCropper?.();
        disposeCropper = undefined;
      },
    });
    disposeCropper = mountAvatarCropper(sheetContent.querySelector('[data-avatar-cropper]'), {
      initialSource: selectedCustomSource,
      onCancel: () => openAvatarPicker(returnDraftAvatar),
      onConfirm: ({ dataUrl, sourceUrl }) => {
        applyAvatar('custom', dataUrl, sourceUrl);
        closeSheet();
      },
    });
  }

  /** 打开底部头像选择抽屉（两行四列，末项为自定义），确认后立即保存头像。 */
  function openAvatarPicker(initialDraft = selectedAvatar) {
    let draftAvatar = initialDraft;
    const sheetContent = document.querySelector('#sheet-content');
    let onSheetClick;
    const customTileAvatar = selectedCustomAvatar
      ? `<span class="profile-avatar is-large is-custom" aria-hidden="true">${renderAvatarGraphic('custom', 'icon', selectedCustomAvatar)}</span>`
      : `<span class="profile-avatar is-large is-custom-empty" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CUSTOM_AVATAR_ICON_SVG}</svg></span>`;
    openSheet('选择头像', `<div class="avatar-sheet">
      <div class="selection-menu-header">
        <button type="button" data-avatar-sheet-action="cancel">取消</button>
        <h2>选择头像</h2>
        <button type="button" data-avatar-sheet-action="confirm">确认</button>
      </div>
      <div class="avatar-preset-grid" role="radiogroup" aria-label="头像选择">
        ${AVATAR_PRESETS.map((preset) => `<button type="button" class="avatar-preset-option" role="radio" aria-checked="${preset.id === draftAvatar}" data-avatar-choice="${preset.id}">
          <span class="profile-avatar is-large is-${preset.tone}" aria-hidden="true">${renderAvatarGraphic(preset.id)}</span>
          <span>${escapeHtml(preset.label)}</span>
        </button>`).join('')}
        <button type="button" class="avatar-preset-option is-custom-trigger" role="radio" aria-checked="${draftAvatar === 'custom' && Boolean(selectedCustomAvatar)}" data-avatar-choice="custom" aria-haspopup="dialog">
          ${customTileAvatar}
          <span>自定义</span>
        </button>
      </div>
    </div>`, {
      layout: 'wheel',
      onClose: () => {
        if (onSheetClick) sheetContent.removeEventListener('click', onSheetClick);
      },
    });
    onSheetClick = (event) => {
      const choice = event.target.closest('[data-avatar-choice]');
      if (choice && sheetContent.contains(choice)) {
        const nextChoice = choice.dataset.avatarChoice;
        if (nextChoice === 'custom') {
          openCustomAvatarModal(draftAvatar);
          return;
        }
        draftAvatar = nextChoice;
        sheetContent.querySelectorAll('[data-avatar-choice]').forEach((item) => {
          item.setAttribute('aria-checked', String(item.dataset.avatarChoice === draftAvatar));
        });
        return;
      }
      const action = event.target.closest('[data-avatar-sheet-action]')?.dataset.avatarSheetAction;
      if (!action) return;
      if (action === 'confirm') applyAvatar(draftAvatar);
      closeSheet();
    };
    sheetContent.addEventListener('click', onSheetClick);
  }

  function onClick(event) {
    const trigger = event.target.closest('[data-account-action]');
    if (!trigger) return;
    const action = trigger.dataset.accountAction;
    if (action === 'pick-avatar') {
      openAvatarPicker();
      return;
    }
    if (action === 'toggle-panel' && trigger.dataset.panel) {
      setActivePanel(trigger.dataset.panel);
    }
  }

  container.addEventListener('click', onClick);
  return () => {
    container.removeEventListener('click', onClick);
  };
}

/** 生成三态病史分段单选行；顺序为无、有、不清楚，初始样例默认为“无”，已清除项回显“不清楚”。 */
function historySegmentRow(label, key, profile) {
  const value = profile.historyJson?.[key];
  const selectedAnswer = value === true ? 'true' : value === false ? 'false' : 'unknown';
  const options = [
    ['false', '无'],
    ['true', '有'],
    ['unknown', '不清楚'],
  ];
  return `<div class="profile-history-row" role="radiogroup" aria-labelledby="profile-history-${key}">
    <span class="profile-history-label" id="profile-history-${key}">${escapeHtml(label)}</span>
    <div class="profile-tri-segment">
      ${options.map(([answer, text]) => `<label><input type="radio" name="${key}" value="${answer}"${selectedAnswer === answer ? ' checked' : ''}><span>${text}</span></label>`).join('')}
    </div>
  </div>`;
}

/** 渲染健康资料编辑表单（含姓名、图标单选性别、日历出生日期、滚轮身高体重与病史）。 */
export function profileFields(profile) {
  const birthText = profile.birthDate || '未填写';
  const heightText = formatMeasure(profile.heightCm, 'cm');
  const weightText = formatMeasure(profile.weightKg, 'kg');
  const historyText = profile.medicalHistory ?? '';
  const genderValue = Number(profile.gender) || 0;

  return `<form data-form="profile-health" class="profile-edit-form" novalidate>
    <input type="hidden" name="birthDate" value="${escapeHtml(profile.birthDate ?? '')}">
    <input type="hidden" name="heightCm" value="${escapeHtml(profile.heightCm ?? '')}">
    <input type="hidden" name="weightKg" value="${escapeHtml(profile.weightKg ?? '')}">

    <div class="profile-accuracy-tip" role="note">
      ${fieldIcon('info')}
      <span>请按真实情况填写，健康资料准确性会影响检测结果。</span>
    </div>

    <div class="profile-flat-group">
      <h2 class="profile-flat-title" id="health-edit-basic-heading">基本体征</h2>
      <section class="profile-flat-section" aria-labelledby="health-edit-basic-heading">
        <label class="profile-input-row profile-name-row">
          <span>姓名／称呼</span>
          <input type="text" name="name" value="${escapeHtml(profile.name ?? '')}" maxlength="50" autocomplete="name" placeholder="请输入姓名／称呼">
        </label>

        <div class="profile-gender-field" role="radiogroup" aria-labelledby="profile-gender-label">
          <div class="profile-gender-head">
            <span id="profile-gender-label">性别</span>
            <button type="button" class="profile-note-clear" data-profile-action="clear-gender"${genderValue ? '' : ' hidden'}>清除</button>
          </div>
          <div class="profile-gender-choices">
            <label class="profile-gender-option is-male">
              <input type="radio" name="gender" value="1"${genderValue === 1 ? ' checked' : ''}>
              <span class="profile-gender-card">
                <span class="profile-gender-icon" aria-hidden="true">${genderSymbolIcon('male')}</span>
                <strong>男</strong>
              </span>
            </label>
            <label class="profile-gender-option is-female">
              <input type="radio" name="gender" value="2"${genderValue === 2 ? ' checked' : ''}>
              <span class="profile-gender-card">
                <span class="profile-gender-icon" aria-hidden="true">${genderSymbolIcon('female')}</span>
                <strong>女</strong>
              </span>
            </label>
          </div>
        </div>

        <div class="profile-list">
          <button type="button" class="profile-row" data-profile-picker="birthDate" aria-haspopup="dialog">
            <span class="profile-row-label">出生日期</span>
            <span class="profile-row-value${birthText === '未填写' ? ' is-empty' : ''}" data-profile-display="birthDate">${escapeHtml(birthText)}</span>
            ${icon('chevron')}
          </button>
          <button type="button" class="profile-row" data-profile-picker="heightCm" aria-haspopup="dialog">
            <span class="profile-row-label">身高</span>
            <span class="profile-row-value${heightText === '未填写' ? ' is-empty' : ''}" data-profile-display="heightCm">${escapeHtml(heightText)}</span>
            ${icon('chevron')}
          </button>
          <button type="button" class="profile-row" data-profile-picker="weightKg" aria-haspopup="dialog">
            <span class="profile-row-label">体重</span>
            <span class="profile-row-value${weightText === '未填写' ? ' is-empty' : ''}" data-profile-display="weightKg">${escapeHtml(weightText)}</span>
            ${icon('chevron')}
          </button>
        </div>
      </section>
    </div>

    <div class="profile-flat-group">
      <h2 class="profile-flat-title" id="health-edit-history-heading">病史情况</h2>
      <section class="profile-flat-section" aria-labelledby="health-edit-history-heading">
        ${historySegmentRow('高血压病史', 'isHypertensive', profile)}
        ${historySegmentRow('糖尿病病史', 'isDiabetic', profile)}
        <div class="profile-note-field">
          <div class="profile-note-head">
            <label for="profile-medical-history">其他病史</label>
            <div class="profile-note-tools">
              <button type="button" class="profile-note-clear" data-profile-action="clear-history"${historyText ? '' : ' hidden'}>清空</button>
              <span class="profile-note-count" data-profile-note-count>${historyText.length}/${MAX_MEDICAL_HISTORY_LENGTH}</span>
            </div>
          </div>
          <div class="profile-note-box">
            <textarea id="profile-medical-history" name="medicalHistory" rows="3" maxlength="${MAX_MEDICAL_HISTORY_LENGTH}" placeholder="如有其他病史或需要说明的情况，可在此补充">${escapeHtml(historyText)}</textarea>
          </div>
        </div>
      </section>
    </div>

    <div class="profile-footer profile-edit-footer">
      <button type="submit" class="cta profile-save">保存健康资料</button>
    </div>
  </form>`;
}

/** 挂载健康资料编辑页，管理性别单选、日历弹窗、身高体重滚轮与病史字数联动。 */
export function mountProfileHealthEdit(root, { profile, openSheet, closeSheet }) {
  const container = root.querySelector('#profile-health-root');
  container.innerHTML = profileFields(profile);

  const form = container.querySelector('form[data-form="profile-health"]');
  const textarea = form.querySelector('#profile-medical-history');
  const noteCount = form.querySelector('[data-profile-note-count]');
  const clearNoteButton = form.querySelector('[data-profile-action="clear-history"]');
  const clearGenderButton = form.querySelector('[data-profile-action="clear-gender"]');

  /** 同步隐藏字段与页面展示文本。 */
  function setFieldValue(key, rawValue, displayText) {
    const hiddenInput = form.querySelector(`input[name="${key}"]`);
    const display = form.querySelector(`[data-profile-display="${key}"]`);
    if (hiddenInput) hiddenInput.value = rawValue;
    if (display) {
      display.textContent = displayText;
      display.classList.toggle('is-empty', displayText === '未填写');
    }
  }

  /** 同步其他病史字数计数和清空入口显隐。 */
  function syncMedicalHistoryMeta() {
    const length = textarea.value.length;
    noteCount.textContent = `${length}/${MAX_MEDICAL_HISTORY_LENGTH}`;
    clearNoteButton.hidden = length === 0;
  }

  /** 打开身高或体重底部滚轮选择 Sheet。 */
  function openWheelField(fieldKey) {
    const current = form.querySelector(`input[name="${fieldKey}"]`).value;
    let dispose;
    const sheetContent = document.querySelector('#sheet-content');

    const isHeight = fieldKey === 'heightCm';
    const min = isHeight ? 100 : 25;
    const max = isHeight ? 230 : 200;
    const fallbackInt = isHeight ? 170 : 60;
    const unit = isHeight ? 'cm' : 'kg';
    const title = isHeight ? '选择身高' : '选择体重';
    const initialParts = splitDecimalValue(current, min, max, fallbackInt);

    openSheet(title, '<div data-wheel-picker></div>', {
      layout: 'wheel',
      onClose: () => dispose?.(),
    });
    dispose = mountWheelPicker(sheetContent.querySelector('[data-wheel-picker]'), {
      title,
      columns: [
        { key: 'whole', label: `${isHeight ? '身高' : '体重'}整数`, value: initialParts.whole, options: isHeight ? HEIGHT_INT_OPTIONS : WEIGHT_INT_OPTIONS },
        { key: 'decimal', label: `${isHeight ? '身高' : '体重'}小数`, value: initialParts.decimal, options: DECIMAL_OPTIONS, unit },
      ],
      clearLabel: current ? `清除已填${isHeight ? '身高' : '体重'}` : '',
      onCancel: closeSheet,
      onClear: () => {
        setFieldValue(fieldKey, '', '未填写');
        closeSheet();
      },
      onConfirm: ({ whole, decimal }) => {
        const nextValue = `${whole}.${decimal}`;
        setFieldValue(fieldKey, nextValue, formatMeasure(nextValue, unit));
        closeSheet();
      },
    });
  }

  /** 打开出生日期单日历弹窗。 */
  function openBirthDateField() {
    const current = form.querySelector('input[name="birthDate"]').value || null;
    let dispose;
    const sheetContent = document.querySelector('#sheet-content');
    openSheet('选择出生日期', '<div data-birth-date-picker></div>', {
      layout: 'calendar',
      onClose: () => dispose?.(),
    });
    dispose = mountBirthDatePicker(sheetContent.querySelector('[data-birth-date-picker]'), current, {
      onCancel: closeSheet,
      onConfirm: (nextDate) => {
        setFieldValue('birthDate', nextDate ?? '', nextDate || '未填写');
        closeSheet();
      },
    });
  }

  function onClick(event) {
    const picker = event.target.closest('[data-profile-picker]')?.dataset.profilePicker;
    if (picker) {
      if (picker === 'birthDate') openBirthDateField();
      else openWheelField(picker);
      return;
    }
    const action = event.target.closest('[data-profile-action]')?.dataset.profileAction;
    if (action === 'clear-history') {
      textarea.value = '';
      syncMedicalHistoryMeta();
      textarea.focus();
      return;
    }
    if (action === 'clear-gender') {
      form.querySelectorAll('input[name="gender"]').forEach((input) => { input.checked = false; });
      clearGenderButton.hidden = true;
    }
  }

  function onChange(event) {
    if (event.target.matches('input[name="gender"]')) {
      clearGenderButton.hidden = false;
    }
  }

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  textarea.addEventListener('input', syncMedicalHistoryMeta);

  return () => {
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
    textarea.removeEventListener('input', syncMedicalHistoryMeta);
  };
}

/** 数值字段按十进制数值比较，避免格式差异覆盖未修改的值。 */
function normalizeField(key, value) {
  if (key === 'gender') return Number(value);
  const text = String(value ?? '').trim();
  if (!text) return null;
  return key === 'heightCm' || key === 'weightKg' ? String(Number(text)) : text;
}

/** 从已通过原生表单校验的字段中生成差量，不把缺席字段或未知病史变成 false。 */
export function createProfilePatch(data, profile) {
  const patch = {};
  for (const key of ['name', 'gender', 'birthDate', 'heightCm', 'weightKg', 'medicalHistory']) {
    if (!data.has(key)) continue;
    const value = normalizeField(key, data.get(key));
    if (value !== normalizeField(key, profile[key])) patch[key] = value;
  }
  const history = {};
  for (const key of ['isHypertensive', 'isDiabetic']) {
    if (!data.has(key)) continue;
    const answer = data.get(key);
    const value = answer === 'true' ? true : answer === 'false' ? false : null;
    if (value !== (profile.historyJson?.[key] ?? null)) history[key] = value;
  }
  if (Object.keys(history).length) patch.historyJson = history;
  return patch;
}

/** 模拟 PATCH 合并：null 清空字段，病史 null 删除单键，保留未提交及扩展内容。 */
export function applyProfilePatch(profile, patch) {
  const updated = { ...profile, ...patch };
  if (Object.hasOwn(patch, 'historyJson')) {
    if (patch.historyJson === null) {
      updated.historyJson = {};
    } else {
      updated.historyJson = { ...profile.historyJson };
      for (const [key, value] of Object.entries(patch.historyJson)) {
        if (value === null) delete updated.historyJson[key];
        else updated.historyJson[key] = value;
      }
    }
  }
  return updated;
}
