// Browser-generated noise textures for clouds and fog. The browser's SVG
// `feTurbulence` filter makes Perlin-style fractal noise for free, and
// `stitchTiles='stitch'` makes the tile wrap seamlessly left to right, so a
// layer can drift forever by redrawing one tile side by side.
//
// Each texture is rasterised exactly once, in idle time: the SVG is decoded, its
// noise is read back and reshaped per pixel (posterised into a few flat opacity steps, so
// clouds and fog read as printed shapes rather than photographic vapour), and
// the result is kept as an ImageBitmap. Per frame the layers only blit it.

export interface NoiseSpec {
  width: number // tile size in px
  height: number
  freqX: number // feTurbulence baseFrequency; low values give large shapes
  freqY: number
  octaves: number
  seed: number
  // Turns a raw noise value (about 0.2..0.8, centred on 0.5) and the pixel's
  // vertical position in the tile (0 top, 1 bottom) into an alpha 0..1.
  shape: (noise: number, y: number) => number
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
</svg>`
}

// Box blur, one horizontal and one vertical pass. Horizontally it wraps, so a
// seamless tile stays seamless; vertically it clamps, as the tile's top and
// bottom never meet. Chrome's turbulence carries fine grain that a hard
// threshold turns into hair-like hatching along every edge; blurring first
// leaves only the large shapes, which posterise into clean outlines.
// Each pass keeps a running sum, adding the sample entering the window and
// dropping the one leaving it, so the cost does not grow with the radius.
export function blurWrapX(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const n = 2 * r + 1
  const tmp = new Float32Array(src.length)
  const wrap = (x: number) => ((x % w) + w) % w
  for (let y = 0; y < h; y++) {
    const row = y * w
    let sum = 0
    for (let k = -r; k <= r; k++) sum += src[row + wrap(k)]
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / n
      sum += src[row + wrap(x + r + 1)] - src[row + wrap(x - r)]
    }
  }
  const out = new Float32Array(src.length)
  const clampY = (y: number) => Math.min(h - 1, Math.max(0, y))
  for (let x = 0; x < w; x++) {
    let sum = 0
    for (let k = -r; k <= r; k++) sum += tmp[clampY(k) * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n
      sum += tmp[clampY(y + r + 1) * w + x] - tmp[clampY(y - r) * w + x]
    }
  }
  return out
}

const BLUR_RADIUS = 4

// Resolves in the browser's next idle period, or after `timeout` ms at the
// latest so a busy page (an animating storm) still makes progress.
export function whenIdle(timeout = 100): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout })
    else setTimeout(resolve, 0)
  })
}

// Rows shaped per slice. A 1600 px row is ~1600 shape calls; 48 rows keep a
// slice to a few ms on a laptop and under ~25 ms with a 4x CPU slowdown.
const ROWS_PER_SLICE = 48

// Building a tile is ~0.7 M pixels of blur and shaping: 30-40 ms on a laptop,
// 150 ms or more on a slow phone, and five tiles back to back blocked the main
// thread for most of a second at startup. The work is therefore cut into
// slices with a yield between them (`pause`, idle time by default), so no
// slice is a long task and input stays responsive while tiles build.
// `cancelled` lets a layer that was torn down mid-build stop early.
export async function rasteriseNoise(
  spec: NoiseSpec,
  {
    pause = () => whenIdle(),
    cancelled = () => false,
  }: { pause?: () => Promise<void>; cancelled?: () => boolean } = {},
): Promise<CanvasImageSource | null> {
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(turbulenceSvg(spec))
  try {
    await img.decode()
  } catch {
    return null
  }
  if (cancelled()) return null

  const canvas = document.createElement('canvas')
  canvas.width = spec.width
  canvas.height = spec.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(img, 0, 0)

  const data = ctx.getImageData(0, 0, spec.width, spec.height)
  const px = data.data
  const raw = new Float32Array(spec.width * spec.height)
  for (let j = 0; j < raw.length; j++) raw[j] = px[j * 4] / 255
  await pause()
  if (cancelled()) return null
  const noise = blurWrapX(raw, spec.width, spec.height, BLUR_RADIUS)
  for (let y0 = 0; y0 < spec.height; y0 += ROWS_PER_SLICE) {
    await pause()
    if (cancelled()) return null
    for (let y = y0; y < Math.min(spec.height, y0 + ROWS_PER_SLICE); y++) {
      const fy = y / (spec.height - 1)
      for (let x = 0; x < spec.width; x++) {
        const j = y * spec.width + x
        const i = j * 4
        const a = spec.shape(noise[j], fy)
        px[i] = px[i + 1] = px[i + 2] = 255
        px[i + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255)
      }
    }
  }
  ctx.putImageData(data, 0, 0)
  return typeof createImageBitmap === 'function' ? createImageBitmap(canvas) : canvas
}

export type TileSet = ReturnType<typeof createTileSet>

// Tiles build in idle time and can arrive seconds after their layer is
// already meant to be showing. A layer multiplies its opacity by this factor,
// which starts at 0 when a tile arrives and rises to 1 over APPEAR_SECONDS, so
// a late tile fades in instead of snapping in at full strength. A still frame
// (reduced motion) shows it at once.
export const APPEAR_SECONDS = 1.5
export function stepAppear(
  appear: number,
  ready: boolean,
  dt: number,
  reducedMotion: boolean,
): number {
  if (!ready) return 0
  return reducedMotion ? 1 : Math.min(1, appear + dt / APPEAR_SECONDS)
}

// Frees a tile's GPU memory now rather than at garbage collection.
const closeTile = (t: CanvasImageSource | null) => {
  if (typeof ImageBitmap !== 'undefined' && t instanceof ImageBitmap) t.close()
}

// The tiles of one layer, built one after another in idle time on the first
// call to `load()`. Clouds load at once; fog loads only when a scene first
// needs it, since most visits never show fog. `ready` resolves when every
// tile exists, so a still frame drawn before then can be redrawn.
export function createTileSet(specs: NoiseSpec[]) {
  const tiles: (CanvasImageSource | null)[] = specs.map(() => null)
  let disposed = false
  let started = false
  let markReady: () => void = () => {}
  const ready = new Promise<void>((resolve) => (markReady = resolve))
  const cancelled = () => disposed

  return {
    tiles,
    ready,
    get loaded() {
      return tiles.every(Boolean)
    },
    load() {
      if (started) return
      started = true
      void (async () => {
        // Waits for idle time before the first tile too, so building never
        // competes with the first paint or the first weather request.
        await whenIdle()
        for (let i = 0; i < specs.length && !disposed; i++) {
          const tile = await rasteriseNoise(specs[i], { cancelled })
          if (!disposed) tiles[i] = tile
          else closeTile(tile)
        }
        if (!disposed) markReady()
      })()
    },
    dispose() {
      disposed = true
      tiles.forEach(closeTile)
    },
  }
}

// Maps a value onto a few flat opacity steps. The short ramp at each step edge
// (`soft`) anti-aliases the boundary instead of leaving a jagged pixel stair.
export function posterise(v: number, steps: [edge: number, alpha: number][], soft = 0.012): number {
  let a = 0
  for (const [edge, alpha] of steps) {
    const t = Math.min(1, Math.max(0, (v - edge) / soft + 0.5))
    a += (alpha - a) * t
  }
  return a
}

// A white noise tile recoloured to the current palette, as a repeating
// pattern. The tint is recomputed only when the colour changes, never the
// noise itself.
//
// During a palette cross-fade (1.8 s on load and on every city change) the
// colour changes every frame, and re-tinting means a full tile composite plus
// a new pattern for every cloud and fog band. On a phone that stuttered the
// first seconds of each transition, so while the colour is moving the tint is
// refreshed at most every RETINT_MS. Soft clouds show no visible steps at
// ten updates a second, and the final colour always lands once the fade stops.
export const RETINT_MS = 100

export function createTintedPattern(now: () => number = () => performance.now()) {
  let canvas: HTMLCanvasElement | null = null
  let cached: {
    source: CanvasImageSource
    colour: string
    pattern: CanvasPattern
    at: number
  } | null = null

  return (
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    w: number,
    h: number,
    colour: string,
  ): CanvasPattern | null => {
    if (cached && cached.source === source) {
      if (cached.colour === colour) return cached.pattern
      if (now() - cached.at < RETINT_MS) return cached.pattern
    }
    canvas ??= document.createElement('canvas')
    // Resizing a canvas reallocates it; only do so when the tile size changes.
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const tctx = canvas.getContext('2d')
    if (!tctx) return null
    tctx.globalCompositeOperation = 'copy'
    tctx.drawImage(source, 0, 0)
    // Keep the noise's alpha, replace its colour.
    tctx.globalCompositeOperation = 'source-in'
    tctx.fillStyle = colour
    tctx.fillRect(0, 0, w, h)
    tctx.globalCompositeOperation = 'source-over'
    const pattern = ctx.createPattern(canvas, 'repeat-x')
    if (!pattern) return null
    cached = { source, colour, pattern, at: now() }
    return pattern
  }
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
  pattern.setTransform(new DOMMatrix([1, 0, 0, bandH / tileH, offset, y]))
  ctx.fillStyle = pattern
  ctx.fillRect(0, y, viewportW, bandH)
}

// Wind direction is where the wind comes from; clouds move the other way.
// Only the east-west part matters on screen; calm or due north/south drifts east.
export function driftDirection(windDegree: number): 1 | -1 {
  return Math.sin((windDegree * Math.PI) / 180) > 0.01 ? -1 : 1
}

// px/s for the nearest layer; farther layers multiply by their depth factor.
export const driftSpeed = (windKph: number) => 4 + windKph * 2.2
