// DualPage v3.0 — 模块 2：Shadow DOM 彻底隔离的毛玻璃悬浮球 + 划词即译 + 轻提示
(() => {
  if (window.self !== window.top) return;
  const DP = (window.__DP__ = window.__DP__ || {});

  let host = null;
  let shadow = null;
  let pillRoot = null;
  let pill = null;
  let pillLabel = null;
  let quickMenu = null;
  let selChip = null;
  let selCard = null;
  let toastEl = null;
  let toastTimer = null;
  let menuOpen = false;
  let lastSelText = "";

  const SHADOW_CSS = `
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif; }
    .pill-root { position: fixed; right: 16px; bottom: 92px; z-index: 2147483646; display: flex; flex-direction: column; align-items: flex-end; }
    .pill-root.autofade .pill:not(.active):not(.loading) { opacity: 0.66; }
    .pill-root.autofade:hover .pill { opacity: 1; }
    .pill { display: inline-flex; align-items: center; height: 36px; border-radius: 999px; background: rgba(255,255,255,0.84); border: 1px solid rgba(255,255,255,0.7); backdrop-filter: blur(20px) saturate(180%); -webkit-backdrop-filter: blur(20px) saturate(180%); box-shadow: 0 8px 24px rgba(0,0,0,0.14); overflow: hidden; transition: opacity .2s ease, transform .16s ease, background .2s ease; }
    .pill:hover { transform: translateY(-1px); }
    .pill.active { background: rgba(0,122,255,0.92); border-color: rgba(255,255,255,0.35); box-shadow: 0 8px 24px rgba(0,122,255,0.36); }
    .pill.loading { background: rgba(52,199,89,0.92); }
    .pill.dragging { transform: scale(1.06); transition: none; }
    .pill-btn { all: unset; height: 100%; padding: 0 11px 0 7px; color: #1C1C1E; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; cursor: grab; user-select: none; }
    .pill.active .pill-btn, .pill.loading .pill-btn { color: #FFF; }
    .pill-logo { width: 22px; height: 22px; border-radius: 6px; background: #FFF; display: inline-flex; align-items: center; justify-content: center; }
    .pill-more { all: unset; width: 28px; height: 100%; border-left: 1px solid rgba(0,0,0,0.08); color: #636366; font-size: 15px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
    .pill.active .pill-more, .pill.loading .pill-more { color: rgba(255,255,255,0.92); border-left-color: rgba(255,255,255,0.28); }
    .menu { display: none; width: 172px; margin-bottom: 8px; padding: 6px; border-radius: 14px; background: rgba(255,255,255,0.92); border: 0.5px solid rgba(0,0,0,0.08); backdrop-filter: blur(22px) saturate(180%); box-shadow: 0 14px 36px rgba(0,0,0,0.18); flex-direction: column; gap: 2px; }
    .menu.open { display: flex; }
    .m-item { all: unset; padding: 8px 10px; border-radius: 9px; font-size: 12.5px; color: #1C1C1E; display: flex; justify-content: space-between; align-items: center; cursor: pointer; }
    .m-item:hover { background: rgba(0,122,255,0.1); }
    .m-val { font-size: 11.5px; color: #8E8E93; }
    .m-val.on { color: #007AFF; font-weight: 600; }
    .m-danger { color: #FF3B30; }
    .sel-chip { position: fixed; z-index: 2147483647; display: inline-flex; align-items: center; height: 32px; border-radius: 999px; background: rgba(24,24,28,0.92); border: 1px solid rgba(255,255,255,0.16); backdrop-filter: blur(18px); box-shadow: 0 10px 26px rgba(0,0,0,0.28); overflow: hidden; }
    .chip-btn { all: unset; height: 100%; padding: 0 12px; color: #FFF; font-size: 12.5px; font-weight: 500; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    .chip-btn:hover { background: rgba(255,255,255,0.12); }
    .sel-card { position: fixed; z-index: 2147483647; width: 300px; max-width: 90vw; border-radius: 15px; background: rgba(255,255,255,0.94); border: 0.5px solid rgba(0,0,0,0.08); backdrop-filter: blur(22px); box-shadow: 0 16px 40px rgba(0,0,0,0.2); color: #1C1C1E; overflow: hidden; }
    .sc-head { display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; border-bottom: 0.5px solid rgba(0,0,0,0.08); }
    .sc-title { font-size: 12px; font-weight: 600; color: #8E8E93; }
    .sc-acts { display: flex; gap: 6px; align-items: center; }
    .sc-btn { all: unset; background: rgba(0,122,255,0.12); color: #007AFF; font-size: 11.5px; font-weight: 600; padding: 3px 8px; border-radius: 7px; cursor: pointer; }
    .sc-close { all: unset; width: 22px; height: 22px; border-radius: 999px; background: rgba(118,118,128,0.14); color: #636366; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
    .sc-body { padding: 11px 13px 13px; font-size: 13.5px; line-height: 1.55; max-height: 220px; overflow-y: auto; word-break: break-word; }
    .toast { position: fixed; top: 18px; left: 50%; z-index: 2147483647; max-width: 340px; padding: 9px 16px; border-radius: 999px; background: rgba(28,28,30,0.88); backdrop-filter: blur(16px); color: #FFF; font-size: 13px; font-weight: 500; box-shadow: 0 10px 28px rgba(0,0,0,0.22); opacity: 0; pointer-events: none; transform: translate(-50%,-10px) scale(0.96); transition: opacity .22s ease, transform .22s ease; }
    .toast.show { opacity: 1; transform: translate(-50%,0) scale(1); }
    .toast.err { background: rgba(255,59,48,0.92); }
    @media (prefers-color-scheme: dark) {
      .pill:not(.active):not(.loading) { background: rgba(44,44,46,0.84); border-color: rgba(255,255,255,0.14); }
      .pill:not(.active):not(.loading) .pill-btn { color: #F2F2F7; }
      .pill:not(.active):not(.loading) .pill-more { color: #AEAEB2; border-left-color: rgba(255,255,255,0.16); }
      .menu, .sel-card { background: rgba(32,32,36,0.94); border-color: rgba(255,255,255,0.14); color: #F2F2F7; }
      .m-item { color: #F2F2F7; }
      .sc-head { border-bottom-color: rgba(255,255,255,0.1); }
    }
  `;

  function ensureHost() {
    if (host && host.isConnected) return;
    document.querySelectorAll("#dualpage-ui-host").forEach((el) => el.remove());
    host = document.createElement("div");
    host.id = "dualpage-ui-host";
    shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = SHADOW_CSS;
    shadow.appendChild(style);
    document.body.appendChild(host);
  }

  function toast(msg, isErr = false) {
    ensureHost();
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      shadow.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.className = isErr ? "toast err show" : "toast show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl?.classList.remove("show"), 2500);
  }

  function closeMenu() {
    menuOpen = false;
    quickMenu?.classList.remove("open");
  }

  function hideSelection() {
    selChip?.remove(); selChip = null;
    selCard?.remove(); selCard = null;
  }

  function positionNear(el, rect) {
    const w = el.offsetWidth || 280;
    const h = el.offsetHeight || 40;
    const left = Math.min(Math.max(10, rect.left), Math.max(10, window.innerWidth - w - 10));
    const top = rect.bottom + 8 + h < window.innerHeight ? rect.bottom + 8 : Math.max(10, rect.top - h - 8);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  async function openSelectionCard(text, rect) {
    ensureHost();
    hideSelection();
    selCard = document.createElement("div");
    selCard.className = "sel-card";
    selCard.innerHTML = `
      <div class="sc-head">
        <span class="sc-title">DualPage 译文</span>
        <div class="sc-acts">
          <button type="button" class="sc-btn" data-act="speak">朗读</button>
          <button type="button" class="sc-btn" data-act="copy">复制</button>
          <button type="button" class="sc-close" data-act="close">✕</button>
        </div>
      </div>
      <div class="sc-body">翻译中...</div>
    `;
    shadow.appendChild(selCard);
    positionNear(selCard, rect);

    let translated = "";
    const body = selCard.querySelector(".sc-body");
    selCard.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "close") hideSelection();
      else if (act === "copy" && translated) { navigator.clipboard?.writeText(translated); toast("已复制译文"); }
      else if (act === "speak" && translated) {
        try { window.speechSynthesis?.cancel(); window.speechSynthesis?.speak(new SpeechSynthesisUtterance(translated)); } catch {}
      }
    });

    const resp = await DP.safeSendMessage({ type: "TRANSLATE_BATCH", texts: [text] });
    if (!selCard) return;
    if (resp?.ok && resp.translations?.[0]) {
      translated = resp.translations[0];
      body.textContent = translated;
      positionNear(selCard, rect);
    } else {
      body.textContent = resp?.error || "翻译失败";
    }
  }

  function renderMenu() {
    const s = DP.translator.getState().settings;
    if (!quickMenu || !s) return;
    const isBi = s.displayMode === "bilingual";
    const isAuto = (s.autoTranslateDomains || []).includes(window.location.hostname);
    quickMenu.innerHTML = `
      <button type="button" class="m-item" data-act="mode"><span>显示模式</span><span class="m-val on">${isBi ? "双语对照" : "仅译文"}</span></button>
      <button type="button" class="m-item" data-act="auto"><span>自动翻译本站</span><span class="m-val ${isAuto ? "on" : ""}">${isAuto ? "已开" : "关闭"}</span></button>
      <button type="button" class="m-item m-danger" data-act="hide"><span>隐藏悬浮球</span></button>
    `;
  }

  function updatePill() {
    if (!pillRoot || !pill) return;
    const { isActive, inFlightBatches, settings } = DP.translator.getState();
    if (settings && settings.showFloatingBtn === false) { pillRoot.style.display = "none"; return; }
    pillRoot.style.display = "flex";
    pillRoot.classList.toggle("autofade", settings?.floatingAutoFade !== false);
    pill.classList.toggle("active", isActive);
    pill.classList.toggle("loading", inFlightBatches > 0);
    if (pillLabel) pillLabel.textContent = inFlightBatches > 0 ? "翻译中" : isActive ? "原文" : "翻译";
  }

  function mountPill(signal) {
    ensureHost();
    if (pillRoot && pillRoot.isConnected) return;
    pillRoot = document.createElement("div");
    pillRoot.className = "pill-root";

    quickMenu = document.createElement("div");
    quickMenu.className = "menu";
    quickMenu.addEventListener("click", async (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      const s = DP.translator.getState().settings;
      if (!act || !s) return;
      if (act === "mode") {
        const next = s.displayMode === "bilingual" ? "replace" : "bilingual";
        const r = await DP.safeSendMessage({ type: "SAVE_SETTINGS", settings: { displayMode: next } });
        if (r?.ok) {
          DP.translator.setSettings(r.settings);
          renderMenu();
          if (DP.translator.getState().isActive) DP.translator.start(r.settings);
          toast(next === "bilingual" ? "已切换为双语对照" : "已切换为仅译文");
        }
      } else if (act === "auto") {
        const hostName = window.location.hostname;
        const set = new Set(s.autoTranslateDomains || []);
        const enable = !set.has(hostName);
        enable ? set.add(hostName) : set.delete(hostName);
        const r = await DP.safeSendMessage({ type: "SAVE_SETTINGS", settings: { autoTranslateDomains: Array.from(set) } });
        if (r?.ok) {
          DP.translator.setSettings(r.settings);
          renderMenu();
          toast(enable ? `已自动翻译 ${hostName}` : "已取消自动翻译本站");
        }
      } else if (act === "hide") {
        closeMenu();
        pillRoot.style.display = "none";
        toast("已暂时隐藏悬浮球");
      }
    });

    pill = document.createElement("div");
    pill.className = "pill";
    const btn = document.createElement("button");
    btn.className = "pill-btn";
    btn.type = "button";
    btn.innerHTML = `<span class="pill-logo"><svg viewBox="0 0 100 100" width="14" height="14"><g transform="translate(50 50) skewY(-22) translate(-50 -50)"><rect x="34" y="42" width="46" height="36" rx="10" fill="none" stroke="#18181A" stroke-width="8"/><rect x="16" y="20" width="48" height="38" rx="10" fill="#18181A"/></g></svg></span>`;
    pillLabel = document.createElement("span");
    pillLabel.textContent = "翻译";
    btn.appendChild(pillLabel);

    const more = document.createElement("button");
    more.className = "pill-more";
    more.type = "button";
    more.textContent = "⋯";
    more.addEventListener("click", (e) => {
      e.stopPropagation();
      menuOpen = !menuOpen;
      if (menuOpen) renderMenu();
      quickMenu.classList.toggle("open", menuOpen);
    });

    // 拖动与边缘吸附
    let down = false, dragged = false, sx = 0, sy = 0, ol = 0, ot = 0;
    const setPos = (l, t) => {
      const w = pillRoot.offsetWidth || 86, h = pillRoot.offsetHeight || 36;
      pillRoot.style.left = `${Math.min(Math.max(10, l), Math.max(10, window.innerWidth - w - 10))}px`;
      pillRoot.style.top = `${Math.min(Math.max(10, t), Math.max(10, window.innerHeight - h - 10))}px`;
      pillRoot.style.right = "auto";
      pillRoot.style.bottom = "auto";
    };
    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      down = true; dragged = false; sx = e.clientX; sy = e.clientY;
      const r = pillRoot.getBoundingClientRect(); ol = r.left; ot = r.top;
      btn.setPointerCapture(e.pointerId);
    });
    btn.addEventListener("pointermove", (e) => {
      if (!down) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!dragged && Math.hypot(dx, dy) > 4) { dragged = true; closeMenu(); pill.classList.add("dragging"); }
      if (dragged) setPos(ol + dx, ot + dy);
    });
    btn.addEventListener("pointerup", (e) => {
      if (!down) return;
      down = false;
      if (btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId);
      if (dragged) {
        pill.classList.remove("dragging");
        const r = pillRoot.getBoundingClientRect();
        let fl = r.left;
        if (r.left < 26) fl = 10;
        else if (window.innerWidth - r.right < 26) fl = window.innerWidth - r.width - 10;
        setPos(fl, r.top);
        const sn = pillRoot.getBoundingClientRect();
        DP.safeStorageSet({ dpFloatPos: { left: Math.round(sn.left), top: Math.round(sn.top) } });
      } else {
        closeMenu();
        DP.translator.toggle();
      }
    });

    pill.appendChild(btn);
    pill.appendChild(more);
    pillRoot.appendChild(quickMenu);
    pillRoot.appendChild(pill);
    shadow.appendChild(pillRoot);
    updatePill();

    chrome.storage.local.get("dpFloatPos", (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.dpFloatPos && typeof res.dpFloatPos.left === "number") {
        setPos(res.dpFloatPos.left, res.dpFloatPos.top);
      }
    });

    // 划词监听（绑定 AbortController 信号，重载时自动解绑）
    document.addEventListener("mouseup", (e) => {
      if (e.target === host) return;
      const s = DP.translator.getState().settings;
      if (s && s.enableSelectionTranslate === false) return;
      setTimeout(() => {
        const sel = window.getSelection();
        const txt = (sel?.toString() || "").trim();
        if (!txt || txt.length > 600 || !DP.translator.shouldTranslateText(txt, s?.targetLang || "zh-CN")) {
          hideSelection();
          return;
        }
        if (!sel.rangeCount) return;
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        if (!rect.width && !rect.height) return;
        lastSelText = txt;
        hideSelection();
        selChip = document.createElement("div");
        selChip.className = "sel-chip";
        selChip.innerHTML = `<button type="button" class="chip-btn">划词翻译</button>`;
        selChip.addEventListener("click", (ev) => { ev.stopPropagation(); openSelectionCard(lastSelText, rect); });
        shadow.appendChild(selChip);
        positionNear(selChip, rect);
      }, 20);
    }, { signal });

    document.addEventListener("mousedown", (e) => {
      if (e.target !== host) { hideSelection(); closeMenu(); }
    }, { signal });

    window.addEventListener("keydown", (e) => {
      if (e.altKey && (e.key === "t" || e.key === "T")) { e.preventDefault(); DP.translator.toggle(); }
      else if (e.key === "Escape") { hideSelection(); closeMenu(); }
    }, { signal });
  }

  function destroy() {
    host?.remove();
    host = null;
    shadow = null;
  }

  DP.ui = { mountPill, updatePill, toast, openSelectionCard, destroy };
})();
