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
      // Only the top frame acknowledges a broadcast. Avoid restarting it twice.
      const r = await chrome.tabs.sendMessage(currentTabId, payload);
      if (!r?.ok) throw new Error("页面未响应翻译指令");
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

let activeDownloads = 0;
let scanGeneration = 0;
function attachDownload(card, acts, video) {
  const label = video.isHls ? "解析并下载" : "一键下载";
  const button = makeEl("button", "ios-vid-dl", label);
  const copy = makeEl("button", "ios-vid-copy", "复制链接");
  const bar = makeEl("div", "ios-hls-prog hidden");
  const fill = makeEl("div", "ios-hls-prog-fill");
  const status = makeEl("div", "ios-video-stat");
  const select = makeEl("select", "ios-vid-copy hidden");
  select.setAttribute("aria-label", "选择视频清晰度");
  status.setAttribute("role", "status");
  const percent = value => { fill.style.width = value + "%"; };
  let task = null;
  let variants = null;
  bar.appendChild(fill);
  copy.type = button.type = "button";
  copy.addEventListener("click", () => copyText(video.url, "已复制视频链接"));
  button.addEventListener("click", async () => {
    if (task) { task.abort(); return; }
    task = new AbortController();
    const {signal} = task;
    activeDownloads++;
    scanGeneration++;
    rescanVideoBtn.disabled = clearVideoBtn.disabled = select.disabled = true;
    button.textContent = "取消";
    status.textContent = video.isHls ? "解析中，请保持弹窗开启" : "启动中";
    bar.classList.remove("hidden");
    percent(0);
    let objectUrl;
    try {
      const title = currentTabTitle || video.label;
      let id;
      if (video.isHls) {
        const variant = variants?.[select.selectedIndex];
        const list = await DPMedia.playlist(variant?.url || video.url, signal);
        if (list.variants && !variants) {
          variants = list.variants;
          for (const item of variants) select.appendChild(makeEl("option", "", item.label));
          select.classList.remove("hidden");
          status.textContent = "请选择画质，再点击下载";
          return;
        }
        const {blob,ext} = await DPMedia.assemble(list, signal, (done,total) => {
          status.textContent = "分片 " + done + "/" + total + " · 请保持弹窗开启";
          percent(Math.floor(90*done/total));
        });
        signal.throwIfAborted();
        objectUrl = URL.createObjectURL(blob);
        const filename = sanitizeSafeName(title + (variant ? "_" + variant.label : ""), ext);
        id = await chrome.downloads.download({url:objectUrl, filename, saveAs:false});
      } else {
        const result = await chrome.runtime.sendMessage({
          type:"DOWNLOAD_VIDEO", url:video.url, ext:video.ext,
          title:title + (video.quality ? "_" + video.quality : "")
        });
        id = result?.downloadId;
      }
      if (!Number.isInteger(id)) throw new DPMedia.MediaError("无法启动下载");
      status.textContent = "正在保存";
      await DPMedia.monitor(id, signal, (received,total) => {
        const pct = total > 0 ? Math.min(99, Math.floor(100*received/total)) : null;
        status.textContent = "正在保存 " + (pct === null ? formatBytes(received) || "" : pct+"%");
        if (pct !== null) percent(video.isHls ? 90+pct/10 : pct);
      });
      status.textContent = "已保存 ✓";
    } catch (err) {
      status.textContent = signal.aborted ? "已取消下载" :
        err instanceof DPMedia.MediaError ? err.message : "保存失败，请检查浏览器下载列表";
      showStatus(status.textContent, !signal.aborted);
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      task = null;
      button.textContent = variants ? "下载所选画质" : label;
      bar.classList.add("hidden");
      select.disabled = false;
      if (--activeDownloads === 0) rescanVideoBtn.disabled = clearVideoBtn.disabled = false;
    }
  });
  acts.append(button,copy);
  card.append(select,status,bar,acts);
}

function renderVideoList(videos, blobCount, scanErr = "") {
  if (!videoList || !videoCountBadge || activeDownloads) return;
  const count = videos.length;
  videoCountBadge.textContent = String(count);
  videoCountBadge.classList.toggle("hidden", count === 0);

  if (videoPanelHint) {
    if (count > 0) videoPanelHint.textContent = `已捕获 ${count} 个视频源（请确认下载授权）`;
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
    if (v.bitrate) tags.appendChild(makeEl("span", "ios-video-stat", Math.round(v.bitrate/1000) + " kb/s"));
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
    attachDownload(card, acts, v);
    videoList.appendChild(card);
  });

  if (blobCount > 0 || (count === 0 && isStreamOnlyHost(currentHostname))) {
    const note = makeEl("div", "ios-video-note");
    note.appendChild(
      makeEl(
        "div",
        "ios-video-note-text",
        "仅支持有权下载的直链与未加密点播 HLS。无法直接保存受保护、分离或仅有 blob 的流。"
      )
    );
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
  if (activeDownloads) return;
  const request = ++scanGeneration;
  if (!currentTabId || !isInjectableUrl(currentTabUrl)) {
    renderVideoList([], 0);
    return;
  }
  try {
    if (deepScan) {
      const res = await chrome.runtime.sendMessage({ type: "SCAN_TAB_DEEP", tabId: currentTabId });
      if (request !== scanGeneration) return;
      if (res?.ok) {
        if (res.title) currentTabTitle = res.title;
        renderVideoList(res.videos || [], res.blobCount || 0, res.scanErr || "");
        return;
      }
    }
    const bgRes = await chrome.runtime.sendMessage({ type: "GET_TAB_VIDEOS", tabId: currentTabId });
    if (request !== scanGeneration) return;
    renderVideoList(bgRes?.videos || [], 0);
  } catch (e) {
    if (request === scanGeneration) renderVideoList([], 0, "页面暂不可用");
  }
}

toggleBtn.addEventListener("click", async (e) => {
  playBtnRipple(e);
  if (!currentTabId) return;
  try {
    const resp = await controlCurrentTab(pageActive ? "restore" : "start", { showToast: true });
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
  scanGeneration++;
  if (currentTabId) {
    await chrome.runtime.sendMessage({ type: "CLEAR_TAB_VIDEOS", tabId: currentTabId }).catch(() => {});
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
