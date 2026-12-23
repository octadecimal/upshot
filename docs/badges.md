# Built with Upshot badges

Show that a project, welcome screen, or README was built with [Upshot](https://www.upshot-plugin.com). All four badge styles follow the palette and mark of [upshot-plugin.com](https://www.upshot-plugin.com) (`#0b0f14` obsidian, `#16233B` navy, `#F6A623` amber, `#5ce1b0` mint, and `#F4F1EA` cream) and ship as self-contained SVGs under `assets/badges/`.

## Badge gallery

| Style | Preview | Asset | Best for |
| --- | --- | --- | --- |
| **Compact Pill** | [![Built with Upshot](../assets/badges/built-with-upshot-pill.svg)](https://www.upshot-plugin.com) | [`built-with-upshot-pill.svg`](../assets/badges/built-with-upshot-pill.svg) | Dense dark footers and toolbars |
| **Workbench Split** | [![Built with Upshot](../assets/badges/built-with-upshot-split.svg)](https://www.upshot-plugin.com) | [`built-with-upshot-split.svg`](../assets/badges/built-with-upshot-split.svg) | Developer apps and welcome footers |
| **Signature Navy Card** | [![Built with Upshot](../assets/badges/built-with-upshot-card.svg)](https://www.upshot-plugin.com) | [`built-with-upshot-card.svg`](../assets/badges/built-with-upshot-card.svg) | Featured landing or about sections |
| **Warm Cream Seal** | [![Built with Upshot](../assets/badges/built-with-upshot-light.svg)](https://www.upshot-plugin.com) | [`built-with-upshot-light.svg`](../assets/badges/built-with-upshot-light.svg) | Light-themed welcome screens and docs |

## Markdown (READMEs)

Link any hosted SVG directly to `https://www.upshot-plugin.com`:

```markdown
[![Built with Upshot](https://upshot-plugin.com/assets/badges/built-with-upshot-pill.svg)](https://www.upshot-plugin.com)
```

Replace `pill` with `split`, `card`, or `light` for the other variants. For automatic dark/light switching in a GitHub README:

```html
<a href="https://www.upshot-plugin.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://upshot-plugin.com/assets/badges/built-with-upshot-split.svg">
    <img src="https://upshot-plugin.com/assets/badges/built-with-upshot-light.svg" alt="Built with Upshot">
  </picture>
</a>
```

## HTML image snippet

Copy the SVG file into your app or load it from `upshot-plugin.com`:

```html
<a href="https://www.upshot-plugin.com" target="_blank" rel="noopener noreferrer" aria-label="Built with Upshot">
  <img src="https://upshot-plugin.com/assets/badges/built-with-upshot-split.svg" width="246" height="36" alt="Built with Upshot">
</a>
```

## Interactive HTML and CSS (Workbench Split)

For web apps that want native hover transitions and crisp inline typography without an external image request:

```html
<a class="upshot-badge-split" href="https://www.upshot-plugin.com" target="_blank" rel="noopener noreferrer" title="Built with Upshot — www.upshot-plugin.com">
  <span class="upshot-badge-left">
    <svg class="upshot-badge-mark" viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#16233B"/>
      <rect x="6" y="6" width="500" height="500" rx="106" fill="none" stroke="#34476C" stroke-width="14"/>
      <path d="M168 214V298a88 88 0 0 0 176 0V172" fill="none" stroke="#F4F1EA" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="344" cy="158" r="56" fill="#16233B"/>
      <circle cx="344" cy="158" r="42" fill="#F6A623"/>
    </svg>
    <span class="upshot-badge-stack">
      <span class="upshot-badge-eyebrow">Built with</span>
      <span class="upshot-badge-name">Upshot</span>
    </span>
  </span>
  <span class="upshot-badge-right">
    <span>upshot-plugin.com</span>
    <span class="upshot-badge-arrow" aria-hidden="true">↗</span>
  </span>
</a>
```

```css
.upshot-badge-split {
  display: inline-flex;
  align-items: stretch;
  border-radius: 9px;
  overflow: hidden;
  text-decoration: none;
  background: #11171f;
  border: 1px solid rgba(210, 226, 245, 0.2);
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.34);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  transition: border-color 160ms ease, transform 140ms ease, box-shadow 160ms ease;
}
.upshot-badge-split:hover {
  border-color: rgba(92, 225, 176, 0.58);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42), 0 0 0 2px rgba(92, 225, 176, 0.12);
  transform: translateY(-1px);
}
.upshot-badge-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px 6px 8px;
  background: linear-gradient(135deg, rgba(22, 35, 59, 0.88), #11171f);
}
.upshot-badge-mark { width: 22px; height: 22px; flex: none; display: block; }
.upshot-badge-stack { display: flex; flex-direction: column; gap: 1px; text-align: left; }
.upshot-badge-eyebrow {
  font: 600 8.5px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #f7b96b;
}
.upshot-badge-name { font-size: 13px; font-weight: 700; letter-spacing: -0.02em; color: #eef3f8; line-height: 1.1; }
.upshot-badge-right {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  background: #0b0f14;
  border-left: 1px solid rgba(210, 226, 245, 0.12);
  font: 500 10.5px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: #5ce1b0;
}
.upshot-badge-arrow { transition: transform 140ms ease; }
.upshot-badge-split:hover .upshot-badge-arrow { transform: translate(1.5px, -1.5px); }
```

Trial of a docs-only change.
