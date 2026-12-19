const SVG_NS = 'http://www.w3.org/2000/svg';

export const PROVIDER_ICON_SPECS = Object.freeze({
  antigravity: Object.freeze({
    viewBox: '0 0 24 24',
    fill: '#7cb6ff',
    shapes: Object.freeze([
      Object.freeze({
        tag: 'path',
        attrs: Object.freeze({
          d: 'M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10z',
        }),
      }),
    ]),
  }),
  codex: Object.freeze({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: '#5ce1b0',
    strokeWidth: '2.2',
    shapes: Object.freeze([
      Object.freeze({
        tag: 'rect',
        attrs: Object.freeze({ x: '3', y: '4', width: '18', height: '16', rx: '4' }),
      }),
      Object.freeze({
        tag: 'path',
        attrs: Object.freeze({
          d: 'm8 10 3 2-3 2m5 0h3',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
      }),
    ]),
  }),
  claude: Object.freeze({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: '#f7b96b',
    strokeWidth: '2.2',
    strokeLinecap: 'round',
    shapes: Object.freeze([
      Object.freeze({
        tag: 'path',
        attrs: Object.freeze({
          d: 'M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4',
        }),
      }),
    ]),
  }),
  other: Object.freeze({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: '#9aa9ba',
    strokeWidth: '2',
    shapes: Object.freeze([
      Object.freeze({
        tag: 'circle',
        attrs: Object.freeze({ cx: '12', cy: '12', r: '7' }),
      }),
      Object.freeze({
        tag: 'circle',
        attrs: Object.freeze({ cx: '12', cy: '12', r: '2.2', fill: '#9aa9ba', stroke: 'none' }),
      }),
    ]),
  }),
});

function svgNode(doc, tag, attrs) {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name.toLowerCase() === 'style') continue;
    if (value !== undefined && value !== null) node.setAttribute(name, String(value));
  }
  return node;
}

export function normalizeIconProvider(provider) {
  const key = String(provider || '').trim().toLowerCase();
  if (key === 'antigravity' || key === 'gemini' || key === 'google') return 'antigravity';
  if (key === 'codex' || key === 'openai') return 'codex';
  if (key === 'claude' || key === 'anthropic') return 'claude';
  return 'other';
}

/** Build the Upshot logo glyph using DOM SVG elements. */
export function createUpshotLogo(doc = globalThis.document) {
  const svg = svgNode(doc, 'svg', {
    viewBox: '0 0 512 512',
    'aria-hidden': 'true',
  });
  svg.append(
    svgNode(doc, 'path', {
      d: 'M152 214V306a104 104 0 0 0 208 0V236',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '48',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
    svgNode(doc, 'circle', {
      class: 'dot-accent',
      cx: '360',
      cy: '132',
      r: '54',
    }),
  );
  return svg;
}

/** Build a provider icon SVG element for codex, claude, antigravity, or other. */
export function createProviderIcon(provider, doc = globalThis.document) {
  const key = normalizeIconProvider(provider);
  const spec = PROVIDER_ICON_SPECS[key] ?? PROVIDER_ICON_SPECS.other;
  const attrs = {
    class: 'prov-icon',
    viewBox: spec.viewBox,
    'aria-hidden': 'true',
  };
  if (spec.fill !== undefined) attrs.fill = spec.fill;
  if (spec.stroke !== undefined) attrs.stroke = spec.stroke;
  if (spec.strokeWidth !== undefined) attrs['stroke-width'] = spec.strokeWidth;
  if (spec.strokeLinecap !== undefined) attrs['stroke-linecap'] = spec.strokeLinecap;
  const svg = svgNode(doc, 'svg', attrs);
  for (const shape of spec.shapes) {
    svg.append(svgNode(doc, shape.tag, shape.attrs));
  }
  return svg;
}

/** Build an Expand All chevrons SVG icon using DOM SVG elements. */
export function createExpandAllIcon(doc = globalThis.document) {
  const svg = svgNode(doc, 'svg', {
    class: 'tl-action-icon',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  });
  svg.append(
    svgNode(doc, 'path', { d: 'M7 8l5-4 5 4' }),
    svgNode(doc, 'path', { d: 'M7 16l5 4 5-4' }),
  );
  return svg;
}

/** Build a Collapse All chevrons SVG icon using DOM SVG elements. */
export function createCollapseAllIcon(doc = globalThis.document) {
  const svg = svgNode(doc, 'svg', {
    class: 'tl-action-icon',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  });
  svg.append(
    svgNode(doc, 'path', { d: 'M7 5l5 4 5-4' }),
    svgNode(doc, 'path', { d: 'M7 19l5-4 5 4' }),
  );
  return svg;
}
