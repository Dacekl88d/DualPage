// DualPage v3.1 — 模块 1：专注网页整页替换 & 整段双语对照引擎（针对 x.com / SPA 虚拟滚动与严格站点深度加固）
(() => {
  const DP = (window.__DP__ = window.__DP__ || {});

  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "CODE", "PRE",
    "SVG", "MATH", "CANVAS", "IFRAME", "VIDEO", "AUDIO", "IMG", "BR", "HR",
    "MAT-ICON", "MS-ICON", "G-ICON", "IRON-ICON", "YT-ICON", "ION-ICON", "KBD"
  ]);
  const ICON_CLASS_RE =
    /\b(notranslate|material-icons|material-symbols|google-symbols|google-material-icons|mat-icon|fa|fas|far|fab|fa-[\w-]+|bi-[\w-]+|ri-[\w-]+|codicon|iconfont|glyphicon|lucide)\b/i;
  const ICON_FONT_RE =
    /(material\s*(icons|symbols)|google\s*(symbols|material\s*icons)|font\s*awesome|icomoon|iconfont|codicon|bootstrap-icons|remixicon|ionicons|segoe\s*(fluent|mdl2)|octicon|glyphicon)/i;
  // 针对 X/Twitter、Reddit 等重型 SPA 显式识别原子正文容器
  const ATOMIC_BLOCK_SELECTOR = '[data-testid="tweetText"], [data-testid="UserDescription"], [data-testid="card.layoutSmall.detail"]';
  const BLOCK_SELECTOR =
    '[data-testid="tweetText"], [data-testid="UserDescription"], p, h1, h2, h3, h4, h5, h6, li, blockquote, dt, dd, figcaption, td, th, button, a, label, summary, div';
  const NESTED_BLOCK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, blockquote, table, ul, ol, section, article, div, nav, header, footer";

  let isActive = false;
  let currentSettings = null;
  let inFlightBatches = 0;
  let hasSentFirstBatch = false;
  let flushTimer = null;
  let mutTimer = null;
  const mutQueue = new Set();

  const originalTextMap = new WeakMap();
  const originalPlaceholderMap = new WeakMap();
  const translatedNodes = new Set();
  const translatedBlocks = new Set();
  const translatedPlaceholders = new Set();
  const injectedBiEls = new Set();
  const pageCache = new Map();

  const pendingNodes = new Set();
  const pendingBlocks = new Set();
  const pendingPlaceholders = new Set();

  let mutationObserver = null;
  let intersectionObserver = null;
  let observedElements = new WeakSet();
  let observedShadowRoots = new WeakSet();

  const BI_STYLE_TEXT =
    `.dp-bi-tag{font-style:normal!important;text-transform:none!important;text-decoration:none!important;letter-spacing:.01em;user-select:text}` +
    `.dp-bi-tag.dp-bi-block{display:block;margin:5px 0 2px;padding:0;background:none;border:none;color:inherit;font-size:.94em;font-weight:400;line-height:1.62;white-space:normal;word-break:break-word;opacity:.88}` +
    `h1>.dp-bi-tag.dp-bi-block,h2>.dp-bi-tag.dp-bi-block,h3>.dp-bi-tag.dp-bi-block{font-size:.82em;font-weight:500;line-height:1.42;margin-top:6px;opacity:.9}` +
    `.dp-bi-tag.dp-bi-inline{display:inline;margin-left:5px;color:inherit;font-size:.88em;font-weight:400;opacity:.78}`;

  function ensurePageStyle() {
    if (document.getElementById("dp-bi-fallback-style")) return;
    const parent = document.head || document.documentElement;
    if (!parent) return;
    try {
      const st = document.createElement("style");
      st.id = "dp-bi-fallback-style";
      st.textContent = BI_STYLE_TEXT;
      parent.appendChild(st);
    } catch {}
  }

  function shouldTranslateText(text, targetLang) {
    if (!text) return false;
    const trimmed = text.trim();
    if (trimmed.length < 2) return false;
    if (/^[\d\s.,:%+\-–—/\\|()[\]{}<>@#$^&*_=~`'"!?₽€$¥£·•]+$/.test(trimmed)) return false;
    if (/^(https?:\/\/|www\.|[\w.-]+@[\w.-]+\.\w+)/i.test(trimmed)) return false;
    if (/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/i.test(trimmed)) return false;
    if (/^@[A-Za-z0-9_]{1,30}$/.test(trimmed)) return false;

    if (targetLang === "zh-CN" || targetLang === "zh-TW") {
      const cjk = (trimmed.match(/[\u4e00-\u9fff]/g) || []).length;
      const letters = (trimmed.match(/[A-Za-z\u0400-\u04FF\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
      if (cjk > 0 && letters === 0) return false;
      if (cjk / trimmed.length > 0.6 && letters < 3) return false;
    }
    return true;
  }

  function isElementHidden(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.hidden || el.getAttribute("aria-hidden") === "true") return true;
    try {
      const st = window.getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || st.visibility === "collapse" || st.opacity === "0") {
        return true;
      }
    } catch {}
    return false;
  }

  function isSkippedElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
    if (SKIP_TAGS.has(el.tagName) || el.isContentEditable) return true;
    if (
      el.id === "dualpage-ui-host" ||
      el.getAttribute("translate") === "no" ||
      el.closest('#dualpage-ui-host, .dp-bi-tag, [translate="no"], .notranslate, mat-icon, [class*="material-symbols"], [class*="material-icons"], [class*="google-symbols"]')
    ) {
      return true;
    }
    const cls = typeof el.className === "string" ? el.className : "";
    if (cls && ICON_CLASS_RE.test(cls)) return true;
    try {
      const ff = window.getComputedStyle(el).fontFamily || "";
      if (ff && ICON_FONT_RE.test(ff)) return true;
    } catch {}
    return false;
  }

  function ensureShadowSupport(sr) {
    if (!sr) return;
    if (!sr.querySelector("style[data-dp-shadow]")) {
      try {
        const st = document.createElement("style");
        st.setAttribute("data-dp-shadow", "1");
        st.textContent = BI_STYLE_TEXT;
        sr.appendChild(st);
      } catch {}
    }
    if (mutationObserver && !observedShadowRoots.has(sr)) {
      observedShadowRoots.add(sr);
      try {
        mutationObserver.observe(sr, { childList: true, subtree: true });
      } catch {}
    }
  }

  function getVisibleElementText(el) {
    if (!el) return "";
    const parts = [];
    const walk = (node) => {
      if (!node) return;
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.nodeValue && node.nodeValue.trim()) parts.push(node.nodeValue);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node !== el) {
        if (node.classList?.contains("dp-bi-tag")) return;
        if (isSkippedElement(node) || isElementHidden(node)) return;
      }
      for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
    };
    walk(el);
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  function getCacheKey(text) {
    const s = currentSettings || {};
    return `${s.engine || "google"}:${s.targetLang || "zh-CN"}:${s.useGlossary ? 1 : 0}:${(s.customGlossary || "").length}:${text}`;
  }

  function isNearViewport(el) {
    if (!el || typeof el.getBoundingClientRect !== "function") return true;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    return r.bottom >= -260 && r.top <= window.innerHeight + 260;
  }

  function shouldUseInlineBilingual(el, orig) {
    if (!el) return true;
    if (/^H[1-6]$/.test(el.tagName) || el.matches?.(ATOMIC_BLOCK_SELECTOR)) return false;
    try {
      const st = window.getComputedStyle(el);
      const isRowFlex = st.display.includes("flex") && !st.flexDirection.startsWith("column");
      const isInline = st.display === "inline" || st.display.startsWith("inline-") || st.whiteSpace === "nowrap";
      if (isRowFlex || isInline) return true;
    } catch {}
    if (orig.length < 28 && (el.tagName === "BUTTON" || el.tagName === "A" || el.tagName === "LABEL" || el.closest("button, nav, header, [role='button'], [role='tab'], [role='menuitem']"))) {
      return true;
    }
    return false;
  }

  function collectTextNodes(root) {
    const nodes = [];
    if (!root) return nodes;
    if (root.nodeType === Node.TEXT_NODE) {
      if (root.parentElement && !isSkippedElement(root.parentElement) && !isElementHidden(root.parentElement)) {
        nodes.push(root);
      }
      return nodes;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
      return nodes;
    }
    if (root.nodeType === Node.ELEMENT_NODE && (isSkippedElement(root) || isElementHidden(root))) return nodes;

    if (root.nodeType === Node.ELEMENT_NODE && root.shadowRoot) {
      ensureShadowSupport(root.shadowRoot);
      nodes.push(...collectTextNodes(root.shadowRoot));
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.nodeType === Node.ELEMENT_NODE) {
          if (isSkippedElement(n) || isElementHidden(n)) return NodeFilter.FILTER_REJECT;
          return n.shadowRoot ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
        const p = n.parentElement;
        if (!p || isSkippedElement(p) || isElementHidden(p)) return NodeFilter.FILTER_REJECT;
        return n.nodeValue && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    let curr;
    while ((curr = walker.nextNode())) {
      if (curr.nodeType === Node.ELEMENT_NODE && curr.shadowRoot) {
        ensureShadowSupport(curr.shadowRoot);
        nodes.push(...collectTextNodes(curr.shadowRoot));
      } else if (curr.nodeType === Node.TEXT_NODE) {
        nodes.push(curr);
      }
    }
    return nodes;
  }

  function collectBilingualBlocks(root, scanShadow = false) {
    const blocks = [];
    if (!root || (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE)) {
      return blocks;
    }
    const scope = root.nodeType === Node.DOCUMENT_NODE ? root.body : root;
    if (!scope) return blocks;

    if (scope.nodeType === Node.ELEMENT_NODE && scope.shadowRoot && !isSkippedElement(scope)) {
      ensureShadowSupport(scope.shadowRoot);
      blocks.push(...collectBilingualBlocks(scope.shadowRoot, true));
    }

    const candidates = [];
    if (scope.matches?.(BLOCK_SELECTOR)) candidates.push(scope);
    scope.querySelectorAll(BLOCK_SELECTOR).forEach((el) => candidates.push(el));

    if (scanShadow) {
      scope.querySelectorAll("*").forEach((el) => {
        if (el.shadowRoot && !isSkippedElement(el)) {
          ensureShadowSupport(el.shadowRoot);
          blocks.push(...collectBilingualBlocks(el.shadowRoot, true));
        }
      });
    }

    const picked = new Set();
    for (const el of candidates) {
      if (isSkippedElement(el) || isElementHidden(el)) continue;

      // 兼容 x.com 等 React 虚拟列表回收 DOM：若内容变化则重新翻译
      const visibleTxt = getVisibleElementText(el);
      if (!visibleTxt) continue;
      if (translatedBlocks.has(el)) {
        if (el.dataset?.dpOrig === visibleTxt) continue;
        translatedBlocks.delete(el);
        el.querySelector(":scope > .dp-bi-tag")?.remove();
      }

      let anc = el.parentElement;
      let inside = false;
      while (anc) {
        if (picked.has(anc) || translatedBlocks.has(anc)) { inside = true; break; }
        anc = anc.parentElement;
      }
      if (inside) continue;

      const isAtomic = !!el.matches?.(ATOMIC_BLOCK_SELECTOR);
      if (!isAtomic && (el.tagName === "DIV" || el.tagName === "LI" || el.tagName === "TD") && el.querySelector(NESTED_BLOCK_SELECTOR)) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (!isAtomic && rect.width < 42 && rect.height > rect.width * 1.5) continue;

      picked.add(el);
      blocks.push(el);
    }
    return blocks;
  }

  function collectPlaceholders(root) {
    if (!root || typeof root.querySelectorAll !== "function") return [];
    return Array.from(root.querySelectorAll("input[placeholder], textarea[placeholder]")).filter(
      (el) => !el.closest("#dualpage-ui-host") && !isElementHidden(el)
    );
  }

  function applyNode(node, trans) {
    if (!node?.isConnected || !node.parentElement) return;
    const orig = originalTextMap.has(node) ? originalTextMap.get(node) : node.nodeValue;
    if (!originalTextMap.has(node)) originalTextMap.set(node, orig);
    const t = (trans || "").trim();
    if (!t || t.toLowerCase() === orig.trim().toLowerCase()) { translatedNodes.add(node); return; }
    const lead = orig.match(/^\s*/)?.[0] || "";
    const trail = orig.match(/\s*$/)?.[0] || "";
    node.nodeValue = `${lead}${t}${trail}`;
    translatedNodes.add(node);
  }

  function applyBlock(el, trans) {
    if (!el?.isConnected) return;
    const orig = getVisibleElementText(el);
    const t = (trans || "").trim();
    if (!t || t.toLowerCase() === orig.toLowerCase()) {
      el.dataset.dpOrig = orig;
      translatedBlocks.add(el);
      return;
    }
    const inline = shouldUseInlineBilingual(el, orig);
    const cls = inline ? "dp-bi-tag dp-bi-inline" : "dp-bi-tag dp-bi-block";
    const text = inline ? ` · ${t}` : t;
    const existing = el.querySelector(":scope > .dp-bi-tag");
    if (existing) {
      existing.className = cls;
      existing.textContent = text;
    } else {
      const span = document.createElement("span");
      span.className = cls;
      span.textContent = text;
      el.appendChild(span);
      injectedBiEls.add(span);
    }
    el.dataset.dpOrig = orig;
    translatedBlocks.add(el);
  }

  function applyPlaceholder(el, trans) {
    if (!el?.isConnected) return;
    if (!originalPlaceholderMap.has(el)) originalPlaceholderMap.set(el, el.getAttribute("placeholder") || "");
    el.setAttribute("placeholder", (trans || "").trim());
    translatedPlaceholders.add(el);
  }

  function scheduleFlush(delay = 35) {
    if ((pendingNodes.size || pendingBlocks.size || pendingPlaceholders.size) && !flushTimer) {
      flushTimer = setTimeout(flushQueue, delay);
    }
  }

  function enqueueBlocks(blocks, checkVp = true) {
    if (!isActive || !currentSettings) return;
    const lang = currentSettings.targetLang || "zh-CN";
    for (const el of blocks) {
      if (!el?.isConnected || translatedBlocks.has(el)) continue;
      const txt = getVisibleElementText(el);
      if (!shouldTranslateText(txt, lang)) continue;
      if (checkVp && intersectionObserver && !isNearViewport(el)) {
        if (!observedElements.has(el)) { observedElements.add(el); intersectionObserver.observe(el); }
        continue;
      }
      const cached = pageCache.get(getCacheKey(txt));
      if (cached) applyBlock(el, cached);
      else pendingBlocks.add(el);
    }
    scheduleFlush();
  }

  function enqueueNodes(nodes, checkVp = true) {
    if (!isActive || !currentSettings) return;
    const lang = currentSettings.targetLang || "zh-CN";
    for (const n of nodes) {
      if (!n?.isConnected || translatedNodes.has(n)) continue;
      if (!shouldTranslateText(n.nodeValue, lang)) continue;
      const p = n.parentElement;
      if (checkVp && p && intersectionObserver && !isNearViewport(p)) {
        if (!observedElements.has(p)) { observedElements.add(p); intersectionObserver.observe(p); }
        continue;
      }
      const cached = pageCache.get(getCacheKey(n.nodeValue.trim()));
      if (cached) applyNode(n, cached);
      else pendingNodes.add(n);
    }
    scheduleFlush();
  }

  function enqueuePlaceholders(inputs) {
    if (!isActive || !currentSettings) return;
    const lang = currentSettings.targetLang || "zh-CN";
    for (const el of inputs) {
      if (!el?.isConnected || translatedPlaceholders.has(el)) continue;
      const ph = el.getAttribute("placeholder") || "";
      if (!shouldTranslateText(ph, lang)) continue;
      const cached = pageCache.get(getCacheKey(ph.trim()));
      if (cached) applyPlaceholder(el, cached);
      else pendingPlaceholders.add(el);
    }
    scheduleFlush();
  }

  async function flushQueue() {
    flushTimer = null;
    if (!isActive || (!pendingNodes.size && !pendingBlocks.size && !pendingPlaceholders.size)) return;
    const isFree = !currentSettings || currentSettings.engine === "google" || currentSettings.engine === "browser";
    const isPoll = currentSettings?.engine === "pollinations";
    const maxItems = !hasSentFirstBatch ? 12 : isFree ? 28 : isPoll ? 14 : 20;
    const maxChars = !hasSentFirstBatch ? 800 : isFree ? 1800 : isPoll ? 1200 : 1600;
    const maxConc = isPoll ? 2 : 4;

    while (inFlightBatches < maxConc && (pendingNodes.size || pendingBlocks.size || pendingPlaceholders.size)) {
      const unique = [];
      const nMap = new Map(), bMap = new Map(), pMap = new Map();
      let chars = 0;
      const canAdd = (t) => nMap.has(t) || bMap.has(t) || pMap.has(t) || (unique.length < maxItems && chars + t.length <= maxChars);
      const reg = (t) => { if (!nMap.has(t) && !bMap.has(t) && !pMap.has(t)) { unique.push(t); chars += t.length; } };

      for (const el of Array.from(pendingBlocks)) {
        pendingBlocks.delete(el);
        if (!el.isConnected || translatedBlocks.has(el)) continue;
        const t = getVisibleElementText(el);
        if (!t) continue;
        const c = pageCache.get(getCacheKey(t));
        if (c) { applyBlock(el, c); continue; }
        if (!canAdd(t)) { pendingBlocks.add(el); break; }
        reg(t);
        if (!bMap.has(t)) bMap.set(t, []);
        bMap.get(t).push(el);
      }
      for (const n of Array.from(pendingNodes)) {
        pendingNodes.delete(n);
        if (!n.isConnected || translatedNodes.has(n)) continue;
        const t = (n.nodeValue || "").trim();
        if (!t) continue;
        const c = pageCache.get(getCacheKey(t));
        if (c) { applyNode(n, c); continue; }
        if (!canAdd(t)) { pendingNodes.add(n); break; }
        reg(t);
        if (!nMap.has(t)) nMap.set(t, []);
        nMap.get(t).push(n);
      }
      for (const el of Array.from(pendingPlaceholders)) {
        pendingPlaceholders.delete(el);
        if (!el.isConnected || translatedPlaceholders.has(el)) continue;
        const t = (el.getAttribute("placeholder") || "").trim();
        if (!t) continue;
        const c = pageCache.get(getCacheKey(t));
        if (c) { applyPlaceholder(el, c); continue; }
        if (!canAdd(t)) { pendingPlaceholders.add(el); break; }
        reg(t);
        if (!pMap.has(t)) pMap.set(t, []);
        pMap.get(t).push(el);
      }
      if (!unique.length) break;
      hasSentFirstBatch = true;
      dispatchBatch(unique, nMap, bMap, pMap);
    }
  }

  async function dispatchBatch(unique, nMap, bMap, pMap) {
    inFlightBatches++;
    DP.ui?.updatePill?.();
    try {
      const resp = await DP.safeSendMessage({ type: "TRANSLATE_BATCH", texts: unique });
      if (!resp || !isActive) return;
      if (!resp.ok) { DP.ui?.toast?.(resp.error || "翻译失败", true); return; }
      const list = resp.translations || [];
      unique.forEach((orig, i) => {
        const trans = list[i] || orig;
        pageCache.set(getCacheKey(orig), trans);
        (nMap.get(orig) || []).forEach((n) => applyNode(n, trans));
        (bMap.get(orig) || []).forEach((b) => applyBlock(b, trans));
        (pMap.get(orig) || []).forEach((p) => applyPlaceholder(p, trans));
      });
    } catch (err) {
      DP.ui?.toast?.(`翻译异常: ${err.message || err}`, true);
    } finally {
      inFlightBatches = Math.max(0, inFlightBatches - 1);
      DP.ui?.updatePill?.();
      if (isActive && (pendingNodes.size || pendingBlocks.size || pendingPlaceholders.size)) scheduleFlush(15);
    }
  }

  function flushMutationQueue() {
    mutTimer = null;
    if (!isActive || !mutQueue.size) return;
    const isBi = currentSettings?.displayMode === "bilingual";
    const fn = [], fb = [], fi = [];
    for (const node of mutQueue) {
      if (!node?.isConnected) continue;
      if (node.nodeType === Node.ELEMENT_NODE && !isSkippedElement(node)) {
        if (isBi) fb.push(...collectBilingualBlocks(node, false));
        else fn.push(...collectTextNodes(node));
        fi.push(...collectPlaceholders(node));
      } else if (node.nodeType === Node.TEXT_NODE && !isBi) {
        fn.push(...collectTextNodes(node));
      }
    }
    mutQueue.clear();
    if (fb.length) enqueueBlocks(fb, true);
    if (fn.length) enqueueNodes(fn, true);
    if (fi.length) enqueuePlaceholders(fi);
  }

  function startObservers() {
    if (!intersectionObserver) {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          if (!isActive) return;
          const isBi = currentSettings?.displayMode === "bilingual";
          const vn = [], vb = [];
          for (const e of entries) {
            if (e.isIntersecting) {
              intersectionObserver.unobserve(e.target);
              if (isBi) vb.push(e.target);
              else vn.push(...collectTextNodes(e.target));
            }
          }
          if (vb.length) enqueueBlocks(vb, false);
          if (vn.length) enqueueNodes(vn, false);
        },
        { rootMargin: "600px 0px" }
      );
    }
    if (!mutationObserver && document.body) {
      mutationObserver = new MutationObserver((muts) => {
        if (!isActive) return;
        for (const m of muts) {
          if (m.type === "childList") {
            for (const added of m.addedNodes) {
              if (added.nodeType === Node.ELEMENT_NODE && added.id !== "dualpage-ui-host" && !added.classList?.contains("dp-bi-tag")) {
                mutQueue.add(added);
              } else if (added.nodeType === Node.TEXT_NODE) {
                mutQueue.add(added);
              }
            }
          }
        }
        if (mutQueue.size && !mutTimer) {
          mutTimer = setTimeout(flushMutationQueue, 70);
        }
      });
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  function stopObservers() {
    mutationObserver?.disconnect();
    mutationObserver = null;
    intersectionObserver?.disconnect();
    intersectionObserver = null;
    clearTimeout(mutTimer);
    mutTimer = null;
    mutQueue.clear();
    observedElements = new WeakSet();
    observedShadowRoots = new WeakSet();
  }

  function restore() {
    isActive = false;
    stopObservers();
    pendingNodes.clear();
    pendingBlocks.clear();
    pendingPlaceholders.clear();
    clearTimeout(flushTimer);
    flushTimer = null;
    for (const n of translatedNodes) {
      if (n.isConnected && originalTextMap.has(n)) n.nodeValue = originalTextMap.get(n);
    }
    translatedNodes.clear();
    for (const el of translatedBlocks) {
      if (el?.dataset) delete el.dataset.dpOrig;
    }
    translatedBlocks.clear();
    for (const el of translatedPlaceholders) {
      if (el.isConnected && originalPlaceholderMap.has(el)) el.setAttribute("placeholder", originalPlaceholderMap.get(el));
    }
    translatedPlaceholders.clear();
    for (const el of injectedBiEls) {
      if (el.isConnected) el.remove();
    }
    injectedBiEls.clear();
    DP.ui?.updatePill?.();
  }

  async function start(overrideSettings) {
    if (overrideSettings) currentSettings = overrideSettings;
    else {
      const res = await DP.safeSendMessage({ type: "GET_SETTINGS" });
      if (!res?.ok) return;
      currentSettings = res.settings;
    }
    if (!document.body) return;
    ensurePageStyle();
    if (isActive) restore();
    isActive = true;
    hasSentFirstBatch = false;
    DP.ui?.updatePill?.();
    startObservers();
    if (currentSettings?.displayMode === "bilingual") {
      enqueueBlocks(collectBilingualBlocks(document.body, true), true);
    } else {
      enqueueNodes(collectTextNodes(document.body), true);
    }
    enqueuePlaceholders(collectPlaceholders(document.body));
  }

  async function toggle() {
    if (isActive) {
      restore();
      DP.ui?.toast?.("已恢复页面原文");
    } else {
      await start();
      DP.ui?.toast?.("已开启实时双语翻译 · Alt+T 切换");
    }
  }

  DP.translator = {
    start,
    restore,
    toggle,
    shouldTranslateText,
    getState: () => ({ isActive, inFlightBatches, settings: currentSettings }),
    setSettings: (s) => { currentSettings = s; }
  };
})();
