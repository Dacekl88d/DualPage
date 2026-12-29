/* DualPage Full-Screen Editorial Deck — MV3 CSP Safe Script */
(() => {
  'use strict';

  const root = document.documentElement;
  const themeBtn = document.getElementById('themeBtn');
  const langBtn = document.getElementById('langBtn');
  const topbar = document.getElementById('topbar');
  const scrollProgress = document.getElementById('scrollProgress');
  const miniThumb = document.getElementById('miniThumbToggle');
  const miniDotBadge = document.getElementById('miniDotBadge');
  const miniStateText = document.getElementById('miniStateText');
  const miniPillBadge = document.getElementById('miniPillBadge');
  const miniSceneTag = document.getElementById('miniSceneTag');
  const miniEnText = document.getElementById('miniEnText');
  const miniZhText = document.getElementById('miniZhText');
  const darkCapCard = document.getElementById('darkCapCard');
  const engineNodes = Array.from(document.querySelectorAll('#engineChain .engine-node'));
  const engineLiveDesc = document.getElementById('engineLiveDesc');
  const engineLiveMs = document.getElementById('engineLiveMs');
  const installSteps = Array.from(document.querySelectorAll('#installSteps .install-step'));
  const floatingQuote = document.getElementById('floatingQuoteCard');
  const scenariosStage = document.getElementById('scenariosStage');
  const screens = Array.from(document.querySelectorAll('.screen'));
  const railDots = Array.from(document.querySelectorAll('.rail-dot'));
  const navLinks = Array.from(document.querySelectorAll('.nav-links a[data-nav]'));

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. Storage & Theme ---------- */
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

  /* ---------- 1b. Hero Fine Ambient Motion (Cursor Glow + Keycap Feedback) ---------- */
  const heroSection = document.getElementById('hero');
  const heroCursorGlow = document.getElementById('heroCursorGlow');
  const heroBlueBadge = document.getElementById('heroBlueBadge');
  const heroKeycapBtn = document.getElementById('heroKeycapBtn');

  if (heroSection && !prefersReduced) {
    let targetHx = 0;
    let targetHy = 0;
    let curHx = 0;
    let curHy = 0;
    let heroRaf = null;

    function tickHeroAmbient() {
      heroRaf = null;
      curHx += (targetHx - curHx) * 0.1;
      curHy += (targetHy - curHy) * 0.1;
      if (heroCursorGlow) {
        heroCursorGlow.style.setProperty('--hx', `${curHx.toFixed(1)}px`);
        heroCursorGlow.style.setProperty('--hy', `${curHy.toFixed(1)}px`);
      }
      if (heroBlueBadge) {
        heroBlueBadge.style.setProperty('--bx', `${(curHx * 0.045).toFixed(1)}px`);
        heroBlueBadge.style.setProperty('--by', `${(curHy * 0.045).toFixed(1)}px`);
      }
      if (Math.abs(targetHx - curHx) > 0.3 || Math.abs(targetHy - curHy) > 0.3) {
        heroRaf = requestAnimationFrame(tickHeroAmbient);
      }
    }

    heroSection.addEventListener(
      'pointermove',
      (e) => {
        const rect = heroSection.getBoundingClientRect();
        targetHx = (e.clientX - (rect.left + rect.width * 0.5)) * 0.32;
        targetHy = (e.clientY - (rect.top + rect.height * 0.45)) * 0.28;
        if (heroRaf === null) heroRaf = requestAnimationFrame(tickHeroAmbient);
      },
      { passive: true }
    );

    heroSection.addEventListener('pointerleave', () => {
      targetHx = 0;
      targetHy = 0;
      if (heroRaf === null) heroRaf = requestAnimationFrame(tickHeroAmbient);
    });
  }

  if (heroKeycapBtn) {
    heroKeycapBtn.addEventListener('click', () => {
      heroKeycapBtn.classList.add('is-pressed');
      setTimeout(() => heroKeycapBtn.classList.remove('is-pressed'), 180);
      const statementEl = document.getElementById('statement');
      if (statementEl) {
        statementEl.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
        setTimeout(() => {
          toggleMiniCard(true);
          restartAutoDemo();
        }, 420);
      }
    });
  }

  /* ---------- 2. Bilingual Copy Toggle ---------- */
  const dictEn = {
    'nav.why': 'Philosophy',
    'nav.cap': 'Capabilities',
    'nav.scene': 'Scenarios',
    'nav.demo': 'Live Demo',
    'nav.api': 'API Setup',
    'nav.cta': 'Get v3.2',
    'rail.hero': 'Overview',
    'rail.install': 'Install',
    'hero.pill': 'Zero-server local bilingual reader & web video saver',
    'hero.t1': 'Read',
    'hero.t2': 'Every Web Page',
    'hero.t3': 'Like a Native',
    'hero.sub':
      'Press Alt + T for instant bilingual reading with 5-tier free fallback, anti-clip layout, and web video saver.',
    'hero.cta1': 'Download v3.2',
    'hero.cta2': 'Live Playground',
    'hero.trusted': 'Works seamlessly across Chromium browsers & global feeds',
    'hero.scroll': 'Scroll to explore',
    'edit.click': 'Original · Toggle',
    'edit.q1': 'Good tools should feel invisible. DualPage is crafted for deep reading, ',
    'edit.q2':
      'preserving original typography and breathing room so you finish every foreign article effortlessly.',
    'edit.badge': 'Local Privacy & Stability',
    'edit.m1': 'Runs locally in your browser; keys never leave your device',
    'edit.m2': 'Automatic free engine fallback with zero interruption',
    'cap.h1': 'Explore',
    'cap.h2': 'Focused Capabilities',
    'cap.sub': 'No paywalls or popups—just crisp typography and native reading flow.',
    'cap.all': 'Configure AI →',
    'cap.c1t': 'Anti-Clip Bilingual Layout',
    'cap.c1d': 'Engineered for dynamic feeds, clamped titles, and scroll-reveal cards with auto continuation.',
    'cap.chip1': 'Anti-Clip',
    'cap.chip2': 'Scroll Auto-Sync',
    'cap.chip3': 'First-Screen',
    'cap.chip4': 'CSP Safe',
    'cap.c2t': '5-Tier Free Engines',
    'cap.c2d': 'Works out of the box with Google & Edge batch lines, or plug in DeepSeek, Gemini & Ollama.',
    'cap.c3t': 'Capsule & Video Saver',
    'cap.c3d': 'Shadow DOM isolated capsule with 75%–130% scaling and X.com / HD MP4 & HLS video sniffing.',
    'sc.h1': 'Built for',
    'sc.h2': 'Every Reading Workflow',
    'sc.sub': 'From overseas newsletters and X timelines to deep technical documentation.',
    'sc.r1': 'Articles · Newsletters',
    'sc.try': 'Try live →',
    'sc.try2': 'Try live →',
    'sc.try3': 'Try live →',
    'sc.n1': 'Blogs & X Timelines',
    'sc.f1': 'X.com · Substack · Auto scroll-translate',
    'sc.r2': 'Dev Docs · Safe',
    'sc.n2': 'GitHub & Tech Docs',
    'sc.f2': 'GitHub · MDN · Code & CLI locked',
    'sc.r3': 'Deep Reading · Instant',
    'sc.n3': 'Capsule & Word Bubble',
    'sc.f3': 'Alt + T toggle · Instant selection meaning',
    'sc.quote':
      'Open any foreign newsletter, X timeline, or GitHub doc and press Alt + T—original text stays put while clean Chinese settles right beneath.',
    'sc.cta': 'Open Live Playground →',
    'inst.title': 'Free forever. Ready in 30 seconds.',
    'inst.sub':
      'Download the ZIP package and load it locally for the full DualPage v3.2 experience.',
    'inst.s1t': 'Download & Unzip',
    'inst.s1d': 'Extract into a permanent folder with manifest.json.',
    'inst.s2t': 'Enable Dev Mode',
    'inst.s2d': 'Open Extensions page and toggle Developer Mode (click to copy URL):',
    'inst.s3t': 'Load Unpacked',
    'inst.s3d': 'Select the folder and press Alt + T on any page.',
    'inst.btn': 'Download DualPage v3.2 (ZIP)',
    'inst.api': 'API Setup',
    'footer.tag': 'Zero-server local bilingual reading extension',
  };

  const origZh = {};
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    origZh[el.getAttribute('data-i18n')] = el.textContent;
  });

  let currentLang = readStorage('dualpage-guide-lang') === 'en' ? 'en' : 'zh';

  function updateMetricSuffixes() {
    document.querySelectorAll('[data-count-to]').forEach((el) => {
      const target = el.getAttribute('data-count-to');
      if (el.dataset.counted !== '1') return;
      const suffix =
        el.getAttribute('data-count-suffix') ||
        (currentLang === 'en'
          ? el.getAttribute('data-count-suffix-en')
          : el.getAttribute('data-count-suffix-zh')) ||
        '';
      el.textContent = `${target}${suffix}`;
    });
  }

  function applyLang(lang) {
    currentLang = lang;
    root.lang = lang === 'en' ? 'en' : 'zh-CN';
    if (langBtn) langBtn.textContent = lang === 'en' ? '中文' : 'EN';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      el.textContent = lang === 'en' ? dictEn[k] || origZh[k] : origZh[k];
    });
    updateMetricSuffixes();
    syncMiniStateLabel();
  }

  if (langBtn) {
    langBtn.addEventListener('click', () => {
      const next = currentLang === 'zh' ? 'en' : 'zh';
      applyLang(next);
      writeStorage('dualpage-guide-lang', next);
    });
  }

  /* ---------- 3. Screen 2 Live Auto-Demo Bilingual Card ---------- */
  const demoPairs = [
    {
      tag: 'ESSAY · 01/03',
      en: 'Good tools should feel invisible on every page.',
      zh: '好的工具应当在每一页上自然隐形。',
    },
    {
      tag: 'X.COM · 02/03',
      en: 'Natural language is becoming the universal interface.',
      zh: '自然语言正在成为跨平台的第一交互界面。',
    },
    {
      tag: 'GITHUB · 03/03',
      en: 'Zero servers. Keys stay strictly inside your browser.',
      zh: '零中转服务器，所有密钥严格保存在本地浏览器。',
    },
  ];
  let pairIdx = 0;
  let autoDemoTimer = null;

  function syncMiniStateLabel() {
    if (!miniStateText || !miniThumb) return;
    const isOrig = miniThumb.classList.contains('is-original');
    if (currentLang === 'en') {
      miniStateText.textContent = isOrig ? 'Original mode' : 'Bilingual live';
      if (miniPillBadge) miniPillBadge.textContent = isOrig ? 'Translate' : 'Original · Toggle';
    } else {
      miniStateText.textContent = isOrig ? '当前显示原文' : '实时对照中';
      if (miniPillBadge) miniPillBadge.textContent = isOrig ? '点击开启双语' : '原文 · 切换';
    }
  }

  function triggerSweep() {
    if (!miniThumb) return;
    miniThumb.classList.remove('is-sweeping');
    void miniThumb.offsetWidth;
    miniThumb.classList.add('is-sweeping');
  }

  function toggleMiniCard(advancePhrase) {
    if (!miniThumb) return;
    const isOrig = miniThumb.classList.toggle('is-original');
    if (!isOrig && advancePhrase) {
      pairIdx = (pairIdx + 1) % demoPairs.length;
      if (miniSceneTag) miniSceneTag.textContent = demoPairs[pairIdx].tag;
      if (miniEnText) miniEnText.textContent = demoPairs[pairIdx].en;
      if (miniZhText) miniZhText.textContent = demoPairs[pairIdx].zh;
    }
    if (miniDotBadge) miniDotBadge.textContent = isOrig ? '原' : '译';
    syncMiniStateLabel();
    triggerSweep();
  }

  if (miniThumb) {
    miniThumb.addEventListener('click', () => {
      toggleMiniCard(true);
      restartAutoDemo();
    });
  }

  function restartAutoDemo() {
    if (prefersReduced || !miniThumb) return;
    if (autoDemoTimer) clearInterval(autoDemoTimer);
    autoDemoTimer = setInterval(() => {
      const statementEl = document.getElementById('statement');
      if (!statementEl || !statementEl.classList.contains('is-inview')) return;
      toggleMiniCard(true);
    }, 3400);
  }

  /* ---------- 4. Metric Count-Up ---------- */
  function animateCount(el) {
    const target = Number(el.getAttribute('data-count-to') || '0');
    const getSuffix = () =>
      el.getAttribute('data-count-suffix') ||
      (currentLang === 'en'
        ? el.getAttribute('data-count-suffix-en')
        : el.getAttribute('data-count-suffix-zh')) ||
      '';

    el.dataset.counted = '1';
    if (prefersReduced || !target) {
      el.textContent = `${target}${getSuffix()}`;
      return;
    }

    const duration = 900;
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(target * eased);
      el.textContent = `${val}${getSuffix()}`;
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = `${target}${getSuffix()}`;
      }
    }
    requestAnimationFrame(tick);
  }

  /* ---------- 5. Living Micro-Animations (Screen 3 Engine Chain + Dark Card Glow + Screen 5 Steps + Copy URL) ---------- */
  let engineIdx = 0;
  let engineManualPauseUntil = 0;

  function activateEngineNode(idx) {
    engineIdx = idx;
    engineNodes.forEach((node, i) => node.classList.toggle('is-lit', i === idx));
    const active = engineNodes[idx];
    if (active) {
      if (engineLiveDesc) engineLiveDesc.textContent = active.getAttribute('data-eng-info') || '';
      if (engineLiveMs) engineLiveMs.textContent = active.getAttribute('data-eng-ms') || '';
    }
  }

  engineNodes.forEach((node, idx) => {
    node.addEventListener('click', () => {
      engineManualPauseUntil = Date.now() + 6000;
      activateEngineNode(idx);
    });
  });

  if (!prefersReduced && engineNodes.length > 0) {
    setInterval(() => {
      if (Date.now() < engineManualPauseUntil) return;
      const capEl = document.getElementById('capabilities');
      if (!capEl || !capEl.classList.contains('is-inview')) return;
      activateEngineNode((engineIdx + 1) % engineNodes.length);
    }, 1800);
  }

  document.querySelectorAll('[data-copy-url]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const urlText = btn.getAttribute('data-copy-url') || '';
      if (!urlText) return;
      try {
        await navigator.clipboard.writeText(urlText);
        const orig = btn.textContent;
        btn.classList.add('is-copied');
        btn.textContent = currentLang === 'en' ? `Copied ${urlText}` : `已复制 ${urlText}`;
        setTimeout(() => {
          btn.classList.remove('is-copied');
          btn.textContent = orig;
        }, 1800);
      } catch (_) {}
    });
  });

  if (darkCapCard && !prefersReduced) {
    darkCapCard.addEventListener('pointermove', (e) => {
      const r = darkCapCard.getBoundingClientRect();
      darkCapCard.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      darkCapCard.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    });
  }

  let stepIdx = -1;
  if (!prefersReduced && installSteps.length > 0) {
    setInterval(() => {
      const instEl = document.getElementById('install');
      if (!instEl || !instEl.classList.contains('is-inview')) return;
      stepIdx = (stepIdx + 1) % installSteps.length;
      installSteps.forEach((s, i) => s.classList.toggle('is-pulse', i === stepIdx));
    }, 1800);
  }

  /* ---------- 6. Per-Screen Choreography & Active Rail Sync ---------- */
  let activeScreenIdx = 0;

  function setActiveChapter(id) {
    railDots.forEach((dot) => dot.classList.toggle('is-active', dot.getAttribute('data-rail') === id));
    navLinks.forEach((a) => a.classList.toggle('is-current', a.getAttribute('data-nav') === id));
    const idx = screens.findIndex((s) => s.id === id);
    if (idx !== -1) activeScreenIdx = idx;
  }

  function enterScreen(screen) {
    const firstTime = !screen.classList.contains('is-inview');
    screen.classList.add('is-inview');
    if (firstTime) {
      screen.querySelectorAll('[data-count-to]').forEach((el) => {
        setTimeout(() => animateCount(el), 220);
      });
      if (screen.id === 'statement') {
        setTimeout(triggerSweep, 520);
        restartAutoDemo();
      }
    }
  }

  if (prefersReduced || !('IntersectionObserver' in window)) {
    screens.forEach((s) => enterScreen(s));
  } else {
    // 立即触发首屏（或 URL Hash 目标屏）入场动画，短延迟一帧保证 CSS transition 起跳可见
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const hashId = (window.location.hash || '').replace(/^#/, '');
        const hashEl = hashId ? document.getElementById(hashId) : null;
        if (screens[0]) enterScreen(screens[0]);
        if (hashEl && hashEl.classList.contains('screen')) {
          enterScreen(hashEl);
          setActiveChapter(hashEl.id);
        }
      });
    });

    const ratios = new Map();
    const screenObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
          const tallScreen = entry.boundingClientRect.height > window.innerHeight * 1.15;
          const minRatio = tallScreen ? 0.06 : 0.22;
          if (entry.isIntersecting && entry.intersectionRatio >= minRatio) {
            enterScreen(entry.target);
          }
        });

        let bestId = null;
        let bestRatio = 0;
        ratios.forEach((r, id) => {
          if (r > bestRatio) {
            bestRatio = r;
            bestId = id;
          }
        });
        if (bestId && bestRatio >= 0.15) {
          setActiveChapter(bestId);
        }
      },
      { threshold: [0.06, 0.22, 0.45, 0.7] }
    );
    screens.forEach((s) => screenObserver.observe(s));
  }

  /* ---------- 7. Silky Scroll Progress + Depth Crossfade + Smooth Anchor Glide ---------- */
  let rafId = null;
  let currentDrift = 0;
  const screenStates = screens.map(() => ({ y: 0, scale: 1, opacity: 1 }));
  let customScrollRaf = null;

  function smoothScrollToY(targetY, duration = 760) {
    if (prefersReduced) {
      window.scrollTo(0, targetY);
      return;
    }
    if (customScrollRaf) cancelAnimationFrame(customScrollRaf);
    const startY = window.scrollY;
    const delta = targetY - startY;
    if (Math.abs(delta) < 2) return;
    const prevSnap = root.style.scrollSnapType;
    root.style.scrollSnapType = 'none';
    const startTime = performance.now();

    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      // 柔和的五次缓出减速曲线，起止零顿挫
      const eased = t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
      window.scrollTo(0, startY + delta * eased);
      if (t < 1) {
        customScrollRaf = requestAnimationFrame(step);
      } else {
        customScrollRaf = null;
        root.style.scrollSnapType = prevSnap;
      }
    }
    customScrollRaf = requestAnimationFrame(step);
  }

  // 首屏「下载 v3.2 安装包」：直接触发 ZIP 下载，并同步平滑滚到第 5 屏展示 3 步安装说明
  const heroPrimaryCta = document.getElementById('heroPrimaryCta');
  if (heroPrimaryCta) {
    heroPrimaryCta.addEventListener('click', () => {
      const instEl = document.getElementById('install');
      if (instEl) {
        setTimeout(() => {
          smoothScrollToY(instEl.getBoundingClientRect().top + window.scrollY, 780);
        }, 120);
      }
    });
  }

  // 所有页内锚点统一使用柔和丝滑缓动滚屏
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const id = (link.getAttribute('href') || '').slice(1);
      if (!id) return;
      const target = document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      const top = target.getBoundingClientRect().top + window.scrollY;
      smoothScrollToY(top, 780);
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', `#${id}`);
      }
    });
  });

  // 跨页面跳转丝滑柔切（仅淡出主内容区，顶栏保持稳固且无二次闪烁）
  window.addEventListener('pageshow', () => {
    document.body.classList.remove('is-page-leaving');
  });

  if (!prefersReduced) {
    document.querySelectorAll('a[href$=".html"], a[href*=".html#"], a[href*=".html?"]').forEach((link) => {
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

  function onScrollFrame() {
    rafId = null;
    const vh = window.innerHeight || 900;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    const pct = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    if (scrollProgress) {
      scrollProgress.style.transform = `scaleX(${pct.toFixed(4)})`;
    }
    if (topbar) {
      topbar.classList.toggle('is-scrolled', window.scrollY > 24);
    }

    let needMore = false;
    const desktopDepth = !prefersReduced && window.innerWidth > 760 && vh >= 680;

    // 连续跟随滚屏的柔和景深淡入淡出（消除硬切感）
    screens.forEach((screen, idx) => {
      const st = screenStates[idx];
      let targetY = 0;
      let targetScale = 1;
      let targetOpacity = 1;

      if (desktopDepth) {
        const rect = screen.getBoundingClientRect();
        const centerDist = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
        const clamped = Math.max(-1.1, Math.min(1.1, centerDist));
        const abs = Math.abs(clamped);
        targetY = clamped * 26;
        targetScale = 1 - Math.min(0.048, abs * 0.042);
        targetOpacity = Math.max(0.28, 1 - Math.pow(abs, 1.55) * 0.68);
      }

      st.y += (targetY - st.y) * 0.18;
      st.scale += (targetScale - st.scale) * 0.18;
      st.opacity += (targetOpacity - st.opacity) * 0.18;

      screen.style.setProperty('--sc-y', `${st.y.toFixed(2)}px`);
      screen.style.setProperty('--sc-scale', st.scale.toFixed(4));
      screen.style.setProperty('--sc-opacity', st.opacity.toFixed(3));

      if (
        Math.abs(targetY - st.y) > 0.25 ||
        Math.abs(targetScale - st.scale) > 0.0008 ||
        Math.abs(targetOpacity - st.opacity) > 0.005
      ) {
        needMore = true;
      }
    });

    if (desktopDepth && floatingQuote && scenariosStage) {
      const rect = scenariosStage.getBoundingClientRect();
      const p = Math.max(-1, Math.min(1, (rect.top + rect.height * 0.5 - vh * 0.5) / vh));
      const targetDrift = p * 22;
      currentDrift += (targetDrift - currentDrift) * 0.18;
      floatingQuote.style.setProperty('--quote-drift', `${currentDrift.toFixed(2)}px`);
      if (Math.abs(targetDrift - currentDrift) > 0.2) needMore = true;
    }

    if (needMore) {
      rafId = requestAnimationFrame(onScrollFrame);
    }
  }

  window.addEventListener(
    'scroll',
    () => {
      if (rafId === null) rafId = requestAnimationFrame(onScrollFrame);
    },
    { passive: true }
  );
  onScrollFrame();

  /* ---------- 8. Keyboard Shortcuts (Alt+T & PageUp/PageDown) ---------- */
  window.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 't' || e.key === 'T')) {
      e.preventDefault();
      toggleMiniCard(true);
      restartAutoDemo();
      return;
    }
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'PageDown' || (e.key === 'ArrowDown' && e.altKey)) {
      const next = screens[Math.min(screens.length - 1, activeScreenIdx + 1)];
      if (next) {
        e.preventDefault();
        smoothScrollToY(next.getBoundingClientRect().top + window.scrollY, 780);
      }
    } else if (e.key === 'PageUp' || (e.key === 'ArrowUp' && e.altKey)) {
      const prev = screens[Math.max(0, activeScreenIdx - 1)];
      if (prev) {
        e.preventDefault();
        smoothScrollToY(prev.getBoundingClientRect().top + window.scrollY, 780);
      }
    }
  });

  if (currentLang === 'en') {
    applyLang('en');
  } else {
    syncMiniStateLabel();
  }
})();
