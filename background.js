// DualPage v3.2 — 精简高速多引擎后台服务（跨页持久化缓存 + 五级免 Key 智能熔断兜底 + 术语优先）
importScripts("shared/config.js");

const {
  DEFAULT_SETTINGS,
  BUILTIN_GLOSSARY,
  normalizeEngine,
  validateBaseUrl,
  sanitizeSettingsPatch,
  parseGlossaryLines
} = self.DUALPAGE_CONFIG;

let cachedSettings = null;
const MAX_CACHE_SIZE = 3000;
const MAX_PERSIST_KEY_LEN = 450;
const MAX_PERSIST_VAL_LEN = 1200;
const globalCache = new Map();
let cacheLoaded = false;
let cacheSaveTimer = null;

// ================= 强力按标签页网页视频嗅探器（只读监听 + chrome.storage.session 抗休眠） =================
const MAX_VIDEOS_PER_TAB = 30;
const tabMediaMap = new Map(); // tabId -> Map<normKey, VideoItem>
// Never associate a tab-less worker request with every tab on its origin.
let mediaReady;
function ensureMediaSessionLoaded() {
  return mediaReady ||= loadMediaSession();
}
async function loadMediaSession() {
  try {
    const res = await chrome.storage.session?.get("dpTabMediaV1");
    const saved = res?.dpTabMediaV1;
    if (saved && typeof saved === "object") {
      for (const [tidStr, arr] of Object.entries(saved)) {
        const tid = Number(tidStr);
        if (!Number.isInteger(tid) || !Array.isArray(arr)) continue;
        const bucket = tabMediaMap.get(tid) || new Map();
        for (const item of arr) {
          if (item?.normKey && !bucket.has(item.normKey)) bucket.set(item.normKey, item);
        }
        tabMediaMap.set(tid, bucket);
      }
    }
  } catch {}
}

let mediaPersistTimer = null;
function schedulePersistMedia() {
  clearTimeout(mediaPersistTimer);
  mediaPersistTimer = setTimeout(() => {
    try {
      const out = {};
      for (const [tid, bucket] of tabMediaMap.entries()) {
        if (bucket.size > 0) out[String(tid)] = Array.from(bucket.values()).slice(-MAX_VIDEOS_PER_TAB);
      }
      chrome.storage.session?.set({ dpTabMediaV1: out }).catch(() => {});
    } catch {}
  }, 250);
}

function safeDecode(s) { try { return decodeURIComponent(s); } catch { return s; } }

function parseMediaFromHeaders(url, responseHeaders = [], reqType = "") {
  if (!/^https?:\/\//i.test(url)) return null;
  if (/googlevideo\.com\/videoplayback/i.test(url)) return null;
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const pathname = u.pathname || "";
  const lowerUrl = url.toLowerCase();
  if (/\.(ts|m4s|vtt|srt|ass|jpg|jpeg|png|webp|gif|svg|ico|css|js|mjs|json|woff2?|ttf|otf)($|\?)/i.test(pathname)) {
    return null;
  }
  if (/(^|\/)(init|segment|chunk|frag|audio)[-_.]?\d*\.(mp4|m4a|webm)$/i.test(pathname)) return null;

  let contentType = "";
  let contentLength = 0;
  let totalRangeSize = 0;
  for (const h of responseHeaders) {
    const name = (h.name || "").toLowerCase();
    const val = (h.value || "").trim();
    if (name === "content-type") contentType = val.toLowerCase().split(";")[0].trim();
    else if (name === "content-length") contentLength = parseInt(val, 10) || 0;
    else if (name === "content-range") {
      const m = val.match(/\/(\d+)$/);
      if (m) totalRangeSize = parseInt(m[1], 10) || 0;
    }
  }

  // 跳过明确的非视频音频/图片/网页/字体
  if (/^(image|font|text\/html|text\/css|application\/json|application\/javascript|audio\/(mpeg|ogg|wav|aac|mp4|webm))/.test(contentType)) {
    return null;
  }

  let ext = "";
  if (contentType === "video/mp4" || contentType === "video/x-m4v") ext = "mp4";
  else if (contentType === "video/webm") ext = "webm";
  else if (contentType === "video/quicktime") ext = "mov";
  else if (contentType.startsWith("video/")) return null;
  else if (
    contentType === "application/vnd.apple.mpegurl" ||
    contentType === "application/x-mpegurl" ||
    contentType === "audio/mpegurl" ||
    contentType === "audio/x-mpegurl"
  ) {
    ext = "m3u8";
  } else {
    const extMatch = pathname.match(/\.(mp4|webm|mov|m4v|m3u8)$/i);
    if (extMatch) {
      ext = extMatch[1].toLowerCase() === "m4v" ? "mp4" : extMatch[1].toLowerCase();
    } else if (/[?&](format|mime|ext)=([^&]*?(mp4|webm|m3u8))/i.test(lowerUrl)) {
      const qm = lowerUrl.match(/[?&](?:format|mime|ext)=[^&]*?(mp4|webm|m3u8)/i);
      if (qm) ext = qm[1].toLowerCase();
    } else if (/\/m3u8(\/|$|\?)|playlist\.m3u8|master\.m3u8|index\.m3u8/i.test(lowerUrl)) {
      ext = "m3u8";
    } else if (reqType === "media" && contentType === "application/octet-stream") {
      // 浏览器 <video> 标签直接发起的 media 请求，即使 CDN 返回 application/octet-stream 且无后缀也要捕获！
      ext = "mp4";
    }
  }

  if (!ext) return null;

  const sizeBytes = totalRangeSize || contentLength || 0;
  // 非 m3u8 且已知总大小极小（<25KB）通常是空探测包
  if (!contentType.startsWith("video/") && ext !== "m3u8" && sizeBytes > 0 && sizeBytes < 25000) return null;

  let quality = "";
  const dimMatch = url.match(/(\d{3,4})x(\d{3,4})/i);
  if (dimMatch) {
    const h = Math.min(parseInt(dimMatch[1], 10), parseInt(dimMatch[2], 10));
    if (h >= 240 && h <= 4320) quality = `${h}p`;
  } else {
    const pMatch = url.match(/(?:^|[^0-9])(2160|1440|1080|720|540|480|360)p(?:[^a-z0-9]|$)/i);
    if (pMatch) quality = `${pMatch[1]}p`;
  }

  const normParams = new URLSearchParams(u.search);
  for (const k of ["range", "bytestart", "byteend", "sq", "rbuf", "r"]) normParams.delete(k);
  const normKey = `${u.origin}${u.pathname}?${normParams.toString()}`;

  const rawName = safeDecode(pathname.split("/").pop() || "").replace(/\?.*$/, "");
  const isMasterM3u8 = ext === "m3u8" && /master|index|playlist|manifest/i.test(rawName);
  return {
    normKey,
    url,
    ext,
    isHls: ext === "m3u8",
    isMasterM3u8,
    sizeBytes,
    quality,
    host: u.hostname,
    label: rawName && rawName.length > 3 ? rawName : `${u.hostname} (${ext.toUpperCase()})`,
    source: "network",
    detectedAt: Date.now()
  };
}

function recordTabMedia(tabId, item) {
  if (tabId < 0 || !item) return;
  let bucket = tabMediaMap.get(tabId);
  if (!bucket) {
    bucket = new Map();
    tabMediaMap.set(tabId, bucket);
  }
  const prev = bucket.get(item.normKey);
  if (prev) {
    bucket.delete(item.normKey);
    bucket.set(item.normKey, {
      ...prev,
      ...item,
      sizeBytes: Math.max(prev.sizeBytes || 0, item.sizeBytes || 0),
      quality: item.quality || prev.quality || ""
    });
  } else {
    bucket.set(item.normKey, item);
    if (bucket.size > MAX_VIDEOS_PER_TAB) {
      bucket.delete(bucket.keys().next().value);
    }
  }
  schedulePersistMedia();
}

if (chrome.webRequest?.onHeadersReceived) {
  chrome.webRequest.onHeadersReceived.addListener(
    (details) => {
      if (details.statusCode < 200 || details.statusCode >= 300 || details.tabId < 0) return;
      const item = parseMediaFromHeaders(details.url, details.responseHeaders, details.type);
      if (!item) return;
      ensureMediaSessionLoaded().then(() => {
        recordTabMedia(details.tabId, item);
      });
    },
    { urls: ["<all_urls>"], types: ["media", "xmlhttprequest", "other", "object", "sub_frame"] },
    ["responseHeaders"]
  );
}

// ================= 跨框架翻译状态协调器（兼容 stitch.google.com 等全屏跨域 iframe 应用） =================
const tabActiveMap = new Map(); // tabId -> boolean
const tabBusyFrames = new Map(); // tabId -> Set<frameId>
let tabActiveLoaded = false;

async function ensureTabActiveLoaded() {
  if (tabActiveLoaded) return;
  tabActiveLoaded = true;
  try {
    const res = await chrome.storage.session?.get("dpTabActiveV1");
    const saved = res?.dpTabActiveV1;
    if (saved && typeof saved === "object") {
      for (const [tidStr, active] of Object.entries(saved)) {
        const tid = Number(tidStr);
        if (Number.isInteger(tid) && active) tabActiveMap.set(tid, true);
      }
    }
  } catch {}
}

let tabActivePersistTimer = null;
function schedulePersistTabActive() {
  clearTimeout(tabActivePersistTimer);
  tabActivePersistTimer = setTimeout(() => {
    try {
      const out = {};
      for (const [tid, active] of tabActiveMap.entries()) {
        if (active) out[String(tid)] = true;
      }
      chrome.storage.session?.set({ dpTabActiveV1: out }).catch(() => {});
    } catch {}
  }, 150);
}

function setTabActive(tabId, active) {
  if (!Number.isInteger(tabId) || tabId < 0) return;
  if (active) tabActiveMap.set(tabId, true);
  else {
    tabActiveMap.delete(tabId);
    tabBusyFrames.delete(tabId);
  }
  schedulePersistTabActive();
}

function getHostnameFromUrl(url) {
  try {
    return new URL(url || "").hostname || "";
  } catch {
    return "";
  }
}

function isInjectableHttpUrl(url) {
  return /^https?:\/\//i.test(url || "");
}

async function ensureAllFramesInjected(tabId, includeCss = true) {
  if (includeCss) {
    try {
      await chrome.scripting.insertCSS({ target: { tabId, allFrames: true }, files: ["content/content.css"] });
    } catch {
      try {
        await chrome.scripting.insertCSS({ target: { tabId, allFrames: false }, files: ["content/content.css"] });
      } catch {}
    }
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["content/dom-translator.js", "content/floating-ui.js", "content/main.js"]
    });
    return;
  } catch (e) {
    // 单个受限子框架阻断时退回主框架注入，不中断整页翻译
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      files: ["content/dom-translator.js", "content/floating-ui.js", "content/main.js"]
    });
  }
}

const controls = new Map();
function controlTabTranslation(tabId, action, options = {}) {
  const prior = controls.get(tabId) || Promise.resolve();
  const job = prior.catch(() => {}).then(() => runTabControl(tabId, action, options));
  controls.set(tabId, job);
  return job.finally(() => { if (controls.get(tabId) === job) controls.delete(tabId); });
}

async function runTabControl(tabId, action, options) {
  await ensureTabActiveLoaded();
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const knownUrl = tab?.url || tab?.pendingUrl || options.tabUrl || "";
  if (knownUrl && !isInjectableHttpUrl(knownUrl)) {
    throw new Error("浏览器系统页面不支持注入翻译");
  }
  const settings = options.settings || (await getSettings());

  let curActive = !!tabActiveMap.get(tabId);
  let topAlive = false;
  try {
    const topState = await chrome.tabs.sendMessage(tabId, { type: "GET_PAGE_STATE" }, { frameId: 0 });
    if (topState?.ok && typeof topState.isActive === "boolean") {
      curActive = topState.isActive;
      if (action === "toggle" && curActive && topState.failedCount && !topState.busy) action = "rescan";
      topAlive = true;
    }
  } catch {
    // 顶层脚本未就绪，将在下方热注入
  }

  // A stale persisted tab flag must not turn the first click on a new document into Restore.
  if (!topAlive) curActive = false;
  let nextActive = curActive;
  if (action === "toggle") nextActive = !curActive;
  else if (action === "start") nextActive = true;
  else if (action === "restore") nextActive = false;
  else if (action === "rescan") nextActive = true;

  if (!topAlive) await ensureAllFramesInjected(tabId, true);

  if (action === "applySettings") {
    const msg = { type: "APPLY_SETTINGS_AND_RETRANSLATE", settings };
    try {
      await chrome.tabs.sendMessage(tabId, msg);
    } catch {}
    return { ok: true, isActive: curActive };
  }

  if (action === "rescan") {
    const msg = curActive
      ? { type: "RESCAN_PAGE", settings, showToast: options.showToast !== false }
      : { type: "SET_TRANSLATE_STATE", active: true, settings, showToast: options.showToast !== false };
    const result = await chrome.tabs.sendMessage(tabId, msg);
    if (!result?.ok) throw new Error("页面重新扫描失败");
    setTabActive(tabId, true);
    return { ok: true, isActive: true };
  }

  const payload = {
    type: "SET_TRANSLATE_STATE",
    active: nextActive,
    settings,
    showToast: options.showToast !== false
  };
  let lastErr = null;
  for (let i = 0; i < 4; i++) {
    try {
      const ack = await chrome.tabs.sendMessage(tabId, payload);
      if (!ack?.ok) throw new Error("页面未响应翻译指令");
      lastErr = null;
      break;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 85));
    }
  }
  if (lastErr) throw lastErr;
  setTabActive(tabId, nextActive);
  if (!nextActive) {
    chrome.tabs.sendMessage(tabId, { type: "TAB_BUSY_STATE", busyCount: 0 }, { frameId: 0 }).catch(() => {});
  }
  return { ok: true, isActive: nextActive };
}

chrome.tabs.onRemoved.addListener((tabId) => {
  ensureMediaSessionLoaded().then(() => { tabMediaMap.delete(tabId); schedulePersistMedia(); });
  tabActiveMap.delete(tabId);
  tabBusyFrames.delete(tabId);
  schedulePersistMedia();
  schedulePersistTabActive();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    // 顶层真实刷新或跳转文档时清理旧状态（SPA history.pushState 不含 status: "loading"，不受影响）
    tabActiveMap.delete(tabId);
    tabBusyFrames.delete(tabId);
    schedulePersistTabActive();
  }
  if (changeInfo.url || changeInfo.status === "loading") {
    ensureMediaSessionLoaded().then(() => {
      tabMediaMap.delete(tabId);
      schedulePersistMedia();
    });
  }
});

function sanitizeFilename(raw, ext) {
  const safeExt = /^(mp4|webm|mov|ts|m3u8)$/i.test(ext || "") ? ext.toLowerCase() : "mp4";
  const base = String(raw || "")
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return `${base || `dualpage-video-${Date.now()}`}.${safeExt}`;
}

function getSortedTabVideos(tabId) {
  const bucket = tabMediaMap.get(tabId);
  if (!bucket) return [];
  return Array.from(bucket.values()).sort((a, b) => {
    if (a.isHls !== b.isHls) return a.isHls ? 1 : -1;
    if (a.isHls && b.isHls && a.isMasterM3u8 !== b.isMasterM3u8) return a.isMasterM3u8 ? -1 : 1;
    if ((b.sizeBytes || 0) !== (a.sizeBytes || 0)) return (b.sizeBytes || 0) - (a.sizeBytes || 0);
    return (b.detectedAt || 0) - (a.detectedAt || 0);
  });
}

// 免费节点短期熔断表（某节点 429/超时后 45 秒内降低优先级，避免刷 X.com 时每批都等超时）
const endpointCooldownUntil = new Map();
const COOLDOWN_MS = 45000;
function isEndpointHealthy(name) {
  const until = endpointCooldownUntil.get(name) || 0;
  return Date.now() >= until;
}
function markEndpointDown(name) {
  endpointCooldownUntil.set(name, Date.now() + COOLDOWN_MS);
}
function markEndpointUp(name) {
  endpointCooldownUntil.delete(name);
}

async function ensureCacheLoaded() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    const res = await chrome.storage.local.get("dpCacheV3").catch(() => ({}));
    if (Array.isArray(res?.dpCacheV3)) {
      for (const [k, v] of res.dpCacheV3) {
        if (typeof k === "string" && typeof v === "string" && v.trim() && !globalCache.has(k)) globalCache.set(k, v);
      }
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
      const entries = Array.from(globalCache.entries())
        .filter(([k, v]) => k.length <= MAX_PERSIST_KEY_LEN && String(v || "").length <= MAX_PERSIST_VAL_LEN)
        .slice(-MAX_CACHE_SIZE);
      chrome.storage.local.set({ dpCacheV3: entries }, () => {
        if (chrome.runtime?.lastError) {
          // 接近本地配额上限时自动减半落盘，避免写入失败
          const halved = entries.slice(-Math.floor(entries.length / 2));
          chrome.storage.local.set({ dpCacheV3: halved }, () => { void chrome.runtime?.lastError; });
        }
      });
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

async function sendTabMsgWithInject(tabId, msg, frameId = undefined) {
  const sendOpts = typeof frameId === "number" ? { frameId } : undefined;
  try {
    return sendOpts ? await chrome.tabs.sendMessage(tabId, msg, sendOpts) : await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    await ensureAllFramesInjected(tabId);
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => setTimeout(r, 80));
      try {
        return sendOpts ? await chrome.tabs.sendMessage(tabId, msg, sendOpts) : await chrome.tabs.sendMessage(tabId, msg);
      } catch (e) {
        if (i === 3) throw e;
      }
    }
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id || !/^https?:\/\//i.test(tab.url || "")) return;
  if (info.menuItemId === "dp-toggle-page") {
    controlTabTranslation(tab.id, "toggle", { showToast: true }).catch(() => {});
  } else if (info.menuItemId === "dp-translate-selection" && info.selectionText) {
    sendTabMsgWithInject(
      tab.id,
      {
        type: "TRANSLATE_SELECTION_FROM_MENU",
        text: info.selectionText
      },
      0
    ).catch(() => {});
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
  const engine = normalizeEngine(saved.engine || DEFAULT_SETTINGS.engine);
  // 兼容旧版单一 settings.ai 迁移至 aiProfiles
  if (saved.ai && mergedProfiles[engine] && !saved.aiProfiles?.[engine]?.apiKey) {
    mergedProfiles[engine] = { ...mergedProfiles[engine], ...saved.ai };
  }
  const { ai: _legacyAi, ...restSaved } = saved;
  cachedSettings = {
    ...DEFAULT_SETTINGS,
    ...restSaved,
    engine,
    aiProfiles: mergedProfiles
  };
  return cachedSettings;
}

// 其他设备同步 / 配置页直接写入时，丢弃内存里的旧配置，避免用过期引擎或术语翻译
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.settings) cachedSettings = null;
});

function getActiveAiConfig(settings) {
  const eng = normalizeEngine(settings.engine);
  if (settings.aiProfiles && Object.prototype.hasOwnProperty.call(settings.aiProfiles, eng)) {
    return settings.aiProfiles[eng];
  }
  return DEFAULT_SETTINGS.aiProfiles.deepseek;
}

function buildMergedGlossary(settings) {
  const merged = settings.useGlossary ? { ...BUILTIN_GLOSSARY } : {};
  for (const { src, dst } of parseGlossaryLines(settings.customGlossary)) {
    merged[src] = dst;
  }
  return merged;
}

// 1. Google 免费网页翻译（POST 表单防长句 414 截断 + 防失真数字分隔符）
async function translateWithGoogle(texts, targetLang) {
  if (texts.length === 1) {
    const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t`;
    const r = await fetchWithTimeout(
      u,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: new URLSearchParams({ q: texts[0] }).toString()
      },
      5500
    );
    if (!r.ok) throw new Error(`Google 翻译失败 (${r.status})`);
    const d = await r.json();
    return [(d[0] || []).map((s) => typeof s?.[0] === "string" ? s[0] : "").join("")];
  }

  const sep = "\n\n[DP_9981]\n\n";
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
  const full = (data[0] || []).map((s) => typeof s?.[0] === "string" ? s[0] : "").join("");
  const parts = full.split(/\s*\[\s*DP_?9981\s*\]\s*/i);
  if (parts.length === texts.length) return parts.map(p => p.trim());

  throw new Error("Google 批量分隔符异常");
}

// 1B. Chrome 扩展专用 Google 备用节点（clients5，原生数组批量零分隔符损耗）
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
    return data.map(item => {
      if (Array.isArray(item)) return typeof item[0] === "string" ? item[0] : null;
      if (typeof item === "string") return item;
      return null;
    });
  }
  if (texts.length === 1 && Array.isArray(data) && typeof data[0] === "string") {
    return [data[0]];
  }
  throw new Error("Google 备用节点返回异常");
}

// 1C. Microsoft Edge 免费翻译节点（原生 JSON 批量，直连稳定，Google 限流/不可达时秒级接管）
let edgeTokenCache = { token: "", expiresAt: 0 };
function mapEdgeTargetLang(targetLang) {
  if (targetLang === "zh-CN") return "zh-Hans";
  if (targetLang === "zh-TW") return "zh-Hant";
  return targetLang || "zh-Hans";
}
async function getEdgeAuthToken() {
  if (edgeTokenCache.token && Date.now() < edgeTokenCache.expiresAt) {
    return edgeTokenCache.token;
  }
  const r = await fetchWithTimeout("https://edge.microsoft.com/translate/auth", { method: "GET" }, 5000);
  if (!r.ok) throw new Error(`Edge 授权失败 (${r.status})`);
  const tok = (await r.text()).trim();
  if (!tok) throw new Error("Edge 授权返回为空");
  edgeTokenCache = { token: tok, expiresAt: Date.now() + 8 * 60 * 1000 };
  return tok;
}
async function translateWithEdgeFree(texts, targetLang) {
  const token = await getEdgeAuthToken();
  const to = mapEdgeTargetLang(targetLang);
  const url = `https://api-edge.cognitive.microsofttranslator.com/translate?from=&to=${encodeURIComponent(to)}&api-version=3.0&includeSentenceLength=false`;
  const resp = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(texts.map((t) => ({ Text: t })))
    },
    7000
  );
  if (resp.status === 401) {
    edgeTokenCache = { token: "", expiresAt: 0 };
  }
  if (!resp.ok) throw new Error(`Edge 翻译失败 (${resp.status})`);
  const data = await resp.json();
  if (!Array.isArray(data) || data.length !== texts.length) {
    throw new Error("Edge 翻译返回异常");
  }
  return data.map(item => item?.translations?.[0]?.text || null);
}

// 2. 浏览器原生本地离线翻译（Chrome 138+ / Edge Translator API，逐条语种识别防混合批次污染）
const browserTranslatorCache = new Map();
function detectItemSourceLang(text, target) {
  const s = String(text || "");
  const cyr = (s.match(/[\u0400-\u04FF]/g) || []).length;
  const kana = (s.match(/[\u3040-\u30FF]/g) || []).length;
  const hangul = (s.match(/[\uAC00-\uD7AF]/g) || []).length;
  const cjk = (s.match(/[\u4E00-\u9FFF]/g) || []).length;
  const latin = (s.match(/[A-Za-z]/g) || []).length;

  if (target === "zh" || target === "zh-Hant") {
    if (cyr >= 2 && cyr >= latin) return "ru";
    if (kana >= 2) return "ja";
    if (hangul >= 2) return "ko";
    if (latin >= 2) return "en";
    if (cjk > 0 && latin === 0 && cyr === 0 && kana === 0 && hangul === 0) return target;
    return "en";
  }
  if (cyr >= 2 && cyr >= latin && target !== "ru") return "ru";
  if (kana >= 2 && target !== "ja") return "ja";
  if (hangul >= 2 && target !== "ko") return "ko";
  if (cjk >= 2 && !target.startsWith("zh")) return "zh";
  return target.startsWith("en") ? "zh" : "en";
}

function withLocalTimeout(promise, ms, msg) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(msg || "本地离线翻译响应超时")), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function translateWithBrowserLocal(texts, targetLang) {
  const Api = (typeof self !== "undefined" && self.Translator) || null;
  if (!Api || typeof Api.create !== "function") {
    throw new Error("当前浏览器暂不支持内置离线翻译（需 Chrome 138+），建议切换 Google 网页");
  }
  const target = targetLang === "zh-CN" ? "zh" : targetLang === "zh-TW" ? "zh-Hant" : targetLang;
  const out = new Array(texts.length).fill(null);
  const deadline = Date.now() + 13000;
  for (let i = 0; i < texts.length && Date.now() < deadline; i++) {
    const t = texts[i];
    const source = detectItemSourceLang(t, target);
    if (source === target) {
      out[i] = t;
      continue;
    }
    const key = `${source}->${target}`;
    try {
      let tr = browserTranslatorCache.get(key);
      if (!tr) {
        tr = await withLocalTimeout(
          Api.create({ sourceLanguage: source, targetLanguage: target }),
          7000,
          "本地离线模型加载超时"
        );
        browserTranslatorCache.set(key, tr);
      }
      const res = await withLocalTimeout(tr.translate(t), 5000, "本地离线翻译超时");
      out[i] = res || null;
    } catch {
      browserTranslatorCache.delete(key);
    }
  }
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
      return p.map(v => (typeof v === "string" ? v : null));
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
  if (fallbackTexts.length === 1 && cleaned && !/^(?:\[|\{|null$)/.test(cleaned)) {
    return [cleaned.replace(/^["']|["']$/g, "")];
  }
  throw new Error("AI 返回格式无法解析");
}

function resolveChatCompletionsUrl(rawBaseUrl, provider = "openai") {
  const check = validateBaseUrl(rawBaseUrl, provider, { allowCustomPresetHost: true });
  if (!check.ok) throw new Error(check.error);
  const clean = check.url;
  if (!clean) return "https://api.deepseek.com/v1/chat/completions";
  if (/\/chat\/completions$/i.test(clean)) return clean;
  if (/\/v\d+$/i.test(clean) || /\/api\/paas\/v4$/i.test(clean)) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

function formatApiError(label, status) {
  if (status === 401 || status === 403) return `${label} 鉴权失败 (${status})，请检查 API Key`;
  if (status === 429) return `${label} 触发限流 (429)，请稍后重试`;
  return `${label} 错误 (${status})`;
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
    resolveChatCompletionsUrl(baseUrl, normalizeEngine(settings.engine)),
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
  if (!resp.ok) throw new Error(formatApiError("AI 接口", resp.status));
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
  if (!resp.ok) throw new Error(formatApiError("Gemini API", resp.status));
  const data = await resp.json();
  return parseJsonArrayOutput(data?.candidates?.[0]?.content?.parts?.[0]?.text || "", texts);
}

function makeCacheKey(settings, text) {
  let customLen = 2166136261;
  for (const c of JSON.stringify([settings.customGlossary, getActiveAiConfig(settings)?.model, getActiveAiConfig(settings)?.baseUrl]))
    customLen = Math.imul(customLen ^ c.charCodeAt(0), 16777619);
  return `${settings.engine}:${settings.targetLang}:${settings.useGlossary ? 1 : 0}:${customLen}:${text}`;
}

async function handleTranslateBatch(texts, options = {}) {
  const { bypassCache = false, bypassGlossary = false, noFallback = false } = options;
  await ensureCacheLoaded();
  const settings = await getSettings();
  const glossaryMap = bypassGlossary ? {} : buildMergedGlossary(settings);

  const results = new Array(texts.length).fill(null);
  const duplicates = new Map();
  const pendingIdx = [];

  texts.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!bypassGlossary && Object.hasOwn(glossaryMap, trimmed) && glossaryMap[trimmed]) {
      results[idx] = raw.replace(trimmed, glossaryMap[trimmed]);
      return;
    }
    const ck = makeCacheKey(settings, trimmed);
    if (!bypassCache && globalCache.has(ck)) {
      const value = globalCache.get(ck);
      if (translationStatus(trimmed, value, settings.targetLang) === "translated") {
        results[idx] = value;
        return;
      }
      globalCache.delete(ck);
    }
    if (duplicates.has(raw)) { duplicates.get(raw).push(idx); return; }
    duplicates.set(raw, []);
    pendingIdx.push(idx);
  });

  const lang = settings.targetLang;
  const engines = {
    "google-c5": a => translateWithGoogleClient5(a, lang),
    google: a => translateWithGoogle(a, lang),
    "edge-free": a => translateWithEdgeFree(a, lang),
    browser: a => translateWithBrowserLocal(a, lang),
    pollinations: a => translateWithPollinations(a, settings, glossaryMap),
    gemini: a => translateWithGemini(a, settings, glossaryMap)
  };
  let chain = [settings.engine];
  if (!noFallback && settings.engine === "google") {
    chain = ["google-c5", "google", "edge-free", "browser", "pollinations"];
    const healthy = chain.filter(isEndpointHealthy);
    // Deprioritize cooling endpoints, but allow a user retry to recover even if only
    // a local API without the required language pair is considered healthy.
    chain = [...healthy, ...chain.filter(name => !healthy.includes(name))];
  } else if (!noFallback && ["browser", "pollinations"].includes(settings.engine)) {
    chain.push("google");
  }
  let remaining = pendingIdx;
  let engineUsed = "cache";
  let error = "";
  for (const name of chain) {
    if (!remaining.length) break;
    const batch = remaining.map(i => texts[i]);
    try {
      const run = engines[name] || (a => translateWithOpenAICompat(a, settings, glossaryMap));
      const list = await withLocalTimeout(run(batch), name === "browser" ? 14000 : 30000, "翻译超时");
      if (!Array.isArray(list) || list.length !== batch.length) throw new Error("批量结果错位");
      const missing = [];
      remaining.forEach((idx, j) => {
        const raw = texts[idx];
        const status = translationStatus(raw, list[j], lang);
        if (status === "failed") {
          missing.push(idx);
          return;
        }
        engineUsed = name;
        const value = status === "unchanged" ? raw : list[j];
        results[idx] = value;
        for (const dup of duplicates.get(raw)) results[dup] = value;
        if (!bypassCache && status === "translated") setGlobalCache(makeCacheKey(settings, raw.trim()), value);
      });
      remaining = missing;
      markEndpointUp(name);
    } catch (err) {
      if (settings.engine === "google" && !noFallback) markEndpointDown(name);
      error = /401|403|API Key|密钥|鉴权/.test(err.message) ? "请检查 API Key 或权限" :
        /429/.test(err.message) ? "服务限流 (429)" : "翻译服务暂不可用";
    }
  }
  if (remaining.length && noFallback) throw new Error(error || "未返回有效译文");
  const statuses = results.map((v, i) => v === null ? "failed" :
    v.trim() === texts[i].trim() ? "unchanged" : "translated");
  return { translations: results, statuses, engineUsed, error: remaining.length ? error || "未返回有效译文" : "" };
}

// Keep ambiguous names, codes and mixed target-language text verbatim.
function translationStatus(source, value, target) {
  if (typeof value !== "string" || !value.trim()) return "failed";
  if (/^(null|undefined)$/i.test(value.trim()) && source.trim() !== value.trim()) return "failed";
  const text = source.trim();
  if (text.toLowerCase() !== value.trim().toLowerCase()) return "translated";
  const prose = text.replace(/https?:\/\/\S+|[@#]\S+|\S+@\S+/gi, "").trim();
  const lang = target.split("-")[0];
  const scripts = {zh: /\p{Script=Han}/u, ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,
    ko: /\p{Script=Hangul}/u, ru: /\p{Script=Cyrillic}/u, en: /[a-z]/i};
  if (scripts[lang]?.test(prose) && !(lang === "zh" && /[ぁ-ヿ]/.test(prose))) return "unchanged";
  if (/^[A-Z][\w-]+(?: (?:of|and|the|for|&|[A-Z][\w-]+))* [A-Z][\w-]+$/.test(prose) ||
      /^(?:[a-z]+)(?:\s+[A-Z][\w-]*)+$/.test(prose) || /[{}_=]|=>|::/.test(prose)) return "unchanged";
  const words = prose.match(/\p{L}+/gu) || [];
  const sentence = words.length >= 2 && words.some(w => /^\p{Ll}+$/u.test(w)) &&
    (words.length >= 3 || /[.!?]$/.test(prose) || /^[a-z]/.test(prose) || /^[A-Z][a-z]+ [a-z]+$/.test(prose));
  return sentence || /[ぁ-ヿ가-힣]{3}|[\p{Script=Han}]{6}/u.test(prose) ? "failed" : "unchanged";
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "TRANSLATE_BATCH") {
    handleTranslateBatch(message.texts || [])
      .then((res) => sendResponse({ ok: res.statuses.some(status => status !== "failed"), ...res }))
      .catch(() => sendResponse({ ok: false, error: "翻译请求失败" }));
    return true;
  }

  if (message.type === "WARMUP") {
    ensureCacheLoaded().catch(() => {});
    ensureTabActiveLoaded().catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "GET_FRAME_BOOT_STATE") {
    const tabId = sender.tab?.id;
    const topUrl = sender.tab?.url || "";
    const topHostname = getHostnameFromUrl(topUrl);
    Promise.all([ensureTabActiveLoaded(), getSettings()])
      .then(([, settings]) => {
        const autoMatch = !!(topHostname && (settings.autoTranslateDomains || []).includes(topHostname));
        const tabActive = Number.isInteger(tabId) ? !!tabActiveMap.get(tabId) : false;
        if (autoMatch && Number.isInteger(tabId) && !tabActive) {
          setTabActive(tabId, true);
        }
        sendResponse({
          ok: true,
          settings,
          topHostname,
          tabActive: tabActive || autoMatch,
          shouldAutoStart: tabActive || autoMatch
        });
      })
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (message.type === "GET_TAB_TRANSLATE_STATE") {
    const tabId = Number(message.tabId);
    ensureTabActiveLoaded()
      .then(async () => {
        let isActive = Number.isInteger(tabId) ? !!tabActiveMap.get(tabId) : false;
        if (Number.isInteger(tabId)) {
          try {
            const topState = await chrome.tabs.sendMessage(tabId, { type: "GET_PAGE_STATE" }, { frameId: 0 });
            if (topState?.ok && typeof topState.isActive === "boolean") {
              isActive = topState.isActive;
              setTabActive(tabId, isActive);
            }
          } catch {}
        }
        sendResponse({ ok: true, isActive });
      })
      .catch(() => sendResponse({ ok: true, isActive: false }));
    return true;
  }

  if (message.type === "TAB_TRANSLATE_CONTROL") {
    const tabId =
      typeof message.tabId === "number" && Number.isInteger(message.tabId) ? message.tabId : sender.tab?.id;
    if (!Number.isInteger(tabId)) {
      sendResponse({ ok: false, error: "无效标签页" });
      return false;
    }
    controlTabTranslation(tabId, message.action || "toggle", {
      settings: message.settings,
      showToast: message.showToast,
      tabUrl: message.tabUrl || sender.tab?.url || ""
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (message.type === "FRAME_BUSY_STATE") {
    const tabId = sender.tab?.id;
    const frameId = sender.frameId;
    if (Number.isInteger(tabId) && Number.isInteger(frameId) && frameId !== 0) {
      let set = tabBusyFrames.get(tabId);
      if (message.busy) {
        if (!set) {
          set = new Set();
          tabBusyFrames.set(tabId, set);
        }
        set.add(frameId);
      } else if (set) {
        set.delete(frameId);
        if (set.size === 0) tabBusyFrames.delete(tabId);
      }
      const busyCount = tabBusyFrames.get(tabId)?.size || 0;
      chrome.tabs.sendMessage(tabId, { type: "TAB_BUSY_STATE", busyCount }, { frameId: 0 }).catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "GET_CACHE_INFO") {
    ensureCacheLoaded()
      .then(() => sendResponse({ ok: true, count: globalCache.size, max: MAX_CACHE_SIZE }))
      .catch(() => sendResponse({ ok: true, count: globalCache.size, max: MAX_CACHE_SIZE }));
    return true;
  }

  if (message.type === "CLEAR_CACHE") {
    clearTimeout(cacheSaveTimer);
    globalCache.clear();
    chrome.storage.local.remove("dpCacheV3", () => {
      void chrome.runtime?.lastError;
      sendResponse({ ok: true, count: 0 });
    });
    return true;
  }

  if (message.type === "GET_TAB_VIDEOS") {
    const tabId = Number(message.tabId);
    ensureMediaSessionLoaded()
      .then(() => sendResponse({ ok: true, videos: Number.isInteger(tabId) ? getSortedTabVideos(tabId) : [] }))
      .catch(() => sendResponse({ ok: true, videos: [] }));
    return true;
  }

  if (message.type === "CLEAR_TAB_VIDEOS") {
    const tabId = Number(message.tabId);
    ensureMediaSessionLoaded()
      .then(() => {
        if (Number.isInteger(tabId)) tabMediaMap.delete(tabId);
        schedulePersistMedia();
        sendResponse({ ok: true });
      })
      .catch(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === "SCAN_TAB_DEEP") {
    const tabId = Number(message.tabId);
    if (!Number.isInteger(tabId)) {
      sendResponse({ ok: false, error: "无效标签页" });
      return false;
    }

    // 主世界深度提取函数（可读取 X.com / React 组件内部真实高清含音轨 MP4 variants，无需等待网络重放，100% 兼容 CSP / Trusted Types）
    const mainWorldScanner = () => {
      const loadedUrl = performance.getEntriesByType("navigation")[0]?.name;
      const changedRoute = loadedUrl && loadedUrl !== location.href;
      function safeDecode(s) { try { return decodeURIComponent(s); } catch { return s; } }
      const found = [];
      const seen = new Set();
      let blobCount = 0;

      const parseQuality = (str, fallbackH = 0) => {
        if (fallbackH >= 240 && fallbackH <= 4320) return `${fallbackH}p`;
        const dm = String(str || "").match(/(\d{3,4})x(\d{3,4})/i);
        if (dm) {
          const h = Math.min(parseInt(dm[1], 10), parseInt(dm[2], 10));
          if (h >= 240 && h <= 4320) return `${h}p`;
        }
        const pm = String(str || "").match(/(?:^|[^0-9])(2160|1440|1080|720|540|480|360)p(?:[^a-z0-9]|$)/i);
        return pm ? `${pm[1]}p` : "";
      };

      const addUrl = (rawUrl, extra = {}) => {
        if (!rawUrl || typeof rawUrl !== "string") return;
        const cleaned = rawUrl.trim().replace(/\\u002F/gi, "/").replace(/\\\//g, "/");
        if (/^blob:/i.test(cleaned)) {
          blobCount++;
          return;
        }
        if (!/^https?:\/\//i.test(cleaned) || seen.has(cleaned)) return;
        if (/googlevideo\.com\/videoplayback/i.test(cleaned)) return;
        let u;
        try {
          u = new URL(cleaned);
        } catch {
          return;
        }
        const path = u.pathname || "";
        if (/\.(ts|m4s|vtt|srt|jpg|jpeg|png|webp|gif|svg|css|js|woff2?)($|\?)/i.test(path)) return;
        if (/(^|\/)(init|segment|chunk|frag|audio)[-_.]?\d*\.(mp4|m4a|webm)$/i.test(path)) return;

        let ext = extra.ext || "";
        if (!ext) {
          const em = path.match(/\.(mp4|webm|mov|m4v|m3u8)$/i);
          if (em) ext = em[1].toLowerCase() === "m4v" ? "mp4" : em[1].toLowerCase();
          else if (/m3u8/i.test(cleaned)) ext = "m3u8";
          else if (/webm/i.test(cleaned)) ext = "webm";
          else ext = "mp4";
        }

        const quality = extra.quality || parseQuality(cleaned);
        seen.add(cleaned);
        const rawName = safeDecode(path.split("/").pop() || "").replace(/\?.*$/, "");
        found.push({
          url: cleaned,
          ext,
          isHls: ext === "m3u8",
          sizeBytes: extra.sizeBytes || 0,
          bitrate: extra.bitrate || 0,
          quality,
          duration: extra.duration || 0,
          poster: extra.poster || "",
          host: u.hostname,
          label: extra.label || (rawName && rawName.length > 3 ? rawName : `${u.hostname} (${ext.toUpperCase()})`),
          playing: !!extra.playing,
          vpDist: typeof extra.vpDist === "number" ? extra.vpDist : 99999,
          groupKey: extra.groupKey || "",
          source: extra.source || "dom"
        });
      };

      // === 1. X.com / Twitter React Fiber 深度提取（直接拿到原视频含音轨最高清 MP4 直链 + 封面 + 作者文案！） ===
      const isX = /(^|\.)(x\.com|twitter\.com)$/i.test(location.hostname || "");
      if (isX) {
        const getFiber = (el) => {
          if (!el) return null;
          for (const k of Object.keys(el)) {
            if (k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$")) return el[k];
          }
          return null;
        };

        const extractXMediaFromObj = (rootObj, ctx) => {
          const visited = new WeakSet();
          const queue = [{ val: rootObj, depth: 0 }];
          let steps = 0;
          const mp4Variants = [];
          const hlsVariants = [];
          let poster = ctx.poster || "";
          let duration = ctx.duration || 0;
          let author = "";
          let tweetSnippet = "";

          while (queue.length && steps < 900) {
            const { val, depth } = queue.shift();
            if (!val || typeof val !== "object" || depth > 9) continue;
            if (visited.has(val)) continue;
            visited.add(val);
            steps++;

            // 跳过 DOM 节点和 Fiber 指针本身，防止遍历整棵 React 树
            if (val.nodeType || val.stateNode || val._owner) continue;

            if (!author && typeof val.screen_name === "string" && val.screen_name.length > 0 && val.screen_name.length < 40) {
              author = `@${val.screen_name}`;
            }
            if (!tweetSnippet && typeof val.full_text === "string" && val.full_text.length > 0) {
              tweetSnippet = val.full_text.replace(/https?:\/\/t\.co\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, 36);
            }
            if (!poster && typeof val.media_url_https === "string" && /^https?:\/\//i.test(val.media_url_https)) {
              poster = val.media_url_https;
            }
            if (!duration && typeof val.duration_millis === "number" && val.duration_millis > 0) {
              duration = Math.round(val.duration_millis / 1000);
            }

            // 命中 Twitter video_info.variants 或任意 variants 数组
            const vars = Array.isArray(val.variants)
              ? val.variants
              : Array.isArray(val.video_info?.variants)
              ? val.video_info.variants
              : null;
            if (vars) {
              if (!duration && typeof val.video_info?.duration_millis === "number") {
                duration = Math.round(val.video_info.duration_millis / 1000);
              }
              for (const item of vars) {
                const u = item?.url || item?.src;
                if (typeof u !== "string" || !/^https?:\/\//i.test(u)) continue;
                const ct = String(item.content_type || item.type || "").toLowerCase();
                if (ct.includes("mp4") || /\.mp4(\?|$)/i.test(u)) {
                  mp4Variants.push({ url: u, bitrate: Number(item.bitrate) || 0 });
                } else if (ct.includes("mpegurl") || /\.m3u8(\?|$)/i.test(u)) {
                  hlsVariants.push({ url: u, bitrate: Number(item.bitrate) || 0 });
                }
              }
            }

            // 兜底：直接字符串属性里出现 video.twimg.com mp4/m3u8
            if (Array.isArray(val)) {
              for (let i = 0; i < Math.min(val.length, 30); i++) {
                const elem = val[i];
                if (typeof elem === "string" && /video\.twimg\.com\/.*\.(mp4|m3u8)/i.test(elem)) {
                  if (/\.mp4/i.test(elem)) mp4Variants.push({ url: elem, bitrate: 0 });
                  else hlsVariants.push({ url: elem, bitrate: 0 });
                } else if (elem && typeof elem === "object") {
                  queue.push({ val: elem, depth: depth + 1 });
                }
              }
            } else {
              const keys = Object.keys(val);
              for (let i = 0; i < Math.min(keys.length, 45); i++) {
                const k = keys[i];
                if (k === "children" || k === "style" || k === "_reactInternals") continue;
                const v = val[k];
                if (typeof v === "string" && /video\.twimg\.com\/.*\.(mp4|m3u8)/i.test(v)) {
                  if (/\.mp4/i.test(v)) mp4Variants.push({ url: v, bitrate: 0 });
                  else hlsVariants.push({ url: v, bitrate: 0 });
                } else if (v && typeof v === "object") {
                  queue.push({ val: v, depth: depth + 1 });
                }
              }
            }
          }

          // Keep one MP4 per resolution, preferring higher bitrates.
          const byId = new Map();
          const directIds = new Set();
          const getVidId = (u) => {
            const m = u.match(/\/(ext_tw_video|amplify_video|tweet_video)\/(\d+|[^/?]+)/i);
            return m ? `${m[1]}/${m[2]}` : u.split("?")[0];
          };
          for (const mv of mp4Variants) {
            const gid = getVidId(mv.url);
            directIds.add(gid);
            const key = gid + ":" + (parseQuality(mv.url) || mv.bitrate || 0);
            const cur = byId.get(key);
            if (!cur || (mv.bitrate || 0) > (cur.bitrate || 0)) {
              byId.set(key, { ...mv, ext: "mp4", gid });
            }
          }
          // 若某条视频没有 mp4 变体，再兜底加入其 m3u8
          for (const hv of hlsVariants) {
            const gid = getVidId(hv.url);
            if (!directIds.has(gid) && !byId.has(gid)) byId.set(gid, { ...hv, ext: "m3u8", gid });
          }

          const labelBase = [author, tweetSnippet].filter(Boolean).join(" · ");
          for (const best of byId.values()) {
            addUrl(best.url, {
              ext: best.ext,
              bitrate: best.bitrate,
              quality: parseQuality(best.url) || parseQuality("", ctx.videoHeight),
              duration,
              poster,
              label: labelBase || undefined,
              playing: ctx.playing,
              vpDist: ctx.vpDist,
              groupKey: best.gid,
              source: "x-fiber"
            });
          }
        };

        const targets = Array.from(
          document.querySelectorAll(
            'video, [data-testid="videoPlayer"], [data-testid="videoComponent"], article[data-testid="tweet"]'
          )
        );
        const inspectedFibers = new WeakSet();
        const midY = window.innerHeight / 2;

        for (const el of targets.slice(0, 40)) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) continue;
          const vpDist = Math.abs(rect.top + rect.height / 2 - midY);
          const vEl = el.tagName === "VIDEO" ? el : el.querySelector("video");
          const ctx = {
            playing: !!(vEl && !vEl.paused && !vEl.ended),
            videoHeight: vEl?.videoHeight || 0,
            duration: vEl && Number.isFinite(vEl.duration) && vEl.duration > 0 ? Math.round(vEl.duration) : 0,
            poster: vEl?.poster && /^https?:\/\//i.test(vEl.poster) ? vEl.poster : "",
            vpDist
          };
          let f = getFiber(el);
          let hops = 0;
          while (f && hops < 24) {
            if (!inspectedFibers.has(f)) {
              inspectedFibers.add(f);
              if (f.memoizedProps && typeof f.memoizedProps === "object") {
                extractXMediaFromObj(f.memoizedProps, ctx);
              }
            }
            f = f.return;
            hops++;
          }
        }
      }

      // === 2. 通用 DOM + Shadow DOM <video> / <source> 扫描 ===
      const walkDom = (root, depth = 0) => {
        if (!root || depth > 5 || typeof root.querySelectorAll !== "function") return;
        const midY = window.innerHeight / 2;
        root.querySelectorAll("video").forEach((v) => {
          const rect = v.getBoundingClientRect();
          const vpDist = Math.abs(rect.top + rect.height / 2 - midY);
          const quality = v.videoHeight ? `${v.videoHeight}p` : "";
          const duration = Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : 0;
          const poster = v.poster && /^https?:\/\//i.test(v.poster) ? v.poster : "";
          const playing = !v.paused && !v.ended;
          if (v.currentSrc) addUrl(v.currentSrc, { quality, duration, poster, playing, vpDist, source: "video" });
          if (v.src) addUrl(v.src, { quality, duration, poster, playing, vpDist, source: "video" });
          v.querySelectorAll("source[src]").forEach((s) => {
            const t = (s.type || "").toLowerCase();
            const ext = t.includes("mpegurl") ? "m3u8" : t.includes("webm") ? "webm" : "";
            const sourceQuality = parseQuality(s.src) || (s.src === v.currentSrc ? quality : "");
            addUrl(s.src, { ext, quality: sourceQuality, duration, poster, playing, vpDist, source: "video" });
          });
        });
        root.querySelectorAll("*").forEach((el) => {
          if (el.shadowRoot) walkDom(el.shadowRoot, depth + 1);
        });
      };
      walkDom(document);

      // === 3. Performance Resource Timing ===
      try {
        const entries = changedRoute ? [] : performance.getEntriesByType("resource");
        for (const e of entries) {
          const name = e.name || "";
          const init = (e.initiatorType || "").toLowerCase();
          if (
            init === "video" ||
            /\.(mp4|webm|mov|m4v|m3u8)(\?|$|#)/i.test(name) ||
            /strm\.yandex\.(ru|net)\//i.test(name) ||
            /video\.twimg\.com\//i.test(name)
          ) {
            addUrl(name, {
              sizeBytes: e.decodedBodySize || e.encodedBodySize || e.transferSize || 0,
              source: "perf"
            });
          }
        }
      } catch {}

      // === 4. 页面元数据 og:video / JSON-LD / Hydration 状态脚本（电商与独立站） ===
      try {
        document.querySelectorAll('meta[property^="og:video"], meta[name^="twitter:player:stream"]').forEach((m) => {
          const c = m.getAttribute("content") || "";
          if (!changedRoute && /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(c)) addUrl(c, { source: "meta" });
        });
        if (!changedRoute && found.length < 4) {
          const scripts = Array.from(document.scripts || []);
          let scanned = 0;
          for (const sc of scripts) {
            if (sc.src) continue;
            const txt = sc.textContent || "";
            if (!txt || txt.length > 1800000 || !/(mp4|m3u8|webm)/i.test(txt)) continue;
            const matches = txt.match(/https?:(?:\\\/|\/){2}[^"'\s<>\\]{8,420}\.(?:mp4|webm|m3u8)(?:\?[^"'\s<>\\]{0,260})?/gi);
            if (matches) {
              for (const m of matches.slice(0, 10)) addUrl(m, { source: "state" });
            }
            if (++scanned >= 25 || found.length >= 12) break;
          }
        }
      } catch {}

      return { videos: found, blobCount, title: document.title || "", origin: location.origin || "" };
    };

    (async () => {
      await ensureMediaSessionLoaded();
      let mainResult = null;
      let scanErr = "";

      // Pass 1: 主框架 MAIN 世界（不因某个跨域广告 iframe 失败而中断！）
      try {
        const resMain = await chrome.scripting.executeScript({
          target: { tabId, allFrames: false },
          world: "MAIN",
          func: mainWorldScanner
        });
        mainResult = resMain?.[0]?.result || null;
      } catch (e) {
        scanErr = "页面暂不可用";
      }

      // Pass 2: 独立补扫子 iframe 里的 <video>（静默容错）
      let subResults = [];
      try {
        const resAll = await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          func: () => {
            if (window.self === window.top) return null;
            const list = [];
            document.querySelectorAll("video").forEach((v) => {
              const s = v.currentSrc || v.src || v.querySelector("source[src]")?.src || "";
              if (/^https?:\/\//i.test(s)) {
                list.push({
                  url: s,
                  ext: /\.m3u8/i.test(s) ? "m3u8" : /\.webm/i.test(s) ? "webm" : "mp4",
                  isHls: /\.m3u8/i.test(s),
                  quality: v.videoHeight ? `${v.videoHeight}p` : "",
                  duration: Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : 0,
                  poster: v.poster && /^https?:\/\//i.test(v.poster) ? v.poster : "",
                  host: location.hostname,
                  label: decodeURIComponent((s.split("?")[0].split("/").pop() || location.hostname)),
                  source: "iframe"
                });
              }
            });
            return list;
          }
        });
        subResults = (resAll || []).flatMap((f) => (Array.isArray(f?.result) ? f.result : []));
      } catch {}

      const merged = new Map();
      const upsert = (v) => {
        if (!v?.url) return;
        // 若 X.com 已通过 React Fiber 拿到同 videoId 的完整含音轨 MP4，不让网络层同 ID 的 m3u8/低码率覆盖
        const prev = merged.get(v.url);
        if (!prev) {
          merged.set(v.url, v);
        } else {
          merged.set(v.url, {
            ...prev,
            ...v,
            poster: prev.poster || v.poster || "",
            duration: prev.duration || v.duration || 0,
            quality: prev.quality || v.quality || "",
            label: (prev.source === "x-fiber" ? prev.label : v.label) || prev.label || v.label,
            sizeBytes: Math.max(prev.sizeBytes || 0, v.sizeBytes || 0),
            playing: !!(prev.playing || v.playing),
            vpDist: Math.min(
              typeof prev.vpDist === "number" ? prev.vpDist : 99999,
              typeof v.vpDist === "number" ? v.vpDist : 99999
            )
          });
        }
      };

      const xMp4Groups = new Set();
      for (const v of mainResult?.videos || []) {
        if (v.source === "x-fiber" && !v.isHls && v.groupKey) xMp4Groups.add(v.groupKey);
        upsert(v);
      }
      for (const v of subResults) upsert(v);

      const netList = getSortedTabVideos(tabId);
      for (const v of netList) {
        // 如果 X.com 已拿到该视频的含音轨 MP4，跳过同 ID 的无声/分片 m3u8 重复项
        const gm = v.url.match(/\/(ext_tw_video|amplify_video|tweet_video)\/(\d+|[^/?]+)/i);
        if (gm && v.isHls && xMp4Groups.has(`${gm[1]}/${gm[2]}`)) continue;
        upsert(v);
      }

      const videos = Array.from(merged.values()).sort((a, b) => {
        // 正在播放的视频永远排第 1，其次离当前屏幕中心最近的直链 MP4，再按体积/码率
        if (!!a.playing !== !!b.playing) return a.playing ? -1 : 1;
        if (a.isHls !== b.isHls) return a.isHls ? 1 : -1;
        const da = typeof a.vpDist === "number" ? a.vpDist : 99999;
        const db = typeof b.vpDist === "number" ? b.vpDist : 99999;
        if (da !== db && (da < 5000 || db < 5000)) return da - db;
        if ((b.sizeBytes || 0) !== (a.sizeBytes || 0)) return (b.sizeBytes || 0) - (a.sizeBytes || 0);
        return (b.bitrate || 0) - (a.bitrate || 0);
      });

      sendResponse({
        ok: true,
        videos,
        blobCount: mainResult?.blobCount || 0,
        title: mainResult?.title || "",
        scanErr: videos.length === 0 ? scanErr : ""
      });
    })();
    return true;
  }

  if (message.type === "DOWNLOAD_VIDEO") {
    const url = String(message.url || "").trim();
    if (!/^https?:\/\//i.test(url) || /\.m3u8(?:[?#]|$)/i.test(url)) {
      sendResponse({ ok: false, error: "仅支持从弹窗下载 HTTP(S) 视频直链" });
      return false;
    }
    const filename = sanitizeFilename(message.title || message.filename, message.ext);
    chrome.downloads.download({ url, filename, saveAs: false }, (downloadId) => {
      if (chrome.runtime?.lastError || !downloadId) {
        sendResponse({ ok: false, error: "启动下载失败" });
      } else {
        sendResponse({ ok: true, downloadId });
      }
    });
    return true;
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
        const result = sanitizeSettingsPatch(message.settings || {}, current, {
          isImport: Boolean(message.isImport)
        });
        if (!result.ok) {
          sendResponse({ ok: false, error: result.error });
          return;
        }
        cachedSettings = result.settings;
        await chrome.storage.sync.set({ settings: result.settings });
        sendResponse({ ok: true, settings: result.settings, warnings: result.warnings || [] });
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});
