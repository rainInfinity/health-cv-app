/** 官网交互、主题切换与同源版本清单加载：支持主动切换浅／深色模式、检测方式切换，并按 latest.json 动态渲染 Android 下载区。 */
(() => {
  const THEME_STORAGE_KEY = 'xinmu-theme';
  const THEME_COLORS = { light: '#FFFFFF', dark: '#0B1214' };
  const darkMediaQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

  /** 读取本地保存的主题偏好；无效值或受限环境返回 null。 */
  function readStoredTheme() {
    try {
      const value = window.localStorage.getItem(THEME_STORAGE_KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch {
      return null;
    }
  }

  let manualTheme = readStoredTheme();

  /** 将用户主动选择的主题写入本地存储，受限环境静默降级为会话内生效。 */
  function writeStoredTheme(theme) {
    manualTheme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // 隐私模式或禁用存储时仅在当前页面会话内生效。
    }
  }

  /** 解析当前应生效的主题：优先使用用户手动选择，否则跟随系统配色。 */
  function resolveTheme() {
    if (manualTheme) return manualTheme;
    return darkMediaQuery && darkMediaQuery.matches ? 'dark' : 'light';
  }

  /** 更新根节点主题标记、浏览器 theme-color 元标签及切换按钮无障碍文案。 */
  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = resolved;

    const themeColor = THEME_COLORS[resolved];
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute('content', themeColor);
    }

    const toggleButton = document.querySelector('[data-theme-toggle]');
    if (toggleButton) {
      const nextLabel = resolved === 'dark' ? '切换至浅色模式' : '切换至深色模式';
      toggleButton.setAttribute('aria-label', nextLabel);
      toggleButton.setAttribute('title', nextLabel);
      toggleButton.setAttribute('aria-pressed', String(resolved === 'dark'));
    }
  }

  // 在首屏渲染前立即应用主题，避免手动选定深色后刷新闪白。
  applyTheme(resolveTheme());

  /** 绑定顶栏主题切换按钮与系统配色变化监听。 */
  function initThemeToggle() {
    applyTheme(resolveTheme());

    const toggleButton = document.querySelector('[data-theme-toggle]');
    if (toggleButton) {
      toggleButton.addEventListener('click', () => {
        const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        writeStoredTheme(nextTheme);
        applyTheme(nextTheme);
      });
    }

    if (darkMediaQuery) {
      const handleSystemThemeChange = (event) => {
        // 仅在用户未手动固定主题时跟随系统切换。
        if (manualTheme) return;
        applyTheme(event.matches ? 'dark' : 'light');
      };
      if (typeof darkMediaQuery.addEventListener === 'function') {
        darkMediaQuery.addEventListener('change', handleSystemThemeChange);
      } else if (typeof darkMediaQuery.addListener === 'function') {
        darkMediaQuery.addListener(handleSystemThemeChange);
      }
    }
  }

  /** 绑定检测方式选项卡点击与方向键导航。 */
  function initMethodTabs() {
    const tabs = [...document.querySelectorAll('[role="tab"]')];

    /** 同步选项卡选中状态与对应介绍面板的可见性。 */
    function selectMethod(selectedTab) {
      for (const tab of tabs) {
        const selected = tab === selectedTab;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
      }
    }

    for (const tab of tabs) {
      tab.addEventListener('click', () => selectMethod(tab));
      tab.addEventListener('keydown', (event) => {
        const index = tabs.indexOf(tab);
        let nextIndex;
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
        else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        else return;
        event.preventDefault();
        selectMethod(tabs[nextIndex]);
        tabs[nextIndex].focus();
      });
    }
  }

  /** 仅允许同源相对路径或合法 HTTP(S) 下载地址，防止伪造或危险协议链接。 */
  function isSafeApkUrl(value) {
    if (typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  /** 将字节数换算为易读体积文本；非法数值返回占位符。 */
  function formatSizeBytes(sizeBytes) {
    if (typeof sizeBytes !== 'number' || !Number.isFinite(sizeBytes) || sizeBytes <= 0) return '--';
    if (sizeBytes >= 1024 * 1024) return `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`;
    if (sizeBytes >= 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
    return `${Math.round(sizeBytes)} B`;
  }

  /** 直接解析北京时间字符串（YYYY-MM-DD HH:mm:ss）展示日期，不经设备时区二次换算。 */
  function formatReleaseDate(releasedAt) {
    if (typeof releasedAt !== 'string') return '--';
    const match = releasedAt.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '--';
  }

  /** 校验公开版本清单并在数据有效时切换下载区为已发布视图。 */
  function renderAndroidRelease(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
    const version = typeof payload.version === 'string' ? payload.version.trim() : '';
    const apkUrl = typeof payload.apkUrl === 'string' ? payload.apkUrl.trim() : '';
    if (!version || !isSafeApkUrl(apkUrl)) return;
    if (payload.notes !== undefined && !Array.isArray(payload.notes)) return;

    const statusNode = document.querySelector('[data-release-status]');
    const fallbackNode = document.querySelector('[data-release-fallback]');
    const detailsNode = document.querySelector('[data-release-details]');
    const versionNode = document.querySelector('[data-release-version]');
    const sizeNode = document.querySelector('[data-release-size]');
    const dateNode = document.querySelector('[data-release-date]');
    const notesSection = document.querySelector('[data-release-notes-section]');
    const notesList = document.querySelector('[data-release-notes]');
    const disabledButton = document.querySelector('[data-release-disabled-action]');
    const downloadLink = document.querySelector('[data-release-download-link]');
    if (!statusNode || !fallbackNode || !detailsNode || !disabledButton || !downloadLink) return;

    statusNode.textContent = `v${version}`;
    statusNode.classList.add('is-published');
    if (versionNode) versionNode.textContent = `v${version}`;
    if (sizeNode) sizeNode.textContent = formatSizeBytes(payload.sizeBytes);
    if (dateNode) dateNode.textContent = formatReleaseDate(payload.releasedAt);

    if (notesSection && notesList) {
      notesList.replaceChildren();
      const validNotes = Array.isArray(payload.notes)
        ? payload.notes.filter((line) => typeof line === 'string' && line.trim().length > 0).map((line) => line.trim())
        : [];
      if (validNotes.length > 0) {
        for (const note of validNotes) {
          const item = document.createElement('li');
          item.textContent = note;
          notesList.appendChild(item);
        }
        notesSection.hidden = false;
      } else {
        notesSection.hidden = true;
      }
    }

    downloadLink.href = apkUrl;
    const filename = apkUrl.split('/').pop();
    if (filename && filename.toLowerCase().endsWith('.apk')) downloadLink.setAttribute('download', filename);
    fallbackNode.hidden = true;
    detailsNode.hidden = false;
    disabledButton.hidden = true;
    downloadLink.hidden = false;
  }

  /** 启动时拉取同源最新版本清单；404 或网络异常时静默保留「尚未发布」兜底。 */
  async function loadAndroidRelease() {
    try {
      const response = await fetch('/releases/android/latest.json', { cache: 'no-store' });
      if (!response.ok) return;
      const payload = await response.json();
      renderAndroidRelease(payload);
    } catch {
      // 尚未发布或网络异常时保持默认静态兜底，不干扰页面浏览。
    }
  }

  /** DOM 就绪后初始化交互与版本清单加载。 */
  function initPage() {
    initThemeToggle();
    initMethodTabs();
    void loadAndroidRelease();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPage, { once: true });
  } else {
    initPage();
  }
})();
