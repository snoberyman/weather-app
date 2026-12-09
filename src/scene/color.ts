// Small colour helpers for the scene: WCAG contrast (used by the palette tests
// to prove every scene keeps the hero readable), linear blending (used for the
// palette cross-fade and for the "sky behind the thickest fog" check), and an
// rgba() formatter for canvas fills. Colours are #rrggbb strings throughout.

type Rgb = [number, number, number];

function parse(hex: string): Rgb {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const toHex = (rgb: Rgb) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// WCAG 2 relative luminance: undo the sRGB transfer curve, then weight the
// channels by how bright each looks to the eye.
function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// Straight per-channel blend in sRGB, the same maths the canvas uses when it
// composites a translucent fill, so mix(sky, mist, a) is what fog of alpha `a`
// actually puts on screen.
export function mix(a: string, b: string, t: number): string {
  const k = Math.min(1, Math.max(0, t));
  const ca = parse(a);
  const cb = parse(b);
  return toHex([0, 1, 2].map((i) => ca[i] + (cb[i] - ca[i]) * k) as Rgb);
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parse(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
