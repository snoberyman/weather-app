// A pixel grid of where the hero letters are. Rain and snow test against it to
// splash on and settle along the real outline of each glyph, including accents
// and counters, which bounding boxes would miss.
//
// The grid is built by redrawing the letters into an offscreen canvas and reading
// back its alpha. One cell covers `scale` × `scale` CSS pixels; a coarser grid is
// cheaper to rebuild and plenty for particles a few pixels wide.
//
// The grid lives in document coordinates and covers only the hero's bounding
// box. The letters scroll with the page while the canvases stay fixed, so
// rather than rebuilding on every scroll frame, the mask is told the current
// scroll offset and translates the viewport points layers ask about.

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

// One measured letter, in document coordinates.
export interface Glyph extends Box {
  text: string;
}

export interface TextMask {
  readonly width: number; // CSS px covered by the grid
  readonly height: number;
  readonly scale: number; // CSS px per cell
  readonly left: number; // viewport position of the grid's top-left corner
  readonly top: number;
  readonly originX: number; // document position of the same corner
  readonly originY: number;
  // The letters the grid was drawn from. Lets a layer tell which letters a
  // rebuilt mask kept in place, so snow on them can stay.
  readonly glyphs: Glyph[];
  // Other hero text (the supporting line) that particles ignore but effects
  // drawn over the text, such as fog, must keep readable. Viewport coordinates.
  readonly textBoxes: Box[];
  setScroll(x: number, y: number): void; // current window scroll, in CSS px
  // The methods below take and return viewport coordinates.
  isSolid(x: number, y: number): boolean;
  markSolid(x: number, y: number, r: number): void; // e.g. settled snow that later flakes land on
  reset(): void; // back to the letters alone
  topEdgeAt(x: number, fromY: number): number | null; // first solid y at or below fromY
}

export interface MaskPlacement {
  originX?: number; // document position of the grid's top-left corner
  originY?: number;
  threshold?: number; // alpha at or above which a cell is solid
  textBoxes?: Box[]; // in document coordinates
  glyphs?: Glyph[];
}

export function maskFromAlpha(
  alpha: Uint8ClampedArray,
  w: number,
  h: number,
  scale: number,
  { originX = 0, originY = 0, threshold = 128, textBoxes = [], glyphs = [] }: MaskPlacement = {},
): TextMask {
  const base = new Uint8Array(w * h);
  for (let i = 0; i < base.length; i++) base[i] = alpha[i] >= threshold ? 1 : 0;
  // Particles write into a working copy so reset() can drop everything they added.
  const cells = base.slice();
  let scrollX = 0;
  let scrollY = 0;

  // Viewport point to grid cell, and back.
  const cellX = (x: number) => Math.floor((x + scrollX - originX) / scale);
  const cellY = (y: number) => Math.floor((y + scrollY - originY) / scale);
  const solidAt = (cx: number, cy: number) =>
    cx >= 0 && cy >= 0 && cx < w && cy < h && cells[cy * w + cx] === 1;

  return {
    width: w * scale,
    height: h * scale,
    scale,
    originX,
    originY,
    glyphs,
    get left() {
      return originX - scrollX;
    },
    get top() {
      return originY - scrollY;
    },
    get textBoxes() {
      return textBoxes.map((b) => ({ ...b, x: b.x - scrollX, y: b.y - scrollY }));
    },
    setScroll(x, y) {
      scrollX = x;
      scrollY = y;
    },
    isSolid: (x, y) => solidAt(cellX(x), cellY(y)),
    markSolid(x, y, r) {
      // Cells whose centre lies within r of the point; a radius smaller than a
      // cell still marks the cell containing the point.
      const reach = Math.max(r, scale / 2);
      const left = originX - scrollX;
      const top = originY - scrollY;
      for (let cy = cellY(y - reach); cy <= cellY(y + reach); cy++) {
        for (let cx = cellX(x - reach); cx <= cellX(x + reach); cx++) {
          if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
          const dx = left + (cx + 0.5) * scale - x;
          const dy = top + (cy + 0.5) * scale - y;
          if (dx * dx + dy * dy <= reach * reach) cells[cy * w + cx] = 1;
        }
      }
    },
    reset() {
      cells.set(base);
    },
    topEdgeAt(x, fromY) {
      const cx = cellX(x);
      if (cx < 0 || cx >= w) return null;
      for (let cy = Math.max(0, cellY(fromY)); cy < h; cy++) {
        if (cells[cy * w + cx] === 1) return originY - scrollY + cy * scale;
      }
      return null;
    },
  };
}

// Room around the letters for things that build up on them, such as snow
// piled on letter tops, which particles also collide with.
const PAD = 64;

// Draws each `.glyph` element on its own, at the position the browser laid it
// out. Drawing the whole string in one fillText call would let the canvas apply
// its own kerning and letter-spacing, which differ from the DOM's (each glyph is
// an inline-block, so the DOM applies no kerning between them); the error grows
// along the word until the last letters miss by several pixels. Per-glyph drawing
// pins every letter to its measured box, so drift cannot accumulate.
export function buildTextMask(
  letters: HTMLElement[],
  scale: number,
  textEls: HTMLElement[] = [],
): TextMask | null {
  const sx = window.scrollX;
  const sy = window.scrollY;
  const textBoxes = textEls
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0)
    .map((r) => ({ x: r.left + sx, y: r.top + sy, width: r.width, height: r.height }));
  const boxes = letters
    .map((el) => ({ el, text: el.textContent ?? '', rect: el.getBoundingClientRect() }))
    .filter((b) => b.text.trim() && b.rect.width > 0);
  if (!boxes.length) return null;

  // Grid origin in document coordinates, snapped to the cell size so cell
  // boundaries do not shift between rebuilds.
  const snap = (v: number) => Math.floor(v / scale) * scale;
  const originX = snap(Math.min(...boxes.map((b) => b.rect.left)) + sx - PAD);
  const originY = snap(Math.min(...boxes.map((b) => b.rect.top)) + sy - PAD);
  const right = Math.max(...boxes.map((b) => b.rect.right)) + sx + PAD;
  const bottom = Math.max(...boxes.map((b) => b.rect.bottom)) + sy + PAD;
  const w = Math.max(1, Math.ceil((right - originX) / scale));
  const h = Math.max(1, Math.ceil((bottom - originY) / scale));
  const glyphs = boxes.map(({ text, rect }) => ({
    text,
    x: rect.left + sx,
    y: rect.top + sy,
    width: rect.width,
    height: rect.height,
  }));
  const placement = { originX, originY, textBoxes, glyphs };

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.scale(1 / scale, 1 / scale);
  // Draw in document coordinates relative to the grid origin.
  ctx.translate(sx - originX, sy - originY);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  for (const { el, text, rect } of boxes) {
    const style = getComputedStyle(el);
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const m = ctx.measureText(text);
    // An inline-block's height is its line-height. CSS centres the font's
    // ascent + descent inside it (half-leading above and below), so the baseline
    // sits half the leftover space plus the ascent below the box top. The font
    // bounding box metrics are exactly the ascent and descent CSS uses. Chrome
    // floors the half-leading to a whole pixel; without the floor the mask sat
    // half a pixel low whenever the leftover space was odd.
    const content = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
    const halfLeading = Math.floor((rect.height - content) / 2);
    const baseline = rect.top + halfLeading + m.fontBoundingBoxAscent;
    ctx.fillText(text, rect.left, baseline);
  }

  const rgba = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8ClampedArray(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
  const mask = maskFromAlpha(alpha, w, h, scale, placement);
  mask.setScroll(sx, sy);
  return mask;
}
