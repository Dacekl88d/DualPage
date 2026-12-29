// DualPage v3.2 — 模块 1：网页整页替换 & 整段双语对照引擎（深度硬适配 x.com / Google Stitch & Material SPA / 跨域 iframe / CSP 免疫）
(() => {
  const DP = (window.__DP__ = window.__DP__ || {});
  if (DP.translator) return;

  const IS_TOP_FRAME = window.self === window.top;
  const IS_X_SITE = /(^|\.)(x\.com|twitter\.com)$/i.test(window.location.hostname || "");
  const isXSite = () => IS_X_SITE;

  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "CODE", "PRE",
    "SVG", "MATH", "CANVAS", "IFRAME", "VIDEO", "AUDIO", "IMG", "HR", "TIME",
    "MAT-ICON", "MS-ICON", "G-ICON", "IRON-ICON", "YT-ICON", "ION-ICON", "KBD"
  ]);
  const NO_TRANS_CONTAINER_TAGS = new Set([
    "HTML", "BODY", "MAIN", "SECTION", "ARTICLE", "NAV", "HEADER", "ASIDE", "FOOTER", "FORM", "DIALOG"
  ]);
  const ICON_CLASS_RE =
    /(^|\s)(material-icons(?:-(?:outlined|round|sharp|two-tone))?|material-symbols(?:-(?:outlined|rounded|sharp))?|google-symbols|google-material-icons|mat-icon|fa|fas|far|fab|fa-[\w-]+|bi-[\w-]+|ri-[\w-]+|codicon|iconfont|glyphicon|lucide)(?=\s|$)/i;
  const ICON_FONT_RE =
    /(material\s*(icons|symbols)|google\s*(symbols|material\s*icons)|font\s*awesome|icomoon|iconfont|codicon|bootstrap-icons|remixicon|ionicons|segoe\s*(fluent|mdl2)|octicon|glyphicon)/i;

  // X.com / Twitter 全场景核心内容容器（推文、引用推、个人简介、X 长文、社区注释、链接卡片、私信、热搜）
  const X_SIBLING_SAFE_SELECTOR =
    '[data-testid="tweetText"], [data-testid="UserDescription"], [data-testid="twitter-article-title"], [data-testid="birdwatch-pivot"], [data-testid="birdwatch-note"], article :is(div,span)[lang][dir="auto"]:not([data-testid]):not([data-testid="tweetText"] *)';
  const X_ARTICLE_BLOCK_SELECTOR =
    '[data-testid="twitterArticleRichTextView"] [data-block="true"], [data-testid="longformRichTextComponent"] [data-block="true"]';
  const X_PRIORITY_SELECTOR =
    `${X_SIBLING_SAFE_SELECTOR}, ${X_ARTICLE_BLOCK_SELECTOR}, [data-testid="card.layoutSmall.detail"], [data-testid="card.layoutLarge.detail"], [data-testid="trend"], [data-testid="news-story"], [data-testid="messageEntry"]`;
  const X_SKIP_ANCESTOR_SELECTOR =
    '[data-testid="User-Name"], [data-testid="app-text-transition-container"], [data-testid="Tweet-User-Avatar"], [data-testid="caret"], button, [role="button"], [role="menuitem"], [role="tab"], [role="textbox"], [data-testid="UserName"], nav, time';

  const ATOMIC_BLOCK_SELECTOR = X_PRIORITY_SELECTOR;
  const BLOCK_SELECTOR =
    '[data-testid="tweetText"], [data-testid="UserDescription"], [data-testid="twitter-article-title"], [data-testid="birdwatch-pivot"], [data-testid="birdwatch-note"], [data-testid="card.layoutSmall.detail"], [data-testid="card.layoutLarge.detail"], p, h1, h2, h3, h4, h5, h6, li, blockquote, dt, dd, figcaption, td, th, button, a, label, summary, div';
  const NESTED_BLOCK_SELECTOR =
    '[data-testid="tweetText"], [data-testid="UserDescription"], [data-testid="card.layoutSmall.detail"], [data-testid="card.layoutLarge.detail"], p, h1, h2, h3, h4, h5, h6, li, blockquote, table, ul, ol, section, article, div, nav, header, footer, button';

  let isActive = false;
  let currentSettings = null;
  let generation = 0;
  let inFlightBatches = 0;
  let hasSentFirstBatch = false;
  let flushTimer = null;
  let mutTimer = null;
  let scrollSweepTimer = null;
  let scrollSettleTimer = null;
  let attrSweepTimer = null;
  let fadeRecheckTimer = null;
  let spaClickTimer = null;
  let xSweepInterval = null;
  let xDirty = true; // 有滚动/DOM 变动才需要巡检，页面静止时不空转
  let xIdleTicks = 0;
  let lastHref = window.location.href;
  let pageSheetInjected = false;
  let reportedSubframeBusy = false;
  const mutQueue = new Set();

  // One claim per element and source snapshot. Keep exhausted items out of passive sweeps.
  let claimed = new WeakMap();
  let exhaustedClaims = new WeakMap();
  let rendered = new WeakMap();
  let originalTextMap = new WeakMap();
  const iconFontCache = new WeakMap(); // el -> 是否为图标字体（getComputedStyle 代价高，只算一次）
  let originalPlaceholderMap = new WeakMap();
  const blockTransMap = new WeakMap(); // el -> sibling or child .dp-bi-tag
  const transOwnerMap = new WeakMap(); // .dp-bi-tag -> owner el

  const translatedNodes = new Set();
  const translatedBlocks = new Set();
  const translatedPlaceholders = new Set();
  const injectedBiEls = new Set();
  const pageCache = new Map();
  const PAGE_CACHE_MAX = 1200;
  function cachePut(key, val) {
    if (pageCache.size >= PAGE_CACHE_MAX) pageCache.delete(pageCache.keys().next().value);
    pageCache.set(key, val);
  }

  const priorityBlocks = new Set(); // X.com 推文/长文优先通道
  const pendingNodes = new Set();
  const pendingBlocks = new Set();
  const pendingPlaceholders = new Set();

  // 失败批次自动退避重试 + 持久失败队列（用户可一键重试）
  const MAX_RETRY_ATTEMPTS = 1;
  const RETRY_BASE_DELAY_MS = 1000;
  const MAX_FAILED_ENTRIES = 200;
  const retryTimers = new Set();
  const failedEntries = new Map(); // orig -> { orig, nodes: Set, blocks: Set, placeholders: Set }
  let pendingRetryCount = 0;
  let lastFailureError = "";

  function isNonRetryableError(errMsg) {
    return /401|403|API\s*Key|密钥|鉴权|不支持|请先|地址不合法|不允许|安全拦截/i.test(String(errMsg || ""));
  }

  function clearRetryState() {
    for (const id of retryTimers) clearTimeout(id);
    retryTimers.clear();
    failedEntries.clear();
    pendingRetryCount = 0;
    lastFailureError = "";
  }

  function pruneDisconnectedFailed() {
    for (const [orig, entry] of Array.from(failedEntries.entries())) {
      for (const n of Array.from(entry.nodes)) if (!n?.isConnected || translatedNodes.has(n) || exhaustedClaims.get(n) !== orig) entry.nodes.delete(n);
      for (const b of Array.from(entry.blocks)) if (!b?.isConnected || translatedBlocks.has(b) || exhaustedClaims.get(b) !== orig) entry.blocks.delete(b);
      for (const p of Array.from(entry.placeholders)) if (!p?.isConnected || translatedPlaceholders.has(p) || exhaustedClaims.get(p) !== orig) entry.placeholders.delete(p);
      if (!entry.nodes.size && !entry.blocks.size && !entry.placeholders.size) {
        failedEntries.delete(orig);
      }
    }
  }

  function recordFailedItem(orig, nodes, blocks, placeholders, errMsg) {
    const liveNodes = (nodes || []).filter((n) => n?.isConnected && n.nodeValue?.trim() === orig && !translatedNodes.has(n));
    const liveBlocks = (blocks || []).filter((b) => b?.isConnected && getBlockText(b) === orig && !translatedBlocks.has(b));
    const livePlaceholders = (placeholders || []).filter((p) => p?.isConnected && p.getAttribute("placeholder")?.trim() === orig && !translatedPlaceholders.has(p));
    if (!liveNodes.length && !liveBlocks.length && !livePlaceholders.length) return;

    for (const el of [...liveNodes, ...liveBlocks, ...livePlaceholders]) {
      claimed.delete(el);
      exhaustedClaims.set(el, orig);
    }
    let entry = failedEntries.get(orig);
    if (!entry) {
      if (failedEntries.size >= MAX_FAILED_ENTRIES) {
        failedEntries.delete(failedEntries.keys().next().value);
      }
      entry = { orig, nodes: new Set(), blocks: new Set(), placeholders: new Set() };
      failedEntries.set(orig, entry);
    }
    liveNodes.forEach((n) => entry.nodes.add(n));
    liveBlocks.forEach((b) => entry.blocks.add(b));
    livePlaceholders.forEach((p) => entry.placeholders.add(p));
    if (errMsg) lastFailureError = String(errMsg);
  }

  function alreadySubmitted(el, text) {
    if (exhaustedClaims.get(el) !== text) exhaustedClaims.delete(el);
    return claimed.get(el) === text || exhaustedClaims.has(el);
  }

  // 超长段落安全切片器：按段落换行 -> 句末标点 -> 空格 -> 硬切片逐级拆分，保留原始分隔符避免破坏换行
  function splitOversizedText(text, maxChunkLen) {
    const raw = String(text || "");
    const limit = Math.max(200, Number(maxChunkLen) || 1200);
    if (raw.length <= limit) return [{ text: raw, sep: "" }];

    const tokens = [];
    const pushHardSlices = (str, trailingSep) => {
      for (let i = 0; i < str.length; i += limit) {
        const piece = str.slice(i, i + limit);
        const isLast = i + limit >= str.length;
        tokens.push({ text: piece, sep: isLast ? trailingSep : "" });
      }
    };

    const splitWords = (str, trailingSep) => {
      const parts = str.split(/(\s+)/);
      let buf = "";
      for (let i = 0; i < parts.length; i += 2) {
        const word = parts[i] || "";
        const ws = parts[i + 1] || "";
        if (!word && !ws) continue;
        if (word.length > limit) {
          if (buf) {
            tokens.push({ text: buf, sep: "" });
            buf = "";
          }
          pushHardSlices(word, ws);
          continue;
        }
        if (buf && buf.length + word.length + ws.length > limit) {
          tokens.push({ text: buf.trimEnd(), sep: " " });
          buf = word + ws;
        } else {
          buf += word + ws;
        }
      }
      if (buf) tokens.push({ text: buf, sep: trailingSep });
    };

    const splitSentences = (para, trailingSep) => {
      if (para.length <= limit) {
        tokens.push({ text: para, sep: trailingSep });
        return;
      }
      const segs = para.split(/(?<=[.!?。！？；;])(\s+)/);
      let cur = "";
      for (let i = 0; i < segs.length; i += 2) {
        const sent = segs[i] || "";
        const ws = segs[i + 1] || "";
        if (!sent && !ws) continue;
        if (sent.length > limit) {
          if (cur) {
            tokens.push({ text: cur.trimEnd(), sep: " " });
            cur = "";
          }
          splitWords(sent, ws);
          continue;
        }
        if (cur && cur.length + sent.length + ws.length > limit) {
          tokens.push({ text: cur.trimEnd(), sep: " " });
          cur = sent + ws;
        } else {
          cur += sent + ws;
        }
      }
      if (cur) tokens.push({ text: cur, sep: trailingSep });
    };

    const paraParts = raw.split(/(\r?\n+)/);
    for (let i = 0; i < paraParts.length; i += 2) {
      const para = paraParts[i] || "";
      const nl = paraParts[i + 1] || "";
      if (!para && !nl) continue;
      if (!para) {
        if (tokens.length) tokens[tokens.length - 1].sep += nl;
        continue;
      }
      splitSentences(para, nl);
    }

    // 合并相邻短片，减少请求次数同时严格不超过 limit
    const merged = [];
    for (const tk of tokens) {
      if (!merged.length) {
        merged.push({ text: tk.text, sep: tk.sep });
        continue;
      }
      const prev = merged[merged.length - 1];
      const combined = prev.text + prev.sep + tk.text;
      if (combined.length <= limit && !/\n/.test(prev.sep)) {
        prev.text = combined;
        prev.sep = tk.sep;
      } else {
        merged.push({ text: tk.text, sep: tk.sep });
      }
    }
    return merged.length ? merged : [{ text: raw, sep: "" }];
  }

  let mutationObserver = null;
  let intersectionObserver = null;
  let observedElements = new WeakSet();
  let observedShadowRoots = new WeakSet();
  let fadeCheckedEls = new WeakSet();
  let scrollHandler = null;
  let popstateHandler = null;
  let spaClickHandler = null;

  function syncBusyState() {
    DP.ui?.updatePill?.();
    if (!IS_TOP_FRAME) {
      const busyNow = inFlightBatches > 0 || pendingRetryCount > 0;
      if (busyNow !== reportedSubframeBusy) {
        reportedSubframeBusy = busyNow;
        DP.safeSendMessage?.({ type: "FRAME_BUSY_STATE", busy: busyNow }).catch(() => {});
      }
    }
  }

  function scheduleFadeRecheck() {
    if (!isActive || fadeRecheckTimer) return;
    fadeRecheckTimer = setTimeout(() => {
      fadeRecheckTimer = null;
      if (isActive) sweepViewport();
    }, 420);
  }

  function scheduleViewportSweep(delay = 180) {
    if (!isActive) return;
    if (attrSweepTimer) return;
    attrSweepTimer = setTimeout(() => {
      attrSweepTimer = null;
      if (isActive) sweepViewport();
    }, delay);
  }

  const BI_STYLE_TEXT =
    `@keyframes dpBiGlideIn{0%{opacity:0;transform:translateY(6px) scale(.992);filter:blur(2.5px)}100%{opacity:.92;transform:translateY(0) scale(1);filter:blur(0)}}` +
    `@keyframes dpBiInlinePop{0%{opacity:0;filter:blur(1.5px)}100%{opacity:.8;filter:blur(0)}}` +
    `.dp-unclamp{display:block!important;-webkit-line-clamp:unset!important;line-clamp:unset!important;max-height:none!important;overflow:visible!important}` +
    `.dp-bi-tag{font-style:normal!important;text-transform:none!important;text-decoration:none!important;letter-spacing:.01em;user-select:text}` +
    `.dp-bi-tag.dp-bi-block{display:block;margin:6px 0 3px;padding:0;background:none;border:none;color:inherit;font-size:.94em;font-weight:400;line-height:1.64;white-space:pre-wrap;word-break:break-word;opacity:.92;animation:dpBiGlideIn .34s cubic-bezier(.22,1,.36,1) both}` +
    `.dp-bi-tag.dp-x-trans{display:block;margin:7px 0 4px;padding:5px 0 5px 11px;border-left:2.5px solid rgba(29,155,240,.56);border-radius:2px;color:inherit;font-size:.95em;font-weight:400;line-height:1.62;white-space:pre-wrap;word-break:break-word;opacity:.94;animation:dpBiGlideIn .34s cubic-bezier(.22,1,.36,1) both}` +
    `h1>.dp-bi-tag.dp-bi-block,h2>.dp-bi-tag.dp-bi-block,h3>.dp-bi-tag.dp-bi-block{font-size:.82em;font-weight:500;line-height:1.44;margin-top:6px;opacity:.92}` +
    `.dp-bi-tag.dp-bi-inline{display:inline;margin-left:5px;color:inherit;font-size:.88em;font-weight:400;opacity:.8;animation:dpBiInlinePop .28s cubic-bezier(.22,1,.36,1) both}` +
    `@media(prefers-reduced-motion:reduce){.dp-bi-tag.dp-bi-block,.dp-bi-tag.dp-x-trans,.dp-bi-tag.dp-bi-inline{animation:none}}`;

  // CSP 免疫注入样式：优先 Constructable Stylesheets（100% 绕开严格 style-src CSP），降级 <style>
  function ensurePageStyle() {
    if (pageSheetInjected) return;
    try {
      if (typeof CSSStyleSheet !== "undefined" && Array.isArray(document.adoptedStyleSheets)) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(BI_STYLE_TEXT);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        pageSheetInjected = true;
        return;
      }
    } catch {}
    if (document.getElementById("dp-bi-fallback-style")) {
      pageSheetInjected = true;
      return;
    }
    const parent = document.head || document.documentElement;
    if (!parent) return;
    try {
      const st = document.createElement("style");
      st.id = "dp-bi-fallback-style";
      st.textContent = BI_STYLE_TEXT;
      parent.appendChild(st);
      pageSheetInjected = true;
    } catch {}
  }

  function isXNoiseText(trimmed) {
    // 过滤 X.com 常见时间、计数、句柄、股票代码，避免浪费翻译额度与视觉杂乱
    if (/^\d+(\.\d+)?[KMBkmb万亿]?$/.test(trimmed)) return true;
    if (/^\d+\s?(s|m|h|d|w|mo|y|yr|min|hr|sec)$/i.test(trimmed)) return true;
    if (/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}(,?\s*\d{4})?$/i.test(trimmed)) return true;
    if (/^\d{1,2}:\d{2}\s*(AM|PM)?$/i.test(trimmed)) return true;
    if (/^[$#][A-Za-z0-9_]{1,20}$/.test(trimmed)) return true;
    return false;
  }

  function shouldTranslateText(text, targetLang) {
    if (!text) return false;
    const trimmed = text.trim();
    if (trimmed.length < 2) return false;
    if (/^[\d\s.,:%+\-–—/\\|()[\]{}<>@#$^&*_=~`'"!?₽€$¥£·•…🔥✨🚀❤️👍👀]+$/.test(trimmed)) return false;
    if (/^(?:(?:https?:\/\/|www\.)\S+|[\w.-]+@[\w.-]+\.\w+)$/i.test(trimmed)) return false;
    if (/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/i.test(trimmed)) return false;
    if (/^@[A-Za-z0-9_]{1,30}$/.test(trimmed)) return false;
    if (isXSite() && isXNoiseText(trimmed)) return false;

    if (targetLang === "zh-CN" || targetLang === "zh-TW") {
      const cjk = (trimmed.match(/[\u4e00-\u9fff]/g) || []).length;
      const letters = (trimmed.match(/[A-Za-z\u0400-\u04FF\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
      if (cjk > 0 && letters === 0) return false;
      if (cjk / trimmed.length > 0.58 && letters < 4) return false;
      // 已是中文夹杂少量英文品牌/术语（如 "ChatGPT"、"iPhone"、"DualPage"），无需重复翻译
      if (cjk >= 4 && cjk / (cjk + letters) >= 0.45) return false;
    }
    return true;
  }

  function isAlreadyTargetLangEl(el, targetLang) {
    if (!el || !el.getAttribute) return false;
    const elLang = (el.getAttribute("lang") || "").toLowerCase();
    if (!elLang) return false;
    if ((targetLang === "zh-CN" || targetLang === "zh-TW") && elLang.startsWith("zh")) {
      const txt = getVisibleElementText(el);
      const foreign = (txt.match(/[A-Za-z\u0400-\u04FF\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
      if (foreign < 8) return true;
    }
    return false;
  }

  function isSmallNoTranslateEl(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
    if (NO_TRANS_CONTAINER_TAGS.has(node.tagName)) return false;
    if (node.querySelector("p, div, h1, h2, h3, h4, h5, h6, li, button, section, article, main, ul, ol, table")) {
      return false;
    }
    return (node.textContent || "").trim().length <= 48;
  }

  function isElementHidden(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.hidden || el.getAttribute("aria-hidden") === "true") return true;
    try {
      const st = window.getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || st.visibility === "collapse") {
        return true;
      }
      if (st.opacity === "0") {
        if (isActive && el.textContent && el.textContent.trim().length >= 2) {
          if (intersectionObserver && !observedElements.has(el)) {
            observedElements.add(el);
            try { intersectionObserver.observe(el); } catch {}
          }
          if (!fadeCheckedEls.has(el)) {
            fadeCheckedEls.add(el);
            scheduleFadeRecheck();
          }
        }
        return true;
      }
    } catch {}
    return false;
  }

  function isSkippedElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
    if (el.isContentEditable) return true;
    if (el.tagName === "HTML" || el.tagName === "BODY") return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (
      el.id === "dualpage-ui-host" ||
      el.classList?.contains("dp-bi-tag") ||
      el.closest("#dualpage-ui-host, .dp-bi-tag, pre, code, kbd, mat-icon, ms-icon, g-icon, iron-icon, yt-icon, ion-icon")
    ) {
      return true;
    }
    // 仅对短品牌词/图标等叶级元素尊重 translate="no" / .notranslate，防止 Google 等站点整页外壳锁死翻译
    const noTransAnc = el.closest('[translate="no"], .notranslate');
    if (noTransAnc && isSmallNoTranslateEl(noTransAnc) &&
        !(IS_X_SITE && el.closest(X_SIBLING_SAFE_SELECTOR))) return true;
    if (IS_X_SITE) {
      const excluded = el.closest(X_SKIP_ANCESTOR_SELECTOR);
      const post = el.closest(X_SIBLING_SAFE_SELECTOR);
      if (excluded && (!post || post.contains(excluded) || !excluded.matches('[role="button"]'))) return true;
    }

    const cls = typeof el.className === "string" ? el.className : "";
    if (cls && ICON_CLASS_RE.test(cls)) return true;
    let isIconFont = iconFontCache.get(el);
    if (isIconFont === undefined) {
      try {
        isIconFont = ICON_FONT_RE.test(window.getComputedStyle(el).fontFamily || "");
      } catch {
        isIconFont = false;
      }
      iconFontCache.set(el, isIconFont);
    }
    return isIconFont;
  }

  function ensureShadowSupport(sr) {
    if (!sr) return;
    if (!observedShadowRoots.has(sr)) {
      observedShadowRoots.add(sr);
      try {
        if (typeof CSSStyleSheet !== "undefined" && Array.isArray(sr.adoptedStyleSheets)) {
          const sheet = new CSSStyleSheet();
          sheet.replaceSync(BI_STYLE_TEXT);
          sr.adoptedStyleSheets = [...sr.adoptedStyleSheets, sheet];
        } else if (!sr.querySelector("style[data-dp-shadow]")) {
          const st = document.createElement("style");
          st.setAttribute("data-dp-shadow", "1");
          st.textContent = BI_STYLE_TEXT;
          sr.appendChild(st);
        }
      } catch {}
      if (mutationObserver) {
        try {
          mutationObserver.observe(sr, { childList: true, subtree: true, characterData: watchTextChanges() });
        } catch {}
      }
    }
  }

  // 保留推文与长文段落换行（<br> 与文本内 \n），不破坏邻接 span 的词间距
  function getVisibleElementText(el, preserveBreaks = false) {
    if (!el) return "";
    const parts = [];
    const walk = (node) => {
      if (!node) return;
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.nodeValue) parts.push(node.nodeValue);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.tagName === "BR") {
        parts.push(preserveBreaks ? "\n" : " ");
        return;
      }
      if (node !== el) {
        if (node.classList?.contains("dp-bi-tag")) return;
        if (isSkippedElement(node) || isElementHidden(node)) return;
      }
      const isBlockChild = node !== el && /^(DIV|P|LI|BLOCKQUOTE|H[1-6])$/.test(node.tagName);
      if (isBlockChild && parts.length) parts.push(preserveBreaks ? "\n" : " ");
      for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
      if (isBlockChild && parts.length) parts.push(preserveBreaks ? "\n" : " ");
    };
    walk(el);
    const raw = parts.join("");
    if (preserveBreaks) {
      return raw
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
    return raw.replace(/\s+/g, " ").trim();
  }

  function getBlockText(el) {
    const keepBreaks = isXSite() && !!el?.matches?.(X_SIBLING_SAFE_SELECTOR);
    return getVisibleElementText(el, keepBreaks);
  }

  function getCacheKey(text) {
    const s = currentSettings || {};
    return `${s.engine || "google"}:${s.targetLang || "zh-CN"}:${s.useGlossary ? 1 : 0}:${(s.customGlossary || "")}:${text}`;
  }

  function isNearViewport(el) {
    if (!el || typeof el.getBoundingClientRect !== "function") return true;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    return r.bottom >= -340 && r.top <= window.innerHeight + 420;
  }

  function shouldUseInlineBilingual(el, orig) {
    if (!el) return true;
    if (/^H[1-6]$/.test(el.tagName) || el.matches?.(ATOMIC_BLOCK_SELECTOR)) return false;
    try {
      const st = window.getComputedStyle(el);
      const isRowFlex = st.display.includes("flex") && !st.flexDirection.startsWith("column");
      const isInline = st.display === "inline" || st.display.startsWith("inline-") || st.whiteSpace === "nowrap";
      if (isRowFlex || isInline) return true;
      if (orig.length < 40 && el.parentElement) {
        const pst = window.getComputedStyle(el.parentElement);
        if (pst.display.includes("flex") && !pst.flexDirection.startsWith("column")) return true;
      }
    } catch {}
    if (
      orig.length < 28 &&
      (el.tagName === "BUTTON" ||
        el.tagName === "A" ||
        el.tagName === "LABEL" ||
        el.tagName === "SPAN" ||
        el.closest("button, nav, header, [role='button'], [role='tab'], [role='menuitem']"))
    ) {
      return true;
    }
    return false;
  }

  // 判断 X.com 原子容器是否适合采用「紧邻兄弟节点注入」（避开 -webkit-line-clamp 裁切 & React 子节点调和冲突）
  function shouldUseXSiblingMode(el) {
    if (!isXSite() || !el?.matches?.(X_SIBLING_SAFE_SELECTOR)) return false;
    const parent = el.parentElement;
    if (!parent) return false;
    try {
      const pst = window.getComputedStyle(parent);
      if (pst.display.includes("flex") && !pst.flexDirection.startsWith("column")) return false;
      if (pst.display === "inline" || pst.display.startsWith("inline-")) return false;
    } catch {}
    return true;
  }

  function removeBlockTranslation(el) {
    const existing = blockTransMap.get(el) || el.querySelector?.(":scope > .dp-bi-tag");
    if (existing) existing.remove();
    if (existing) {
      injectedBiEls.delete(existing);
      transOwnerMap.delete(existing);
    }
    blockTransMap.delete(el);
    translatedBlocks.delete(el);
    el?.classList?.remove?.("dp-unclamp");
    if (el?.dataset) delete el.dataset.dpOrig;
  }

  // 清理 X.com 虚拟滚动卸载原推文后遗留的孤儿兄弟译文节点
  function reapOrphanedTrans() {
    for (const el of translatedBlocks) {
      if (!el.isConnected) removeBlockTranslation(el);
    }
    for (const n of translatedNodes) {
      if (!n.isConnected) {
        if (n.nodeValue === rendered.get(n)) n.nodeValue = originalTextMap.get(n);
        originalTextMap.delete(n);
        translatedNodes.delete(n);
      }
    }
    for (const transEl of Array.from(injectedBiEls)) {
      if (!transEl.isConnected) {
        injectedBiEls.delete(transEl);
        continue;
      }
      const owner = transOwnerMap.get(transEl);
      if (owner && !owner.isConnected) {
        transEl.remove();
        injectedBiEls.delete(transEl);
        transOwnerMap.delete(transEl);
        translatedBlocks.delete(owner);
      }
    }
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
    if (
      root.nodeType !== Node.ELEMENT_NODE &&
      root.nodeType !== Node.DOCUMENT_NODE &&
      root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE
    ) {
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

  // X.com 专用极速优先扫描器：直接抓取推文、引用推、长文、简介、社区注释、卡片
  function collectXPriorityBlocks(root) {
    const blocks = [];
    if (!isXSite() || !root) return blocks;
    const scope = root.nodeType === Node.DOCUMENT_NODE ? root.body : root;
    if (!scope || typeof scope.querySelectorAll !== "function") return blocks;

    const candidates = [];
    if (scope.matches?.(X_PRIORITY_SELECTOR)) candidates.push(scope);
    else {
      // 若变动的节点落在某条推文内部（如点「显示更多」展开），往上回溯到推文容器
      const closestAtomic = scope.closest?.(X_PRIORITY_SELECTOR);
      if (closestAtomic) candidates.push(closestAtomic);
    }
    scope.querySelectorAll(X_PRIORITY_SELECTOR).forEach((el) => candidates.push(el));

    const seen = new Set();
    for (const el of candidates) {
      if (seen.has(el) || isSkippedElement(el) || isElementHidden(el)) continue;
      seen.add(el);

      // 避免 messageEntry 重复选中内部已有 tweetText 的外层
      if (el.getAttribute("data-testid") === "messageEntry" && el.querySelector('[data-testid="tweetText"]')) {
        continue;
      }
      if (el.getAttribute("data-testid") === "trend" && el.querySelector(X_SIBLING_SAFE_SELECTOR)) {
        continue;
      }

      const txt = getBlockText(el);
      if (!txt) { if (translatedBlocks.has(el)) removeBlockTranslation(el); continue; }

      // 兼容虚拟列表复用 & 点击「显示更多」展开全文：文本变化则立即失效重译
      if (translatedBlocks.has(el)) {
        const transEl = blockTransMap.get(el) || el.querySelector(":scope > .dp-bi-tag");
        if (el.dataset?.dpOrig === txt && (!transEl || transEl.isConnected)) continue;
        removeBlockTranslation(el);
      }

      blocks.push(el);
    }
    return blocks;
  }

  function hasNestedTextBlock(el) {
    const nested = el.querySelectorAll(NESTED_BLOCK_SELECTOR);
    if (nested.length > 40) return true;
    for (let i = 0; i < nested.length; i++) {
      const sub = nested[i];
      if (isSkippedElement(sub) || isElementHidden(sub)) continue;
      const t = getBlockText(sub);
      if (t && t.length >= 2) return true;
    }
    return false;
  }

  function collectBilingualBlocks(root, scanShadow = false) {
    const blocks = [];
    if (
      !root ||
      (root.nodeType !== Node.ELEMENT_NODE &&
        root.nodeType !== Node.DOCUMENT_NODE &&
        root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE)
    ) {
      return blocks;
    }
    const scope = root.nodeType === Node.DOCUMENT_NODE ? root.body : root;
    if (!scope) return blocks;

    if (scope.nodeType === Node.ELEMENT_NODE && scope.shadowRoot && !isSkippedElement(scope)) {
      ensureShadowSupport(scope.shadowRoot);
      blocks.push(...collectBilingualBlocks(scope.shadowRoot, true));
    }

    const xMode = isXSite();
    const picked = new Set();

    // X.com 先收割高优正文（推文、长文、简介、社区注释），确保首屏推文永远排第一批出字
    if (xMode) {
      const xFirst = collectXPriorityBlocks(scope);
      for (const el of xFirst) {
        picked.add(el);
        blocks.push(el);
      }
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

    for (const el of candidates) {
      if (picked.has(el) || isSkippedElement(el) || isElementHidden(el)) continue;

      const isAtomic = !!el.matches?.(ATOMIC_BLOCK_SELECTOR);
      const visibleTxt = getBlockText(el);
      if (!visibleTxt) { if (translatedBlocks.has(el)) removeBlockTranslation(el); continue; }

      if (translatedBlocks.has(el)) {
        const transEl = blockTransMap.get(el) || el.querySelector(":scope > .dp-bi-tag");
        if (el.dataset?.dpOrig === visibleTxt && (!transEl || transEl.isConnected)) continue;
        removeBlockTranslation(el);
      }

      let anc = el.parentElement;
      let inside = false;
      while (anc) {
        if (picked.has(anc) || translatedBlocks.has(anc)) {
          inside = true;
          break;
        }
        anc = anc.parentElement;
      }
      if (inside) continue;

      // 仅当内部真的存在含可见文本的子块时跳过外层（避免 Angular Material 按钮里的空 touch-target/ripple div 导致整个按钮被漏译）
      if (
        !isAtomic &&
        (el.tagName === "DIV" ||
          el.tagName === "LI" ||
          el.tagName === "TD" ||
          el.tagName === "A" ||
          el.tagName === "BUTTON") &&
        hasNestedTextBlock(el)
      ) {
        continue;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (!isAtomic && rect.width < 42 && rect.height > rect.width * 1.5) continue;

      picked.add(el);
      blocks.push(el);
    }

    // 兜底捕捞现代 SPA / Angular Material / Lit 自定义组件中不在 BLOCK_SELECTOR 内的独立 <span> / <mat-*> 可见文案
    if (!xMode) {
      const lang = currentSettings?.targetLang || "zh-CN";
      const orphanWalker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
        acceptNode(n) {
          if (n.nodeType === Node.ELEMENT_NODE) {
            if (picked.has(n) || isSkippedElement(n) || isElementHidden(n)) return NodeFilter.FILTER_REJECT;
            if (translatedBlocks.has(n)) {
              const transEl = blockTransMap.get(n) || n.querySelector?.(":scope > .dp-bi-tag");
              const curTxt = getBlockText(n);
              if (n.dataset?.dpOrig === curTxt && (!transEl || transEl.isConnected)) {
                return NodeFilter.FILTER_REJECT;
              }
            }
            return NodeFilter.FILTER_SKIP;
          }
          return n.nodeValue && n.nodeValue.trim().length >= 2 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
      });
      let tNode;
      while ((tNode = orphanWalker.nextNode())) {
        const p = tNode.parentElement;
        if (
          !p ||
          p.tagName === "BODY" ||
          p.tagName === "HTML" ||
          p.tagName === "OPTION" ||
          p.tagName === "OPTGROUP" ||
          p.tagName === "SELECT" ||
          p.tagName === "TITLE"
        ) {
          continue;
        }
        if (picked.has(p) || isSkippedElement(p) || isElementHidden(p)) continue;

        let anc = p.parentElement;
        let inside = false;
        while (anc) {
          if (picked.has(anc) || translatedBlocks.has(anc)) {
            inside = true;
            break;
          }
          anc = anc.parentElement;
        }
        if (inside || hasNestedTextBlock(p)) continue;

        const visibleTxt = getBlockText(p);
        if (!visibleTxt || !shouldTranslateText(visibleTxt, lang)) continue;

        if (translatedBlocks.has(p)) {
          const transEl = blockTransMap.get(p) || p.querySelector?.(":scope > .dp-bi-tag");
          if (p.dataset?.dpOrig === visibleTxt && (!transEl || transEl.isConnected)) continue;
          removeBlockTranslation(p);
        }

        const rect = p.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.width < 32 && rect.height > rect.width * 1.8) continue;

        picked.add(p);
        blocks.push(p);
      }
    }

    return blocks;
  }

  function collectPlaceholders(root) {
    const list = [];
    if (IS_X_SITE || !root || typeof root.querySelectorAll !== "function") return list;
    if (root.matches?.("input[placeholder],textarea[placeholder]") && !isElementHidden(root)) list.push(root);
    root.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
      if (!el.closest("#dualpage-ui-host") && !isElementHidden(el)) list.push(el);
    });
    root.querySelectorAll("*").forEach((el) => {
      if (el.shadowRoot && !isSkippedElement(el)) {
        ensureShadowSupport(el.shadowRoot);
        list.push(...collectPlaceholders(el.shadowRoot));
      }
    });
    return list;
  }

  function applyNode(node, trans) {
    if (!node?.isConnected || !node.parentElement) return;
    const orig = originalTextMap.has(node) ? originalTextMap.get(node) : node.nodeValue;
    if (!originalTextMap.has(node)) originalTextMap.set(node, orig);
    const t = (trans || "").trim();
    if (!t) return;
    if (t.toLowerCase() === orig.trim().toLowerCase()) {
      rendered.set(node, node.nodeValue);
      translatedNodes.add(node);
      return;
    }
    const lead = orig.match(/^\s*/)?.[0] || "";
    const trail = orig.match(/\s*$/)?.[0] || "";
    node.nodeValue = `${lead}${t}${trail}`;
    rendered.set(node, node.nodeValue);
    translatedNodes.add(node);
  }

  function applyBlock(el, trans) {
    if (!el?.isConnected) return;
    const orig = getBlockText(el);
    const t = (trans || "").trim();
    if (!t) return;
    if (t.toLowerCase() === orig.toLowerCase()) {
      el.dataset.dpOrig = orig;
      translatedBlocks.add(el);
      return;
    }

    const useXSibling = shouldUseXSiblingMode(el);
    if (useXSibling) {
      let box = blockTransMap.get(el);
      if (box && box.isConnected) {
        box.textContent = t;
      } else {
        box = document.createElement("div");
        box.className = "dp-bi-tag dp-bi-block dp-x-trans";
        box.setAttribute("translate", "no");
        box.setAttribute("dir", "auto");
        box.dataset.dpXTrans = "1";
        box.textContent = t;
        // 若样式表被极端站点拦截，仍通过轻量样式保底块级排版
        if (!pageSheetInjected) {
          box.style.display = "block";
          box.style.margin = "7px 0 4px";
          box.style.padding = "5px 0 5px 11px";
          box.style.borderLeft = "2.5px solid rgba(29,155,240,0.56)";
          box.style.whiteSpace = "pre-wrap";
        }
        el.insertAdjacentElement("afterend", box);
        injectedBiEls.add(box);
        blockTransMap.set(el, box);
        transOwnerMap.set(box, el);
      }
      el.dataset.dpOrig = orig;
      translatedBlocks.add(el);
      return;
    }

    const inline = shouldUseInlineBilingual(el, orig);
    if (!inline) {
      try {
        const st = window.getComputedStyle(el);
        const clamped =
          (st.webkitLineClamp && st.webkitLineClamp !== "none" && Number(st.webkitLineClamp) > 0) ||
          (st.display === "-webkit-box" && (st.overflow === "hidden" || st.overflowY === "hidden"));
        if (clamped) el.classList.add("dp-unclamp");
      } catch {}
    }
    const cls = inline ? "dp-bi-tag dp-bi-inline" : "dp-bi-tag dp-bi-block";
    const text = inline ? ` · ${t}` : t;
    const existing = blockTransMap.get(el) || el.querySelector(":scope > .dp-bi-tag");
    if (existing && existing.isConnected) {
      existing.className = cls;
      existing.textContent = text;
      blockTransMap.set(el, existing);
      transOwnerMap.set(existing, el);
    } else {
      const span = document.createElement("span");
      span.className = cls;
      span.setAttribute("translate", "no");
      span.setAttribute("dir", "auto");
      span.textContent = text;
      if (!pageSheetInjected && !inline) {
        span.style.display = "block";
        span.style.margin = "6px 0 3px";
        span.style.whiteSpace = "pre-wrap";
      }
      el.appendChild(span);
      injectedBiEls.add(span);
      blockTransMap.set(el, span);
      transOwnerMap.set(span, el);
    }
    el.dataset.dpOrig = orig;
    translatedBlocks.add(el);
  }

  function applyPlaceholder(el, trans) {
    if (!el?.isConnected) return;
    if (!originalPlaceholderMap.has(el)) originalPlaceholderMap.set(el, el.getAttribute("placeholder") || "");
    el.setAttribute("placeholder", (trans || "").trim());
    rendered.set(el, el.getAttribute("placeholder"));
    translatedPlaceholders.add(el);
  }

  function scheduleFlush(delay = 30) {
    if ((priorityBlocks.size || pendingNodes.size || pendingBlocks.size || pendingPlaceholders.size) && !flushTimer) {
      flushTimer = setTimeout(flushQueue, delay);
    }
  }

  function enqueueBlocks(blocks, checkVp = true, highPriority = false) {
    if (!isActive || !currentSettings) return;
    const lang = currentSettings.targetLang || "zh-CN";
    for (const el of blocks) {
      if (!el?.isConnected || translatedBlocks.has(el)) continue;
      if (isAlreadyTargetLangEl(el, lang)) {
        el.dataset.dpOrig = getBlockText(el);
        translatedBlocks.add(el);
        continue;
      }
      const txt = getBlockText(el);
      if (alreadySubmitted(el, txt) || !shouldTranslateText(txt, lang)) continue;

      const isXPriority = highPriority || (isXSite() && !!el.matches?.(X_PRIORITY_SELECTOR));
      if (checkVp && intersectionObserver && !isNearViewport(el)) {
        if (!observedElements.has(el)) {
          observedElements.add(el);
          intersectionObserver.observe(el);
        }
        continue;
      }
      const cached = pageCache.get(getCacheKey(txt));
      if (cached) applyBlock(el, cached);
      else if (isXPriority || (checkVp && el.getBoundingClientRect().top < innerHeight && el.getBoundingClientRect().bottom > 0)) priorityBlocks.add(el);
      else pendingBlocks.add(el);
    }
    scheduleFlush(highPriority ? 12 : 30);
  }

  function enqueueNodes(nodes, checkVp = true) {
    if (!isActive || !currentSettings) return;
    const lang = currentSettings.targetLang || "zh-CN";
    for (const n of nodes) {
      if (!n?.isConnected || alreadySubmitted(n, n.nodeValue.trim())) continue;
      if (translatedNodes.has(n)) {
        if (rendered.get(n) === n.nodeValue) continue;
        translatedNodes.delete(n);
        originalTextMap.delete(n);
      }
      if (!shouldTranslateText(n.nodeValue, lang)) continue;
      const p = n.parentElement;
      if (checkVp && p && intersectionObserver && !isNearViewport(p)) {
        if (!observedElements.has(p)) {
          observedElements.add(p);
          intersectionObserver.observe(p);
        }
        continue;
      }
      const cached = pageCache.get(getCacheKey(n.nodeValue.trim()));
      if (cached) applyNode(n, cached);
      else pendingNodes.add(n);
    }
    scheduleFlush();
  }

  function enqueuePlaceholders(inputs) {
    if (!isActive || !currentSettings || IS_X_SITE) return;
    const lang = currentSettings.targetLang || "zh-CN";
    for (const el of inputs) {
      if (!el?.isConnected) continue;
      if (translatedPlaceholders.has(el)) {
        if (rendered.get(el) === el.getAttribute("placeholder")) continue;
        translatedPlaceholders.delete(el);
        originalPlaceholderMap.delete(el);
      }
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
    if (!isActive || (!priorityBlocks.size && !pendingNodes.size && !pendingBlocks.size && !pendingPlaceholders.size)) {
      return;
    }
    const isFree = !currentSettings || currentSettings.engine === "google" || currentSettings.engine === "browser";
    const isPoll = currentSettings?.engine === "pollinations";
    const maxItems = !hasSentFirstBatch ? 10 : isFree ? 24 : isPoll ? 12 : 18;
    const maxChars = !hasSentFirstBatch ? 900 : isFree ? 1800 : isPoll ? 1200 : 1600;
    const maxChunkLen = Math.min(maxChars, isPoll ? 1000 : 1400);
    const maxConc = isPoll ? 2 : 4;

    while (
      inFlightBatches < maxConc &&
      (priorityBlocks.size || pendingNodes.size || pendingBlocks.size || pendingPlaceholders.size)
    ) {
      const unique = [];
      const nMap = new Map();
      const bMap = new Map();
      const pMap = new Map();
      const oversized = [];
      let chars = 0;
      const canAdd = (t) =>
        nMap.has(t) || bMap.has(t) || pMap.has(t) || (unique.length < maxItems && (unique.length === 0 || chars + t.length <= maxChars));
      const reg = (t) => {
        if (!nMap.has(t) && !bMap.has(t) && !pMap.has(t)) {
          unique.push(t);
          chars += t.length;
        }
      };

      // 优先清空 X.com 高优推文/长文队列
      for (const bucket of [priorityBlocks, pendingBlocks]) {
        for (const el of Array.from(bucket)) {
          bucket.delete(el);
          if (!el.isConnected || translatedBlocks.has(el)) continue;
          const t = getBlockText(el);
          if (!t || alreadySubmitted(el, t)) continue;
          const c = pageCache.get(getCacheKey(t));
          if (c) {
            applyBlock(el, c);
            continue;
          }
          if (t.length > maxChunkLen) {
            oversized.push({ orig: t, nodes: [], blocks: [el], placeholders: [] });
            if (oversized.length >= 2) break;
            continue;
          }
          if (!canAdd(t)) {
            bucket.add(el);
            break;
          }
          reg(t);
          if (!bMap.has(t)) bMap.set(t, []);
          bMap.get(t).push(el);
        }
      }

      for (const n of Array.from(pendingNodes)) {
        pendingNodes.delete(n);
        if (!n.isConnected || translatedNodes.has(n)) continue;
        const t = (n.nodeValue || "").trim();
        if (!t || alreadySubmitted(n, t)) continue;
        const c = pageCache.get(getCacheKey(t));
        if (c) {
          applyNode(n, c);
          continue;
        }
        if (t.length > maxChunkLen) {
          oversized.push({ orig: t, nodes: [n], blocks: [], placeholders: [] });
          if (oversized.length >= 2) break;
          continue;
        }
        if (!canAdd(t)) {
          pendingNodes.add(n);
          break;
        }
        reg(t);
        if (!nMap.has(t)) nMap.set(t, []);
        nMap.get(t).push(n);
      }

      for (const el of Array.from(pendingPlaceholders)) {
        pendingPlaceholders.delete(el);
        if (!el.isConnected || translatedPlaceholders.has(el)) continue;
        const t = (el.getAttribute("placeholder") || "").trim();
        if (!t || alreadySubmitted(el, t)) continue;
        const c = pageCache.get(getCacheKey(t));
        if (c) {
          applyPlaceholder(el, c);
          continue;
        }
        if (t.length > maxChunkLen) {
          oversized.push({ orig: t, nodes: [], blocks: [], placeholders: [el] });
          if (oversized.length >= 2) break;
          continue;
        }
        if (!canAdd(t)) {
          pendingPlaceholders.add(el);
          break;
        }
        reg(t);
        if (!pMap.has(t)) pMap.set(t, []);
        pMap.get(t).push(el);
      }

      if (!unique.length && !oversized.length) break;
      hasSentFirstBatch = true;
      if (unique.length) dispatchBatch(unique, nMap, bMap, pMap, 0);
      for (const item of oversized) {
        if (inFlightBatches < maxConc) dispatchOversizedItem(item, maxChunkLen);
        else {
          item.blocks.forEach(el => priorityBlocks.add(el));
          item.nodes.forEach(el => pendingNodes.add(el));
          item.placeholders.forEach(el => pendingPlaceholders.add(el));
        }
      }
    }
  }

  function applyTranslationTargets(orig, trans, nodes, blocks, placeholders) {
    if (typeof trans !== "string" || !trans.trim()) return;
    for (const el of [...(nodes || []), ...(blocks || []), ...(placeholders || [])]) {
      if (claimed.get(el) === orig) claimed.delete(el);
    }
    cachePut(getCacheKey(orig), trans);
    (nodes || []).forEach((n) => { if (n.nodeValue?.trim() === orig) applyNode(n, trans); });
    (blocks || []).forEach((b) => {
      if (!b?.isConnected) return;
      if (getBlockText(b) === orig) applyBlock(b, trans);
      else if (!translatedBlocks.has(b)) enqueueBlocks([b], true, false);
    });
    (placeholders || []).forEach((p) => { if (p.getAttribute("placeholder")?.trim() === orig) applyPlaceholder(p, trans); });
  }

  function scheduleBatchRetry(fn, attempt, batchGeneration) {
    const delay = RETRY_BASE_DELAY_MS * Math.pow(2, attempt) + Math.floor(Math.random() * 180);
    pendingRetryCount++;
    syncBusyState();
    const run = () => {
      retryTimers.delete(tid);
      if (!isActive || generation !== batchGeneration) return;
      if (inFlightBatches >= (currentSettings.engine === "pollinations" ? 2 : 4)) {
        tid = setTimeout(run, 150);
        retryTimers.add(tid);
        return;
      }
      pendingRetryCount = Math.max(0, pendingRetryCount - 1);
      fn();
    };
    let tid = setTimeout(run, delay);
    retryTimers.add(tid);
  }

  async function dispatchOversizedItem(item, maxChunkLen, attempt = 0) {
    const batchGeneration = generation;
    for (const el of [...item.nodes, ...item.blocks, ...item.placeholders]) claimed.set(el, item.orig);
    const chunks = splitOversizedText(item.orig, maxChunkLen);
    inFlightBatches++;
    syncBusyState();
    let succeeded = false;
    let errMsg = "";
    try {
      const translatedChunks = item.translatedChunks ||= new Array(chunks.length);
      for (let i = 0; i < chunks.length; i += 2) {
        if (!isActive || generation !== batchGeneration) return;
        const slice = chunks.slice(i, i + 2)
          .map((c,j) => ({...c,index:i+j})).filter(c => !translatedChunks[c.index]);
        if (!slice.length) continue;
        const resp = await DP.safeSendMessage({
          type: "TRANSLATE_BATCH",
          texts: slice.map((c) => c.text)
        });
        if (!resp || !isActive || generation !== batchGeneration || refreshRoute()) return;
        if (!resp.ok) {
          throw new Error(resp.error || "翻译失败");
        }
        const list = resp.translations || [];
        let missing = list.length !== slice.length;
        if (!missing) slice.forEach((c, j) => {
          if (validItem(resp, j, c.text)) translatedChunks[c.index] = list[j] + c.sep;
          else missing = true;
        });
        if (missing) throw new Error(resp.error || "分段未返回有效译文");
      }
      if (!isActive || generation !== batchGeneration) return;
      const joined = translatedChunks.join("");
      applyTranslationTargets(item.orig, joined, item.nodes, item.blocks, item.placeholders);
      succeeded = true;
    } catch (err) {
      errMsg = isNonRetryableError(err?.message) ? "请先检查配置与权限" : "分段翻译失败";
    } finally {
      if (generation !== batchGeneration) return;
      inFlightBatches = Math.max(0, inFlightBatches - 1);
      if (!succeeded && isActive && generation === batchGeneration) {
        if (!isNonRetryableError(errMsg) && attempt < MAX_RETRY_ATTEMPTS) {
          scheduleBatchRetry(() => dispatchOversizedItem(item, maxChunkLen, attempt + 1), attempt, batchGeneration);
        } else {
          recordFailedItem(item.orig, item.nodes, item.blocks, item.placeholders, errMsg);
          DP.ui?.toast?.(`超长段落翻译失败：${errMsg}`, true);
        }
      }
      syncBusyState();
      if (isActive && (priorityBlocks.size || pendingNodes.size || pendingBlocks.size || pendingPlaceholders.size)) {
        scheduleFlush(15);
      }
    }
  }

  function validItem(resp, i, source) {
    const value = resp?.translations?.[i];
    return typeof value === "string" && value.trim() &&
      resp.statuses?.[i] !== "failed" &&
      (value.trim() !== source.trim() || resp.statuses?.[i] === "unchanged");
  }

  async function dispatchBatch(unique, nMap, bMap, pMap, attempt = 0) {
    const batchGeneration = generation;
    for (const orig of unique) {
      for (const map of [nMap, bMap, pMap]) {
        for (const el of map.get(orig) || []) claimed.set(el, orig);
      }
    }
    inFlightBatches++;
    syncBusyState();
    const unresolved = new Set(unique);
    let error = "页面通信异常";
    let exhausted = false;
    try {
      const resp = await DP.safeSendMessage({ type: "TRANSLATE_BATCH", texts: unique });
      if (!isActive || generation !== batchGeneration || refreshRoute()) return;
      if (!resp || resp.translations?.length !== unique.length) return;
      if (!resp.ok && !resp.statuses?.every(status => status === "failed")) return;
      error = resp.error || "未返回有效译文";
      // The background has already tried all eligible providers for these items.
      exhausted = Array.isArray(resp.statuses) && currentSettings.engine === "google";
      unique.forEach((orig, i) => {
        if (!validItem(resp, i, orig)) return;
        applyTranslationTargets(orig, resp.translations[i], nMap.get(orig), bMap.get(orig), pMap.get(orig));
        unresolved.delete(orig);
      });
    } catch {
      // Retry only outstanding messages. Never surface raw provider errors.
    } finally {
      if (generation !== batchGeneration) return;
      inFlightBatches = Math.max(0, inFlightBatches - 1);
      if (unresolved.size && isActive) {
        if (!exhausted && !isNonRetryableError(error) && attempt < MAX_RETRY_ATTEMPTS) {
          scheduleBatchRetry(() => dispatchBatch([...unresolved], nMap, bMap, pMap, attempt + 1), attempt, batchGeneration);
        } else {
          for (const orig of unresolved) recordFailedItem(orig, nMap.get(orig), bMap.get(orig), pMap.get(orig), error);
          if (failedEntries.size) DP.ui?.toast?.("部分翻译失败，可点击悬浮球重试", true);
        }
      }
      syncBusyState();
      if (isActive) scheduleFlush(15);
    }
  }

  function retryFailed() {
    if (!isActive) return 0;
    pruneDisconnectedFailed();
    exhaustedClaims = new WeakMap();
    const list = Array.from(failedEntries.values());
    if (!list.length) {
      lastFailureError = "";
      syncBusyState();
      return 0;
    }
    failedEntries.clear();
    lastFailureError = "";
    let count = 0;
    for (const entry of list) {
      for (const el of [...entry.nodes, ...entry.blocks, ...entry.placeholders]) {
        if (claimed.get(el) === entry.orig) claimed.delete(el);
      }
      for (const b of entry.blocks) {
        if (b?.isConnected && !translatedBlocks.has(b)) {
          priorityBlocks.add(b);
          count++;
        }
      }
      for (const n of entry.nodes) {
        if (n?.isConnected && !translatedNodes.has(n)) {
          pendingNodes.add(n);
          count++;
        }
      }
      for (const p of entry.placeholders) {
        if (p?.isConnected && !translatedPlaceholders.has(p)) {
          pendingPlaceholders.add(p);
          count++;
        }
      }
    }
    syncBusyState();
    if (count > 0) scheduleFlush(10);
    return count;
  }

  // 全站视口巡检：捕捞懒加载、滚动渐显（opacity:0 -> 1）、虚拟滚动、水合延迟渲染与 SPA 路由切换
  function refreshRoute() {
    if (!isActive || !document.body || lastHref === location.href) return false;
    lastHref = location.href;
    // Invalidate pending work without replacing DOM that the SPA retained.
    generation++;
    inFlightBatches = 0;
    clearRetryState();
    claimed = new WeakMap();
    exhaustedClaims = new WeakMap();
    hasSentFirstBatch = false;
    rescan();
    syncBusyState();
    return true;
  }

  function sweepViewport() {
    if (!isActive || !document.body) return;
    reapOrphanedTrans();

    if (refreshRoute()) return;

    const isBi = currentSettings?.displayMode === "bilingual";
    if (isXSite()) {
      const xBlocks = collectXPriorityBlocks(document.body).filter((el) => isNearViewport(el));
      if (isBi) {
        if (xBlocks.length) enqueueBlocks(xBlocks, false, true);
      } else {
        const nodes = [];
        for (const el of xBlocks) nodes.push(...collectTextNodes(el));
        if (nodes.length) enqueueNodes(nodes, false);
      }
      return;
    }

    if (isBi) {
      const visibleBlocks = collectBilingualBlocks(document.body, false).filter((el) => isNearViewport(el));
      if (visibleBlocks.length) enqueueBlocks(visibleBlocks, false, true);
    } else {
      const visibleNodes = collectTextNodes(document.body).filter(
        (n) => n.parentElement && isNearViewport(n.parentElement)
      );
      if (visibleNodes.length) enqueueNodes(visibleNodes, false);
    }
  }

  function watchTextChanges() {
    return true;
  }

  function flushMutationQueue() {
    mutTimer = null;
    if (!isActive || !mutQueue.size) return;
    refreshRoute();
    const isBi = currentSettings?.displayMode === "bilingual";
    const fn = [];
    const fb = [];
    const fx = [];
    const fi = [];
    const changedBlocks = new Set();

    for (const node of mutQueue) {
      const parent = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      if (!parent?.isConnected || isSkippedElement(parent)) continue;
      if (isBi) {
        const owner = parent.closest("[data-dp-orig]") || parent.closest(BLOCK_SELECTOR);
        if (owner && owner !== node) changedBlocks.add(owner);
      }
      if (!node?.isConnected) continue;
      if (node.nodeType === Node.ELEMENT_NODE && !isSkippedElement(node)) {
        if (isBi) {
          if (isXSite()) {
            const atomic = node.matches?.(X_PRIORITY_SELECTOR) ? node : node.closest?.(X_PRIORITY_SELECTOR);
            if (atomic) fx.push(...collectXPriorityBlocks(atomic));
          }
          fb.push(...collectBilingualBlocks(node, !isXSite()));
        } else {
          fn.push(...collectTextNodes(node));
        }
        fi.push(...collectPlaceholders(node));
      } else if (node.nodeType === Node.TEXT_NODE) {
        if (isBi && isXSite()) {
          // 双语模式下 X.com 推文内部文本变化（如点「显示更多」）也要回溯重译！
          const atomic = node.parentElement?.closest?.(X_PRIORITY_SELECTOR);
          if (atomic) fx.push(...collectXPriorityBlocks(atomic));
        } else if (isBi) {
          const parent = node.parentElement;
          if (!parent || isSkippedElement(parent)) continue;
          const block = parent.closest(BLOCK_SELECTOR);
          if (block) changedBlocks.add(block);
        } else {
          fn.push(...collectTextNodes(node));
        }
      }
    }
    for (const block of changedBlocks) {
      fb.push(...collectBilingualBlocks(block, false));
    }
    mutQueue.clear();
    if (fx.length) enqueueBlocks(fx, true, true);
    if (fb.length) enqueueBlocks(fb, true, false);
    if (fn.length) enqueueNodes(fn, true);
    if (fi.length) enqueuePlaceholders(fi);
  }

  function startObservers() {
    if (!intersectionObserver) {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          if (!isActive) return;
          const isBi = currentSettings?.displayMode === "bilingual";
          const vn = [];
          const vb = [];
          let needDelayedRecheck = false;
          for (const e of entries) {
            if (e.isIntersecting) {
              intersectionObserver.unobserve(e.target);
              observedElements.delete(e.target);
              if (isElementHidden(e.target)) {
                needDelayedRecheck = true;
                continue;
              }
              if (isBi) vb.push(...collectBilingualBlocks(e.target, false));
              else vn.push(...collectTextNodes(e.target));
            }
          }
          if (vb.length) enqueueBlocks(vb, false, true);
          if (vn.length) enqueueNodes(vn, false);
          if (needDelayedRecheck) scheduleViewportSweep(420);
        },
        { rootMargin: "700px 0px" }
      );
    }

    if (!mutationObserver && document.body) {
      mutationObserver = new MutationObserver((muts) => {
        if (!isActive) return;
        xDirty = true;
        for (const m of muts) {
          if (m.target.closest?.("head, #dualpage-ui-host, .dp-bi-tag")) continue;
          if (m.type === "childList") {
            if (m.removedNodes.length && m.target.closest?.("[data-dp-orig]")) mutQueue.add(m.target);
            for (const added of m.addedNodes) {
              if (
                added.nodeType === Node.ELEMENT_NODE &&
                added.id !== "dualpage-ui-host" &&
                !added.classList?.contains("dp-bi-tag")
              ) {
                mutQueue.add(added);
              } else if (added.nodeType === Node.TEXT_NODE) {
                mutQueue.add(added);
              }
            }
          } else if (m.type === "characterData" && m.target) {
            mutQueue.add(m.target);
          } else if (m.type === "attributes" && m.target?.nodeType === Node.ELEMENT_NODE) {
            const el = m.target;
            if (m.attributeName === "placeholder" && el.matches("input,textarea")) enqueuePlaceholders([el]);
            if (
              el.id !== "dualpage-ui-host" &&
              !el.classList?.contains("dp-bi-tag") &&
              !translatedBlocks.has(el) &&
              isNearViewport(el)
            ) {
              scheduleViewportSweep(260);
            }
          }
        }
        if (mutQueue.size && !mutTimer) {
          mutTimer = setTimeout(flushMutationQueue, 65);
        }
      });
      mutationObserver.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: watchTextChanges(),
        attributes: true,
        attributeFilter: ["class", "style", "hidden", "aria-hidden", "lang", "data-testid", "placeholder"]
      });
    }

    if (!popstateHandler) {
      popstateHandler = () => {
        if (!isActive) return;
        if (!refreshRoute()) setTimeout(rescan, 240);
      };
      window.addEventListener("popstate", popstateHandler);
      window.addEventListener("hashchange", popstateHandler);
    }

    if (!spaClickHandler && document.body) {
      spaClickHandler = (e) => {
        if (!isActive) return;
        if (e.target && typeof e.target.closest === "function" && e.target.closest("#dualpage-ui-host")) return;
        clearTimeout(spaClickTimer);
        spaClickTimer = setTimeout(() => {
          if (isActive) rescan();
        }, 360);
      };
      document.addEventListener("click", spaClickHandler, { passive: true, capture: true });
    }

    if (!scrollHandler) {
      scrollHandler = () => {
        if (!isActive) return;
        xDirty = true;
        clearTimeout(scrollSweepTimer);
        scrollSweepTimer = setTimeout(sweepViewport, 150);
        clearTimeout(scrollSettleTimer);
        scrollSettleTimer = setTimeout(sweepViewport, 560);
      };
      window.addEventListener("scroll", scrollHandler, { passive: true, capture: true });
      window.addEventListener("resize", scrollHandler, { passive: true });
    }

    if (!xSweepInterval) {
      xSweepInterval = setInterval(() => {
        if (document.hidden) return; // 后台标签页不巡检
        if (!IS_X_SITE) {
          if (window.location.href !== lastHref) sweepViewport();
          return;
        }
        if (!xDirty && ++xIdleTicks < 4) return; // 静止时每 ~3.6s 兜底一次
        xDirty = false;
        xIdleTicks = 0;
        sweepViewport();
      }, 900);
    }
  }

  function stopObservers() {
    mutationObserver?.disconnect();
    mutationObserver = null;
    intersectionObserver?.disconnect();
    intersectionObserver = null;
    clearTimeout(mutTimer);
    mutTimer = null;
    clearTimeout(scrollSweepTimer);
    scrollSweepTimer = null;
    clearTimeout(scrollSettleTimer);
    scrollSettleTimer = null;
    clearTimeout(attrSweepTimer);
    attrSweepTimer = null;
    clearTimeout(fadeRecheckTimer);
    fadeRecheckTimer = null;
    clearTimeout(spaClickTimer);
    spaClickTimer = null;
    if (xSweepInterval) {
      clearInterval(xSweepInterval);
      xSweepInterval = null;
    }
    if (scrollHandler) {
      window.removeEventListener("scroll", scrollHandler, true);
      window.removeEventListener("resize", scrollHandler);
      scrollHandler = null;
    }
    if (popstateHandler) {
      window.removeEventListener("popstate", popstateHandler);
      window.removeEventListener("hashchange", popstateHandler);
      popstateHandler = null;
    }
    if (spaClickHandler) {
      document.removeEventListener("click", spaClickHandler, { capture: true });
      spaClickHandler = null;
    }
    mutQueue.clear();
    observedElements = new WeakSet();
    observedShadowRoots = new WeakSet();
    fadeCheckedEls = new WeakSet();
  }

  function restore() {
    generation++;
    isActive = false;
    stopObservers();
    clearRetryState();
    priorityBlocks.clear();
    pendingNodes.clear();
    pendingBlocks.clear();
    pendingPlaceholders.clear();
    clearTimeout(flushTimer);
    flushTimer = null;
    for (const n of translatedNodes) {
      if (n.nodeValue === rendered.get(n) && originalTextMap.has(n)) n.nodeValue = originalTextMap.get(n);
    }
    translatedNodes.clear();
    for (const el of translatedBlocks) {
      el?.classList?.remove?.("dp-unclamp");
      if (el?.dataset) delete el.dataset.dpOrig;
      blockTransMap.delete(el);
    }
    translatedBlocks.clear();
    for (const el of translatedPlaceholders) {
      if (el.isConnected && rendered.get(el) === el.getAttribute("placeholder") && originalPlaceholderMap.has(el)) {
        el.setAttribute("placeholder", originalPlaceholderMap.get(el));
      }
    }
    translatedPlaceholders.clear();
    originalTextMap = new WeakMap();
    originalPlaceholderMap = new WeakMap();
    rendered = new WeakMap();
    claimed = new WeakMap();
    exhaustedClaims = new WeakMap();
    for (const el of injectedBiEls) {
      el.remove();
      transOwnerMap.delete(el);
    }
    injectedBiEls.clear();
    inFlightBatches = 0;
    syncBusyState();
  }

  function rescan() {
    if (!isActive || !document.body) return;
    reapOrphanedTrans();
    if (currentSettings?.displayMode === "bilingual") {
      enqueueBlocks(collectBilingualBlocks(document.body, true), true, false);
    } else {
      enqueueNodes(collectTextNodes(document.body), true);
    }
    enqueuePlaceholders(collectPlaceholders(document.body));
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
    else clearRetryState();
    pageCache.clear();
    generation++;
    isActive = true;
    hasSentFirstBatch = false;
    lastHref = window.location.href;
    DP.ui?.updatePill?.();
    startObservers();
    rescan();
  }

  async function toggle() {
    if (isActive) {
      restore();
      DP.ui?.toast?.("已恢复页面原文");
    } else {
      await start();
      DP.ui?.toast?.(isXSite() ? "已开启 X 强力双语模式 · Alt+T 切换" : "已开启实时双语翻译 · Alt+T 切换");
    }
  }

  DP.translator = {
    start,
    restore,
    toggle,
    rescan,
    retryFailed,
    isXSite,
    shouldTranslateText,
    splitOversizedText,
    getState: () => {
      pruneDisconnectedFailed();
      return {
        isActive,
        inFlightBatches,
        pendingRetryCount,
        failedCount: failedEntries.size,
        lastFailureError,
        settings: currentSettings
      };
    },
    setSettings: (s) => {
      currentSettings = s;
    }
  };
})();
