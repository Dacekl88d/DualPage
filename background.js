// DualPage v3.0 — 精简高速多引擎后台服务（跨页持久化缓存 + 三级免 Key 兜底 + 术语优先）
importScripts("shared/config.js");

const { DEFAULT_SETTINGS, BUILTIN_GLOSSARY } = self.DUALPAGE_CONFIG;

let cachedSettings = null;
const MAX_CACHE_SIZE = 5000;
const globalCache = new Map();
let cacheLoaded = false;
let cacheSaveTimer = null;

async function ensureCacheLoaded() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    const res = await chrome.storage.local.get("dpCacheV3").catch(() => ({}));
    if (Array.isArray(res?.dpCacheV3)) {
      for (const [k, v] of res.dpCacheV3) globalCache.set(k, v);
    }
  } catch {
    // 忽略存储不可用
  }
}

function setGlobalCache(key, val) {
  if (globalCache.has(key)) globalCache.delete(key);
  globalCache.set(key, val);
  if (globalCache.size > MAX_CACHE_SIZE) {
    globalCache.delete(globalCache.keys().next().value);
  }
  clearTimeout(cacheSaveTimer);
  cacheSaveTimer = setTimeout(() => {
    try {
      const entries = Array.from(globalCache.entries()).slice(-3000);
      chrome.storage.local.set({ dpCacheV3: entries });
    } catch {
      // 忽略写入异常
    }
  }, 1500);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get("settings");
  if (!existing.settings) {
    await chrome.storage.sync.set({ settings: DEFAULT_SETTINGS });
  }
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "dp-toggle-page",
      title: "DualPage：翻译 / 还原当前网页",
      contexts: ["page"]
    });
    chrome.contextMenus.create({
      id: "dp-translate-selection",
      title: "DualPage：翻译选中文字",
      contexts: ["selection"]
    });
  });
});

async function sendTabMsgWithInject(tabId, msg) {
  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    try {
      await chrome.scripting.insertCSS({ target: { tabId }, files: ["content.css"] });
    } catch {
      // content/dom-translator.js 内置样式兜底，insertCSS 被拦截不阻断翻译
    }
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content/dom-translator.js", "content/floating-ui.js", "content/main.js"]
    });
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 80));
      try {
        return await chrome.tabs.sendMessage(tabId, msg);
      } catch (e) {
        if (i === 3) throw e;
      }
    }
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id || !/^https?:\/\//i.test(tab.url || "")) return;
  if (info.menuItemId === "dp-toggle-page") {
    sendTabMsgWithInject(tab.id, { type: "TOGGLE_TRANSLATE" }).catch(() => {});
  } else if (info.menuItemId === "dp-translate-selection" && info.selectionText) {
    sendTabMsgWithInject(tab.id, {
      type: "TRANSLATE_SELECTION_FROM_MENU",
      text: info.selectionText
    }).catch(() => {});
  }
});

async function getSettings() {
  if (cachedSettings) return cachedSettings;
  const res = await chrome.storage.sync.get("settings");
  const saved = res.settings || {};
  const mergedProfiles = {};
  for (const k of Object.keys(DEFAULT_SETTINGS.aiProfiles)) {
    mergedProfiles[k] = { ...DEFAULT_SETTINGS.aiProfiles[k], ...(saved.aiProfiles?.[k] || {}) };
  }
  cachedSettings = {
    ...DEFAULT_SETTINGS,
    ...saved,
    engine: saved.engine === "edge" ? "google" : saved.engine || DEFAULT_SETTINGS.engine,
    ai: { ...DEFAULT_SETTINGS.ai, ...(saved.ai || {}) },
    aiProfiles: mergedProfiles
  };
  return cachedSettings;
}

function getActiveAiConfig(settings) {
  const eng = settings.engine;
  if (settings.aiProfiles && Object.prototype.hasOwnProperty.call(settings.aiProfiles, eng)) {
    return settings.aiProfiles[eng];
  }
  return settings.ai || DEFAULT_SETTINGS.ai;
}

function buildMergedGlossary(settings) {
  const merged = settings.useGlossary ? { ...BUILTIN_GLOSSARY } : {};
  const raw = (settings.customGlossary || "").trim();
  if (raw) {
    for (const line of raw.split(/\r?\n/)) {
      const idx = line.indexOf("=");
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k && v) merged[k] = v;
      }
    }
  }
  return merged;
}

// 1. Google 免费网页翻译（POST 表单防长句 414 截断）
async function translateWithGoogle(texts, targetLang) {
  const sep = "\n⟪DP9X⟫\n";
  const joined = texts.join(sep);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t`;
  const resp = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams({ q: joined }).toString()
    },
    6500
  );
  if (!resp.ok) throw new Error(`Google 翻译失败 (${resp.status})`);
  const data = await resp.json();
  const full = (data[0] || []).map((s) => s[0] || "").join("");
  const parts = full.split(/\s*⟪DP9X⟫\s*/);
  if (parts.length === texts.length) return parts;

  // 并发逐条兜底
  const results = new Array(texts.length);
  for (let i = 0; i < texts.length; i += 5) {
    const slice = texts.slice(i, i + 5);
    const chunk = await Promise.all(
      slice.map(async (t) => {
        const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t`;
        const r = await fetchWithTimeout(
          u,
          {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
            body: new URLSearchParams({ q: t }).toString()
          },
          4500
        );
        if (!r.ok) throw new Error(`Google 翻译失败 (${r.status})`);
        const d = await r.json();
        return (d[0] || []).map((s) => s[0] || "").join("") || t;
      })
    );
    chunk.forEach((v, j) => (results[i + j] = v));
  }
  return results;
}

// 1B. Chrome 扩展专用 Google 备用节点（clients5，主节点受限时自动接管）
async function translateWithGoogleClient5(texts, targetLang) {
  const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=${encodeURIComponent(targetLang)}`;
  const body = texts.map((t) => `q=${encodeURIComponent(t)}`).join("&");
  const resp = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body
    },
    6500
  );
  if (!resp.ok) throw new Error(`Google 备用节点失败 (${resp.status})`);
  const data = await resp.json();
  if (Array.isArray(data) && data.length === texts.length) {
    return data.map((item, i) => (Array.isArray(item) ? item[0] : typeof item === "string" ? item : texts[i]));
  }
  if (texts.length === 1 && Array.isArray(data) && typeof data[0] === "string") {
    return [data[0]];
  }
  throw new Error("Google 备用节点返回异常");
}

// 2. 浏览器原生本地离线翻译（Chrome 138+ Translator API）
const browserTranslatorCache = new Map();
function detectSimpleSourceLang(sample, target) {
  if (/[\u0400-\u04FF]/.test(sample)) return "ru";
  if (/[\u3040-\u30FF]/.test(sample)) return "ja";
  if (/[\uAC00-\uD7AF]/.test(sample)) return "ko";
  if (/[\u4E00-\u9FFF]/.test(sample)) return "zh";
  return target.startsWith("en") ? "zh" : "en";
}

async function translateWithBrowserLocal(texts, targetLang) {
  const Api = (typeof self !== "undefined" && (self.Translator || self.ai?.translator)) || null;
  if (!Api || typeof Api.create !== "function") {
    throw new Error("当前浏览器暂不支持内置离线翻译（需 Chrome 138+），建议切换 Google 网页");
  }
  const target = targetLang === "zh-CN" ? "zh" : targetLang === "zh-TW" ? "zh-Hant" : targetLang;
  const source = detectSimpleSourceLang(texts.join(" "), target);
  if (source === target) return texts.slice();
  const key = `${source}->${target}`;
  let tr = browserTranslatorCache.get(key);
  if (!tr) {
    tr = await Api.create({ sourceLanguage: source, targetLanguage: target });
    browserTranslatorCache.set(key, tr);
  }
  const out = [];
  for (const t of texts) out.push(await tr.translate(t));
  return out;
}

// 3. AI 翻译工具函数
function buildAiPrompt(targetLang, glossaryMap) {
  const langName = targetLang === "zh-CN" ? "简体中文" : targetLang === "en" ? "English" : targetLang;
  const entries = Object.entries(glossaryMap).slice(0, 28);
  const gloss = entries.length ? `\n术语对照（优先采用）：${entries.map(([k, v]) => `${k}=>${v}`).join("；")}。` : "";
  return `你是资深母语本地化翻译专家。请将输入的 JSON 字符串数组逐项翻译为自然、地道的${langName}。${gloss}
要求：
1. 拒绝生硬直译与翻译腔，结合上下文意译；
2. 按钮与导航短词保持精炼，专有名词、型号与数字保持准确；
3. 仅返回合法的 JSON 字符串数组，长度与输入完全一致，不输出任何额外说明或 Markdown 代码块。`;
}

function parseJsonArrayOutput(rawText, fallbackTexts) {
  const cleaned = (rawText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const tryArr = (s) => {
    const p = JSON.parse(s);
    if (Array.isArray(p) && p.length === fallbackTexts.length) {
      return p.map((v, i) => (typeof v === "string" ? v : fallbackTexts[i]));
    }
    return null;
  };
  try {
    const direct = tryArr(cleaned);
    if (direct) return direct;
  } catch {}
  const s = cleaned.indexOf("[");
  const e = cleaned.lastIndexOf("]");
  if (s !== -1 && e > s) {
    try {
      const sub = tryArr(cleaned.slice(s, e + 1));
      if (sub) return sub;
    } catch {}
  }
  if (fallbackTexts.length === 1 && cleaned.length > 0) {
    return [cleaned.replace(/^["']|["']$/g, "")];
  }
  throw new Error("AI 返回格式无法解析");
}

function resolveChatCompletionsUrl(rawBaseUrl) {
  let clean = (rawBaseUrl || "").trim().replace(/\/+$/, "");
  if (!clean) return "https://api.deepseek.com/v1/chat/completions";
  if (/\/chat\/completions$/i.test(clean)) return clean;
  if (/\/v\d+$/i.test(clean) || /\/api\/paas\/v4$/i.test(clean)) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

function formatApiError(label, status, bodyText) {
  if (status === 401 || status === 403) return `${label} 鉴权失败 (${status})，请检查 API Key`;
  if (status === 429) return `${label} 触发限流 (429)，请稍后重试`;
  return `${label} 错误 (${status}): ${(bodyText || "").slice(0, 100)}`;
}

async function translateWithPollinations(texts, settings, glossaryMap) {
  const resp = await fetchWithTimeout(
    "https://text.pollinations.ai/openai/v1/chat/completions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai",
        temperature: 0.1,
        messages: [
          { role: "system", content: buildAiPrompt(settings.targetLang, glossaryMap) },
          { role: "user", content: JSON.stringify(texts) }
        ]
      })
    },
    18000
  );
  if (!resp.ok) throw new Error(`Pollinations AI 繁忙 (${resp.status})`);
  const data = await resp.json();
  return parseJsonArrayOutput(data?.choices?.[0]?.message?.content || "", texts);
}

async function translateWithOpenAICompat(texts, settings, glossaryMap) {
  const { apiKey, baseUrl, model } = getActiveAiConfig(settings);
  if (!apiKey) throw new Error("请先在配置页填写 API Key");
  const resp = await fetchWithTimeout(
    resolveChatCompletionsUrl(baseUrl),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model || "deepseek-chat",
        temperature: 0.1,
        messages: [
          { role: "system", content: buildAiPrompt(settings.targetLang, glossaryMap) },
          { role: "user", content: JSON.stringify(texts) }
        ]
      })
    },
    24000
  );
  if (!resp.ok) throw new Error(formatApiError("AI 接口", resp.status, await resp.text()));
  const data = await resp.json();
  return parseJsonArrayOutput(data?.choices?.[0]?.message?.content || "", texts);
}

async function translateWithGemini(texts, settings, glossaryMap) {
  const { apiKey, model } = getActiveAiConfig(settings);
  if (!apiKey) throw new Error("请先填写 Gemini API Key");
  const modelName = model || "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildAiPrompt(settings.targetLang, glossaryMap) }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(texts) }] }],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" }
      })
    },
    24000
  );
  if (!resp.ok) throw new Error(formatApiError("Gemini API", resp.status, await resp.text()));
  const data = await resp.json();
  return parseJsonArrayOutput(data?.candidates?.[0]?.content?.parts?.[0]?.text || "", texts);
}

function makeCacheKey(settings, text) {
  const customLen = (settings.customGlossary || "").length;
  return `${settings.engine}:${settings.targetLang}:${settings.useGlossary ? 1 : 0}:${customLen}:${text}`;
}

async function handleTranslateBatch(texts, options = {}) {
  const { bypassCache = false, bypassGlossary = false, noFallback = false } = options;
  await ensureCacheLoaded();
  const settings = await getSettings();
  const glossaryMap = bypassGlossary ? {} : buildMergedGlossary(settings);

  const results = new Array(texts.length);
  const pendingIdx = [];
  const pendingTexts = [];

  texts.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!bypassGlossary && glossaryMap[trimmed]) {
      results[idx] = raw.replace(trimmed, glossaryMap[trimmed]);
      return;
    }
    const ck = makeCacheKey(settings, trimmed);
    if (!bypassCache && globalCache.has(ck)) {
      results[idx] = globalCache.get(ck);
      return;
    }
    pendingIdx.push(idx);
    pendingTexts.push(raw);
  });

  if (pendingTexts.length === 0) return { translations: results, engineUsed: "cache" };

  let translated = null;
  let engineUsed = settings.engine;

  try {
    if (settings.engine === "pollinations") {
      try {
        translated = await translateWithPollinations(pendingTexts, settings, glossaryMap);
      } catch (err) {
        if (noFallback) throw err;
        engineUsed = "google-fallback";
        translated = await translateWithGoogle(pendingTexts, settings.targetLang);
      }
    } else if (settings.engine === "browser") {
      try {
        translated = await translateWithBrowserLocal(pendingTexts, settings.targetLang);
      } catch (err) {
        if (noFallback) throw err;
        engineUsed = "google-fallback";
        translated = await translateWithGoogle(pendingTexts, settings.targetLang);
      }
    } else if (settings.engine === "google") {
      try {
        translated = await translateWithGoogle(pendingTexts, settings.targetLang);
      } catch (err) {
        if (noFallback) throw err;
        try {
          engineUsed = "google-c5-fallback";
          translated = await translateWithGoogleClient5(pendingTexts, settings.targetLang);
        } catch {
          try {
            engineUsed = "browser-fallback";
            translated = await translateWithBrowserLocal(pendingTexts, settings.targetLang);
          } catch {
            engineUsed = "pollinations-fallback";
            translated = await translateWithPollinations(pendingTexts, settings, glossaryMap);
          }
        }
      }
    } else if (settings.engine === "gemini") {
      translated = await translateWithGemini(pendingTexts, settings, glossaryMap);
    } else {
      translated = await translateWithOpenAICompat(pendingTexts, settings, glossaryMap);
    }
  } catch (err) {
    if (err?.name === "AbortError") throw new Error("请求超时，请检查网络连接");
    throw err;
  }

  pendingIdx.forEach((origIdx, i) => {
    const val = translated[i] ?? pendingTexts[i];
    results[origIdx] = val;
    if (!bypassCache) setGlobalCache(makeCacheKey(settings, pendingTexts[i].trim()), val);
  });

  return { translations: results, engineUsed };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "TRANSLATE_BATCH") {
    handleTranslateBatch(message.texts || [])
      .then((res) => sendResponse({ ok: true, ...res }))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (message.type === "WARMUP") {
    ensureCacheLoaded().catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "TEST_ENGINE") {
    const start = Date.now();
    handleTranslateBatch(["Hello, DualPage is ready."], {
      bypassCache: true,
      bypassGlossary: true,
      noFallback: true
    })
      .then((res) =>
        sendResponse({
          ok: true,
          sample: res.translations?.[0] || "",
          latencyMs: Date.now() - start,
          engineUsed: res.engineUsed
        })
      )
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (message.type === "GET_SETTINGS") {
    getSettings()
      .then((settings) => sendResponse({ ok: true, settings }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === "SAVE_SETTINGS") {
    getSettings()
      .then(async (current) => {
        const nextProfiles = { ...current.aiProfiles };
        if (message.settings?.aiProfiles) {
          for (const [k, v] of Object.entries(message.settings.aiProfiles)) {
            nextProfiles[k] = { ...(nextProfiles[k] || {}), ...(v || {}) };
          }
        }
        const merged = {
          ...current,
          ...message.settings,
          ai: { ...current.ai, ...(message.settings?.ai || {}) },
          aiProfiles: nextProfiles
        };
        const eng = merged.engine;
        if (message.settings?.ai && nextProfiles[eng]) {
          merged.aiProfiles[eng] = { ...nextProfiles[eng], ...message.settings.ai };
        }
        cachedSettings = merged;
        await chrome.storage.sync.set({ settings: merged });
        sendResponse({ ok: true, settings: merged });
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});
