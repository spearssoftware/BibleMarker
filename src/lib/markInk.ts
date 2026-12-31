/**
 * Mark ink
 *
 * Marks drawn as ink (text color, underlines, symbols) need to be readable on
 * the page, and many highlight colors are too pale for cream or too deep for
 * navy. Each color gets a CSS variable per theme: the chosen color itself where
 * it is legible, otherwise the nearest shade that is. Highlight bands and color
 * swatches keep the chosen color.
 */

import { HIGHLIGHT_COLORS, getHighlightColorHex, type HighlightColor } from '@/types/annotation';

type Rgb = [number, number, number];

function parseHex(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(v => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two `#rrggbb` colors. */
export function contrastRatio(a: string, b: string): number {
  const [la, lb] = [luminance(parseHex(a)), luminance(parseHex(b))];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** `hex`, moved toward black or white only as far as `background` requires. */
export function readableInk(hex: string, background: string, minContrast: number): string {
  const target = luminance(parseHex(background)) > 0.18 ? 0 : 255;
  const from = parseHex(hex);
  for (let step = 0; step <= 20; step++) {
    const mixed = toHex(from.map(v => v + (target - v) * (step / 20)) as Rgb);
    if (contrastRatio(mixed, background) >= minContrast) return mixed;
  }
  return target === 0 ? '#000000' : '#ffffff';
}

/** The CSS variables `applyTheme` sets, one per highlight color. */
export function markInkVariables(background: string, minContrast: number): Record<string, string> {
  return Object.fromEntries(
    (Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map(color => [
      `--mark-ink-${color}`,
      readableInk(HIGHLIGHT_COLORS[color], background, minContrast),
    ]),
  );
}

/** CSS color for a mark drawn as ink. Follows the theme without a re-render. */
export function markInk(color: string): string {
  const name = color in HIGHLIGHT_COLORS ? color : 'gray';
  return `var(--mark-ink-${name}, ${getHighlightColorHex(name)})`;
}
