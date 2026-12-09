// Ground fog on the front canvas, so it drifts across the lower part of the
// hero letters. Two noise layers cover the bottom 60% of the viewport, fading
// to nothing at the top of that band, and slide past each other at different
// speeds so the mist looks alive.
//
// Fog in front of text fogs the text as much as the sky, so both drift toward
// the mist colour and contrast collapses. The layer therefore paints into an
// offscreen canvas, cuts the fog back over the hero letters and the supporting
// line (a soft stencil built from the text mask), and composites the result:
// thick over open sky, thin enough over text for it to stay readable.
import { FOG_MAX_ALPHA, FOG_TEXT_ALPHA, createPaletteFade } from '../palettes';
import type { TextMask } from '../textMask';
import {
  blurWrapX,
  createTintedPattern,
  fillTiled,
  driftDirection,
  driftSpeed,
  posterise,
  createTileSet,
  type NoiseSpec,
} from '../noise';
import type { Layer } from '../engine';

const BAND = 0.6; // share of the viewport, from the bottom, that fog may cover

// Two layers at opacity o stack to 1 - (1 - o)², so each gets the o that makes
// the stack exactly FOG_MAX_ALPHA where both are solid, however they line up.
const LAYER_ALPHA = 1 - Math.sqrt(1 - FOG_MAX_ALPHA);

// Erasing with this opacity (destination-out) scales fog alpha by
// (1 - TEXT_THINNING), so the thickest fog over text is exactly FOG_TEXT_ALPHA,
// the value the palette tests check text contrast at.
export const TEXT_THINNING = 1 - FOG_TEXT_ALPHA / FOG_MAX_ALPHA;

// Stencil resolution and softness, in stencil pixels of STENCIL_CELL CSS px.
// Dilating by at least the blur radius keeps full coverage over every glyph
// pixel, with the fade happening just outside the letters.
const STENCIL_CELL = 4;
const DILATE = 3;
const BLUR = 2;
const MARGIN = DILATE + BLUR + 1; // keeps the blur from wrapping around

export interface Stencil {
  x: number; // viewport position of the top-left stencil pixel
  y: number;
  cell: number; // CSS px per stencil pixel
  cols: number;
  rows: number;
  alpha: Float32Array; // 0..1 coverage, row-major
}

// Grows every covered pixel by r in each direction (a separable max filter).
function dilate(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, src[y * w + k]);
      tmp[y * w + x] = m;
    }
  }
  const out = new Float32Array(src.length);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let m = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, tmp[k * w + x]);
      out[y * w + x] = m;
    }
  }
  return out;
}

// Where fog must thin: every solid glyph cell and every supporting-text box,
// grown and softened so the thinning has no hard edge.
export function textStencil(mask: TextMask, cell = STENCIL_CELL): Stencil {
  const boxes = mask.textBoxes;
  const pad = MARGIN * cell;
  const x0 = Math.min(mask.left, ...boxes.map((b) => b.x)) - pad;
  const y0 = Math.min(mask.top, ...boxes.map((b) => b.y)) - pad;
  const x1 = Math.max(mask.left + mask.width, ...boxes.map((b) => b.x + b.width)) + pad;
  const y1 = Math.max(mask.top + mask.height, ...boxes.map((b) => b.y + b.height)) + pad;
  const cols = Math.ceil((x1 - x0) / cell);
  const rows = Math.ceil((y1 - y0) / cell);
  const cover = new Float32Array(cols * rows);
  const mark = (px: number, py: number) => {
    cover[Math.floor((py - y0) / cell) * cols + Math.floor((px - x0) / cell)] = 1;
  };

  const s = mask.scale;
  for (let my = 0; my < mask.height / s; my++) {
    const py = mask.top + (my + 0.5) * s;
    for (let mx = 0; mx < mask.width / s; mx++) {
      const px = mask.left + (mx + 0.5) * s;
      if (mask.isSolid(px, py)) mark(px, py);
    }
  }
  for (const b of boxes) {
    for (let py = b.y; py < b.y + b.height; py += cell) {
      for (let px = b.x; px < b.x + b.width; px += cell) mark(px, py);
      mark(b.x + b.width - 0.01, py);
    }
    for (let px = b.x; px < b.x + b.width; px += cell) mark(px, b.y + b.height - 0.01);
    mark(b.x + b.width - 0.01, b.y + b.height - 0.01);
  }

  const alpha = blurWrapX(dilate(cover, cols, rows, DILATE), cols, rows, BLUR);
  return { x: x0, y: y0, cell, cols, rows, alpha };
}

function stencilCanvas(st: Stencil): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = st.cols;
  canvas.height = st.rows;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(st.cols, st.rows);
  for (let i = 0; i < st.alpha.length; i++) {
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = Math.round(Math.min(1, st.alpha[i]) * 255);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// Denser toward the ground (y = 1), posterised into three flat steps.
const fogShape = (n: number, y: number) =>
  posterise(y * 1.25 * (0.6 + (n - 0.5) * 2.4), [
    [0.28, 0.4],
    [0.5, 0.7],
    [0.75, 1],
  ]);

const spec = (seed: number, freqX: number): NoiseSpec => ({
  width: 1800,
  height: 360,
  freqX,
  freqY: freqX * 5, // long horizontal streaks, as fog lies in layers
  octaves: 3,
  seed,
  shape: fogShape,
});

const FOG_APPEAR_SECONDS = 1.5;

const LAYERS = [
  { depth: 0.3, spec: spec(5, 0.0012) },
  { depth: 0.55, spec: spec(13, 0.0019) },
];

export function createFogLayer(): Layer {
  const fade = createPaletteFade();
  const tileSet = createTileSet(LAYERS.map((l) => l.spec));
  const tiles = tileSet.tiles;
  const tints = LAYERS.map(() => createTintedPattern());
  const offsets = [0, 700];
  let colour = '';
  // Fades the fog in once its tiles exist. They are built only when fog is
  // first needed, by which time the scene's fog level may already be well
  // up; drawing at that level straight away would pop the fog in.
  let appear = 0;
  let fogCanvas: HTMLCanvasElement | null = null;
  // The stencil follows the mask: rebuilt only when the mask is, and placed
  // relative to it each frame so it scrolls with the text for free.
  let stencilFor: TextMask | null = null;
  let stencil: { canvas: HTMLCanvasElement; dx: number; dy: number; w: number; h: number } | null =
    null;

  function stencilFrom(mask: TextMask | null) {
    if (mask === stencilFor) return stencil;
    stencilFor = mask;
    stencil = null;
    if (mask) {
      const st = textStencil(mask);
      const canvas = stencilCanvas(st);
      if (canvas) {
        stencil = {
          canvas,
          dx: st.x - mask.left,
          dy: st.y - mask.top,
          w: st.cols * st.cell,
          h: st.rows * st.cell,
        };
      }
    }
    return stencil;
  }

  return {
    ready: tileSet.ready,
    update(dt, c) {
      colour = fade.update(dt, c.params.kind, c.params.isDay, c.reducedMotion).mist;
      if (c.levels.fog > 0) tileSet.load();
      if (tileSet.loaded) appear = c.reducedMotion ? 1 : Math.min(1, appear + dt / FOG_APPEAR_SECONDS);
      if (c.reducedMotion) return;
      const v = driftSpeed(c.params.windKph) * driftDirection(c.params.windDegree);
      LAYERS.forEach((l, i) => (offsets[i] = (offsets[i] + v * l.depth * dt) % l.spec.width));
    },
    draw(_back, front, c) {
      const amount = Math.min(1, c.levels.fog) * appear;
      if (amount <= 0.001 || !tileSet.loaded) return;

      fogCanvas ??= document.createElement('canvas');
      if (fogCanvas.width !== front.canvas.width || fogCanvas.height !== front.canvas.height) {
        fogCanvas.width = front.canvas.width;
        fogCanvas.height = front.canvas.height;
      }
      const fog = fogCanvas.getContext('2d');
      if (!fog) return;
      fog.setTransform(1, 0, 0, 1, 0, 0);
      fog.clearRect(0, 0, fogCanvas.width, fogCanvas.height);
      fog.setTransform(front.getTransform()); // same CSS-px space and DPR as the scene

      const h = BAND * c.height;
      LAYERS.forEach((l, i) => {
        const pattern = tints[i](fog, tiles[i]!, l.spec.width, l.spec.height, colour);
        if (!pattern) return;
        fog.globalAlpha = amount * LAYER_ALPHA;
        fillTiled(fog, pattern, offsets[i], c.height - h, l.spec.height, h, c.width);
      });

      const st = c.mask && stencilFrom(c.mask);
      if (st && c.mask) {
        fog.globalCompositeOperation = 'destination-out';
        fog.globalAlpha = TEXT_THINNING;
        fog.drawImage(st.canvas, c.mask.left + st.dx, c.mask.top + st.dy, st.w, st.h);
        fog.globalCompositeOperation = 'source-over';
      }
      fog.globalAlpha = 1;

      front.save();
      front.setTransform(1, 0, 0, 1, 0, 0);
      front.drawImage(fogCanvas, 0, 0);
      front.restore();
    },
    clear() {
      tileSet.dispose();
      stencil = null;
      stencilFor = null;
    },
  };
}
