/**
 * The extension's icon set: simple 24×24 stroke icons drawn in the current
 * text colour, used by the popup (via <Icon>) and the in-page panels (via
 * iconElement). Replaces emoji, which render inconsistently, and flag emoji,
 * which Windows shows as letters.
 */
export const ICONS = {
  search: ['M18 11a7 7 0 1 1-14 0a7 7 0 1 1 14 0', 'M20 20l-4-4'],
  eyeOff: [
    'M3 3l18 18',
    'M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.6 3.3',
    'M6.6 6.6C4.3 8.1 3 12 3 12s4 6 9 6a9 9 0 0 0 4.4-1.1',
    'M9.9 9.9a3 3 0 0 0 4.2 4.2',
  ],
  bookmark: ['M6 3h12v18l-6-4-6 4z'],
  refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
  external: [
    'M14 4h6v6',
    'M20 4l-9 9',
    'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  ],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  info: ['M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0', 'M12 11v6', 'M12 7.5h.01'],
  more: ['M12 5h.01', 'M12 12h.01', 'M12 19h.01'],
  back: ['M15 18l-6-6 6-6'],
  inbox: ['M4 13h4l2 3h4l2-3h4', 'M4 13l2-8h12l2 8v6H4z'],
  copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
  check: ['M5 12l5 5L20 7'],
} as const;

export type IconName = keyof typeof ICONS;

const SVG_NS = 'http://www.w3.org/2000/svg';

/** The shared <svg> attributes, so both renderers draw icons the same way. */
export const ICON_SVG_ATTRS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '2',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
  focusable: 'false',
} as const;

/** An icon as a DOM element, for content scripts that don't use React. */
export function iconElement(name: IconName, size = 16): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [key, value] of Object.entries(ICON_SVG_ATTRS)) svg.setAttribute(key, value);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.classList.add('kdp-icon');
  for (const d of ICONS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}
