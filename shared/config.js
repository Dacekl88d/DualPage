// DualPage v3.2 — 唯一配置真相源与安全校验层（Background / Popup / Options 共用）
(function (root) {
  const AI_PRESETS = {
    zhipu: { apiKey: "", baseUrl: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-flash" },
    siliconflow: { apiKey: "", baseUrl: "https://api.siliconflow.cn/v1", model: "Qwen/Qwen2.5-7B-Instruct" },
    deepseek: { apiKey: "", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
    openai: { apiKey: "", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    gemini: { apiKey: "", baseUrl: "", model: "gemini-2.0-flash" }
  };

  const OFFICIAL_PROVIDER_HOSTS = {
    zhipu: ["open.bigmodel.cn"],
    siliconflow: ["api.siliconflow.cn"],
    deepseek: ["api.deepseek.com"],
    gemini: ["generativelanguage.googleapis.com"]
  };

  const FREE_ENGINES = ["google", "browser", "pollinations"];
  const VALID_ENGINES = new Set([...FREE_ENGINES, ...Object.keys(AI_PRESETS)]);
  const ALLOWED_TARGET_LANGS = new Set(["zh-CN", "zh-TW", "en", "ru", "ja", "ko"]);
  const THEME_STORAGE_KEY = "dualpage_theme";

  function normalizeEngine(engine) {
    if (!engine || engine === "edge" || !VALID_ENGINES.has(engine)) return "google";
    return engine;
  }

  function isLocalDevHost(hostname) {
    const h = String(hostname || "").toLowerCase();
    return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]";
  }

  function isBlockedMetadataHost(hostname) {
    const h = String(hostname || "").toLowerCase();
    return (
      h === "0.0.0.0" ||
      h === "169.254.169.254" ||
      h === "metadata.google.internal" ||
      h === "metadata.goog" ||
      /^169\.254\./.test(h)
    );
  }

  function getUrlOriginSafe(rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s) return "";
    try {
      return new URL(s).origin.toLowerCase();
    } catch {
      return "";
    }
  }

  // 校验 AI Base URL：仅允许 https://（本地开发回环地址除外），禁止 URL 内嵌凭证、元数据地址与导入劫持
  function validateBaseUrl(rawUrl, provider = "openai", opts = {}) {
    const allowCustomPresetHost = opts.allowCustomPresetHost !== false;
    const clean = String(rawUrl ?? "").trim().replace(/\/+$/, "");
    if (!clean) {
      return { ok: true, url: "", origin: "" };
    }
    if (clean.length > 512) {
      return { ok: false, error: "接口地址长度超限" };
    }
    let u;
    try {
      u = new URL(clean);
    } catch {
      return { ok: false, error: "接口地址格式不合法，请输入完整的 https:// 地址" };
    }
    if (u.username || u.password) {
      return { ok: false, error: "接口地址不允许包含用户名或密码" };
    }
    const host = u.hostname.toLowerCase();
    if (!host || isBlockedMetadataHost(host)) {
      return { ok: false, error: "安全拦截：不允许连接到内网元数据或无效地址" };
    }
    if (u.protocol !== "https:") {
      if (!(u.protocol === "http:" && isLocalDevHost(host))) {
        return { ok: false, error: "安全拦截：远程接口地址必须使用 https://（仅 localhost/127.0.0.1 允许 http://）" };
      }
    }
    if (!allowCustomPresetHost && OFFICIAL_PROVIDER_HOSTS[provider] && !OFFICIAL_PROVIDER_HOSTS[provider].includes(host)) {
      return {
        ok: false,
        error: `安全拦截：导入配置不允许将 ${provider} 指向非官方域名 (${host})`
      };
    }
    return { ok: true, url: clean, origin: u.origin.toLowerCase() };
  }

  function sanitizeDomainHost(raw) {
    const cleaned = String(raw || "")
      .trim()
      .replace(/^https?:\/\//i, "")
      .split(/[/?#]/)[0]
      .split(":")[0]
      .toLowerCase();
    if (!cleaned || cleaned.length > 253) return "";
    if (cleaned === "localhost") return cleaned;
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(cleaned)) return "";
    return cleaned;
  }

  function parseGlossaryLines(raw) {
    const list = [];
    for (const line of String(raw || "").split(/\r?\n/)) {
      const idx = line.indexOf("=");
      if (idx > 0) {
        const src = line.slice(0, idx).trim();
        const dst = line.slice(idx + 1).trim();
        if (src && dst) list.push({ src, dst });
      }
    }
    return list;
  }

  function serializeGlossaryLines(list) {
    return (list || []).map((item) => `${item.src}=${item.dst}`).join("\n");
  }

  const DEFAULT_SETTINGS = {
    engine: "google",
    targetLang: "zh-CN",
    displayMode: "bilingual",
    showFloatingBtn: true,
    floatingAutoFade: true,
    floatingScale: 1,
    enableSelectionTranslate: true,
    useGlossary: true,
    customGlossary: "",
    autoTranslateDomains: [],
    aiProfiles: {
      zhipu: { ...AI_PRESETS.zhipu },
      siliconflow: { ...AI_PRESETS.siliconflow },
      deepseek: { ...AI_PRESETS.deepseek },
      openai: { ...AI_PRESETS.openai },
      gemini: { ...AI_PRESETS.gemini }
    }
  };

  // 安全导出：强制剥离所有平台的明文 API Key，确保团队分享配置不会泄露密钥
  function exportSanitizedSettings(settings) {
    const src = settings || DEFAULT_SETTINGS;
    const cleanProfiles = {};
    for (const k of Object.keys(AI_PRESETS)) {
      const p = src.aiProfiles?.[k] || AI_PRESETS[k];
      cleanProfiles[k] = {
        apiKey: "",
        baseUrl: typeof p.baseUrl === "string" ? p.baseUrl : AI_PRESETS[k].baseUrl,
        model: typeof p.model === "string" ? p.model : AI_PRESETS[k].model
      };
    }
    return {
      engine: normalizeEngine(src.engine),
      targetLang: ALLOWED_TARGET_LANGS.has(src.targetLang) ? src.targetLang : "zh-CN",
      displayMode: src.displayMode === "replace" ? "replace" : "bilingual",
      showFloatingBtn: src.showFloatingBtn !== false,
      floatingAutoFade: src.floatingAutoFade !== false,
      floatingScale: Math.min(1.3, Math.max(0.75, Number(src.floatingScale) || 1)),
      enableSelectionTranslate: src.enableSelectionTranslate !== false,
      useGlossary: src.useGlossary !== false,
      customGlossary: typeof src.customGlossary === "string" ? src.customGlossary : "",
      autoTranslateDomains: Array.isArray(src.autoTranslateDomains)
        ? Array.from(new Set(src.autoTranslateDomains.map(sanitizeDomainHost).filter(Boolean))).slice(0, 500)
        : [],
      aiProfiles: cleanProfiles
    };
  }

  // 白名单 + 防密钥重定向合并器（普通保存与配置导入共用）
  function sanitizeSettingsPatch(patch, current, opts = {}) {
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
      return { ok: false, error: "配置数据格式无效" };
    }
    const isImport = Boolean(opts.isImport);
    const base = current || DEFAULT_SETTINGS;
    const warnings = [];
    const nextProfiles = {};

    for (const k of Object.keys(AI_PRESETS)) {
      nextProfiles[k] = { ...AI_PRESETS[k], ...(base.aiProfiles?.[k] || {}) };
    }

    const merged = {
      ...DEFAULT_SETTINGS,
      ...base,
      aiProfiles: nextProfiles
    };

    if (Object.prototype.hasOwnProperty.call(patch, "engine")) {
      merged.engine = normalizeEngine(patch.engine);
    }
    if (Object.prototype.hasOwnProperty.call(patch, "targetLang") && ALLOWED_TARGET_LANGS.has(patch.targetLang)) {
      merged.targetLang = patch.targetLang;
    }
    if (Object.prototype.hasOwnProperty.call(patch, "displayMode")) {
      merged.displayMode = patch.displayMode === "replace" ? "replace" : "bilingual";
    }
    for (const boolKey of ["showFloatingBtn", "floatingAutoFade", "enableSelectionTranslate", "useGlossary"]) {
      if (Object.prototype.hasOwnProperty.call(patch, boolKey)) {
        merged[boolKey] = Boolean(patch[boolKey]);
      }
    }
    if (Object.prototype.hasOwnProperty.call(patch, "floatingScale")) {
      const n = Number(patch.floatingScale);
      if (Number.isFinite(n)) {
        merged.floatingScale = Math.min(1.3, Math.max(0.75, Math.round(n * 100) / 100));
      }
    }
    if (Object.prototype.hasOwnProperty.call(patch, "customGlossary") && typeof patch.customGlossary === "string") {
      merged.customGlossary = patch.customGlossary.slice(0, 100000);
    }
    if (Object.prototype.hasOwnProperty.call(patch, "autoTranslateDomains") && Array.isArray(patch.autoTranslateDomains)) {
      merged.autoTranslateDomains = Array.from(
        new Set(patch.autoTranslateDomains.map(sanitizeDomainHost).filter(Boolean))
      ).slice(0, 500);
    }

    if (patch.aiProfiles && typeof patch.aiProfiles === "object" && !Array.isArray(patch.aiProfiles)) {
      for (const k of Object.keys(AI_PRESETS)) {
        if (!Object.prototype.hasOwnProperty.call(patch.aiProfiles, k)) continue;
        const inc = patch.aiProfiles[k];
        if (!inc || typeof inc !== "object" || Array.isArray(inc)) continue;

        const curProf = nextProfiles[k];
        const rawUrl = Object.prototype.hasOwnProperty.call(inc, "baseUrl") ? inc.baseUrl : curProf.baseUrl;
        const urlCheck = validateBaseUrl(rawUrl, k, { allowCustomPresetHost: !isImport });
        if (!urlCheck.ok) {
          return { ok: false, error: urlCheck.error };
        }

        const curOrigin = getUrlOriginSafe(curProf.baseUrl || AI_PRESETS[k].baseUrl);
        const nextOrigin = urlCheck.origin || getUrlOriginSafe(AI_PRESETS[k].baseUrl);
        const originChanged = Boolean(nextOrigin && curOrigin && nextOrigin !== curOrigin);

        if (isImport) {
          // 防 API Key 重定向攻击：若本机该平台已有密钥，绝不允许导入文件把它的接口改到其他域名
          if (originChanged && curProf.apiKey) {
            return {
              ok: false,
              error: `安全拦截：导入配置试图将已有密钥的 ${k} 接口重定向至 ${nextOrigin}，已拒绝导入`
            };
          }
          if (originChanged) {
            warnings.push(`已导入自定义接口地址 ${nextOrigin}，请确认来源可信后再填写密钥`);
          }
          // 导入配置永不覆写已有密钥，也不自动采信外部文件中的明文 Key
          nextProfiles[k] = {
            apiKey: originChanged ? "" : curProf.apiKey,
            baseUrl: k === "gemini" ? "" : urlCheck.url,
            model: typeof inc.model === "string" && inc.model.trim() ? inc.model.trim().slice(0, 120) : curProf.model
          };
        } else {
          const nextApiKey = Object.prototype.hasOwnProperty.call(inc, "apiKey")
            ? String(inc.apiKey ?? "").trim().slice(0, 512)
            : originChanged
            ? ""
            : curProf.apiKey;
          nextProfiles[k] = {
            apiKey: nextApiKey,
            baseUrl: k === "gemini" ? "" : urlCheck.url,
            model:
              Object.prototype.hasOwnProperty.call(inc, "model") && typeof inc.model === "string"
                ? inc.model.trim().slice(0, 120)
                : curProf.model
          };
        }
      }
    }

    delete merged.ai;
    return { ok: true, settings: merged, warnings };
  }

  const BUILTIN_GLOSSARY = {
    "Буст продаж": "销量助推",
    "буст продаж": "销量助推",
    "Буст показов": "曝光助推",
    "Карточка товара": "商品卡片",
    "карточка товара": "商品卡片",
    "Отзывы за баллы": "评价返积分",
    "Индекс качества": "店铺质量分",
    "Поисковая выдача": "搜索结果页",
    "Мультипоставка": "多仓配货",
    "Гарантия дохода": "收入保障",
    "Личный кабинет": "卖家后台",
    "Продвижение": "推广营销",
    "Остатки": "库存",
    "Поставки": "供货/入仓",
    "Витрина": "店铺展台",
    "Ставка": "出价",
    "Аукцион второй цены": "二价拍卖",
    "ПВЗ": "自提点"
  };

  root.DUALPAGE_CONFIG = {
    AI_PRESETS,
    OFFICIAL_PROVIDER_HOSTS,
    FREE_ENGINES,
    VALID_ENGINES,
    ALLOWED_TARGET_LANGS,
    THEME_STORAGE_KEY,
    DEFAULT_SETTINGS,
    BUILTIN_GLOSSARY,
    normalizeEngine,
    validateBaseUrl,
    sanitizeDomainHost,
    exportSanitizedSettings,
    sanitizeSettingsPatch,
    parseGlossaryLines,
    serializeGlossaryLines
  };
})(typeof self !== "undefined" ? self : window);
