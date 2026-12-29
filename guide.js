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
  const miniEnText = document.getElementById('miniEnText');
  const miniZhText = document.getElementById('miniZhText');
  const darkCapCard = document.getElementById('darkCapCard');
  const engineNodes = Array.from(document.querySelectorAll('#engineChain .engine-node'));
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
      setHeroBeat(heroBeatOrder[heroBeatIdx] === 'bilingual' ? 'idle' : 'bilingual', true);
    });
  }

  /* ---------- 1c. Notion-Style 4-Beat Hero Cinema Director ---------- */
  const notionStage = document.getElementById('notionStage');
  const stageBeatTag = document.getElementById('stageBeatTag');
  const stageCapsuleText = document.getElementById('stageCapsuleText');
  const stageCursor = document.getElementById('stageCursor');
  const stagePauseBtn = document.getElementById('stagePauseBtn');
  const dockBtns = Array.from(document.querySelectorAll('[data-beat-btn]'));

  const heroBeatOrder = ['idle', 'bilingual', 'selection', 'popup'];
  const beatMeta = {
    idle: { tag: '准备就绪 · 原网页', capsule: '翻译', duration: 2100 },
    bilingual: { tag: '双语对照 · 代码块已保护', capsule: '原文', duration: 3600 },
    selection: { tag: '划词即译 · 轻盈气泡', capsule: '原文', duration: 3400 },
    popup: { tag: '圆角弹窗 · 网页视频嗅探', capsule: '原文', duration: 3800 },
  };
  let heroBeatIdx = 0;
  let heroPaused = false;
  let heroBeatTimer = null;

  function triggerCursorClick() {
    if (!stageCursor || prefersReduced) return;
    stageCursor.classList.remove('is-clicking');
    void stageCursor.offsetWidth;
    stageCursor.classList.add('is-clicking');
  }

  function setHeroBeat(beat, fromUser) {
    if (!notionStage) return;
    const idx = heroBeatOrder.indexOf(beat);
    if (idx !== -1) heroBeatIdx = idx;
    notionStage.setAttribute('data-beat', beat);

    const meta = beatMeta[beat] || beatMeta.idle;
    if (stageBeatTag) stageBeatTag.textContent = meta.tag;
    if (stageCapsuleText) stageCapsuleText.textContent = meta.capsule;
    dockBtns.forEach((b) =>
      b.classList.toggle('is-active', b.getAttribute('data-beat-btn') === beat)
    );

    if (beat !== 'idle') {
      setTimeout(triggerCursorClick, 560);
    }

    if (fromUser && !heroPaused) {
      scheduleNextBeat();
    }
  }

  function scheduleNextBeat() {
    clearTimeout(heroBeatTimer);
    if (heroPaused || prefersReduced || !notionStage) return;
    const curBeat = heroBeatOrder[heroBeatIdx];
    const wait = (beatMeta[curBeat] && beatMeta[curBeat].duration) || 3200;
    heroBeatTimer = setTimeout(() => {
      const heroEl = document.getElementById('hero');
      if (heroEl && heroEl.getBoundingClientRect().bottom < 120) {
        scheduleNextBeat();
        return;
      }
      const nextIdx = (heroBeatIdx + 1) % heroBeatOrder.length;
      setHeroBeat(heroBeatOrder[nextIdx], false);
      scheduleNextBeat();
    }, wait);
  }

  dockBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setHeroBeat(btn.getAttribute('data-beat-btn'), true);
    });
  });

  if (stagePauseBtn) {
    stagePauseBtn.addEventListener('click', () => {
      heroPaused = !heroPaused;
      stagePauseBtn.textContent = heroPaused ? '▶' : '❚❚';
      stagePauseBtn.setAttribute('aria-label', heroPaused ? '继续演示动画' : '暂停演示动画');
      if (heroPaused) {
        clearTimeout(heroBeatTimer);
      } else {
        scheduleNextBeat();
      }
    });
  }

  if (notionStage) {
    if (prefersReduced) {
      setHeroBeat('bilingual', false);
    } else {
      setHeroBeat('idle', false);
      scheduleNextBeat();
    }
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
    'hero.pill': 'DualPage v3.2 · Zero-server local bilingual reader',
    'hero.t1': 'Read',
    'hero.t2': 'Every Web Page',
    'hero.t3': 'Like a Native',
    'hero.sub':
      'Press Alt + T for instant bilingual reading with 5-tier free fallback, anti-clip layout, and web video saver.',
    'hero.cta1': 'Download v3.2',
    'hero.cta2': 'Live Playground',
    'hero.trusted': 'Built for modern browsers & daily reading',
    'hero.scroll': 'Scroll to explore',
    'edit.click': 'Click to toggle',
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
    'cap.side': 'Capabilities',
    'cap.c1t': 'Anti-Clip Bilingual Layout',
    'cap.c1d': 'Engineered for dynamic feeds and complex containers with seamless continuation.',
    'cap.chip1': 'Anti-Clip',
    'cap.chip2': 'Auto Continue',
    'cap.chip3': 'First-Screen',
    'cap.chip4': 'CSP Safe',
    'cap.c2t': '5-Tier Free Engines',
    'cap.c2d': 'Works out of the box with Google & Edge, or plug in DeepSeek and Ollama.',
    'cap.c3t': 'Capsule & Video Saver',
    'cap.c3d': 'Shadow DOM isolated capsule with 75%–130% scaling and HD MP4/HLS sniffing.',
    'sc.h1': 'Built for',
    'sc.h2': 'Every Reading Workflow',
    'sc.sub': 'From overseas newsletters and blogs to deep technical documentation.',
    'sc.r1': 'Articles · Newsletters',
    'sc.n1': 'Foreign Blogs & Feeds',
    'sc.f1': 'Substack · Medium · Paragraph-by-paragraph',
    'sc.r2': 'Dev Docs · Safe',
    'sc.n2': 'GitHub & Tech Docs',
    'sc.f2': 'GitHub · Docs · Code blocks locked',
    'sc.r3': 'Deep Reading · Instant',
    'sc.n3': 'Capsule & Instant Bubble',
    'sc.f3': 'Alt + T · Hover & selection bubble',
    'sc.quote':
      '“Press Alt + T—original text stays intact while clean Chinese settles right beneath. Zero popups, just natural reading.”',
    'sc.author': 'DualPage v3.2 · Minimal Bilingual Reading',
    'inst.title': 'Free forever. Ready in 30 seconds.',
    'inst.sub':
      'Download the ZIP package and load it locally for the full DualPage v3.2 experience.',
    'inst.s1t': 'Download & Unzip',
    'inst.s1d': 'Extract into a permanent folder with manifest.json.',
    'inst.s2t': 'Enable Dev Mode',
    'inst.s2d': 'Toggle Developer Mode in Chrome or Edge Extensions.',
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
    { en: 'Read like a native.', zh: '如原生般自然阅读。' },
    { en: 'Zero servers. Pure speed.', zh: '零服务器，纯本地极速。' },
    { en: 'Original layout intact.', zh: '原网页排版呼吸感完整保留。' },
  ];
  let pairIdx = 0;
  let autoDemoTimer = null;

  function syncMiniStateLabel() {
    if (!miniStateText || !miniThumb) return;
    const isOrig = miniThumb.classList.contains('is-original');
    if (currentLang === 'en') {
      miniStateText.textContent = isOrig ? 'Original only' : 'Bilingual live';
    } else {
      miniStateText.textContent = isOrig ? '已切回原文' : '实时对照中';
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

  /* ---------- 5. Living Micro-Animations (Screen 3 Engine Chain + Dark Card Glow + Screen 5 Steps) ---------- */
  let engineIdx = 0;
  if (!prefersReduced && engineNodes.length > 0) {
    setInterval(() => {
      const capEl = document.getElementById('capabilities');
      if (!capEl || !capEl.classList.contains('is-inview')) return;
      engineIdx = (engineIdx + 1) % engineNodes.length;
      engineNodes.forEach((node, i) => node.classList.toggle('is-lit', i === engineIdx));
    }, 1350);
  }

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

  /* ---------- 7. Scroll Progress + Topbar Glass + Quote Parallax ---------- */
  let rafId = null;
  let currentDrift = 0;

  function onScrollFrame() {
    rafId = null;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    if (scrollProgress) {
      scrollProgress.style.transform = `scaleX(${pct.toFixed(4)})`;
    }
    if (topbar) {
      topbar.classList.toggle('is-scrolled', window.scrollY > 24);
    }

    if (!prefersReduced && floatingQuote && scenariosStage && window.innerWidth > 920) {
      const rect = scenariosStage.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const p = Math.max(-1, Math.min(1, (rect.top + rect.height * 0.5 - vh * 0.5) / vh));
      const targetDrift = p * 22;
      currentDrift += (targetDrift - currentDrift) * 0.2;
      floatingQuote.style.setProperty('--quote-drift', `${currentDrift.toFixed(2)}px`);
      if (Math.abs(targetDrift - currentDrift) > 0.2) {
        rafId = requestAnimationFrame(onScrollFrame);
      }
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
      if (activeScreenIdx === 0 && notionStage) {
        if (heroKeycapBtn) {
          heroKeycapBtn.classList.add('is-pressed');
          setTimeout(() => heroKeycapBtn.classList.remove('is-pressed'), 180);
        }
        setHeroBeat(heroBeatOrder[heroBeatIdx] === 'bilingual' ? 'idle' : 'bilingual', true);
      } else {
        toggleMiniCard(true);
        restartAutoDemo();
      }
      return;
    }
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'PageDown' || (e.key === 'ArrowDown' && e.altKey)) {
      const next = screens[Math.min(screens.length - 1, activeScreenIdx + 1)];
      if (next) {
        e.preventDefault();
        next.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
      }
    } else if (e.key === 'PageUp' || (e.key === 'ArrowUp' && e.altKey)) {
      const prev = screens[Math.max(0, activeScreenIdx - 1)];
      if (prev) {
        e.preventDefault();
        prev.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
      }
    }
  });

  if (currentLang === 'en') {
    applyLang('en');
  } else {
    syncMiniStateLabel();
  }
})();
