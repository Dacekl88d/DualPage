/* DualPage Live Playground — MV3 CSP Safe Script (Zero innerHTML) */
(() => {
  'use strict';

  const root = document.documentElement;
  const themeBtn = document.getElementById('themeBtn');
  const chromeUrl = document.getElementById('chromeUrl');
  const chromeStatus = document.getElementById('chromeStatus');
  const browserBody = document.getElementById('browserBody');

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }
  function writeStorage(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_) {}
  }

  function applyTheme(theme) {
    if (theme === 'dark') {
      root.setAttribute('data-theme', 'dark');
      if (themeBtn) themeBtn.textContent = '☀';
    } else {
      root.removeAttribute('data-theme');
      if (themeBtn) themeBtn.textContent = '☾';
    }
  }

  const THEME_KEY = 'dualpage_theme';
  const savedTheme = readStorage(THEME_KEY) || readStorage('dualpage-guide-theme');
  applyTheme(savedTheme === 'dark' ? 'dark' : 'light');

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      writeStorage(THEME_KEY, next);
    });
  }

  const scenes = {
    article: {
      url: 'substack.com/p/designing-calm-interfaces',
      eyebrow: 'ESSAY · DESIGN & TYPOGRAPHY',
      titleEn: 'Designing Calm Interfaces for Deep Reading',
      titleZh: '为深度阅读设计克制而平静的界面',
      p1En: 'Good translation tools should feel invisible. They preserve the original ',
      p1Mark: 'typography',
      p1EnTail: ' and hierarchy of the page so your eyes never lose their place.',
      p1Zh: '好的翻译工具应当让人感受不到它的存在，完整保留原网页的字体排印与视觉层次。',
      code: null,
      p2En: 'Instead of replacing everything abruptly, DualPage places concise Chinese right beneath each paragraph.',
      p2Zh: 'DualPage 不会粗暴覆盖原文，而是将简练的中文译文自然落在每段下方。',
      word: 'typography · n.',
      wordZh: '字体排印 · 版式设计',
    },
    docs: {
      url: 'github.com/dualpage/core/README.md',
      eyebrow: 'DOCUMENTATION · QUICK START',
      titleEn: 'Zero-Server Local Bilingual Engine',
      titleZh: '零服务器纯本地双语引擎',
      p1En: 'DualPage runs entirely inside your browser and automatically protects ',
      p1Mark: 'immutable',
      p1EnTail: ' code blocks and CLI commands during translation.',
      p1Zh: 'DualPage 完全运行在本地浏览器中，并在翻译时自动保护不可变的代码块与终端命令。',
      code: '$ npm install dualpage-core --save-dev',
      p2En: 'All API keys and terminology caches remain strictly in local storage with zero telemetry.',
      p2Zh: '所有 API Key 与术语缓存均仅保存在本地存储中，绝不上传任何浏览记录。',
      word: 'immutable · adj.',
      wordZh: '不可变的 · 原样保留的',
    },
    wiki: {
      url: 'en.wikipedia.org/wiki/Swiss_Style_(design)',
      eyebrow: 'ENCYCLOPEDIA · INTERNATIONAL TYPOGRAPHIC STYLE',
      titleEn: 'Clarity Through Grid and Whitespace',
      titleZh: '通过网格与留白实现清晰表达',
      p1En: 'The International Typographic Style emphasizes ',
      p1Mark: 'legibility',
      p1EnTail: ', cleanliness, and asymmetric balance across editorial layouts.',
      p1Zh: '国际主义排版风格强调阅读清晰度、简洁性以及版面中的非对称平衡。',
      code: null,
      p2En: 'Select any unfamiliar term on the page to inspect its meaning without leaving the article.',
      p2Zh: '在页面上选中任意生词即可就地查看释义，无需打断当前的阅读心流。',
      word: 'legibility · n.',
      wordZh: '易读性 · 清晰度',
    },
  };

  const modeLabels = {
    bilingual: '双语对照 · Google 批量',
    replace: '仅译文 · 沉浸阅读',
    selection: '划词即译 · 轻盈气泡',
    orig: '网页原文 · 已暂停',
  };

  let currentScene = 'article';
  let currentMode = 'bilingual';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderStage() {
    if (!browserBody) return;
    const s = scenes[currentScene];
    if (chromeUrl) chromeUrl.textContent = s.url;
    if (chromeStatus) {
      chromeStatus.textContent = modeLabels[currentMode];
      chromeStatus.classList.remove('is-pop');
      void chromeStatus.offsetWidth;
      chromeStatus.classList.add('is-pop');
      setTimeout(() => chromeStatus.classList.remove('is-pop'), 260);
    }

    const showEn = currentMode !== 'replace';
    const showZh = currentMode === 'bilingual' || currentMode === 'replace';
    const showPop = currentMode === 'selection';

    browserBody.replaceChildren();

    browserBody.appendChild(el('div', 'doc-eyebrow stage-item', s.eyebrow));

    const headingWrap = el('div', 'stage-item');
    if (showEn) headingWrap.appendChild(el('h2', 'doc-title-en', s.titleEn));
    if (showZh) headingWrap.appendChild(el('div', 'doc-title-zh', s.titleZh));
    browserBody.appendChild(headingWrap);

    const p1Wrap = el('div', 'para-block stage-item');
    if (showEn) {
      const pEn = el('p', 'para-en');
      pEn.appendChild(document.createTextNode(s.p1En));
      const mark = el('span', 'word-mark', s.p1Mark);
      mark.title = '点击切换划词气泡';
      mark.addEventListener('click', () => setMode('selection'));
      pEn.appendChild(mark);
      pEn.appendChild(document.createTextNode(s.p1EnTail));
      p1Wrap.appendChild(pEn);
    }
    if (showZh) {
      p1Wrap.appendChild(el('p', 'para-zh', s.p1Zh));
    }
    browserBody.appendChild(p1Wrap);

    if (showPop) {
      const pop = el('div', 'selection-popover');
      pop.appendChild(el('span', 'pop-word', s.word));
      pop.appendChild(el('span', 'pop-zh', s.wordZh));
      browserBody.appendChild(pop);
    }

    if (s.code) {
      const codeBox = el('div', 'code-sample stage-item');
      codeBox.appendChild(el('span', null, s.code));
      codeBox.appendChild(el('span', 'code-tag', '代码块已跳过'));
      browserBody.appendChild(codeBox);
    }

    const p2Wrap = el('div', 'para-block stage-item');
    if (showEn) p2Wrap.appendChild(el('p', 'para-en', s.p2En));
    if (showZh) p2Wrap.appendChild(el('p', 'para-zh', s.p2Zh));
    browserBody.appendChild(p2Wrap);

    Array.from(browserBody.children).forEach((child, idx) => {
      child.style.animationDelay = `${(idx * 0.08).toFixed(2)}s`;
    });
  }

  function setMode(mode) {
    currentMode = mode;
    document.querySelectorAll('#modeBtns .opt-btn').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-mode') === mode);
    });
    renderStage();
  }

  document.querySelectorAll('#sceneBtns .opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#sceneBtns .opt-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      currentScene = btn.getAttribute('data-scene');
      renderStage();
    });
  });

  document.querySelectorAll('#modeBtns .opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setMode(btn.getAttribute('data-mode'));
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 't' || e.key === 'T')) {
      e.preventDefault();
      setMode(currentMode === 'bilingual' ? 'orig' : 'bilingual');
    }
  });

  renderStage();

  /* Smooth cross-page navigation transitions */
  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.addEventListener('pageshow', () => {
    document.body.classList.remove('is-page-leaving');
  });
  if (!prefersReduced) {
    document.querySelectorAll('a[href$=".html"], a[href*=".html#"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        if (
          e.defaultPrevented ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          e.button !== 0 ||
          link.target === '_blank'
        ) {
          return;
        }
        const href = link.getAttribute('href');
        if (!href || /^https?:\/\//i.test(href)) return;
        e.preventDefault();
        document.body.classList.add('is-page-leaving');
        setTimeout(() => {
          window.location.href = href;
        }, 165);
      });
    });
  }
})();
