// DualPage v3.2 — 模块 3：统一入口、冷启动容错加载、跨 iframe 联动同步与消息路由
(() => {
  const DP = (window.__DP__ = window.__DP__ || {});
  const IS_TOP_FRAME = window.self === window.top;

  function isContextValid() {
    try {
      return !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  if (DP.initialized) {
    if (isContextValid() && IS_TOP_FRAME) {
      try { DP.ui?.ensureMounted?.(); } catch {}
    }
    return;
  }
  DP.initialized = true;

  const lifecycle = new AbortController();

  function cleanupOnInvalidated() {
    lifecycle.abort();
    try { DP.translator?.restore?.(); } catch {}
    try { DP.ui?.destroy?.(); } catch {}
  }

  DP.safeSendMessage = async (payload) => {
    if (!isContextValid()) {
      cleanupOnInvalidated();
      return null;
    }
    try {
      return await chrome.runtime.sendMessage(payload);
    } catch (err) {
      if (String(err?.message || err).includes("context invalidated")) {
        cleanupOnInvalidated();
        return null;
      }
      throw err;
    }
  };

  DP.safeStorageSet = (data) => {
    if (!isContextValid()) return;
    try {
      chrome.storage.local.set(data, () => {
        void chrome.runtime?.lastError;
      });
    } catch {
      cleanupOnInvalidated();
    }
  };

  // 整标签页多框架统一控制器（同步顶层与所有跨域 iframe，如 stitch.google.com）
  DP.controller = {
    async toggle() {
      try {
        const res = await DP.safeSendMessage({
          type: "TAB_TRANSLATE_CONTROL",
          action: "toggle",
          showToast: true
        });
        if (res?.ok) return res;
      } catch {}
      await DP.translator.toggle();
      return { ok: true, isActive: DP.translator.getState().isActive };
    },
    async start(settings) {
      try {
        const res = await DP.safeSendMessage({
          type: "TAB_TRANSLATE_CONTROL",
          action: "start",
          settings,
          showToast: false
        });
        if (res?.ok) return res;
      } catch {}
      await DP.translator.start(settings);
      return { ok: true, isActive: true };
    },
    async rescan() {
      try {
        const res = await DP.safeSendMessage({
          type: "TAB_TRANSLATE_CONTROL",
          action: "rescan",
          showToast: false
        });
        if (res?.ok) return res;
      } catch {}
      if (DP.translator.getState().isActive) { DP.translator.retryFailed(); DP.translator.rescan(); }
      else await DP.translator.start();
      return { ok: true, isActive: true };
    },
    async applySettings(settings) {
      try {
        const res = await DP.safeSendMessage({
          type: "TAB_TRANSLATE_CONTROL",
          action: "applySettings",
          settings
        });
        if (res?.ok) return res;
      } catch {}
      DP.translator.setSettings(settings);
      if (DP.translator.getState().isActive) await DP.translator.start(settings);
      return { ok: true, isActive: DP.translator.getState().isActive };
    }
  };

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "GET_PAGE_STATE") {
      const state = DP.translator.getState();
      sendResponse({
        ok: true,
        isActive: state.isActive,
        failedCount: state.failedCount,
        busy: !!(state.inFlightBatches || state.pendingRetryCount),
        hostname: window.location.hostname,
        isX: !!DP.translator.isXSite?.(),
        isTop: IS_TOP_FRAME
      });
      return true;
    }

    if (message.type === "SET_TRANSLATE_STATE") {
      const targetActive = !!message.active;
      const run = async () => {
        if (IS_TOP_FRAME) {
          try { DP.ui?.ensureMounted?.(); } catch {}
        }
        if (targetActive) {
          await DP.translator.start(message.settings);
          if (IS_TOP_FRAME && message.showToast) {
            DP.ui?.toast?.(
              DP.translator.isXSite?.()
                ? "已开启 X 强力双语模式 · Alt+T 切换"
                : "已开启实时双语翻译 · Alt+T 切换"
            );
          }
        } else {
          DP.translator.restore();
          if (IS_TOP_FRAME) {
            try { DP.ui?.setRemoteBusy?.(0); } catch {}
            if (message.showToast) DP.ui?.toast?.("已恢复页面原文");
          }
        }
      };
      if (IS_TOP_FRAME) {
        Promise.resolve()
          .then(run)
          .then(() => sendResponse({ ok: true, isActive: DP.translator.getState().isActive }))
          .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
        return true;
      }
      run().catch(() => {});
      return false;
    }

    if (message.type === "TOGGLE_TRANSLATE") {
      const run = async () => {
        if (IS_TOP_FRAME) {
          try { DP.ui?.ensureMounted?.(); } catch {}
        }
        await DP.translator.toggle();
      };
      if (IS_TOP_FRAME) {
        Promise.resolve()
          .then(run)
          .then(() => sendResponse({ ok: true, isActive: DP.translator.getState().isActive }))
          .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
        return true;
      }
      run().catch(() => {});
      return false;
    }

    if (message.type === "RESCAN_PAGE") {
      const run = async () => {
        if (message.settings) DP.translator.setSettings(message.settings);
        if (DP.translator.getState().isActive) { DP.translator.retryFailed(); DP.translator.rescan(); }
        else await DP.translator.start(message.settings);
      };
      if (IS_TOP_FRAME) {
        Promise.resolve()
          .then(run)
          .then(() => sendResponse({ ok: true, isActive: DP.translator.getState().isActive }))
          .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
        return true;
      }
      run().catch(() => {});
      return false;
    }

    if (message.type === "TRANSLATE_SELECTION_FROM_MENU") {
      if (!IS_TOP_FRAME) return false;
      const txt = (message.text || "").trim();
      if (txt) {
        try {
          DP.ui?.openSelectionCard?.(txt, {
            left: window.innerWidth / 2 - 150,
            top: 80,
            right: window.innerWidth / 2 + 150,
            bottom: 110,
            width: 300,
            height: 30
          });
        } catch {}
      }
      sendResponse({ ok: true });
      return true;
    }

    if (message.type === "PREVIEW_FLOATING_SCALE") {
      if (!IS_TOP_FRAME) return false;
      try { DP.ui?.setScale?.(message.scale); } catch {}
      sendResponse({ ok: true });
      return true;
    }

    if (message.type === "TAB_BUSY_STATE") {
      if (!IS_TOP_FRAME) return false;
      try { DP.ui?.setRemoteBusy?.(message.busyCount || 0); } catch {}
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === "APPLY_SETTINGS_AND_RETRANSLATE") {
      DP.translator.setSettings(message.settings);
      if (IS_TOP_FRAME) {
        try {
          DP.ui?.ensureMounted?.();
          DP.ui?.updatePill?.();
        } catch {}
      }
      const restartIfActive = async () => {
        if (DP.translator.getState().isActive) {
          await DP.translator.start(message.settings);
        }
      };
      if (IS_TOP_FRAME) {
        Promise.resolve()
          .then(restartIfActive)
          .then(() => sendResponse({ ok: true, isActive: DP.translator.getState().isActive }))
          .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
        return true;
      }
      restartIfActive().catch(() => {});
      return false;
    }
  });

  // 抗 MV3 Service Worker 冷启动抖动：先直读 storage 极速挂载悬浮球，再与后台同步最新配置
  async function loadSettingsResilient() {
    let settings = null;
    try {
      const res = await DP.safeSendMessage({ type: "GET_SETTINGS" });
      if (res?.ok && res.settings) settings = res.settings;
    } catch {}

    if (!settings) {
      await new Promise((r) => setTimeout(r, 180));
      try {
        const res2 = await DP.safeSendMessage({ type: "GET_SETTINGS" });
        if (res2?.ok && res2.settings) settings = res2.settings;
      } catch {}
    }

    if (!settings && isContextValid()) {
      try {
        const stored = await chrome.storage.sync.get("settings");
        if (stored?.settings) settings = stored.settings;
      } catch {}
    }

    return (
      settings || {
        engine: "google",
        targetLang: "zh-CN",
        displayMode: "bilingual",
        showFloatingBtn: true,
        floatingAutoFade: true,
        floatingScale: 1,
        enableSelectionTranslate: true,
        useGlossary: true,
        customGlossary: "",
        autoTranslateDomains: []
      }
    );
  }

  async function bootstrap() {
    if (!isContextValid()) return;

    // 子框架（如 stitch.google.com 内部跨域应用 iframe）：不重复挂悬浮球，自动继承顶层自动翻译/已激活状态
    if (!IS_TOP_FRAME) {
      window.addEventListener(
        "keydown",
        (e) => {
          if (e.altKey && (e.key === "t" || e.key === "T")) {
            e.preventDefault();
            DP.controller.toggle().catch(() => {});
          }
        },
        { signal: lifecycle.signal }
      );

      // 跳过纯空白占位 about:blank iframe 的启动查询，等待真正内容或主动指令
      const isEmptyBlank =
        window.location.href === "about:blank" &&
        (!document.body || document.body.childNodes.length === 0);
      if (isEmptyBlank) return;

      let boot = null;
      try {
        boot = await DP.safeSendMessage({ type: "GET_FRAME_BOOT_STATE" });
      } catch {}
      if (lifecycle.signal.aborted) return;

      const settings = boot?.settings || (await loadSettingsResilient());
      if (lifecycle.signal.aborted) return;

      DP.translator.setSettings(settings);
      try {
        DP.ui?.mountSelectionOnly?.(lifecycle.signal);
      } catch {}

      if (boot?.shouldAutoStart && !DP.translator.getState().isActive) {
        DP.translator.start(settings).catch(() => {});
      }
      return;
    }

    const settings = await loadSettingsResilient();
    if (lifecycle.signal.aborted) return;

    DP.translator.setSettings(settings);
    try {
      DP.ui?.mountPill?.(lifecycle.signal);
    } catch {}

    // 针对 x.com 等重型 SPA：水合阶段偶发清理根节点时自动自愈重新挂回悬浮球
    setTimeout(() => {
      if (!lifecycle.signal.aborted && isContextValid()) {
        try { DP.ui?.ensureMounted?.(); } catch {}
      }
    }, 1500);

    document.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden && isContextValid()) {
          try { DP.ui?.ensureMounted?.(); } catch {}
        }
      },
      { signal: lifecycle.signal }
    );

    try {
      chrome.runtime.sendMessage({ type: "WARMUP" }, () => {
        void chrome.runtime?.lastError;
      });
    } catch {}

    const host = window.location.hostname;
    if (host && (settings.autoTranslateDomains || []).includes(host)) {
      DP.controller.start(settings).catch(() => {});
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap, { once: true, signal: lifecycle.signal });
  } else {
    bootstrap();
  }
})();
