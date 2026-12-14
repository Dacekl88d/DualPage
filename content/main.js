// DualPage v3.0 — 模块 3：统一入口、AbortController 生命周期与消息路由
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
    DP.translator?.restore?.();
    DP.ui?.destroy?.();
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
      DP.translator.toggle().then(() => sendResponse({ ok: true, isActive: DP.translator.getState().isActive }));
      return true;
    }
    if (message.type === "TRANSLATE_SELECTION_FROM_MENU") {
      const txt = (message.text || "").trim();
      if (txt) {
        DP.ui?.openSelectionCard?.(txt, { left: window.innerWidth / 2 - 150, top: 80, right: window.innerWidth / 2 + 150, bottom: 110, width: 300, height: 30 });
      }
      sendResponse({ ok: true });
      return true;
    }
    if (message.type === "APPLY_SETTINGS_AND_RETRANSLATE") {
      DP.translator.setSettings(message.settings);
      DP.ui?.updatePill?.();
      if (DP.translator.getState().isActive) {
        DP.translator.start(message.settings).then(() => sendResponse({ ok: true, isActive: true }));
      } else {
        sendResponse({ ok: true, isActive: false });
      }
      return true;
    }
  });

  chrome.runtime.sendMessage({ type: "GET_SETTINGS" }, (res) => {
    if (chrome.runtime.lastError || !res?.ok) return;
    DP.translator.setSettings(res.settings);
    DP.ui?.mountPill?.(lifecycle.signal);
    chrome.runtime.sendMessage({ type: "WARMUP" });

    const host = window.location.hostname;
    if (host && (res.settings.autoTranslateDomains || []).includes(host)) {
      DP.translator.start(res.settings);
    }
  });
})();
