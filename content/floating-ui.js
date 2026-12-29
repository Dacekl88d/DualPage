// DualPage v3.2 — 模块 2：Shadow DOM 彻底隔离的 Apple Liquid Glass 悬浮胶囊 + 流体弹簧动效 + 划词即译（零 innerHTML，100% 兼容 x.com / Google Stitch Trusted Types & CSP）
(() => {
  const DP = (window.__DP__ = window.__DP__ || {});
  if (DP.ui) return;

  const IS_TOP_FRAME = window.self === window.top;
  const SVG_NS = "http://www.w3.org/2000/svg";

  let host = null;
  let shadow = null;
  let pillRoot = null;
  let pill = null;
  let pillLabel = null;
  let quickMenu = null;
  let selChip = null;
  let selCard = null;
  let toastEl = null;
  let toastTimer = null;
  let menuOpen = false;
  let lastSelText = "";
  let isDragging = false;
  let wasBusy = false;
  let remoteBusyCount = 0;
  let mountedSignal = null;
  let selectionBound = false;

  const SHADOW_CSS = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    * {
      box-sizing: border-box;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    }

    /* ===== 根容器与边缘弹性吸附 ===== */
    .pill-root {
      position: fixed;
      right: 18px;
      bottom: 88px;
      z-index: 2147483646;
      display: inline-flex;
      align-items: center;
      pointer-events: auto;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
    }
    .pill-root.snap-anim {
      transition:
        left 0.44s cubic-bezier(0.22, 1, 0.36, 1),
        top 0.4s cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* ===== Apple Liquid Glass 悬浮胶囊（原生像素缩放 --s，任意大小文字都锐利） ===== */
    .pill {
      --s: 1;
      position: relative;
      display: inline-flex;
      align-items: center;
      height: calc(38px * var(--s));
      padding: 0 calc(4px * var(--s)) 0 calc(3px * var(--s));
      border-radius: 999px;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(247, 247, 250, 0.80) 100%);
      border: 0.5px solid rgba(0, 0, 0, 0.10);
      backdrop-filter: blur(20px) saturate(180%);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.95),
        inset 0 -0.5px 0 rgba(0, 0, 0, 0.04),
        0 10px 28px rgba(0, 0, 0, 0.12),
        0 2px 6px rgba(0, 0, 0, 0.06);
      color: #1D1D1F;
      overflow: hidden;
      isolation: isolate;
      white-space: nowrap;
      transform-origin: center;
      transition:
        height 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        padding 0.24s cubic-bezier(0.22, 1, 0.36, 1),
        transform 0.36s cubic-bezier(0.22, 1, 0.36, 1),
        opacity 0.28s ease,
        background 0.3s ease,
        border-color 0.3s ease,
        box-shadow 0.32s cubic-bezier(0.22, 1, 0.36, 1),
        color 0.25s ease;
    }

    /* 柔和高光扫光层（置于文字底层，避免 Chromium 合成层重影/乱码） */
    .pill::after {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 0;
      border-radius: inherit;
      background: linear-gradient(
        110deg,
        transparent 20%,
        rgba(255, 255, 255, 0.28) 50%,
        transparent 80%
      );
      transform: translateX(-120%);
      pointer-events: none;
      opacity: 0;
    }
    .pill.loading::after {
      opacity: 1;
      animation: dpLiquidSheen 1.45s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    }

    .pill-root.autofade .pill:not(.active):not(.loading):not(.dragging) {
      opacity: 0.74;
    }
    .pill-root.autofade:hover .pill,
    .pill-root.menu-open .pill {
      opacity: 1;
    }

    .pill:hover {
      transform: translateY(-1.5px) scale(1.028);
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.98),
        0 14px 34px rgba(0, 0, 0, 0.15),
        0 3px 8px rgba(0, 0, 0, 0.07);
    }
    .pill.pressing {
      transform: scale(0.955) !important;
      transition: transform 0.12s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .pill.dragging {
      transform: scale(1.05) !important;
      transition: box-shadow 0.2s ease, transform 0.16s cubic-bezier(0.22, 1, 0.36, 1);
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.95),
        0 20px 44px rgba(0, 0, 0, 0.22),
        0 4px 10px rgba(0, 0, 0, 0.08);
    }
    .pill.pulse-done {
      animation: dpPillPulse 0.46s cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* 激活态（Apple System Blue 液态玻璃） */
    .pill.active {
      background: linear-gradient(180deg, rgba(16, 132, 255, 0.94) 0%, rgba(0, 113, 227, 0.94) 100%);
      border-color: rgba(255, 255, 255, 0.28);
      color: #FFFFFF;
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.42),
        0 10px 28px rgba(0, 113, 227, 0.36),
        0 2px 6px rgba(0, 113, 227, 0.20);
    }
    .pill.active:hover {
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.5),
        0 14px 34px rgba(0, 113, 227, 0.44),
        0 3px 8px rgba(0, 113, 227, 0.24);
    }

    /* 翻译中（保持高级蓝绿呼吸流光，不突兀） */
    .pill.loading {
      background: linear-gradient(180deg, rgba(22, 146, 255, 0.94) 0%, rgba(10, 122, 240, 0.95) 100%);
      border-color: rgba(255, 255, 255, 0.34);
      color: #FFFFFF;
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.45),
        0 10px 28px rgba(10, 132, 255, 0.38);
    }

    /* 部分段落重试后仍失败（温和珊瑚橙提示，菜单内支持一键重试） */
    .pill.has-error {
      background: linear-gradient(180deg, rgba(245, 130, 32, 0.94) 0%, rgba(224, 92, 24, 0.95) 100%);
      border-color: rgba(255, 255, 255, 0.34);
      color: #FFFFFF;
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.42),
        0 10px 28px rgba(224, 92, 24, 0.34);
    }

    /* 主按钮区：无外框裸浮矢量 Logo + 精致文字 */
    .pill-btn {
      all: unset;
      position: relative;
      z-index: 2;
      height: calc(30px * var(--s));
      padding: 0 calc(9px * var(--s)) 0 calc(10px * var(--s));
      border-radius: 999px;
      color: inherit;
      font-size: calc(13px * var(--s));
      font-weight: 600;
      letter-spacing: 0;
      white-space: nowrap;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      gap: calc(7px * var(--s));
      cursor: grab;
      user-select: none;
    }
    .pill.dragging .pill-btn {
      cursor: grabbing;
    }

    /* 裸浮双页 Logo（无白底、无方框，锐利矢量） */
    .pill-logo-svg {
      width: calc(17px * var(--s));
      height: calc(17px * var(--s));
      display: block;
      flex-shrink: 0;
      color: inherit;
      transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), width 0.24s ease, height 0.24s ease;
    }
    .pill:hover .pill-logo-svg {
      transform: scale(1.07);
    }
    .pill.loading .pill-logo-svg {
      animation: dpLogoFloat 1.15s ease-in-out infinite;
    }
    .pill-logo-back,
    .pill-logo-front {
      transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease;
    }
    .pill.active .pill-logo-front {
      transform: translate(-1.6px, -1.6px);
    }
    .pill.active .pill-logo-back {
      transform: translate(1.6px, 1.6px);
    }

    .pill-label {
      display: inline-block;
      min-width: calc(39px * var(--s));
      text-align: center;
      line-height: 1.2;
      white-space: nowrap;
      flex-shrink: 0;
      font-family: "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    /* 极细分隔线 */
    .pill-sep {
      position: relative;
      z-index: 2;
      width: 0.5px;
      height: calc(16px * var(--s));
      background: rgba(0, 0, 0, 0.11);
      flex-shrink: 0;
      transition: background 0.25s ease, height 0.24s ease;
    }
    .pill.active .pill-sep,
    .pill.loading .pill-sep,
    .pill.has-error .pill-sep {
      background: rgba(255, 255, 255, 0.28);
    }

    /* 右侧圆形更多按钮（标准 Apple 3 点矢量图标） */
    .pill-more {
      all: unset;
      position: relative;
      z-index: 2;
      width: calc(28px * var(--s));
      height: calc(28px * var(--s));
      margin-left: calc(2px * var(--s));
      border-radius: 999px;
      color: rgba(29, 29, 31, 0.62);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition:
        background 0.2s ease,
        color 0.2s ease,
        width 0.24s ease,
        height 0.24s ease,
        transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .pill-more:hover {
      background: rgba(0, 0, 0, 0.06);
      color: #1D1D1F;
    }
    .pill-more:active {
      transform: scale(0.88);
    }
    .pill-root.menu-open .pill-more {
      background: rgba(0, 0, 0, 0.08);
      color: #1D1D1F;
    }
    .pill.active .pill-more,
    .pill.loading .pill-more,
    .pill.has-error .pill-more {
      color: rgba(255, 255, 255, 0.88);
    }
    .pill.active .pill-more:hover,
    .pill.loading .pill-more:hover,
    .pill.has-error .pill-more:hover,
    .pill-root.menu-open .pill.active .pill-more,
    .pill-root.menu-open .pill.has-error .pill-more {
      background: rgba(255, 255, 255, 0.18);
      color: #FFFFFF;
    }
    .more-svg {
      width: calc(15px * var(--s));
      height: calc(15px * var(--s));
      display: block;
      transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .pill-root.menu-open .more-svg {
      transform: rotate(90deg);
    }

    /* ===== macOS / iOS 流体弹簧 Popover 菜单（绝对定位，绝不影响胶囊自身尺寸与贴边拖动） ===== */
    .menu {
      position: absolute;
      bottom: calc(100% + 10px);
      right: 0;
      width: 192px;
      padding: 6px;
      border-radius: 16px;
      background: rgba(255, 255, 255, 0.86);
      border: 0.5px solid rgba(0, 0, 0, 0.09);
      backdrop-filter: blur(28px) saturate(200%);
      -webkit-backdrop-filter: blur(28px) saturate(200%);
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.9),
        0 18px 42px rgba(0, 0, 0, 0.16),
        0 2px 8px rgba(0, 0, 0, 0.06);
      display: flex;
      flex-direction: column;
      gap: 2px;
      opacity: 0;
      pointer-events: none;
      transform: translateY(8px) scale(0.92);
      transform-origin: bottom right;
      transition:
        opacity 0.2s cubic-bezier(0.22, 1, 0.36, 1),
        transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
      will-change: transform, opacity;
    }
    .pill-root.align-left .menu {
      right: auto;
      left: 0;
      transform-origin: bottom left;
    }
    .pill-root.menu-below .menu {
      bottom: auto;
      top: calc(100% + 10px);
      transform: translateY(-8px) scale(0.92);
      transform-origin: top right;
    }
    .pill-root.align-left.menu-below .menu {
      right: auto;
      left: 0;
      transform-origin: top left;
    }
    .menu.open {
      opacity: 1;
      pointer-events: auto;
      transform: translateY(0) scale(1);
    }

    .m-divider {
      height: 0.5px;
      margin: 4px 8px;
      background: rgba(0, 0, 0, 0.08);
    }

    .m-item {
      all: unset;
      padding: 8px 10px;
      border-radius: 10px;
      font-size: 12.5px;
      font-weight: 500;
      color: #1D1D1F;
      display: flex;
      justify-content: space-between;
      align-items: center;
      cursor: pointer;
      opacity: 0;
      transform: translateY(4px);
      transition:
        background 0.16s ease,
        color 0.16s ease,
        transform 0.26s cubic-bezier(0.22, 1, 0.36, 1),
        opacity 0.2s ease;
    }
    .menu.open .m-item {
      opacity: 1;
      transform: translateY(0);
    }
    .menu.open .m-item:nth-child(1) { transition-delay: 0.02s; }
    .menu.open .m-item:nth-child(2) { transition-delay: 0.04s; }
    .menu.open .m-item:nth-child(3) { transition-delay: 0.06s; }
    .menu.open .m-item:nth-child(5) { transition-delay: 0.08s; }
    .m-item:hover {
      background: rgba(0, 113, 227, 0.10);
    }
    .m-item:active {
      transform: scale(0.97);
    }
    .m-val {
      font-size: 11.5px;
      font-weight: 500;
      color: #86868B;
    }
    .m-val.on {
      color: #0071E3;
      font-weight: 600;
    }
    .m-item.m-danger {
      color: #FF3B30;
    }
    .m-item.m-danger:hover {
      background: rgba(255, 59, 48, 0.10);
    }

    .m-size-row {
      padding: 6px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12.5px;
      font-weight: 500;
      color: #1D1D1F;
    }
    .m-size-pills {
      display: inline-flex;
      gap: 3px;
      padding: 2px;
      border-radius: 999px;
      background: rgba(118, 118, 128, 0.14);
    }
    .m-size-btn {
      all: unset;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      color: #6E6E73;
      cursor: pointer;
      transition: background 0.18s ease, color 0.18s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .m-size-btn:hover {
      color: #1D1D1F;
    }
    .m-size-btn:active {
      transform: scale(0.92);
    }
    .m-size-btn.on {
      background: #FFFFFF;
      color: #0071E3;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
    }

    /* ===== 划词气泡 & 译文卡片（Apple 毛玻璃流体入场） ===== */
    .sel-chip {
      position: fixed;
      z-index: 2147483647;
      display: inline-flex;
      align-items: center;
      height: 32px;
      border-radius: 999px;
      background: rgba(28, 28, 30, 0.88);
      border: 0.5px solid rgba(255, 255, 255, 0.18);
      backdrop-filter: blur(22px) saturate(180%);
      -webkit-backdrop-filter: blur(22px) saturate(180%);
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.2),
        0 10px 28px rgba(0, 0, 0, 0.24);
      overflow: hidden;
      pointer-events: auto;
      animation: dpApplePop 0.26s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .chip-btn {
      all: unset;
      height: 100%;
      padding: 0 12px;
      color: #FFFFFF;
      font-size: 12.5px;
      font-weight: 500;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background 0.16s ease, transform 0.16s ease;
    }
    .chip-btn:hover {
      background: rgba(255, 255, 255, 0.12);
    }
    .chip-btn:active {
      transform: scale(0.96);
    }
    .chip-logo {
      width: 13px;
      height: 13px;
      display: block;
      opacity: 0.92;
    }

    .sel-card {
      position: fixed;
      z-index: 2147483647;
      width: 308px;
      max-width: 90vw;
      border-radius: 16px;
      background: rgba(255, 255, 255, 0.90);
      border: 0.5px solid rgba(0, 0, 0, 0.09);
      backdrop-filter: blur(28px) saturate(200%);
      -webkit-backdrop-filter: blur(28px) saturate(200%);
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.9),
        0 18px 44px rgba(0, 0, 0, 0.18),
        0 2px 8px rgba(0, 0, 0, 0.06);
      color: #1D1D1F;
      overflow: hidden;
      pointer-events: auto;
      animation: dpApplePop 0.28s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .sc-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 12px;
      border-bottom: 0.5px solid rgba(0, 0, 0, 0.08);
    }
    .sc-title {
      font-size: 12px;
      font-weight: 600;
      color: #6E6E73;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .sc-acts {
      display: flex;
      gap: 6px;
      align-items: center;
    }
    .sc-btn {
      all: unset;
      background: rgba(0, 113, 227, 0.11);
      color: #0071E3;
      font-size: 11.5px;
      font-weight: 600;
      padding: 4px 9px;
      border-radius: 999px;
      cursor: pointer;
      transition: background 0.16s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .sc-btn:hover {
      background: rgba(0, 113, 227, 0.18);
    }
    .sc-btn:active {
      transform: scale(0.94);
    }
    .sc-close {
      all: unset;
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: rgba(118, 118, 128, 0.14);
      color: #6E6E73;
      font-size: 11px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.16s ease, color 0.16s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .sc-close:hover {
      background: rgba(118, 118, 128, 0.24);
      color: #1D1D1F;
    }
    .sc-close:active {
      transform: scale(0.9);
    }
    .sc-body {
      padding: 12px 14px 14px;
      font-size: 13.5px;
      line-height: 1.58;
      max-height: 220px;
      overflow-y: auto;
      word-break: break-word;
      white-space: pre-wrap;
    }
    .sc-loading {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: #86868B;
      font-size: 12.5px;
    }
    .sc-dot {
      width: 5px;
      height: 5px;
      border-radius: 999px;
      background: #0071E3;
      animation: dpAppleDot 1.05s ease-in-out infinite;
    }
    .sc-dot:nth-child(2) { animation-delay: 0.16s; }
    .sc-dot:nth-child(3) { animation-delay: 0.32s; }

    /* ===== Dynamic Island 风格轻提示 Toast ===== */
    .toast {
      position: fixed;
      top: 18px;
      left: 50%;
      z-index: 2147483647;
      max-width: 360px;
      padding: 9px 16px;
      border-radius: 999px;
      background: rgba(24, 24, 28, 0.86);
      border: 0.5px solid rgba(255, 255, 255, 0.16);
      backdrop-filter: blur(22px) saturate(180%);
      -webkit-backdrop-filter: blur(22px) saturate(180%);
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 500;
      letter-spacing: -0.01em;
      box-shadow:
        inset 0 0.5px 0 rgba(255, 255, 255, 0.18),
        0 12px 30px rgba(0, 0, 0, 0.24);
      opacity: 0;
      pointer-events: none;
      transform: translate(-50%, -14px) scale(0.92);
      transition:
        opacity 0.22s ease,
        transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .toast.show {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
    .toast.err {
      background: rgba(255, 59, 48, 0.92);
    }

    /* ===== 深色模式（匹配 macOS Dark & X.com 纯黑/暗蓝主题） ===== */
    @media (prefers-color-scheme: dark) {
      .pill:not(.active):not(.loading) {
        background: linear-gradient(180deg, rgba(44, 44, 48, 0.82) 0%, rgba(28, 28, 32, 0.82) 100%);
        border-color: rgba(255, 255, 255, 0.16);
        color: #F5F5F7;
        box-shadow:
          inset 0 0.5px 0 rgba(255, 255, 255, 0.20),
          0 12px 30px rgba(0, 0, 0, 0.44),
          0 2px 6px rgba(0, 0, 0, 0.28);
      }
      .pill:not(.active):not(.loading) .pill-sep {
        background: rgba(255, 255, 255, 0.16);
      }
      .pill:not(.active):not(.loading) .pill-more {
        color: rgba(245, 245, 247, 0.68);
      }
      .pill:not(.active):not(.loading) .pill-more:hover,
      .pill-root.menu-open .pill:not(.active):not(.loading) .pill-more {
        background: rgba(255, 255, 255, 0.12);
        color: #FFFFFF;
      }
      .menu, .sel-card {
        background: rgba(30, 30, 34, 0.88);
        border-color: rgba(255, 255, 255, 0.14);
        color: #F5F5F7;
        box-shadow:
          inset 0 0.5px 0 rgba(255, 255, 255, 0.14),
          0 20px 46px rgba(0, 0, 0, 0.52);
      }
      .m-divider { background: rgba(255, 255, 255, 0.10); }
      .m-item { color: #F5F5F7; }
      .m-item:hover { background: rgba(10, 132, 255, 0.18); }
      .m-val { color: #98989D; }
      .m-val.on { color: #0A84FF; }
      .m-item.m-danger { color: #FF453A; }
      .m-item.m-danger:hover { background: rgba(255, 69, 58, 0.16); }
      .m-size-row { color: #F5F5F7; }
      .m-size-pills { background: rgba(255, 255, 255, 0.12); }
      .m-size-btn { color: #A1A1A6; }
      .m-size-btn:hover { color: #FFFFFF; }
      .m-size-btn.on { background: rgba(255, 255, 255, 0.18); color: #5AC8FA; }
      .sc-head { border-bottom-color: rgba(255, 255, 255, 0.10); }
      .sc-title { color: #A1A1A6; }
      .sc-btn { background: rgba(10, 132, 255, 0.20); color: #5AC8FA; }
      .sc-btn:hover { background: rgba(10, 132, 255, 0.28); }
      .sc-close { background: rgba(255, 255, 255, 0.12); color: #AEAEB2; }
      .sc-close:hover { background: rgba(255, 255, 255, 0.20); color: #FFFFFF; }
    }

    /* ===== Apple 流体动效 Keyframes ===== */
    @keyframes dpLiquidSheen {
      0% { transform: translateX(-130%); }
      100% { transform: translateX(130%); }
    }
    @keyframes dpLogoFloat {
      0%, 100% { transform: translateY(0) scale(1); opacity: 1; }
      50% { transform: translateY(-1.2px) scale(1.08); opacity: 0.84; }
    }
    @keyframes dpPillPulse {
      0% { transform: scale(1); }
      38% { transform: scale(1.055); }
      100% { transform: scale(1); }
    }
    @keyframes dpApplePop {
      0% { opacity: 0; transform: translateY(6px) scale(0.93); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes dpAppleDot {
      0%, 80%, 100% { transform: scale(0.75); opacity: 0.35; }
      40% { transform: scale(1.15); opacity: 1; }
    }

    @media (prefers-reduced-motion: reduce) {
      .pill, .menu, .m-item, .sel-chip, .sel-card, .toast, .pill-logo-svg {
        transition-duration: 0.01ms !important;
        animation: none !important;
      }
    }
  `;

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function createBtn(className, text, act) {
    const btn = createEl("button", className, text);
    btn.type = "button";
    if (act) btn.dataset.act = act;
    return btn;
  }

  function svgEl(tag, attrs = {}, cls = "") {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    if (cls) el.setAttribute("class", cls);
    return el;
  }

  // 纯净无框 DualPage 双页矢量 Logo（直接跟随 currentColor，无任何背景方框）
  function createLogoSvg(cls = "pill-logo-svg") {
    const svg = svgEl("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, cls);
    const g = svgEl("g", { transform: "translate(50 50) skewY(-20) translate(-50 -50)" });
    const back = svgEl(
      "rect",
      {
        x: "40",
        y: "44",
        width: "44",
        height: "36",
        rx: "10",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "7.5",
        opacity: "0.78"
      },
      "pill-logo-back"
    );
    const front = svgEl(
      "rect",
      {
        x: "14",
        y: "18",
        width: "46",
        height: "36",
        rx: "10",
        fill: "currentColor"
      },
      "pill-logo-front"
    );
    g.appendChild(back);
    g.appendChild(front);
    svg.appendChild(g);
    return svg;
  }

  function createMoreIconSvg() {
    const svg = svgEl("svg", { viewBox: "0 0 20 20", "aria-hidden": "true" }, "more-svg");
    for (const cx of [5, 10, 15]) {
      svg.appendChild(svgEl("circle", { cx, cy: 10, r: 1.55, fill: "currentColor" }));
    }
    return svg;
  }

  function applyShadowStyles(sr) {
    try {
      if (typeof CSSStyleSheet !== "undefined" && Array.isArray(sr.adoptedStyleSheets)) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(SHADOW_CSS);
        sr.adoptedStyleSheets = [sheet];
        return;
      }
    } catch {}
    const style = document.createElement("style");
    style.textContent = SHADOW_CSS;
    sr.appendChild(style);
  }

  function ensureHost() {
    if (host && host.isConnected && shadow) return true;
    const mountTarget = document.documentElement || document.body;
    if (!mountTarget) return false;
    document.querySelectorAll("#dualpage-ui-host").forEach((el) => el.remove());
    host = document.createElement("div");
    host.id = "dualpage-ui-host";
    host.className = "notranslate";
    host.setAttribute("translate", "no");
    host.style.cssText = "all:initial;position:fixed;inset:0;width:0;height:0;z-index:2147483646;pointer-events:none;";
    shadow = host.attachShadow({ mode: "open" });
    applyShadowStyles(shadow);
    mountTarget.appendChild(host);
    return true;
  }

  function triggerPulse() {
    if (!pill) return;
    pill.classList.remove("pulse-done");
    void pill.offsetWidth;
    pill.classList.add("pulse-done");
    setTimeout(() => pill?.classList.remove("pulse-done"), 480);
  }

  function updateDockClasses() {
    if (!pillRoot) return;
    const r = pillRoot.getBoundingClientRect();
    const isLeft = r.left + r.width / 2 < window.innerWidth / 2;
    pillRoot.classList.toggle("align-left", isLeft);
    pillRoot.classList.toggle("menu-below", r.top < 220);
  }

  function toast(msg, isErr = false) {
    if (!IS_TOP_FRAME) return;
    if (!ensureHost()) return;
    if (!toastEl || !toastEl.isConnected) {
      toastEl = createEl("div", "toast");
      shadow.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.className = isErr ? "toast err show" : "toast show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl?.classList.remove("show"), 2600);
  }

  function closeMenu() {
    menuOpen = false;
    quickMenu?.classList.remove("open");
    pillRoot?.classList.remove("menu-open");
  }

  function hideSelection() {
    selChip?.remove();
    selChip = null;
    selCard?.remove();
    selCard = null;
  }

  function positionNear(el, rect) {
    const w = el.offsetWidth || 290;
    const h = el.offsetHeight || 40;
    const left = Math.min(Math.max(10, rect.left), Math.max(10, window.innerWidth - w - 10));
    const top = rect.bottom + 8 + h < window.innerHeight ? rect.bottom + 8 : Math.max(10, rect.top - h - 8);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  async function openSelectionCard(text, rect) {
    if (!ensureHost()) return;
    hideSelection();
    selCard = createEl("div", "sel-card");
    const head = createEl("div", "sc-head");
    const title = createEl("span", "sc-title");
    title.appendChild(createLogoSvg("chip-logo"));
    title.appendChild(createEl("span", null, "DualPage 译文"));
    head.appendChild(title);

    const acts = createEl("div", "sc-acts");
    acts.appendChild(createBtn("sc-btn", "朗读", "speak"));
    acts.appendChild(createBtn("sc-btn", "复制", "copy"));
    acts.appendChild(createBtn("sc-close", "✕", "close"));
    head.appendChild(acts);

    const body = createEl("div", "sc-body");
    const loader = createEl("span", "sc-loading");
    loader.appendChild(createEl("span", "sc-dot"));
    loader.appendChild(createEl("span", "sc-dot"));
    loader.appendChild(createEl("span", "sc-dot"));
    loader.appendChild(createEl("span", null, " 翻译中"));
    body.appendChild(loader);

    selCard.appendChild(head);
    selCard.appendChild(body);
    shadow.appendChild(selCard);
    positionNear(selCard, rect);

    let translated = "";
    selCard.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "close") hideSelection();
      else if (act === "copy" && translated) {
        navigator.clipboard?.writeText(translated);
        toast("已复制译文");
      } else if (act === "speak" && translated) {
        try {
          window.speechSynthesis?.cancel();
          window.speechSynthesis?.speak(new SpeechSynthesisUtterance(translated));
        } catch {}
      }
    });

    try {
      const resp = await DP.safeSendMessage({ type: "TRANSLATE_BATCH", texts: [text] });
      if (!selCard) return;
      if (resp?.ok && resp.translations?.[0]) {
        translated = resp.translations[0];
        body.textContent = translated;
        positionNear(selCard, rect);
      } else {
        body.textContent = resp?.error || "翻译失败";
      }
    } catch (err) {
      if (selCard) body.textContent = err?.message || "翻译失败";
    }
  }

  function renderMenu() {
    const state = DP.translator.getState();
    const s = state.settings;
    if (!quickMenu || !s) return;
    const isBi = s.displayMode === "bilingual";
    const isAuto = (s.autoTranslateDomains || []).includes(window.location.hostname);
    const isX = !!DP.translator.isXSite?.();
    const failedCount = state.failedCount || 0;
    quickMenu.replaceChildren();

    if (state.isActive && failedCount > 0) {
      const retryBtn = createBtn("m-item", null, "retryFailed");
      retryBtn.title = state.lastFailureError || "点击重新翻译失败的段落";
      retryBtn.appendChild(createEl("span", null, "重试失败项"));
      retryBtn.appendChild(createEl("span", "m-val on", `${failedCount} 项`));
      quickMenu.appendChild(retryBtn);
      quickMenu.appendChild(createEl("div", "m-divider"));
    }

    const modeBtn = createBtn("m-item", null, "mode");
    modeBtn.appendChild(createEl("span", null, "显示模式"));
    modeBtn.appendChild(createEl("span", "m-val on", isBi ? "双语对照" : "仅译文"));

    const autoBtn = createBtn("m-item", null, "auto");
    autoBtn.appendChild(createEl("span", null, "自动翻译本站"));
    autoBtn.appendChild(createEl("span", isAuto ? "m-val on" : "m-val", isAuto ? "已开" : "关闭"));

    const rescanBtn = createBtn("m-item", null, "rescan");
    rescanBtn.appendChild(createEl("span", null, isX ? "X 强力重扫" : "重新扫描本页"));
    rescanBtn.appendChild(createEl("span", isX ? "m-val on" : "m-val", "刷新"));

    const curScale = clampScale(s.floatingScale);
    const sizeRow = createEl("div", "m-size-row");
    sizeRow.appendChild(createEl("span", null, "大小"));
    const sizePills = createEl("div", "m-size-pills");
    for (const [label, val] of [["小", 0.84], ["中", 1], ["大", 1.18]]) {
      const sb = createBtn(Math.abs(curScale - val) < 0.08 ? "m-size-btn on" : "m-size-btn", label, "size");
      sb.dataset.scale = String(val);
      sizePills.appendChild(sb);
    }
    sizeRow.appendChild(sizePills);

    const divider = createEl("div", "m-divider");

    const hideBtn = createBtn("m-item m-danger", null, "hide");
    hideBtn.appendChild(createEl("span", null, "隐藏悬浮球"));

    quickMenu.appendChild(modeBtn);
    quickMenu.appendChild(autoBtn);
    quickMenu.appendChild(rescanBtn);
    quickMenu.appendChild(sizeRow);
    quickMenu.appendChild(divider);
    quickMenu.appendChild(hideBtn);
  }

  function clampScale(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 1;
    return Math.min(1.3, Math.max(0.75, Math.round(n * 100) / 100));
  }

  function setScale(scale) {
    if (!pill) return;
    const s = clampScale(scale);
    pill.style.setProperty("--s", String(s));
    if (pillRoot && pillRoot.style.left && pillRoot.style.left !== "auto") {
      requestAnimationFrame(() => {
        if (!pillRoot) return;
        const r = pillRoot.getBoundingClientRect();
        const maxL = Math.max(12, window.innerWidth - r.width - 12);
        const maxT = Math.max(12, window.innerHeight - r.height - 12);
        if (r.left > maxL) pillRoot.style.left = `${Math.round(maxL)}px`;
        if (r.top > maxT) pillRoot.style.top = `${Math.round(maxT)}px`;
        updateDockClasses();
      });
    }
  }

  function setRemoteBusy(count) {
    remoteBusyCount = Math.max(0, Number(count) || 0);
    updatePill();
  }

  function updatePill() {
    if (!IS_TOP_FRAME || !pillRoot || !pill) return;
    const { isActive, inFlightBatches, pendingRetryCount, failedCount, lastFailureError, settings } = DP.translator.getState();
    if (settings && settings.showFloatingBtn === false) {
      pillRoot.style.display = "none";
      return;
    }
    pillRoot.style.display = "flex";
    pillRoot.classList.toggle("autofade", settings?.floatingAutoFade !== false);
    if (settings && settings.floatingScale != null) {
      setScale(settings.floatingScale);
    }
    const busy = inFlightBatches > 0 || (pendingRetryCount || 0) > 0 || remoteBusyCount > 0;
    const hasErr = isActive && !busy && (failedCount || 0) > 0;
    pill.classList.toggle("active", isActive && !hasErr);
    pill.classList.toggle("loading", busy);
    pill.classList.toggle("has-error", hasErr);
    if (wasBusy && !busy && isActive && !hasErr) {
      triggerPulse();
    }
    wasBusy = busy;
    const nextLabel = busy ? "翻译中" : hasErr ? "重试" : isActive ? "原文" : "翻译";
    if (pillLabel && pillLabel.textContent !== nextLabel) {
      pillLabel.textContent = nextLabel;
    }
    pill.title = hasErr
      ? `有 ${failedCount} 处翻译失败（${lastFailureError || "网络异常"}）· 点击直接重试补译`
      : "点击翻译/还原 · 拖动可贴边停靠 · Alt+T 切换";
  }

  function ensureMounted() {
    if (!IS_TOP_FRAME) return;
    if (pillRoot && pillRoot.isConnected && host && host.isConnected) return;
    if (mountedSignal && !mountedSignal.aborted) {
      mountPill(mountedSignal);
    }
  }

  function bindSelectionHandlers(signal) {
    if (selectionBound) return;
    selectionBound = true;

    document.addEventListener(
      "mouseup",
      (e) => {
        if (e.target === host) return;
        if (!IS_TOP_FRAME && (window.innerWidth < 300 || window.innerHeight < 200)) return;
        const s = DP.translator.getState().settings;
        if (s && s.enableSelectionTranslate === false) return;
        setTimeout(() => {
          const sel = window.getSelection();
          const txt = (sel?.toString() || "").trim();
          if (!txt || txt.length > 600 || !DP.translator.shouldTranslateText(txt, s?.targetLang || "zh-CN")) {
            hideSelection();
            return;
          }
          if (!sel.rangeCount) return;
          const rect = sel.getRangeAt(0).getBoundingClientRect();
          if (!rect.width && !rect.height) return;
          if (!ensureHost()) return;
          lastSelText = txt;
          hideSelection();
          selChip = createEl("div", "sel-chip");
          const cBtn = createBtn("chip-btn");
          cBtn.appendChild(createLogoSvg("chip-logo"));
          cBtn.appendChild(createEl("span", null, "划词翻译"));
          selChip.appendChild(cBtn);
          selChip.addEventListener("click", (ev) => {
            ev.stopPropagation();
            openSelectionCard(lastSelText, rect);
          });
          shadow.appendChild(selChip);
          positionNear(selChip, rect);
        }, 20);
      },
      { signal }
    );

    document.addEventListener(
      "mousedown",
      (e) => {
        if (e.target !== host) {
          hideSelection();
          closeMenu();
        }
      },
      { signal }
    );
  }

  function mountSelectionOnly(signal) {
    mountedSignal = signal;
    bindSelectionHandlers(signal);
  }

  function mountPill(signal) {
    mountedSignal = signal;
    if (!IS_TOP_FRAME) {
      bindSelectionHandlers(signal);
      return;
    }
    if (!ensureHost()) return;
    if (pillRoot && pillRoot.isConnected) {
      updatePill();
      return;
    }

    pillRoot = createEl("div", "pill-root");

    quickMenu = createEl("div", "menu");
    quickMenu.addEventListener("click", async (e) => {
      const target = e.target.closest("[data-act]");
      const act = target?.dataset.act;
      const s = DP.translator.getState().settings;
      if (!act || !s) return;
      if (act === "retryFailed") {
        closeMenu();
        triggerPulse();
        const n = DP.translator.retryFailed?.() || 0;
        toast(n > 0 ? `正在重试 ${n} 处失败段落` : "当前没有待重试项");
        return;
      }
      if (act === "size") {
        const nextScale = clampScale(target.dataset.scale);
        setScale(nextScale);
        const r = await DP.safeSendMessage({ type: "SAVE_SETTINGS", settings: { floatingScale: nextScale } });
        if (r?.ok) DP.translator.setSettings(r.settings);
        renderMenu();
        return;
      }
      if (act === "mode") {
        const next = s.displayMode === "bilingual" ? "replace" : "bilingual";
        const r = await DP.safeSendMessage({ type: "SAVE_SETTINGS", settings: { displayMode: next } });
        if (r?.ok) {
          DP.translator.setSettings(r.settings);
          renderMenu();
          if (DP.translator.getState().isActive) {
            await (DP.controller?.applySettings?.(r.settings) || DP.translator.start(r.settings));
          }
          toast(next === "bilingual" ? "已切换为双语对照" : "已切换为仅译文");
        }
      } else if (act === "auto") {
        const hostName = window.location.hostname;
        const set = new Set(s.autoTranslateDomains || []);
        const enable = !set.has(hostName);
        enable ? set.add(hostName) : set.delete(hostName);
        const r = await DP.safeSendMessage({
          type: "SAVE_SETTINGS",
          settings: { autoTranslateDomains: Array.from(set) }
        });
        if (r?.ok) {
          DP.translator.setSettings(r.settings);
          renderMenu();
          toast(enable ? `已开启自动翻译 ${hostName}` : "已取消自动翻译本站");
        }
      } else if (act === "rescan") {
        closeMenu();
        triggerPulse();
        if (DP.controller?.rescan) {
          await DP.controller.rescan();
        } else if (!DP.translator.getState().isActive) {
          await DP.translator.start();
        } else {
          DP.translator.rescan?.();
        }
        toast(DP.translator.isXSite?.() ? "已强力重扫当前 X 页面" : "已重新扫描本页");
      } else if (act === "hide") {
        closeMenu();
        pillRoot.style.display = "none";
        toast("已暂时隐藏悬浮球");
      }
    });

    pill = createEl("div", "pill");
    pill.title = "点击翻译/还原 · 拖动可贴边停靠 · Alt+T 切换";

    const btn = createBtn("pill-btn");
    btn.appendChild(createLogoSvg("pill-logo-svg"));
    pillLabel = createEl("span", "pill-label", "翻译");
    btn.appendChild(pillLabel);

    const sep = createEl("span", "pill-sep");

    const more = createBtn("pill-more");
    more.title = "快捷菜单";
    more.appendChild(createMoreIconSvg());
    more.addEventListener("pointerdown", (e) => e.stopPropagation());
    more.addEventListener("click", (e) => {
      e.stopPropagation();
      updateDockClasses();
      menuOpen = !menuOpen;
      if (menuOpen) renderMenu();
      quickMenu.classList.toggle("open", menuOpen);
      pillRoot.classList.toggle("menu-open", menuOpen);
    });

    // 丝滑拖动与弹簧贴边吸附
    let down = false;
    let dragged = false;
    let sx = 0;
    let sy = 0;
    let ol = 0;
    let ot = 0;

    const setPos = (l, t, withSnap = false) => {
      const w = pillRoot.offsetWidth || 104;
      const h = pillRoot.offsetHeight || 38;
      const clampedL = Math.min(Math.max(12, l), Math.max(12, window.innerWidth - w - 12));
      const clampedT = Math.min(Math.max(12, t), Math.max(12, window.innerHeight - h - 12));
      pillRoot.classList.toggle("snap-anim", withSnap);
      pillRoot.style.left = `${Math.round(clampedL)}px`;
      pillRoot.style.top = `${Math.round(clampedT)}px`;
      pillRoot.style.right = "auto";
      pillRoot.style.bottom = "auto";
    };

    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      down = true;
      dragged = false;
      sx = e.clientX;
      sy = e.clientY;
      const r = pillRoot.getBoundingClientRect();
      ol = r.left;
      ot = r.top;
      pillRoot.classList.remove("snap-anim");
      pill.classList.add("pressing");
      btn.setPointerCapture(e.pointerId);
    });

    btn.addEventListener("pointermove", (e) => {
      if (!down) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (!dragged && Math.hypot(dx, dy) > 4) {
        dragged = true;
        isDragging = true;
        closeMenu();
        pill.classList.remove("pressing");
        pill.classList.add("dragging");
      }
      if (dragged) setPos(ol + dx, ot + dy, false);
    });

    btn.addEventListener("pointerup", (e) => {
      if (!down) return;
      down = false;
      pill.classList.remove("pressing");
      if (btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId);
      if (dragged) {
        isDragging = false;
        pill.classList.remove("dragging");
        const r = pillRoot.getBoundingClientRect();
        const snapLeft = r.left + r.width / 2 < window.innerWidth / 2;
        const fl = snapLeft ? 14 : window.innerWidth - r.width - 14;
        setPos(fl, r.top, true);
        setTimeout(() => {
          pillRoot?.classList.remove("snap-anim");
          updateDockClasses();
          const sn = pillRoot?.getBoundingClientRect();
          if (sn) {
            DP.safeStorageSet({ dpFloatPos: { left: Math.round(sn.left), top: Math.round(sn.top) } });
          }
        }, 440);
      } else {
        closeMenu();
        triggerPulse();
        const st = DP.translator.getState();
        const busy = st.inFlightBatches > 0 || (st.pendingRetryCount || 0) > 0 || remoteBusyCount > 0;
        const hasErr = st.isActive && !busy && (st.failedCount || 0) > 0;
        if (hasErr) {
          const retried = DP.translator.retryFailed?.() || 0;
          if (DP.controller?.rescan) DP.controller.rescan();
          else DP.translator.rescan?.();
          toast(retried > 0 ? `正在重试 ${retried} 处失败段落并补译` : "正在重新扫描并补译本页");
        } else if (DP.controller?.toggle) {
          DP.controller.toggle();
        } else {
          DP.translator.toggle();
        }
      }
    });

    btn.addEventListener("pointercancel", () => {
      down = false;
      isDragging = false;
      pill.classList.remove("pressing", "dragging");
    });

    pill.appendChild(btn);
    pill.appendChild(sep);
    pill.appendChild(more);
    pillRoot.appendChild(quickMenu);
    pillRoot.appendChild(pill);
    shadow.appendChild(pillRoot);
    updatePill();
    requestAnimationFrame(updateDockClasses);

    chrome.storage.local.get("dpFloatPos", (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.dpFloatPos && typeof res.dpFloatPos.left === "number") {
        setPos(res.dpFloatPos.left, res.dpFloatPos.top, false);
        requestAnimationFrame(updateDockClasses);
      }
    });

    window.addEventListener(
      "resize",
      () => {
        if (!pillRoot || pillRoot.style.left === "") return;
        const r = pillRoot.getBoundingClientRect();
        setPos(r.left, r.top, false);
        updateDockClasses();
      },
      { passive: true, signal }
    );

    // 划词监听（绑定 AbortController 信号，重载时自动解绑）
    bindSelectionHandlers(signal);

    window.addEventListener(
      "keydown",
      (e) => {
        if (e.altKey && (e.key === "t" || e.key === "T")) {
          e.preventDefault();
          triggerPulse();
          if (DP.controller?.toggle) DP.controller.toggle();
          else DP.translator.toggle();
        } else if (e.key === "Escape") {
          hideSelection();
          closeMenu();
        }
      },
      { signal }
    );
  }

  function destroy() {
    host?.remove();
    host = null;
    shadow = null;
    pillRoot = null;
    pill = null;
    toastEl = null;
  }

  DP.ui = {
    mountPill,
    mountSelectionOnly,
    ensureMounted,
    updatePill,
    setRemoteBusy,
    setScale,
    toast,
    openSelectionCard,
    destroy
  };
})();
