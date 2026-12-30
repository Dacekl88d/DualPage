/* Website preferences only. No provider requests, account data or API keys. */
(() => {
  'use strict';

  const root = document.documentElement;
  const themeKey = 'dualpage_theme';
  const languageKey = 'dualpage-guide-lang';
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)');
  const read = key => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const save = (key, value) => {
    try { localStorage.setItem(key, value); } catch { /* Preferences are optional. */ }
  };

  let theme = read(themeKey) || read('dualpage-guide-theme');
  let english = read(languageKey) === 'en';
  const localize = (zh, en) => english ? en : zh;

  function applyTheme() {
    const dark = theme ? theme === 'dark' : systemDark?.matches;
    root.dataset.theme = dark ? 'dark' : 'light';
    document.getElementById('themeBtn')?.setAttribute('aria-pressed', String(Boolean(dark)));
  }

  applyTheme();
  systemDark?.addEventListener?.('change', applyTheme);

  document.addEventListener('DOMContentLoaded', () => {
    const byId = id => document.getElementById(id);
    const languageButton = byId('langBtn');
    const themeButton = byId('themeBtn');
    const menuButton = byId('menuBtn');
    const navigation = byId('navigation');
    const navMedia = window.matchMedia?.('(max-width: 58rem)');
    const onDemoPage = document.body.classList.contains('playground');
    const defaultTitle = document.title;
    const description = document.querySelector('meta[name="description"]');
    const defaultDescription = description.content;

    // Keep the Chinese copy directly in HTML for search, offline use and no-script readers.
    const labels = [];
    for (const [field, attribute] of [['en', null], ['labelEn', 'aria-label'], ['altEn', 'alt']]) {
      const selector = '[data-' + field.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()) + ']';
      document.querySelectorAll(selector).forEach(node => {
        const chinese = attribute ? node.getAttribute(attribute) : node.textContent;
        labels.push(() => {
          const text = localize(chinese, node.dataset[field]);
          if (attribute) node.setAttribute(attribute, text);
          else node.textContent = text;
        });
      });
    }

    function refreshLanguage() {
      root.lang = english ? 'en' : 'zh-CN';
      labels.forEach(setLabel => setLabel());
      document.title = localize(defaultTitle, onDemoPage ? 'Live demo · DualPage' : 'DualPage · Translate any page you like');
      description.content = localize(defaultDescription, onDemoPage
        ? 'Try bilingual reading, translation and word lookup on four sample pages.'
        : 'Read web pages in two languages, translate individual words and manage your glossary with DualPage for Chrome and Edge.');
      languageButton.textContent = localize('EN', '中');
      languageButton.setAttribute('aria-label', localize('Switch to English', '切换为中文'));
      if (byId('copyResult')) byId('copyResult').textContent = '';
      refreshEngine();
      document.dispatchEvent(new Event('dualpage:language'));
    }

    function setMenu(open) {
      menuButton.setAttribute('aria-expanded', String(open));
      navigation.classList.toggle('is-open', open);
    }

    menuButton.addEventListener('click', () => {
      const open = menuButton.getAttribute('aria-expanded') !== 'true';
      setMenu(open);
      if (open) navigation.querySelector('a').focus({ preventScroll: true });
    });
    navigation.addEventListener('click', () => setMenu(false));
    for (const event of ['click', 'focusin']) {
      document.addEventListener(event, e => {
        if (!menuButton.contains(e.target) && !navigation.contains(e.target)) setMenu(false);
      });
    }
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menuButton.focus();
      }
    });
    navMedia?.addEventListener?.('change', () => setMenu(false));

    themeButton.addEventListener('click', () => {
      theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      save(themeKey, theme);
    });
    languageButton.addEventListener('click', () => {
      english = !english;
      save(languageKey, english ? 'en' : 'zh');
      refreshLanguage();
    });
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      theme = read(themeKey) || theme;
      english = (read(languageKey) || (english ? 'en' : 'zh')) === 'en';
      setMenu(false);
      applyTheme();
      refreshLanguage();
    });

    const word = byId('word');
    word?.addEventListener('click', () => {
      const show = word.getAttribute('aria-expanded') === 'false';
      word.setAttribute('aria-expanded', String(show));
      byId('definition').hidden = !show;
    });

    const engines = {
      google: ['使用内置 Google 翻译，无需填写 API 密钥。', 'Built-in Google Translate does not require an API key.'],
      deepseek: ['在扩展中填入 DeepSeek API 密钥。', 'Enter your DeepSeek API key in the extension settings.'],
      gemini: ['在扩展中填入 Gemini API 密钥。', 'Enter your Gemini API key in the extension settings.'],
      custom: ['在扩展中填写服务商的接口地址、模型名称和密钥。', 'Set the endpoint, model and API key in the extension.']
    };
    const engine = byId('engine');
    function refreshEngine() {
      if (engine) byId('engineNote').textContent = localize(...engines[engine.value]);
    }
    engine?.addEventListener('change', refreshEngine);

    const views = document.querySelectorAll('[data-display]');
    views.forEach(button => button.addEventListener('click', () => {
      views.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      byId('readSource').hidden = button.dataset.display !== 'both';
    }));
    const term = byId('term');
    term?.addEventListener('change', () => {
      byId('termNote').textContent = term.value === 'auth'
        ? '请妥善保管你的访问令牌。' : '模型把这句话拆成了六个词元。';
    });

    document.querySelectorAll('[data-copy]').forEach(button => {
      button.addEventListener('click', async () => {
        const result = byId('copyResult');
        const address = button.dataset.copy;
        try {
          await navigator.clipboard.writeText(address);
          result.textContent = localize('已复制 ', 'Copied ') + address;
        } catch {
          // Local file previews and some browsers do not grant clipboard access.
          const range = document.createRange();
          range.selectNodeContents(button.querySelector('code'));
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
          result.textContent = localize('请手动复制已选中的地址。', 'Please copy the selected address manually.');
        }
      });
    });

    applyTheme();
    refreshLanguage();
  });
})();
