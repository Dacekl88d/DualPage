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
  const screens = Array.from(document.querySelectorAll('.screen'));
  const railDots = Array.from(document.querySelectorAll('.rail-dot'));
  const navLinks = Array.from(document.querySelectorAll('.nav-links a[data-nav]'));

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  let prefersReduced = motionQuery.matches;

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

  let heroRaf = null;
  let targetHx = 0;
  let targetHy = 0;
  let curHx = 0;
  let curHy = 0;

  function resetHeroMotion() {
    cancelAnimationFrame(heroRaf);
    heroRaf = null;
    targetHx = targetHy = curHx = curHy = 0;
    heroCursorGlow?.style.removeProperty('--hx');
    heroCursorGlow?.style.removeProperty('--hy');
    heroBlueBadge?.style.removeProperty('--bx');
    heroBlueBadge?.style.removeProperty('--by');
  }

  function tickHeroAmbient() {
    heroRaf = null;
    if (prefersReduced || document.hidden || !pointerQuery.matches) return;
    curHx += (targetHx - curHx) * 0.14;
    curHy += (targetHy - curHy) * 0.14;
    heroCursorGlow?.style.setProperty('--hx', `${curHx.toFixed(1)}px`);
    heroCursorGlow?.style.setProperty('--hy', `${curHy.toFixed(1)}px`);
    heroBlueBadge?.style.setProperty('--bx', `${(curHx * 0.035).toFixed(1)}px`);
    heroBlueBadge?.style.setProperty('--by', `${(curHy * 0.035).toFixed(1)}px`);
    if (Math.abs(targetHx - curHx) > 0.3 || Math.abs(targetHy - curHy) > 0.3) {
      heroRaf = requestAnimationFrame(tickHeroAmbient);
    }
  }

  heroSection?.addEventListener('pointermove', (e) => {
    if (prefersReduced || !pointerQuery.matches || e.pointerType === 'touch') return;
    const rect = heroSection.getBoundingClientRect();
    targetHx = (e.clientX - (rect.left + rect.width * 0.5)) * 0.22;
    targetHy = (e.clientY - (rect.top + rect.height * 0.45)) * 0.2;
    if (heroRaf === null) heroRaf = requestAnimationFrame(tickHeroAmbient);
  }, { passive: true });
  heroSection?.addEventListener('pointerleave', () => {
    targetHx = targetHy = 0;
    if (heroRaf === null) heroRaf = requestAnimationFrame(tickHeroAmbient);
  });

  heroKeycapBtn?.addEventListener('click', () => {
    const statement = document.getElementById('statement');
    if (!statement) return;
    scrollToSection(statement);
    toggleMiniCard(true);
    pauseMiniDemo = true;
    syncDemoTimers();
  });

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
  let pauseMiniDemo = false;
  let sweepAnimation = null;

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
    sweepAnimation?.cancel();
    const beam = miniThumb?.querySelector('.scan-beam');
    if (!beam || prefersReduced || document.hidden || !beam.animate) return;
    sweepAnimation = beam.animate([
      { transform: 'translateX(-130%)', opacity: 0 },
      { opacity: 1, offset: 0.2 },
      { transform: 'translateX(130%)', opacity: 0 },
    ], { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  }

  function toggleMiniCard(advancePhrase) {
    if (!miniThumb) return;
    const isOrig = miniThumb.classList.toggle('is-original');
    miniThumb.setAttribute('aria-pressed', String(!isOrig));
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
    miniThumb.setAttribute('aria-pressed', String(!miniThumb.classList.contains('is-original')));
    miniThumb.addEventListener('click', () => {
      toggleMiniCard(true);
      // Keep a reader's chosen mode; autoplay resumes on the next visit to this section.
      pauseMiniDemo = true;
      syncDemoTimers();
    });
  }

  /* ---------- 4. Metric Count-Up ---------- */
  const countFrames = new Map();
  function animateCount(el) {
    if (el.dataset.counted === '1') return;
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
      const t = prefersReduced || document.hidden ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(target * eased);
      el.textContent = `${val}${getSuffix()}`;
      if (t < 1) {
        countFrames.set(el, requestAnimationFrame(tick));
      } else {
        el.textContent = `${target}${getSuffix()}`;
        countFrames.delete(el);
      }
    }
    countFrames.set(el, requestAnimationFrame(tick));
  }

  /* ---------- 5. Visible-only demonstrations ---------- */
  let engineIdx = 0;
  let engineManualPause = false;
  let stepIdx = -1;
  const visibleDemos = new Set();
  const demoTimers = new Map();
  const hoveredDemos = new Set();
  const engineChain = document.getElementById('engineChain');
  const stepsContainer = document.getElementById('installSteps');

  function activateEngineNode(idx) {
    engineIdx = idx;
    engineNodes.forEach((node, i) => {
      node.classList.toggle('is-lit', i === idx);
      node.setAttribute('aria-pressed', String(i === idx));
    });
    const active = engineNodes[idx];
    if (active) {
      if (engineLiveDesc) engineLiveDesc.textContent = active.dataset.engInfo || '';
      if (engineLiveMs) engineLiveMs.textContent = active.dataset.engMs || '';
    }
  }
  engineNodes.forEach((node, idx) => {
    node.addEventListener('click', () => {
      engineManualPause = true;
      activateEngineNode(idx);
      syncDemoTimers();
    });
  });
  if (engineNodes.length) activateEngineNode(0);

  function syncDemoTimers() {
    const demos = [
      { id: 'statement', el: miniThumb, paused: pauseMiniDemo, delay: 4000,
        run: () => toggleMiniCard(true) },
      { id: 'capabilities', el: engineChain, paused: engineManualPause, delay: 2600,
        run: () => activateEngineNode((engineIdx + 1) % engineNodes.length) },
      { id: 'install', el: stepsContainer, paused: false, delay: 2600,
        run: () => {
          stepIdx = (stepIdx + 1) % installSteps.length;
          installSteps.forEach((step, i) => step.classList.toggle('is-pulse', i === stepIdx));
        } },
    ];
    demos.forEach((demo) => {
      const shouldRun = demo.el && !prefersReduced && !document.hidden &&
        visibleDemos.has(demo.el) && !demo.paused && !hoveredDemos.has(demo.el) &&
        !demo.el.contains(document.activeElement);
      if (!shouldRun) {
        clearInterval(demoTimers.get(demo.id));
        demoTimers.delete(demo.id);
      } else if (!demoTimers.has(demo.id)) {
        demoTimers.set(demo.id, setInterval(demo.run, demo.delay));
      }
    });
  }
  [miniThumb, engineChain, stepsContainer].filter(Boolean).forEach((el) => {
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      hoveredDemos.add(el);
      syncDemoTimers();
    });
    el.addEventListener('pointerleave', () => {
      hoveredDemos.delete(el);
      syncDemoTimers();
    });
    el.addEventListener('focusin', syncDemoTimers);
    el.addEventListener('focusout', () => queueMicrotask(syncDemoTimers));
  });

  document.querySelectorAll('[data-copy-url]').forEach((btn) => {
    let resetTimer;
    const label = btn.textContent;
    btn.addEventListener('click', async () => {
      const urlText = btn.dataset.copyUrl;
      if (!urlText) return;
      try {
        await navigator.clipboard.writeText(urlText);
        clearTimeout(resetTimer);
        btn.classList.add('is-copied');
        btn.textContent = currentLang === 'en' ? `Copied ${urlText}` : `已复制 ${urlText}`;
        resetTimer = setTimeout(() => {
          btn.classList.remove('is-copied');
          btn.textContent = label;
        }, 1800);
      } catch (_) {}
    });
  });

  let cardRaf = null;
  let cardPointer;
  darkCapCard?.addEventListener('pointermove', (e) => {
    if (prefersReduced || !pointerQuery.matches || e.pointerType === 'touch') return;
    cardPointer = { x: e.clientX, y: e.clientY };
    if (cardRaf !== null) return;
    cardRaf = requestAnimationFrame(() => {
      cardRaf = null;
      const r = darkCapCard.getBoundingClientRect();
      darkCapCard.style.setProperty('--mx', `${((cardPointer.x - r.left) / r.width) * 100}%`);
      darkCapCard.style.setProperty('--my', `${((cardPointer.y - r.top) / r.height) * 100}%`);
    });
  }, { passive: true });

  /* ---------- 6. One-time reveals, independent of section height ---------- */
  const revealElements = Array.from(document.querySelectorAll('[data-anim], .line-inner'));
  let revealObserver;
  const revealTimers = new Map();

  function finishReveal(el) {
    el.classList.add('is-revealed');
    el.classList.remove('is-revealing');
    clearTimeout(revealTimers.get(el));
    revealTimers.delete(el);
  }
  function reveal(el, immediate = false) {
    if (el.classList.contains('is-revealed')) {
      if (immediate) finishReveal(el);
      return;
    }
    el.classList.add('is-revealed');
    revealObserver?.unobserve(el);
    el.querySelectorAll('[data-count-to]').forEach(animateCount);
    if (immediate || prefersReduced) finishReveal(el);
    else revealTimers.set(el, setTimeout(() => finishReveal(el), 950));
  }
  function revealAll() {
    revealObserver?.disconnect();
    revealElements.forEach((el) => reveal(el, true));
    screens.forEach((screen) => screen.classList.add('is-inview'));
  }

  if (!prefersReduced && 'IntersectionObserver' in window) {
    revealElements.forEach((el) => el.classList.add('is-revealing'));
    root.classList.add('motion-ready');
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) reveal(entry.target);
      });
    }, { threshold: 0, rootMargin: '0px 0px -24px 0px' });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      revealElements.forEach((el) => revealObserver.observe(el));
    }));
  } else {
    revealAll();
  }

  // Keyboard users should never tab into a still-hidden card.
  document.addEventListener('focusin', (e) => {
    let el = e.target;
    while (el && el !== document.body) {
      if (el.matches('[data-anim], .line-inner')) reveal(el, true);
      el = el.parentElement;
    }
  });

  if ('IntersectionObserver' in window) {
    const screenObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const screen = entry.target;
        const visible = entry.isIntersecting && entry.intersectionRatio >= 0.001;
        screen.classList.toggle('is-visible', visible);
        if (visible) {
          screen.classList.add('is-inview');
        } else {
          if (screen.id === 'hero') resetHeroMotion();
          if (screen.id === 'statement') pauseMiniDemo = false;
          if (screen.id === 'capabilities') engineManualPause = false;
        }
      });
      syncDemoTimers();
    }, { threshold: [0, 0.001] });
    screens.forEach((screen) => screenObserver.observe(screen));

    // A tall mobile section can be visible while its demo is still below the fold.
    const demoObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.1) visibleDemos.add(entry.target);
        else visibleDemos.delete(entry.target);
      });
      syncDemoTimers();
    }, { threshold: [0, 0.1] });
    [miniThumb, engineChain, stepsContainer].filter(Boolean).forEach((el) => demoObserver.observe(el));
  }

  /* ---------- 7. Native scrolling: no competing easing loops or scroll snap ---------- */
  let rafId = null;
  let activeScreenId = '';
  let programmaticScroll = false;
  let scrollEndTimer;

  function stopProgrammaticScroll() {
    if (!programmaticScroll) return;
    programmaticScroll = false;
    clearTimeout(scrollEndTimer);
    window.scrollTo({ top: window.scrollY, behavior: 'instant' });
  }
  function scrollToSection(section) {
    stopProgrammaticScroll();
    const top = section.getBoundingClientRect().top + window.scrollY;
    programmaticScroll = !prefersReduced;
    window.scrollTo({ top, behavior: prefersReduced ? 'instant' : 'smooth' });
    scrollEndTimer = setTimeout(() => { programmaticScroll = false; }, 1600);
  }
  window.addEventListener('scrollend', () => {
    programmaticScroll = false;
    clearTimeout(scrollEndTimer);
  });
  window.addEventListener('wheel', stopProgrammaticScroll, { passive: true });
  window.addEventListener('touchstart', stopProgrammaticScroll, { passive: true });
  window.addEventListener('pointerdown', stopProgrammaticScroll, { passive: true });

  document.getElementById('heroPrimaryCta')?.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const install = document.getElementById('install');
    if (install) scrollToSection(install);
  });
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const id = link.getAttribute('href').slice(1);
      const target = document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      scrollToSection(target);
      if (window.location.hash !== `#${id}`) window.history.replaceState(null, '', `#${id}`);
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });
  });

  function onScrollFrame() {
    rafId = null;
    const vh = window.innerHeight;
    const maxScroll = Math.max(1, root.scrollHeight - vh);
    const pct = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    const readingLine = Math.min(vh * 0.4, 320);
    // Read all geometry before changing classes/styles to avoid forced layout per section.
    const positions = screens.map((screen) => ({ screen, top: screen.getBoundingClientRect().top }));
    const current = positions.filter(({ top }) => top <= readingLine).at(-1)?.screen || screens[0];
    if (scrollProgress) scrollProgress.style.transform = `scaleX(${pct.toFixed(4)})`;
    topbar?.classList.toggle('is-scrolled', window.scrollY > 24);
    if (current && current.id !== activeScreenId) {
      activeScreenId = current.id;
      [...railDots, ...navLinks].forEach((link) => {
        const active = (link.dataset.rail || link.dataset.nav) === activeScreenId;
        link.classList.toggle(link.dataset.rail ? 'is-active' : 'is-current', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
  }
  function scheduleScrollFrame() {
    if (rafId === null && !document.hidden) rafId = requestAnimationFrame(onScrollFrame);
  }
  window.addEventListener('scroll', scheduleScrollFrame, { passive: true });
  window.addEventListener('resize', scheduleScrollFrame, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(scheduleScrollFrame).observe(document.body);
  onScrollFrame();

  /* ---------- 8. Motion preferences, page lifecycle and keyboard ---------- */
  function settleMotion() {
    resetHeroMotion();
    cancelAnimationFrame(cardRaf);
    cardRaf = null;
    sweepAnimation?.cancel();
    countFrames.forEach((frame) => cancelAnimationFrame(frame));
    countFrames.clear();
    updateMetricSuffixes();
  }
  motionQuery.addEventListener('change', (event) => {
    prefersReduced = event.matches;
    if (prefersReduced) {
      stopProgrammaticScroll();
      settleMotion();
      revealAll();
      installSteps.forEach((step) => step.classList.remove('is-pulse'));
    }
    syncDemoTimers();
  });
  pointerQuery.addEventListener('change', () => {
    resetHeroMotion();
    hoveredDemos.clear();
    syncDemoTimers();
  });
  document.addEventListener('visibilitychange', () => {
    root.classList.toggle('is-page-hidden', document.hidden);
    if (document.hidden) {
      settleMotion();
      cancelAnimationFrame(rafId);
      rafId = null;
    } else scheduleScrollFrame();
    syncDemoTimers();
  });
  window.addEventListener('pagehide', () => {
    settleMotion();
    demoTimers.forEach(clearInterval);
    demoTimers.clear();
  });
  window.addEventListener('pageshow', () => {
    root.classList.toggle('is-page-hidden', document.hidden);
    scheduleScrollFrame();
    syncDemoTimers();
  });
  window.addEventListener('keydown', (e) => {
    const editing = e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
    if (editing || e.defaultPrevented) return;
    if (['Escape', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', ' '].includes(e.key)) {
      stopProgrammaticScroll();
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 't') {
      e.preventDefault();
      toggleMiniCard(true);
      pauseMiniDemo = true;
      syncDemoTimers();
    }
    // Leave PageUp/PageDown native, especially on tall mobile sections.
  });

  if (currentLang === 'en') applyLang('en');
  else syncMiniStateLabel();
})();
