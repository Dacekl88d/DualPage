/* A small, local-only surprise. No inline script or HTML injection (MV3 safe). */
(() => {
  'use strict';
  const brand = document.querySelector('.topbar .brand');
  if (!brand || typeof HTMLDialogElement === 'undefined') return;
  let dialog;
  let card;
  let flipButton;
  let front;
  let back;
  let announcement;
  let returnFocus;
  let clicks = 0;
  let lastClick = 0;
  let sequence = '';
  let lastKey = 0;
  let flipped = false;
  let english = false;
  let previousOverflow = '';
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  function syncCard() {
    card.classList.toggle('is-flipped', flipped);
    front.setAttribute('aria-hidden', String(flipped));
    back.setAttribute('aria-hidden', String(!flipped));
    flipButton.textContent = english
      ? (flipped ? 'Back to the first page ↺' : 'Discover the other side ↗')
      : (flipped ? '翻回这一面 ↺' : '看看另一面 ↗');
    flipButton.setAttribute('aria-pressed', String(flipped));
  }

  function build() {
    dialog = make('dialog', 'dualpage-surprise');
    dialog.setAttribute('aria-labelledby', 'surpriseTitle');
    dialog.setAttribute('aria-describedby', 'surpriseHint');
    const close = make('button', 'surprise-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', english ? 'Close surprise' : '关闭彩蛋');
    close.addEventListener('click', () => dialog.close());
    const eyebrow = make('p', 'surprise-eyebrow', 'DUALPAGE / THE OTHER SIDE');
    const title = make('h2', 'surprise-title', english ? 'You found the other side.' : '你发现了，另一面。');
    title.id = 'surpriseTitle';
    const hint = make('p', 'surprise-hint', english ? 'A little surprise for a curious mind.' : '送给愿意多探索一下的你。');
    hint.id = 'surpriseHint';
    const scene = make('div', 'surprise-scene');
    card = make('div', 'surprise-card');
    front = make('div', 'surprise-face surprise-front');
    front.lang = 'zh-CN';
    front.append(make('span', 'surprise-page-label', '01 / 原文'), make('span', 'surprise-glyph', '阅'),
      make('p', 'surprise-quote', '世界有很多种语言，\n好奇心不需要翻译。'), make('span', 'surprise-note', '保持好奇，翻到下一页。'));
    back = make('div', 'surprise-face surprise-back');
    back.lang = 'en';
    back.append(make('span', 'surprise-page-label', '02 / ANOTHER PERSPECTIVE'), make('span', 'surprise-glyph', 'Aa'),
      make('p', 'surprise-quote', 'Many languages.\nOne curious mind.'), make('span', 'surprise-note', 'Keep reading. Keep wondering.'));
    card.append(front, back);
    scene.append(card);
    flipButton = make('button', 'surprise-flip');
    flipButton.type = 'button';
    flipButton.addEventListener('click', () => {
      flipped = !flipped;
      syncCard();
      announcement.textContent = flipped ? 'Many languages. One curious mind.' : '世界有很多种语言，好奇心不需要翻译。';
      announcement.lang = flipped ? 'en' : 'zh-CN';
    });
    announcement = make('span', 'surprise-announcement');
    announcement.setAttribute('role', 'status');
    const footer = make('p', 'surprise-footer', english ? 'Made for the joy of understanding.' : '双面阅读，也有双倍惊喜。');
    const sparks = make('div', 'surprise-sparks');
    sparks.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 8; i++) sparks.append(make('i'));
    dialog.append(close, eyebrow, title, hint, scene, flipButton, footer, announcement, sparks);
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });
    // Prevent the site's Alt+T demonstration shortcut while the modal owns focus.
    dialog.addEventListener('keydown', (event) => event.stopPropagation());
    dialog.addEventListener('close', () => {
      document.documentElement.style.overflow = previousOverflow;
      returnFocus?.focus({ preventScroll: true });
    });
    document.body.append(dialog);
  }

  function open() {
    if (dialog?.open) return;
    english = document.documentElement.lang.startsWith('en');
    // Rebuild when reopened so the copy follows the site's current language.
    dialog?.remove();
    build();
    flipped = false;
    syncCard();
    returnFocus = document.activeElement;
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    dialog.showModal();
    flipButton.focus({ preventScroll: true });
    clicks = 0;
    sequence = '';
  }

  const homepageLogo = brand.getAttribute('href')?.startsWith('#');
  brand.title = homepageLogo
    ? '连续点击 5 次，发现另一面 · Click 5 times for a surprise'
    : '输入 dualpage，发现另一面 · Type dualpage for a surprise';
  // Preserve normal logo navigation; only the fifth homepage click opens the surprise.
  if (homepageLogo) brand.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const now = performance.now();
    clicks = now - lastClick < 1400 ? clicks + 1 : 1;
    lastClick = now;
    if (clicks < 5) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open();
  }, { capture: true });

  document.addEventListener('keydown', (event) => {
    if (dialog?.open || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented ||
        event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    const now = performance.now();
    if (now - lastKey > 1800) sequence = '';
    lastKey = now;
    sequence = event.key.length === 1 ? (sequence + event.key.toLowerCase()).slice(-8) : '';
    if (sequence === 'dualpage') open();
  });
})();
