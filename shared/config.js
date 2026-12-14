// DualPage v3.0 — 唯一配置真相源（Background / Popup / Options 共用）
(function (root) {
  const AI_PRESETS = {
    zhipu: { apiKey: "", baseUrl: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-flash" },
    siliconflow: { apiKey: "", baseUrl: "https://api.siliconflow.cn/v1", model: "Qwen/Qwen2.5-7B-Instruct" },
    deepseek: { apiKey: "", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
    openai: { apiKey: "", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    gemini: { apiKey: "", baseUrl: "", model: "gemini-2.0-flash" }
  };

  const FREE_ENGINES = ["google", "browser", "pollinations"];

  const DEFAULT_SETTINGS = {
    engine: "google",
    targetLang: "zh-CN",
    displayMode: "bilingual",
    showFloatingBtn: true,
    floatingAutoFade: true,
    enableSelectionTranslate: true,
    useGlossary: true,
    customGlossary: "",
    autoTranslateDomains: [],
    ai: { ...AI_PRESETS.deepseek },
    aiProfiles: {
      zhipu: { ...AI_PRESETS.zhipu },
      siliconflow: { ...AI_PRESETS.siliconflow },
      deepseek: { ...AI_PRESETS.deepseek },
      openai: { ...AI_PRESETS.openai },
      gemini: { ...AI_PRESETS.gemini }
    }
  };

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
    FREE_ENGINES,
    DEFAULT_SETTINGS,
    BUILTIN_GLOSSARY
  };
})(typeof self !== "undefined" ? self : window);
