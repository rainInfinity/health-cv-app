/** 提供首次启动协议同意弹窗、登录注册快捷确认弹窗及侧栏预览定义。 */

/** 侧栏协议相关状态预览路由映射。 */
export const legalPreviewViews = {
  'legal-consent': { route: 'onboarding', legalOverlay: 'startup', label: '协议弹窗' },
  'login-legal-confirm': { route: 'login', legalOverlay: 'auth-confirm', label: '未勾选确认' },
};

/** 渲染协议弹窗顶部的品牌盾牌徽标。 */
function consentShieldBadge() {
  return `<div class="legal-consent-intro" aria-hidden="true">
    <div class="legal-consent-badge">
      <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 3 4 7v5c0 5 8 9 8 9s8-4 8-9V7Z"/>
        <path d="m9 12 2 2 4-4"/>
      </svg>
    </div>
  </div>`;
}

/** 渲染内嵌可点击的协议链接按钮。 */
function legalInlineLink(docRoute, label) {
  return `<button type="button" class="legal-link-inline" data-action="legal-open-doc" data-doc="${docRoute}">${label}</button>`;
}

/** 渲染首次启动及仅浏览拦截共用的协议同意弹窗正文与固定底部按钮。 */
export function renderLegalConsentDialog({ source = 'startup' } = {}) {
  const browseLabel = source === 'startup' ? '暂不同意，仅浏览' : '继续仅浏览';
  return `${consentShieldBadge()}
  <div class="legal-consent-scroll">
    <p class="legal-consent-lead">欢迎使用心沐。在您开始使用前，请仔细阅读并充分理解${legalInlineLink('about-terms', '《用户协议》')}和${legalInlineLink('about-privacy', '《隐私政策》')}。</p>
    <ul class="legal-consent-points">
      <li>
        <span class="legal-point-dot" aria-hidden="true"></span>
        <div>
          <strong>权限按需申请</strong>
          <p>摄像头、传感器、通知及后台运行权限仅在您主动使用对应检测或提醒功能时申请。</p>
        </div>
      </li>
      <li>
        <span class="legal-point-dot" aria-hidden="true"></span>
        <div>
          <strong>健康数据与安全</strong>
          <p>健康资料与检测记录仅用于趋势分析与记录展示，采用加密传输与访问隔离，不会向第三方出售或共享。</p>
        </div>
      </li>
      <li>
        <span class="legal-point-dot" aria-hidden="true"></span>
        <div>
          <strong>非医疗参考声明</strong>
          <p>血压估计、心率、呼吸率、血氧及糖尿病风险评估仅供日常健康管理参考，不构成医学诊断依据。</p>
        </div>
      </li>
    </ul>
    <p class="legal-consent-note">若选择仅浏览，您仍可查看应用基础界面；使用登录、检测及权限申请功能时可随时重新同意。</p>
  </div>
  <div class="legal-consent-actions">
    <button type="button" class="cta" data-action="legal-agree">同意并继续</button>
    <button type="button" class="sheet-secondary" data-action="legal-browse-only" data-legal-source="${source}">${browseLabel}</button>
  </div>`;
}

/** 渲染登录或注册页未勾选协议时的快捷确认弹窗。 */
export function renderAuthLegalConfirmDialog(mode = 'login') {
  const isRegister = mode === 'register';
  const verb = isRegister ? '注册' : '登录';
  return `<div class="auth-legal-confirm">
    <p class="auth-legal-confirm-copy">为保障您的合法权益，请阅读并同意${legalInlineLink('about-terms', '《用户协议》')}和${legalInlineLink('about-privacy', '《隐私政策》')}后再继续${verb}。</p>
    <div class="auth-legal-confirm-actions">
      <button type="button" class="cta" data-action="auth-legal-confirm" data-auth-mode="${mode}">同意并${verb}</button>
      <button type="button" class="sheet-secondary" data-action="close-sheet">取消</button>
    </div>
  </div>`;
}

/** 渲染登录与注册表单内默认未勾选的协议勾选区。 */
export function renderAuthAgreementField(mode = 'login') {
  const inputId = `${mode}-agreement`;
  return `<div class="auth-agreement">
    <label class="auth-agreement-check" for="${inputId}">
      <input class="auth-agreement-input" id="${inputId}" name="agreement" type="checkbox" data-auth-agreement="${mode}">
      <span class="auth-agreement-box" aria-hidden="true">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 12.5 4 4 8-8.5"/></svg>
      </span>
    </label>
    <div class="auth-agreement-text">
      <label for="${inputId}">我已阅读并同意</label>${legalInlineLink('about-terms', '《用户协议》')}<span>和</span>${legalInlineLink('about-privacy', '《隐私政策》')}
    </div>
  </div>`;
}
