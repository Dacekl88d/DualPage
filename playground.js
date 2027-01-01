/* DualPage Live Playground — MV3 CSP Safe Script (Zero innerHTML) */
(() => {
  'use strict';

  const root = document.documentElement;
  const themeBtn = document.getElementById('themeBtn');
  const chromeUrl = document.getElementById('chromeUrl');
  const chromeStatus = document.getElementById('chromeStatus');
  const browserBody = document.getElementById('browserBody');
  const stageCapsuleBtn = document.getElementById('stageCapsuleBtn');
  const stageCapsuleText = document.getElementById('stageCapsuleText');
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sceneButtons = Array.from(document.querySelectorAll('#sceneBtns .opt-btn'));
  const modeButtons = Array.from(document.querySelectorAll('#modeBtns .opt-btn'));
  const stageAnimations = new Set();
  let renderedScene = null;

  function stopStageMotion() {
    stageAnimations.forEach((animation) => animation.cancel());
    stageAnimations.clear();
  }

  function animate(node, frames, options) {
    if (motionQuery.matches || document.hidden || !node.animate) return;
    const animation = node.animate(frames, options);
    stageAnimations.add(animation);
    animation.finished.then(
      () => stageAnimations.delete(animation),
      () => stageAnimations.delete(animation)
    );
  }

  motionQuery.addEventListener('change', stopStageMotion);
  window.addEventListener('resize', stopStageMotion, { passive: true });
  window.addEventListener('pagehide', stopStageMotion);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopStageMotion();
  });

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
    xfeed: {
      url: 'x.com/karpathy/status/18940281920',
      eyebrow: 'X TIMELINE · 兄弟节点防裁切双语',
      isX: true,
      authorName: 'Andrej Karpathy',
      authorHandle: '@karpathy · 2h',
      titleEn: '',
      titleZh: '',
      p1En: 'Software is changing again. Natural language is becoming the default ',
      p1Mark: 'interface',
      p1EnTail: ', and reading primary global sources directly matters more than ever.',
      p1Zh: '软件形态正在再次演进。自然语言正成为默认交互界面，直接阅读一手海外原文比以往任何时候都更重要。',
      code: '▶ 嗅探到推文高清视频 · 1080p MP4（含音轨直链）',
      codeTag: '可一键下载',
      p2En: 'Long posts that expand on click or load while scrolling are picked up automatically without re-clicking.',
      p2Zh: '点击「显示更多」展开的长推文或滚动加载的新卡片会自动续译，无需反复点击。',
      word: 'interface · n.',
      wordZh: '交互界面 · 接口',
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

  try {
    const qScene = new URLSearchParams(window.location.search).get('scene');
    if (qScene && Object.prototype.hasOwnProperty.call(scenes, qScene)) {
      currentScene = qScene;
      document.querySelectorAll('#sceneBtns .opt-btn').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-scene') === qScene);
      });
    }
  } catch (_) {}

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function syncControls() {
    sceneButtons.forEach((button) => {
      const active = button.dataset.scene === currentScene;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    modeButtons.forEach((button) => {
      const active = button.dataset.mode === currentMode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (!stageCapsuleBtn || !stageCapsuleText) return;
    const isOrig = currentMode === 'orig';
    stageCapsuleBtn.classList.toggle('is-idle', isOrig);
    stageCapsuleBtn.setAttribute('aria-label', isOrig ? '开启双语对照' : '还原网页原文');
    stageCapsuleText.textContent = isOrig ? '翻译' : '原文';
  }

  // Keep the original text nodes in place when switching reading modes. This
  // preserves focus and lets the existing paragraphs move into their new slots.
  function buildScene(scene) {
    const fragment = document.createDocumentFragment();
    const translationClass = scene.isX ? 'para-zh is-x-quote' : 'para-zh';
    fragment.appendChild(el('div', 'doc-eyebrow stage-item', scene.eyebrow));

    if (scene.isX) {
      const head = el('div', 'x-tweet-head stage-item');
      head.appendChild(el('div', 'x-avatar', 'AK'));
      const meta = el('div');
      meta.appendChild(el('div', 'x-author-name', scene.authorName));
      meta.appendChild(el('div', 'x-author-handle', scene.authorHandle));
      head.appendChild(meta);
      fragment.appendChild(head);
    } else {
      const heading = el('div', 'stage-item');
      heading.appendChild(el('h2', 'doc-title-en', scene.titleEn));
      heading.appendChild(el('div', 'doc-title-zh', scene.titleZh));
      fragment.appendChild(heading);
    }

    const firstParagraph = el('div', 'para-block stage-item');
    const original = el('p', 'para-en');
    original.appendChild(document.createTextNode(scene.p1En));
    const mark = el('button', 'word-mark', scene.p1Mark);
    mark.type = 'button';
    mark.title = '点击切换划词气泡';
    mark.setAttribute('aria-controls', 'selectionPopover');
    mark.addEventListener('click', () => setMode(currentMode === 'selection' ? 'orig' : 'selection'));
    original.appendChild(mark);
    original.appendChild(document.createTextNode(scene.p1EnTail));
    firstParagraph.appendChild(original);
    firstParagraph.appendChild(el('p', translationClass, scene.p1Zh));
    fragment.appendChild(firstParagraph);

    const popover = el('div', 'selection-popover stage-item');
    popover.id = 'selectionPopover';
    popover.appendChild(el('span', 'pop-word', scene.word));
    popover.appendChild(el('span', 'pop-zh', scene.wordZh));
    fragment.appendChild(popover);

    if (scene.code) {
      const codeBox = el('div', 'code-sample stage-item');
      codeBox.appendChild(el('span', null, scene.code));
      codeBox.appendChild(el('span', 'code-tag', scene.codeTag || '代码块已跳过'));
      fragment.appendChild(codeBox);
    }
    const secondParagraph = el('div', 'para-block stage-item');
    secondParagraph.appendChild(el('p', 'para-en', scene.p2En));
    secondParagraph.appendChild(el('p', translationClass, scene.p2Zh));
    fragment.appendChild(secondParagraph);
    browserBody.replaceChildren(fragment);
  }

  function renderStage(initial = false) {
    if (!browserBody) return;
    const sceneChanged = renderedScene !== currentScene;
    const shouldAnimate = !initial && !motionQuery.matches && !document.hidden;
    // Read the current visual position before cancelling an interrupted transition.
    const oldHeight = browserBody.getBoundingClientRect().height;
    const previous = new Map();
    if (shouldAnimate && !sceneChanged) {
      browserBody.querySelectorAll('.stage-item, .para-en, .para-zh, .doc-title-en, .doc-title-zh').forEach((node) => {
        if (!node.hidden && node.getClientRects().length) {
          previous.set(node, { top: node.getBoundingClientRect().top, opacity: getComputedStyle(node).opacity });
        }
      });
    }
    stopStageMotion();
    if (sceneChanged) buildScene(scenes[currentScene]);
    renderedScene = currentScene;
    if (chromeUrl) chromeUrl.textContent = scenes[currentScene].url;
    if (chromeStatus) chromeStatus.textContent = modeLabels[currentMode];
    syncControls();

    browserBody.querySelectorAll('.para-en, .doc-title-en').forEach((node) => {
      node.hidden = currentMode === 'replace';
    });
    browserBody.querySelectorAll('.para-zh, .doc-title-zh').forEach((node) => {
      node.hidden = currentMode !== 'bilingual' && currentMode !== 'replace';
    });
    const popover = browserBody.querySelector('.selection-popover');
    popover.hidden = currentMode !== 'selection';
    browserBody.querySelector('.word-mark').setAttribute('aria-expanded', String(!popover.hidden));
    if (!shouldAnimate) return;

    const timing = { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
    const newHeight = browserBody.getBoundingClientRect().height;
    const items = Array.from(browserBody.children).filter((node) => !node.hidden);
    // Read all final positions before starting any transforms. Child offsets
    // subtract their parent's movement so nested FLIP animations never double it.
    const positions = new Map();
    browserBody.querySelectorAll('.stage-item, .para-en, .para-zh, .doc-title-en, .doc-title-zh').forEach((node) => {
      if (!node.hidden && node.getClientRects().length) positions.set(node, node.getBoundingClientRect().top);
    });
    // Only this small demo container changes height; transforms handle its text.
    // No fill mode or inline height remains after completion/cancellation.
    if (Math.abs(newHeight - oldHeight) > 1) {
      animate(browserBody, [{ height: `${oldHeight}px` }, { height: `${newHeight}px` }], timing);
    }
    items.forEach((node, index) => {
      const old = previous.get(node);
      const delta = old ? old.top - positions.get(node) : 8;
      if (sceneChanged || !old || Math.abs(delta) > 0.5) {
        animate(node, [
          { opacity: old ? old.opacity : 0, transform: `translateY(${delta}px)` },
          { opacity: 1, transform: 'translateY(0)' },
        ], { ...timing, delay: sceneChanged ? Math.min(index * 24, 96) : 0, fill: 'backwards' });
      }
      if (!sceneChanged) {
        node.querySelectorAll('.para-en, .para-zh, .doc-title-en, .doc-title-zh').forEach((text) => {
          if (text.hidden) return;
          const oldText = previous.get(text);
          const textDelta = oldText ? oldText.top - positions.get(text) - (old ? delta : 0) : 5;
          if (!oldText || Math.abs(textDelta) > 0.5) {
            animate(text, [
              { opacity: oldText ? oldText.opacity : 0, transform: `translateY(${textDelta}px)` },
              { opacity: 1, transform: 'translateY(0)' },
            ], timing);
          }
        });
      }
    });
  }

  function setMode(mode) {
    if (!Object.prototype.hasOwnProperty.call(modeLabels, mode) || mode === currentMode) return;
    currentMode = mode;
    renderStage();
  }

  sceneButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (currentScene === button.dataset.scene) return;
      currentScene = button.dataset.scene;
      renderStage();
    });
  });
  modeButtons.forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.mode));
  });
  if (stageCapsuleBtn) {
    stageCapsuleBtn.addEventListener('click', () => setMode(currentMode === 'orig' ? 'bilingual' : 'orig'));
  }

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.repeat || event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 't') {
      event.preventDefault();
      setMode(currentMode === 'orig' ? 'bilingual' : 'orig');
    } else if (event.key === 'Escape' && currentMode === 'selection') {
      event.preventDefault();
      setMode('orig');
      browserBody.querySelector('.word-mark').focus({ preventScroll: true });
    }
  });

  renderStage(true);
  // Normal links retain browser navigation, modified clicks and back/forward
  // restoration. Supported browsers supply the cross-document view transition.
})();
