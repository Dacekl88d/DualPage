# DualPage Design System (`DESIGN.md`)

## 1. Visual Theme and Atmosphere
- **Design Language**: Modern Apple / macOS & iOS native utility aesthetic — calm, tactile, translucent, and uncluttered. DualPage is a universal, zero-server browser extension for real-time bilingual web translation and web video downloading across all websites (news, docs, e-commerce, social feeds, and embedded web apps).
- **Surface Polarity**: Dual-mode native polarity adapting automatically to `prefers-color-scheme` (with explicit light/dark toggle on full-page surfaces):
  - **Light Mode**: Soft cool-neutral grouped canvas (`#F2F2F7`) with crisp white elevated cards (`#FFFFFF`) and hairline separators (`rgba(0, 0, 0, 0.08)`).
  - **Dark Mode**: True OLED black backdrop (`#000000`) with dark charcoal elevated cards (`#1C1C1E`), subtle secondary surfaces (`#242426`), and luminous hairline borders (`rgba(255, 255, 255, 0.09)`–`0.14`).
- **Materiality**: Apple Liquid Glass frosted translucency (`backdrop-filter: blur(20px–28px) saturate(180%–200%)`) reserved strictly for floating overlays (in-page floating capsule, quick popover menu, selection translation card, sticky page header) — paired with solid grouped cards inside the popup and options dashboard.
- **Brand Mark**: Bare, box-free dual overlapping skewed page vector mark (`currentColor`, zero background box/badge around the logo) paired with clean Apple-style wordmark typography. Avoid cartoon mascots, heavy black notch bars, or decorative clutter.

## 2. Color Palette and Roles

### Primary Foundation
- **System Grouped Canvas (Light)**: `#F2F2F7` — popup and options background.
- **System Grouped Canvas (Dark)**: `#000000` — OLED dark mode background.
- **Elevated Card Surface (Light / Dark)**: `#FFFFFF` / `#1C1C1E` — primary grouped settings cards, video cards, segmented control active thumb.
- **Secondary Sub-Surface (Light / Dark)**: `#FAFAFC` / `#242426` — expanded accordion trays (AI API config, custom glossary editor, provider tab bar).
- **Hairline Separator (Light / Dark)**: `rgba(0, 0, 0, 0.08)` / `rgba(255, 255, 255, 0.09)` — 0.5px card borders and row dividers.
- **Liquid Glass Capsule Fill (Light)**: `linear-gradient(180deg, rgba(255, 255, 255, 0.88), rgba(247, 247, 250, 0.80))`.
- **Liquid Glass Capsule Fill (Dark)**: `linear-gradient(180deg, rgba(44, 44, 48, 0.82), rgba(28, 28, 32, 0.82))`.

### Accent & Interactive
- **Apple System Blue (Light / Dark)**: `#0A84FF` (highlight `#389BFF`) / `#2997FF` (text/link `#64B5FF`) — primary CTA buttons, active floating capsule, inline select values, active size/mode highlights, video count badges. Avoid heavy dark navy or cobalt blues (`#0058B8`, `#0064D2`, `#190096`).
- **Blue Soft Tint (Light / Dark)**: `rgba(10, 132, 255, 0.12)` / `rgba(41, 151, 255, 0.18)` — pill action chips (`API配置`, copy/format tags, hover row highlights).
- **Neutral Pill Track (Light / Dark)**: `rgba(118, 118, 128, 0.12)` / `rgba(118, 118, 128, 0.28)` — segmented control tracks, range slider track, ghost buttons.

### Typography Hierarchy
- **Primary Ink (Light / Dark)**: `#1C1C1E` (options `#1D1D1F`) / `#F5F5F7` — headings, row labels, primary copy.
- **Secondary Ink (Light / Dark)**: `#636366` (options `#6E6E73`) / `#AEAEB2` — inactive segmented labels, ghost button text, supporting descriptions.
- **Tertiary / Metadata Ink**: `#8E8E93` (options `#86868B`) — section titles, hostname subtitle, cache status, video stats.

### Functional Status States
- **Active / Running Green (Light / Dark)**: `#34C759` / `#30D158` — active translation CTA gradient, checked iOS toggle switches.
- **Destructive / Error Red (Light / Dark)**: `#FF3B30` / `#FF453A` — hide/danger menu items, error toasts.
- **HLS / Stream Amber (Light / Dark)**: `#D97706` / `#FBBF24` on `rgba(245, 158, 11, 0.16)` — HLS `.m3u8` stream badge.

## 3. Typography Rules
- **Primary Sans Stack**: `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif` — clean native CJK + Latin rendering. Never use monospace fonts for Chinese prose or marketing pills.
- **Numeric Tabular Alignment**: `font-variant-numeric: tabular-nums` on percentages (`100%`), cache counters, video counts, file sizes, and durations.
- **Scale & Weights**:
  - **Page H1 (Options / Guide)**: `28px`, weight `700`, letter-spacing `-0.6px`, line-height `1.25`.
  - **Popup Brand Title**: `15.5px`, weight `700`, letter-spacing `-0.25px`, line-height `1.18`.
  - **Primary CTA Button**: `14.5px`, weight `600`, letter-spacing `-0.1px`.
  - **Row Label / Body**: `13.5px` (popup) / `14px` (options), weight `400`–`500`, line-height `1.5`.
  - **Floating Capsule Label**: `13px`, weight `600`, `white-space: nowrap`, native `--s` pixel scaling (`0.75`–`1.3`).
  - **Segmented Tabs / Inline Controls**: `12px`–`12.5px`, weight `500`–`600`.
  - **Section Eyebrow / Sublabel / Badge**: `10px`–`11.5px`, weight `500`–`700`, line-height `1.25`.

## 4. Component Stylings
- **Buttons**: Full-capsule `border-radius: 999px`. Primary CTA (`42px` height in popup) uses subtle top-to-bottom blue gradient, `inset 0 0.5px 0 rgba(255,255,255,0.35)` inner highlight, tactile spring press (`scale(0.965)`), and switches to green gradient with breathing status dot when translation is active.
- **Grouped Settings Cards**: `border-radius: 20px` (popup) / `16px` (options), `0.5px solid var(--sep)`, `overflow: hidden`, rows separated by inset `0.5px` horizontal hairlines (`15px` left/right inset), minimum row height `36px`, padding `5.5px 15px`.
- **Segmented Controls**: Full-capsule `999px` track (`3px` padding) with sliding elevated `--card` thumb animated via spring easing (`cubic-bezier(0.34, 1.36, 0.64, 1)`). Used for top-level `网页翻译 | 网页视频` switcher and `仅译文 | 双语对照` display mode.
- **iOS Toggle Switches**: `42px × 24px` pill track (`#E9E9EB` / `#39393D` off, `#34C759` / `#30D158` on) with `20px` white circular knob that stretches subtly on press (`width: 25px`).
- **Floating Translation Capsule (Domain Component)**: Shadow-DOM isolated `38px × --s` height pill with bare dual-page SVG logo (`17px × --s`), crisp label (`翻译` / `翻译中` / `原文`), `0.5px` vertical divider, circular 3-dot popover trigger (`28px × --s`), edge-snapping drag physics, and bottom-layer liquid sheen animation (`z-index: 0` behind `z-index: 2` text for clean CJK rendering).
- **Web Video Sniffer Card (Domain Component)**: `18px` rounded card with `48×34px` (`9px` radius) poster thumbnail, format pill (`MP4` / `HLS · M3U8` / `播放中`), resolution/size/duration metadata, title, host caption, inline progress bar for unencrypted HLS merge, and paired `一键下载` + `复制直链` pill actions.

## 5. Layout Principles
- **Popup Viewport**: Compact fixed `348px` width, `13px` outer padding, `8px`–`10px` vertical spacing between grouped sections, zero horizontal overflow, clean scrollable video list (`max-height: 365px`).
- **Options / Guide Desktop Canvas**: Centered `820px` max-width container (`1280px` desktop reference viewport), `20px` horizontal gutter, `24px` vertical section rhythm, sticky `54px` frosted navigation header.
- **Spatial Rhythm**: `4px` base grid (`4px`, `8px`, `12px`, `16px`, `20px`, `24px`) with clear visual grouping: Header → Top Mode Switcher → Primary Action Hero → Grouped Settings Cards → Compact Cache & Status Footer.
- **Motion System**: Apple deceleration curve `--ease-apple: cubic-bezier(0.22, 1, 0.36, 1)` for entrances/exits and gentle spring `--ease-spring: cubic-bezier(0.34, 1.36, 0.64, 1)` for thumbs, switches, and hover micro-interactions, always respecting `prefers-reduced-motion: reduce`.

## 6. Stitch Generation Notes
- **Atmosphere Keywords**: Apple native utility, Liquid Glass translucency, OLED dark & clean iOS light grouped surfaces, high-legibility CJK + English bilingual typography, tactile pill controls, calm zero-clutter workspace.
- **Canonical Palette**: Grouped Light `#F2F2F7`, Pure Card `#FFFFFF`, OLED Dark `#000000`, Dark Card `#1C1C1E`, Apple Blue `#0A84FF` / `#2997FF`, Active Green `#34C759` / `#30D158`, Primary Ink `#1C1C1E` / `#F5F5F7`, Secondary Ink `#8E8E93`.
- **Component Prompts**:
  - *Extension Popup (`348px`)*: Compact Apple-style grouped settings panel with a bare dual-page vector logo header, top `网页翻译 | 网页视频` capsule switcher, full-width pill CTA button, grouped `20px`-radius cards with iOS switches and sliding segmented control, and a compact cache-status pill footer.
  - *Options & API Console (`1280x800`)*: Centered `820px` Apple settings dashboard with a `54px` frosted sticky top bar, multi-provider AI engine card grid, structured glossary editor with CSV import/export, and auto-translate domain chips.
  - *Product Guide Page (`1280x800`)*: Soft, approachable Apple-inspired landing & onboarding guide for a universal bilingual web translator and video helper—using crisp system sans-serif CJK typography, subtle frosted top navigation (no hard black notch), airy low-density copy with generous vertical breathing room (`96px+` section spacing), uncluttered hero stage, and clean 3-step install cards.
