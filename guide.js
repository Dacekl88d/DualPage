// DualPage v3.0 — 5 屏滚动吸附官网交互脚本（零内联脚本，100% MV3 CSP 合规）
(() => {
  const deck = document.getElementById("deck");
  const screens = Array.from(document.querySelectorAll(".screen"));
  const navLinks = Array.from(document.querySelectorAll("#navLinks a[data-jump]"));
  const railDots = Array.from(document.querySelectorAll("#snapRail .rail-dot[data-jump]"));
  const progressBar = document.getElementById("scrollProgress");
  const toastEl = document.getElementById("guideToast");
  let toastTimer = null;
  let activeIndex = 0;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  // 1. 浅色 / 暗夜模式手动切换（记忆到 localStorage）
  const themeBtn = document.getElementById("themeToggleBtn");
  const root = document.documentElement;
  const savedTheme = localStorage.getItem("dpGuideTheme");
  if (savedTheme === "dark" || savedTheme === "light") {
    root.setAttribute("data-theme", savedTheme);
  }

  function isDarkNow() {
    const attr = root.getAttribute("data-theme");
    if (attr === "dark") return true;
    if (attr === "light") return false;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function syncThemeIcon() {
    if (themeBtn) themeBtn.textContent = isDarkNow() ? "☀" : "☾";
  }
  syncThemeIcon();

  themeBtn?.addEventListener("click", () => {
    const next = isDarkNow() ? "light" : "dark";
    root.setAttribute("data-theme", next);
    localStorage.setItem("dpGuideTheme", next);
    syncThemeIcon();
  });

  // 2. 平滑吸附跳转
  function jumpToId(id) {
    const target = document.getElementById(id);
    if (!target || !deck) return;
    deck.scrollTo({ top: target.offsetTop, behavior: "smooth" });
  }

  document.querySelectorAll("[data-jump]").forEach((el) => {
    el.addEventListener("click", (e) => {
      const id = el.getAttribute("data-jump");
      if (!id) return;
      e.preventDefault();
      jumpToId(id);
    });
  });

  // 3. 键盘上下方向键 / PageUp / PageDown 分屏吸附
  window.addEventListener("keydown", (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === "ArrowDown" || e.key === "PageDown") {
      if (activeIndex < screens.length - 1) {
        e.preventDefault();
        jumpToId(screens[activeIndex + 1].id);
      }
    } else if (e.key === "ArrowUp" || e.key === "PageUp") {
      if (activeIndex > 0) {
        e.preventDefault();
        jumpToId(screens[activeIndex - 1].id);
      }
    }
  });

  // 4. 监听当前吸附屏：同步进度条、顶部导航高亮、右侧圆点、入场错峰动画
  function setActiveScreen(id) {
    const idx = screens.findIndex((s) => s.id === id);
    if (idx >= 0) activeIndex = idx;
    navLinks.forEach((a) => a.classList.toggle("is-active", a.getAttribute("data-jump") === id));
    railDots.forEach((d) => d.classList.toggle("is-active", d.getAttribute("data-jump") === id));
  }

  deck?.addEventListener("scroll", () => {
    if (!progressBar) return;
    const maxScroll = deck.scrollHeight - deck.clientHeight;
    const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (deck.scrollTop / maxScroll) * 100)) : 0;
    progressBar.style.width = `${pct}%`;
  }, { passive: true });

  if ("IntersectionObserver" in window && deck) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-inview");
          if (entry.intersectionRatio >= 0.45) {
            setActiveScreen(entry.target.id);
          }
        }
      });
    }, { root: deck, threshold: [0.2, 0.5] });
    screens.forEach((s) => io.observe(s));
  } else {
    screens.forEach((s) => s.classList.add("is-inview"));
  }

  // 5. 首屏 Bento 轻 3D 跟随微倾斜
  document.querySelectorAll(".tilt-card").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg) translateY(-3px)`;
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "";
    });
  });

  // 6. 首屏 Bento 双语切换开关
  const heroToggle = document.getElementById("heroDemoToggle");
  const heroSample = document.getElementById("heroLiveSample");
  heroToggle?.addEventListener("click", () => {
    const off = heroToggle.classList.toggle("is-off");
    if (!heroSample) return;
    heroSample.innerHTML = off
      ? "Read the web effortlessly."
      : "Read the web effortlessly.<span>轻松无障碍地阅读外语网页。</span>";
  });

  // 7. 第 2 屏交互式双语对照舞台（顶部按钮 + 模拟悬浮球联动）
  const demoSeg = document.getElementById("demoModeSeg");
  const demoArticle = document.getElementById("demoArticle");
  const demoStatus = document.getElementById("demoStatusText");
  const demoMockPill = document.getElementById("demoMockPill");
  const demoMockLabel = document.getElementById("demoMockPillLabel");

  function setDemoMode(mode) {
    if (!demoArticle) return;
    demoArticle.setAttribute("data-mode", mode);
    demoSeg?.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    const isOrig = mode === "orig";
    demoMockPill?.classList.toggle("is-orig", isOrig);
    if (demoMockLabel) demoMockLabel.textContent = isOrig ? "翻译" : "原文";
    if (demoStatus) {
      demoStatus.textContent =
        mode === "bilingual" ? "双语对照运行中 · 0ms" :
        mode === "replace" ? "仅译文模式运行中 · 0ms" :
        "已恢复网页原文";
    }
  }

  demoSeg?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-mode]");
    if (btn) setDemoMode(btn.dataset.mode);
  });

  demoMockPill?.addEventListener("click", () => {
    const cur = demoArticle?.getAttribute("data-mode") || "bilingual";
    setDemoMode(cur === "orig" ? "bilingual" : "orig");
  });

  // 8. 第 4 屏交互式 3 步安装切换
  const stepper = document.getElementById("installStepper");
  const stepPanels = Array.from(document.querySelectorAll(".ist-panel"));
  const istTitle = document.getElementById("istTitle");
  const STEP_TITLES = {
    "1": "Step 01 · 解压到本地目录",
    "2": "Step 02 · 开启浏览器开发者模式",
    "3": "Step 03 · 加载完成，Alt + T 启动"
  };

  function selectStep(stepNum) {
    stepper?.querySelectorAll(".step-item").forEach((item) => {
      item.classList.toggle("is-active", item.dataset.step === stepNum);
    });
    stepPanels.forEach((p) => p.classList.toggle("is-active", p.dataset.panel === stepNum));
    if (istTitle && STEP_TITLES[stepNum]) istTitle.textContent = STEP_TITLES[stepNum];
  }

  stepper?.addEventListener("click", (e) => {
    if (e.target.closest(".copy-pill")) return;
    const item = e.target.closest(".step-item[data-step]");
    if (item) selectStep(item.dataset.step);
  });

  stepper?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const item = e.target.closest(".step-item[data-step]");
    if (item) {
      e.preventDefault();
      selectStep(item.dataset.step);
    }
  });

  // 9. 一键复制扩展页地址
  document.querySelectorAll(".copy-pill[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const text = btn.getAttribute("data-copy");
      selectStep("2");
      try {
        await navigator.clipboard.writeText(text);
        showToast(`已复制 ${text}`);
      } catch {
        showToast(`请手动复制：${text}`);
      }
    });
  });
})();
