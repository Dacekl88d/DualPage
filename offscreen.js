import { pipeline, env } from "./lib/asr/transformers.web.min.js";

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL("lib/asr/");
env.backends.onnx.wasm.numThreads = 1;

const MODEL_ID = "onnx-community/moonshine-tiny-ONNX";
let transcriber = null;
let loadingPromise = null;

let activeTabId = null;
let mediaStream = null;
let playAudioCtx = null;
let asrAudioCtx = null;
let processorNode = null;
let isCapturing = false;
let isInferring = false;
let pendingPcm = null;

function sendStatus(tabId, status, text) {
  chrome.runtime.sendMessage({
    type: "LIVE_ASR_STATUS",
    tabId,
    status,
    text
  }).catch(() => {});
}

async function loadPipelineWithHost(remoteHost, device, tabId) {
  env.remoteHost = remoteHost;
  return await pipeline("automatic-speech-recognition", MODEL_ID, {
    device,
    dtype: {
      encoder_model: "fp32",
      decoder_model_merged: "q4"
    },
    progress_callback: (info) => {
      if (info?.status === "progress" && typeof info.progress === "number") {
        const pct = Math.max(1, Math.min(99, Math.round(info.progress)));
        sendStatus(tabId, "loading", `正在下载免费开源语音模型 (${pct}%) · 首次加载后会缓存到本地...`);
      } else if (info?.status === "initiate") {
        sendStatus(tabId, "loading", "正在初始化本地开源语音模型 (Moonshine)...");
      }
    }
  });
}

async function ensureTranscriber(tabId) {
  if (transcriber) return transcriber;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const preferDevice = typeof navigator !== "undefined" && navigator.gpu ? "webgpu" : "wasm";
    const hosts = ["https://huggingface.co/", "https://hf-mirror.com/"];
    let lastErr = null;

    for (const host of hosts) {
      try {
        transcriber = await loadPipelineWithHost(host, preferDevice, tabId);
        return transcriber;
      } catch (err) {
        lastErr = err;
        if (preferDevice === "webgpu") {
          try {
            transcriber = await loadPipelineWithHost(host, "wasm", tabId);
            return transcriber;
          } catch (err2) {
            lastErr = err2;
          }
        }
      }
    }
    throw lastErr || new Error("开源语音模型加载失败，请检查网络连接");
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

function mergeFloat32(chunks) {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Float32Array(len);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

function calcRms(arr) {
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i] * arr[i];
  return Math.sqrt(sum / (arr.length || 1));
}

function cleanAsrText(raw) {
  const txt = String(raw || "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\((?:music|applause|laughter|silence|inaudible)[^)]*\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (txt.length < 2) return "";
  if (/^[.,!?;:\-–—\s]+$/.test(txt)) return "";
  return txt;
}

async function runInferenceLoop(pcm) {
  if (!isCapturing || !transcriber) return;
  if (isInferring) {
    // 保留最新一段，避免推理排队导致字幕延迟越来越大
    pendingPcm = pcm;
    return;
  }

  isInferring = true;
  try {
    const out = await transcriber(pcm);
    const text = cleanAsrText(out?.text || "");
    if (text && isCapturing && activeTabId != null) {
      chrome.runtime.sendMessage({
        type: "LIVE_ASR_TEXT",
        tabId: activeTabId,
        text
      }).catch(() => {});
    }
  } catch (err) {
    console.warn("[DualPage ASR]", err);
  } finally {
    isInferring = false;
    if (pendingPcm && isCapturing) {
      const next = pendingPcm;
      pendingPcm = null;
      runInferenceLoop(next);
    }
  }
}

function stopCapture() {
  isCapturing = false;
  pendingPcm = null;
  if (processorNode) {
    try {
      processorNode.disconnect();
    } catch {}
    processorNode = null;
  }
  if (asrAudioCtx) {
    asrAudioCtx.close().catch(() => {});
    asrAudioCtx = null;
  }
  if (playAudioCtx) {
    playAudioCtx.close().catch(() => {});
    playAudioCtx = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {}
    });
    mediaStream = null;
  }
  activeTabId = null;
}

async function startCapture(streamId, tabId) {
  stopCapture();
  activeTabId = tabId;
  isCapturing = true;

  try {
    sendStatus(tabId, "loading", "正在连接网页音频并加载免费开源语音模型...");

    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: "tab",
          chromeMediaSourceId: streamId
        }
      },
      video: false
    });

    // 1. 将捕获的音频回放给扬声器，确保用户正常听到视频声音
    playAudioCtx = new AudioContext();
    const playSource = playAudioCtx.createMediaStreamSource(mediaStream);
    playSource.connect(playAudioCtx.destination);

    // 2. 加载开源本地语音模型（Moonshine ONNX，首次下载后缓存）
    await ensureTranscriber(tabId);
    if (!isCapturing) return;

    // 3. 16kHz 单声道采样 + 轻量 VAD 切句
    const SAMPLE_RATE = 16000;
    asrAudioCtx = new AudioContext({ sampleRate: SAMPLE_RATE });
    const asrSource = asrAudioCtx.createMediaStreamSource(mediaStream);
    processorNode = asrAudioCtx.createScriptProcessor(4096, 1, 1);
    const muteGain = asrAudioCtx.createGain();
    muteGain.gain.value = 0;

    let speechChunks = [];
    let speechSamples = 0;
    let silenceSamples = 0;
    let hasVoiceInBuffer = false;

    const RMS_THRESHOLD = 0.009;
    const MIN_SPEECH_SAMPLES = SAMPLE_RATE * 1.6;
    const MAX_CHUNK_SAMPLES = SAMPLE_RATE * 4.2;
    const SILENCE_CUT_SAMPLES = SAMPLE_RATE * 0.55;

    processorNode.onaudioprocess = (ev) => {
      if (!isCapturing) return;
      const input = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input);
      const rms = calcRms(copy);

      if (rms >= RMS_THRESHOLD) {
        hasVoiceInBuffer = true;
        silenceSamples = 0;
        speechChunks.push(copy);
        speechSamples += copy.length;
      } else if (hasVoiceInBuffer) {
        speechChunks.push(copy);
        speechSamples += copy.length;
        silenceSamples += copy.length;
      }

      const shouldFlush =
        hasVoiceInBuffer &&
        (speechSamples >= MAX_CHUNK_SAMPLES ||
          (speechSamples >= MIN_SPEECH_SAMPLES && silenceSamples >= SILENCE_CUT_SAMPLES));

      if (shouldFlush) {
        const pcm = mergeFloat32(speechChunks);
        speechChunks = [];
        speechSamples = 0;
        silenceSamples = 0;
        hasVoiceInBuffer = false;
        runInferenceLoop(pcm);
      }
    };

    asrSource.connect(processorNode);
    processorNode.connect(muteGain);
    muteGain.connect(asrAudioCtx.destination);

    sendStatus(tabId, "ready", "免费开源语音听译已启动 · 正在聆听视频声音...");
  } catch (err) {
    const msg = err?.message || String(err);
    sendStatus(tabId, "error", `语音听译启动失败：${msg}`);
    stopCapture();
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "START_OFFSCREEN_ASR") {
    startCapture(message.streamId, message.tabId);
    sendResponse({ ok: true });
    return true;
  }
  if (message.type === "STOP_OFFSCREEN_ASR") {
    stopCapture();
    sendResponse({ ok: true });
    return true;
  }
});
