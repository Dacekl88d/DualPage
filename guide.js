const toast = document.getElementById("guideToast");
const scrollProgress = document.getElementById("scrollProgress");
const themeToggleBtn = document.getElementById("themeToggleBtn");
let toastTimer = null;

// 深浅色模式手动切换 + 跨页记忆
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  if (themeToggleBtn) {
    themeToggleBtn.textContent = theme === "dark" ? "☀" : "☾";
    themeToggleBtn.title = theme === "dark" ? "切换为浅色模式" : "切换为深色模式";
  }
}

function initTheme() {
  const saved = localStorage.getItem("dualpage_theme");
  const initial =
    saved === "dark" || saved === "light"
      ? saved
      : window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  applyTheme(initial);
}

themeToggleBtn?.addEventListener("click", () => {
  const curr = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const next = curr === "dark" ? "light" : "dark";
  localStorage.setItem("dualpage_theme", next);
  applyTheme(next);
});

initTheme();

function showCopyToast(msg) {
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1800);
}

// 一键复制按钮
document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.getAttribute("data-copy");
    if (!val) return;
    navigator.clipboard?.writeText(val).then(() => {
      showCopyToast(`已复制：${val}`);
    });
  });
});

// 点击左上角 Logo 平滑回到页面顶部
document.querySelector(".brand")?.addEventListener("click", (e) => {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// 顶部极细滚动进度条
window.addEventListener(
  "scroll",
  () => {
    if (!scrollProgress) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
    scrollProgress.style.width = `${pct}%`;
  },
  { passive: true }
);

// Apple 风格渐进式滚动逐级浮现（Scroll Reveal）
const revealTargets = document.querySelectorAll(
  ".reveal, .brand-story, .sec-head, .chapter-inner, .step-card, .spec-list, .release-card"
);

revealTargets.forEach((el) => {
  el.classList.add("reveal");
  const siblings = el.parentElement ? Array.from(el.parentElement.children) : [];
  const idx = siblings.indexOf(el);
  if (idx > 0 && idx < 6 && el.classList.contains("step-card")) {
    el.style.transitionDelay = `${idx * 80}ms`;
  }
});

if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08, rootMargin: "0px 0px -20px 0px" }
  );
  revealTargets.forEach((el) => io.observe(el));
} else {
  revealTargets.forEach((el) => el.classList.add("is-visible"));
}

// ==================== Apple 级交互动效：3D 微倾 + 滚动缩放 + 数字计数 ====================
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (!prefersReducedMotion) {
  // 1. 展示舞台与首屏悬浮卡鼠标 3D 轻微透视倾斜
  const tiltTargets = document.querySelectorAll(".hb-card, .apple-window, .apple-cinema, .stage-poster");
  tiltTargets.forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      const rx = (-y * 4.5).toFixed(2);
      const ry = (x * 4.5).toFixed(2);
      card.style.transform = `perspective(1100px) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.012)`;
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "";
    });
  });

  // 2. 滚动驱动大舞台微妙视差缩放
  const stages = Array.from(document.querySelectorAll(".chapter-stage"));
  let scrollRaf = 0;
  function updateStageScroll() {
    scrollRaf = 0;
    const vh = window.innerHeight || 800;
    stages.forEach((st) => {
      const parent = st.closest(".chapter-inner");
      if (!parent || !parent.classList.contains("is-visible")) return;
      const rect = st.getBoundingClientRect();
      const centerDist = Math.abs(rect.top + rect.height / 2 - vh / 2);
      const ratio = Math.max(0, 1 - centerDist / (vh * 0.95));
      const scale = (0.965 + ratio * 0.035).toFixed(4);
      st.style.transform = `scale(${scale})`;
    });
  }
  window.addEventListener(
    "scroll",
    () => {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(updateStageScroll);
    },
    { passive: true }
  );

  // 3. 第 5 页 5,000 本地缓存数字丝滑滚动计数
  const statNums = document.querySelectorAll(".apple-stat strong");
  const countTarget = Array.from(statNums).find((el) => el.textContent.includes("5,000"));
  if (countTarget && "IntersectionObserver" in window) {
    const countIo = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          countIo.unobserve(entry.target);
          const start = performance.now();
          const duration = 1100;
          const step = (now) => {
            const p = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - p, 3);
            countTarget.textContent = Math.round(eased * 5000).toLocaleString();
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      },
      { threshold: 0.4 }
    );
    countIo.observe(countTarget);
  }

  // 4. 首屏主按钮磁吸微跟手动效
  document.querySelectorAll(".magnetic-btn").forEach((btn) => {
    btn.addEventListener("mousemove", (e) => {
      const r = btn.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.16;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.22;
      btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.transform = "";
    });
  });

  // 5. 第 2 页影院双语字幕真实循环轮播
  const cinemaSub = document.querySelector(".cinema-sub");
  const subZh = document.querySelector(".cinema-sub-zh");
  const subEn = document.querySelector(".cinema-sub-en");
  if (cinemaSub && subZh && subEn) {
    const lines = [
      { zh: "欢迎体验 DualPage 免费实时双语字幕", en: "Welcome to DualPage free real-time bilingual subtitles" },
      { zh: "开启视频 CC 字幕，自动悬浮毛玻璃对照", en: "Turn on video captions for instant frosted bilingual subtitles" },
      { zh: "支持全屏自适应，随时一键切换仅译文", en: "Fullscreen ready — switch between bilingual and target-only anytime" }
    ];
    let idx = 0;
    setInterval(() => {
      idx = (idx + 1) % lines.length;
      cinemaSub.classList.add("is-switching");
      setTimeout(() => {
        subZh.textContent = lines[idx].zh;
        subEn.textContent = lines[idx].en;
        cinemaSub.classList.remove("is-switching");
      }, 320);
    }, 3600);
  }
}

// 6. 首屏左卡可交互开关：现场切换原文 / 中英双语小样
const heroDemoToggle = document.getElementById("heroDemoToggle");
const heroLiveSample = document.getElementById("heroLiveSample");
if (heroDemoToggle && heroLiveSample) {
  let bilingualOn = true;
  heroDemoToggle.addEventListener("click", () => {
    bilingualOn = !bilingualOn;
    heroDemoToggle.classList.toggle("is-off", !bilingualOn);
    heroLiveSample.style.opacity = "0";
    setTimeout(() => {
      heroLiveSample.innerHTML = bilingualOn
        ? `Read the web effortlessly.<span>轻松无障碍地阅读外语网页。</span>`
        : `Read the web effortlessly.<span style="color:#86868B;font-weight:400;">已切换为纯原文显示</span>`;
      heroLiveSample.style.opacity = "1";
    }, 160);
  });
}
