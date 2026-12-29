/* DualPage Guide (Stitch Editorial Light) — MV3 CSP Safe Script */
(() => {
  'use strict';

  const root = document.documentElement;
  const themeBtn = document.getElementById('themeBtn');
  const langBtn = document.getElementById('langBtn');
  const topbar = document.getElementById('topbar');
  const miniThumb = document.getElementById('miniThumbToggle');
  const miniDotBadge = document.getElementById('miniDotBadge');
  const floatingQuote = document.getElementById('floatingQuoteCard');
  const scenariosStage = document.getElementById('scenariosStage');

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. Theme Toggle + Persistence ---------- */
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

  const savedTheme = readStorage('dualpage-guide-theme');
  applyTheme(savedTheme === 'dark' ? 'dark' : 'light');

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      writeStorage('dualpage-guide-theme', next);
    });
  }

  /* ---------- 2. Bilingual Copy Toggle (Zero innerHTML) ---------- */
  const dictEn = {
    'nav.why': 'Philosophy',
    'nav.cap': 'Capabilities',
    'nav.scene': 'Scenarios',
    'nav.demo': 'Live Demo',
    'nav.api': 'API Setup',
    'nav.cta': 'Get v3.2',
    'hero.pill': 'DualPage v3.2 · Zero-server local bilingual reader',
    'hero.t1': 'Read',
    'hero.t2': 'Every Web Page',
    'hero.t3': 'Like a Native',
    'hero.sub':
      'Press Alt + T for instant bilingual reading with 5-tier free fallback, anti-clip layout, and web video saver.',
    'hero.cta1': 'Download v3.2',
    'hero.cta2': 'Live Playground',
    'hero.trusted': 'Built for modern browsers & daily reading',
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
  }

  if (currentLang === 'en') {
    applyLang('en');
  }

  if (langBtn) {
    langBtn.addEventListener('click', () => {
      const next = currentLang === 'zh' ? 'en' : 'zh';
      applyLang(next);
      writeStorage('dualpage-guide-lang', next);
    });
  }

  /* ---------- 3. Interactive Mini Bilingual Card (Click or Alt+T) ---------- */
  function toggleMiniCard() {
    if (!miniThumb) return;
    const isOrig = miniThumb.classList.toggle('is-original');
    if (miniDotBadge) {
      miniDotBadge.textContent = isOrig ? '原' : '译';
    }
    miniThumb.classList.remove('is-sweeping');
    void miniThumb.offsetWidth;
    miniThumb.classList.add('is-sweeping');
  }

  if (miniThumb) {
    miniThumb.addEventListener('click', toggleMiniCard);
  }

  window.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 't' || e.key === 'T')) {
      e.preventDefault();
      toggleMiniCard();
    }
  });

  /* ---------- 4. Quiet Scroll Reveals + Metric Count-Up ---------- */
  function animateCount(el) {
    if (el.dataset.counted === '1') return;
    el.dataset.counted = '1';
    const target = Number(el.getAttribute('data-count-to') || '0');
    const getSuffix = () =>
      el.getAttribute('data-count-suffix') ||
      (currentLang === 'en'
        ? el.getAttribute('data-count-suffix-en')
        : el.getAttribute('data-count-suffix-zh')) ||
      '';

    if (prefersReduced || !target) {
      el.textContent = `${target}${getSuffix()}`;
      return;
    }

    const duration = 680;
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

  const revealEls = document.querySelectorAll('.reveal');
  if (prefersReduced || !('IntersectionObserver' in window)) {
    revealEls.forEach((el) => el.classList.add('is-visible'));
    document.querySelectorAll('[data-count-to]').forEach(animateCount);
  } else {
    const vh = window.innerHeight || 900;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.remove('is-pending');
          entry.target.classList.add('is-visible');
          entry.target.querySelectorAll('[data-count-to]').forEach(animateCount);
          io.unobserve(entry.target);
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );
    revealEls.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top > vh * 0.94) {
        el.classList.add('is-pending');
        io.observe(el);
      } else {
        el.classList.add('is-visible');
        el.querySelectorAll('[data-count-to]').forEach(animateCount);
      }
    });
  }

  /* ---------- 5. Subtle Topbar Elevation & Quote Card Micro-Parallax ---------- */
  let rafId = null;
  let currentDrift = 0;

  function onScrollFrame() {
    rafId = null;
    if (topbar) {
      topbar.classList.toggle('is-scrolled', window.scrollY > 12);
    }

    if (
      !prefersReduced &&
      floatingQuote &&
      scenariosStage &&
      window.innerWidth > 900
    ) {
      const rect = scenariosStage.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const progress = Math.max(-1, Math.min(1, (rect.top + rect.height * 0.5 - vh * 0.5) / vh));
      const targetDrift = progress * 14;
      currentDrift += (targetDrift - currentDrift) * 0.25;
      floatingQuote.style.setProperty('--quote-drift', `${currentDrift.toFixed(2)}px`);
      if (Math.abs(targetDrift - currentDrift) > 0.15) {
        rafId = requestAnimationFrame(onScrollFrame);
      }
    }
  }

  window.addEventListener(
    'scroll',
    () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(onScrollFrame);
      }
    },
    { passive: true }
  );
  onScrollFrame();
})();
