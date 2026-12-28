// DualPage v3.2 — 极简第一人称渐进式视差脚本（零内联脚本，零 innerHTML，100% MV3 CSP 合规）
(() => {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const toastEl = document.getElementById("guideToast");
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2000);
  }

  // 1. 明暗主题切换（与 options.js 共用 dualpage_theme）
  const THEME_KEY = "dualpage_theme";
  const themeBtn = document.getElementById("themeToggleBtn");
  const savedTheme = localStorage.getItem(THEME_KEY) || localStorage.getItem("dpGuideTheme");
  if (savedTheme === "dark" || savedTheme === "light") {
    root.setAttribute("data-theme", savedTheme);
  }

  function isDarkNow() {
    return root.getAttribute("data-theme") === "dark";
  }

  function syncThemeIcon() {
    if (themeBtn) themeBtn.textContent = isDarkNow() ? "☀" : "☾";
  }
  syncThemeIcon();

  themeBtn?.addEventListener("click", () => {
    const next = isDarkNow() ? "light" : "dark";
    root.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
    syncThemeIcon();
  });

  // 2. 中英文切换
  const LANG_KEY = "dualpage_guide_lang";
  let currentLang = localStorage.getItem(LANG_KEY) === "en" ? "en" : "zh";
  const langBtn = document.getElementById("langToggleBtn");

  const I18N = {
    zh: {
      "nav.experience": "体验",
      "nav.install": "安装",
      "nav.options": "API",
      "nav.download": "下载",
      "hero.h1a": "打开外语网页，",
      "hero.h1b": "像读母语一样自然。",
      "hero.ctaStart": "向下沉浸体验 ↓",
      "hero.ctaInstall": "获取 v3.2",
      "act1.eye": "01 · 第一人称视角",
      "act1.title": "任意网页，双语自然浮现",
      "act2.eye": "02 · 液态玻璃胶囊",
      "act2.title": "轻悬浮，75%–130% 随手缩放",
      "act3.eye": "03 · 划词即译",
      "act3.title": "生词轻轻一划，释义与朗读即刻到位",
      "act4.eye": "04 · 圆角双栏弹窗",
      "act4.title": "网页翻译与视频下载，合一而不杂",
      "demo.speak": "朗读",
      "demo.copy": "复制",
      "mp.tabTrans": "网页翻译",
      "mp.tabVideo": "网页视频",
      "mp.ctaActive": "恢复网页原文",
      "mp.ctaIdle": "开始实时翻译",
      "mp.rowMode": "显示模式",
      "mp.valBi": "双语对照",
      "mp.rowEngine": "翻译引擎",
      "mp.valGoogle": "Google 免 Key",
      "mp.v1Title": "Liquid Glass 动效实录",
      "mp.dl": "一键下载",
      "mp.cp": "复制直链",
      "inst.title": "30 秒本地装好",
      "inst.s1": "下载并解压 ZIP",
      "inst.h1": "保留解压目录",
      "inst.s2": "开启开发者模式",
      "inst.s3": "加载已解压目录",
      "inst.h3": "按 Alt + T 随时开关",
      "inst.cta": "下载 DualPage v3.2",
      "inst.optLink": "API 与术语配置 →",
      "foot.priv": "DualPage v3.2 · 零服务器本地运行",
      "foot.opt": "API 配置",
      "foot.rel": "历史版本"
    },
    en: {
      "nav.experience": "Tour",
      "nav.install": "Install",
      "nav.options": "API",
      "nav.download": "Get",
      "hero.h1a": "Open any foreign page,",
      "hero.h1b": "read like a native.",
      "hero.ctaStart": "Scroll to Explore ↓",
      "hero.ctaInstall": "Get v3.2",
      "act1.eye": "01 · First-Person POV",
      "act1.title": "Bilingual translations bloom in place",
      "act2.eye": "02 · Liquid Glass Capsule",
      "act2.title": "Floats lightly. Scales 75%–130%.",
      "act3.eye": "03 · Instant Selection",
      "act3.title": "Highlight any phrase to read or pronounce",
      "act4.eye": "04 · Unified Rounded Popup",
      "act4.title": "Web translation & video saver, one clean surface",
      "demo.speak": "Speak",
      "demo.copy": "Copy",
      "mp.tabTrans": "Translate",
      "mp.tabVideo": "Videos",
      "mp.ctaActive": "Show Original",
      "mp.ctaIdle": "Translate Page",
      "mp.rowMode": "Display",
      "mp.valBi": "Bilingual",
      "mp.rowEngine": "Engine",
      "mp.valGoogle": "Google (No Key)",
      "mp.v1Title": "Liquid Glass Motion Reel",
      "mp.dl": "Download",
      "mp.cp": "Copy URL",
      "inst.title": "Installed in 30 seconds",
      "inst.s1": "Unzip package",
      "inst.h1": "Keep folder in place",
      "inst.s2": "Enable Dev Mode",
      "inst.s3": "Load unpacked",
      "inst.h3": "Press Alt + T anytime",
      "inst.cta": "Download DualPage v3.2",
      "inst.optLink": "API & Glossary →",
      "foot.priv": "DualPage v3.2 · Zero-server local extension",
      "foot.opt": "API Setup",
      "foot.rel": "Releases"
    }
  };

  // 3. 轻点地址栏循环演示多网站
  const SITES = [
    {
      url: "developer.apple.com/design",
      headline: "Designing with Spatial Liquid Glass",
      p1Pre: "Interfaces feel effortless when translucent layers react to depth, while ",
      term: "Spatial Liquid Glass",
      p1Post: " adapts softly to light.",
      p1Zh: "当半透明层次回应空间景深时，界面便显得轻盈自然——空间液态玻璃随光线柔和自适应。",
      selZh: "空间液态玻璃"
    },
    {
      url: "theverge.com/tech/reading",
      headline: "Why Quiet Browsers Win Back Focus",
      p1Pre: "Modern reading tools weave ",
      term: "inline bilingual context",
      p1Post: " right beneath each paragraph without breaking layout.",
      p1Zh: "现代阅读工具将行内双语语境自然编织在段落下方，完整保留原有排版。",
      selZh: "行内双语语境"
    },
    {
      url: "x.com/explore/design",
      headline: "Global Design Notes",
      p1Pre: "Shipped zero-server v3.2 with ",
      term: "all-frame sync",
      p1Post: " and instant HD video sniffing inside the rounded popup.",
      p1Zh: "发布零服务器 v3.2：全框架同步翻译，高清视频嗅探直达圆角弹窗。",
      selZh: "全框架同步"
    }
  ];

  let siteIdx = 0;
  let isDemoTranslated = true;

  const mockSiteUrl = document.getElementById("mockSiteUrl");
  const mockHeadline = document.getElementById("mockHeadline");
  const mockP1En = document.getElementById("mockP1En");
  const mockP1Zh = document.getElementById("mockP1Zh");
  const selCardTerm = document.getElementById("selCardTerm");
  const selCardResult = document.getElementById("selCardResult");
  const browserCanvas = document.getElementById("browserCanvas");
  const demoPill = document.getElementById("demoPill");
  const demoPillLabel = document.getElementById("demoPillLabel");
  const demoPopupToggleBtn = document.getElementById("demoPopupToggleBtn");

  function renderSite(idx) {
    const s = SITES[idx % SITES.length];
    if (mockSiteUrl) mockSiteUrl.textContent = s.url;
    if (mockHeadline) mockHeadline.textContent = s.headline;
    if (mockP1En) {
      mockP1En.textContent = "";
      mockP1En.appendChild(document.createTextNode(s.p1Pre));
      const span = document.createElement("span");
      span.className = "sel-mark";
      span.textContent = s.term;
      mockP1En.appendChild(span);
      mockP1En.appendChild(document.createTextNode(s.p1Post));
    }
    if (mockP1Zh) mockP1Zh.textContent = s.p1Zh;
    if (selCardTerm) selCardTerm.textContent = s.term;
    if (selCardResult) selCardResult.textContent = s.selZh;
  }

  function syncDemoTranslationUI() {
    browserCanvas?.classList.toggle("is-translated", isDemoTranslated);
    demoPill?.classList.toggle("is-active", isDemoTranslated);
    if (demoPillLabel) {
      demoPillLabel.textContent = currentLang === "en"
        ? (isDemoTranslated ? "Original" : "Translate")
        : (isDemoTranslated ? "原文" : "翻译");
    }
    if (demoPopupToggleBtn) {
      const dict = I18N[currentLang];
      demoPopupToggleBtn.textContent = isDemoTranslated ? dict["mp.ctaActive"] : dict["mp.ctaIdle"];
    }
  }

  function applyLang(lang) {
    currentLang = lang === "en" ? "en" : "zh";
    localStorage.setItem(LANG_KEY, currentLang);
    root.lang = currentLang === "en" ? "en" : "zh-CN";
    const dict = I18N[currentLang];
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (k && dict[k]) el.textContent = dict[k];
    });
    if (langBtn) langBtn.textContent = currentLang === "en" ? "中文" : "EN";
    syncDemoTranslationUI();
  }

  renderSite(0);
  applyLang(currentLang);

  langBtn?.addEventListener("click", () => applyLang(currentLang === "zh" ? "en" : "zh"));

  document.getElementById("siteCycleBtn")?.addEventListener("click", () => {
    siteIdx = (siteIdx + 1) % SITES.length;
    renderSite(siteIdx);
  });

  demoPill?.addEventListener("click", () => {
    isDemoTranslated = !isDemoTranslated;
    syncDemoTranslationUI();
  });

  demoPopupToggleBtn?.addEventListener("click", () => {
    isDemoTranslated = !isDemoTranslated;
    syncDemoTranslationUI();
  });

  const demoScaleRange = document.getElementById("demoScaleRange");
  const demoScaleVal = document.getElementById("demoScaleVal");
  demoScaleRange?.addEventListener("input", () => {
    const pct = Math.max(75, Math.min(130, Number(demoScaleRange.value) || 100));
    if (demoPill) demoPill.style.setProperty("--s", String(pct / 100));
    if (demoScaleVal) demoScaleVal.textContent = `${pct}%`;
  });

  document.getElementById("demoSpeakBtn")?.addEventListener("click", () => {
    const phrase = SITES[siteIdx].term;
    if ("speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(phrase);
        u.lang = "en-US";
        window.speechSynthesis.speak(u);
      } catch {}
    }
    showToast(currentLang === "en" ? `Speaking: ${phrase}` : `正在朗读：${phrase}`);
  });

  document.getElementById("demoCopySelBtn")?.addEventListener("click", async () => {
    const text = SITES[siteIdx].selZh;
    try {
      await navigator.clipboard.writeText(text);
    } catch {}
    showToast(currentLang === "en" ? `Copied: ${text}` : `已复制：${text}`);
  });

  // 弹窗双 Tab 切换
  const demoPopupTabs = document.getElementById("demoPopupTabs");
  const demoPaneTranslate = document.getElementById("demoPaneTranslate");
  const demoPaneVideo = document.getElementById("demoPaneVideo");

  demoPopupTabs?.addEventListener("click", (e) => {
    const btn = e.target.closest(".mp-tab-btn[data-ptab]");
    if (!btn) return;
    const isVideo = btn.dataset.ptab === "video";
    demoPopupTabs.classList.toggle("is-video", isVideo);
    demoPopupTabs.querySelectorAll(".mp-tab-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    demoPaneTranslate?.classList.toggle("hidden", isVideo);
    demoPaneVideo?.classList.toggle("hidden", !isVideo);
  });

  document.querySelectorAll("[data-demo-dl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      showToast(currentLang === "en" ? "Demo video download ready" : "已触发演示视频下载");
    });
  });

  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = btn.getAttribute("data-copy");
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        showToast(currentLang === "en" ? `Copied ${text}` : `已复制 ${text}`);
      } catch {
        showToast(text);
      }
    });
  });

  // ================= 4. 全居中第一人称渐进式视差引擎 =================
  const cinemaTrack = document.getElementById("cinema");
  const povRig = document.getElementById("povRig");
  const povBrowser = document.getElementById("povBrowser");
  const povCapsuleLayer = document.getElementById("povCapsuleLayer");
  const capsuleDock = document.getElementById("capsuleDock");
  const povSelectionLayer = document.getElementById("povSelectionLayer");
  const povPopupLayer = document.getElementById("povPopupLayer");
  const toolbarExtBtn = document.getElementById("toolbarExtBtn");
  const chapterDots = Array.from(document.querySelectorAll("#chapterNav .cinema-dot"));
  const captions = Array.from(document.querySelectorAll(".stage-caption[data-caption]"));
  const orbs = [
    document.getElementById("orbA"),
    document.getElementById("orbB"),
    document.getElementById("orbC")
  ];

  let targetP = 0;
  let currentP = 0;
  let manualChapter = null;
  let ptrX = 0;
  let ptrY = 0;
  let smoothPtrX = 0;
  let smoothPtrY = 0;

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const isDesktopSticky = () => window.innerWidth > 820;

  function computeScrollP() {
    if (!cinemaTrack || !isDesktopSticky()) {
      return manualChapter !== null ? (manualChapter + 0.5) / 4 : 0.12;
    }
    const rect = cinemaTrack.getBoundingClientRect();
    const scrollable = Math.max(1, cinemaTrack.offsetHeight - window.innerHeight);
    return clamp01(-rect.top / scrollable);
  }

  function renderFrame(p) {
    const actIndex = p < 0.25 ? 0 : p < 0.5 ? 1 : p < 0.75 ? 2 : 3;

    chapterDots.forEach((btn, idx) => btn.classList.toggle("is-active", idx === actIndex));
    captions.forEach((cap) => cap.classList.toggle("is-active", Number(cap.dataset.caption) === actIndex));

    if (!reducedMotion) {
      const sy = window.scrollY || 0;
      if (orbs[0]) orbs[0].style.transform = `translate3d(${Math.sin(p * Math.PI) * 32}px, ${-sy * 0.05}px, 0)`;
      if (orbs[1]) orbs[1].style.transform = `translate3d(${-p * 44}px, ${sy * 0.04}px, 0)`;
      if (orbs[2]) orbs[2].style.transform = `translate3d(${p * 40}px, ${-sy * 0.04}px, 0)`;
    }

    const arrival = smoothstep(0.0, 0.20, p);
    const capsuleFocus = smoothstep(0.24, 0.34, p) * (1 - smoothstep(0.46, 0.54, p));
    const selFocus = smoothstep(0.50, 0.58, p) * (1 - smoothstep(0.71, 0.78, p));
    const popupFocus = smoothstep(0.74, 0.82, p);

    const rotX = reducedMotion ? 0 : lerp(9, 0, arrival) + smoothPtrY * -2.4;
    const rotY = reducedMotion ? 0 : lerp(-3, 0, arrival) + smoothPtrX * 2.8 + popupFocus * -2.0;
    const rigScale = lerp(0.90, 1.0, arrival) + selFocus * 0.02;
    const rigY = lerp(24, 0, arrival);

    if (povRig) {
      povRig.style.transform = `translate3d(0, ${rigY.toFixed(1)}px, 0) scale(${rigScale.toFixed(4)}) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
    }

    // Act 2 时浏览器大幅虚化淡出到极简背景层，让液态玻璃胶囊绝对居中成为唯一主角
    if (povBrowser) {
      const blurPx = capsuleFocus * 10 + popupFocus * 3.5;
      const bScale = 1 - capsuleFocus * 0.09 - popupFocus * 0.03;
      const bOp = 1 - capsuleFocus * 0.68 - popupFocus * 0.22;
      povBrowser.style.transform = `scale(${bScale.toFixed(4)})`;
      povBrowser.style.filter = blurPx > 0.2 ? `blur(${blurPx.toFixed(2)}px)` : "none";
      povBrowser.style.opacity = Math.max(0.22, bOp).toFixed(3);
    }

    // 前景层 1：悬浮胶囊在 Act 2 滑到舞台正中央放大
    if (povCapsuleLayer) {
      const rigW = povRig?.offsetWidth || 820;
      const rigH = povRig?.offsetHeight || 440;
      const centerShiftX = -(rigW / 2 - 110);
      const centerShiftY = -(rigH / 2 - 64);
      const capX = lerp(0, centerShiftX, capsuleFocus) + smoothPtrX * 8;
      const capY = lerp(0, centerShiftY, capsuleFocus) + smoothPtrY * 6;
      const capScale = lerp(1, 1.38, capsuleFocus);
      const capOp = Math.max(0, 1 - selFocus * 1.2 - popupFocus * 1.2);
      povCapsuleLayer.style.transform = `translate3d(${capX.toFixed(1)}px, ${capY.toFixed(1)}px, 40px) scale(${capScale.toFixed(4)})`;
      povCapsuleLayer.style.opacity = capOp.toFixed(3);
      povCapsuleLayer.style.pointerEvents = capOp < 0.25 ? "none" : "auto";
    }
    capsuleDock?.classList.toggle("is-visible", capsuleFocus > 0.35);

    // 前景层 2：极简划词气泡（Act 3 下半屏留白悬浮，绝不重叠文字）
    if (povSelectionLayer) {
      const selY = lerp(24, 0, selFocus) + smoothPtrY * 5;
      povSelectionLayer.style.transform = `translate3d(${(smoothPtrX * 6).toFixed(1)}px, ${selY.toFixed(1)}px, 50px) scale(${lerp(0.94, 1, selFocus).toFixed(4)})`;
      povSelectionLayer.classList.toggle("is-visible", selFocus > 0.32);
    }
    browserCanvas?.classList.toggle("is-sel-active", selFocus > 0.25);

    // 前景层 3：右上角圆角弹窗（Act 4）
    if (povPopupLayer) {
      const popY = lerp(-18, 0, popupFocus) + smoothPtrY * 5;
      povPopupLayer.style.transform = `translate3d(${(smoothPtrX * 6).toFixed(1)}px, ${popY.toFixed(1)}px, 60px) scale(${lerp(0.92, 1, popupFocus).toFixed(4)})`;
      povPopupLayer.classList.toggle("is-visible", popupFocus > 0.30);
    }
    toolbarExtBtn?.classList.toggle("is-lit", popupFocus > 0.25);
  }

  function tick() {
    targetP = computeScrollP();
    currentP = reducedMotion ? targetP : lerp(currentP, targetP, 0.20);
    smoothPtrX = lerp(smoothPtrX, ptrX, 0.10);
    smoothPtrY = lerp(smoothPtrY, ptrY, 0.10);
    renderFrame(currentP);
    requestAnimationFrame(tick);
  }

  function jumpToChapter(idx) {
    if (!cinemaTrack) return;
    if (!isDesktopSticky()) {
      manualChapter = idx;
      targetP = (idx + 0.5) / 4;
      currentP = targetP;
      renderFrame(currentP);
      return;
    }
    const trackTop = cinemaTrack.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(1, cinemaTrack.offsetHeight - window.innerHeight);
    const anchors = [0.12, 0.38, 0.63, 0.90];
    window.scrollTo({ top: trackTop + scrollable * anchors[idx], behavior: reducedMotion ? "auto" : "smooth" });
  }

  chapterDots.forEach((btn) => {
    btn.addEventListener("click", () => jumpToChapter(Number(btn.dataset.chapter) || 0));
  });
  toolbarExtBtn?.addEventListener("click", () => jumpToChapter(3));

  const stageWrap = document.getElementById("cinemaStageWrap");
  stageWrap?.addEventListener("pointermove", (e) => {
    if (reducedMotion || !isDesktopSticky()) return;
    const r = stageWrap.getBoundingClientRect();
    ptrX = ((e.clientX - r.left) / r.width - 0.5) * 2;
    ptrY = ((e.clientY - r.top) / r.height - 0.5) * 2;
  });
  stageWrap?.addEventListener("pointerleave", () => {
    ptrX = 0;
    ptrY = 0;
  });

  requestAnimationFrame(tick);
})();
