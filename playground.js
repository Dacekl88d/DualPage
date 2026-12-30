/* DualPage's interactive guide. All examples are original, preset text. */
(() => {
  'use strict';

  const samples = {
    article: {
      title: ['Morning on Lake Kawaguchi', '河口湖的清晨'],
      lead: ['At sunrise, I saw Mount Fuji twice. Once in the sky, and once in the still water.', '日出时，我看见了两座富士山。一座在天边，一座在平静的湖面上。'],
      lookup: ['still', '平静的，静止的'],
      more: ['The first fishing boat left a thin white line across the lake. For a moment, the mountain in the water disappeared.', '第一艘渔船在湖面上划出一道细细的白线。水里的那座山，消失了片刻。']
    },
    docs: {
      title: ['Read a file in Python', '用 Python 读取文件'],
      lead: ['Use a context manager to open the file. It will close the file for you, even if an error occurs.', '用上下文管理器打开文件。即使发生错误，它也会帮你关闭文件。'],
      lookup: ['context manager', '上下文管理器'],
      code: 'with open("notes.txt", encoding="utf-8") as file:\n    notes = file.read()',
      more: ['The variable notes holds the contents of the file as a string.', '变量 notes 以字符串的形式保存文件内容。']
    },
    xfeed: {
      lead: ['I took a detour on my way to the station and found a tiny bookshop under the tracks.', '去车站的路上，我绕了个弯，发现铁轨下藏着一家小书店。'],
      lookup: ['detour', '绕路，绕行'],
      more: ['The owner stamps the date on a bookmark every time you buy a book. I think I just started a new collection.', '每买一本书，店主就会在书签上盖个日期章。看来我又多了一样想收集的东西。']
    },
    wiki: {
      title: ['Why the sky looks blue', '天空为什么是蓝色的'],
      lead: ['Molecules in the atmosphere scatter short wavelengths of visible light more strongly than long wavelengths.', '大气中的分子对短波长可见光的散射作用强于长波长可见光。'],
      lookup: ['scatter', '使光线散射'],
      more: ['When the Sun is low on the horizon, its light travels a longer path through the atmosphere.', '当太阳接近地平线时，阳光需要穿过更长的一段大气层。']
    }
  };

  const fullPage = document.body.classList.contains('playground');
  const english = () => document.documentElement.lang === 'en';
  const element = (tag, text, lang, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (lang) node.lang = lang;
    if (className) node.className = className;
    return node;
  };

  function markWord(parent, word) {
    const text = parent.textContent;
    const start = text.indexOf(word);
    if (start < 0) return;
    parent.replaceChildren(text.slice(0, start), element('mark', word), text.slice(start + word.length));
  }

  function renderSample(container, scene, mode) {
    const sample = samples[scene];
    const fragment = document.createDocumentFragment();
    const paragraph = (pair, title = false) => {
      const block = element(title ? (fullPage ? 'h2' : 'h3') : 'p');
      if (mode !== 'replace') block.append(element('span', pair[0], 'en'));
      if (mode === 'bilingual' || mode === 'replace') {
        block.append(element('span', pair[1], 'zh-CN', 'translation'));
      }
      fragment.append(block);
      return block;
    };
    if (scene === 'article' && fullPage) {
      const image = element('img', '', '', 'sample-image');
      image.src = 'assets/kawaguchi.webp';
      image.width = 1440;
      image.height = 480;
      image.alt = english() ? 'Mount Fuji reflected in Lake Kawaguchi' : '富士山倒映在河口湖中';
      fragment.append(image);
    }
    if (scene === 'xfeed') {
      const author = element('div', '', '', 'byline');
      author.append(element('strong', 'DualPage'), element('span', english() ? 'Sample X post' : 'X 示例帖文'));
      fragment.append(author);
    }
    if (sample.title) paragraph(sample.title, true);
    const lead = paragraph(sample.lead);
    if (mode === 'selection') {
      markWord(lead.firstElementChild, sample.lookup[0]);
      const card = element('aside', '', '', 'definition');
      card.append(element('strong', sample.lookup[0], 'en'), element('p', sample.lookup[1], 'zh-CN'));
      fragment.append(card);
    }
    if (sample.code) {
      const pre = element('pre');
      pre.append(element('code', sample.code, 'en'));
      fragment.append(pre);
    }
    if (fullPage || scene === 'xfeed') paragraph(sample.more);
    container.replaceChildren(fragment);
  }

  // The keyboard shortcut applies only to a visible example, never to the entire website.
  const players = [];
  function registerPlayer(root, initial, update) {
    const buttons = [...root.querySelectorAll('[data-mode]')];
    const toggles = root.querySelectorAll('[data-switch]');
    const valid = buttons.some(button => button.dataset.mode === initial);
    let mode = valid ? initial : 'bilingual';
    let lastTranslation = 'bilingual';

    function setMode(next) {
      mode = next;
      if (mode !== 'orig') lastTranslation = mode;
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
      toggles.forEach(button => button.setAttribute('aria-pressed', String(mode !== 'orig')));
      update(mode);
    }
    const toggle = () => setMode(mode === 'orig' ? lastTranslation : 'orig');
    buttons.forEach(button => button.addEventListener('click', () => setMode(button.dataset.mode)));
    toggles.forEach(button => button.addEventListener('click', toggle));
    players.push({ root, toggle });
    setMode(mode);
    return () => setMode(mode);
  }

  const reader = document.querySelector('[data-reader]');
  if (reader) {
    const excerpt = reader.querySelector('.excerpt');
    let measuredWidth = 0;
    function keepReaderHeight() {
      const width = excerpt.getBoundingClientRect().width;
      if (width === measuredWidth) return;
      measuredWidth = width;
      const current = reader.dataset.reading;
      reader.dataset.reading = 'bilingual';
      excerpt.style.minHeight = '';
      excerpt.style.minHeight = excerpt.offsetHeight + 'px';
      reader.dataset.reading = current;
    }
    keepReaderHeight();
    if ('ResizeObserver' in window) new ResizeObserver(keepReaderHeight).observe(excerpt);
    else window.addEventListener('resize', keepReaderHeight);

    registerPlayer(reader, 'bilingual', mode => { reader.dataset.reading = mode; });
  }

  const stage = document.querySelector('[data-examples]');
  if (stage) {
    const query = new URLSearchParams(window.location.search);
    const requested = query.get('scene');
    const scenes = stage.querySelectorAll('[data-scene]');
    const article = document.getElementById('exampleArticle');
    const fullLink = document.getElementById('openExample');
    const initialScene = stage.querySelector('[data-scene][aria-pressed="true"]').dataset.scene;
    let scene = Object.hasOwn(samples, requested) ? requested : initialScene;

    const refresh = registerPlayer(stage, query.get('mode'), mode => {
      scenes.forEach(item => item.setAttribute('aria-pressed', String(item.dataset.scene === scene)));
      renderSample(article, scene, mode);
      if (fullLink) {
        fullLink.href = 'playground.html?' + new URLSearchParams({ scene, mode });
      } else if (fullPage && (scene !== 'article' || mode !== 'bilingual' || window.location.search)) {
        const next = new URL(window.location.href);
        next.searchParams.set('scene', scene);
        next.searchParams.set('mode', mode);
        if (next.href !== window.location.href) {
          try { window.history.replaceState(null, '', next.href); } catch { /* Local file preview. */ }
        }
      }
    });
    scenes.forEach(item => item.addEventListener('click', () => {
      scene = item.dataset.scene;
      refresh();
    }));
    document.addEventListener('dualpage:language', refresh);
  }

  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.shiftKey ||
      !e.altKey || (e.code !== 'KeyT' && e.key.toLowerCase() !== 't')) return;
    if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]')) return;
    const visible = players.map(player => {
      const box = player.root.getBoundingClientRect();
      const pixels = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
      return { player, pixels };
    }).sort((a, b) => b.pixels - a.pixels)[0];
    if (!visible || visible.pixels <= 0) return;
    e.preventDefault();
    visible.player.toggle();
  });
})();
