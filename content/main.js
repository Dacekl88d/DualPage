// DualPage v3.1 — 模块 3：统一入口、AbortController 生命周期与容错消息路由
(() => {
  const DP = (window.__DP__ = window.__DP__ || {});
  if (DP.initialized) return;
  DP.initialized = true;

  const lifecycle = new AbortController();

  function isContextValid() {
    try {
      return !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  function cleanupOnInvalidated() {
    lifecycle.abort();
    try { DP.translator?.restore?.(); } catch {}
    try { DP.ui?.destroy?.(); } catch {}
  }

  DP.safeSendMessage = async (payload) => {
    if (!isContextValid()) { cleanupOnInvalidated(); return null; }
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
      chrome.storage.local.set(data, () => { void chrome.runtime?.lastError; });
    } catch {
      cleanupOnInvalidated();
    }
  };

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "GET_PAGE_STATE") {
      sendResponse({ ok: true, isActive: DP.translator.getState().isActive, hostname: window.location.hostname });
      return true;
    }
    if (message.type === "TOGGLE_TRANSLATE") {
      Promise.resolve()
        .then(() => DP.translator.toggle())
        .then(() => sendResponse({ ok: true, isActive: DP.translator.getState().isActive }))
        .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
      return true;
    }
    if (message.type === "TRANSLATE_SELECTION_FROM_MENU") {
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
    if (message.type === "APPLY_SETTINGS_AND_RETRANSLATE") {
      DP.translator.setSettings(message.settings);
      try { DP.ui?.updatePill?.(); } catch {}
      if (DP.translator.getState().isActive) {
        Promise.resolve()
          .then(() => DP.translator.start(message.settings))
          .then(() => sendResponse({ ok: true, isActive: true }))
          .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
      } else {
        sendResponse({ ok: true, isActive: false });
      }
      return true;
    }
  });

  chrome.runtime.sendMessage({ type: "GET_SETTINGS" }, (res) => {
    if (chrome.runtime.lastError || !res?.ok) return;
    DP.translator.setSettings(res.settings);
    try { DP.ui?.mountPill?.(lifecycle.signal); } catch {}
    chrome.runtime.sendMessage({ type: "WARMUP" }, () => { void chrome.runtime?.lastError; });

    const host = window.location.hostname;
    if (host && (res.settings.autoTranslateDomains || []).includes(host)) {
      DP.translator.start(res.settings).catch(() => {});
    }
  });
})();
