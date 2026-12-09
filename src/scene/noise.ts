// Browser-generated noise textures for clouds and fog. The browser's SVG
// `feTurbulence` filter makes Perlin-style fractal noise for free, and
// `stitchTiles='stitch'` makes the tile wrap seamlessly left to right, so a
// layer can drift forever by redrawing one tile side by side.
//
// Each texture is rasterised exactly once: the SVG is decoded, its noise is read
// back and reshaped per pixel (posterised into a few flat opacity steps, so
// clouds and fog read as printed shapes rather than photographic vapour), and
// the result is kept as an ImageBitmap. Per frame the layers only blit it.

export interface NoiseSpec {
  width: number; // tile size in px
  height: number;
  freqX: number; // feTurbulence baseFrequency; low values give large shapes
  freqY: number;
  octaves: number;
  seed: number;
  // Turns a raw noise value (about 0.2..0.8, centred on 0.5) and the pixel's
  // vertical position in the tile (0 top, 1 bottom) into an alpha 0..1.
  shape: (noise: number, y: number) => number;
}

function turbulenceSvg({ width, height, freqX, freqY, octaves, seed }: NoiseSpec): string {
  // sRGB interpolation keeps the raw noise values; the default linearRGB would
  // darken them. The colour matrix copies the red noise channel into grey with
  // full alpha, so the readback is one clean value per pixel.
  return `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}'>
<filter id='n' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>
<feTurbulence type='fractalNoise' baseFrequency='${freqX} ${freqY}' numOctaves='${octaves}' seed='${seed}' stitchTiles='stitch'/>
<feColorMatrix values='1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 1'/>
</filter>
<rect width='100%' height='100%' filter='url(#n)'/>
</svg>`;
}

// Box blur, one horizontal and one vertical pass. Horizontally it wraps, so a
// seamless tile stays seamless; vertically it clamps, as the tile's top and
// bottom never meet. Chrome's turbulence carries fine grain that a hard
// threshold turns into hair-like hatching along every edge; blurring first
// leaves only the large shapes, which posterise into clean outlines.
// Each pass keeps a running sum, adding the sample entering the window and
// dropping the one leaving it, so the cost does not grow with the radius.
export function blurWrapX(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const n = 2 * r + 1;
  const tmp = new Float32Array(src.length);
  const wrap = (x: number) => ((x % w) + w) % w;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[row + wrap(k)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / n;
      sum += src[row + wrap(x + r + 1)] - src[row + wrap(x - r)];
    }
  }
  const out = new Float32Array(src.length);
  const clampY = (y: number) => Math.min(h - 1, Math.max(0, y));
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[clampY(k) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n;
      sum += tmp[clampY(y + r + 1) * w + x] - tmp[clampY(y - r) * w + x];
    }
  }
  return out;
}

const BLUR_RADIUS = 4;

export async function rasteriseNoise(spec: NoiseSpec): Promise<CanvasImageSource | null> {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(turbulenceSvg(spec));
  try {
    await img.decode();
  } catch {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);

  const data = ctx.getImageData(0, 0, spec.width, spec.height);
  const px = data.data;
  const raw = new Float32Array(spec.width * spec.height);
  for (let j = 0; j < raw.length; j++) raw[j] = px[j * 4] / 255;
  const noise = blurWrapX(raw, spec.width, spec.height, BLUR_RADIUS);
  for (let y = 0; y < spec.height; y++) {
    const fy = y / (spec.height - 1);
    for (let x = 0; x < spec.width; x++) {
      const j = y * spec.width + x;
      const i = j * 4;
      const a = spec.shape(noise[j], fy);
      px[i] = px[i + 1] = px[i + 2] = 255;
      px[i + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
    }
  }
  ctx.putImageData(data, 0, 0);
  return typeof createImageBitmap === 'function' ? createImageBitmap(canvas) : canvas;
}

// Maps a value onto a few flat opacity steps. The short ramp at each step edge
// (`soft`) anti-aliases the boundary instead of leaving a jagged pixel stair.
export function posterise(v: number, steps: [edge: number, alpha: number][], soft = 0.012): number {
  let a = 0;
  for (const [edge, alpha] of steps) {
    const t = Math.min(1, Math.max(0, (v - edge) / soft + 0.5));
    a += (alpha - a) * t;
  }
  return a;
}

// A white noise tile recoloured to the current palette, as a repeating
// pattern. The tint is recomputed only when the colour changes (during a
// palette cross-fade), never the noise itself.
export function createTintedPattern() {
  let canvas: HTMLCanvasElement | null = null;
  let cached: { source: CanvasImageSource; colour: string; pattern: CanvasPattern } | null = null;

  return (
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    w: number,
    h: number,
    colour: string,
  ): CanvasPattern | null => {
    if (cached && cached.source === source && cached.colour === colour) return cached.pattern;
    canvas ??= document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const tctx = canvas.getContext('2d');
    if (!tctx) return null;
    tctx.drawImage(source, 0, 0);
    // Keep the noise's alpha, replace its colour.
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = colour;
    tctx.fillRect(0, 0, w, h);
    const pattern = ctx.createPattern(canvas, 'repeat-x');
    if (!pattern) return null;
    cached = { source, colour, pattern };
    return pattern;
  };
}

// Fills a horizontal band with the tile repeated side by side, shifted by
// `offset` and stretched to the band's height. A pattern, unlike tiles drawn
// one by one, has no seams at fractional offsets: separately drawn tiles
// either leave a hairline gap or, if overlapped, a double-opacity line.
export function fillTiled(
  ctx: CanvasRenderingContext2D,
  pattern: CanvasPattern,
  offset: number,
  y: number,
  tileH: number,
  bandH: number,
  viewportW: number,
) {
  pattern.setTransform(new DOMMatrix([1, 0, 0, bandH / tileH, offset, y]));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, y, viewportW, bandH);
}

// Wind direction is where the wind comes from; clouds move the other way.
// Only the east-west part matters on screen; calm or due north/south drifts east.
export function driftDirection(windDegree: number): 1 | -1 {
  return Math.sin((windDegree * Math.PI) / 180) > 0.01 ? -1 : 1;
}

// px/s for the nearest layer; farther layers multiply by their depth factor.
export const driftSpeed = (windKph: number) => 4 + windKph * 2.2;
