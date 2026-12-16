// DualPage v3.0 — 引导官网交互逻辑（零内联脚本，100% MV3 CSP 合规）
(() => {
  const toastEl = document.getElementById("guideToast");
  let toastTimer = null;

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

  // 2. 顶部阅读进度条
  const progressBar = document.getElementById("scrollProgress");
  window.addEventListener("scroll", () => {
    if (!progressBar) return;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    const pct = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
    progressBar.style.width = `${pct}%`;
  }, { passive: true });

  // 3. 首屏 Bento 交互开关
  const heroToggle = document.getElementById("heroDemoToggle");
  const heroSample = document.getElementById("heroLiveSample");
  heroToggle?.addEventListener("click", () => {
    const off = heroToggle.classList.toggle("is-off");
    if (!heroSample) return;
    heroSample.innerHTML = off
      ? "Read the web effortlessly."
      : "Read the web effortlessly.<span>轻松无障碍地阅读外语网页。</span>";
  });

  // 4. 第 2 屏交互式双语演示切换
  const demoSeg = document.getElementById("demoModeSeg");
  const demoBody = document.getElementById("demoBody");
  demoSeg?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-mode]");
    if (!btn || !demoBody) return;
    demoSeg.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
    demoBody.setAttribute("data-mode", btn.dataset.mode);
  });

  // 5. 一键复制扩展页地址
  document.querySelectorAll(".copy-pill[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = btn.getAttribute("data-copy");
      try {
        await navigator.clipboard.writeText(text);
        showToast(`已复制 ${text}`);
      } catch {
        showToast(`请手动复制：${text}`);
      }
    });
  });

  // 6. 滚动渐显（带兜底，确保所有屏一定可见）
  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }
})();
