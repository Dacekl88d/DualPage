const engineSelect = document.getElementById("engineSelect");
const displayModeSegment = document.getElementById("displayModeSegment");
const targetLangSelect = document.getElementById("targetLangSelect");
const aiConfigBox = document.getElementById("aiConfigBox");
const baseUrlField = document.getElementById("baseUrlField");
const aiApiKey = document.getElementById("aiApiKey");
const aiBaseUrl = document.getElementById("aiBaseUrl");
const aiModel = document.getElementById("aiModel");
const saveAiBtn = document.getElementById("saveAiBtn");
const testEngineBtn = document.getElementById("testEngineBtn");
const selectionCheck = document.getElementById("selectionCheck");
const glossaryCheck = document.getElementById("glossaryCheck");
const floatingBtnCheck = document.getElementById("floatingBtnCheck");
const floatingScaleRow = document.getElementById("floatingScaleRow");
const floatingScaleRange = document.getElementById("floatingScaleRange");
const floatingScaleVal = document.getElementById("floatingScaleVal");
const autoDomainCheck = document.getElementById("autoDomainCheck");
const toggleGlossaryEditor = document.getElementById("toggleGlossaryEditor");
const glossaryChevron = document.getElementById("glossaryChevron");
const customGlossaryBox = document.getElementById("customGlossaryBox");
const customGlossaryInput = document.getElementById("customGlossaryInput");
const saveGlossaryBtn = document.getElementById("saveGlossaryBtn");
const mainTabSeg = document.getElementById("mainTabSeg");
const paneTranslate = document.getElementById("paneTranslate");
const paneVideo = document.getElementById("paneVideo");
const videoCountBadge = document.getElementById("videoCountBadge");
const videoPanelHint = document.getElementById("videoPanelHint");
const videoList = document.getElementById("videoList");
const rescanVideoBtn = document.getElementById("rescanVideoBtn");
const rescanVideoText = document.getElementById("rescanVideoText");
const clearVideoBtn = document.getElementById("clearVideoBtn");
const openGuideBtn = document.getElementById("openGuideBtn");
const popupBrandLink = document.getElementById("popupBrandLink");
const openOptionsBtn = document.getElementById("openOptionsBtn");
const toggleBtn = document.getElementById("toggleBtn");
const toggleBtnText = document.getElementById("toggleBtnText");
const btnRipple = document.getElementById("btnRipple");
const clearCacheBtn = document.getElementById("clearCacheBtn");
const cacheInfoText = document.getElementById("cacheInfoText");
const currentHostEl = document.getElementById("currentHost");
const statusMsg = document.getElementById("statusMsg");

let currentTabId = null;
let currentTabUrl = "";
let currentTabTitle = "";
let currentHostname = "";
let currentSettings = null;
let pageActive = false;
let selectedDisplayMode = "bilingual";

const { AI_PRESETS: ENGINE_PRESETS, FREE_ENGINES, normalizeEngine } = window.DUALPAGE_CONFIG;
const FREE_ENGINE_SET = new Set(FREE_ENGINES);

function isInjectableUrl(url) {
  return /^https?:\/\//i.test(url || "");
}

function formatInjectError(err, step = "", permOk = null) {
  const raw = String(err?.message || err || "");
  const diag = `[${step || "err"}${permOk === false ? "|无站点权限" : permOk === true ? "|已有权限" : ""}: ${raw}]`;
  if (/blocked|cannot access|extensions gallery|policy|restricted/i.test(raw)) {
    return `被 Edge 拦截 ${diag} — 请检查拼图图标→「在所有网站上」或刷新页面`;
  }
  if (/receiving end does not exist/i.test(raw)) {
    return `页面脚本未就绪，请刷新当前网页再试 ${diag}`;
  }
  return `${raw || "当前页面不支持翻译"} ${diag}`;
}

async function injectTabScriptsDirect(tabId, includeCss = true) {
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
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      files: ["content/dom-translator.js", "content/floating-ui.js", "content/main.js"]
    });
  }
}

async function directControlTabFromPopup(action, extra = {}) {
  let topAlive = false;
  let curActive = pageActive;
  try {
    const st = await chrome.tabs.sendMessage(currentTabId, { type: "GET_PAGE_STATE" }, { frameId: 0 });
    if (st?.ok && typeof st.isActive === "boolean") {
      topAlive = true;
      curActive = st.isActive;
    }
  } catch {}

  const settings = extra.settings || currentSettings;
  let nextActive = curActive;
  if (action === "toggle") nextActive = !curActive;
  else if (action === "start" || action === "rescan") nextActive = true;
  else if (action === "restore") nextActive = false;

  if (!topAlive) {
    if (action === "applySettings") return { ok: true, isActive: false };
    await injectTabScriptsDirect(currentTabId, true);
  }

  let payload;
  if (action === "applySettings") {
    payload = { type: "APPLY_SETTINGS_AND_RETRANSLATE", settings };
  } else if (action === "rescan") {
    payload = curActive
      ? { type: "RESCAN_PAGE", settings, showToast: extra.showToast !== false }
      : { type: "SET_TRANSLATE_STATE", active: true, settings, showToast: extra.showToast !== false };
  } else {
    payload = {
      type: "SET_TRANSLATE_STATE",
      active: nextActive,
      settings,
      showToast: extra.showToast !== false
    };
  }

  let lastErr = null;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await chrome.tabs.sendMessage(currentTabId, payload, { frameId: 0 });
      // 同时广播给同标签页所有子框架（静默容错）
      chrome.tabs.sendMessage(currentTabId, payload).catch(() => {});
      return { ok: true, isActive: typeof r?.isActive === "boolean" ? r.isActive : nextActive };
    } catch (e) {
      lastErr = e;
      await new Promise((res) => setTimeout(res, 85));
    }
  }
  throw lastErr || new Error("页面脚本通信失败，请刷新当前网页再试");
}

async function controlCurrentTab(action, extra = {}) {
  if (!currentTabId || (currentTabUrl && !isInjectableUrl(currentTabUrl))) {
    throw new Error("浏览器系统页面不支持注入翻译");
  }
  let bgResp = null;
  try {
    bgResp = await chrome.runtime.sendMessage({
      type: "TAB_TRANSLATE_CONTROL",
      tabId: currentTabId,
      tabUrl: currentTabUrl,
      action,
      ...extra
    });
    if (bgResp?.ok) return bgResp;
  } catch {}

  // 直连当前标签页兜底（即使后台旧版 Service Worker 尚未重载或休眠抖动，也能与悬浮窗 100% 一致生效）
  try {
    return await directControlTabFromPopup(action, extra);
  } catch (fallbackErr) {
    let permOk = null;
    try {
      if (currentTabUrl) {
        const originPattern = `${new URL(currentTabUrl).origin}/*`;
        permOk = await chrome.permissions.contains({ origins: [originPattern] });
      }
    } catch {}
    const err = new Error(fallbackErr?.message || bgResp?.error || "当前页面不支持翻译");
    err._dpStep = action;
    err._dpPerm = permOk;
    throw err;
  }
}

function setSegmentUI(mode) {
  selectedDisplayMode = mode === "bilingual" ? "bilingual" : "replace";
  displayModeSegment.classList.toggle("is-bilingual", selectedDisplayMode === "bilingual");
  displayModeSegment.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.value === selectedDisplayMode);
  });
}

function playBtnRipple(e) {
  if (!btnRipple) return;
  const r = toggleBtn.getBoundingClientRect();
  const x = e && typeof e.clientX === "number" ? e.clientX - r.left : r.width / 2;
  const y = e && typeof e.clientY === "number" ? e.clientY - r.top : r.height / 2;
  btnRipple.style.left = `${x}px`;
  btnRipple.style.top = `${y}px`;
  btnRipple.classList.remove("play");
  void btnRipple.offsetWidth;
  btnRipple.classList.add("play");
}

function syncFloatingScaleUI(scale) {
  const pct = Math.min(130, Math.max(75, Math.round((Number(scale) || 1) * 100)));
  if (floatingScaleRange) floatingScaleRange.value = String(pct);
  if (floatingScaleVal) floatingScaleVal.textContent = `${pct}%`;
  if (floatingScaleRow) floatingScaleRow.classList.toggle("hidden", !floatingBtnCheck.checked);
}

function updateCacheBadge(count) {
  if (!cacheInfoText || !clearCacheBtn) return;
  const n = Number(count) || 0;
  cacheInfoText.textContent = n > 0 ? `缓存 ${n} 条 · 清空` : "缓存为空";
  clearCacheBtn.classList.toggle("is-empty", n === 0);
}

async function refreshCacheInfo() {
  try {
    const res = await chrome.runtime.sendMessage({ type: "GET_CACHE_INFO" });
    if (res?.ok) updateCacheBadge(res.count);
  } catch {}
}

function updateAiVisibility() {
  const eng = engineSelect.value;
  const isAiKeyRequired =
    eng === "zhipu" || eng === "siliconflow" || eng === "deepseek" || eng === "openai" || eng === "gemini";
  aiConfigBox.classList.toggle("hidden", !isAiKeyRequired);
  baseUrlField.classList.toggle("hidden", eng === "gemini");

  if (isAiKeyRequired) {
    const prof = currentSettings?.aiProfiles?.[eng] || {};
    const preset = ENGINE_PRESETS[eng] || { baseUrl: "", model: "" };
    aiApiKey.value = prof.apiKey || "";
    aiModel.value = prof.model || preset.model;
    if (eng !== "gemini") {
      aiBaseUrl.value = prof.baseUrl || preset.baseUrl;
    }
  }
}

function updateToggleBtnUI() {
  toggleBtn.classList.toggle("active", pageActive);
  toggleBtnText.textContent = pageActive ? "实时翻译运行中 · 点击恢复原文" : "开始实时翻译";
}

let statusTimer = null;
function showStatus(msg, isError = false) {
  statusMsg.textContent = msg;
  statusMsg.classList.toggle("error", isError);
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    if (statusMsg.textContent === msg) statusMsg.textContent = "";
  }, 2600);
}

async function persistAndSync(patch, toastText = "已应用设置") {
  const resp = await chrome.runtime.sendMessage({
    type: "SAVE_SETTINGS",
    settings: patch
  });
  if (!resp?.ok) {
    showStatus(resp?.error || "保存失败", true);
    return false;
  }
  currentSettings = resp.settings;
  if (toastText) showStatus(toastText);

  if (currentTabId && isInjectableUrl(currentTabUrl)) {
    try {
      await controlCurrentTab("applySettings", { settings: currentSettings });
    } catch {
      // 忽略系统页面
    }
  }
  return true;
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    currentTabId = tab.id;
    currentTabUrl = tab.url || "";
    currentTabTitle = tab.title || "";
    try {
      const urlObj = new URL(currentTabUrl);
      currentHostname = urlObj.hostname;
      currentHostEl.textContent = currentHostname || "当前标签页";
    } catch {
      currentHostEl.textContent = "系统页面（不支持翻译）";
    }
  }

  const res = await chrome.runtime.sendMessage({ type: "GET_SETTINGS" });
  if (res?.ok) {
    currentSettings = res.settings;
    engineSelect.value = normalizeEngine(currentSettings.engine);
    setSegmentUI(currentSettings.displayMode || "bilingual");
    targetLangSelect.value = currentSettings.targetLang || "zh-CN";
    selectionCheck.checked = currentSettings.enableSelectionTranslate !== false;
    glossaryCheck.checked = currentSettings.useGlossary !== false;
    floatingBtnCheck.checked = currentSettings.showFloatingBtn !== false;
    syncFloatingScaleUI(currentSettings.floatingScale ?? 1);
    customGlossaryInput.value = currentSettings.customGlossary || "";
    autoDomainCheck.checked = (currentSettings.autoTranslateDomains || []).includes(currentHostname);
    updateAiVisibility();
  }

  if (currentTabId && (!currentTabUrl || isInjectableUrl(currentTabUrl))) {
    let synced = false;
    try {
      const pageState = await chrome.tabs.sendMessage(
        currentTabId,
        { type: "GET_PAGE_STATE" },
        { frameId: 0 }
      );
      if (pageState?.ok && typeof pageState.isActive === "boolean") {
        pageActive = pageState.isActive;
        if (!currentHostname && pageState.hostname) {
          currentHostname = pageState.hostname;
          currentHostEl.textContent = currentHostname;
        }
        updateToggleBtnUI();
        synced = true;
      }
    } catch {}

    if (!synced) {
      try {
        const stateResp = await chrome.runtime.sendMessage({
          type: "GET_TAB_TRANSLATE_STATE",
          tabId: currentTabId,
          tabUrl: currentTabUrl
        });
        if (stateResp?.ok) {
          pageActive = !!stateResp.isActive;
          updateToggleBtnUI();
        }
      } catch {
        // 未注入时保持关闭状态，点击主按钮自动热注入
      }
    }
  }

  refreshCacheInfo();
  refreshTabVideos(true);
}

function setActiveMainTab(tabName) {
  const isVideo = tabName === "video";
  mainTabSeg?.classList.toggle("is-video", isVideo);
  mainTabSeg?.querySelectorAll(".top-tab-btn").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.tab === tabName);
  });
  paneTranslate?.classList.toggle("hidden", isVideo);
  paneVideo?.classList.toggle("hidden", !isVideo);
  if (isVideo) refreshTabVideos(true);
}

mainTabSeg?.addEventListener("click", (e) => {
  const btn = e.target.closest(".top-tab-btn[data-tab]");
  if (btn) setActiveMainTab(btn.dataset.tab);
});

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return "";
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function formatDuration(sec) {
  const s = Math.round(Number(sec) || 0);
  if (s <= 0) return "";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function isStreamOnlyHost(hostname) {
  return /(^|\.)(youtube\.com|youtu\.be|bilibili\.com|vimeo\.com|twitch\.tv)$/i.test(hostname || "");
}

function makeEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

async function copyText(str, okMsg) {
  try {
    await navigator.clipboard.writeText(str);
    showStatus(okMsg || "已复制到剪贴板");
  } catch {
    showStatus("复制失败，请检查剪贴板权限", true);
  }
}

function sanitizeSafeName(raw, ext) {
  const base = String(raw || "")
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return `${base || `dualpage-video-${Date.now()}`}.${ext}`;
}

// 纯前端合并下载非加密 HLS (.m3u8) 公开分片流（自动选最高画质；遇到加密/DRM 诚实停止提示，不绕过 DRM）
async function downloadUnencryptedHls(m3u8Url, titleHint, onProgress) {
  const fetchText = async (u) => {
    const r = await fetch(u, { credentials: "include" });
    if (!r.ok) throw new Error(`拉取播放列表失败 (${r.status})`);
    return await r.text();
  };

  let playlistUrl = m3u8Url;
  let text = await fetchText(playlistUrl);

  // 若为 Master 播放列表，自动挑选最高带宽的清晰度子列表
  if (/#EXT-X-STREAM-INF/i.test(text)) {
    const lines = text.split(/\r?\n/);
    let bestUrl = "";
    let bestBw = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith("#EXT-X-STREAM-INF")) {
        const bwMatch = lines[i].match(/BANDWIDTH=(\d+)/i);
        const bw = bwMatch ? parseInt(bwMatch[1], 10) : 0;
        let nextLine = "";
        for (let j = i + 1; j < lines.length; j++) {
          const cand = lines[j].trim();
          if (cand && !cand.startsWith("#")) {
            nextLine = cand;
            break;
          }
        }
        if (nextLine && bw >= bestBw) {
          bestBw = bw;
          bestUrl = new URL(nextLine, playlistUrl).href;
        }
      }
    }
    if (!bestUrl) throw new Error("未解析到可用画质流");
    playlistUrl = bestUrl;
    text = await fetchText(playlistUrl);
  }

  // 检测到加密或 DRM 明确停止提示
  const keyMatch = text.match(/#EXT-X-KEY:[^\r\n]*METHOD=([A-Z0-9-]+)/i);
  if (keyMatch && keyMatch[1].toUpperCase() !== "NONE") {
    throw new Error(`该流已加密 (${keyMatch[1]})，受保护内容无法直接合并`);
  }

  // 检查 fMP4 初始化头 (#EXT-X-MAP)
  let initUri = "";
  const mapMatch = text.match(/#EXT-X-MAP:[^\r\n]*URI="([^"]+)"/i);
  if (mapMatch) initUri = new URL(mapMatch[1], playlistUrl).href;

  const segUrls = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    segUrls.push(new URL(line, playlistUrl).href);
  }
  if (!segUrls.length) throw new Error("播放列表内无视频分片");
  if (segUrls.length > 600) throw new Error(`视频分片过多 (${segUrls.length})，建议复制链接用专用工具`);

  const allUrls = initUri ? [initUri, ...segUrls] : segUrls;
  const buffers = new Array(allUrls.length);
  let done = 0;
  const CONC = 6;
  let cursor = 0;

  const worker = async () => {
    while (cursor < allUrls.length) {
      const idx = cursor++;
      const resp = await fetch(allUrls[idx], { credentials: "include" });
      if (!resp.ok) throw new Error(`分片 #${idx + 1} 拉取失败 (${resp.status})`);
      buffers[idx] = await resp.arrayBuffer();
      done++;
      onProgress?.(Math.round((done / allUrls.length) * 100));
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONC, allUrls.length) }, worker));

  const isMp4Seg = !!initUri || /\.(m4s|mp4)(\?|$)/i.test(segUrls[0]);
  const ext = isMp4Seg ? "mp4" : "ts";
  const mime = isMp4Seg ? "video/mp4" : "video/mp2t";
  const blob = new Blob(buffers, { type: mime });
  const blobUrl = URL.createObjectURL(blob);
  const filename = sanitizeSafeName(titleHint, ext);

  await new Promise((resolve, reject) => {
    chrome.downloads.download({ url: blobUrl, filename, saveAs: false }, (id) => {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      if (chrome.runtime?.lastError || !id) {
        reject(new Error(chrome.runtime?.lastError?.message || "触发保存失败"));
      } else {
        resolve(id);
      }
    });
  });
}

function renderVideoList(videos, blobCount, scanErr = "") {
  if (!videoList || !videoCountBadge) return;
  const count = videos.length;
  videoCountBadge.textContent = String(count);
  videoCountBadge.classList.toggle("hidden", count === 0);

  if (videoPanelHint) {
    if (count > 0) videoPanelHint.textContent = `已捕获 ${count} 个视频源（支持一键下载）`;
    else if (scanErr) videoPanelHint.textContent = `扫描受限：${scanErr.slice(0, 42)}`;
    else if (blobCount > 0 || isStreamOnlyHost(currentHostname)) videoPanelHint.textContent = "检测到流媒体播放器";
    else videoPanelHint.textContent = "自动嗅探网络流 + React 媒体直链";
  }

  videoList.replaceChildren();

  videos.forEach((v, idx) => {
    const card = makeEl("div", "ios-video-item");
    const top = makeEl("div", "ios-video-top");

    if (v.poster) {
      const img = document.createElement("img");
      img.className = "ios-video-thumb";
      img.src = v.poster;
      img.alt = "";
      top.appendChild(img);
    }

    const meta = makeEl("div", "ios-video-meta");
    const tags = makeEl("div", "ios-video-tags");
    tags.appendChild(makeEl("span", v.isHls ? "ios-fmt-tag hls" : "ios-fmt-tag", v.isHls ? "HLS · M3U8" : (v.ext || "mp4").toUpperCase()));
    if (v.playing) tags.appendChild(makeEl("span", "ios-fmt-tag", "播放中"));
    if (v.quality) tags.appendChild(makeEl("span", "ios-video-stat", v.quality));
    const sz = formatBytes(v.sizeBytes);
    if (sz) tags.appendChild(makeEl("span", "ios-video-stat", sz));
    const dur = formatDuration(v.duration);
    if (dur) tags.appendChild(makeEl("span", "ios-video-stat", dur));
    meta.appendChild(tags);
    meta.appendChild(makeEl("div", "ios-video-name", v.label || `视频 #${idx + 1}`));
    if (v.host) meta.appendChild(makeEl("div", "ios-video-host", v.host));
    top.appendChild(meta);
    card.appendChild(top);

    const acts = makeEl("div", "ios-video-acts");
    if (v.isHls) {
      const progWrap = makeEl("div", "ios-hls-prog hidden");
      const progFill = makeEl("div", "ios-hls-prog-fill");
      progWrap.appendChild(progFill);

      const dlBtn = makeEl("button", "ios-vid-dl", "合并下载视频");
      dlBtn.type = "button";
      dlBtn.addEventListener("click", async () => {
        dlBtn.disabled = true;
        dlBtn.textContent = "解析中...";
        progWrap.classList.remove("hidden");
        progFill.style.width = "4%";
        try {
          await downloadUnencryptedHls(
            v.url,
            currentTabTitle ? `${currentTabTitle}${v.quality ? "_" + v.quality : ""}` : v.label,
            (pct) => {
              dlBtn.textContent = `下载中 ${pct}%`;
              progFill.style.width = `${pct}%`;
            }
          );
          dlBtn.textContent = "已保存 ✓";
          showStatus("HLS 视频合并完成，已开始保存");
          setTimeout(() => {
            dlBtn.disabled = false;
            dlBtn.textContent = "合并下载视频";
            progWrap.classList.add("hidden");
          }, 1800);
        } catch (err) {
          dlBtn.disabled = false;
          dlBtn.textContent = "合并下载视频";
          progWrap.classList.add("hidden");
          showStatus(err?.message || "合并失败，可点复制链接", true);
        }
      });

      const cpBtn = makeEl("button", "ios-vid-copy", "复制链接");
      cpBtn.type = "button";
      cpBtn.addEventListener("click", () => copyText(v.url, "已复制 M3U8 链接"));

      acts.appendChild(dlBtn);
      acts.appendChild(cpBtn);
      card.appendChild(progWrap);
      card.appendChild(acts);
    } else {
      const dlBtn = makeEl("button", "ios-vid-dl", "一键下载");
      dlBtn.type = "button";
      dlBtn.addEventListener("click", async () => {
        dlBtn.disabled = true;
        dlBtn.textContent = "启动中...";
        const resp = await chrome.runtime.sendMessage({
          type: "DOWNLOAD_VIDEO",
          url: v.url,
          ext: v.ext,
          title: currentTabTitle ? `${currentTabTitle}${v.quality ? "_" + v.quality : ""}` : v.label
        });
        dlBtn.disabled = false;
        dlBtn.textContent = resp?.ok ? "已开始下载 ✓" : "一键下载";
        if (resp?.ok) {
          showStatus("已开始下载视频");
          setTimeout(() => (dlBtn.textContent = "一键下载"), 1600);
        } else {
          showStatus(resp?.error || "下载失败，可点复制直链", true);
        }
      });

      const cpBtn = makeEl("button", "ios-vid-copy", "复制直链");
      cpBtn.type = "button";
      cpBtn.addEventListener("click", () => copyText(v.url, "已复制视频直链"));

      acts.appendChild(dlBtn);
      acts.appendChild(cpBtn);
      card.appendChild(acts);
    }
    videoList.appendChild(card);
  });

  if (blobCount > 0 || (count === 0 && isStreamOnlyHost(currentHostname))) {
    const note = makeEl("div", "ios-video-note");
    note.appendChild(
      makeEl(
        "div",
        "ios-video-note-text",
        count > 0
          ? "页面另含加密/分离流 (blob)，若上方视频无声或不全，可复制命令下载："
          : "该站点使用分离流 (YouTube / B站 / blob)，浏览器无法直接另存单文件，可复制链接或 yt-dlp 命令："
      )
    );
    const nActs = makeEl("div", "ios-video-note-acts");
    const cpPage = makeEl("button", "ios-vid-copy", "复制网页链接");
    cpPage.type = "button";
    cpPage.addEventListener("click", () => copyText(currentTabUrl, "已复制当前网页链接"));

    const cpYt = makeEl("button", "ios-vid-dl", "复制 yt-dlp 命令");
    cpYt.type = "button";
    cpYt.addEventListener("click", () => copyText(`yt-dlp "${currentTabUrl}"`, "已复制 yt-dlp 命令"));

    nActs.appendChild(cpPage);
    nActs.appendChild(cpYt);
    note.appendChild(nActs);
    videoList.appendChild(note);
  } else if (count === 0) {
    const empty = makeEl("div", "ios-video-empty-card");
    empty.appendChild(makeEl("div", "ios-video-empty-title", scanErr ? "当前页未能读取页面脚本" : "暂未捕获到可下载视频"));
    empty.appendChild(
      makeEl(
        "div",
        "ios-video-empty-desc",
        scanErr
          ? `诊断信息：${scanErr}。请确认扩展已开启「在所有网站上」访问权限，然后刷新当前页面重试。`
          : "请确认当前视野内有视频推文或商品视频，点播放 1–2 秒后再点上方「深度扫描当前页视频」。"
      )
    );
    videoList.appendChild(empty);
  }
}

async function refreshTabVideos(deepScan = true) {
  if (!currentTabId || !isInjectableUrl(currentTabUrl)) {
    renderVideoList([], 0);
    return;
  }
  try {
    if (deepScan) {
      const res = await chrome.runtime.sendMessage({ type: "SCAN_TAB_DEEP", tabId: currentTabId });
      if (res?.ok) {
        if (res.title) currentTabTitle = res.title;
        renderVideoList(res.videos || [], res.blobCount || 0, res.scanErr || "");
        return;
      }
    }
    const bgRes = await chrome.runtime.sendMessage({ type: "GET_TAB_VIDEOS", tabId: currentTabId });
    renderVideoList(bgRes?.videos || [], 0);
  } catch (e) {
    renderVideoList([], 0, e?.message || "");
  }
}

toggleBtn.addEventListener("click", async (e) => {
  playBtnRipple(e);
  if (!currentTabId) return;
  try {
    const resp = await controlCurrentTab("toggle", { showToast: true });
    if (resp?.ok) {
      pageActive = !!resp.isActive;
      updateToggleBtnUI();
      showStatus(pageActive ? "已开启实时翻译" : "已恢复原文");
    }
  } catch (err) {
    showStatus(formatInjectError(err, err?._dpStep, err?._dpPerm), true);
  }
});

displayModeSegment.addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  const mode = btn.dataset.value;
  if (mode === selectedDisplayMode) return;
  setSegmentUI(mode);
  persistAndSync({ displayMode: mode }, mode === "bilingual" ? "已切换为双语对照" : "已切换为仅译文");
});

targetLangSelect.addEventListener("change", () => {
  persistAndSync({ targetLang: targetLangSelect.value }, "已更新目标语言");
});

engineSelect.addEventListener("change", () => {
  updateAiVisibility();
  const eng = normalizeEngine(engineSelect.value);
  if (FREE_ENGINE_SET.has(eng)) {
    persistAndSync({ engine: eng }, "已切换翻译引擎");
  } else if (currentSettings?.aiProfiles?.[eng]?.apiKey) {
    // 如果该平台已经在 API 配置页存过 Key，切换即自动生效
    persistAndSync({ engine: eng }, "已切换至已配置的 AI 引擎");
  }
});

saveAiBtn.addEventListener("click", () => {
  const eng = normalizeEngine(engineSelect.value);
  persistAndSync(
    {
      engine: eng,
      aiProfiles: {
        [eng]: {
          apiKey: aiApiKey.value.trim(),
          baseUrl: aiBaseUrl.value.trim(),
          model: aiModel.value.trim()
        }
      }
    },
    "AI 配置已保存并生效"
  );
});

testEngineBtn.addEventListener("click", async () => {
  showStatus("正在测试连接...");
  const eng = normalizeEngine(engineSelect.value);
  await persistAndSync(
    {
      engine: eng,
      aiProfiles: {
        [eng]: {
          apiKey: aiApiKey.value.trim(),
          baseUrl: aiBaseUrl.value.trim(),
          model: aiModel.value.trim()
        }
      }
    },
    ""
  );
  const resp = await chrome.runtime.sendMessage({ type: "TEST_ENGINE" });
  if (resp?.ok) {
    showStatus(`连接成功 · ${resp.latencyMs || 0}ms · ${resp.sample}`);
  } else {
    showStatus(resp?.error || "连接失败，请检查 Key", true);
  }
});

autoDomainCheck.addEventListener("change", async () => {
  if (!currentHostname || !currentSettings) return;
  const list = new Set(currentSettings.autoTranslateDomains || []);
  if (autoDomainCheck.checked) list.add(currentHostname);
  else list.delete(currentHostname);
  await persistAndSync(
    { autoTranslateDomains: Array.from(list) },
    autoDomainCheck.checked ? `已设为自动翻译 ${currentHostname}` : "已取消该站自动翻译"
  );
});

selectionCheck.addEventListener("change", () => {
  persistAndSync(
    { enableSelectionTranslate: selectionCheck.checked },
    selectionCheck.checked ? "已开启划词即译" : "已关闭划词即译"
  );
});

glossaryCheck.addEventListener("change", () => {
  persistAndSync(
    { useGlossary: glossaryCheck.checked },
    glossaryCheck.checked ? "已开启电商术语优化" : "已关闭术语优化"
  );
});

floatingBtnCheck.addEventListener("change", () => {
  syncFloatingScaleUI(currentSettings?.floatingScale ?? 1);
  persistAndSync(
    { showFloatingBtn: floatingBtnCheck.checked },
    floatingBtnCheck.checked ? "已显示悬浮球" : "已隐藏悬浮球"
  );
});

floatingScaleRange?.addEventListener("input", () => {
  const pct = Number(floatingScaleRange.value) || 100;
  if (floatingScaleVal) floatingScaleVal.textContent = `${pct}%`;
  if (currentTabId && isInjectableUrl(currentTabUrl)) {
    chrome.tabs.sendMessage(
      currentTabId,
      {
        type: "PREVIEW_FLOATING_SCALE",
        scale: pct / 100
      },
      { frameId: 0 }
    ).catch(() => {});
  }
});

floatingScaleRange?.addEventListener("change", () => {
  const pct = Number(floatingScaleRange.value) || 100;
  persistAndSync({ floatingScale: pct / 100 }, `悬浮球大小已设为 ${pct}%`);
});

floatingScaleRange?.addEventListener("dblclick", () => {
  syncFloatingScaleUI(1);
  persistAndSync({ floatingScale: 1 }, "悬浮球大小已恢复 100%");
});

rescanVideoBtn?.addEventListener("click", async () => {
  if (rescanVideoText) rescanVideoText.textContent = "深度扫描中...";
  await refreshTabVideos(true);
  if (rescanVideoText) rescanVideoText.textContent = "深度扫描当前页视频";
  showStatus("已完成全框架与流媒体扫描");
});

clearVideoBtn?.addEventListener("click", async () => {
  if (currentTabId) {
    let origin = "";
    try { origin = new URL(currentTabUrl).origin; } catch {}
    await chrome.runtime.sendMessage({ type: "CLEAR_TAB_VIDEOS", tabId: currentTabId, origin }).catch(() => {});
  }
  renderVideoList([], 0);
  showStatus("已清空当前页视频列表");
});

toggleGlossaryEditor.addEventListener("click", () => {
  const hidden = customGlossaryBox.classList.toggle("hidden");
  glossaryChevron.textContent = hidden ? "展开 ›" : "收起 ⌄";
});

saveGlossaryBtn.addEventListener("click", () => {
  persistAndSync(
    { customGlossary: customGlossaryInput.value },
    "自定义术语表已保存并生效"
  );
});

const openGuidePage = () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("guide.html") });
};

openGuideBtn?.addEventListener("click", openGuidePage);
popupBrandLink?.addEventListener("click", openGuidePage);

openOptionsBtn?.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

clearCacheBtn?.addEventListener("click", async () => {
  try {
    const res = await chrome.runtime.sendMessage({ type: "CLEAR_CACHE" });
    if (res?.ok) {
      updateCacheBadge(0);
      showStatus("已清空本地译文缓存");
    }
  } catch {
    showStatus("清空失败", true);
  }
});

init();
